import { describe, expect, it } from "vitest";
import { ownFolders } from "../src/settings-data";
import { SAMPLES_ROOT } from "../src/samples";
import { followRenamedImages } from "../src/bundle";
import { LayoutTemplate } from "../src/types";
import { SavedStyle } from "../src/saved-styles";

describe("the Anvil folder's own folders", () => {
	it("are Images and this plugin's samples, never the whole Samples folder", () => {
		expect(ownFolders("Ω Assets/Anvil")).toEqual([
			{ name: "Images", path: "Ω Assets/Anvil/Images" },
			{ name: "Samples/Layouts", path: "Ω Assets/Anvil/Samples/Layouts" },
			{ name: `Samples/${SAMPLES_ROOT}`, path: `Ω Assets/Anvil/Samples/${SAMPLES_ROOT}` },
		]);
	});

	it("follow an empty folder setting to the default", () => {
		expect(ownFolders("").map((f) => f.path)).toEqual(["Anvil/Images", "Anvil/Samples/Layouts", `Anvil/Samples/${SAMPLES_ROOT}`]);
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
