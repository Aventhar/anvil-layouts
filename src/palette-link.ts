/**
 * The suite's palette, as Anvil-Layouts follows it: named colors any color field can
 * use, kept in the Anvil folder and shared with every Anvil plugin. The kit defines
 * them on every window; this keeps the copies inside layouts and saved styles in step.
 */

import { Notice, debounce } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import { PaletteStore } from "./kit";
import { PaletteColor, bakeColor, colorUses, currentColorsIn, refreshFallbacks } from "./palette";
import { anvilFolder } from "./settings-data";
import { SavedStyle } from "./saved-styles";
import { LayoutTemplate } from "./types";

export class PaletteLink {
	readonly store: PaletteStore;
	/** The palette as last seen, to tell what a change changed. Null until it's first read. */
	private knownColors: PaletteColor[] | null = null;
	private movingIn = false;

	constructor(private plugin: AnvilLayoutsPlugin) {
		this.store = plugin.addChild(new PaletteStore(plugin.app, { folder: () => anvilFolder(plugin.data.folder) }));
		plugin.register(this.store.onChange((colors) => this.changed(colors)));
		plugin.app.workspace.onLayoutReady(() => {
			void this.store.reload().then(() => this.moveIn());
		});
	}

	/**
	 * Brings a layout's or style's references to palette colors up to date as it's
	 * saved: the suite's variable name, and the color as it is now.
	 */
	currentColors(templates: LayoutTemplate[], styles: SavedStyle[] = []): void {
		currentColorsIn(templates, styles, this.store.colors());
	}

	/** Where a color is used, for the Colors list: how often, and in which layouts by name. */
	uses(id: string): { settings: number; layouts: string[] } {
		const { data } = this.plugin;
		const uses = colorUses(data.templates, data.savedStyles, id);
		return {
			settings: uses.settings,
			layouts: uses.layouts.map((layoutId) => this.plugin.get(layoutId)?.name ?? layoutId),
		};
	}

	/**
	 * Moves the palette kept in data.json before 2.3.0 into the shared one. A color the
	 * shared palette already has under the same id keeps the shared value, and the user
	 * is told, as layouts using it now show that value.
	 */
	async moveIn(): Promise<void> {
		const plugin = this.plugin;
		const own = plugin.data.palette;
		if (!own?.length || this.store.readOnly || this.movingIn) return;
		this.movingIn = true;
		try {
			const { conflicts } = await this.store.merge(own);
			delete plugin.data.palette;
			await plugin.save();
			if (conflicts.length > 0) {
				const names = conflicts.map((c) => `${c.theirs.name} (kept ${c.kept.value}, not ${c.theirs.value})`).join(", ");
				new Notice(
					`Anvil-Layouts moved its colors into the palette every Anvil plugin shares. ` +
						`Some were there already with another value, which is kept: ${names}.`,
					0
				);
			}
		} catch (error) {
			console.error("Anvil-Layouts: moving the palette into the Anvil folder failed", error);
		} finally {
			this.movingIn = false;
		}
	}

	/**
	 * The palette changed, here or in another plugin or on another device. A color
	 * deleted is written into whatever used it, and a color changed has its copies
	 * brought up to date, neither changing how anything looks. Settings redraw when
	 * the list itself changed, not while a color is being picked.
	 */
	private changed(colors: PaletteColor[]): void {
		const plugin = this.plugin;
		const before = this.knownColors;
		this.knownColors = colors;
		// The first palette read has nothing to compare, but settings still show it.
		if (!before) {
			if (colors.length > 0) plugin.refreshSettings();
			return;
		}
		// No file is a palette not there yet (Sync, a folder moving), not one emptied.
		const fileThere = plugin.app.vault.getFileByPath(this.store.path) !== null;
		const ids = new Set(colors.map((c) => c.id));
		const changed = new Set<string>();
		if (fileThere) {
			for (const gone of before.filter((c) => !ids.has(c.id))) {
				for (const id of bakeColor(plugin.data.templates, plugin.data.savedStyles, gone)) changed.add(id);
			}
		}
		if (changed.size > 0) {
			void plugin.save();
			for (const layoutId of changed) plugin.notifyTemplateChanged(layoutId);
		}
		const recolored = before.some((old) => colors.some((c) => c.id === old.id && c.value !== old.value));
		if (recolored) this.settleValues();
		const list = (cs: PaletteColor[]): string => JSON.stringify(cs.map((c) => [c.id, c.name]));
		if (list(before) !== list(colors)) plugin.refreshSettings();
	}

	/**
	 * The copies of the palette's values kept in layouts for export, brought up to date
	 * once picking settles. Every window already shows the new value.
	 */
	private settleValues = debounce(
		() => {
			const { data } = this.plugin;
			const changed = new Set<string>();
			for (const color of this.store.colors()) {
				for (const id of refreshFallbacks(data.templates, data.savedStyles, color)) changed.add(id);
			}
			if (changed.size === 0) return;
			void this.plugin.save();
			// The layouts look the same — the variable already changed — but their JSON
			// did, so anything comparing it should hear.
			for (const layoutId of changed) this.plugin.notifyTemplateChanged(layoutId);
		},
		400,
		true
	);
}
