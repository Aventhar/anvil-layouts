// Generated from anvil-kit 1.18.0. Do not edit: change anvil-kit, then run its `npm run sync`.
/**
 * The Note properties section of a plugin's settings, the same in every Anvil plugin
 * (SUITE.md, Note properties): a prefix, a row for each property the plugin owns, and a
 * line on old names; and the command that gives notes and bases the names in use.
 */

import { App, ButtonComponent, Modal, Notice, Setting, SettingDefinition, TFile } from "obsidian";
import { SUITE_PREFIX } from "../properties";
import { OldNames, oldNamesIn, renameInBase, renameInProperties } from "../rename-properties";
import { plural } from "../text";
import { addCommitText } from "./fields";

export interface NotePropertyRow<K extends string> {
	key: K;
	name: string;
	desc: string;
	/** The name the person gave it, or "" while it has the prefix and its own. */
	own: string;
	/** The prefix and its name: shown in gray while it has no name of its own. */
	byPrefix: string;
	/** For a property read only while something is on. */
	visible?: () => boolean;
}

export interface NotePropertiesOptions<K extends string> {
	prefix: string;
	rows: ReadonlyArray<NotePropertyRow<K>>;
	/** The command that renames old names, as people see it: "Rename old landmark properties". */
	command: string;
	/** Renames a property, a blank name giving back its default, or changes the prefix. Says why it can't. */
	rename: (key: K | "prefix", name: string) => Promise<string | null>;
	/** Draws the settings again: other rows follow the prefix, and a blank field shows its default. */
	redraw: () => void;
}

export function notePropertyItems<K extends string>(options: NotePropertiesOptions<K>): SettingDefinition[] {
	const field = (key: K | "prefix", value: string, placeholder: string, label: string) => (setting: Setting) =>
		addCommitText(setting, {
			value,
			placeholder,
			label,
			commit: async (name) => {
				const problem = await options.rename(key, name);
				if (!problem) options.redraw();
				return problem;
			},
		});
	return [
		{
			name: "Prefix",
			id: "property-prefix",
			desc: "What every property's name starts with, as in every Anvil plugin: anv- unless you enter another.",
			aliases: ["property prefix"],
			render: field("prefix", options.prefix === SUITE_PREFIX ? "" : options.prefix, SUITE_PREFIX, "Prefix"),
		},
		...options.rows.map(
			(row): SettingDefinition => ({
				name: row.name,
				id: `property-${row.key}`,
				desc: row.desc,
				aliases: [`${row.name} property`],
				...(row.visible ? { visible: row.visible } : {}),
				render: field(row.key, row.own, row.byPrefix, `${row.name} property`),
			})
		),
		{
			name: "Notes with an old name",
			id: "property-old-names",
			desc: `Renaming a property doesn't leave notes behind: those that use a name it had still work. "${options.command}" gives them the names in use, and changes them in your bases too.`,
			render: () => {},
		},
	];
}

// ------------------------------------------------------------- renaming old names --

export interface RenameOldOptions {
	/** The plugin's name, for the console. */
	plugin: string;
	/** The command's name, as the window's title. */
	command: string;
	/** What the window says first: what the properties are called, and that old names still work. */
	intro: string;
	olds: OldNames;
	/** Whether a note's properties are the plugin's to rename. Without it, every note's are. */
	owns?: (frontmatter: Record<string, unknown>) => boolean;
}

interface Found {
	notes: TFile[];
	bases: TFile[];
	/** The old names the notes have, each to its new one. */
	names: Map<string, string>;
}

async function findOld(app: App, options: RenameOldOptions): Promise<Found> {
	const { olds, owns } = options;
	const names = new Map<string, string>();
	const now = new Map(Object.entries(olds).map(([old, name]) => [old.toLowerCase(), name]));
	const notes = app.vault.getMarkdownFiles().filter((file) => {
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		const used = oldNamesIn(frontmatter, olds);
		if (!frontmatter || used.length === 0 || (owns && !owns(frontmatter))) return false;
		for (const old of used) names.set(old, now.get(old.toLowerCase()) ?? old);
		return true;
	});
	const bases: TFile[] = [];
	for (const file of app.vault.getFiles()) {
		if (file.extension === "base" && renameInBase(await app.vault.cachedRead(file), olds) !== null) bases.push(file);
	}
	return { notes, bases, names };
}

/** Says what will change, and renames everything when the person agrees; or says there's nothing to rename. */
export async function offerRenameOld(app: App, options: RenameOldOptions): Promise<void> {
	const found = await findOld(app, options);
	if (!found.notes.length && !found.bases.length) {
		new Notice("Every note already uses the property names in use.");
		return;
	}
	new RenameOldModal(app, options, found).open();
}

/** How many names and bases the window lists. */
const LISTED = 8;

class RenameOldModal extends Modal {
	constructor(
		app: App,
		private options: RenameOldOptions,
		private found: Found
	) {
		super(app);
	}

	onOpen(): void {
		const { notes, bases, names } = this.found;
		this.setTitle(this.options.command);
		this.contentEl.createEl("p", { text: this.options.intro });
		const list = this.contentEl.createEl("ul");
		const some = (all: string[]): string => `${all.slice(0, LISTED).join(", ")}${all.length > LISTED ? ` and ${all.length - LISTED} more` : ""}`;
		if (notes.length) {
			const pairs = [...names].map(([old, now]) => `${old} to ${now}`);
			list.createEl("li", { text: `${plural(notes.length, "note")} with old property names ${notes.length === 1 ? "gets" : "get"} the names in use: ${some(pairs)}.` });
		}
		if (bases.length) {
			const one = bases.length === 1;
			list.createEl("li", {
				text: `${plural(bases.length, "base")} that ${one ? "names" : "name"} them ${one ? "gets" : "get"} the new names too, so ${one ? "its" : "their"} filters keep working: ${some(bases.map((file) => file.basename))}.`,
			});
		}
		// Cancel, then the main button, which Enter takes.
		let rename: ButtonComponent | null = null;
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) => {
				rename = b
					.setButtonText("Rename")
					.setCta()
					.onClick(() => {
						this.close();
						void renameEverywhere(this.app, this.options, this.found);
					});
			});
		this.modalEl.win.setTimeout(() => rename?.buttonEl.focus(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

async function renameEverywhere(app: App, options: RenameOldOptions, found: Found): Promise<void> {
	const { olds, owns } = options;
	let notes = 0;
	let bases = 0;
	const failed: string[] = [];
	const attempt = async (file: TFile, change: () => Promise<unknown>): Promise<void> => {
		try {
			await change();
		} catch (error) {
			console.error(`${options.plugin}: renaming the properties in ${file.path} failed`, error);
			failed.push(file.path);
		}
	};
	for (const file of found.notes) {
		await attempt(file, () =>
			app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
				if ((!owns || owns(frontmatter)) && renameInProperties(frontmatter, olds)) notes++;
			})
		);
	}
	for (const file of found.bases) {
		await attempt(file, () =>
			app.vault.process(file, (text) => {
				const renamed = renameInBase(text, olds);
				if (renamed !== null) bases++;
				return renamed ?? text;
			})
		);
	}
	const done = [notes ? plural(notes, "note") : "", bases ? plural(bases, "base") : ""].filter(Boolean).join(" and ") || "nothing";
	new Notice(failed.length ? `Renamed the properties in ${done}. ${failed.length} couldn't be changed: ${failed.join(", ")}.` : `Renamed the properties in ${done}.`);
}
