/**
 * Splitting CSS shorthand into per-part fields, and putting it back together.
 *
 * The saved layout still stores plain CSS shorthand — "0.75rem 1rem" — so existing
 * layouts keep working untouched and the renderer never learns about any of this.
 * Only the inspector sees the parts.
 */

const BORDER_STYLES = [
	"none",
	"hidden",
	"dotted",
	"dashed",
	"solid",
	"double",
	"groove",
	"ridge",
	"inset",
	"outset",
];

const WIDTH_KEYWORDS = ["thin", "medium", "thick"];
const LENGTH = /^[\d.]+([a-z%]+)?$/i;

/** A bare number, with an optional sign and decimal point — "12", "-4", "0.5". */
const BARE_NUMBER = /^-?\d*\.?\d+$/;

/**
 * "12" -> "12px". Anything already carrying a unit, a keyword, a percentage, var()
 * or calc() is returned untouched, so px is only ever an assumption about a number
 * that would otherwise be invalid CSS on its own.
 *
 * Zero is left bare: unitless zero is valid everywhere and "0" reads better than
 * "0px" in a box the user is about to compare against its three siblings.
 */
export function assumePixels(value: string): string {
	const text = value.trim();
	if (!BARE_NUMBER.test(text)) return text;
	return parseFloat(text) === 0 ? "0" : `${text}px`;
}

/** Splits on whitespace, but not inside var(--a, 1px) or calc(1rem + 2px). */
export function splitTokens(value: string): string[] {
	const tokens: string[] = [];
	let depth = 0;
	let current = "";

	for (const char of value) {
		if (char === "(") depth++;
		if (char === ")") depth--;
		if (/\s/.test(char) && depth === 0) {
			if (current) tokens.push(current);
			current = "";
			continue;
		}
		current += char;
	}

	if (current) tokens.push(current);
	return tokens;
}

/**
 * CSS box expansion, shared by padding (top/right/bottom/left) and border-radius
 * (top-left/top-right/bottom-right/bottom-left) — the two follow identical rules.
 */
export function expandBox(value: string | undefined): [string, string, string, string] {
	const t = splitTokens(value ?? "");
	switch (t.length) {
		case 0:
			return ["", "", "", ""];
		case 1:
			return [t[0], t[0], t[0], t[0]];
		case 2:
			return [t[0], t[1], t[0], t[1]];
		case 3:
			return [t[0], t[1], t[2], t[1]];
		default:
			return [t[0], t[1], t[2], t[3]];
	}
}

/** The inverse, collapsed to the shortest equivalent form. */
export function collapseBox(parts: [string, string, string, string]): string | undefined {
	const clean = parts.map((p) => p.trim());
	if (clean.every((p) => p === "")) return undefined;

	// A shorthand cannot express "unset" for one side only, so a blank among filled
	// siblings has to mean zero.
	const [a, b, c, d] = clean.map((p) => p || "0");

	if (a === b && b === c && c === d) return a;
	if (a === c && b === d) return `${a} ${b}`;
	if (b === d) return `${a} ${b} ${c}`;
	return `${a} ${b} ${c} ${d}`;
}

/** Grid gap: one value means both directions, two means row then column. */
export function expandGap(value: string | undefined): [string, string] {
	const t = splitTokens(value ?? "");
	if (t.length === 0) return ["", ""];
	if (t.length === 1) return [t[0], t[0]];
	return [t[0], t[1]];
}

export function collapseGap(parts: [string, string]): string | undefined {
	const [row, column] = parts.map((p) => p.trim());
	if (!row && !column) return undefined;
	if (row === column) return row;
	return `${row || "0"} ${column || "0"}`;
}

export interface BorderParts {
	width: string;
	style: string;
	color: string;
}

/**
 * Pulls a border shorthand apart by recognizing each token: a style keyword, a
 * length or width keyword, and whatever is left over as the color. Order in the
 * source does not matter, because CSS does not require one.
 */
export function parseBorder(value: string | undefined): BorderParts {
	const parts: BorderParts = { width: "", style: "", color: "" };
	const rest: string[] = [];

	for (const token of splitTokens(value ?? "")) {
		const lower = token.toLowerCase();
		if (!parts.style && BORDER_STYLES.includes(lower)) parts.style = lower;
		else if (!parts.width && (WIDTH_KEYWORDS.includes(lower) || LENGTH.test(token))) {
			parts.width = token;
		} else rest.push(token);
	}

	parts.color = rest.join(" ");
	return parts;
}

export function serializeBorder(parts: BorderParts): string | undefined {
	const style = parts.style.trim().toLowerCase();

	// Style is the switch. CSS draws nothing without one, so no style means no border
	// however wide or colorful the other two fields are — which also makes the
	// dropdown's None do what it says even when a width is still filled in.
	if (!style || style === "none" || style === "hidden") return undefined;

	return [parts.width.trim(), style, parts.color.trim()].filter(Boolean).join(" ");
}
