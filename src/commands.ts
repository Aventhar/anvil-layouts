/**
 * Anvil-Layouts' commands. Their ids never change: hotkeys are bound to them.
 */

import { App, Editor, Modal, Notice, Setting, TFile } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import { PickLayoutModal } from "./editor/choose-layout";
import { layoutIdsIn } from "./fences";
import { FillInModal } from "./fill-in-modal";
import { FoldOutcome, NEEDS_TEXT_FALLBACK, foldSections } from "./fold";
import { layoutBlockLines } from "./insert-block";
import { plural } from "./kit";
import { Block, LayoutTemplate } from "./types";

/** The command names, as the menu, the command palette and window titles say them. */
export const COMMAND_NAMES = {
	fillIn: "Fill in this note's layout",
	insertBlock: "Insert layout block",
	fold: "Fold sections into the layout block",
	openEditor: "Open layout editor",
} as const;

export function registerCommands(plugin: AnvilLayoutsPlugin): void {
	plugin.addCommand({
		id: "fill-in-layout",
		name: COMMAND_NAMES.fillIn,
		checkCallback: (checking) => {
			const file = plugin.app.workspace.getActiveFile();
			if (!file || file.extension !== "md") return false;
			if (!checking) void fillInNote(plugin, file);
			return true;
		},
	});

	plugin.addCommand({
		id: "insert-layout-block",
		name: COMMAND_NAMES.insertBlock,
		editorCallback: (editor) => {
			// A fence on line 1 shows raw in Live Preview, because the cursor lands
			// inside it when the note opens. A leading blank line avoids that.
			const atTop = editor.getCursor().line === 0;
			const lines = [...layoutBlockLines(plugin.allTemplates()[0]), ""];
			editor.replaceSelection((atTop ? "\n" : "") + lines.join("\n"));
		},
	});

	plugin.addCommand({
		id: "fold-sections",
		name: COMMAND_NAMES.fold,
		editorCallback: (editor) => {
			const result = foldSections(editor.getValue(), (id) => plugin.get(id));

			if (result.folded.length > 0) editor.setValue(result.text);

			// A dialog rather than a notice: every skip names something the user can
			// go and change, and a notice that says so disappears before it is read.
			if (result.skipped.length > 0) {
				new FoldReportModal(plugin.app, plugin, editor, result).open();
				return;
			}

			new Notice(
				result.folded.length > 0
					? `Folded ${plural(result.folded.length, "section")} into the layout block.`
					: "Nothing to fold: no block in this note's layouts shows a section."
			);
		},
	});

	plugin.addCommand({
		id: "open-layout-editor",
		name: COMMAND_NAMES.openEditor,
		callback: () => void plugin.openEditor(),
	});
}

/** The Fill in command: the note's layout, or a choice when it uses several. */
async function fillInNote(plugin: AnvilLayoutsPlugin, file: TFile): Promise<void> {
	const ids = layoutIdsIn(await plugin.app.vault.cachedRead(file));
	const lookup = (id: string): LayoutTemplate | undefined => plugin.get(id);
	const fillable = ids
		.map((id) => plugin.get(id))
		.filter((t): t is LayoutTemplate => !!t && FillInModal.hasFields(t, lookup));
	if (fillable.length === 0) {
		new Notice(
			ids.length === 0
				? "Nothing to fill in: this note has no layout block."
				: "Nothing to fill in: this note's layout reads only properties and sections."
		);
		return;
	}
	const open = (id: string): void => {
		const template = plugin.get(id);
		if (template) new FillInModal(plugin.app, file, template, lookup).open();
	};
	if (fillable.length === 1) return open(fillable[0].id);
	new PickLayoutModal(
		plugin.app,
		fillable,
		{
			title: "Fill in which layout?",
			body: "This note uses more than one layout with text to fill in.",
			confirm: "Fill in",
		},
		open
	).open();
}

/**
 * Points the named blocks at free text when their binding resolves to nothing.
 *
 * Folding deletes the heading a block reads, so a block whose fallback is a fixed
 * message would show that message forever. Editing a builtin saves a copy, exactly
 * as the editor does.
 */
