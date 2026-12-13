/**
 * Fonts imported into the vault.
 *
 * A font is a file in the vault plus an entry here saying what to call it. The file is
 * what syncs and what an export carries; the entry is what the editor offers and what
 * gets registered with each window's document, so the family can be named anywhere
 * CSS is written — layouts, and the user's own snippets too.
 *
 * Files rather than bytes in the plugin's data: a font is easily half a megabyte, and
 * data.json is read whole every time the plugin loads.
 */

import { App, TFile } from "obsidian";

export type FontStyle = "normal" | "italic";

/**
 * What the font's maker allows, from the OS/2 table's fsType. "restricted" means the
 * font must not be embedded or passed on — which is what exporting it does.
 */
export type Embedding = "installable" | "editable" | "preview" | "restricted" | "unknown";

export interface FontEntry {
	/** The name CSS uses. Several entries share one family: Regular, Bold, Italic… */
	family: string;
	/** "400", or "100 900" for a variable font that covers a range. */
	weight: string;
	style: FontStyle;
	/** Vault path of the font file. */
	path: string;
	embedding: Embedding;
}

export const FONT_EXTENSIONS = ["woff2", "woff", "ttf", "otf"];

export const WEIGHT_NAMES: Record<string, string> = {
	"100": "Thin",
	"200": "Extra Light",
	"300": "Light",
	"400": "Regular",
	"500": "Medium",
	"600": "Semibold",
	"700": "Bold",
	"800": "Extra Bold",
	"900": "Black",
};

/** "Bold Italic", "Regular", or "Variable 100–900". */
export function describeFace(entry: Pick<FontEntry, "weight" | "style">): string {
	const range = entry.weight.split(" ");
	const weight =
		range.length === 2
			? `Variable ${range[0]}–${range[1]}`
			: WEIGHT_NAMES[entry.weight] ?? entry.weight;
	if (entry.style !== "italic") return weight;
	return weight === "Regular" ? "Italic" : `${weight} Italic`;
}

/**
 * A family name safe to put in CSS and in a file name. Quotes, braces and semicolons
 * could break out of the font-family value they are written into.
 */
export function cleanFamily(name: string): string {
	return name
		.replace(/[^\p{L}\p{N} _.&+-]/gu, "")
		.replace(/\s+/g, " ")
		// Some system fonts hide themselves behind a leading dot (".New York").
		.replace(/^[^\p{L}\p{N}]+/u, "")
		.trim();
}

/** The value the editor writes: the family, falling back to the reader's own font. */
export function fontFamilyValue(family: string): string {
	return `"${family}", var(--font-text)`;
}

/**
 * The family names a CSS font-family value mentions, lower-cased.
 *
 * Split on commas outside quotes and brackets, so `"A, B", var(--x, y)` is two names
 * rather than four.
 */
export function familiesIn(css: string): string[] {
	const names: string[] = [];
	let current = "";
	let quote: string | null = null;
	let depth = 0;

	for (const ch of css) {
		if (quote) {
			if (ch === quote) quote = null;
			else current += ch;
			continue;
		}
		if (ch === '"' || ch === "'") quote = ch;
		else if (ch === "(") (depth++, (current += ch));
		else if (ch === ")") (depth--, (current += ch));
		else if (ch === "," && depth === 0) (names.push(current), (current = ""));
		else current += ch;
	}
	names.push(current);

	return names.map((n) => n.trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean);
}

/**
 * A font-family value with one family swapped for another, everything else as written.
 * For when a family is renamed in the library, so layouts naming it keep finding it.
 */
export function renameFamilyIn(css: string, from: string, to: string): string {
	const target = from.trim().replace(/\s+/g, " ").toLowerCase();
	let changed = false;
	const parts = splitFamilies(css).map((raw) => {
		const name = raw.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, " ").toLowerCase();
		if (name !== target) return raw.trim();
		changed = true;
		return `"${to}"`;
	});
	return changed ? parts.join(", ") : css;
}

/** A font-family value split at its top-level commas, each part as written. */
function splitFamilies(css: string): string[] {
	const parts: string[] = [];
	let current = "";
	let quote: string | null = null;
	let depth = 0;
	for (const ch of css) {
		if (quote) {
			if (ch === quote) quote = null;
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === "(") depth++;
		else if (ch === ")") depth--;
		else if (ch === "," && depth === 0) {
			parts.push(current);
			current = "";
			continue;
		}
		current += ch;
	}
	parts.push(current);
	return parts;
}

// ------------------------------------------------------------------ reading a file --

