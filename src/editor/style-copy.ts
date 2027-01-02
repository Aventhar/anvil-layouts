import { Block, BlockStyle, BlockType } from "../types";

/**
 * Which style settings mean something on which kind of block.
 *
 * The block panel leaves out fields that would do nothing — a label color on a
 * container, which has no label; text settings on a divider — and pasting a style
 * leaves them out the same way, so a paste never stores a value the panel would
 * then hide. The panel's own field list is the reference: change one, change both.
 */
export function styleKeyApplies(key: keyof BlockStyle, type: BlockType): boolean {
	if (key.startsWith("image")) return type === "image";
	if (key.startsWith("divider")) return type === "divider";
	if (RUNNING_TEXT.has(key)) return type !== "image" && type !== "divider";
	// Markdown can hold tables and lists; a container or nested layout passes its settings down.
	if (key.startsWith("table") || key.startsWith("list")) return type === "markdown" || type === "container" || type === "templateRef";

	switch (key) {
		case "dropCap":
			return type === "markdown";
		case "maxLines":
			return type !== "image" && type !== "divider" && type !== "container";
		case "labelColor":
			// Containers and dividers carry no label.
			return type !== "container" && type !== "divider";
		case "labelPosition":
			return type === "markdown";
		case "color":
		case "linkColor":
		case "linkUnderline":
		case "textAlign":
			// A divider's ornament takes the line's color, sits in the middle, and has no links.
			return type !== "divider";
		case "textColumns":
			return type !== "image" && type !== "divider";
		case "minHeight":
		case "maxHeight":
		case "overflow":
			// A divider is as tall as its line.
			return type !== "divider";
		case "pageAlign":
			// Where the whole layout sits on the page: the outermost block's business.
			return false;
		default:
			return true;
	}
}

/** Typography and text effects: settings for running text. */
const RUNNING_TEXT = new Set<keyof BlockStyle>([
	"lineHeight",
	"letterSpacing",
	"textTransform",
	"smallCaps",
	"paragraphSpacing",
	"textIndent",
	"hyphens",
	"textWrap",
	"numbers",
	"ligatures",
	"textShadow",
	"textOutlineWidth",
	"textOutlineColor",
]);

/** A copied style: the settings, and the block they came from as shown to the user. */
export interface CopiedStyle {
	style: BlockStyle;
	from: string;
	/** The saved style the block used, which a paste links the target to as well. */
	savedStyle?: string;
}

/** A deep copy of a block's look, without where it sits on the page. */
export function copyStyle(block: Block): CopiedStyle {
	const style = clone(block.style ?? {});
	delete style.pageAlign;
	return { style, from: block.id, savedStyle: block.savedStyle };
}

/**
 * Gives `target` the copied look, replacing its own — pasting means "make it look
 * like that one", and a merge would leave behind whichever of its settings the
 * source happened not to set. What the target's kind of block cannot use is
 * dropped; where the target sits on the page is kept.
 *
 * Returns the names of settings that were left out, for the notice.
 */
export function pasteStyle(copied: CopiedStyle, target: Block): string[] {
	const next: BlockStyle = {};
	const skipped: string[] = [];
	const source = clone(copied.style);

	for (const key of Object.keys(source) as Array<keyof BlockStyle>) {
		if (source[key] === undefined) continue;
		if (styleKeyApplies(key, target.type)) {
			(next as Record<string, unknown>)[key] = source[key];
		} else {
			skipped.push(key);
		}
	}

	if (target.style?.pageAlign !== undefined) next.pageAlign = target.style.pageAlign;
	if (copied.savedStyle) target.savedStyle = copied.savedStyle;
	else delete target.savedStyle;

	if (Object.keys(next).length > 0) target.style = next;
	else delete target.style;
	return skipped;
}

/** Styles are plain JSON — the same round trip the editor's undo history uses. */
function clone(style: BlockStyle): BlockStyle {
	return JSON.parse(JSON.stringify(style)) as BlockStyle;
}
