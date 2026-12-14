import { Setting } from "obsidian";
import { Block, BlockStyle, resolveLayoutMode } from "../../types";
import { formatPlacement, parsePlacement } from "../placement";
import { findParent } from "../tree";
import { InspectorContext } from "./context";
import { choiceField, field, sectionHeading, valueField } from "./fields";

// Where It Sits: a block's column and row in its container's grid, or the whole layout's place on the page.

/**
 * Placement, asked as two questions with concrete answers rather than as CSS.
 *
 * The choices are generated from the parent container's actual column count, so
 * every option offered is one the grid can honor. A value the dropdowns cannot
 * express — a named line, a backwards range — is kept and offered back as-is
 * rather than being silently rewritten.
 */
export function renderPlacementSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Where It Sits");

	if (block.id === ctx.root.id) {
		const style = (block.style = block.style ?? {});
		choiceField(
			el,
			ctx,
			"pageAlign",
			"Position on the Page",
			[
				["center", "Center"],
				["left", "Left"],
				["right", "Right"],
			],
			() => style.pageAlign,
			(v) => {
				// Centered is the default, so it is stored as nothing at all.
				style.pageAlign = v === "center" ? undefined : (v as BlockStyle["pageAlign"]);
			},
			undefined,
			"center"
		);
		return;
	}

	const placement = (block.placement = block.placement ?? {});
	const parent = findParent(ctx.root, block.id);

	// Column and row are grid ideas. In a row the blocks follow one another and wrap;
	// in a stack each has its own line. Offering a column to sit in would be offering
	// something the container cannot honor.
	if (parent && resolveLayoutMode(parent.layout) !== "grid") {
		const where = resolveLayoutMode(parent.layout) === "row" ? "side by side" : "one under another";
		new Setting(el).setDesc(
			`This block's container arranges its blocks ${where}, so there is no column ` +
				`to place it in. Change its container to a grid to place blocks by column.`
		);
		return;
	}

	const columnCount = Math.max(parent?.layout?.columns?.length ?? 1, 1);
	const current = parsePlacement(placement.col);

	const CUSTOM = "__custom";

	field(
		el,
		ctx,
		"placementCol",
		"Column",
		undefined,
		{
			isSet: () => placement.col !== undefined,
			clear: () => {
				delete placement.col;
			},
		}
	).addDropdown((dd) => {
		dd.addOption("", "Automatic — next free slot");
		for (let i = 1; i <= columnCount; i++) {
			dd.addOption(String(i), columnCount === 1 ? "The only column" : `Column ${i}`);
		}
		if (columnCount > 1) dd.addOption("full", "Full width");
		if (current === null) dd.addOption(CUSTOM, `Custom: ${placement.col}`);

		dd.setValue(
			current === null
				? CUSTOM
				: current.column === null
				? ""
				: String(current.column)
		).onChange((v) => {
			if (v === CUSTOM) return;
			placement.col = formatPlacement({
				column: v === "" ? null : v === "full" ? "full" : Number(v),
				span: current?.span ?? 1,
			});
			// Rebuilds so the width dropdown re-reads what is now possible.
			ctx.onChange({ fields: true });
		});
	});

	// Width is meaningless for automatic placement and for full width, both of which
	// already say how much room they take.
	const placed = current !== null && typeof current.column === "number";
	if (placed && columnCount > 1) {
		field(el, ctx, "placementSpan", "Width").addDropdown((dd) => {
			const start = current.column as number;
			const most = columnCount - start + 1;
			for (let i = 1; i <= most; i++) {
				dd.addOption(String(i), i === 1 ? "1 column" : `${i} columns`);
			}
			dd.setValue(String(Math.min(current.span, most))).onChange((v) => {
				placement.col = formatPlacement({ column: start, span: Number(v) });
				ctx.onChange();
			});
		});
	}

	if (ctx.advanced)
		valueField(
		el,
		ctx,
		"placementRow",
		"Row",
		"Automatic",
		() => placement.row,
		(v) => {
			placement.row = v;
		},
		{ assumePx: false }
	);
}