export interface FontInfo {
	family: string;
	weight: string;
	style: FontStyle;
	embedding: Embedding;
}

/**
 * Reads a font's own description of itself, falling back to its file name.
 *
 * TrueType, OpenType and WOFF are read directly. WOFF2 is compressed with Brotli,
 * which the browser can only undo while loading the font, not for us — so for those
 * the name is guessed from the file name and the licence is unknown.
 */
export async function readFontInfo(bytes: ArrayBuffer, fileName: string): Promise<FontInfo> {
	const guess = guessFromFileName(fileName);
	try {
		const tables = await readTables(bytes);
		if (!tables) return guess;

		const names = tables.name ? readNames(tables.name) : {};
		const os2 = tables["OS/2"] ? readOS2(tables["OS/2"]) : null;
		const range = tables.fvar ? readWeightAxis(tables.fvar) : null;

		const family = cleanFamily(names.family ?? "") || guess.family;
		const sub = (names.subfamily ?? "").toLowerCase();

		return {
			family,
			weight: range ?? (os2 ? String(clampWeight(os2.weight)) : guess.weight),
			style: os2?.italic || /italic|oblique/.test(sub) ? "italic" : "normal",
			embedding: os2 ? os2.embedding : "unknown",
		};
	} catch {
		return guess;
	}
}

const WEIGHT_WORDS: Array<[RegExp, string]> = [
	[/extra ?light|ultra ?light/, "200"],
	[/semi ?bold|demi ?bold/, "600"],
	[/extra ?bold|ultra ?bold/, "800"],
	[/thin|hairline/, "100"],
	[/light/, "300"],
	[/medium/, "500"],
	[/bold/, "700"],
	[/black|heavy/, "900"],
];

/** Words that name a face rather than a family, as they end a font's file name. */
const STYLE_WORDS = new Set([
	"thin", "hairline", "extra", "ultra", "light", "regular", "normal", "book", "roman",
	"medium", "semi", "demi", "bold", "black", "heavy", "italic", "oblique", "it",
	"extralight", "ultralight", "semibold", "demibold", "extrabold", "ultrabold",
]);

/**
 * Guesses a face from its file name, for when the file cannot be read — WOFF2 — or
 * does not say: web fonts often have their names stripped.
 *
 * "Inter-SemiBoldItalic.woff2" and "BouwsmaTextSemiBoldItalic.woff2" both work: the
 * name is broken into words at separators and at capitals, and style words are peeled
 * off the end. What is left is the family.
 */
export function guessFromFileName(fileName: string): FontInfo {
	const base = fileName.replace(/\.[^.]+$/, "").replace(/\[[^\]]*\]/g, "");
	const words = base
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		// "SourceSans3" → "Source Sans 3".
		.replace(/([a-z])(\d)/g, "$1 $2")
		// "PTSerif" → "PT Serif": a capital run ends where a capitalized word begins.
		.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
		.split(/[\s_-]+/)
		.filter(Boolean);

	let cut = words.length;
	while (cut > 1 && STYLE_WORDS.has(words[cut - 1].toLowerCase())) cut--;

	const family = cleanFamily(words.slice(0, cut).join(" ")) || "Imported font";
	const face = words.slice(cut).join(" ").toLowerCase();
	const weight = WEIGHT_WORDS.find(([pattern]) => pattern.test(face))?.[1] ?? "400";

	return {
		family,
		weight,
		style: /italic|oblique|\bit\b/.test(face) ? "italic" : "normal",
		embedding: "unknown",
	};
}

function clampWeight(weight: number): number {
	const rounded = Math.round(weight / 100) * 100;
	return Math.min(900, Math.max(100, rounded || 400));
}

type Tables = Record<string, DataView>;

const TAG = (view: DataView, at: number): string =>
	String.fromCharCode(
		view.getUint8(at),
		view.getUint8(at + 1),
		view.getUint8(at + 2),
		view.getUint8(at + 3)
	);

