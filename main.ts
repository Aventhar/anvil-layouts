import {
	App,
	ButtonComponent,
	Editor,
	Events,
	MarkdownPostProcessorContext,
	Modal,
	Notice,
	Platform,
	Plugin,
	PluginSettingTab,
	Setting,
	SettingDefinition,
	SettingDefinitionItem,
	TFile,
	TFolder,
	ToggleComponent,
	Vault,
	WorkspaceLeaf,
	debounce,
	normalizePath,
	parseYaml,
	requestUrl,
	setIcon,
} from "obsidian";
import {
	EDITOR_VIEW_TYPE,
	EditorStart,
	LayoutEditorModal,
	LayoutEditorView,
} from "./src/editor/view";
import { HELP, HelpKey } from "./src/editor/help";
import { SampleFile, planSamples, sampleFileUrl, sha256Hex } from "./src/samples";
import { SampleReport, SamplesModal } from "./src/samples-modal";
import {
	BUNDLE_FORMAT_WITH_IMAGES,
	BUNDLE_FORMAT_WITH_STYLES,
	BundledFont,
	BundledImage,
	buildBundle,
	familiesNamedBy,
	imageRefsIn,
	parseBundle,
	planImport,
	followRenamedImages,
	remapImageRefs,
} from "./src/bundle";
import { freePath, movedPath, nested } from "./src/anvil-folder";
import { FontEntry, renameFamilyIn } from "./src/font-names";
import { fromBase64, sameBytes, toBase64 } from "./src/bytes";
import { CopiedStyle } from "./src/editor/style-copy";
import {
	SavedStyle,
	bakeStyleInto,
	planStyleImport,
	remapStyles,
	styleIdFor,
	stylesUsedBy,
	usesOf,
} from "./src/saved-styles";
import { openFloatingOverFullScreen } from "./src/editor/window-float";
import { FillInModal } from "./src/fill-in-modal";
import { fillableBlocks } from "./src/fill-in";
import { attachInlineEditing } from "./src/inline-edit";
import { PickLayoutModal } from "./src/editor/choose-layout";
import { isImageFile } from "./src/editor/image-picker";
import { chooseFiles } from "./src/choose-files";
import { PaletteColor, bakeColor, colorUses, currentColorsIn, missingColors, refreshFallbacks } from "./src/palette";
import { layoutIdsIn, relinkLayouts } from "./src/fences";
import { FoldOutcome, NEEDS_TEXT_FALLBACK, foldSections } from "./src/fold";
import {
	CustomPreset,
	EditorMode,
	exportConfig,
	mergePresets,
	addPreset,
	parseConfig,
	removePreset,
} from "./src/presets";
import {
	LayoutRenderChild,
	TemplateLookup,
	exampleFence,
	noteBlocks,
	renderErrorBox,
	stripEmbedSyntax,
} from "./src/renderer";
import { Block, BlockStyle, InstanceSpec, LayoutTemplate } from "./src/types";
import { layoutsUsingUnits } from "./src/lengths";
import { createLayoutsApi } from "./src/api";
import { layoutBlockLines } from "./src/insert-block";
import { layoutSection } from "./src/sidebar-section";
import { addSidebarSection } from "./src/kit/sidebar";
import { setUpAnvilSidebar } from "./src/kit/ui/sidebar-view";
import {
	ANVIL_SUBFOLDERS,
	AnvilToolsApi,
	FontFamilySummary,
	FontToInstall,
	TOOLS_API_VERSION,
	TOOLS_MODULES,
	TOOLS_PLUGIN_ID,
	AnvilLandmarksApi,
	LANDMARKS_API_VERSION,
	LANDMARKS_PLUGIN_ID,
	PaletteStore,
	anvilSubfolderOf,
	drawPaletteRow,
	FontPickerModal,
	loadedFamilies,
	onApi,
	publishApi,
} from "./src/kit";
import { FONT_KEYS, fontFamilyValue, isFontKey } from "./src/font-names";
import { InspectorContext } from "./src/editor/inspector/context";
import { DEFAULT_ANVIL_FOLDER, anvilFolder, migrateData as migrateSaved } from "./src/settings-data";

// Deliberately not shortened to "lf": a two-letter language is far more likely to
// collide with another plugin's code block, and the loser of that race renders nothing.
const BLOCK_LANGUAGE = "anvil-layouts";

/**
 * Every sample file this build was made with, as [path from examples/, SHA-256],
 * written in by esbuild from the source (scripts/sample-files.mjs).
 */
declare const SAMPLE_FILES: Array<[string, string]>;

interface AnvilLayoutsData {
	templates: LayoutTemplate[];
	/** Editor-only: outline every block in the preview. Persisted so it survives reopening. */
	showGridInPreview: boolean;
	/** Where the editor opens. Ignored on mobile, which always uses a tab. */
	editorMode: EditorMode;
	/** Update notes on save without asking first. */
	autoUpdateNotes: boolean;
	/** Show the inspector's rarely-needed fields. */
	showAdvancedFields: boolean;
	/** Block panel sections the user has folded, by name. */
	collapsedSections: string[];
	/** Named looks any block can use. See src/saved-styles.ts. */
	savedStyles: SavedStyle[];
	/** Named values the user saved on individual fields. */
	presets: CustomPreset[];
	/**
	 * Fonts imported by Anvil-Layouts 1.x. Fonts belong to Anvil-Tools now: these are
	 * kept only until they're handed over to it, then emptied.
	 */
	fonts: FontEntry[];
	/**
	 * The Anvil folder, shared by every Anvil plugin. Anvil-Layouts writes into its
	 * Exports, Images (pictures from imports) and Samples folders. While following
	 * Anvil-Tools, this is Anvil-Tools' folder as last heard, so it holds while
	 * Anvil-Tools is off.
	 */
	folder: string;
	/** Use Anvil-Tools' Anvil folder, and set it from here. */
	useToolsFolder: boolean;
	/** The one-time notice about fonts moving to Anvil-Tools has been shown. */
	fontsNoticeShown: boolean;
	/** Layout id -> path of the note its editor preview takes data from ("Preview with…"). */
	previewNotes: Record<string, string>;
	/**
	 * Unsaved edits from an editor tab or window that was closed, kept until the
	 * editor next opens and offers them back. Obsidian gives a tab no way to ask
	 * before it closes, so this is how closing one never loses work.
	 */
	rescuedDraft: LayoutTemplate | null;
	/** Layouts offered as starting points in the New layout gallery, in the order added. */
	starterIds: string[];
	/**
	 * The palette as it was kept here before 2.3.0. It now lives in the Anvil folder,
	 * shared by every Anvil plugin (anvil-kit's PaletteStore); what's found here is
	 * moved in there and dropped. See movePaletteIn.
	 */
	palette?: PaletteColor[];
	/** Which shape this file is in. See migrateData. */
	dataVersion: number;
}

/**
 * The shape of the settings file. Raise it, and add a step to migrateData, whenever a
 * saved setting changes meaning or moves. Adding a setting with a default needs neither.
 */
const DATA_VERSION = 2;

type SavedData = Partial<AnvilLayoutsData>;



/** Brings settings saved by an earlier version up to date. See src/settings-data.ts. */
function migrateData(data: AnvilLayoutsData, saved: SavedData | null): void {
	migrateSaved(data as unknown as Record<string, unknown>, saved, DATA_VERSION);
}

/*
 * A function, not a constant. Object.assign is shallow, so a saved file missing a key
 * would leave this object's own array in its place — and the first save would then
 * push into the defaults themselves. Fresh arrays every time makes that impossible.
 */
function defaultData(): AnvilLayoutsData {
	return {
		templates: [],
		showGridInPreview: true,
		editorMode: "modal",
		autoUpdateNotes: false,
		showAdvancedFields: false,
		collapsedSections: [],
		savedStyles: [],
		presets: [],
		fonts: [],
		folder: DEFAULT_ANVIL_FOLDER,
		useToolsFolder: true,
		fontsNoticeShown: false,
		previewNotes: {},
		rescuedDraft: null,
		starterIds: [],
		dataVersion: DATA_VERSION,
	};
}

/**
 * A popout opens at roughly the size the editor needs: three panes side by side are
 * cramped in whatever a default window happens to be.
 */
/** How long after the Anvil folder stops changing its files move, so typing a name moves them once. */
const MOVE_SETTLE_MS = 1500;

const EDITOR_WINDOW_SIZE = { width: 1280, height: 860 };

export default class AnvilLayoutsPlugin extends Plugin implements TemplateLookup {
	data: AnvilLayoutsData = defaultData();

	/** Fires "changed" with a template id. Render children listen and redraw. */
	readonly templateEvents = new Events();

	/** How the next editor tab to open should start. Read once, by that tab. */
	private nextEditorStart: EditorStart = "note";

	/** Anvil-Tools' API while it's running, for the fonts it installs. */
	tools: AnvilToolsApi | null = null;

	/**
	 * A block's style, copied in one editor to paste in another — or in the same one
	 * after switching layouts. Kept for the session only: it is a clipboard, not a
	 * setting.
	 */
	styleClipboard: CopiedStyle | null = null;

	private readonly settingsTab = new AnvilLayoutsSettingTab(this.app, this);

