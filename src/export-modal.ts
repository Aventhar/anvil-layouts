import { App, ButtonComponent, Modal, Notice, Setting, ToggleComponent } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import { plural } from "./kit";

/**
 * Picks which layouts to export, to one file in the Exports folder.
 *
 * Nested layouts are not listed separately: exporting one that links another has to
 * include it or the export arrives broken, so it comes along whether or not it was
 * checked. Listing it as an independent choice would suggest it could be left out.
 */
export class ExportModal extends Modal {
	private chosen = new Set<string>();

	constructor(app: App, private plugin: AnvilLayoutsPlugin) {
		super(app);
	}

	onOpen(): void {
		const plugin = this.plugin;
		const templates = plugin.allTemplates();
		this.titleEl.setText("Export layouts");

		if (templates.length === 0) {
			this.contentEl.createEl("p", { text: "There are no layouts to export yet." });
			return;
		}

		this.contentEl.createEl("p", {
			text:
				`Check the layouts to export, as one file in ${plugin.exportFolder()}. Any layout ` +
				"nested inside one you choose comes along with it.",
		});

		// Everything checked to begin with: exporting the lot is the common case.
		// Uncheck what you don't want.
		for (const template of templates) this.chosen.add(template.id);

		const rows = new Map<string, ToggleComponent>();

		// Buttons rather than an "all" toggle, which would have to show three states
		// (all, none, some), and whose own setValue fires its change handler, so keeping
		// it in step with the rows would clear them.
		const setAll = (value: boolean): void => {
			for (const [id, row] of rows) {
				row.setValue(value);
				if (value) this.chosen.add(id);
				else this.chosen.delete(id);
			}
			update();
		};

		const selectAll = new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Select all").onClick(() => setAll(true)))
			.addButton((btn) => btn.setButtonText("Select none").onClick(() => setAll(false)));
		selectAll.settingEl.addClass("al-export-all");

		const list = this.contentEl.createDiv({ cls: "al-export-list" });
		for (const template of templates) {
			new Setting(list)
				.setName(template.name)
				.setDesc(template.id)
				.addToggle((toggle) => {
					toggle.setValue(true).onChange((value) => {
						if (value) this.chosen.add(template.id);
						else this.chosen.delete(template.id);
						update();
					});
					rows.set(template.id, toggle);
				});
		}

		const note = this.contentEl.createEl("p", { cls: "setting-item-description" });

		const chosenIds = (): string[] => templates.map((t) => t.id).filter((id) => this.chosen.has(id));

		let save: ButtonComponent;
		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((btn) => {
				save = btn.setCta().onClick(async () => {
					const ids = chosenIds();
					const name =
						ids.length === 1 ? (plugin.get(ids[0])?.name ?? ids[0]) : `Layouts ${new Date().toISOString().slice(0, 10)}`;
					try {
						const path = await plugin.exchange.saveExport(await plugin.exchange.exportLayouts(ids), name);
						new Notice(`Exported ${plural(ids.length, "layout")} to ${path}.`);
						this.close();
					} catch (err) {
						new Notice(`Couldn't export: ${err instanceof Error ? err.message : String(err)}`);
					}
				});
			});

		// Nothing checked is not an export, so the button says so rather than writing an
		// empty file.
		const update = (): void => {
			const count = this.chosen.size;
			save.setButtonText(count === 0 ? "Nothing selected" : `Export ${plural(count, "layout")}`);
			save.setDisabled(count === 0);

			const fonts = nameList(plugin.exchange.fontsNamedBy(chosenIds()));
			const images = plugin.exchange.imagesFor(chosenIds());
			const size = images.reduce((sum, image) => sum + image.file.stat.size, 0);
			const notes = [
				images.length ? `Includes ${plural(images.length, "picture")} (${megabytes(size)}).` : "",
				fonts
					? `Uses ${fonts}. Fonts don't travel in a layout export: export them from ` +
						"Anvil-Tools' Import fonts tool for the other vault."
					: "",
			].filter(Boolean);
			note.setText(notes.join(" "));
		};
		update();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** "2.4 MB", or "180 KB" under one. */
function megabytes(bytes: number): string {
	return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "A", "A and B", "A, B and C", for notices. Empty when there are none. */
export function nameList(list: string[]): string {
	const names = Array.from(new Set(list));
	if (names.length <= 1) return names.join("");
	return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
