import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { App, Events } from "obsidian";
import { blockMarkdown, createLayoutsApi, LayoutsApiHost } from "../src/api";
import { findFences } from "../src/fences";
import { LayoutTemplate } from "../src/types";

const template = (id: string, name: string, description?: string): LayoutTemplate => ({
	id,
	name,
	description,
	schemaVersion: 1,
	root: { id: "root", type: "container", children: [] } as unknown as LayoutTemplate["root"],
});

function host(templates: LayoutTemplate[]): LayoutsApiHost {
	return {
		app: new App(),
		allTemplates: () => templates,
		get: (id) => templates.find((t) => t.id === id),
		templateEvents: new Events(),
	};
}

/** The YAML between a block's fences. */
const inside = (markdown: string): string => markdown.split("\n").slice(1, -1).join("\n");

describe("public API", () => {
	it("names itself for the suite registry", () => {
		const api = createLayoutsApi(host([]), "1.2.0");
		expect(api).toMatchObject({ plugin: "anvil-layouts", pluginVersion: "1.2.0", apiVersion: 1 });
	});

	it("lists layouts without their insides", () => {
		const api = createLayoutsApi(host([template("rc", "Recipe", "Food"), template("sb", "Stats")]), "1");
		expect(api.listLayouts()).toEqual([
			{ id: "rc", name: "Recipe", description: "Food" },
			{ id: "sb", name: "Stats" },
		]);
	});

	it("hands out copies, so a caller cannot change a saved layout", () => {
		const saved = template("rc", "Recipe");
		const copy = createLayoutsApi(host([saved]), "1").getLayout("rc") as LayoutTemplate;
		copy.name = "Changed";
		expect(saved.name).toBe("Recipe");
		expect(createLayoutsApi(host([]), "1").getLayout("missing")).toBeNull();
	});
});

describe("blockMarkdown", () => {
	it("writes a block the plugin reads back", () => {
		const markdown = blockMarkdown({ layout: "rc", blocks: { title: "Ingredients:", hp: "12" } });
		expect(markdown.startsWith("```anvil-layouts\n")).toBe(true);
		// Values YAML would misread unquoted come back as the same text.
		expect(parse(inside(markdown))).toEqual({ layout: "rc", blocks: { title: "Ingredients:", hp: "12" } });
	});

	it("leaves out an empty block list", () => {
		expect(parse(inside(blockMarkdown({ layout: "rc", blocks: {} })))).toEqual({ layout: "rc" });
	});

	it("outlasts code blocks in the text", () => {
		const text = "Before\n```dataview\nLIST\n```\nAfter";
		const markdown = blockMarkdown({ layout: "rc", blocks: { method: text } });
		expect(markdown.startsWith("````anvil-layouts\n")).toBe(true);
		const fences = findFences(markdown.split("\n"));
		expect(fences).toHaveLength(1);
		expect(parse(inside(markdown))).toEqual({ layout: "rc", blocks: { method: text } });
	});
});
