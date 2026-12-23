import { App, Notice, PluginSettingTab, Setting, SettingDefinition, SettingDefinitionItem } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import { HELP, HelpKey } from "./editor/help";
import { ExportModal, nameList } from "./export-modal";
import {
	ExchangeFileModal,
	FolderSuggest,
	SETTING_UNAVAILABLE,
	addCommitText,
	addRowActions,
	asCards,
	askText,
	importAs,
	paletteListDefinition,
	plural,
} from "./kit";
import { LayoutImport, SAVED_STYLES_EXCHANGE } from "./layout-exchange";
import { CustomPreset, EditorMode, removePreset } from "./presets";
import { SAMPLES_FOLDER } from "./samples";
import { SamplesModal } from "./samples-modal";
import { SavedStyle } from "./saved-styles";
import { DEFAULT_ANVIL_FOLDER, anvilFolder } from "./settings-data";
import { LayoutTemplate } from "./types";

/** The plugin settings a plain control edits, by key. */
type ControlKey = "editorMode" | "autoUpdateNotes";

/**
 * Settings, described as definitions so that Obsidian can draw them and find them
 * in its settings search. Rows with buttons are drawn by their own `render`; after
 * a change that adds or removes rows, `update()` draws the tab again. Rows in the
 * lists carry their item's id, since two layouts or colors can share a name.
 *
 * In the suite's order: what you make (layouts, saved styles), Colors, Saved presets,
 * how the editor behaves, Samples, and Files last. Each list you can take to another
 * vault ends in its Export and import row.
 */
