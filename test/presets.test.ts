import { describe, expect, it } from "vitest";
import { CustomPreset, importPresets, parseConfig } from "../src/presets";

const mine: CustomPreset[] = [
	{ field: "padding", label: "Roomy", value: "16px" },
	{ field: "color", label: "Ink", value: "#223344" },
];

describe("importing saved presets", () => {
	it("adds new ones and skips those you have already", () => {
		const result = importPresets(mine, [
			{ field: "padding", label: "Roomy", value: "16px" },
			{ field: "padding", label: "Tight", value: "2px" },
		]);
		expect(result.added).toBe(1);
		expect(result.skipped).toBe(1);
		expect(result.presets).toEqual([...mine, { field: "padding", label: "Tight", value: "2px" }]);
	});

	it("never replaces yours: a name its field uses for another value comes in as Name (imported)", () => {
		const result = importPresets(mine, [
			{ field: "padding", label: "Roomy", value: "24px" },
			{ field: "margin", label: "Roomy", value: "24px" },
		]);
		expect(result.presets.find((p) => p.field === "padding" && p.label === "Roomy")?.value).toBe("16px");
		expect(result.renamed).toEqual(["Roomy (imported)"]);
		expect(result.presets).toContainEqual({ field: "padding", label: "Roomy (imported)", value: "24px" });
		// The same name on another field is a different preset.
		expect(result.presets).toContainEqual({ field: "margin", label: "Roomy", value: "24px" });
	});

	it("leaves out what isn't a preset", () => {
		expect(importPresets(mine, [{ field: "x" }, null, "y", { field: "x", label: " ", value: "1" }]).added).toBe(0);
		expect(importPresets(mine, "nonsense").presets).toEqual(mine);
	});

	it("still reads the presets in a config file from an earlier version", () => {
		const config = JSON.stringify({ formatVersion: 1, presets: [{ field: "gap", label: "Wide", value: "2em" }], preferences: { editorMode: "tab" } });
		expect(importPresets([], parseConfig(config).presets).presets).toEqual([{ field: "gap", label: "Wide", value: "2em" }]);
	});
});
