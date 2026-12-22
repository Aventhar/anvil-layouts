import { describe, expect, it } from "vitest";
import { inCalendar, layoutsUsingDates, showsDates } from "../src/dates";
import type { ChroniclesDate } from "../src/kit";
import type { Block, BlockContent, LayoutTemplate } from "../src/types";

/** Two calendars, Harptos the default, reading "year-month-day" as Anvil-Chronicles would. */
const months: Record<string, string[]> = { Harptos: ["Hammer", "Alturiak", "Ches"], Gregorian: ["January", "February", "March"] };
const chronicles = {
	parseDate: (text: string, calendar?: string): ChroniclesDate | null => {
		const name = calendar ?? "Harptos";
		const m = /^(\d+)-(\d+)-(\d+)$/.exec(text);
		const month = m ? months[name]?.[Number(m[2]) - 1] : undefined;
		if (!m || !month) return null;
		return { calendar: name, day: 0, precision: "day", text: `${Number(m[3])} ${month} ${m[1]}` };
	},
};

describe("dates in a block's calendar", () => {
	it("reads a date in the default calendar for an empty name", () => {
		expect(inCalendar("1042-3-15", "", chronicles)).toBe("15 Ches 1042");
		expect(inCalendar(" 1042-3-15 ", " ", chronicles)).toBe("15 Ches 1042");
	});

	it("reads a date in a calendar by name", () => {
		expect(inCalendar("1042-3-15", "Gregorian", chronicles)).toBe("15 March 1042");
	});

	it("leaves everything else as written", () => {
		expect(inCalendar("a long time ago", "", chronicles)).toBe("a long time ago");
		expect(inCalendar("1042-13-15", "", chronicles)).toBe("1042-13-15");
		expect(inCalendar("1042-3-15", "Nowhere", chronicles)).toBe("1042-3-15");
		expect(inCalendar("1042-3-15", undefined, chronicles)).toBe("1042-3-15");
		expect(inCalendar("1042-3-15", "", null)).toBe("1042-3-15");
		expect(inCalendar("", "", chronicles)).toBe("");
	});
});

describe("reading the option", () => {
	it("is on for a calendar's name or the default, off when absent", () => {
		const content = (dateCalendar?: unknown): BlockContent => ({ source: "property", property: "founded", dateCalendar } as BlockContent);
		expect(showsDates(content(""))).toBe(true);
		expect(showsDates(content("Gregorian"))).toBe(true);
		expect(showsDates(content())).toBe(false);
		expect(showsDates(content(3))).toBe(false);
		expect(showsDates(undefined)).toBe(false);
	});
});

describe("which layouts to redraw when the calendars change", () => {
	const text = (id: string, dateCalendar?: string, unit?: string): Block => ({
		id,
		type: "markdown",
		content: { source: "property", property: "founded", dateCalendar, unit },
	});
	const layout = (id: string, ...children: Block[]): LayoutTemplate => ({ id, name: id, schemaVersion: 1, root: { id: "root", type: "container", children } });
	const nest = (id: string, templateId: string): Block => ({ id, type: "templateRef", content: { source: "template", templateId } });

	it("are those showing a date, themselves or in a layout they nest", () => {
		const templates = [
			layout("plain", text("a")),
			layout("lengths", text("a", undefined, "km")),
			layout("history", text("a", "")),
			layout("almanac", text("a", "Gregorian")),
			layout("card", nest("n", "history")),
			layout("deep", nest("n", "card")),
			layout("loop-a", nest("n", "loop-b")),
			layout("loop-b", nest("n", "loop-a")),
		];
		expect(layoutsUsingDates(templates).sort()).toEqual(["almanac", "card", "deep", "history"]);
	});
});
