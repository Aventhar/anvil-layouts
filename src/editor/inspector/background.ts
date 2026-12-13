import { Block, BlockStyle } from "../../types";
import { ImagePickerModal } from "../image-picker";
import { InspectorContext } from "./context";
import { BLEND_MODES, choiceField, colorField, field, sectionHeading, syncField } from "./fields";

// Behind the Block: color, gradient and background image.

/** What sits behind the content: a flat color, an image, and the wash over it. */
export function renderBackgroundFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Behind the Block");

	colorField(
		el,
		ctx,
		"background",
		"Background Color",
		"var(--background-secondary)",
		() => style.background,
		(v) => {
			style.background = v;
		},
		"Obsidian CSS variables keep this theme-aware in both light and dark."
	);

	colorField(
		el,
		ctx,
		"gradientFrom",
		"Gradient From",
		"transparent",
		() => style.gradientFrom,
		(v) => {
			style.gradientFrom = v;
		}
	);
	colorField(
		el,
		ctx,
		"gradientTo",
		"Gradient To",
		"transparent",
		() => style.gradientTo,
		(v) => {
			style.gradientTo = v;
		}
	);
	if (style.gradientFrom || style.gradientTo)
	choiceField(
		el,
		ctx,
		"gradientDirection",
		"Gradient Direction",
		[
			["", "Top to bottom (default)"],
			["to top", "Bottom to top"],
			["to right", "Left to right"],
			["to left", "Right to left"],
			["to bottom right", "Diagonal ↘"],
			["to top right", "Diagonal ↗"],
			["radial", "From the center out"],
		],
		() => style.gradientDirection,
		(v) => {
			style.gradientDirection = v;
		}
	);

	renderBackgroundImageFields(el, style, ctx);

}

/**
 * The image itself plus how it fills the block. Size, position, repeat and the dim
 * only appear once an image is set — they say nothing on their own.
 */
export function renderBackgroundImageFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	const imageSetting = field(
		el,
		ctx,
		"backgroundImage",
		"Background Image",
		"A vault image, or an external https:// URL.",
		{
			isSet: () => style.backgroundImage !== undefined,
			clear: () => {
				delete style.backgroundImage;
			},
		},
		{
			read: () => style.backgroundImage,
			write: (v) => {
				style.backgroundImage = v;
			},
		}
	);

	imageSetting
		.addText((t) =>
			t
				.setPlaceholder("Attachments/paper.jpg")
				.setValue(style.backgroundImage ?? "")
				.onChange((v) => {
					style.backgroundImage = v.trim() || undefined;
					syncField(imageSetting);
					ctx.onChange();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("image")
				.setTooltip("Pick an image from the vault")
				.onClick(() => {
					new ImagePickerModal(ctx.app, (file) => {
						style.backgroundImage = file.path;
						// Safe to rebuild: the picker took focus, nothing is being typed.
						ctx.onChange({ fields: true });
					}).open();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("x")
				.setTooltip("Remove the image")
				.onClick(() => {
					delete style.backgroundImage;
					delete style.backgroundSize;
					delete style.backgroundPosition;
					delete style.backgroundRepeat;
					delete style.backgroundDim;
					delete style.backgroundDimTone;
					delete style.backgroundBlend;
					ctx.onChange({ fields: true });
				})
		);

	if (!style.backgroundImage) return;

	choiceField(
		el,
		ctx,
		"backgroundSize",
		"Image Size",
		[
			["", "Original size"],
			["cover", "Cover — fill the block, cropping the overflow"],
			["contain", "Contain — fit entirely inside"],
			["100% 100%", "Stretch to fit exactly"],
		],
		() => style.backgroundSize,
		(v) => {
			style.backgroundSize = v;
		}
	);

	if (ctx.advanced)
		choiceField(
		el,
		ctx,
		"backgroundPosition",
		"Image Position",
		[
			["", "Top left (default)"],
			["center", "Center"],
			["top", "Top"],
			["bottom", "Bottom"],
			["left", "Left"],
			["right", "Right"],
			["top right", "Top right"],
			["bottom left", "Bottom left"],
			["bottom right", "Bottom right"],
		],
		() => style.backgroundPosition,
		(v) => {
			style.backgroundPosition = v;
		}
	);

	if (ctx.advanced)
		choiceField(
		el,
		ctx,
		"backgroundRepeat",
		"Image Repeat",
		[
			["no-repeat", "Show once"],
			["repeat", "Tile in both directions"],
			["repeat-x", "Tile across"],
			["repeat-y", "Tile down"],
		],
		// CSS defaults to repeat, which is almost never wanted for a photo — but an
		// unset value has to keep meaning what CSS means by it.
		() => style.backgroundRepeat ?? "repeat",
		(v) => {
			style.backgroundRepeat = v;
		}
	);

	const dimSetting = field(
		el,
		ctx,
		"backgroundDim",
		"Dim Image",
		undefined,
		{
			isSet: () => style.backgroundDim !== undefined,
			clear: () => {
				delete style.backgroundDim;
			},
		}
	);

	dimSetting.addSlider((slider) =>
		slider
			.setLimits(0, 100, 5)
			.setValue(style.backgroundDim ?? 0)
			.setDynamicTooltip()
			.onChange((v) => {
				style.backgroundDim = v || undefined;
				syncField(dimSetting);
				// Preview only — rebuilding the panel mid-drag would drop the slider.
				ctx.onChange();
			})
	);

	choiceField(
		el,
		ctx,
		"backgroundDimTone",
		"Dim Toward",
		[
			["dark", "Dark"],
			["light", "Light"],
		],
		() => style.backgroundDimTone ?? "dark",
		(v) => {
			style.backgroundDimTone = v === "light" ? "light" : undefined;
		}
	);

	choiceField(
		el,
		ctx,
		"backgroundBlend",
		"Blend Picture",
		BLEND_MODES,
		() => style.backgroundBlend,
		(v) => {
			style.backgroundBlend = v;
		}
	);
}
