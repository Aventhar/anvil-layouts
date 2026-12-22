/**
 * Anvil-Layouts' links to the other Anvil plugins, each through the registry and each
 * optional: Anvil-Tools for fonts and the Anvil folder, Anvil-Landmarks for units,
 * Anvil-Chronicles for calendars. Without them, layouts draw with less: fallback
 * fonts, lengths unconverted, dates as written.
 */

import { Notice, TFile } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import {
	AnvilChroniclesApi,
	AnvilLandmarksApi,
	CHRONICLES_API_VERSION,
	CHRONICLES_PLUGIN_ID,
	AnvilToolsApi,
	FontFamilySummary,
	FontToInstall,
	LANDMARKS_API_VERSION,
	LANDMARKS_PLUGIN_ID,
	TOOLS_API_VERSION,
	TOOLS_MODULES,
	TOOLS_PLUGIN_ID,
	onApi,
} from "./kit";
import { FONT_KEYS, FontEntry, renameFamilyIn } from "./font-names";
import { layoutsUsingUnits } from "./lengths";
import { layoutsUsingDates } from "./dates";
import { Block, LayoutTemplate } from "./types";

/**
 * Fonts belong to Anvil-Tools. While it runs, its fonts are offered in the editor,
 * a family renamed there is renamed in every layout, and fonts this plugin kept
 * before 2.0 are dropped from its list once Anvil-Tools has them all.
 */
export class ToolsLink {
	/** Anvil-Tools' API while it's running. */
	api: AnvilToolsApi | null = null;

	constructor(private plugin: AnvilLayoutsPlugin) {}

	setUp(): void {
		const plugin = this.plugin;
		onApi<AnvilToolsApi>(plugin, TOOLS_PLUGIN_ID, TOOLS_API_VERSION, (api) => {
			this.api = api;
			// Anvil-Tools' folder is the Anvil folder unless told otherwise.
			plugin.anvil.toolsChanged(api);
			plugin.refreshSettings();
			if (!api) return;
			api.onFontsChanged((renamed) => {
				void this.followRenamedFonts(renamed).then(() => this.forgetHandedOverFonts());
				plugin.refreshSettings();
			}, plugin);
			void this.forgetHandedOverFonts();
		});
		plugin.app.workspace.onLayoutReady(() => {
			// Said once: layouts are drawn in a fallback font until their fonts are installed.
			if (plugin.data.fonts.length === 0 || plugin.data.fontsNoticeShown) return;
			const fontsOn = this.api?.isOn(TOOLS_MODULES.fonts) === true;
			new Notice(
				"Anvil-Layouts 2.0: fonts now belong to Anvil-Tools. " +
					(fontsOn
						? "Hand your imported fonts over to it in Settings → Anvil-Layouts → Files and fonts."
						: "Install Anvil-Tools and turn on its Import fonts tool, then hand your imported fonts " +
							"over in Settings → Anvil-Layouts → Files and fonts. Until then, layouts show them in " +
							"their default font."),
				20000
			);
			plugin.data.fontsNoticeShown = true;
			void plugin.save();
		});
	}

	/** Whether Anvil-Tools can take the fonts kept here: there, new enough, and its Import fonts tool on. */
	canTakeFonts(): boolean {
		return !!this.api?.installFonts && this.api.isOn(TOOLS_MODULES.fonts);
	}

	/** Anvil-Tools' installed font families, or none without it. */
	installedFonts(): FontFamilySummary[] {
		return this.api?.fonts() ?? [];
	}

