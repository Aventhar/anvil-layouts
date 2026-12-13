import { App, Notice, Setting, setIcon, setTooltip } from "obsidian";
import { CustomPreset } from "../presets";
import {
	Block,
	BlockStyle,
	ContentSource,
	GridLayout,
	LayoutMode,
	LayoutTemplate,
	resolveLayoutMode,
} from "../types";
import { isSvgSource } from "../renderer";
import { ColorPickerModal, resolveColor } from "./color";
import { HelpKey, addHelpIcon } from "./help";
import { ImagePickerModal } from "./image-picker";
import { styleKeyApplies } from "./style-copy";
import { PresetIO, addPresetIcon } from "./preset-menu";
import {
	assumePixels,
	collapseBox,
	collapseGap,
	expandBox,
	expandGap,
	parseBorder,
	serializeBorder,
} from "./shorthand";
import { formatPlacement, parsePlacement } from "./placement";
import {
	Track,
	TrackMode,
	formatTracks,
	isSimple,
	parseTracks,
	resizeTracks,
} from "./tracks";
import {
	finalizeBlockId,
	findParent,
	inlineTemplate,
	slugifyBlockId,
	uniqueBlockId,
} from "./tree";

/**
 * How far the column count offers to go on its own. Past this, the builder still
 * handles whatever a layout already has — see the dropdown.
 */
const COLUMN_CHOICES = 12;

export interface InspectorContext {
	/** For opening help dialogs. */
	app: App;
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
	};
}

const BLOCK_TYPES: Record<string, string> = {
	container: "Container (holds other blocks)",
	markdown: "Markdown",
	heading: "Heading",
	image: "Image",
	// Kept so existing references still render and can be edited; new nesting is a
	// copy, offered from the Blocks pane rather than as a block type.
	templateRef: "Nested layout (linked)",
	divider: "Divider",
};

/**
 * State of a field that can be left at its default, for the "modified" marker.
 * `clear` returns it to that default.
 */
export interface FieldState {
	isSet: () => boolean;
	clear: () => void;
}

/**
 * A section heading, stamped with its name so the panel can be scrolled back to it
 * after a rebuild that changed what sits above.
 */
function sectionHeading(el: HTMLElement, name: string): void {
	const setting = new Setting(el).setName(name).setHeading();
	setting.settingEl.dataset.lfSection = name;
}

/** A setting with its help "?" already attached. Every inspector field uses this. */
function field(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	desc?: string,
	state?: FieldState,
	io?: PresetIO
): Setting {
	const setting = new Setting(el).setName(name);
	// For the panel's search, which also matches the key and the CSS property behind it.
	setting.settingEl.dataset.lfKey = key;
	// The description rides on the help icon rather than under the name: with sixty
	// fields in one panel, a line of grey text per field buries the names themselves.
	addHelpIcon(ctx.app, setting, key, desc);
	if (io) {
		addPresetIcon(
			{
				app: ctx.app,
				...ctx.presets,
				refresh: () => ctx.onChange({ tree: true, fields: true }),
			},
			setting.nameEl,
			key,
			name,
			io
		);
	}
	addResetIcon(ctx, setting, name, state);
	return setting;
}

/**
 * Flags a field that differs from its default, and offers to put it back.
 *
 * With forty fields on a block, "what have I actually changed here?" is otherwise
 * unanswerable without comparing against a fresh block by eye.
 *
 * The icon is rendered on every field, inert where there is nothing to undo, so the
 * icons line up in a column down the panel instead of appearing and disappearing.
 */
function addResetIcon(
	ctx: InspectorContext,
	setting: Setting,
	name: string,
	state?: FieldState
): void {
	const reset = setting.nameEl.createSpan({
		cls: "lf-reset",
		attr: { role: "button", tabindex: "0" },
	});
	setIcon(reset, "rotate-ccw");

	// Re-read rather than captured: typing into a field deliberately does not rebuild
	// the panel — that would destroy the box being typed in — so the marker has to be
	// able to catch up on its own.
	const sync = (): void => {
		const active = state?.isSet() === true;
		setting.nameEl.toggleClass("lf-modified", active);
		reset.toggleClass("lf-reset-inert", !active);
		reset.setAttr("aria-label", active ? `Reset ${name}` : `${name} is at its default`);
		setTooltip(
			reset,
			active ? `Reset ${name} to its default` : `${name} is at its default`,
			{ delay: 250 }
		);
	};

	const clear = (evt: Event): void => {
		// Inert while the field is already at its default.
		if (state?.isSet() !== true) return;
		evt.preventDefault();
		evt.stopPropagation();
		state.clear();
		ctx.onChange({ tree: true, fields: true });
	};

	reset.addEventListener("click", clear);
	reset.addEventListener("keydown", (evt) => {
		if (evt.key === "Enter" || evt.key === " ") clear(evt);
	});

	sync();
	FIELD_SYNC.set(setting, sync);
}

/**
 * Lets a field refresh its own modified marker after an edit that does not rebuild
 * the panel.
 */
const FIELD_SYNC = new WeakMap<Setting, () => void>();

function syncField(setting: Setting): void {
	FIELD_SYNC.get(setting)?.();
}

/**
 * A color field: a free text box, plus a swatch that opens the picker.
 *
 * The text box stays authoritative. Anything CSS accepts can be typed and is stored
 * verbatim — var(--text-muted) is usually the better answer than a fixed color, and
 * the picker must not stand in the way of writing one.
 */
function colorField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	placeholder: string,
	read: () => string | undefined,
	write: (value: string | undefined) => void,
	desc?: string,
	disabled = false
): void {
	const setting = field(
		el,
		ctx,
		key,
		name,
		desc,
		{ isSet: () => read() !== undefined, clear: () => write(undefined) },
		{ read, write: (v) => write(v) }
	);

	if (disabled) setting.settingEl.addClass("lf-field-disabled");

	setting.addText((t) => {
		t
			.setPlaceholder(placeholder)
			.setValue(read() ?? "")
			.onChange((v) => {
				write(v.trim() || undefined);
				paint();
				syncField(setting);
				ctx.onChange();
			});
		if (disabled) t.setDisabled(true);
	});

	const swatch = setting.controlEl.createDiv({
		cls: "lf-swatch",
		attr: { role: "button", tabindex: "0", "aria-label": `Pick ${name}` },
	});
	const fill = swatch.createDiv({ cls: "lf-swatch-fill" });

	// Painted by the browser, so var() and named colors preview correctly. An
	// unusable value simply leaves the checkerboard showing.
	function paint(): void {
		fill.style.background = read() ?? "transparent";
	}

	const open = (evt: Event): void => {
		evt.preventDefault();
		if (disabled) return;
		const current = resolveColor(read() ?? "", swatch) ?? { r: 0, g: 0, b: 0, a: 1 };
		new ColorPickerModal(ctx.app, name, current, (value) => {
			write(value);
			ctx.onChange({ fields: true });
		}).open();
	};

	swatch.addEventListener("click", open);
	swatch.addEventListener("keydown", (evt) => {
		if (evt.key === "Enter" || evt.key === " ") open(evt);
	});

	paint();
}

/** A plain dropdown over a fixed set of CSS keywords. */
function choiceField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	options: Array<[string, string]>,
	read: () => string | undefined,
	write: (value: string | undefined) => void,
	desc?: string
): void {
	// No presets: the options ARE the list, so a saved one would only repeat it.
	const setting = field(el, ctx, key, name, desc, {
		isSet: () => read() !== undefined,
		clear: () => write(undefined),
	});

	setting.addDropdown((dd) => {
		for (const [value, label] of options) dd.addOption(value, label);
		dd.setValue(read() ?? "").onChange((v) => {
			write(v || undefined);
			syncField(setting);
			ctx.onChange();
		});
	});
}

/**
 * A free text field with a preset shortcut beside it, for properties that have a few
 * obvious answers but an open set of valid ones. The text box stays authoritative —
 * choosing a preset just types into it — so nothing becomes unreachable.
 */
/**
 * A text field whose value can also be chosen from the presets menu on its name.
 *
 * There is no inline presets dropdown: with presets on every text-entry field, forty
 * dropdowns would crowd the panel, and the bookmark icon already carries them.
 */
