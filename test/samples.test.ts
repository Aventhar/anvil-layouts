import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";
import { deflateRawSync } from "zlib";
import { SAMPLES_ROOT, ZipEntry, cleanFolder, planSamples, readZip } from "../src/samples";
import { parseBundle } from "../src/bundle";

/** A zip built in memory: each file stored or deflated, CRCs left at zero (unread). */
function zip(files: Array<{ path: string; text: string; deflate?: boolean }>): ArrayBuffer {
	const locals: Buffer[] = [];
	const centrals: Buffer[] = [];
	let offset = 0;
	for (const file of files) {
		const name = Buffer.from(file.path, "utf8");
		const raw = Buffer.from(file.text, "utf8");
		const data = file.deflate ? deflateRawSync(raw) : raw;
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(file.deflate ? 8 : 0, 8);
		local.writeUInt32LE(data.length, 18);
		local.writeUInt32LE(raw.length, 22);
		local.writeUInt16LE(name.length, 26);
		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(file.deflate ? 8 : 0, 10);
		central.writeUInt32LE(data.length, 20);
		central.writeUInt32LE(raw.length, 24);
		central.writeUInt16LE(name.length, 28);
		central.writeUInt32LE(offset, 42);
		locals.push(local, name, data);
		centrals.push(central, name);
		offset += local.length + name.length + data.length;
	}
	const directory = Buffer.concat(centrals);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(files.length, 8);
	end.writeUInt16LE(files.length, 10);
	end.writeUInt32LE(directory.length, 12);
	end.writeUInt32LE(offset, 16);
	const all = Buffer.concat([...locals, directory, end]);
	return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength);
}

const text = (entry: ZipEntry): string => new TextDecoder().decode(entry.data);

describe("readZip", () => {
	it("reads stored and deflated files, and leaves folders out", async () => {
		const entries = await readZip(
			zip([
				{ path: "A/", text: "" },
				{ path: "A/one.md", text: "plain" },
				{ path: "A/two.md", text: "squeezed ".repeat(50), deflate: true },
			])
		);
		expect(entries.map((e) => e.path)).toEqual(["A/one.md", "A/two.md"]);
		expect(text(entries[0])).toBe("plain");
		expect(text(entries[1])).toBe("squeezed ".repeat(50));
	});

	it("refuses something that is not a zip", async () => {
		await expect(readZip(new TextEncoder().encode("<html>Not found</html>").buffer)).rejects.toThrow(
			/not a readable zip/
		);
	});
});

describe("cleanFolder", () => {
	it("trims and normalizes", () => {
		expect(cleanFolder("  /Samples/ Forge \\ ")).toBe("Samples/Forge");
		expect(cleanFolder("   ")).toBe("");
		expect(cleanFolder("../outside")).toBe("");
	});
});

describe("planSamples", () => {
	const entries = (): ZipEntry[] =>
		[
			[`${SAMPLES_ROOT}/Note.md`, `image: ${SAMPLES_ROOT}/Attachments/a.svg\n[[Other]]`],
			[`${SAMPLES_ROOT}/Attachments/a.svg`, `<svg/>`],
			[
				`${SAMPLES_ROOT}/Layout Imports/L.layout.json`,
				JSON.stringify({ value: `${SAMPLES_ROOT}/Attachments/a.svg` }),
			],
			[`${SAMPLES_ROOT}/../escape.md`, "no"],
			["Elsewhere/stray.md", "no"],
		].map(([path, body]) => ({ path, data: new TextEncoder().encode(body) }));

	it("points every sample path at the chosen folder", () => {
		const plan = planSamples(entries(), "Library/Samples/");
		expect(plan.files.map((f) => f.path)).toEqual(["Library/Samples/Attachments/a.svg"]);
		expect(plan.notes.map((f) => f.path)).toEqual(["Library/Samples/Note.md"]);
		expect(text(plan.notes[0])).toBe("image: Library/Samples/Attachments/a.svg\n[[Other]]");
		expect(JSON.parse(plan.layouts[0])).toEqual({ value: "Library/Samples/Attachments/a.svg" });
	});

	it("keeps JSON valid whatever the folder is called", () => {
		const plan = planSamples(entries(), 'My "quoted" folder');
		expect((JSON.parse(plan.layouts[0]) as { value: string }).value).toBe('My "quoted" folder/Attachments/a.svg');
	});

	it("needs a folder", () => {
		expect(() => planSamples(entries(), " / ")).toThrow(/Choose a folder/);
	});
});

/** The samples as they ship, from the repository's examples folder. */
describe("the published samples", () => {
	const root = join(__dirname, "..", "examples", SAMPLES_ROOT);
	const walk = (dir: string): string[] =>
		readdirSync(dir).flatMap((name) => {
			const path = join(dir, name);
			return statSync(path).isDirectory() ? walk(path) : [path];
		});
	const files = walk(root).filter((path) => !path.endsWith(".DS_Store"));
	const entries: ZipEntry[] = files.map((path) => ({
		path: `${SAMPLES_ROOT}/${relative(root, path).split("\\").join("/")}`,
		data: new Uint8Array(readFileSync(path)),
	}));
	const notes = entries.filter((e) => e.path.endsWith(".md"));
	const layouts = entries.filter((e) => e.path.endsWith(".layout.json"));

	it("open each layout block on a line of its own", () => {
		for (const note of notes) {
			for (const line of text(note).split("\n").filter((l) => l.startsWith("```"))) {
				expect(line, note.path).toMatch(/^```(anvil-layouts)?$/);
			}
		}
	});

	it("name only files that ship with them", () => {
		const pattern = new RegExp(`${SAMPLES_ROOT}/[^"\\n)|\\]]+`, "g");
		for (const entry of [...notes, ...layouts]) {
			for (const ref of text(entry).match(pattern) ?? []) {
				expect(existsSync(join(root, "..", ref.trim())), `${entry.path} → ${ref}`).toBe(true);
			}
		}
	});

	it("are layouts the plugin can import, used by the notes", () => {
		const ids = layouts.flatMap((l) => Object.keys(parseBundle(text(l)).templates));
		const used = notes.flatMap((n) =>
			Array.from(text(n).matchAll(/^```anvil-layouts\nlayout: (\S+)/gm), (m) => m[1])
		);
		expect(ids.length).toBe(4);
		expect(new Set(used)).toEqual(new Set(ids));
	});

	it("install anywhere", () => {
		const plan = planSamples(entries, "Somewhere Else");
		const all = [...plan.notes.map(text), ...plan.layouts].join("\n");
		expect(all).not.toContain(`${SAMPLES_ROOT}/`);
		expect(plan.layouts).toHaveLength(4);
		for (const layout of plan.layouts) parseBundle(layout);
	});
});
