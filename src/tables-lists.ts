/**
 * How a block's Tables and Lists settings are drawn: as CSS variables and classes on
 * the block, read by Obsidian's own table and list rules and by styles.css. Set on the
 * block, they reach every table and list inside it, in the blocks it holds too, until
 * one of those sets its own. Plain code, no DOM, so it's tested on its own.
 */

import { withFallback } from "./font-names";
import { BlockStyle } from "./types";

export interface TablesListsLook {
	/** CSS variables, by name. */
	props: Record<string, string>;
	/** Classes for what variables alone can't say. See styles.css. */
	classes: string[];
}

/** A bullet as a CSS string: "★" → "★ ", quoted and escaped, with the space after it. */
export function bulletContent(bullet: string): string {
	return JSON.stringify(`${bullet} `);
}

/**
 * Which cell edges each choice of lines draws: the sides between columns, the edges
 * between rows, and a line around the whole table.
 */
const LINES: Record<NonNullable<BlockStyle["tableLines"]>, { sides: boolean; rows: boolean; outline: boolean }> = {
	all: { sides: true, rows: true, outline: false },
	rows: { sides: false, rows: true, outline: false },
	outside: { sides: false, rows: false, outline: true },
	none: { sides: false, rows: false, outline: false },
};

/*
 * Every choice is a variable, so a block inside another, with settings of its own,
 * wins where they differ: the nearest block's variable is the one read. A class only
 * says that a rule in styles.css is to read it.
 */
export function tablesListsLook(style: BlockStyle): TablesListsLook {
	const props: Record<string, string> = {};
	const classes = new Set<string>();

	// ------------------------------------------------------------------ tables --
	if (style.tableWidth) {
		props["--al-table-width"] = style.tableWidth === "full" ? "100%" : "auto";
		classes.add("al-set-table-width");
	}
	if (style.tableLineWidth) props["--table-border-width"] = style.tableLineWidth;
	const lines = style.tableLines ? LINES[style.tableLines] : undefined;
	if (lines) {
		const line = "var(--table-border-width)";
		const sides = lines.sides ? line : "0px";
		const rows = lines.rows ? line : "0px";
		Object.assign(props, {
			"--al-cell-sides": sides,
			"--al-cell-rows": rows,
			// Obsidian's own, for the first and last column and the last row.
			"--table-column-first-border-width": sides,
			"--table-column-last-border-width": sides,
			"--table-row-last-border-width": rows,
			"--table-header-border-width": rows,
			"--al-table-outline": lines.outline ? style.tableLineWidth || "1px" : "0px",
		});
		classes.add("al-set-table-lines");
	}
	if (style.tableLineColor) {
		props["--table-border-color"] = style.tableLineColor;
		props["--table-header-border-color"] = style.tableLineColor;
		// A base embedded in the block follows it too.
		props["--bases-table-border-color"] = style.tableLineColor;
	}
	if (style.tableHeaderBackground) {
		props["--table-header-background"] = style.tableHeaderBackground;
		props["--table-header-background-hover"] = style.tableHeaderBackground;
		props["--bases-table-header-background"] = style.tableHeaderBackground;
		props["--bases-table-header-background-hover"] = style.tableHeaderBackground;
	}
	if (style.tableHeaderColor) {
		props["--table-header-color"] = style.tableHeaderColor;
		props["--bases-table-header-color"] = style.tableHeaderColor;
	}
	if (style.tableStripes) {
		props["--table-row-alt-background"] = style.tableStripes;
		props["--table-row-alt-background-hover"] = style.tableStripes;
	}
	if (style.tableCellPadding) {
		props["--al-cell-padding"] = style.tableCellPadding;
		classes.add("al-set-cell-padding");
	}
	if (style.tableCellAlign) props["--table-cell-vertical-alignment"] = style.tableCellAlign;

	// ------------------------------------------------------------------- lists --
	const bullet = style.listBullet?.trim();
	if (bullet) {
		// "none" hides the bullet; anything else is drawn in its place: as the item's
		// marker, or, where Obsidian draws its own bullet, in that.
		props["--al-list-bullet"] = bullet === "none" ? "none" : bulletContent(bullet);
		props["--al-list-bullet-display"] = bullet === "none" ? "none" : "inline-flex";
		classes.add("al-set-list-bullet");
	}
	if (style.listMarkerColor) {
		props["--list-marker-color"] = style.listMarkerColor;
		props["--list-marker-color-hover"] = style.listMarkerColor;
	}
	if (style.listNumbers) props["--list-numbered-style"] = style.listNumbers;
	if (style.listNumberFont) {
		props["--al-list-number-font"] = withFallback(style.listNumberFont);
		classes.add("al-set-number-font");
	}
	// Obsidian pads each item above and below by --list-spacing: half the gap each.
	if (style.listSpacing) props["--list-spacing"] = `calc(${style.listSpacing} / 2)`;
	if (style.listIndent) props["--list-indent"] = style.listIndent;

	return { props, classes: [...classes] };
}
