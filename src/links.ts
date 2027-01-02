/**
 * How a block's link settings are drawn: as Obsidian's own link variables, set on the
 * block, so a theme's other touches stay. They reach every link inside it, in the blocks
 * it holds too, until one of those sets its own. Plain code, no DOM, so it's tested on
 * its own.
 */

import { BlockStyle } from "./types";

/** Each choice of underline: the line a link has, and the one it has while pointed at. */
const UNDERLINE = new Map<BlockStyle["linkUnderline"], [string, string]>([
	["always", ["underline", "underline"]],
	["hover", ["none", "underline"]],
	["none", ["none", "none"]],
]);

/** The CSS variables for a block's links, by name. */
export function linksLook(style: BlockStyle): Record<string, string> {
	const props: Record<string, string> = {};
	// `currentColor` stays a word inside a variable, so each link takes the color of the
	// text around it: the block's, a Style by value rule's, or that of a block inside.
	const color = style.linkColor;
	if (color) {
		for (const name of [
			"--link-color",
			"--link-color-hover",
			"--link-external-color",
			"--link-external-color-hover",
			"--link-unresolved-color",
			"--link-unresolved-decoration-color",
		])
			props[name] = color;
	}
	// A hand-edited layout can hold any word here. One that isn't a choice changes nothing.
	const lines = UNDERLINE.get(style.linkUnderline);
	if (lines) {
		const [line, pointedAt] = lines;
		props["--link-decoration"] = line;
		props["--link-external-decoration"] = line;
		props["--link-decoration-hover"] = pointedAt;
		props["--link-external-decoration-hover"] = pointedAt;
	}
	return props;
}
