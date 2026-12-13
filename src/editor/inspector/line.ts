import { BlockStyle } from "../../types";
import { InspectorContext } from "./context";
import { choiceField, colorField, sectionHeading, styleTextField } from "./fields";

// The Line: a divider block's own rule and ornament.

/** A divider's own line: weight, look, length, and an ornament in the middle. */
export function renderDividerFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "The Line");

	styleTextField(el, ctx, style, "Line Thickness", "dividerThickness", "theme");
	choiceField(
		el,
		ctx,
		"dividerStyle",
		"Line Style",
		[
			["", "Solid (default)"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		() => style.dividerStyle,
		(v) => {
			style.dividerStyle = v;
		}
	);
	colorField(
		el,
		ctx,
		"dividerColor",
		"Line Color",
		"var(--hr-color)",
		() => style.dividerColor,
		(v) => {
			style.dividerColor = v;
		}
	);
	styleTextField(el, ctx, style, "Line Length", "dividerLength", "100%");
	styleTextField(el, ctx, style, "Space Around", "dividerSpacing", "24px");
	styleTextField(el, ctx, style, "Ornament", "dividerOrnament", "none", undefined, false);
}
