import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { entryLines, fenceSource, fillableBlocks, findLayoutFence, setBlockTexts } from "../src/fill-in";
import { Block } from "../src/types";
import { layout, nested, text } from "./support/layouts";

const fenced = (body: string, indent = ""): string =>
	["# Note", "", `${indent}\`\`\`forge-layouts`, ...body.split("\n").map((l) => (l ? indent + l : l)), `${indent}\`\`\``, "", "After."].join("\n");

/** The note's typed text, read back the way the renderer reads it. */
const typed = (note: string, layoutId = "card"): Record<string, unknown> => {
	const lines = note.split("\n");
	const fence = findLayoutFence(lines, layoutId);
	if (!fence) throw new Error("no fence");
	return (parse(fenceSource(lines, fence)) as { blocks?: Record<string, unknown> }).blocks ?? {};
};

describe("which blocks a note can fill in", () => {
	const bound = (id: string, more: object) => ({ id, type: "markdown", content: more }) as Block;
	const inner = layout("inner", [text("inner_text")], { name: "Inner" });
	const card = layout("card", [
		text("intro"),
		bound("title", { source: "property", property: "title" }),
		bound("summary", { source: "property", property: "summary", fallback: "literal" }),
		nested("nest", "inner"),
		nested("self", "card"),
	]);
	const lookup = (id: string) => (id === "inner" ? inner : id === "card" ? card : undefined);

	it("lists free text, bound blocks that fall back to it, and nested layouts' blocks", () => {
		const found = fillableBlocks(card, lookup);
		expect(found.map((f) => f.block.id)).toEqual(["intro", "summary", "inner_text"]);
		expect(found[1].fallbackFor).toBe("the “summary” property");
		expect(found[2].nestedIn).toBe("Inner");
	});
});

describe("writing a value", () => {
	const roundTrip = (value: string) => {
		const yaml = ["blocks:", ...entryLines("b", value, "  ")].join("\n");
		return (parse(yaml) as { blocks: { b: string } }).blocks.b;
	};

	const values = [
		"Plain words",
		"Genus: Quercus",
		"# Not a heading key",
		"- not a list",
		"true",
		"42",
		"3.14",
		"null",
		'Has "quotes" and \\ backslash',
		"Ends with space ",
		"*bold*",
		"[link](x)",
		"emoji 🌙 and accents é",
		"Line one\nLine two",
		"Para one\n\nPara two",
		"  indented first line\nsecond",
		"- one\n- two\n- three",
		"```\ncode\n```",
	];
	for (const value of values) {
		it(JSON.stringify(value), () => {
			const back = roundTrip(value);
			// A multi-line block keeps a final newline; the renderer trims it.
			expect(String(back).replace(/\n$/, "")).toBe(value);
		});
	}
});

describe("setBlockTexts", () => {
	const order = ["title", "intro", "body", "outro"];

	it("replaces one entry and leaves everything else exactly as it was", () => {
		const note = fenced(
			[
				"layout: card",
				"blocks:",
				"  title: # Property > title",
				"  intro: Old intro",
				"  body: |",
				"    Kept body",
				"    over two lines",
				"",
				"  unknown_block: kept too",
			].join("\n")
		);
		const { text, changed } = setBlockTexts(note, "card", { intro: "New: intro" }, order);
		expect(changed).toBe(true);
		expect(text).toBe(note.replace("  intro: Old intro", '  intro: "New: intro"'));
		expect(typed(text)).toMatchObject({ intro: "New: intro", body: "Kept body\nover two lines\n" });
	});

	it("adds a new entry in the layout's order", () => {
		const note = fenced(["layout: card", "blocks:", "  title: # Property > title", "  outro: Bye"].join("\n"));
		const { text } = setBlockTexts(note, "card", { intro: "Hello\nthere" }, order);
		const lines = text.split("\n");
		expect(lines.indexOf("  intro: |")).toBe(lines.indexOf("  title: # Property > title") + 1);
		expect(typed(text)).toEqual({ title: null, intro: "Hello\nthere\n", outro: "Bye" });
	});

	it("creates the list when there is none, and replaces an empty inline one", () => {
		expect(typed(setBlockTexts(fenced("layout: card"), "card", { intro: "Hi" }, order).text)).toEqual({ intro: "Hi" });
		const inline = setBlockTexts(fenced("layout: card\nblocks: {}"), "card", { intro: "Hi" }, order).text;
		expect(inline).toContain("blocks:\n  intro: Hi");
		expect(typed(inline)).toEqual({ intro: "Hi" });
	});

	it("removes an entry that was cleared, but not a property comment", () => {
		const note = fenced(["layout: card", "blocks:", "  title: # Property > title", "  intro: Gone soon"].join("\n"));
		const { text } = setBlockTexts(note, "card", { intro: "", title: undefined }, order);
		expect(text).not.toContain("Gone soon");
		expect(text).toContain("title: # Property > title");
	});

	it("reports no change when nothing differs", () => {
		const note = fenced(["layout: card", "blocks:", "  intro: Same"].join("\n"));
		expect(setBlockTexts(note, "card", { intro: "Same" }, order).changed).toBe(false);
	});

	it("writes into the block on the given line when a note has two", () => {
		const note = [
			"```forge-layouts", "layout: card", "blocks:", "  intro: First", "```",
			"",
			"```forge-layouts", "layout: card", "blocks:", "  intro: Second", "```",
		].join("\n");
		const { text } = setBlockTexts(note, "card", { intro: "Changed" }, order, 6);
		expect(text).toContain("intro: First");
		expect(text).toContain("intro: Changed");
		expect(text).not.toContain("Second");
	});

	it("keeps a block indented inside a list item intact", () => {
		const note = fenced(["layout: card", "blocks:", "  intro: Old"].join("\n"), "    ");
		const { text } = setBlockTexts(note, "card", { body: "Two\nlines" }, order);
		expect(text).toContain("      body: |\n        Two\n        lines");
		expect(typed(text)).toEqual({ intro: "Old", body: "Two\nlines\n" });
	});

	it("leaves other layouts' blocks alone", () => {
		const note = fenced("layout: other\nblocks:\n  intro: Theirs");
		expect(setBlockTexts(note, "card", { intro: "Mine" }, order).changed).toBe(false);
	});
});
