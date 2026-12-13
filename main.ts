import {
	App,
	ButtonComponent,
	Editor,
	Events,
	Modal,
	Notice,
	Platform,
	Plugin,
	PluginSettingTab,
	Setting,
	ToggleComponent,
	WorkspaceLeaf,
	parseYaml,
} from "obsidian";
import {
	EDITOR_VIEW_TYPE,
	EditorStart,
	LayoutEditorModal,
	LayoutEditorView,
} from "./src/editor/view";
import { HELP, HelpKey } from "./src/editor/help";
import { buildBundle, parseBundle, planImport } from "./src/bundle";
import { blockListPlan } from "./src/reorder";
import { layoutIdsIn } from "./src/fences";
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
	renderErrorBox,
} from "./src/renderer";
import { Block, InstanceSpec, LayoutTemplate } from "./src/types";

// Deliberately not shortened to "lf": a two-letter language is far more likely to
// collide with another plugin's code block, and the loser of that race renders nothing.
const BLOCK_LANGUAGE = "layout-forge";

interface LayoutForgeData {
	templates: LayoutTemplate[];
	/** Editor-only: outline every block in the preview. Persisted so it survives reopening. */
	showGridInPreview: boolean;
	/** Where the editor opens. Ignored on mobile, which always uses a tab. */
	editorMode: EditorMode;
	/** Update notes on save without asking first. */
	autoUpdateNotes: boolean;
	/** Show the inspector's rarely-needed fields. */
	showAdvancedFields: boolean;
	/** Named values the user saved on individual fields. */
	presets: CustomPreset[];
}

/*
 * A function, not a constant. Object.assign is shallow, so a saved file missing a key
 * would leave this object's own array in its place — and the first save would then
 * push into the defaults themselves. Fresh arrays every time makes that impossible.
 */
function defaultData(): LayoutForgeData {
	return {
		templates: [],
		showGridInPreview: true,
		editorMode: "modal",
		autoUpdateNotes: false,
		showAdvancedFields: false,
		presets: [],
	};
}

/**
 * A popout opens at roughly the size the editor needs: three panes side by side are
 * cramped in whatever a default window happens to be.
 */
const EDITOR_WINDOW_SIZE = { width: 1280, height: 860 };

export default class LayoutForgePlugin extends Plugin implements TemplateLookup {
	data: LayoutForgeData = defaultData();

	/** Fires "changed" with a template id. Render children listen and redraw. */
	readonly templateEvents = new Events();

	/** How the next editor tab to open should start. Read once, by that tab. */
	private nextEditorStart: EditorStart = "note";

