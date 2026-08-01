import { Setting } from "obsidian";
import { Block, BlockStyle, ContentSource, LayoutTemplate } from "../types";

export interface InspectorContext {
	/** All saved layouts, for the nested-layout picker. */
	templates: LayoutTemplate[];
	/** The layout being edited — excluded from the picker so it cannot reference itself. */
	editingId: string;
	/** Called after any edit. Structural edits also need the tree redrawn. */
	onChange(structural?: boolean): void;
}

const BLOCK_TYPES: Record<string, string> = {
	container: "Container (holds other blocks)",
	markdown: "Markdown",
	heading: "Heading",
	templateRef: "Nested layout",
	divider: "Divider",
};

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

	new Setting(el)
		.setName("Type")
		.setDesc("Changing to or from a container rebuilds this block.")
		.addDropdown((dd) => {
			for (const [value, label] of Object.entries(BLOCK_TYPES)) dd.addOption(value, label);
			dd.setValue(block.type).onChange((value) => {
				block.type = value as Block["type"];
				if (block.type === "container") {
					block.layout = block.layout ?? { mode: "grid", columns: ["1fr"], gap: "1rem" };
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
				ctx.onChange(true);
			});
		});

	if (block.type === "heading") {
		new Setting(el).setName("Heading level").addDropdown((dd) => {
			for (let i = 1; i <= 6; i++) dd.addOption(String(i), `H${i}`);
			dd.setValue(String(block.level ?? 2)).onChange((v) => {
				block.level = Number(v);
				ctx.onChange(true);
			});
		});
	}

	if (block.type === "container") renderLayoutSection(el, block, ctx);
	else if (block.type === "templateRef") renderTemplateRefSection(el, block, ctx);
	else if (block.type !== "divider") renderContentSection(el, block, ctx);

	renderPlacementSection(el, block, ctx);
	renderStyleSection(el, block, ctx);
}

function renderLayoutSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const layout = (block.layout = block.layout ?? { mode: "grid" });

	new Setting(el).setName("Grid").setHeading();

	new Setting(el)
		.setName("Columns")
		.setDesc(
			"One entry per column, comma separated. 1fr shares leftover space, 240px is fixed, " +
				"minmax(180px, 1fr) is fixed at minimum and flexible above it."
		)
		.addText((t) =>
			t
				.setPlaceholder("2fr, 240px")
				.setValue((layout.columns ?? []).join(", "))
				.onChange((v) => {
					layout.columns = splitTracks(v);
					ctx.onChange(true);
				})
		);

	new Setting(el)
		.setName("Rows")
		.setDesc("Usually leave empty so rows size to their content.")
		.addText((t) =>
			t
				.setPlaceholder("auto, 300px")
				.setValue((layout.rows ?? []).join(", "))
				.onChange((v) => {
					layout.rows = splitTracks(v);
					ctx.onChange();
				})
		);

	new Setting(el).setName("Gap").addText((t) =>
		t
			.setPlaceholder("1rem")
			.setValue(layout.gap ?? "")
			.onChange((v) => {
				layout.gap = v || undefined;
				ctx.onChange();
			})
	);

	new Setting(el)
		.setName("Vertical alignment")
		.setDesc("How blocks sit inside their row when the row is taller than they are.")
		.addDropdown((dd) => {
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

	new Setting(el)
		.setName("Layout to nest")
		.setDesc("This layout is excluded from the list — a layout cannot contain itself.")
		.addDropdown((dd) => {
			dd.addOption("", "(choose a layout)");
			for (const t of ctx.templates) {
				if (t.id === ctx.editingId) continue;
				dd.addOption(t.id, t.name);
			}
			dd.setValue(content.templateId ?? "").onChange((v) => {
				content.templateId = v || undefined;
				ctx.onChange(true);
			});
		});
}

function renderContentSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const content = (block.content = block.content ?? { source: "literal" });

	new Setting(el).setName("Content").setHeading();

	new Setting(el)
		.setName("Comes from")
		.setDesc("Free text is always available. Binding to a property is optional.")
		.addDropdown((dd) => {
			for (const [value, label] of Object.entries(CONTENT_SOURCES)) dd.addOption(value, label);
			dd.setValue(content.source === "template" ? "literal" : content.source).onChange(
				(v) => {
					content.source = v as ContentSource;
					ctx.onChange(true);
				}
			);
		});

	if (content.source === "property") {
		new Setting(el)
			.setName("Property name")
			.setDesc("The frontmatter key, e.g. title or ingredients. Lists render as lists.")
			.addText((t) =>
				t
					.setPlaceholder("title")
					.setValue(content.property ?? "")
					.onChange((v) => {
						content.property = v || undefined;
						ctx.onChange(true);
					})
			);
	}

	if (content.source === "section") {
		new Setting(el)
			.setName("Heading")
			.setDesc(
				"Pulls everything under this heading from the note body. Other plugins' code " +
					"blocks work here."
			)
			.addText((t) =>
				t
					.setPlaceholder("Method")
					.setValue(content.heading ?? "")
					.onChange((v) => {
						content.heading = v || undefined;
						ctx.onChange(true);
					})
			);
	}

	if (content.source === "embed") {
		new Setting(el)
			.setName("Note or block to embed")
			.addText((t) =>
				t
					.setPlaceholder("Some Note#Heading")
					.setValue(content.target ?? "")
					.onChange((v) => {
						content.target = v || undefined;
						ctx.onChange(true);
					})
			);
	}

	if (content.source !== "literal") {
		new Setting(el)
			.setName("If empty, fall back to")
			.setDesc("Keeps notes with incomplete data looking intentional rather than broken.")
			.addDropdown((dd) => {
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
					ctx.onChange(true);
				});
			});

		if (content.fallback !== undefined && content.fallback !== "literal") {
			new Setting(el).setName("Fallback text").addText((t) =>
				t.setValue(content.fallback ?? "").onChange((v) => {
					content.fallback = v;
					ctx.onChange();
				})
			);
		}
	}

	new Setting(el)
		.setName("Default text")
		.setDesc("Shown until the note supplies its own. Leave empty for none.")
		.addTextArea((t) => {
			t.inputEl.rows = 4;
			t.setValue(content.value ?? "").onChange((v) => {
				content.value = v || undefined;
				ctx.onChange();
			});
		});

	new Setting(el)
		.setName("Placeholder")
		.setDesc("Greyed hint shown in an empty block while authoring.")
		.addText((t) =>
			t.setValue(content.placeholder ?? "").onChange((v) => {
				content.placeholder = v || undefined;
				ctx.onChange();
			})
		);
}

