import { describe, expect, it } from "vitest";
import { styleKeyApplies } from "../src/editor/style-copy";
import { bulletContent, tablesListsLook } from "../src/tables-lists";

describe("tables", () => {
	it("sets nothing for a block without Tables settings", () => {
		expect(tablesListsLook({})).toEqual({ props: {}, classes: [] });
		expect(tablesListsLook({ color: "red", fontSize: "14px" })).toEqual({ props: {}, classes: [] });
	});

	it("stretches tables, or keeps them to their content", () => {
		expect(tablesListsLook({ tableWidth: "full" }).props["--al-table-width"]).toBe("100%");
		expect(tablesListsLook({ tableWidth: "fit" }).props["--al-table-width"]).toBe("auto");
		expect(tablesListsLook({ tableWidth: "full" }).classes).toEqual(["al-set-table-width"]);
	});

	it("draws lines between rows only", () => {
		const { props, classes } = tablesListsLook({ tableLines: "rows" });
		expect(classes).toEqual(["al-set-table-lines"]);
		expect(props["--al-cell-sides"]).toBe("0px");
		expect(props["--al-cell-rows"]).toBe("var(--table-border-width)");
		expect(props["--table-column-first-border-width"]).toBe("0px");
		expect(props["--al-table-outline"]).toBe("0px");
	});

	it("draws a line around the table only, as wide as asked", () => {
		const { props } = tablesListsLook({ tableLines: "outside", tableLineWidth: "2px" });
		expect(props["--al-cell-sides"]).toBe("0px");
		expect(props["--al-cell-rows"]).toBe("0px");
		expect(props["--al-table-outline"]).toBe("2px");
		expect(props["--table-border-width"]).toBe("2px");
		expect(tablesListsLook({ tableLines: "outside" }).props["--al-table-outline"]).toBe("1px");
	});

	it("draws every cell's lines, or none", () => {
		const all = tablesListsLook({ tableLines: "all" }).props;
		expect([all["--al-cell-sides"], all["--al-cell-rows"]]).toEqual(["var(--table-border-width)", "var(--table-border-width)"]);
		const none = tablesListsLook({ tableLines: "none" }).props;
		expect([none["--al-cell-sides"], none["--al-cell-rows"], none["--al-table-outline"]]).toEqual(["0px", "0px", "0px"]);
	});

	it("sets Obsidian's own variables for colors, stripes and alignment", () => {
		const { props, classes } = tablesListsLook({
			tableLineColor: "gray",
			tableHeaderBackground: "navy",
			tableHeaderColor: "white",
			tableStripes: "#eee",
			tableCellAlign: "middle",
			tableCellPadding: "2px 6px",
		});
		expect(props).toMatchObject({
			"--table-border-color": "gray",
			"--table-header-border-color": "gray",
			"--table-header-background": "navy",
			"--table-header-color": "white",
			"--table-row-alt-background": "#eee",
			"--table-cell-vertical-alignment": "middle",
			"--al-cell-padding": "2px 6px",
		});
		expect(classes).toEqual(["al-set-cell-padding"]);
	});

	it("colors an embedded base's header and lines the same", () => {
		const { props } = tablesListsLook({ tableLineColor: "gray", tableHeaderBackground: "navy", tableHeaderColor: "white" });
		expect(props).toMatchObject({
			"--bases-table-border-color": "gray",
			"--bases-table-header-background": "navy",
			"--bases-table-header-background-hover": "navy",
			"--bases-table-header-color": "white",
		});
	});
});

describe("lists", () => {
	it("draws a bullet of text, quoted, with a space after it", () => {
		const { props, classes } = tablesListsLook({ listBullet: " ★ " });
		expect(props["--al-list-bullet"]).toBe('"★ "');
		expect(props["--al-list-bullet-display"]).toBe("inline-flex");
		expect(classes).toEqual(["al-set-list-bullet"]);
	});

	it("escapes quotes and backslashes in a bullet", () => {
		expect(bulletContent('"')).toBe('"\\" "');
		expect(bulletContent("\\")).toBe('"\\\\ "');
	});

	it("hides bullets for none", () => {
		const { props } = tablesListsLook({ listBullet: "none" });
		expect(props["--al-list-bullet-display"]).toBe("none");
		expect(props["--al-list-bullet"]).toBe("none");
	});

	it("colors markers, sets numbering, spacing and indent", () => {
		const { props } = tablesListsLook({ listMarkerColor: "red", listNumbers: "upper-roman", listSpacing: "8px", listIndent: "2em" });
		expect(props).toMatchObject({
			"--list-marker-color": "red",
			"--list-numbered-style": "upper-roman",
			"--list-spacing": "calc(8px / 2)",
			"--list-indent": "2em",
		});
	});

	it("draws numbers in a font of their own, with the layout's fallback", () => {
		const { props, classes } = tablesListsLook({ listNumberFont: `"Cinzel"` });
		expect(props["--al-list-number-font"]).toBe(`"Cinzel", var(--al-fallback-font, var(--font-text))`);
		expect(classes).toEqual(["al-set-number-font"]);
	});
});

describe("where Tables and Lists apply", () => {
	it("on markdown, containers and nested layouts, not headings, pictures or dividers", () => {
		for (const key of ["tableLines", "listBullet"] as const) {
			expect(styleKeyApplies(key, "markdown")).toBe(true);
			expect(styleKeyApplies(key, "container")).toBe(true);
			expect(styleKeyApplies(key, "templateRef")).toBe(true);
			expect(styleKeyApplies(key, "heading")).toBe(false);
			expect(styleKeyApplies(key, "image")).toBe(false);
			expect(styleKeyApplies(key, "divider")).toBe(false);
		}
	});
});
