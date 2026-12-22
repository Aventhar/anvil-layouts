/**
 * Layout export and import.
 *
 * A bundle carries a layout together with every layout it nests, so it arrives in
 * another vault complete rather than referring to something that is not there.
 */

import { Block, BlockStyle, LayoutTemplate, MAX_TEMPLATE_DEPTH } from "./types";
import { Embedding, FONT_KEYS, FontStyle, familiesIn } from "./font-names";
import { SavedStyle } from "./saved-styles";
import { movedPath } from "./kit/paths";
import { stripEmbedSyntax } from "./renderer";

/**
 * A font file carried inside an export made before 2.0. Exports no longer carry
 * fonts, which belong to Anvil-Tools; an import hands any it finds over to it.
 */
export interface BundledFont {
	family: string;
	weight: string;
	style: FontStyle;
	/** The file's own name, so it lands in the other vault under a familiar one. */
	file: string;
	embedding: Embedding;
	/** The file's bytes, base64. */
	data: string;
}

/**
 * A picture carried inside an export, so the layouts using it arrive with it. One
 * entry per file, however many places name it.
 */
export interface BundledImage {
	/** The file's own name, so it lands in the other vault under a familiar one. */
	file: string;
	/**
	 * Every reference to this file, exactly as the layouts and styles write it —
	 * "cover.png", "Art/cover.png", "![[cover.png]]" — so each can be pointed at
	 * wherever the picture is stored on import.
	 */
	refs: string[];
	/** The file's bytes, base64. */
	data: string;
}

export interface TemplateBundle {
	formatVersion: number;
	/** The layout the bundle was built for. Empty when it is an export-everything. */
	primary: string;
	templates: Record<string, LayoutTemplate>;
	/** Since format 2, until Anvil-Layouts 2.0, which no longer writes them. */
	fonts?: BundledFont[];
	/** Since format 3: the saved styles these layouts' blocks use. */
	styles?: SavedStyle[];
	/** Since format 4: the pictures the layouts and those styles name. */
	images?: BundledImage[];
}

/**
 * 1: layouts only. 2: layouts and the fonts they use (no longer written). 3: and the
 * saved styles. 4: and the pictures.
 *
 * Each bundle is written with the lowest number that holds what it carries, so a
 * vault on an older version of the plugin can still import whatever it could read —
 * that version refuses any number it does not know, rather than dropping styles.
 */
export const BUNDLE_FORMAT = 1;
export const BUNDLE_FORMAT_WITH_FONTS = 2;
export const BUNDLE_FORMAT_WITH_STYLES = 3;
export const BUNDLE_FORMAT_WITH_IMAGES = 4;

/** Layout ids a template refers to, from its blocks and its recorded dependencies. */
export function referencedIds(template: LayoutTemplate): Set<string> {
	const refs = new Set<string>(template.dependencies ?? []);
	const walk = (block: Block): void => {
		if (block.content?.templateId) refs.add(block.content.templateId);
		for (const child of block.children ?? []) walk(child);
	};
	walk(template.root);
	return refs;
}

/**
 * Every template a layout depends on, walked transitively. Exporting without this
 * produces a bundle that lands broken in the destination vault.
 */
export function collectDependencies(
	id: string,
	lookup: (id: string) => LayoutTemplate | undefined,
	into: Record<string, LayoutTemplate> = {},
	depth = 0
): Record<string, LayoutTemplate> {
	if (depth > MAX_TEMPLATE_DEPTH || into[id]) return into;

	const template = lookup(id);
	if (!template) return into;
	into[id] = template;

	for (const ref of referencedIds(template)) {
		collectDependencies(ref, lookup, into, depth + 1);
	}

	return into;
}

export function buildBundle(
	ids: string[],
	lookup: (id: string) => LayoutTemplate | undefined,
	primary = ""
): TemplateBundle {
	const templates: Record<string, LayoutTemplate> = {};
	for (const id of ids) collectDependencies(id, lookup, templates);
	return { formatVersion: BUNDLE_FORMAT, primary, templates };
}

