import { describe, expect, it } from "vitest";
import { appendLayoutBlock, layoutBlockLines } from "../src/insert-block";
import { Block, LayoutTemplate } from "../src/types";

const block = (id: string, extra: Partial<Block> = {}, children: Block[] = []): Block => ({ id, type: "text", children, ...extra }) as Block;
const card = {
	id: "card",
	name: "Card",
	root: block("root", {}, [
		block("title", { content: { source: "property", property: "name" } }),
		block("body", { content: { source: "literal" } }),
	]),
} as LayoutTemplate;
const plain = { id: "plain", name: "Plain", root: block("root", {}, [block("body", { content: { source: "literal" } })]) } as LayoutTemplate;

describe("a new layout block", () => {
	it("names the layout and lists the blocks that read a property, as comments", () => {
		expect(layoutBlockLines(card)).toEqual(["```anvil-layouts", "layout: card", "blocks:", "  title: # Property > name", "```"]);
		expect(layoutBlockLines(plain)).toEqual(["```anvil-layouts", "layout: plain", "blocks: {}", "```"]);
		expect(layoutBlockLines(undefined)).toEqual(["```anvil-layouts", "layout: ", "blocks: {}", "```"]);
	});

	it("goes at the end of a note, after one blank line", () => {
		expect(appendLayoutBlock("---\na: 1\n---\nText.\n\n\n", plain)).toBe("---\na: 1\n---\nText.\n\n```anvil-layouts\nlayout: plain\nblocks: {}\n```\n");
		expect(appendLayoutBlock("Text.", plain)).toBe("Text.\n\n```anvil-layouts\nlayout: plain\nblocks: {}\n```\n");
	});

	it("starts an empty note with a blank line, so the block doesn't show raw", () => {
		expect(appendLayoutBlock("", plain).startsWith("\n\n```anvil-layouts")).toBe(true);
	});
});
