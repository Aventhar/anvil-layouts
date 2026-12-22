import { BlockStyle } from "../../types";
import { PictureFileModal } from "../../kit/ui/pickers";
import { assumePixels, collapseBox, expandBox, parseBorder, serializeBorder } from "../shorthand";
import { InspectorContext } from "./context";
import { choiceField, colorField, field, partsField, sectionHeading, styleTextField, syncField } from "./fields";

// Edges: border, second frame, and a picture used as a frame.

/**
 * Border is stored as one CSS shorthand but edited as its three real parts. Corner
 * radius joins them here: it shapes the border's line, and looking for it under a
 * separate heading is exactly the hunt this grouping is meant to remove.
 */
export function renderBorderFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Border");

	const parts = parseBorder(style.border);
	const apply = (): void => {
		style.border = serializeBorder(parts);
		ctx.onChange();
	};

	const widthSetting = field(
		el,
		ctx,
		"borderWidth",
		"Border width",
		undefined,
		{
			isSet: () => parts.width !== "",
			clear: () => {
				parts.width = "";
				style.border = serializeBorder(parts);
			},
		},
		{
			read: () => parts.width || undefined,
			write: (v) => {
				parts.width = v;
				style.border = serializeBorder(parts);
			},
		}
	);

	widthSetting.addText((t) => {
		t
			.setPlaceholder("1px")
			.setValue(parts.width)
			.onChange((v) => {
				parts.width = assumePixels(v);
				syncField(widthSetting);
				apply();
			});
		t.inputEl.addEventListener("blur", () => {
			t.inputEl.value = assumePixels(t.inputEl.value);
		});
	});

	choiceField(
		el,
		ctx,
		"borderStyle",
		"Border style",
		[
			["", "None"],
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		() => (parts.style && parts.style !== "none" ? parts.style : undefined),
		(v) => {
			parts.style = v ?? "";
			style.border = serializeBorder(parts);
		}
	);

	colorField(
		el,
		ctx,
		"borderColor",
		"Border color",
		"var(--background-modifier-border)",
		() => parts.color || undefined,
		(v) => {
			// Serializes directly rather than through apply(), which would fire a second
			// preview render on top of the one colorField already triggers.
			parts.color = v ?? "";
			style.border = serializeBorder(parts);
		}
	);

	// Which sides only means something once there is a border to put on them.
	if (style.border)
	choiceField(
		el,
		ctx,
		"borderSides",
		"Border sides",
		[
			["", "All sides (default)"],
			["top", "Top"],
			["bottom", "Bottom"],
			["top bottom", "Top and bottom"],
			["left", "Left"],
			["right", "Right"],
			["left right", "Left and right"],
		],
		() => style.borderSides,
		(v) => {
			style.borderSides = v;
		}
	);

	partsField(
		el,
		ctx,
		"borderRadius",
		"Corner radius",
		["top L", "top R", "bottom R", "bottom L"],
		() => expandBox(style.borderRadius),
		(v) => {
			style.borderRadius = collapseBox(v as [string, string, string, string]);
		},
		undefined,
		{
			read: () => style.borderRadius,
			write: (v) => {
				style.borderRadius = v;
			},
		}
	);

	renderFrameFields(el, style, ctx);
	renderBorderImageFields(el, style, ctx);
}

/** A second line around the block, drawn as an outline so it never shifts the layout. */
export function renderFrameFields(el: HTMLElement, style: BlockStyle, ctx: InspectorContext): void {
	styleTextField(el, ctx, style, "Frame width", "frameWidth", "none");

	if (!style.frameWidth) return;

	choiceField(
		el,
		ctx,
		"frameStyle",
		"Frame style",
		[
			["", "Solid (default)"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		() => style.frameStyle,
		(v) => {
			style.frameStyle = v;
		}
	);
	colorField(
		el,
		ctx,
		"frameColor",
		"Frame color",
		"var(--background-modifier-border)",
		() => style.frameColor,
		(v) => {
			style.frameColor = v;
		}
	);
	styleTextField(el, ctx, style, "Frame gap", "frameGap", "0");
}

/** A picture cut into nine pieces and stretched or tiled around the edge. */
export function renderBorderImageFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	if (!ctx.advanced && !style.borderImage) return;

	const imageSetting = field(
		el,
		ctx,
		"borderImage",
		"Border picture",
		undefined,
		{
			isSet: () => style.borderImage !== undefined,
			clear: () => {
				delete style.borderImage;
			},
		},
		{
			read: () => style.borderImage,
			write: (v) => {
				style.borderImage = v;
			},
		}
	);
	imageSetting
		.addText((t) =>
			t
				.setPlaceholder("Attachments/frame.png")
				.setValue(style.borderImage ?? "")
				.onChange((v) => {
					style.borderImage = v.trim() || undefined;
					syncField(imageSetting);
					ctx.onChange();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("image")
				.setTooltip("Choose a picture")
				.onClick(() => {
					new PictureFileModal(ctx.app, "Find a picture in this vault", (file) => {
						style.borderImage = file.path;
						ctx.onChange({ fields: true });
					}).open();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("x")
				.setTooltip("Clear the frame picture")
				.onClick(() => {
					delete style.borderImage;
					delete style.borderImageSlice;
					delete style.borderImageWidth;
					delete style.borderImageRepeat;
					ctx.onChange({ fields: true });
				})
		);

	if (!style.borderImage) return;

	styleTextField(el, ctx, style, "Border picture corner size", "borderImageSlice", "30", undefined, false);
	styleTextField(el, ctx, style, "Border picture width", "borderImageWidth", "24px");
	choiceField(
		el,
		ctx,
		"borderImageRepeat",
		"Border picture edges",
		[
			["", "Stretch (default)"],
			["repeat", "Tile"],
			["round", "Tile, whole pieces only"],
			["space", "Tile, spaced evenly"],
		],
		() => style.borderImageRepeat,
		(v) => {
			style.borderImageRepeat = v;
		}
	);
}
