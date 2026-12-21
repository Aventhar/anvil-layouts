/**
 * Font names, as layouts write them in CSS. Fonts themselves belong to Anvil-Tools'
 * Import fonts tool: a layout names a family, and draws it once the font is installed, in
 * the layout's fallback font until then.
 */

export type FontStyle = "normal" | "italic";

/**
 * What the font's maker allows, from the OS/2 table's fsType. "restricted" means the
 * font must not be embedded or passed on.
 */
export type Embedding = "installable" | "editable" | "preview" | "restricted" | "unknown";

/**
 * A font imported by Anvil-Layouts 1.x, still listed in its settings until it is
 * handed over to Anvil-Tools.
 */
export interface FontEntry {
	/** The name CSS uses. Several entries share one family: Regular, Bold, Italic… */
	family: string;
	/** "400", or "100 900" for a variable font that covers a range. */
	weight: string;
	style: FontStyle;
	/** Vault path of the font file. */
	path: string;
	embedding: Embedding;
}


export const WEIGHT_NAMES: Record<string, string> = {
	"100": "Thin",
	"200": "Extra Light",
	"300": "Light",
	"400": "Regular",
	"500": "Medium",
	"600": "Semibold",
	"700": "Bold",
	"800": "Extra Bold",
	"900": "Black",
};

/** "Bold Italic", "Regular", or "Variable 100–900". */
export function describeFace(entry: Pick<FaceLike, "weight" | "style">): string {
	const range = entry.weight.split(" ");
	const weight =
		range.length === 2
			? `Variable ${range[0]}–${range[1]}`
			: WEIGHT_NAMES[entry.weight] ?? entry.weight;
	if (entry.style !== "italic") return weight;
	return weight === "Regular" ? "Italic" : `${weight} Italic`;
}

/**
 * A family name safe to put in CSS and in a file name. Quotes, braces and semicolons
 * could break out of the font-family value they are written into.
 */
export function cleanFamily(name: string): string {
	return name
		.replace(/[^\p{L}\p{N} _.&+-]/gu, "")
		.replace(/\s+/g, " ")
		// Some system fonts hide themselves behind a leading dot (".New York").
		.replace(/^[^\p{L}\p{N}]+/u, "")
		.trim();
}

/**
 * The value the editor writes for a chosen font: a family, quoted, or one of
 * Obsidian's font settings as it is. The layout's fallback is added when drawing.
 */
export function fontFamilyValue(family: string): string {
	const name = family.trim();
	if (/^var\(--[a-z0-9-]+\)$/i.test(name)) return name;
	return `"${name.replace(/["\\]/g, "")}"`;
}

/** The style settings that name a font: the block's own, and its lists' numbers. */
export const FONT_KEYS = ["fontFamily", "listNumberFont"] as const;

export type FontKey = (typeof FONT_KEYS)[number];

export const isFontKey = (key: string): key is FontKey => (FONT_KEYS as readonly string[]).includes(key);

/**
 * A font-family as drawn: the value as written, then the layout's fallback, so a
 * family this device doesn't have shows in that rather than the browser's default.
 */
export function withFallback(css: string): string {
	return `${css}, var(--al-fallback-font, var(--font-text))`;
}

/** A face as importedFamilyIn and matchFace need it: Anvil-Tools' fonts, flattened. */
export interface FaceLike {
	family: string;
	weight: string;
	style: FontStyle;
}

/**
 * The family names a CSS font-family value mentions, lower-cased.
 *
 * Split on commas outside quotes and brackets, so `"A, B", var(--x, y)` is two names
 * rather than four.
 */
export function familiesIn(css: string): string[] {
	const names: string[] = [];
	let current = "";
	let quote: string | null = null;
	let depth = 0;

	for (const ch of css) {
		if (quote) {
			if (ch === quote) quote = null;
			else current += ch;
			continue;
		}
		if (ch === '"' || ch === "'") quote = ch;
		else if (ch === "(") {
			depth++;
			current += ch;
		} else if (ch === ")") {
			depth--;
			current += ch;
		} else if (ch === "," && depth === 0) {
			names.push(current);
			current = "";
		} else current += ch;
	}
	names.push(current);

	return names.map((n) => n.trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean);
}

/**
 * The faces of the first imported family a font-family value names — or null when it
 * names none, as for a font installed on the computer, whose faces cannot be known.
 */
