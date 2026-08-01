import {
	App,
	Component,
	MarkdownRenderChild,
	MarkdownRenderer,
	TFile,
} from "obsidian";
import {
	Block,
	BlockStyle,
	InstanceSpec,
	LayoutTemplate,
	MAX_TEMPLATE_DEPTH,
} from "./types";

export interface TemplateLookup {
	get(id: string): LayoutTemplate | undefined;
}

/**
 * Renders one `layout-forge` block. Extends MarkdownRenderChild so Obsidian
 * handles teardown when the note closes or the block is re-rendered.
 */
export class LayoutRenderChild extends MarkdownRenderChild {
	/**
	 * Child components for nested MarkdownRenderer calls live in a per-pass
	 * Component. Without this, every re-render leaks the previous pass's
	 * listeners — and metadata changes re-render often.
	 */
	private pass: Component | null = null;

	/**
	 * Fired once a render pass has fully settled. The editor uses this to re-apply
	 * its selection highlight, which the render would otherwise have wiped.
	 */
	onRendered: (() => void) | null = null;

	constructor(
		containerEl: HTMLElement,
		private app: App,
		private templates: TemplateLookup,
		private spec: InstanceSpec,
		private sourcePath: string
	) {
		super(containerEl);
	}

	onload(): void {
		void this.render();

		// Re-render when this note's frontmatter or headings change, so
		// property- and section-bound blocks stay live.
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				if (file.path === this.sourcePath) void this.render();
			})
		);
	}

	onunload(): void {
		this.teardownPass();
	}

	private teardownPass(): void {
		if (this.pass) {
			this.removeChild(this.pass);
			this.pass = null;
		}
	}

	async render(): Promise<void> {
		this.teardownPass();
		const pass = new Component();
		this.addChild(pass);
		this.pass = pass;

		const root = this.containerEl;
		root.empty();
		root.addClass("layout-forge");

		try {
			const template = this.templates.get(this.spec.layout);
			if (!template) {
				this.renderError(
					root,
					`Unknown layout "${this.spec.layout}". Check Settings → Layout Forge for available layouts.`
				);
				return;
			}

			this.applyTemplateStyles(root, template);
			await this.renderBlock(template.root, root, pass, 0, new Set([template.id]));
		} catch (err) {
			this.renderError(root, err instanceof Error ? err.message : String(err));
		} finally {
			// Runs on the error paths too, so the editor highlight is never left stale.
			this.onRendered?.();
		}
	}

	/** Layout styles travel with the template, injected as scoped custom properties. */
	private applyTemplateStyles(el: HTMLElement, template: LayoutTemplate): void {
		if (!template.styles) return;
		for (const [key, value] of Object.entries(template.styles)) {
			el.style.setProperty(key.startsWith("--") ? key : `--${key}`, value);
		}
	}

	private async renderBlock(
		block: Block,
		parent: HTMLElement,
		pass: Component,
		depth: number,
		seen: Set<string>
	): Promise<void> {
		if (depth > MAX_TEMPLATE_DEPTH) {
			this.renderError(parent, `Nesting deeper than ${MAX_TEMPLATE_DEPTH} levels — stopping.`);
			return;
		}

		const el = parent.createDiv({ cls: `lf-block lf-${block.type}` });
		// Lets the editor highlight the rendered counterpart of a selected block
		// without re-rendering the preview.
		el.dataset.lfBlockId = block.id;
		if (block.className) el.addClass(block.className);
		this.applyPlacement(el, block);
		this.applyStyle(el, block.style);

		switch (block.type) {
			case "container":
				this.applyLayout(el, block);
				for (const child of block.children ?? []) {
					await this.renderBlock(child, el, pass, depth, seen);
				}
				return;

			case "divider":
				el.createEl("hr");
				return;

			case "templateRef":
				await this.renderTemplateRef(block, el, pass, depth, seen);
				return;

			default:
				await this.renderContent(block, el, pass);
		}
	}

	private async renderTemplateRef(
		block: Block,
		el: HTMLElement,
		pass: Component,
		depth: number,
		seen: Set<string>
	): Promise<void> {
		const id = block.content?.templateId;
		if (!id) {
			this.renderError(el, "Template block has no templateId.");
			return;
		}
		// A -> B -> A would hang Obsidian. Refuse rather than recurse.
		if (seen.has(id)) {
			this.renderError(
				el,
				`Circular layout reference: "${id}" already appears higher in this tree.`
			);
			return;
		}
		const nested = this.templates.get(id);
		if (!nested) {
			this.renderError(el, `Nested layout "${id}" not found in this vault.`);
			return;
		}
		this.applyTemplateStyles(el, nested);
		await this.renderBlock(nested.root, el, pass, depth + 1, new Set([...seen, id]));
	}

	private async renderContent(
		block: Block,
		el: HTMLElement,
		pass: Component
	): Promise<void> {
		const resolved = await this.resolveContent(block);

		if (resolved.empty) {
			el.addClass("lf-empty");
			el.setText(resolved.markdown);
			return;
		}

		if (block.type === "heading") {
			const level = Math.min(Math.max(block.level ?? 2, 1), 6);
			const heading = el.createEl(`h${level}` as keyof HTMLElementTagNameMap);
			// Headings render inline so bold/links still work inside them.
			await MarkdownRenderer.render(
				this.app,
				resolved.markdown,
				heading as HTMLElement,
				this.sourcePath,
				pass
			);
			this.unwrapSingleParagraph(heading as HTMLElement);
			return;
		}

		// This is what makes other plugins' code blocks work: render() runs every
		// registered markdown post-processor, so dataview/charts/tasks all fire.
		await MarkdownRenderer.render(this.app, resolved.markdown, el, this.sourcePath, pass);
	}

	/** A heading whose content came back wrapped in <p> looks wrong — flatten it. */
	private unwrapSingleParagraph(el: HTMLElement): void {
		if (el.childNodes.length === 1 && el.firstElementChild?.tagName === "P") {
			const p = el.firstElementChild as HTMLElement;
			el.replaceChildren(...Array.from(p.childNodes));
		}
	}

	private async resolveContent(
		block: Block
	): Promise<{ markdown: string; empty: boolean }> {
		const content = block.content;
		if (!content) return { markdown: "", empty: true };

		// Free-typed content for THIS note always wins where it exists.
		const instanceText = this.spec.blocks?.[block.id];

		const literal = (): { markdown: string; empty: boolean } => {
			const text = instanceText ?? content.value ?? "";
			if (text.trim().length > 0) return { markdown: text, empty: false };
			return { markdown: content.placeholder ?? "", empty: true };
		};

		switch (content.source) {
			case "literal":
				return literal();

			case "property": {
				const value = this.readProperty(content.property);
				if (value !== null) return { markdown: value, empty: false };
				return this.applyFallback(content.fallback, literal);
			}

			case "section": {
				const text = await this.readSection(content.heading);
				if (text !== null && text.trim().length > 0) {
					return { markdown: text, empty: false };
				}
				return this.applyFallback(content.fallback, literal);
			}

			case "embed": {
				if (!content.target) return this.applyFallback(content.fallback, literal);
				return { markdown: `![[${content.target}]]`, empty: false };
			}

			default:
				return literal();
		}
	}

	private applyFallback(
		fallback: string | undefined,
		literal: () => { markdown: string; empty: boolean }
	): { markdown: string; empty: boolean } {
		if (fallback === "literal") return literal();
		if (fallback !== undefined) return { markdown: fallback, empty: false };
		return { markdown: "", empty: true };
	}

	private readProperty(key: string | undefined): string | null {
		if (!key) return null;
		const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
		if (!(file instanceof TFile)) return null;
		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		if (!frontmatter) return null;

		const raw = frontmatter[key];
		if (raw === undefined || raw === null || raw === "") return null;

		// Lists become markdown lists so they render as lists, not "a,b,c".
		if (Array.isArray(raw)) {
			if (raw.length === 0) return null;
			return raw.map((item) => `- ${String(item)}`).join("\n");
		}
		if (typeof raw === "object") return "```json\n" + JSON.stringify(raw, null, 2) + "\n```";
		return String(raw);
	}

	/** Pull everything under a `## Heading` up to the next heading of equal-or-higher level. */
	private async readSection(heading: string | undefined): Promise<string | null> {
		if (!heading) return null;
		const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
		if (!(file instanceof TFile)) return null;

		const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
		const wanted = heading.trim().toLowerCase();
		const index = headings.findIndex((h) => h.heading.trim().toLowerCase() === wanted);
		if (index === -1) return null;

		const body = await this.app.vault.cachedRead(file);
		const start = headings[index].position.end.offset;
		let end = body.length;
		for (let i = index + 1; i < headings.length; i++) {
			if (headings[i].level <= headings[index].level) {
				end = headings[i].position.start.offset;
				break;
			}
		}
		return body.slice(start, end).trim();
	}

	private applyLayout(el: HTMLElement, block: Block): void {
		const layout = block.layout;
		if (!layout || layout.mode === "flow") return;

		el.style.display = "grid";
		if (layout.columns?.length) {
			el.style.gridTemplateColumns = layout.columns.join(" ");
		}
		if (layout.rows?.length) {
			el.style.gridTemplateRows = layout.rows.join(" ");
		}
		el.style.gap = layout.gap ?? "1rem";
		if (layout.align) el.style.alignItems = layout.align;
	}

	private applyPlacement(el: HTMLElement, block: Block): void {
		if (block.placement?.col) el.style.gridColumn = block.placement.col;
		if (block.placement?.row) el.style.gridRow = block.placement.row;
	}

	private applyStyle(el: HTMLElement, style: BlockStyle | undefined): void {
		if (!style) return;
		const s = el.style;
		if (style.background) s.background = style.background;
		if (style.color) s.color = style.color;
		if (style.padding) s.padding = style.padding;
		if (style.border) s.border = style.border;
		if (style.borderRadius) s.borderRadius = style.borderRadius;
		if (style.fontSize) s.fontSize = style.fontSize;
		if (style.fontFamily) s.fontFamily = style.fontFamily;
		if (style.textAlign) s.textAlign = style.textAlign;
		if (style.minHeight) s.minHeight = style.minHeight;
		if (style.maxHeight) s.maxHeight = style.maxHeight;
		// A fixed height without an overflow policy silently clips content.
		if (style.overflow) s.overflow = style.overflow;
		else if (style.maxHeight) s.overflow = "auto";
		if (style.textColumns && style.textColumns > 1) {
			s.columnCount = String(style.textColumns);
			s.columnGap = "1.5rem";
		}
	}

	private renderError(parent: HTMLElement, message: string): void {
		parent.createDiv({ cls: "lf-error", text: `Layout Forge: ${message}` });
	}
}
