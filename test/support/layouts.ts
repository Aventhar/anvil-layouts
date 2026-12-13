import { Block, LayoutTemplate } from "../../src/types";

/** A layout with these blocks under a stack container. */
export function layout(id: string, children: Block[], extra: Partial<LayoutTemplate> = {}): LayoutTemplate {
	return {
		id,
		name: id,
		schemaVersion: 1,
		root: { id: "root", type: "container", layout: { mode: "stack" }, children },
		...extra,
	} as LayoutTemplate;
}

export function text(id: string, more: Partial<Block> = {}): Block {
	return { id, type: "markdown", content: { source: "literal", value: id }, ...more } as Block;
}

export function nested(id: string, templateId: string): Block {
	return { id, type: "templateRef", content: { source: "template", templateId } };
}
