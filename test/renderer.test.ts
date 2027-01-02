import { describe, expect, it } from "vitest";
import {
	backgroundLayers,
	gradientImage,
	isSvgSource,
	labelPlacement,
	linkTarget,
	listItems,
	listMarkdown,
	propertyText,
	stripEmbedSyntax,
	withInlineLabel,
} from "../src/renderer";

describe("gradients and background layers", () => {
	it("draws a gradient only when a color is set", () => {
		expect(gradientImage({})).toBeNull();
		expect(gradientImage({ gradientFrom: "red" })).toBe("linear-gradient(to bottom, red, transparent)");
		expect(gradientImage({ gradientFrom: "red", gradientTo: "blue", gradientDirection: "radial" })).toBe(
			"radial-gradient(red, blue)"
		);
	});

	it("has no layers for a plain block", () => {
		expect(backgroundLayers(null, {})).toBeNull();
	});

	it("keeps a lone picture's CSS as it always was", () => {
		expect(backgroundLayers("a.png", { backgroundSize: "cover" })).toEqual({
			image: `url("a.png")`,
			size: "cover",
			position: undefined,
			repeat: undefined,
			blend: undefined,
		});
	});

	it("stacks the dim wash, the picture and the gradient, each list in that order", () => {
		const layers = backgroundLayers(`a "b".png`, {
			backgroundDim: 40,
			backgroundSize: "cover",
			gradientFrom: "red",
			gradientTo: "blue",
		});
		expect(layers?.image).toBe(
			`linear-gradient(rgba(0, 0, 0, 0.4), rgba(0, 0, 0, 0.4)), url("a %22b%22.png"), linear-gradient(to bottom, red, blue)`
		);
		expect(layers?.size).toBe("100% 100%, cover, auto");
		expect(layers?.repeat).toBe("no-repeat, repeat, no-repeat");
		expect(layers?.blend).toBeUndefined();
	});

	it("clamps the dim and only blends when asked", () => {
		const layers = backgroundLayers("a.png", {
			backgroundDim: 250,
			backgroundDimTone: "light",
			backgroundBlend: "multiply",
		});
		expect(layers?.image).toContain("rgba(255, 255, 255, 1)");
		expect(layers?.blend).toBe("normal, multiply");
	});
});

describe("pictures", () => {
	it("reduces embeds and links to a bare path", () => {
		expect(stripEmbedSyntax(" ![[cover.png|300]] ")).toBe("cover.png");
		expect(stripEmbedSyntax("[[art/cover.png]]")).toBe("art/cover.png");
		expect(stripEmbedSyntax("cover.png")).toBe("cover.png");
	});

	it("knows an SVG by its path or data URL", () => {
		expect(isSvgSource("app://x/icon.SVG?1234")).toBe(true);
		expect(isSvgSource("data:image/svg+xml;base64,AAAA")).toBe(true);
		expect(isSvgSource("photo.png")).toBe(false);
	});
});

describe("labels", () => {
	it("puts a label inline for one line, and on its own line for block markdown", () => {
		expect(labelPlacement("Ten", "")).toBe("none");
		expect(labelPlacement("Ten", "**Age**")).toBe("inline");
		expect(labelPlacement("- one\n- two", "Items")).toBe("block");
		expect(labelPlacement("# Big", "Title")).toBe("block");
		expect(labelPlacement("Ten", "## Age")).toBe("block");
	});

	it("wraps an inline label so it can be colored", () => {
		expect(withInlineLabel(" Ten ", " **Age** ")).toBe(`<span class="al-label">**Age**</span> Ten`);
	});
});

describe("a list in a line", () => {
	it("is bulleted unless it has something to go between its items", () => {
		expect(listMarkdown(["Aklo", "Common"])).toBe("- Aklo\n- Common");
		expect(listMarkdown(["Aklo", "Common"], ", ")).toBe("Aklo, Common");
		expect(listMarkdown(["Aklo", "Common"], "")).toBe("AkloCommon");
		expect(listMarkdown(["Aklo"], ", ")).toBe("Aklo");
	});

	it("keeps links and emphasis, and puts an item of several lines in one", () => {
		expect(listMarkdown(["[[Arcana|Arcana]] +28", "**Stealth** +20"], "; ")).toBe("[[Arcana|Arcana]] +28; **Stealth** +20");
		expect(listMarkdown(["one\n  two ", "three"], ", ")).toBe("one two, three");
		expect(listMarkdown(["one\ntwo", "three"])).toBe("- one\n  two\n- three");
	});

	it("leaves its label on the same line", () => {
		expect(labelPlacement(listMarkdown(["Aklo", "Common"], ", "), "Languages")).toBe("inline");
		expect(labelPlacement(listMarkdown(["Aklo", "Common"]), "Languages")).toBe("block");
	});

	it("stays bulleted with a group of values in it", () => {
		const items = listItems(["Claw", { name: "Bite" }]) ?? [];
		expect(listMarkdown(items, ", ")).toBe('- Claw\n- ```json\n  {\n    "name": "Bite"\n  }\n  ```');
	});
});

describe("one block per list item", () => {
	it("gives one item per entry, in order", () => {
		expect(listItems(["Animal", "Spider", "Venomous"])).toEqual(["Animal", "Spider", "Venomous"]);
	});

	it("turns numbers and yes/no values into text", () => {
		expect(listItems([3, true])).toEqual(["3", "true"]);
	});

	it("skips blank entries", () => {
		expect(listItems(["Animal", "", "  ", null, "Spider"])).toEqual(["Animal", "Spider"]);
	});

	it("does not repeat a single value, an empty list or a missing property", () => {
		expect(listItems("Animal")).toBeNull();
		expect(listItems([])).toBeNull();
		expect(listItems(["", null])).toBeNull();
		expect(listItems(undefined)).toBeNull();
	});

	it("shows a group inside a list as JSON", () => {
		expect(listItems([{ name: "Bite" }])).toEqual(['```json\n{\n  "name": "Bite"\n}\n```']);
		expect(propertyText("Bite")).toBe("Bite");
	});
});

describe("link targets", () => {
	it("keeps only the note a link points at", () => {
		expect(linkTarget("Golden Gate")).toBe("Golden Gate");
		expect(linkTarget("Golden Gate#History")).toBe("Golden Gate");
		expect(linkTarget("Golden Gate#^abc123")).toBe("Golden Gate");
		expect(linkTarget("folder/Golden Gate|the strait")).toBe("folder/Golden Gate");
		expect(linkTarget("#History")).toBe("");
	});
});
