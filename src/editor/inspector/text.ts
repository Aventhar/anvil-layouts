import { WEIGHT_NAMES, importedFamilyIn, matchFace, unknownFamiliesIn } from "../../font-names";
import { Block, BlockStyle } from "../../types";
import { InspectorContext } from "./context";
import { choiceField, colorField, countField, sectionHeading, shows, styleTextField } from "./fields";

// Text, Typography and Text effects: the block's letters.

/** Line length, letter shapes and how paragraphs run. */
export function renderTypographyFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	sectionHeading(el, "Typography");

	styleTextField(el, ctx, style, "Line height", "lineHeight", "inherit", undefined, false);
	styleTextField(el, ctx, style, "Letter spacing", "letterSpacing", "normal");

	choiceField(
		el,
		ctx,
		"textTransform",
		"Letter case",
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
		"Small caps",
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
			"Drop cap",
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

	styleTextField(el, ctx, style, "Paragraph spacing", "paragraphSpacing", "inherit");
	styleTextField(el, ctx, style, "First-line indent", "textIndent", "none");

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
		"Line wrapping",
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
		"Digit style",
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
			"Maximum lines",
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
export function renderTextEffectsFields(
	el: HTMLElement,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	styleTextField(el, ctx, style, "Text shadow", "textShadow", "none", undefined, false);
	styleTextField(el, ctx, style, "Text outline width", "textOutlineWidth", "none");
	colorField(
		el,
		ctx,
		"textOutlineColor",
		"Text outline color",
		"var(--background-primary)",
		() => style.textOutlineColor,
		(v) => {
			style.textOutlineColor = v;
		}
	);
}

/** How the block's words look. */
export function renderTextFields(
	el: HTMLElement,
	block: Block,
	style: BlockStyle,
	ctx: InspectorContext
): void {
	// On a divider the only text is the ornament, and only its letterforms are its own.
	sectionHeading(el, block.type === "divider" ? "Ornament text" : "Text");

	// Always shown, not only under All settings: a font imported into the vault is
	// chosen here, and someone who has just imported one should not have to hunt.
	styleTextField(el, ctx, style, "Text font", "fontFamily", "var(--font-text)", undefined, false);
	// A family this device doesn't seem to have is drawn in the layout's fallback: said
	// here, so a layout that looks different from where it was made says why.
	const missing = ctx.knownFamilies ? unknownFamiliesIn(style.fontFamily, ctx.knownFamilies()) : [];
	if (missing.length > 0) {
		el.createDiv({
			cls: "al-field-note al-warning",
			text:
				`Not installed here: ${missing.join(", ")}. Shown in the layout's default font until ` +
				"it is: install it with Anvil-Tools' Import fonts tool. (A font on this computer that " +
				"Obsidian hasn't loaded yet is listed too.)",
		});
	}

	if (shows(block, style, "color"))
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

	if (shows(block, style, "linkColor"))
	colorField(
		el,
		ctx,
		"linkColor",
		"Link color",
		"var(--link-color)",
		() => style.linkColor,
		(v) => {
			style.linkColor = v;
		}
	);

	if (shows(block, style, "linkUnderline"))
	choiceField(
		el,
		ctx,
		"linkUnderline",
		"Link underline",
		[
			["", "Theme's (default)"],
			["always", "Always"],
			["hover", "When pointed at"],
			["none", "Never"],
		],
		() => style.linkUnderline,
		(v) => {
			style.linkUnderline = v as BlockStyle["linkUnderline"];
		}
	);

	// Empty inherits the note's own size rather than defaulting to a number.
	styleTextField(el, ctx, style, "Text size", "fontSize", "inherit");

	// An imported family's faces are known, so each choice can say what it will
	// really look like: a weight the family lacks shows as its nearest, or is faked.
	const imported = importedFamilyIn(style.fontFamily, ctx.fonts?.() ?? []);
	const italic = style.fontStyle === "italic" ? "italic" : "normal";
	const weightLabel = (weight: string, name: string): string => {
		const label = `${weight} — ${name}`;
		const match = imported && matchFace(imported.faces, Number(weight), italic);
		if (!match || match.weight === Number(weight)) return label;
		return match.fakeBold
			? `${label} (faked from ${match.weight})`
			: `${label} (shows as ${match.weight})`;
	};

	choiceField(
		el,
		ctx,
		"fontWeight",
		"Text weight",
		[
			["", "Inherit (default)"],
			...Object.entries(WEIGHT_NAMES).map(([weight, name]): [string, string] => [
				weight,
				weightLabel(weight, name),
			]),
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
		"Text italic",
		[
			["", "Inherit (default)"],
			["normal", "Upright"],
			[
				"italic",
				imported && !imported.faces.some((face) => face.style === "italic")
					? `Italic (slanted — ${imported.family} has no italic)`
					: "Italic",
			],
		],
		() => style.fontStyle,
		(v) => {
			style.fontStyle = v === "italic" || v === "normal" ? v : undefined;
		}
	);

	if (shows(block, style, "textAlign"))
	choiceField(
		el,
		ctx,
		"textAlign",
		"Text alignment",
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
		"Text columns",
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

	if (shows(block, style, "labelColor"))
	colorField(
		el,
		ctx,
		"labelColor",
		"Label text color",
		"var(--text-faint)",
		() => style.labelColor,
		(v) => {
			style.labelColor = v;
		},
		"Colors the block's label only. Leave empty to match the text."
	);

	if (shows(block, style, "labelPosition"))
	choiceField(
		el,
		ctx,
		"labelPosition",
		"Label placement",
		[
			["", "Before the text (default)"],
			["above", "Above the text"],
			["beside", "Beside the text, in two columns"],
		],
		() => style.labelPosition,
		(v) => {
			style.labelPosition = v as BlockStyle["labelPosition"];
		}
	);
}
