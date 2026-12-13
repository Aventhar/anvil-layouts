import { App, FuzzyMatch, FuzzySuggestModal, TFile } from "obsidian";
import { FENCE_HINT, layoutIdsIn } from "../fences";

/**
 * "Preview with…": which note the editor's preview borrows its data from.
 *
 * Left alone, the preview uses the last note that was open. Choosing a note pins it
 * for that layout until another is chosen, or "The open note" again — for as long
 * as Obsidian is running. Kept per layout, since a note that suits a recipe card
 * says nothing useful to a character sheet.
 */
const pinned = new Map<string, TFile>();

/** The note pinned for this layout, while it still exists. */
export function pinnedPreviewNote(app: App, layoutId: string): TFile | null {
	const file = pinned.get(layoutId);
	if (!file) return null;
	// A renamed note keeps its TFile, so the pin follows it; a deleted one does not.
	if (app.vault.getAbstractFileByPath(file.path) !== file) {
		pinned.delete(layoutId);
		return null;
	}
	return file;
}

export function pinPreviewNote(layoutId: string, file: TFile | null): void {
	if (file) pinned.set(layoutId, file);
	else pinned.delete(layoutId);
}

/** Gives a duplicated layout the same note as the one it was copied from. */
export function copyPreviewPin(from: string, to: string): void {
	const file = pinned.get(from);
	if (file) pinned.set(to, file);
}

interface Choice {
	/** Null for "The open note". */
	file: TFile | null;
	usesLayout: boolean;
}

/** Notes whose layout blocks name this layout. Read from cache; nothing is written. */
async function notesUsing(app: App, layoutId: string): Promise<Set<TFile>> {
	const found = new Set<TFile>();
	for (const file of app.vault.getMarkdownFiles()) {
		const content = await app.vault.cachedRead(file);
		if (FENCE_HINT.test(content) && layoutIdsIn(content).includes(layoutId)) found.add(file);
	}
	return found;
}

export class PreviewNoteModal extends FuzzySuggestModal<Choice> {
	private choices: Choice[] = [];

	private constructor(
		app: App,
		private current: TFile | null,
		private onChoose: (file: TFile | null) => void
	) {
		super(app);
		this.setPlaceholder("Preview with which note?");
		this.setInstructions([
			{ command: "↑↓", purpose: "to move" },
			{ command: "↵", purpose: "to preview with it" },
			{ command: "esc", purpose: "to keep the current one" },
		]);
	}

	/**
	 * Opens the picker. Notes using the layout come first, then the rest, most
	 * recently changed first — the note wanted is usually one of those.
	 */
	static async open(
		app: App,
		layoutId: string,
		current: TFile | null,
		onChoose: (file: TFile | null) => void
	): Promise<void> {
		const modal = new PreviewNoteModal(app, current, onChoose);
		const using = await notesUsing(app, layoutId);
		const byRecent = (a: TFile, b: TFile): number => b.stat.mtime - a.stat.mtime;
		const notes = app.vault.getMarkdownFiles();
		modal.choices = [
			{ file: null, usesLayout: false },
			...notes.filter((f) => using.has(f)).sort(byRecent).map((file) => ({ file, usesLayout: true })),
			...notes.filter((f) => !using.has(f)).sort(byRecent).map((file) => ({ file, usesLayout: false })),
		];
		modal.open();
	}

	getItems(): Choice[] {
		return this.choices;
	}

	getItemText(choice: Choice): string {
		return choice.file ? choice.file.path.replace(/\.md$/, "") : "The open note";
	}

	renderSuggestion(match: FuzzyMatch<Choice>, el: HTMLElement): void {
		const { file, usesLayout } = match.item;
		el.addClass("lf-preview-note-choice");
		const main = el.createDiv({ cls: "lf-preview-note-name" });
		if (!file) {
			main.setText("The open note");
			el.createDiv({
				cls: "lf-preview-note-path",
				text: "Follow whichever note was open last",
			});
			return;
		}
		main.setText(file.basename);
		if (usesLayout) main.createSpan({ cls: "lf-preview-note-tag", text: "uses this layout" });
		if (file === this.current) main.createSpan({ cls: "lf-preview-note-tag", text: "previewing" });
		const folder = file.parent && !file.parent.isRoot() ? file.parent.path : "";
		if (folder) el.createDiv({ cls: "lf-preview-note-path", text: folder });
	}

	onChooseItem(choice: Choice): void {
		this.onChoose(choice.file);
	}
}
