/**
 * Writing a note's text into its layout block as YAML that reads back as the same
 * text, whatever was typed.
 */

import { parseYaml } from "obsidian";

/**
 * Text YAML would read as something else, or not at all. Checked as well as the
 * round trip below, because parsers differ: some read `2024-01-01` as a date, `0o17`
 * as a number, and fail on a value ending in a colon, while others don't.
 */
const NEEDS_QUOTES = new RegExp(
	[
		// Starts with something YAML gives a meaning.
		"^[\\s\\-?:,[\\]{}#&*!|>'\"%@`]",
		// A key/value or a comment inside, or trailing space or colon.
		": |\\s#|\\s$|:$",
		// Words, numbers and dates in any YAML version's reading.
		"^(?:true|false|yes|no|on|off|y|n|null|~" +
			"|[-+]?[\\d._]+(?:e[-+]?\\d+)?|[-+]?\\.(?:inf|nan)" +
			"|0x[\\da-f_]+|0o[0-7_]+|0b[01_]+" +
			"|\\d{4}-\\d\\d?-\\d\\d?(?:[Tt ].*)?|[\\d_]+(?::[0-5]?\\d)+(?:\\.\\d*)?)$",
	].join("|"),
	"i"
);

function needsQuotes(text: string): boolean {
	if (NEEDS_QUOTES.test(text)) return true;
	try {
		return (parseYaml(`v: ${text}`) as { v?: unknown } | null)?.v !== text;
	} catch {
		return true;
	}
}

/** One entry of the `blocks:` list, as lines at the given indent. */
export function entryLines(id: string, text: string, indent: string): string[] {
	const key = /^[A-Za-z0-9_][\w-]*$/.test(id) ? id : JSON.stringify(id);
	if (!text.includes("\n")) {
		// JSON's quoting is also YAML's double-quoted form.
		return [`${indent}${key}: ${needsQuotes(text) ? JSON.stringify(text) : text}`];
	}
	// A literal block keeps every line as typed. YAML takes the entry's indent from its
	// first line with text, so when that line starts with a space it has to be told.
	const first = text.split("\n").find((line) => line.trim() !== "") ?? "";
	const indicator = /^[ \t]/.test(first) || /^[ \t]/.test(text) ? "|2" : "|";
	const body = text.replace(/\n+$/, "").split("\n");
	return [`${indent}${key}: ${indicator}`, ...body.map((line) => (line ? `${indent}  ${line}` : ""))];
}
