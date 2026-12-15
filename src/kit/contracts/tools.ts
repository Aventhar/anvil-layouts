// Generated from anvil-kit 0.4.0. Do not edit: change anvil-kit, then run its `npm run sync`.
/**
 * What Anvil-Tools offers the rest of the suite.
 *
 * Version 1. Adding a method keeps the version; removing or changing one raises it.
 */

import type { Component } from "obsidian";
import type { AnvilApi } from "../registry";

export const TOOLS_PLUGIN_ID = "anvil-tools";
export const TOOLS_API_VERSION = 1;

/** Module ids, so a caller asking about one doesn't depend on a typed string. */
export const TOOLS_MODULES = {
	foldProperties: "fold-properties",
	fonts: "fonts",
} as const;

/** One face of an installed font: what CSS asks for to get it. */
export interface FontFaceSummary {
	/** "400", or "100 900" for a variable font covering a range. */
	weight: string;
	style: "normal" | "italic";
}

/** A font family in the Fonts tool's library, every face of it. */
export interface FontFamilySummary {
	family: string;
	faces: FontFaceSummary[];
}

/** See AnvilToolsApi.propertiesOnOpen. */
export type PropertiesOnOpen = "fold" | "open";

export interface ToolModuleSummary {
	id: string;
	name: string;
	/** Whether the user has it switched on. */
	on: boolean;
}

export interface AnvilToolsApi extends AnvilApi {
	/** Every module, on or off, in the order the settings list them. */
	modules(): ToolModuleSummary[];

	isOn(moduleId: string): boolean;

	/**
	 * What Anvil-Tools decides for this note's properties as it opens:
	 * - "fold": it folds them. A plugin that would fold them too leaves the job to it,
	 *   so the user sees it done once.
	 * - "open": the user wants them left open (a note's own `fold-properties: false`,
	 *   say). A plugin that would fold them leaves them open as well.
	 * - undefined: not Anvil-Tools' call. Other plugins follow their own settings.
	 *
	 * Ask once the note's properties are drawn, about 150 ms after it opens: the answer
	 * can depend on the view the note opened in, which isn't settled before then.
	 */
	propertiesOnOpen(path: string): Promise<PropertiesOnOpen | undefined>;

	/**
	 * The font families the Fonts tool has installed, registered in every window so any
	 * CSS can name them. Empty while the Fonts tool is off.
	 */
	fonts(): FontFamilySummary[];

	/**
	 * Calls back when fonts are added, changed or removed. `renamed` maps a family that
	 * no longer exists to the one it became, so a plugin naming it can follow.
	 */
	onFontsChanged(callback: (renamed: Record<string, string>) => void, owner: Component): void;

	/** Calls back when a module is switched on or off, or its settings change. */
	onModulesChanged(callback: () => void, owner: Component): void;
}
