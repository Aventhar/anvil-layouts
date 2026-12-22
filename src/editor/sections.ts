import { setIcon } from "obsidian";
import { HELP, HelpKey } from "./help";

/**
 * Folding and finding in the block panel.
 *
 * The inspector draws a flat list: a section heading, then its fields, then the
 * next heading. That keeps every field helper free to append straight to the panel.
 * Grouping happens afterwards, here, by gathering everything between one heading and
 * the next into a section that can fold — so no field has to know it lives in one.
 */

export interface SectionOptions {
	/** Whether a section, by name, is folded. */
	isCollapsed(name: string): boolean;
	/** A section was folded or unfolded — several at once on an Option/Alt-click. */
	setCollapsed(names: string[], collapsed: boolean): void;
}

const SECTION = "al-section";
const BODY = "al-section-body";
const COLLAPSED = "is-collapsed";

/** Wraps each heading and the fields after it into a foldable section. */
export function groupSections(el: HTMLElement, opts: SectionOptions): void {
	const children = Array.from(el.children) as HTMLElement[];
	let body: HTMLElement | null = null;

	for (const child of children) {
		const name = child.dataset.alSection;
		if (name === undefined) {
			body?.appendChild(child);
			continue;
		}

		const section = el.createDiv({ cls: SECTION });
		section.dataset.alSectionName = name;
		el.insertBefore(section, child);
		section.appendChild(child);
		body = section.createDiv({ cls: BODY });

		section.toggleClass(COLLAPSED, opts.isCollapsed(name));
		makeToggle(el, section, child, name, opts);
	}

	// A heading with nothing under it says nothing — and would fold to nothing.
	for (const section of sections(el)) {
		if (!section.querySelector(`.${BODY} > *`)) section.remove();
	}
}

function makeToggle(
	panel: HTMLElement,
	section: HTMLElement,
	heading: HTMLElement,
	name: string,
	opts: SectionOptions
): void {
	heading.addClass("al-section-heading");
	heading.setAttr("role", "button");
	heading.setAttr("tabindex", "0");

	const nameEl = heading.querySelector(".setting-item-name");
	const chevron = createSpan({ cls: "al-section-chevron" });
	setIcon(chevron, "chevron-down");
	nameEl?.prepend(chevron);

	const sync = (): void => {
		heading.setAttr("aria-expanded", String(!section.hasClass(COLLAPSED)));
	};
	sync();

	const toggle = (evt: MouseEvent | KeyboardEvent): void => {
		// Folding is meaningless while searching: every match is shown regardless.
		if (panel.hasClass("is-searching")) return;
		const collapse = !section.hasClass(COLLAPSED);
		// As in Obsidian's own outlines, Option/Alt folds or unfolds every section.
		const targets = evt.altKey ? sections(panel) : [section];
		for (const target of targets) {
			target.toggleClass(COLLAPSED, collapse);
			const head = target.querySelector(".al-section-heading");
			head?.setAttr("aria-expanded", String(!collapse));
		}
		opts.setCollapsed(
			targets.map((t) => t.dataset.alSectionName ?? ""),
			collapse
		);
	};

	heading.addEventListener("click", toggle);
	heading.addEventListener("keydown", (evt) => {
		if (evt.key !== "Enter" && evt.key !== " ") return;
		evt.preventDefault();
		toggle(evt);
	});
}

function sections(el: HTMLElement): HTMLElement[] {
	return Array.from(el.querySelectorAll<HTMLElement>(`.${SECTION}`));
}

/**
 * Shows only the fields that match `query`, opening any folded section that holds
 * one. Returns how many fields matched; an empty query shows everything again.
 *
 * A field matches on its name, its internal key and the CSS property it sets — so
 * "margin" finds Outer spacing and "padding" finds Inner spacing. Only when nothing
 * matches those does the search fall back to the fields' help text, which finds
 * "frosted" in Backdrop blur without making every search for "color" match half the
 * panel.
 */
export function filterSections(el: HTMLElement, query: string): number {
	const q = query.trim().toLowerCase();
	el.toggleClass("is-searching", q !== "");

	const all = sections(el);
	if (q === "") {
		for (const section of all) {
			section.removeClass("al-search-empty");
			for (const item of bodyItems(section)) item.removeClass("al-search-miss");
		}
		return 0;
	}

	const strong = (item: HTMLElement): boolean => searchText(item, false).includes(q);
	const weak = (item: HTMLElement): boolean => searchText(item, true).includes(q);

	const anyStrong = all.some((section) => bodyItems(section).some(strong));
	const matches = anyStrong ? strong : weak;

	let count = 0;
	for (const section of all) {
		const name = (section.dataset.alSectionName ?? "").toLowerCase();
		// Searching a section's own name shows the whole section.
		const wholeSection = name.includes(q);
		let shown = 0;
		for (const item of bodyItems(section)) {
			const hit = wholeSection || (isField(item) && matches(item));
			item.toggleClass("al-search-miss", !hit);
			if (hit && isField(item)) shown++;
		}
		count += shown;
		section.toggleClass("al-search-empty", shown === 0 && !wholeSection);
	}
	return count;
}

function bodyItems(section: HTMLElement): HTMLElement[] {
	const body = section.querySelector(`.${BODY}`);
	return body ? (Array.from(body.children) as HTMLElement[]) : [];
}

/** A named setting, as opposed to a note, a builder or a preview inside a section. */
function isField(item: HTMLElement): boolean {
	return (item.querySelector(".setting-item-name")?.textContent?.trim() ?? "") !== "";
}

function searchText(item: HTMLElement, withHelp: boolean): string {
	const name = item.querySelector(".setting-item-name")?.textContent ?? "";
	const key = item.dataset.alKey as HelpKey | undefined;
	const entry = key ? (HELP[key] as { css?: string; summary?: string } | undefined) : undefined;
	const parts = [name, key ?? "", entry?.css ?? ""];
	if (withHelp) parts.push(entry?.summary ?? "");
	return parts.join(" ").toLowerCase();
}
