import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";
import { createHash } from "crypto";
import { SAMPLES_ROOT, SampleFile, cleanFolder, planSamples, sampleFileUrl, sha256Hex } from "../src/samples";
import { SAMPLES_ROOT as BUILD_ROOT, sampleFiles } from "../scripts/sample-files.mjs";
import { parseBundle } from "../src/bundle";

const text = (entry: SampleFile): string => new TextDecoder().decode(entry.data);

describe("sample downloads", () => {
	it("come from the repository as tagged for the version", () => {
		expect(sampleFileUrl("2.2.0", `${SAMPLES_ROOT}/Attachments/photos/moon.jpg`)).toBe(
			"https://raw.githubusercontent.com/Aventhar/anvil-layouts/2.2.0/examples/Anvil-Layouts%20Examples/Attachments/photos/moon.jpg"
		);
	});

	it("are checked by SHA-256, as the build writes it", async () => {
		const data = new TextEncoder().encode("abc");
		expect(await sha256Hex(data.buffer)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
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
	const entries = (): SampleFile[] =>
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
	const files = walk(root).filter((path) => !path.split(/[\\/]/).pop()?.startsWith("."));
	const entries: SampleFile[] = files.map((path) => ({
		path: `${SAMPLES_ROOT}/${relative(root, path).split("\\").join("/")}`,
		data: new Uint8Array(readFileSync(path)),
	}));
	const notes = entries.filter((e) => e.path.endsWith(".md"));

	it("are each fingerprinted by the build, in a fixed order", () => {
		const built = sampleFiles(join(__dirname, "..", "examples")) as Array<[string, string]>;
		expect(BUILD_ROOT).toBe(SAMPLES_ROOT);
		expect(built.map(([path]) => path)).toEqual(entries.map((e) => e.path).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
		const byPath = new Map(built);
		for (const entry of entries) {
			expect(byPath.get(entry.path)).toBe(createHash("sha256").update(entry.data).digest("hex"));
		}
	});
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
		expect(ids.length).toBe(5);
		expect(new Set(used)).toEqual(new Set(ids));
	});

	it("install anywhere", () => {
		const plan = planSamples(entries, "Somewhere Else");
		const all = [...plan.notes.map(text), ...plan.layouts].join("\n");
		expect(all).not.toContain(`${SAMPLES_ROOT}/`);
		expect(plan.layouts).toHaveLength(5);
		for (const layout of plan.layouts) parseBundle(layout);
	});
});
