/** Layout Forge schema. See "Layout Forge Design.md" in the vault root. */

export type ContentSource = "literal" | "property" | "section" | "template" | "embed";

export interface BlockContent {
	source: ContentSource;
	/** Default / placeholder markdown carried by the TEMPLATE. Instances override it. */
	value?: string;
	/** `property` source: frontmatter key. */
	property?: string;
	/** `section` source: note-body heading to pull. */
	heading?: string;
	/** `template` source: id of another saved layout. */
	templateId?: string;
	/** `embed` source: wikilink target, e.g. "Some Note#Heading". */
	target?: string;
	/**
	 * What to show when the bound source resolves to nothing.
	 * "literal" falls back to free-typed content; any other string is shown as-is.
	 */
	fallback?: string;
	/** Grayed hint shown when a literal block is empty. */
	placeholder?: string;
	/** `image` blocks: alternative text, read aloud and shown if the file is missing. */
	alt?: string;
	/**
	 * Optional prefix shown before the content, written as markdown and used exactly
	 * as typed — "**Name**" for bold, "Name" for plain. Omitted entirely when the
	 * block resolves to nothing, so a missing property leaves no orphaned label.
	 */
	label?: string;
}

/**
 * How a container arranges what it holds.
 *
 * "flow" is the original name for what is now "stack", kept so existing layouts keep
 * working; both mean the same thing to the renderer.
 */
export type LayoutMode = "grid" | "row" | "stack" | "flow";

export interface GridLayout {
	mode?: LayoutMode;
	/** CSS grid tracks. "1fr" dynamic, "240px" fixed, "minmax(180px, 1fr)" hybrid. */
	columns?: string[];
	rows?: string[];
	gap?: string;
	/** Cross-axis: how blocks sit when their line is taller than they are. */
	align?: string;
	/**
	 * `row` mode: where the blocks sit along the line, since blocks sized to their
	 * content rarely fill it. Grid has no equivalent field — its tracks already
	 * account for the whole width.
	 */
	justify?: string;
}

/**
 * The arrangement a container actually uses, with the legacy "flow" name resolved and
 * the default filled in.
 *
 * Shared by the renderer and the editor so the two cannot disagree about what an old
 * layout means — a container drawn one way and edited as another would be worse than
 * either reading on its own.
 */
export function resolveLayoutMode(layout: GridLayout | undefined): "grid" | "row" | "stack" {
	if (layout?.mode === "row") return "row";
	if (layout?.mode === "stack" || layout?.mode === "flow") return "stack";
	return "grid";
}

export interface Placement {
	/** CSS grid-column, e.g. "1", "1 / 3", "1 / -1". */
	col?: string;
	row?: string;
}

export interface BlockStyle {
	background?: string;
	color?: string;
	/**
	 * Color of the block's label only, leaving the value in the block's own color.
	 * Applied as a custom property rather than written into the markdown, so an
	 * invalid value is dropped by the browser instead of corrupting the content.
	 */
	labelColor?: string;
	padding?: string;
	border?: string;
	borderRadius?: string;
	fontSize?: string;
	fontFamily?: string;
	/**
	 * 100–900. How a family's in-between weights — Medium, Semibold — are reached at
	 * all: markdown only ever asks for regular and bold.
	 */
	fontWeight?: string;
	/** Italic for the whole block, using the family's italic file where it has one. */
	fontStyle?: "normal" | "italic";
	textAlign?: string;
	/** Required when a fixed row height can clip content. */
	overflow?: "visible" | "hidden" | "auto";
	minHeight?: string;
	maxHeight?: string;
	/**
	 * Vault path to an image, or an external/data URL. Stored as the path rather than
	 * a resolved URL because Obsidian's resource URLs are per-session and per-machine —
	 * a saved app:// URL would be dead the next time the vault opened.
	 */
	backgroundImage?: string;
	/** CSS background-size: cover, contain, auto, or explicit dimensions. */
	backgroundSize?: string;
	/** CSS background-position: center, top left, "50% 20%". */
	backgroundPosition?: string;
	/** CSS background-repeat. */
	backgroundRepeat?: string;
	/**
	 * 0–100. Lays a flat wash over the background image so text on top stays legible.
	 * Rendered as a gradient layer above the image rather than as opacity, which would
	 * fade the block's text along with it.
	 */
	backgroundDim?: number;
	/** Which way the wash goes. Dark suits dark themes, light suits light ones. */
	backgroundDimTone?: "dark" | "light";
	/**
	 * `image` blocks only. The picture is a real element in the content layer, so it
	 * always paints above the block's background image rather than replacing it.
	 */
	imageWidth?: string;
	imageHeight?: string;
	/** CSS object-fit: how the picture fills the space when given a fixed height. */
	imageFit?: string;
	/** CSS object-position: which part survives when object-fit crops. */
	imagePosition?: string;
	/** Horizontal placement of the picture within its block. */
	imageAlign?: "left" | "center" | "right";
	/**
	 * Paints an SVG in this color, by using its shape as a mask. Ignored for anything
	 * that is not an SVG, where masking would flatten a picture to a silhouette.
	 */
	imageRecolor?: string;
	/**
	 * Root block only: where the layout sits across the note's width. Only visible
	 * once the layout is narrower than the note, since a full-width one has nowhere
	 * to move. Unset means centered.
	 */
	pageAlign?: "left" | "center" | "right";
	/** Multi-column text flow inside a single block (magazine layouts). */
	textColumns?: number;
}

export type BlockType =
	| "container"
	| "markdown"
	| "heading"
	| "image"
	| "templateRef"
	| "divider";

export interface Block {
	id: string;
	type: BlockType;
	layout?: GridLayout;
	placement?: Placement;
	style?: BlockStyle;
	content?: BlockContent;
	children?: Block[];
	/**
	 * Leave the block out of the note entirely when its content resolves to nothing,
	 * rather than drawing an empty box. A container goes when everything inside it has
	 * gone, so a layout can show as many blocks as the note has data for.
	 *
	 * Distinct from an empty block: an omitted block takes no grid cell, so the ones
	 * after it move up to fill the space.
	 */
	hideWhenEmpty?: boolean;
	/** `heading` type only. */
	level?: number;
	/** Optional CSS class hook so you can style from a snippet too. */
	className?: string;
}

export interface LayoutTemplate {
	id: string;
	name: string;
	schemaVersion: number;
	description?: string;
	/** Nested template ids — bundled on export so imports never arrive broken. */
	dependencies?: string[];
	/** Styles travel WITH the layout. Never put layout styling in styles.css. */
	styles?: Record<string, string>;
	root: Block;
}

/** The YAML inside a ```layout-forge fence in a note. */
export interface InstanceSpec {
	layout: string;
	/** blockId -> free-typed markdown for this note. */
	blocks?: Record<string, string>;
}

export const SCHEMA_VERSION = 1;
export const MAX_TEMPLATE_DEPTH = 10;