export class AnvilLayoutsSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: AnvilLayoutsPlugin) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
		return this.plugin.data[key as ControlKey];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const data = this.plugin.data;
		switch (key as ControlKey) {
			case "editorMode":
				data.editorMode = value as EditorMode;
				break;
			case "autoUpdateNotes":
				data.autoUpdateNotes = value === true;
				break;
		}
		await this.plugin.save();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const plugin = this.plugin;
		const styles = [...plugin.data.savedStyles].sort((a, b) => a.name.localeCompare(b.name));
		return asCards([
			{
				type: "list",
				heading: "Layouts",
				emptyState: "No layouts yet. Add one with +, install the sample layouts, or import a file of layouts.",
				addItem: { name: "New layout", action: () => void plugin.openNewLayout() },
				items: [
					...plugin.allTemplates().map((template) => this.layoutRow(template)),
					{
						id: "layouts-exchange",
						name: "Export and import layouts",
						desc:
							`Export writes the layouts you choose to one file in ${plugin.exportFolder()}, with the ` +
							"layouts they nest, their saved styles and their pictures. Import adds a file's layouts: " +
							"ones you have already are skipped, and one whose id is taken comes in beside yours.",
						render: (setting: Setting) => {
							setting.addButton((b) =>
								b
									.setButtonText("Export…")
									.setDisabled(plugin.allTemplates().length === 0)
									.onClick(() => new ExportModal(this.app, plugin).open())
							);
							setting.addButton((b) => b.setButtonText("Import…").onClick(() => this.importLayouts()));
						},
					},
				],
			},
			{
				type: "list",
				heading: "Saved styles",
				emptyState:
					"None yet. In the layout editor, style a block, then use Save as new style under " +
					"Saved style to give other blocks the same style.",
				items: [
					...styles.map((style) => this.savedStyleRow(style)),
					{
						id: "styles-exchange",
						name: "Export and import saved styles",
						desc:
							`Export writes every saved style to a file in ${plugin.exportFolder()}. Import adds a ` +
							"file's styles: ones you have already are skipped, and one whose name is taken comes in as \"Name (imported)\".",
						render: (setting: Setting) => {
							setting.addButton((b) =>
								b
									.setButtonText("Export")
									.setDisabled(styles.length === 0)
									.onClick(() => void plugin.exchange.exportSavedStyles())
							);
							setting.addButton((b) =>
								b.setButtonText("Import…").onClick(() =>
									importAs(this.app, plugin.exportFolder(), SAVED_STYLES_EXCHANGE, async (body) => {
										const { added, skipped } = await plugin.exchange.importSavedStyles(body);
										new Notice(
											added.length === 0
												? "Nothing to import: you have every style in this file already."
												: `Imported ${plural(added.length, "saved style")}: ${added.join(", ")}.` +
														(skipped ? ` Left out ${plural(skipped, "style")} you have already.` : "")
										);
										this.update();
									})
								)
							);
						},
					},
				],
			},
			this.colorsList(),
			{
				type: "list",
				heading: "Saved presets",
				emptyState:
					"No saved presets yet. In the layout editor, use the bookmark beside any " +
					"style field to save its current value.",
				items: [
					...this.presetRows(),
					{
						id: "presets-exchange",
						name: "Export and import saved presets",
						desc:
							`Export writes every saved preset to a file in ${plugin.exportFolder()}. Import adds a ` +
							"file's presets, or those in a config file from an earlier version: ones you have already " +
							"are skipped, and nothing of yours is replaced.",
						render: (setting: Setting) => {
							setting.addButton((b) =>
								b
									.setButtonText("Export")
									.setDisabled(plugin.data.presets.length === 0)
									.onClick(() => void plugin.exchange.exportPresets())
							);
							setting.addButton((b) => b.setButtonText("Import…").onClick(() => this.importPresets()));
						},
					},
				],
			},
			{
				type: "group",
				heading: "Editor",
				items: [
					{
						name: "Open the editor as",
						desc:
							"A dialog sits over the workspace and closes when you're done. A window " +
							"can sit beside the note you're styling. A tab sits among your notes. " +
							"Always a tab on mobile.",
						control: {
							type: "dropdown",
							key: "editorMode",
							options: {
								modal: "A dialog over Obsidian",
								window: "A separate window",
								tab: "A tab",
							},
						},
					},
					{
						name: "Update notes without asking",
						desc:
							"Saving a layout can change what its notes should say: block names they " +
							"type into, the list of properties it reads, and the order the blocks are " +
							"listed in. Off, you're asked once per save; on, it just happens.",
						control: { type: "toggle", key: "autoUpdateNotes" },
					},
				],
			},
			{
				type: "group",
				heading: "Samples",
				items: [
					{
						name: "Sample layouts",
						desc:
							"Four finished layouts with a note using each: a recipe card, a Pathfinder " +
							"statblock, a magazine feature and an encyclopedia article. Downloaded " +
							`from GitHub into a folder you choose, ${plugin.samplesFolder()} unless you change it.`,
						render: (setting) => {
							setting.addButton((btn) =>
								btn.setButtonText("Install…").onClick(() => {
									new SamplesModal(
										this.app,
										{
											installSamples: (folder) => plugin.exchange.installSamples(folder),
											samplesFolder: () => plugin.samplesFolder(),
											manifest: plugin.manifest,
										},
										() => this.update()
									).open();
								})
							);
						},
					},
				],
			},
			{
				type: "group",
				heading: "Files and fonts",
				items: [
					{
						name: "Use Anvil folder location from Anvil-Tools settings",
						desc: plugin.anvil.toggleDesc(),
						render: (setting) => {
							const unavailable = plugin.anvil.unavailable();
							setting.addToggle((toggle) =>
								toggle
									.setValue(plugin.data.useToolsFolder)
									.setDisabled(unavailable !== null)
									.onChange(async (on) => {
										await plugin.anvil.setFollowing(on);
										this.update();
									})
							);
							if (unavailable) setting.settingEl.addClass(SETTING_UNAVAILABLE);
						},
					},
					{
						name: "Anvil folder",
						desc: plugin.anvil.folderDesc(
							"Anvil-Layouts keeps exports in its Exports folder, pictures that come with imported " +
								`layouts in Images, and its samples in Samples/${SAMPLES_FOLDER}. Changing it moves ` +
								"Images and the samples."
						),
						render: (setting) => this.folderField(setting),
					},
					{
						name: "Fonts",
						desc: this.fontsDesc(),
						render: (setting) => {
							if (plugin.data.fonts.length === 0) return;
							setting.addButton((btn) =>
								btn
									.setButtonText("Hand over to Anvil-Tools")
									.setCta()
									.setDisabled(!plugin.tools.canTakeFonts())
									.onClick(async () => {
										btn.setDisabled(true);
										const result = await plugin.tools.handOverFonts();
										if (!result) {
											new Notice("Couldn't hand over the fonts: turn on Anvil-Tools' Import fonts tool first.");
										} else {
											const parts = [
												result.added.length ? `Anvil-Tools now has ${result.added.join(", ")}` : "",
												result.kept.length
													? `it already has a different ${result.kept.join(", ")}, so those files stay here`
													: "",
												result.missing.length
													? `${plural(result.missing.length, "file")} ${result.missing.length === 1 ? "wasn't" : "weren't"} found`
													: "",
											].filter(Boolean);
											new Notice(parts.length ? `${parts.join("; ")}.` : "Nothing to hand over.", 10000);
										}
										this.update();
									})
							);
						},
					},
				],
			},
		]);
	}

	/**
	 * The Anvil folder, taken when the field is left rather than at each letter: a
	 * change moves files, here and perhaps in Anvil-Tools.
	 */
	private folderField(setting: Setting): void {
		addCommitText(setting, {
			value: anvilFolder(this.plugin.data.folder),
			placeholder: DEFAULT_ANVIL_FOLDER,
			label: "Anvil folder",
			commit: async (value) => {
				await this.plugin.anvil.set(value);
			},
		});
		const input = setting.controlEl.querySelector("input");
		if (!input) return;
		new FolderSuggest(this.app, input);
		// A folder chosen from the suggestions is taken at once, as leaving the field would.
		input.addEventListener("input", (evt) => {
			if (!evt.isTrusted) input.dispatchEvent(new FocusEvent("blur"));
		});
	}

	/** The Colors list, the same as in every Anvil plugin, each color saying where layouts use it. */
	private colorsList(): SettingDefinitionItem {
		const plugin = this.plugin;
		const list = paletteListDefinition({
			app: this.app,
			palette: plugin.palette,
			pluginName: "Anvil-Layouts",
			exportsFolder: () => plugin.exportFolder(),
			changed: () => this.update(),
		});
		list.items = (list.items ?? []).map((item) => {
			const id = "id" in item ? item.id : undefined;
			if (typeof id !== "string" || !plugin.palette.find(id)) return item;
			const uses = plugin.paletteLink.uses(id);
			const desc =
				uses.settings === 0
					? "Not used by any saved layout or style"
					: `Used ${plural(uses.settings, "time")}` +
						(uses.layouts.length ? ` in ${uses.layouts.join(", ")}` : " in saved styles");
			return { ...item, desc };
		});
		return list;
	}

	/** A layout: Edit, Duplicate, Export and Delete. */
	private layoutRow(template: LayoutTemplate): SettingDefinition {
		const plugin = this.plugin;
		return {
			id: template.id,
			name: template.name,
			desc: template.id + (template.description ? ` · ${template.description}` : ""),
			render: (setting) => {
				addRowActions(setting, {
					edit: () => void plugin.openEditor(template.id),
					duplicate: () => void plugin.duplicateLayout(template.id).then(() => this.update()),
					export: () => void this.exportLayout(template),
					delete: {
						app: this.app,
						name: template.name,
						detail: "Notes using it say it's missing until a layout with its id is back.",
						run: async () => {
							await plugin.deleteLayout(template.id);
							this.update();
						},
					},
				});
			},
		};
	}

	/** One layout, with what it nests, its saved styles and its pictures, to a file in Exports. */
	private async exportLayout(template: LayoutTemplate): Promise<void> {
		const exchange = this.plugin.exchange;
		try {
			const path = await exchange.saveExport(await exchange.exportBundle(template.id), template.name);
			const pictures = exchange.imagesFor([template.id]).length;
			const fonts = nameList(exchange.fontsNamedBy([template.id]));
			new Notice(
				`Exported “${template.name}” to ${path}` +
					(pictures ? `, with ${plural(pictures, "picture")}.` : ".") +
					(fonts ? ` It uses ${fonts}: the other vault needs them in Anvil-Tools' Import fonts tool.` : "")
			);
		} catch (err) {
			new Notice(`Couldn't export: ${err instanceof Error ? err.message : String(err)}`);
		}
	}

	/** Chooses a file of layouts, those in Exports first, and imports it. */
	private importLayouts(): void {
		new ExchangeFileModal(this.app, "layouts", this.plugin.exportFolder(), async (file) => {
			try {
				reportLayoutImport(this.plugin, await this.plugin.exchange.importBundle(await this.app.vault.read(file)));
			} catch (err) {
				new Notice(`Couldn't import: ${err instanceof Error ? err.message : String(err)}`);
			}
			this.update();
		}).open();
	}

	/** Chooses a file of presets, those in Exports first, and adds them. */
	private importPresets(): void {
		new ExchangeFileModal(this.app, "saved presets", this.plugin.exportFolder(), async (file) => {
			try {
				const { added, renamed, skipped } = await this.plugin.exchange.importPresetsFrom(await this.app.vault.read(file));
				new Notice(
					added === 0
						? "Nothing to import: you have every preset in this file already."
						: `Imported ${plural(added, "saved preset")}` +
								(renamed.length ? `; names already used came in as ${renamed.join(", ")}` : "") +
								(skipped ? `; left out ${plural(skipped, "preset")} you have already.` : ".")
				);
			} catch (err) {
				new Notice(`Couldn't import: ${err instanceof Error ? err.message : String(err)}`);
			}
			this.update();
		}).open();
	}

	/**
	 * A saved style: where it's used, and Edit (its name), Duplicate, Export and Delete,
	 * which copies the style into the blocks using it, so no note changes. Styles are
	 * made in the editor, from a block's style.
	 */
	private savedStyleRow(style: SavedStyle): SettingDefinition {
		const plugin = this.plugin;
		const uses = plugin.savedStyleUses(style.id);
		const settings = Object.keys(style.style).length;
		const where =
			uses.blocks === 0
				? "Not used by any saved layout"
				: `Used by ${plural(uses.blocks, "block")} in ${uses.layouts.join(", ")}`;

		return {
			id: style.id,
			name: style.name,
			desc: `${where} · ${plural(settings, "setting")}`,
			render: (setting) => {
				addRowActions(setting, {
					edit: () => void this.renameStyle(style),
					duplicate: () =>
						void plugin.addSavedStyle(this.freeStyleName(`${style.name} copy`), style.style).then(() => this.update()),
					export: () => void plugin.exchange.exportSavedStyles([style.id]),
					delete: {
						app: this.app,
						name: style.name,
						detail:
							uses.blocks > 0
								? `The ${plural(uses.blocks, "block")} using it keep their style: its settings are copied into each of them.`
								: undefined,
						run: async () => {
							await plugin.deleteSavedStyle(style.id);
							this.update();
						},
					},
				});
			},
		};
	}

	/** A style's name, which every block's Saved style list shows. */
	private async renameStyle(style: SavedStyle): Promise<void> {
		const name = await askText(this.app, {
			title: `Edit ${style.name}`,
			label: "Name",
			desc: "Shown in the Saved style list of every block. Its settings are changed in the layout editor, with Update style.",
			value: style.name,
			confirm: "Save",
			check: (value) =>
				this.plugin.data.savedStyles.some((s) => s.id !== style.id && s.name.toLowerCase() === value.toLowerCase())
					? "Another style has this name."
					: null,
		});
		if (name === null || name === style.name) return;
		await this.plugin.renameSavedStyle(style.id, name);
		this.update();
	}

	/** `name`, or "name 2", "name 3"…: one no saved style has. */
	private freeStyleName(name: string): string {
		const taken = new Set(this.plugin.data.savedStyles.map((s) => s.name.toLowerCase()));
		let next = name;
		for (let n = 2; taken.has(next.toLowerCase()); n++) next = `${name} ${n}`;
		return next;
	}

	/** What the Fonts row says: where fonts are now, and any kept from before 2.0. */
	private fontsDesc(): DocumentFragment {
		const kept = this.plugin.data.fonts;
		const families = Array.from(new Set(kept.map((f) => f.family)));
		return createFragment((frag) => {
			frag.appendText(
				"Fonts belong to Anvil-Tools: import them with its Import fonts tool, and choose them " +
					"under Text font in the editor. A layout names its fonts and shows its default font " +
					"until they're installed."
			);
			if (families.length === 0) return;
			frag.createDiv({
				cls: "al-warning",
				text:
					`Imported here before 2.0: ${families.join(", ")}. ` +
					(this.plugin.tools.api?.installFonts
						? "Hand them over so Anvil-Tools keeps them; their files here then go to the trash."
						: "Install Anvil-Tools 0.2 or later and turn on its Import fonts tool to hand them over. " +
							"Until then, layouts show them in their default font."),
			});
		});
	}

	/**
	 * Saved presets, grouped by the field they belong to. Listing them here is the only
	 * place they can be reviewed as a set: in the editor each field only ever sees its own.
	 */
	private presetRows(): SettingDefinition[] {
		const rows: SettingDefinition[] = [];
		for (const [fieldKey, presets] of presetGroups(this.plugin.data.presets)) {
			const label = HELP[fieldKey as HelpKey]?.title ?? fieldKey;
			for (const preset of presets) {
				rows.push({
					id: `${preset.field}:${preset.label}`,
					name: preset.label,
					desc: `${label}: ${preset.value}`,
					render: (setting) => {
						addRowActions(setting, {
							delete: {
								app: this.app,
								name: preset.label,
								detail: `It's taken off ${label}'s presets. Fields set from it keep their value.`,
								run: async () => {
									this.plugin.data.presets = removePreset(this.plugin.data.presets, preset.field, preset.label);
									await this.plugin.save();
									this.update();
								},
							},
						});
					},
				});
			}
		}
		return rows;
	}
}

