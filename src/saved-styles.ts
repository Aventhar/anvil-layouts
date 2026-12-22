import { importedName } from "./kit/exchange";
import { Block, BlockStyle, LayoutTemplate } from "./types";

/**
 * Saved styles: a named look, kept with the vault's settings, that any block in any
 * layout can use. A block uses at most one, and its own settings sit on top — so a
 * card style can give every card its border and background while one card still
 * picks a different color.
 *
 * Changing a saved style changes every block using it, in every layout, which is
 * the point: one place to restyle a whole set of notes.
 */
export interface SavedStyle {
	/** Stable, so renaming a style leaves the blocks using it alone. */
	id: string;
	name: string;
	style: BlockStyle;
}

/**
 * A block's look: its saved style's settings, with its own on top. Settings left
 * empty on the block do not hide the style's — only a value does.
 */
export function resolveStyle(
	block: Block,
	find: (id: string) => SavedStyle | undefined
): BlockStyle | undefined {
	const saved = block.savedStyle ? find(block.savedStyle) : undefined;
	if (!saved) return block.style;
	const merged: BlockStyle = { ...saved.style };
	for (const [key, value] of Object.entries(block.style ?? {})) {
		if (value !== undefined) (merged as Record<string, unknown>)[key] = value;
	}
	return merged;
}

/** A readable id for a new style, unique among `existing`: "Sidebar card" → "sidebar-card". */
export function styleIdFor(name: string, existing: SavedStyle[]): string {
	const base =
		name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "style";
	const taken = new Set(existing.map((s) => s.id));
	let id = base;
	for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
	return id;
}

/** Calls `visit` on every block of every layout. */
function eachBlock(templates: LayoutTemplate[], visit: (block: Block, template: LayoutTemplate) => void): void {
	const walk = (block: Block, template: LayoutTemplate): void => {
		visit(block, template);
		for (const child of block.children ?? []) walk(child, template);
	};
	for (const template of templates) walk(template.root, template);
}

/** How many blocks use a style, and in which layouts — for the settings list. */
export function usesOf(
	templates: LayoutTemplate[],
	id: string
): { blocks: number; layouts: string[] } {
	let blocks = 0;
	const layouts = new Set<string>();
	eachBlock(templates, (block, template) => {
		if (block.savedStyle !== id) return;
		blocks++;
		layouts.add(template.name);
	});
	return { blocks, layouts: Array.from(layouts) };
}

/**
 * Unlinks every block from a style, copying the style's settings into each so that
 * nothing changes how it looks. What deleting a style does: removing the look out
 * from under a dozen notes is not what anyone means by tidying up a list.
 *
 * Returns the ids of the layouts that changed.
 */
export function bakeStyleInto(templates: LayoutTemplate[], saved: SavedStyle): string[] {
	const changed = new Set<string>();
	eachBlock(templates, (block, template) => {
		if (block.savedStyle !== saved.id) return;
		block.style = resolveStyle(block, () => saved);
		delete block.savedStyle;
		changed.add(template.id);
	});
	return Array.from(changed);
}

/** The saved styles these layouts use, for carrying them in an export. */
export function stylesUsedBy(templates: LayoutTemplate[], all: SavedStyle[]): SavedStyle[] {
	const used = new Set<string>();
	eachBlock(templates, (block) => {
		if (block.savedStyle) used.add(block.savedStyle);
	});
	return all.filter((style) => used.has(style.id));
}

/**
 * What importing some saved styles would do. One identical to a style already here
 * (the same id, or the same name, with the same settings) is skipped, and layouts
 * arriving with it are pointed at yours. One whose id is taken by a different style is
 * added under a new id rather than replacing the one here, which other layouts in this
 * vault may be using; `renamed` says which, so the incoming layouts can be pointed at
 * the right one. A name already used comes in as "Name (imported)".
 */
export function planStyleImport(
	existing: SavedStyle[],
	incoming: SavedStyle[]
): { add: SavedStyle[]; renamed: Map<string, string> } {
	const byId = new Map(existing.map((s) => [s.id, s]));
	// Incoming ids count as taken too, so a renamed style can't land on one of them.
	const pool = [...existing, ...incoming];
	const names = new Set(existing.map((s) => s.name.toLowerCase()));
	const add: SavedStyle[] = [];
	const renamed = new Map<string, string>();
	const same = (a: SavedStyle, b: SavedStyle): boolean => JSON.stringify(a.style) === JSON.stringify(b.style);

	for (const style of incoming) {
		const current = byId.get(style.id);
		if (current && same(current, style)) continue;
		const twin = existing.find((s) => s.name.toLowerCase() === style.name.toLowerCase() && same(s, style));
		if (twin) {
			renamed.set(style.id, twin.id);
			continue;
		}
		const copy = clone(style);
		if (current) {
			copy.id = styleIdFor(`${style.id}-imported`, pool);
			renamed.set(style.id, copy.id);
		}
		copy.name = importedName(style.name, (name) => names.has(name.toLowerCase()));
		names.add(copy.name.toLowerCase());
		add.push(copy);
		pool.push(copy);
	}
	return { add, renamed };
}

/**
 * The saved styles in an export of them, read loosely (a style needs a name and its
 * settings), and what adding them would do: see planStyleImport. `skipped` counts
 * those you have already.
 */
export function importStyles(existing: SavedStyle[], list: unknown): { add: SavedStyle[]; skipped: number } {
	const incoming: SavedStyle[] = [];
	for (const item of Array.isArray(list) ? (list as unknown[]) : []) {
		if (!item || typeof item !== "object") continue;
		const { id, name, style } = item as Partial<SavedStyle>;
		if (typeof name !== "string" || !name.trim() || !style || typeof style !== "object" || Array.isArray(style)) continue;
		const cleanId = typeof id === "string" && id ? id : styleIdFor(name, [...existing, ...incoming]);
		incoming.push({ id: cleanId, name: name.trim(), style });
	}
	const { add } = planStyleImport(existing, incoming);
	return { add, skipped: incoming.length - add.length };
}

/** Points blocks at the ids their styles were stored under. */
export function remapStyles(templates: LayoutTemplate[], renamed: Map<string, string>): void {
	if (renamed.size === 0) return;
	eachBlock(templates, (block) => {
		if (block.savedStyle && renamed.has(block.savedStyle)) {
			block.savedStyle = renamed.get(block.savedStyle);
		}
	});
}

function clone(style: SavedStyle): SavedStyle {
	return JSON.parse(JSON.stringify(style)) as SavedStyle;
}
