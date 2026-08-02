/**
 * Layout export and import.
 *
 * A bundle carries a layout together with every layout it nests, so it arrives in
 * another vault complete rather than referring to something that is not there.
 */

import { Block, LayoutTemplate, MAX_TEMPLATE_DEPTH } from "./types";

export interface TemplateBundle {
	formatVersion: number;
	/** The layout the bundle was built for. Empty when it is an export-everything. */
	primary: string;
	templates: Record<string, LayoutTemplate>;
}

export const BUNDLE_FORMAT = 1;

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
	const parsed = JSON.parse(json) as TemplateBundle;

	if (!parsed || typeof parsed !== "object" || !parsed.templates) {
		throw new Error("That does not look like a Layout Forge export.");
	}
	if (parsed.formatVersion !== BUNDLE_FORMAT) {
		throw new Error(
			`Bundle format v${parsed.formatVersion} is not supported by this version.`
		);
	}

	return parsed;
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
	const taken = new Set(byId.keys());
	const renamed = new Map<string, string>();
	const skipped: string[] = [];
	const incoming = Object.entries(bundle.templates);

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