export function parseBundle(json: string): TemplateBundle {
	let parsed: TemplateBundle;
	try {
		parsed = JSON.parse(json) as TemplateBundle;
	} catch {
		throw new Error("this file doesn't look like an Anvil-Layouts export: it isn't JSON, or it's damaged.");
	}

	if (!parsed || typeof parsed !== "object" || !parsed.templates) {
		throw new Error("this file doesn't look like an Anvil-Layouts export.");
	}
	if (
		parsed.formatVersion !== BUNDLE_FORMAT &&
		parsed.formatVersion !== BUNDLE_FORMAT_WITH_FONTS &&
		parsed.formatVersion !== BUNDLE_FORMAT_WITH_STYLES &&
		parsed.formatVersion !== BUNDLE_FORMAT_WITH_IMAGES
	) {
		throw new Error(
			`this export is in format ${String(parsed.formatVersion)}, which this version of Anvil-Layouts can't read. Update the plugin, then import it again.`
		);
	}

	// Everything is checked before anything is stored, so a damaged export fails
	// whole rather than leaving half of itself behind.
	const isRecord = (value: unknown): value is Record<string, unknown> =>
		typeof value === "object" && value !== null && !Array.isArray(value);
	const isString = (value: unknown): value is string => typeof value === "string";
	if (
		!isRecord(parsed.templates) ||
		!Object.values(parsed.templates as Record<string, unknown>).every(
			(t) => isRecord(t) && isString(t.id) && isString(t.name) && isRecord(t.root)
		)
	) {
		throw new Error("the layouts in this export aren't in a form this version can read.");
	}
	// A fallback font is written into CSS: anything but text is dropped.
	for (const template of Object.values(parsed.templates)) {
		if (template.fallbackFont !== undefined && typeof template.fallbackFont !== "string") delete template.fallbackFont;
	}
	if (
		parsed.fonts !== undefined &&
		(!Array.isArray(parsed.fonts) ||
			!parsed.fonts.every(
				(f: unknown) =>
					isRecord(f) && isString(f.family) && isString(f.weight) && isString(f.data) &&
					(f.file === undefined || isString(f.file))
			))
	) {
		throw new Error("the fonts in this export aren't in a form this version can read.");
	}
	if (
		parsed.styles !== undefined &&
		(!Array.isArray(parsed.styles) ||
			!parsed.styles.every((s: unknown) => isRecord(s) && isString(s.id) && isString(s.name) && isRecord(s.style)))
	) {
		throw new Error("the saved styles in this export aren't in a form this version can read.");
	}
	if (
		parsed.images !== undefined &&
		(!Array.isArray(parsed.images) ||
			!parsed.images.every(
				(image) =>
					image &&
					typeof image.data === "string" &&
					(image.file === undefined || typeof image.file === "string") &&
					Array.isArray(image.refs) &&
					image.refs.every((ref) => typeof ref === "string")
			))
	) {
		throw new Error("the pictures in this export aren't in a form this version can read.");
	}

	return parsed;
}

/**
 * The font families these layouts name, lower-cased: in their blocks, their own
 * styles, their fallback font, and the saved styles they use. An export lists them,
 * since the fonts themselves don't travel with it.
 */
export function familiesNamedBy(templates: LayoutTemplate[], styles: SavedStyle[] = []): Set<string> {
	const named = new Set<string>();
	const add = (css: string | undefined): void => {
		if (css) for (const name of familiesIn(css)) named.add(name);
	};
	const walk = (block: Block): void => {
		for (const key of FONT_KEYS) add(block.style?.[key]);
		for (const child of block.children ?? []) walk(child);
	};
	for (const style of styles) for (const key of FONT_KEYS) add(style.style[key]);
	for (const template of templates) {
		walk(template.root);
		add(template.fallbackFont);
		for (const value of Object.values(template.styles ?? {})) add(value);
	}
	return named;
}

/** Web addresses and inline pictures travel as they are; only vault files need carrying. */
const NOT_A_VAULT_FILE = /^(https?:|data:|app:|file:)/i;

/**
 * The places a layout names a picture of its own: an image block's picture, when
 * the layout supplies it, and any block's or saved style's background and frame.
 *
 * Pictures a note fills in — from a property, or typed into the note — belong to
 * the note, not the layout, and stay behind.
 */
function eachImageRef(
	templates: LayoutTemplate[],
	styles: SavedStyle[],
	visit: (get: () => string | undefined, set: (value: string) => void) => void
): void {
	const styleRefs = (style: BlockStyle | undefined): void => {
		if (!style) return;
		visit(() => style.backgroundImage, (value) => (style.backgroundImage = value));
		visit(() => style.borderImage, (value) => (style.borderImage = value));
	};
	const walk = (block: Block): void => {
		const content = block.content;
		if (block.type === "image" && content && (content.source === "literal" || content.fallback === "literal")) {
			visit(() => content.value, (value) => (content.value = value));
		}
		styleRefs(block.style);
		for (const child of block.children ?? []) walk(child);
	};
	for (const template of templates) walk(template.root);
	for (const saved of styles) styleRefs(saved.style);
}

