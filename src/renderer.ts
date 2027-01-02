import { SavedStyle, resolveStyle } from "./saved-styles";
import { fontFamilyValue, withFallback } from "./font-names";
import { linksLook } from "./links";
import { tablesListsLook } from "./tables-lists";
import { matchRule, styleWithRule } from "./by-value";
import { readPath } from "./property-path";
import { withoutLayoutBlocks } from "./fences";
import { pictureFrameCss } from "./kit/frames";
import {
	AnvilChroniclesApi,
	AnvilLandmarksApi,
	CHRONICLES_API_VERSION,
	CHRONICLES_PLUGIN_ID,
	LANDMARKS_API_VERSION,
	LANDMARKS_PLUGIN_ID,
	getApi,
} from "./kit";
import { inUnit } from "./lengths";
import { inCalendar } from "./dates";
import {
	App,
	Component,
	Events,
	MarkdownRenderChild,
	MarkdownRenderer,
	TFile,
} from "obsidian";
import {
	Block,
	BlockContent,
	BlockStyle,
	InstanceSpec,
	LayoutTemplate,
	MAX_TEMPLATE_DEPTH,
	resolveLayoutMode,
	ValueRule,
} from "./types";

/**
 * The red box, with the reason on top and what to do about it underneath.
 *
 * Every error here is reachable by an ordinary edit — a mistyped layout name, a file
 * that moved — so the box has to say how to put it right. A reader who has to search
 * the documentation to understand the message has been told nothing.
 */
export function renderErrorBox(
	parent: HTMLElement,
	message: string,
	hint?: string,
	example?: string
): HTMLElement {
	const box = parent.createDiv({ cls: "al-error" });
	box.createDiv({ cls: "al-error-message", text: `Anvil-Layouts: ${message}` });
	if (hint) box.createDiv({ cls: "al-error-hint", text: hint });
	// Its own element rather than more lines of the hint: an example has to be
	// monospaced and must not re-wrap, or its indentation stops meaning anything.
	if (example) box.createEl("pre", { cls: "al-error-example", text: example });
	return box;
}

/** A short example of a correct block, for errors about the block's own text. */
export function exampleFence(layout = "your-layout-name"): string {
	return ["```anvil-layouts", `layout: ${layout}`, "blocks:", "  title: Some text", "```"].join(
		"\n"
	);
}

export interface TemplateLookup {
	get(id: string): LayoutTemplate | undefined;
	/** Every layout in the vault, for naming the alternatives when one is not found. */
	allTemplates?(): LayoutTemplate[];
	/**
	 * Fires "changed" with a template id whenever a layout is saved, imported or
	 * deleted. Optional: the editor's own preview drives its refreshes directly and
	 * has nothing to subscribe to.
	 */
	templateEvents?: Events;
	/** A saved style by id, for blocks that take their look from one. */
	savedStyle?(id: string): SavedStyle | undefined;
}

export interface BackgroundLayers {
	image: string;
	size?: string;
	position?: string;
	repeat?: string;
	blend?: string;
}

type BackgroundStyle = Pick<
	BlockStyle,
	| "backgroundSize"
	| "backgroundPosition"
	| "backgroundRepeat"
	| "backgroundDim"
	| "backgroundDimTone"
	| "gradientFrom"
	| "gradientTo"
	| "gradientDirection"
	| "backgroundBlend"
>;

/** The block's gradient as a CSS image, or null when it has none. */
export function gradientImage(style: BackgroundStyle): string | null {
	if (!style.gradientFrom && !style.gradientTo) return null;
	const from = style.gradientFrom || "transparent";
	const to = style.gradientTo || "transparent";
	if (style.gradientDirection === "radial") return `radial-gradient(${from}, ${to})`;
	return `linear-gradient(${style.gradientDirection || "to bottom"}, ${from}, ${to})`;
}

/**
 * Builds a block's background layers: the dim wash, then the picture, then the
 * gradient, top to bottom, with the background color beneath them all.
 *
 * Every list is in that layer order, so each layer's size, position, repeat and blend
 * stay matched to it. A layer the block does not have is left out entirely, rather
 * than drawn as nothing — so a block with only a picture produces the same CSS it
 * always did.
 */
export function backgroundLayers(url: string | null, style: BackgroundStyle): BackgroundLayers | null {
	const layers: Array<{ image: string; size: string; position: string; repeat: string; blend: string }> = [];
	const dim = Math.min(Math.max(style.backgroundDim ?? 0, 0), 100) / 100;

	if (url && dim > 0) {
		const rgb = style.backgroundDimTone === "light" ? "255, 255, 255" : "0, 0, 0";
		const tint = `rgba(${rgb}, ${dim})`;
		layers.push({
			image: `linear-gradient(${tint}, ${tint})`,
			size: "100% 100%",
			position: "0% 0%",
			repeat: "no-repeat",
			blend: "normal",
		});
	}
	if (url) {
		// The picture's own values fall back to the CSS initial values, since an unset
		// field means exactly that.
		layers.push({
			image: `url("${url.replace(/"/g, "%22")}")`,
			size: style.backgroundSize || "auto",
			position: style.backgroundPosition || "0% 0%",
			repeat: style.backgroundRepeat || "repeat",
			blend: style.backgroundBlend || "normal",
		});
	}
	const gradient = gradientImage(style);
	if (gradient) {
		layers.push({ image: gradient, size: "auto", position: "0% 0%", repeat: "no-repeat", blend: "normal" });
	}
	if (layers.length === 0) return null;

	// A lone picture keeps exactly the CSS it produced before gradients existed.
	if (layers.length === 1 && url) {
		return {
			image: layers[0].image,
			size: style.backgroundSize,
			position: style.backgroundPosition,
			repeat: style.backgroundRepeat,
			// Blending the picture with the color beneath is the point of this field.
			blend: style.backgroundBlend,
		};
	}

	const join = (key: "image" | "size" | "position" | "repeat" | "blend"): string =>
		layers.map((layer) => layer[key]).join(", ");
	return {
		image: join("image"),
		size: join("size"),
		position: join("position"),
		repeat: join("repeat"),
		blend: layers.some((layer) => layer.blend !== "normal") ? join("blend") : undefined,
	};
}