function valueField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	placeholder: string,
	read: () => string | undefined,
	write: (value: string | undefined) => void,
	opts: { desc?: string; redraw?: { tree?: boolean }; assumePx?: boolean } = {}
): void {
	const normalize = (v: string): string => (opts.assumePx ? assumePixels(v) : v.trim());

	const setting = field(
		el,
		ctx,
		key,
		name,
		opts.desc,
		{ isSet: () => read() !== undefined, clear: () => write(undefined) },
		{ read, write: (v) => write(v) }
	);

	setting.addText((t) => {
		t
			.setPlaceholder(placeholder)
			.setValue(read() ?? "")
			.onChange((v) => {
				write(normalize(v) || undefined);
				syncField(setting);
				ctx.onChange(opts.redraw);
			});

		if (!opts.assumePx) return;
		// Shows the unit that was assumed, once the box is done being typed in.
		t.inputEl.addEventListener("blur", () => {
			t.inputEl.value = assumePixels(t.inputEl.value);
		});
	});
}

/**
 * A row of small inputs sharing one field — padding's four sides, the gap's two
 * directions. `read` supplies each box's starting value; `write` receives all of
 * them whenever any one changes, and returns the CSS shorthand to store.
 */
function partsField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	captions: string[],
	read: () => string[],
	write: (values: string[]) => void,
	desc?: string,
	io?: PresetIO,
	/** Shown greyed in an empty box: what that side falls back to when left blank. */
	placeholder = "0"
): void {
	const setting = field(
		el,
		ctx,
		key,
		name,
		desc,
		{
			isSet: () => read().some((v) => v.trim() !== ""),
			clear: () => write(read().map(() => "")),
		},
		io
	);
	setting.controlEl.addClass("lf-parts");

	const values = read();
	const inputs: HTMLInputElement[] = [];

	captions.forEach((caption, i) => {
		const cell = setting.controlEl.createDiv({ cls: "lf-parts-cell" });
		const input = cell.createEl("input", {
			cls: "lf-parts-input",
			attr: { type: "text", "aria-label": `${name} ${caption}`, placeholder },
		});
		input.value = values[i] ?? "";
		// Per keystroke, like every other text field here — never a re-render, or the
		// box being typed into would be destroyed mid-word.
		input.addEventListener("input", () => {
			write(inputs.map((box) => assumePixels(box.value)));
			syncField(setting);
			ctx.onChange();
		});
		// Show the unit that was assumed, once the box is done being typed in.
		input.addEventListener("blur", () => {
			input.value = assumePixels(input.value);
		});
		inputs.push(input);
		cell.createSpan({ cls: "lf-parts-caption", text: caption });
	});
}

const CONTENT_SOURCES: Record<string, string> = {
	literal: "Free text — type it in the note",
	property: "Note property (frontmatter)",
	section: "Note body section (## heading)",
	embed: "Embed another note",
};

export function renderInspector(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	el.empty();

	sectionHeading(el, "Block");

	if (block.id !== ctx.root.id) renderNameSetting(el, block, ctx);

	field(el, ctx, "type", "Type", "Changing to or from a container rebuilds this block.")
		.addDropdown((dd) => {
			// Sorted here rather than in the map, so a type added later lands in order
			// without anyone having to remember where it belongs.
			const types = Object.entries(BLOCK_TYPES).sort((a, b) =>
				a[1].localeCompare(b[1])
			);
			for (const [value, label] of types) dd.addOption(value, label);
			dd.setValue(block.type).onChange((value) => {
				block.type = value as Block["type"];
				if (block.type === "container") {
					block.layout = block.layout ?? { mode: "grid", columns: ["1fr"], gap: "16px" };
					block.children = block.children ?? [];
					delete block.content;
				} else {
					delete block.children;
					delete block.layout;
					if (block.type !== "divider" && !block.content) {
						block.content = { source: "literal" };
					}
					if (block.type === "templateRef") {
						block.content = { source: "template", templateId: block.content?.templateId };
					}
				}
				ctx.onChange({ tree: true, fields: true });
			});
		});

	if (block.type === "heading") {
		field(
			el,
			ctx,
			"headingLevel",
			"Heading Level",
			undefined,
			{
				isSet: () => block.level !== undefined && block.level !== 2,
				clear: () => {
					delete block.level;
				},
			}
		).addDropdown((dd) => {
			for (let i = 1; i <= 6; i++) dd.addOption(String(i), `H${i}`);
			dd.setValue(String(block.level ?? 2)).onChange((v) => {
				block.level = Number(v);
				ctx.onChange({ tree: true });
			});
		});
	}

	// A container's emptiness is its blocks', so it is decided with the block itself;
	// for everything else it is about content, and sits at the end of that section.
	if (block.type === "container") renderHideWhenEmpty(el, block, ctx);

	if (block.type === "container") renderLayoutSection(el, block, ctx);
	else if (block.type === "templateRef") renderTemplateRefSection(el, block, ctx);
	else if (block.type === "image") renderImageContentSection(el, block, ctx);
	else if (block.type !== "divider") renderContentSection(el, block, ctx);

	// Every type but Divider, which has no content to be missing.
	if (block.type !== "container" && block.type !== "divider") {
		renderHideWhenEmpty(el, block, ctx);
	}

	// The block's own subject — its picture, its line — before how it sits and looks.
	const style = (block.style = block.style ?? {});
	if (block.type === "image") {
		renderPictureFields(el, block, style, ctx);
		renderPictureEffectsFields(el, style, ctx);
	}
	if (block.type === "divider") renderDividerFields(el, style, ctx);

	renderPlacementSection(el, block, ctx);
	renderStyleSection(el, block, ctx);
}

function renderHideWhenEmpty(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	field(
		el,
		ctx,
		"hideWhenEmpty",
		"Hide When Empty",
		undefined,
		{
			isSet: () => block.hideWhenEmpty === true,
			clear: () => {
				delete block.hideWhenEmpty;
			},
		}
	).addToggle((toggle) =>
		toggle.setValue(block.hideWhenEmpty === true).onChange((value) => {
			if (value) block.hideWhenEmpty = true;
			else delete block.hideWhenEmpty;
			ctx.onChange({ tree: true });
		})
	);
}

/**
 * The block's name IS its id, which is also its key in a note's `blocks:` list.
 * Typing is slugged live for feedback; the rename itself lands on blur or Enter,
 * because committing per keystroke would let a half-typed name collide with a
 * sibling and pick up a "_2" suffix nobody asked for.
 */
function renderNameSetting(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const referenceable = block.type !== "container" && block.type !== "divider";

	field(
		el,
		ctx,
		"name",
		"Name",
		referenceable
			? "This block's key in a note's blocks: list. Notes using the old name after a " +
					"rename fall back to the placeholder — they are not updated for you."
			: "Identifies this block inside the layout. Notes never refer to it."
	)
		.addText((text) => {
			text.setValue(block.id);
			const input = text.inputEl;

			input.addEventListener("input", () => {
				const before = input.value;
				const slug = slugifyBlockId(before);
				if (slug === before) return;
				// Keep the caret where the user left it rather than snapping to the end.
				const tail = before.length - (input.selectionStart ?? before.length);
				input.value = slug;
				const pos = Math.max(0, slug.length - tail);
				input.setSelectionRange(pos, pos);
			});

			const commit = (): void => {
				const oldId = block.id;
				const desired = finalizeBlockId(input.value, oldId);
				const next = uniqueBlockId(ctx.root, desired, oldId);
				input.value = next;
				if (next === oldId) return;
				block.id = next;
				if (next !== desired) {
					new Notice(`Another block is already called "${desired}" — using "${next}".`);
				}
				ctx.onRename(oldId, next);
			};

			input.addEventListener("blur", commit);
			input.addEventListener("keydown", (evt) => {
				if (evt.key !== "Enter") return;
				evt.preventDefault();
				input.blur();
			});
		});
}

/**
 * Columns, asked as "how many, and how wide is each" rather than as a track list.
 *
 * The text box is still there behind "Edit as CSS", and takes over entirely when the
 * tracks are beyond what the builder can describe — a hand-written track is shown as
 * written rather than flattened into the nearest simple thing.
 */
