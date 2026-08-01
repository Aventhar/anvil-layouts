import {
	ButtonComponent,
	ItemView,
	Notice,
	Setting,
	TFile,
	WorkspaceLeaf,
	setIcon,
} from "obsidian";
import type LayoutForgePlugin from "../../main";
import { LayoutRenderChild } from "../renderer";
import { Block, BlockType, InstanceSpec, LayoutTemplate } from "../types";
import { renderInspector } from "./inspector";
import {
	blockLabel,
	findBlock,
	indentBlock,
	makeBlock,
	makeTemplate,
	moveBlock,
	newBlockId,
	outdentBlock,
	removeBlock,
} from "./tree";

export const EDITOR_VIEW_TYPE = "layout-forge-editor";

const ADDABLE: Array<{ type: BlockType; label: string }> = [
	{ type: "markdown", label: "Markdown" },
	{ type: "heading", label: "Heading" },
	{ type: "container", label: "Container" },
	{ type: "templateRef", label: "Nested layout" },
	{ type: "divider", label: "Divider" },
];

export class LayoutEditorView extends ItemView {
	private draft: LayoutTemplate | null = null;
	private selectedId: string | null = null;
	private dirty = false;

	private treeEl!: HTMLElement;
	private inspectorEl!: HTMLElement;
	private previewEl!: HTMLElement;
	private headerEl!: HTMLElement;
	private previewChild: LayoutRenderChild | null = null;

	constructor(leaf: WorkspaceLeaf, private plugin: LayoutForgePlugin) {
		super(leaf);
	}

	getViewType(): string {
		return EDITOR_VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.draft ? `Layout: ${this.draft.name}` : "Layout Forge";
	}

	getIcon(): string {
		return "layout-grid";
	}

	async onOpen(): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass("lf-editor");

		this.headerEl = root.createDiv({ cls: "lf-editor-header" });

		const body = root.createDiv({ cls: "lf-editor-body" });

		// Blocks above preview in one column, inspector alongside on the right.
		const stack = body.createDiv({ cls: "lf-editor-stack" });

		const treePane = stack.createDiv({ cls: "lf-editor-pane lf-editor-tree-pane" });
		this.treeEl = treePane.createDiv({ cls: "lf-editor-tree" });

		const previewPane = stack.createDiv({ cls: "lf-editor-pane lf-editor-preview-pane" });
		previewPane.createDiv({ cls: "lf-editor-pane-title", text: "Preview" });
		this.previewEl = previewPane.createDiv({ cls: "lf-editor-preview" });

		const right = body.createDiv({ cls: "lf-editor-pane lf-editor-inspector-pane" });
		this.inspectorEl = right.createDiv({ cls: "lf-editor-inspector" });

