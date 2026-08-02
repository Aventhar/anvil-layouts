import { App, Notice, Setting, setIcon, setTooltip } from "obsidian";
import { CustomPreset } from "../presets";
import { Block, BlockStyle, ContentSource, LayoutTemplate } from "../types";
import { ColorPickerModal, resolveColor } from "./color";
import { HelpKey, addHelpIcon } from "./help";
import { ImagePickerModal } from "./image-picker";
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
import { finalizeBlockId, findParent, slugifyBlockId, uniqueBlockId } from "./tree";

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
	/** Saved presets, and the means to change them. */
	presets: {
		all: () => CustomPreset[];
		save: (preset: CustomPreset) => void;
		remove: (field: string, label: string) => void;
	};
}

const BLOCK_TYPES: Record<string, string> = {
	container: "Container (holds other blocks)",
	markdown: "Markdown",
	heading: "Heading",
	image: "Image",
	templateRef: "Nested layout",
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
	if (state?.isSet()) markModified(ctx, setting, name, state);
	return setting;
}

/**
 * Flags a field that differs from its default, and offers to put it back.
 *
 * With forty fields on a block, "what have I actually changed here?" is otherwise
 * unanswerable without comparing against a fresh block by eye.
 */
function markModified(
	ctx: InspectorContext,
	setting: Setting,
	name: string,
	state: FieldState
): void {
	setting.nameEl.addClass("lf-modified");

	const reset = setting.nameEl.createSpan({
		cls: "lf-reset",
		attr: { role: "button", tabindex: "0", "aria-label": `Reset ${name}` },
	});
	setIcon(reset, "rotate-ccw");
	setTooltip(reset, `Reset ${name} to its default`, { delay: 250 });

	const clear = (evt: Event): void => {
		evt.preventDefault();
		evt.stopPropagation();
		state.clear();
		ctx.onChange({ tree: true, fields: true });
	};

	reset.addEventListener("click", clear);
	reset.addEventListener("keydown", (evt) => {
		if (evt.key === "Enter" || evt.key === " ") clear(evt);
	});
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
	desc?: string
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

	setting.addText((t) =>
		t
			.setPlaceholder(placeholder)
			.setValue(read() ?? "")
			.onChange((v) => {
				write(v.trim() || undefined);
				paint();
				ctx.onChange();
			})
	);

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
	field(el, ctx, key, name, desc, {
		isSet: () => read() !== undefined,
		clear: () => write(undefined),
	}).addDropdown((dd) => {
		for (const [value, label] of options) dd.addOption(value, label);
		dd.setValue(read() ?? "").onChange((v) => {
			write(v || undefined);
			ctx.onChange();
		});
	});
}

/**
 * A free text field with a preset shortcut beside it, for properties that have a few
 * obvious answers but an open set of valid ones. The text box stays authoritative —
 * choosing a preset just types into it — so nothing becomes unreachable.
 */