function renderColumnBuilder(
	el: HTMLElement,
	ctx: InspectorContext,
	layout: GridLayout
): void {
	const tracks = parseTracks(layout.columns);
	const simple = isSimple(tracks);

	const write = (next: Track[]): void => {
		layout.columns = formatTracks(next);
		ctx.onChange({ tree: true, fields: true });
	};

	if (!simple || ctx.cssColumns) {
		valueField(
			el,
			ctx,
			"columns",
			"Column Widths",
			"2fr, 240px",
			() => (layout.columns ?? []).join(", ") || undefined,
			(v) => {
				layout.columns = splitTracks(v ?? "");
			},
			// A bare number here would mean pixels, but a track list almost always wants fr.
			{ redraw: { tree: true }, assumePx: false }
		);
	} else {
		field(el, ctx, "columnCount", "How Many Columns").addDropdown((dd) => {
			// Always at least as far as the layout already goes. A count with no matching
			// option would leave the dropdown showing "1", and the next click would
			// silently cut the layout down to one column.
			const most = Math.max(COLUMN_CHOICES, tracks.length);
			for (let i = 1; i <= most; i++) dd.addOption(String(i), String(i));
			dd.setValue(String(tracks.length)).onChange((v) => {
				write(resizeTracks(tracks, Number(v)));
			});
		});

		tracks.forEach((track, index) => {
			const setting = field(
				el,
				ctx,
				"columnWidth",
				tracks.length === 1 ? "Its Width" : `Column ${index + 1}`
			);
			setting.controlEl.addClass("lf-parts");

			const modeCell = setting.controlEl.createDiv({ cls: "lf-parts-cell" });
			const select = modeCell.createEl("select", { cls: "dropdown lf-parts-input" });
			for (const [value, label] of [
				["flexible", "Shares the space"],
				["fixed", "Fixed width"],
				["atLeast", "At least this wide"],
				["content", "Fits its content"],
			]) {
				select.createEl("option", { value, text: label });
			}
			select.value = track.mode;
			modeCell.createSpan({ cls: "lf-parts-caption", text: "width" });

			// "Fits its content" has no number to give, so it gets no box — an empty one
			// beside it would read as a value that had been left blank.
			const input =
				track.mode === "content"
					? undefined
					: (() => {
							const valueCell = setting.controlEl.createDiv({ cls: "lf-parts-cell" });
							const box = valueCell.createEl("input", {
								cls: "lf-parts-input",
								attr: { type: "text", "aria-label": `Column ${index + 1} size` },
							});
							box.value = track.value;
							valueCell.createSpan({
								cls: "lf-parts-caption",
								text: track.mode === "flexible" ? "share" : "pixels",
							});
							return box;
					  })();

			const commit = (mode: TrackMode, value: string): void => {
				const next = [...tracks];
				next[index] = { mode, value };
				write(next);
			};

			select.addEventListener("change", () =>
				// Rebuilt on purpose: the box beside it now means something else, its caption
				// has to say so, and switching to "fits its content" removes it altogether.
				commit(
					select.value as TrackMode,
					track.mode === select.value ? input?.value ?? "" : ""
				)
			);
			input?.addEventListener("input", () => {
				const next = [...tracks];
				// Spread, so a shrink guard or a non-default share survives retyping the number.
				next[index] = { ...track, value: input.value };
				layout.columns = formatTracks(next);
				ctx.onChange({ tree: true });
			});
		});
	}

	if (simple) {
		new Setting(el)
			.setName("Edit as CSS")
			.addToggle((toggle) =>
				toggle.setValue(ctx.cssColumns).onChange((value) => ctx.onCssColumns(value))
			);
	} else {
		// No switch at all rather than one wired to nothing: these tracks can only be
		// edited as CSS, and a disabled toggle just invites clicking. Simplify the text
		// box back to widths the builder knows and the builder comes back on its own.
		new Setting(el).setDesc(
			"These column widths are written in CSS, so the simple controls can't show them."
		);
	}
}

function renderLayoutSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const layout = (block.layout = block.layout ?? { mode: "grid" });
	const mode = resolveLayoutMode(layout);

	sectionHeading(el, "Arrangement");

	// Written out rather than via choiceField, which has no way to rebuild the panel
	// and would read a grid — the default — as a changed value on every block.
	field(
		el,
		ctx,
		"layoutMode",
		"Arrange Blocks",
		undefined,
		{
			isSet: () => mode !== "grid",
			clear: () => {
				delete layout.mode;
			},
		}
	).addDropdown((dd) => {
		dd.addOption("grid", "In a grid of columns");
		dd.addOption("row", "Side by side, wrapping");
		dd.addOption("stack", "One under another");
		dd.setValue(mode).onChange((v) => {
			layout.mode = v as LayoutMode;
			// Which fields apply changes with the mode, so the panel is rebuilt.
			ctx.onChange({ tree: true, fields: true });
		});
	});

	// Columns and rows belong to the grid alone. A row makes its slots as it goes, and
	// a stack has one block per line.
	if (mode === "grid") renderColumnBuilder(el, ctx, layout);

	if (ctx.advanced && mode === "grid")
		valueField(
		el,
		ctx,
		"rows",
		"Row Heights",
		"auto, 300px",
		() => (layout.rows ?? []).join(", ") || undefined,
		(v) => {
			layout.rows = splitTracks(v ?? "");
		},
		{
			desc: "Usually leave empty so rows size to their content.",
			// Like Columns: a bare number in a track list is not a pixel value.
			assumePx: false,
		}
	);

	if (mode !== "stack")
		partsField(
		el,
		ctx,
		"gap",
		"Space Between Blocks",
		["row", "column"],
		() => expandGap(layout.gap),
		([row, column]) => {
			layout.gap = collapseGap([row, column]);
		},
		"Space between blocks, in pixels. Leave both empty for the 16px default.",
		{
			read: () => layout.gap,
			write: (v) => {
				layout.gap = v;
			},
		},
		"16"
	);

	if (ctx.advanced && mode !== "stack")
		choiceField(
		el,
		ctx,
		"align",
		"Vertical Alignment",
		[
			["", "Stretch (default)"],
			["start", "Top"],
			["center", "Middle"],
			["end", "Bottom"],
		],
		() => layout.align,
		(v) => {
			layout.align = v;
		},
		"How blocks sit inside their row when the row is taller than they are."
	);

	if (mode === "row")
		choiceField(
			el,
			ctx,
			"justify",
			"Horizontal Alignment",
			[
				["", "Left (default)"],
				["center", "Center"],
				["end", "Right"],
				["space-between", "Spread out"],
			],
			() => layout.justify,
			(v) => {
				layout.justify = v;
			},
			"Where the blocks sit along the row, since they take only the width they need."
		);
}

function renderTemplateRefSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	const content = (block.content = block.content ?? { source: "template" });

	field(
		el,
		ctx,
		"templateRef",
		"Layout to Nest",
		"This layout is excluded from the list — a layout cannot contain itself.",
		{
			isSet: () => content.templateId !== undefined,
			clear: () => {
				delete content.templateId;
			},
		}
	).addDropdown((dd) => {
			dd.addOption("", "(choose a layout)");
			for (const t of ctx.templates) {
				if (t.id === ctx.editingId) continue;
				dd.addOption(t.id, t.name);
			}
			dd.setValue(content.templateId ?? "").onChange((v) => {
				content.templateId = v || undefined;
				ctx.onChange({ tree: true });
			});
		});

	renderInlineButton(el, block, ctx);
}

/**
 * Image blocks share the content pipeline but not its wording: the value is a picture,
 * not prose, so Section and Embed are meaningless and "Default text" is a file.
 */
function renderImageContentSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	const content = (block.content = block.content ?? { source: "literal" });

	sectionHeading(el, "Image");

	field(
		el,
		ctx,
		"source",
		"Comes From",
		"A fixed picture, or one named by a property so each note brings its own."
	).addDropdown((dd) => {
		dd.addOption("literal", "A fixed image");
		dd.addOption("property", "Note property (frontmatter)");
		dd.setValue(content.source === "property" ? "property" : "literal").onChange((v) => {
			content.source = v as ContentSource;
			ctx.onChange({ tree: true, fields: true });
		});
	});

	if (content.source === "property") {
		valueField(
			el,
			ctx,
			"imageProperty",
			"Property Name",
			"cover",
			() => content.property,
			(v) => {
				content.property = v;
			},
			{
				desc: "A frontmatter key holding a path or a wikilink, e.g. cover.",
				assumePx: false,
				redraw: { tree: true },
			}
		);
	}

	const fileSetting = field(
		el,
		ctx,
		"imageFile",
		content.source === "property" ? "Fallback image" : "Image",
		content.source === "property"
			? "Used when the property is missing. Leave empty for none."
			: "A vault image, or an external https:// URL.",
		{
			isSet: () => content.value !== undefined,
			clear: () => {
				delete content.value;
			},
		},
		{
			read: () => content.value,
			write: (v) => {
				content.value = v;
			},
		}
	);

	fileSetting
		.addText((t) =>
			t
				.setPlaceholder("Attachments/cover.jpg")
				.setValue(content.value ?? "")
				.onChange((v) => {
					content.value = v.trim() || undefined;
					syncField(fileSetting);
					ctx.onChange();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("image")
				.setTooltip("Pick an image from the vault")
				.onClick(() => {
					new ImagePickerModal(ctx.app, (file) => {
						content.value = file.path;
						ctx.onChange({ fields: true });
					}).open();
				})
		);

	valueField(
		el,
		ctx,
		"alt",
		"Alt Text",
		"",
		() => content.alt,
		(v) => {
			content.alt = v;
		},
		{
			desc: "Describes the picture for screen readers, and shows if the file is missing.",
			assumePx: false,
		}
	);

	valueField(
		el,
		ctx,
		"label",
		"Label",
		"**Cover**",
		() => content.label,
		(v) => {
			content.label = v;
		},
		{
			desc: "Optional markdown shown above the picture — a caption or field name.",
			assumePx: false,
		}
	);

	valueField(
		el,
		ctx,
		"placeholder",
		"Placeholder",
		"Pick an image…",
		() => content.placeholder,
		(v) => {
			content.placeholder = v;
		},
		{ desc: "Grayed hint shown while no image is set.", assumePx: false }
	);
}

/**
 * A reference renders another layout live, which means its blocks belong to that
 * layout: they cannot be edited here, and a note cannot type into them. Replacing it
 * with a copy hands those blocks over to this layout for good.
 */
function renderInlineButton(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const id = block.content?.templateId;
	const source = id ? ctx.templates.find((t) => t.id === id) : undefined;
	if (!source) return;

	new Setting(el)
		.setName("Make It Part of This Layout")
		.setDesc(
			`Replaces the link with a copy of "${source.name}" as it is now. The blocks ` +
				"become editable here, and later changes to that layout stop reaching this one."
		)
		.addButton((btn) =>
			btn
				.setButtonText("Replace with a copy")
				.setWarning()
				.onClick(() => {
					inlineTemplate(block, source, ctx.root);
					ctx.onChange({ tree: true, fields: true });
					new Notice(`"${source.name}" is now part of this layout.`);
				})
		);
}

function renderContentSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const content = (block.content = block.content ?? { source: "literal" });

	sectionHeading(el, "Content");

	// Source is always set to something, so it carries no modified marker.
	field(
		el,
		ctx,
		"source",
		"Comes From",
		"Free text is always available. Binding to a property is optional."
	).addDropdown((dd) => {
		for (const [value, label] of Object.entries(CONTENT_SOURCES)) dd.addOption(value, label);
		dd.setValue(content.source === "template" ? "literal" : content.source).onChange((v) => {
			content.source = v as ContentSource;
			ctx.onChange({ tree: true, fields: true });
		});
	});

	valueField(
		el,
		ctx,
		"label",
		"Label",
		"**Name**",
		() => content.label,
		(v) => {
			content.label = v;
		},
		{
			desc:
				"Optional prefix before the content, written as markdown — Name is plain, " +
				"**Name** is bold, ***Name*** bold italic. Hidden when the block resolves " +
				"to nothing.",
			assumePx: false,
		}
	);

	if (content.source === "property") {
		valueField(
			el,
			ctx,
			"property",
			"Property Name",
			"title",
			() => content.property,
			(v) => {
				content.property = v;
			},
			{
				desc: "The frontmatter key, e.g. title or ingredients. Lists render as lists.",
				assumePx: false,
				redraw: { tree: true },
			}
		);
	}

	if (content.source === "section") {
		valueField(
			el,
			ctx,
			"section",
			"Heading",
			"Method",
			() => content.heading,
			(v) => {
				content.heading = v;
			},
			{
				desc:
					"Pulls everything under this heading from the note body. Other plugins' " +
					"code blocks work here.",
				assumePx: false,
				redraw: { tree: true },
			}
		);
	}

	if (content.source === "embed") {
		valueField(
			el,
			ctx,
			"embed",
			"Note or Block to Embed",
			"Some Note#Heading",
			() => content.target,
			(v) => {
				content.target = v;
			},
			{ assumePx: false, redraw: { tree: true } }
		);
	}

	if (content.source !== "literal") {
		field(
			el,
			ctx,
			"fallback",
			"If Empty, Fall Back To",
			"Keeps notes with incomplete data looking intentional rather than broken.",
			{
				isSet: () => content.fallback !== undefined,
				clear: () => {
					delete content.fallback;
				},
			}
		).addDropdown((dd) => {
			dd.addOption("literal", "Free text typed in the note");
			dd.addOption("__custom", "A fixed message");
			dd.addOption("", "Nothing");
			dd.setValue(
				content.fallback === undefined
					? ""
					: content.fallback === "literal"
					? "literal"
					: "__custom"
			).onChange((v) => {
				content.fallback = v === "__custom" ? "_Not set_" : v === "" ? undefined : v;
				// Choosing "a fixed message" reveals the text field below it.
				ctx.onChange({ fields: true });
			});
		});

		if (content.fallback !== undefined && content.fallback !== "literal") {
			valueField(
				el,
				ctx,
				"fallbackText",
				"Fallback Text",
				"_Not set_",
				() => content.fallback,
				(v) => {
					content.fallback = v;
				},
				{ assumePx: false }
			);
		}
	}

	const defaultSetting = field(
		el,
		ctx,
		"defaultText",
		"Default Text",
		"Shown until the note supplies its own. Leave empty for none.",
		{
			isSet: () => content.value !== undefined,
			clear: () => {
				delete content.value;
			},
		},
		{
			read: () => content.value,
			write: (v) => {
				content.value = v;
			},
		}
	);

	defaultSetting.addTextArea((t) => {
		t.inputEl.rows = 4;
		t.setValue(content.value ?? "").onChange((v) => {
			content.value = v || undefined;
			syncField(defaultSetting);
			ctx.onChange();
		});
	});

	valueField(
		el,
		ctx,
		"placeholder",
		"Placeholder",
		"Headline / hero image…",
		() => content.placeholder,
		(v) => {
			content.placeholder = v;
		},
		{
			desc: "Grayed hint shown in an empty block while authoring.",
			assumePx: false,
		}
	);
}

/**
 * Placement, asked as two questions with concrete answers rather than as CSS.
 *
 * The choices are generated from the parent container's actual column count, so
 * every option offered is one the grid can honor. A value the dropdowns cannot
 * express — a named line, a backwards range — is kept and offered back as-is
 * rather than being silently rewritten.
 */
function renderPlacementSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Where It Sits");

	if (block.id === ctx.root.id) {
		const style = (block.style = block.style ?? {});
		choiceField(
			el,
			ctx,
			"pageAlign",
			"Position on the Page",
			[
				["center", "Center"],
				["left", "Left"],
				["right", "Right"],
			],
			() => style.pageAlign ?? "center",
			(v) => {
				// Centered is the default, so it is stored as nothing at all.
				style.pageAlign = v === "center" ? undefined : (v as BlockStyle["pageAlign"]);
			}
		);
		return;
	}

	const placement = (block.placement = block.placement ?? {});
	const parent = findParent(ctx.root, block.id);

	// Column and row are grid ideas. In a row the blocks follow one another and wrap;
	// in a stack each has its own line. Offering a column to sit in would be offering
	// something the container cannot honor.
	if (parent && resolveLayoutMode(parent.layout) !== "grid") {
		const where = resolveLayoutMode(parent.layout) === "row" ? "side by side" : "one under another";
		new Setting(el).setDesc(
			`This block's container arranges its blocks ${where}, so there is no column ` +
				`to place it in. Change its container to a grid to place blocks by column.`
		);
		return;
	}

	const columnCount = Math.max(parent?.layout?.columns?.length ?? 1, 1);
	const current = parsePlacement(placement.col);

	const CUSTOM = "__custom";

	field(
		el,
		ctx,
		"placementCol",
		"Column",
		undefined,
		{
			isSet: () => placement.col !== undefined,
			clear: () => {
				delete placement.col;
			},
		}
	).addDropdown((dd) => {
		dd.addOption("", "Automatic — next free slot");
		for (let i = 1; i <= columnCount; i++) {
			dd.addOption(String(i), columnCount === 1 ? "The only column" : `Column ${i}`);
		}
		if (columnCount > 1) dd.addOption("full", "Full width");
		if (current === null) dd.addOption(CUSTOM, `Custom: ${placement.col}`);

		dd.setValue(
			current === null
				? CUSTOM
				: current.column === null
				? ""
				: String(current.column)
		).onChange((v) => {
			if (v === CUSTOM) return;
			placement.col = formatPlacement({
				column: v === "" ? null : v === "full" ? "full" : Number(v),
				span: current?.span ?? 1,
			});
			// Rebuilds so the width dropdown re-reads what is now possible.
			ctx.onChange({ fields: true });
		});
	});

	// Width is meaningless for automatic placement and for full width, both of which
	// already say how much room they take.
	const placed = current !== null && typeof current.column === "number";
	if (placed && columnCount > 1) {
		field(el, ctx, "placementSpan", "Width").addDropdown((dd) => {
			const start = current.column as number;
			const most = columnCount - start + 1;
			for (let i = 1; i <= most; i++) {
				dd.addOption(String(i), i === 1 ? "1 column" : `${i} columns`);
			}
			dd.setValue(String(Math.min(current.span, most))).onChange((v) => {
				placement.col = formatPlacement({ column: start, span: Number(v) });
				ctx.onChange();
			});
		});
	}

	if (ctx.advanced)
		valueField(
		el,
		ctx,
		"placementRow",
		"Row",
		"Automatic",
		() => placement.row,
		(v) => {
			placement.row = v;
		},
		{ assumePx: false }
	);
}
/**
 * Everything below Placement, grouped by what each setting affects rather than by
 * which CSS shorthand it belongs to. "Change the border" should be one place to look,
 * not three fields scattered through a run of twenty-five.
 *
 * Each group is a top-level section rather than a subheading under "Style", so every
 * sticky header in the panel names something specific.
 */
function renderStyleSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const style = (block.style = block.style ?? {});

	renderTextFields(el, block, style, ctx);
	// A picture and a rule have no running text to set.
	if (block.type !== "image" && block.type !== "divider") {
		renderTypographyFields(el, block, style, ctx);
		renderTextEffectsFields(el, style, ctx);
	}
	renderBoxFields(el, block, style, ctx);
	renderBorderFields(el, style, ctx);
	renderBackgroundFields(el, style, ctx);
	renderEffectsFields(el, style, ctx);
}

/**
 * Whether to draw a style field on this block: when it does something here, or when
 * it holds a value anyway — from before, or from a change of block type — so it can
 * still be seen and cleared.
 */
function shows(block: Block, style: BlockStyle, key: keyof BlockStyle): boolean {
	return styleKeyApplies(key, block.type) || style[key] !== undefined;
}

/**
 * A slider over a number, for settings whose value is felt rather than typed —
 * opacity, filters. `neutral` is the value that changes nothing: it is stored as
 * unset, so returning the slider there clears the field and its modified marker.
 */
function sliderField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	limits: { min: number; max: number; step: number; neutral: number },
	read: () => number | undefined,
	write: (value: number | undefined) => void
): void {
	const setting = field(el, ctx, key, name, undefined, {
		isSet: () => read() !== undefined,
		clear: () => write(undefined),
	});
	setting.addSlider((slider) =>
		slider
			.setLimits(limits.min, limits.max, limits.step)
			.setValue(read() ?? limits.neutral)
			.setDynamicTooltip()
			.onChange((v) => {
				write(v === limits.neutral ? undefined : v);
				syncField(setting);
				// Preview only — rebuilding the panel mid-drag would drop the slider.
				ctx.onChange();
			})
	);
}

/** A dropdown over small whole numbers, stored as a number. Empty is unset. */
function countField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	options: Array<[string, string]>,
	read: () => number | undefined,
	write: (value: number | undefined) => void
): void {
	choiceField(
		el,
		ctx,
		key,
		name,
		options,
		() => (read() !== undefined ? String(read()) : undefined),
		(v) => write(v ? Number(v) : undefined)
	);
}

/** Line length, letter shapes and how paragraphs run. */
function renderTypographyFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Typography");

	styleTextField(el, ctx, style, "Line Height", "lineHeight", "inherit", undefined, false);
	styleTextField(el, ctx, style, "Letter Spacing", "letterSpacing", "normal");

	choiceField(
		el,
		ctx,
		"textTransform",
		"Letter Case",
		[
			["", "Inherit (default)"],
			["none", "As typed"],
			["uppercase", "UPPERCASE"],
			["lowercase", "lowercase"],
			["capitalize", "Title Case"],
		],
		() => style.textTransform,
		(v) => {
			style.textTransform = v;
		}
	);

	choiceField(
		el,
		ctx,
		"smallCaps",
		"Small Caps",
		[
			["", "Inherit (default)"],
			["normal", "Off"],
			["small-caps", "Small caps"],
			["all-small-caps", "All small caps"],
		],
		() => style.smallCaps,
		(v) => {
			style.smallCaps = v as BlockStyle["smallCaps"];
		}
	);

	if (block.type === "markdown") {
		countField(
			el,
			ctx,
			"dropCap",
			"Drop Cap",
			[
				["", "Off"],
				["2", "2 lines"],
				["3", "3 lines"],
				["4", "4 lines"],
				["5", "5 lines"],
			],
			() => style.dropCap,
			(v) => {
				style.dropCap = v;
			}
		);
	}

	if (!ctx.advanced) return;

	styleTextField(el, ctx, style, "Paragraph Spacing", "paragraphSpacing", "inherit");
	styleTextField(el, ctx, style, "Indent", "textIndent", "none");

	choiceField(
		el,
		ctx,
		"hyphens",
		"Hyphenation",
		[
			["", "Inherit (default)"],
			["auto", "On"],
			["manual", "Off"],
		],
		() => style.hyphens,
		(v) => {
			style.hyphens = v === "auto" || v === "manual" ? v : undefined;
		}
	);

	choiceField(
		el,
		ctx,
		"textWrap",
		"Line Breaks",
		[
			["", "Inherit (default)"],
			["balance", "Balanced — headings"],
			["pretty", "Avoid lone words — paragraphs"],
			["wrap", "Normal"],
		],
		() => style.textWrap,
		(v) => {
			style.textWrap = v;
		}
	);

	choiceField(
		el,
		ctx,
		"numbers",
		"Numbers",
		[
			["", "Inherit (default)"],
			["normal", "The font's default"],
			["lining-nums", "Lining — capital height"],
			["oldstyle-nums", "Old-style — rise and fall"],
			["lining-nums tabular-nums", "Tabular — line up in columns"],
			["oldstyle-nums tabular-nums", "Tabular old-style"],
		],
		() => style.numbers,
		(v) => {
			style.numbers = v;
		}
	);

	choiceField(
		el,
		ctx,
		"ligatures",
		"Ligatures",
		[
			["", "Inherit (default)"],
			["normal", "On"],
			["none", "Off"],
			["common-ligatures discretionary-ligatures", "Extra"],
		],
		() => style.ligatures,
		(v) => {
			style.ligatures = v;
		}
	);

	if (block.type !== "container") {
		countField(
			el,
			ctx,
			"maxLines",
			"Limit to Lines",
			[
				["", "No limit"],
				...Array.from({ length: 10 }, (_, i): [string, string] => [
					String(i + 1),
					i === 0 ? "1 line" : `${i + 1} lines`,
				]),
			],
			() => style.maxLines,
			(v) => {
				style.maxLines = v;
			}
		);
	}
}

/** Shadow and outline on the letters themselves. */
function renderTextEffectsFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Text Effects");

	styleTextField(el, ctx, style, "Text Shadow", "textShadow", "none", undefined, false);
	styleTextField(el, ctx, style, "Text Outline", "textOutlineWidth", "none");
	colorField(
		el,
		ctx,
		"textOutlineColor",
		"Outline Color",
		"var(--background-primary)",
		() => style.textOutlineColor,
		(v) => {
			style.textOutlineColor = v;
		}
	);
}

