import { LayoutTemplate, SCHEMA_VERSION } from "./types";

/**
 * Shipped examples. Each one exercises a different part of the design:
 * nutrition-facts  -> a small template meant to be NESTED in others
 * recipe-card      -> property binding with literal fallback + a nested template
 * magazine-feature -> fixed/dynamic grid tracks, body-section sourcing, text columns
 */
export const BUILTIN_TEMPLATES: LayoutTemplate[] = [
	{
		id: "nutrition-facts",
		name: "Nutrition Facts",
		schemaVersion: SCHEMA_VERSION,
		description: "A small side panel. Designed to be nested inside another layout.",
		root: {
			id: "nf_root",
			type: "container",
			style: {
				background: "var(--background-secondary)",
				padding: "0.75rem 1rem",
				borderRadius: "8px",
			},
			layout: { mode: "grid", columns: ["1fr"], gap: "0.25rem" },
			children: [
				{
					id: "nf_title",
					type: "heading",
					level: 4,
					content: { source: "literal", value: "Nutrition" },
				},
				{
					id: "nf_calories",
					type: "markdown",
					content: {
						source: "property",
						property: "calories",
						fallback: "literal",
						value: "_Not recorded_",
					},
				},
				{
					id: "nf_notes",
					type: "markdown",
					content: { source: "literal", placeholder: "Dietary notes…" },
				},
			],
		},
	},

	{
		id: "recipe-card",
		name: "Recipe Card",
		schemaVersion: SCHEMA_VERSION,
		description: "Dynamic main column plus a fixed 240px sidebar.",
		dependencies: ["nutrition-facts"],
		root: {
			id: "rc_root",
			type: "container",
			layout: { mode: "grid", columns: ["2fr", "240px"], gap: "1.25rem" },
			children: [
				{
					id: "rc_title",
					type: "heading",
					level: 2,
					placement: { col: "1 / -1" },
					// Bound to a property, but degrades to free-typed text.
					content: {
						source: "property",
						property: "title",
						fallback: "literal",
						placeholder: "Recipe name…",
					},
				},
				{
					id: "rc_intro",
					type: "markdown",
					placement: { col: "1 / -1" },
					style: { color: "var(--text-muted)", fontSize: "0.95em" },
					// Pure free-typing. No binding at all.
					content: { source: "literal", placeholder: "Introduce the dish…" },
				},
				{
					id: "rc_method",
					type: "markdown",
					placement: { col: "1" },
					// Long-form content lives in the note body, so nested code blocks
					// (dataview, charts, …) work with no fence-nesting trouble.
					content: {
						source: "section",
						heading: "Method",
						fallback: "_Add a `## Method` heading to this note._",
					},
				},
				{
					id: "rc_side",
					type: "container",
					placement: { col: "2" },
					layout: { mode: "grid", columns: ["1fr"], gap: "0.75rem" },
					children: [
						{
							id: "rc_ingredients",
							type: "markdown",
							content: {
								source: "property",
								property: "ingredients",
								fallback: "literal",
								placeholder: "List ingredients…",
							},
						},
						{
							id: "rc_nutrition",
							type: "templateRef",
							content: { source: "template", templateId: "nutrition-facts" },
						},
					],
				},
			],
		},
	},

	{
		id: "magazine-feature",
		name: "Magazine Feature",
		schemaVersion: SCHEMA_VERSION,
		description: "Wide hero, two-column body text, narrow fixed sidebar.",
		root: {
			id: "mf_root",
			type: "container",
			layout: {
				mode: "grid",
				columns: ["minmax(0, 1fr)", "200px"],
				gap: "1.5rem",
			},
			children: [
				{
					id: "mf_hero",
					type: "markdown",
					placement: { col: "1 / -1" },
					style: { fontSize: "1.4em", textAlign: "center", padding: "1rem 0" },
					content: { source: "literal", placeholder: "Headline / hero image…" },
				},
				{
					id: "mf_body",
					type: "markdown",
					placement: { col: "1" },
					// Real newspaper-style text flow inside one block.
					style: { textColumns: 2 },
					content: {
						source: "section",
						heading: "Body",
						fallback: "_Add a `## Body` heading to this note._",
					},
				},
				{
					id: "mf_sidebar",
					type: "markdown",
					placement: { col: "2" },
					style: {
						background: "var(--background-secondary)",
						padding: "0.75rem",
						borderRadius: "8px",
						fontSize: "0.9em",
						maxHeight: "420px",
						overflow: "auto",
					},
					content: { source: "literal", placeholder: "Sidebar / pull quote…" },
				},
			],
		},
	},
];
