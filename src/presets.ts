/**
 * Named values a user can save per field, and the config file that carries them
 * between vaults.
 *
 * Presets are keyed by the field's help key, which is already a unique name for
 * every field in the inspector — so a preset saved on Padding can never be offered
 * on Font family.
 */

export interface CustomPreset {
	/** Field's help key, e.g. "padding". */
	field: string;
	label: string;
	value: string;
}

/** Where the layout editor opens. */
export type EditorMode = "modal" | "window" | "tab";

export interface EditorPreferences {
	showGridInPreview: boolean;
	editorMode: EditorMode;
	/** Superseded by editorMode. Still read, from configs exported before it existed. */
	editorInWindow?: boolean;
	autoUpdateNotes: boolean;
	showAdvancedFields: boolean;
}

export interface ConfigBundle {
	formatVersion: number;
	presets: CustomPreset[];
	preferences: Partial<EditorPreferences>;
}

export const CONFIG_FORMAT = 1;

/**
 * Values shipped with the plugin, offered alongside whatever the user saves.
 *
 * Deliberately sparse: these are starting points for the fields where a first guess
 * is genuinely hard to make, not an attempt at a design system.
 */
export const BUILTIN_PRESETS: Record<string, Array<[string, string]>> = {
	columns: [
		["1fr", "One column"],
		["1fr, 1fr", "Two equal columns"],
		["2fr, 1fr", "Wide, then narrow"],
		["minmax(0, 2fr), minmax(200px, 1fr)", "Main + sidebar"],
		["minmax(200px, 1fr), minmax(0, 2fr)", "Sidebar + main"],
		["1fr, 1fr, 1fr", "Three equal columns"],
	],
	fontFamily: [
		["var(--font-text)", "Reading font"],
		["var(--font-monospace)", "Monospace"],
		["var(--font-interface)", "Interface font"],
	],
	background: themeColors(),
	color: themeColors(),
	labelColor: themeColors(),
	borderColor: themeColors(),
	padding: [
		["8px", "Tight, even"],
		["12px 16px", "Card"],
		["24px 32px", "Roomy"],
	],
	gap: [
		["8px", "Tight"],
		["16px", "Default"],
		["24px", "Airy"],
	],
	borderRadius: [
		["4px", "Slightly rounded"],
		["10px", "Panel"],
		["999px", "Fully rounded"],
	],
	fontSize: [
		["12px", "Small"],
		["14px", "Normal"],
		["18px", "Large"],
		["32px", "Display"],
	],
};

/** Repeated across the four color fields, which share one palette. */
function themeColors(): Array<[string, string]> {
	return [
		["var(--text-normal)", "Normal text"],
		["var(--text-muted)", "Muted text"],
		["var(--text-faint)", "Faint text"],
		["var(--text-accent)", "Accent"],
		["var(--background-primary)", "Page background"],
		["var(--background-secondary)", "Panel background"],
		["var(--background-modifier-border)", "Border"],
		["transparent", "Transparent"],
	];
}

export function presetsForField(all: CustomPreset[], field: string): CustomPreset[] {
	return all.filter((p) => p.field === field);
}

/**
 * Adds a preset, replacing one of the same name on the same field.
 *
 * Saving over a name is what a user means by re-saving; keeping both would leave two
 * indistinguishable entries in the menu.
 */
export function addPreset(
	all: CustomPreset[],
	preset: CustomPreset
): CustomPreset[] {
	const rest = all.filter(
		(p) => !(p.field === preset.field && p.label === preset.label)
	);
	return [...rest, preset];
}

export function removePreset(
	all: CustomPreset[],
	field: string,
	label: string
): CustomPreset[] {
	return all.filter((p) => !(p.field === field && p.label === label));
}

export function exportConfig(
	presets: CustomPreset[],
	preferences: EditorPreferences
): string {
	const bundle: ConfigBundle = {
		formatVersion: CONFIG_FORMAT,
		presets,
		preferences,
	};
	return JSON.stringify(bundle, null, 2);
}

export interface MergeResult {
	presets: CustomPreset[];
	added: number;
	replaced: number;
}

/**
 * Folds an incoming bundle into what is already saved.
 *
 * Same field and same name is treated as an update rather than a duplicate, so
 * re-importing a config twice leaves the same result as importing it once.
 */
export function mergePresets(
	current: CustomPreset[],
	incoming: CustomPreset[]
): MergeResult {
	let presets = current;
	let added = 0;
	let replaced = 0;

	for (const preset of incoming) {
		const exists = presets.some(
			(p) => p.field === preset.field && p.label === preset.label
		);
		if (exists) replaced++;
		else added++;
		presets = addPreset(presets, preset);
	}

	return { presets, added, replaced };
}

/** Rejects anything that is not a config bundle, before it can corrupt saved data. */
export function parseConfig(json: string): ConfigBundle {
	const parsed = JSON.parse(json) as ConfigBundle;

	if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.presets)) {
		throw new Error("That does not look like a Layout Forge config.");
	}
	if (parsed.formatVersion !== CONFIG_FORMAT) {
		throw new Error(
			`Config format v${parsed.formatVersion} is not supported by this version.`
		);
	}

	const presets = parsed.presets.filter(
		(p): p is CustomPreset =>
			!!p &&
			typeof p.field === "string" &&
			typeof p.label === "string" &&
			typeof p.value === "string"
	);

	return {
		formatVersion: parsed.formatVersion,
		presets,
		preferences: parsed.preferences ?? {},
	};
}