/** A divider's own line: weight, look, length, and an ornament in the middle. */
function renderDividerFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "The Line");

	styleTextField(el, ctx, style, "Line Thickness", "dividerThickness", "theme");
	choiceField(
		el,
		ctx,
		"dividerStyle",
		"Line Style",
		[
			["", "Solid (default)"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		() => style.dividerStyle,
		(v) => {
			style.dividerStyle = v;
		}
	);
	colorField(
		el,
		ctx,
		"dividerColor",
		"Line Color",
		"var(--hr-color)",
		() => style.dividerColor,
		(v) => {
			style.dividerColor = v;
		}
	);
	styleTextField(el, ctx, style, "Line Length", "dividerLength", "100%");
	styleTextField(el, ctx, style, "Space Around", "dividerSpacing", "24px");
	styleTextField(el, ctx, style, "Ornament", "dividerOrnament", "none", undefined, false);
}

/** Filters, blend and turn for the picture in an image block. */
function renderPictureEffectsFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Picture Effects");

	const percent = { min: 0, max: 100, step: 5, neutral: 0 };
	const around100 = { min: 0, max: 200, step: 5, neutral: 100 };
	sliderField(el, ctx, "imageGrayscale", "Grayscale", percent, () => style.imageGrayscale, (v) => {
		style.imageGrayscale = v;
	});
	sliderField(el, ctx, "imageSepia", "Sepia", percent, () => style.imageSepia, (v) => {
		style.imageSepia = v;
	});
	sliderField(el, ctx, "imageBrightness", "Brightness", around100, () => style.imageBrightness, (v) => {
		style.imageBrightness = v;
	});
	sliderField(el, ctx, "imageContrast", "Contrast", around100, () => style.imageContrast, (v) => {
		style.imageContrast = v;
	});
	sliderField(el, ctx, "imageSaturation", "Saturation", around100, () => style.imageSaturation, (v) => {
		style.imageSaturation = v;
	});
	sliderField(
		el,
		ctx,
		"imageBlur",
		"Blur",
		{ min: 0, max: 20, step: 1, neutral: 0 },
		() => style.imageBlur,
		(v) => {
			style.imageBlur = v;
		}
	);

	choiceField(
		el,
		ctx,
		"imageBlend",
		"Blend",
		BLEND_MODES,
		() => style.imageBlend,
		(v) => {
			style.imageBlend = v;
		}
	);

	countField(
		el,
		ctx,
		"imageRotate",
		"Rotate",
		[
			["", "None"],
			["-6", "Tilt left"],
			["6", "Tilt right"],
			["90", "90°"],
			["180", "180°"],
			["270", "270°"],
		],
		() => style.imageRotate,
		(v) => {
			style.imageRotate = v;
		}
	);

	choiceField(
		el,
		ctx,
		"imageFlip",
		"Flip",
		[
			["", "None"],
			["horizontal", "Left to right"],
			["vertical", "Upside down"],
			["both", "Both"],
		],
		() => style.imageFlip,
		(v) => {
			style.imageFlip = v === "horizontal" || v === "vertical" || v === "both" ? v : undefined;
		}
	);
}

const BLEND_MODES: Array<[string, string]> = [
	["", "Normal (default)"],
	["multiply", "Multiply — darken, drop white"],
	["screen", "Screen — lighten, drop black"],
	["overlay", "Overlay"],
	["darken", "Darken"],
	["lighten", "Lighten"],
	["color-burn", "Color burn"],
	["soft-light", "Soft light"],
	["luminosity", "Luminosity"],
];

/** A text box over one CSS property. The help key doubles as the style key. */
/** A text box over one CSS property. The help key doubles as the style key. */
function styleTextField(
	el: HTMLElement,
	ctx: InspectorContext,
	style: BlockStyle,
	name: string,
	key: keyof BlockStyle & HelpKey,
	placeholder: string,
	desc?: string,
	assumePx = true
): void {
	valueField(
		el,
		ctx,
		key,
		name,
		placeholder,
		() => style[key] as string | undefined,
		(v) => {
			(style as Record<string, unknown>)[key] = v;
		},
		{ desc, assumePx }
	);
}

/** How the block's words look. */
function renderTextFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	// On a divider the only text is the ornament, and only its letterforms are its own.
	sectionHeading(el, block.type === "divider" ? "Ornament Text" : "Text");

	// Always shown, not only under All settings: a font imported into the vault is
	// chosen here, and someone who has just imported one should not have to hunt.
	styleTextField(el, ctx, style, "Font", "fontFamily", "var(--font-text)", undefined, false);

	// Empty inherits the note's own size rather than defaulting to a number.
	styleTextField(el, ctx, style, "Font Size", "fontSize", "inherit");

	choiceField(
		el,
		ctx,
		"fontWeight",
		"Font Weight",
		[
			["", "Inherit (default)"],
			["100", "100 — Thin"],
			["200", "200 — Extra Light"],
			["300", "300 — Light"],
			["400", "400 — Regular"],
			["500", "500 — Medium"],
			["600", "600 — Semibold"],
			["700", "700 — Bold"],
			["800", "800 — Extra Bold"],
			["900", "900 — Black"],
		],
		() => style.fontWeight,
		(v) => {
			style.fontWeight = v;
		}
	);

	choiceField(
		el,
		ctx,
		"fontStyle",
		"Italic",
		[
			["", "Inherit (default)"],
			["normal", "Upright"],
			["italic", "Italic"],
		],
		() => style.fontStyle,
		(v) => {
			style.fontStyle = v === "italic" || v === "normal" ? v : undefined;
		}
	);

	if (shows(block, style, "color"))
	colorField(
		el,
		ctx,
		"color",
		"Text Color",
		"var(--text-muted)",
		() => style.color,
		(v) => {
			style.color = v;
		}
	);

	if (shows(block, style, "labelColor"))
	colorField(
		el,
		ctx,
		"labelColor",
		"Label Color",
		"var(--text-faint)",
		() => style.labelColor,
		(v) => {
			style.labelColor = v;
		},
		"Colors the block's label only. Leave empty to match the text."
	);

	if (shows(block, style, "textAlign"))
	choiceField(
		el,
		ctx,
		"textAlign",
		"Align Text",
		[
			["", "Inherit (default)"],
			["left", "Left"],
			["center", "Center"],
			["right", "Right"],
			["justify", "Justified"],
		],
		() => style.textAlign,
		(v) => {
			style.textAlign = v;
		}
	);

	if (ctx.advanced && shows(block, style, "textColumns"))
		choiceField(
		el,
		ctx,
		"textColumns",
		"Split Into Columns",
		[
			["", "One"],
			["2", "Two"],
			["3", "Three"],
			["4", "Four"],
		],
		() => (style.textColumns ? String(style.textColumns) : undefined),
		(v) => {
			style.textColumns = v ? Number(v) : undefined;
		},
		"Flows text into newspaper-style columns inside this single block."
	);
}

/** The block's own size and inner spacing, and what happens when content exceeds it. */
function renderBoxFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Size & Space");

	styleTextField(el, ctx, style, "Width", "width", "auto");
	styleTextField(el, ctx, style, "Width at Most", "maxWidth", "none");

	if (ctx.advanced && shows(block, style, "minHeight")) {
		styleTextField(el, ctx, style, "Height at Least", "minHeight", "auto");
	}
	if (shows(block, style, "maxHeight"))
	styleTextField(
		el,
		ctx,
		style,
		"Height at Most",
		"maxHeight",
		"420px",
		"Setting this without an overflow rule below would clip content, so overflow defaults to Scroll."
	);

	// Sits with Max height because it only matters once a height is capped.
	if (ctx.advanced && shows(block, style, "overflow"))
		choiceField(
		el,
		ctx,
		"overflow",
		"If It Does Not Fit",
		[
			["", "Automatic"],
			["visible", "Show anyway"],
			["hidden", "Clip"],
			["auto", "Scroll"],
		],
		() => style.overflow,
		(v) => {
			style.overflow = v as BlockStyle["overflow"];
		}
	);

	partsField(
		el,
		ctx,
		"padding",
		"Space Inside",
		["top", "right", "bottom", "left"],
		() => expandBox(style.padding),
		(v) => {
			style.padding = collapseBox(v as [string, string, string, string]);
		},
		undefined,
		{
			read: () => style.padding,
			write: (v) => {
				style.padding = v;
			},
		}
	);

	partsField(
		el,
		ctx,
		"margin",
		"Space Outside",
		["top", "right", "bottom", "left"],
		() => expandBox(style.margin),
		(v) => {
			style.margin = collapseBox(v as [string, string, string, string]);
		},
		undefined,
		{
			read: () => style.margin,
			write: (v) => {
				style.margin = v;
			},
		}
	);
}

