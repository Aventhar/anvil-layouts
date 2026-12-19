/**
 * The Layout section of the Anvil sidebar (src/kit/sidebar.ts): for a note with
 * layout blocks, which layout each uses, with a menu to switch it, Edit layout, and
 * Fill in. Switching rewrites only the block's `layout:` line.
 */

import { App, Notice, Setting, TFile } from "obsidian";
import { FillInModal } from "./fill-in-modal";
import { FENCE_HINT, findFences, indentOf, layoutIdOf } from "./fences";
import { SIDEBAR_ORDER, SidebarSection } from "./kit/sidebar";
import { LayoutTemplate } from "./types";

/** The Layout section's id in the Anvil sidebar. */
export const LAYOUT_SECTION_ID = "anvil-layouts.layout";

/** What the section needs from the plugin. */
export interface LayoutSectionHost {
	app: App;
	/** Every saved layout, in the user's order. */
	layouts(): LayoutTemplate[];
	get(id: string): LayoutTemplate | undefined;
	openEditor(id: string): Promise<void>;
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
	return findFences(lines).map((fence) => ({ openLine: fence.start - 1, layout: layoutIdOf(lines, fence) ?? "" }));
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

export function layoutSection(host: LayoutSectionHost): SidebarSection {
	return {
		id: LAYOUT_SECTION_ID,
		plugin: "anvil-layouts",
		title: "Layout",
		order: SIDEBAR_ORDER.layout,
		open(el, panel) {
			const { app } = host;
			/** Each note's blocks, read once and again when it changes; absent while being read. */
			const known = new Map<string, NoteBlock[]>();
			const reading = new Set<string>();
			let shown: TFile | null = null;

			const read = (file: TFile): void => {
				if (reading.has(file.path)) return;
				reading.add(file.path);
				void app.vault.cachedRead(file).then((text) => {
					reading.delete(file.path);
					known.set(file.path, noteBlocks(text));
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
			const onRename = app.vault.on("rename", (_file, oldPath) => known.delete(oldPath));

			const draw = (file: TFile): void => {
				el.empty();
				const blocks = known.get(file.path) ?? [];
				const layouts = host.layouts();
				blocks.forEach((block, n) => {
					const template = block.layout ? host.get(block.layout) : undefined;
					const setting = new Setting(el)
						.setName(blocks.length > 1 ? `Block ${n + 1} uses` : "Uses")
						.setDesc(template ? "" : block.layout ? `"${block.layout}" isn't a saved layout.` : "This block names no layout.")
						.addDropdown((d) => {
							if (!template) d.addOption(block.layout, block.layout ? `${block.layout} (missing)` : "None");
							for (const layout of layouts) d.addOption(layout.id, layout.name);
							d.setValue(block.layout).onChange((id) => {
								void app.vault
									.process(file, (text) => {
										const changed = switchLayout(text, block.openLine, id);
										if (changed === null) new Notice("That layout block has moved: look again and try once more.");
										return changed ?? text;
									})
									.then(() => {
										known.delete(file.path);
										read(file);
									});
							});
						});
					// Under the menu, in the same row.
					if (template) {
						setting.addButton((b) => b.setButtonText("Edit layout").onClick(() => void host.openEditor(template.id)));
						if (FillInModal.hasFields(template, (id) => host.get(id))) {
							setting.addButton((b) =>
								b.setButtonText("Fill in…").onClick(() => new FillInModal(app, file, template, (id) => host.get(id), block.openLine).open())
							);
						}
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
					return blocks.length > 0;
				},
				update(note) {
					shown = note.file;
					if (shown) draw(shown);
				},
				close() {
					app.vault.offref(onModify);
					app.vault.offref(onRename);
					el.empty();
				},
			};
		},
	};
}
