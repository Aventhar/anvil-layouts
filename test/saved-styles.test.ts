import { describe, expect, it } from "vitest";
import {
	SavedStyle,
	bakeStyleInto,
	importStyles,
	planStyleImport,
	remapStyles,
	resolveStyle,
	styleIdFor,
	stylesUsedBy,
	usesOf,
} from "../src/saved-styles";
import { layout, text } from "./support/layouts";

const card: SavedStyle = { id: "card", name: "Card", style: { padding: "8px", color: "red" } };
const find = (id: string) => (id === card.id ? card : undefined);

describe("resolveStyle", () => {
	it("puts the block's own settings over its style's", () => {
		expect(resolveStyle(text("a", { savedStyle: "card", style: { color: "blue" } }), find)).toEqual({
			padding: "8px",
			color: "blue",
		});
	});

	it("does not let an empty setting hide the style's", () => {
		expect(resolveStyle(text("a", { savedStyle: "card", style: { color: undefined } }), find)?.color).toBe("red");
	});

	it("uses the block's own settings when the style is missing", () => {
		const own = { color: "green" };
		expect(resolveStyle(text("a", { savedStyle: "gone", style: own }), find)).toBe(own);
	});

	it("does not change the style", () => {
		resolveStyle(text("a", { savedStyle: "card", style: { color: "blue" } }), find);
		expect(card.style.color).toBe("red");
	});
});

describe("styleIdFor", () => {
	it("makes a readable, unique id", () => {
		expect(styleIdFor("Sidebar card!", [])).toBe("sidebar-card");
		expect(styleIdFor("Card", [card])).toBe("card-2");
		expect(styleIdFor("Card", [card, { ...card, id: "card-2" }])).toBe("card-3");
		expect(styleIdFor("★★", [])).toBe("style");
	});
});

describe("uses and deleting", () => {
	const templates = () => [
		layout("one", [text("a", { savedStyle: "card" }), text("b", { savedStyle: "card", style: { color: "blue" } })]),
		layout("two", [text("c", { savedStyle: "card" })]),
		layout("three", [text("d")]),
	];

	it("counts blocks and names layouts", () => {
		expect(usesOf(templates(), "card")).toEqual({ blocks: 3, layouts: ["one", "two"] });
		expect(usesOf(templates(), "none")).toEqual({ blocks: 0, layouts: [] });
	});

	it("lists only the styles in use", () => {
		const other = { id: "other", name: "Other", style: {} };
		expect(stylesUsedBy(templates(), [card, other])).toEqual([card]);
	});

	it("bakes a deleted style into its blocks, keeping their look", () => {
		const list = templates();
		expect(bakeStyleInto(list, card)).toEqual(["one", "two"]);
		const [a, b] = list[0].root.children ?? [];
		expect(a.savedStyle).toBeUndefined();
		expect(a.style).toEqual({ padding: "8px", color: "red" });
		expect(b.style).toEqual({ padding: "8px", color: "blue" });
	});
});

describe("importing styles", () => {
	it("skips an identical style and adds a new one", () => {
		const fresh = { id: "fresh", name: "Fresh", style: { margin: "4px" } };
		const plan = planStyleImport([card], [structuredClone(card), fresh]);
		expect(plan.add).toEqual([fresh]);
		expect(plan.renamed.size).toBe(0);
	});

	it("keeps a clashing style under a new id and name, and remaps blocks to it", () => {
		const theirs = { id: "card", name: "Card", style: { padding: "20px" } };
		const plan = planStyleImport([card], [theirs]);
		expect(plan.add).toEqual([{ id: "card-imported", name: "Card (imported)", style: { padding: "20px" } }]);

		const incoming = [layout("x", [text("a", { savedStyle: "card" }), text("b", { savedStyle: "other" })])];
		remapStyles(incoming, plan.renamed);
		expect(incoming[0].root.children?.map((b) => b.savedStyle)).toEqual(["card-imported", "other"]);
	});

	it("gives two clashing styles different ids", () => {
		const existing = [card, { id: "card-imported", name: "Card (imported)", style: {} }];
		const plan = planStyleImport(existing, [{ id: "card", name: "Card", style: { padding: "1px" } }]);
		expect(plan.add[0].id).toBe("card-imported-2");
	});
});

describe("importing saved styles", () => {
	it("skips one you have already, by id or by name, and points layouts at yours", () => {
		const twin = { id: "box", name: "card", style: { padding: "8px", color: "red" } };
		const plan = planStyleImport([card], [structuredClone(card), twin]);
		expect(plan.add).toEqual([]);
		expect(plan.renamed.get("box")).toBe("card");
	});

	it("brings a taken name in as Name (imported), never replacing yours", () => {
		const theirs = { id: "panel", name: "Card", style: { padding: "2px" } };
		const plan = planStyleImport([card], [theirs]);
		expect(plan.add).toEqual([{ id: "panel", name: "Card (imported)", style: { padding: "2px" } }]);
	});

	it("reads an export loosely, counting what it skipped", () => {
		const { add, skipped } = importStyles(
			[card],
			[structuredClone(card), { name: "Quote", style: { fontStyle: "italic" } }, { name: "", style: {} }, "junk"]
		);
		expect(add).toEqual([{ id: "quote", name: "Quote", style: { fontStyle: "italic" } }]);
		expect(skipped).toBe(1);
	});
});