/** How the block as a whole stands off the page: shadow, see-through, frosted. */
function renderEffectsFields(el: HTMLElement, style: BlockStyle, ctx: InspectorContext): void {
	sectionHeading(el, "Effects");

	styleTextField(el, ctx, style, "Shadow", "boxShadow", "none", undefined, false);

	if (ctx.advanced) {
		sliderField(
			el,
			ctx,
			"opacity",
			"Opacity",
			{ min: 0, max: 100, step: 5, neutral: 100 },
			() => style.opacity,
			(v) => {
				style.opacity = v;
			}
		);
		sliderField(
			el,
			ctx,
			"backdropBlur",
			"Blur Behind",
			{ min: 0, max: 30, step: 1, neutral: 0 },
			() => style.backdropBlur,
			(v) => {
				style.backdropBlur = v;
			}
		);
	}
}

/**
 * Border is stored as one CSS shorthand but edited as its three real parts. Corner
 * radius joins them here: it shapes the border's line, and looking for it under a
 * separate heading is exactly the hunt this grouping is meant to remove.
 */
function renderBorderFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Edges");

	const parts = parseBorder(style.border);
	const apply = (): void => {
		style.border = serializeBorder(parts);
		ctx.onChange();
	};

	const widthSetting = field(
		el,
		ctx,
		"borderWidth",
		"Border Thickness",
		undefined,
		{
			isSet: () => parts.width !== "",
			clear: () => {
				parts.width = "";
				style.border = serializeBorder(parts);
			},
		},
		{
			read: () => parts.width || undefined,
			write: (v) => {
				parts.width = v;
				style.border = serializeBorder(parts);
			},
		}
	);

	widthSetting.addText((t) => {
		t
			.setPlaceholder("1px")
			.setValue(parts.width)
			.onChange((v) => {
				parts.width = assumePixels(v);
				syncField(widthSetting);
				apply();
			});
		t.inputEl.addEventListener("blur", () => {
			t.inputEl.value = assumePixels(t.inputEl.value);
		});
	});

	choiceField(
		el,
		ctx,
		"borderStyle",
		"Border Style",
		[
			["", "None"],
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		() => (parts.style && parts.style !== "none" ? parts.style : undefined),
		(v) => {
			parts.style = v ?? "";
			style.border = serializeBorder(parts);
		}
	);

	colorField(
		el,
		ctx,
		"borderColor",
		"Border Color",
		"var(--background-modifier-border)",
		() => parts.color || undefined,
		(v) => {
			// Serializes directly rather than through apply(), which would fire a second
			// preview render on top of the one colorField already triggers.
			parts.color = v ?? "";
			style.border = serializeBorder(parts);
		}
	);

	choiceField(
		el,
		ctx,
		"borderSides",
		"Border On",
		[
			["", "All sides (default)"],
			["top", "Top"],
			["bottom", "Bottom"],
			["top bottom", "Top and bottom"],
			["left", "Left"],
			["right", "Right"],
			["left right", "Left and right"],
		],
		() => style.borderSides,
		(v) => {
			style.borderSides = v;
		}
	);

	partsField(
		el,
		ctx,
		"borderRadius",
		"Rounded Corners",
		["top L", "top R", "bottom R", "bottom L"],
		() => expandBox(style.borderRadius),
		(v) => {
			style.borderRadius = collapseBox(v as [string, string, string, string]);
		},
		undefined,
		{
			read: () => style.borderRadius,
			write: (v) => {
				style.borderRadius = v;
			},
		}
	);

	renderFrameFields(el, style, ctx);
	renderBorderImageFields(el, style, ctx);
}

