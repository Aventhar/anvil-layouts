/** Anvil-Layouts schema. See "Anvil-Layouts Design.md" in the vault root. */

export type ContentSource = "literal" | "property" | "section" | "template" | "embed";

export interface BlockContent {
	source: ContentSource;
	/** Default / placeholder markdown carried by the TEMPLATE. Instances override it. */
	value?: string;
	/** `property` source: frontmatter key. */
	property?: string;
	/**
	 * `property` source: when the property is a list, draw the block once per item,
	 * each copy showing one item with the block's own styling. A single value is drawn
	 * once as usual, and an empty or missing list falls back like any empty property.
	 */
	eachItem?: boolean;
	/**
	 * `property` source: when the property is a list, show it in a line, with this text
	 * between its items: ", ". Absent, it shows as a bulleted list. `eachItem` comes first.
	 */
	listBetween?: string;
	/**
	 * `property` source: shows a length in this unit, by name or symbol ("km", "league"),
	 * converting with Anvil-Landmarks' units: "12 mi" shows as "19.3 km". A value that
	 * isn't a length, or any value without Anvil-Landmarks, shows as written.
	 */
	unit?: string;
	/**
	 * `property` source: shows a date in one of Anvil-Chronicles' calendars, by name, or
	 * "" for the vault's default calendar: "1042-3-15" shows as "15 Thawmoot 1042 AF".
	 * Absent, values show as written; so does a value that isn't a date there, or any
	 * value without Anvil-Chronicles.
	 */
	dateCalendar?: string;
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
	/** Color of the links in the block and the blocks inside it. `currentColor` is the text's own. */
	linkColor?: string;
	/** When those links are underlined. Unset: as the theme has it. */
	linkUnderline?: "always" | "hover" | "none";
	/**
	 * Where the label sits. Unset: before the text, or above it when the text is more
	 * than a line. "beside" makes two columns, label left and text right — a fact row.
	 * Markdown blocks only; a heading or picture keeps its label as it is.
	 */
	labelPosition?: "above" | "beside";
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
	/**
	 * Page breaks when the note is printed or exported to PDF. Unset: a block that is
	 * not a container is kept on one page, and a container may split.
	 */
	printBreak?: "keep" | "new-page" | "split";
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

	// ------------------------------------------------------------- typography --
	/** Unitless multiplier preferred ("1.2"), so it scales with each element's size. */
	lineHeight?: string;
	letterSpacing?: string;
	/** CSS text-transform: none, uppercase, lowercase, capitalize. */
	textTransform?: string;
	/** CSS font-variant-caps. */
	smallCaps?: "normal" | "small-caps" | "all-small-caps";
	/** Space between paragraphs, lists and quotes inside the block. */
	paragraphSpacing?: string;
	/** First-line indent of every paragraph that follows another. */
	textIndent?: string;
	/** Lines the first letter spans. Markdown blocks only. */
	dropCap?: number;
	hyphens?: "auto" | "manual";
	/** CSS text-wrap: balance, pretty, wrap. */
	textWrap?: string;
	/** CSS font-variant-numeric. */
	numbers?: string;
	/** CSS font-variant-ligatures. */
	ligatures?: string;
	/** Cut the text off after this many lines, with an ellipsis. */
	maxLines?: number;

	// ----------------------------------------------------------- text effects --
	textShadow?: string;
	textOutlineWidth?: string;
	textOutlineColor?: string;

	// ----------------------------------------------------------------- tables --
	// Markdown tables inside the block, and inside the blocks it holds. Most are
	// Obsidian's own table variables, set on the block, so a theme's drawing stays.
	/** "full" stretches tables across the block, "fit" keeps them as wide as their content. */
	tableWidth?: "full" | "fit";
	/** Which lines are drawn: every cell's, between rows only, around the outside, or none. */
	tableLines?: "all" | "rows" | "outside" | "none";
	tableLineColor?: string;
	tableLineWidth?: string;
	tableHeaderBackground?: string;
	tableHeaderColor?: string;
	/** The background of every other row. */
	tableStripes?: string;
	tableCellPadding?: string;
	/** Where text sits in a cell taller than it: top, middle or bottom. */
	tableCellAlign?: "top" | "middle" | "bottom";

