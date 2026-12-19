import { describe, expect, it } from "vitest";
import { blockNames, noteBlocks, switchLayout, unknownEntries } from "../src/sidebar-section";
import { Block, LayoutTemplate } from "../src/types";

const note = ["# Oak", "", "```anvil-layouts", "layout: card", "blocks:", "  layout: prose, not a key", "```", "", "~~~anvil-layouts", "~~~"].join("\n");

describe("the Anvil sidebar's Layout section", () => {
	it("finds each layout block and the layout it names", () => {
		expect(noteBlocks(note)).toEqual([
			{ openLine: 2, layout: "card" },
			{ openLine: 8, layout: "" },
		]);
		expect(noteBlocks("No layout here.")).toEqual([]);
	});

	it("switches one block's layout, leaving the rest alone", () => {
		const changed = switchLayout(note, 2, "article");
		expect(changed).toContain("```anvil-layouts\nlayout: article\nblocks:\n  layout: prose, not a key\n```");
		expect(noteBlocks(changed ?? "")).toEqual([
			{ openLine: 2, layout: "article" },
			{ openLine: 8, layout: "" },
		]);
	});

	it("adds a layout line to a block without one", () => {
		const changed = switchLayout(note, 8, "card") ?? "";
		expect(changed.endsWith("~~~anvil-layouts\nlayout: card\n~~~")).toBe(true);
	});

	it("gives null for a block that isn't there", () => {
		expect(switchLayout(note, 5, "card")).toBeNull();
	});
});

describe("entries a layout doesn't show", () => {
	const block = (id: string, children: Block[] = [], extra: Partial<Block> = {}): Block => ({ id, type: "text", children, ...extra }) as Block;
	const layout = (id: string, root: Block): LayoutTemplate => ({ id, name: id, root }) as LayoutTemplate;
	const inner = layout("stats", block("root", [block("hp"), block("ac")]));
	const card = layout("card", block("root", [block("title"), block("body"), block("nest", [], { type: "templateRef", content: { templateId: "stats" } } as Partial<Block>)]));
	const get = (id: string): LayoutTemplate | undefined => [inner, card].find((l) => l.id === id);
	const text = (entries: string): string => ["Intro", "```anvil-layouts", "layout: card", "blocks:", entries, "```"].join("\n");

	it("knows the names of the layout's blocks and of the layouts it nests", () => {
		expect([...blockNames(card, get)].sort()).toEqual(["ac", "body", "hp", "nest", "root", "title"]);
	});

	it("finds the names nothing in the layout reads, in the order written", () => {
		const note = text("  title: Oak\n  heading: Old name\n  hp: 12\n  extra: |\n    more\n  summary: # Property > summary");
		expect(unknownEntries(note, 1, card, get)).toEqual(["heading", "extra"]);
		expect(unknownEntries(text("  title: Oak"), 1, card, get)).toEqual([]);
		expect(unknownEntries(note, 0, card, get)).toEqual([]);
	});

	it("reads a list written on one line, and leaves an unreadable one alone", () => {
		expect(unknownEntries(["```anvil-layouts", "layout: card", "blocks: {title: Oak, gone: x}", "```"].join("\n"), 0, card, get)).toEqual(["gone"]);
		expect(unknownEntries(["```anvil-layouts", "layout: card", "blocks: [a, b]", "```"].join("\n"), 0, card, get)).toEqual([]);
	});
});
