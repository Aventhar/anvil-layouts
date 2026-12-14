import { describe, expect, it } from "vitest";
import { FENCE_HINT, layoutIdsIn } from "../src/fences";

describe("fences", () => {
	it("finds blocks under the current name", () => {
		const note = ["# Note", "```anvil-layouts", "layout: card", "```"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(true);
		expect(layoutIdsIn(note)).toEqual(["card"]);
	});

	it("finds blocks fenced with tildes", () => {
		const note = ["# Note", "~~~anvil-layouts", "layout: card", "~~~"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(true);
		expect(layoutIdsIn(note)).toEqual(["card"]);
	});

	it("ignores blocks under other plugins' names", () => {
		const note = ["```forge-layouts", "layout: card", "```"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(false);
		expect(layoutIdsIn(note)).toEqual([]);
	});

	it("ignores other code blocks", () => {
		const note = ["```anvil-layouts-extra", "layout: nope", "```"].join("\n");
		expect(FENCE_HINT.test(note)).toBe(false);
		expect(layoutIdsIn(note)).toEqual([]);
	});
});
