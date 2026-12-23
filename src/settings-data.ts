/**
 * Bringing settings saved by an earlier version up to date, and the Anvil folder.
 * Plain code, so the tests can run it without Obsidian.
 */

import type { OwnFolder } from "./kit/anvil-folder";
import { DEFAULT_ANVIL_FOLDER, anvilSubfolderOf, cleanAnvilFolder } from "./kit/folders";
import { SAMPLES_FOLDER, SAMPLES_ROOT } from "./samples";

/** The folder every Anvil plugin keeps its files under, unless the user moves it. */
export { DEFAULT_ANVIL_FOLDER };

/** The Anvil folder as saved, typed loosely: "Anvil" when it's empty. */
export function anvilFolder(folder: string | undefined): string {
	return cleanAnvilFolder(folder);
}

/**
 * Anvil-Layouts' own folders under an Anvil folder, the ones that move with it:
 * pictures that came with imported layouts, and its samples. Not the whole Samples
 * folder, which holds every Anvil plugin's samples, and not Exports, which is shared.
 */
export function ownFolders(root: string): OwnFolder[] {
	// The samples' folder, and the one they had before 2.14 ("Samples/Anvil-Layouts Examples").
	const samples = [SAMPLES_FOLDER, SAMPLES_ROOT].map((name) => `${anvilSubfolderOf(root, "samples")}/${name}`);
	return [
		{ name: "Images", path: anvilSubfolderOf(root, "images") },
		...samples.map((path) => ({ name: path.slice(cleanAnvilFolder(root).length + 1), path })),
	];
}

/**
 * Before 2.0 the setting was Anvil-Layouts' own folder, "Anvil-Layouts" unless moved;
 * now it's the suite's Anvil folder, with Anvil-Layouts' files in folders inside it.
 * A folder of its own inside another ("Assets/Anvil/Layouts") gives that other one;
 * the old default gives the new default; any other folder becomes the Anvil folder,
 * so pictures keep arriving where they did.
 */
export function anvilFolderFromV1(folder: unknown): string {
	if (typeof folder !== "string") return DEFAULT_ANVIL_FOLDER;
	const clean = anvilFolder(folder);
	const slash = clean.lastIndexOf("/");
	const last = clean.slice(slash + 1).toLowerCase();
	if (last === "anvil-layouts" || last === "layouts") {
		return slash > 0 ? clean.slice(0, slash) : DEFAULT_ANVIL_FOLDER;
	}
	return clean;
}

/**
 * Brings `data` (the defaults with the saved settings over them) up to date. Each
 * step runs for a file older than it; the new number is written with the next save.
 *
 * A file from a newer version keeps its number, so going back to an older version and
 * forward again does not run steps twice. Settings the older version does not know are
 * kept, since the saved object is what gets written back.
 */
export function migrateData(data: Record<string, unknown>, saved: Record<string, unknown> | null, current: number): void {
	// A file saved before versions were numbered is version 1.
	const from = saved ? (typeof saved.dataVersion === "number" ? saved.dataVersion : 1) : current;

	if (from < 2) {
		// 2.0: folding properties on open belongs to Anvil-Tools.
		delete data.foldLayoutProperties;
		// 2.0: the folder setting is the suite's Anvil folder.
		data.folder = anvilFolderFromV1(saved?.folder);
	}

	data.dataVersion = Math.max(from, current);
}
