/**
 * Locating `anvil-layouts` fences in raw note text.
 *
 * Shared by the rename rewriter and by "which layout is this note using?", so both
 * agree on what counts as a fence — including the awkward cases (tilde markers,
 * fences indented inside a list item, a fence left unclosed at end of file).
 */

const FENCE_OPEN = /^(\s*)(`{3,}|~{3,})\s*anvil-layouts\s*$/;
const LAYOUT_LINE = /^\s*layout\s*:\s*(.+?)\s*$/;

/**
 * Cheap pre-filter for vault-wide scans, so most notes are rejected without being
 * split into lines. Anchored to the fence marker rather than matching the bare word
 * anywhere, so a note merely discussing Anvil-Layouts is skipped too.
 */
export const FENCE_HINT = /(?:`{3,}|~{3,})\s*anvil-layouts\s*$/m;

export interface Fence {
	/** First line inside the fence. */
	start: number;
	/** One past the last line inside — the closing marker, or end of file. */
	end: number;
	/** Column of the opening marker. Top-level YAML keys sit at this indent. */
	indent: number;
}

export function indentOf(line: string): number {
	return line.length - line.trimStart().length;
}

export function unquote(raw: string): string {
	const quoted =
		raw.length >= 2 && (raw[0] === '"' || raw[0] === "'") && raw[raw.length - 1] === raw[0];
	return quoted ? raw.slice(1, -1) : raw;
}

/**
 * Whether a line closes a fence opened with `marker` at column `indent`.
 *
 * As CommonMark has it, and so as Obsidian draws it: the same character, at least as
 * many, nothing after them, and at most three spaces further in than the opening.
 * The last part matters most: a note's text sits indented under `blocks:`, so a code
 * block typed into it must not close the layout block it lives in.
 */
export function closesFence(line: string, marker: string, indent: number): boolean {
	const trimmed = line.trim();
	if (trimmed.length < marker.length || indentOf(line) > indent + 3) return false;
	for (const char of trimmed) if (char !== marker[0]) return false;
	return true;
}

export function findFences(lines: string[]): Fence[] {
	const fences: Fence[] = [];

	for (let i = 0; i < lines.length; i++) {
		const open = FENCE_OPEN.exec(lines[i]);
		if (!open) continue;

		const marker = open[2];
		const indent = open[1].length;
		let end = i + 1;
		while (end < lines.length && !closesFence(lines[end], marker, indent)) end++;

		fences.push({ start: i + 1, end, indent });
		i = end;
	}

	return fences;
}

const CODE_OPEN = /^(\s*)(`{3,}|~{3,})(.*)$/;

/**
 * Which lines are code rather than prose: inside any fenced block, whatever its
 * language, markers included, and the frontmatter at the top of the note. A `#` on
 * one of these lines is a comment, not a heading.
 */
export function codeLines(lines: string[]): boolean[] {
	const code = lines.map(() => false);
	let i = 0;

	if (lines[0]?.trim() === "---") {
		let end = 1;
		while (end < lines.length && !/^(---|\.\.\.)\s*$/.test(lines[end])) end++;
		// No closing line: then it was a rule, not frontmatter.
		if (end < lines.length) {
			for (let j = 0; j <= end; j++) code[j] = true;
			i = end + 1;
		}
	}

	for (; i < lines.length; i++) {
		const open = CODE_OPEN.exec(lines[i]);
		// A backtick fence's info string can't hold a backtick; that is inline code.
		if (!open || (open[2][0] === "`" && open[3].includes("`"))) continue;
		const marker = open[2];
		const indent = open[1].length;
		code[i] = true;
		let end = i + 1;
		while (end < lines.length && !closesFence(lines[end], marker, indent)) {
			code[end] = true;
			end++;
		}
		if (end < lines.length) code[end] = true;
		i = end;
	}

	return code;
}

/**
 * Markdown with its layout blocks taken out.
 *
 * Text drawn inside a layout must not draw a layout block itself: a section that
 * holds the note's own block would draw the layout, which reads the section, which
 * draws the layout, without end. Nesting a layout is what a layout block inside the
 * layout is for.
 */
export function withoutLayoutBlocks(markdown: string): string {
	if (!FENCE_HINT.test(markdown)) return markdown;
	const lines = markdown.split("\n");
	const drop = new Set<number>();
	for (const fence of findFences(lines)) {
		for (let i = fence.start - 1; i <= Math.min(fence.end, lines.length - 1); i++) drop.add(i);
	}
	return lines.filter((_, i) => !drop.has(i)).join("\n");
}

/** The layout a fence is bound to, or null if it has no usable `layout:` line. */
export function layoutIdOf(lines: string[], fence: Fence): string | null {
	for (let i = fence.start; i < fence.end; i++) {
		// Only the fence's own top-level key — `layout:` nested inside a block's
		// free-typed markdown is prose, not a binding.
		if (indentOf(lines[i]) !== fence.indent) continue;
		const match = LAYOUT_LINE.exec(lines[i]);
		if (match) return unquote(match[1]);
	}
	return null;
}

/**
 * Points layout blocks at the ids their layouts were stored under. Only the
 * `layout:` line of each block changes.
 */
export function relinkLayouts(content: string, renames: Map<string, string>): string {
	const lines = content.split("\n");
	for (const fence of findFences(lines)) {
		for (let i = fence.start; i < fence.end; i++) {
			if (indentOf(lines[i]) !== fence.indent) continue;
			const match = LAYOUT_LINE.exec(lines[i]);
			if (!match) continue;
			const to = renames.get(unquote(match[1]));
			if (to !== undefined) lines[i] = `${" ".repeat(fence.indent)}layout: ${to}`;
			break;
		}
	}
	return lines.join("\n");
}

/** Distinct layouts a note declares, in the order they appear. */
export function layoutIdsIn(content: string): string[] {
	const lines = content.split("\n");
	const ids: string[] = [];

	for (const fence of findFences(lines)) {
		const id = layoutIdOf(lines, fence);
		if (id && !ids.includes(id)) ids.push(id);
	}

	return ids;
}