function renderPlacementSection(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	new Setting(el).setName("Placement").setHeading();

	const placement = (block.placement = block.placement ?? {});

	new Setting(el)
		.setName("Column")
		.setDesc('Which grid column. "1" for the first, "1 / -1" to span the full width.')
		.addText((t) =>
			t
				.setPlaceholder("auto")
				.setValue(placement.col ?? "")
				.onChange((v) => {
					placement.col = v || undefined;
					ctx.onChange();
				})
		);

	new Setting(el).setName("Row").addText((t) =>
		t
			.setPlaceholder("auto")
			.setValue(placement.row ?? "")
			.onChange((v) => {
				placement.row = v || undefined;
				ctx.onChange();
			})
	);
}

function renderStyleSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	new Setting(el).setName("Style").setHeading();
	const style = (block.style = block.style ?? {});

	const textField = (
		name: string,
		key: keyof BlockStyle,
		placeholder: string,
		desc?: string
	) => {
		const setting = new Setting(el).setName(name);
		if (desc) setting.setDesc(desc);
		setting.addText((t) =>
			t
				.setPlaceholder(placeholder)
				.setValue((style[key] as string) ?? "")
				.onChange((v) => {
					(style as Record<string, unknown>)[key] = v || undefined;
					ctx.onChange();
				})
		);
	};

	textField(
		"Background",
		"background",
		"var(--background-secondary)",
		"Obsidian CSS variables keep this theme-aware in both light and dark."
	);
	textField("Text colour", "color", "var(--text-muted)");
	textField("Padding", "padding", "0.75rem 1rem");
	textField("Border", "border", "1px solid var(--background-modifier-border)");
	textField("Corner radius", "borderRadius", "8px");
	textField("Font size", "fontSize", "0.9em");
	textField("Font family", "fontFamily", "var(--font-text)");
	textField("Text align", "textAlign", "left");
	textField("Min height", "minHeight", "auto");
	textField(
		"Max height",
		"maxHeight",
		"420px",
		"Setting this without an overflow rule below would clip content, so overflow defaults to Scroll."
	);

	new Setting(el).setName("Overflow").addDropdown((dd) => {
		dd.addOption("", "Automatic");
		dd.addOption("visible", "Show anyway");
		dd.addOption("hidden", "Clip");
		dd.addOption("auto", "Scroll");
		dd.setValue(style.overflow ?? "").onChange((v) => {
			style.overflow = (v || undefined) as BlockStyle["overflow"];
			ctx.onChange();
		});
	});

	new Setting(el)
		.setName("Text columns")
		.setDesc("Flows text into newspaper-style columns inside this single block.")
		.addDropdown((dd) => {
			for (const n of ["", "2", "3", "4"]) dd.addOption(n, n === "" ? "One" : n);
			dd.setValue(style.textColumns ? String(style.textColumns) : "").onChange((v) => {
				style.textColumns = v ? Number(v) : undefined;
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
