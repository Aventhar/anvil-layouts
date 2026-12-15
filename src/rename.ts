/**
 * Propagating a block rename into the notes that reference it.
 *
 * Notes are rewritten by line, not by parse-and-restringify: round-tripping the
 * YAML through parseYaml/stringifyYaml would reflow block scalars and drop
 * comments, which is a heavy price for changing one key. Only the key token
 * itself is touched; everything else on the line survives byte for byte.
 */

import { App, TFile } from "obsidian";
import { processNote } from "./kit";
import { FENCE_HINT, Fence, findFences, layoutIdOf } from "./fences";
import { readItems } from "./reorder";
import { Block, LayoutTemplate } from "./types";

export interface RenameHit {
	file: TFile;
	/** How many block keys in this note would change. */
	count: number;
}

/** An entry key: bare, "double quoted", or 'single quoted'. */
const ENTRY_KEY = /^(\s*)("[^"]+"|'[^']+'|[^\s:#][^:]*?)\s*:(?=\s|$)/;

export interface RenameResult {
	text: string;
	/** Keys renamed. */
	count: number;
	/**
	 * Renames not made because the note already had an entry under the new name:
	 * making them would leave the same key twice, which YAML refuses to read.
	 */
	conflicts: number;
}

/**
 * Renames keys in every `anvil-layouts` fence in `content` that is bound to
 * `layoutId`. Returns the new text and how many keys changed.
 */
export function rewriteBlockKeys(
	content: string,
	layoutId: string,
	renames: Map<string, string>
): RenameResult {
	return rewriteBlockKeysFor(content, new Map([[layoutId, renames]]));
}

/**
 * Renames keys in fences of several layouts, each with its own renames. A block
 * renamed in a nested layout is read by name from the notes of every layout that
 * nests it, so those notes need the rename too.
 */
export function rewriteBlockKeysFor(
	content: string,
	targets: Map<string, Map<string, string>>
): RenameResult {
	const lines = content.split("\n");
	let count = 0;
	let conflicts = 0;

	// Back to front: a one-line list put on lines of its own adds lines.
	for (const fence of findFences(lines).reverse()) {
		const id = layoutIdOf(lines, fence);
		const renames = id ? targets.get(id) : undefined;
		if (!renames || renames.size === 0) continue;
		const result = rewriteFence(lines, fence, renames);
		count += result.count;
		conflicts += result.conflicts;
	}

	return { text: lines.join("\n"), count, conflicts };
}

/** Renames the key on one entry line, keeping everything after it byte for byte. */
function renamedLine(line: string, to: string): string {
	const entry = ENTRY_KEY.exec(line);
	if (!entry) return line;
	const key = /^[A-Za-z0-9_][\w-]*$/.test(to) ? to : JSON.stringify(to);
	return entry[1] + key + line.slice(entry[1].length + entry[2].length);
}

/** Rewrites the `blocks:` keys of one fence, in place. */
function rewriteFence(
	lines: string[],
	fence: Fence,
	renames: Map<string, string>
): { count: number; conflicts: number } {
	const found = readItems(lines, fence);
	// No list, or one written in a form this can't edit by line: nothing to rename.
	if (!found || found.unreadable) return { count: 0, conflicts: 0 };

	const keys = new Set(found.items.map((item) => item.key));
	let count = 0;
	let conflicts = 0;

	const renamed = found.items.map((item) => {
		const to = renames.get(item.key);
		if (to === undefined) return item.lines;
		// Taken, and not by a key that is itself moving away (a swap is fine).
		if (keys.has(to) && !renames.has(to)) {
			conflicts++;
			return item.lines;
		}
		count++;
		return [renamedLine(item.lines[0], to), ...item.lines.slice(1)];
	});

	if (count === 0) return { count, conflicts };

	const inline = found.header !== lines[found.at - 1];
	if (inline) {
		// Written on the blocks: line itself: now one entry a line, renamed.
		lines[found.at - 1] = found.header;
		lines.splice(found.at, 0, ...renamed.flat());
	} else {
		lines.splice(found.itemsAt, found.end - found.itemsAt, ...renamed.flat());
	}
	return { count, conflicts };
}

/** Every note whose fences would change. Reads from cache — nothing is written. */
export async function findAffectedNotes(
	app: App,
	layoutId: string,
	renames: Map<string, string>
): Promise<RenameHit[]> {
	if (renames.size === 0) return [];
	const hits: RenameHit[] = [];

	for (const file of app.vault.getMarkdownFiles()) {
		const content = await app.vault.cachedRead(file);
		if (!FENCE_HINT.test(content)) continue;
		const { count } = rewriteBlockKeys(content, layoutId, renames);
		if (count > 0) hits.push({ file, count });
	}

	return hits;
}

/**
 * Applies the renames. Each note is re-read inside process() rather than reusing
 * what the scan saw, so an edit made while the dialog was open is not clobbered.
 */
export async function applyRenames(
	app: App,
	hits: RenameHit[],
	layoutId: string,
	renames: Map<string, string>
): Promise<{ notes: number; keys: number }> {
	let notes = 0;
	let keys = 0;

	for (const hit of hits) {
		let changed = 0;
		await processNote(app, hit.file, (data) => {
			const result = rewriteBlockKeys(data, layoutId, renames);
			changed = result.count;
			return result.text;
		});
		if (changed > 0) {
			notes++;
			keys += changed;
		}
	}

	return { notes, keys };
}

/**
 * Which notes a save's block renames reach: the layout's own, and those of every
 * layout nesting it, at any depth, since a nested block reads the outer note's
 * blocks: list by name. A layout with a block of its own under either name keeps
 * that name: renaming it there would take the text from its own block.
 */
export function renameTargets(
	template: LayoutTemplate,
	renames: Map<string, string>,
	all: LayoutTemplate[]
): Map<string, Map<string, string>> {
	const targets = new Map([[template.id, renames]]);
	if (renames.size === 0) return targets;

	const walk = (block: Block, visit: (block: Block) => void): void => {
		visit(block);
		for (const child of block.children ?? []) walk(child, visit);
	};
	const nests = (outer: LayoutTemplate, ids: Set<string>): boolean => {
		let found = false;
		walk(outer.root, (block) => {
			const ref = block.content?.templateId;
			if (block.type === "templateRef" && ref && ids.has(ref)) found = true;
		});
		return found;
	};

	const reached = new Set([template.id]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const outer of all) {
			if (reached.has(outer.id) || !nests(outer, reached)) continue;
			reached.add(outer.id);
			grew = true;

			const own = new Set<string>();
			walk(outer.root, (block) => own.add(block.id));
			const fit = new Map(
				Array.from(renames).filter(([from, to]) => !own.has(from) && !own.has(to))
			);
			if (fit.size > 0) targets.set(outer.id, fit);
		}
	}
	return targets;
}
