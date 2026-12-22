/**
 * Dates shown in one of the vault's calendars: a property of "1042-3-15" in a block
 * set to the default calendar shows "15 Thawmoot 1042 AF". The calendars belong to
 * Anvil-Chronicles, reached through the suite's contract. Without it, or for a value
 * that isn't a date there, the text shows as written. Plain code, no Obsidian.
 */

import type { AnvilChroniclesApi } from "./kit";
import type { BlockContent, LayoutTemplate } from "./types";
import { layoutsUsing } from "./lengths";

/** Whether a block shows dates in a calendar: its `dateCalendar` is set, even to "" for the default. */
export function showsDates(content: BlockContent | undefined): boolean {
	return typeof content?.dateCalendar === "string";
}

/**
 * The text as a date in `calendar` (a name, or "" for the vault's default) when it
 * reads as one there; otherwise the text as it was.
 */
export function inCalendar(
	text: string,
	calendar: string | undefined,
	chronicles: Pick<AnvilChroniclesApi, "parseDate"> | null
): string {
	if (typeof calendar !== "string" || !chronicles || !text.trim()) return text;
	const date = chronicles.parseDate(text.trim(), calendar.trim() || undefined);
	return date?.text ?? text;
}

/**
 * The layouts that show a date in a calendar, themselves or through a layout they
 * nest: those to redraw when the calendars change.
 */
export function layoutsUsingDates(templates: LayoutTemplate[]): string[] {
	return layoutsUsing(templates, showsDates);
}
