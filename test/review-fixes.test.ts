// The last review's smaller findings, each reproduced.
import { describe, expect, it } from "vitest";
import { rewritePropertyComment } from "../src/bindings";
import { parseBundle } from "../src/bundle";
import { relinkLayouts } from "../src/fences";
import { readPath } from "../src/property-path";
import { SAMPLES_ROOT, planSamples } from "../src/samples";

const FENCE = "```anvil-layouts";

describe("property names every object has", () => {
	it("read as missing unless the note has them", () => {
		expect(readPath({}, "constructor")).toBeUndefined();
		expect(readPath({}, "toString")).toBeUndefined();
		expect(readPath({ saves: {} }, "saves.valueOf")).toBeUndefined();
		expect(readPath({ constructor: "Mine" }, "constructor")).toBe("Mine");
	});
});

describe("the property comment", () => {
	it("leaves a comment of the user's own below it", () => {
		const note = [FENCE, "layout: rc", "# Reads note properties: title", "# my own note", "blocks:", "```"].join("\n");
		const { text } = rewritePropertyComment(note, "rc", []);
		expect(text).toBe([FENCE, "layout: rc", "# my own note", "blocks:", "```"].join("\n"));
	});
});

describe("an export", () => {
	const bundle = (extra: object) =>
		JSON.stringify({
			formatVersion: 4,
			primary: "",
			templates: { a: { id: "a", name: "A", schemaVersion: 1, root: { id: "root", type: "container" } } },
			...extra,
		});

	it("is refused whole when any part is malformed", () => {
		expect(() => parseBundle(bundle({ templates: { a: { id: "a" } } }))).toThrow(/layouts/);
		expect(() => parseBundle(bundle({ fonts: [{ family: "X", weight: "400" }] }))).toThrow(/fonts/);
		expect(() => parseBundle(bundle({ styles: [{ id: "s", name: "S" }] }))).toThrow(/styles/);
		expect(() => parseBundle(bundle({ images: [{ file: 3, data: "", refs: [] }] }))).toThrow(/pictures/);
	});

	it("is read when well formed", () => {
		expect(() => parseBundle(bundle({}))).not.toThrow();
	});

	it("says what it isn't with the right article", () => {
		expect(() => parseBundle("{}")).toThrow("an Anvil-Layouts export");
	});
});

describe("the samples", () => {
	it("can't reach outside their folder with backslashes", () => {
		const data = new TextEncoder().encode("x");
		const plan = planSamples(
			[
				{ path: `${SAMPLES_ROOT}/x\\..\\..\\evil.md`, data },
				{ path: `${SAMPLES_ROOT}/ok.md`, data },
				{ path: `${SAMPLES_ROOT}/Layout Imports/a.layout.json`, data: new TextEncoder().encode("{}") },
			],
			"Samples"
		);
		expect(plan.notes.map((n) => n.path)).toEqual(["Samples/ok.md"]);
	});

	it("notes point at a sample kept under a new name", () => {
		const note = ["Intro", FENCE, "layout: recipe-card", "blocks:", "  layout: not this", "```"].join("\n");
		expect(relinkLayouts(note, new Map([["recipe-card", "recipe-card-imported"]]))).toBe(
			["Intro", FENCE, "layout: recipe-card-imported", "blocks:", "  layout: not this", "```"].join("\n")
		);
	});
});
