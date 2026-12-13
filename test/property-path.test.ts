import { describe, expect, it } from "vitest";
import { propertyPaths, readPath } from "../src/property-path";

const fm = {
	name: "Giant Spider",
	saves: { fort: 5, ref: 10, will: 5 },
	stats: { abilities: { str: 2, dex: 4 } },
	"file.version": "2",
	odd: { "a.b": "dotted", a: { b: "nested" } },
	traits: ["Animal", "Spider"],
	position: { start: 0 },
};

describe("property paths", () => {
	it("reads plain keys as before", () => {
		expect(readPath(fm, "name")).toBe("Giant Spider");
		expect(readPath(fm, " name ")).toBe("Giant Spider");
		expect(readPath(fm, "missing")).toBeUndefined();
		expect(readPath(undefined, "name")).toBeUndefined();
	});

	it("reads a value inside a group, however deep", () => {
		expect(readPath(fm, "saves.fort")).toBe(5);
		expect(readPath(fm, "stats.abilities.dex")).toBe(4);
		expect(readPath(fm, "stats.abilities")).toEqual({ str: 2, dex: 4 });
	});

	it("prefers a key that really has a dot in it", () => {
		expect(readPath(fm, "file.version")).toBe("2");
		expect(readPath(fm, "odd.a.b")).toBe("dotted");
	});

	it("does not step into lists or past a plain value", () => {
		expect(readPath(fm, "traits.0")).toBeUndefined();
		expect(readPath(fm, "name.length")).toBeUndefined();
		expect(readPath(fm, "saves.")).toBeUndefined();
		expect(readPath(fm, "saves..fort")).toBeUndefined();
	});

	it("lists every key and every path inside groups, in order", () => {
		const paths = propertyPaths(fm).map(([p]) => p);
		expect(paths).toEqual([
			"name",
			"saves",
			"saves.fort",
			"saves.ref",
			"saves.will",
			"stats",
			"stats.abilities",
			"stats.abilities.str",
			"stats.abilities.dex",
			"file.version",
			"odd",
			"odd.a.b",
			"odd.a",
			"traits",
		]);
	});
});
