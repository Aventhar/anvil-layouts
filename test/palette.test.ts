import { describe, expect, it } from "vitest";
import {
	PaletteColor,
	bakeColor,
	colorIdFor,
	colorReferencesIn,
	colorUses,
	missingColors,
	paletteReference,
	refreshFallbacks,
} from "../src/palette";
import { layout, text } from "./support/layouts";

const accent: PaletteColor = { id: "accent", name: "Accent", value: "#b33" };
const ink: PaletteColor = { id: "ink", name: "Ink", value: "rgba(0, 0, 0, 0.8)" };

describe("palette references", () => {
	it("writes a variable with the colour as its fallback", () => {
		expect(paletteReference(accent)).toBe("var(--al-color-accent, #b33)");
	});

	it("reads references, including fallbacks with parentheses", () => {
		const value = `0 1px 2px ${paletteReference(ink)}, 0 0 4px var(--al-color-accent)`;
		const refs = colorReferencesIn(value);
		expect(refs.map((r) => [r.id, r.fallback])).toEqual([
			["ink", "rgba(0, 0, 0, 0.8)"],
			["accent", undefined],
		]);
		expect(value.slice(refs[0].start, refs[0].end)).toBe(paletteReference(ink));
	});

	it("ignores other variables", () => {
		expect(colorReferencesIn("var(--text-muted)")).toEqual([]);
	});

	it("makes readable, unique ids", () => {
		expect(colorIdFor("Deep Ink!", [])).toBe("deep-ink");
		expect(colorIdFor("Accent", [accent])).toBe("accent-2");
	});
});

describe("changing and deleting colours", () => {
	const build = () => ({
		templates: [
			layout("one", [
				text("a", { style: { color: paletteReference(accent), textShadow: `0 1px ${paletteReference(ink)}` } }),
				text("b", { style: { background: "#fff" } }),
			]),
			layout("two", [text("c")]),
		],
		styles: [{ id: "s", name: "S", style: { border: `1px solid ${paletteReference(accent)}` } }],
	});

	it("counts where a colour is used", () => {
		const { templates, styles } = build();
		expect(colorUses(templates, styles, "accent")).toEqual({ settings: 2, layouts: ["one"] });
	});

	it("brings fallbacks up to date when a colour changes", () => {
		const { templates, styles } = build();
		const changed = refreshFallbacks(templates, styles, { ...accent, value: "#0a0" });
		expect(changed).toEqual(["one"]);
		expect(templates[0].root.children?.[0].style?.color).toBe("var(--al-color-accent, #0a0)");
		expect(styles[0].style.border).toBe("1px solid var(--al-color-accent, #0a0)");
		expect(templates[0].root.children?.[0].style?.textShadow).toBe(`0 1px ${paletteReference(ink)}`);
	});

	it("writes the colour itself in when it is deleted", () => {
		const { templates, styles } = build();
		bakeColor(templates, styles, ink);
		expect(templates[0].root.children?.[0].style?.textShadow).toBe("0 1px rgba(0, 0, 0, 0.8)");
		expect(templates[0].root.children?.[0].style?.color).toBe(paletteReference(accent));
	});

	it("recreates colours an import names but this vault lacks", () => {
		const { templates, styles } = build();
		expect(missingColors(templates, styles, [accent])).toEqual([
			{ id: "ink", name: "Ink", value: "rgba(0, 0, 0, 0.8)" },
		]);
		expect(missingColors(templates, styles, [accent, ink])).toEqual([]);
	});

	it("counts and bakes the colours in style-by-value rules", () => {
		const block = text("pill");
		block.byValue = [{ is: "Rare", background: paletteReference(accent), borderColor: paletteReference(accent) }];
		const templates = [layout("rules", [block])];
		expect(colorUses(templates, [], "accent").settings).toBe(2);
		bakeColor(templates, [], accent);
		expect(block.byValue[0]).toEqual({ is: "Rare", background: "#b33", borderColor: "#b33" });
	});
});