	async onload(): Promise<void> {
		const saved = (await this.loadData()) as SavedData | null;
		this.data = Object.assign(defaultData(), saved);
		migrateData(this.data, saved);
		if (this.data.dataVersion > DATA_VERSION) {
			new Notice(
				"Anvil-Layouts: these settings were saved by a newer version of the plugin. " +
					"Update it to be sure everything they hold is understood."
			);
		}

		const drawBlock = (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
			let spec: InstanceSpec | null = null;
			try {
				spec = (parseYaml(source) ?? null) as InstanceSpec | null;
			} catch (err) {
				renderErrorBox(
					el,
					`could not read this block — ${
						err instanceof Error ? err.message : String(err)
					}`,
					"The block is written as YAML: one setting per line, a colon after each " +
						"name, and two spaces of indent under blocks:. Text containing a colon " +
						'needs quotes, like title: "Genus: Quercus". A correct block looks ' +
						"like this:",
					exampleFence()
				);
				return;
			}

			if (!spec || typeof spec.layout !== "string" || spec.layout.length === 0) {
				const first = this.allTemplates()[0];
				renderErrorBox(
					el,
					'this block needs a "layout:" line naming a saved layout.',
					"It says which layout to draw, and comes first. For example:",
					exampleFence(first?.id)
				);
				return;
			}

			spec = { layout: spec.layout, blocks: noteBlocks(spec.blocks) };

			// The layout draws into its own element: it empties that on every redraw,
			// which would take the Fill in button with it.
			const drawn = el.createDiv();
			ctx.addChild(new LayoutRenderChild(drawn, this.app, this, spec, ctx.sourcePath));
			this.addFillInButton(el, spec.layout, ctx);
			this.addInlineEditing(drawn, el, spec.layout, ctx);
		};
		this.registerMarkdownCodeBlockProcessor(BLOCK_LANGUAGE, drawBlock);

		this.addCommand({
			id: "fill-in-layout",
			name: "Fill in this note's layout",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) void this.fillInNote(file);
				return true;
			},
		});

		this.registerView(
			EDITOR_VIEW_TYPE,
			(leaf) => new LayoutEditorView(leaf, this)
		);

		this.addCommand({
			id: "insert-layout-block",
			name: "Insert layout block",
			editorCallback: (editor) => {
				// A fence on line 1 shows raw in Live Preview, because the cursor lands
				// inside it when the note opens. A leading blank line avoids that.
				const atTop = editor.getCursor().line === 0;
				const lines = [...layoutBlockLines(this.allTemplates()[0]), ""];
				editor.replaceSelection((atTop ? "\n" : "") + lines.join("\n"));
			},
		});

		this.addCommand({
			id: "fold-sections",
			name: "Fold section sources into the layout block",
			editorCallback: (editor) => {
				const result = foldSections(editor.getValue(), (id) => this.get(id));

				if (result.folded.length > 0) editor.setValue(result.text);

				// A dialog rather than a notice: every skip names something the user can
				// go and change, and a notice that says so disappears before it is read.
				if (result.skipped.length > 0) {
					new FoldReportModal(this.app, this, editor, result).open();
					return;
				}

				new Notice(
					result.folded.length > 0
						? `Moved ${countOf(result.folded.length, "section")} into the layout block.`
						: "Nothing to fold: no section-bound blocks in this note's layouts."
				);
			},
		});

		this.addCommand({
			id: "open-layout-editor",
			name: "Open layout editor",
			callback: () => void this.openEditor(),
		});

		this.addRibbonIcon("layout-grid", "Open layout editor", () => void this.openEditor());

		// Before the settings tab, which lists the palette as soon as it's added.
		this.setUpPalette();
		this.addSettingTab(this.settingsTab);

		this.setUpFiles();
		this.setUpTools();
		this.setUpLandmarks();

		// The Layout section of the Anvil sidebar, the panel the Anvil plugins share:
		// whichever loads first hosts it.
		setUpAnvilSidebar(this);
		addSidebarSection(
			this,
			layoutSection({
				app: this.app,
				layouts: () => this.data.templates,
				get: (id) => this.get(id),
				openEditor: (id) => this.openEditor(id),
				onLayoutsChanged: (callback) => {
					const ref = this.templateEvents.on("changed", (id: string) => callback(id));
					return () => this.templateEvents.offref(ref);
				},
				settings: {
					app: this.app,
					get: (id) => this.get(id),
					isEditing: (id) =>
						this.app.workspace
							.getLeavesOfType(EDITOR_VIEW_TYPE)
							.some((leaf) => leaf.view instanceof LayoutEditorView && leaf.view.loadedTemplateId === id),
					openEditor: (id) => this.openEditor(id),
					saveLayout: (template) => this.saveLayout(template),
					inspectorContext: (draft, hooks) => this.sidebarInspectorContext(draft, hooks),
					isCollapsed: (name) => this.data.collapsedSections.includes(name),
					setCollapsed: (names, collapsed) => {
						const set = new Set(this.data.collapsedSections);
						for (const name of names) {
							if (collapsed) set.add(name);
							else set.delete(name);
						}
						this.data.collapsedSections = Array.from(set);
						void this.save();
					},
					advanced: () => this.data.showAdvancedFields,
					setAdvanced: (on) => {
						this.data.showAdvancedFields = on;
						void this.save();
					},
				},
			})
		);

		// Last, so another Anvil plugin told of it finds everything ready.
		publishApi(this, createLayoutsApi(this, this.manifest.version));
	}

	/**
	 * Settings rewritten from outside, by Obsidian Sync most often. Taken in at once:
	 * otherwise the next save here would write this device's older copy over them,
	 * and a layout made on another device would be lost.
	 */
	async onExternalSettingsChange(): Promise<void> {
		const saved = (await this.loadData()) as SavedData | null;
		const next = Object.assign(defaultData(), saved);
		migrateData(next, saved);

		const before = this.data;
		this.data = next;

		// Notes redraw for each layout that changed, arrived or went; for all of them
		// when the styles or colors they may share changed.
		const shared = (data: AnvilLayoutsData): string => JSON.stringify(data.savedStyles);
		const everything = shared(before) !== shared(next);
		const oldText = new Map(before.templates.map((t) => [t.id, JSON.stringify(t)]));
		const newText = new Map(next.templates.map((t) => [t.id, JSON.stringify(t)]));
		for (const id of new Set([...oldText.keys(), ...newText.keys()])) {
			if (everything || oldText.get(id) !== newText.get(id)) this.notifyTemplateChanged(id);
		}

		// A device still on an earlier version saved its palette here: move it in too.
		if (next.palette?.length) void this.movePaletteIn();
		if (this.settingsTab.containerEl.isShown()) this.settingsTab.update();
	}

	onunload(): void {
		window.clearTimeout(this.moveTimer);
	}

	/**
	 * The suite's palette: named colors any color field can use, kept in the Anvil
	 * folder and shared with every Anvil plugin. The kit defines them on every window.
	 */
	palette!: PaletteStore;
	/** The palette as last seen, to tell what a change changed. Null until it's first read. */
	private knownColors: PaletteColor[] | null = null;

	private setUpPalette(): void {
		this.palette = this.addChild(new PaletteStore(this.app, { folder: () => anvilFolder(this.data.folder) }));
		this.register(this.palette.onChange((colors) => this.paletteChanged(colors)));
		this.app.workspace.onLayoutReady(() => {
			void this.palette.reload().then(() => this.movePaletteIn());
		});
	}

	/**
	 * The palette changed, here or in another plugin or on another device. A color
	 * deleted is written into whatever used it, and a color changed has its copies
	 * brought up to date, neither changing how anything looks. Settings redraw when
	 * the list itself changed, not while a color is being picked.
	 */
	private paletteChanged(colors: PaletteColor[]): void {
		const before = this.knownColors;
		this.knownColors = colors;
		// The first palette read has nothing to compare, but settings still show it.
		if (!before) {
			if (colors.length > 0 && this.settingsTab.containerEl.isShown()) this.settingsTab.update();
			return;
		}
		// No file is a palette not there yet (Sync, a folder moving), not one emptied.
		const fileThere = this.app.vault.getFileByPath(this.palette.path) !== null;
		const ids = new Set(colors.map((c) => c.id));
		const changed = new Set<string>();
		if (fileThere) {
			for (const gone of before.filter((c) => !ids.has(c.id))) {
				for (const id of bakeColor(this.data.templates, this.data.savedStyles, gone)) changed.add(id);
			}
		}
		if (changed.size > 0) {
			void this.save();
			for (const layoutId of changed) this.notifyTemplateChanged(layoutId);
		}
		const recolored = before.some((old) => colors.some((c) => c.id === old.id && c.value !== old.value));
		if (recolored) this.settlePaletteValues();
		const list = (cs: PaletteColor[]): string => JSON.stringify(cs.map((c) => [c.id, c.name]));
		if (list(before) !== list(colors) && this.settingsTab.containerEl.isShown()) this.settingsTab.update();
	}

	/**
	 * Moves the palette kept in data.json before 2.3.0 into the shared one. A color the
	 * shared palette already has under the same id keeps the shared value, and the user
	 * is told, as layouts using it now show that value.
	 */
	private async movePaletteIn(): Promise<void> {
		const own = this.data.palette;
		if (!own?.length || this.palette.readOnly || this.movingPaletteIn) return;
		this.movingPaletteIn = true;
		try {
			const { conflicts } = await this.palette.merge(own);
			delete this.data.palette;
			await this.save();
			if (conflicts.length > 0) {
				const names = conflicts.map((c) => `${c.theirs.name} (kept ${c.kept.value}, not ${c.theirs.value})`).join(", ");
				new Notice(
					`Anvil-Layouts moved its colors into the palette every Anvil plugin shares. ` +
						`Some were there already with another value, which is kept: ${names}.`,
					0
				);
			}
		} catch (error) {
			console.error("Anvil-Layouts: moving the palette into the Anvil folder failed", error);
		} finally {
			this.movingPaletteIn = false;
		}
	}
	private movingPaletteIn = false;

	/**
	 * The copies of the palette's values kept in layouts for export, brought up to date
	 * once picking settles. Every window already shows the new value.
	 */
	private settlePaletteValues = debounce(
		() => {
			const changed = new Set<string>();
			for (const color of this.palette.colors()) {
				for (const id of refreshFallbacks(this.data.templates, this.data.savedStyles, color)) {
					changed.add(id);
				}
			}
			if (changed.size === 0) return;
			void this.save();
			// The layouts look the same — the variable already changed — but their JSON
			// did, so anything comparing it should hear.
			for (const layoutId of changed) this.notifyTemplateChanged(layoutId);
		},
		400,
		true
	);

	/**
	 * Brings a layout's or style's references to palette colors up to date as it's
	 * saved: the suite's variable name, and the color as it is now.
	 */
	currentColors(templates: LayoutTemplate[], styles: SavedStyle[] = []): void {
		currentColorsIn(templates, styles, this.palette.colors());
	}

	paletteColorUses(id: string): { settings: number; layouts: string[] } {
		const uses = colorUses(this.data.templates, this.data.savedStyles, id);
		return {
			settings: uses.settings,
			layouts: uses.layouts.map((layoutId) => this.get(layoutId)?.name ?? layoutId),
		};
	}

	/** The editor's chosen preview notes follow their notes, folders included. */
	private setUpFiles(): void {
		const { workspace, vault } = this.app;
		// Vault events fire for every file while the vault first loads, so they are only
		// listened to once that is over.
		workspace.onLayoutReady(() => {
			this.registerEvent(
				vault.on("rename", (file, oldPath) => {
					// Pictures named by path follow, so a layout doesn't lose one moved or renamed.
					const images = followRenamedImages(this.data.templates, this.data.savedStyles, oldPath, file.path);
					let changed = images;
					for (const [id, path] of Object.entries(this.data.previewNotes)) {
						if (path === oldPath) this.data.previewNotes[id] = file.path;
						else if (path.startsWith(`${oldPath}/`)) {
							this.data.previewNotes[id] = file.path + path.slice(oldPath.length);
						} else continue;
						changed = true;
					}
					if (changed) void this.save();
					if (images) for (const template of this.data.templates) this.notifyTemplateChanged(template.id);
				})
			);
			this.registerEvent(
				vault.on("delete", (file) => {
					const before = Object.keys(this.data.previewNotes).length;
					for (const [id, path] of Object.entries(this.data.previewNotes)) {
						if (path === file.path || path.startsWith(`${file.path}/`)) {
							delete this.data.previewNotes[id];
						}
					}
					if (Object.keys(this.data.previewNotes).length !== before) void this.save();
				})
			);
		});
	}

	/** Where pictures arriving with an import are written. */
	imageFolder(): string {
		return normalizePath(anvilSubfolderOf(this.data.folder, "images"));
	}

	/** Where exports saved to the vault are written: beside every Anvil plugin's. */
	exportFolder(): string {
		return normalizePath(anvilSubfolderOf(this.data.folder, "exports"));
	}

	/** Where sample layouts are offered to go. */
	samplesFolder(): string {
		return normalizePath(anvilSubfolderOf(this.data.folder, "samples"));
	}

	/** Why Anvil-Tools' folder can't be followed now, or null when it can. */
	toolsFolderUnavailable(): string | null {
		if (!this.tools) return "Anvil-Tools isn't installed, or is turned off.";
		if (!this.tools.anvilFolder || !this.tools.setAnvilFolder) return "Needs Anvil-Tools 1.0 or later.";
		return null;
	}

	/** Whether the Anvil folder is Anvil-Tools' one now. */
	followsTools(): boolean {
		return this.data.useToolsFolder && this.toolsFolderUnavailable() === null;
	}

	/**
	 * Sets the Anvil folder from these settings. Following Anvil-Tools, it's set there,
	 * for every plugin, and comes back here as a change; otherwise it's this plugin's.
	 */
	async setAnvilFolder(value: unknown): Promise<void> {
		// Typed in the settings tab: it's drawing the new value already, so isn't redrawn.
		this.typingFolder = true;
		try {
			if (this.followsTools() && this.tools?.setAnvilFolder) {
				await this.tools.setAnvilFolder(anvilFolder(String(value)));
			} else {
				await this.adoptAnvilFolder(anvilFolder(String(value)), true);
			}
		} finally {
			this.typingFolder = false;
		}
	}

	/** Set while the folder is being typed here, so the settings tab isn't redrawn under the cursor. */
	private typingFolder = false;

	/** Turns following Anvil-Tools' folder on or off. On, its folder is taken up at once. */
	async setUseToolsFolder(on: boolean): Promise<void> {
		this.data.useToolsFolder = on;
		await this.save();
		if (on && this.followsTools() && this.tools?.anvilFolder) {
			await this.adoptAnvilFolder(anvilFolder(this.tools.anvilFolder()), true);
		}
	}

	/** Makes `folder` the Anvil folder; with `move`, this plugin's files go there too. */
	private async adoptAnvilFolder(folder: string, move: boolean): Promise<void> {
		const from = anvilFolder(this.data.folder);
		if (folder === from) return;
		this.data.folder = folder;
		await this.save();
		if (move) this.anvilFolderMoved(from);
		// Moved by Sync, with its files: the palette is read from there.
		else void this.palette.reload();
		if (!this.typingFolder && this.settingsTab.containerEl.isShown()) this.settingsTab.update();
	}

	/** Where the Anvil folder was before a change still settling, while typing. */
	private movingFrom: string | null = null;
	private moveTimer = 0;

	/** Waits for typing to stop, then moves Images and Samples from the folder first left. */
	private anvilFolderMoved(from: string): void {
		this.movingFrom ??= from;
		window.clearTimeout(this.moveTimer);
		this.moveTimer = window.setTimeout(() => {
			const start = this.movingFrom;
			this.movingFrom = null;
			if (start) void this.moveOwnFiles(start, anvilFolder(this.data.folder));
		}, MOVE_SETTLE_MS);
	}

	/**
	 * Moves this plugin's folders, Images and Samples, from one Anvil folder to
	 * another, with Obsidian's own rename, so links to them follow. Into an empty
	 * place the folder moves whole; where one is already, file by file, a name taken
	 * there getting " 2". Exports stay: they were made for taking elsewhere.
	 */
	private async moveOwnFiles(fromRoot: string, toRoot: string): Promise<void> {
		if (fromRoot === toRoot) return;
		const { vault, fileManager } = this.app;
		// The palette is every Anvil plugin's: whichever notices first moves it.
		try {
			await this.palette.moveFolder(fromRoot, toRoot);
		} catch (error) {
			console.error("Anvil-Layouts: moving the palette failed", error);
		}
		const moved: string[] = [];
		for (const kind of ["images", "samples"] as const) {
			const from = normalizePath(anvilSubfolderOf(fromRoot, kind));
			const to = normalizePath(anvilSubfolderOf(toRoot, kind));
			const folder = vault.getFolderByPath(from);
			if (!folder || nested(from, to)) continue;
			try {
				if (!vault.getAbstractFileByPath(to)) {
					await this.ensureFolder(to.slice(0, to.lastIndexOf("/")));
					await fileManager.renameFile(folder, to);
				} else {
					const files: TFile[] = [];
					Vault.recurseChildren(folder, (child) => {
						if (child instanceof TFile) files.push(child);
					});
					for (const file of files) {
						const target = movedPath(file.path, from, to);
						if (!target) continue;
						await this.ensureFolder(target.slice(0, target.lastIndexOf("/")));
						await fileManager.renameFile(file, freePath(target, (p) => vault.getAbstractFileByPath(p) !== null));
					}
					// The old folder goes, if moving left nothing in it.
					let left = false;
					Vault.recurseChildren(folder, (child) => {
						if (child instanceof TFile) left = true;
					});
					if (!left) await fileManager.trashFile(folder);
				}
				moved.push(ANVIL_SUBFOLDERS[kind]);
			} catch (error) {
				console.error(`Anvil-Layouts: moving ${from} to ${to} failed`, error);
				new Notice(`Anvil-Layouts couldn't move ${from} to ${to}. What's left is still in ${from}.`);
			}
		}
		if (moved.length > 0) {
			new Notice(`Anvil-Layouts moved its ${moved.join(" and ")} folders to ${toRoot}.`);
		}
	}

	/**
	 * Lengths shown in a unit are converted with Anvil-Landmarks' units: layouts using
	 * one redraw when it arrives or leaves, and when its units or decimals change.
	 */
	private setUpLandmarks(): void {
		const redraw = (): void => {
			for (const id of layoutsUsingUnits(this.data.templates)) this.notifyTemplateChanged(id);
		};
		onApi<AnvilLandmarksApi>(this, LANDMARKS_PLUGIN_ID, LANDMARKS_API_VERSION, (api) => {
			redraw();
			api?.onUnitsChanged?.(redraw, this);
		});
	}

	/**
	 * Fonts belong to Anvil-Tools. While it runs, its fonts are offered in the editor,
	 * a family renamed there is renamed in every layout, and fonts this plugin kept
	 * before 2.0 are dropped from its list once Anvil-Tools has them all.
	 */
	private setUpTools(): void {
		onApi<AnvilToolsApi>(this, TOOLS_PLUGIN_ID, TOOLS_API_VERSION, (api) => {
			this.tools = api;
			if (this.settingsTab.containerEl.isShown()) this.settingsTab.update();
			if (!api) return;
			// Anvil-Tools' folder is the Anvil folder unless told otherwise. A change there
			// moves this plugin's files too, unless it came by Sync with the files.
			api.onAnvilFolderChanged?.((folder, _from, moved) => {
				if (this.followsTools()) void this.adoptAnvilFolder(anvilFolder(folder), moved);
			}, this);
			// Changed while this plugin was off: catch up, once the vault is loaded.
			this.app.workspace.onLayoutReady(() => {
				if (this.followsTools() && api.anvilFolder) void this.adoptAnvilFolder(anvilFolder(api.anvilFolder()), true);
			});
			api.onFontsChanged((renamed) => {
				void this.followRenamedFonts(renamed).then(() => this.forgetHandedOverFonts());
				if (this.settingsTab.containerEl.isShown()) this.settingsTab.update();
			}, this);
			void this.forgetHandedOverFonts();
		});
		this.app.workspace.onLayoutReady(() => {
			// Said once: layouts are drawn in a fallback font until their fonts are installed.
			if (this.data.fonts.length === 0 || this.data.fontsNoticeShown) return;
			const fontsOn = this.tools?.isOn(TOOLS_MODULES.fonts) === true;
			new Notice(
				"Anvil-Layouts 2.0: fonts now belong to Anvil-Tools. " +
					(fontsOn
						? "Hand your imported fonts over to it in Settings → Anvil-Layouts → Files and fonts."
						: "Install Anvil-Tools and turn on its Import fonts tool, then hand your imported fonts " +
							"over in Settings → Anvil-Layouts → Files and fonts. Until then, layouts show them in " +
							"their fallback font."),
				20000
			);
			this.data.fontsNoticeShown = true;
			void this.save();
		});
	}

	/** Anvil-Tools' installed font families, or none without it. */
	installedFonts(): FontFamilySummary[] {
		return this.tools?.fonts() ?? [];
	}

	/** Families renamed in Anvil-Tools, renamed in every layout and saved style naming them. */
	private async followRenamedFonts(renamed: Record<string, string>): Promise<void> {
		let changed = false;
		for (const [from, to] of Object.entries(renamed)) {
			for (const template of this.data.templates) {
				if (this.renameFamilyInLayout(template, from, to)) changed = true;
			}
			for (const style of this.data.savedStyles) {
				for (const key of FONT_KEYS) {
					const value = style.style[key];
					if (!value) continue;
					const next = renameFamilyIn(value, from, to);
					if (next !== value) {
						style.style[key] = next;
						changed = true;
					}
				}
			}
		}
		if (!changed) return;
		await this.save();
		for (const template of this.data.templates) this.notifyTemplateChanged(template.id);
	}

	/** Fonts kept before 2.0 that Anvil-Tools now has, by family, weight and style. */
	private handedOver(): FontEntry[] {
		const installed = new Set(
			this.installedFonts().flatMap((f) =>
				f.faces.map((face) => `${f.family.toLowerCase()}|${face.weight}|${face.style}`)
			)
		);
		return this.data.fonts.filter((f) => installed.has(`${f.family.toLowerCase()}|${f.weight}|${f.style}`));
	}

	private async forgetHandedOverFonts(): Promise<void> {
		const done = new Set(this.handedOver());
		if (done.size === 0) return;
		this.data.fonts = this.data.fonts.filter((f) => !done.has(f));
		await this.save();
	}

	/**
	 * Hands the fonts this plugin kept before 2.0 to Anvil-Tools' Import fonts tool. Once
	 * installed there, their files here go the way of any deleted file: Anvil-Tools
	 * keeps its own copies. A face it has from a different file stays listed here.
	 * Null when Anvil-Tools can't take them: missing, too old, or its Import fonts tool off.
	 */
	async handOverFonts(): Promise<{ added: string[]; kept: string[]; missing: string[] } | null> {
		const tools = this.tools;
		if (!tools?.installFonts) return null;
		const fonts: FontToInstall[] = [];
		const files = new Map<FontToInstall, TFile>();
		const missing: string[] = [];
		for (const font of this.data.fonts) {
			const file = this.app.vault.getFileByPath(font.path);
			if (!file) {
				missing.push(font.path);
				continue;
			}
			const item: FontToInstall = {
				family: font.family,
				weight: font.weight,
				style: font.style,
				embedding: font.embedding,
				fileName: file.name,
				data: await this.app.vault.readBinary(file),
			};
			fonts.push(item);
			files.set(item, file);
		}
		const result = await tools.installFonts(fonts);
		if (!result) return null;
		const kept = new Set(result.kept.map((f) => f.toLowerCase()));
		for (const [item, file] of files) {
			if (!kept.has(item.family.toLowerCase())) await this.trash(file);
		}
		this.data.fonts = this.data.fonts.filter((f) => kept.has(f.family.toLowerCase()) || missing.includes(f.path));
		await this.save();
		return { added: result.added, kept: result.kept, missing };
	}

	private renameFamilyInLayout(template: LayoutTemplate, from: string, to: string): boolean {
		let changed = false;
		const walk = (block: Block): void => {
			for (const key of FONT_KEYS) {
				const value = block.style?.[key];
				if (!value || !block.style) continue;
				const next = renameFamilyIn(value, from, to);
				if (next !== value) {
					block.style[key] = next;
					changed = true;
				}
			}
			for (const child of block.children ?? []) walk(child);
		};
		walk(template.root);
		return changed;
	}

	/**
	 * Deletes a file the way the user has chosen in Settings → Files and links: the
	 * system trash, Obsidian's .trash folder, or for good.
	 */
	private async trash(file: TFile): Promise<void> {
		await this.app.fileManager.trashFile(file);
	}

	/**
	 * Writes a file into a folder under its own name — or, if a different file already
	 * has that name, under "name 2", "name 3"… The same bytes already there are reused
	 * rather than written again.
	 */
	async writeUnique(folder: string, fileName: string, bytes: ArrayBuffer): Promise<string> {
		await this.ensureFolder(folder);
		const dot = fileName.lastIndexOf(".");
		const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
		const ext = dot > 0 ? fileName.slice(dot) : "";

		for (let n = 1; ; n++) {
			const path = normalizePath(`${folder}/${n === 1 ? stem : `${stem} ${n}`}${ext}`);
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (!existing) {
				await this.app.vault.createBinary(path, bytes);
				return path;
			}
			if (existing instanceof TFile && sameBytes(await this.app.vault.readBinary(existing), bytes)) {
				return path;
			}
		}
	}

	private async ensureFolder(folder: string): Promise<void> {
		let path = "";
		for (const part of folder.split("/")) {
			path = path ? `${path}/${part}` : part;
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFolder) continue;
			if (existing) throw new Error(`"${path}" is a file, so it cannot hold a folder.`);
			await this.app.vault.createFolder(path);
		}
	}

	/**
	 * Top-level layouts the active note declares, minus any that no longer exist.
	 * Lives here rather than in the view so the editor can be aimed before it opens.
	 */
	async activeNoteLayouts(): Promise<string[]> {
		const file = this.app.workspace.getActiveFile();
		if (!file || file.extension !== "md") return [];
		const content = await this.app.vault.cachedRead(file);
		return layoutIdsIn(content).filter((id) => this.get(id) !== undefined);
	}

	/**
	 * Opens a layout in the editor, wherever the settings say the editor goes.
	 *
	 * A modal covers the workspace, so only one can be open and there is nothing to
	 * reuse. In a tab or window:
	 *
	 * An existing editor is only ever reused when it is already on the layout being
	 * asked for — otherwise a second tab opens alongside it. Editors are therefore
	 * never replaced out from under work in progress, and the same layout never ends
	 * up open twice in two tabs that could disagree with each other.
	 */
	async openEditor(templateId?: string): Promise<void> {
		if (this.editorMode() === "modal") {
			new LayoutEditorModal(this.app, this, templateId).open();
			return;
		}

		const target = templateId ?? (await this.activeNoteLayouts())[0];

		// With nothing to aim at, any open editor will do — better than stacking up
		// empty ones every time the ribbon is clicked from a note with no layout.
		const open = this.app.workspace.getLeavesOfType(EDITOR_VIEW_TYPE);
		const showing = target
			? open.find(
					(leaf) =>
						leaf.view instanceof LayoutEditorView && leaf.view.loadedTemplateId === target
				)
			: open[0];
		if (showing) {
			void this.app.workspace.revealLeaf(showing);
			return;
		}

		// A layout asked for by name goes to the tab as its start, so the tab never
		// aims at the active note first and asks which of its layouts to edit.
		if (templateId) this.nextEditorStart = { layout: templateId };
		const leaf = this.newEditorLeaf();
		try {
			await leaf.setViewState({ type: EDITOR_VIEW_TYPE, active: true });
		} finally {
			this.nextEditorStart = "note";
		}
		void this.app.workspace.revealLeaf(leaf);
	}

	/**
	 * Opens an editor on a new, unsaved layout.
	 *
	 * Always a fresh editor, never one already open: starting a new layout in an
	 * existing editor would put its unsaved work at stake.
	 */
	async openNewLayout(): Promise<void> {
		if (this.editorMode() === "modal") {
			new LayoutEditorModal(this.app, this, undefined, "new").open();
			return;
		}

		this.nextEditorStart = "new";
		const leaf = this.newEditorLeaf();
		try {
			await leaf.setViewState({ type: EDITOR_VIEW_TYPE, active: true });
		} finally {
			// Cleared even if the tab failed to open, so the next ordinary one is not
			// left starting on a blank layout.
			this.nextEditorStart = "note";
		}
		void this.app.workspace.revealLeaf(leaf);
	}

	/** Hands an opening editor tab its start, once. See openNewLayout. */
	takeEditorStart(): EditorStart {
		const start = this.nextEditorStart;
		this.nextEditorStart = "note";
		return start;
	}

	/**
	 * A window of its own by default: the editor wants far more width than a sidebar
	 * tab, and putting it beside the note it is styling is the whole point.
	 *
	 * Popouts are desktop-only, so mobile quietly gets a tab instead of an error.
	 */
	private newEditorLeaf(): WorkspaceLeaf {
		if (this.editorMode() === "window") {
			return openFloatingOverFullScreen(
				() => this.app.workspace.openPopoutLeaf({ size: EDITOR_WINDOW_SIZE }),
				EDITOR_WINDOW_SIZE
			);
		}
		return this.app.workspace.getLeaf(true);
	}

	/**
	 * Where the editor actually opens. Mobile always gets a tab: there is no room for a
	 * window, and a dialog on a phone screen is a tab with less space.
	 */
	private editorMode(): EditorMode {
		return Platform.isMobile ? "tab" : this.data.editorMode;
	}

	allTemplates(): LayoutTemplate[] {
		return this.data.templates;
	}

	get(id: string): LayoutTemplate | undefined {
		return this.allTemplates().find((t) => t.id === id);
	}

	// ------------------------------------------------------------ saved styles --

	savedStyle(id: string): SavedStyle | undefined {
		return this.data.savedStyles.find((s) => s.id === id);
	}

	/** Saves a new style under a name, and returns it. */
	async addSavedStyle(name: string, style: BlockStyle): Promise<SavedStyle> {
		const saved: SavedStyle = {
			id: styleIdFor(name, this.data.savedStyles),
			name: name.trim() || "Untitled style",
			style: JSON.parse(JSON.stringify(style)) as BlockStyle,
		};
		this.currentColors([], [saved]);
		this.data.savedStyles.push(saved);
		await this.save();
		return saved;
	}

	/** Replaces a style's settings. Every block using it, in every layout, follows. */
	async updateSavedStyle(id: string, style: BlockStyle): Promise<void> {
		const saved = this.savedStyle(id);
		if (!saved) return;
		saved.style = JSON.parse(JSON.stringify(style)) as BlockStyle;
		this.currentColors([], [saved]);
		await this.save();
		this.notifyStyleChanged(id);
	}

	async renameSavedStyle(id: string, name: string): Promise<void> {
		const saved = this.savedStyle(id);
		if (!saved || !name.trim()) return;
		saved.name = name.trim();
		await this.save();
	}

	/**
	 * Deletes a style. Blocks using it keep their look: the style's settings are
	 * copied into each, so deleting tidies the list without restyling any note.
	 */
	async deleteSavedStyle(id: string): Promise<void> {
		const saved = this.savedStyle(id);
		if (!saved) return;
		const changed = bakeStyleInto(this.data.templates, saved);
		this.data.savedStyles = this.data.savedStyles.filter((s) => s.id !== id);
		await this.save();
		for (const layoutId of changed) this.notifyTemplateChanged(layoutId);
	}

	/** Where a style is used, for the settings list. */
	/**
	 * The Fill in button on a rendered layout, for layouts with text a note supplies.
	 * Shown on hover, so reading the note is undisturbed.
	 */
	private addFillInButton(el: HTMLElement, layoutId: string, ctx: MarkdownPostProcessorContext): void {
		const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
		const template = this.get(layoutId);
		const lookup = (id: string): LayoutTemplate | undefined => this.get(id);
		if (!(file instanceof TFile) || file.extension !== "md" || !template) return;
		if (!FillInModal.hasFields(template, lookup)) return;

		el.addClass("al-has-fill-in");
		const button = el.createEl("button", {
			cls: "al-fill-in-button",
			attr: { "aria-label": "Fill in this note's text for the layout" },
		});
		setIcon(button.createSpan({ cls: "al-fill-in-icon" }), "pencil-line");
		button.createSpan({ text: "Fill in" });
		// In Live Preview a click on the block would otherwise open its source.
		button.addEventListener("mousedown", (evt) => evt.stopPropagation());
		button.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const current = this.get(layoutId);
			if (!current) return;
			new FillInModal(this.app, file, current, lookup, ctx.getSectionInfo(el)?.lineStart).open();
		});
	}

	/** Clicking a block's own text in Live Preview edits it in place. */
	private addInlineEditing(
		drawn: HTMLElement,
		el: HTMLElement,
		layoutId: string,
		ctx: MarkdownPostProcessorContext
	): void {
		const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
		if (!(file instanceof TFile) || file.extension !== "md") return;
		const lookup = (id: string): LayoutTemplate | undefined => this.get(id);
		attachInlineEditing(drawn, {
			app: this.app,
			file,
			layoutId,
			openLine: () => ctx.getSectionInfo(el)?.lineStart,
			order: () => {
				const template = this.get(layoutId);
				return template ? fillableBlocks(template, lookup).map((f) => f.block.id) : [];
			},
		});
	}

	/** The command: the note's layout, or a choice when it uses several. */
	private async fillInNote(file: TFile): Promise<void> {
		const ids = layoutIdsIn(await this.app.vault.cachedRead(file));
		const lookup = (id: string): LayoutTemplate | undefined => this.get(id);
		const fillable = ids
			.map((id) => this.get(id))
			.filter((t): t is LayoutTemplate => !!t && FillInModal.hasFields(t, lookup));
		if (fillable.length === 0) {
			new Notice(
				ids.length === 0
					? "This note has no layout block."
					: "This note's layout has no text to fill in — its blocks read from properties and sections."
			);
			return;
		}
		const open = (id: string): void => {
			const template = this.get(id);
			if (template) new FillInModal(this.app, file, template, lookup).open();
		};
		if (fillable.length === 1) return open(fillable[0].id);
		new PickLayoutModal(
			this.app,
			fillable,
			{
				title: "Fill in which layout?",
				body: "This note uses more than one layout with text to fill in.",
				confirm: "Fill in",
			},
			open
		).open();
	}

	/** The user's own layouts in the New layout gallery, skipping any since deleted. */
	userStarters(): LayoutTemplate[] {
		return this.data.starterIds
			.map((id) => this.get(id))
			.filter((t): t is LayoutTemplate => t !== undefined);
	}

	isStarter(id: string): boolean {
		return this.data.starterIds.includes(id);
	}

	async setStarter(id: string, on: boolean): Promise<void> {
		this.data.starterIds = this.data.starterIds.filter((s) => s !== id);
		if (on) this.data.starterIds.push(id);
		await this.save();
	}

	/** The note chosen for a layout's editor preview, or null to follow the open note. */
	previewNote(layoutId: string): TFile | null {
		const path = this.data.previewNotes[layoutId];
		if (!path) return null;
		const file = this.app.vault.getAbstractFileByPath(path);
		return file instanceof TFile ? file : null;
	}

	async setPreviewNote(layoutId: string, file: TFile | null): Promise<void> {
		if (file) this.data.previewNotes[layoutId] = file.path;
		else delete this.data.previewNotes[layoutId];
		await this.save();
	}

	savedStyleUses(id: string): { blocks: number; layouts: string[] } {
		return usesOf(this.data.templates, id);
	}

	/** Redraws every layout with a block using this style. */
	private notifyStyleChanged(id: string): void {
		for (const template of this.data.templates) {
			if (usesOf([template], id).blocks > 0) this.notifyTemplateChanged(template.id);
		}
	}

	/** Keeps an editor's unsaved edits as it closes, and says where they went. */
	async rescueDraft(draft: LayoutTemplate): Promise<void> {
		this.data.rescuedDraft = draft;
		await this.save();
		new Notice(
			`Unsaved changes to “${draft.name}” were kept. Open the layout editor to get them back.`
		);
	}

	/** The edits rescued from a closed editor, handed out once. */
	async takeRescuedDraft(): Promise<LayoutTemplate | null> {
		const draft = this.data.rescuedDraft;
		if (!draft) return null;
		this.data.rescuedDraft = null;
		await this.save();
		return draft;
	}

	async save(): Promise<void> {
		await this.saveData(this.data);
	}

	/**
	 * Tells every rendered block using this layout to redraw. Notes stay open and keep
	 * their scroll position — only the blocks themselves are rebuilt.
	 */
	/** Saves a layout changed outside the layout editor, from the Anvil sidebar, and redraws the notes that use it. */
	async saveLayout(template: LayoutTemplate): Promise<void> {
		const index = this.data.templates.findIndex((t) => t.id === template.id);
		if (index === -1) return;
		this.data.templates[index] = template;
		await this.save();
		this.notifyTemplateChanged(template.id);
	}

	/** Whether Columns is edited as a raw track list in the sidebar's block panel. */
	private sidebarCssColumns = false;

	/** The block panel's context for a layout changed from the Anvil sidebar: as the layout editor's, without its preview and selection. */
	sidebarInspectorContext(draft: LayoutTemplate, hooks: Pick<InspectorContext, "onChange" | "redraw">): InspectorContext {
		const doc = activeDocument;
		return {
			app: this.app,
			palette: this.palette,
			previewNote: () => this.app.workspace.getActiveFile(),
			templates: this.allTemplates(),
			editingId: draft.id,
			root: draft.root,
			onChange: hooks.onChange,
			redraw: hooks.redraw,
			// Blocks aren't renamed from the sidebar.
			onRename: () => undefined,
			fixedBlocks: true,
			advanced: this.data.showAdvancedFields,
			fonts: () => this.installedFonts().flatMap((f) => f.faces.map((face) => ({ family: f.family, ...face }))),
			knownFamilies: () => {
				const names = new Set(loadedFamilies(doc).map((f) => f.toLowerCase()));
				for (const f of this.installedFonts()) names.add(f.family.toLowerCase());
				return names;
			},
			savedStyles: {
				all: () => this.data.savedStyles,
				get: (id) => this.savedStyle(id),
				create: (name, style) => this.addSavedStyle(name, style),
				update: (id, style) => this.updateSavedStyle(id, style),
				uses: (id) => this.savedStyleUses(id),
			},
			cssColumns: this.sidebarCssColumns,
			onCssColumns: (value) => {
				this.sidebarCssColumns = value;
				hooks.redraw?.();
			},
			presets: {
				all: () => this.data.presets,
				save: (preset) => {
					this.data.presets = addPreset(this.data.presets, preset);
					void this.save();
				},
				remove: (field, label) => {
					this.data.presets = removePreset(this.data.presets, field, label);
					void this.save();
				},
				extras: (field) => {
					if (!isFontKey(field)) return [];
					return this.installedFonts()
						.map((f) => f.family)
						.sort((a, b) => a.localeCompare(b))
						.map((family) => [fontFamilyValue(family), family]);
				},
				chooseFont: (apply) =>
					new FontPickerModal(
						this.app,
						() => this.installedFonts().map((f) => f.family),
						(value) => apply(fontFamilyValue(value))
					).open(),
			},
		};
	}

	notifyTemplateChanged(id: string): void {
		this.templateEvents.trigger("changed", id);
	}

	/**
	 * Points the named blocks at free text when their binding resolves to nothing.
	 *
	 * Folding deletes the heading a block reads, so a block whose fallback is a fixed
	 * message would show that message forever. Editing a builtin saves a copy, exactly
	 * as the editor does.
	 */
	async useTextFallback(blocks: FoldOutcome[]): Promise<void> {
		const byLayout = new Map<string, Set<string>>();
		for (const item of blocks) {
			const ids = byLayout.get(item.layout) ?? new Set<string>();
			ids.add(item.block);
			byLayout.set(item.layout, ids);
		}

		for (const [layoutId, blockIds] of byLayout) {
			const template = this.get(layoutId);
			if (!template) continue;

			const copy = JSON.parse(JSON.stringify(template)) as LayoutTemplate;
			const walk = (block: Block): void => {
				if (blockIds.has(block.id) && block.content) block.content.fallback = "literal";
				for (const child of block.children ?? []) walk(child);
			};
			walk(copy.root);

			const index = this.data.templates.findIndex((t) => t.id === layoutId);
			if (index === -1) this.data.templates.push(copy);
			else this.data.templates[index] = copy;
		}

		await this.save();
		for (const layoutId of byLayout.keys()) this.notifyTemplateChanged(layoutId);
	}

	/** Saves the config into the Exports folder, dated: the path it was saved at. */
	saveConfig(): Promise<string> {
		return this.saveExport(
			this.exportConfig(),
			`Anvil-Layouts config ${new Date().toISOString().slice(0, 10)}`,
			".config.json"
		);
	}

	/** Presets and editor preferences, as a file that can be carried to another vault. */
	exportConfig(): string {
		return exportConfig(this.data.presets, {
			showGridInPreview: this.data.showGridInPreview,
			editorMode: this.data.editorMode,
			autoUpdateNotes: this.data.autoUpdateNotes,
			showAdvancedFields: this.data.showAdvancedFields,
		});
	}

	/**
	 * Merges a config in rather than replacing: importing someone's presets should add
	 * to yours, not delete the ones they happen not to have.
	 */
	async importConfig(json: string): Promise<{ added: number; replaced: number }> {
		const bundle = parseConfig(json);
		const { presets, added, replaced } = mergePresets(this.data.presets, bundle.presets);

		this.data.presets = presets;
		if (bundle.preferences.showGridInPreview !== undefined) {
			this.data.showGridInPreview = bundle.preferences.showGridInPreview;
		}
		const mode = bundle.preferences.editorMode;
		if (mode === "modal" || mode === "window" || mode === "tab") {
			this.data.editorMode = mode;
		}
		if (bundle.preferences.autoUpdateNotes !== undefined) {
			this.data.autoUpdateNotes = bundle.preferences.autoUpdateNotes;
		}
		if (bundle.preferences.showAdvancedFields !== undefined) {
			this.data.showAdvancedFields = bundle.preferences.showAdvancedFields;
		}

		await this.save();
		return { added, replaced };
	}

	async exportBundle(id: string): Promise<string> {
		return this.exportLayouts([id], this.get(id)?.id ?? id);
	}

	/**
	 * The chosen layouts as one file. Nested dependencies come along once, and so do
	 * the saved styles and pictures they use. Fonts don't: they belong to Anvil-Tools,
	 * which exports them as font packages. A layout names its fonts, and shows its
	 * fallback until they're installed.
	 */
	async exportLayouts(ids: string[], primary = ""): Promise<string> {
		const bundle = buildBundle(ids, (t) => this.get(t), primary);
		const styles = stylesUsedBy(Object.values(bundle.templates), this.data.savedStyles);
		if (styles.length > 0) {
			bundle.formatVersion = BUNDLE_FORMAT_WITH_STYLES;
			bundle.styles = styles;
		}

		const images: BundledImage[] = [];
		for (const { file, refs } of this.imagesFor(ids)) {
			images.push({ file: file.name, refs, data: toBase64(await this.app.vault.readBinary(file)) });
		}
		if (images.length > 0) {
			bundle.formatVersion = BUNDLE_FORMAT_WITH_IMAGES;
			bundle.images = images;
		}
		return JSON.stringify(bundle, null, 2);
	}

	/**
	 * The vault pictures exporting these layouts would carry, each file once with every
	 * reference that names it. A reference to a file that is not there is left out: the
	 * layout shows the same "not found" box in the other vault as it does here.
	 */
	imagesFor(ids: string[]): Array<{ file: TFile; refs: string[] }> {
		const bundle = buildBundle(ids, (t) => this.get(t));
		const templates = Object.values(bundle.templates);
		const byPath = new Map<string, { file: TFile; refs: string[] }>();
		for (const ref of imageRefsIn(templates, stylesUsedBy(templates, this.data.savedStyles))) {
			const file = this.vaultImage(ref);
			if (!file) continue;
			const entry = byPath.get(file.path) ?? { file, refs: [] };
			entry.refs.push(ref);
			byPath.set(file.path, entry);
		}
		return Array.from(byPath.values());
	}

	/**
	 * The vault file a picture reference names, found the way the renderer finds it —
	 * a bare file name works as it would in a wikilink — or null.
	 */
	private vaultImage(ref: string): TFile | null {
		const value = stripEmbedSyntax(ref);
		if (!value || /^(https?:|data:|app:|file:)/i.test(value)) return null;
		const file =
			this.app.metadataCache.getFirstLinkpathDest(value, "") ??
			this.app.vault.getAbstractFileByPath(normalizePath(value));
		// Pictures only: a bare name can also find a note, and an export must never
		// carry a note's text off as though it were a picture.
		return file instanceof TFile && isImageFile(file) ? file : null;
	}

	/**
	 * Anvil-Tools' fonts these layouts use, by family name as installed: the other
	 * vault needs them too, and they don't travel in the export.
	 */
	fontsNamedBy(ids: string[]): string[] {
		const bundle = buildBundle(ids, (t) => this.get(t));
		const templates = Object.values(bundle.templates);
		const named = familiesNamedBy(templates, stylesUsedBy(templates, this.data.savedStyles));
		return this.installedFonts()
			.map((f) => f.family)
			.filter((family) => named.has(family.toLowerCase()));
	}

	/**
	 * Saves an export into the vault rather than the clipboard: a layout carrying
	 * pictures is too large to paste comfortably, and a file can be sent as it is.
	 */
	async saveExport(json: string, name: string, extension = ".layout.json"): Promise<string> {
		const safe = name.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "Layouts";
		const bytes = new TextEncoder().encode(json);
		return this.writeUnique(
			this.exportFolder(),
			`${safe}${extension}`,
			bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
		);
	}

	/**
	 * Imports a bundle. Layouts already present unchanged are skipped, so re-importing
	 * a backup is a no-op; ones whose id collides but whose content differs are kept
	 * under a new id, because silently overwriting is what could destroy work.
	 */
	async importBundle(json: string): Promise<{
		added: string[];
		skipped: string[];
		renamed: string[];
		fontsAdded: string[];
		fontsKept: string[];
		/** Families an older export carried that Anvil-Tools wasn't there to install. */
		fontsSkipped: string[];
		stylesAdded: string[];
		imagesAdded: number;
		colorsAdded: string[];
		/** original id -> the id it was stored under. */
		renames: Map<string, string>;
		/** Sites the arriving layouts load pictures from. */
		remoteHosts: string[];
	}> {
		const bundle = parseBundle(json);
		// Every font and picture is decoded before anything is written, so one that
		// can't be read stops the import before it has changed anything.
		for (const item of [...(bundle.fonts ?? []), ...(bundle.images ?? [])]) {
			try {
				fromBase64(item.data);
			} catch {
				throw new Error("a font or picture in this export is damaged, so nothing was imported.");
			}
		}
		const plan = planImport(this.allTemplates(), bundle);
		const { added: fontsAdded, kept: fontsKept, skipped: fontsSkipped } = await this.importFonts(bundle.fonts ?? []);

		// Styles before layouts: a style kept under a new id has to be followed by the
		// layouts that use it.
		const styles = planStyleImport(this.data.savedStyles, bundle.styles ?? []);
		remapStyles(plan.add, styles.renamed);

		// Pictures before storing anything else: the layouts and styles arriving have to
		// point at wherever each picture ends up.
		const imagesAdded = await this.importImages(bundle.images ?? [], plan.add, styles.add);

		this.data.savedStyles.push(...styles.add);

		// Palette colors the arriving layouts name and this vault lacks, from the
		// colors they were made with.
		const colors = missingColors(plan.add, styles.add, this.palette.colors());
		if (colors.length > 0) {
			try {
				await this.palette.merge(colors);
			} catch (error) {
				// A palette from a newer version isn't written: the layouts show their fallbacks.
				console.error("Anvil-Layouts: adding imported colors to the palette failed", error);
			}
		}

		for (const template of plan.add) {
			const index = this.data.templates.findIndex((t) => t.id === template.id);
			if (index === -1) this.data.templates.push(template);
			else this.data.templates[index] = template;
		}

		await this.save();
		for (const template of plan.add) this.notifyTemplateChanged(template.id);

		return {
			added: plan.add.map((t) => t.id),
			skipped: plan.skipped,
			renamed: Array.from(plan.renamed.values()),
			renames: plan.renamed,
			remoteHosts: remoteHostsIn([...plan.add, ...styles.add]),
			fontsAdded,
			fontsKept,
			fontsSkipped,
			stylesAdded: styles.add.map((s) => s.name),
			imagesAdded,
			colorsAdded: colors.map((c) => c.name),
		};
	}

	/**
	 * Downloads the sample layouts this version was built with and installs them:
	 * pictures into the chosen folder, then the layouts, then the notes that use
	 * them. A file already at a path is kept, and the layouts go through the ordinary
	 * import, so a layout you changed is never overwritten.
	 */
	async installSamples(folder: string): Promise<SampleReport> {
		const version = this.manifest.version;
		if (SAMPLE_FILES.length === 0) throw new Error("this build has no samples to install.");
		// Checked against the fingerprints this very build took, so a file that isn't
		// the one published with this version is refused, and nothing is installed.
		const entries = await Promise.all(
			SAMPLE_FILES.map(async ([path, hash]): Promise<SampleFile> => {
				const response = await requestUrl({ url: sampleFileUrl(version, path), throw: false });
				if (response.status === 404) throw new Error(`no samples are published for version ${version}.`);
				if (response.status >= 400) throw new Error(`GitHub answered with status ${response.status}.`);
				if ((await sha256Hex(response.arrayBuffer)) !== hash) {
					throw new Error("the samples downloaded don't match the ones published with this version, so nothing was installed.");
				}
				return { path, data: new Uint8Array(response.arrayBuffer) };
			})
		);
		const plan = planSamples(entries, folder);

		const report: SampleReport = {
			written: 0,
			kept: [],
			layoutsAdded: [],
			layoutsSkipped: [],
			layoutsRenamed: [],
			stylesAdded: [],
			colorsAdded: [],
		};

		const write = async (entry: { path: string; data: Uint8Array }): Promise<void> => {
			const path = normalizePath(entry.path);
			if (this.app.vault.getAbstractFileByPath(path)) {
				report.kept.push(path);
				return;
			}
			await this.ensureFolder(path.slice(0, path.lastIndexOf("/")));
			const { data } = entry;
			await this.app.vault.createBinary(
				path,
				data.slice().buffer
			);
			report.written++;
		};

		// Pictures first: a layout carrying a picture that is already at the path it
		// names keeps pointing there rather than copying it to the Images folder.
		for (const file of plan.files) await write(file);
		// A sample layout kept under a new id, because one of yours had its name, is the
		// one the sample notes are pointed at: otherwise they would show yours.
		const renames = new Map<string, string>();
		for (const json of plan.layouts) {
			const result = await this.importBundle(json);
			for (const [from, to] of result.renames) renames.set(from, to);
			report.layoutsAdded.push(...result.added);
			report.layoutsSkipped.push(...result.skipped);
			report.layoutsRenamed.push(...result.renamed);
			report.stylesAdded.push(...result.stylesAdded);
			report.colorsAdded.push(...result.colorsAdded);
		}
		const decoder = new TextDecoder("utf-8");
		const encoder = new TextEncoder();
		for (const note of plan.notes) {
			const data = renames.size
				? encoder.encode(relinkLayouts(decoder.decode(note.data), renames))
				: note.data;
			await write({ path: note.path, data });
		}
		return report;
	}

	/**
	 * Stores the pictures an export carried, and points the arriving layouts and
	 * styles at them. Returns how many files were written.
	 *
	 * A reference that already finds the very same picture in this vault is left as
	 * it is — so importing your own backup writes nothing. Otherwise the picture goes
	 * into the Images folder, beside any it already holds: a different picture by the
	 * same name gets a new name rather than replacing it.
	 */
	private async importImages(
		images: BundledImage[],
		templates: LayoutTemplate[],
		styles: SavedStyle[]
	): Promise<number> {
		const moved = new Map<string, string>();
		const folder = this.imageFolder();
		const there = this.app.vault.getAbstractFileByPath(folder);
		const before = new Set(there instanceof TFolder ? there.children.map((f) => f.path) : []);
		const written = new Set<string>();

		for (const image of images) {
			const bytes = fromBase64(image.data);
			let stored: string | null = null;
			for (const ref of image.refs) {
				const here = this.vaultImage(ref);
				if (here && sameBytes(await this.app.vault.readBinary(here), bytes)) continue;
				if (stored === null) {
					const name =
						safeFileName(image.file || stripEmbedSyntax(ref).split("/").pop() || "") || "image";
					// The same picture already in the folder is reused rather than copied.
					stored = await this.writeUnique(folder, name, bytes);
					if (!before.has(stored)) written.add(stored);
				}
				moved.set(ref, stored);
			}
		}

		remapImageRefs(templates, styles, moved);
		return written.size;
	}

	/**
	 * Fonts an export made before 2.0 carried: handed to Anvil-Tools' Import fonts tool, which
	 * installs them unless it has them already, and never over a font of its own.
	 * Without it, they're skipped, and the import names them.
	 */
	private async importFonts(
		fonts: BundledFont[]
	): Promise<{ added: string[]; kept: string[]; skipped: string[] }> {
		const families = Array.from(new Set(fonts.map((f) => f.family)));
		if (fonts.length === 0) return { added: [], kept: [], skipped: [] };
		const tools = this.tools;
		const result = tools?.installFonts
			? await tools.installFonts(
					fonts.map((font) => ({
						family: font.family,
						weight: font.weight,
						style: font.style === "italic" ? "italic" : "normal",
						embedding: font.embedding,
						fileName: font.file || `${font.family}.woff2`,
						data: fromBase64(font.data),
					}))
				)
			: null;
		if (!result) return { added: [], kept: [], skipped: families };
		return { added: result.added, kept: result.kept, skipped: [] };
	}
}

