import { Block, BlockStyle } from "../../types";
import { isSvgSource } from "../../renderer";
import { InspectorContext } from "./context";
import { BLEND_MODES, choiceField, colorField, countField, partsField, sectionHeading, sliderField, styleTextField } from "./fields";

// The image itself and Picture effects: an image block's own picture.

/** Filters, blend and turn for the picture in an image block. */
export function renderPictureEffectsFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Picture effects");

	const percent = { min: 0, max: 100, step: 5, neutral: 0 };
	const around100 = { min: 0, max: 200, step: 5, neutral: 100 };
	sliderField(el, ctx, "imageGrayscale", "Grayscale", percent, () => style.imageGrayscale, (v) => {
		style.imageGrayscale = v;
	});
	sliderField(el, ctx, "imageSepia", "Sepia", percent, () => style.imageSepia, (v) => {
		style.imageSepia = v;
	});
	sliderField(el, ctx, "imageBrightness", "Brightness", around100, () => style.imageBrightness, (v) => {
		style.imageBrightness = v;
	});
	sliderField(el, ctx, "imageContrast", "Contrast", around100, () => style.imageContrast, (v) => {
		style.imageContrast = v;
	});
	sliderField(el, ctx, "imageSaturation", "Saturation", around100, () => style.imageSaturation, (v) => {
		style.imageSaturation = v;
	});
	sliderField(
		el,
		ctx,
		"imageBlur",
		"Blur",
		{ min: 0, max: 20, step: 1, neutral: 0 },
		() => style.imageBlur,
		(v) => {
			style.imageBlur = v;
		}
	);

	choiceField(
		el,
		ctx,
		"imageBlend",
		"Blend",
		BLEND_MODES,
		() => style.imageBlend,
		(v) => {
			style.imageBlend = v;
		}
	);

	countField(
		el,
		ctx,
		"imageRotate",
		"Rotate",
		[
			["", "None"],
			["-6", "Tilt left"],
			["6", "Tilt right"],
			["90", "90°"],
			["180", "180°"],
			["270", "270°"],
		],
		() => style.imageRotate,
		(v) => {
			style.imageRotate = v;
		}
	);

	choiceField(
		el,
		ctx,
		"imageFlip",
		"Flip",
		[
			["", "None"],
			["horizontal", "Left to right"],
			["vertical", "Upside down"],
			["both", "Both"],
		],
		() => style.imageFlip,
		(v) => {
			style.imageFlip = v === "horizontal" || v === "vertical" || v === "both" ? v : undefined;
		}
	);
}

/** Placement of an image block's own picture, as opposed to a background image. */
export function renderPictureFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "The image itself");

	partsField(
		el,
		ctx,
		"imageSize",
		"Picture size",
		["width", "height"],
		() => [style.imageWidth ?? "", style.imageHeight ?? ""],
		([width, height]) => {
			style.imageWidth = width.trim() || undefined;
			style.imageHeight = height.trim() || undefined;
		},
		"Leave both empty and the picture keeps its own proportions, up to the block's width.",
		{
			read: () =>
				[style.imageWidth, style.imageHeight].some(Boolean)
					? `${style.imageWidth ?? "auto"} ${style.imageHeight ?? "auto"}`
					: undefined,
			write: (v) => {
				const [width, height] = v.split(/\s+/);
				style.imageWidth = width === "auto" ? undefined : width;
				style.imageHeight = !height || height === "auto" ? undefined : height;
			},
		},
		"auto"
	);

	choiceField(
		el,
		ctx,
		"imageFit",
		"Picture fit",
		[
			["", "Default — whole picture, may distort if both sizes are set"],
			["cover", "Cover — fill the space, cropping the overflow"],
			["contain", "Contain — fit entirely inside, leaving gaps"],
			["scale-down", "Scale down — like contain, but never enlarge"],
			["none", "None — original size, cropped to fit"],
		],
		() => style.imageFit,
		(v) => {
			style.imageFit = v;
		}
	);

	if (ctx.advanced)
		choiceField(
		el,
		ctx,
		"imagePosition",
		"Picture position",
		[
			["", "Center (default)"],
			["top", "Top"],
			["bottom", "Bottom"],
			["left", "Left"],
			["right", "Right"],
			["top left", "Top left"],
			["top right", "Top right"],
			["bottom left", "Bottom left"],
			["bottom right", "Bottom right"],
		],
		() => style.imagePosition,
		(v) => {
			style.imagePosition = v;
		}
	);

	choiceField(
		el,
		ctx,
		"imageAlign",
		"Picture alignment",
		[
			["left", "Left"],
			["center", "Center"],
			["right", "Right"],
		],
		() => style.imageAlign ?? "left",
		(v) => {
			style.imageAlign = v === "left" ? undefined : (v as BlockStyle["imageAlign"]);
		}
	);

	choiceField(
		el,
		ctx,
		"imageAspect",
		"Crop to a shape",
		[
			["", "Its own shape (default)"],
			["1 / 1", "Square"],
			["4 / 3", "4 : 3"],
			["3 / 2", "3 : 2"],
			["16 / 9", "16 : 9 — wide"],
			["3 / 4", "3 : 4 — portrait"],
			["2 / 3", "2 : 3 — portrait"],
		],
		() => style.imageAspect,
		(v) => {
			style.imageAspect = v;
		}
	);
	styleTextField(el, ctx, style, "Picture corners", "imageRadius", "0");
	styleTextField(el, ctx, style, "Picture border", "imageBorderWidth", "none");
	if (style.imageBorderWidth)
	colorField(
		el,
		ctx,
		"imageBorderColor",
		"Picture border color",
		"var(--background-modifier-border)",
		() => style.imageBorderColor,
		(v) => {
			style.imageBorderColor = v;
		}
	);
	styleTextField(el, ctx, style, "Picture shadow", "imageShadow", "none", undefined, false);

	// Only an SVG can be recolored. A picture from a property is unknown until a note
	// renders it, so it is left available; the renderer ignores it on anything else.
	const source = block.content?.source ?? "literal";
	const value = block.content?.value ?? "";
	const notSvg = source === "literal" && value.trim() !== "" && !isSvgSource(value);
	colorField(
		el,
		ctx,
		"imageRecolor",
		"Recolor",
		"var(--text-normal)",
		() => style.imageRecolor,
		(v) => {
			style.imageRecolor = v;
		},
		notSvg ? "Only an SVG can be recolored." : undefined,
		notSvg && style.imageRecolor === undefined
	);
}