/** The background layers for a block with an image. Kept for its callers; see backgroundLayers. */
export function composeBackground(url: string, style: BackgroundStyle): BackgroundLayers {
	return backgroundLayers(url, style) ?? { image: "none" };
}

/** What a block's content came to: markdown to draw, or the placeholder if empty. */
interface Resolved {
	markdown: string;
	empty: boolean;
	/**
	 * Set when the text is the note's own, or the layout's default standing in for it:
	 * what the note could type here instead. Carries the text as the note has it.
	 */
	noteText?: string;
}

/** The note a link points at: its target without any #heading, ^block or |alias. */
export function linkTarget(href: string): string {
	return href.split("|")[0].split("#")[0].trim();
}

/** A property value as markdown. A group of values shows as JSON, readable if not pretty. */
export function propertyText(raw: unknown): string {
	if (typeof raw === "object" && raw !== null) return "```json\n" + JSON.stringify(raw, null, 2) + "\n```";
	return String(raw);
}

/**
 * A layout block's `blocks:` list as text, whatever YAML made of it.
 *
 * A note writes `hp: 12`, `done: true`, `date: 2024-01-01` or a list as freely as
 * text, and YAML reads those as numbers, flags, dates and arrays. Each becomes the
 * text it was typed as, a list a markdown list, so one entry can't stop the whole
 * layout drawing. Anything not a mapping counts as no list at all.
 */
export function noteBlocks(raw: unknown): Record<string, string> | undefined {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (value === null || value === undefined) continue;
		if (typeof value === "string") out[key] = value;
		else if (value instanceof Date) out[key] = dateText(value);
		else if (Array.isArray(value)) {
			out[key] = value
				.filter((item) => item !== null && item !== undefined)
				.map((item) => `- ${item instanceof Date ? dateText(item) : propertyText(item)}`)
				.join("\n");
		} else out[key] = propertyText(value);
	}
	return out;
}

/** A date as it was most likely typed: the day alone when no time was given. */
function dateText(date: Date): string {
	const iso = date.toISOString();
	return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
}

/**
 * A list property's items as text, one per block copy, or null when the value is
 * not a list or has nothing in it. Blank items are skipped: a stray "-" in the
 * frontmatter should not draw an empty pill.
 */
export function listItems(raw: unknown): string[] | null {
	if (!Array.isArray(raw)) return null;
	const items = raw
		.filter((item) => item !== null && item !== undefined && String(item).trim() !== "")
		.map(propertyText);
	return items.length > 0 ? items : null;
}

/**
 * A list's items as markdown: bulleted, or in a line with `between` between them. A
 * group among them shows as a block of JSON, which no line can hold, so then it's bullets.
 */
export function listMarkdown(items: readonly string[], between?: string): string {
	if (typeof between === "string" && !items.some((item) => item.includes("```"))) {
		return items.map((item) => item.trim().replace(/\s*\n\s*/g, " ")).join(between);
	}
	return items.map((item) => `- ${item.replace(/\n/g, "\n  ")}`).join("\n");
}

/**
 * Reduces whatever names a picture to a bare path.
 *
 * A frontmatter property or a note's own free text is quite likely to hold a wikilink
 * rather than a path — "![[cover.png]]" or "[[cover.png|300]]" — because that is what
 * Obsidian writes when you drag a file in. Any alias or display size after the pipe
 * belongs to the link, not the file, so it goes too.
 */
export function stripEmbedSyntax(value: string): string {
	let text = value.trim();
	if (text.startsWith("!")) text = text.slice(1).trim();
	if (text.startsWith("[[") && text.endsWith("]]")) text = text.slice(2, -2);
	const pipe = text.indexOf("|");
	if (pipe !== -1) text = text.slice(0, pipe);
	return text.trim();
}

/**
 * Whether a picture is an SVG, and so recolorable.
 *
 * Recoloring works by using the shape as a mask, which flattens whatever it covers to
 * one color — right for a single-color mark or icon, wrong for a photograph, and
 * lossy for a full-color illustration. Obsidian's resource URLs carry a query string,
 * so the extension is read from the path rather than the end of the string.
 */
