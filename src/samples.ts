/**
 * The sample layouts: five finished layouts, the notes that use them and their
 * pictures, kept in the repository under examples/ and installed from Settings.
 * Each file is downloaded from the tag of the version installing it, and checked
 * against the fingerprint the build took of it.
 *
 * Nothing here touches Obsidian, so the planning and the path rewriting can be
 * tested on their own; the plugin does the downloading and the writing.
 */

/** The one folder the samples sit in, and the folder every path inside them names. */
export const SAMPLES_ROOT = "Anvil-Layouts Examples";

/** The folder the samples are offered to go in, inside the Anvil folder's Samples: one per plugin. */
export const SAMPLES_FOLDER = "Layouts";

/** Where the layouts to import sit, inside the samples folder. */
const LAYOUT_IMPORTS = "Layout Imports/";

/** A sample file: its path from examples/, such as "Anvil-Layouts Examples/Cheeseburger.md", and its bytes. */
export interface SampleFile {
	path: string;
	data: Uint8Array;
}

/**
 * Where a sample file is downloaded from: the repository as tagged for this very
 * version, so the samples always match the plugin reading them.
 */
export function sampleFileUrl(version: string, path: string): string {
	const encoded = path.split("/").map(encodeURIComponent).join("/");
	return `https://raw.githubusercontent.com/Aventhar/anvil-layouts/${encodeURIComponent(version)}/examples/${encoded}`;
}

/** SHA-256 in hex, as the build writes a sample's fingerprint. */
export async function sha256Hex(data: ArrayBuffer): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface SamplePlan {
	/** Pictures and other files, written first so the layouts find them. */
	files: SampleFile[];
	/** Layout exports, with their picture paths pointed at the chosen folder. */
	layouts: string[];
	/** Notes, written last, once the layouts they name exist. */
	notes: SampleFile[];
}

/**
 * The folder as a vault path: trimmed, forward slashes, no slash at either end.
 * Returns "" for a name that cannot be a folder.
 */
export function cleanFolder(folder: string): string {
	const parts = folder
		.trim()
		.replace(/\\/g, "/")
		.split("/")
		.map((part) => part.trim())
		.filter((part) => part !== "");
	if (parts.some((part) => part === "." || part === "..")) return "";
	return parts.join("/");
}

/**
 * Where each sample goes in the vault. Every path the notes and layouts write as
 * "Anvil-Layouts Examples/…" is rewritten to the chosen folder, so the samples work
 * wherever they are put.
 */
export function planSamples(entries: SampleFile[], folder: string): SamplePlan {
	const target = cleanFolder(folder);
	if (!target) throw new Error("Choose a folder for the samples.");

	const prefix = `${SAMPLES_ROOT}/`;
	const encoder = new TextEncoder();
	const decoder = new TextDecoder("utf-8");
	// Inside JSON a path is a string literal, so the folder is written as one.
	const inJson = JSON.stringify(`${target}/`).slice(1, -1);
	const repoint = (text: string, replacement: string): string =>
		text.split(prefix).join(replacement);

	const plan: SamplePlan = { files: [], layouts: [], notes: [] };
	for (const entry of entries) {
		if (!entry.path.startsWith(prefix)) continue;
		// Backslashes count as separators too: the vault reads "a\\..\\b" as a path.
		const rel = entry.path.slice(prefix.length).replace(/\\/g, "/");
		const parts = rel.split("/");
		// No sample may reach outside the chosen folder.
		if (parts.some((part) => part === "" || part === "." || part === "..")) continue;

		const lower = rel.toLowerCase();
		if (rel.startsWith(LAYOUT_IMPORTS) && lower.endsWith(".json")) {
			plan.layouts.push(repoint(decoder.decode(entry.data), inJson));
		} else if (lower.endsWith(".md")) {
			const text = repoint(decoder.decode(entry.data), `${target}/`);
			plan.notes.push({ path: `${target}/${rel}`, data: encoder.encode(text) });
		} else {
			plan.files.push({ path: `${target}/${rel}`, data: entry.data });
		}
	}

	if (plan.layouts.length === 0) throw new Error("The samples hold no layouts.");
	return plan;
}
