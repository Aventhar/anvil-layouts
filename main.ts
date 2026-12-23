import { Events, Notice, Platform, Plugin, TFile, WorkspaceLeaf, normalizePath } from "obsidian";
import { EDITOR_VIEW_TYPE, EditorStart, LayoutEditorModal, LayoutEditorView } from "./src/editor/view";
import { SAMPLES_FOLDER } from "./src/samples";
import { FontEntry, fontFamilyValue, isFontKey } from "./src/font-names";
import { CopiedStyle } from "./src/editor/style-copy";
import { SavedStyle, bakeStyleInto, styleIdFor, usesOf } from "./src/saved-styles";
import { openFloatingOverFullScreen } from "./src/kit/ui/window-float";
import { PaletteColor } from "./src/palette";
import { followRenamedImages } from "./src/bundle";
import { layoutIdsIn } from "./src/fences";
import { CustomPreset, EditorMode, addPreset, removePreset } from "./src/presets";
import { TemplateLookup } from "./src/renderer";
import { BlockStyle, LayoutTemplate } from "./src/types";
import { createLayoutsApi } from "./src/api";
import { newBlockId } from "./src/editor/tree";
import { layoutSection } from "./src/sidebar-section";
import { addSidebarSection } from "./src/kit/sidebar";
import { setUpAnvilSidebar } from "./src/kit/ui/sidebar-view";
import {
	AnvilFolderFollower,
	FontFamilySummary,
	FontPickerModal,
	PaletteStore,
	anvilSubfolderOf,
	loadedFamilies,
	publishApi,
	warnIfNewer,
} from "./src/kit";
import { InspectorContext } from "./src/editor/inspector/context";
import { DEFAULT_ANVIL_FOLDER, migrateData as migrateSaved, ownFolders } from "./src/settings-data";
import { AnvilLayoutsSettingTab } from "./src/settings-tab";
import { LayoutExchange } from "./src/layout-exchange";
import { PaletteLink } from "./src/palette-link";
import { ToolsLink, linkChronicles, linkLandmarks } from "./src/suite-links";
import { registerLayoutBlock } from "./src/layout-block";
import { COMMAND_NAMES, registerCommands } from "./src/commands";

export interface AnvilLayoutsData {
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
	/** Named styles any block can use. See src/saved-styles.ts. */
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
	 * moved in there and dropped. See PaletteLink.moveIn.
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
const EDITOR_WINDOW_SIZE = { width: 1280, height: 860 };

/**
 * The plugin: its settings and layouts, and the wiring between the parts. The code
 * block lives in src/layout-block.ts, the commands in src/commands.ts, the settings
 * tab in src/settings-tab.ts, files in and out in src/layout-exchange.ts, and the
 * links to the palette and the other Anvil plugins in src/palette-link.ts and
 * src/suite-links.ts.
 */
export default class AnvilLayoutsPlugin extends Plugin implements TemplateLookup {
	data: AnvilLayoutsData = defaultData();

	/** Fires "changed" with a template id. Render children listen and redraw. */
	readonly templateEvents = new Events();

	/** How the next editor tab to open should start. Read once, by that tab. */
	private nextEditorStart: EditorStart = "note";

	/** Anvil-Tools, while it's running: its fonts and its Anvil folder. */
	readonly tools = new ToolsLink(this);

	/** Exports, imports and the samples. */
	readonly exchange = new LayoutExchange(this);

	/** The suite's palette, and the copies of its colors kept in layouts. Made in onload. */
	paletteLink!: PaletteLink;

	/**
	 * The Anvil folder: Anvil-Tools' unless the user keeps one of their own, and this
	 * plugin's own folders in it (Images, and its samples) moved when it changes. Made
	 * once the palette is, which moves with it.
	 */
	anvil!: AnvilFolderFollower;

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
		warnIfNewer("Anvil-Layouts", this.data.dataVersion, DATA_VERSION);

		// Deliberately "anvil-layouts", not shortened to "lf": a two-letter language is far
		// more likely to collide with another plugin's code block, and the loser of that
		// race renders nothing.
		registerLayoutBlock(this);
		this.registerView(EDITOR_VIEW_TYPE, (leaf) => new LayoutEditorView(leaf, this));
		registerCommands(this);
		this.addRibbonIcon("layout-grid", COMMAND_NAMES.openEditor, () => void this.openEditor());

		// Before the settings tab, which lists the palette as soon as it's added.
		this.paletteLink = new PaletteLink(this);
		this.anvil = new AnvilFolderFollower({
			plugin: this,
			pluginName: "Anvil-Layouts",
			folder: () => this.data.folder,
			setFolder: (folder) => {
				this.data.folder = folder;
			},
			usesToolsFolder: () => this.data.useToolsFolder,
			setUsesToolsFolder: (on) => {
				this.data.useToolsFolder = on;
			},
			save: () => this.save(),
			palette: this.palette,
			ownFolders,
			refresh: () => this.refreshSettings(),
		});
		this.addSettingTab(this.settingsTab);

		this.setUpFiles();
		this.tools.setUp();
		linkLandmarks(this);
		linkChronicles(this);
		this.setUpSidebar();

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
		if (next.palette?.length) void this.paletteLink.moveIn();
		this.refreshSettings();
	}

	async save(): Promise<void> {
		await this.saveData(this.data);
	}

	/** Draws the settings tab again, if it's showing. */
	refreshSettings(): void {
		if (this.settingsTab.containerEl.isShown()) this.settingsTab.update();
	}

