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
	background: [
		...themeColors(),
		// See-through, for Blur behind: the page behind shows, frosted.
		["color-mix(in srgb, var(--background-primary) 60%, transparent)", "Translucent (for Blur behind)"],
		["color-mix(in srgb, var(--background-secondary) 75%, transparent)", "Translucent panel"],
	],
	color: themeColors(),
	labelColor: themeColors(),
	borderColor: themeColors(),
	textOutlineColor: themeColors(),
	frameColor: themeColors(),
	gradientFrom: themeColors(),
	gradientTo: themeColors(),
	imageBorderColor: themeColors(),
	dividerColor: themeColors(),
	lineHeight: [
		["1", "Solid — display type"],
		["1.15", "Tight — headings"],
		["1.5", "Comfortable — body text"],
		["1.8", "Airy"],
	],
	letterSpacing: [
		["-0.02em", "Tightened — large headlines"],
		["0.05em", "Slightly open"],
		["0.1em", "Spaced capitals"],
		["0.2em", "Wide — labels, kickers"],
	],
	paragraphSpacing: [
		["0", "None — with an indent"],
		["8px", "Close"],
		["16px", "Clear"],
	],
	textIndent: [
		["1em", "Small"],
		["1.5em", "Classic"],
		["2.5em", "Deep"],
	],
	textShadow: [
		["0 1px 3px rgb(0 0 0 / 0.5)", "Soft — text over pictures"],
		["0 2px 12px rgb(0 0 0 / 0.7)", "Strong — busy pictures"],
		["2px 2px 0 var(--background-modifier-border)", "Hard, offset"],
		["0 0 8px var(--interactive-accent)", "Glow"],
	],
	textOutlineWidth: [
		["2px", "Fine"],
		["4px", "Bold"],
		["8px", "Sticker"],
	],
	width: [
		["320px", "Card"],
		["50%", "Half"],
		["fit-content", "As wide as its content"],
	],
	maxWidth: [
		["680px", "Readable text"],
		["900px", "Wide"],
	],
	margin: [
		["0 auto", "Centered"],
		["16px 0", "Space above and below"],
	],
	boxShadow: [
		["0 1px 3px rgb(0 0 0 / 0.2)", "Subtle"],
		["0 6px 20px rgb(0 0 0 / 0.25)", "Lifted card"],
		["4px 4px 0 var(--text-normal)", "Hard, offset"],
		["inset 0 0 0 1px var(--background-modifier-border)", "Inner line"],
	],
	frameGap: [
		["3px", "Close outside"],
		["-6px", "Inset"],
		["-12px", "Deep inset"],
	],
	borderImageSlice: [
		["30", "30 pixels of the picture"],
		["33%", "A third of the picture"],
	],
	borderImageWidth: [
		["16px", "Fine"],
		["24px", "Medium"],
		["40px", "Heavy"],
	],
	tableLineColor: themeColors(),
	tableHeaderBackground: themeColors(),
	tableHeaderColor: themeColors(),
	tableStripes: [
		["color-mix(in srgb, var(--text-normal) 5%, transparent)", "Faint"],
		["color-mix(in srgb, var(--interactive-accent) 10%, transparent)", "Faint accent"],
		...themeColors(),
	],
	tableLineWidth: [
		["1px", "Fine"],
		["2px", "Bold"],
	],
	tableCellPadding: [
		["2px 6px", "Tight"],
		["4px 8px", "As most themes"],
		["8px 12px", "Roomy"],
	],
	listBullet: [
		["–", "– Dash"],
		["›", "› Chevron"],
		["→", "→ Arrow"],
		["★", "★ Star"],
		["✦", "✦ Sparkle"],
		["◆", "◆ Diamond"],
		["✓", "✓ Check"],
		["none", "No bullets"],
	],
	listMarkerColor: themeColors(),
	listNumberFont: [
		["var(--font-text)", "Reading font"],
		["var(--font-monospace)", "Monospace"],
		["var(--font-interface)", "Interface font"],
	],
	listSpacing: [
		["0", "Packed"],
		["4px", "Close"],
		["8px", "Open"],
	],
	listIndent: [
		["1em", "Shallow"],
		["2em", "Deep"],
	],
	imageRadius: [
		["6px", "Softened"],
		["16px", "Rounded"],
		["50%", "Circle (with Square proportions)"],
	],
	imageBorderWidth: [
		["1px", "Hairline"],
		["4px", "Frame"],
	],
	imageShadow: [
		["0 2px 4px rgb(0 0 0 / 0.3)", "Subtle"],
		["0 6px 14px rgb(0 0 0 / 0.4)", "Lifted"],
		["0 0 10px var(--interactive-accent)", "Glow"],
	],
	dividerThickness: [
		["1px", "Hairline"],
		["3px", "Heavy"],
	],
	dividerLength: [
		["30%", "Short, centered"],
		["60%", "Most of the width"],
	],
	dividerSpacing: [
		["8px", "Close"],
		["32px", "Roomy"],
	],
	dividerOrnament: [
		["❦", "Floral heart"],
		["⁂", "Asterism"],
		["◆", "Diamond"],
		["✦", "Star"],
		["§", "Section sign"],
	],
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
		throw new Error("That does not look like a Anvil-Layouts config.");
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
