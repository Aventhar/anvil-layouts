import { BlockStyle } from "../../types";
import { SavedStyle } from "../../saved-styles";
import { FaceLike } from "../../font-names";
import { PaletteStore } from "../../kit";
import { App, TFile } from "obsidian";
import { CustomPreset } from "../../presets";
import { Block, LayoutTemplate } from "../../types";

// What every part of the block panel is handed: the app, the layout, and the means to report an edit.

export interface InspectorContext {
	/** For opening help dialogs. */
	app: App;
	/** The suite's named colors, for color fields. */
	palette?: PaletteStore | null;
	/** The note the preview shows data from, for suggesting the names it uses. */
	previewNote?: () => TFile | null;
	/** All saved layouts, for the nested-layout picker. */
	templates: LayoutTemplate[];
	/** The layout being edited — excluded from the picker so it cannot reference itself. */
	editingId: string;
	/** Root of the layout being edited, for block-name uniqueness. */
	root: Block;
	/**
	 * Called after any edit. The preview always re-renders; the flags say what else
	 * has to be rebuilt.
	 *
	 * `fields` is deliberately narrow. Rebuilding the inspector destroys the control
	 * being typed into, so it is only for edits that change WHICH controls exist —
	 * never for edits that merely change a value the tree happens to display.
	 */
	onChange(redraw?: { tree?: boolean; fields?: boolean }): void;
	/**
	 * Redraws the panel when something it shows changed outside the layout, such as
	 * the presets. Records no edit: the layout itself is as it was.
	 */
	redraw?(): void;
	/**
	 * From the Anvil sidebar: the blocks stay as they are, so no Name and no Type. A
	 * block's name is what notes file their text under, and renaming or retyping one is
	 * the layout editor's to do, as it updates the notes too.
	 */
	fixedBlocks?: boolean;
	/** The block's name (and so its id) changed. Selection tracking has to follow it. */
	onRename(oldId: string, newId: string): void;
	/**
	 * Show the fields most layouts never need. Off by default: a panel of forty
	 * settings reads as a wall, and the ones left out are the ones a first layout can
	 * be built without.
	 */
	advanced: boolean;
	/** Whether Columns is being edited as a raw track list. */
	cssColumns: boolean;
	onCssColumns(value: boolean): void;
	/** Saved presets, and the means to change them. */
	presets: {
		all: () => CustomPreset[];
		save: (preset: CustomPreset) => void;
		remove: (field: string, label: string) => void;
		extras?: (field: string) => Array<[string, string]>;
		chooseFont?: (apply: (value: string) => void) => void;
	};
	/** Anvil-Tools' fonts, face by face, for saying which weights a family really has. */
	fonts?: () => FaceLike[];
	/**
	 * Lower-cased names of the fonts this device is known to have: Anvil-Tools' and
	 * those loaded in Obsidian. A family not among them is marked as maybe missing.
	 */
	knownFamilies?: () => Set<string>;
	/** The vault's saved styles, and the means to change them. */
	savedStyles?: {
		all: () => SavedStyle[];
		get: (id: string) => SavedStyle | undefined;
		create: (name: string, style: BlockStyle) => Promise<SavedStyle>;
		update: (id: string, style: BlockStyle) => Promise<void>;
		/** How many blocks use a style, across every saved layout. */
		uses: (id: string) => { blocks: number; layouts: string[] };
	};
	/**
	 * The settings the selected block takes from its saved style, shown as hints in
	 * its empty fields so it is clear where a look comes from.
	 */
	inherited?: BlockStyle;
}

/**
 * State of a field that can be left at its default, for the "modified" marker.
 * `clear` returns it to that default.
 */
export interface FieldState {
	isSet: () => boolean;
	clear: () => void;
}
