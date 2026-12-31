/**
 * Property paths: `saves.fort` reads `fort` inside a `saves` group, so statblock
 * data that groups naturally can stay grouped in the frontmatter.
 */

const MAX_DEPTH = 5;

/**
 * Whether a record has this key of its own. `in` would also find what every object
 * inherits, so a property named "constructor" or "toString" would read as a function.
 */
function has(record: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(record, key);
}

/** The key a record has for a name, or undefined. */
type FindKey = (record: Record<string, unknown>, name: string) => string | undefined;

const exactKey: FindKey = (record, name) => (has(record, name) ? name : undefined);

/** The name as it is, or else the first key that differs only in capitals. */
const anyCaseKey: FindKey = (record, name) => exactKey(record, name) ?? Object.keys(record).find((key) => key.toLowerCase() === name.toLowerCase());

function isGroup(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The value at a property name or a dotted path, or undefined. A key that really is
 * spelled with a dot wins over a path, so a property named `file.version` keeps reading
 * as itself. Within a path, a step that is a whole key with dots is tried before
 * splitting it further.
 *
 * When nothing has the exact name, one that differs only in capitals counts, as in
 * Obsidian and Bases: a block set to "level" reads "Level".
 */
export function readPath(frontmatter: Record<string, unknown> | undefined, name: string): unknown {
	if (!frontmatter) return undefined;
	const key = name.trim();
	if (!key) return undefined;
	const exact = readWith(exactKey, frontmatter, key);
	return exact === undefined ? readWith(anyCaseKey, frontmatter, key) : exact;
}

function readWith(find: FindKey, frontmatter: Record<string, unknown>, key: string): unknown {
	const whole = find(frontmatter, key);
	if (whole !== undefined) return frontmatter[whole];

	const parts = key.split(".");
	if (parts.length < 2 || parts.some((p) => p.trim() === "")) return undefined;

	const walk = (value: unknown, rest: string[]): unknown => {
		if (rest.length === 0) return value;
		// Groups only. A list's items are reached with One block per item, not by
		// position, which would change meaning whenever the list is reordered.
		if (!isGroup(value)) return undefined;
		const record = value;
		// Longest first, so "a.b" as one key beats "a" then "b".
		for (let take = rest.length; take >= 1; take--) {
			const step = find(record, rest.slice(0, take).join("."));
			if (step !== undefined) {
				const found = walk(record[step], rest.slice(take));
				if (found !== undefined) return found;
			}
		}
		return undefined;
	};
	return walk(frontmatter, parts);
}

/**
 * Every name a block could read from these properties: each key, and the path to
 * each value inside a group, in the order they appear. Lists are not entered: their
 * items are reached with One block per item, not by position.
 */
export function propertyPaths(frontmatter: Record<string, unknown> | undefined): Array<[string, unknown]> {
	const found: Array<[string, unknown]> = [];
	const seen = new Set<string>();
	const visit = (record: Record<string, unknown>, prefix: string, depth: number): void => {
		for (const [key, value] of Object.entries(record)) {
			if (!prefix && key === "position") continue;
			const path = prefix ? `${prefix}.${key}` : key;
			// A key spelled with a dot can name the same path as a group does; the first
			// one is what readPath finds, so it is the one listed.
			if (!seen.has(path)) {
				seen.add(path);
				found.push([path, value]);
			}
			if (isGroup(value) && depth < MAX_DEPTH) visit(value, path, depth + 1);
		}
	};
	if (frontmatter) visit(frontmatter, "", 1);
	return found;
}
