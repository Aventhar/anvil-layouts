import { describe, expect, it } from "vitest";
import { noteBlocks } from "../src/sidebar-section";
import { fenceSource, pickLayoutBlock } from "../src/windows";

const F = "```";
const NOTE = [
	"# Quercus robur", // 0
	F + "anvil-layouts", // 1
	"show: [[Elsewhere]]", // 2
	F, // 3
	F + "anvil-layouts", // 4
	"layout: layout_card", // 5
	F, // 6
	"## Infobox", // 7
	F + "python", // 8
	"# not a heading", // 9
	F, // 10
	F + "anvil-layouts", // 11
	"layout: layout_box", // 12
	"blocks:", // 13
	"  intro: Text", // 14
	F, // 15
	"^facts", // 16
	"## Later", // 17
	"  " + F + "anvil-layouts", // 18
	"  layout: layout_late", // 19
	"  " + F, // 20
].join("\n");

const names: Record<string, string> = { layout_card: "Card", layout_box: "Infobox card", layout_late: "Late" };
const pick = (part: string): number | null => pickLayoutBlock(NOTE, part, (id) => names[id])?.start ?? null;

describe("which layout block a window shows", () => {
	it("is the first that isn't a window, with no part", () => {
		expect(pick("")).toBe(5);
	});

	it("is the first under a heading so named, within it", () => {
		expect(pick("Infobox")).toBe(12);
		expect(pick("later")).toBe(19);
		expect(pick("not a heading")).toBeNull();
	});

	it("is the one a block id marks", () => {
		expect(pick("^facts")).toBe(12);
		expect(pick("^nothing")).toBeNull();
	});

	it("is the first using a layout so named, or with that id", () => {
		expect(pick("Infobox card")).toBe(12);
		expect(pick("layout_card")).toBe(5);
		expect(pick("Card")).toBe(5);
	});

	it("gives the block's lines as Obsidian would, indent and all", () => {
		const fence = pickLayoutBlock(NOTE, "Later", (id) => names[id]);
		expect(fence && fenceSource(NOTE, fence)).toBe("layout: layout_late");
	});
});

describe("the sidebar's layout blocks", () => {
	it("leave windows out", () => {
		expect(noteBlocks(NOTE).map((b) => b.layout)).toEqual(["layout_card", "layout_box", "layout_late"]);
	});
});