	// ------------------------------------------------------------------ lists --
	/** What bulleted items are marked with: text such as "–" or "★", or "none". Unset is the theme's dot. */
	listBullet?: string;
	/** The color of bullets and numbers. */
	listMarkerColor?: string;
	/** CSS list-style-type for numbered lists: decimal, lower-alpha, upper-roman and the like. */
	listNumbers?: string;
	/** The font numbers are drawn in. */
	listNumberFont?: string;
	/** The space between one item and the next. */
	listSpacing?: string;
	/** How far a list inside a list is pushed in. */
	listIndent?: string;

	// ------------------------------------------------------------ size, space --
	width?: string;
	maxWidth?: string;
	/** Space outside the block. "auto" on both sides centers a narrow one. */
	margin?: string;
	boxShadow?: string;
	/** 0–100. */
	opacity?: number;
	/** Pixels of blur applied to whatever shows through the block. */
	backdropBlur?: number;

	// ------------------------------------------------------------------ edges --
	/** Which sides the border is drawn on: some of "top right bottom left". Unset is all. */
	borderSides?: string;
	/** A second frame (CSS outline), drawn outside the border or, with a negative gap, inside. */
	frameWidth?: string;
	frameStyle?: string;
	frameColor?: string;
	frameGap?: string;
	/** A picture used as the frame. Vault path or URL, like backgroundImage. */
	borderImage?: string;
	/** How far in from each edge the picture is cut, in its own pixels or %. */
	borderImageSlice?: string;
	borderImageWidth?: string;
	/** CSS border-image-repeat: stretch, repeat, round, space. */
	borderImageRepeat?: string;

	// ------------------------------------------------------------- background --
	gradientFrom?: string;
	gradientTo?: string;
	/** "to bottom", "135deg", or "radial". */
	gradientDirection?: string;
	/** CSS background-blend-mode, for the background picture over the color beneath. */
	backgroundBlend?: string;

	// -------------------------------------------------------- the picture itself --
	imageRadius?: string;
	imageBorderWidth?: string;
	imageBorderColor?: string;
	/** Shadow that follows the picture's shape, transparency included. */
	imageShadow?: string;
	/** 0–100. */
	imageGrayscale?: number;
	/** 0–100. */
	imageSepia?: number;
	/** Percent; 100 is unchanged. */
	imageBrightness?: number;
	imageContrast?: number;
	imageSaturation?: number;
	/** Pixels. */
	imageBlur?: number;
	/** CSS aspect-ratio, e.g. "1 / 1". The picture is cropped to fill it. */
	imageAspect?: string;
	/** CSS mix-blend-mode, against whatever is behind the picture. */
	imageBlend?: string;
	/** Degrees. */
	imageRotate?: number;
	imageFlip?: "horizontal" | "vertical" | "both";

	// ---------------------------------------------------------------- dividers --
	dividerThickness?: string;
	dividerStyle?: string;
	dividerColor?: string;
	/** How much of the block's width the line spans. */
	dividerLength?: string;
	/** Space above and below. */
	dividerSpacing?: string;
	/** A character or short text centered on the line, e.g. ❦. */
	dividerOrnament?: string;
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
	/**
	 * The id of a saved style this block takes its look from. The block's own `style`
	 * sits on top of it. Saved styles live with the vault's settings, not the layout.
	 */
	savedStyle?: string;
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
	/**
	 * Markdown and heading blocks: rules that restyle or hide the block depending on
	 * what its text says. The first rule that matches wins. With "one block per item",
	 * each copy is matched on its own item.
	 */
	byValue?: ValueRule[];
	/** `heading` type only. */
	level?: number;
	/** Optional CSS class hook so you can style from a snippet too. */
	className?: string;
}

/** One "when the text is…" rule. See Block.byValue. */
export interface ValueRule {
	/** The text to match, ignoring capitals and the space around it. */
	is: string;
	/** Leave the block out, as Hide when empty would. */
	hide?: boolean;
	background?: string;
	color?: string;
	/** Replaces only the border's color, keeping its width and style. */
	borderColor?: string;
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
	/**
	 * The font shown for any font this layout names that isn't installed on the
	 * device: a family, or one of Obsidian's font settings as var(--font-text). Unset,
	 * it's the note's text font.
	 */
	fallbackFont?: string;
	root: Block;
}

/** The YAML inside a ```anvil-layouts fence in a note. */
export interface InstanceSpec {
	layout: string;
	/** blockId -> free-typed markdown for this note. */
	blocks?: Record<string, string>;
}

export const SCHEMA_VERSION = 1;
export const MAX_TEMPLATE_DEPTH = 10;
