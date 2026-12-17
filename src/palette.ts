import { BlockStyle, LayoutTemplate, Block } from "./types";
import { SavedStyle } from "./saved-styles";
import {
	PaletteColor,
	bakeReferences,
	colorReferencesIn,
	currentReferences,
	missingColors as missingIn,
	paletteReference,
	rewriteReferences,
} from "./kit";

/**
 * Anvil-Layouts' side of the suite's palette: the colors are anvil-kit's, kept in the
 * Anvil folder for every Anvil plugin (kit palette.ts and palette-store.ts). What's here
 * is where Layouts keeps references to them, in its layouts and saved styles.
 *
 * A setting stores `var(--anvil-color-accent, #b33)`: the variable, which the kit
 * defines on every window, and the color as it was, as the fallback. Fallbacks are
 * kept up to date, so a layout exported to a vault without this palette still shows
 * the colors it was designed with, and importing it there adds them back. Before
 * 2.3.0 references were `var(--al-color-…)`; they still work, and are brought up to
 * date as their layout or style is next saved.
 */

export type { PaletteColor };

/**
 * Calls `visit` with every string setting a color could be in: blocks' styles, saved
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
		// A rule's colors are settings like any other, and can name a palette color.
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

/** Rewrites every value with `change`, returning the layouts that changed. */
function rewriteAll(templates: LayoutTemplate[], styles: SavedStyle[], change: (value: string) => string): string[] {
	const changed = new Set<string>();
	eachStyleValue(templates, styles, (value, set, layoutId) => {
		const next = change(value);
		if (next === value) return;
		set(next);
		if (layoutId) changed.add(layoutId);
	});
	return Array.from(changed);
}

/** How many settings use a color, and in which layouts — for the settings list. */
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
 * Brings the references to one color up to date with its value, so exports carry the
 * color as it is now. Returns the ids of the layouts that changed.
 */
export function refreshFallbacks(templates: LayoutTemplate[], styles: SavedStyle[], color: PaletteColor): string[] {
	return rewriteAll(templates, styles, (value) =>
		rewriteReferences(value, (ref) => (ref.id === color.id ? paletteReference(color) : null))
	);
}

/**
 * Writes a color's value in place of every reference to it. What a color deleted from
 * the palette, here or in another plugin, does, so nothing using it changes how it
 * looks. Returns the layouts that changed.
 */
export function bakeColor(templates: LayoutTemplate[], styles: SavedStyle[], color: PaletteColor): string[] {
	return rewriteAll(templates, styles, (value) => bakeReferences(value, color));
}

/**
 * Brings every reference in some layouts and styles up to date: today's variable name,
 * today's value. What saving a layout or style does to it, never a sweep of them all.
 */
export function currentColorsIn(templates: LayoutTemplate[], styles: SavedStyle[], palette: PaletteColor[]): string[] {
	return rewriteAll(templates, styles, (value) => currentReferences(value, palette));
}

/**
 * Palette colors that imported layouts and styles name but the palette lacks, made from
 * their fallbacks. A color already there keeps its own value: the imported layout then
 * follows this vault's palette, as a layout made here would.
 */
export function missingColors(templates: LayoutTemplate[], styles: SavedStyle[], existing: PaletteColor[]): PaletteColor[] {
	const values: string[] = [];
	eachStyleValue(templates, styles, (value) => values.push(value));
	return missingIn(values, existing);
}
