import { describe, expect, it } from "vitest";
import { copyStyle, pasteStyle, styleKeyApplies } from "../src/editor/style-copy";
import { Block } from "../src/types";

const block = (type: Block["type"], more: Partial<Block> = {}) => ({ id: type, type, ...more }) as Block;

describe("styleKeyApplies", () => {
	it("keeps picture settings to images and line settings to dividers", () => {
		expect(styleKeyApplies("imageFit", "image")).toBe(true);
		expect(styleKeyApplies("imageFit", "markdown")).toBe(false);
		expect(styleKeyApplies("dividerStyle", "divider")).toBe(true);
		expect(styleKeyApplies("dividerStyle", "heading")).toBe(false);
	});

	it("keeps text settings off images and dividers", () => {
		expect(styleKeyApplies("lineHeight", "markdown")).toBe(true);
		expect(styleKeyApplies("lineHeight", "image")).toBe(false);
		expect(styleKeyApplies("textShadow", "divider")).toBe(false);
	});

	it("knows the special cases", () => {
		expect(styleKeyApplies("dropCap", "markdown")).toBe(true);
		expect(styleKeyApplies("dropCap", "heading")).toBe(false);
		expect(styleKeyApplies("labelColor", "container")).toBe(false);
		expect(styleKeyApplies("pageAlign", "container")).toBe(false);
		expect(styleKeyApplies("padding", "divider")).toBe(true);
	});
});

describe("copying and pasting a style", () => {
	it("copies the look without where the block sits", () => {
		const source = block("markdown", { style: { color: "red", pageAlign: "center" }, savedStyle: "card" });
		const copied = copyStyle(source);
		expect(copied).toEqual({ style: { color: "red" }, from: "markdown", savedStyle: "card" });
		copied.style.color = "blue";
		expect(source.style?.color).toBe("red");
	});

	it("replaces the target's look, keeps its placement, and reports what it left out", () => {
		const target = block("image", { style: { margin: "4px", pageAlign: "right" } });
		const skipped = pasteStyle({ style: { padding: "2px", lineHeight: "1.5" }, from: "x" }, target);
		expect(target.style).toEqual({ padding: "2px", pageAlign: "right" });
		expect(skipped).toEqual(["lineHeight"]);
	});

	it("links the target to the source's saved style, or unlinks it", () => {
		const target = block("markdown", { savedStyle: "old" });
		pasteStyle({ style: {}, from: "x", savedStyle: "card" }, target);
		expect(target.savedStyle).toBe("card");
		pasteStyle({ style: {}, from: "x" }, target);
		expect(target.savedStyle).toBeUndefined();
		expect(target.style).toBeUndefined();
	});
});
