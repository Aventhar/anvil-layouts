/**
 * The presets affordance on a field.
 *
 * A menu behind one small icon rather than a dropdown in every row: presets now apply
 * to every text-entry style field, and forty extra dropdowns would undo the work of
 * making the panel scannable in the first place.
 */

import { App, Menu, setIcon, setTooltip } from "obsidian";
import { askText, confirmDelete } from "../kit";
import { BUILTIN_PRESETS, CustomPreset } from "../presets";
import { isFontKey } from "../font-names";

/** How a field reads and writes the value a preset stands for. */
export interface PresetIO {
	read: () => string | undefined;
	write: (value: string) => void;
}

export interface PresetContext {
	app: App;
	/** Everything saved, across all fields. */
	all: () => CustomPreset[];
	save: (preset: CustomPreset) => void;
	remove: (field: string, label: string) => void;
	/**
	 * Values the vault itself supplies for a field, as [value, label] — Anvil-Tools'
	 * fonts, for Font. Listed in their own group, between the builtins and the user's presets.
	 */
	extras?: (field: string) => Array<[string, string]>;
	/** Font only: opens the font picker, which hands back the value to write. */
	chooseFont?: (apply: (value: string) => void) => void;
	/** Redraw after a preset is applied: the field's value changed. */
	refresh: () => void;
	/** Redraw after a preset is saved or forgotten, which changes no layout. */
	redraw: () => void;
}

/** Adds the presets icon to a field's name row. */
export function addPresetIcon(
	ctx: PresetContext,
	nameEl: HTMLElement,
	field: string,
	fieldName: string,
	io: PresetIO
): void {
	const button = nameEl.createSpan({
		cls: "al-preset-icon",
		attr: { role: "button", tabindex: "0", "aria-label": `${fieldName} presets` },
	});
	setIcon(button, "bookmark");
	setTooltip(button, "Presets", { delay: 250 });

	const open = (evt: MouseEvent | KeyboardEvent): void => {
		evt.preventDefault();
		evt.stopPropagation();

		const menu = new Menu();
		const current = io.read();
		const builtins = BUILTIN_PRESETS[field] ?? [];
		const saved = ctx.all().filter((p) => p.field === field);

		for (const [value, label] of builtins) {
			menu.addItem((item) =>
				item
					.setTitle(label)
					.setChecked(current === value)
					.onClick(() => {
						io.write(value);
						ctx.refresh();
					})
			);
		}

		const extras = ctx.extras?.(field) ?? [];
		if (extras.length > 0) {
			menu.addSeparator();
			for (const [value, label] of extras) {
				menu.addItem((item) =>
					item
						.setTitle(isFontKey(field) ? inFont(label, value) : label)
						.setChecked(current === value)
						.onClick(() => {
							io.write(value);
							ctx.refresh();
						})
				);
			}
		}

		const chooseFont = ctx.chooseFont;
		if (isFontKey(field) && chooseFont) {
			menu.addItem((item) =>
				item
					.setTitle("Choose any font…")
					.setIcon("type")
					.onClick(() =>
						chooseFont((value) => {
							io.write(value);
							ctx.refresh();
						})
					)
			);
		}

		if (saved.length > 0) {
			menu.addSeparator();
			for (const preset of saved) {
				menu.addItem((item) =>
					item
						.setTitle(preset.label)
						.setChecked(current === preset.value)
						.onClick(() => {
							io.write(preset.value);
							ctx.refresh();
						})
				);
			}
		}

		menu.addSeparator();

		const value = (current ?? "").trim();
		menu.addItem((item) =>
			item
				.setTitle("Save current value as preset…")
				.setIcon("bookmark-plus")
				// Nothing to name when the field is empty, and a preset holding "" would
				// be indistinguishable from clearing the field.
				.setDisabled(value === "")
				.onClick(async () => {
					const label = await askText(ctx.app, {
						title: `New ${fieldName} preset`,
						label: "Name",
						desc: `Saves ${value} under this name, in ${fieldName}'s presets. A name it has already is saved over.`,
						value,
						confirm: "Save",
					});
					if (label === null) return;
					ctx.save({ field, label, value });
					ctx.redraw();
				})
		);

		// Only offered where there is something of the user's own to forget.
		const match = saved.find((p) => p.value === value);
		if (match) {
			menu.addItem((item) =>
				item
					.setTitle(`Delete “${match.label}”`)
					.setIcon("trash-2")
					.onClick(async () => {
						if (!(await confirmDelete(ctx.app, match.label, `It's taken off ${fieldName}'s presets. Fields set from it keep their value.`))) return;
						ctx.remove(field, match.label);
						ctx.redraw();
					})
			);
		}

		// Told apart by type, not instanceof: before Obsidian 1.16 a click in a pop-out
		// window is that window's MouseEvent. One made with the keyboard has no position.
		if (evt.type === "click" && (evt as MouseEvent).detail > 0) {
			menu.showAtMouseEvent(evt as MouseEvent);
			return;
		}
		// Keyboard: anchor under the icon itself.
		const box = button.getBoundingClientRect();
		menu.showAtPosition({ x: box.left, y: box.bottom }, button.doc);
	};

	button.addEventListener("click", open);
	button.addEventListener("keydown", (evt) => {
		if (evt.key !== "Enter" && evt.key !== " ") return;
		// Or the button's own click would follow and open the menu a second time.
		evt.preventDefault();
		open(evt);
	});
}

/** A menu title drawn in the font it names, so the list previews itself. */
function inFont(label: string, fontFamily: string): DocumentFragment {
	const fragment = createFragment();
	const span = fragment.createSpan({ text: label });
	span.style.fontFamily = fontFamily;
	return fragment;
}
