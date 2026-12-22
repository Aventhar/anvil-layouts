import { BlockStyle } from "../../types";
import { InspectorContext } from "./context";
import { choiceField, colorField, sectionHeading, styleTextField } from "./fields";

// The line: a divider block's own rule and ornament.

/** A divider's own line: weight, look, length, and an ornament in the middle. */
export function renderDividerFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Dividers");

	styleTextField(el, ctx, style, "Divider line width", "dividerThickness", "theme");
	choiceField(
		el,
		ctx,
		"dividerStyle",
		"Divider line style",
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
		"Divider line color",
		"var(--hr-color)",
		() => style.dividerColor,
		(v) => {
			style.dividerColor = v;
		}
	);
	styleTextField(el, ctx, style, "Divider line length", "dividerLength", "100%");
	styleTextField(el, ctx, style, "Divider space around", "dividerSpacing", "24px");
	styleTextField(el, ctx, style, "Divider ornament", "dividerOrnament", "none", undefined, false);
}
