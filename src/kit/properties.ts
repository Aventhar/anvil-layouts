// Generated from anvil-kit 1.18.0. Do not edit: change anvil-kit, then run its `npm run sync`.
/**
 * Frontmatter properties the suite owns: each starts with a prefix, anv- unless the
 * person changes it, and each name can be changed (SUITE.md, Note properties). Plain
 * code, so the tests can run it. Each plugin used to carry its own copy.
 */

/** The prefix the suite starts every property it owns with, so they never meet a vault's ordinary ones. */
export const SUITE_PREFIX = "anv-";

/** The prefix text means: itself, or anv- when it's blank. Nothing entered is never no prefix. */
export function cleanPrefix(given: unknown): string {
	return (typeof given === "string" && given.trim()) || SUITE_PREFIX;
}

/** Why text can't start every property's name, or null when it can. Blank is allowed: it means anv- (`cleanPrefix`). */
export function prefixProblem(prefix: string): string | null {
	return /[:#[\]{},"'\s]/.test(prefix) || prefix.startsWith("-") ? `"${prefix}" can't start a property name.` : null;
}

/** Why text can't be a property's name, or null when it can. Blank is allowed: it means the default. */
export function propertyNameProblem(name: string): string | null {
	const clean = name.trim();
	if (!clean) return null;
	return /[:#[\]{},"'\s]/.test(clean) || clean.startsWith("-")
		? `"${clean}" can't be a property name: no spaces, quotes, or : # [ ] { } , and no - to start.`
		: null;
}

/**
 * Why a property can't take a name, or null when it can: the name itself, or another of
 * the plugin's properties having it. `others` are the names those have now.
 */
export function ownedNameProblem(name: string, others: readonly string[]): string | null {
	const problem = propertyNameProblem(name);
	if (problem) return problem;
	const lower = name.trim().toLowerCase();
	return others.some((other) => other.toLowerCase() === lower) ? `${name.trim()} already names another of these properties.` : null;
}

/** Why a prefix can't be used, or null when it can. `after` are the names the properties would have with it. */
export function ownedPrefixProblem(prefix: string, after: readonly string[]): string | null {
	const problem = prefixProblem(prefix);
	if (problem) return problem;
	return new Set(after.map((name) => name.toLowerCase())).size < after.length ? `With "${prefix}", two of these properties would have the same name.` : null;
}

/** Names typed with commas between, cleaned: blanks dropped, the first of each kept. */
export function parsePropertyNames(text: string): string[] {
	const seen = new Set<string>();
	const names: string[] = [];
	for (const part of text.split(",")) {
		const name = part.trim();
		if (!name || seen.has(name.toLowerCase())) continue;
		seen.add(name.toLowerCase());
		names.push(name);
	}
	return names;
}