	async onload(): Promise<void> {
		const saved = (await this.loadData()) as
			| (Partial<LayoutForgeData> & { editorInWindow?: boolean })
			| null;
		this.data = Object.assign(defaultData(), saved);
		// Before there were three choices there was an on/off switch for a window. Off
		// meant a tab, and stays one; on was simply the default, so it takes the new one.
		if (saved && saved.editorMode === undefined && saved.editorInWindow === false) {
			this.data.editorMode = "tab";
		}
		delete (this.data as { editorInWindow?: boolean }).editorInWindow;

		this.registerMarkdownCodeBlockProcessor(BLOCK_LANGUAGE, (source, el, ctx) => {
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

			ctx.addChild(
				new LayoutRenderChild(el, this.app, this, spec, ctx.sourcePath)
			);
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

		this.addSettingTab(new LayoutForgeSettingTab(this.app, this));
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
			this.app.workspace.revealLeaf(showing);
			return;
		}

		const leaf = this.newEditorLeaf();
		await leaf.setViewState({ type: EDITOR_VIEW_TYPE, active: true });
		this.app.workspace.revealLeaf(leaf);

		// A view with no explicit target aims itself at the active note in onOpen.
		if (templateId && leaf.view instanceof LayoutEditorView) {
			leaf.view.loadTemplate(templateId);
		}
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
		this.app.workspace.revealLeaf(leaf);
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
			return this.app.workspace.openPopoutLeaf({ size: EDITOR_WINDOW_SIZE });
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
		} else if (bundle.preferences.editorInWindow === false) {
			// A config exported before there were three choices.
			this.data.editorMode = "tab";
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

	exportBundle(id: string): string {
		const template = this.get(id);
		return JSON.stringify(buildBundle([id], (t) => this.get(t), template?.id ?? id), null, 2);
	}

	/** The chosen layouts as one file. Nested dependencies come along once. */
	exportLayouts(ids: string[]): string {
		return JSON.stringify(buildBundle(ids, (t) => this.get(t)), null, 2);
	}

	/**
	 * Imports a bundle. Layouts already present unchanged are skipped, so re-importing
	 * a backup is a no-op; ones whose id collides but whose content differs are kept
	 * under a new id, because silently overwriting is what could destroy work.
	 */
	async importBundle(
		json: string
	): Promise<{ added: string[]; skipped: string[]; renamed: string[] }> {
		const plan = planImport(this.allTemplates(), parseBundle(json));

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
		};
	}
}

class LayoutForgeSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: LayoutForgePlugin) {
		super(app, plugin);
	}

	/**
	 * Saved presets, grouped by the field they belong to. Listing them here is the only
	 * place they can be reviewed as a set — in the editor each field only ever sees
	 * its own.
	 */
	private renderPresets(containerEl: HTMLElement): void {
		const groups = presetGroups(this.plugin.data.presets);

		if (groups.size === 0) {
			containerEl.createDiv({
				cls: "setting-item-description lf-preset-empty",
				text:
					"No saved presets yet. In the layout editor, use the bookmark beside any " +
					"style field to save its current value.",
			});
			return;
		}

		for (const [fieldKey, presets] of groups) {
			const label = HELP[fieldKey as HelpKey]?.title ?? fieldKey;
			for (const preset of presets) {
				new Setting(containerEl)
					.setName(preset.label)
					.setDesc(`${label} — ${preset.value}`)
					.addExtraButton((btn) =>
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
								this.display();
							})
					);
			}
		}
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl).setName("Editor").setHeading();

		new Setting(containerEl)
			.setName("Open the editor as")
			.setDesc(
				"A dialog sits over the workspace and closes when you are done. A window " +
					"can sit beside the note you are styling. A tab sits among your notes. " +
					"Always a tab on mobile."
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("modal", "A dialog over Obsidian")
					.addOption("window", "A separate window")
					.addOption("tab", "A tab")
					.setValue(this.plugin.data.editorMode)
					.onChange(async (value) => {
						this.plugin.data.editorMode = value as EditorMode;
						await this.plugin.save();
					})
			);

		new Setting(containerEl)
			.setName("Update notes without asking")
			.setDesc(
				"Saving a layout can change what its notes should say — block names they " +
					"type into, the list of properties it reads, and the order the blocks are " +
					"listed in. Off, you are asked once per save; on, it just happens."
			)
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.data.autoUpdateNotes).onChange(async (value) => {
					this.plugin.data.autoUpdateNotes = value;
					await this.plugin.save();
				})
			);

		new Setting(containerEl).setName("Config").setHeading();

		new Setting(containerEl)
			.setName("Export config")
			.setDesc(
				"Copies your saved presets and editor preferences. Layouts are exported " +
					"separately, below."
			)
			.addButton((btn) =>
				btn.setButtonText("Copy config").onClick(async () => {
					await navigator.clipboard.writeText(this.plugin.exportConfig());
					new Notice("Config copied to the clipboard.");
				})
			);

		new Setting(containerEl)
			.setName("Import config")
			.setDesc("Merges into what you already have — nothing of yours is removed.")
			.addButton((btn) =>
				btn.setButtonText("Import…").onClick(() => {
					new ImportConfigModal(this.app, this.plugin, () => this.display()).open();
				})
			);

		this.renderPresets(containerEl);

		new Setting(containerEl).setName("Layouts").setHeading();

		new Setting(containerEl)
			.setName("New layout")
			.setDesc("Opens the editor on a new, empty layout. It is saved when you press Save.")
			.addButton((btn) =>
				btn
					.setButtonText("New layout")
					.setCta()
					.onClick(() => void this.plugin.openNewLayout())
			);

		new Setting(containerEl)
			.setName("Export selected layouts")
			.setDesc(
				"Choose which layouts to export, as one file. To export just one, the " +
					"Export button on it below is quicker."
			)
			.addButton((btn) =>
				btn.setButtonText("Choose…").onClick(() => {
					new ExportModal(this.app, this.plugin).open();
				})
			);

		new Setting(containerEl)
			.setName("Import layouts")
			.setDesc(
				"Takes a single layout or a whole package. Layouts you already have, " +
					"unchanged, are left alone."
			)
			.addButton((btn) =>
				btn.setButtonText("Import…").onClick(() => {
					new ImportModal(this.app, this.plugin, () => this.display()).open();
				})
			);

		for (const template of this.plugin.allTemplates()) {
			const setting = new Setting(containerEl)
				.setName(template.name)
				.setDesc(
					template.id + (template.description ? ` — ${template.description}` : "")
				);

			setting.addButton((btn) =>
				btn
					.setButtonText("Edit")
					.setTooltip("Open this layout in the editor")
					.onClick(() => void this.plugin.openEditor(template.id))
			);

			setting.addButton((btn) =>
				btn
					.setButtonText("Export")
					.setTooltip(
						"Copy this layout to the clipboard, with any layouts it nests"
					)
					.onClick(async () => {
						await navigator.clipboard.writeText(
							this.plugin.exportBundle(template.id)
						);
						new Notice(`Copied "${template.name}" to the clipboard.`);
					})
			);

			setting.addButton((btn) =>
				btn
					.setButtonText("Delete")
					.setWarning()
					.onClick(async () => {
						this.plugin.data.templates = this.plugin.data.templates.filter(
							(t) => t.id !== template.id
						);
						await this.plugin.save();
						this.display();
					})
			);
		}
	}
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
		private plugin: LayoutForgePlugin,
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
				cls: "lf-fold-aside",
				text: fixable.length > 0 ? "Also left alone:" : "Left alone:",
			});
			const list = this.contentEl.createEl("ul", { cls: "lf-fold-list" });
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
			const list = this.contentEl.createEl("ul", { cls: "lf-fold-list" });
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
		private plugin: LayoutForgePlugin,
		private onDone: () => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText("Import config");
		this.contentEl.createEl("p", {
			text:
				"Paste a Layout Forge config. Presets merge into yours, and a preset of the " +
				"same name on the same field is updated rather than duplicated.",
		});

		const input = this.contentEl.createEl("textarea", {
			cls: "lf-import-textarea",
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

	constructor(app: App, private plugin: LayoutForgePlugin) {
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
		selectAll.settingEl.addClass("lf-export-all");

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

		let copy: ButtonComponent;
		new Setting(this.contentEl).addButton((btn) => {
			copy = btn
				.setButtonText("Copy")
				.setCta()
				.onClick(async () => {
					const ids = templates
						.map((t) => t.id)
						.filter((id) => this.chosen.has(id));
					await navigator.clipboard.writeText(this.plugin.exportLayouts(ids));
					new Notice(`Copied ${ids.length} layout(s) to the clipboard.`);
					this.close();
				});
		});

		// Nothing ticked is not an export, so the button says so rather than copying an
		// empty package.
		const update = (): void => {
			const count = this.chosen.size;
			copy.setButtonText(count === 0 ? "Nothing selected" : `Copy ${count} layout(s)`);
			copy.setDisabled(count === 0);
		};
		update();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class ImportModal extends Modal {
	private value = "";

	constructor(
		app: App,
		private plugin: LayoutForgePlugin,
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
			cls: "lf-import-textarea",
			attr: { placeholder: "Paste exported layout JSON here…", rows: "14" },
		});
		input.addEventListener("input", () => (this.value = input.value));

		new Setting(this.contentEl).addButton((btn) =>
			btn
				.setButtonText("Import")
				.setCta()
				.onClick(async () => {
					try {
						const { added, skipped, renamed } = await this.plugin.importBundle(
							this.value
						);
						const parts = [`Imported ${added.length} layout(s)`];
						if (skipped.length) parts.push(`${skipped.length} already up to date`);
						if (renamed.length) {
							parts.push(`renamed to avoid collisions: ${renamed.join(", ")}`);
						}
						new Notice(`${parts.join(" — ")}.`);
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
