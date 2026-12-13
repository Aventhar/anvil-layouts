import { describe, expect, it } from "vitest";
import { comparable, matchRule, styleWithRule } from "../src/by-value";

const rules = [
	{ is: "Common", hide: true },
	{ is: "Uncommon", background: "orange" },
	{ is: "Rare", background: "navy", color: "white", borderColor: "black" },
	{ is: "  " },
];

describe("style by value", () => {
	it("ignores capitals, surrounding space and wrapping markup", () => {
		expect(comparable("  RARE ")).toBe("rare");
		expect(comparable("**Rare**")).toBe("rare");
		expect(comparable("_Rare_")).toBe("rare");
		expect(comparable("[[Rare]]")).toBe("rare");
		expect(comparable("[[Rarity/Rare|Rare]]")).toBe("rare");
	});

	it("picks the rule whose text matches the whole value", () => {
		expect(matchRule(rules, "UNCOMMON")?.background).toBe("orange");
		expect(matchRule(rules, "Common")?.hide).toBe(true);
		expect(matchRule(rules, "Rare and strange")).toBeUndefined();
	});

	it("never matches with an empty rule or no rules", () => {
		expect(matchRule(rules, "")).toBeUndefined();
		expect(matchRule(rules, "   ")).toBeUndefined();
		expect(matchRule(undefined, "Rare")).toBeUndefined();
	});

	it("takes the first match when two rules name the same word", () => {
		expect(matchRule([{ is: "Rare", background: "a" }, { is: "rare", background: "b" }], "Rare")?.background).toBe("a");
	});

	it("lays a rule's colours over the block's own style", () => {
		const style = { background: "maroon", color: "cream", padding: "3px", gradientFrom: "red" };
		expect(styleWithRule(style, rules[2])).toEqual({ background: "navy", color: "white", padding: "3px" });
		expect(styleWithRule(style, { is: "x", color: "gold" })).toEqual({ ...style, color: "gold" });
		expect(styleWithRule(style, undefined)).toBe(style);
	});
});
