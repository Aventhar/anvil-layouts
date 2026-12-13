import { describe, expect, it } from "vitest";
import { composite, contrastRatio, effectiveBackground, parseComputedColor, requiredRatio } from "../src/contrast";

const white = { r: 255, g: 255, b: 255, a: 1 };
const black = { r: 0, g: 0, b: 0, a: 1 };

describe("contrast", () => {
	it("reads computed colours", () => {
		expect(parseComputedColor("rgb(10, 20, 30)")).toEqual({ r: 10, g: 20, b: 30, a: 1 });
		expect(parseComputedColor("rgba(10, 20, 30, 0.5)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
		expect(parseComputedColor("rgb(10 20 30 / 50%)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
		expect(parseComputedColor("color(srgb 1 0 0.5)")).toEqual({ r: 255, g: 0, b: 127.5, a: 1 });
		expect(parseComputedColor("transparent")?.a).toBe(0);
		expect(parseComputedColor("oklch(0.5 0.1 200)")).toBeNull();
	});

	it("matches the WCAG reference values", () => {
		expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
		expect(contrastRatio(white, white)).toBeCloseTo(1, 5);
		// #767676 on white is the classic just-passing grey.
		expect(contrastRatio({ r: 0x76, g: 0x76, b: 0x76, a: 1 }, white)).toBeCloseTo(4.54, 2);
	});

	it("needs less for large or bold text", () => {
		expect(requiredRatio(16, 400)).toBe(4.5);
		expect(requiredRatio(19, 700)).toBe(3);
		expect(requiredRatio(19, 400)).toBe(4.5);
		expect(requiredRatio(24, 400)).toBe(3);
	});

	it("lays translucent backgrounds over the first opaque one", () => {
		const bg = effectiveBackground([
			{ color: "rgba(0, 0, 0, 0.5)", image: "none" },
			{ color: "rgba(0, 0, 0, 0)", image: "none" },
			{ color: "rgb(255, 255, 255)", image: "none" },
			{ color: "rgb(255, 0, 0)", image: "none" },
		]);
		expect(bg).toEqual(composite({ r: 0, g: 0, b: 0, a: 0.5 }, white));
	});

	it("gives up under a picture or gradient", () => {
		expect(
			effectiveBackground([
				{ color: "rgba(0, 0, 0, 0)", image: "none" },
				{ color: "rgb(255, 255, 255)", image: "linear-gradient(red, blue)" },
			])
		).toBeNull();
	});
});
