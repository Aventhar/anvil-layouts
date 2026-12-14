/**
 * What a layout reads from the note it renders in.
 *
 * A fence names its layout and its free-typed blocks, but says nothing about the
 * frontmatter the layout depends on — so a reader cannot tell which properties
 * matter, and someone renaming a property gets a silent fallback with no clue as to
 * why. Inserting a layout writes this out as a comment.
 */

import { findFences, indentOf, layoutIdOf } from "./fences";
import { Block, LayoutTemplate, MAX_TEMPLATE_DEPTH } from "./types";

/** How the comment starts, so an existing one can be found and replaced. */
export const COMMENT_MARKER = "# Reads note properties:";

/**
 * Property names the layout reads, in the order its blocks appear. Nested layouts
 * count: their blocks read from the same note as the layout nesting them.
 */
export function readsProperties(
	template: LayoutTemplate,
	lookup: (id: string) => LayoutTemplate | undefined,
	seen = new Set<string>(),
	depth = 0
): string[] {
	if (depth > MAX_TEMPLATE_DEPTH || seen.has(template.id)) return [];
	seen.add(template.id);

	const found: string[] = [];

	const walk = (block: Block): void => {
		const content = block.content;
		if (content?.source === "property" && content.property) {
			if (!found.includes(content.property)) found.push(content.property);
		}
		if (content?.templateId) {
			const nested = lookup(content.templateId);
			if (nested) {
				for (const name of readsProperties(nested, lookup, seen, depth + 1)) {
					if (!found.includes(name)) found.push(name);
				}
			}
		}
		for (const child of block.children ?? []) walk(child);
	};

	walk(template.root);
	return found;
}

/** Wrapped so a layout with many bindings does not write one endless line. */
export function propertyComment(properties: string[], width = 74): string[] {
	if (properties.length === 0) return [];

	const lines: string[] = [];
	let current = "# Reads note properties:";

	properties.forEach((name, index) => {
		const piece = index === properties.length - 1 ? ` ${name}` : ` ${name},`;
		if (current.length + piece.length > width) {
			lines.push(current);
			current = "#" + piece;
		} else {
			current += piece;
		}
	});

	lines.push(current);
	return lines;
}

/**
 * Replaces the property comment in every fence bound to `layoutId`.
 *
 * The comment is written once, when a layout is inserted, so a layout that later
 * gains or loses a binding leaves stale comments behind — which is a quieter version
 * of the problem the comment exists to solve. This rewrites them in place, touching
 * only the comment lines and leaving the rest of the fence exactly as written.
 */
export function rewritePropertyComment(
	content: string,
	layoutId: string,
	comment: string[]
): { text: string; count: number } {
	const lines = content.split("\n");
	let count = 0;

	// Back to front, so earlier fences keep their line numbers as later ones resize.
	for (const fence of findFences(lines).reverse()) {
		if (layoutIdOf(lines, fence) !== layoutId) continue;

		const pad = " ".repeat(fence.indent);
		const marked = comment.map((line) => pad + line);

		let start = -1;
		let end = -1;
		for (let i = fence.start; i < fence.end; i++) {
			if (indentOf(lines[i]) !== fence.indent) continue;
			if (start === -1) {
				if (!lines[i].trim().startsWith(COMMENT_MARKER)) continue;
				start = i;
				end = i + 1;
				continue;
			}
			// The comment wraps after a comma, so it goes on only while the line before
			// ends in one: a comment of the user's own just below is not part of it.
			if (!lines[i].trim().startsWith("#") || !lines[i - 1].trimEnd().endsWith(",")) break;
			end = i + 1;
		}

		if (start === -1) {
			if (marked.length === 0) continue;
			// No comment yet: it belongs directly under the layout: line.
			let at = fence.start;
			for (let i = fence.start; i < fence.end; i++) {
				if (indentOf(lines[i]) === fence.indent && /^\s*layout\s*:/.test(lines[i])) {
					at = i + 1;
					break;
				}
			}
			lines.splice(at, 0, ...marked);
			count++;
			continue;
		}

		const existing = lines.slice(start, end).join("\n");
		if (existing === marked.join("\n")) continue;

		lines.splice(start, end - start, ...marked);
		count++;
	}

	return { text: lines.join("\n"), count };
}
