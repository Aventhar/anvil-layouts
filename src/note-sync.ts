/**
 * Bringing the notes that use a layout back into step after it is saved.
 *
 * Three things can fall out of date at once — block names a note types into, the
 * comment listing the properties the layout reads, and the order the blocks are
 * listed in. They are found and applied together, and asked about once: three
 * dialogs in a row for one save is a gauntlet, not a safeguard.
 */

import { App, Modal, Setting, TFile } from "obsidian";
import { processNote } from "./kit";
import { FENCE_HINT } from "./fences";

export interface NoteHit {
	file: TFile;
	count: number;
}

/** A rewrite that reports whether it would change anything. */
export type Rewrite = (content: string) => { text: string; count: number };

/** Notes the rewrite would change. Reads from cache — nothing is written. */
export async function findNoteUpdates(app: App, rewrite: Rewrite): Promise<NoteHit[]> {
	const hits: NoteHit[] = [];

	for (const file of app.vault.getMarkdownFiles()) {
		const content = await app.vault.cachedRead(file);
		if (!FENCE_HINT.test(content)) continue;

		const { count } = rewrite(content);
		if (count > 0) hits.push({ file, count });
	}

	return hits;
}

export async function applyNoteUpdates(
	app: App,
	hits: NoteHit[],
	rewrite: Rewrite
): Promise<number> {
	let updated = 0;

	for (const hit of hits) {
		let changed = 0;
		// Re-read inside process(), so an edit made while the dialog was open survives.
		await processNote(app, hit.file, (data) => {
			const result = rewrite(data);
			changed = result.count;
			return result.text;
		});
		if (changed > 0) updated++;
	}

	return updated;
}

const LISTED = 12;

export interface NoteUpdateCopy {
	title: (count: number, noteWord: string) => string;
	body: (count: number, noteWord: string) => string;
	/** What would change, one line each. */
	summary: string[];
	confirm: string;
}

/** One dialog for every "your notes say something slightly out of date" offer. */
export class NoteUpdateModal extends Modal {
	constructor(
		app: App,
		private hits: NoteHit[],
		private copy: NoteUpdateCopy,
		private onConfirm: (always: boolean) => Promise<void>,
		/** Fires however the dialog ends, so offers queue instead of stacking. */
		private onDone: () => void = () => {}
	) {
		super(app);
	}

	private always = false;

	onOpen(): void {
		const noteWord = this.hits.length === 1 ? "note" : "notes";
		this.titleEl.setText(this.copy.title(this.hits.length, noteWord));

		this.contentEl.createEl("p", { text: this.copy.body(this.hits.length, noteWord) });

		if (this.copy.summary.length > 0) {
			const changes = this.contentEl.createEl("ul", { cls: "al-dialog-list" });
			for (const line of this.copy.summary) changes.createEl("li", { text: line });
		}

		this.contentEl.createEl("p", { cls: "al-dialog-aside", text: "Notes affected:" });

		const list = this.contentEl.createEl("ul", { cls: "al-dialog-list" });
		for (const hit of this.hits.slice(0, LISTED)) {
			list.createEl("li", { text: hit.file.path });
		}
		if (this.hits.length > LISTED) {
			list.createEl("li", { text: `…and ${this.hits.length - LISTED} more` });
		}

		new Setting(this.contentEl)
			.setName("Always update, without asking")
			.setDesc("Changeable later in the plugin's settings.")
			.addToggle((toggle) => toggle.setValue(false).onChange((v) => (this.always = v)));

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Leave them").onClick(() => this.close()))
			.addButton((btn) =>
				btn
					.setButtonText(this.copy.confirm)
					.setCta()
					.onClick(async () => {
						this.close();
						await this.onConfirm(this.always);
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
		this.onDone();
	}
}