/** The tables we read — name, OS/2, fvar — from a TrueType, OpenType or WOFF file. */
async function readTables(bytes: ArrayBuffer): Promise<Tables | null> {
	const view = new DataView(bytes);
	const signature = TAG(view, 0);
	const wanted = new Set(["name", "OS/2", "fvar"]);
	const tables: Tables = {};

	if (signature === "wOFF") {
		const count = view.getUint16(12);
		for (let i = 0; i < count; i++) {
			const at = 44 + i * 20;
			const tag = TAG(view, at);
			if (!wanted.has(tag)) continue;
			const offset = view.getUint32(at + 4);
			const compressed = view.getUint32(at + 8);
			const original = view.getUint32(at + 12);
			const slice = bytes.slice(offset, offset + compressed);
			tables[tag] = new DataView(
				compressed < original ? await inflate(slice) : slice
			);
		}
		return tables;
	}

	// TrueType (00 01 00 00 or "true") and OpenType with CFF outlines ("OTTO").
	if (view.getUint32(0) === 0x00010000 || signature === "OTTO" || signature === "true") {
		const count = view.getUint16(4);
		for (let i = 0; i < count; i++) {
			const at = 12 + i * 16;
			const tag = TAG(view, at);
			if (!wanted.has(tag)) continue;
			const offset = view.getUint32(at + 8);
			const length = view.getUint32(at + 12);
			tables[tag] = new DataView(bytes, offset, length);
		}
		return tables;
	}

	// WOFF2, a collection (ttcf), or not a font at all.
	return null;
}

/** WOFF compresses each table with zlib, which the browser can undo for us. */
async function inflate(data: ArrayBuffer): Promise<ArrayBuffer> {
	const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"));
	return await new Response(stream).arrayBuffer();
}

/**
 * Family and subfamily from the name table. The typographic names (16, 17) are
 * preferred: they group a large family's weights under one name, where the legacy
 * ones (1, 2) split it into "Inter", "Inter Medium", "Inter SemiBold"…
 */
function readNames(view: DataView): { family?: string; subfamily?: string } {
	const count = view.getUint16(2);
	const storage = view.getUint16(4);
	const found = new Map<number, { score: number; text: string }>();

	for (let i = 0; i < count; i++) {
		const at = 6 + i * 12;
		const platform = view.getUint16(at);
		const encoding = view.getUint16(at + 2);
		const language = view.getUint16(at + 4);
		const id = view.getUint16(at + 6);
		const length = view.getUint16(at + 8);
		const offset = storage + view.getUint16(at + 10);
		if (![1, 2, 16, 17].includes(id)) continue;

		let text: string;
		let score: number;
		if (platform === 3 && (encoding === 1 || encoding === 10)) {
			text = "";
			for (let j = 0; j + 1 < length; j += 2) {
				text += String.fromCharCode(view.getUint16(offset + j));
			}
			score = language === 0x409 ? 3 : 2;
		} else if (platform === 1 && encoding === 0) {
			text = "";
			for (let j = 0; j < length; j++) text += String.fromCharCode(view.getUint8(offset + j));
			score = language === 0 ? 1 : 0;
		} else {
			continue;
		}

		const best = found.get(id);
		if (text.trim() && (!best || score > best.score)) found.set(id, { score, text });
	}

	return {
		family: (found.get(16) ?? found.get(1))?.text,
		subfamily: (found.get(17) ?? found.get(2))?.text,
	};
}

function readOS2(view: DataView): { weight: number; italic: boolean; embedding: Embedding } {
	const weight = view.getUint16(4);
	const fsType = view.getUint16(8);
	const fsSelection = view.byteLength >= 64 ? view.getUint16(62) : 0;

	// Several bits may be set; the least restrictive one is what applies.
	const low = fsType & 0x000f;
	const embedding: Embedding =
		low === 0
			? "installable"
			: low & 0x8
			? "editable"
			: low & 0x4
			? "preview"
			: "restricted";

	return { weight, italic: (fsSelection & 0x1) !== 0, embedding };
}

/** "100 900" when the font has a weight axis, so one file covers every weight. */
function readWeightAxis(view: DataView): string | null {
	const axesAt = view.getUint16(4);
	const count = view.getUint16(8);
	const size = view.getUint16(10);
	for (let i = 0; i < count; i++) {
		const at = axesAt + i * size;
		if (TAG(view, at) !== "wght") continue;
		const min = Math.round(view.getInt32(at + 4) / 65536);
		const max = Math.round(view.getInt32(at + 12) / 65536);
		return min === max ? String(min) : `${min} ${max}`;
	}
	return null;
}

/** Whether the browser can actually use these bytes as a font. */
export async function isUsableFont(bytes: ArrayBuffer): Promise<boolean> {
	try {
		await new FontFace("layout-forge-probe", bytes.slice(0)).load();
		return true;
	} catch {
		return false;
	}
}

// --------------------------------------------------------------------- base64 --

/**
 * Obsidian has helpers for this, but only from 1.8.7; the plugin supports 1.5.0.
 * Chunked so a large font does not overflow the argument list of fromCharCode.
 */
