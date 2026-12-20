import { describe, expect, it } from "vitest";
import { inUnit, layoutsUsingUnits } from "../src/lengths";
import type { LandmarksUnits } from "../src/kit";
import type { Block, LayoutTemplate } from "../src/types";

/** Miles, kilometers and leagues, as Anvil-Landmarks would offer them. */
const meters: Record<string, number> = { mi: 1609.344, km: 1000, league: 4828.032 };
const units: LandmarksUnits = {
	list: () => [],
	find: () => null,
	read: (text) => {
		const m = /^(\d+(?:\.\d+)?)\s*(mi|km|leagues?)$/.exec(text.trim());
		return m ? { amount: Number(m[1]), unit: m[2].replace(/s$/, "") } : null;
	},
	convert: (amount, from, to) => (meters[from] && meters[to] ? (amount * meters[from]) / meters[to] : null),
	format: (amount, unit) => (meters[unit] ? `${Math.round(amount * 10) / 10} ${unit}` : null),
};

describe("lengths in a block's unit", () => {
	it("converts a length to the block's unit", () => {
		expect(inUnit("12 mi", "km", units)).toBe("19.3 km");
		expect(inUnit("6 mi", "league", units)).toBe("2 league");
	});

	it("leaves everything else as written", () => {
		expect(inUnit("12", "km", units)).toBe("12");
		expect(inUnit("a long way", "km", units)).toBe("a long way");
		expect(inUnit("12 mi", "goats", units)).toBe("12 mi");
		expect(inUnit("12 mi", undefined, units)).toBe("12 mi");
		expect(inUnit("12 mi", " ", units)).toBe("12 mi");
		expect(inUnit("12 mi", "km", null)).toBe("12 mi");
	});
});

describe("which layouts to redraw when the units change", () => {
	const text = (id: string, unit?: string): Block => ({ id, type: "markdown", content: { source: "property", property: "distance", unit } });
	const layout = (id: string, ...children: Block[]): LayoutTemplate => ({ id, name: id, schemaVersion: 1, root: { id: "root", type: "container", children } });
	const nest = (id: string, templateId: string): Block => ({ id, type: "templateRef", content: { source: "template", templateId } });

	it("are those with a unit, themselves or in a layout they nest", () => {
		const templates = [
			layout("plain", text("a")),
			layout("route", text("a", "km")),
			layout("card", nest("n", "route")),
			layout("deep", nest("n", "card")),
			layout("loop-a", nest("n", "loop-b")),
			layout("loop-b", nest("n", "loop-a")),
		];
		expect(layoutsUsingUnits(templates).sort()).toEqual(["card", "deep", "route"]);
	});
});
