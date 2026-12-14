import { brotliCompressSync, deflateSync } from "zlib";

// Tiny fonts, built in memory: only the tables Anvil-Layouts reads (name, OS/2 and
// fvar), wrapped as TrueType, WOFF or WOFF2. Enough to test the reader without
// shipping anyone's font files in the repository.

export interface FontSpec {
	family?: string;
	subfamily?: string;
	typographicFamily?: string;
	typographicSubfamily?: string;
	weight?: number;
	italic?: boolean;
	fsType?: number;
	/** A weight axis, min and max. */
	axis?: [number, number];
	/** Leave out the OS/2 table, as a stripped web font might. */
	noOS2?: boolean;
}

type Table = { tag: string; data: Uint8Array };

function utf16(text: string): Uint8Array {
	const out = new Uint8Array(text.length * 2);
	for (let i = 0; i < text.length; i++) {
		out[i * 2] = text.charCodeAt(i) >> 8;
		out[i * 2 + 1] = text.charCodeAt(i) & 0xff;
	}
	return out;
}

function nameTable(spec: FontSpec): Uint8Array {
	const records: Array<[number, string]> = [];
	if (spec.family) records.push([1, spec.family]);
	if (spec.subfamily) records.push([2, spec.subfamily]);
	if (spec.typographicFamily) records.push([16, spec.typographicFamily]);
	if (spec.typographicSubfamily) records.push([17, spec.typographicSubfamily]);

	const strings = records.map(([, text]) => utf16(text));
	const storage = 6 + records.length * 12;
	const size = storage + strings.reduce((sum, s) => sum + s.length, 0);
	const out = new Uint8Array(size);
	const view = new DataView(out.buffer);
	view.setUint16(2, records.length);
	view.setUint16(4, storage);
	let offset = 0;
	records.forEach(([id], i) => {
		const at = 6 + i * 12;
		view.setUint16(at, 3); // Windows
		view.setUint16(at + 2, 1); // Unicode BMP
		view.setUint16(at + 4, 0x409); // English (US)
		view.setUint16(at + 6, id);
		view.setUint16(at + 8, strings[i].length);
		view.setUint16(at + 10, offset);
		out.set(strings[i], storage + offset);
		offset += strings[i].length;
	});
	return out;
}

function os2Table(spec: FontSpec): Uint8Array {
	const out = new Uint8Array(78);
	const view = new DataView(out.buffer);
	view.setUint16(0, 4);
	view.setUint16(4, spec.weight ?? 400);
	view.setUint16(8, spec.fsType ?? 0);
	view.setUint16(62, spec.italic ? 1 : 0x40);
	return out;
}

function fvarTable([min, max]: [number, number]): Uint8Array {
	const out = new Uint8Array(16 + 20);
	const view = new DataView(out.buffer);
	view.setUint16(0, 1);
	view.setUint16(4, 16); // axes start
	view.setUint16(8, 1); // one axis
	view.setUint16(10, 20); // axis record size
	out.set([..."wght"].map((c) => c.charCodeAt(0)), 16);
	view.setInt32(20, min * 65536);
	view.setInt32(24, 400 * 65536);
	view.setInt32(28, max * 65536);
	return out;
}

function tables(spec: FontSpec): Table[] {
	const list: Table[] = [{ tag: "name", data: nameTable(spec) }];
	if (!spec.noOS2) list.push({ tag: "OS/2", data: os2Table(spec) });
	if (spec.axis) list.push({ tag: "fvar", data: fvarTable(spec.axis) });
	// Sfnt tables are sorted by tag.
	return list.sort((a, b) => (a.tag < b.tag ? -1 : 1));
}

const pad4 = (n: number): number => (n + 3) & ~3;
const writeTag = (out: Uint8Array, at: number, tag: string): void =>
	out.set([...tag].map((c) => c.charCodeAt(0)), at);

export function ttf(spec: FontSpec): ArrayBuffer {
	const list = tables(spec);
	let offset = 12 + list.length * 16;
	const size = list.reduce((sum, t) => sum + pad4(t.data.length), offset);
	const out = new Uint8Array(size);
	const view = new DataView(out.buffer);
	view.setUint32(0, 0x00010000);
	view.setUint16(4, list.length);
	list.forEach((table, i) => {
		const at = 12 + i * 16;
		writeTag(out, at, table.tag);
		view.setUint32(at + 8, offset);
		view.setUint32(at + 12, table.data.length);
		out.set(table.data, offset);
		offset += pad4(table.data.length);
	});
	return out.buffer;
}

export function woff(spec: FontSpec): ArrayBuffer {
	const list = tables(spec).map((t) => {
		const packed = deflateSync(t.data);
		// WOFF stores a table as is when compressing would not make it smaller.
		return { ...t, stored: packed.length < t.data.length ? new Uint8Array(packed) : t.data };
	});
	let offset = 44 + list.length * 20;
	const size = list.reduce((sum, t) => sum + pad4(t.stored.length), offset);
	const out = new Uint8Array(size);
	const view = new DataView(out.buffer);
	writeTag(out, 0, "wOFF");
	view.setUint32(4, 0x00010000);
	view.setUint32(8, size);
	view.setUint16(12, list.length);
	list.forEach((table, i) => {
		const at = 44 + i * 20;
		writeTag(out, at, table.tag);
		view.setUint32(at + 4, offset);
		view.setUint32(at + 8, table.stored.length);
		view.setUint32(at + 12, table.data.length);
		out.set(table.stored, offset);
		offset += pad4(table.stored.length);
	});
	return out.buffer;
}

const KNOWN: Record<string, number> = { name: 5, "OS/2": 6, fvar: 47 };

function base128(value: number): number[] {
	const bytes = [value & 0x7f];
	for (value = Math.floor(value / 128); value > 0; value = Math.floor(value / 128)) {
		bytes.unshift((value & 0x7f) | 0x80);
	}
	return bytes;
}

/**
 * A WOFF2 file. `customTag` writes the name table's tag out in full instead of as its
 * one-byte index, as an encoder may for any table.
 */
export function woff2(spec: FontSpec, options: { customTag?: boolean } = {}): ArrayBuffer {
	const list = tables(spec);
	const directory: number[] = [];
	for (const table of list) {
		if (options.customTag && table.tag === "name") {
			directory.push(63, ...[..."name"].map((c) => c.charCodeAt(0)));
		} else {
			directory.push(KNOWN[table.tag]); // transform version 0: stored as is
		}
		directory.push(...base128(table.data.length));
	}
	const joined = new Uint8Array(list.reduce((sum, t) => sum + t.data.length, 0));
	let at = 0;
	for (const table of list) {
		joined.set(table.data, at);
		at += table.data.length;
	}
	const compressed = new Uint8Array(brotliCompressSync(joined));

	const size = 48 + directory.length + compressed.length;
	const out = new Uint8Array(size);
	const view = new DataView(out.buffer);
	writeTag(out, 0, "wOF2");
	view.setUint32(4, 0x00010000);
	view.setUint32(8, size);
	view.setUint16(12, list.length);
	view.setUint32(20, compressed.length);
	out.set(directory, 48);
	out.set(compressed, 48 + directory.length);
	return out.buffer;
}
