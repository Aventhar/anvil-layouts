/**
 * Color picking with an alpha channel.
 *
 * Obsidian's own color component wraps <input type="color">, which cannot express
 * transparency at all, so this builds the missing half: a native picker for the hue
 * and a separate alpha slider, combined into an 8-digit hex.
 *
 * Hex is what the picker writes, but never what a field requires — every color field
 * stays a free text box, so var(--text-muted), rgb(), hsl() and named colors all
 * remain typeable and are left exactly as written.
 */

import { App, Modal, Setting } from "obsidian";
import { PaletteColor, paletteReference } from "../palette";

export interface Rgba {
	r: number;
	g: number;
	b: number;
	/** 0–1. */
	a: number;
}

const HEX = /^#([0-9a-f]{3,8})$/i;
const RGB_FUNC = /^rgba?\(([^)]+)\)$/i;

function clampByte(n: number): number {
	return Math.min(255, Math.max(0, Math.round(n)));
}

function pair(hex: string): number {
	return parseInt(hex, 16);
}

/** Parses the hex and rgb() forms. Returns null for var(), hsl(), names, or nonsense. */
export function parseColor(value: string | undefined): Rgba | null {
	const text = (value ?? "").trim();
	if (!text) return null;

	const hex = HEX.exec(text);
	if (hex) {
		const digits = hex[1];
		// #RGB and #RGBA use one digit per channel, doubled: f0a -> ff00aa.
		if (digits.length === 3 || digits.length === 4) {
			const [r, g, b, a] = digits.split("");
			return {
				r: pair(r + r),
				g: pair(g + g),
				b: pair(b + b),
				a: a === undefined ? 1 : pair(a + a) / 255,
			};
		}
		if (digits.length === 6 || digits.length === 8) {
			return {
				r: pair(digits.slice(0, 2)),
				g: pair(digits.slice(2, 4)),
				b: pair(digits.slice(4, 6)),
				a: digits.length === 8 ? pair(digits.slice(6, 8)) / 255 : 1,
			};
		}
		return null;
	}

	const rgb = RGB_FUNC.exec(text);
	if (rgb) {
		// Both the legacy comma form and the modern space form, with an optional
		// slash-separated alpha.
		const parts = rgb[1].replace(/\//g, " ").split(/[\s,]+/).filter(Boolean);
		if (parts.length < 3) return null;

		const channel = (raw: string): number =>
			raw.endsWith("%") ? clampByte((parseFloat(raw) / 100) * 255) : clampByte(parseFloat(raw));

		const alphaRaw = parts[3];
		const a =
			alphaRaw === undefined
				? 1
				: alphaRaw.endsWith("%")
				? parseFloat(alphaRaw) / 100
				: parseFloat(alphaRaw);

		if ([parts[0], parts[1], parts[2]].some((p) => Number.isNaN(parseFloat(p)))) return null;

		return {
			r: channel(parts[0]),
			g: channel(parts[1]),
			b: channel(parts[2]),
			a: Number.isNaN(a) ? 1 : Math.min(1, Math.max(0, a)),
		};
	}

	return null;
}

function hexPair(n: number): string {
	return clampByte(n).toString(16).padStart(2, "0");
}

/**
 * Hex, with the alpha byte only when it says something. A fully opaque color writes
 * #RRGGBB, because #RRGGBBFF is the same color spelled less familiarly.
 */
export function formatHex(color: Rgba): string {
	const base = `#${hexPair(color.r)}${hexPair(color.g)}${hexPair(color.b)}`;
	if (color.a >= 1) return base;
	return `${base}${hexPair(Math.round(color.a * 255))}`;
}

/** The 6-digit form <input type="color"> requires — it has no opinion on alpha. */
export function toInputHex(color: Rgba): string {
	return `#${hexPair(color.r)}${hexPair(color.g)}${hexPair(color.b)}`;
}

/**
 * Resolves anything the browser understands — var(--text-muted), rebeccapurple,
 * hsl() — by asking it. The probe has to be in the document for a custom property
 * to have a value at all, so it is attached to the element the color belongs near.
 */
export function resolveColor(value: string, context: HTMLElement): Rgba | null {
	const direct = parseColor(value);
	if (direct) return direct;

	const probe = context.createDiv();
	probe.style.display = "none";
	probe.style.color = value;
	// Resolved through the probe's own window: in a popout the element belongs to a
	// different document, and the global getComputedStyle is the wrong one to ask.
	const computed = context.win.getComputedStyle(probe).color;
	probe.detach();

	return parseColor(computed);
}

/**
 * Obsidian's own palette, in the terms a layout author thinks in rather than by
 * variable name. These are the values that keep a layout readable in both light and
 * dark mode, so they lead the picker.
 */
const THEME_COLORS: Array<[string, string]> = [
	["var(--text-normal)", "Normal text"],
	["var(--text-muted)", "Muted text"],
	["var(--text-faint)", "Faint text"],
	["var(--text-accent)", "Accent"],
	["var(--text-error)", "Error red"],
	["var(--background-primary)", "Page background"],
	["var(--background-secondary)", "Panel background"],
	["var(--background-modifier-border)", "Border"],
	["transparent", "Transparent"],
];

/** Compact picker: native hue selection plus the alpha the native control lacks. */
export class ColorPickerModal extends Modal {
	private color: Rgba;

	constructor(
		app: App,
		private title: string,
		initial: Rgba,
		private onPick: (value: string) => void,
		/** The vault's named colours, offered first. */
		private palette: PaletteColor[] = []
	) {
		super(app);
		this.color = { ...initial };
	}

	onOpen(): void {
		this.titleEl.setText(this.title);
		this.contentEl.addClass("lf-color-modal");

		// Your own named colours come first: picking one links the setting to it, so
		// changing the colour in settings changes this too.
		const yours = new Setting(this.contentEl).setName("Your colors");
		if (this.palette.length === 0) {
			yours.setDesc("Name colors under Settings → Forge-Layouts → Colors to reuse them everywhere.");
		} else {
			yours.setDesc("Linked: change one in settings and this follows.");
			const row = yours.controlEl.createDiv({ cls: "lf-palette-swatches" });
			for (const color of this.palette) {
				const swatch = row.createEl("button", {
					cls: "lf-palette-swatch",
					attr: { "aria-label": color.name, title: color.name },
				});
				swatch.createDiv({ cls: "lf-palette-swatch-fill" }).style.background = color.value;
				swatch.addEventListener("click", () => {
					this.onPick(paletteReference(color));
					this.close();
				});
			}
		}

		// Offered first, and deliberately above the mixer: a theme color is almost
		// always the better answer, because it follows the reader's light or dark mode
		// where a fixed color can only ever be right in one of them.
		new Setting(this.contentEl)
			.setName("Theme color")
			.setDesc("Follows the reader's theme. Picks immediately.")
			.addDropdown((dd) => {
				dd.addOption("", "Choose…");
				for (const [value, label] of THEME_COLORS) dd.addOption(value, label);
				dd.setValue("").onChange((v) => {
					if (!v) return;
					this.onPick(v);
					this.close();
				});
			});

		const preview = this.contentEl.createDiv({ cls: "lf-color-preview" });
		const swatch = preview.createDiv({ cls: "lf-color-preview-fill" });
		const readout = this.contentEl.createDiv({ cls: "lf-color-readout" });

		const refresh = (): void => {
			swatch.style.background = formatHex(this.color);
			readout.setText(formatHex(this.color));
		};

		new Setting(this.contentEl).setName("Color").addColorPicker((picker) =>
			picker.setValue(toInputHex(this.color)).onChange((hex) => {
				const next = parseColor(hex);
				if (!next) return;
				// The native control knows nothing about alpha, so keep ours.
				this.color = { ...next, a: this.color.a };
				refresh();
			})
		);

		new Setting(this.contentEl)
			.setName("Opacity")
			.setDesc("100 is fully opaque. Below that, whatever sits behind shows through.")
			.addSlider((slider) =>
				slider
					.setLimits(0, 100, 1)
					.setValue(Math.round(this.color.a * 100))
					.setDynamicTooltip()
					.onChange((v) => {
						this.color.a = v / 100;
						refresh();
					})
			);

		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) =>
				b
					.setButtonText("Use this color")
					.setCta()
					.onClick(() => {
						this.onPick(formatHex(this.color));
						this.close();
					})
			);

		refresh();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