/** Every vault picture these layouts and styles name, each reference once, as written. */
export function imageRefsIn(templates: LayoutTemplate[], styles: SavedStyle[] = []): string[] {
	const refs = new Set<string>();
	eachImageRef(templates, styles, (get) => {
		const value = get()?.trim();
		if (value && !NOT_A_VAULT_FILE.test(value)) refs.add(get() as string);
	});
	return Array.from(refs);
}

/**
 * After a file or folder in the vault is renamed: every picture reference naming it,
 * or a file inside it, by its path, names the new path. A reference by bare name finds
 * the file wherever it is, so it needs nothing. True if anything changed.
 */
export function followRenamedImages(
	templates: LayoutTemplate[],
	styles: SavedStyle[],
	oldPath: string,
	newPath: string
): boolean {
	let changed = false;
	eachImageRef(templates, styles, (get, set) => {
		const value = get();
		if (!value) return;
		const path = stripEmbedSyntax(value);
		const next = movedPath(path, oldPath, newPath);
		if (next === null) return;
		set(value.replace(path, next));
		changed = true;
	});
	return changed;
}

/** Points picture references at where the pictures were stored. Changes what it is given. */
export function remapImageRefs(
	templates: LayoutTemplate[],
	styles: SavedStyle[],
	moved: Map<string, string>
): void {
	if (moved.size === 0) return;
	eachImageRef(templates, styles, (get, set) => {
		const value = get();
		if (value !== undefined && moved.has(value)) set(moved.get(value) as string);
	});
}

export interface ImportPlan {
	/** Ready to store, with ids and internal references already settled. */
	add: LayoutTemplate[];
	/** Incoming ids that are already present, unchanged — nothing to do. */
	skipped: string[];
	/** original id -> the id it was stored under, where a collision forced a rename. */
	renamed: Map<string, string>;
}

/** Compares everything except the id, which the importer may have to change. */
function sameLayout(a: LayoutTemplate, b: LayoutTemplate): boolean {
	return JSON.stringify({ ...a, id: "" }) === JSON.stringify({ ...b, id: "" });
}

/**
 * Works out what importing a bundle would do, without doing it.
 *
 * An incoming layout identical to one already saved is skipped rather than renamed,
 * so re-importing your own backup is a no-op instead of doubling your layout list.
 * A layout whose id collides but whose content differs is kept under a new id, since
 * silently overwriting is the one outcome that could destroy work.
 */
export function planImport(
	existing: LayoutTemplate[],
	bundle: TemplateBundle
): ImportPlan {
	const byId = new Map(existing.map((t) => [t.id, t]));
	const renamed = new Map<string, string>();
	const skipped: string[] = [];
	const incoming = Object.entries(bundle.templates);
	// Incoming ids count as taken too: a bundle holding both "x" and "x-imported" must
	// not have its renamed "x" land on top of its own "x-imported".
	const taken = new Set([...byId.keys(), ...incoming.map(([id]) => id)]);

	for (const [id, template] of incoming) {
		const current = byId.get(id);
		if (current && sameLayout(current, template)) {
			skipped.push(id);
			continue;
		}
		if (!current) {
			taken.add(id);
			continue;
		}

		let candidate = `${id}-imported`;
		let n = 2;
		while (taken.has(candidate)) candidate = `${id}-imported-${n++}`;
		renamed.set(id, candidate);
		taken.add(candidate);
	}

	const remap = (id: string): string => renamed.get(id) ?? id;
	const add: LayoutTemplate[] = [];

	for (const [id, template] of incoming) {
		if (skipped.includes(id)) continue;

		const copy = JSON.parse(JSON.stringify(template)) as LayoutTemplate;
		copy.id = remap(id);
		if (copy.dependencies) copy.dependencies = copy.dependencies.map(remap);

		// Nested references have to follow the renames, or a bundle that renamed one
		// layout would leave the layouts nesting it pointing at nothing.
		const rewrite = (block: Block): void => {
			if (block.content?.templateId) {
				block.content.templateId = remap(block.content.templateId);
			}
			for (const child of block.children ?? []) rewrite(child);
		};
		rewrite(copy.root);

		add.push(copy);
	}

	return { add, skipped, renamed };
}
