/**
 * Editing a note's own text where the layout draws it, in Live Preview.
 *
 * A block showing text the note types — or the layout's default standing in for it —
 * turns into a text box when clicked. Saving writes that one entry of the layout
 * block, the same way Fill in does, so every other line of the note is untouched.
 */

import { App, Notice, Scope, TFile } from "obsidian";
import { processNote } from "./kit";
import { findLayoutFence, setBlockTexts } from "./fill-in";

export interface InlineEditTarget {
	app: App;
	file: TFile;
	layoutId: string;
	/** The line the layout block opens on, read when saving: lines above may change. */
	openLine: () => number | undefined;
	/** Block names in the layout's order, so a new entry lands where Fill in would put it. */
	order: () => string[];
}

/**
 * Things a click should keep doing what it does, rather than start editing. Not
 * "anything editable": in Live Preview the whole note is, layout included.
 */
const INTERACTIVE = "a, button, input, textarea, select, label, summary, .al-fill-in-button";

/** Events CodeMirror would otherwise take from the box, moving the cursor or the text. */
const KEPT_EVENTS = [
	"mousedown", "mouseup", "click", "dblclick", "keydown", "keyup", "keypress",
	"beforeinput", "input", "paste", "copy", "cut", "compositionstart", "compositionend",
	"focusin", "selectstart", "dragstart", "drop", "contextmenu",
] as const;

export function attachInlineEditing(container: HTMLElement, target: InlineEditTarget): void {
	container.addEventListener(
		"mousedown",
		(evt) => {
			const block = editableAt(container, evt.target);
			// Stopping it here keeps Live Preview from opening the block's source.
			if (block) evt.stopPropagation();
		},
		true
	);
	container.addEventListener("click", (evt) => {
		const block = editableAt(container, evt.target);
		if (!block) return;
		evt.preventDefault();
		evt.stopPropagation();
		startEditing(block, target);
	});
}

/** The editable block under a click, in Live Preview only. Reading view stays read-only. */
function editableAt(container: HTMLElement, node: EventTarget | null): HTMLElement | null {
	if (!(node instanceof Element)) return null;
	if (!container.closest(".markdown-source-view")) return null;
	if (node.closest(INTERACTIVE) || node.closest(".al-inline-editing")) return null;
	const block = node.closest<HTMLElement>("[data-al-edit-id]");
	return block && container.contains(block) ? block : null;
}

function startEditing(block: HTMLElement, target: InlineEditTarget): void {
	const id = block.dataset.alEditId;
	if (!id) return;
	const initial = block.dataset.alNoteText ?? "";
	const oneLine = block.dataset.alOneLine === "true";

	const hidden = Array.from(block.children) as HTMLElement[];
	const hiddenText = Array.from(block.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE);
	for (const child of hidden) child.addClass("al-inline-hidden");
	const textHolder = block.createSpan({ cls: "al-inline-hidden" });
	for (const node of hiddenText) textHolder.appendChild(node);

	block.addClass("al-inline-editing");
	const box = block.createEl("textarea", {
		cls: "al-inline-editor",
		attr: { "aria-label": `Text for ${id}`, rows: "1", spellcheck: "true" },
	});
	box.value = initial;
	box.placeholder = block.dataset.alPlaceholder || "Type here…";
	const fit = (): void => {
		// Back to its one-row height first, so the text's own height can be measured and
		// the box fit to it.
		box.style.removeProperty("height");
		box.setCssProps({ height: `${box.scrollHeight}px` });
	};

	let done = false;
	const finish = async (save: boolean): Promise<void> => {
		if (done) return;
		done = true;
		target.app.keymap.popScope(scope);
		const value = box.value;
		box.remove();
		block.removeClass("al-inline-editing");
		for (const child of hidden) child.removeClass("al-inline-hidden");
		for (const node of Array.from(textHolder.childNodes)) block.insertBefore(node, textHolder);
		textHolder.remove();
		if (save && value !== initial) await write(target, id, value);
	};

	// Obsidian takes its own hotkeys before the box sees them — Mod+Enter among them —
	// so the box claims the keys it uses for as long as it is open, as a dialog would.
	const scope = new Scope(target.app.scope);
	// A redraw can take the box away without a blur. Then the key is let through and
	// the scope released, rather than left holding Escape for the rest of the session.
	const key = (save: boolean) => (): boolean => {
		if (!box.isConnected) {
			done = true;
			target.app.keymap.popScope(scope);
			return true;
		}
		void finish(save);
		return false;
	};
	scope.register(["Mod"], "Enter", key(true));
	scope.register([], "Escape", key(false));
	if (oneLine) scope.register([], "Enter", key(true));
	target.app.keymap.pushScope(scope);

	for (const name of KEPT_EVENTS) box.addEventListener(name, (evt) => evt.stopPropagation());
	box.addEventListener("input", fit);
	box.addEventListener("blur", () => void finish(true));

	fit();
	box.focus();
	box.setSelectionRange(box.value.length, box.value.length);
}

/** Writes one block's text. An empty box removes the entry, so the layout's own text returns. */
async function write(target: InlineEditTarget, id: string, value: string): Promise<void> {
	let missing = false;
	let refused = false;
	// Re-read inside process(), so an edit made meanwhile is kept.
	await processNote(target.app, target.file, (data) => {
		const openLine = target.openLine();
		if (!findLayoutFence(data.split("\n"), target.layoutId, openLine)) {
			missing = true;
			return data;
		}
		const text = value.trim() === "" ? undefined : value.replace(/\s+$/, "");
		const result = setBlockTexts(data, target.layoutId, { [id]: text }, target.order(), openLine);
		refused = result.refused === true;
		return result.text;
	});
	if (missing) new Notice(`“${target.file.basename}” no longer has a block for this layout.`);
	else if (refused) new Notice(`Couldn’t save to “${target.file.basename}”: its blocks: line holds YAML that can’t be edited here. Put each entry on a line of its own.`);
}
