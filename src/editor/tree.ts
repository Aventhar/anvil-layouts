import { Block, BlockType, LayoutTemplate } from "../types";

let idCounter = 0;

export function newBlockId(prefix = "blk"): string {
	idCounter += 1;
	return `${prefix}_${idCounter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function makeBlock(type: BlockType): Block {
	const block: Block = { id: newBlockId(), type };

	if (type === "container") {
		block.layout = { mode: "grid", columns: ["1fr"], gap: "1rem" };
		block.children = [];
	} else if (type === "divider") {
		// no content
	} else if (type === "heading") {
		block.level = 2;
		block.content = { source: "literal", placeholder: "Heading…" };
	} else if (type === "templateRef") {
		block.content = { source: "template" };
	} else {
		block.content = { source: "literal", placeholder: "Type here…" };
	}

	return block;
}

export function makeTemplate(name: string, id: string): LayoutTemplate {
	return {
		id,
		name,
		schemaVersion: 1,
		root: {
			id: newBlockId("root"),
			type: "container",
			layout: { mode: "grid", columns: ["1fr"], gap: "1rem" },
			children: [makeBlock("markdown")],
		},
	};
}

export function findParent(root: Block, targetId: string): Block | null {
	for (const child of root.children ?? []) {
		if (child.id === targetId) return root;
		const found = findParent(child, targetId);
		if (found) return found;
	}
	return null;
}

export function findBlock(root: Block, targetId: string): Block | null {
	if (root.id === targetId) return root;
	for (const child of root.children ?? []) {
		const found = findBlock(child, targetId);
		if (found) return found;
	}
	return null;
}

export function removeBlock(root: Block, targetId: string): boolean {
	const parent = findParent(root, targetId);
	if (!parent?.children) return false;
	const index = parent.children.findIndex((b) => b.id === targetId);
	if (index === -1) return false;
	parent.children.splice(index, 1);
	return true;
}

export function moveBlock(root: Block, targetId: string, delta: number): boolean {
	const parent = findParent(root, targetId);
	if (!parent?.children) return false;
	const index = parent.children.findIndex((b) => b.id === targetId);
	const next = index + delta;
	if (index === -1 || next < 0 || next >= parent.children.length) return false;
	const [block] = parent.children.splice(index, 1);
	parent.children.splice(next, 0, block);
	return true;
}

/**
 * Moves a block into its preceding sibling (which must be a container).
 * The tree equivalent of pressing Tab.
 */
export function indentBlock(root: Block, targetId: string): boolean {
	const parent = findParent(root, targetId);
	if (!parent?.children) return false;
	const index = parent.children.findIndex((b) => b.id === targetId);
	if (index <= 0) return false;
	const before = parent.children[index - 1];
	if (before.type !== "container") return false;
	const [block] = parent.children.splice(index, 1);
	before.children = before.children ?? [];
	before.children.push(block);
	return true;
}

/** Moves a block out to become a sibling of its parent. */
export function outdentBlock(root: Block, targetId: string): boolean {
	const parent = findParent(root, targetId);
	if (!parent || parent.id === root.id) return false;
	const grandparent = findParent(root, parent.id);
	if (!grandparent?.children || !parent.children) return false;

	const index = parent.children.findIndex((b) => b.id === targetId);
	if (index === -1) return false;
	const parentIndex = grandparent.children.findIndex((b) => b.id === parent.id);
	const [block] = parent.children.splice(index, 1);
	grandparent.children.splice(parentIndex + 1, 0, block);
	return true;
}

/** Template ids reachable from this template — used to block cycles in the picker. */
export function referencedTemplates(root: Block, into = new Set<string>()): Set<string> {
	if (root.content?.templateId) into.add(root.content.templateId);
	for (const child of root.children ?? []) referencedTemplates(child, into);
	return into;
}

export function blockLabel(block: Block): string {
	const content = block.content;
	if (block.type === "container") {
		const cols = block.layout?.columns?.length ?? 1;
		return `Container · ${cols} column${cols === 1 ? "" : "s"}`;
	}
	if (block.type === "divider") return "Divider";
	if (block.type === "templateRef") {
		return `Layout: ${content?.templateId ?? "(none chosen)"}`;
	}

	const kind = block.type === "heading" ? `Heading ${block.level ?? 2}` : "Markdown";
	switch (content?.source) {
		case "property":
			return `${kind} · property: ${content.property || "(unset)"}`;
		case "section":
			return `${kind} · section: ${content.heading || "(unset)"}`;
		case "embed":
			return `${kind} · embed: ${content.target || "(unset)"}`;
		default:
			return `${kind} · free text`;
	}
}
