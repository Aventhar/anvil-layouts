import { describe, expect, it } from "vitest";
import {
	FaceLike,
	familiesIn,
	fontFamilyValue,
	importedFamilyIn,
	matchFace,
	renameFamilyIn,
	unknownFamiliesIn,
	withFallback,
} from "../src/font-names";
import { anvilFolder, anvilFolderFromV1, migrateData } from "../src/settings-data";

const face = (family: string, weight: string, style: "normal" | "italic" = "normal"): FaceLike => ({
	family,
	weight,
	style,
});

describe("matchFace", () => {
	const text = [face("Text", "400"), face("Text", "700"), face("Text", "400", "italic")];

	it("finds an exact face", () => {
		expect(matchFace(text, 700, "normal")).toEqual({ weight: 700, styleFound: true, fakeBold: false });
	});

	it("looks down first below 400", () => {
		expect(matchFace(text, 300, "normal")?.weight).toBe(400);
		expect(matchFace([face("A", "200"), face("A", "400")], 300, "normal")?.weight).toBe(200);
	});

	it("looks up to 500, then down, then above, for 400–500", () => {
		expect(matchFace([face("A", "300"), face("A", "500"), face("A", "700")], 450, "normal")?.weight).toBe(500);
		expect(matchFace([face("A", "300"), face("A", "700")], 450, "normal")?.weight).toBe(300);
		expect(matchFace([face("A", "700")], 450, "normal")?.weight).toBe(700);
	});

	it("looks up first above 500", () => {
		expect(matchFace(text, 600, "normal")?.weight).toBe(700);
		expect(matchFace(text, 900, "normal")?.weight).toBe(700);
	});

	it("fakes a bold when only a regular face can answer", () => {
		expect(matchFace(text, 700, "italic")).toEqual({ weight: 400, styleFound: true, fakeBold: true });
	});

	it("falls back to upright faces when there is no italic", () => {
		expect(matchFace([face("A", "400")], 400, "italic")).toEqual({
			weight: 400,
			styleFound: false,
			fakeBold: false,
		});
	});

	it("treats a variable face as covering its range", () => {
		expect(matchFace([face("V", "100 900")], 650, "normal")?.weight).toBe(650);
	});

	it("has nothing to say with no faces", () => {
		expect(matchFace([], 400, "normal")).toBeNull();
	});
});

describe("family names in CSS", () => {
	it("splits a font-family value", () => {
		expect(familiesIn(`"Bouwsma  Text", Georgia, var(--font-text, serif), 'X'`)).toEqual([
			"bouwsma text",
			"georgia",
			"var(--font-text, serif)",
			"x",
		]);
	});

	it("finds the first imported family named", () => {
		const entries = [face("Inter", "400"), face("Inter", "700"), face("Lora", "400")];
		const found = importedFamilyIn(`Georgia, "lora", Inter`, entries);
		expect(found?.family).toBe("Lora");
		expect(found?.faces).toHaveLength(1);
		expect(importedFamilyIn("Georgia, serif", entries)).toBeNull();
		expect(importedFamilyIn(undefined, entries)).toBeNull();
	});

	it("renames one family and leaves the rest as written", () => {
		expect(renameFamilyIn(`"Old Face", Georgia, serif`, "old  face", "New Face")).toBe(
			`"New Face", Georgia, serif`
		);
		expect(renameFamilyIn("Georgia, serif", "Old", "New")).toBe("Georgia, serif");
	});
});

describe("font values", () => {
	it("are written as a quoted family, or one of Obsidian's settings as it is", () => {
		expect(fontFamilyValue("Bouwsma Text")).toBe(`"Bouwsma Text"`);
		expect(fontFamilyValue(`Bad"Name`)).toBe(`"BadName"`);
		expect(fontFamilyValue("var(--font-monospace)")).toBe("var(--font-monospace)");
	});

	it("are drawn with the layout's fallback, then the text font", () => {
		expect(withFallback(`"Lora"`)).toBe(`"Lora", var(--al-fallback-font, var(--font-text))`);
	});

	it("name the families this device may lack", () => {
		const known = new Set(["lora"]);
		expect(unknownFamiliesIn(`"Lora", "Missing Face", Georgia, serif, var(--font-text)`, known)).toEqual([
			"Missing Face",
			"Georgia",
		]);
		expect(unknownFamiliesIn(undefined, known)).toEqual([]);
		expect(unknownFamiliesIn("var(--font-text)", known)).toEqual([]);
	});
});

describe("settings from 1.x", () => {
	it("turn Anvil-Layouts' own folder into the Anvil folder around it", () => {
		expect(anvilFolderFromV1("Anvil-Layouts")).toBe("Anvil");
		expect(anvilFolderFromV1("Assets/Anvil/Layouts")).toBe("Assets/Anvil");
		expect(anvilFolderFromV1("Stuff/Anvil-Layouts/")).toBe("Stuff");
		expect(anvilFolderFromV1("Layouts")).toBe("Anvil");
		expect(anvilFolderFromV1("My Files")).toBe("My Files");
		expect(anvilFolderFromV1(undefined)).toBe("Anvil");
	});

	it("drop the fold setting and keep the fonts for handing over", () => {
		const fonts = [{ family: "Lora", weight: "400", style: "normal", path: "Anvil-Layouts/Fonts/Lora.woff2" }];
		const saved = { dataVersion: 1, folder: "Assets/Anvil/Layouts", foldLayoutProperties: true, fonts };
		const data: Record<string, unknown> = { ...saved };
		migrateData(data, saved, 2);
		expect(data).toEqual({ dataVersion: 2, folder: "Assets/Anvil", fonts });
	});

	it("leave a current or newer file as it is", () => {
		const saved = { dataVersion: 2, folder: "Assets/Anvil/Layouts" };
		const data: Record<string, unknown> = { ...saved };
		migrateData(data, saved, 2);
		expect(data.folder).toBe("Assets/Anvil/Layouts");
		const newer = { dataVersion: 3 };
		const later: Record<string, unknown> = { ...newer };
		migrateData(later, newer, 2);
		expect(later.dataVersion).toBe(3);
	});

	it("number a file from before versions as 1", () => {
		const saved = { folder: "Anvil-Layouts", foldLayoutProperties: false };
		const data: Record<string, unknown> = { ...saved };
		migrateData(data, saved, 2);
		expect(data).toEqual({ folder: "Anvil", dataVersion: 2 });
	});

	it("start a new install at the current version", () => {
		const data: Record<string, unknown> = { folder: "Anvil" };
		migrateData(data, null, 2);
		expect(data).toEqual({ folder: "Anvil", dataVersion: 2 });
		expect(anvilFolder(" /x/ ")).toBe("x");
	});
});
