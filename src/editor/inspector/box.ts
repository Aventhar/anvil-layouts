import { Setting } from "obsidian";
import { Block, BlockStyle } from "../../types";
import { collapseBox, expandBox } from "../shorthand";
import { InspectorContext } from "./context";
import { choiceField, partsField, sectionHeading, shows, sliderField, styleTextField } from "./fields";

// Size & Space, and Effects: the block's box and how it stands off the page.

/** The block's own size and inner spacing, and what happens when content exceeds it. */
export function renderBoxFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Size & Space");

	styleTextField(el, ctx, style, "Width", "width", "auto");
	styleTextField(el, ctx, style, "Width at Most", "maxWidth", "none");

	if (ctx.advanced && shows(block, style, "minHeight")) {
		styleTextField(el, ctx, style, "Height at Least", "minHeight", "auto");
	}
	if (shows(block, style, "maxHeight"))
	styleTextField(
		el,
		ctx,
		style,
		"Height at Most",
		"maxHeight",
		"420px",
		"Setting this without an overflow rule below would clip content, so overflow defaults to Scroll."
	);

	// Sits with Max height because it only matters once a height is capped.
	if (ctx.advanced && shows(block, style, "overflow"))
		choiceField(
		el,
		ctx,
		"overflow",
		"If It Does Not Fit",
		[
			["", "Automatic"],
			["visible", "Show anyway"],
			["hidden", "Clip"],
			["auto", "Scroll"],
		],
		() => style.overflow,
		(v) => {
			style.overflow = v as BlockStyle["overflow"];
		}
	);

	if (ctx.advanced || style.printBreak !== undefined)
		choiceField(
			el,
			ctx,
			"printBreak",
			"When Printed",
			[
				["", block.type === "container" ? "Split across pages if needed" : "Keep on one page"],
				["keep", "Keep on one page"],
				["new-page", "Start a new page"],
				["split", "Split across pages if needed"],
			],
			() => style.printBreak,
			(v) => {
				style.printBreak = v as BlockStyle["printBreak"];
			}
		);

	partsField(
		el,
		ctx,
		"padding",
		"Space Inside",
		["top", "right", "bottom", "left"],
		() => expandBox(style.padding),
		(v) => {
			style.padding = collapseBox(v as [string, string, string, string]);
		},
		undefined,
		{
			read: () => style.padding,
			write: (v) => {
				style.padding = v;
			},
		}
	);

	partsField(
		el,
		ctx,
		"margin",
		"Space Outside",
		["top", "right", "bottom", "left"],
		() => expandBox(style.margin),
		(v) => {
			style.margin = collapseBox(v as [string, string, string, string]);
		},
		undefined,
		{
			read: () => style.margin,
			write: (v) => {
				style.margin = v;
			},
		}
	);
}

/** How the block as a whole stands off the page: shadow, see-through, frosted. */
export function renderEffectsFields(el: HTMLElement, style: BlockStyle, ctx: InspectorContext): void {
	sectionHeading(el, "Effects");

	styleTextField(el, ctx, style, "Shadow", "boxShadow", "none", undefined, false);

	if (ctx.advanced) {
		sliderField(
			el,
			ctx,
			"opacity",
			"Opacity",
			{ min: 0, max: 100, step: 5, neutral: 100 },
			() => style.opacity,
			(v) => {
				style.opacity = v;
			}
		);
		sliderField(
			el,
			ctx,
			"backdropBlur",
			"Blur Behind",
			{ min: 0, max: 30, step: 1, neutral: 0 },
			() => style.backdropBlur,
			(v) => {
				style.backdropBlur = v;
			}
		);
	}
}
