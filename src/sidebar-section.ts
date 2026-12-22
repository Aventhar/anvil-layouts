/**
 * The Layouts section of the Anvil sidebar (src/kit/sidebar.ts): for a note with
 * layout blocks, which layout each uses, with a menu to switch it, and icons to fill
 * in its text, edit the layout and change its settings here. Switching rewrites only the block's `layout:` line. A block holding text
 * under a name its layout has no block for (often left by a block renamed while the
 * note's update was declined) says so, since that text isn't shown. A note with no
 * layout block gets "Add a layout": one chosen from the menu, added at the note's end.
 */

import { App, Notice, Setting, TFile } from "obsidian";
import { FillInModal } from "./fill-in-modal";
import { FENCE_HINT, findFences, indentOf, layoutIdOf } from "./fences";
import { isWindow } from "./windows";
import { processNote } from "./kit/notes";
import { SIDEBAR_ORDER, SidebarSection } from "./kit/sidebar";
import { appendLayoutBlock } from "./insert-block";
import { readItems } from "./reorder";
import { Block, LayoutTemplate } from "./types";
import { LayoutSettingsHost, drawLayoutSettings } from "./sidebar-settings";

/** The Layouts section's id in the Anvil sidebar. */
export const LAYOUT_SECTION_ID = "anvil-layouts.layout";

/** What the section needs from the plugin. */
export interface LayoutSectionHost {
	app: App;
	/** Every saved layout, in the user's order. */
	layouts(): LayoutTemplate[];
	get(id: string): LayoutTemplate | undefined;
	openEditor(id: string): Promise<void>;
	/** Calls back when a layout is saved, with its id, until the returned function is called. */
	onLayoutsChanged(callback: (id?: string) => void): () => void;
	/** For changing a layout's settings from here. */
	settings: LayoutSettingsHost;
}

/** A layout block in a note: the line it opens on, and the layout it names ("" for none). */
interface NoteBlock {
	openLine: number;
	layout: string;
}

/** The layout blocks in a note's text, in order. */
export function noteBlocks(text: string): NoteBlock[] {
	if (!FENCE_HINT.test(text)) return [];
	const lines = text.split("\n");
	// A window's layout is its note's: it isn't switched here.
	return findFences(lines)
		.filter((fence) => !isWindow(lines, fence))
		.map((fence) => ({ openLine: fence.start - 1, layout: layoutIdOf(lines, fence) ?? "" }));
}

/**
 * The note's text with one block's layout changed: its `layout:` line rewritten, or
 * added first in the block when it has none. Null when the block isn't there.
 */
export function switchLayout(text: string, openLine: number, layout: string): string | null {
	const lines = text.split("\n");
	const fence = findFences(lines).find((f) => f.start - 1 === openLine);
	if (!fence) return null;
	const line = `${" ".repeat(fence.indent)}layout: ${layout}`;
	for (let i = fence.start; i < fence.end; i++) {
		if (indentOf(lines[i]) === fence.indent && /^\s*layout\s*:/.test(lines[i])) {
			lines[i] = line;
			return lines.join("\n");
		}
	}
	lines.splice(fence.start, 0, line);
	return lines.join("\n");
}

/** Every block name a layout reads from a note, nested layouts' included. */
export function blockNames(template: LayoutTemplate, get: (id: string) => LayoutTemplate | undefined): Set<string> {
	const names = new Set<string>();
	const seen = new Set<string>();
	const visit = (layout: LayoutTemplate): void => {
		if (seen.has(layout.id)) return;
		seen.add(layout.id);
		const walk = (block: Block): void => {
			names.add(block.id);
			const nested = block.type === "templateRef" && block.content?.templateId ? get(block.content.templateId) : undefined;
			if (nested) visit(nested);
			for (const child of block.children ?? []) walk(child);
		};
		walk(layout.root);
	};
	visit(template);
	return names;
}

/**
 * The names in one block's `blocks:` list that its layout has no block for, in the
 * order written: their text isn't shown. Comment lines Anvil-Layouts wrote don't count.
 */
export function unknownEntries(
	text: string,
	openLine: number,
	template: LayoutTemplate,
	get: (id: string) => LayoutTemplate | undefined
): string[] {
	const lines = text.split("\n");
	const fence = findFences(lines).find((f) => f.start - 1 === openLine);
	const list = fence ? readItems(lines, fence) : null;
	if (!list || list.unreadable) return [];
	const names = blockNames(template, get);
	return list.items.filter((item) => !item.annotation && !names.has(item.key)).map((item) => item.key);
}

