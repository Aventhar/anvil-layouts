/**
 * Folding a note's section sources into its layout fence.
 *
 * A section-bound block reads a heading from the note body, which leaves the same
 * words twice: once in the layout, once as the source below it. This moves the
 * source into the fence's `blocks:` list as free text and deletes the heading, so
 * the note holds one copy.
 *
 * Free text renders through the same call as a section, so markdown and other
 * plugins' code blocks keep working — which is why the fence is widened when the
 * moved content contains a fence of its own.
 */

import { Fence, codeLines, findFences, indentOf, layoutIdOf } from "./fences";
import { blockListPlan, readItems, syncBlockList } from "./reorder";
import { Block, LayoutTemplate } from "./types";

export interface FoldOutcome {
	/** Layout the block belongs to, so a caller can offer to change it. */
	layout: string;
	block: string;
	heading: string;
	reason: string;
}

/** The one skip a caller can offer to fix, so it is matched rather than retyped. */
export const NEEDS_TEXT_FALLBACK =
	'set its "If empty, fall back to" to free text first';

export interface FoldResult {
	text: string;
	folded: FoldOutcome[];
	skipped: FoldOutcome[];
}

interface SectionBlock {
	id: string;
	heading: string;
	/** Free text only shows when the binding falls back to it. */
	fallsBackToText: boolean;
}

