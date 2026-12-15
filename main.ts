import {
	App,
	ButtonComponent,
	Editor,
	Events,
	MarkdownPostProcessorContext,
	MarkdownView,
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
import { planSamples, readZip, samplesUrl } from "./src/samples";
import { SampleReport, SamplesModal } from "./src/samples-modal";
import {
	BUNDLE_FORMAT_WITH_FONTS,
	BUNDLE_FORMAT_WITH_IMAGES,
	BUNDLE_FORMAT_WITH_STYLES,
	BundledFont,
	BundledImage,
	buildBundle,
	fontsUsedBy,
	imageRefsIn,
	parseBundle,
	planImport,
	remapImageRefs,
} from "./src/bundle";
import {
	FontEntry,
	FontInfo,
	FontLibrary,
	cleanFamily,
	describeFace,
	fromBase64,
	renameFamilyIn,
	sameBytes,
	toBase64,
} from "./src/fonts";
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
import { FontEditModal, chooseFiles, importFontFiles } from "./src/font-import";
import { blockListPlan } from "./src/reorder";
import {
	PaletteColor,
	bakeColor,
	colorIdFor,
	colorUses,
	missingColors,
	paletteDeclarations,
	refreshFallbacks,
} from "./src/palette";
import { FENCE_HINT, layoutIdsIn, relinkLayouts } from "./src/fences";
import { FoldOutcome, NEEDS_TEXT_FALLBACK, foldSections } from "./src/fold";
import {
	CustomPreset,
	EditorMode,
	exportConfig,
	mergePresets,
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
import { createLayoutsApi } from "./src/api";
import { AnvilToolsApi, TOOLS_API_VERSION, TOOLS_PLUGIN_ID, getApi, publishApi } from "./src/kit";

// Deliberately not shortened to "lf": a two-letter language is far more likely to
// collide with another plugin's code block, and the loser of that race renders nothing.
const BLOCK_LANGUAGE = "anvil-layouts";

/**
 * SHA-256 of the samples zip published with this build, set by esbuild for a
 * release; empty in a development build, which has no published samples to check.
 */
declare const SAMPLES_SHA256: string;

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
	/** Fonts imported into the vault. The files live under `folder`/Fonts. */
	fonts: FontEntry[];
	/** Vault folder for what the plugin writes: imported fonts, and saved exports. */
	folder: string;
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
	/** Named colours any colour field can use. See src/palette.ts. */
	palette: PaletteColor[];
	/** Fold the properties block when a note with a layout opens. */
	foldLayoutProperties: boolean;
	/** Which shape this file is in. See migrateData. */
	dataVersion: number;
}

/**
 * The shape of the settings file. Raise it, and add a step to migrateData, whenever a
 * saved setting changes meaning or moves. Adding a setting with a default needs neither.
 */
const DATA_VERSION = 1;

type SavedData = Partial<AnvilLayoutsData>;

/**
 * Brings settings saved by an earlier version up to date. Each step runs for a file
 * older than it, as `if (from < 2) { … }`; the new number is written with the next
 * save. Version 1 is the first, so there are no steps yet.
 *
 * A file from a newer version keeps its number, so going back to an older version and
 * forward again does not run steps twice. Settings the older version does not know are
 * kept, since the saved object is what gets written back.
 */
function migrateData(data: AnvilLayoutsData, saved: SavedData | null): void {
	const from = saved?.dataVersion ?? DATA_VERSION;
	data.dataVersion = Math.max(from, DATA_VERSION);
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
		folder: "Anvil-Layouts",
		previewNotes: {},
		rescuedDraft: null,
		starterIds: [],
		palette: [],
		foldLayoutProperties: false,
		dataVersion: DATA_VERSION,
	};
}

/**
 * A popout opens at roughly the size the editor needs: three panes side by side are
 * cramped in whatever a default window happens to be.
 */
const EDITOR_WINDOW_SIZE = { width: 1280, height: 860 };

export default class AnvilLayoutsPlugin extends Plugin implements TemplateLookup {
	data: AnvilLayoutsData = defaultData();

	/** Fires "changed" with a template id. Render children listen and redraw. */
	readonly templateEvents = new Events();

	/** How the next editor tab to open should start. Read once, by that tab. */
	private nextEditorStart: EditorStart = "note";

	/** Imported fonts, registered with every open window. */
	readonly fonts = new FontLibrary(this.app, () => this.data.fonts);

	/**
	 * A block's style, copied in one editor to paste in another — or in the same one
	 * after switching layouts. Kept for the session only: it is a clipboard, not a
	 * setting.
	 */
	styleClipboard: CopiedStyle | null = null;

