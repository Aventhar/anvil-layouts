import {
	App,
	Events,
	Modal,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	parseYaml,
} from "obsidian";
import { BUILTIN_TEMPLATES } from "./src/builtins";
import { EDITOR_VIEW_TYPE, LayoutEditorView } from "./src/editor/view";
import { HELP, HelpKey } from "./src/editor/help";
import { buildBundle, parseBundle, planImport } from "./src/bundle";
import { layoutIdsIn } from "./src/fences";
import {
	CustomPreset,
	exportConfig,
	mergePresets,
	parseConfig,
	removePreset,
} from "./src/presets";
import { LayoutRenderChild, TemplateLookup } from "./src/renderer";
import { InstanceSpec, LayoutTemplate } from "./src/types";

// Deliberately not shortened to "lf": a two-letter language is far more likely to
// collide with another plugin's code block, and the loser of that race renders nothing.
const BLOCK_LANGUAGE = "layout-forge";

interface LayoutForgeData {
	templates: LayoutTemplate[];
	/** Editor-only: outline every block in the preview. Persisted so it survives reopening. */
	showGridInPreview: boolean;
	/** Named values the user saved on individual fields. */
	presets: CustomPreset[];
}

const DEFAULT_DATA: LayoutForgeData = {
	templates: [],
	showGridInPreview: true,
	presets: [],
};

export default class LayoutForgePlugin extends Plugin implements TemplateLookup {
	data: LayoutForgeData = DEFAULT_DATA;

	/** Fires "changed" with a template id. Render children listen and redraw. */
	readonly templateEvents = new Events();

	async onload(): Promise<void> {
		this.data = Object.assign({}, DEFAULT_DATA, await this.loadData());

		this.registerMarkdownCodeBlockProcessor(BLOCK_LANGUAGE, (source, el, ctx) => {
			let spec: InstanceSpec | null = null;
			try {
				spec = (parseYaml(source) ?? null) as InstanceSpec | null;
			} catch (err) {
				el.createDiv({
					cls: "lf-error",
					text: `Layout Forge: could not parse this block's YAML — ${
						err instanceof Error ? err.message : String(err)
					}`,
				});
				return;
			}

			if (!spec || typeof spec.layout !== "string" || spec.layout.length === 0) {
				el.createDiv({
					cls: "lf-error",
					text: 'Layout Forge: this block needs a "layout:" line naming a saved layout.',
				});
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
				// A fence on line 1 shows raw in Live Preview, because the cursor lands
				// inside it when the note opens. A leading blank line avoids that.
				const atTop = editor.getCursor().line === 0;
				editor.replaceSelection(
					(atTop ? "\n" : "") +
						"```" +
						BLOCK_LANGUAGE +
						"\n" +
						`layout: ${first ? first.id : "recipe-card"}\n` +
						"blocks: {}\n" +
						"```\n"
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
	 * Opens a layout in its own tab.
	 *
	 * An existing editor is only ever reused when it is already on the layout being
	 * asked for — otherwise a second tab opens alongside it. Editors are therefore
	 * never replaced out from under work in progress, and the same layout never ends
	 * up open twice in two tabs that could disagree with each other.
	 */
	async openEditor(templateId?: string): Promise<void> {
		const target =
			templateId ?? (await this.activeNoteLayouts())[0] ?? this.allTemplates()[0]?.id;

		const open = this.app.workspace.getLeavesOfType(EDITOR_VIEW_TYPE);
		const showing = open.find(
			(leaf) =>
				leaf.view instanceof LayoutEditorView && leaf.view.loadedTemplateId === target
		);
		if (showing) {
			this.app.workspace.revealLeaf(showing);
			return;
		}

		const leaf = this.app.workspace.getLeaf(true);
		await leaf.setViewState({ type: EDITOR_VIEW_TYPE, active: true });
		this.app.workspace.revealLeaf(leaf);

		// A view with no explicit target aims itself at the active note in onOpen.
		if (templateId && leaf.view instanceof LayoutEditorView) {
			leaf.view.loadTemplate(templateId);
		}
	}

	/** User templates shadow builtins of the same id, so shipped examples stay editable. */
	allTemplates(): LayoutTemplate[] {
		const byId = new Map<string, LayoutTemplate>();
		for (const t of BUILTIN_TEMPLATES) byId.set(t.id, t);
		for (const t of this.data.templates) byId.set(t.id, t);
		return Array.from(byId.values());
	}

	get(id: string): LayoutTemplate | undefined {
		return this.allTemplates().find((t) => t.id === id);
	}

	isBuiltin(id: string): boolean {
		return (
			BUILTIN_TEMPLATES.some((t) => t.id === id) &&
			!this.data.templates.some((t) => t.id === id)
		);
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

	/** Presets and editor preferences, as a file that can be carried to another vault. */
	exportConfig(): string {
		return exportConfig(this.data.presets, {
			showGridInPreview: this.data.showGridInPreview,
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

		await this.save();
		return { added, replaced };
	}

	exportBundle(id: string): string {
		const template = this.get(id);
		return JSON.stringify(buildBundle([id], (t) => this.get(t), template?.id ?? id), null, 2);
	}

	/** Every layout in the vault, as one file. Nested dependencies come along once. */
	exportAllLayouts(): string {
		const ids = this.allTemplates().map((t) => t.id);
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
			.setName("Export all layouts")
			.setDesc(
				"Every layout in this vault as one file. Each layout can also be exported " +
					"on its own, below."
			)
			.addButton((btn) =>
				btn.setButtonText("Copy all").onClick(async () => {
					const count = this.plugin.allTemplates().length;
					await navigator.clipboard.writeText(this.plugin.exportAllLayouts());
					new Notice(`Copied ${count} layout(s) to the clipboard.`);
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
			const builtin = this.plugin.isBuiltin(template.id);
			const setting = new Setting(containerEl)
				.setName(template.name)
				.setDesc(
					`${template.id}${builtin ? " · shipped example" : ""}` +
						(template.description ? ` — ${template.description}` : "")
				);

			setting.addButton((btn) =>
				btn
					.setButtonText("Edit")
					.setTooltip("Open this layout in the editor")
					.onClick(() => void this.plugin.openEditor(template.id))
			);

			setting.addButton((btn) =>
				btn
					.setButtonText("Copy export")
					.setTooltip("Copy this layout and its dependencies to the clipboard")
					.onClick(async () => {
						await navigator.clipboard.writeText(
							this.plugin.exportBundle(template.id)
						);
						new Notice(`Copied "${template.name}" to the clipboard.`);
					})
			);

			if (!builtin) {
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