export function layoutSection(host: LayoutSectionHost): SidebarSection {
	return {
		id: LAYOUT_SECTION_ID,
		plugin: "anvil-layouts",
		title: "Layouts",
		order: SIDEBAR_ORDER.layout,
		open(el, panel) {
			const { app } = host;
			/** Each note's blocks, read once and again when it changes; absent while being read. */
			const known = new Map<string, NoteBlock[]>();
			/** The text each note's blocks were read from, for checking their entries. */
			const texts = new Map<string, string>();
			const reading = new Set<string>();
			let shown: TFile | null = null;
			/** Which blocks have the layout's settings open, by note and line. */
			const openSettings = new Set<string>();
			/** Layouts saved from here, whose change coming back needs no redraw. */
			const own = new Set<string>();

			const read = (file: TFile): void => {
				if (reading.has(file.path)) return;
				reading.add(file.path);
				void app.vault.cachedRead(file).then((text) => {
					reading.delete(file.path);
					known.set(file.path, noteBlocks(text));
					texts.set(file.path, text);
					if (file === shown || file === panel.note().file) {
						if (file === shown) draw(file);
						panel.refresh();
					}
				});
			};

			const onModify = app.vault.on("modify", (file) => {
				if (file instanceof TFile && known.has(file.path)) {
					known.delete(file.path);
					read(file);
				}
			});
			// A layout saved (a block added or renamed) can change what the note's entries mean.
			const stopLayouts = host.onLayoutsChanged((id) => {
				// Saved from the settings here: they already show it, and redrawing would take the field being typed in.
				if (id && own.has(id)) {
					own.delete(id);
					return;
				}
				if (shown) draw(shown);
			});
			const onRename = app.vault.on("rename", (_file, oldPath) => {
				known.delete(oldPath);
				texts.delete(oldPath);
			});

			const draw = (file: TFile): void => {
				el.empty();
				const blocks = known.get(file.path) ?? [];
				const layouts = host.layouts();
				if (blocks.length === 0 && layouts.length > 0) {
					let chosen = layouts[0].id;
					new Setting(el)
						.setName("Add a layout")
						.setDesc("Adds a layout block at the end of the note.")
						.addDropdown((d) => {
							for (const layout of layouts) d.addOption(layout.id, layout.name);
							d.setValue(chosen).onChange((id) => {
								chosen = id;
							});
						})
						.addButton((b) => {
							b.setButtonText("Add").onClick(() => {
								const template = host.get(chosen);
								if (!template) return;
								b.setDisabled(true);
								// Through the editor when the note is open, so typing not yet saved is kept.
								void processNote(app, file, (text) => appendLayoutBlock(text, template));
							});
						});
					return;
				}
				blocks.forEach((block, n) => {
					const template = block.layout ? host.get(block.layout) : undefined;
					const setting = new Setting(el)
						.setName(blocks.length > 1 ? `Block ${n + 1} uses` : "Uses")
						.setDesc(template ? "" : block.layout ? `“${block.layout}” isn't a saved layout.` : "This block names no layout.")
						.addDropdown((d) => {
							if (!template) d.addOption(block.layout, block.layout ? `${block.layout} (missing)` : "None");
							for (const layout of layouts) d.addOption(layout.id, layout.name);
							d.setValue(block.layout).onChange((id) => {
								void processNote(app, file, (text) => {
									const changed = switchLayout(text, block.openLine, id);
									if (changed === null) new Notice("Couldn't switch the layout: the block has moved in the note. Try again.");
									return changed ?? text;
								}).then(() => {
									known.delete(file.path);
									read(file);
								});
							});
						});
					const stray = template ? unknownEntries(texts.get(file.path) ?? "", block.openLine, template, (id) => host.get(id)) : [];
					if (stray.length > 0) {
						const names = stray.map((name) => `“${name}”`).join(", ");
						setting.setDesc(
							`Not shown: ${names}. The layout has no block by ${stray.length === 1 ? "that name" : "those names"}: rename ${stray.length === 1 ? "it" : "them"} in the note, or add the block to the layout.`
						);
						setting.descEl.addClass("mod-warning");
					}
					// Icons after the menu, so the row holds on a narrow sidebar: fill in the
					// note's text, edit the layout, and its settings here, which open below.
					if (template) {
						setting.settingEl.addClass("al-sidebar-block");
						const key = `${file.path}:${block.openLine}`;
						const isOpen = openSettings.has(key);
						if (FillInModal.hasFields(template, (id) => host.get(id))) {
							setting.addExtraButton((b) =>
								b
									.setIcon("pencil-line")
									.setTooltip("Fill in")
									.onClick(() => new FillInModal(app, file, template, (id) => host.get(id), block.openLine).open())
							);
						}
						setting.addExtraButton((b) =>
							b
								.setIcon("layout-grid")
								.setTooltip("Edit layout")
								.onClick(() => void host.openEditor(template.id))
						);
						setting.addExtraButton((b) => {
							b.setIcon(isOpen ? "chevron-up" : "settings-2")
								.setTooltip(isOpen ? "Close the layout's settings" : "Layout settings: change a block's style here")
								.onClick(() => {
									if (isOpen) openSettings.delete(key);
									else openSettings.add(key);
									draw(file);
								});
							b.extraSettingsEl.toggleClass("is-active", isOpen);
						});
						if (isOpen) drawLayoutSettings(el.createDiv(), template.id, host.settings, (id) => own.add(id));
					}
				});
			};

			return {
				shows(note) {
					const file = note.file;
					if (!file || file.extension !== "md") return false;
					const blocks = known.get(file.path);
					if (!blocks) {
						read(file);
						return false;
					}
					return blocks.length > 0 || host.layouts().length > 0;
				},
				update(note) {
					shown = note.file;
					if (shown) draw(shown);
				},
				close() {
					app.vault.offref(onModify);
					app.vault.offref(onRename);
					stopLayouts();
					el.empty();
				},
			};
		},
	};
}