/** Says what importing layouts did. */
function reportLayoutImport(plugin: AnvilLayoutsPlugin, result: LayoutImport): void {
	const { added, skipped, renamed, fontsAdded, fontsKept, fontsSkipped, stylesAdded, imagesAdded, colorsAdded, remoteHosts } = result;
	const parts = [`Imported ${plural(added.length, "layout")}`];
	if (skipped.length) parts.push(`${skipped.length} already up to date`);
	if (renamed.length) parts.push(`kept beside yours as ${renamed.join(", ")}`);
	if (fontsAdded.length) parts.push(`added fonts to Anvil-Tools: ${fontsAdded.join(", ")}`);
	if (stylesAdded.length) parts.push(`added saved styles: ${stylesAdded.join(", ")}`);
	if (colorsAdded.length) parts.push(`added colors: ${colorsAdded.join(", ")}`);
	if (imagesAdded) parts.push(`added ${plural(imagesAdded, "picture")} to ${plugin.imageFolder()}`);
	if (fontsKept.length) parts.push(`kept your own ${fontsKept.join(", ")} rather than replace it`);
	new Notice(`${parts.join("; ")}.`);
	if (fontsSkipped.length) {
		new Notice(
			`This export carries fonts (${fontsSkipped.join(", ")}), which Anvil-Tools' ` +
				"Import fonts tool installs. With it on, import the export again to install them. " +
				"Until then, these layouts show their default font.",
			15000
		);
	}
	if (remoteHosts.length) {
		new Notice(
			`These layouts load pictures from the web (${remoteHosts.join(", ")}). ` +
				"Each note that shows one contacts that site, which can see when it was opened.",
			15000
		);
	}
}

/** Grouped by field, because that is how they are offered in the editor. */
function presetGroups(presets: CustomPreset[]): Map<string, CustomPreset[]> {
	const groups = new Map<string, CustomPreset[]>();
	for (const preset of presets) {
		const list = groups.get(preset.field) ?? [];
		list.push(preset);
		groups.set(preset.field, list);
	}
	return groups;
}