async function useTextFallback(plugin: AnvilLayoutsPlugin, blocks: FoldOutcome[]): Promise<void> {
	const byLayout = new Map<string, Set<string>>();
	for (const item of blocks) {
		const ids = byLayout.get(item.layout) ?? new Set<string>();
		ids.add(item.block);
		byLayout.set(item.layout, ids);
	}

	const templates = plugin.data.templates;
	for (const [layoutId, blockIds] of byLayout) {
		const template = plugin.get(layoutId);
		if (!template) continue;

		const copy = JSON.parse(JSON.stringify(template)) as LayoutTemplate;
		const walk = (block: Block): void => {
			if (blockIds.has(block.id) && block.content) block.content.fallback = "literal";
			for (const child of block.children ?? []) walk(child);
		};
		walk(copy.root);

		const index = templates.findIndex((t) => t.id === layoutId);
		if (index === -1) templates.push(copy);
		else templates[index] = copy;
	}

	await plugin.save();
	for (const layoutId of byLayout.keys()) plugin.notifyTemplateChanged(layoutId);
}

/**
 * Asked as one question rather than reported as a result.
 *
 * The only skip worth a dialog is the one the user can clear from here, so that is
 * what the wording is about; anything else is listed underneath and needs no decision.
 */
class FoldReportModal extends Modal {
	constructor(
		app: App,
		private plugin: AnvilLayoutsPlugin,
		private editor: Editor,
		private result: { folded: FoldOutcome[]; skipped: FoldOutcome[] }
	) {
		super(app);
	}

	onOpen(): void {
		const { folded, skipped } = this.result;
		const fixable = skipped.filter((s) => s.reason === NEEDS_TEXT_FALLBACK);
		const rest = skipped.filter((s) => s.reason !== NEEDS_TEXT_FALLBACK);

		if (folded.length > 0) {
			this.contentEl.createEl("p", {
				text: `Folded into the layout block: ${folded.map((f) => `“${f.heading}”`).join(", ")}.`,
			});
		}

		if (fixable.length > 0) this.askAboutFixable(fixable);
		else this.titleEl.setText("Some sections weren't folded");

		if (rest.length > 0) {
			this.contentEl.createEl("p", {
				cls: "al-dialog-aside",
				text: fixable.length > 0 ? "Also left alone:" : "Left alone:",
			});
			const list = this.contentEl.createEl("ul", { cls: "al-dialog-list" });
			for (const item of rest) {
				list.createEl("li", { text: `“${item.heading}”: ${item.reason}` });
			}
		}

		if (fixable.length === 0) {
			new Setting(this.contentEl).addButton((btn) => btn.setButtonText("OK").setCta().onClick(() => this.close()));
		}
	}

	/** The question, and the button that answers it. */
	private askAboutFixable(fixable: FoldOutcome[]): void {
		const one = fixable.length === 1;

		this.titleEl.setText(
			one
				? `Fold “${fixable[0].heading}” into the layout block?`
				: `Fold ${fixable.length} sections into the layout block?`
		);

		this.contentEl.createEl("p", {
			text: one
				? `The “${fixable[0].block}” block shows a fixed message whenever its heading ` +
					"is missing, and folding the section removes that heading."
				: "These blocks show a fixed message whenever their heading is missing, and " +
					"folding a section removes that heading.",
		});

		if (!one) {
			const list = this.contentEl.createEl("ul", { cls: "al-dialog-list" });
			for (const item of fixable) {
				list.createEl("li", { text: `“${item.heading}” → the “${item.block}” block` });
			}
		}

		this.contentEl.createEl("p", {
			text: one ? "Change the block to show your folded text?" : "Change them to show your folded text?",
		});

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((btn) =>
				btn
					.setButtonText(one ? "Change it and fold" : "Change them and fold")
					.setCta()
					.onClick(async () => {
						await useTextFallback(this.plugin, fixable);
						const again = foldSections(this.editor.getValue(), (id) => this.plugin.get(id));
						if (again.folded.length > 0) this.editor.setValue(again.text);
						this.close();
						new Notice(`Folded ${plural(again.folded.length, "section")} into the layout block.`);
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
