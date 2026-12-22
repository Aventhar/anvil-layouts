/**
 * The anvil-layouts code block in a note: read, drawn, and given its Fill in button
 * and in-place editing.
 */

import { MarkdownPostProcessorContext, TFile, parseYaml, setIcon } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import { FillInModal } from "./fill-in-modal";
import { fillableBlocks } from "./fill-in";
import { attachInlineEditing } from "./inline-edit";
import { LAYOUTS_BLOCK_LANGUAGE } from "./kit";
import { LayoutRenderChild, exampleFence, noteBlocks, renderErrorBox } from "./renderer";
import { InstanceSpec, LayoutTemplate } from "./types";
import { LayoutWindow } from "./layout-window";
import { readShowLink } from "./kit/show-links";
import { keepShowLinks } from "./kit/keep-show-links";

export function registerLayoutBlock(plugin: AnvilLayoutsPlugin): void {
	plugin.registerMarkdownCodeBlockProcessor(LAYOUTS_BLOCK_LANGUAGE, (source, el, ctx) => drawBlock(plugin, source, el, ctx));
	// Windows follow the notes they show when those are renamed.
	keepShowLinks(plugin, [LAYOUTS_BLOCK_LANGUAGE]);
}

function drawBlock(plugin: AnvilLayoutsPlugin, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): void {
	// A window onto another note's layout block.
	if (readShowLink(source)) {
		ctx.addChild(new LayoutWindow(el.createDiv(), plugin.app, plugin, source, ctx.sourcePath));
		return;
	}
	let spec: InstanceSpec | null = null;
	try {
		spec = (parseYaml(source) ?? null) as InstanceSpec | null;
	} catch (err) {
		renderErrorBox(
			el,
			`Couldn't read this block: ${err instanceof Error ? err.message : String(err)}`,
			"The block is written as YAML: one setting per line, a colon after each " +
				"name, and two spaces of indent under blocks:. Text containing a colon " +
				'needs quotes, like title: "Genus: Quercus". A correct block looks ' +
				"like this:",
			exampleFence()
		);
		return;
	}

	if (!spec || typeof spec.layout !== "string" || spec.layout.length === 0) {
		const first = plugin.allTemplates()[0];
		renderErrorBox(
			el,
			'This block needs a "layout:" line naming a saved layout.',
			"It says which layout to draw, and comes first. For example:",
			exampleFence(first?.id)
		);
		return;
	}

	spec = { layout: spec.layout, blocks: noteBlocks(spec.blocks) };

	// The layout draws into its own element: it empties that on every redraw,
	// which would take the Fill in button with it.
	const drawn = el.createDiv();
	ctx.addChild(new LayoutRenderChild(drawn, plugin.app, plugin, spec, ctx.sourcePath));
	addFillInButton(plugin, el, spec.layout, ctx);
	addInlineEditing(plugin, drawn, el, spec.layout, ctx);
}

/**
 * The Fill in button on a rendered layout, for layouts with text a note supplies.
 * Shown on hover, so reading the note is undisturbed.
 */
function addFillInButton(plugin: AnvilLayoutsPlugin, el: HTMLElement, layoutId: string, ctx: MarkdownPostProcessorContext): void {
	const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
	const template = plugin.get(layoutId);
	const lookup = (id: string): LayoutTemplate | undefined => plugin.get(id);
	if (!(file instanceof TFile) || file.extension !== "md" || !template) return;
	if (!FillInModal.hasFields(template, lookup)) return;

	el.addClass("al-has-fill-in");
	const button = el.createEl("button", {
		cls: "al-fill-in-button",
		attr: { "aria-label": "Fill in this note's text for the layout" },
	});
	setIcon(button.createSpan({ cls: "al-fill-in-icon" }), "pencil-line");
	button.createSpan({ text: "Fill in" });
	// In Live Preview a click on the block would otherwise open its source.
	button.addEventListener("mousedown", (evt) => evt.stopPropagation());
	button.addEventListener("click", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		const current = plugin.get(layoutId);
		if (!current) return;
		new FillInModal(plugin.app, file, current, lookup, ctx.getSectionInfo(el)?.lineStart).open();
	});
}

/** Clicking a block's own text in Live Preview edits it in place. */
function addInlineEditing(
	plugin: AnvilLayoutsPlugin,
	drawn: HTMLElement,
	el: HTMLElement,
	layoutId: string,
	ctx: MarkdownPostProcessorContext
): void {
	const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
	if (!(file instanceof TFile) || file.extension !== "md") return;
	const lookup = (id: string): LayoutTemplate | undefined => plugin.get(id);
	attachInlineEditing(drawn, {
		app: plugin.app,
		file,
		layoutId,
		openLine: () => ctx.getSectionInfo(el)?.lineStart,
		order: () => {
			const template = plugin.get(layoutId);
			return template ? fillableBlocks(template, lookup).map((f) => f.block.id) : [];
		},
	});
}
