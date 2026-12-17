import { describe, expect, it } from "vitest";
import { PaletteColor, bakeColor, colorUses, currentColorsIn, missingColors, refreshFallbacks } from "../src/palette";
import { paletteReference } from "../src/kit";
import { layout, text } from "./support/layouts";

const accent: PaletteColor = { id: "accent", name: "Accent", value: "#b33" };
const ink: PaletteColor = { id: "ink", name: "Ink", value: "rgba(0, 0, 0, 0.8)" };

describe("palette references", () => {
	it("are written under the suite's name, with the color as the fallback", () => {
		expect(paletteReference(accent)).toBe("var(--anvil-color-accent, #b33)");
	});
});

describe("changing and deleting colors", () => {
	const build = () => ({
		templates: [
			layout("one", [
				text("a", { style: { color: paletteReference(accent), textShadow: `0 1px ${paletteReference(ink)}` } }),
				text("b", { style: { background: "#fff" } }),
			]),
			layout("two", [text("c")]),
		],
		styles: [{ id: "s", name: "S", style: { border: "1px solid var(--al-color-accent, #b33)" } }],
	});

	it("counts where a color is used, under either name", () => {
		const { templates, styles } = build();
		expect(colorUses(templates, styles, "accent")).toEqual({ settings: 2, layouts: ["one"] });
	});

	it("brings fallbacks up to date when a color changes", () => {
		const { templates, styles } = build();
		const changed = refreshFallbacks(templates, styles, { ...accent, value: "#0a0" });
		expect(changed).toEqual(["one"]);
		expect(templates[0].root.children?.[0].style?.color).toBe("var(--anvil-color-accent, #0a0)");
		expect(styles[0].style.border).toBe("1px solid var(--anvil-color-accent, #0a0)");
		expect(templates[0].root.children?.[0].style?.textShadow).toBe(`0 1px ${paletteReference(ink)}`);
	});

	it("writes the color itself in when it is deleted", () => {
		const { templates, styles } = build();
		bakeColor(templates, styles, accent);
		expect(templates[0].root.children?.[0].style?.color).toBe("#b33");
		expect(styles[0].style.border).toBe("1px solid #b33");
		expect(templates[0].root.children?.[0].style?.textShadow).toBe(`0 1px ${paletteReference(ink)}`);
	});

	it("brings old references up to date when saved", () => {
		const templates = [layout("old", [text("a", { style: { color: "var(--al-color-accent, #999)", background: "var(--al-color-gone, #123)" } })])];
		expect(currentColorsIn(templates, [], [accent])).toEqual(["old"]);
		expect(templates[0].root.children?.[0].style).toMatchObject({
			color: "var(--anvil-color-accent, #b33)",
			background: "var(--anvil-color-gone, #123)",
		});
		expect(currentColorsIn(templates, [], [accent])).toEqual([]);
	});

	it("finds colors an import names but the palette lacks", () => {
		const { templates, styles } = build();
		expect(missingColors(templates, styles, [accent])).toEqual([{ id: "ink", name: "Ink", value: "rgba(0, 0, 0, 0.8)" }]);
		expect(missingColors(templates, styles, [accent, ink])).toEqual([]);
	});

	it("counts and bakes the colors in style-by-value rules", () => {
		const block = text("pill");
		block.byValue = [{ is: "Rare", background: paletteReference(accent), borderColor: "var(--al-color-accent, #b33)" }];
		const templates = [layout("rules", [block])];
		expect(colorUses(templates, [], "accent").settings).toBe(2);
		bakeColor(templates, [], accent);
		expect(block.byValue[0]).toEqual({ is: "Rare", background: "#b33", borderColor: "#b33" });
	});
});
