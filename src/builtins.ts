import { LayoutTemplate, SCHEMA_VERSION } from "./types";

/**
 * Shipped example layouts.
 *
 * These exist to be taken apart. Between them they exercise every feature the
 * renderer has: grid tracks and spans, nesting by reference, all four content
 * sources, all three fallback modes, labels with their own color, per-side spacing,
 * a dimmed photo background, a tiling single-color texture, image blocks bound to a
 * property, and multi-column text flow.
 *
 * Images live in Attachments/: three photographs, one full-color SVG plate, and a
 * set of single-color SVGs — a leaf mark, a tiling rule, and six interface icons in
 * Attachments/icons/ shown at their real 24px size. One block deliberately loads from
 * the web, to exercise that path too.
 *
 * Section-bound blocks fall back to free text, so "Fold section sources into the
 * layout block" works on them without changing the layout first.
 *
 * The taxonomy panel exists twice over: as its own layout, and copied into Species
 * Card. Copying is what the editor offers now — the copy is editable in place and a
 * note can type into its blocks, neither of which is true of a live reference.
 */
export const BUILTIN_TEMPLATES: LayoutTemplate[] = [
	{
		id: "taxonomy-panel",
		name: "Taxonomy Panel",
		schemaVersion: SCHEMA_VERSION,
		description:
			"Nested by reference from Species Card. Labelled rows bound to properties, " +
			"each with its own fallback, under a single-color mark.",
		root: {
			id: "tp_root",
			type: "container",
			layout: { mode: "grid", columns: ["1fr"], gap: "6px" },
			style: {
				background: "var(--background-secondary)",
				padding: "14px 16px",
				borderRadius: "10px",
				border: "1px solid var(--background-modifier-border)",
				labelColor: "var(--text-faint)",
			},
			children: [
				{
					id: "mark",
					type: "image",
					// Single-color SVG: one fill, so it reads as a mark rather than a picture.
					style: { imageWidth: "52px", imageAlign: "center" },
					content: {
						source: "literal",
						value: "Attachments/leaf-mark.svg",
						alt: "Leaf mark",
					},
				},
				{
					id: "panel_title",
					type: "heading",
					level: 4,
					style: { textAlign: "center", padding: "0 0 4px 0" },
					content: { source: "literal", value: "Taxonomy" },
				},
				{
					id: "family",
					type: "markdown",
					content: {
						source: "property",
						property: "family",
						label: "**Family**",
						fallback: "_Unplaced_",
					},
				},
				{
					id: "binomial",
					type: "markdown",
					style: { fontFamily: "var(--font-monospace)" },
					content: {
						source: "property",
						property: "binomial",
						label: "**Binomial**",
						fallback: "_Not yet named_",
					},
				},
				{
					id: "habit",
					type: "markdown",
					content: {
						source: "property",
						property: "habit",
						label: "**Habit**",
						// Falls back to whatever this note types for the block.
						fallback: "literal",
						value: "_Not recorded_",
					},
				},
				{
					id: "companions",
					type: "markdown",
					style: { fontSize: "13px", color: "var(--text-muted)" },
					content: {
						source: "property",
						property: "companions",
						// A YAML list renders as a list, so the label takes its own line.
						label: "**Growing with**",
						fallback: "_Nothing noted_",
					},
				},
			],
		},
	},

	{
		id: "species-card",
		name: "Species Card",
		schemaVersion: SCHEMA_VERSION,
		description:
			"The full showcase: dimmed habitat photo, two-column account, a taxonomy panel " +
			"copied in from another layout, property-bound specimen image, textured footer.",
		root: {
			id: "sc_root",
			type: "container",
			layout: {
				mode: "grid",
				columns: ["minmax(0, 2fr)", "minmax(220px, 1fr)"],
				gap: "20px",
			},
			children: [
				// ── Hero: full width, photograph dimmed so white type holds ──
				{
					id: "hero",
					type: "container",
					placement: { col: "1 / -1" },
					layout: { mode: "grid", columns: ["1fr"], gap: "6px" },
					style: {
						backgroundImage: "Attachments/habitat-ridge.jpg",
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
								value: "Unnamed specimen",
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
				// ── Field marks: a row of single-color UI icons at interface size ──
				//
				// Arranged side by side rather than on a six-column grid: each mark takes
				// only the width it needs, and a note showing fewer of them leaves no gaps
				// where the others would have been.
				{
					id: "marks",
					type: "container",
					placement: { col: "1" },
					layout: {
						mode: "row",
						gap: "4px 8px",
						align: "start",
						justify: "space-between",
					},
					style: {
						padding: "4px 0 8px 0",
						border: "1px solid var(--background-modifier-border)",
						borderRadius: "8px",
					},
					children: [
					{
						id: "mark_site",
						type: "image",
						style: {
							imageWidth: "24px",
							imageAlign: "center",
							textAlign: "center",
							labelColor: "var(--text-faint)",
							fontSize: "12px",
						},
						content: {
							source: "literal",
							value: "Attachments/icons/icon-map-pin.svg",
							label: "Site",
							alt: "Location pin",
						},
					},
					{
						id: "mark_date",
						type: "image",
						style: {
							imageWidth: "24px",
							imageAlign: "center",
							textAlign: "center",
							labelColor: "var(--text-faint)",
							fontSize: "12px",
						},
						content: {
							source: "literal",
							value: "Attachments/icons/icon-calendar.svg",
							label: "Date",
							alt: "Calendar",
						},
					},
					{
						id: "mark_height",
						type: "image",
						style: {
							imageWidth: "24px",
							imageAlign: "center",
							textAlign: "center",
							labelColor: "var(--text-faint)",
							fontSize: "12px",
						},
						content: {
							source: "literal",
							value: "Attachments/icons/icon-ruler.svg",
							label: "Height",
							alt: "Ruler",
						},
					},
					{
						id: "mark_aspect",
						type: "image",
						style: {
							imageWidth: "24px",
							imageAlign: "center",
							textAlign: "center",
							labelColor: "var(--text-faint)",
							fontSize: "12px",
						},
						content: {
							source: "literal",
							value: "Attachments/icons/icon-sun.svg",
							label: "Aspect",
							alt: "Sun",
						},
					},
					{
						id: "mark_moisture",
						type: "image",
						style: {
							imageWidth: "24px",
							imageAlign: "center",
							textAlign: "center",
							labelColor: "var(--text-faint)",
							fontSize: "12px",
						},
						content: {
							source: "literal",
							value: "Attachments/icons/icon-droplet.svg",
							label: "Moisture",
							alt: "Droplet",
						},
					},
					{
						id: "mark_plates",
						type: "image",
						style: {
							imageWidth: "24px",
							imageAlign: "center",
							textAlign: "center",
							labelColor: "var(--text-faint)",
							fontSize: "12px",
						},
						content: {
							source: "literal",
							value: "Attachments/icons/icon-camera.svg",
							label: "Plates",
							alt: "Camera",
						},
					},
					],
				},

				{
					id: "account",
					type: "markdown",
					placement: { col: "1" },
					// Newspaper flow inside one block — distinct from the grid's columns.
					style: { textColumns: 2 },
					content: {
						source: "section",
						heading: "Account",
						// Free text, so folding the section into the fence works cleanly.
						fallback: "literal",
						value: "_Add an `## Account` heading, or type into this block._",
					},
				},
				{
					id: "calendar",
					type: "image",
					placement: { col: "1" },
					// Full-color SVG: five hues, and crisp at any width.
					style: {
						imageWidth: "100%",
						labelColor: "var(--text-faint)",
						padding: "4px 0 0 0",
					},
					content: {
						source: "literal",
						value: "Attachments/bloom-calendar.svg",
						label: "**Season** — leaf, flower, seed, dormant",
						alt: "Flowering calendar across twelve months",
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
						labelColor: "var(--text-faint)",
					},
					content: {
						source: "literal",
						value: "Attachments/plate-autumn.jpg",
						label: "**Plate II** — the same stand in October",
						alt: "Autumn leaves in close-up",
						placeholder: "Pick a plate…",
					},
				},

				// ── Sidebar ──
				{
					id: "specimen",
					type: "image",
					placement: { col: "2" },
					style: {
						imageWidth: "100%",
						imageFit: "cover",
						borderRadius: "10px",
						imageAlign: "center",
					},
					content: {
						// Each note brings its own; the literal below is the fallback.
						source: "property",
						property: "specimen",
						value: "Attachments/fallback-leaf.jpg",
						fallback: "literal",
						alt: "Specimen photograph",
					},
				},
				// Copied in from Taxonomy Panel rather than linked: these are Species
				// Card's own blocks now, editable here and able to take a note's text.
				{
					id: "panel",
					type: "container",
					placement: { col: "2" },
					layout: { mode: "grid", columns: ["1fr"], gap: "6px" },
					style: {
						background: "var(--background-secondary)",
						padding: "14px 16px",
						borderRadius: "10px",
						border: "1px solid var(--background-modifier-border)",
						labelColor: "var(--text-faint)",
					},
					children: [
						{
							id: "mark",
							type: "image",
							style: { imageWidth: "52px", imageAlign: "center" },
							content: {
								source: "literal",
								value: "Attachments/leaf-mark.svg",
								alt: "Leaf mark",
							},
						},
						{
							id: "panel_title",
							type: "heading",
							level: 4,
							style: { textAlign: "center", padding: "0 0 4px 0" },
							content: { source: "literal", value: "Taxonomy" },
						},
						{
							id: "family",
							type: "markdown",
							content: {
								source: "property",
								property: "family",
								label: "**Family**",
								fallback: "_Unplaced_",
							},
						},
						{
							id: "binomial",
							type: "markdown",
							style: { fontFamily: "var(--font-monospace)" },
							content: {
								source: "property",
								property: "binomial",
								label: "**Binomial**",
								fallback: "_Not yet named_",
							},
						},
						{
							id: "habit",
							type: "markdown",
							content: {
								source: "property",
								property: "habit",
								label: "**Habit**",
								// Falls back to whatever this note types for the block.
								fallback: "literal",
								value: "_Not recorded_",
							},
						},
						{
							id: "companions",
							type: "markdown",
							style: { fontSize: "13px", color: "var(--text-muted)" },
							content: {
								source: "property",
								property: "companions",
								label: "**Growing with**",
								fallback: "_Nothing noted_",
							},
						},
					],
				},
				{
					id: "remote_badge",
					type: "image",
					placement: { col: "2" },
					style: {
						imageWidth: "120px",
						imageAlign: "center",
						borderRadius: "8px",
						labelColor: "var(--text-faint)",
					},
					content: {
						// Deliberately an external URL, to exercise that resolution path.
						source: "literal",
						value:
							"https://cdn.pixabay.com/photo/2015/04/19/08/32/marguerite-729510_640.jpg",
						label: "_Loaded from the web_",
						alt: "A daisy in close-up",
					},
				},

				// ── Footer: tiling single-color texture, full width ──
				{
					id: "footer",
					type: "container",
					placement: { col: "1 / -1" },
					layout: { mode: "grid", columns: ["1fr", "1fr"], gap: "8px 24px" },
					style: {
						backgroundImage: "Attachments/rule-texture.svg",
						backgroundRepeat: "repeat",
						padding: "16px 20px",
						borderRadius: "0 0 12px 12px",
						border: "1px solid var(--background-modifier-border)",
						labelColor: "var(--text-faint)",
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
							id: "reference",
							type: "markdown",
							style: { fontSize: "14px", textAlign: "right" },
							content: {
								source: "embed",
								target: "Reference — Abundance Scale",
								fallback: "_No reference linked_",
							},
						},
					],
				},
			],
		},
	},
];
