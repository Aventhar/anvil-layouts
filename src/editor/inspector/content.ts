import { Notice, Setting } from "obsidian";
import { Block, BlockContent, ContentSource } from "../../types";
import { PictureFileModal } from "../../kit/ui/pickers";
import { inlineTemplate } from "../tree";
import { InspectorContext } from "./context";
import {
	AnvilChroniclesApi,
	AnvilLandmarksApi,
	CHRONICLES_API_VERSION,
	CHRONICLES_PLUGIN_ID,
	LANDMARKS_API_VERSION,
	LANDMARKS_PLUGIN_ID,
	getApi,
} from "../../kit";
import { headingSuggestions, propertySuggestions, suggestNames } from "./suggest";
import { field, sectionHeading, syncField, valueField } from "./fields";

// Content: where a block's text or picture comes from, and nested layouts.

export const CONTENT_SOURCES: Record<string, string> = {
	literal: "Free text — type it in the note",
	property: "Note property (frontmatter)",
	section: "Note body section (## heading)",
	embed: "Embed another note",
};

function suggestProperties(input: HTMLInputElement, ctx: InspectorContext): void {
	suggestNames(ctx.app, input, () => propertySuggestions(ctx.app, ctx.previewNote?.() ?? null));
}

export function renderTemplateRefSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	const content = (block.content = block.content ?? { source: "template" });

	field(
		el,
		ctx,
		"templateRef",
		"Nested layout",
		"This layout is excluded from the list — a layout can't contain itself.",
		{
			isSet: () => content.templateId !== undefined,
			clear: () => {
				delete content.templateId;
			},
		}
	).addDropdown((dd) => {
			dd.addOption("", "(Choose a layout)");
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
/** Whether a list property draws the block once per item. */
function renderEachItem(el: HTMLElement, content: BlockContent, ctx: InspectorContext): void {
	field(
		el,
		ctx,
		"eachItem",
		"One block per list item",
		"For a list: draw this block once for each item, with the same styling.",
		{
			isSet: () => content.eachItem === true,
			clear: () => {
				delete content.eachItem;
			},
		}
	).addToggle((toggle) =>
		toggle.setValue(content.eachItem === true).onChange((value) => {
			if (value) {
				content.eachItem = true;
				delete content.listBetween;
			} else delete content.eachItem;
			// List in a line is offered only while this is off.
			ctx.onChange({ tree: true, fields: true });
		})
	);
}

/** What can go between a list's items in a line, and its name in the menu. */
const BETWEEN: ReadonlyArray<[between: string, name: string]> = [
	[", ", "Commas: one, two"],
	["; ", "Semicolons: one; two"],
	[" · ", "Dots: one · two"],
	[" / ", "Slashes: one / two"],
	[" | ", "Bars: one | two"],
];

/** Whether a list property shows in a line, and what goes between its items. */
function renderListInLine(el: HTMLElement, content: BlockContent, ctx: InspectorContext): void {
	const setting = field(el, ctx, "listBetween", "List in a line", "For a list: show its items in a line of text, not as bullets.", {
		isSet: () => content.listBetween !== undefined,
		clear: () => {
			delete content.listBetween;
		},
	});
	setting.addDropdown((dd) => {
		// Values start with "=", so that none is the same as off.
		dd.addOption("", "Off: bulleted list");
		for (const [between, name] of BETWEEN) dd.addOption(`=${between}`, name);
		const current = content.listBetween;
		// One written by hand in the layout's file stays chosen.
		if (current !== undefined && !BETWEEN.some(([between]) => between === current)) dd.addOption(`=${current}`, `As in one${current}two`);
		dd.setValue(current === undefined ? "" : `=${current}`).onChange((v) => {
			if (v) content.listBetween = v.slice(1);
			else delete content.listBetween;
			syncField(setting);
			ctx.onChange({ tree: true });
		});
	});
}

/**
 * Lengths in a unit of the block's choosing, converted with Anvil-Landmarks' units.
 * Offered while Anvil-Landmarks is on, or once set, so it can be cleared.
 */
function renderUnit(el: HTMLElement, content: BlockContent, ctx: InspectorContext): void {
	const units = getApi<AnvilLandmarksApi>(ctx.app, LANDMARKS_PLUGIN_ID, LANDMARKS_API_VERSION)?.units?.() ?? null;
	if (!units && content.unit === undefined) return;
	valueField(
		el,
		ctx,
		"unit",
		"Length units",
		"km",
		() => content.unit,
		(v) => {
			content.unit = v;
		},
		{
			desc: units
				? "A unit, such as km or league: a length such as 12 mi shows converted, as 19.3 km. Anything else shows as written. The units are Anvil-Landmarks'."
				: "Needs Anvil-Landmarks, whose settings hold the vault's units. Until it's on, values show as written.",
			assumePx: false,
			suggest: units
				? (input) =>
						suggestNames(ctx.app, input, () =>
							units.list().map((u) => ({ name: u.symbol || u.name, detail: u.family === "m" || !u.symbol ? u.name : `${u.name}, with ${u.family}` }))
						)
				: undefined,
		}
	);
}

/**
 * Dates in one of Anvil-Chronicles' calendars: off, the vault's default, or one by
 * name. Without Anvil-Chronicles the field stays, grayed, saying what it needs; a
 * calendar already chosen can still be reset.
 */
function renderDateCalendar(el: HTMLElement, content: BlockContent, ctx: InspectorContext): void {
	const chronicles = getApi<AnvilChroniclesApi>(ctx.app, CHRONICLES_PLUGIN_ID, CHRONICLES_API_VERSION);
	// Dropdown values: "off", "default", or "=" and a calendar's name.
	const current = typeof content.dateCalendar !== "string" ? "off" : content.dateCalendar ? `=${content.dateCalendar}` : "default";
	const setting = field(
		el,
		ctx,
		"dateCalendar",
		"Date calendar",
		chronicles
			? "A date such as 1042-3-15 shows in the calendar's own words. Anything else shows as written. The calendars are Anvil-Chronicles'."
			: "Needs Anvil-Chronicles, whose settings hold the vault's calendars. Until it's on, values show as written.",
		{
			isSet: () => content.dateCalendar !== undefined,
			clear: () => {
				delete content.dateCalendar;
			},
		}
	);
	if (!chronicles) {
		setting.settingEl.addClass("al-field-disabled");
		setting.addDropdown((dd) => {
			dd.addOption(current, current === "off" ? "Needs Anvil-Chronicles" : `${content.dateCalendar || "Default calendar"} (needs Anvil-Chronicles)`);
			dd.setValue(current).setDisabled(true);
		});
		return;
	}
	const calendars = chronicles.calendars();
	const fallback = chronicles.defaultCalendar();
	setting.addDropdown((dd) => {
		dd.addOption("off", "Off: as written");
		dd.addOption("default", fallback ? `Default calendar (${fallback})` : "Default calendar (none yet)");
		for (const name of calendars) dd.addOption(`=${name}`, name);
		// A calendar since renamed or removed stays chosen, so it can be seen and changed.
		if (content.dateCalendar && !calendars.includes(content.dateCalendar)) {
			dd.addOption(current, `${content.dateCalendar} (not found)`);
		}
		dd.setValue(current).onChange((v) => {
			if (v === "off") delete content.dateCalendar;
			else content.dateCalendar = v === "default" ? "" : v.slice(1);
			syncField(setting);
			ctx.onChange({ tree: true });
		});
	});
}

export function renderImageContentSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	const content = (block.content = block.content ?? { source: "literal" });

	sectionHeading(el, "Picture");

	field(
		el,
		ctx,
		"source",
		"Picture source",
		"A fixed picture, or one named by a property so each note brings its own."
	).addDropdown((dd) => {
		dd.addOption("literal", "A fixed picture");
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
			"Picture from property",
			"cover",
			() => content.property,
			(v) => {
				content.property = v;
			},
			{
				desc: "A frontmatter key holding a path or a wikilink, e.g. cover.",
				assumePx: false,
				redraw: { tree: true },
				suggest: (input) => suggestProperties(input, ctx),
			}
		);
		renderEachItem(el, content, ctx);
	}

	const fileSetting = field(
		el,
		ctx,
		"imageFile",
		content.source === "property" ? "Fallback picture" : "Picture from file",
		content.source === "property"
			? "Used when the property is missing. Leave empty for none."
			: "A picture in the vault, or one on the web (an https:// URL).",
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
				.setTooltip("Choose picture")
				.onClick(() => {
					new PictureFileModal(ctx.app, "Find a picture in this vault", (file) => {
						content.value = file.path;
						ctx.onChange({ fields: true });
					}).open();
				})
		);

	valueField(
		el,
		ctx,
		"alt",
		"Alt text",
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
		"Label text",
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
		"Placeholder text",
		"Pick a picture…",
		() => content.placeholder,
		(v) => {
			content.placeholder = v;
		},
		{ desc: "Grayed hint shown while no picture is set.", assumePx: false }
	);
}

/**
 * A reference renders another layout live, which means its blocks belong to that
 * layout: they cannot be edited here, and a note cannot type into them. Replacing it
 * with a copy hands those blocks over to this layout for good.
 */
export function renderInlineButton(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const id = block.content?.templateId;
	const source = id ? ctx.templates.find((t) => t.id === id) : undefined;
	if (!source) return;

	new Setting(el)
		.setName("Unlink layout")
		.setDesc(
			`Replaces the link with a copy of “${source.name}” as it is now. The blocks ` +
				"become editable here, and later changes to that layout stop reaching this one."
		)
		.addButton((btn) =>
			btn
				.setButtonText("Copy into this layout")
				.setDestructive()
				.onClick(() => {
					inlineTemplate(block, source, ctx.root);
					ctx.onChange({ tree: true, fields: true });
					new Notice(`“${source.name}” is now part of this layout.`);
				})
		);
}

export function renderContentSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const content = (block.content = block.content ?? { source: "literal" });

	// Source is always set to something, so it carries no modified marker.
	field(
		el,
		ctx,
		"source",
		"Content source",
		"Free text is always available. Binding to a property is optional."
	).addDropdown((dd) => {
		for (const [value, label] of Object.entries(CONTENT_SOURCES)) dd.addOption(value, label);
		dd.setValue(content.source === "template" ? "literal" : content.source).onChange((v) => {
			content.source = v as ContentSource;
			ctx.onChange({ tree: true, fields: true });
		});
	});

	if (content.source === "property") {
		valueField(
			el,
			ctx,
			"property",
			"Source property",
			"title",
			() => content.property,
			(v) => {
				content.property = v;
			},
			{
				desc: "The frontmatter key, e.g. title or ingredients, or saves.fort for a value inside a group.",
				assumePx: false,
				redraw: { tree: true },
				suggest: (input) => suggestProperties(input, ctx),
			}
		);
		renderEachItem(el, content, ctx);
		if (!content.eachItem) renderListInLine(el, content, ctx);
		renderUnit(el, content, ctx);
		renderDateCalendar(el, content, ctx);
	}

	if (content.source === "section") {
		valueField(
			el,
			ctx,
			"section",
			"Source heading",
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
				suggest: (input) =>
					suggestNames(ctx.app, input, () => headingSuggestions(ctx.app, ctx.previewNote?.() ?? null)),
			}
		);
	}

	if (content.source === "embed") {
		valueField(
			el,
			ctx,
			"embed",
			"Source note or block",
			"Some Note#Heading",
			() => content.target,
			(v) => {
				content.target = v;
			},
			{ assumePx: false, redraw: { tree: true } }
		);
	}

	const defaultSetting = field(
		el,
		ctx,
		"defaultText",
		"Default text",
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
		"label",
		"Label text",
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

	if (content.source !== "literal") {
		field(
			el,
			ctx,
			"fallback",
			"Fallback source",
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
				"Fallback text",
				"_Not set_",
				() => content.fallback,
				(v) => {
					content.fallback = v;
				},
				{ assumePx: false }
			);
		}
	}

	valueField(
		el,
		ctx,
		"placeholder",
		"Placeholder text",
		"Headline / hero picture…",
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
