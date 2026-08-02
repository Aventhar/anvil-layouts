import { App, Modal, Setting } from "obsidian";
import { LayoutTemplate } from "../types";

/** Asked only when a note declares more than one layout — one is opened directly. */
export class ChooseLayoutModal extends Modal {
	constructor(
		app: App,
		private options: LayoutTemplate[],
		private onChoose: (id: string) => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText("Which layout?");
		this.contentEl.createEl("p", {
			text:
				"This note uses more than one layout. The first is open already — " +
				"pick another to edit that one instead.",
		});

		for (const template of this.options) {
			new Setting(this.contentEl)
				.setName(template.name)
				.setDesc(template.description ? `${template.id} — ${template.description}` : template.id)
				.addButton((btn) =>
					btn
						.setButtonText("Edit")
						.setCta()
						.onClick(() => {
							this.close();
							this.onChoose(template.id);
						})
				);
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