	private readonly settingTab = new AnvilLayoutsSettingTab(this.app, this);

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

		// Both: opening a note in a new tab while the same note is already active elsewhere
		// changes the tab but not the active file, so file-open alone would miss it.
		this.registerEvent(this.app.workspace.on("file-open", () => void this.foldPropertiesOnOpen()));
		this.registerEvent(this.app.workspace.on("active-leaf-change", () => void this.foldPropertiesOnOpen()));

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
				const first = this.allTemplates()[0];

				// Property-bound blocks are written in as comments: the list otherwise
				// names only the free text, leaving no hint that this note's frontmatter
				// feeds the layout at all.
				const list = first
					? blockListPlan(first)
							.filter((item) => item.property)
							.map((item) => `  ${item.id}: # Property > ${item.property}`)
					: [];

				// A fence on line 1 shows raw in Live Preview, because the cursor lands
				// inside it when the note opens. A leading blank line avoids that.
				const atTop = editor.getCursor().line === 0;
				const lines = [
					"```" + BLOCK_LANGUAGE,
					`layout: ${first ? first.id : ""}`,
					list.length > 0 ? "blocks:" : "blocks: {}",
					...list,
					"```",
					"",
				];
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
						? `Folded ${result.folded.length} section(s) into the fence.`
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

		this.addSettingTab(this.settingTab);

		this.setUpFonts();
		this.setUpPalette();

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
		// when the styles or colours they may share changed.
		const shared = (data: AnvilLayoutsData): string =>
			JSON.stringify([data.savedStyles, data.palette]);
		const everything = shared(before) !== shared(next);
		const oldText = new Map(before.templates.map((t) => [t.id, JSON.stringify(t)]));
		const newText = new Map(next.templates.map((t) => [t.id, JSON.stringify(t)]));
		for (const id of new Set([...oldText.keys(), ...newText.keys()])) {
			if (everything || oldText.get(id) !== newText.get(id)) this.notifyTemplateChanged(id);
		}

