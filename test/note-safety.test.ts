// Cases where a note's own text was lost, garbled or written into the wrong place.
// Each one was found in review, and each test reproduces it.
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { planImport } from "../src/bundle";
import { codeLines, findFences, withoutLayoutBlocks } from "../src/fences";
import { fenceSource, findLayoutFence, setBlockTexts } from "../src/fill-in";
import { foldSections } from "../src/fold";
import { syncBlockList } from "../src/reorder";
import { noteBlocks } from "../src/renderer";
import { planStyleImport } from "../src/saved-styles";
import { Block } from "../src/types";
import { entryLines } from "../src/yaml-text";
import { layout, text } from "./support/layouts";

const FENCE = "```anvil-layouts";

/** The note's text as YAML would read it, from the first layout block. */
function blocksOf(note: string): unknown {
	const lines = note.split("\n");
	const fence = findFences(lines)[0];
	return (parse(fenceSource(lines, fence)) as { blocks?: unknown }).blocks;
}

describe("a blocks: list written on one line", () => {
	const note = [FENCE, "layout: rc", "blocks: {title: Roast Chicken, intro: Hello}", "```"].join("\n");

	it("keeps its entries when Fill in adds one", () => {
		const { text: out, changed } = setBlockTexts(note, "rc", { method: "Bake it" }, ["title", "intro", "method"]);
		expect(changed).toBe(true);
		expect(blocksOf(out)).toEqual({ title: "Roast Chicken", intro: "Hello", method: "Bake it" });
	});

	it("keeps its entries when the layout is saved", () => {
		const { text: out } = syncBlockList(note, "rc", [{ id: "title" }, { id: "intro" }, { id: "hp", property: "hp" }]);
		expect(blocksOf(out)).toEqual({ title: "Roast Chicken", intro: "Hello", hp: null });
	});

	it("keeps its entries when sections are folded in", () => {
		const section: Block = {
			id: "notes",
			type: "markdown",
			content: { source: "section", heading: "Notes", fallback: "literal" },
		};
		const withSection = `${note}\n\n## Notes\nWarm plates.\n`;
		const result = foldSections(withSection, () => layout("rc", [section]));
		expect(result.folded).toHaveLength(1);
		expect(blocksOf(result.text)).toEqual({
			title: "Roast Chicken",
			intro: "Hello",
			notes: "Warm plates.\n",
		});
	});

	it("keeps a comment written after blocks:", () => {
		const commented = [FENCE, "layout: rc", "blocks: # mine", "  title: A", "```"].join("\n");
		const { text: out } = setBlockTexts(commented, "rc", { intro: "B" }, ["title", "intro"]);
		expect(out).toContain("blocks: # mine");
		expect(blocksOf(out)).toEqual({ title: "A", intro: "B" });
	});

	it("is left alone when it can't be read as entries", () => {
		const odd = [FENCE, "layout: rc", "blocks: [title, intro]", "```"].join("\n");
		expect(setBlockTexts(odd, "rc", { title: "X" }, ["title"])).toMatchObject({ changed: false, refused: true });
		expect(syncBlockList(odd, "rc", [{ id: "hp", property: "hp" }]).text).toBe(odd);
	});
});

describe("text Fill in writes", () => {
	const roundTrip = (value: string): unknown =>
		(parse(["blocks:", ...entryLines("b", value, "  ")].join("\n")) as { blocks: { b: unknown } }).blocks.b;

	it.each(["Ingredients:", "0x1F", "0o17", ".inf", "2024-01-01", "12:30", "y", "-5"])(
		"reads back %s as the same text",
		(value) => expect(roundTrip(value)).toBe(value)
	);

	it("keeps lines that start indented after a blank first line", () => {
		const value = "\n  indented\nflush";
		expect(roundTrip(value)).toBe(`${value}\n`);
	});

	it("can hold a code block without closing the layout block", () => {
		const note = [FENCE, "layout: rc", "blocks:", "  title: Roast", "```"].join("\n");
		const method = "Before\n```dataview\nLIST\n```\nAfter";
		const once = setBlockTexts(note, "rc", { method }, ["method", "title"]).text;
		// The next edit still finds the whole block, so title is replaced, not repeated.
		const twice = setBlockTexts(once, "rc", { title: "Duck" }, ["method", "title"]).text;
		expect(findFences(twice.split("\n"))).toHaveLength(1);
		expect(blocksOf(twice)).toEqual({ method: `${method}\n`, title: "Duck" });
	});
});

