import { describe, expect, it } from "vitest";
import { freePath, movedPath, nested } from "../src/anvil-folder";
import { followRenamedImages } from "../src/bundle";
import { LayoutTemplate } from "../src/types";
import { SavedStyle } from "../src/saved-styles";

describe("moving the Anvil folder", () => {
	it("moves paths inside a folder, and the folder itself", () => {
		expect(movedPath("Anvil/Images/a.png", "Anvil/Images", "Ω Assets/Anvil/Images")).toBe("Ω Assets/Anvil/Images/a.png");
		expect(movedPath("Anvil/Images", "Anvil/Images", "New/Images")).toBe("New/Images");
		expect(movedPath("Anvil/Images2/a.png", "Anvil/Images", "New/Images")).toBeNull();
	});

	it("finds a free name", () => {
		const taken = new Set(["F/a.png", "F/a 2.png", "F/notes"]);
		expect(freePath("F/b.png", (p) => taken.has(p))).toBe("F/b.png");
		expect(freePath("F/a.png", (p) => taken.has(p))).toBe("F/a 3.png");
		expect(freePath("F/notes", (p) => taken.has(p))).toBe("F/notes 2");
		expect(freePath("F.d/notes", (p) => p === "F.d/notes")).toBe("F.d/notes 2");
	});

	it("never moves a folder into itself", () => {
		expect(nested("Anvil/Images", "Anvil/Images/Anvil/Images")).toBe(true);
		expect(nested("Anvil/Images/x", "Anvil/Images")).toBe(true);
		expect(nested("Anvil/Images", "Other/Images")).toBe(false);
	});
});

describe("followRenamedImages", () => {
	const layout = (): LayoutTemplate =>
		({
			id: "a",
			name: "A",
			schemaVersion: 1,
			root: { id: "root", type: "container", children: [
				{
					id: "b",
					type: "image",
					style: { backgroundImage: "Anvil/Images/bg.png" },
					content: { source: "literal", value: "![[Anvil/Images/pic.png|200]]" },
				},
				{ id: "c", type: "text", style: { borderImage: "pic.png" } },
			] },
		}) as unknown as LayoutTemplate;

	it("follows a folder moved, keeping embed syntax", () => {
		const templates = [layout()];
		const styles: SavedStyle[] = [{ id: "s", name: "S", style: { backgroundImage: "Anvil/Images/bg.png" } }];
		expect(followRenamedImages(templates, styles, "Anvil/Images", "Ω Assets/Anvil/Images")).toBe(true);
		const [image, text] = templates[0].root.children as unknown as Array<{ style: Record<string, string>; content?: { value: string } }>;
		expect(image.style.backgroundImage).toBe("Ω Assets/Anvil/Images/bg.png");
		expect(image.content?.value).toBe("![[Ω Assets/Anvil/Images/pic.png|200]]");
		// A bare name finds the file wherever it is.
		expect(text.style.borderImage).toBe("pic.png");
		expect(styles[0].style.backgroundImage).toBe("Ω Assets/Anvil/Images/bg.png");
	});

	it("follows one file renamed, and changes nothing else", () => {
		const templates = [layout()];
		expect(followRenamedImages(templates, [], "Anvil/Images/bg.png", "Anvil/Images/back.png")).toBe(true);
		expect(followRenamedImages(templates, [], "Elsewhere/x.png", "Elsewhere/y.png")).toBe(false);
	});
});
