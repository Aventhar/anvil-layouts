// Generated from anvil-kit 1.18.0. Do not edit: change anvil-kit, then run its `npm run sync`.
/**
 * Renaming properties a plugin owns where notes and bases still use names they had.
 * Plain code, so the tests can run it; the window that asks first is in
 * `ui/note-properties.ts`.
 */

/** Each old name, to the name now in use. */
export type OldNames = Readonly<Record<string, string>>;

/** The old names among some properties', capitals ignored: a name now in use by any property is that one's, not an old one. */
export function oldNames(properties: ReadonlyArray<{ name: string; former: readonly string[] }>): Record<string, string> {
	const inUse = new Set(properties.map((p) => p.name.toLowerCase()));
	const olds: Record<string, string> = {};
	for (const { name, former } of properties) for (const old of former) if (!inUse.has(old.toLowerCase())) olds[old] = name;
	return olds;
}

const byLower = (olds: OldNames): Map<string, string> => new Map(Object.entries(olds).map(([old, now]) => [old.toLowerCase(), now]));

/** The old names a note's properties use, as the note has them. */
export function oldNamesIn(frontmatter: Record<string, unknown> | undefined, olds: OldNames): string[] {
	if (!frontmatter) return [];
	const names = byLower(olds);
	return Object.keys(frontmatter).filter((key) => names.has(key.toLowerCase()));
}

/**
 * Gives a note's old properties the names in use, in place and in the same order. Where
 * a note has both, the one in use is kept. Returns whether anything changed.
 */
export function renameInProperties(frontmatter: Record<string, unknown>, olds: OldNames): boolean {
	if (oldNamesIn(frontmatter, olds).length === 0) return false;
	const names = byLower(olds);
	const has = new Set(Object.keys(frontmatter).map((key) => key.toLowerCase()));
	const entries: Array<[string, unknown]> = [];
	for (const [key, value] of Object.entries(frontmatter)) {
		const now = names.get(key.toLowerCase());
		if (now === undefined) entries.push([key, value]);
		else if (!has.has(now.toLowerCase())) {
			entries.push([now, value]);
			has.add(now.toLowerCase());
		}
	}
	for (const key of Object.keys(frontmatter)) delete frontmatter[key];
	for (const [key, value] of entries) frontmatter[key] = value;
	return true;
}

// ------------------------------------------------------------------------ bases --

/** A name an expression can have as it is; any other goes in note["…"]. */
const IDENTIFIER = /^[A-Za-z_]\w*$/;

/** Keys whose values are words of the person's or Obsidian's own, never properties. */
const WORDS = new Set(["name", "displayname", "type", "direction", "rowheight"]);