export function importedFamilyIn<T extends FaceLike>(
	css: string | undefined,
	entries: T[]
): { family: string; faces: T[] } | null {
	if (!css) return null;
	const norm = (name: string): string => name.trim().replace(/\s+/g, " ").toLowerCase();
	for (const name of familiesIn(css)) {
		const faces = entries.filter((entry) => norm(entry.family) === name);
		if (faces.length > 0) return { family: faces[0].family, faces };
	}
	return null;
}

/**
 * What the browser draws when asked for `wanted` in `style` from these faces, by the
 * CSS font-matching rules: the weight it picks, whether it found that style at all,
 * and whether it will thicken a lighter face to fake a bold.
 *
 * The rules: an exact or covering face wins. Asked for 400–500, it looks up to 500,
 * then down, then above 500; below 400 it looks down first; above 500, up first. A
 * missing italic falls back to the upright faces, which the browser then slants.
 */
export function matchFace(
	faces: Array<Pick<FaceLike, "weight" | "style">>,
	wanted: number,
	style: FontStyle
): { weight: number; styleFound: boolean; fakeBold: boolean } | null {
	if (faces.length === 0) return null;
	const inStyle = faces.filter((face) => face.style === style);
	const pool = inStyle.length > 0 ? inStyle : faces;
	const ranges = pool.map((face) => {
		const [lo, hi = lo] = face.weight.split(/\s+/).map(Number);
		return { lo, hi };
	});

	const pick = (): number => {
		if (ranges.some((r) => r.lo <= wanted && wanted <= r.hi)) return wanted;
		const above = (limit = Infinity): number | null => {
			const points = ranges.filter((r) => r.lo > wanted && r.lo <= limit).map((r) => r.lo);
			return points.length > 0 ? Math.min(...points) : null;
		};
		const below = (): number | null => {
			const points = ranges.filter((r) => r.hi < wanted).map((r) => r.hi);
			return points.length > 0 ? Math.max(...points) : null;
		};
		if (wanted >= 400 && wanted <= 500) {
			return above(500) ?? below() ?? (above() as number);
		}
		if (wanted < 400) return below() ?? (above() as number);
		return above() ?? (below() as number);
	};

	const weight = pick();
	// Browsers embolden when a bold was asked for and only a regular-or-lighter face
	// was found.
	const fakeBold = wanted >= 600 && weight <= 500;
	return { weight, styleFound: inStyle.length > 0, fakeBold };
}

/**
 * A font-family value with one family swapped for another, everything else as written.
 * For when a family is renamed in Anvil-Tools, so layouts naming it keep finding it.
 */
export function renameFamilyIn(css: string, from: string, to: string): string {
	const target = from.trim().replace(/\s+/g, " ").toLowerCase();
	let changed = false;
	const parts = splitFamilies(css).map((raw) => {
		const name = raw.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, " ").toLowerCase();
		if (name !== target) return raw.trim();
		changed = true;
		return `"${to}"`;
	});
	return changed ? parts.join(", ") : css;
}

/** A font-family value split at its top-level commas, each part as written. */
function splitFamilies(css: string): string[] {
	const parts: string[] = [];
	let current = "";
	let quote: string | null = null;
	let depth = 0;
	for (const ch of css) {
		if (quote) {
			if (ch === quote) quote = null;
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === "(") depth++;
		else if (ch === ")") depth--;
		else if (ch === "," && depth === 0) {
			parts.push(current);
			current = "";
			continue;
		}
		current += ch;
	}
	parts.push(current);
	return parts;
}

// ------------------------------------------------------------------ reading a file --

const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "math", "emoji", "fangsong", "inherit", "initial", "unset", "revert"]);

/**
 * The families a font-family value names that this device may lack: not Obsidian's
 * font settings, not generic families, and not among `known` (lower-cased names of
 * fonts installed or loaded). In the case the value was written, quotes removed.
 */
export function unknownFamiliesIn(css: string | undefined, known: Set<string>): string[] {
	if (!css) return [];
	const names: string[] = [];
	for (const raw of splitFamilies(css)) {
		const name = raw.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, " ");
		const lower = name.toLowerCase();
		if (!name || lower.startsWith("var(") || GENERIC.has(lower) || known.has(lower)) continue;
		names.push(name);
	}
	return names;
}
