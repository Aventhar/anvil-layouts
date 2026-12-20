/**
 * A new layout block's text, as the "Insert layout block" command and the Anvil
 * sidebar's "Add a layout" write it. Plain code, so the tests can run it.
 */

import { blockListPlan } from "./reorder";
import { LAYOUTS_BLOCK_LANGUAGE } from "./kit";
import { LayoutTemplate } from "./types";

/** A layout block naming `template`, with its property-bound blocks listed as comments. */
export function layoutBlockLines(template: LayoutTemplate | undefined): string[] {
	// Property-bound blocks are written in as comments: the list otherwise names only
	// the free text, leaving no hint that this note's frontmatter feeds the layout at all.
	const list = template
		? blockListPlan(template)
				.filter((item) => item.property)
				.map((item) => `  ${item.id}: # Property > ${item.property}`)
		: [];
	return ["```" + LAYOUTS_BLOCK_LANGUAGE, `layout: ${template ? template.id : ""}`, list.length > 0 ? "blocks:" : "blocks: {}", ...list, "```"];
}

/**
 * The note's text with a layout block added at its end, after a blank line. A note with
 * nothing in it gets a blank line first too: a fence on line 1 shows raw in Live Preview,
 * because the cursor lands inside it when the note opens.
 */
export function appendLayoutBlock(text: string, template: LayoutTemplate): string {
	const body = text.replace(/\s+$/, "");
	return `${body}\n\n${layoutBlockLines(template).join("\n")}\n`;
}
