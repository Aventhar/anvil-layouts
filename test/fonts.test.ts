import { describe, expect, it } from "vitest";
import {
	FontEntry,
	familiesIn,
	guessFromFileName,
	importedFamilyIn,
	matchFace,
	readFontInfo,
	renameFamilyIn,
} from "../src/fonts";
import { FontSpec, ttf, woff, woff2 } from "./support/fonts";

const wrappers = { ttf, woff, woff2 };

describe("readFontInfo", () => {
	for (const [kind, wrap] of Object.entries(wrappers)) {
		describe(kind, () => {
			const read = (spec: FontSpec, file = `font.${kind}`) => readFontInfo(wrap(spec), file);

			it("reads family, weight, style and licence", async () => {
				expect(
					await read({ family: "Inter", subfamily: "Bold Italic", weight: 700, italic: true, fsType: 0 })
				).toEqual({ family: "Inter", weight: "700", style: "italic", embedding: "installable" });
			});

			it("prefers the typographic family over the legacy one", async () => {
				const info = await read({
					family: "Inter Medium",
					subfamily: "Regular",
					typographicFamily: "Inter",
					typographicSubfamily: "Medium",
					weight: 500,
				});
				expect(info.family).toBe("Inter");
				expect(info.weight).toBe("500");
			});

			it("peels weight words off a legacy family that claims 400", async () => {
				const info = await read({ family: "Bouwsma Text Medium", subfamily: "Regular", weight: 400 });
				expect(info).toMatchObject({ family: "Bouwsma Text", weight: "500", style: "normal" });
			});

			it("believes a weight other than 400 over the name", async () => {
				const info = await read({ family: "Odd Light", subfamily: "Regular", weight: 600 });
				expect(info.weight).toBe("600");
			});

			it("reads a weight axis as a range", async () => {
				const info = await read({ family: "Inter", subfamily: "Regular", axis: [100, 900] });
				expect(info.weight).toBe("100 900");
			});

			it("reads the licence's embedding level", async () => {
				expect((await read({ family: "A", fsType: 0x0002 })).embedding).toBe("restricted");
				expect((await read({ family: "A", fsType: 0x0004 })).embedding).toBe("preview");
				expect((await read({ family: "A", fsType: 0x0008 })).embedding).toBe("editable");
				// The least restrictive bit is what applies.
				expect((await read({ family: "A", fsType: 0x000c })).embedding).toBe("editable");
			});

			it("calls the licence unknown without an OS/2 table", async () => {
				const info = await read({ family: "Plain", subfamily: "Bold", noOS2: true });
				expect(info).toMatchObject({ family: "Plain", weight: "700", embedding: "unknown" });
			});

			it("falls back to the file name when the font has no family name", async () => {
				const info = await read({ weight: 700 }, `Lora-BoldItalic.${kind}`);
				expect(info.family).toBe("Lora");
			});
		});
	}

	it("reads a WOFF2 table whose tag is written out in full", async () => {
		const info = await readFontInfo(woff2({ family: "Custom", weight: 300 }, { customTag: true }), "x.woff2");
		expect(info).toMatchObject({ family: "Custom", weight: "300" });
	});

	it("falls back to the file name for bytes that are not a font", async () => {
		const info = await readFontInfo(new TextEncoder().encode("not a font at all").buffer, "Inter-SemiBold.ttf");
		expect(info).toEqual({ family: "Inter", weight: "600", style: "normal", embedding: "unknown" });
	});

	it("falls back to the file name for a damaged WOFF2", async () => {
		const bytes = new Uint8Array(woff2({ family: "Broken" }));
		bytes.fill(0xff, 60); // the compressed tables
		const info = await readFontInfo(bytes.buffer, "Recovered-Bold.woff2");
		expect(info).toMatchObject({ family: "Recovered", weight: "700" });
	});
});

describe("guessFromFileName", () => {
	const cases: Array<[string, string, string, string]> = [
		["Inter-SemiBoldItalic.woff2", "Inter", "600", "italic"],
		["BouwsmaTextSemiBoldItalic.woff2", "Bouwsma Text", "600", "italic"],
		["SourceSans3-Regular.otf", "Source Sans 3", "400", "normal"],
		["PTSerif-Bold.ttf", "PT Serif", "700", "normal"],
		["Lato_Light.ttf", "Lato", "300", "normal"],
		["Roboto-ExtraBold.ttf", "Roboto", "800", "normal"],
		["Merriweather-BlackIt.otf", "Merriweather", "900", "italic"],
		["Inter[wght].ttf", "Inter", "400", "normal"],
		["Bold.ttf", "Bold", "400", "normal"],
	];
	for (const [file, family, weight, style] of cases) {
		it(file, () => {
			expect(guessFromFileName(file)).toMatchObject({ family, weight, style });
		});
	}
});

const face = (family: string, weight: string, style: "normal" | "italic" = "normal"): FontEntry =>
	({ family, weight, style, path: `Fonts/${family}-${weight}-${style}.woff2`, embedding: "installable" }) as FontEntry;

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
