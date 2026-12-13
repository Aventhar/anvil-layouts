/**
 * "Fill in": the text a note supplies for its layout, read and written without the
 * person having to touch YAML.
 *
 * A note's own text lives in its layout block, under `blocks:`, one entry per block
 * name. Writing it changes only the entries asked about — every other line of the
 * block, including text this form does not show and the property comments, is kept
 * exactly as it was.
 */

import { Fence, findFences, indentOf, layoutIdOf } from "./fences";
import { BLOCKS_LINE, Item, LAYOUT_LINE, readItems } from "./reorder";
import { Block, LayoutTemplate, MAX_TEMPLATE_DEPTH } from "./types";

/** A block whose text a note can supply. */
export interface FillableBlock {
	block: Block;
	/**
	 * Set when the block normally reads from the note — a property, a section, an
	 * embed — and the note's own text is only used when that comes up empty.
	 */
	fallbackFor?: string;
	/** The nested layout it belongs to, when it is not the note's layout itself. */
	nestedIn?: string;
}

/**
 * The blocks a note can type text into, in the order they render — nested layouts
 * included, since their blocks read from the same list by name.
 */
export function fillableBlocks(
	template: LayoutTemplate,
	lookup: (id: string) => LayoutTemplate | undefined
): FillableBlock[] {
	const found: FillableBlock[] = [];
	const seen = new Set<string>();

	const walk = (block: Block, nestedIn: string | undefined, path: Set<string>, depth: number): void => {
		const content = block.content;
		if (block.type === "templateRef") {
			const id = content?.templateId;
			const nested = id ? lookup(id) : undefined;
			if (nested && id && !path.has(id) && depth < MAX_TEMPLATE_DEPTH) {
				walk(nested.root, nested.name, new Set([...path, id]), depth + 1);
			}
			return;
		}
		if (content && !seen.has(block.id)) {
			if (content.source === "literal") {
				seen.add(block.id);
				found.push({ block, nestedIn });
			} else if (content.fallback === "literal") {
				seen.add(block.id);
				const from =
					content.source === "property"
						? `the “${content.property ?? ""}” property`
						: content.source === "section"
						? `the “${content.heading ?? ""}” section`
						: "the embedded note";
				found.push({ block, nestedIn, fallbackFor: from });
			}
		}
		for (const child of block.children ?? []) walk(child, nestedIn, path, depth);
	};

	walk(template.root, undefined, new Set([template.id]), 0);
	return found;
}

/**
 * The layout block in a note for this layout: the one opening on `openLine` when
 * that is known (the rendered block reports it), otherwise the first.
 */
export function findLayoutFence(lines: string[], layoutId: string, openLine?: number): Fence | null {
	const fences = findFences(lines).filter((f) => layoutIdOf(lines, f) === layoutId);
	if (openLine !== undefined) {
		const exact = fences.find((f) => f.start === openLine + 1);
		if (exact) return exact;
	}
	return fences[0] ?? null;
}

/** The YAML inside a fence, without the indent of a fence nested in a list. */
export function fenceSource(lines: string[], fence: Fence): string {
	return lines
		.slice(fence.start, fence.end)
		.map((line) => line.slice(Math.min(fence.indent, indentOf(line))))
		.join("\n");
}

/** YAML would read these as something other than the plain text typed. */
const NEEDS_QUOTES = /^[\s\-?:,[\]{}#&*!|>'"%@`]|: |\s#|\s$|^(?:true|false|yes|no|on|off|null|~|[-+]?[\d._]+(?:e[-+]?\d+)?)$/i;

/** One entry of the `blocks:` list, as lines at the given indent. */
export function entryLines(id: string, text: string, indent: string): string[] {
	const key = /^[A-Za-z0-9_][\w-]*$/.test(id) ? id : JSON.stringify(id);
	if (!text.includes("\n")) {
		return [`${indent}${key}: ${NEEDS_QUOTES.test(text) ? JSON.stringify(text) : text}`];
	}
	// A literal block keeps every line as typed. When the first line starts with a
	// space, YAML has to be told the indent, or it would take that space as the indent.
	const indicator = /^[ \t]/.test(text) ? "|2" : "|";
	const body = text.replace(/\n+$/, "").split("\n");
	return [`${indent}${key}: ${indicator}`, ...body.map((line) => (line ? `${indent}  ${line}` : ""))];
}

/**
 * Sets the note's text for some blocks of one layout block. `undefined` removes a
 * block's entry, so the layout's own text shows again. Other entries are untouched;
 * a new one goes where the layout's order puts it among those already there.
 */
export function setBlockTexts(
	content: string,
	layoutId: string,
	values: Record<string, string | undefined>,
	order: string[],
	openLine?: number
): { text: string; changed: boolean } {
	const lines = content.split("\n");
	const fence = findLayoutFence(lines, layoutId, openLine);
	if (!fence) return { text: content, changed: false };
	const pad = " ".repeat(fence.indent);

	let found = readItems(lines, fence);
	if (!found) {
		// No list yet: one goes in after the layout line.
		let at = fence.start;
		for (let i = fence.start; i < fence.end; i++) {
			if (indentOf(lines[i]) === fence.indent && LAYOUT_LINE.test(lines[i])) {
				at = i + 1;
				break;
			}
		}
		lines.splice(at, 0, `${pad}blocks:`);
		fence.end++;
		found = readItems(lines, fence);
		if (!found) return { text: content, changed: false };
	} else if (BLOCKS_LINE.exec(lines[found.at - 1])?.[2]) {
		// "blocks: {}" holds nothing, so the inline form gives way to a list.
		lines[found.at - 1] = `${pad}blocks:`;
	}

	const items: Item[] = [...found.items];
	const rank = (key: string): number => {
		const index = order.indexOf(key);
		return index === -1 ? Number.MAX_SAFE_INTEGER : index;
	};

	for (const [id, text] of Object.entries(values)) {
		const index = items.findIndex((item) => item.key === id);
		if (text === undefined || text.trim() === "") {
			// A property comment is not the note's text; leave it be.
			if (index !== -1 && !items[index].annotation) items.splice(index, 1);
			continue;
		}
		const item: Item = { key: id, annotation: false, lines: entryLines(id, text, found.indent) };
		if (index !== -1) {
			// Keep a blank line that separated this entry from the next.
			const trailing = items[index].lines.slice().reverse().findIndex((l) => l.trim() !== "");
			for (let i = 0; i < trailing; i++) item.lines.push("");
			items[index] = item;
			continue;
		}
		const before = items.findIndex((other) => rank(other.key) > rank(id));
		items.splice(before === -1 ? items.length : before, 0, item);
	}

	const rebuilt = items.flatMap((item) => item.lines);
	const original = lines.slice(found.at, found.end);
	if (rebuilt.join("\n") === original.join("\n")) return { text: content, changed: false };
	lines.splice(found.at, found.end - found.at, ...rebuilt);
	return { text: lines.join("\n"), changed: true };
}