		this.repaint();
		await this.fonts.reload();
		if (this.settingTab.containerEl.isShown()) this.settingTab.update();
	}

	onunload(): void {
		for (const timer of this.foldTimers) window.clearTimeout(timer);
		this.foldTimers.clear();
		this.fonts.clear();
		for (const doc of this.paletteDocs) this.applyPalette(doc, []);
	}

	/** Documents the palette is defined on, and which colours each was given. */
	private paletteDocs = new Set<Document>();
	private paletteApplied = new WeakMap<Document, string[]>();

	/**
	 * Defines the palette's colours on every window, as CSS variables on the body, so a
	 * colour field naming one follows it — in notes, popouts and the editor alike.
	 */
	private setUpPalette(): void {
		const { workspace } = this.app;
		this.applyPalette(activeDocument);
		this.registerEvent(workspace.on("window-open", (_, win) => this.applyPalette(win.document)));
		workspace.onLayoutReady(() => {
			workspace.iterateAllLeaves((leaf) => this.applyPalette(leaf.view.containerEl.doc));
		});
	}

	/** Sets the palette on one document, removing colours it no longer has. */
	private applyPalette(doc: Document, palette = this.data.palette): void {
		const declarations = paletteDeclarations(palette);
		const keep = new Set(declarations.map(([name]) => name));
		for (const name of this.paletteApplied.get(doc) ?? []) {
			if (!keep.has(name)) doc.body.style.removeProperty(name);
		}
		for (const [name, value] of declarations) doc.body.style.setProperty(name, value);
		this.paletteApplied.set(doc, Array.from(keep));
		this.paletteDocs.add(doc);
	}

	private repaint(): void {
		for (const doc of this.paletteDocs) this.applyPalette(doc);
	}

	paletteColor(id: string): PaletteColor | undefined {
		return this.data.palette.find((c) => c.id === id);
	}

	async addPaletteColor(name: string, value: string): Promise<PaletteColor> {
		const color = { id: colorIdFor(name, this.data.palette), name, value };
		this.data.palette.push(color);
		this.repaint();
		await this.save();
		return color;
	}

	async renamePaletteColor(id: string, name: string): Promise<void> {
		const color = this.paletteColor(id);
		if (!color || !name.trim()) return;
		color.name = name.trim();
		await this.save();
	}

	/**
	 * Changes a colour. Every window shows it at once; the copies of its value kept in
	 * layouts for export are brought up to date once the picking settles.
	 */
	setPaletteValue(id: string, value: string): void {
		const color = this.paletteColor(id);
		if (!color || !value.trim()) return;
		color.value = value.trim();
		this.repaint();
		this.settlePaletteValues();
	}

	private settlePaletteValues = debounce(
		() => {
			const changed = new Set<string>();
			for (const color of this.data.palette) {
				for (const id of refreshFallbacks(this.data.templates, this.data.savedStyles, color)) {
					changed.add(id);
				}
			}
			void this.save();
			// The layouts look the same — the variable already changed — but their JSON
			// did, so anything comparing it should hear.
			for (const layoutId of changed) this.notifyTemplateChanged(layoutId);
		},
		400,
		true
	);

	/** Deletes a colour, writing its value into everything that used it. */
	async deletePaletteColor(id: string): Promise<void> {
		const color = this.paletteColor(id);
		if (!color) return;
		const changed = bakeColor(this.data.templates, this.data.savedStyles, color);
		this.data.palette = this.data.palette.filter((c) => c.id !== id);
		this.repaint();
		await this.save();
		for (const layoutId of changed) this.notifyTemplateChanged(layoutId);
	}

	paletteColorUses(id: string): { settings: number; layouts: string[] } {
		const uses = colorUses(this.data.templates, this.data.savedStyles, id);
		return {
			settings: uses.settings,
			layouts: uses.layouts.map((layoutId) => this.get(layoutId)?.name ?? layoutId),
		};
	}

	/**
	 * Registers imported fonts with every window, and keeps them in step with their
	 * files: a font renamed or moved in the vault follows, and one deleted or synced in
	 * later is noticed.
	 */
	private setUpFonts(): void {
		const { workspace, vault } = this.app;

		this.registerEvent(workspace.on("window-open", (_, win) => this.fonts.attach(win.document)));
		this.registerEvent(workspace.on("window-close", (_, win) => this.fonts.detach(win.document)));

		// Vault events fire for every file while the vault first loads, so they are only
		// listened to once that is over.
		workspace.onLayoutReady(async () => {
			this.fonts.attach(activeDocument);
			workspace.iterateAllLeaves((leaf) => this.fonts.attach(leaf.view.containerEl.doc));
			await this.fonts.reload();

			const isFont = (path: string): boolean =>
				this.data.fonts.some((font) => font.path === path);

			// The editor's chosen preview notes follow their notes, folders included.
			this.registerEvent(
				vault.on("rename", (file, oldPath) => {
					let changed = false;
					for (const [id, path] of Object.entries(this.data.previewNotes)) {
						if (path === oldPath) this.data.previewNotes[id] = file.path;
						else if (path.startsWith(`${oldPath}/`)) {
							this.data.previewNotes[id] = file.path + path.slice(oldPath.length);
						} else continue;
						changed = true;
					}
					if (changed) void this.save();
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

			// Paths are updated the moment each rename arrives, but the files are reread
			// once, after the burst: moving a folder renames every file in it in turn.
			this.registerEvent(
				vault.on("rename", (file, oldPath) => {
					if (!isFont(oldPath)) return;
					for (const font of this.data.fonts) {
						if (font.path === oldPath) font.path = file.path;
					}
					void this.save();
					this.fonts.scheduleReload();
				})
			);
			for (const event of ["create", "modify", "delete"] as const) {
				this.registerEvent(
					vault.on(event as "create", (file) => {
						if (isFont(file.path)) this.fonts.scheduleReload();
					})
				);
			}
		});
	}

	/** Where imported fonts are written. */
	fontFolder(): string {
		return normalizePath(`${this.data.folder}/Fonts`);
	}

	/** Where pictures arriving with an import are written. */
	imageFolder(): string {
		return normalizePath(`${this.data.folder}/Images`);
	}

	/** Where exports saved to the vault are written. */
	exportFolder(): string {
		return normalizePath(`${this.data.folder}/Exports`);
	}

	/**
	 * Saves a font file into the vault and adds it to the library.
	 *
	 * A face the library already has — same family, weight and style — is replaced in
	 * the library, but its old file is left where it is: deleting a file the user may
	 * still want is not this function's call to make.
	 */
	async addFont(
		fileName: string,
		bytes: ArrayBuffer,
		info: FontInfo
	): Promise<{ entry: FontEntry; replaced: boolean }> {
		const path = await this.writeUnique(this.fontFolder(), fileName, bytes);
		const entry: FontEntry = { ...info, path };

		const index = this.data.fonts.findIndex(
			(f) =>
				f.family.toLowerCase() === info.family.toLowerCase() &&
				f.weight === info.weight &&
				f.style === info.style
		);
		if (index === -1) this.data.fonts.push(entry);
		else this.data.fonts[index] = entry;

		await this.save();
		return { entry, replaced: index !== -1 };
	}

	/**
	 * Saves corrected names, weights and styles for fonts already imported.
	 *
	 * A family that disappears because every face of it was renamed is renamed in the
	 * layouts too, so they keep finding it. Its faces may have gone to different
	 * families — Bold into the main family as weight 700, say — so it follows the
	 * first; the block keeps the name, and any weight it needs is set separately.
	 */
	async updateFonts(updates: Array<{ path: string; info: FontInfo }>): Promise<string[]> {
		const before = new Set(this.data.fonts.map((f) => f.family));
		const movedTo = new Map<string, string>();

		for (const { path, info } of updates) {
			const font = this.data.fonts.find((f) => f.path === path);
			if (!font) continue;
			if (font.family !== info.family && !movedTo.has(font.family)) {
				movedTo.set(font.family, info.family);
			}
			Object.assign(font, info);
		}

		const after = new Set(this.data.fonts.map((f) => f.family));
		const renamed: string[] = [];
		for (const [from, to] of movedTo) {
			if (!before.has(from) || after.has(from)) continue;
			for (const template of this.data.templates) {
				if (this.renameFamilyInLayout(template, from, to)) {
					this.notifyTemplateChanged(template.id);
					if (!renamed.includes(template.name)) renamed.push(template.name);
				}
			}
		}

		await this.save();
		await this.fonts.reload();
		return renamed;
	}

	private renameFamilyInLayout(template: LayoutTemplate, from: string, to: string): boolean {
		let changed = false;
		const walk = (block: Block): void => {
			const value = block.style?.fontFamily;
			if (value && block.style) {
				const next = renameFamilyIn(value, from, to);
				if (next !== value) {
					block.style.fontFamily = next;
					changed = true;
				}
			}
			for (const child of block.children ?? []) walk(child);
		};
		walk(template.root);
		return changed;
	}

	/** Takes a family out of the library, and moves its files to the trash. */
	async removeFontFamily(family: string): Promise<void> {
		const going = this.data.fonts.filter((f) => f.family === family);
		this.data.fonts = this.data.fonts.filter((f) => f.family !== family);
		await this.save();

		for (const font of going) {
			const file = this.app.vault.getAbstractFileByPath(font.path);
			if (file instanceof TFile) await this.trash(file);
		}
		await this.fonts.reload();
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
		this.data.savedStyles.push(saved);
		await this.save();
		return saved;
	}

	/** Replaces a style's settings. Every block using it, in every layout, follows. */
	async updateSavedStyle(id: string, style: BlockStyle): Promise<void> {
		const saved = this.savedStyle(id);
		if (!saved) return;
		saved.style = JSON.parse(JSON.stringify(style)) as BlockStyle;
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

	/**
	 * The note each tab last folded properties for. A note is folded when it opens in a
	 * tab, not every time the tab comes back into view: one unfolded on purpose stays
	 * open until it is opened again.
	 */
	private foldedOpen = new WeakMap<WorkspaceLeaf, string>();

	/** "Fold properties in notes with a layout": folds them as such a note opens. */
	private async foldPropertiesOnOpen(): Promise<void> {
		if (!this.data.foldLayoutProperties) return;
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		const file = view?.file;
		if (!view || !file || file.extension !== "md") return;
		if (this.foldedOpen.get(view.leaf) === file.path) return;
		this.foldedOpen.set(view.leaf, file.path);
		if (!FENCE_HINT.test(await this.app.vault.cachedRead(file))) return;

		// The properties are drawn a moment after the note opens. Cleared on unload, so a
		// disabled plugin does nothing more.
		const timer = window.setTimeout(() => {
			this.foldTimers.delete(timer);
			void this.foldDrawnProperties(view, file);
		}, 150);
		this.foldTimers.add(timer);
	}

	private async foldDrawnProperties(view: MarkdownView, file: TFile): Promise<void> {
		if (view.file !== file) return;
		// One owner per job: when Anvil-Tools folds this note's properties, it is left
		// to that, so the user never sees it done twice; and when Anvil-Tools keeps them
		// open (the note's own fold-properties: false, say), they stay open here too.
		// Asked now, once the view the note opened in is settled.
		const tools = getApi<AnvilToolsApi>(this.app, TOOLS_PLUGIN_ID, TOOLS_API_VERSION);
		if (tools && (await tools.propertiesOnOpen(file.path))) return;
		if (view.file !== file) return;
		const reading = view.getMode() === "preview";
		const shown = view.containerEl.querySelector<HTMLElement>(
			reading ? ".markdown-reading-view .metadata-container" : ".markdown-source-view .metadata-container"
		);
		// Only ever folds: properties already folded, or not shown at all, are left be.
		if (!shown || shown.hasClass("is-collapsed")) return;
		// The header's own click, as a person folds them: the same in either view.
		shown.querySelector<HTMLElement>(".metadata-properties-heading")?.click();
	}

	/** Folds waiting for a note's properties to be drawn. */
	private foldTimers = new Set<number>();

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
	 * The chosen layouts as one file. Nested dependencies come along once, and so does
	 * every imported font they name — or the layouts arrive in the other vault in
	 * whatever font it falls back to.
	 */
	async exportLayouts(ids: string[], primary = ""): Promise<string> {
		const bundle = buildBundle(ids, (t) => this.get(t), primary);
		const fonts: BundledFont[] = [];

		for (const font of this.fontsFor(ids)) {
			const bytes = this.fonts.read(font.path);
			if (!bytes) continue;
			fonts.push({
				family: font.family,
				weight: font.weight,
				style: font.style,
				file: font.path.split("/").pop() ?? font.path,
				embedding: font.embedding,
				data: toBase64(bytes),
			});
		}

		if (fonts.length > 0) {
			bundle.formatVersion = BUNDLE_FORMAT_WITH_FONTS;
			bundle.fonts = fonts;
		}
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

	/** The imported fonts that exporting these layouts would carry. */
	fontsFor(ids: string[]): FontEntry[] {
		const bundle = buildBundle(ids, (t) => this.get(t));
		const templates = Object.values(bundle.templates);
		return fontsUsedBy(templates, this.data.fonts, stylesUsedBy(templates, this.data.savedStyles));
	}

	/**
	 * Asks before exporting a font whose maker forbids passing it on. True to go ahead.
	 *
	 * Asked rather than refused: the person exporting may hold a licence that allows
	 * it, or be exporting only to their own other vault.
	 */
	confirmFontLicences(ids: string[], win: Window = window): boolean {
		const restricted = Array.from(
			new Set(
				this.fontsFor(ids)
					.filter((f) => f.embedding === "restricted")
					.map((f) => f.family)
			)
		);
		if (restricted.length === 0) return true;
		return win.confirm(
			`${restricted.join(", ")}: the font's licence says it must not be embedded or ` +
				"passed on, and exporting puts a copy of the font file in the export.\n\n" +
				"Export anyway? Only share it if your licence allows."
		);
	}

	/**
	 * Saves an export into the vault rather than the clipboard: a layout carrying fonts
	 * is too large to paste comfortably, and a file can be sent as it is.
	 */
	async saveExport(json: string, name: string): Promise<string> {
		const safe = name.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "Layouts";
		const bytes = new TextEncoder().encode(json);
		return this.writeUnique(
			this.exportFolder(),
			`${safe}.layout.json`,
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
		const { added: fontsAdded, kept: fontsKept } = await this.importFonts(bundle.fonts ?? []);

		// Styles before layouts: a style kept under a new id has to be followed by the
		// layouts that use it.
		const styles = planStyleImport(this.data.savedStyles, bundle.styles ?? []);
		remapStyles(plan.add, styles.renamed);

		// Pictures before storing anything else: the layouts and styles arriving have to
		// point at wherever each picture ends up.
		const imagesAdded = await this.importImages(bundle.images ?? [], plan.add, styles.add);

		this.data.savedStyles.push(...styles.add);

		// Palette colours the arriving layouts name and this vault lacks, from the
		// colours they were made with.
		const colors = missingColors(plan.add, styles.add, this.data.palette);
		this.data.palette.push(...colors);
		if (colors.length > 0) this.repaint();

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
			stylesAdded: styles.add.map((s) => s.name),
			imagesAdded,
			colorsAdded: colors.map((c) => c.name),
		};
	}

	/**
	 * Downloads the sample layouts published with this version and installs them:
	 * pictures into the chosen folder, then the layouts, then the notes that use
	 * them. A file already at a path is kept, and the layouts go through the ordinary
	 * import, so a layout you changed is never overwritten.
	 */
	async installSamples(folder: string): Promise<SampleReport> {
		const url = samplesUrl(this.manifest.version);
		const response = await requestUrl({ url, throw: false });
		if (response.status === 404) {
			throw new Error(`no samples are published for version ${this.manifest.version}.`);
		}
		if (response.status >= 400) {
			throw new Error(`GitHub answered with status ${response.status}.`);
		}
		// Checked against the samples this very build was made with, so a file swapped
		// on the release page after publishing is refused rather than installed.
		if (SAMPLES_SHA256) {
			const digest = await crypto.subtle.digest("SHA-256", response.arrayBuffer);
			const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
			if (hex !== SAMPLES_SHA256) {
				throw new Error("the samples downloaded don't match the ones published with this version, so nothing was installed.");
			}
		}
		const plan = planSamples(await readZip(response.arrayBuffer), folder);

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
	 * Adds the fonts an export carried.
	 *
	 * A face this vault already has is never overwritten — the same file is simply
	 * skipped, and a different one under the same name is reported as kept. Replacing
	 * someone's font because a layout arrived wanting another file by that name is the
	 * font equivalent of overwriting their layout.
	 */
	private async importFonts(fonts: BundledFont[]): Promise<{ added: string[]; kept: string[] }> {
		const added = new Set<string>();
		const kept = new Set<string>();

		for (const font of fonts) {
			const bytes = fromBase64(font.data);
			const existing = this.data.fonts.find(
				(f) =>
					f.family.toLowerCase() === (cleanFamily(font.family) || "Imported font").toLowerCase() &&
					f.weight === font.weight &&
					f.style === font.style
			);
			if (existing) {
				const current = this.fonts.read(existing.path);
				if (!current || !sameBytes(current, bytes)) kept.add(font.family);
				continue;
			}

			// Cleaned as a family typed in here would be: it is written into CSS.
			const family = cleanFamily(font.family) || "Imported font";
			const fileName = safeFileName(font.file || `${family}.woff2`) || `${family}.woff2`;
			await this.addFont(fileName, bytes, {
				family,
				weight: font.weight,
				style: font.style === "italic" ? "italic" : "normal",
				embedding: font.embedding ?? "unknown",
			});
			added.add(font.family);
		}

		if (added.size > 0) await this.fonts.reload();
		return { added: Array.from(added), kept: Array.from(kept) };
	}
}

/** The plugin settings a plain control edits, by key. */
type ControlKey = "editorMode" | "autoUpdateNotes" | "foldLayoutProperties" | "folder";

/**
 * Settings, described as definitions so that Obsidian can draw them and find them
 * in its settings search. Rows with buttons are drawn by their own `render`; after
 * a change that adds or removes rows, `update()` draws the tab again. Rows in the
 * lists carry their item's id, since two layouts or colors can share a name.
 */
/**
 * Marks each settings group as a card, bordered as in every Anvil plugin's settings.
 * A group with no heading continues the one above it (the font list under Custom
 * fonts), so it is marked to sit close to it.
 */
function asCards(items: SettingDefinitionItem[]): SettingDefinitionItem[] {
	return items.map((item) =>
		"type" in item && (item.type === "group" || item.type === "list")
			? { ...item, cls: item.heading ? "al-settings-card" : "al-settings-card-continued" }
			: item
	);
}

class AnvilLayoutsSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: AnvilLayoutsPlugin) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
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
			case "foldLayoutProperties":
				data.foldLayoutProperties = value === true;
				break;
			case "folder":
				data.folder = normalizePath(String(value).trim() || "Anvil-Layouts");
				break;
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
						name: "Fold properties in notes with a layout",
						desc:
							"The properties a layout reads can run long, and sit above the layout they " +
							"feed. On, they are folded when such a note opens; click Properties to " +
							"unfold them. Other notes are left as they are. With Anvil-Tools' Fold " +
							"properties on open switched on, the notes it folds or keeps open are left to it.",
						control: { type: "toggle", key: "foldLayoutProperties" },
					},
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
							"Choose which layouts to export, as one file. To export just one, the " +
							"Export button on it below is quicker.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Choose…").onClick(() => {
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
					"Saved Style to reuse that look on other blocks.",
				items: [...this.plugin.data.savedStyles]
					.sort((a, b) => a.name.localeCompare(b.name))
					.map((style) => this.savedStyleRow(style)),
			},
			{
				type: "list",
				heading: "Colors",
				emptyState:
					"Named colors every color field offers, at the top of its picker. Change one here " +
					"and every layout using it follows.",
				addItem: {
					name: "Add color",
					action: () => {
						void this.plugin.addPaletteColor("New color", "#888888").then(() => this.update());
					},
				},
				items: this.plugin.data.palette.map((color) => this.colorRow(color)),
			},
			{
				type: "group",
				heading: "Custom fonts",
				items: [
					{
						name: "Import fonts",
						desc:
							"Adds font files (WOFF2, WOFF, TTF or OTF) to this vault. They can then be " +
							"chosen under Font in the editor, and used in your own CSS snippets by " +
							"name. A layout that uses one carries it when exported.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Choose files…").onClick(() => {
									void importFontFiles(this.app, this.plugin, setting.settingEl.doc, () =>
										this.update()
									);
								})
							);
						},
					},
					{
						name: "Anvil-Layouts folder",
						desc:
							"Where imported fonts are saved (in Fonts), pictures that come with " +
							"imported layouts (in Images), and exports are written (in Exports). " +
							"Files already saved stay where they are.",
						control: { type: "text", key: "folder", placeholder: "Anvil-Layouts" },
					},
				],
			},
			{
				type: "list",
				emptyState: "No fonts imported yet.",
				items: this.fontFamilyRows(),
			},
			{
				type: "group",
				heading: "Configuration",
				items: [
					{
						name: "Export config",
						desc:
							"Copies your saved presets and editor preferences. Layouts are exported " +
							"separately, above.",
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Copy config").onClick(async () => {
									await navigator.clipboard.writeText(this.plugin.exportConfig());
									new Notice("Config copied to the clipboard.");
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
			{
				type: "list",
				heading: "Saved presets",
				emptyState:
					"No saved presets yet. In the layout editor, use the bookmark beside any " +
					"style field to save its current value.",
				items: this.presetRows(),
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
						.setTooltip("Copy this layout to the clipboard, with any layouts, fonts and pictures it uses")
						.onClick(async () => {
							if (!this.plugin.confirmFontLicences([template.id], setting.settingEl.win)) return;
							await navigator.clipboard.writeText(await this.plugin.exportBundle(template.id));
							const extras = [
								fontNames(this.plugin.fontsFor([template.id])),
								pictureCount(this.plugin.imagesFor([template.id]).length),
							].filter(Boolean);
							new Notice(
								`Copied "${template.name}" to the clipboard` +
									(extras.length ? `, with ${extras.join(" and ")}.` : ".")
							);
						})
				);

				setting.addButton((btn) =>
					btn
						.setButtonText("Delete")
						.setDestructive()
						.onClick(async () => {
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
									`Delete the style “${style.name}”? The ${uses.blocks} block(s) using it ` +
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

	/** A palette color: its name, its colour, where it is used, and Delete. */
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
				setting.addText((t) => {
					t.setValue(color.name);
					t.inputEl.setAttr("aria-label", "Color name");
					t.inputEl.addEventListener("change", () => {
						void this.plugin.renamePaletteColor(color.id, t.getValue()).then(() => this.update());
					});
				});
				let valueBox: { setValue(v: string): unknown } | null = null;
				setting.addColorPicker((picker) => {
					// The native picker only knows #rrggbb; anything else stays in the box beside.
					if (/^#[0-9a-f]{6}$/i.test(color.value)) picker.setValue(color.value);
					picker.onChange((hex) => {
						this.plugin.setPaletteValue(color.id, hex);
						valueBox?.setValue(hex);
					});
				});
				setting.addText((t) => {
					valueBox = t;
					t.setValue(color.value);
					t.inputEl.setAttr("aria-label", "Color value");
					t.inputEl.addClass("al-palette-value");
					t.inputEl.addEventListener("change", () => this.plugin.setPaletteValue(color.id, t.getValue()));
				});
				setting.addButton((btn) =>
					btn
						.setButtonText("Delete")
						.setDestructive()
						.onClick(async () => {
							if (uses.settings > 0) {
								const ok = setting.settingEl.win.confirm(
									`Delete the color “${color.name}”? Everything using it keeps its look: ` +
										"the color is written into each setting instead."
								);
								if (!ok) return;
							}
							await this.plugin.deletePaletteColor(color.id);
							this.update();
						})
				);
			},
		};
	}

	/**
	 * Each imported font family with what it holds. A family's name is drawn in the
	 * family itself, so the list doubles as a preview.
	 */
	private fontFamilyRows(): SettingDefinition[] {
		const families = new Map<string, FontEntry[]>();
		for (const font of this.plugin.data.fonts) {
			const list = families.get(font.family) ?? [];
			list.push(font);
			families.set(font.family, list);
		}

		return Array.from(families, ([family, faces]): SettingDefinition => {
			const missing = faces.filter((f) => this.plugin.fonts.isMissing(f.path));
			const restricted = faces.some((f) => f.embedding === "restricted");
			const desc = createFragment((frag) => {
				frag.appendText(
					faces
						.slice()
						.sort((a, b) => a.weight.localeCompare(b.weight) || a.style.localeCompare(b.style))
						.map(describeFace)
						.join(", ")
				);
				if (restricted) {
					frag.createDiv({
						cls: "al-warning",
						text: "Its licence restricts sharing: you will be asked before exporting it.",
					});
				}
				if (missing.length > 0) {
					frag.createDiv({
						cls: "al-warning",
						text: `File not found: ${missing.map((f) => f.path).join(", ")}`,
					});
				}
			});

			return {
				name: family,
				desc,
				render: (setting) => {
					setting.nameEl.addClass("al-font-family-name");
					setting.nameEl.style.fontFamily = `"${family}"`;

					setting.addButton((btn) =>
						btn
							.setButtonText("Edit…")
							.setTooltip("Correct the name, weight or style of this family's files")
							.onClick(() => {
								new FontEditModal(this.app, this.plugin, faces, () => this.update()).open();
							})
					);

					setting.addButton((btn) =>
						btn
							.setButtonText("Delete")
							.setDestructive()
							.onClick(async () => {
								const ok = setting.settingEl.win.confirm(
									`Remove ${family} from the vault? Its ${faces.length} file(s) go to the ` +
										"trash, and layouts using it fall back to the reading font."
								);
								if (!ok) return;
								await this.plugin.removeFontFamily(family);
								this.update();
							})
					);
				},
			};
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

/** "Inter and Lora", for notices. Empty when there are none. */
/** "1 picture", "3 pictures"; empty for none. */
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

function pictureCount(count: number): string {
	return count === 0 ? "" : `${count} picture${count === 1 ? "" : "s"}`;
}

/** "2.4 MB", or "180 KB" under one. */
function megabytes(bytes: number): string {
	return bytes >= 1024 * 1024
		? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
		: `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function fontNames(fonts: FontEntry[]): string {
	const names = Array.from(new Set(fonts.map((f) => f.family)));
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
							`Moved ${again.folded.length} section(s) into the layout block.`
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
				"Paste a Anvil-Layouts config. Presets merge into yours, and a preset of the " +
				"same name on the same field is updated rather than duplicated.",
		});

		const input = this.contentEl.createEl("textarea", {
			cls: "al-import-textarea",
			attr: { placeholder: "Paste config JSON here…", rows: "14" },
		});
		input.addEventListener("input", () => (this.value = input.value));

		new Setting(this.contentEl).addButton((btn) =>
			btn
				.setButtonText("Import")
				.setCta()
				.onClick(async () => {
					try {
						const { added, replaced } = await this.plugin.importConfig(this.value);
						new Notice(
							`Imported ${added} new preset(s), updated ${replaced}.`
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
 * ticked. Listing it as an independent choice would suggest it could be left out.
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
				"Tick the layouts to export. Any layout nested inside one you choose comes " +
				"along with it.",
		});

		// Everything ticked to begin with: the old button exported the lot, and that is
		// still the common case. Untick what you do not want.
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
						if (!this.plugin.confirmFontLicences(ids, this.contentEl.win)) return;
						const name =
							ids.length === 1
								? this.plugin.get(ids[0])?.name ?? ids[0]
								: `Layouts ${new Date().toISOString().slice(0, 10)}`;
						try {
							const path = await this.plugin.saveExport(
								await this.plugin.exportLayouts(ids),
								name
							);
							new Notice(`Saved ${ids.length} layout(s) to ${path}.`);
							this.close();
						} catch (err) {
							new Notice(
								`Could not save: ${err instanceof Error ? err.message : String(err)}`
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
						if (!this.plugin.confirmFontLicences(ids, this.contentEl.win)) return;
						await navigator.clipboard.writeText(await this.plugin.exportLayouts(ids));
						new Notice(`Copied ${ids.length} layout(s) to the clipboard.`);
						this.close();
					});
			});

		// Nothing ticked is not an export, so the buttons say so rather than producing an
		// empty package.
		const update = (): void => {
			const count = this.chosen.size;
			copy.setButtonText(count === 0 ? "Nothing selected" : `Copy ${count} layout(s)`);
			copy.setDisabled(count === 0);
			save.setDisabled(count === 0);

			const fonts = fontNames(this.plugin.fontsFor(chosenIds()));
			const images = this.plugin.imagesFor(chosenIds());
			const size = images.reduce((sum, image) => sum + image.file.stat.size, 0);
			const carried = [
				fonts ? `the fonts they use: ${fonts}` : "",
				images.length ? `${pictureCount(images.length)} (${megabytes(size)})` : "",
			].filter(Boolean);
			fontsNote.setText(
				carried.length
					? `Includes ${carried.join(", and ")}. These make an export large, so ` +
							"saving it to the vault may be easier than copying it."
					: ""
			);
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
								stylesAdded,
								imagesAdded,
								colorsAdded,
								remoteHosts,
							} = await this.plugin.importBundle(this.value);
							const parts = [`Imported ${added.length} layout(s)`];
							if (skipped.length) parts.push(`${skipped.length} already up to date`);
							if (renamed.length) {
								parts.push(`renamed to avoid collisions: ${renamed.join(", ")}`);
							}
							if (fontsAdded.length) parts.push(`added fonts: ${fontsAdded.join(", ")}`);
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
