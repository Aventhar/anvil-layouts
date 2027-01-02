import { describe, expect, it } from "vitest";
import { styleKeyApplies } from "../src/editor/style-copy";
import { linksLook } from "../src/links";
import { BlockStyle } from "../src/types";

describe("links", () => {
	it("sets nothing for a block without link settings", () => {
		expect(linksLook({})).toEqual({});
		expect(linksLook({ color: "red" })).toEqual({});
	});

	it("colors every kind of link, pointed at or not", () => {
		const props = linksLook({ linkColor: "currentColor" });
		expect(new Set(Object.values(props))).toEqual(new Set(["currentColor"]));
		expect(Object.keys(props)).toEqual(expect.arrayContaining(["--link-color", "--link-color-hover", "--link-external-color", "--link-unresolved-color"]));
		expect(props["--link-decoration"]).toBeUndefined();
	});

	it("underlines always, when pointed at, or never", () => {
		const lines = (linkUnderline: BlockStyle["linkUnderline"]) => {
			const props = linksLook({ linkUnderline });
			expect(props["--link-external-decoration"]).toBe(props["--link-decoration"]);
			expect(props["--link-external-decoration-hover"]).toBe(props["--link-decoration-hover"]);
			return [props["--link-decoration"], props["--link-decoration-hover"]];
		};
		expect(lines("always")).toEqual(["underline", "underline"]);
		expect(lines("hover")).toEqual(["none", "underline"]);
		expect(lines("none")).toEqual(["none", "none"]);
	});

	it("leaves the underline alone for a word it doesn't know", () => {
		expect(linksLook(JSON.parse('{"linkUnderline":"toString"}') as BlockStyle)).toEqual({});
	});

	it("is for blocks that can hold links, and the blocks around them", () => {
		for (const key of ["linkColor", "linkUnderline"] as const) {
			expect(styleKeyApplies(key, "markdown")).toBe(true);
			expect(styleKeyApplies(key, "container")).toBe(true);
			expect(styleKeyApplies(key, "divider")).toBe(false);
		}
	});
});
