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
// WOFF2 is compressed with Brotli, which the browser only undoes for itself.
import { decompress } from "brotli/decompress";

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
		else if (ch === "(") {
			depth++;
			current += ch;
		} else if (ch === ")") {
			depth--;
			current += ch;
		} else if (ch === "," && depth === 0) {
			names.push(current);
			current = "";
		} else current += ch;
	}
	names.push(current);

	return names.map((n) => n.trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean);
}

/**
 * The faces of the first imported family a font-family value names — or null when it
 * names none, as for a font installed on the computer, whose faces cannot be known.
 */
export function importedFamilyIn(
	css: string | undefined,
	entries: FontEntry[]
): { family: string; faces: FontEntry[] } | null {
	if (!css) return null;
	const norm = (name: string): string => name.trim().replace(/\s+/g, " ").toLowerCase();
	for (const name of familiesIn(css)) {
		const faces = entries.filter((entry) => norm(entry.family) === name);
		if (faces.length > 0) return { family: faces[0].family, faces };
	}
	return null;
}

/**
 * What the browser draws when asked for `wanted` in `style` from these faces, by the
 * CSS font-matching rules: the weight it picks, whether it found that style at all,
 * and whether it will thicken a lighter face to fake a bold.
 *
 * The rules: an exact or covering face wins. Asked for 400–500, it looks up to 500,
 * then down, then above 500; below 400 it looks down first; above 500, up first. A
 * missing italic falls back to the upright faces, which the browser then slants.
 */
