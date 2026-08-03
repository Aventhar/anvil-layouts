import { App, Modal, Setting } from "obsidian";
import { LayoutTemplate } from "../types";

/**
 * Asked only when a note uses more than one layout.
 *
 * The list is exactly the layouts that note declares, not every layout in the vault:
 * the question is which of these you came to edit, and offering the others would turn
 * a two-way choice into a search.
 */
export class ChooseLayoutModal extends Modal {
	private chosen: string;

	constructor(
		app: App,
		private options: LayoutTemplate[],
		private onChoose: (id: string) => void
	) {
		super(app);
		this.chosen = options[0]?.id ?? "";
	}

	onOpen(): void {
		this.titleEl.setText("Which layout do you want to edit?");

		this.contentEl.createEl("p", {
			text:
				`This note uses ${this.options.length} layouts. Nothing is loaded until you ` +
				"pick one — closing this leaves the editor empty.",
		});

		new Setting(this.contentEl).setName("Layout").addDropdown((dd) => {
			for (const template of this.options) dd.addOption(template.id, template.name);
			dd.setValue(this.chosen).onChange((value) => (this.chosen = value));
		});

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((btn) =>
				btn
					.setButtonText("Open")
					.setCta()
					.onClick(() => {
						this.close();
						if (this.chosen) this.onChoose(this.chosen);
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** A plain "which layout?" prompt, for anything that is not the note's own list. */
export class PickLayoutModal extends Modal {
	private chosen: string;

	constructor(
		app: App,
		private options: LayoutTemplate[],
		private copy: { title: string; body: string; confirm: string },
		private onChoose: (id: string) => void
	) {
		super(app);
		this.chosen = options[0]?.id ?? "";
	}

	onOpen(): void {
		this.titleEl.setText(this.copy.title);
		this.contentEl.createEl("p", { text: this.copy.body });

		if (this.options.length === 0) {
			this.contentEl.createEl("p", {
				cls: "lf-editor-hint",
				text: "There are no other layouts to copy from yet.",
			});
			new Setting(this.contentEl).addButton((btn) =>
				btn.setButtonText("Close").setCta().onClick(() => this.close())
			);
			return;
		}

		new Setting(this.contentEl).setName("Layout").addDropdown((dd) => {
			for (const template of this.options) dd.addOption(template.id, template.name);
			dd.setValue(this.chosen).onChange((value) => (this.chosen = value));
		});

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((btn) =>
				btn
					.setButtonText(this.copy.confirm)
					.setCta()
					.onClick(() => {
						this.close();
						if (this.chosen) this.onChoose(this.chosen);
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
