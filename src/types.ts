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
	/** Greyed hint shown when a literal block is empty. */
	placeholder?: string;
}

export interface GridLayout {
	mode?: "grid" | "flow";
	/** CSS grid tracks. "1fr" dynamic, "240px" fixed, "minmax(180px, 1fr)" hybrid. */
	columns?: string[];
	rows?: string[];
	gap?: string;
	align?: string;
}

export interface Placement {
	/** CSS grid-column, e.g. "1", "1 / 3", "1 / -1". */
	col?: string;
	row?: string;
}

export interface BlockStyle {
	background?: string;
	color?: string;
	padding?: string;
	border?: string;
	borderRadius?: string;
	fontSize?: string;
	fontFamily?: string;
	textAlign?: string;
	/** Required when a fixed row height can clip content. */
	overflow?: "visible" | "hidden" | "auto";
	minHeight?: string;
	maxHeight?: string;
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