/** The plugin settings a plain control edits, by key. */
type ControlKey = "editorMode" | "autoUpdateNotes" | "folder";

/**
 * Settings, described as definitions so that Obsidian can draw them and find them
 * in its settings search. Rows with buttons are drawn by their own `render`; after
 * a change that adds or removes rows, `update()` draws the tab again. Rows in the
 * lists carry their item's id, since two layouts or colors can share a name.
 */
/**
 * Marks each settings group as a card, bordered as in every Anvil plugin's settings.
 * A group with no heading continues the one above it, so it is marked to sit close
 * to it, and the one above is marked as joined to it.
 */
function asCards(items: SettingDefinitionItem[]): SettingDefinitionItem[] {
	const isGroup = (item: SettingDefinitionItem | undefined): item is SettingDefinitionItem & { type: "group" | "list"; heading?: string } =>
		item !== undefined && "type" in item && (item.type === "group" || item.type === "list");
	return items.map((item, index) => {
		if (!isGroup(item)) return item;
		if (!item.heading) return { ...item, cls: "al-settings-card-continued" };
		const next = items[index + 1];
		const joined = isGroup(next) && !next.heading;
		return { ...item, cls: joined ? "al-settings-card-joined" : "al-settings-card" };
	});
}

class AnvilLayoutsSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: AnvilLayoutsPlugin) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
		if (key === "folder") return anvilFolder(this.plugin.data.folder);
		return this.plugin.data[key as ControlKey];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const data = this.plugin.data;
		switch (key as ControlKey) {
			case "editorMode":
				data.editorMode = value as EditorMode;
				break;
			case "autoUpdateNotes":
				data.autoUpdateNotes = value === true;
				break;
			case "folder":
				// Saved, and moved, by the plugin: perhaps in Anvil-Tools.
				await this.plugin.setAnvilFolder(value);
				return;
		}
		await this.plugin.save();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return asCards([
			{
				type: "group",
				heading: "Editor",
				items: [
					{
						name: "Open the editor as",
						desc:
							"A dialog sits over the workspace and closes when you are done. A window " +
							"can sit beside the note you are styling. A tab sits among your notes. " +
							"Always a tab on mobile.",
						control: {
							type: "dropdown",
							key: "editorMode",
							options: {
								modal: "A dialog over Obsidian",
								window: "A separate window",
								tab: "A tab",
							},
						},
					},
					{
						name: "Update notes without asking",
						desc:
							"Saving a layout can change what its notes should say — block names they " +
							"type into, the list of properties it reads, and the order the blocks are " +
							"listed in. Off, you are asked once per save; on, it just happens.",
						control: { type: "toggle", key: "autoUpdateNotes" },
					},
				],
			},
			{
				type: "group",
				heading: "Layouts",
				items: [
					{
						name: "New layout",
						desc: "Opens the editor on a new layout, blank or from a starter. It is saved when you press Save.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn
									.setButtonText("New layout")
									.setCta()
									.onClick(() => void this.plugin.openNewLayout())
							);
						},
					},
					{
						name: "Export selected layouts",
						desc:
							"Choose which layouts to export, as one file. To copy just one to the " +
							"clipboard, use Export on it below.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Export…").onClick(() => {
									new ExportModal(this.app, this.plugin).open();
								})
							);
						},
					},
					{
						name: "Import layouts",
						desc:
							"Takes a single layout or a whole package. Layouts you already have, " +
							"unchanged, are left alone.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Import…").onClick(() => {
									new ImportModal(this.app, this.plugin, () => this.update()).open();
								})
							);
						},
					},
					{
						name: "Sample layouts",
						desc:
							"Four finished layouts with a note using each: a recipe card, a Pathfinder " +
							"statblock, a magazine feature and an encyclopedia article. Downloaded " +
							"from GitHub into a folder you choose.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Install…").onClick(() => {
									new SamplesModal(this.app, this.plugin, () => this.update()).open();
								})
							);
						},
					},
				],
			},
			{
				type: "list",
				heading: "Your layouts",
				emptyState: "No layouts yet. New layout, above, starts one.",
				items: this.plugin.allTemplates().map((template) => this.layoutRow(template)),
			},
			{
				type: "list",
				heading: "Saved styles",
				emptyState:
					"None yet. In the layout editor, style a block, then use Save as new style under " +
					"Saved style to reuse that look on other blocks.",
				items: [...this.plugin.data.savedStyles]
					.sort((a, b) => a.name.localeCompare(b.name))
					.map((style) => this.savedStyleRow(style)),
			},
			{
				type: "list",
				heading: "Saved presets",
				emptyState:
					"No saved presets yet. In the layout editor, use the bookmark beside any " +
					"style field to save its current value.",
				items: this.presetRows(),
			},
			{
				type: "list",
				heading: "Colors",
				emptyState:
					"Named colors every color field offers, at the top of its picker, in every Anvil " +
					"plugin. Change one here and everything using it follows.",
				addItem: this.plugin.palette.readOnly
					? undefined
					: {
							name: "Add color",
							action: () => {
								void this.plugin.palette.add("New color", "#888888").then(() => this.update());
							},
						},
				items: [
					...(this.plugin.palette.readOnly
						? [
								{
									name: "Saved by a newer version",
									desc: "An Anvil plugin newer than this one saved these colors. Update Anvil-Layouts to change them.",
								},
							]
						: []),
					...this.plugin.palette.colors().map((color) => this.colorRow(color)),
				],
			},
			{
				type: "group",
				heading: "Files and fonts",
				items: [
					{
						name: "Use Anvil folder location from Anvil-Tools settings",
						desc: this.useToolsFolderDesc(),
						render: (setting) => {
							const unavailable = this.plugin.toolsFolderUnavailable();
							setting.addToggle((toggle) =>
								toggle
									.setValue(this.plugin.data.useToolsFolder)
									.setDisabled(unavailable !== null)
									.onChange(async (on) => {
										await this.plugin.setUseToolsFolder(on);
										this.update();
									})
							);
							if (unavailable) setting.settingEl.addClass("al-setting-unavailable");
						},
					},
					{
						name: "Anvil folder",
						desc: this.plugin.followsTools()
							? "Anvil-Tools' folder, shared by every Anvil plugin that uses it: changing it here changes " +
								"it there. Anvil-Layouts keeps exports in its Exports folder, pictures that come with " +
								"imported layouts in Images, and samples in Samples. Changing it moves Images and Samples."
							: "Anvil-Layouts keeps exports in its Exports folder, pictures that come with imported " +
								"layouts in Images, and samples in Samples. Changing it moves Images and Samples. " +
								"Files you put elsewhere stay there.",
						control: { type: "folder", key: "folder", placeholder: DEFAULT_ANVIL_FOLDER, includeRoot: false },
					},
					{
						name: "Fonts",
						desc: this.fontsDesc(),
						render: (setting) => {
							if (this.plugin.data.fonts.length === 0) return;
							setting.addButton((btn) =>
								btn
									.setButtonText("Hand over to Anvil-Tools")
									.setCta()
									.setDisabled(!this.plugin.tools?.installFonts || !this.plugin.tools.isOn(TOOLS_MODULES.fonts))
									.onClick(async () => {
										btn.setDisabled(true);
										const result = await this.plugin.handOverFonts();
										if (!result) {
											new Notice("Anvil-Tools' Import fonts tool needs to be on to take the fonts.");
										} else {
											const parts = [
												result.added.length ? `Anvil-Tools now has ${result.added.join(", ")}` : "",
												result.kept.length
													? `it already has a different ${result.kept.join(", ")}, so those files stay here`
													: "",
												result.missing.length ? `${result.missing.length === 1 ? "1 file wasn't" : `${result.missing.length} files weren't`} found` : "",
											].filter(Boolean);
											new Notice(parts.length ? `${parts.join("; ")}.` : "Nothing to hand over.", 10000);
										}
										this.update();
									})
							);
						},
					},
				],
			},
			{
				type: "group",
				heading: "Configuration",
				items: [
					{
						name: "Export config",
						desc:
							"Saves your saved presets and editor preferences as a .config.json file in the " +
							"Exports folder under the Anvil folder. Layouts are exported separately, above.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Export").onClick(async () => {
									try {
										const path = await this.plugin.saveConfig();
										new Notice(`Config saved to ${path}.`);
									} catch (err) {
										new Notice(`Couldn't save: ${err instanceof Error ? err.message : String(err)}`);
									}
								})
							);
						},
					},
					{
						name: "Import config",
						desc: "Merges into what you already have — nothing of yours is removed.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Import…").onClick(() => {
									new ImportConfigModal(this.app, this.plugin, () => this.update()).open();
								})
							);
						},
					},
				],
			},
		]);
	}

	/** A layout, with Edit, Export and Delete. */
	private layoutRow(template: LayoutTemplate): SettingDefinition {
		return {
			id: template.id,
			name: template.name,
			desc: template.id + (template.description ? ` — ${template.description}` : ""),
			render: (setting) => {
				setting.addButton((btn) =>
					btn
						.setButtonText("Edit")
						.setTooltip("Open this layout in the editor")
						.onClick(() => void this.plugin.openEditor(template.id))
				);

				setting.addButton((btn) =>
					btn
						.setButtonText("Export")
						.setTooltip("Copy this layout to the clipboard, with any layouts and pictures it uses")
						.onClick(async () => {
							await navigator.clipboard.writeText(await this.plugin.exportBundle(template.id));
							const pictures = pictureCount(this.plugin.imagesFor([template.id]).length);
							const fonts = nameList(this.plugin.fontsNamedBy([template.id]));
							new Notice(
								`Copied "${template.name}" to the clipboard` +
									(pictures ? `, with ${pictures}.` : ".") +
									(fonts ? ` It uses ${fonts}: the other vault needs them in Anvil-Tools' Import fonts tool.` : "")
							);
						})
				);

				setting.addButton((btn) =>
					btn
						.setButtonText("Delete")
						.setTooltip("Delete this layout")
						.setDestructive()
						.onClick(async () => {
							if (!setting.settingEl.win.confirm(`Delete the layout “${template.name}”? Notes using it show an error until it's back.`)) return;
							const data = this.plugin.data;
							data.templates = data.templates.filter((t) => t.id !== template.id);
							delete data.previewNotes[template.id];
							data.starterIds = data.starterIds.filter((id) => id !== template.id);
							await this.plugin.save();
							this.update();
						})
				);
			},
		};
	}

	/**
	 * A saved style: where it is used, a name that can be changed in place, and
	 * Delete — which copies the style into the blocks using it, so no note changes.
	 * Styles are made in the editor, from a block's look.
	 */
	private savedStyleRow(style: SavedStyle): SettingDefinition {
		const uses = this.plugin.savedStyleUses(style.id);
		const settings = Object.keys(style.style).length;
		const where =
			uses.blocks === 0
				? "Not used by any saved layout"
				: `Used by ${uses.blocks} block${uses.blocks === 1 ? "" : "s"} in ${uses.layouts.join(", ")}`;

		return {
			id: style.id,
			name: style.name,
			desc: `${where} · ${settings} setting${settings === 1 ? "" : "s"}`,
			render: (setting) => {
				setting.addText((t) => {
					t.setValue(style.name);
					t.inputEl.setAttr("aria-label", "Style name");
					// Renamed on leaving the box, not per keystroke: the name is shown in every
					// block's list, and half a name is no use there.
					t.inputEl.addEventListener("change", () => {
						void this.plugin.renameSavedStyle(style.id, t.getValue()).then(() => this.update());
					});
				});
				setting.addButton((btn) =>
					btn
						.setButtonText("Delete")
						.setDestructive()
						.onClick(async () => {
							if (uses.blocks > 0) {
								const ok = setting.settingEl.win.confirm(
									`Delete the style “${style.name}”? The ${countOf(uses.blocks, "block")} using it ` +
										"keep their look: its settings are copied into each of them."
								);
								if (!ok) return;
							}
							await this.plugin.deleteSavedStyle(style.id);
							this.update();
						})
				);
			},
		};
	}

	/** A palette color: its name, its color, where it is used, and Delete. */
	private colorRow(color: PaletteColor): SettingDefinition {
		const uses = this.plugin.paletteColorUses(color.id);
		return {
			id: color.id,
			name: color.name,
			desc:
				uses.settings === 0
					? "Not used by any saved layout or style"
					: `Used ${uses.settings} time${uses.settings === 1 ? "" : "s"}` +
						(uses.layouts.length ? ` in ${uses.layouts.join(", ")}` : " in saved styles"),
			render: (setting) => {
				drawPaletteRow(setting, this.plugin.palette, color, {
					confirmDelete: () =>
						uses.settings === 0 ||
						setting.settingEl.win.confirm(
							`Delete the color “${color.name}”? Everything using it keeps its look: ` +
								"the color is written into each setting instead."
						),
					changed: () => this.update(),
				});
			},
		};
	}

	/** What the Anvil-Tools folder row says, with why it's grayed out when it is. */
	private useToolsFolderDesc(): string {
		const unavailable = this.plugin.toolsFolderUnavailable();
		const base =
			"On, Anvil-Layouts uses the Anvil folder set in Anvil-Tools, and changing it here changes it " +
			"for every Anvil plugin. Off, Anvil-Layouts keeps a folder of its own, and its own colors, " +
			"apart from the other Anvil plugins'.";
		return unavailable ? `${base} ${unavailable} Until then, the folder below is used as it is.` : base;
	}

	/** What the Fonts row says: where fonts are now, and any kept from before 2.0. */
	private fontsDesc(): DocumentFragment {
		const kept = this.plugin.data.fonts;
		const families = Array.from(new Set(kept.map((f) => f.family)));
		return createFragment((frag) => {
			frag.appendText(
				"Fonts belong to Anvil-Tools: import them with its Import fonts tool, and choose them " +
					"under Font in the editor. A layout names its fonts and shows its fallback font " +
					"until they're installed."
			);
			if (families.length === 0) return;
			frag.createDiv({
				cls: "al-warning",
				text:
					`Imported here before 2.0: ${families.join(", ")}. ` +
					(this.plugin.tools?.installFonts
						? "Hand them over so Anvil-Tools keeps them; their files here then go to the trash."
						: "Install Anvil-Tools 0.2 or later and turn on its Import fonts tool to hand them over. " +
							"Until then, layouts show them in their fallback font."),
			});
		});
	}

	/**
	 * Saved presets, grouped by the field they belong to. Listing them here is the only
	 * place they can be reviewed as a set — in the editor each field only ever sees
	 * its own.
	 */
	private presetRows(): SettingDefinition[] {
		const rows: SettingDefinition[] = [];
		for (const [fieldKey, presets] of presetGroups(this.plugin.data.presets)) {
			const label = HELP[fieldKey as HelpKey]?.title ?? fieldKey;
			for (const preset of presets) {
				rows.push({
					id: `${preset.field}:${preset.label}`,
					name: preset.label,
					desc: `${label} — ${preset.value}`,
					render: (setting) => {
						setting.addExtraButton((btn) =>
							btn
								.setIcon("trash-2")
								.setTooltip("Forget this preset")
								.onClick(async () => {
									this.plugin.data.presets = removePreset(
										this.plugin.data.presets,
										preset.field,
										preset.label
									);
									await this.plugin.save();
									this.update();
								})
						);
					},
				});
			}
		}
		return rows;
	}
}

