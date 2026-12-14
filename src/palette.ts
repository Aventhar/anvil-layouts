import { BlockStyle, LayoutTemplate, Block } from "./types";
import { SavedStyle } from "./saved-styles";

/**
 * The palette: named colours kept with the vault's settings, that any colour field can
 * use. Change one and everything using it follows.
 *
 * A block stores `var(--al-color-accent, #b33)`: the variable, which the plugin defines
 * on every window from the palette, and the colour as it was, as the fallback. The
 * fallback is kept up to date, so a layout exported to a vault without this palette
 * still shows the colour it was designed with — and importing it there recreates the
 * palette entry from it.
 */
export interface PaletteColor {
	/** Stable, so renaming a colour leaves every reference to it alone. */
	id: string;
	name: string;
	/** Any CSS colour. */
	value: string;
}

const PREFIX = "--al-color-";

export function cssVariable(id: string): string {
	return `${PREFIX}${id}`;
}

/** What a colour field stores for a palette colour. */
export function paletteReference(color: PaletteColor): string {
	return `var(${cssVariable(color.id)}, ${color.value})`;
}

/** A readable id unique among `existing`: "Deep ink" → "deep-ink". */
export function colorIdFor(name: string, existing: PaletteColor[]): string {
	const base =
		name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "color";
	const taken = new Set(existing.map((c) => c.id));
	let id = base;
	for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
	return id;
}

export interface ColorReference {
	id: string;
	fallback?: string;
	start: number;
	/** One past the closing parenthesis. */
	end: number;
}

/**
 * The palette references in a CSS value. Read with a scanner rather than a regular
 * expression, because a fallback can hold parentheses of its own: rgba(0, 0, 0, 0.5).
 */
export function colorReferencesIn(value: string): ColorReference[] {
	const found: ColorReference[] = [];
	const opener = new RegExp(`var\\(\\s*${PREFIX}([a-z0-9-]+)\\s*`, "g");
	let match: RegExpExecArray | null;
	while ((match = opener.exec(value))) {
		let at = match.index + match[0].length;
		let fallback: string | undefined;
		if (value[at] === ",") {
			let depth = 0;
			const from = at + 1;
			for (; at < value.length; at++) {
				const ch = value[at];
				if (ch === "(") depth++;
				else if (ch === ")") {
					if (depth === 0) break;
					depth--;
				}
			}
			fallback = value.slice(from, at).trim() || undefined;
		}
		if (value[at] !== ")") continue;
		found.push({ id: match[1], fallback, start: match.index, end: at + 1 });
		opener.lastIndex = at + 1;
	}
	return found;
}

/** Replaces each reference to `id` with what `replace` returns for it. */
function rewrite(value: string, id: string, replace: (ref: ColorReference) => string): string {
	const refs = colorReferencesIn(value).filter((ref) => ref.id === id);
	let out = value;
	for (const ref of refs.reverse()) {
		out = out.slice(0, ref.start) + replace(ref) + out.slice(ref.end);
	}
	return out;
}

/**
 * Calls `visit` with every string setting a colour could be in: blocks' styles, saved
 * styles, and a layout's own CSS. `set` changes it in place.
 */
function eachStyleValue(
	templates: LayoutTemplate[],
	styles: SavedStyle[],
	visit: (value: string, set: (next: string) => void, layoutId?: string) => void
): void {
	const inStyle = (style: BlockStyle | undefined, layoutId?: string): void => {
		if (!style) return;
		const record = style as Record<string, unknown>;
		for (const [key, value] of Object.entries(record)) {
			if (typeof value === "string") visit(value, (next) => (record[key] = next), layoutId);
		}
	};
	const walk = (block: Block, layoutId: string): void => {
		inStyle(block.style, layoutId);
		// A rule's colours are settings like any other, and can name a palette colour.
		for (const rule of block.byValue ?? []) {
			for (const key of ["background", "color", "borderColor"] as const) {
				const value = rule[key];
				if (value) visit(value, (next) => (rule[key] = next), layoutId);
			}
		}
		for (const child of block.children ?? []) walk(child, layoutId);
	};
	for (const template of templates) {
		walk(template.root, template.id);
		const css = template.styles;
		if (css) {
			for (const [key, value] of Object.entries(css)) {
				visit(value, (next) => (css[key] = next), template.id);
			}
		}
	}
	for (const saved of styles) inStyle(saved.style);
}

/** How many settings use a colour, and in which layouts — for the settings list. */
export function colorUses(
	templates: LayoutTemplate[],
	styles: SavedStyle[],
	id: string
): { settings: number; layouts: string[] } {
	let settings = 0;
	const layouts = new Set<string>();
	eachStyleValue(templates, styles, (value, _set, layoutId) => {
		const count = colorReferencesIn(value).filter((ref) => ref.id === id).length;
		if (count === 0) return;
		settings += count;
		if (layoutId) layouts.add(layoutId);
	});
	return { settings, layouts: Array.from(layouts) };
}

/**
 * Brings every reference's fallback up to date with the colour's value, so exports
 * carry the colour as it is now. Returns the ids of the layouts that changed.
 */
export function refreshFallbacks(templates: LayoutTemplate[], styles: SavedStyle[], color: PaletteColor): string[] {
	const changed = new Set<string>();
	eachStyleValue(templates, styles, (value, set, layoutId) => {
		const next = rewrite(value, color.id, () => paletteReference(color));
		if (next === value) return;
		set(next);
		if (layoutId) changed.add(layoutId);
	});
	return Array.from(changed);
}

/**
 * Writes a colour's value in place of every reference to it. What deleting a colour
 * does, so nothing using it changes how it looks. Returns the layouts that changed.
 */
export function bakeColor(templates: LayoutTemplate[], styles: SavedStyle[], color: PaletteColor): string[] {
	const changed = new Set<string>();
	eachStyleValue(templates, styles, (value, set, layoutId) => {
		const next = rewrite(value, color.id, () => color.value);
		if (next === value) return;
		set(next);
		if (layoutId) changed.add(layoutId);
	});
	return Array.from(changed);
}

/**
 * Palette colours that imported layouts and styles name but this vault lacks, made from
 * their fallbacks. A colour already here keeps its own value: the imported layout then
 * follows this vault's palette, as a layout made here would.
 */
export function missingColors(
	templates: LayoutTemplate[],
	styles: SavedStyle[],
	existing: PaletteColor[]
): PaletteColor[] {
	const have = new Set(existing.map((c) => c.id));
	const added = new Map<string, PaletteColor>();
	eachStyleValue(templates, styles, (value) => {
		for (const ref of colorReferencesIn(value)) {
			if (have.has(ref.id) || added.has(ref.id) || !ref.fallback) continue;
			const words = ref.id.replace(/-+/g, " ");
			added.set(ref.id, {
				id: ref.id,
				name: words.charAt(0).toUpperCase() + words.slice(1),
				value: ref.fallback,
			});
		}
	});
	return Array.from(added.values());
}

/** The declarations that define the palette on a page: "--al-color-accent: #b33". */
export function paletteDeclarations(palette: PaletteColor[]): Array<[string, string]> {
	return palette.map((color) => [cssVariable(color.id), color.value]);
}
