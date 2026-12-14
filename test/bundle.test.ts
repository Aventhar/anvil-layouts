import { describe, expect, it } from "vitest";
import {
	BUNDLE_FORMAT,
	buildBundle,
	collectDependencies,
	fontsUsedBy,
	imageRefsIn,
	parseBundle,
	planImport,
	remapImageRefs,
} from "../src/bundle";
import { FontEntry } from "../src/fonts";
import { Block, LayoutTemplate } from "../src/types";
import { layout, nested, text } from "./support/layouts";

const library = (...templates: LayoutTemplate[]) => {
	const byId = new Map(templates.map((t) => [t.id, t]));
	return (id: string) => byId.get(id);
};

describe("collecting what a layout needs", () => {
	const inner = layout("inner", [text("a")]);
	const middle = layout("middle", [nested("n", "inner")]);
	const outer = layout("outer", [nested("n", "middle")], { dependencies: ["extra"] });
	const extra = layout("extra", [text("e")]);
	const lookup = library(inner, middle, outer, extra);

	it("walks nested layouts and recorded dependencies", () => {
		expect(Object.keys(collectDependencies("outer", lookup)).sort()).toEqual(["extra", "inner", "middle", "outer"]);
	});

	it("stops at a layout that nests itself", () => {
		const loop = layout("loop", [nested("n", "loop")]);
		expect(Object.keys(collectDependencies("loop", library(loop)))).toEqual(["loop"]);
	});

	it("builds a bundle carrying them all", () => {
		const bundle = buildBundle(["outer"], lookup, "outer");
		expect(bundle.formatVersion).toBe(BUNDLE_FORMAT);
		expect(bundle.primary).toBe("outer");
		expect(Object.keys(bundle.templates)).toHaveLength(4);
	});
});

describe("parseBundle", () => {
	const minimal = (extra: object) => JSON.stringify({ primary: "", templates: {}, ...extra });

	it("accepts formats 1 to 4", () => {
		for (const formatVersion of [1, 2, 3, 4]) {
			expect(parseBundle(minimal({ formatVersion })).formatVersion).toBe(formatVersion);
		}
	});

	it("refuses a format it does not know", () => {
		expect(() => parseBundle(minimal({ formatVersion: 5 }))).toThrow(/v5 is not supported/);
	});

	it("refuses something that is not an export", () => {
		expect(() => parseBundle(`{"hello": 1}`)).toThrow(/does not look like/);
		expect(() => parseBundle("null")).toThrow(/does not look like/);
	});

	it("refuses fonts or styles in the wrong shape", () => {
		expect(() => parseBundle(minimal({ formatVersion: 2, fonts: {} }))).toThrow(/fonts/);
		expect(() => parseBundle(minimal({ formatVersion: 3, styles: "x" }))).toThrow(/saved styles/);
		expect(() => parseBundle(minimal({ formatVersion: 4, images: [{ file: "a.png", data: "" }] }))).toThrow(
			/pictures/
		);
	});

	it("survives a round trip through JSON", () => {
		const bundle = { ...buildBundle(["a"], library(layout("a", [text("t")])), "a"), formatVersion: 3, styles: [] };
		expect(parseBundle(JSON.stringify(bundle))).toEqual(bundle);
	});
});

describe("planImport", () => {
	it("skips a layout identical to one already here", () => {
		const here = layout("a", [text("t")]);
		const plan = planImport([here], { formatVersion: 1, primary: "a", templates: { a: structuredClone(here) } });
		expect(plan.skipped).toEqual(["a"]);
		expect(plan.add).toEqual([]);
	});

	it("keeps a different layout with the same id under a new one, and points nesting layouts at it", () => {
		const here = [layout("card", [text("mine")]), layout("card-imported", [text("also mine")])];
		const plan = planImport(here, {
			formatVersion: 1,
			primary: "page",
			templates: {
				card: layout("card", [text("theirs")]),
				page: layout("page", [nested("n", "card")], { dependencies: ["card"] }),
			},
		});
		expect(plan.renamed.get("card")).toBe("card-imported-2");
		const page = plan.add.find((t) => t.id === "page");
		expect(page?.dependencies).toEqual(["card-imported-2"]);
		expect(page?.root.children?.[0].content?.templateId).toBe("card-imported-2");
	});

	it("does not change the bundle it was given", () => {
		const bundle = { formatVersion: 1, primary: "", templates: { a: layout("a", [nested("n", "b")]) } };
		const before = JSON.stringify(bundle);
		planImport([layout("a", [text("x")])], bundle);
		expect(JSON.stringify(bundle)).toBe(before);
	});
});

