import { LayoutTemplate, SCHEMA_VERSION } from "./types";

/**
 * Shipped example layouts.
 *
 * These exist to be taken apart. Between them they exercise every feature the
 * renderer has: grid tracks and spans, nesting by reference, all four content
 * sources, fallbacks, labels, per-side spacing, background images with a dim wash,
 * image blocks bound to properties, and multi-column text flow.
 *
 * Image paths point at files in Attachments/. One block deliberately uses an
 * external URL instead, to exercise that path too.
 */
export const BUILTIN_TEMPLATES: LayoutTemplate[] = [
	{
		id: "field-panel",
		name: "Field Panel",
		schemaVersion: SCHEMA_VERSION,
		description:
			"Nested by reference from Observation Card. Labelled rows bound to properties, " +
			"each with its own fallback.",
		root: {
			id: "fp_root",
			type: "container",
			layout: { mode: "grid", columns: ["1fr"], gap: "6px" },
			style: {
				background: "var(--background-secondary)",
				padding: "14px 16px",
				borderRadius: "10px",
				border: "1px solid var(--background-modifier-border)",
			},
			children: [
				{
					id: "panel_mark",
					type: "image",
					// An SVG at a fixed width: vector, so it stays crisp at any size and on
					// any display, unlike the photographs elsewhere in this layout.
					style: { imageWidth: "56px", imageAlign: "center" },
					content: {
						source: "literal",
						value: "Attachments/compass-rose.svg",
						alt: "Compass rose",
					},
				},
				{
					id: "panel_title",
					type: "heading",
					level: 4,
					style: { padding: "0 0 3px 0", textAlign: "center" },
					content: { source: "literal", value: "Field notes" },
				},
				{
					id: "observed",
					type: "markdown",
					content: {
						source: "property",
						property: "observed",
						label: "**Observed**",
						fallback: "_No date recorded_",
						placeholder: "Observed…",
					},
				},
				{
					id: "location",
					type: "markdown",
					content: {
						source: "property",
						property: "location",
						label: "**Location**",
						fallback: "_Location unknown_",
					},
				},
				{
					id: "conditions",
					type: "markdown",
					content: {
						source: "property",
						property: "conditions",
						label: "**Conditions**",
						// Falls back to whatever the note types for this block.
						fallback: "literal",
						value: "_Not noted_",
					},
				},
				{
					id: "tags_list",
					type: "markdown",
					style: { fontSize: "14px", color: "var(--text-muted)" },
					content: {
						source: "property",
						property: "species",
						// A YAML list renders as a list, so the label goes on its own line.
						label: "**Species seen**",
						fallback: "_Nothing cataloged yet_",
					},
				},
			],
		},
	},

	{
		id: "observation-card",
		name: "Observation Card",
		schemaVersion: SCHEMA_VERSION,
		description:
			"The full showcase: dimmed hero, two-column body, nested field panel, " +
			"property-bound cover image, textured footer.",
		dependencies: ["field-panel"],
		root: {
			id: "oc_root",
			type: "container",
			layout: {
				mode: "grid",
				columns: ["minmax(0, 2fr)", "minmax(220px, 1fr)"],
				gap: "20px",
			},
			children: [
				// ── Hero: full width, photo background dimmed so the title reads ──
				{
					id: "hero",
					type: "container",
					placement: { col: "1 / -1" },
					layout: { mode: "grid", columns: ["1fr"], gap: "6px" },
					style: {
						backgroundImage: "Attachments/hero-nebula.jpg",
						backgroundSize: "cover",
						backgroundPosition: "center",
						backgroundRepeat: "no-repeat",
						backgroundDim: 55,
						backgroundDimTone: "dark",
						padding: "40px 28px",
						borderRadius: "12px 12px 0 0",
						color: "#ffffff",
						minHeight: "128px",
					},
					children: [
						{
							id: "hero_title",
							type: "heading",
							level: 1,
							style: { textAlign: "center", fontSize: "32px" },
							content: {
								source: "property",
								property: "title",
								fallback: "literal",
								value: "Untitled observation",
								placeholder: "Title…",
							},
						},
						{
							id: "hero_standfirst",
							type: "markdown",
							style: { textAlign: "center", fontSize: "17px" },
							content: {
								source: "literal",
								placeholder: "One line to set the scene…",
							},
						},
					],
				},

				// ── Main column ──
				{
					id: "summary",
					type: "markdown",
					placement: { col: "1" },
					style: { fontSize: "17px", color: "var(--text-muted)" },
					content: {
						source: "literal",
						placeholder: "Free-typed summary for this note…",
					},
				},
				{
					id: "body",
					type: "markdown",
					placement: { col: "1" },
					// Newspaper flow inside one block — distinct from the grid's columns.
					style: { textColumns: 2 },
					content: {
						source: "section",
						heading: "Account",
						fallback: "_Add an `## Account` heading to this note._",
					},
				},
				{
					id: "diagram",
					type: "image",
					placement: { col: "1" },
					// Full width, height following the aspect ratio — an SVG scales to any
					// width without going soft, so no fixed size is needed.
					style: {
						imageWidth: "100%",
						labelColor: "var(--text-faint)",
						padding: "4px 0 0 0",
					},
					content: {
						source: "literal",
						value: "Attachments/seeing-scale.svg",
						label: "**Seeing** — Antoniadi scale",
						alt: "The Antoniadi seeing scale, one to five, with three marked",
					},
				},
				{
					id: "plate",
					type: "image",
					placement: { col: "1" },
					style: {
						imageWidth: "100%",
						imageHeight: "180px",
						imageFit: "cover",
						imagePosition: "center",
						borderRadius: "10px",
						padding: "4px 0 0 0",
					},
					content: {
						source: "literal",
						value: "Attachments/band-milkyway.jpg",
						label: "**Plate I** — the band, looking south",
						alt: "The Milky Way stretching across a night sky",
						placeholder: "Pick a plate…",
					},
				},

				// ── Sidebar ──
				{
					id: "cover",
					type: "image",
					placement: { col: "2" },
					style: {
						imageWidth: "100%",
						imageFit: "cover",
						borderRadius: "10px",
						imageAlign: "center",
					},
					content: {
						// Each note brings its own cover; the literal below is the fallback.
						source: "property",
						property: "cover",
						value: "Attachments/fallback-nature.jpg",
						fallback: "literal",
						alt: "Cover image for this observation",
					},
				},
				{
					id: "panel",
					type: "templateRef",
					placement: { col: "2" },
					content: { source: "template", templateId: "field-panel" },
				},
				{
					id: "moon",
					type: "image",
					placement: { col: "2" },
					style: {
						imageWidth: "100%",
						labelColor: "var(--text-faint)",
					},
					content: {
						source: "literal",
						value: "Attachments/moon-phases.svg",
						label: "**Moon** — new to full",
						alt: "Moon phases from new to full",
					},
				},
				{
					id: "remote_badge",
					type: "image",
					placement: { col: "2" },
					style: {
						imageWidth: "120px",
						imageAlign: "center",
						borderRadius: "8px",
					},
					content: {
						// Deliberately an external URL, to exercise that resolution path.
						source: "literal",
						value: "https://cdn.pixabay.com/photo/2015/04/23/22/00/tree-736885_640.jpg",
						label: "_Loaded from the web_",
						alt: "A lone tree at dusk",
					},
				},

				// ── Footer: tiled SVG texture, full width ──
				{
					id: "footer",
					type: "container",
					placement: { col: "1 / -1" },
					layout: { mode: "grid", columns: ["1fr", "1fr"], gap: "8px 24px" },
					style: {
						backgroundImage: "Attachments/grid-texture.svg",
						backgroundRepeat: "repeat",
						padding: "16px 20px",
						borderRadius: "0 0 12px 12px",
						border: "1px solid var(--background-modifier-border)",
					},
					children: [
						{
							id: "recorder",
							type: "markdown",
							style: { fontSize: "14px" },
							content: {
								source: "property",
								property: "recorder",
								label: "**Recorded by**",
								fallback: "_Anonymous_",
							},
						},
						{
							id: "related",
							type: "markdown",
							style: { fontSize: "14px", textAlign: "right" },
							content: {
								source: "embed",
								target: "Reference — Seeing Scale",
								fallback: "_No reference linked_",
							},
						},
					],
				},
			],
		},
	},
];
