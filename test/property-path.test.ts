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

	it("ignores capitals when no key matches exactly", () => {
		expect(readPath({ Level: 5 }, "level")).toBe(5);
		expect(readPath({ "source-name": "Player Core" }, "Source-Name")).toBe("Player Core");
		expect(readPath({ Saves: { Fort: 5 } }, "saves.fort")).toBe(5);
		expect(readPath({ "File.Version": "2" }, "file.version")).toBe("2");
		expect(readPath({ Level: null }, "level")).toBeNull();
	});

	it("prefers the exact name to one with other capitals, wherever each is", () => {
		expect(readPath({ HP: 30, hp: 12 }, "hp")).toBe(12);
		expect(readPath({ HP: 30, hp: 12 }, "HP")).toBe(30);
		expect(readPath({ a: { X: 1, x: 2 } }, "a.x")).toBe(2);
		// Also when the exact one is in a group and the other is a whole key.
		expect(readPath({ "Saves.Fort": 1, saves: { fort: 5 } }, "saves.fort")).toBe(5);
		// An exact name with nothing in it is still that property.
		expect(readPath({ HP: 30, hp: null }, "hp")).toBeNull();
	});

	it("doesn't find what every object inherits", () => {
		expect(readPath({ name: "A" }, "constructor")).toBeUndefined();
		expect(readPath({ name: "A" }, "TOSTRING")).toBeUndefined();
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
