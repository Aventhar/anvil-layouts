import { Block, LayoutTemplate } from "./types";

/**
 * Layouts to start from, offered by New layout.
 *
 * General shapes rather than finished designs: each is meant to be renamed, restyled
 * and cut down. Text blocks are free text with a placeholder, so a starter shows its
 * structure in the preview and fills from a note's `blocks:` list; the title reads the
 * note's own `title` property where there is one. Colors are theme variables, so every
 * starter suits light and dark themes and whatever theme is installed.
 */

export interface Starter {
	name: string;
	description: string;
	template: LayoutTemplate;
	/** One of the user's own layouts, offered in the gallery, rather than a built-in. */
	own?: boolean;
}

const text = (id: string, placeholder: string, extra: Partial<Block> = {}): Block => ({
	id,
	type: "markdown",
	content: { source: "literal", placeholder },
	...extra,
});

const title = (level: number, placeholder: string, extra: Partial<Block> = {}): Block => ({
	id: "title",
	type: "heading",
	level,
	content: { source: "property", property: "title", fallback: "literal", placeholder },
	...extra,
});

const image = (id: string, extra: Partial<Block> = {}): Block => ({
	id,
	type: "image",
	content: { source: "literal", placeholder: "Pick a picture…" },
	...extra,
});

const layout = (name: string, root: Block, description: string): LayoutTemplate => ({
	id: "",
	name,
	schemaVersion: 1,
	description,
	root,
});

export const STARTERS: Starter[] = [
	{
		name: "Card",
		description: "A boxed heading and text, for a summary at the top of a note.",
		template: layout(
			"Card",
			{
				id: "root",
				type: "container",
				layout: { mode: "stack", gap: "8px" },
				style: {
					padding: "20px 24px",
					border: "1px solid var(--background-modifier-border)",
					borderRadius: "12px",
					background: "var(--background-secondary)",
					boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
				},
				children: [
					title(2, "Card title", { style: { fontSize: "24px" } }),
					text("body", "A sentence or two about what this note holds."),
				],
			},
			"A boxed heading and text."
		),
	},
	{
		name: "Article",
		description: "A headline, a standfirst and body text in two columns, with a drop cap.",
		template: layout(
			"Article",
			{
				id: "root",
				type: "container",
				layout: { mode: "stack", gap: "12px" },
				children: [
					title(1, "Headline", {
						style: { fontSize: "40px", lineHeight: "1.1", textWrap: "balance" },
					}),
					text("standfirst", "One line that makes someone want to read on.", {
						style: { fontSize: "19px", color: "var(--text-muted)", lineHeight: "1.4" },
					}),
					{
						id: "rule",
						type: "divider",
						style: { dividerOrnament: "❦", dividerSpacing: "8px", dividerColor: "var(--text-faint)" },
					},
					text("body", "The article itself. Long text flows from one column into the next.", {
						style: { textColumns: 2, dropCap: 3, hyphens: "auto", textAlign: "justify" },
					}),
				],
			},
			"Headline, standfirst, body in two columns."
		),
	},
	{
		name: "Profile",
		description: "A picture and facts beside a name and a longer description.",
		template: layout(
			"Profile",
			{
				id: "root",
				type: "container",
				layout: { mode: "grid", columns: ["minmax(0, 1fr)", "minmax(0, 2fr)"], gap: "24px" },
				children: [
					{
						id: "side",
						type: "container",
						layout: { mode: "stack", gap: "12px" },
						children: [
							image("portrait", {
								style: { imageAspect: "1 / 1", imageRadius: "12px", imageWidth: "100%" },
							}),
							text("facts", "Born · Lives · Works", {
								style: {
									fontSize: "14px",
									color: "var(--text-muted)",
									lineHeight: "1.6",
									padding: "12px 14px",
									background: "var(--background-secondary)",
									borderRadius: "8px",
								},
							}),
						],
					},
					{
						id: "main",
						type: "container",
						layout: { mode: "stack", gap: "8px" },
						children: [
							title(1, "Name", { style: { fontSize: "34px" } }),
							text("role", "What they do", {
								style: { textTransform: "uppercase", letterSpacing: "2px", fontSize: "13px", color: "var(--text-accent)" },
							}),
							text("bio", "A longer description: who they are, and why this note exists."),
						],
					},
				],
			},
			"Picture and facts beside a name and description."
		),
	},
	{
		name: "Stat Block",
		description: "A name, a line of numbers in boxes, and notes — for a character, a product, a team.",
		template: layout(
			"Stat Block",
			{
				id: "root",
				type: "container",
				layout: { mode: "stack", gap: "10px" },
				style: {
					padding: "18px 22px",
					border: "2px solid var(--text-faint)",
					borderRadius: "4px",
					frameWidth: "1px",
					frameColor: "var(--text-faint)",
					frameGap: "3px",
				},
				children: [
					title(2, "Name", { style: { fontSize: "26px", smallCaps: "small-caps", letterSpacing: "1px" } }),
					text("kind", "Kind · Size · Alignment", {
						style: { fontStyle: "italic", color: "var(--text-muted)" },
					}),
					{ id: "rule_top", type: "divider", style: { dividerSpacing: "4px" } },
					{
						id: "stats",
						type: "container",
						layout: { mode: "grid", columns: ["repeat(6, minmax(0, 1fr))"], gap: "8px" },
						children: ["one", "two", "three", "four", "five", "six"].map((n, i) =>
							text(`stat_${n}`, `Stat ${i + 1}`, {
								style: {
									textAlign: "center",
									padding: "6px 4px",
									border: "1px solid var(--background-modifier-border)",
									borderRadius: "6px",
									fontSize: "14px",
									numbers: "lining-nums tabular-nums",
								},
							})
						),
					},
					{ id: "rule_bottom", type: "divider", style: { dividerSpacing: "4px" } },
					text("notes", "Abilities, details, anything else."),
				],
			},
			"Name, a row of numbers, notes."
		),
	},
	{
		name: "Gallery",
		description: "A heading over a grid of pictures, each cropped to the same shape.",
		template: layout(
			"Gallery",
			{
				id: "root",
				type: "container",
				layout: { mode: "stack", gap: "12px" },
				children: [
					title(2, "Gallery"),
					{
						id: "grid",
						type: "container",
						layout: { mode: "grid", columns: ["repeat(3, minmax(0, 1fr))"], gap: "10px" },
						children: ["one", "two", "three", "four", "five", "six"].map((n) =>
							image(`photo_${n}`, {
								style: { imageAspect: "4 / 3", imageRadius: "8px", imageWidth: "100%" },
							})
						),
					},
					text("caption", "A caption for the set.", {
						style: { fontSize: "14px", color: "var(--text-muted)", textAlign: "center" },
					}),
				],
			},
			"Heading over a grid of pictures."
		),
	},
	{
		name: "Pull Quote",
		description: "A quotation set large, with who said it — to break up a long note.",
		template: layout(
			"Pull Quote",
			{
				id: "root",
				type: "container",
				layout: { mode: "stack", gap: "10px" },
				style: {
					padding: "8px 0 8px 22px",
					border: "4px solid var(--interactive-accent)",
					borderSides: "left",
				},
				children: [
					text("quote", "Something worth repeating.", {
						style: { fontSize: "24px", fontStyle: "italic", lineHeight: "1.35", textWrap: "balance" },
					}),
					text("who", "— Who said it", {
						style: { textTransform: "uppercase", letterSpacing: "2px", fontSize: "12px", color: "var(--text-muted)" },
					}),
				],
			},
			"A quotation set large."
		),
	},
];
