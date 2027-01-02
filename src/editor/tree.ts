import { plural } from "../kit/text";
import { Block, BlockType, LayoutTemplate } from "../types";

let idCounter = 0;

export function newBlockId(prefix = "blk"): string {
	idCounter += 1;
	return `${prefix}_${idCounter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** Readable starting names, so a new block is referenceable without renaming it first. */
const DEFAULT_NAMES: Record<BlockType, string> = {
	container: "group",
	markdown: "text",
	heading: "heading",
	image: "image",
	templateRef: "nested",
	divider: "divider",
};

/**
 * Live sanitiser for the name field. Strips leading separators only — trimming the
 * trailing one here would eat the underscore the moment you typed it in "hero_banner".
 * Use finalizeBlockId when committing.
 */
export function slugifyBlockId(raw: string): string {
	return raw
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, "_")
		.replace(/_{2,}/g, "_")
		.replace(/^[_-]+/, "");
}

/** Commit-time cleanup: full slug, no dangling separator, never empty. */
export function finalizeBlockId(raw: string, fallback: string): string {
	const slug = slugifyBlockId(raw).replace(/[_-]+$/, "");
	return slug.length > 0 ? slug : fallback;
}

export function collectBlockIds(root: Block, into = new Set<string>()): Set<string> {
	into.add(root.id);
	for (const child of root.children ?? []) collectBlockIds(child, into);
	return into;
}

/**
 * `desired`, or `desired_2`/`desired_3`/… if another block already answers to it.
 * `currentId` is excluded so re-committing a block's own name is a no-op.
 */
export function uniqueBlockId(root: Block, desired: string, currentId?: string): string {
	const taken = collectBlockIds(root);
	if (currentId) taken.delete(currentId);
	if (!taken.has(desired)) return desired;
	for (let n = 2; ; n++) {
		const candidate = `${desired}_${n}`;
		if (!taken.has(candidate)) return candidate;
	}
}

export function makeBlock(type: BlockType, root?: Block): Block {
	const base = DEFAULT_NAMES[type];
	const block: Block = {
		id: root ? uniqueBlockId(root, base) : newBlockId(base),
		type,
	};

	if (type === "container") {
		block.layout = { mode: "grid", columns: ["1fr"], gap: "16px" };
		block.children = [];
	} else if (type === "divider") {
		// no content
	} else if (type === "heading") {
		block.level = 2;
		block.content = { source: "literal", placeholder: "Heading…" };
	} else if (type === "templateRef") {
		block.content = { source: "template" };
	} else if (type === "image") {
		block.content = { source: "literal", placeholder: "Pick a picture…" };
	} else {
		block.content = { source: "literal", placeholder: "Type here…" };
	}

	return block;
}

/**
 * A deep copy of another layout's blocks, ready to drop into this one.
 *
 * A copy, not a link: once inserted these are ordinary blocks of this layout, editable
 * here and able to take free text from a note — which a referenced layout's blocks
 * never could, since they belong to a different template.
 *
 * Names are made unique against the layout receiving them, and against each other as
 * they are assigned, so copying the same layout twice cannot collide.
 */
export function copyOfTemplate(template: LayoutTemplate, root: Block): Block {
	const copy = JSON.parse(JSON.stringify(template.root)) as Block;
	const taken = collectBlockIds(root);

	const rename = (block: Block): void => {
		const base = slugifyBlockId(block.id).replace(/[_-]+$/, "") || "block";
		let id = base;
		for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
		taken.add(id);
		block.id = id;
		for (const child of block.children ?? []) rename(child);
	};

	rename(copy);
	return copy;
}

/**
 * Turns a reference into the thing it referred to, in place.
 *
 * The block keeps its own name and placement — it already sits somewhere in this
 * layout — and takes on the referenced layout's shape and children.
 */
export function inlineTemplate(block: Block, template: LayoutTemplate, root: Block): void {
	const copy = copyOfTemplate(template, root);

	block.type = "container";
	block.layout = copy.layout;
	block.children = copy.children;
	// The reference's own style stays: it was set on this block, in this layout.
	block.style = { ...copy.style, ...block.style };
	delete block.content;
	delete block.level;
}

export function makeTemplate(name: string, id: string): LayoutTemplate {
	const root: Block = {
		id: "root",
		type: "container",
		layout: { mode: "grid", columns: ["1fr"], gap: "16px" },
		children: [],
	};
	root.children = [makeBlock("markdown", root)];
	return { id, name, schemaVersion: 1, root };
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

export interface MoveTarget {
	id: string;
	/** Path through the tree, for telling two containers with similar names apart. */
	label: string;
}

/** Every block from this one down, so a move cannot be aimed inside itself. */
function subtreeIds(block: Block, into = new Set<string>()): Set<string> {
	into.add(block.id);
	for (const child of block.children ?? []) subtreeIds(child, into);
	return into;
}

/**
 * Containers this block could move into.
 *
 * Its own subtree is excluded — moving a block inside itself would detach that whole
 * branch from the layout — and so is the container it already sits in, which would be
 * a move to where it already is.
 */
export function moveTargets(root: Block, blockId: string): MoveTarget[] {
	const block = findBlock(root, blockId);
	if (!block) return [];

	const forbidden = subtreeIds(block);
	const parent = findParent(root, blockId);
	const targets: MoveTarget[] = [];

	const walk = (candidate: Block, trail: string[]): void => {
		if (candidate.type !== "container") return;

		const path = candidate.id === root.id ? [] : [...trail, candidate.id];
		if (!forbidden.has(candidate.id) && candidate.id !== parent?.id) {
			targets.push({
				id: candidate.id,
				label: path.length === 0 ? "Top level" : path.join(" › "),
			});
		}

		for (const child of candidate.children ?? []) walk(child, path);
	};

	walk(root, []);
	return targets;
}

/**
 * Moves a block into another container, at the end of its children.
 *
 * Refuses anything that would lose blocks: a non-container target, or one inside the
 * block being moved.
 */
export function moveBlockTo(root: Block, blockId: string, targetId: string): boolean {
	const block = findBlock(root, blockId);
	const target = findBlock(root, targetId);
	if (!block || !target || target.type !== "container") return false;
	if (subtreeIds(block).has(targetId)) return false;
	if (!removeBlock(root, blockId)) return false;

	target.children = target.children ?? [];
	target.children.push(block);
	return true;
}

/** Template ids reachable from this template — used to block cycles in the picker. */
export function referencedTemplates(root: Block, into = new Set<string>()): Set<string> {
	if (root.content?.templateId) into.add(root.content.templateId);
	for (const child of root.children ?? []) referencedTemplates(child, into);
	return into;
}

/** " as a date", in a calendar by name when the block names one; nothing when it shows values as written. */
function dateNote(calendar: string | undefined): string {
	if (typeof calendar !== "string") return "";
	return calendar ? ` as a date in ${calendar}` : " as a date";
}

export function blockLabel(block: Block): string {
	const content = block.content;
	if (block.type === "container") {
		const cols = block.layout?.columns?.length ?? 1;
		return `Container · ${plural(cols, "column")}`;
	}
	if (block.type === "divider") return "Divider";
	if (block.type === "templateRef") {
		return `Layout: ${content?.templateId ?? "(none chosen)"}`;
	}

	const kind =
		block.type === "heading"
			? `Heading ${block.level ?? 2}`
			: block.type === "image"
			? "Picture"
			: "Markdown";
	switch (content?.source) {
		case "property":
			return `${kind} · ${content.eachItem ? "each item of" : "property:"} ${content.property || "(unset)"}${content.listBetween !== undefined && !content.eachItem ? " in a line" : ""}${content.unit ? ` in ${content.unit}` : ""}${dateNote(content.dateCalendar)}`;
		case "section":
			return `${kind} · section: ${content.heading || "(unset)"}`;
		case "embed":
			return `${kind} · embed: ${content.target || "(unset)"}`;
		default:
			return `${kind} · free text`;
	}
}