		this.loadTemplate(this.plugin.allTemplates()[0]?.id ?? null);
	}

	async onClose(): Promise<void> {
		this.teardownPreview();
	}

	/** Opens a layout for editing. Always works on a deep copy so Cancel is real. */
	loadTemplate(id: string | null): void {
		const source = id ? this.plugin.get(id) : null;
		this.draft = source ? (JSON.parse(JSON.stringify(source)) as LayoutTemplate) : null;
		this.selectedId = this.draft?.root.id ?? null;
		this.dirty = false;
		this.rebuild(true);
	}

	private rebuild(structural: boolean): void {
		this.renderHeader();
		if (structural) this.renderTree();
		this.renderInspectorPane();
		void this.renderPreview();
	}

	private renderHeader(): void {
		const el = this.headerEl;
		el.empty();

		const picker = new Setting(el).setClass("lf-editor-picker").addDropdown((dd) => {
			dd.addOption("", "(choose a layout)");
			for (const t of this.plugin.allTemplates()) dd.addOption(t.id, t.name);
			dd.setValue(this.draft?.id ?? "").onChange((v) => {
				if (this.dirty && !confirm("Discard unsaved changes to this layout?")) {
					this.renderHeader();
					return;
				}
				this.loadTemplate(v || null);
			});
		});

		picker.addButton((b) =>
			b
				.setButtonText("New")
				.setTooltip("Create a new layout")
				.onClick(() => {
					const id = newBlockId("layout");
					this.draft = makeTemplate("Untitled layout", id);
					this.selectedId = this.draft.root.id;
					this.dirty = true;
					this.rebuild(true);
				})
		);

		if (this.draft) {
			picker.addButton((b) =>
				b
					.setButtonText("Duplicate")
					.onClick(() => {
						if (!this.draft) return;
						this.draft = JSON.parse(JSON.stringify(this.draft)) as LayoutTemplate;
						this.draft.id = newBlockId("layout");
						this.draft.name = `${this.draft.name} copy`;
						this.dirty = true;
						this.rebuild(true);
					})
			);

			picker.addButton((b) =>
				b
					.setButtonText(this.dirty ? "Save •" : "Save")
					.setCta()
					.onClick(() => void this.save())
			);
		}

		if (!this.draft) {
			el.createDiv({
				cls: "lf-editor-hint",
				text: "Choose a layout to edit, or create a new one.",
			});
			return;
		}

		new Setting(el).setName("Name").addText((t) =>
			t.setValue(this.draft?.name ?? "").onChange((v) => {
				if (!this.draft) return;
				this.draft.name = v;
				this.markDirty();
			})
		);

		new Setting(el)
			.setName("Description")
			.addText((t) =>
				t.setValue(this.draft?.description ?? "").onChange((v) => {
					if (!this.draft) return;
					this.draft.description = v || undefined;
					this.markDirty();
				})
			);
	}

	private markDirty(): void {
		if (this.dirty) return;
		this.dirty = true;
		this.renderHeader();
	}

	private renderTree(): void {
		const el = this.treeEl;
		el.empty();
		if (!this.draft) return;

		el.createDiv({ cls: "lf-editor-pane-title", text: "Blocks" });
		this.renderTreeNode(this.draft.root, el, 0);
	}

	private renderTreeNode(block: Block, parent: HTMLElement, depth: number): void {
		const row = parent.createDiv({ cls: "lf-tree-row" });
		row.style.paddingLeft = `${depth * 14}px`;
		if (block.id === this.selectedId) row.addClass("is-selected");

		const icon = row.createSpan({ cls: "lf-tree-icon" });
		setIcon(icon, iconFor(block.type));

		row.createSpan({ cls: "lf-tree-label", text: blockLabel(block) });
		row.addEventListener("click", (evt) => {
			if ((evt.target as HTMLElement).closest(".lf-tree-actions")) return;
			this.selectedId = block.id;
			this.renderTree();
			this.renderInspectorPane();
			this.applyPreviewHighlight();
		});

		const actions = row.createDiv({ cls: "lf-tree-actions" });
		const isRoot = block.id === this.draft?.root.id;

		this.actionButton(actions, "chevron-up", "Move up", () => {
			if (this.draft && moveBlock(this.draft.root, block.id, -1)) this.structuralChange();
		}, isRoot);

		this.actionButton(actions, "chevron-down", "Move down", () => {
			if (this.draft && moveBlock(this.draft.root, block.id, 1)) this.structuralChange();
		}, isRoot);

		this.actionButton(actions, "indent", "Move into the container above", () => {
			if (!this.draft) return;
			if (indentBlock(this.draft.root, block.id)) this.structuralChange();
			else new Notice("Needs a container directly above it to move into.");
		}, isRoot);

		this.actionButton(actions, "outdent", "Move out of this container", () => {
			if (this.draft && outdentBlock(this.draft.root, block.id)) this.structuralChange();
		}, isRoot);

		this.actionButton(actions, "trash-2", "Delete", () => {
			if (!this.draft) return;
			if (removeBlock(this.draft.root, block.id)) {
				if (this.selectedId === block.id) this.selectedId = this.draft.root.id;
				this.structuralChange();
			}
		}, isRoot);

		if (block.type === "container") {
			const adder = parent.createDiv({ cls: "lf-tree-add" });
			adder.style.paddingLeft = `${(depth + 1) * 14}px`;
			for (const { type, label } of ADDABLE) {
				const btn = adder.createEl("button", { cls: "lf-tree-add-btn", text: `+ ${label}` });
				btn.addEventListener("click", () => {
					const created = makeBlock(type);
					block.children = block.children ?? [];
					block.children.push(created);
					this.selectedId = created.id;
					this.structuralChange();
				});
			}

			for (const child of block.children ?? []) {
				this.renderTreeNode(child, parent, depth + 1);
			}
		}
	}

	private actionButton(
		parent: HTMLElement,
		icon: string,
		tooltip: string,
		onClick: () => void,
		hidden = false
	): void {
		if (hidden) return;
		const btn = new ButtonComponent(parent);
		btn.setIcon(icon).setTooltip(tooltip).setClass("lf-tree-action").onClick(onClick);
	}

	private structuralChange(): void {
		this.markDirty();
		this.renderTree();
		this.renderInspectorPane();
		void this.renderPreview();
	}

	private renderInspectorPane(): void {
		this.inspectorEl.empty();
		if (!this.draft) return;

		this.inspectorEl.createDiv({ cls: "lf-editor-pane-title", text: "Selected block" });

		const block = this.selectedId ? findBlock(this.draft.root, this.selectedId) : null;
		if (!block) {
			this.inspectorEl.createDiv({
				cls: "lf-editor-hint",
				text: "Select a block on the left.",
			});
			return;
		}

		renderInspector(this.inspectorEl.createDiv(), block, {
			templates: this.plugin.allTemplates(),
			editingId: this.draft.id,
			onChange: (structural) => {
				this.markDirty();
				if (structural) {
					this.renderTree();
					this.renderInspectorPane();
				}
				void this.renderPreview();
			},
		});
	}

	/**
	 * Previews the draft against the last-open note, so property and section blocks
	 * show real data instead of placeholders wherever possible.
	 */
	private async renderPreview(): Promise<void> {
		this.teardownPreview();
		this.previewEl.empty();
		if (!this.draft) return;

		const file = this.previewFile();
		const banner = this.previewEl.createDiv({ cls: "lf-editor-preview-source" });
		banner.setText(
			file
				? `Showing data from "${file.basename}"`
				: "No note open — property and section blocks will show placeholders."
		);

		// The draft is not saved yet, so the preview resolves layouts from a lookup
		// that prefers the in-progress copy over what is on disk.
		const draft = this.draft;
		const lookup = {
			get: (id: string): LayoutTemplate | undefined =>
				id === draft.id ? draft : this.plugin.get(id),
		};

		const spec: InstanceSpec = { layout: draft.id };
		const child = new LayoutRenderChild(
			this.previewEl.createDiv(),
			this.app,
			lookup,
			spec,
			file?.path ?? ""
		);
		// Re-applied after every pass, including the metadata-triggered re-renders
		// that would otherwise silently drop the highlight.
		child.onRendered = () => this.applyPreviewHighlight(false);

		this.previewChild = child;
		this.addChild(child);
	}

	/**
	 * Rings the selected block's rendered counterpart. Works off data attributes
	 * stamped by the renderer, so selecting a block costs a query, not a re-render.
	 */
	private applyPreviewHighlight(scroll = true): void {
		const previous = this.previewEl.querySelectorAll(".lf-preview-selected");
		previous.forEach((el) => el.removeClass("lf-preview-selected"));
		if (!this.selectedId) return;

		const match = this.previewEl.querySelector<HTMLElement>(
			`[data-lf-block-id="${CSS.escape(this.selectedId)}"]`
		);
		if (!match) return;

		match.addClass("lf-preview-selected");
		if (scroll) match.scrollIntoView({ block: "nearest", behavior: "smooth" });
	}

	private previewFile(): TFile | null {
		// getActiveFile() keeps returning the last markdown note even while this
		// editor tab has focus, which is exactly the note we want to preview against.
		return this.app.workspace.getActiveFile();
	}

	private teardownPreview(): void {
		if (this.previewChild) {
			this.removeChild(this.previewChild);
			this.previewChild = null;
		}
	}

	private async save(): Promise<void> {
		if (!this.draft) return;
		if (!this.draft.name.trim()) {
			new Notice("Give the layout a name first.");
			return;
		}

		const index = this.plugin.data.templates.findIndex((t) => t.id === this.draft?.id);
		const copy = JSON.parse(JSON.stringify(this.draft)) as LayoutTemplate;
		if (index === -1) this.plugin.data.templates.push(copy);
		else this.plugin.data.templates[index] = copy;

		await this.plugin.save();
		this.dirty = false;
		this.renderHeader();
		new Notice(`Saved "${copy.name}".`);
	}
}

function iconFor(type: BlockType): string {
	switch (type) {
		case "container":
			return "layout-grid";
		case "heading":
			return "heading";
		case "templateRef":
			return "package";
		case "divider":
			return "minus";
		default:
			return "text";
	}
}