	/**
	 * Hands the fonts this plugin kept before 2.0 to Anvil-Tools' Import fonts tool. Once
	 * installed there, their files here go the way of any deleted file: Anvil-Tools
	 * keeps its own copies. A face it has from a different file stays listed here.
	 * Null when Anvil-Tools can't take them: missing, too old, or its Import fonts tool off.
	 */
	async handOverFonts(): Promise<{ added: string[]; kept: string[]; missing: string[] } | null> {
		const { app, data } = this.plugin;
		const tools = this.api;
		if (!tools?.installFonts) return null;
		const fonts: FontToInstall[] = [];
		const files = new Map<FontToInstall, TFile>();
		const missing: string[] = [];
		for (const font of data.fonts) {
			const file = app.vault.getFileByPath(font.path);
			if (!file) {
				missing.push(font.path);
				continue;
			}
			const item: FontToInstall = {
				family: font.family,
				weight: font.weight,
				style: font.style,
				embedding: font.embedding,
				fileName: file.name,
				data: await app.vault.readBinary(file),
			};
			fonts.push(item);
			files.set(item, file);
		}
		const result = await tools.installFonts(fonts);
		if (!result) return null;
		const kept = new Set(result.kept.map((f) => f.toLowerCase()));
		// Deleted the way the user has chosen in Settings → Files and links.
		for (const [item, file] of files) {
			if (!kept.has(item.family.toLowerCase())) await app.fileManager.trashFile(file);
		}
		data.fonts = data.fonts.filter((f) => kept.has(f.family.toLowerCase()) || missing.includes(f.path));
		await this.plugin.save();
		return { added: result.added, kept: result.kept, missing };
	}

	/** Families renamed in Anvil-Tools, renamed in every layout and saved style naming them. */
	private async followRenamedFonts(renamed: Record<string, string>): Promise<void> {
		const { data } = this.plugin;
		let changed = false;
		for (const [from, to] of Object.entries(renamed)) {
			for (const template of data.templates) {
				if (renameFamilyInLayout(template, from, to)) changed = true;
			}
			for (const style of data.savedStyles) {
				for (const key of FONT_KEYS) {
					const value = style.style[key];
					if (!value) continue;
					const next = renameFamilyIn(value, from, to);
					if (next !== value) {
						style.style[key] = next;
						changed = true;
					}
				}
			}
		}
		if (!changed) return;
		await this.plugin.save();
		for (const template of data.templates) this.plugin.notifyTemplateChanged(template.id);
	}

	/** Fonts kept before 2.0 that Anvil-Tools now has, by family, weight and style. */
	private handedOver(): FontEntry[] {
		const installed = new Set(
			this.installedFonts().flatMap((f) => f.faces.map((face) => `${f.family.toLowerCase()}|${face.weight}|${face.style}`))
		);
		return this.plugin.data.fonts.filter((f) => installed.has(`${f.family.toLowerCase()}|${f.weight}|${f.style}`));
	}

	private async forgetHandedOverFonts(): Promise<void> {
		const done = new Set(this.handedOver());
		if (done.size === 0) return;
		this.plugin.data.fonts = this.plugin.data.fonts.filter((f) => !done.has(f));
		await this.plugin.save();
	}
}

function renameFamilyInLayout(template: LayoutTemplate, from: string, to: string): boolean {
	let changed = false;
	const walk = (block: Block): void => {
		for (const key of FONT_KEYS) {
			const value = block.style?.[key];
			if (!value || !block.style) continue;
			const next = renameFamilyIn(value, from, to);
			if (next !== value) {
				block.style[key] = next;
				changed = true;
			}
		}
		for (const child of block.children ?? []) walk(child);
	};
	walk(template.root);
	return changed;
}

/**
 * Lengths shown in a unit are converted with Anvil-Landmarks' units: layouts using
 * one redraw when it arrives or leaves, and when its units or decimals change.
 */
export function linkLandmarks(plugin: AnvilLayoutsPlugin): void {
	const redraw = (): void => {
		for (const id of layoutsUsingUnits(plugin.data.templates)) plugin.notifyTemplateChanged(id);
	};
	onApi<AnvilLandmarksApi>(plugin, LANDMARKS_PLUGIN_ID, LANDMARKS_API_VERSION, (api) => {
		redraw();
		api?.onUnitsChanged?.(redraw, plugin);
	});
}

/**
 * Dates shown in a calendar are read with Anvil-Chronicles' calendars: layouts using
 * one redraw when it arrives or leaves, and when a calendar or the default changes.
 */
export function linkChronicles(plugin: AnvilLayoutsPlugin): void {
	const redraw = (): void => {
		for (const id of layoutsUsingDates(plugin.data.templates)) plugin.notifyTemplateChanged(id);
	};
	onApi<AnvilChroniclesApi>(plugin, CHRONICLES_PLUGIN_ID, CHRONICLES_API_VERSION, (api) => {
		redraw();
		api?.onCalendarsChanged(redraw, plugin);
	});
}
