/**
 * The sample layouts: four finished layouts, the notes that use them and their
 * pictures, published as a zip beside each release and installed from Settings.
 *
 * Nothing here touches Obsidian, so the unpacking and the path rewriting can be
 * tested on their own; the plugin does the downloading and the writing.
 */

/** The one folder the zip holds, and the folder every path inside it names. */
export const SAMPLES_ROOT = "Anvil-Layouts Examples";

/** The release asset's name. */
export const SAMPLES_ASSET = "anvil-layouts-examples.zip";

/** Where the layouts to import sit, inside the samples folder. */
const LAYOUT_IMPORTS = "Layout Imports/";

/**
 * The samples published with this very version, so they always match the plugin
 * reading them.
 */
export function samplesUrl(version: string): string {
	return `https://github.com/Aventhar/anvil-layouts/releases/download/${version}/${SAMPLES_ASSET}`;
}

export interface ZipEntry {
	path: string;
	data: Uint8Array;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

/**
 * The files in a zip, read from its central directory. Stored and deflated entries
 * are understood, which is what every common zip tool writes; folders are left out.
 */
export async function readZip(buffer: ArrayBuffer): Promise<ZipEntry[]> {
	const bytes = new Uint8Array(buffer);
	const view = new DataView(buffer);
	const notAZip = (): Error => new Error("The samples download is not a readable zip.");

	// The end record sits last, after a comment of up to 64 KB.
	let end = -1;
	for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
		if (view.getUint32(at, true) === EOCD) {
			end = at;
			break;
		}
	}
	if (end < 0) throw notAZip();

	const count = view.getUint16(end + 10, true);
	let at = view.getUint32(end + 16, true);
	const decoder = new TextDecoder("utf-8");
	const entries: ZipEntry[] = [];

	for (let i = 0; i < count; i++) {
		if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL) throw notAZip();
		const method = view.getUint16(at + 10, true);
		const compressed = view.getUint32(at + 20, true);
		const nameLength = view.getUint16(at + 28, true);
		const extraLength = view.getUint16(at + 30, true);
		const commentLength = view.getUint16(at + 32, true);
		const local = view.getUint32(at + 42, true);
		const path = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
		at += 46 + nameLength + extraLength + commentLength;

		if (path.endsWith("/")) continue;
		if (compressed === 0xffffffff || local === 0xffffffff) throw notAZip();
		if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL) throw notAZip();

		// The local header's own name and extra field can differ in length from the
		// central directory's, so the data's start is read from it.
		const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
		const raw = bytes.subarray(start, start + compressed);
		if (raw.length !== compressed) throw notAZip();

		if (method === 0) entries.push({ path, data: raw.slice() });
		else if (method === 8) entries.push({ path, data: await inflateRaw(raw) });
		else throw new Error(`"${path}" in the samples is packed in a way this version cannot unpack.`);
	}

	return entries;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
	if (typeof DecompressionStream === "undefined") {
		throw new Error("This device cannot unpack compressed files.");
	}
	const stream = new Blob([data.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface SamplePlan {
	/** Pictures and other files, written first so the layouts find them. */
	files: ZipEntry[];
	/** Layout exports, with their picture paths pointed at the chosen folder. */
	layouts: string[];
	/** Notes, written last, once the layouts they name exist. */
	notes: ZipEntry[];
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
export function planSamples(entries: ZipEntry[], folder: string): SamplePlan {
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
		// Nothing in the zip may reach outside the chosen folder.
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

	if (plan.layouts.length === 0) throw new Error("The samples download holds no layouts.");
	return plan;
}
