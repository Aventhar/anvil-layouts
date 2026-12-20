/**
 * Lengths shown in a unit chosen for the block: a property of "12 mi" in a block set
 * to km shows "19.3 km". The vault's units belong to Anvil-Landmarks (its settings,
 * custom units and Decimals), reached through the suite's contract. Without it, or for
 * a value that isn't a length, the text shows as written. Plain code, no Obsidian.
 */

import type { LandmarksUnits } from "./kit";
import type { Block, LayoutTemplate } from "./types";

/** The text in `unit` when it's a length that converts to it; otherwise the text as it was. */
export function inUnit(text: string, unit: string | undefined, units: LandmarksUnits | null): string {
	if (!unit?.trim() || !units) return text;
	const length = units.read(text);
	if (!length) return text;
	const amount = units.convert(length.amount, length.unit, unit);
	if (amount === null) return text;
	return units.format(amount, unit) ?? text;
}

/**
 * The layouts that show a length in a unit, themselves or through a layout they nest:
 * those to redraw when the units change.
 */
export function layoutsUsingUnits(templates: LayoutTemplate[]): string[] {
	const byId = new Map(templates.map((t) => [t.id, t]));
	const known = new Map<string, boolean>();
	const uses = (template: LayoutTemplate, seen: Set<string>): boolean => {
		const found = known.get(template.id);
		if (found !== undefined) return found;
		if (seen.has(template.id)) return false;
		seen.add(template.id);
		const inBlock = (block: Block): boolean => {
			if (block.content?.unit) return true;
			const nested = block.type === "templateRef" && block.content?.templateId ? byId.get(block.content.templateId) : undefined;
			if (nested && uses(nested, seen)) return true;
			return (block.children ?? []).some(inBlock);
		};
		const result = inBlock(template.root);
		known.set(template.id, result);
		return result;
	};
	return templates.filter((t) => uses(t, new Set())).map((t) => t.id);
}
