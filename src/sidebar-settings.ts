/**
 * A layout's settings in the Anvil sidebar's Layouts section: pick one of its blocks and
 * change how it looks and what it shows, with the same panel the layout editor has,
 * without opening the editor. Changes are saved to the layout as they settle, for every
 * note that uses it, and can be undone from here while Obsidian is open.
 *
 * The blocks themselves stay as they are: no renaming, no changing type, no adding or
 * removing. Those are the layout editor's, as they change what notes file their text
 * under. A layout open in the editor is changed there, so the two never write over each
 * other.
 */

import { App, Notice, Setting, debounce } from "obsidian";
import { renderInspector } from "./editor/inspector";
import { InspectorContext } from "./editor/inspector/context";
import { groupSections } from "./editor/sections";
import { Block, LayoutTemplate } from "./types";

/** What the panel needs from the plugin. */
export interface LayoutSettingsHost {
	app: App;
	get(id: string): LayoutTemplate | undefined;
	/** Whether a layout is open in a layout editor. */
	isEditing(id: string): boolean;
	openEditor(id: string): Promise<void>;
	/** Saves a layout, for every note that uses it. */
	saveLayout(template: LayoutTemplate): Promise<void>;
	/** The block panel's context, as the layout editor builds it, for a layout being changed here. */
	inspectorContext(draft: LayoutTemplate, hooks: Pick<InspectorContext, "onChange" | "redraw">): InspectorContext;
	/** The block panel's folded sections, shared with the layout editor. */
	isCollapsed(name: string): boolean;
	setCollapsed(names: string[], collapsed: boolean): void;
	/** All settings, or the fewer most layouts need: shared with the layout editor. */
	advanced(): boolean;
	setAdvanced(on: boolean): void;
}

/** What the panel keeps across redraws, for each layout. */
interface LayoutSettingsState {
	/** The block whose settings show. */
	block: string;
	/** The layout as it was before each change saved from here, newest last. */
	undo: string[];
}

const UNDO_LIMIT = 20;
const states = new Map<string, LayoutSettingsState>();

/** A layout's blocks, in order, each with how deep it sits. */
function blocksOf(root: Block, depth = 0, out: Array<{ block: Block; depth: number }> = []): Array<{ block: Block; depth: number }> {
	out.push({ block: root, depth });
	for (const child of root.children ?? []) blocksOf(child, depth + 1, out);
	return out;
}

/**
 * Draws a layout's settings into `el`. `ownWrite` is told when a save from here is about
 * to come back as a change to the layout, so the section doesn't redraw under the cursor.
 */
export function drawLayoutSettings(el: HTMLElement, layoutId: string, host: LayoutSettingsHost, ownWrite: (id: string) => void): void {
	el.empty();
	el.addClass("al-sidebar-settings");
	const saved = host.get(layoutId);
	if (!saved) return;
	if (host.isEditing(layoutId)) {
		new Setting(el)
			.setDesc(`${saved.name} is open in the layout editor. Change it there, so the two don't write over each other.`)
			.addButton((b) => b.setButtonText("Show the editor").onClick(() => void host.openEditor(layoutId)));
		return;
	}
	const state = states.get(layoutId) ?? { block: saved.root.id, undo: [] };
	states.set(layoutId, state);
	// Changed here as a copy, and saved whole as changes settle.
	const draft = JSON.parse(JSON.stringify(saved)) as LayoutTemplate;
	const blocks = blocksOf(draft.root);
	const block = blocks.find((b) => b.block.id === state.block)?.block ?? draft.root;
	state.block = block.id;

	let before = JSON.stringify(saved);
	const save = debounce(
		() => {
			const after = JSON.stringify(draft);
			if (after === before) return;
			state.undo.push(before);
			if (state.undo.length > UNDO_LIMIT) state.undo.shift();
			before = after;
			ownWrite(layoutId);
			void host.saveLayout(JSON.parse(after) as LayoutTemplate).then(() => drawUndo());
		},
		500,
		true
	);

	new Setting(el)
		.setName("Block")
		.setDesc("Whose settings show below. Renaming, adding and removing blocks are the layout editor's.")
		.addDropdown((d) => {
			for (const { block: b, depth } of blocks) d.addOption(b.id, `${"  ".repeat(depth)}${depth ? "· " : ""}${b.id === draft.root.id ? "Whole layout" : b.id}`);
			d.setValue(block.id).onChange((id) => {
				state.block = id;
				drawLayoutSettings(el, layoutId, host, ownWrite);
			});
		});

	new Setting(el)
		.setName("All settings")
		.setDesc("Off, only the settings most layouts need. The same as the layout editor's All settings.")
		.addToggle((t) =>
			t.setValue(host.advanced()).onChange((on) => {
				host.setAdvanced(on);
				drawLayoutSettings(el, layoutId, host, ownWrite);
			})
		);

	const undoEl = el.createDiv();
	const drawUndo = (): void => {
		undoEl.empty();
		new Setting(undoEl)
			.setName("Undo")
			.setDesc(state.undo.length ? "Takes back the last change made here." : "Changes made here can be undone, while Obsidian is open.")
			.addButton((b) =>
				b
					.setButtonText("Undo")
					.setDisabled(!state.undo.length)
					.onClick(() => {
						const last = state.undo.pop();
						if (!last) return;
						ownWrite(layoutId);
						void host.saveLayout(JSON.parse(last) as LayoutTemplate).then(() => {
							new Notice(`Undid the last change to “${saved.name}”.`);
							drawLayoutSettings(el, layoutId, host, ownWrite);
						});
					})
			);
	};
	drawUndo();

	const body = el.createDiv({ cls: "al-editor-inspector al-sidebar-inspector" });
	const ctx = host.inspectorContext(draft, {
		onChange: (redraw) => {
			save();
			// Fields that come and go with a value are drawn again once it's saved.
			if (redraw?.fields) {
				save.run();
				drawLayoutSettings(el, layoutId, host, ownWrite);
			}
		},
		redraw: () => drawLayoutSettings(el, layoutId, host, ownWrite),
	});
	renderInspector(body, block, { ...ctx, fixedBlocks: true });
	// A finished edit (a box left, a dropdown, a switch) can change which fields apply.
	body.addEventListener("change", () => {
		body.win.setTimeout(() => {
			save.run();
		}, 0);
	});
	groupSections(body, {
		isCollapsed: (name) => host.isCollapsed(name),
		setCollapsed: (names, collapsed) => host.setCollapsed(names, collapsed),
	});
}