/** A piece of an expression: note["x"], note.x or hasProperty("x"), a string, or a name with what's joined to it. */
const PIECE = /(note\s*\[\s*)(["'])(.*?)\2(\s*\])|((?:[\w$]+\s*\.\s*)*hasProperty\s*\(\s*)(["'])(.*?)\6|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[\w$-]+(?:\s*\.\s*[\w$-]+)*(\s*\()?/g;

/** An expression in a filter or a formula, with the old names made the ones in use. */
function renameInExpression(text: string, names: Map<string, string>): string {
	return text.replace(PIECE, (...found: Array<string | undefined>) => {
		const [whole = "", open, quote, inNote, close, call, callQuote, inCall, calls] = found;
		if (open !== undefined) {
			const now = names.get((inNote ?? "").toLowerCase());
			return now === undefined ? whole : `${open}${quote}${now}${quote}${close}`;
		}
		if (call !== undefined) {
			const now = names.get((inCall ?? "").toLowerCase());
			return now === undefined ? whole : `${call}${callQuote}${now}${callQuote}`;
		}
		if (whole.startsWith('"') || whole.startsWith("'")) return whole;
		const parts = whole.split(".");
		const after = parts[0].trim() === "note" && parts.length > 1 ? 1 : 0;
		const old = parts[after].replace(/\s*\($/, "").trim();
		const now = names.get(old.toLowerCase());
		// Something called is a function, such as date(…), not a property.
		if (now === undefined || (calls !== undefined && parts.length === after + 1)) return whole;
		const rest = parts.slice(after + 1).map((part) => `.${part}`).join("");
		// A name that was written bare with a hyphen in it stays as it was written.
		const plain = IDENTIFIER.test(now) || !IDENTIFIER.test(old);
		return `${plain ? `${after ? "note." : ""}${now}` : `note["${now}"]`}${rest}`;
	});
}

/** A property where a base names one on its own, in a column or a sort: "note.x" or "x". */
function renameId(text: string, names: Map<string, string>): string {
	const [, quote, note, id] = /^(["']?)(note\.)?(.*?)\1$/.exec(text) ?? [];
	const now = names.get((id ?? "").toLowerCase());
	return now === undefined ? text : `${quote}${note ?? ""}${now}${quote}`;
}

/** A YAML value, renamed inside its quotes when all of it is in them. */
function renameValue(text: string, expression: boolean, names: Map<string, string>): string {
	if (!expression) return renameId(text, names);
	if (/^'(?:[^']|'')*'$/.test(text)) return `'${renameInExpression(text.slice(1, -1).split("''").join("'"), names).split("'").join("''")}'`;
	if (/^"(?:[^"\\]|\\.)*"$/.test(text)) {
		try {
			const inside: unknown = JSON.parse(text);
			if (typeof inside === "string") return JSON.stringify(renameInExpression(inside, names));
		} catch {
			// An escape only YAML has: left as it is.
		}
		return text;
	}
	return renameInExpression(text, names);
}

/**
 * A base's text with the old names made the ones in use, or null when it has none. Only
 * where it names a property: a view called "date" and the function date() keep theirs.
 */
export function renameInBase(text: string, olds: OldNames): string | null {
	const names = byLower(olds);
	if (names.size === 0) return null;
	/** The keys the line is under, outermost first. */
	const under: Array<{ indent: number; key: string }> = [];
	const lines = text.split("\n").map((raw) => {
		const end = raw.endsWith("\r") ? "\r" : "";
		const line = end ? raw.slice(0, -1) : raw;
		const [, space, dashes, body] = /^(\s*)((?:- +)*)(.*)$/.exec(line) ?? ["", "", "", ""];
		if (!body || body.startsWith("#")) return raw;
		const indent = space.length + dashes.length;
		// A list may sit at its key's own indent.
		while (under.length && (dashes ? under[under.length - 1].indent > space.length : under[under.length - 1].indent >= indent)) under.pop();
		const inside = (key: string): boolean => under.some((u) => u.key === key);
		const formulas = under[0]?.key === "formulas" || (under.length === 1 && under[0].key === "summaries" && under[0].indent === 0);
		const expression = formulas || inside("filters");
		// In a filter only and, or and not are keys: "x: y" can be inside a condition's string.
		const condition = inside("filters") && !/^(?:and|or|not):/.test(body);
		const keyed = condition || (formulas && under.length > 1) ? null : /^("[^"]*"|'[^']*'|[^\s"'[{][^:]*?):(?:(\s+)(.*))?$/.exec(body);
		if (!keyed) return `${space}${dashes}${renameValue(body, expression, names)}${end}`;
		const [, key, gap = "", value = ""] = keyed;
		under.push({ indent, key: key.toLowerCase() });
		const ids = !expression && (inside("properties") || inside("columnsize") || inside("summaries")) && under.length > 1;
		const newKey = ids ? renameId(key, names) : key;
		const given =
			!value || (!formulas && WORDS.has(key.toLowerCase())) || /^[|>][-+\d]*$/.test(value)
				? value
				: formulas || expression || key.toLowerCase() === "filters"
					? renameValue(value, true, names)
					: ids
						? value
						: renameId(value, names);
		return `${space}${dashes}${newKey}:${gap}${given}${end}`;
	});
	const renamed = lines.join("\n");
	return renamed === text ? null : renamed;
}
