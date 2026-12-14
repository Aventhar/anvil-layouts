import { describe, expect, it } from "vitest";
import { FENCE_HINT, layoutIdsIn } from "../src/fences";

describe("fences", () => {
	it("finds blocks under the current name", () => {
		const note = ["# Note", "```anvil-layouts", "layout: card", "```"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(true);
		expect(layoutIdsIn(note)).toEqual(["card"]);
	});

	it("still finds blocks under the name used from 0.5.0 to 1.0.0", () => {
		const note = ["# Note", "```forge-layouts", "layout: card", "```"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(true);
		expect(layoutIdsIn(note)).toEqual(["card"]);
	});

	it("still finds blocks under the name used before 0.5.0", () => {
		const note = ["# Note", "~~~layout-forge", "layout: old-card", "~~~"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(true);
		expect(layoutIdsIn(note)).toEqual(["old-card"]);
	});

	it("ignores other code blocks", () => {
		const note = ["```anvil-layouts-extra", "layout: nope", "```"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(false);
		expect(layoutIdsIn(note)).toEqual([]);
	});
});