/** A second line around the block, drawn as an outline so it never shifts the layout. */
function renderFrameFields(el: HTMLElement, style: BlockStyle, ctx: InspectorContext): void {
	const widthSetting = field(
		el,
		ctx,
		"frameWidth",
		"Second Frame",
		undefined,
		{
			isSet: () => style.frameWidth !== undefined,
			clear: () => {
				delete style.frameWidth;
			},
		},
		{
			read: () => style.frameWidth,
			write: (v) => {
				style.frameWidth = v;
			},
		}
	);
	const hadFrame = Boolean(style.frameWidth);
	widthSetting.addText((t) => {
		t.setPlaceholder("none")
			.setValue(style.frameWidth ?? "")
			.onChange((v) => {
				style.frameWidth = assumePixels(v) || undefined;
				syncField(widthSetting);
				ctx.onChange();
			});
		t.inputEl.addEventListener("blur", () => {
			t.inputEl.value = assumePixels(t.inputEl.value);
			// The frame's own fields appear once it has a width; rebuild on leaving the box.
			if (Boolean(style.frameWidth) !== hadFrame) ctx.onChange({ fields: true });
		});
	});

	if (!style.frameWidth) return;

	choiceField(
		el,
		ctx,
		"frameStyle",
		"Frame Style",
		[
			["", "Solid (default)"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		],
		() => style.frameStyle,
		(v) => {
			style.frameStyle = v;
		}
	);
	colorField(
		el,
		ctx,
		"frameColor",
		"Frame Color",
		"var(--background-modifier-border)",
		() => style.frameColor,
		(v) => {
			style.frameColor = v;
		}
	);
	styleTextField(el, ctx, style, "Frame Gap", "frameGap", "0");
}

/** A picture cut into nine pieces and stretched or tiled around the edge. */
function renderBorderImageFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	if (!ctx.advanced && !style.borderImage) return;

	const imageSetting = field(
		el,
		ctx,
		"borderImage",
		"Frame Picture",
		undefined,
		{
			isSet: () => style.borderImage !== undefined,
			clear: () => {
				delete style.borderImage;
			},
		},
		{
			read: () => style.borderImage,
			write: (v) => {
				style.borderImage = v;
			},
		}
	);
	imageSetting
		.addText((t) =>
			t
				.setPlaceholder("Attachments/frame.png")
				.setValue(style.borderImage ?? "")
				.onChange((v) => {
					style.borderImage = v.trim() || undefined;
					syncField(imageSetting);
					ctx.onChange();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("image")
				.setTooltip("Pick an image from the vault")
				.onClick(() => {
					new ImagePickerModal(ctx.app, (file) => {
						style.borderImage = file.path;
						ctx.onChange({ fields: true });
					}).open();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("x")
				.setTooltip("Remove the frame picture")
				.onClick(() => {
					delete style.borderImage;
					delete style.borderImageSlice;
					delete style.borderImageWidth;
					delete style.borderImageRepeat;
					ctx.onChange({ fields: true });
				})
		);

	if (!style.borderImage) return;

	styleTextField(el, ctx, style, "Corner Size in Picture", "borderImageSlice", "30", undefined, false);
	styleTextField(el, ctx, style, "Frame Thickness", "borderImageWidth", "24px");
	choiceField(
		el,
		ctx,
		"borderImageRepeat",
		"Frame Sides",
		[
			["", "Stretch (default)"],
			["repeat", "Tile"],
			["round", "Tile, whole pieces only"],
			["space", "Tile, spaced evenly"],
		],
		() => style.borderImageRepeat,
		(v) => {
			style.borderImageRepeat = v;
		}
	);
}

/** What sits behind the content: a flat color, an image, and the wash over it. */
function renderBackgroundFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Behind the Block");

	colorField(
		el,
		ctx,
		"background",
		"Background Color",
		"var(--background-secondary)",
		() => style.background,
		(v) => {
			style.background = v;
		},
		"Obsidian CSS variables keep this theme-aware in both light and dark."
	);

	colorField(
		el,
		ctx,
		"gradientFrom",
		"Gradient From",
		"transparent",
		() => style.gradientFrom,
		(v) => {
			style.gradientFrom = v;
		}
	);
	colorField(
		el,
		ctx,
		"gradientTo",
		"Gradient To",
		"transparent",
		() => style.gradientTo,
		(v) => {
			style.gradientTo = v;
		}
	);
	choiceField(
		el,
		ctx,
		"gradientDirection",
		"Gradient Direction",
		[
			["", "Top to bottom (default)"],
			["to top", "Bottom to top"],
			["to right", "Left to right"],
			["to left", "Right to left"],
			["to bottom right", "Diagonal ↘"],
			["to top right", "Diagonal ↗"],
			["radial", "From the center out"],
		],
		() => style.gradientDirection,
		(v) => {
			style.gradientDirection = v;
		}
	);

	renderBackgroundImageFields(el, style, ctx);

}

/**
 * The image itself plus how it fills the block. Size, position, repeat and the dim
 * only appear once an image is set — they say nothing on their own.
 */
function renderBackgroundImageFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	const imageSetting = field(
		el,
		ctx,
		"backgroundImage",
		"Background Image",
		"A vault image, or an external https:// URL.",
		{
			isSet: () => style.backgroundImage !== undefined,
			clear: () => {
				delete style.backgroundImage;
			},
		},
		{
			read: () => style.backgroundImage,
			write: (v) => {
				style.backgroundImage = v;
			},
		}
	);

	imageSetting
		.addText((t) =>
			t
				.setPlaceholder("Attachments/paper.jpg")
				.setValue(style.backgroundImage ?? "")
				.onChange((v) => {
					style.backgroundImage = v.trim() || undefined;
					syncField(imageSetting);
					ctx.onChange();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("image")
				.setTooltip("Pick an image from the vault")
				.onClick(() => {
					new ImagePickerModal(ctx.app, (file) => {
						style.backgroundImage = file.path;
						// Safe to rebuild: the picker took focus, nothing is being typed.
						ctx.onChange({ fields: true });
					}).open();
				})
		)
		.addExtraButton((b) =>
			b
				.setIcon("x")
				.setTooltip("Remove the image")
				.onClick(() => {
					delete style.backgroundImage;
					delete style.backgroundSize;
					delete style.backgroundPosition;
					delete style.backgroundRepeat;
					delete style.backgroundDim;
					delete style.backgroundDimTone;
					delete style.backgroundBlend;
					ctx.onChange({ fields: true });
				})
		);

	if (!style.backgroundImage) return;

	choiceField(
		el,
		ctx,
		"backgroundSize",
		"Image Size",
		[
			["", "Original size"],
			["cover", "Cover — fill the block, cropping the overflow"],
			["contain", "Contain — fit entirely inside"],
			["100% 100%", "Stretch to fit exactly"],
		],
		() => style.backgroundSize,
		(v) => {
			style.backgroundSize = v;
		}
	);

	if (ctx.advanced)
		choiceField(
		el,
		ctx,
		"backgroundPosition",
		"Image Position",
		[
			["", "Top left (default)"],
			["center", "Center"],
			["top", "Top"],
			["bottom", "Bottom"],
			["left", "Left"],
			["right", "Right"],
			["top right", "Top right"],
			["bottom left", "Bottom left"],
			["bottom right", "Bottom right"],
		],
		() => style.backgroundPosition,
		(v) => {
			style.backgroundPosition = v;
		}
	);

	if (ctx.advanced)
		choiceField(
		el,
		ctx,
		"backgroundRepeat",
		"Image Repeat",
		[
			["no-repeat", "Show once"],
			["repeat", "Tile in both directions"],
			["repeat-x", "Tile across"],
			["repeat-y", "Tile down"],
		],
		// CSS defaults to repeat, which is almost never wanted for a photo — but an
		// unset value has to keep meaning what CSS means by it.
		() => style.backgroundRepeat ?? "repeat",
		(v) => {
			style.backgroundRepeat = v;
		}
	);

	const dimSetting = field(
		el,
		ctx,
		"backgroundDim",
		"Dim Image",
		undefined,
		{
			isSet: () => style.backgroundDim !== undefined,
			clear: () => {
				delete style.backgroundDim;
			},
		}
	);

	dimSetting.addSlider((slider) =>
		slider
			.setLimits(0, 100, 5)
			.setValue(style.backgroundDim ?? 0)
			.setDynamicTooltip()
			.onChange((v) => {
				style.backgroundDim = v || undefined;
				syncField(dimSetting);
				// Preview only — rebuilding the panel mid-drag would drop the slider.
				ctx.onChange();
			})
	);

	choiceField(
		el,
		ctx,
		"backgroundDimTone",
		"Dim Toward",
		[
			["dark", "Dark"],
			["light", "Light"],
		],
		() => style.backgroundDimTone ?? "dark",
		(v) => {
			style.backgroundDimTone = v === "light" ? "light" : undefined;
		}
	);

	choiceField(
		el,
		ctx,
		"backgroundBlend",
		"Blend Picture",
		BLEND_MODES,
		() => style.backgroundBlend,
		(v) => {
			style.backgroundBlend = v;
		}
	);
}

/** Placement of an image block's own picture, as opposed to a background image. */
function renderPictureFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "The Image Itself");

	partsField(
		el,
		ctx,
		"imageSize",
		"Picture Size",
		["width", "height"],
		() => [style.imageWidth ?? "", style.imageHeight ?? ""],
		([width, height]) => {
			style.imageWidth = width.trim() || undefined;
			style.imageHeight = height.trim() || undefined;
		},
		"Leave both empty and the picture keeps its own proportions, up to the block's width.",
		{
			read: () =>
				[style.imageWidth, style.imageHeight].some(Boolean)
					? `${style.imageWidth ?? "auto"} ${style.imageHeight ?? "auto"}`
					: undefined,
			write: (v) => {
				const [width, height] = v.split(/\s+/);
				style.imageWidth = width === "auto" ? undefined : width;
				style.imageHeight = !height || height === "auto" ? undefined : height;
			},
		},
		"auto"
	);

	choiceField(
		el,
		ctx,
		"imageFit",
		"Picture Fit",
		[
			["", "Default — whole picture, may distort if both sizes are set"],
			["cover", "Cover — fill the space, cropping the overflow"],
			["contain", "Contain — fit entirely inside, leaving gaps"],
			["scale-down", "Scale down — like contain, but never enlarge"],
			["none", "None — original size, cropped to fit"],
		],
		() => style.imageFit,
		(v) => {
			style.imageFit = v;
		}
	);

	if (ctx.advanced)
		choiceField(
		el,
		ctx,
		"imagePosition",
		"Picture Position",
		[
			["", "Center (default)"],
			["top", "Top"],
			["bottom", "Bottom"],
			["left", "Left"],
			["right", "Right"],
			["top left", "Top left"],
			["top right", "Top right"],
			["bottom left", "Bottom left"],
			["bottom right", "Bottom right"],
		],
		() => style.imagePosition,
		(v) => {
			style.imagePosition = v;
		}
	);

	choiceField(
		el,
		ctx,
		"imageAlign",
		"Picture Alignment",
		[
			["left", "Left"],
			["center", "Center"],
			["right", "Right"],
		],
		() => style.imageAlign ?? "left",
		(v) => {
			style.imageAlign = v === "left" ? undefined : (v as BlockStyle["imageAlign"]);
		}
	);

	choiceField(
		el,
		ctx,
		"imageAspect",
		"Crop to a Shape",
		[
			["", "Its own shape (default)"],
			["1 / 1", "Square"],
			["4 / 3", "4 : 3"],
			["3 / 2", "3 : 2"],
			["16 / 9", "16 : 9 — wide"],
			["3 / 4", "3 : 4 — portrait"],
			["2 / 3", "2 : 3 — portrait"],
		],
		() => style.imageAspect,
		(v) => {
			style.imageAspect = v;
		}
	);
	styleTextField(el, ctx, style, "Picture Corners", "imageRadius", "0");
	styleTextField(el, ctx, style, "Picture Border", "imageBorderWidth", "none");
	colorField(
		el,
		ctx,
		"imageBorderColor",
		"Picture Border Color",
		"var(--background-modifier-border)",
		() => style.imageBorderColor,
		(v) => {
			style.imageBorderColor = v;
		}
	);
	styleTextField(el, ctx, style, "Picture Shadow", "imageShadow", "none", undefined, false);

	// Only an SVG can be recolored. A picture from a property is unknown until a note
	// renders it, so it is left available; the renderer ignores it on anything else.
	const source = block.content?.source ?? "literal";
	const value = block.content?.value ?? "";
	const notSvg = source === "literal" && value.trim() !== "" && !isSvgSource(value);
	colorField(
		el,
		ctx,
		"imageRecolor",
		"Recolor",
		"var(--text-normal)",
		() => style.imageRecolor,
		(v) => {
			style.imageRecolor = v;
		},
		notSvg ? "Only an SVG can be recolored." : undefined,
		notSvg && style.imageRecolor === undefined
	);
}

function splitTracks(value: string): string[] | undefined {
	// Commas inside minmax(180px, 1fr) must not split the track.
	const tracks: string[] = [];
	let depth = 0;
	let current = "";
	for (const char of value) {
		if (char === "(") depth++;
		if (char === ")") depth--;
		if (char === "," && depth === 0) {
			if (current.trim()) tracks.push(current.trim());
			current = "";
			continue;
		}
		current += char;
	}
	if (current.trim()) tracks.push(current.trim());
	return tracks.length ? tracks : undefined;
}