	/**
	 * The suite's palette: named colors any color field can use, kept in the Anvil
	 * folder and shared with every Anvil plugin. The kit defines them on every window.
	 */
	get palette(): PaletteStore {
		return this.paletteLink.store;
	}

	/** See PaletteLink.currentColors. */
	currentColors(templates: LayoutTemplate[], styles: SavedStyle[] = []): void {
		this.paletteLink.currentColors(templates, styles);
	}

	/** Anvil-Tools' installed font families, or none without it. */
	installedFonts(): FontFamilySummary[] {
		return this.tools.installedFonts();
	}

	/** The Layout section of the Anvil sidebar, the panel the Anvil plugins share: whichever loads first hosts it. */
	private setUpSidebar(): void {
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
	}

	/** The editor's chosen preview notes and pictures named by path follow their files, folders included. */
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

	// ----------------------------------------------------------------- folders --

	/** Where pictures arriving with an import are written. */
	imageFolder(): string {
		return normalizePath(anvilSubfolderOf(this.data.folder, "images"));
	}

	/** Where exports saved to the vault are written: beside every Anvil plugin's. */
	exportFolder(): string {
		return normalizePath(anvilSubfolderOf(this.data.folder, "exports"));
	}

	/** Where sample layouts are offered to go: their own folder in Samples, the one that moves with the Anvil folder. */
	samplesFolder(): string {
		return normalizePath(`${anvilSubfolderOf(this.data.folder, "samples")}/${SAMPLES_FOLDER}`);
	}

	// ------------------------------------------------------------------ editor --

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
			? open.find((leaf) => leaf.view instanceof LayoutEditorView && leaf.view.loadedTemplateId === target)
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

	/** Keeps an editor's unsaved edits as it closes, and says where they went. */
	async rescueDraft(draft: LayoutTemplate): Promise<void> {
		this.data.rescuedDraft = draft;
		await this.save();
		new Notice(`Kept your unsaved changes to “${draft.name}”. Open the layout editor to get them back.`);
	}

	/** The edits rescued from a closed editor, handed out once. */
	async takeRescuedDraft(): Promise<LayoutTemplate | null> {
		const draft = this.data.rescuedDraft;
		if (!draft) return null;
		this.data.rescuedDraft = null;
		await this.save();
		return draft;
	}

	/** The user's own layouts in the New layout gallery, skipping any since deleted. */
	userStarters(): LayoutTemplate[] {
		return this.data.starterIds.map((id) => this.get(id)).filter((t): t is LayoutTemplate => t !== undefined);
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

	// ----------------------------------------------------------------- layouts --

	allTemplates(): LayoutTemplate[] {
		return this.data.templates;
	}

	get(id: string): LayoutTemplate | undefined {
		return this.allTemplates().find((t) => t.id === id);
	}

	/**
	 * Tells every rendered block using this layout to redraw. Notes stay open and keep
	 * their scroll position — only the blocks themselves are rebuilt.
	 */
	notifyTemplateChanged(id: string): void {
		this.templateEvents.trigger("changed", id);
	}

	/** Saves a layout changed outside the layout editor, from the Anvil sidebar, and redraws the notes that use it. */
	async saveLayout(template: LayoutTemplate): Promise<void> {
		const index = this.data.templates.findIndex((t) => t.id === template.id);
		if (index === -1) return;
		this.data.templates[index] = template;
		await this.save();
		this.notifyTemplateChanged(template.id);
	}

	/**
	 * Deletes a layout. Notes using it redraw at once, saying it's missing, rather than
	 * going on drawing it until they're reopened.
	 */
	async deleteLayout(id: string): Promise<void> {
		const data = this.data;
		data.templates = data.templates.filter((t) => t.id !== id);
		delete data.previewNotes[id];
		data.starterIds = data.starterIds.filter((s) => s !== id);
		await this.save();
		this.notifyTemplateChanged(id);
	}

	/** Saves a copy of a layout, "Name copy", beside it. Returns the copy. */
	async duplicateLayout(id: string): Promise<LayoutTemplate | null> {
		const source = this.get(id);
		if (!source) return null;
		const copy = JSON.parse(JSON.stringify(source)) as LayoutTemplate;
		copy.id = newBlockId("layout");
		const names = new Set(this.data.templates.map((t) => t.name.toLowerCase()));
		copy.name = `${source.name} copy`;
		for (let n = 2; names.has(copy.name.toLowerCase()); n++) copy.name = `${source.name} copy ${n}`;
		this.data.templates.splice(this.data.templates.indexOf(source) + 1, 0, copy);
		const preview = this.data.previewNotes[id];
		if (preview) this.data.previewNotes[copy.id] = preview;
		await this.save();
		return copy;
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
		// Every layout with a block using this style redraws.
		for (const template of this.data.templates) {
			if (usesOf([template], id).blocks > 0) this.notifyTemplateChanged(template.id);
		}
	}

	async renameSavedStyle(id: string, name: string): Promise<void> {
		const saved = this.savedStyle(id);
		if (!saved || !name.trim()) return;
		saved.name = name.trim();
		await this.save();
	}

	/**
	 * Deletes a style. Blocks using it keep their style: its settings are copied into
	 * each, so deleting tidies the list without restyling any note.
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
	savedStyleUses(id: string): { blocks: number; layouts: string[] } {
		return usesOf(this.data.templates, id);
	}

	// ---------------------------------------------------------- Anvil sidebar --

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
}
