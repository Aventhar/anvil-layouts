import { Setting, setIcon, setTooltip } from "obsidian";
import { Block, BlockStyle } from "../../types";
import { ColorPickerModal, resolveColor } from "../../kit";
import { HelpKey, addHelpIcon } from "../help";
import { styleKeyApplies } from "../style-copy";
import { PresetIO, addPresetIcon } from "../preset-menu";
import { assumePixels } from "../shorthand";
import { FieldState, InspectorContext } from "./context";

// The field helpers every section is built from: a named setting with its help, preset and reset icons, in each of the shapes a value can take.

/**
 * A section heading, stamped with its name so the panel can be scrolled back to it
 * after a rebuild that changed what sits above.
 */
export function sectionHeading(el: HTMLElement, name: string): void {
	const setting = new Setting(el).setName(name).setHeading();
	setting.settingEl.dataset.alSection = name;
}

/** A setting with its help "?" already attached. Every inspector field uses this. */
export function field(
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
	setting.settingEl.dataset.alKey = key;
	// The description rides on the help icon rather than under the name: with sixty
	// fields in one panel, a line of gray text per field buries the names themselves.
	addHelpIcon(ctx.app, setting, key, desc, name);
	if (io) {
		addPresetIcon(
			{
				app: ctx.app,
				...ctx.presets,
				refresh: () => ctx.onChange({ tree: true, fields: true }),
				redraw: () => (ctx.redraw ? ctx.redraw() : ctx.onChange({ fields: true })),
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
export function addResetIcon(
	ctx: InspectorContext,
	setting: Setting,
	name: string,
	state?: FieldState
): void {
	const reset = setting.nameEl.createSpan({
		cls: "al-reset",
		attr: { role: "button", tabindex: "0" },
	});
	setIcon(reset, "rotate-ccw");

	// Re-read rather than captured: typing into a field deliberately does not rebuild
	// the panel — that would destroy the box being typed in — so the marker has to be
	// able to catch up on its own.
	const sync = (): void => {
		const active = state?.isSet() === true;
		setting.nameEl.toggleClass("al-modified", active);
		reset.toggleClass("al-reset-inert", !active);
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
export const FIELD_SYNC = new WeakMap<Setting, () => void>();

export function syncField(setting: Setting): void {
	FIELD_SYNC.get(setting)?.();
}

/**
 * A color field: a free text box, plus a swatch that opens the picker.
 *
 * The text box stays authoritative. Anything CSS accepts can be typed and is stored
 * verbatim — var(--text-muted) is usually the better answer than a fixed color, and
 * the picker must not stand in the way of writing one.
 */
export function colorField(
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

	if (disabled) setting.settingEl.addClass("al-field-disabled");

	setting.addText((t) => {
		t
			.setPlaceholder(inheritedHint(ctx, key) ?? placeholder)
			.setValue(read() ?? "")
			.onChange((v) => {
				write(v.trim() || undefined);
				paint();
				syncField(setting);
				ctx.onChange();
			});
		if (disabled) t.setDisabled(true);
	});

	// The suite's swatch (anvil-kit's .anvil-swatch), kept in step with the text box.
	const swatch = setting.controlEl.createEl("button", {
		cls: "anvil-swatch",
		attr: { "aria-label": `Pick ${name}` },
	});
	swatch.disabled = disabled;
	const fill = swatch.createDiv({ cls: "anvil-swatch-fill" });

	// Painted by the browser, so var() and named colors preview correctly. An
	// unusable value simply leaves the checkerboard showing.
	function paint(): void {
		fill.setCssProps({ background: read() ?? "transparent" });
		swatch.toggleClass("is-unset", read() === undefined);
	}

	const open = (evt: Event): void => {
		evt.preventDefault();
		if (disabled) return;
		const current = resolveColor(read() ?? "", swatch) ?? { r: 0, g: 0, b: 0, a: 1 };
		new ColorPickerModal(
			ctx.app,
			name,
			current,
			(value) => {
				write(value);
				ctx.onChange({ fields: true });
			},
			{ palette: ctx.palette, paletteHome: "Settings → Anvil-Layouts → Colors" }
		).open();
	};

	swatch.addEventListener("click", open);

	paint();
}

/** A plain dropdown over a fixed set of CSS keywords. */
export function choiceField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	options: Array<[string, string]>,
	read: () => string | undefined,
	write: (value: string | undefined) => void,
	desc?: string,
	/**
	 * The option an unset value behaves as, shown when nothing is set. Kept apart from
	 * `read` so a field left at its default doesn't count as changed, and Reset works.
	 */
	shownWhenUnset?: string
): void {
	// No presets: the options ARE the list, so a saved one would only repeat it.
	const setting = field(el, ctx, key, name, desc, {
		isSet: () => read() !== undefined,
		clear: () => write(undefined),
	});

	setting.addDropdown((dd) => {
		// Empty means "not set here" — and with a saved style, that means the style's.
		const inherited = inheritedHint(ctx, key);
		const fromStyle = inherited !== undefined
			? options.find(([value]) => value === inherited)?.[1] ?? inherited
			: undefined;
		for (const [value, label] of options) {
			dd.addOption(value, value === "" && fromStyle ? `From style: ${fromStyle}` : label);
		}
		dd.setValue(read() ?? shownWhenUnset ?? "").onChange((v) => {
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
export function valueField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	placeholder: string,
	read: () => string | undefined,
	write: (value: string | undefined) => void,
	opts: {
		desc?: string;
		redraw?: { tree?: boolean };
		assumePx?: boolean;
		/** Adds type-ahead to the text box. */
		suggest?: (input: HTMLInputElement) => void;
	} = {}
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
			.setPlaceholder(inheritedHint(ctx, key) ?? placeholder)
			.setValue(read() ?? "")
			.onChange((v) => {
				write(normalize(v) || undefined);
				syncField(setting);
				ctx.onChange(opts.redraw);
			});
		opts.suggest?.(t.inputEl);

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
export function partsField(
	el: HTMLElement,
	ctx: InspectorContext,
	key: HelpKey,
	name: string,
	captions: string[],
	read: () => string[],
	write: (values: string[]) => void,
	desc?: string,
	io?: PresetIO,
	/** Shown grayed in an empty box: what that side falls back to when left blank. */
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
	setting.controlEl.addClass("al-parts");

	const values = read();
	const inputs: HTMLInputElement[] = [];

	captions.forEach((caption, i) => {
		const cell = setting.controlEl.createDiv({ cls: "al-parts-cell" });
		const input = cell.createEl("input", {
			cls: "al-parts-input",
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
		cell.createSpan({ cls: "al-parts-caption", text: caption });
	});
}

/**
 * Whether to draw a style field on this block: when it does something here, or when
 * it holds a value anyway — from before, or from a change of block type — so it can
 * still be seen and cleared.
 */
export function shows(block: Block, style: BlockStyle, key: keyof BlockStyle): boolean {
	return styleKeyApplies(key, block.type) || style[key] !== undefined;
}

/**
 * A slider over a number, for settings whose value is felt rather than typed —
 * opacity, filters. `neutral` is the value that changes nothing: it is stored as
 * unset, so returning the slider there clears the field and its modified marker.
 */
export function sliderField(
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
			.onChange((v) => {
				write(v === limits.neutral ? undefined : v);
				syncField(setting);
				// Preview only — rebuilding the panel mid-drag would drop the slider.
				ctx.onChange();
			})
	);
}

/** A dropdown over small whole numbers, stored as a number. Empty is unset. */
export function countField(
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

export const BLEND_MODES: Array<[string, string]> = [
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
export function styleTextField(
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

/**
 * The selected block's saved style's value for a field, as text, when the field is a
 * plain style setting the style sets. Fields edited in parts of a shorthand — the
 * border's thickness, style and color — have no single value to show, and get none.
 */
export function inheritedHint(ctx: InspectorContext, key: string): string | undefined {
	const value = (ctx.inherited as Record<string, unknown> | undefined)?.[key];
	if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
		return String(value);
	}
	return undefined;
}
