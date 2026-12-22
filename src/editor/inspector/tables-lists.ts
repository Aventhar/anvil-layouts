import { Block, BlockStyle } from "../../types";
import { styleKeyApplies } from "../style-copy";
import { InspectorContext } from "./context";
import { choiceField, colorField, sectionHeading, styleTextField } from "./fields";

// Tables and Lists: how the markdown tables and lists inside a block are drawn.

const TABLE_KEYS: Array<keyof BlockStyle> = [
	"tableWidth",
	"tableLines",
	"tableLineColor",
	"tableLineWidth",
	"tableHeaderBackground",
	"tableHeaderColor",
	"tableStripes",
	"tableCellPadding",
	"tableCellAlign",
];

const LIST_KEYS: Array<keyof BlockStyle> = [
	"listBullet",
	"listMarkerColor",
	"listNumbers",
	"listNumberFont",
	"listSpacing",
	"listIndent",
];

/** Whether a section belongs on this block: its kind can hold the content, or a value is set anyway. */
const belongs = (block: Block, style: BlockStyle, keys: Array<keyof BlockStyle>): boolean =>
	styleKeyApplies(keys[0], block.type) || keys.some((key) => style[key] !== undefined);

/** Markdown tables in the block, and in the blocks it holds. */
export function renderTablesFields(el: HTMLElement, block: Block, style: BlockStyle, ctx: InspectorContext): void {
	if (!belongs(block, style, TABLE_KEYS)) return;
	sectionHeading(el, "Tables");

	choiceField(
		el,
		ctx,
		"tableWidth",
		"Table width",
		[
			["", "Inherit (default)"],
			["full", "Full width"],
			["fit", "As wide as its content"],
		],
		() => style.tableWidth,
		(v) => {
			style.tableWidth = v === "full" || v === "fit" ? v : undefined;
		}
	);

	choiceField(
		el,
		ctx,
		"tableLines",
		"Table lines",
		[
			["", "Inherit (default)"],
			["all", "Around every cell"],
			["rows", "Between rows"],
			["outside", "Around the table only"],
			["none", "None"],
		],
		() => style.tableLines,
		(v) => {
			style.tableLines = v === "all" || v === "rows" || v === "outside" || v === "none" ? v : undefined;
		}
	);

	// The finer controls show under All settings, each in its place.
	if (ctx.advanced) styleTextField(el, ctx, style, "Table line width", "tableLineWidth", "1px");
	colorField(el, ctx, "tableLineColor", "Table line color", "var(--background-modifier-border)", () => style.tableLineColor, (v) => {
		style.tableLineColor = v;
	});
	if (ctx.advanced) {
		colorField(el, ctx, "tableHeaderColor", "Header text color", "var(--text-normal)", () => style.tableHeaderColor, (v) => {
			style.tableHeaderColor = v;
		});
	}
	colorField(el, ctx, "tableHeaderBackground", "Header background color", "transparent", () => style.tableHeaderBackground, (v) => {
		style.tableHeaderBackground = v;
	});
	colorField(el, ctx, "tableStripes", "Stripe color", "none", () => style.tableStripes, (v) => {
		style.tableStripes = v;
	});

	if (!ctx.advanced) return;

	styleTextField(el, ctx, style, "Cell padding", "tableCellPadding", "4px 8px");
	choiceField(
		el,
		ctx,
		"tableCellAlign",
		"Cell alignment",
		[
			["", "Inherit (default)"],
			["top", "Top"],
			["middle", "Middle"],
			["bottom", "Bottom"],
		],
		() => style.tableCellAlign,
		(v) => {
			style.tableCellAlign = v === "top" || v === "middle" || v === "bottom" ? v : undefined;
		}
	);
}

/** Bulleted and numbered lists in the block, and in the blocks it holds. */
export function renderListsFields(el: HTMLElement, block: Block, style: BlockStyle, ctx: InspectorContext): void {
	if (!belongs(block, style, LIST_KEYS)) return;
	sectionHeading(el, "Lists");

	styleTextField(el, ctx, style, "Bullet character", "listBullet", "The theme's dot", undefined, false);
	colorField(el, ctx, "listMarkerColor", "Bullet and number color", "var(--text-faint)", () => style.listMarkerColor, (v) => {
		style.listMarkerColor = v;
	});
	choiceField(
		el,
		ctx,
		"listNumbers",
		"List numbering",
		[
			["", "Inherit (default)"],
			["decimal", "1, 2, 3"],
			["decimal-leading-zero", "01, 02, 03"],
			["lower-alpha", "a, b, c"],
			["upper-alpha", "A, B, C"],
			["lower-roman", "i, ii, iii"],
			["upper-roman", "I, II, III"],
		],
		() => style.listNumbers,
		(v) => {
			style.listNumbers = v;
		}
	);

	if (!ctx.advanced) return;

	styleTextField(el, ctx, style, "List number font", "listNumberFont", "The text's font", undefined, false);
	styleTextField(el, ctx, style, "List item spacing", "listSpacing", "inherit");
	styleTextField(el, ctx, style, "List nest indent", "listIndent", "inherit");
}
