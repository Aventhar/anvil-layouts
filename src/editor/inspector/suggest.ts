import { AbstractInputSuggest, App, TFile } from "obsidian";
import { plural } from "../../kit/text";
import { propertyPaths } from "../../property-path";

/**
 * Type-ahead for the names a block reads from a note: property names and section
 * headings. A misspelled one does not fail loudly — the block is simply empty — so
 * offering the names notes actually use heads that off.
 *
 * The preview's note comes first, since it is the one on screen to check against;
 * after it, names used across the vault, most widely used first.
 */
export interface NameSuggestion {
	name: string;
	detail: string;
}

class NameSuggest extends AbstractInputSuggest<NameSuggestion> {
	constructor(
		app: App,
		private input: HTMLInputElement,
		private source: () => NameSuggestion[]
	) {
		super(app, input);
		this.limit = 50;
	}

	protected getSuggestions(query: string): NameSuggestion[] {
		const wanted = query.trim().toLowerCase();
		const all = this.source();
		if (!wanted) return all;
		// Names starting with what was typed first, then those merely containing it.
		const starts = all.filter((s) => s.name.toLowerCase().startsWith(wanted));
		const contains = all.filter(
			(s) => !s.name.toLowerCase().startsWith(wanted) && s.name.toLowerCase().includes(wanted)
		);
		return [...starts, ...contains];
	}

	renderSuggestion(suggestion: NameSuggestion, el: HTMLElement): void {
		el.addClass("al-name-suggestion");
		el.createDiv({ text: suggestion.name });
		if (suggestion.detail) el.createDiv({ cls: "al-name-suggestion-detail", text: suggestion.detail });
	}

	selectSuggestion(suggestion: NameSuggestion): void {
		this.setValue(suggestion.name);
		// The field listens for these, as it does for typing.
		this.input.dispatchEvent(new Event("input", { bubbles: true }));
		this.input.dispatchEvent(new Event("change", { bubbles: true }));
		this.close();
	}
}

export function suggestNames(app: App, input: HTMLInputElement, source: () => NameSuggestion[]): void {
	new NameSuggest(app, input, source);
}

/** A short form of a property's value in the preview note, to recognize it by. */
function sample(value: unknown): string {
	let text: string;
	if (Array.isArray(value)) text = value.map(String).join(", ");
	else if (value !== null && typeof value === "object") text = JSON.stringify(value);
	else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
		text = String(value);
	} else text = "";
	return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}

/** Combines the preview note's names with the vault's, each name once. */
function ranked(
	inNote: Array<{ name: string; detail: string }>,
	counts: Map<string, { name: string; notes: number }>,
	noteName: string | null
): NameSuggestion[] {
	const seen = new Set(inNote.map((s) => s.name.toLowerCase()));
	const rest = Array.from(counts.values())
		.filter((c) => !seen.has(c.name.toLowerCase()))
		.sort((a, b) => b.notes - a.notes || a.name.localeCompare(b.name))
		.map((c) => ({ name: c.name, detail: `in ${plural(c.notes, "note")}` }));
	return [
		...inNote.map((s) => ({ name: s.name, detail: s.detail || (noteName ? `in ${noteName}` : "") })),
		...rest,
	];
}

/** Frontmatter keys: the preview note's, with their values, then the vault's. */
export function propertySuggestions(app: App, note: TFile | null): NameSuggestion[] {
	const counts = new Map<string, { name: string; notes: number }>();
	for (const file of app.vault.getMarkdownFiles()) {
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		for (const [key] of propertyPaths(frontmatter)) {
			const entry = counts.get(key.toLowerCase()) ?? { name: key, notes: 0 };
			entry.notes++;
			counts.set(key.toLowerCase(), entry);
		}
	}
	const own = note ? app.metadataCache.getFileCache(note)?.frontmatter ?? {} : {};
	const inNote = propertyPaths(own)
		.map(([key, value]) => {
			const shown = sample(value);
			return { name: key, detail: shown ? `${note?.basename}: ${shown}` : "" };
		});
	return ranked(inNote, counts, note?.basename ?? null);
}

/** Headings: the preview note's, in order, then the vault's. */
export function headingSuggestions(app: App, note: TFile | null): NameSuggestion[] {
	const counts = new Map<string, { name: string; notes: number }>();
	for (const file of app.vault.getMarkdownFiles()) {
		const seen = new Set<string>();
		for (const heading of app.metadataCache.getFileCache(file)?.headings ?? []) {
			const name = heading.heading.trim();
			const key = name.toLowerCase();
			if (!name || seen.has(key)) continue;
			seen.add(key);
			const entry = counts.get(key) ?? { name, notes: 0 };
			entry.notes++;
			counts.set(key, entry);
		}
	}
	const own = note ? app.metadataCache.getFileCache(note)?.headings ?? [] : [];
	const inNote: Array<{ name: string; detail: string }> = [];
	for (const heading of own) {
		const name = heading.heading.trim();
		if (name && !inNote.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
			inNote.push({ name, detail: "" });
		}
	}
	return ranked(inNote, counts, note?.basename ?? null);
}
