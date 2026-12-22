import { App, Modal, Notice, Setting, TFile, parseYaml } from "obsidian";
import { processNote } from "./kit";
import { sameValue } from "./kit/same";
import { guardUnsaved, UnsavedGuard } from "./kit/ui/unsaved";
import { PictureFileModal } from "./kit/ui/pickers";
import { FillableBlock, fenceSource, fillableBlocks, findLayoutFence, setBlockTexts } from "./fill-in";
import { noteBlocks } from "./renderer";
import { InstanceSpec, LayoutTemplate } from "./types";

/**
 * The form behind "Fill in": one field per block whose text this note supplies,
 * holding what the note has now, with the layout's own text as the hint. Saving
 * writes only the fields that changed into the note's layout block.
 */
export class FillInModal extends Modal {
	private fields: FillableBlock[];
	private initial: Record<string, string> = {};
	private values: Record<string, string> = {};
	private guard: UnsavedGuard;

	constructor(
		app: App,
		private file: TFile,
		private template: LayoutTemplate,
		lookup: (id: string) => LayoutTemplate | undefined,
		/** The line the layout block opens on, when known, for a note with several. */
		private openLine?: number
	) {
		super(app);
		this.fields = fillableBlocks(template, lookup);
		this.guard = guardUnsaved(this, {
			changed: () => !sameValue(this.values, this.initial),
			save: () => this.save(),
			message: `What you filled in for “${file.basename}” isn't saved.`,
		});
	}

	/** Whether this layout has anything for a note to fill in. */
	static hasFields(template: LayoutTemplate, lookup: (id: string) => LayoutTemplate | undefined): boolean {
		return fillableBlocks(template, lookup).length > 0;
	}

	async onOpen(): Promise<void> {
		this.modalEl.addClass("al-fill-in-modal");
		this.titleEl.setText(`Fill in “${this.template.name}”`);

		const current = await this.readCurrent();
		for (const { block } of this.fields) {
			const value = current[block.id] ?? "";
			this.initial[block.id] = value;
			this.values[block.id] = value;
		}

		const { contentEl } = this;
		contentEl.createEl("p", {
			cls: "setting-item-description",
			text:
				`Text for “${this.file.basename}” only. Leave a field empty to show the ` +
				"layout's own text instead.",
		});

		let group: string | undefined;
		for (const fillable of this.fields) {
			if (fillable.nestedIn !== group) {
				group = fillable.nestedIn;
				if (group) new Setting(contentEl).setName(`From “${group}”`).setHeading();
			}
			this.renderField(contentEl, fillable);
		}

		new Setting(contentEl)
			.addButton((b) =>
				b.setButtonText("Cancel").onClick(() => {
					this.guard.leave();
					this.close();
				})
			)
			.addButton((b) =>
				b
					.setButtonText("Save")
					.setCta()
					.onClick(() => void this.save())
			);

		// Typing starts in the first field.
		contentEl.querySelector<HTMLElement>("input, textarea")?.focus();

		// Cmd/Ctrl+Enter saves from anywhere in the form, as in Obsidian's own dialogs.
		this.scope.register(["Mod"], "Enter", (evt) => {
			evt.preventDefault();
			void this.save();
			return false;
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private renderField(el: HTMLElement, { block, fallbackFor }: FillableBlock): void {
		const content = block.content;
		const setting = new Setting(el).setName(displayName(block.id, content?.label));
		const notes = [fallbackFor ? `Shown only when ${fallbackFor} is empty.` : ""];
		setting.setDesc(notes.filter(Boolean).join(" "));

		const hint = (content?.value?.trim() || content?.placeholder || "").split("\n")[0];
		const write = (value: string): void => {
			this.values[block.id] = value;
		};

		if (block.type === "markdown") {
			setting.settingEl.addClass("al-fill-in-long");
			setting.addTextArea((area) => {
				area.setValue(this.values[block.id]).setPlaceholder(hint).onChange(write);
				area.inputEl.rows = Math.min(12, Math.max(3, this.values[block.id].split("\n").length + 1));
			});
			return;
		}

		setting.addText((text) => {
			text.setValue(this.values[block.id]).setPlaceholder(hint).onChange(write);
			if (block.type === "image") {
				setting.addButton((b) =>
					b.setButtonText("Choose…").onClick(() => {
						new PictureFileModal(this.app, "Find a picture in this vault", (file) => {
							text.setValue(file.path);
							write(file.path);
						}).open();
					})
				);
			}
		});
	}

	/** What the note has now, read from its layout block. */
	private async readCurrent(): Promise<Record<string, string>> {
		const lines = (await this.app.vault.read(this.file)).split("\n");
		const fence = findLayoutFence(lines, this.template.id, this.openLine);
		if (!fence) return {};
		try {
			const blocks = noteBlocks((parseYaml(fenceSource(lines, fence)) as InstanceSpec | null)?.blocks);
			const out: Record<string, string> = {};
			// A multi-line entry ends in a newline that nobody typed.
			for (const [id, value] of Object.entries(blocks ?? {})) out[id] = value.replace(/\n$/, "");
			return out;
		} catch {
			return {};
		}
	}

	private async save(): Promise<void> {
		const changed: Record<string, string | undefined> = {};
		for (const [id, value] of Object.entries(this.values)) {
			if (value !== this.initial[id]) changed[id] = value.trim() === "" ? undefined : value;
		}
		this.guard.leave();
		this.close();
		if (Object.keys(changed).length === 0) return;

		const order = this.fields.map((f) => f.block.id);
		let wrote = false;
		let missing = false;
		let refused = false;
		// Re-read inside process(), so an edit made while the form was open survives.
		await processNote(this.app, this.file, (data) => {
			const lines = data.split("\n");
			if (!findLayoutFence(lines, this.template.id, this.openLine)) {
				missing = true;
				return data;
			}
			const result = setBlockTexts(data, this.template.id, changed, order, this.openLine);
			wrote = result.changed;
			refused = result.refused === true;
			return result.text;
		});
		if (missing) new Notice(`“${this.file.basename}” no longer has a block for this layout.`);
		else if (refused) new Notice(`Couldn't save to “${this.file.basename}”: its blocks: line holds YAML that can't be edited here. Put each entry on a line of its own.`);
		else if (wrote) new Notice(`Saved to “${this.file.basename}”.`);
	}
}

/** "mark_time" → "Mark time"; a label, when the block has one, wins. */
function displayName(id: string, label?: string): string {
	const fromLabel = label?.replace(/[*_`#]/g, "").replace(/:\s*$/, "").trim();
	if (fromLabel) return fromLabel;
	const words = id.replace(/[_-]+/g, " ").trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}
