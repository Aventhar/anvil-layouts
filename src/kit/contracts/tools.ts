// Generated from anvil-kit 0.2.0. Do not edit: change anvil-kit, then run its `npm run sync`.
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
} as const;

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
	 * Whether Anvil-Tools will fold this note's properties when it opens. A plugin that
	 * would fold them too leaves the job to it, so the user sees it done once.
	 */
	foldsPropertiesOf(path: string): boolean;

	/** Calls back when a module is switched on or off, or its settings change. */
	onModulesChanged(callback: () => void, owner: Component): void;
}
