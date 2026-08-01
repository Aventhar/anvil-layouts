import {
	App,
	Modal,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	parseYaml,
} from "obsidian";
import { BUILTIN_TEMPLATES } from "./src/builtins";
import { EDITOR_VIEW_TYPE, LayoutEditorView } from "./src/editor/view";
import { LayoutRenderChild, TemplateLookup } from "./src/renderer";
import {
	Block,
	InstanceSpec,
	LayoutTemplate,
	MAX_TEMPLATE_DEPTH,
	SCHEMA_VERSION,
} from "./src/types";

const BLOCK_LANGUAGE = "layout-forge";
const BUNDLE_FORMAT = 1;

interface LayoutForgeData {
	templates: LayoutTemplate[];
}

interface TemplateBundle {
	formatVersion: number;
	primary: string;
	templates: Record<string, LayoutTemplate>;
}

const DEFAULT_DATA: LayoutForgeData = { templates: [] };

export default class LayoutForgePlugin extends Plugin implements TemplateLookup {
	data: LayoutForgeData = DEFAULT_DATA;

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

	/** Opens the editor in a tab, reusing an existing one rather than stacking tabs. */
	async openEditor(templateId?: string): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(EDITOR_VIEW_TYPE);
		const leaf = existing[0] ?? this.app.workspace.getLeaf(true);
		if (!existing.length) {
			await leaf.setViewState({ type: EDITOR_VIEW_TYPE, active: true });
		}
		this.app.workspace.revealLeaf(leaf);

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
	 * Every template a layout depends on, walked transitively. Exporting without
	 * this produces a bundle that lands broken in the destination vault.
	 */
	private collectDependencies(id: string, into: Record<string, LayoutTemplate>, depth = 0): void {
		if (depth > MAX_TEMPLATE_DEPTH || into[id]) return;
		const template = this.get(id);
		if (!template) return;
		into[id] = template;

		const refs = new Set<string>(template.dependencies ?? []);
		const walk = (block: Block): void => {
			if (block.content?.templateId) refs.add(block.content.templateId);
			for (const child of block.children ?? []) walk(child);
		};
		walk(template.root);

		for (const ref of refs) this.collectDependencies(ref, into, depth + 1);
	}

	exportBundle(id: string): string {
		const templates: Record<string, LayoutTemplate> = {};
		this.collectDependencies(id, templates);
		const bundle: TemplateBundle = { formatVersion: BUNDLE_FORMAT, primary: id, templates };
		return JSON.stringify(bundle, null, 2);
	}

	/**
	 * Imports a bundle, renaming any incoming id that collides with an existing
	 * template and rewriting references inside the bundle so nesting survives.
	 */
	async importBundle(json: string): Promise<{ added: string[]; renamed: string[] }> {
		const parsed = JSON.parse(json) as TemplateBundle;
		if (!parsed || typeof parsed !== "object" || !parsed.templates) {
			throw new Error("That does not look like a Layout Forge export.");
		}
		if (parsed.formatVersion !== BUNDLE_FORMAT) {
			throw new Error(
				`Bundle format v${parsed.formatVersion} is not supported by this version.`
			);
		}

		const existing = new Set(this.allTemplates().map((t) => t.id));
		const rename = new Map<string, string>();

		for (const id of Object.keys(parsed.templates)) {
			if (!existing.has(id)) continue;
			let candidate = `${id}-imported`;
			let n = 2;
			while (existing.has(candidate)) candidate = `${id}-imported-${n++}`;
			rename.set(id, candidate);
			existing.add(candidate);
		}

		const remap = (id: string): string => rename.get(id) ?? id;
		const added: string[] = [];

		for (const [originalId, template] of Object.entries(parsed.templates)) {
			const copy: LayoutTemplate = JSON.parse(JSON.stringify(template));
			copy.id = remap(originalId);
			copy.schemaVersion = copy.schemaVersion ?? SCHEMA_VERSION;
			if (copy.dependencies) copy.dependencies = copy.dependencies.map(remap);

			const rewrite = (block: Block): void => {
				if (block.content?.templateId) {
					block.content.templateId = remap(block.content.templateId);
				}
				for (const child of block.children ?? []) rewrite(child);
			};
			rewrite(copy.root);

			this.data.templates.push(copy);
			added.push(copy.id);
		}

		await this.save();
		return { added, renamed: Array.from(rename.values()) };
	}
}

class LayoutForgeSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: LayoutForgePlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Import layout")
			.setDesc("Paste a Layout Forge export. Nested layouts come along with it.")
			.addButton((btn) =>
				btn.setButtonText("Import…").setCta().onClick(() => {
					new ImportModal(this.app, this.plugin, () => this.display()).open();
				})
			);

		new Setting(containerEl).setName("Layouts").setHeading();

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
		this.titleEl.setText("Import layout");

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
						const { added, renamed } = await this.plugin.importBundle(this.value);
						const note = renamed.length
							? ` (renamed to avoid collisions: ${renamed.join(", ")})`
							: "";
						new Notice(`Imported ${added.length} layout(s)${note}.`);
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
