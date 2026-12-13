import { Notice, Setting } from "obsidian";
import { Block, BlockContent, ContentSource } from "../../types";
import { ImagePickerModal } from "../image-picker";
import { inlineTemplate } from "../tree";
import { InspectorContext } from "./context";
import { headingSuggestions, propertySuggestions, suggestNames } from "./suggest";
import { field, sectionHeading, shows, syncField, valueField } from "./fields";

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
/** Whether a list property draws the block once per item. */
function renderEachItem(el: HTMLElement, content: BlockContent, ctx: InspectorContext): void {
	field(
		el,
		ctx,
		"eachItem",
		"One Block per Item",
		"For a list: draw this block once for each item, with the same styling.",
		{
			isSet: () => content.eachItem === true,
			clear: () => {
				delete content.eachItem;
			},
		}
	).addToggle((toggle) =>
		toggle.setValue(content.eachItem === true).onChange((value) => {
			if (value) content.eachItem = true;
			else delete content.eachItem;
			ctx.onChange({ tree: true });
		})
	);
}

export function renderImageContentSection(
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
				suggest: (input) => suggestProperties(input, ctx),
			}
		);
		renderEachItem(el, content, ctx);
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
export function renderInlineButton(el: HTMLElement, block: Block, ctx: InspectorContext): void {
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

export function renderContentSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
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
				desc: "The frontmatter key, e.g. title or ingredients, or saves.fort for a value inside a group.",
				assumePx: false,
				redraw: { tree: true },
				suggest: (input) => suggestProperties(input, ctx),
			}
		);
		renderEachItem(el, content, ctx);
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
