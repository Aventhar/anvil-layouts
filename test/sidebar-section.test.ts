import { describe, expect, it } from "vitest";
import { noteBlocks, switchLayout } from "../src/sidebar-section";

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
