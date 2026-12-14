/**
 * Anvil-Layouts' public API, published to the rest of the Anvil suite.
 *
 * The contract lives in anvil-kit (src/kit/contracts/layouts.ts), so another plugin
 * can depend on it without depending on this repo. Everything here is a thin
 * wrapper over what the plugin already does for its own code blocks: a caller gets
 * the same rendering, and the same refresh on layout saves, as a note does.
 */

import { App, Component, Events, stringifyYaml } from "obsidian";
import {
	AnvilLayoutsApi,
	LAYOUTS_API_VERSION,
	LAYOUTS_BLOCK_LANGUAGE,
	LAYOUTS_PLUGIN_ID,
	LayoutBlockSpec,
} from "./kit";
import { LayoutRenderChild, TemplateLookup, noteBlocks } from "./renderer";
import { LayoutTemplate } from "./types";

/** What the API needs from the plugin. */
export interface LayoutsApiHost extends TemplateLookup {
	app: App;
	allTemplates(): LayoutTemplate[];
	templateEvents: Events;
}

/**
 * A layout block in markdown. The fence is made longer than any run of backticks
 * inside it, so text holding a code block cannot close the layout block early.
 */
export function blockMarkdown(spec: LayoutBlockSpec): string {
	const body: LayoutBlockSpec = { layout: spec.layout };
	if (spec.blocks && Object.keys(spec.blocks).length > 0) body.blocks = { ...spec.blocks };
	const yaml = stringifyYaml(body);
	const longest = Math.max(0, ...(yaml.match(/`+/g) ?? []).map((run) => run.length));
	const fence = "`".repeat(Math.max(3, longest + 1));
	return `${fence}${LAYOUTS_BLOCK_LANGUAGE}\n${yaml.endsWith("\n") ? yaml : yaml + "\n"}${fence}`;
}

export function createLayoutsApi(host: LayoutsApiHost, pluginVersion: string): AnvilLayoutsApi {
	return {
		plugin: LAYOUTS_PLUGIN_ID,
		pluginVersion,
		apiVersion: LAYOUTS_API_VERSION,

		listLayouts: () =>
			host.allTemplates().map(({ id, name, description }) =>
				description ? { id, name, description } : { id, name }
			),

		getLayout: (id) => {
			const found = host.get(id);
			return found ? (JSON.parse(JSON.stringify(found)) as LayoutTemplate) : null;
		},

		blockMarkdown,

		render: (el, spec, sourcePath, owner) => {
			// Copied, so a caller changing its spec later cannot change what is drawn.
			const own = { layout: spec.layout, blocks: noteBlocks(spec.blocks) };
			owner.addChild(new LayoutRenderChild(el, host.app, host, own, sourcePath));
		},

		onLayoutChanged: (callback, owner: Component) => {
			owner.registerEvent(
				host.templateEvents.on("changed", (id: unknown) => {
					if (typeof id === "string") callback(id);
				})
			);
		},
	};
}
