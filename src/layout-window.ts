/**
 * A window in a note: another note's layout block, drawn as it is there, with that
 * note's properties and text, and drawn again when that note changes, is renamed or
 * is deleted. It has no Fill in button and no editing in place: the block is changed
 * in its own note.
 */

import { App, MarkdownRenderChild, TAbstractFile, TFile, parseYaml } from "obsidian";
import { ShowLink, readShowLink } from "./kit/show-links";
import { LayoutRenderChild, TemplateLookup, noteBlocks, renderErrorBox } from "./renderer";
import { InstanceSpec } from "./types";
import { fenceSource, isWindow, pickLayoutBlock } from "./windows";

export class LayoutWindow extends MarkdownRenderChild {
	private link: ShowLink;
	/** The note shown, once found, and the block's lines drawn from it. */
	private shownPath = "";
	private drawn: string | null = null;
	private child: LayoutRenderChild | null = null;

	constructor(
		containerEl: HTMLElement,
		private app: App,
		private templates: TemplateLookup,
		source: string,
		private sourcePath: string
	) {
		super(containerEl);
		this.link = readShowLink(source) ?? { note: "", part: "" };
	}

	onload(): void {
		const { vault, metadataCache } = this.app;
		const mine = (file: TAbstractFile): boolean => file.path === this.shownPath;
		// The shown note's text changed: its block may have. Its properties and sections
		// the layout draws again itself.
		this.registerEvent(metadataCache.on("changed", (file) => mine(file) && void this.draw()));
		// The window's note or the shown one renamed, or a note the link now finds.
		this.registerEvent(
			vault.on("rename", (file, oldPath) => {
				const own = oldPath === this.sourcePath;
				if (own) this.sourcePath = file.path;
				if (own || oldPath === this.shownPath || !this.shownPath) void this.draw(true);
			})
		);
		this.registerEvent(vault.on("delete", (file) => mine(file) && void this.draw(true)));
		this.registerEvent(vault.on("create", () => !this.shownPath && void this.draw(true)));
		void this.draw(true);
	}

	private clear(): void {
		if (this.child) this.removeChild(this.child);
		this.child = null;
		this.drawn = null;
		this.containerEl.empty();
	}

	private notice(message: string, hint?: string): void {
		this.clear();
		renderErrorBox(this.containerEl, message, hint);
	}

	/** Finds the block and draws it; only when its lines changed, unless `again`. */
	private async draw(again = false): Promise<void> {
		const { note, part } = this.link;
		const file = note
			? this.app.metadataCache.getFirstLinkpathDest(note, this.sourcePath)
			: this.app.vault.getFileByPath(this.sourcePath);
		this.shownPath = file instanceof TFile ? file.path : "";
		if (!(file instanceof TFile)) {
			this.notice(
				note ? `"${note}" isn't a note in the vault.` : "show: needs a note to show.",
				'Link to it in quotes, with # and a heading, a ^block id or a layout\'s name to pick one of its layout blocks: show: "[[Quercus robur#Infobox]]".'
			);
			return;
		}
		const text = await this.app.vault.cachedRead(file);
		const fence = pickLayoutBlock(text, part, (id) => this.templates.get(id)?.name);
		if (!fence) {
			this.notice(
				part ? `${file.basename} has no layout block at "${part}".` : `${file.basename} has no layout block.`,
				"After the # put a heading over the block, ^ and the block's id, or its layout's name."
			);
			return;
		}
		if (isWindow(text.split("\n"), fence)) {
			this.notice(`That layout block in ${file.basename} shows another note's block itself.`, "Link to the block it shows instead.");
			return;
		}
		const source = fenceSource(text, fence);
		if (!again && source === this.drawn) return;

		let read: InstanceSpec | null = null;
		try {
			read = (parseYaml(source) ?? null) as InstanceSpec | null;
		} catch (err) {
			this.notice(`Couldn't read the block in ${file.basename}: ${err instanceof Error ? err.message : String(err)}`);
			return;
		}
		if (!read || typeof read.layout !== "string" || !read.layout) {
			this.notice(`The block in ${file.basename} doesn't name a layout.`);
			return;
		}
		this.clear();
		this.drawn = source;
		const spec: InstanceSpec = { layout: read.layout, blocks: noteBlocks(read.blocks) };
		this.child = this.addChild(new LayoutRenderChild(this.containerEl.createDiv(), this.app, this.templates, spec, file.path));
	}
}