describe("fontsUsedBy", () => {
	const font = (family: string, weight = "400") =>
		({ family, weight, style: "normal", path: `Fonts/${family}-${weight}.woff2`, embedding: "installable" }) as FontEntry;
	const fonts = [font("Inter"), font("Inter", "700"), font("Lora"), font("Unused")];

	it("carries every face of each family a block names", () => {
		const templates = [layout("a", [text("t", { style: { fontFamily: `"Inter", sans-serif` } })])];
		expect(fontsUsedBy(templates, fonts).map((f) => f.weight)).toEqual(["400", "700"]);
	});

	it("includes families named by a layout's own CSS and by saved styles", () => {
		const templates = [layout("a", [text("t")], { styles: { heading: "Lora, serif" } })];
		const styles = [{ id: "s", name: "S", style: { fontFamily: "Inter" } }];
		expect(fontsUsedBy(templates, fonts, styles).map((f) => f.family).sort()).toEqual(["Inter", "Inter", "Lora"]);
	});
});

describe("pictures in an export", () => {
	const picture = (id: string, value: string, more: Partial<Block> = {}) =>
		({ id, type: "image", content: { source: "literal", value }, ...more }) as Block;

	const build = () => [
		layout("a", [
			picture("lit", "![[cover.png|300]]"),
			picture("web", "https://example.com/x.png"),
			picture("inline", "data:image/png;base64,AAAA"),
			{ id: "prop", type: "image", content: { source: "property", property: "img", value: "own.png" } } as Block,
			{
				id: "fallback",
				type: "image",
				content: { source: "property", property: "img", fallback: "literal", value: "spare.png" },
			} as Block,
			text("t", { style: { backgroundImage: "Art/paper.jpg", borderImage: "frame.png" } }),
			picture("again", "![[cover.png|300]]"),
		]),
	];
	const styles = [{ id: "s", name: "S", style: { backgroundImage: "Art/paper.jpg", borderImage: "gold.png" } }];

	it("finds the pictures a layout supplies, once each, as written", () => {
		expect(imageRefsIn(build(), styles).sort()).toEqual(
			["![[cover.png|300]]", "Art/paper.jpg", "frame.png", "gold.png", "spare.png"].sort()
		);
	});

	it("leaves out pictures a note fills in, web addresses and inline pictures", () => {
		const refs = imageRefsIn(build());
		expect(refs).not.toContain("own.png");
		expect(refs.some((r) => r.startsWith("http") || r.startsWith("data:"))).toBe(false);
	});

	it("points every reference at where its picture was stored", () => {
		const templates = build();
		const copies = structuredClone(styles);
		remapImageRefs(
			templates,
			copies,
			new Map([
				["![[cover.png|300]]", "Forge-Layouts/Images/cover.png"],
				["Art/paper.jpg", "Forge-Layouts/Images/paper.jpg"],
			])
		);
		const [lit, web, , , , t, again] = templates[0].root.children ?? [];
		expect(lit.content?.value).toBe("Forge-Layouts/Images/cover.png");
		expect(again.content?.value).toBe("Forge-Layouts/Images/cover.png");
		expect(web.content?.value).toBe("https://example.com/x.png");
		expect(t.style?.backgroundImage).toBe("Forge-Layouts/Images/paper.jpg");
		expect(t.style?.borderImage).toBe("frame.png");
		expect(copies[0].style.backgroundImage).toBe("Forge-Layouts/Images/paper.jpg");
	});
});
