/**
 * Locating `anvil-layouts` fences in raw note text.
 *
 * Shared by the rename rewriter and by "which layout is this note using?", so both
 * agree on what counts as a fence — including the awkward cases (tilde markers,
 * fences indented inside a list item, a fence left unclosed at end of file).
 */

// Earlier names are still found, so older notes keep working: "forge-layouts" from
// 0.5.0 to 1.0.0, and "layout-forge" before that.
const FENCE_OPEN = /^(\s*)(`{3,}|~{3,})\s*(?:anvil-layouts|forge-layouts|layout-forge)\s*$/;
const LAYOUT_LINE = /^\s*layout\s*:\s*(.+?)\s*$/;

/**
 * Cheap pre-filter for vault-wide scans, so most notes are rejected without being
 * split into lines. Anchored to the fence marker rather than matching the bare word
 * anywhere, so a note merely discussing Anvil-Layouts is skipped too.
 */
export const FENCE_HINT = /(?:`{3,}|~{3,})\s*(?:anvil-layouts|forge-layouts|layout-forge)\s*$/m;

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

export function findFences(lines: string[]): Fence[] {
	const fences: Fence[] = [];

	for (let i = 0; i < lines.length; i++) {
		const open = FENCE_OPEN.exec(lines[i]);
		if (!open) continue;

		// A fence closes on a marker of the same character, at least as long.
		const marker = open[2];
		const closer = new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`);
		let end = i + 1;
		while (end < lines.length && !closer.test(lines[end])) end++;

		fences.push({ start: i + 1, end, indent: open[1].length });
		i = end;
	}

	return fences;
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
