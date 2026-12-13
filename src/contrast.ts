/**
 * Contrast between text and what is behind it, by the WCAG 2 formula: the ratio of
 * the two colours' relative luminance, from 1 : 1 (invisible) to 21 : 1 (black on
 * white). Body text should reach 4.5 : 1, large text 3 : 1.
 *
 * Measured from what the browser actually draws, so theme colours, saved styles and
 * transparency are all already resolved by the time this sees them.
 */

export interface Rgba {
	r: number;
	g: number;
	b: number;
	a: number;
}

/**
 * A computed colour as the browser reports it: rgb(), rgba(), or color(srgb …).
 * Null for anything else, which is then not checked rather than guessed at.
 */
export function parseComputedColor(value: string): Rgba | null {
	const text = value.trim();
	const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(text);
	if (rgb) {
		return { r: +rgb[1], g: +rgb[2], b: +rgb[3], a: alpha(rgb[4]) };
	}
	const srgb = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(text);
	if (srgb) {
		return { r: +srgb[1] * 255, g: +srgb[2] * 255, b: +srgb[3] * 255, a: alpha(srgb[4]) };
	}
	if (text === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
	return null;
}

function alpha(raw: string | undefined): number {
	if (raw === undefined) return 1;
	return raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw);
}

/** `top` drawn over an opaque `bottom`. */
export function composite(top: Rgba, bottom: Rgba): Rgba {
	const a = top.a;
	return {
		r: top.r * a + bottom.r * (1 - a),
		g: top.g * a + bottom.g * (1 - a),
		b: top.b * a + bottom.b * (1 - a),
		a: 1,
	};
}

/** Relative luminance, 0 for black to 1 for white. */
export function luminance({ r, g, b }: Rgba): number {
	const channel = (c: number): number => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: Rgba, b: Rgba): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (light + 0.05) / (dark + 0.05);
}

/**
 * The ratio text of this size needs. Large text — 24px, or about 18.7px in bold — is
 * easier to read, so it needs less.
 */
export function requiredRatio(fontSizePx: number, fontWeight: number): number {
	const large = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
	return large ? 3 : 4.5;
}

/**
 * The background a text sits on: the colours of the element and its ancestors, from
 * the first opaque one up, laid over each other. Null when a picture or gradient is
 * in the way, as its colour under the text cannot be known.
 */
export function effectiveBackground(
	layers: Array<{ color: string; image: string }>,
	base: Rgba = { r: 255, g: 255, b: 255, a: 1 }
): Rgba | null {
	// `layers` runs from the element outwards. Collect until something opaque.
	const stack: Rgba[] = [];
	for (const layer of layers) {
		if (layer.image && layer.image !== "none") return null;
		const color = parseComputedColor(layer.color);
		if (!color) return null;
		if (color.a === 0) continue;
		stack.push(color);
		if (color.a >= 1) break;
	}
	let result = base;
	for (const color of stack.reverse()) result = composite(color, result);
	return result;
}
