/**
 * Keeping a note's `blocks:` list in step with the layout.
 *
 * The list holds the free text a note supplies, which leaves a property-bound block
 * invisible: nothing in the fence says the layout is reading `title:` from
 * frontmatter. Those blocks are written in as comment lines instead, in the order
 * they render, so the list names every block that takes content from this note.
 *
 * All of it is cosmetic — the renderer looks each block up by name, and YAML ignores
 * comments — so it is offered, never required.
 */

import { Fence, findFences, indentOf, layoutIdOf, unquote } from "./fences";
import { parseYaml } from "obsidian";
import { noteBlocks } from "./renderer";
import { Block, LayoutTemplate } from "./types";
import { entryLines } from "./yaml-text";

const ENTRY_KEY = /^(\s*)("[^"]+"|'[^']+'|[^\s:#][^:]*?)\s*:(?=\s|$)/;
export const BLOCKS_LINE = /^(\s*)blocks\s*:\s*(\S.*)?$/;
export const LAYOUT_LINE = /^\s*layout\s*:/;
/**
 * A placeholder this file wrote: the block's own key, no value, and a comment saying
 * where the content comes from.
 *
 * The empty value is what makes it a placeholder rather than content — type anything
 * after the colon and it stops matching, so the line becomes yours and is preserved.
 */
