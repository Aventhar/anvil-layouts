import { describe, expect, it } from "vitest";
import { renameTargets, rewriteBlockKeys, rewriteBlockKeysFor } from "../src/rename";
import { syncBlockList } from "../src/reorder";
import { layout, nested, text } from "./support/layouts";

const FENCE = "```anvil-layouts";
const note = (...body: string[]): string => [FENCE, "layout: rc", ...body, "```"].join("\n");
const renames = (...pairs: Array<[string, string]>) => new Map(pairs);

describe("renaming blocks in notes", () => {
	it("renames the key and nothing else", () => {
		const result = rewriteBlockKeys(note("blocks:", "  a: Text # kept", "  b: |", "    a: not a key"), "rc", renames(["a", "x"]));
		expect(result).toMatchObject({ count: 1, conflicts: 0 });
		expect(result.text).toBe(note("blocks:", "  x: Text # kept", "  b: |", "    a: not a key"));
	});

	it("finds a list whose blocks: line has a comment", () => {
		const result = rewriteBlockKeys(note("blocks: # mine", "  a: Text"), "rc", renames(["a", "x"]));
		expect(result.text).toBe(note("blocks: # mine", "  x: Text"));
	});

	it("renames inside a list written on one line", () => {
		const result = rewriteBlockKeys(note("blocks: {a: One, b: Two}"), "rc", renames(["a", "x"]));
		expect(result.text).toBe(note("blocks:", "  x: One", "  b: Two"));
	});

	it("won't make a key the note already has", () => {
		const before = note("blocks:", "  a: A", "  b: B");
		const result = rewriteBlockKeys(before, "rc", renames(["a", "b"]));
		expect(result).toMatchObject({ text: before, count: 0, conflicts: 1 });
	});

	it("swaps two names", () => {
		const result = rewriteBlockKeys(note("blocks:", "  a: A", "  b: B"), "rc", renames(["a", "b"], ["b", "a"]));
		expect(result.text).toBe(note("blocks:", "  b: A", "  a: B"));
	});

	it("keeps a comment written before the first entry", () => {
		const result = rewriteBlockKeys(note("blocks:", "  # my notes", "  a: A"), "rc", renames(["a", "x"]));
		expect(result.text).toBe(note("blocks:", "  # my notes", "  x: A"));
	});

	it("renames in other layouts' blocks too, each with its own renames", () => {
		const content = [note("blocks:", "  a: A"), "", FENCE, "layout: outer", "blocks:", "  a: A", "```"].join("\n");
		const result = rewriteBlockKeysFor(content, new Map([["outer", renames(["a", "y"])]]));
		expect(result.text).toBe([note("blocks:", "  a: A"), "", FENCE, "layout: outer", "blocks:", "  y: A", "```"].join("\n"));
	});
});

describe("which layouts a rename reaches", () => {
	const inner = layout("inner", [text("notes")]);
	const outer = layout("outer", [nested("n", "inner")]);
	const outermost = layout("outermost", [nested("o", "outer")]);
	const ownsName = layout("owns", [nested("n", "inner"), text("summary")]);
	const unrelated = layout("other", [text("notes")]);

	it("reaches every layout nesting it, at any depth", () => {
		const targets = renameTargets(inner, renames(["notes", "summary"]), [inner, outer, outermost, unrelated]);
		expect(Array.from(targets.keys()).sort()).toEqual(["inner", "outer", "outermost"]);
	});

	it("skips a layout with a block of its own under either name", () => {
		const targets = renameTargets(inner, renames(["notes", "summary"]), [inner, ownsName]);
		expect(targets.has("owns")).toBe(false);
	});
});

describe("saving a layout", () => {
	it("keeps a comment written before the first entry", () => {
		const out = syncBlockList(note("blocks:", "  # my notes", "  b: B", "  a: A"), "rc", [{ id: "a" }, { id: "b" }]).text;
		expect(out).toBe(note("blocks:", "  # my notes", "  a: A", "  b: B"));
	});
});
