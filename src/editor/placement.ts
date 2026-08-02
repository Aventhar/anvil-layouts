/**
 * Grid placement in plain terms.
 *
 * The stored value is CSS grid-column — "1", "1 / -1", "2 / span 2" — which is
 * unguessable if you have not written CSS grid before. The editor offers it instead
 * as two questions with concrete answers: which column, and how many columns wide.
 *
 * Anything the two questions cannot express is preserved untouched rather than
 * rewritten, so a hand-written value stays exactly as its author left it.
 */

export interface Placement {
	/** 1-based column, or "full" to span the whole row, or null for automatic. */
	column: number | "full" | null;
	/** How many columns it covers. Always 1 when column is "full" or null. */
	span: number;
}

/** Parses grid-column. Returns null when the value is beyond these two controls. */
export function parsePlacement(value: string | undefined): Placement | null {
	const text = (value ?? "").trim();
	if (!text) return { column: null, span: 1 };
	if (text === "1 / -1") return { column: "full", span: 1 };

	const single = /^(\d+)$/.exec(text);
	if (single) return { column: Number(single[1]), span: 1 };

	const spanned = /^(\d+)\s*\/\s*span\s+(\d+)$/i.exec(text);
	if (spanned) return { column: Number(spanned[1]), span: Number(spanned[2]) };

	// "2 / 4" means from line 2 to line 4 — two columns wide, not four.
	const lines = /^(\d+)\s*\/\s*(\d+)$/.exec(text);
	if (lines) {
		const from = Number(lines[1]);
		const to = Number(lines[2]);
		if (to > from) return { column: from, span: to - from };
	}

	return null;
}

export function formatPlacement(placement: Placement): string | undefined {
	if (placement.column === null) return undefined;
	if (placement.column === "full") return "1 / -1";
	if (placement.span <= 1) return String(placement.column);
	return `${placement.column} / span ${placement.span}`;
}