/**
 * A file name safe on every system the vault may sync to: no folders, and none of
 * the characters Windows refuses.
 */
function safeFileName(name: string): string {
	return name.replace(/[\\/:*?"<>|]/g, "").trim();
}

/**
 * The sites these layouts and styles load pictures from. Every note showing one
 * contacts the site, which learns when it was opened: worth knowing before it lands.
 */
function remoteHostsIn(items: Array<LayoutTemplate | SavedStyle>): string[] {
	const hosts = new Set<string>();
	for (const match of JSON.stringify(items).matchAll(/https?:\/\/([^/\s"'()\\]+)/gi)) {
		hosts.add(match[1].toLowerCase());
	}
	return Array.from(hosts).sort();
}

/** "1 picture", "3 pictures"; empty for none. */
/** "1 layout", "3 layouts": a count with its noun, plural when it should be. */
function countOf(count: number, noun: string): string {
	return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function pictureCount(count: number): string {
	return count === 0 ? "" : `${count} picture${count === 1 ? "" : "s"}`;
}

/** "2.4 MB", or "180 KB" under one. */
function megabytes(bytes: number): string {
	return bytes >= 1024 * 1024
		? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
		: `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "A", "A and B", "A, B and C", for notices. Empty when there are none. */
function nameList(list: string[]): string {
	const names = Array.from(new Set(list));
	if (names.length <= 1) return names.join("");
	return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Grouped by field, because that is how they are offered in the editor. */
function presetGroups(presets: CustomPreset[]): Map<string, CustomPreset[]> {
	const groups = new Map<string, CustomPreset[]>();
	for (const preset of presets) {
		const list = groups.get(preset.field) ?? [];
		list.push(preset);
		groups.set(preset.field, list);
	}
	return groups;
}

/**
 * Asked as one question rather than reported as a result.
 *
 * The only skip worth a dialog is the one the user can clear from here, so that is
 * what the wording is about; anything else is listed underneath and needs no decision.
 */
class FoldReportModal extends Modal {
	constructor(
		app: App,
		private plugin: AnvilLayoutsPlugin,
		private editor: Editor,
		private result: { folded: FoldOutcome[]; skipped: FoldOutcome[] }
	) {
		super(app);
	}

	onOpen(): void {
		const { folded, skipped } = this.result;
		const fixable = skipped.filter((s) => s.reason === NEEDS_TEXT_FALLBACK);
		const rest = skipped.filter((s) => s.reason !== NEEDS_TEXT_FALLBACK);

		if (folded.length > 0) {
			this.contentEl.createEl("p", {
				text: `Moved into the layout block: ${folded
					.map((f) => `"${f.heading}"`)
					.join(", ")}.`,
			});
		}

		if (fixable.length > 0) this.askAboutFixable(fixable);
		else this.titleEl.setText("Some sections weren't moved");

		if (rest.length > 0) {
			this.contentEl.createEl("p", {
				cls: "al-fold-aside",
				text: fixable.length > 0 ? "Also left alone:" : "Left alone:",
			});
			const list = this.contentEl.createEl("ul", { cls: "al-fold-list" });
			for (const item of rest) {
				list.createEl("li", { text: `"${item.heading}" — ${item.reason}` });
			}
		}

		if (fixable.length === 0) {
			new Setting(this.contentEl).addButton((btn) =>
				btn.setButtonText("OK").setCta().onClick(() => this.close())
			);
		}
	}

	/** The question, and the button that answers it. */
	private askAboutFixable(fixable: FoldOutcome[]): void {
		const one = fixable.length === 1;

		this.titleEl.setText(
			one
				? `Move "${fixable[0].heading}" into the layout block?`
				: `Move ${fixable.length} sections into the layout block?`
		);

		this.contentEl.createEl("p", {
			text: one
				? `The "${fixable[0].block}" block shows a fixed message whenever its heading ` +
					"is missing, and moving the section removes that heading."
				: "These blocks show a fixed message whenever their heading is missing, and " +
					"moving a section removes that heading.",
		});

		if (!one) {
			const list = this.contentEl.createEl("ul", { cls: "al-fold-list" });
			for (const item of fixable) {
				list.createEl("li", { text: `"${item.heading}" → the "${item.block}" block` });
			}
		}

		this.contentEl.createEl("p", {
			text: one
				? "Change the block to show your moved text?"
				: "Change them to show your moved text?",
		});

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((btn) =>
				btn
					.setButtonText(one ? "Change it and move" : "Change them and move")
					.setCta()
					.onClick(async () => {
						await this.plugin.useTextFallback(fixable);
						const again = foldSections(this.editor.getValue(), (id) =>
							this.plugin.get(id)
						);
						if (again.folded.length > 0) this.editor.setValue(again.text);
						this.close();
						new Notice(
							`Moved ${countOf(again.folded.length, "section")} into the layout block.`
						);
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class ImportConfigModal extends Modal {
	private value = "";

	constructor(
		app: App,
		private plugin: AnvilLayoutsPlugin,
		private onDone: () => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText("Import config");
		this.contentEl.createEl("p", {
			text:
				"Choose a saved .config.json file, or paste a config. Presets merge into yours, " +
				"and a preset of the same name on the same field is updated rather than duplicated.",
		});

		const input = this.contentEl.createEl("textarea", {
			cls: "al-import-textarea",
			attr: { placeholder: "Paste config JSON here…", rows: "14" },
		});
		input.addEventListener("input", () => (this.value = input.value));

		new Setting(this.contentEl)
			.addButton((btn) =>
				btn.setButtonText("Choose file…").onClick(async () => {
					const [file] = await chooseFiles(this.contentEl.doc, ".json", false);
					if (!file) return;
					this.value = await file.text();
					input.value = this.value;
				})
			)
			.addButton((btn) =>
				btn
					.setButtonText("Import")
					.setCta()
					.onClick(async () => {
						try {
							const { added, replaced } = await this.plugin.importConfig(this.value);
							new Notice(
								`Imported ${countOf(added, "new preset")}, updated ${replaced}.`
							);
							this.close();
							this.onDone();
						} catch (err) {
							new Notice(
								`Import failed: ${err instanceof Error ? err.message : String(err)}`
							);
						}
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/**
 * Picks which layouts to export.
 *
 * Nested layouts are not listed separately: exporting one that links another has to
 * include it or the export arrives broken, so it comes along whether or not it was
 * checked. Listing it as an independent choice would suggest it could be left out.
 */
class ExportModal extends Modal {
	private chosen = new Set<string>();

	constructor(app: App, private plugin: AnvilLayoutsPlugin) {
		super(app);
	}

	onOpen(): void {
		const templates = this.plugin.allTemplates();
		this.titleEl.setText("Export layouts");

		if (templates.length === 0) {
			this.contentEl.createEl("p", { text: "There are no layouts to export yet." });
			return;
		}

		this.contentEl.createEl("p", {
			text:
				"Check the layouts to export. Any layout nested inside one you choose comes " +
				"along with it.",
		});

		// Everything checked to begin with: the old button exported the lot, and that is
		// still the common case. Uncheck what you do not want.
		for (const template of templates) this.chosen.add(template.id);

		const rows = new Map<string, ToggleComponent>();

		// Buttons rather than an "all" toggle, which would have to show three states —
		// all, none, some — and whose own setValue fires its change handler, so keeping
		// it in step with the rows would clear them.
		const setAll = (value: boolean): void => {
			for (const [id, row] of rows) {
				row.setValue(value);
				if (value) this.chosen.add(id);
				else this.chosen.delete(id);
			}
			update();
		};

		const selectAll = new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Select all").onClick(() => setAll(true)))
			.addButton((btn) => btn.setButtonText("Select none").onClick(() => setAll(false)));
		selectAll.settingEl.addClass("al-export-all");

		for (const template of templates) {
			new Setting(this.contentEl)
				.setName(template.name)
				.setDesc(template.id)
				.addToggle((toggle) => {
					toggle.setValue(true).onChange((value) => {
						if (value) this.chosen.add(template.id);
						else this.chosen.delete(template.id);
						update();
					});
					rows.set(template.id, toggle);
				});
		}

		const fontsNote = this.contentEl.createEl("p", { cls: "setting-item-description" });

		const chosenIds = (): string[] =>
			templates.map((t) => t.id).filter((id) => this.chosen.has(id));

		let copy: ButtonComponent;
		let save: ButtonComponent;
		new Setting(this.contentEl)
			.addButton((btn) => {
				save = btn
					.setButtonText("Save to vault")
					.setTooltip(`Writes a .layout.json file into ${this.plugin.exportFolder()}`)
					.onClick(async () => {
						const ids = chosenIds();
						const name =
							ids.length === 1
								? this.plugin.get(ids[0])?.name ?? ids[0]
								: `Layouts ${new Date().toISOString().slice(0, 10)}`;
						try {
							const path = await this.plugin.saveExport(
								await this.plugin.exportLayouts(ids),
								name
							);
							new Notice(`Saved ${countOf(ids.length, "layout")} to ${path}.`);
							this.close();
						} catch (err) {
							new Notice(
								`Couldn't save: ${err instanceof Error ? err.message : String(err)}`
							);
						}
					});
			})
			.addButton((btn) => {
				copy = btn
					.setButtonText("Copy")
					.setCta()
					.onClick(async () => {
						const ids = chosenIds();
						await navigator.clipboard.writeText(await this.plugin.exportLayouts(ids));
						new Notice(`Copied ${countOf(ids.length, "layout")} to the clipboard.`);
						this.close();
					});
			});

		// Nothing checked is not an export, so the buttons say so rather than producing an
		// empty package.
		const update = (): void => {
			const count = this.chosen.size;
			copy.setButtonText(count === 0 ? "Nothing selected" : `Copy ${countOf(count, "layout")}`);
			copy.setDisabled(count === 0);
			save.setDisabled(count === 0);

			const fonts = nameList(this.plugin.fontsNamedBy(chosenIds()));
			const images = this.plugin.imagesFor(chosenIds());
			const size = images.reduce((sum, image) => sum + image.file.stat.size, 0);
			const notes = [
				images.length
					? `Includes ${pictureCount(images.length)} (${megabytes(size)}), which make an export ` +
						"large, so saving it to the vault may be easier than copying it."
					: "",
				fonts
					? `Uses ${fonts}. Fonts don't travel in a layout export: export them from ` +
						"Anvil-Tools' Import fonts tool for the other vault."
					: "",
			].filter(Boolean);
			fontsNote.setText(notes.join(" "));
		};
		update();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class ImportModal extends Modal {
	private value = "";
	private busy = false;

	constructor(
		app: App,
		private plugin: AnvilLayoutsPlugin,
		private onDone: () => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText("Import layouts");
		this.contentEl.createEl("p", {
			text:
				"Paste a single layout or a whole package. Nested layouts come along with " +
				"it, and anything you already have unchanged is skipped.",
		});

		const input = this.contentEl.createEl("textarea", {
			cls: "al-import-textarea",
			attr: { placeholder: "Paste exported layout JSON here…", rows: "14" },
		});
		input.addEventListener("input", () => (this.value = input.value));

		new Setting(this.contentEl)
			.addButton((btn) =>
				btn.setButtonText("Choose file…").onClick(async () => {
					const [file] = await chooseFiles(this.contentEl.doc, ".json", false);
					if (!file) return;
					this.value = await file.text();
					// A layout carrying fonts runs to megabytes, which a text box would
					// struggle to show; the file's name says what was loaded.
					input.value =
						this.value.length > 200_000 ? `(${file.name} — ready to import)` : this.value;
				})
			)
			.addButton((btn) =>
				btn
					.setButtonText("Import")
					.setCta()
					.onClick(async () => {
						// A second click while the first is still writing would import twice.
						if (this.busy) return;
						this.busy = true;
						btn.setDisabled(true);
						try {
							const {
								added,
								skipped,
								renamed,
								fontsAdded,
								fontsKept,
								fontsSkipped,
								stylesAdded,
								imagesAdded,
								colorsAdded,
								remoteHosts,
							} = await this.plugin.importBundle(this.value);
							const parts = [`Imported ${countOf(added.length, "layout")}`];
							if (skipped.length) parts.push(`${skipped.length} already up to date`);
							if (renamed.length) {
								parts.push(`renamed to avoid collisions: ${renamed.join(", ")}`);
							}
							if (fontsAdded.length) {
								parts.push(`added fonts to Anvil-Tools: ${fontsAdded.join(", ")}`);
							}
							if (stylesAdded.length) {
								parts.push(`added saved styles: ${stylesAdded.join(", ")}`);
							}
							if (colorsAdded.length) {
								parts.push(`added colors: ${colorsAdded.join(", ")}`);
							}
							if (imagesAdded) {
								parts.push(
									`added ${pictureCount(imagesAdded)} to ${this.plugin.imageFolder()}`
								);
							}
							if (fontsKept.length) {
								parts.push(
									`kept your own ${fontsKept.join(", ")} rather than replace it`
								);
							}
							new Notice(`${parts.join(" — ")}.`);
							if (fontsSkipped.length) {
								new Notice(
									`This export carries fonts (${fontsSkipped.join(", ")}), which Anvil-Tools' ` +
										"Import fonts tool installs. With it on, import the export again to install them. " +
										"Until then, these layouts show their fallback font.",
									15000
								);
							}
							if (remoteHosts.length) {
								new Notice(
									`These layouts load pictures from the web (${remoteHosts.join(", ")}). ` +
										"Each note that shows one contacts that site, which can see when it was opened.",
									15000
								);
							}
							this.close();
							this.onDone();
						} catch (err) {
							new Notice(
								`Import failed: ${err instanceof Error ? err.message : String(err)}`
							);
						} finally {
							this.busy = false;
							btn.setDisabled(false);
						}
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
