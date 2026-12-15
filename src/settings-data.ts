/**
 * Bringing settings saved by an earlier version up to date, and the Anvil folder.
 * Plain code, so the tests can run it without Obsidian.
 */

/** The folder every Anvil plugin keeps its files under, unless the user moves it. */
export const DEFAULT_ANVIL_FOLDER = "Anvil";

/** The Anvil folder as saved, typed loosely: "Anvil" when it's empty. */
export function anvilFolder(folder: string | undefined): string {
	const clean = (folder ?? "")
		.trim()
		.replace(/\\/g, "/")
		.replace(/\/{2,}/g, "/")
		.replace(/^\/+|\/+$/g, "");
	return clean || DEFAULT_ANVIL_FOLDER;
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