function presetField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	placeholder: string,
	presets: Array<[string, string]>,
	read: () => string | undefined,
	write: (value: string | undefined) => void,
	desc?: string,
	redraw?: { tree?: boolean }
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

	setting.addText((t) =>
		t
			.setPlaceholder(placeholder)
			.setValue(read() ?? "")
			.onChange((v) => {
				write(v.trim() || undefined);
				ctx.onChange(redraw);
			})
	);

	setting.addDropdown((dd) => {
		dd.addOption("", "Presets…");
		for (const [value, label] of presets) dd.addOption(value, label);
		dd.setValue("").onChange((v) => {
			if (!v) return;
			write(v);
			// Rebuilds so the text box shows what was chosen, and resets this dropdown
			// back to its "Presets…" label rather than leaving a stale selection.
			ctx.onChange({ ...redraw, fields: true });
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
	io?: PresetIO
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
			attr: { type: "text", "aria-label": `${name} ${caption}`, placeholder: "—" },
		});
		input.value = values[i] ?? "";
		// Per keystroke, like every other text field here — never a re-render, or the
		// box being typed into would be destroyed mid-word.
		input.addEventListener("input", () => {
			write(inputs.map((box) => assumePixels(box.value)));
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

	new Setting(el).setName("Block").setHeading();

	if (block.id !== ctx.root.id) renderNameSetting(el, block, ctx);

	field(el, ctx, "type", "Type", "Changing to or from a container rebuilds this block.")
		.addDropdown((dd) => {
			for (const [value, label] of Object.entries(BLOCK_TYPES)) dd.addOption(value, label);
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
		field(el, ctx, "headingLevel", "Heading level").addDropdown((dd) => {
			for (let i = 1; i <= 6; i++) dd.addOption(String(i), `H${i}`);
			dd.setValue(String(block.level ?? 2)).onChange((v) => {
				block.level = Number(v);
				ctx.onChange({ tree: true });
			});
		});
	}

	if (block.type === "container") renderLayoutSection(el, block, ctx);
	else if (block.type === "templateRef") renderTemplateRefSection(el, block, ctx);
	else if (block.type === "image") renderImageContentSection(el, block, ctx);
	else if (block.type !== "divider") renderContentSection(el, block, ctx);

	renderPlacementSection(el, block, ctx);
	renderStyleSection(el, block, ctx);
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

function renderLayoutSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const layout = (block.layout = block.layout ?? { mode: "grid" });

	new Setting(el).setName("Grid").setHeading();

	presetField(
		el,
		ctx,
		"columns",
		"Columns",
		"2fr, 240px",
		[
			["1fr", "One column"],
			["1fr, 1fr", "Two equal columns"],
			["2fr, 1fr", "Wide, then narrow"],
			["minmax(0, 2fr), minmax(200px, 1fr)", "Main + sidebar"],
			["minmax(200px, 1fr), minmax(0, 2fr)", "Sidebar + main"],
			["1fr, 1fr, 1fr", "Three equal columns"],
		],
		() => (layout.columns ?? []).join(", ") || undefined,
		(v) => {
			layout.columns = splitTracks(v ?? "");
		},
		undefined,
		{ tree: true }
	);


	field(el, ctx, "rows", "Rows", "Usually leave empty so rows size to their content.").addText(
		(t) =>
			t
				.setPlaceholder("auto, 300px")
				.setValue((layout.rows ?? []).join(", "))
				.onChange((v) => {
					layout.rows = splitTracks(v);
					ctx.onChange();
				})
		);

	partsField(
		el,
		ctx,
		"gap",
		"Gap",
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
		}
	);

	field(
		el,
		ctx,
		"align",
		"Vertical alignment",
		"How blocks sit inside their row when the row is taller than they are."
	).addDropdown((dd) => {
			dd.addOption("", "Stretch (default)");
			dd.addOption("start", "Top");
			dd.addOption("center", "Middle");
			dd.addOption("end", "Bottom");
			dd.setValue(layout.align ?? "").onChange((v) => {
				layout.align = v || undefined;
				ctx.onChange();
			});
		});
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
		"Layout to nest",
		"This layout is excluded from the list — a layout cannot contain itself."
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

	new Setting(el).setName("Image").setHeading();

	field(
		el,
		ctx,
		"source",
		"Comes from",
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
		field(
			el,
			ctx,
			"imageProperty",
			"Property name",
			"A frontmatter key holding a path or a wikilink, e.g. cover."
		).addText((t) =>
			t
				.setPlaceholder("cover")
				.setValue(content.property ?? "")
				.onChange((v) => {
					content.property = v || undefined;
					ctx.onChange({ tree: true });
				})
		);
	}

	field(
		el,
		ctx,
		"imageFile",
		content.source === "property" ? "Fallback image" : "Image",
		content.source === "property"
			? "Used when the property is missing. Leave empty for none."
			: "A vault image, or an external https:// URL."
	)
		.addText((t) =>
			t
				.setPlaceholder("Attachments/cover.jpg")
				.setValue(content.value ?? "")
				.onChange((v) => {
					content.value = v.trim() || undefined;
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

	field(
		el,
		ctx,
		"alt",
		"Alt text",
		"Describes the picture for screen readers, and shows if the file is missing."
	).addText((t) =>
		t
			.setValue(content.alt ?? "")
			.onChange((v) => {
				content.alt = v || undefined;
				ctx.onChange();
			})
	);

	field(
		el,
		ctx,
		"label",
		"Label",
		"Optional markdown shown above the picture — a caption or field name."
	).addText((t) =>
		t
			.setPlaceholder("**Cover**")
			.setValue(content.label ?? "")
			.onChange((v) => {
				content.label = v.trim() || undefined;
				ctx.onChange();
			})
	);

	field(
		el,
		ctx,
		"placeholder",
		"Placeholder",
		"Grayed hint shown while no image is set."
	).addText((t) =>
		t
			.setValue(content.placeholder ?? "")
			.onChange((v) => {
				content.placeholder = v || undefined;
				ctx.onChange();
			})
	);
}

function renderContentSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const content = (block.content = block.content ?? { source: "literal" });

	new Setting(el).setName("Content").setHeading();

	field(
		el,
		ctx,
		"source",
		"Comes from",
		"Free text is always available. Binding to a property is optional."
	).addDropdown((dd) => {
			for (const [value, label] of Object.entries(CONTENT_SOURCES)) dd.addOption(value, label);
			dd.setValue(content.source === "template" ? "literal" : content.source).onChange(
				(v) => {
					content.source = v as ContentSource;
					ctx.onChange({ tree: true, fields: true });
				}
			);
		});

	field(
		el,
		ctx,
		"label",
		"Label",
		"Optional prefix before the content, written as markdown — Name is plain, " +
			"**Name** is bold, ***Name*** bold italic. Hidden when the block resolves " +
			"to nothing."
	).addText((t) =>
			t
				.setPlaceholder("**Name**")
				.setValue(content.label ?? "")
				.onChange((v) => {
					content.label = v.trim() || undefined;
					ctx.onChange();
				})
		);

	if (content.source === "property") {
		field(
			el,
			ctx,
			"property",
			"Property name",
			"The frontmatter key, e.g. title or ingredients. Lists render as lists."
		).addText((t) =>
				t
					.setPlaceholder("title")
					.setValue(content.property ?? "")
					.onChange((v) => {
						content.property = v || undefined;
						ctx.onChange({ tree: true });
					})
			);
	}

	if (content.source === "section") {
		field(
			el,
			ctx,
			"section",
			"Heading",
			"Pulls everything under this heading from the note body. Other plugins' code " +
				"blocks work here."
		).addText((t) =>
				t
					.setPlaceholder("Method")
					.setValue(content.heading ?? "")
					.onChange((v) => {
						content.heading = v || undefined;
						ctx.onChange({ tree: true });
					})
			);
	}

	if (content.source === "embed") {
		field(el, ctx, "embed", "Note or block to embed").addText((t) =>
				t
					.setPlaceholder("Some Note#Heading")
					.setValue(content.target ?? "")
					.onChange((v) => {
						content.target = v || undefined;
						ctx.onChange({ tree: true });
					})
			);
	}

	if (content.source !== "literal") {
		field(
			el,
			ctx,
			"fallback",
			"If empty, fall back to",
			"Keeps notes with incomplete data looking intentional rather than broken."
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
			field(el, ctx, "fallbackText", "Fallback text").addText((t) =>
				t.setValue(content.fallback ?? "").onChange((v) => {
					content.fallback = v;
					ctx.onChange();
				})
			);
		}
	}

	field(
		el,
		ctx,
		"defaultText",
		"Default text",
		"Shown until the note supplies its own. Leave empty for none."
	).addTextArea((t) => {
			t.inputEl.rows = 4;
			t.setValue(content.value ?? "").onChange((v) => {
				content.value = v || undefined;
				ctx.onChange();
			});
		});

	field(
		el,
		ctx,
		"placeholder",
		"Placeholder",
		"Grayed hint shown in an empty block while authoring."
	).addText((t) =>
			t.setValue(content.placeholder ?? "").onChange((v) => {
				content.placeholder = v || undefined;
				ctx.onChange();
			})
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
	new Setting(el).setName("Placement").setHeading();

	const placement = (block.placement = block.placement ?? {});
	const parent = findParent(ctx.root, block.id);
	const columnCount = Math.max(parent?.layout?.columns?.length ?? 1, 1);
	const current = parsePlacement(placement.col);

	const CUSTOM = "__custom";

	field(el, ctx, "placementCol", "Column").addDropdown((dd) => {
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

	field(el, ctx, "placementRow", "Row").addText((t) =>
		t
			.setPlaceholder("Automatic")
			.setValue(placement.row ?? "")
			.onChange((v) => {
				placement.row = v || undefined;
				ctx.onChange();
			})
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

	renderTextFields(el, style, ctx);
	renderBoxFields(el, style, ctx);
	renderBorderFields(el, style, ctx);
	renderBackgroundFields(el, style, ctx);
	if (block.type === "image") renderPictureFields(el, style, ctx);
}

/** A text box over one CSS property. The help key doubles as the style key. */
function styleTextField(
	el: HTMLElement,
	ctx: InspectorContext,
	style: BlockStyle,
	name: string,
	key: keyof BlockStyle & HelpKey,
	placeholder: string,
	desc?: string
): void {
	field(
		el,
		ctx,
		key,
		name,
		desc,
		{
			isSet: () => style[key] !== undefined,
			clear: () => {
				delete style[key];
			},
		},
		{
			read: () => style[key] as string | undefined,
			write: (v) => {
				(style as Record<string, unknown>)[key] = v;
			},
		}
	).addText((t) => {
		t
			.setPlaceholder(placeholder)
			.setValue((style[key] as string) ?? "")
			.onChange((v) => {
				(style as Record<string, unknown>)[key] = assumePixels(v) || undefined;
				ctx.onChange();
			});
		t.inputEl.addEventListener("blur", () => {
			t.inputEl.value = assumePixels(t.inputEl.value);
		});
	});
}

/** How the block's words look. */
function renderTextFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	new Setting(el).setName("Text").setHeading();

	colorField(
		el,
		ctx,
		"color",
		"Text color",
		"var(--text-muted)",
		() => style.color,
		(v) => {
			style.color = v;
		}
	);

	colorField(
		el,
		ctx,
		"labelColor",
		"Label color",
		"var(--text-faint)",
		() => style.labelColor,
		(v) => {
			style.labelColor = v;
		},
		"Colors the block's label only. Leave empty to match the text."
	);

	styleTextField(el, ctx, style, "Font size", "fontSize", "0.9em");

	presetField(
		el,
		ctx,
		"fontFamily",
		"Font family",
		"var(--font-text)",
		[
			["var(--font-text)", "Reading font"],
			["var(--font-monospace)", "Monospace"],
			["var(--font-interface)", "Interface font"],
		],
		() => style.fontFamily,
		(v) => {
			style.fontFamily = v;
		}
	);

	choiceField(
		el,
		ctx,
		"textAlign",
		"Text align",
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

	field(
		el,
		ctx,
		"textColumns",
		"Text columns",
		"Flows text into newspaper-style columns inside this single block."
	).addDropdown((dd) => {
		const counts: Array<[string, string]> = [
			["", "One"],
			["2", "Two"],
			["3", "Three"],
			["4", "Four"],
		];
		for (const [value, label] of counts) dd.addOption(value, label);
		dd.setValue(style.textColumns ? String(style.textColumns) : "").onChange((v) => {
			style.textColumns = v ? Number(v) : undefined;
			ctx.onChange();
		});
	});
}

/** The block's own size and inner spacing, and what happens when content exceeds it. */
function renderBoxFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	new Setting(el).setName("Spacing & size").setHeading();

	partsField(
		el,
		ctx,
		"padding",
		"Padding",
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

	styleTextField(el, ctx, style, "Min height", "minHeight", "auto");
	styleTextField(
		el,
		ctx,
		style,
		"Max height",
		"maxHeight",
		"420px",
		"Setting this without an overflow rule below would clip content, so overflow defaults to Scroll."
	);

	// Sits with Max height because it only matters once a height is capped.
	field(el, ctx, "overflow", "Overflow").addDropdown((dd) => {
		dd.addOption("", "Automatic");
		dd.addOption("visible", "Show anyway");
		dd.addOption("hidden", "Clip");
		dd.addOption("auto", "Scroll");
		dd.setValue(style.overflow ?? "").onChange((v) => {
			style.overflow = (v || undefined) as BlockStyle["overflow"];
			ctx.onChange();
		});
	});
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
	new Setting(el).setName("Border").setHeading();

	const parts = parseBorder(style.border);
	const apply = (): void => {
		style.border = serializeBorder(parts);
		ctx.onChange();
	};

	field(
		el,
		ctx,
		"borderWidth",
		"Border width",
		undefined,
		undefined,
		{
			read: () => parts.width || undefined,
			write: (v) => {
				parts.width = v;
				style.border = serializeBorder(parts);
			},
		}
	).addText((t) => {
		t
			.setPlaceholder("1px")
			.setValue(parts.width)
			.onChange((v) => {
				parts.width = assumePixels(v);
				apply();
			});
		t.inputEl.addEventListener("blur", () => {
			t.inputEl.value = assumePixels(t.inputEl.value);
		});
	});

	field(el, ctx, "borderStyle", "Border style").addDropdown((dd) => {
		const styles: Array<[string, string]> = [
			["", "None"],
			["solid", "Solid"],
			["dashed", "Dashed"],
			["dotted", "Dotted"],
			["double", "Double"],
		];
		for (const [value, label] of styles) dd.addOption(value, label);
		dd.setValue(parts.style === "none" ? "" : parts.style).onChange((v) => {
			parts.style = v;
			apply();
		});
	});

	colorField(
		el,
		ctx,
		"borderColor",
		"Border color",
		"var(--background-modifier-border)",
		() => parts.color || undefined,
		(v) => {
			// Serializes directly rather than through apply(), which would fire a second
			// preview render on top of the one colorField already triggers.
			parts.color = v ?? "";
			style.border = serializeBorder(parts);
		}
	);

	partsField(
		el,
		ctx,
		"borderRadius",
		"Corner radius",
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
}

/** What sits behind the content: a flat color, an image, and the wash over it. */
function renderBackgroundFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	new Setting(el).setName("Background").setHeading();

	colorField(
		el,
		ctx,
		"background",
		"Background color",
		"var(--background-secondary)",
		() => style.background,
		(v) => {
			style.background = v;
		},
		"Obsidian CSS variables keep this theme-aware in both light and dark."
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
	field(
		el,
		ctx,
		"backgroundImage",
		"Background image",
		"A vault image, or an external https:// URL."
	)
		.addText((t) =>
			t
				.setPlaceholder("Attachments/paper.jpg")
				.setValue(style.backgroundImage ?? "")
				.onChange((v) => {
					style.backgroundImage = v.trim() || undefined;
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
					ctx.onChange({ fields: true });
				})
		);

	if (!style.backgroundImage) return;

	field(el, ctx, "backgroundSize", "Image size").addDropdown((dd) => {
		const sizes: Array<[string, string]> = [
			["", "Original size"],
			["cover", "Cover — fill the block, cropping the overflow"],
			["contain", "Contain — fit entirely inside"],
			["100% 100%", "Stretch to fit exactly"],
		];
		for (const [value, label] of sizes) dd.addOption(value, label);
		dd.setValue(style.backgroundSize ?? "").onChange((v) => {
			style.backgroundSize = v || undefined;
			ctx.onChange();
		});
	});

	field(el, ctx, "backgroundPosition", "Image position").addDropdown((dd) => {
		const positions: Array<[string, string]> = [
			["", "Top left (default)"],
			["center", "Center"],
			["top", "Top"],
			["bottom", "Bottom"],
			["left", "Left"],
			["right", "Right"],
			["top right", "Top right"],
			["bottom left", "Bottom left"],
			["bottom right", "Bottom right"],
		];
		for (const [value, label] of positions) dd.addOption(value, label);
		dd.setValue(style.backgroundPosition ?? "").onChange((v) => {
			style.backgroundPosition = v || undefined;
			ctx.onChange();
		});
	});

	field(el, ctx, "backgroundDim", "Dim image").addSlider((slider) =>
		slider
			.setLimits(0, 100, 5)
			.setValue(style.backgroundDim ?? 0)
			.setDynamicTooltip()
			.onChange((v) => {
				style.backgroundDim = v || undefined;
				// Preview only — rebuilding the panel mid-drag would drop the slider.
				ctx.onChange();
			})
	);

	field(el, ctx, "backgroundDimTone", "Dim toward").addDropdown((dd) => {
		dd.addOption("dark", "Dark");
		dd.addOption("light", "Light");
		dd.setValue(style.backgroundDimTone ?? "dark").onChange((v) => {
			style.backgroundDimTone = v === "light" ? "light" : undefined;
			ctx.onChange();
		});
	});

	field(el, ctx, "backgroundRepeat", "Image repeat").addDropdown((dd) => {
		const repeats: Array<[string, string]> = [
			["no-repeat", "Show once"],
			["repeat", "Tile in both directions"],
			["repeat-x", "Tile across"],
			["repeat-y", "Tile down"],
		];
		for (const [value, label] of repeats) dd.addOption(value, label);
		// CSS defaults to repeat, which is almost never wanted for a photo — but an
		// unset value has to keep meaning what CSS means by it.
		dd.setValue(style.backgroundRepeat ?? "repeat").onChange((v) => {
			style.backgroundRepeat = v || undefined;
			ctx.onChange();
		});
	});
}

/** Placement of an image block's own picture, as opposed to a background image. */
function renderPictureFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	new Setting(el).setName("Picture").setHeading();

	partsField(
		el,
		ctx,
		"imageSize",
		"Picture size",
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
		}
	);

	field(el, ctx, "imageFit", "Picture fit").addDropdown((dd) => {
		const fits: Array<[string, string]> = [
			["", "Default — whole picture, may distort if both sizes are set"],
			["cover", "Cover — fill the space, cropping the overflow"],
			["contain", "Contain — fit entirely inside, leaving gaps"],
			["scale-down", "Scale down — like contain, but never enlarge"],
			["none", "None — original size, cropped to fit"],
		];
		for (const [value, label] of fits) dd.addOption(value, label);
		dd.setValue(style.imageFit ?? "").onChange((v) => {
			style.imageFit = v || undefined;
			ctx.onChange();
		});
	});

	field(el, ctx, "imagePosition", "Picture position").addDropdown((dd) => {
		const positions: Array<[string, string]> = [
			["", "Center (default)"],
			["top", "Top"],
			["bottom", "Bottom"],
			["left", "Left"],
			["right", "Right"],
			["top left", "Top left"],
			["top right", "Top right"],
			["bottom left", "Bottom left"],
			["bottom right", "Bottom right"],
		];
		for (const [value, label] of positions) dd.addOption(value, label);
		dd.setValue(style.imagePosition ?? "").onChange((v) => {
			style.imagePosition = v || undefined;
			ctx.onChange();
		});
	});

	field(el, ctx, "imageAlign", "Picture alignment").addDropdown((dd) => {
		const aligns: Array<[string, string]> = [
			["left", "Left"],
			["center", "Center"],
			["right", "Right"],
		];
		for (const [value, label] of aligns) dd.addOption(value, label);
		dd.setValue(style.imageAlign ?? "left").onChange((v) => {
			style.imageAlign = v === "left" ? undefined : (v as BlockStyle["imageAlign"]);
			ctx.onChange();
		});
	});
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