describe("two blocks of the same layout", () => {
	const note = [FENCE, "layout: rc", "blocks:", "  title: A", "```", "", FENCE, "layout: rc", "blocks:", "  title: B", "```"].join("\n");

	it("are never guessed between", () => {
		const lines = note.split("\n");
		expect(findLayoutFence(lines, "rc", 99)).toBeNull();
		expect(findLayoutFence(lines, "rc")).toBeNull();
		expect(findLayoutFence(lines, "rc", 6)?.start).toBe(7);
		expect(setBlockTexts(note, "rc", { title: "NEW" }, ["title"], 99).changed).toBe(false);
	});

	it("leaves a single block found without a line number", () => {
		const one = [FENCE, "layout: rc", "```"];
		expect(findLayoutFence(one, "rc")?.start).toBe(1);
	});
});

describe("folding sections", () => {
	const section: Block = {
		id: "notes",
		type: "markdown",
		content: { source: "section", heading: "Notes", fallback: "literal" },
	};
	const lookup = () => layout("rc", [section]);

	it("doesn't take a comment in a code block for a heading", () => {
		const note = [
			"---",
			"# not a heading either",
			"---",
			FENCE,
			"layout: rc",
			"```",
			"",
			"## Notes",
			"```bash",
			"# Notes",
			"make all",
			"```",
			"",
			"## Next",
			"more",
		].join("\n");
		const result = foldSections(note, lookup);
		expect(result.folded).toHaveLength(1);
		expect(blocksOf(result.text.split("\n").slice(3).join("\n"))).toEqual({
			notes: "```bash\n# Notes\nmake all\n```\n",
		});
		expect(result.text).toContain("## Next\nmore");
	});

	it("keeps a section whose first line is indented", () => {
		const note = [FENCE, "layout: rc", "```", "", "## Notes", "    indented code", "Then prose."].join("\n");
		const result = foldSections(note, lookup);
		expect(blocksOf(result.text)).toEqual({ notes: "    indented code\nThen prose.\n" });
	});

	it("marks code and frontmatter lines", () => {
		expect(codeLines(["---", "a: 1", "---", "text", "~~~", "# x", "~~~", "`` `a` ``"])).toEqual([
			true, true, true, false, true, true, true, false,
		]);
	});
});

describe("text drawn inside a layout", () => {
	it("draws no layout block of its own", () => {
		const section = ["Intro", FENCE, "layout: rc", "```", "Outro"].join("\n");
		expect(withoutLayoutBlocks(section)).toBe("Intro\nOutro");
		expect(withoutLayoutBlocks("```js\nx\n```")).toBe("```js\nx\n```");
	});

	it("takes numbers, flags, dates and lists as text", () => {
		expect(
			noteBlocks({ hp: 12, done: true, day: new Date("2024-01-01"), tags: ["a", 2], gone: null, t: "x" })
		).toEqual({ hp: "12", done: "true", day: "2024-01-01", tags: "- a\n- 2", t: "x" });
		expect(noteBlocks(["a"])).toBeUndefined();
	});
});

describe("importing over ids already taken", () => {
	it("doesn't put a renamed layout on top of another incoming one", () => {
		const plan = planImport([layout("a", [text("mine")])], {
			formatVersion: 1,
			primary: "",
			templates: { a: layout("a", [text("theirs-a")]), "a-imported": layout("a-imported", [text("theirs-b")]) },
		});
		const ids = plan.add.map((t) => t.id);
		expect(new Set(ids).size).toBe(2);
		expect(ids).toContain("a-imported");
	});

	it("doesn't put a renamed style on top of another incoming one", () => {
		const style = (id: string, color: string) => ({ id, name: id, style: { color } });
		const { add } = planStyleImport([style("s", "red")], [style("s", "blue"), style("s-imported", "green")]);
		expect(new Set(add.map((s) => s.id)).size).toBe(2);
	});
});