const ANNOTATION = /^([^\s:#][^:]*?)\s*:\s*#\s*Property\s*>/i;

/** One line of the list: either free text the note supplies, or a bound block. */
export interface BlockListItem {
	id: string;
	/** Set when the block reads from a property, so it is written as a comment. */
	property?: string;
}

/**
 * Blocks that can take content from this note, in the order they render.
 *
 * Section- and embed-bound blocks are included: they fall back to free text, and a
 * folded section lives in the list as an ordinary entry, so leaving them out would
 * sort that text to the bottom as though the layout had never heard of it.
 */
export function blockListPlan(template: LayoutTemplate): BlockListItem[] {
	const items: BlockListItem[] = [];

	const walk = (block: Block): void => {
		const source = block.content?.source;
		const property = block.content?.property;
		if (source === "property" && property) items.push({ id: block.id, property });
		else if (source === "literal" || source === "section" || source === "embed") {
			items.push({ id: block.id });
		}
		for (const child of block.children ?? []) walk(child);
	};

	walk(template.root);
	return items;
}

function annotationLine(item: BlockListItem): string {
	return `${item.id}: # Property > ${item.property}`;
}

/** Block names in the order the layout renders them. */
export function blockOrder(template: LayoutTemplate): string[] {
	const order: string[] = [];
	const walk = (block: Block): void => {
		order.push(block.id);
		for (const child of block.children ?? []) walk(child);
	};
	walk(template.root);
	return order;
}

export interface Item {
	key: string;
	/** True for a line this file wrote, which may be replaced or dropped. */
	annotation: boolean;
	/** The line and everything belonging to it, including any block scalar. */
	lines: string[];
}

export interface ItemList {
	/** First line after `blocks:`, and one past the list's last line. */
	at: number;
	end: number;
	/**
	 * Where the entries start. Lines between `blocks:` and the first entry, such as a
	 * comment, belong to no entry; rewriting from here leaves them where they are.
	 */
	itemsAt: number;
	/** The indent entries are written at. */
	indent: string;
	items: Item[];
	/**
	 * What the `blocks:` line itself should say once the list is written back. A
	 * mapping written on that line (`blocks: {title: X}`) is read into items, so the
	 * line becomes plain `blocks:` with the entries below it.
	 */
	header: string;
	/**
	 * Set when the line holds something that can't be read as entries: a list, a
	 * broken mapping. Nothing should be written then, or the note's text would go.
	 */
	unreadable?: boolean;
}

/**
 * What follows `blocks:` on its own line: a comment to keep, and the YAML before it.
 * A `#` counts as a comment only after a space and outside quotes and braces' text,
 * which is near enough: anything this misjudges fails to parse and is left alone.
 */
function splitInline(rest: string): { value: string; comment: string } {
	if (rest.startsWith("#")) return { value: "", comment: rest };
	const match = /^(\{\s*\})\s+(#.*)$/.exec(rest);
	if (match) return { value: match[1], comment: match[2] };
	return { value: rest, comment: "" };
}

/** Splits a `blocks:` mapping into whole items, keeping each one's text intact. */
export function readItems(lines: string[], fence: Fence): ItemList | null {
	let blocksAt = -1;
	for (let i = fence.start; i < fence.end; i++) {
		if (indentOf(lines[i]) === fence.indent && BLOCKS_LINE.test(lines[i])) {
			blocksAt = i;
			break;
		}
	}
	if (blocksAt === -1) return null;

	const pad = " ".repeat(fence.indent);
	const { value, comment } = splitInline(BLOCKS_LINE.exec(lines[blocksAt])?.[2] ?? "");
	if (value !== "") {
		const header = comment ? `${pad}blocks: ${comment}` : `${pad}blocks:`;
		const indent = `${pad}  `;
		let parsed: unknown;
		try {
			parsed = (parseYaml(`blocks: ${value}`) as { blocks?: unknown } | null)?.blocks;
		} catch {
			parsed = undefined;
		}
		const at = blocksAt + 1;
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
			return { at, end: at, itemsAt: at, indent, items: [], header: lines[blocksAt], unreadable: true };
		}
		const items = Object.entries(noteBlocks(parsed) ?? {}).map(([key, text]) => ({
			key,
			annotation: false,
			lines: entryLines(key, text, indent),
		}));
		return { at, end: at, itemsAt: at, indent, items, header };
	}

	const parentIndent = indentOf(lines[blocksAt]);
	const items: Item[] = [];
	let entryIndent = -1;
	let end = fence.end;
	let itemsAt = -1;

	for (let i = blocksAt + 1; i < fence.end; i++) {
		const line = lines[i];
		if (line.trim() === "") {
			// A blank line belongs to the item above it, not to the next one.
			if (items.length > 0) items[items.length - 1].lines.push(line);
			continue;
		}

		const indent = indentOf(line);
		if (indent <= parentIndent) {
			end = i;
			break;
		}
		if (entryIndent === -1) entryIndent = indent;

		if (indent === entryIndent) {
			// Checked before the general case: a placeholder is a key like any other,
			// and only the empty value plus the comment tells them apart.
			const annotated = ANNOTATION.exec(line.trim());
			if (annotated) {
				if (itemsAt === -1) itemsAt = i;
				items.push({ key: unquote(annotated[1].trim()), annotation: true, lines: [line] });
				continue;
			}
			const entry = ENTRY_KEY.exec(line);
			if (entry) {
				if (itemsAt === -1) itemsAt = i;
				items.push({ key: unquote(entry[2]), annotation: false, lines: [line] });
				continue;
			}
		}

		if (items.length > 0) items[items.length - 1].lines.push(line);
	}

	const indent = " ".repeat(entryIndent === -1 ? parentIndent + 2 : entryIndent);
	return {
		at: blocksAt + 1,
		end,
		itemsAt: itemsAt === -1 ? end : itemsAt,
		indent,
		items,
		header: lines[blocksAt],
	};
}

/** Trailing blanks would drift into the middle once items move. */
function trimTrailingBlanks(item: Item): string[] {
	const lines = [...item.lines];
	while (lines.length > 1 && lines[lines.length - 1].trim() === "") lines.pop();
	return lines;
}

/**
 * Rewrites a note's `blocks:` list to match the layout.
 *
 * Free text the note supplies is never touched, only moved: entries keep their exact
 * lines, including block scalars. Property-bound blocks become comment lines, and any
 * this file wrote previously are replaced or dropped as the layout changes.
 *
 * Names the layout does not know are kept, in their existing relative order, after
 * the ones it does — losing someone's text to tidy an ordering would be a bad trade.
 */
export function syncBlockList(
	content: string,
	layoutId: string,
	plan: BlockListItem[]
): { text: string; count: number } {
	const lines = content.split("\n");
	let count = 0;

	// Back to front: rewriting can change how many lines a fence occupies.
	for (const fence of findFences(lines).reverse()) {
		if (layoutIdOf(lines, fence) !== layoutId) continue;

		const annotations = plan.filter((item) => item.property);
		const found = readItems(lines, fence);
		// Written by hand in a form this can't edit line by line: leave it alone.
		if (found?.unreadable) continue;

		// No mapping yet: one is only worth adding if there is something to say.
		if (!found) {
			if (annotations.length === 0) continue;

			const pad = " ".repeat(fence.indent);
			let at = fence.start;
			for (let i = fence.start; i < fence.end; i++) {
				if (indentOf(lines[i]) === fence.indent && LAYOUT_LINE.test(lines[i])) {
					at = i + 1;
					break;
				}
			}
			lines.splice(
				at,
				0,
				`${pad}blocks:`,
				...annotations.map((item) => `${pad}  ${annotationLine(item)}`)
			);
			count++;
			continue;
		}

		const byKey = new Map(found.items.map((item) => [item.key, item]));
		const placed = new Set<string>();
		const rebuilt: Item[] = [];

		for (const item of plan) {
			const existing = byKey.get(item.id);

			// Text the note supplies always wins over the annotation. A property-bound
			// block can be overridden per note, and replacing that text with a comment
			// saying where it usually comes from would throw the note's own words away.
			if (existing && !existing.annotation) {
				placed.add(item.id);
				rebuilt.push(existing);
				continue;
			}

			if (item.property) {
				placed.add(item.id);
				rebuilt.push({
					key: item.id,
					annotation: true,
					lines: [found.indent + annotationLine(item)],
				});
			}
		}

		// Anything the layout no longer knows, minus stale annotations this file wrote.
		for (const item of found.items) {
			if (placed.has(item.key) || item.annotation) continue;
			rebuilt.push(item);
		}

		const before = found.items.map((item) => item.lines.join("\n")).join("\n");
		const after = rebuilt
			.map((item, index) =>
				(index === rebuilt.length - 1 ? item.lines : trimTrailingBlanks(item)).join("\n")
			)
			.join("\n");
		if (before === after) continue;

		const flat = rebuilt.flatMap((item, index) =>
			index === rebuilt.length - 1 ? item.lines : trimTrailingBlanks(item)
		);
		// A mapping written on the blocks: line itself gives way to one entry a line.
		lines[found.at - 1] = found.header;
		lines.splice(found.itemsAt, found.end - found.itemsAt, ...flat);
		count++;
	}

	return { text: lines.join("\n"), count };
}