const HEADING = /^(#{1,6})\s+(.+?)\s*$/;
const BLOCKS_KEY = /^(\s*)blocks\s*:\s*(\S.*)?$/;
const LAYOUT_KEY = /^(\s*)layout\s*:/;
const ENTRY_KEY = /^(\s*)("[^"]+"|'[^']+'|[^\s:#][^:]*?)\s*:/;

/** Section-bound blocks of one template. Nested layouts own their own blocks. */
function sectionBlocks(template: LayoutTemplate): SectionBlock[] {
	const found: SectionBlock[] = [];

	const walk = (block: Block): void => {
		const content = block.content;
		if (content?.source === "section" && content.heading) {
			found.push({
				id: block.id,
				heading: content.heading.trim(),
				fallsBackToText: content.fallback === "literal",
			});
		}
		for (const child of block.children ?? []) walk(child);
	};

	walk(template.root);
	return found;
}

interface HeadingRef {
	line: number;
	level: number;
	text: string;
}

function parseHeadings(lines: string[], fences: Fence[]): HeadingRef[] {
	const inFence = (line: number): boolean =>
		fences.some((fence) => line >= fence.start - 1 && line <= fence.end);
	// A "# comment" in a code block or the frontmatter is not a heading: taking it for
	// one would cut the code block in half and carry the rest into the layout.
	const code = codeLines(lines);

	const headings: HeadingRef[] = [];
	lines.forEach((line, index) => {
		if (inFence(index) || code[index]) return;
		const match = HEADING.exec(line);
		if (match) headings.push({ line: index, level: match[1].length, text: match[2] });
	});
	return headings;
}

/** The heading line through to just before the next heading of equal or higher level. */
function sectionRange(headings: HeadingRef[], index: number, lastLine: number): [number, number] {
	const heading = headings[index];
	for (let i = index + 1; i < headings.length; i++) {
		if (headings[i].level <= heading.level) return [heading.line, headings[i].line - 1];
	}
	return [heading.line, lastLine];
}

function longestFenceRun(text: string): number {
	let longest = 0;
	for (const match of text.matchAll(/`{3,}/g)) longest = Math.max(longest, match[0].length);
	return longest;
}

/** A rule on its own line: --- , *** or ___ . */
const THEMATIC_BREAK = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;

/**
 * Trims blank edges, and a trailing horizontal rule.
 *
 * A section runs to the next heading, so a rule written to separate it from what
 * follows falls inside it — and folding would carry that separator into the block as
 * if it were content.
 */
function trimBlankEdges(lines: string[]): string[] {
	let start = 0;
	let end = lines.length;

	const blank = (line: string): boolean => line.trim() === "";
	while (start < end && blank(lines[start])) start++;
	while (end > start && blank(lines[end - 1])) end--;

	if (end > start && THEMATIC_BREAK.test(lines[end - 1])) {
		end--;
		while (end > start && blank(lines[end - 1])) end--;
	}

	return lines.slice(start, end);
}

export function foldSections(
	content: string,
	lookup: (id: string) => LayoutTemplate | undefined
): FoldResult {
	const lines = content.split("\n");
	// A list written on the blocks: line itself is first put one entry a line, so the
	// folded entries join it rather than replace it. Back to front, so line numbers
	// of the fences still to come stay put.
	for (const fence of findFences(lines).reverse()) {
		const found = readItems(lines, fence);
		if (!found || found.unreadable || found.header === lines[found.at - 1]) continue;
		lines[found.at - 1] = found.header;
		lines.splice(found.at, 0, ...found.items.flatMap((item) => item.lines));
	}
	const fences = findFences(lines);
	const headings = parseHeadings(lines, fences);

	const folded: FoldOutcome[] = [];
	const skipped: FoldOutcome[] = [];
	/** Lines to drop, and per-fence YAML to add. */
	const deletions: Array<[number, number]> = [];
	const additions = new Map<
		number,
		{ entries: Array<{ id: string; lines: string[] }>; longestRun: number }
	>();

	for (const fence of fences) {
		const id = layoutIdOf(lines, fence);
		const template = id ? lookup(id) : undefined;
		if (!template) continue;

		if (readItems(lines, fence)?.unreadable) {
			for (const block of sectionBlocks(template)) {
				skipped.push({
					layout: template.id,
					block: block.id,
					heading: block.heading,
					reason: "its blocks: line holds YAML this can't edit; put each entry on a line of its own",
				});
			}
			continue;
		}

		const existingKeys = new Set<string>();
		for (let i = fence.start; i < fence.end; i++) {
			const entry = ENTRY_KEY.exec(lines[i]);
			if (entry && indentOf(lines[i]) > fence.indent) existingKeys.add(entry[2]);
		}

		const entries: Array<{ id: string; lines: string[] }> = [];
		let longestRun = 0;

		for (const block of sectionBlocks(template)) {
			const outcome = { layout: template.id, block: block.id, heading: block.heading };
			const wanted = block.heading.toLowerCase();
			const index = headings.findIndex((h) => h.text.trim().toLowerCase() === wanted);

			if (index === -1) {
				skipped.push({ ...outcome, reason: "no matching heading in this note" });
				continue;
			}
			if (existingKeys.has(block.id)) {
				skipped.push({ ...outcome, reason: "the fence already sets this block" });
				continue;
			}
			if (!block.fallsBackToText) {
				// Its fallback is a fixed message or nothing, so free text would never show.
				skipped.push({ ...outcome, reason: NEEDS_TEXT_FALLBACK });
				continue;
			}

			const [start, end] = sectionRange(headings, index, lines.length - 1);
			const body = trimBlankEdges(lines.slice(start + 1, end + 1));

			if (body.length === 0) {
				skipped.push({ ...outcome, reason: "the section is empty" });
				continue;
			}
			if (fences.some((f) => f.start - 1 >= start && f.start - 1 <= end)) {
				// Moving a fence inside the fence is possible but the result is hard to
				// read and easy to break by hand afterwards.
				skipped.push({ ...outcome, reason: "the section contains a fenced block" });
				continue;
			}

			const indent = " ".repeat(fence.indent + 2);
			// An explicit indent, or a body whose first line is indented code would have
			// YAML take that deeper indent as the whole entry's.
			const lines_ = [`${indent}${block.id}: |2`];
			for (const line of body) lines_.push(line.trim() === "" ? "" : `${indent}  ${line}`);
			entries.push({ id: block.id, lines: lines_ });

			longestRun = Math.max(longestRun, longestFenceRun(body.join("\n")));
			deletions.push([start, end]);
			folded.push({ ...outcome, reason: "moved into the fence" });
		}

		if (entries.length > 0) additions.set(fence.start, { entries, longestRun });
	}

	if (folded.length === 0) return { text: content, folded, skipped };

	let text = rebuild(lines, fences, additions, deletions);

	// Folded entries land where the mapping starts, which is rarely where the layout
	// renders them. Sorting afterwards is simpler than threading placement through the
	// rebuild, and reuses the same ordering the editor offers on save.
	for (const id of new Set(folded.map((f) => f.layout))) {
		const template = lookup(id);
		if (template) text = syncBlockList(text, id, blockListPlan(template)).text;
	}

	return { text, folded, skipped };
}

function rebuild(
	lines: string[],
	fences: Fence[],
	additions: Map<number, { entries: Array<{ id: string; lines: string[] }>; longestRun: number }>,
	deletions: Array<[number, number]>
): string {
	const dropped = new Set<number>();
	for (const [start, end] of deletions) {
		for (let i = start; i <= end; i++) dropped.add(i);
	}

	const out: string[] = [];

	for (let i = 0; i < lines.length; i++) {
		const fence = fences.find((f) => f.start - 1 === i);
		if (fence) {
			const addition = additions.get(fence.start);
			out.push(...foldedFence(lines, fence, addition));
			i = Math.min(fence.end, lines.length - 1);
			continue;
		}
		if (!dropped.has(i)) out.push(lines[i]);
	}

	// Deleting a section can leave two blank lines where one belongs.
	return out
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.replace(/\s+$/, "\n");
}

/** One fence, with the new entries inserted and its markers widened if they must be. */
function foldedFence(
	lines: string[],
	fence: Fence,
	addition?: { entries: Array<{ id: string; lines: string[] }>; longestRun: number }
): string[] {
	const open = lines[fence.start - 1];
	const close = fence.end < lines.length ? lines[fence.end] : null;
	const body = lines.slice(fence.start, fence.end);

	if (!addition) return close === null ? [open, ...body] : [open, ...body, close];

	const blocksAt = body.findIndex(
		(line) => BLOCKS_KEY.test(line) && indentOf(line) === fence.indent
	);

	const flat = addition.entries.flatMap((entry) => entry.lines);

	if (blocksAt === -1) {
		// No blocks: yet — start one under the layout: line.
		const layoutAt = body.findIndex(
			(line) => LAYOUT_KEY.test(line) && indentOf(line) === fence.indent
		);
		const at = layoutAt === -1 ? body.length - 1 : layoutAt;
		body.splice(at + 1, 0, `${" ".repeat(fence.indent)}blocks:`, ...flat);
	} else {
		// "blocks: {}" holds nothing, so the inline mapping is replaced outright.
		const inline = BLOCKS_KEY.exec(body[blocksAt])?.[2];
		if (inline) body[blocksAt] = `${" ".repeat(fence.indent)}blocks:`;
		body.splice(blocksAt + 1, 0, ...flat);
	}

	const marker = /^\s*(`{3,}|~{3,})/.exec(open)?.[1] ?? "```";
	const widened =
		marker[0] === "`" && addition.longestRun >= marker.length
			? "`".repeat(addition.longestRun + 1)
			: marker;

	const openLine = open.replace(marker, widened);
	const closeLine = close === null ? null : close.replace(marker, widened);

	return closeLine === null ? [openLine, ...body] : [openLine, ...body, closeLine];
}