export function toBase64(bytes: ArrayBuffer): string {
	const view = new Uint8Array(bytes);
	let binary = "";
	for (let i = 0; i < view.length; i += 0x8000) {
		binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}

export function fromBase64(text: string): ArrayBuffer {
	const binary = atob(text);
	const view = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i);
	return view.buffer;
}

export function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
	if (a.byteLength !== b.byteLength) return false;
	const x = new Uint8Array(a);
	const y = new Uint8Array(b);
	for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
	return true;
}

// ------------------------------------------------------------------- registering --

/**
 * Keeps every imported font registered with every open window.
 *
 * Fonts are registered per document: a popout window has its own, and a font added to
 * the main one is invisible there. Each face is built from that window's own FontFace
 * constructor, since a face belongs to the realm that made it.
 */
export class FontLibrary {
	private bytes = new Map<string, ArrayBuffer>();
	private faces = new Map<Document, FontFace[]>();
	private missingPaths = new Set<string>();

	/** The reload in progress, if any. */
	private running: Promise<void> | null = null;
	/** Something changed while a reload was running, so another has to follow it. */
	private again = false;
	private timer: number | null = null;

	constructor(private app: App, private entries: () => FontEntry[]) {}

	/**
	 * Reads every font file again, then re-registers them all in every window.
	 *
	 * One at a time. Reads are slow and asynchronous, so two reloads side by side could
	 * finish in either order — and the one that started earlier, before every file had
	 * arrived or every path had been updated, would win. A call made while one is
	 * running is folded into a single follow-up that starts once it is done, so the
	 * last reload always sees the last state.
	 */
	async reload(): Promise<void> {
		if (this.running) {
			this.again = true;
			return this.running;
		}
		this.running = (async () => {
			try {
				do {
					this.again = false;
					await this.readAll();
				} while (this.again);
			} finally {
				this.running = null;
			}
		})();
		return this.running;
	}

	/**
	 * Reloads shortly, once a burst of file events has settled. Moving a folder of
	 * fonts renames each file in turn; this rereads them once, not once per file.
	 */
	scheduleReload(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			this.timer = null;
			void this.reload();
		}, 250);
	}

	private async readAll(): Promise<void> {
		const bytes = new Map<string, ArrayBuffer>();
		const missing = new Set<string>();

		for (const entry of this.entries().slice()) {
			const file = this.app.vault.getAbstractFileByPath(entry.path);
			if (!(file instanceof TFile)) {
				missing.add(entry.path);
				continue;
			}
			try {
				bytes.set(entry.path, await this.app.vault.readBinary(file));
			} catch {
				missing.add(entry.path);
			}
		}

		this.bytes = bytes;
		this.missingPaths = missing;
		for (const doc of Array.from(this.faces.keys())) this.register(doc);
	}

	/** Starts serving fonts to a window, and keeps doing so after each reload. */
	attach(doc: Document): void {
		if (!this.faces.has(doc)) this.faces.set(doc, []);
		this.register(doc);
	}

	detach(doc: Document): void {
		this.unregister(doc);
		this.faces.delete(doc);
	}

	/** Removes every font from every window. For unloading the plugin. */
	clear(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
		for (const doc of Array.from(this.faces.keys())) this.detach(doc);
	}

	isMissing(path: string): boolean {
		return this.missingPaths.has(path);
	}

	/** The font file's bytes, as last read. Null if it was missing then. */
	read(path: string): ArrayBuffer | null {
		return this.bytes.get(path) ?? null;
	}

	private register(doc: Document): void {
		this.unregister(doc);
		const Face = (doc.defaultView as (Window & typeof globalThis) | null)?.FontFace ?? FontFace;
		const added: FontFace[] = [];

		for (const entry of this.entries()) {
			const bytes = this.bytes.get(entry.path);
			if (!bytes) continue;
			try {
				const face = new Face(entry.family, bytes.slice(0), {
					weight: entry.weight,
					style: entry.style,
				});
				fontSet(doc).add(face);
				added.push(face);
				face.load().catch(() => {
					console.warn(`Layout Forge: could not load the font file ${entry.path}`);
				});
			} catch {
				console.warn(`Layout Forge: could not register the font file ${entry.path}`);
			}
		}

		this.faces.set(doc, added);
	}

	private unregister(doc: Document): void {
		for (const face of this.faces.get(doc) ?? []) fontSet(doc).delete(face);
		this.faces.set(doc, []);
	}
}

/**
 * A document's font set. It is set-like in every browser, but the DOM types this
 * project compiles against leave out add and delete.
 */
function fontSet(doc: Document): Set<FontFace> {
	return doc.fonts as unknown as Set<FontFace>;
}
