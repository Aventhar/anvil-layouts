/**
 * Windows: a layout block whose `show:` line links to another note's layout block, such
 * as `show: "[[Quercus robur#Infobox]]"`, drawn here as it is there, with that note's
 * properties and text. Which block a window shows, in plain code; the window itself is
 * layout-window.ts.
 */

import { Fence, codeLines, findFences, indentOf, layoutIdOf } from "./fences";
import { isShowLine } from "./kit/show-links";

/** Whether a layout block is a window: it has a `show:` line of its own. */
export function isWindow(lines: string[], fence: Fence): boolean {
	for (let i = fence.start; i < fence.end; i++) {
		if (indentOf(lines[i]) === fence.indent && isShowLine(lines[i])) return true;
	}
	return false;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Which of a note's layout blocks a window's part names, or null for none: with no
 * part, the first that isn't a window; `^id`, the block with that id on the line after
 * it; else the first under a heading so named; else the first using a layout so named
 * (or with that id).
 */
export function pickLayoutBlock(text: string, part: string, layoutName: (id: string) => string | undefined): Fence | null {
	const lines = text.split("\n");
	const fences = findFences(lines);
	if (!part.trim()) return fences.find((f) => !isWindow(lines, f)) ?? null;
	if (part.startsWith("^")) {
		const id = part.slice(1).trim();
		return (
			fences.find((f) =>
				lines
					.slice(f.end, f.end + 2)
					.map((l) => l.trim())
					.some((l) => l.endsWith(`^${id}`))
			) ?? null
		);
	}
	// The first block under the heading, before the next heading as high or higher.
	const code = codeLines(lines);
	const level = (i: number): number => (code[i] ? 0 : /^(#{1,6})\s/.exec(lines[i])?.[1].length ?? 0);
	const at = lines.findIndex((l, i) => level(i) > 0 && same(l.replace(/^#{1,6}\s+/, "").replace(/\s#+\s*$/, ""), part));
	if (at >= 0) {
		let end = lines.length;
		for (let i = at + 1; i < lines.length; i++) {
			if (level(i) > 0 && level(i) <= level(at)) {
				end = i;
				break;
			}
		}
		const under = fences.find((f) => f.start > at && f.start < end);
		if (under) return under;
	}
	return (
		fences.find((f) => {
			const id = layoutIdOf(lines, f);
			return id !== null && (same(id, part) || same(layoutName(id) ?? "", part));
		}) ?? null
	);
}

/** A fence's own lines, the source Obsidian would give its block. */
export function fenceSource(text: string, fence: Fence): string {
	const lines = text.split("\n");
	return lines
		.slice(fence.start, fence.end)
		.map((l) => l.slice(Math.min(fence.indent, indentOf(l))))
		.join("\n");
}