export function matchFace(
	faces: FontEntry[],
	wanted: number,
	style: FontStyle
): { weight: number; styleFound: boolean; fakeBold: boolean } | null {
	if (faces.length === 0) return null;
	const inStyle = faces.filter((face) => face.style === style);
	const pool = inStyle.length > 0 ? inStyle : faces;
	const ranges = pool.map((face) => {
		const [lo, hi = lo] = face.weight.split(/\s+/).map(Number);
		return { lo, hi };
	});

	const pick = (): number => {
		if (ranges.some((r) => r.lo <= wanted && wanted <= r.hi)) return wanted;
		const above = (limit = Infinity): number | null => {
			const points = ranges.filter((r) => r.lo > wanted && r.lo <= limit).map((r) => r.lo);
			return points.length > 0 ? Math.min(...points) : null;
		};
		const below = (): number | null => {
			const points = ranges.filter((r) => r.hi < wanted).map((r) => r.hi);
			return points.length > 0 ? Math.max(...points) : null;
		};
		if (wanted >= 400 && wanted <= 500) {
			return above(500) ?? below() ?? (above() as number);
		}
		if (wanted < 400) return below() ?? (above() as number);
		return above() ?? (below() as number);
	};

	const weight = pick();
	// Browsers embolden when a bold was asked for and only a regular-or-lighter face
	// was found.
	const fakeBold = wanted >= 600 && weight <= 500;
	return { weight, styleFound: inStyle.length > 0, fakeBold };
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
 * TrueType, OpenType, WOFF and WOFF2 are all read directly. A file that cannot be —
 * damaged, or not a font — falls back to its name, with the licence unknown.
 */
export async function readFontInfo(bytes: ArrayBuffer, fileName: string): Promise<FontInfo> {
	const guess = guessFromFileName(fileName);
	try {
		const tables = await readTables(bytes);
		if (!tables) return guess;

		const names = tables.name ? readNames(tables.name) : {};
		const os2 = tables["OS/2"] ? readOS2(tables["OS/2"]) : null;
		const range = tables.fvar ? readWeightAxis(tables.fvar) : null;

		// Older fonts often make each weight a family of its own — "Bouwsma Text
		// Medium", every face claiming weight 400 — so weight words are peeled off the
		// end of the family name, and believed over a 400 that is only the default.
		const peeled = peelFaceWords((names.family ?? "").split(/\s+/).filter(Boolean));
		const family = cleanFamily(peeled.family) || guess.family;
		const sub = `${peeled.face} ${names.subfamily ?? ""}`.toLowerCase();
		const named = weightFromWords(sub);
		const weight =
			range ??
			(os2 && (os2.weight !== 400 || named === null)
				? String(clampWeight(os2.weight))
				: named ?? guess.weight);

		return {
			family,
			weight,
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
 * Guesses a face from its file name, for when the file cannot be read or does not
 * say: web fonts often have their names stripped.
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

	const peeled = peelFaceWords(words);
	const family = cleanFamily(peeled.family) || "Imported font";
	const face = peeled.face.toLowerCase();
	const weight = weightFromWords(face) ?? "400";

	return {
		family,
		weight,
		style: /italic|oblique|\bit\b/.test(face) ? "italic" : "normal",
		embedding: "unknown",
	};
}

/** A name split into its family and the style words that end it: "Inter", "Semi Bold". */
function peelFaceWords(words: string[]): { family: string; face: string } {
	let cut = words.length;
	while (cut > 1 && STYLE_WORDS.has(words[cut - 1].toLowerCase())) cut--;
	return { family: words.slice(0, cut).join(" "), face: words.slice(cut).join(" ") };
}

/** The weight style words name, or null when they name none ("Regular", "Italic"). */
function weightFromWords(face: string): string | null {
	return WEIGHT_WORDS.find(([pattern]) => pattern.test(face.toLowerCase()))?.[1] ?? null;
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

/** The tables we read — name, OS/2, fvar — from a TrueType, OpenType, WOFF or WOFF2 file. */
async function readTables(bytes: ArrayBuffer): Promise<Tables | null> {
	const view = new DataView(bytes);
	const signature = TAG(view, 0);
	const wanted = new Set(["name", "OS/2", "fvar"]);
	const tables: Tables = {};

	if (signature === "wOF2") return readWoff2Tables(bytes, wanted);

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

	// A collection (ttcf), or not a font at all.
	return null;
}

/**
 * The 63 tags WOFF2 can name with one byte instead of four, in the specification's
 * order: https://www.w3.org/TR/WOFF2/#table_dir_format
 */
const WOFF2_KNOWN_TAGS = [
	"cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm",
	"glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern",
	"LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB", "EBSC",
	"JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt", "avar",
	"bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty",
	"just", "lcar", "mort", "morx", "opbd", "prop", "trak", "Zapf", "Silf", "Glat",
	"Gloc", "Feat", "Sill",
];

/**
 * WOFF2 keeps a directory of tables, then every table compressed together with
 * Brotli. Once unpacked, the tables sit end to end in directory order, so each one
 * starts where the lengths of those before it add up to.
 *
 * Only glyf, loca and hmtx are ever rewritten ("transformed") by WOFF2, and none of
 * them is one we read — but a transformed table's stored length is its transformed
 * one, so the arithmetic has to know.
 */
function readWoff2Tables(bytes: ArrayBuffer, wanted: Set<string>): Tables | null {
	const view = new DataView(bytes);
	// A collection wraps several fonts; Obsidian can only load the first, unreliably.
	if (TAG(view, 4) === "ttcf") return null;

	const count = view.getUint16(12);
	const compressedLength = view.getUint32(20);
	let at = 48;

	const readBase128 = (): number => {
		let value = 0;
		for (let i = 0; i < 5; i++) {
			const byte = view.getUint8(at++);
			value = value * 128 + (byte & 0x7f);
			if ((byte & 0x80) === 0) return value;
		}
		throw new Error("Bad WOFF2 number");
	};

	const entries: Array<{ tag: string; length: number }> = [];
	for (let i = 0; i < count; i++) {
		const flags = view.getUint8(at++);
		const index = flags & 0x3f;
		let tag: string;
		if (index === 63) {
			tag = TAG(view, at);
			at += 4;
		} else {
			tag = WOFF2_KNOWN_TAGS[index];
		}
		const version = flags >> 6;
		const original = readBase128();
		// glyf and loca are transformed unless version 3; everything else only when
		// its version is not 0.
		const transformed = tag === "glyf" || tag === "loca" ? version !== 3 : version !== 0;
		const length = transformed ? readBase128() : original;
		entries.push({ tag, length });
	}

	const data = decompress(new Uint8Array(bytes, at, compressedLength));
	const tables: Tables = {};
	let offset = 0;
	for (const entry of entries) {
		if (wanted.has(entry.tag)) {
			tables[entry.tag] = new DataView(data.buffer, data.byteOffset + offset, entry.length);
		}
		offset += entry.length;
	}
	return tables;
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
		await new FontFace("forge-layouts-probe", bytes.slice(0)).load();
		return true;
	} catch {
		return false;
	}
}

// --------------------------------------------------------------------- base64 --

/**
 * Obsidian has helpers for this; these are kept as plain code so the tests can run
 * them without Obsidian.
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
		const Face = doc.defaultView?.FontFace ?? FontFace;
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
					console.warn(`Forge-Layouts: could not load the font file ${entry.path}`);
				});
			} catch {
				console.warn(`Forge-Layouts: could not register the font file ${entry.path}`);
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