export function isSvgSource(value: string): boolean {
	const path = value.split(/[?#]/)[0].trim().toLowerCase();
	return path.endsWith(".svg") || value.trim().toLowerCase().startsWith("data:image/svg+xml");
}

/** Markdown that only parses at the start of a line: list, heading, quote, table, fence. */
const BLOCK_LEVEL_START = /^(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>|\||`{3,}|~{3,})/;

/**
 * Prefixes the optional field label.
 *
 * The label is markdown, used exactly as typed — "Name" stays plain, "**Name**" is
 * bold, "***Name***" bold italic. Nothing is added around it.
 *
 * Single-line values read as one line. Anything block-level gets the label on its own
 * line instead: a list, table or heading cannot follow text on the same line and still
 * parse as itself, so the inline form would silently flatten a property bound to a
 * YAML list into a run-on paragraph. A label that is itself block-level — "## Name" —
 * forces the same split, otherwise it would swallow the value into its own heading.
 */
export type LabelPlacement = "none" | "inline" | "block";

export function labelPlacement(markdown: string, label?: string): LabelPlacement {
	const name = label?.trim();
	if (!name) return "none";

	const text = markdown.trim();
	const blockLevel =
		text.includes("\n") || BLOCK_LEVEL_START.test(text) || BLOCK_LEVEL_START.test(name);
	return blockLevel ? "block" : "inline";
}

/**
 * The inline form: label and value on one line.
 *
 * The label is wrapped in a span so it can be colored independently of the value.
 * Markdown inside an inline HTML tag is still parsed, so "**Name**" stays bold — and
 * the wrapper doubles as a hook for CSS snippets.
 */
export function withInlineLabel(markdown: string, label: string): string {
	return `<span class="al-label">${label.trim()}</span> ${markdown.trim()}`;
}

/**
 * Renders one `anvil-layouts` block. Extends MarkdownRenderChild so Obsidian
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

	/**
	 * Every template this block drew from on its last pass, nested ones included, so a
	 * save to a layout nested three deep still refreshes the notes that show it.
	 */
	private usedTemplates = new Set<string>();

	/**
	 * Keep blocks marked "hide when empty" visible, shown as ghosts.
	 *
	 * Set by the editor preview only. There, a layout is drawn without a note's data,
	 * so nearly every bound block is empty — honoring the setting would empty the
	 * preview of the very blocks being configured, and leave them unclickable.
	 */
	showHidden = false;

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

		// The note is renamed or moved while open: follow it, or every property and
		// section would read from a path that no longer exists.
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (oldPath !== this.sourcePath) return;
				this.sourcePath = file.path;
				void this.render();
			})
		);

		// And when the layout itself is edited, so saving in the editor updates every
		// open note using it without reopening anything.
		const events = this.templates.templateEvents;
		if (!events) return;

		this.registerEvent(
			events.on("changed", (id: string) => {
				// spec.layout is checked too: a block naming a layout that did not exist
				// has no used-templates to match, but should still light up once it does.
				if (id === this.spec.layout || this.usedTemplates.has(id)) void this.render();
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

		// Rebuilt from scratch each pass, so a layout that stops nesting another stops
		// refreshing for it too.
		this.usedTemplates = new Set([this.spec.layout]);

		const root = this.containerEl;
		root.empty();
		root.addClass("anvil-layouts");

		try {
			const template = this.templates.get(this.spec.layout);
			if (!template) {
				this.renderError(
					root,
					`No layout named “${this.spec.layout}” in this vault.`,
					`The name after "layout:" is the layout's id, not its title — the editor ` +
						`shows it under the name. ${this.availableLayouts()}`
				);
				return;
			}

			// A fallback since taken off the layout must not linger from the last draw.
			root.style.removeProperty("--al-fallback-font");
			this.applyTemplateStyles(root, template);
			await this.renderBlock(template.root, root, pass, 0, new Set([template.id]));
			this.applyPageAlign(root, template.root.style?.pageAlign);
		} catch (err) {
			this.renderError(root, err instanceof Error ? err.message : String(err));
		} finally {
			// Runs on the error paths too, so the editor highlight is never left stale.
			this.onRendered?.();
		}
	}

	/**
	 * Applies "hide when empty" to a block that came out empty. True once the block is
	 * gone and the caller should stop.
	 *
	 * Removal, not `display: none`: a hidden grid item still occupies its cell, and the
	 * point of this is that the blocks after it move up.
	 */
	private omitEmpty(el: HTMLElement, block: Block): boolean {
		if (!block.hideWhenEmpty) return false;
		if (this.showHidden) {
			el.addClass("al-would-hide");
			return false;
		}
		el.remove();
		return true;
	}

	/** Layout styles travel with the template, injected as scoped custom properties. */
	private applyTemplateStyles(el: HTMLElement, template: LayoutTemplate): void {
		// The font for any this layout names that the device lacks. A nested layout with
		// none of its own keeps the one around it.
		if (template.fallbackFont) el.style.setProperty("--al-fallback-font", fontFamilyValue(template.fallbackFont));
		if (!template.styles) return;
		for (const [key, value] of Object.entries(template.styles)) {
			el.style.setProperty(key.startsWith("--") ? key : `--${key}`, value);
		}
	}

	private async renderBlock(
		original: Block,
		parent: HTMLElement,
		pass: Component,
		depth: number,
		seen: Set<string>,
		item?: string
	): Promise<void> {
		// One copy per list item, each drawn exactly as the block would be with that
		// item as its whole content. Copies share the block's id, so clicking any of
		// them in the editor selects the one block they all came from.
		if (item === undefined) {
			const items = this.itemsToRepeat(original);
			if (items) {
				for (const each of items) await this.renderBlock(original, parent, pass, depth, seen, each);
				return;
			}
		}

		// Drawn with its saved style folded in, so everything below reads one style.
		// A copy: the layout itself is shared, and must not be changed by drawing it.
		const block: Block = original.savedStyle
			? { ...original, style: resolveStyle(original, (id) => this.templates.savedStyle?.(id)) }
			: original;
		if (depth > MAX_TEMPLATE_DEPTH) {
			this.renderError(
				parent,
				`Layouts nested more than ${MAX_TEMPLATE_DEPTH} deep, so drawing stopped.`,
				"A layout nests another, which nests another, and so on past what can be " +
					"drawn. Usually a layout that reaches itself indirectly."
			);
			return;
		}

		// Style by value needs the text before the block is drawn, since it decides how
		// the block looks or whether it is drawn at all. Resolved once and handed on.
		let preset: Resolved | undefined = item !== undefined ? { markdown: item, empty: false } : undefined;
		let rule: ValueRule | undefined;
		let ruleHides = false;
		if (block.byValue?.length && (block.type === "markdown" || block.type === "heading")) {
			preset = preset ?? (await this.resolveContent(block));
			rule = preset.empty ? undefined : matchRule(block.byValue, preset.markdown);
			if (rule?.hide) {
				if (!this.showHidden) return;
				ruleHides = true;
			}
		}

		const el = parent.createDiv({ cls: `al-block al-${block.type}` });
		// Lets the editor highlight the rendered counterpart of a selected block
		// without re-rendering the preview.
		//
		// Only blocks of the layout being edited are stamped. A nested layout's blocks
		// carry ids from a different template, which can collide with these — two
		// layouts both calling their root "root" is the normal case, not a rare one —
		// and a click landing on one would select the wrong block entirely.
		if (depth === 0) el.dataset.alBlockId = block.id;
		// Split on spaces: a name with one in it, from a hand-edited or imported layout,
		// would otherwise throw and take the whole layout down with it.
		if (block.className) el.addClasses(block.className.split(/\s+/).filter(Boolean));
		this.applyPlacement(el, block);
		this.applyStyle(el, styleWithRule(block.style, rule));
		if (rule?.borderColor && !rule.hide) el.style.borderColor = rule.borderColor;
		// In the editor, a block a rule hides is shown as a ghost, like Hide when empty.
		if (ruleHides) el.addClass("al-would-hide");

		switch (block.type) {
			case "container":
				this.applyLayout(el, block);
				for (const child of block.children ?? []) {
					await this.renderBlock(child, el, pass, depth, seen);
				}
				// Checked after the children, since what a container holds is what decides
				// whether it is empty. Its own children may each have hidden themselves.
				if (el.childElementCount === 0) this.omitEmpty(el, block);
				return;

			case "divider":
				this.renderDivider(el, block.style);
				return;

			case "templateRef":
				await this.renderTemplateRef(block, el, pass, depth, seen);
				return;

			case "image":
				await this.renderImage(block, el, pass, preset);
				return;

			default:
				await this.renderContent(block, el, pass, preset);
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
			this.renderError(
				el,
				"A block links to another layout but doesn't say which one.",
				"Open this layout in the editor, select the block, and choose one under " +
					"Nested layout."
			);
			return;
		}
		// A -> B -> A would hang Obsidian. Refuse rather than recurse.
		if (seen.has(id)) {
			this.renderError(
				el,
				`Circular layout reference: “${id}” already appears higher in this tree.`,
				"Two layouts include each other, so drawing one would never finish. Insert " +
					"one of them as an editable copy instead of a link."
			);
			return;
		}
		const nested = this.templates.get(id);
		if (!nested) {
			this.renderError(
				el,
				`Nested layout “${id}” isn't in this vault.`,
				"It was linked from another vault, or deleted since. Import it, or select " +
					"the block and choose a different layout. " + this.availableLayouts()
			);
			return;
		}
		this.usedTemplates.add(id);
		this.applyTemplateStyles(el, nested);
		await this.renderBlock(nested.root, el, pass, depth + 1, new Set([...seen, id]));
		if (el.childElementCount === 0) this.omitEmpty(el, block);
	}

	private async renderContent(
		block: Block,
		el: HTMLElement,
		pass: Component,
		preset?: Resolved
	): Promise<void> {
		const resolved = preset ?? (await this.resolveContent(block));

		// Marks text the note could type, for editing it where it is drawn. Every block
		// is marked, nested ones included: a note types into them all by name.
		if (resolved.noteText !== undefined) {
			el.dataset.alEditId = block.id;
			el.dataset.alNoteText = resolved.noteText;
			if (block.type === "heading") el.dataset.alOneLine = "true";
			if (resolved.empty) el.dataset.alPlaceholder = resolved.markdown;
		}

		if (resolved.empty) {
			if (this.omitEmpty(el, block)) return;
			el.addClass("al-empty");
			el.setText(resolved.markdown);
			return;
		}

		const label = block.content?.label?.trim();
		// Asked for above or beside, a markdown block's label gets its own element.
		const position = block.type === "markdown" && label ? block.style?.labelPosition : undefined;
		const placement = position ? "block" : labelPlacement(resolved.markdown, label);
		const markdown =
			placement === "inline" && label
				? withInlineLabel(resolved.markdown, label)
				: resolved.markdown;

		if (block.type === "heading") {
			const level = Math.min(Math.max(block.level ?? 2, 1), 6);
			const heading = el.createEl(`h${level}` as keyof HTMLElementTagNameMap);
			// Headings render inline so bold/links still work inside them.
			await this.renderMarkdown(markdown, heading as HTMLElement, pass);
			this.unwrapSingleParagraph(heading as HTMLElement);
			return;
		}

		// A block-level label gets its own element instead of a prefix. It already sat on
		// its own line, so this looks identical — but now it can be colored, and a label
		// that is itself a heading or quote still parses as one.
		if (placement === "block" && label) {
			const labelEl = el.createDiv({ cls: "al-label" });
			await this.renderMarkdown(label, labelEl, pass);
			// Only collapses a plain paragraph — a heading label keeps its heading.
			this.unwrapSingleParagraph(labelEl);
		}

		// Beside: label and text become the two cells of a row, so the text goes in a
		// cell of its own rather than straight into the block.
		let target = el;
		if (position === "beside") {
			el.addClass("al-label-beside");
			target = el.createDiv({ cls: "al-label-value" });
		}

		// This is what makes other plugins' code blocks work: render() runs every
		// registered markdown post-processor, so dataview/charts/tasks all fire.
		await this.renderMarkdown(markdown, target, pass);
	}


	/**
	 * An image block. The resolved content is a reference to a picture rather than
	 * markdown, so it goes through the same content pipeline — literal, property, or
	 * typed per note — and whatever comes back is treated as a path or URL.
	 */
	private async renderImage(
		block: Block,
		el: HTMLElement,
		pass: Component,
		preset?: Resolved
	): Promise<void> {
		const resolved = preset ?? (await this.resolveContent(block));

		if (resolved.empty) {
			if (this.omitEmpty(el, block)) return;
			el.addClass("al-empty");
			el.setText(resolved.markdown);
			return;
		}

		const label = block.content?.label?.trim();
		if (label) {
			const caption = el.createDiv({ cls: "al-label al-image-label" });
			await this.renderMarkdown(label, caption, pass);
			this.unwrapSingleParagraph(caption);
		}

		// A list names its pictures one per line; an image block shows the first.
		const reference = stripEmbedSyntax(resolved.markdown.split("\n")[0].replace(/^- /, ""));
		const url = this.resolveImageUrl(reference);
		if (!url) {
			this.renderError(
				el,
				`Picture not found: ${reference}`,
				"Paths are relative to the vault root, like Attachments/photo.jpg. Check " +
					"the file still exists and the spelling matches, capitals included."
			);
			return;
		}

		const recolor = block.style?.imageRecolor;
		if (recolor && isSvgSource(reference)) {
			this.renderRecoloredSvg(el, url, recolor, block);
			return;
		}

		const img = el.createEl("img", {
			cls: "al-image",
			attr: { src: url, alt: block.content?.alt ?? "" },
		});
		this.applyImageStyle(img, block.style);
		this.applyPictureEffects(img, block.style, true);
	}

	/**
	 * Corners, frame, filters, shape, blend and turn — on whatever element the reader
	 * actually sees. For a recolored SVG that is the masked wrapper, where corners and
	 * a frame would be cut away by the mask, so only the rest apply.
	 */
	private applyPictureEffects(
		target: HTMLElement,
		style: BlockStyle | undefined,
		framed: boolean
	): void {
		if (!style) return;
		const s = target.style;

		if (framed) {
			if (style.imageRadius) s.borderRadius = style.imageRadius;
			if (style.imageBorderWidth) {
				s.border = `${style.imageBorderWidth} solid ${
					style.imageBorderColor || "var(--background-modifier-border)"
				}`;
			}
			if (style.imageAspect) {
				s.aspectRatio = style.imageAspect;
				// A shape is only a shape if the picture fills it; a fit chosen by hand wins.
				if (!style.imageFit) s.objectFit = "cover";
				if (!style.imageWidth) s.width = "100%";
				if (!style.imageHeight) s.height = "auto";
			}
		}

		const filters: string[] = [];
		if (style.imageGrayscale) filters.push(`grayscale(${style.imageGrayscale}%)`);
		if (style.imageSepia) filters.push(`sepia(${style.imageSepia}%)`);
		if (style.imageBrightness !== undefined && style.imageBrightness !== 100) {
			filters.push(`brightness(${style.imageBrightness}%)`);
		}
		if (style.imageContrast !== undefined && style.imageContrast !== 100) {
			filters.push(`contrast(${style.imageContrast}%)`);
		}
		if (style.imageSaturation !== undefined && style.imageSaturation !== 100) {
			filters.push(`saturate(${style.imageSaturation}%)`);
		}
		if (style.imageBlur) filters.push(`blur(${style.imageBlur}px)`);
		// Last, so the shadow is cast by the picture as the filters left it.
		if (style.imageShadow) filters.push(`drop-shadow(${style.imageShadow})`);
		if (filters.length > 0) s.filter = filters.join(" ");

		if (style.imageBlend) s.mixBlendMode = style.imageBlend;

		const turns: string[] = [];
		if (style.imageRotate) turns.push(`rotate(${style.imageRotate}deg)`);
		if (style.imageFlip === "horizontal") turns.push("scaleX(-1)");
		else if (style.imageFlip === "vertical") turns.push("scaleY(-1)");
		else if (style.imageFlip === "both") turns.push("scale(-1, -1)");
		if (turns.length > 0) s.transform = turns.join(" ");
	}

	/**
	 * A divider. With nothing set it is Obsidian's own rule, exactly as before; once
	 * anything is set it is drawn by the plugin, so it can take an ornament in the
	 * middle — a line either side of it.
	 */
	private renderDivider(el: HTMLElement, style: BlockStyle | undefined): void {
		const custom =
			style &&
			(style.dividerThickness ||
				style.dividerStyle ||
				style.dividerColor ||
				style.dividerLength ||
				style.dividerSpacing ||
				style.dividerOrnament);
		if (!custom) {
			el.createEl("hr");
			return;
		}

		const divider = el.createDiv({ cls: "al-rule", attr: { role: "separator" } });
		const d = divider.style;
		if (style.dividerThickness) d.setProperty("--al-divider-thickness", style.dividerThickness);
		if (style.dividerStyle) d.setProperty("--al-divider-style", style.dividerStyle);
		if (style.dividerColor) d.setProperty("--al-divider-color", style.dividerColor);
		if (style.dividerLength) d.setProperty("--al-divider-length", style.dividerLength);
		if (style.dividerSpacing) d.setProperty("--al-divider-spacing", style.dividerSpacing);

		divider.createSpan({ cls: "al-rule-line" });
		const ornament = style.dividerOrnament?.trim();
		if (ornament) {
			divider.createSpan({ cls: "al-rule-ornament", text: ornament });
			divider.createSpan({ cls: "al-rule-line" });
		}
	}

	/**
	 * An SVG painted in a chosen color, by using its shape as a mask.
	 *
	 * The picture itself is still rendered, hidden, inside the wrapper: a masked box
	 * has no intrinsic size, and without it the shape would collapse to nothing unless
	 * a width and height were set by hand.
	 */
	private renderRecoloredSvg(
		el: HTMLElement,
		url: string,
		color: string,
		block: Block
	): void {
		const style = block.style;
		const wrapper = el.createSpan({
			cls: "al-image al-image-recolored",
			attr: { role: "img", "aria-label": block.content?.alt ?? "" },
		});

		wrapper.style.setProperty("--al-image", `url("${url.replace(/"/g, "%22")}")`);
		wrapper.style.backgroundColor = color;
		// The mask has to be sized the way the picture would have been, or the shape
		// and its box disagree.
		wrapper.style.setProperty(
			"--al-image-fit",
			style?.imageFit === "cover" ? "cover" : style?.imageFit === "none" ? "auto" : "contain"
		);
		wrapper.style.setProperty("--al-image-position", style?.imagePosition || "center");

		if (style?.imageAlign === "center") wrapper.addClass("al-image-align-center");
		else if (style?.imageAlign === "right") wrapper.addClass("al-image-align-right");

		const img = wrapper.createEl("img", { attr: { src: url, alt: "" } });
		this.applyImageStyle(img, style);
		this.applyPictureEffects(wrapper, style, false);
	}

	private applyImageStyle(img: HTMLImageElement, style: BlockStyle | undefined): void {
		if (!style) return;
		const s = img.style;

		if (style.imageWidth) s.width = style.imageWidth;
		if (style.imageHeight) s.height = style.imageHeight;
		if (style.imageFit) s.objectFit = style.imageFit;
		if (style.imagePosition) s.objectPosition = style.imagePosition;

		// Centring an image means auto margins, not text-align — the picture is a block
		// so that width and height behave predictably.
		if (style.imageAlign === "center") s.margin = "0 auto";
		else if (style.imageAlign === "right") s.marginLeft = "auto";
	}

	/**
	 * Draws markdown, then marks links to notes that do not exist.
	 *
	 * Obsidian's reading view adds that mark itself after drawing a note, but the
	 * renderer plugins call does not — so without this, a link to a missing note looked
	 * exactly like one to a real note, in every layout.
	 */
	private async renderMarkdown(markdown: string, el: HTMLElement, pass: Component): Promise<void> {
		await MarkdownRenderer.render(this.app, withoutLayoutBlocks(markdown), el, this.sourcePath, pass);
		for (const link of Array.from(el.querySelectorAll<HTMLElement>("a.internal-link"))) {
			const href = link.getAttribute("data-href") ?? link.getAttribute("href") ?? "";
			const path = linkTarget(href);
			// A link within this note (#Heading) always has somewhere to go.
			if (!path) continue;
			const found = this.app.metadataCache.getFirstLinkpathDest(path, this.sourcePath);
			link.toggleClass("is-unresolved", !found);
		}
	}

	/** A heading whose content came back wrapped in <p> looks wrong — flatten it. */
	private unwrapSingleParagraph(el: HTMLElement): void {
		if (el.childNodes.length === 1 && el.firstElementChild?.tagName === "P") {
			const p = el.firstElementChild as HTMLElement;
			el.replaceChildren(...Array.from(p.childNodes));
		}
	}

	private async resolveContent(block: Block): Promise<Resolved> {
		const content = block.content;
		if (!content) return { markdown: "", empty: true };

		// Free-typed content for THIS note always wins where it exists.
		const instanceText = this.spec.blocks?.[block.id];

		const literal = (): Resolved => {
			const text = instanceText ?? content.value ?? "";
			if (text.trim().length > 0) return { markdown: text, empty: false, noteText: text };
			return { markdown: content.placeholder ?? "", empty: true, noteText: "" };
		};

		switch (content.source) {
			case "literal":
				return literal();

			case "property": {
				const value = this.readProperty(content);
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

	private applyFallback(fallback: string | undefined, literal: () => Resolved): Resolved {
		if (fallback === "literal") return literal();
		if (fallback !== undefined) return { markdown: fallback, empty: false };
		return { markdown: "", empty: true };
	}

	private rawProperty(key: string | undefined): unknown {
		if (!key) return undefined;
		const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
		if (!(file instanceof TFile)) return undefined;
		return readPath(this.app.metadataCache.getFileCache(file)?.frontmatter, key);
	}

	/**
	 * A property value as the block shows it: a date in its calendar, when it has one and
	 * Anvil-Chronicles reads the value as a date there; a length in its unit, when it has
	 * one and Anvil-Landmarks is there to convert. Otherwise as written.
	 */
	private shown(text: string, content: BlockContent): string {
		const { unit, dateCalendar } = content;
		if (typeof dateCalendar === "string") {
			const chronicles = getApi<AnvilChroniclesApi>(this.app, CHRONICLES_PLUGIN_ID, CHRONICLES_API_VERSION);
			const date = inCalendar(text, dateCalendar, chronicles);
			if (date !== text) return date;
		}
		if (!unit) return text;
		const units = getApi<AnvilLandmarksApi>(this.app, LANDMARKS_PLUGIN_ID, LANDMARKS_API_VERSION)?.units?.() ?? null;
		return inUnit(text, unit, units);
	}

	private readProperty(content: BlockContent): string | null {
		const raw = this.rawProperty(content.property);
		if (raw === undefined || raw === null || raw === "") return null;

		// Lists become markdown lists so they render as lists, not "a,b,c", or a line when
		// the block asks for one.
		// Each item as One block per item would show it, so a group reads as its values
		// rather than "[object Object]", and a multi-line item stays inside its bullet.
		if (Array.isArray(raw)) {
			const items = listItems(raw);
			if (!items) return null;
			return listMarkdown(
				items.map((item) => this.shown(item, content)),
				content.listBetween
			);
		}
		return this.shown(propertyText(raw), content);
	}

	/**
	 * The items to draw a block once for, or null to draw it once as usual. Only a
	 * list with something in it repeats: a single value is the same as a one-item
	 * list, and an empty list should fall back like any other empty property.
	 */
	private itemsToRepeat(block: Block): string[] | null {
		const content = block.content;
		if (!content?.eachItem || content.source !== "property") return null;
		if (block.type === "container" || block.type === "divider" || block.type === "templateRef") return null;
		const items = listItems(this.rawProperty(content.property));
		return items ? items.map((item) => this.shown(item, content)) : items;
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
		if (!layout) return;

		const mode = resolveLayoutMode(layout);

		// Stack: nothing to apply. Plain blocks already sit one under another, and the
		// browser's own flow handles margins between them better than a grid would.
		if (mode === "stack") return;

		if (mode === "row") {
			// A row makes a slot for each block that exists, rather than declaring tracks
			// up front — so a layout showing three of six blocks has no empty tracks, and
			// no gaps where the missing ones would have been.
			el.addClass("al-layout-row");
			el.style.gap = layout.gap ?? "16px";
			// Blocks keep their natural width and wrap to a new line when the row fills.
			// Shrinking is left at the browser's default, which only takes effect when a
			// single block is wider than the whole container.
			if (layout.align) el.style.alignItems = layout.align;
			if (layout.justify) el.style.justifyContent = layout.justify;
			return;
		}

		el.addClass("al-layout-grid");
		if (layout.columns?.length) {
			el.style.gridTemplateColumns = layout.columns.join(" ");
		}
		if (layout.rows?.length) {
			el.style.gridTemplateRows = layout.rows.join(" ");
		}
		el.style.gap = layout.gap ?? "16px";
		if (layout.align) el.style.alignItems = layout.align;
	}

	/**
	 * Placement goes in CSS variables, with a class saying which are set, rather than
	 * in grid-column and grid-row: the stylesheet has to undo it on a phone, and an
	 * inline style could only be undone with !important. The class matters because
	 * variables inherit — a nested block must not take its parent's column.
	 */
	private applyPlacement(el: HTMLElement, block: Block): void {
		if (block.placement?.col) {
			el.setCssProps({ "--al-col": block.placement.col });
			el.addClass("al-has-col");
		}
		if (block.placement?.row) {
			el.setCssProps({ "--al-row": block.placement.row });
			el.addClass("al-has-row");
		}
	}

	private applyStyle(el: HTMLElement, style: BlockStyle | undefined): void {
		if (!style) return;
		const s = el.style;
		if (style.background) s.background = style.background;
		if (style.color) s.color = style.color;
		if (style.labelColor) s.setProperty("--al-label-color", style.labelColor);
		if (style.padding) s.padding = style.padding;
		if (style.border) s.border = style.border;
		if (style.borderRadius) s.borderRadius = style.borderRadius;
		if (style.fontSize) s.fontSize = style.fontSize;
		if (style.fontFamily) s.fontFamily = withFallback(style.fontFamily);
		// Marked as well as set: Obsidian gives every heading its own weight and style,
		// which beats anything inherited — so headings inside need telling to follow
		// the block. See .al-set-weight in styles.css.
		if (style.fontWeight) {
			s.fontWeight = style.fontWeight;
			el.addClass("al-set-weight");
		}
		if (style.fontStyle) {
			s.fontStyle = style.fontStyle;
			el.addClass("al-set-style");
		}
		if (style.textAlign) s.textAlign = style.textAlign;
		if (style.minHeight) s.minHeight = style.minHeight;
		// Max height and overflow are variables, like placement, so that print can let a
		// scrolling block run its full length. See .al-scrolls in styles.css.
		if (style.maxHeight) {
			el.setCssProps({ "--al-max-height": style.maxHeight });
			el.addClass("al-has-max-height");
		}
		// A path that no longer resolves leaves the block unstyled rather than stamping
		// a broken url() that paints nothing and explains nothing.
		const imageUrl = style.backgroundImage
			? this.resolveImageUrl(style.backgroundImage)
			: null;

		const layers = backgroundLayers(imageUrl, style);
		if (layers) {
			s.backgroundImage = layers.image;
			if (layers.size) s.backgroundSize = layers.size;
			if (layers.position) s.backgroundPosition = layers.position;
			if (layers.repeat) s.backgroundRepeat = layers.repeat;
			if (layers.blend) s.backgroundBlendMode = layers.blend;
		}

		this.applyTypography(el, style);
		// Links inside: Obsidian's own variables.
		const links = linksLook(style);
		if (Object.keys(links).length) el.setCssProps(links);
		// Tables and lists inside: Obsidian's own variables, and a few classes.
		const tablesLists = tablesListsLook(style);
		if (Object.keys(tablesLists.props).length) el.setCssProps(tablesLists.props);
		for (const cls of tablesLists.classes) el.addClass(cls);
		this.applyBox(el, style);
		this.applyEdges(el, style);
		// A fixed height without an overflow policy silently clips content.
		const overflow = style.overflow ?? (style.maxHeight ? "auto" : undefined);
		if (overflow) {
			el.setCssProps({ "--al-overflow": overflow });
			el.addClass("al-has-overflow");
			if (overflow === "auto") el.addClass("al-scrolls");
		}
		// Only printing reads these; on screen they do nothing.
		if (style.printBreak === "keep") s.breakInside = "avoid";
		else if (style.printBreak === "split") s.breakInside = "auto";
		else if (style.printBreak === "new-page") s.breakBefore = "page";
		if (style.textColumns && style.textColumns > 1) {
			s.columnCount = String(style.textColumns);
			s.columnGap = "24px";
		}
	}

	/**
	 * Typography and text effects.
	 *
	 * Several of these are marked with a class as well as set: Obsidian gives every
	 * heading its own line height, letter spacing and font variants, which beat
	 * anything inherited — so headings inside need telling to follow the block. The
	 * rest are drawn by rules in styles.css that inline styles cannot express: the
	 * first letter of the first paragraph, or every paragraph after the first.
	 */
	private applyTypography(el: HTMLElement, style: BlockStyle): void {
		const s = el.style;
		const mark = (cls: string): void => {
			el.addClass(cls);
		};

		if (style.lineHeight) {
			s.lineHeight = style.lineHeight;
			mark("al-set-line-height");
		}
		if (style.letterSpacing) {
			s.letterSpacing = style.letterSpacing;
			mark("al-set-letter-spacing");
		}
		if (style.textTransform) s.textTransform = style.textTransform;
		if (style.smallCaps) {
			s.fontVariantCaps = style.smallCaps;
			mark("al-set-caps");
		}
		if (style.numbers) {
			s.fontVariantNumeric = style.numbers;
			mark("al-set-numeric");
		}
		if (style.ligatures) {
			s.fontVariantLigatures = style.ligatures;
			mark("al-set-ligatures");
		}
		if (style.paragraphSpacing) {
			s.setProperty("--al-paragraph-spacing", style.paragraphSpacing);
			mark("al-set-paragraph-spacing");
		}
		if (style.textIndent) {
			s.setProperty("--al-indent", style.textIndent);
			mark("al-set-indent");
		}
		if (style.dropCap && style.dropCap > 1) {
			s.setProperty("--al-drop-lines", String(style.dropCap));
			mark("al-drop-cap");
		}
		if (style.hyphens) {
			s.hyphens = style.hyphens;
			s.setProperty("-webkit-hyphens", style.hyphens);
		}
		if (style.textWrap) s.setProperty("text-wrap", style.textWrap);
		if (style.maxLines && style.maxLines > 0) {
			s.setProperty("--al-max-lines", String(style.maxLines));
			mark("al-clamp");
		}

		if (style.textShadow) s.textShadow = style.textShadow;
		if (style.textOutlineWidth) {
			s.setProperty("-webkit-text-stroke-width", style.textOutlineWidth);
			s.setProperty("-webkit-text-stroke-color", style.textOutlineColor || "var(--background-primary)");
			// Drawn behind the letters, so the outline never eats into them.
			s.setProperty("paint-order", "stroke fill");
		}
	}

	/** Size, space outside, shadow, and what shows through. */
	private applyBox(el: HTMLElement, style: BlockStyle): void {
		const s = el.style;
		if (style.width) s.width = style.width;
		if (style.maxWidth) s.maxWidth = style.maxWidth;
		if (style.margin) s.margin = style.margin;
		if (style.boxShadow) s.boxShadow = style.boxShadow;
		if (style.opacity !== undefined && style.opacity < 100) {
			s.opacity = String(Math.max(0, style.opacity) / 100);
		}
		if (style.backdropBlur) {
			const blur = `blur(${style.backdropBlur}px)`;
			s.backdropFilter = blur;
			s.setProperty("-webkit-backdrop-filter", blur);
		}
	}

	/** Which sides the border is on, the second frame, and a picture used as a frame. */
	private applyEdges(el: HTMLElement, style: BlockStyle): void {
		const s = el.style;

		if (style.border && style.borderSides) {
			const keep = new Set(style.borderSides.split(/\s+/));
			for (const side of ["top", "right", "bottom", "left"]) {
				if (!keep.has(side)) s.setProperty(`border-${side}`, "none");
			}
		}

		if (style.frameWidth) {
			s.outline = `${style.frameWidth} ${style.frameStyle || "solid"} ${
				style.frameColor || "var(--background-modifier-border)"
			}`;
			if (style.frameGap) s.outlineOffset = style.frameGap;
		}

		// A picture frame, drawn as every Anvil plugin draws one (anvil-kit's frames).
		const frameUrl = style.borderImage ? this.resolveImageUrl(style.borderImage) : null;
		if (frameUrl) {
			const frame = { url: frameUrl, slice: style.borderImageSlice, width: style.borderImageWidth, repeat: style.borderImageRepeat };
			for (const [property, value] of Object.entries(pictureFrameCss(frame, Boolean(style.border)))) {
				if (value) s.setProperty(property, value);
			}
		}
	}

	/**
	 * Places the layout across the note's width.
	 *
	 * Auto margins on the side it moves away from — centered by default, which is what
	 * an unset value means. A layout that fills the note has nowhere to move, so this
	 * only shows once its width is limited.
	 */
	private applyPageAlign(root: HTMLElement, align: BlockStyle["pageAlign"]): void {
		const block = root.querySelector<HTMLElement>(":scope > .al-block");
		if (!block) return;

		block.style.marginInlineStart = align === "left" ? "0" : "auto";
		block.style.marginInlineEnd = align === "right" ? "0" : "auto";
	}

	/**
	 * Turns a stored background image into something CSS can load.
	 *
	 * External and data URLs pass through. Everything else is treated as a vault
	 * reference and resolved through the link resolver, so a bare filename works the
	 * same way it would inside a wikilink — and the app:// URL is produced fresh on
	 * every render, because those are only valid for the current session.
	 */
	private resolveImageUrl(source: string): string | null {
		const value = source.trim();
		if (!value) return null;
		if (/^(https?:|data:|app:|file:)/i.test(value)) return value;

		const file =
			this.app.metadataCache.getFirstLinkpathDest(value, this.sourcePath) ??
			this.app.vault.getAbstractFileByPath(value);

		return file instanceof TFile ? this.app.vault.getResourcePath(file) : null;
	}

	private renderError(parent: HTMLElement, message: string, hint?: string): void {
		renderErrorBox(parent, message, hint);
	}

	/** Names the layouts this vault does have, so a typo is obvious from the box. */
	private availableLayouts(): string {
		const all = this.templates.allTemplates?.() ?? [];
		if (all.length === 0) {
			return (
				"This vault has no layouts yet. Open the command palette and run " +
				"\u201cAnvil-Layouts: Open layout editor\u201d to make one."
			);
		}
		const names = all.map((t) => t.id).sort();
		const shown = names.slice(0, 8).join(", ");
		return names.length > 8
			? `Layouts in this vault: ${shown}, and ${names.length - 8} more.`
			: `Layouts in this vault: ${shown}.`;
	}
}
