/**
 * Per-field help for the Selected Block inspector.
 *
 * Kept beside the inspector rather than in the README because it documents the
 * fields as they behave, not as they were designed — if a field's behavior changes,
 * this text is in the same pull as the change.
 */

import { App, Modal, Setting, setIcon, setTooltip } from "obsidian";

export interface HelpEntry {
	title: string;
	/** One or two sentences: what the field does. */
	summary: string;
	/** Anything that is not obvious from the summary. */
	details?: string[];
	/** The CSS this drives, for anyone who already knows the language. */
	css?: string;
	examples?: Array<{ code: string; note: string }>;
}

export const HELP = {
	name: {
		title: "Name",
		summary:
			"This block's identity, and the key a note uses to type its own text into " +
			"this block.",
		details: [
			"Typing is slugged automatically, so names stay safe to use unquoted in YAML. " +
				"Two blocks in one layout cannot share a name.",
			"Renaming offers to update every note using the old key when you save. Decline " +
				"and those notes fall back to the placeholder until you update them.",
		],
		examples: [
			{ code: "hero", note: "A note then writes `hero:` under `blocks:`" },
			{ code: "Hero banner", note: "Becomes `hero_banner` as you type" },
		],
	},

	type: {
		title: "Type",
		summary: "What kind of block this is.",
		details: [
			"Container holds other blocks and owns a grid. Markdown and Heading render " +
				"content. Nested layout embeds another saved layout. Divider draws a rule.",
			"Switching to or from Container rebuilds the block, because containers carry " +
				"children and a grid where the others carry content.",
		],
	},

	hideWhenEmpty: {
		title: "Hide When Empty",
		summary:
			"Leaves the block out of the note altogether when it has no content, instead " +
			"of drawing an empty box.",
		details: [
			"The block takes no space when it goes, so the blocks after it move up to " +
				"fill the gap. That is what lets one layout show three items for one note " +
				"and six for another, without a hole where the missing ones would be.",
			"A container goes once everything inside it has gone, so an entire section " +
				"can disappear when the note supplies none of its parts.",
			"The editor preview still shows these blocks, dimmed and dashed. A layout is " +
				"drawn there without a note's data, so honoring this would hide the very " +
				"blocks you are configuring.",
		],
	},

	headingLevel: {
		title: "Heading Level",
		summary: "Which HTML heading this renders as, H1 through H6.",
		details: [
			"The content renders inline inside the heading, so bold, links and other " +
				"inline markdown still work within it.",
		],
	},

	layoutMode: {
		title: "Arrange Blocks",
		css: "display",
		summary: "How this container arranges the blocks inside it.",
		details: [
			"In a grid of columns — you say how many columns and how wide each is, and " +
				"blocks fill them in order. Best when things must line up across rows.",
			"Side by side, wrapping — each block takes only the width it needs and the " +
				"line wraps when it fills. Best for a row of icons, tags or short labels, " +
				"and for any row whose length varies from note to note.",
			"One under another — no arrangement at all; blocks stack as ordinary text " +
				"does, each on its own line.",
			"Side by side makes a slot for each block that exists, so with Hide When " +
				"Empty there is no gap where a missing block would have been. A grid " +
				"declares its columns up front and keeps their gaps either way.",
		],
	},

	justify: {
		title: "Horizontal Alignment",
		css: "justify-content",
		summary:
			"Where the blocks sit along the row, which matters because each takes only " +
			"the width it needs.",
		details: [
			"Spread out pushes the first and last to the edges and divides what is left " +
				"between the rest.",
			"Only for rows. A grid's columns already account for the full width.",
		],
	},

	columnCount: {
		title: "How Many Columns",
		css: "grid-template-columns",
		summary: "How many columns this container is divided into.",
		details: [
			"Blocks fill the columns in the order they are listed, wrapping to a new row " +
				"when they run out — unless a block says which column it wants, under Where " +
				"it sits.",
			"Adding a column makes it flexible to begin with, which cannot leave a layout " +
				"looking broken the way an invented fixed width could.",
			"The list offers up to twenty. Past that, write the widths under Edit as CSS " +
				"and the builder will show every one of them.",
		],
	},

	columnWidth: {
		title: "Column Width",
		css: "grid-template-columns",
		summary: "How wide one column is, in one of four ways.",
		details: [
			"Shares the space — the column takes a portion of whatever is left after the " +
				"fixed ones. The number is its share, so 2 beside a 1 makes it twice as wide.",
			"Fixed width — always that many pixels, whatever the window does.",
			"At least this wide — never narrower than the number, and shares the leftover " +
				"space above it. Good for a sidebar that must stay readable.",
			"Fits its content — exactly as wide as what is inside it, and no wider. A row " +
				"of icons or short labels sits together instead of spreading out.",
			"With every column fitting its content, the leftover space collects at the " +
				"right-hand end, since nothing is claiming it.",
		],
	},

	columns: {
		title: "Columns",
		css: "grid-template-columns",
		summary:
			"The grid's column tracks, comma separated. One entry per column, in order.",
		details: [
			"Commas inside minmax() are safe — they do not split the track.",
			"The bookmark beside the field name offers the common column shapes, and saves " +
				"whatever you have typed as a preset of your own.",
		],
		examples: [
			{ code: "1fr", note: "Single column filling the width" },
			{ code: "2fr, 1fr", note: "Two columns, the first twice as wide" },
			{ code: "1fr, 240px", note: "Flexible main area beside a fixed sidebar" },
			{
				code: "minmax(180px, 1fr), 200px",
				note: "First column never narrower than 180px",
			},
		],
	},

	rows: {
		title: "Rows",
		css: "grid-template-rows",
		summary:
			"Fixed row tracks. Usually left empty so rows size themselves to their content.",
		details: [
			"Setting a fixed row height can clip whatever does not fit — pair it with Max " +
				"height and Overflow if content might overrun.",
		],
		examples: [
			{ code: "auto, 300px", note: "Content-sized first row, fixed second" },
		],
	},

	gap: {
		title: "Gap",
		css: "gap",
		summary:
			"Space between blocks — row for the space between rows, column for the space " +
			"between columns. Defaults to 16px when both are empty.",
		details: [
			"A bare number is taken as pixels.",
			"Fill in only one and the other becomes 0. Fill both with the same value and it " +
				"is stored as a single value.",
		],
		examples: [
			{ code: "16 / 16", note: "Equal spacing in both directions" },
			{ code: "8 / 24", note: "Tighter rows, wider columns" },
			{ code: "0 / 0", note: "Blocks flush against each other" },
		],
	},

	align: {
		title: "Vertical Alignment",
		css: "align-items",
		summary:
			"How blocks sit inside their row when the row is taller than they are.",
		details: [
			"Stretch makes every block in the row the same height, which is what you want " +
				"for side-by-side panels with backgrounds. The others let each block keep its " +
				"natural height and park it top, middle or bottom.",
		],
	},

	templateRef: {
		title: "Layout to Nest",
		summary:
			"Renders another saved layout in place, live — it follows that layout as it " +
			"changes.",
		details: [
			"The other form, “Nested layout (editable copy)”, brings the blocks in as this " +
				"layout's own instead. Copy when you want to adjust them here; link when one " +
				"change should reach every layout using it.",
			"A link's blocks belong to the other layout: they cannot be edited here, a note " +
				"cannot type into them, and clicking one in the preview selects this block. " +
				"“Replace with a copy” below hands them over to this layout for good.",
			"Nesting is capped at 10 levels, and linked layouts travel with an export so one " +
				"arrives complete in another vault.",
		],
	},

	source: {
		title: "Comes From",
		summary: "Where this block's content is read from.",
		details: [
			"Free text is typed per note, under `blocks:` in the note's fence. Property " +
				"reads a frontmatter key. Section pulls a chunk of the note's body. Embed " +
				"pulls in another note.",
			"Bound sources fall back to free text or a fixed message when they resolve to " +
				"nothing, so an incomplete note still looks intentional.",
		],
	},

	label: {
		title: "Label",
		summary:
			"An optional prefix shown before the content, written as markdown and used " +
			"exactly as typed.",
		details: [
			"Hidden entirely when the block resolves to nothing, so a missing property " +
				"leaves no orphaned label behind.",
			"Single-line values sit on one line with the label. Lists, tables, headings and " +
				"multi-line text put the label on its own line above, because they cannot " +
				"follow text on the same line and still parse.",
		],
		examples: [
			{ code: "**Name**", note: "Bold — renders as **Name** John Smith" },
			{ code: "Name", note: "Plain text, no styling added" },
			{ code: "***Name***", note: "Bold italic" },
			{ code: "**Name:**", note: "Punctuation is yours to add" },
		],
	},

	property: {
		title: "Property Name",
		summary: "The frontmatter key to read from whichever note the layout renders in.",
		details: [
			"A YAML list renders as a markdown list rather than a run-on line. Nested " +
				"objects render as a JSON code block.",
			"A key that is missing, empty, or an empty list counts as absent and triggers " +
				"the fallback below.",
		],
		examples: [
			{ code: "title", note: "A single value" },
			{ code: "ingredients", note: "A YAML list, rendered as a bulleted list" },
		],
	},

	section: {
		title: "Heading",
		summary:
			"Pulls everything under a heading in the note's body, up to the next heading " +
			"of the same or higher level.",
		details: [
			"Matched on the heading's text, ignoring case, and written without the #.",
			"Because the whole section is rendered as markdown, other plugins' code blocks " +
				"inside it work normally — dataview, charts and tasks all run.",
		],
		examples: [
			{ code: "Method", note: "Pulls everything under `## Method`" },
		],
	},

	embed: {
		title: "Note or Block to Embed",
		summary:
			"Renders an Obsidian embed. Whatever you would put inside ![[…]] goes here.",
		examples: [
			{ code: "Some Note", note: "The whole note" },
			{ code: "Some Note#Heading", note: "One section of it" },
			{ code: "Some Note#^blockid", note: "A single block" },
			{ code: "diagram.png", note: "An image" },
		],
	},

	fallback: {
		title: "If Empty, Fall Back To",
		summary: "What to show when the bound source resolves to nothing.",
		details: [
			"Free text falls back to whatever the note typed for this block, then to the " +
				"default text below. A fixed message shows the same words in every note. " +
				"Nothing leaves the block empty.",
		],
	},

	fallbackText: {
		title: "Fallback Text",
		summary: "The fixed message shown when the bound source is empty. Markdown works.",
		examples: [
			{ code: "_Not set_", note: "Italic, quiet — reads as deliberate" },
			{ code: "—", note: "An em dash holds the space without saying anything" },
		],
	},

	defaultText: {
		title: "Default Text",
		summary:
			"Content carried by the layout itself, shown until a note supplies its own.",
		details: [
			"A note's own text for this block always wins. Useful for boilerplate that is " +
				"usually right but occasionally overridden.",
		],
	},

	placeholder: {
		title: "Placeholder",
		summary:
			"A grayed hint shown in place of an empty block, so the structure stays visible " +
			"while authoring.",
		details: [
			"It is a hint, not content — it never counts as the block having something in it.",
		],
		examples: [{ code: "Headline / hero image…", note: "Says what belongs here" }],
	},

	pageAlign: {
		title: "Position on the Page",
		summary: "Where the whole layout sits across the width of the note.",
		css: "margin",
		details: [
			"Only visible once the layout is narrower than the note. A layout that fills " +
				"the width has nowhere to move, so set a width limit on this block first.",
			"Centered is the default, and is stored as nothing — a layout that has never " +
				"been touched still centers.",
		],
	},

	placementCol: {
		title: "Column",
		css: "grid-column",
		summary: "Which column of the parent grid this block starts in.",
		details: [
			"The choices come from the parent container's own Columns setting, so adding a " +
				"column there adds it here.",
			"Automatic lets the grid drop the block into the next free slot, which is right " +
				"for most blocks — set a column only when the order matters.",
			"Full width spans every column however many there are, so it survives the parent " +
				"gaining or losing one.",
		],
	},

	placementSpan: {
		title: "Width",
		css: "grid-column",
		summary: "How many columns the block covers, counting from the one it starts in.",
		details: [
			"Only offered when the block sits in a specific column: Automatic and Full width " +
				"already say how much room they take.",
			"The list stops at the last column, so a block starting in column 2 of a " +
				"three-column grid can be at most two columns wide.",
		],
	},

	placementRow: {
		title: "Row",
		css: "grid-row",
		summary: "Which row of the parent grid this block occupies.",
		details: ["Leave empty unless you are deliberately placing blocks out of order."],
		examples: [
			{ code: "1", note: "The first row" },
			{ code: "1 / 3", note: "Span the first two rows" },
		],
	},

	background: {
		title: "Background",
		css: "background",
		summary:
			"The block's background color. Click the swatch to pick one with an opacity " +
			"slider, or type any CSS background value.",
		details: [
			"Obsidian's CSS variables keep a layout theme-aware in both light and dark, " +
				"where a hard-coded color will look wrong in one of them.",
			"A partly transparent background lets a parent's color or image show through — " +
				"which is how you tint a panel sitting on a photo.",
			"The field takes full CSS backgrounds too, gradients included; the picker only " +
				"writes flat colors.",
		],
		examples: [
			{ code: "var(--background-secondary)", note: "Follows the theme" },
			{ code: "#00000066", note: "Black at 40% — a scrim over a photo" },
			{ code: "transparent", note: "No background" },
		],
	},

	color: {
		title: "Text Color",
		css: "color",
		summary:
			"Any CSS color. Click the swatch to pick one with an opacity slider, or type " +
			"a value directly.",
		details: [
			"The picker writes hex — #ff8800, or #ff880080 when opacity is below full. Any " +
				"other notation you type is kept exactly as written.",
			"A theme variable beats a fixed color for text that has to stay readable in " +
				"both light and dark mode.",
		],
		examples: [
			{ code: "var(--text-muted)", note: "Quieter than body text, follows the theme" },
			{ code: "#ff8800", note: "A fixed color" },
			{ code: "#ffffffcc", note: "White at 80% — useful over a photo" },
			{ code: "rgb(255 136 0 / 0.5)", note: "Also accepted" },
		],
	},

	labelColor: {
		title: "Label Color",
		summary:
			"Colors the block's label independently of its value. Leave empty and the " +
			"label takes the block's own text color.",
		details: [
			"This is what makes a label read as a field name rather than as part of the " +
				"sentence — a muted label beside full-strength text is the usual pairing.",
			"Applies to labels on every block type, including an image block's caption.",
			"Only visible on blocks that have a Label set, in the Content section above.",
		],
		examples: [
			{ code: "var(--text-faint)", note: "Quiet, follows the theme" },
			{ code: "var(--text-accent)", note: "The theme's accent" },
			{ code: "#ffffff99", note: "White at 60% — for labels over a photo" },
		],
	},

	padding: {
		title: "Padding",
		css: "padding",
		summary:
			"Space between the block's edge and its content, one box per side. Leave all " +
			"four empty for none.",
		details: [
			"A bare number is taken as pixels — typing 12 stores 12px. Any other unit, or a percentage, is kept exactly as typed.",
			"A side left blank while others are filled counts as 0 — a CSS shorthand cannot " +
				"say “unset” for one side alone.",
			"Other units still work if you type them, but the fields and the shipped layouts " +
				"all speak pixels.",
		],
		examples: [
			{ code: "12 in all four", note: "Even padding, stored as one value" },
			{ code: "12 / 16 / 12 / 16", note: "Tighter top and bottom" },
			{ code: "0 / 0 / 16 / 0", note: "Space beneath only" },
		],
	},

	imageFile: {
		title: "Image",
		summary:
			"The picture this block shows. Pick one from the vault, or type a path or an " +
			"external URL.",
		details: [
			"Raster formats and SVG both work — png, jpg, gif, webp, avif, bmp, svg.",
			"A bare filename resolves the same way it would inside a wikilink, so the full " +
				"folder path is rarely needed.",
			"A note can supply its own picture for this block through its blocks: list, the " +
				"same as any free-text block.",
			"This is content, not decoration: it paints above the block's background image " +
				"rather than replacing it, so the two can be combined.",
		],
		examples: [
			{ code: "Attachments/cover.jpg", note: "A file in the vault" },
			{ code: "[[cover.png]]", note: "A wikilink — the brackets are stripped" },
			{ code: "https://example.com/photo.jpg", note: "An external image" },
		],
	},

	imageProperty: {
		title: "Property Name",
		summary:
			"A frontmatter key naming the picture, so each note brings its own while the " +
			"layout stays the same.",
		details: [
			"The value can be a path or a wikilink — Obsidian writes a wikilink when you " +
				"drag a file into a property, and both forms work here.",
			"When the property is missing, the fallback image below is used.",
		],
		examples: [
			{ code: "cover", note: "Reads the note's cover: property" },
			{ code: "banner", note: "Reads banner:, as several themes already use" },
		],
	},

	alt: {
		title: "Alt Text",
		summary:
			"Describes the picture for screen readers, and appears in its place if the file " +
			"cannot be found.",
		details: [
			"Leave it empty only for images that are purely decorative — a description that " +
				"repeats a nearby caption is worse than none.",
		],
	},

	imageSize: {
		title: "Picture Size",
		css: "width / height",
		summary:
			"Width and height of the picture itself. Leave both empty and it keeps its own " +
			"proportions, never wider than the block.",
		details: [
			"A bare number is taken as pixels; percentages and other units are kept as typed.",
			"Setting only one keeps the aspect ratio. Setting both fixes the box exactly, " +
				"which is where Picture fit starts to matter — without a fit, the picture " +
				"distorts to fill it.",
		],
		examples: [
			{ code: "100% / —", note: "Full width, height follows" },
			{ code: "— / 200px", note: "Fixed height, width follows" },
			{ code: "100% / 200px", note: "A banner strip — pair with Cover" },
		],
	},

	imageFit: {
		title: "Picture Fit",
		css: "object-fit",
		summary: "How the picture fills its box when you have fixed both width and height.",
		details: [
			"Has no visible effect until both sizes are set — with only one, the picture " +
				"already keeps its proportions.",
			"Cover fills the box and crops the overflow, which is what you want for a banner. " +
				"Contain shows the whole picture and leaves gaps at the sides.",
		],
	},

	imagePosition: {
		title: "Picture Position",
		css: "object-position",
		summary: "Which part of the picture survives when Cover crops it.",
		details: [
			"Only matters alongside Cover or None. Top is often right for photographs of " +
				"people, whose faces sit above the middle.",
		],
	},

	imageRecolor: {
		title: "Recolor",
		summary:
			"Paints an SVG in one color, whatever colors it was drawn with. Available for " +
			"SVG pictures only.",
		css: "mask-image",
		details: [
			"The shape is used as a stencil and the color painted through it, so anything " +
				"with more than one color is flattened to a silhouette — right for a mark or " +
				"an interface icon, wrong for an illustration.",
			"A theme color keeps it right in both light and dark mode, where a fixed color " +
				"can only ever suit one of them.",
			"A picture bound to a property is left available, since what it will be is not " +
				"known until the note is rendered. Recoloring is ignored for anything that " +
				"turns out not to be an SVG.",
		],
	},

	imageAlign: {
		title: "Picture Alignment",
		css: "margin",
		summary:
			"Where the picture sits horizontally when it is narrower than its block.",
		details: [
			"Does nothing at full width. Center is the usual choice for a picture given a " +
				"fixed pixel width inside a wider column.",
		],
	},

	backgroundImage: {
		title: "Background Image",
		css: "background-image",
		summary:
			"An image painted behind the block's content. Use the picker to choose one " +
			"from the vault, or type a path or an external URL.",
		details: [
			"The vault path is what gets saved, not a resolved link — Obsidian's internal " +
				"image URLs are only valid for the current session, so the path is resolved " +
				"fresh on every render.",
			"A bare filename resolves the same way it would inside a wikilink, so you rarely " +
				"need the full folder path.",
			"Exporting a layout does not carry the image file with it. In another vault the " +
				"path will not resolve and the block simply renders without a background.",
			"Text over a photo often needs help: set a Text color, or pick an image with a " +
				"quiet area where the text sits.",
		],
		examples: [
			{ code: "Attachments/paper.jpg", note: "A file in the vault" },
			{ code: "texture.png", note: "A bare filename, resolved like a wikilink" },
			{ code: "https://example.com/bg.jpg", note: "An external image" },
		],
	},

	backgroundSize: {
		title: "Image Size",
		css: "background-size",
		summary: "How the image fills the block.",
		details: [
			"Cover fills the block completely and crops whatever overflows — right for " +
				"photos. Contain fits the whole image inside, which may leave gaps at the " +
				"sides. Original size uses the file's own dimensions, and is what you want " +
				"for a repeating texture. Stretch distorts the image to fit exactly.",
		],
	},

	backgroundPosition: {
		title: "Image Position",
		css: "background-position",
		summary: "Which part of the image stays visible when it is cropped.",
		details: [
			"Only has a visible effect when the image is larger than the block — with Cover, " +
				"this chooses what survives the crop.",
		],
	},

	backgroundDim: {
		title: "Dim Image",
		summary:
			"Lays a flat wash over the image so text on top stays readable. 0 leaves the " +
			"image untouched.",
		details: [
			"This dims the picture only — not the block's own text, which is what would " +
				"happen if the whole block were made transparent instead.",
			"The wash always covers the whole block, even when the image itself is set to " +
				"Contain or Show once and does not reach the edges.",
			"30–50 is usually enough to hold body text over a busy photo.",
		],
	},

	backgroundDimTone: {
		title: "Dim Toward",
		summary: "Whether the wash darkens the image or washes it out.",
		details: [
			"Dark for light text over the image, light for dark text. Which one you need " +
				"depends on your text color, not on the reader's theme — the image does not " +
				"change between light and dark mode, so neither should the wash.",
		],
	},

	backgroundRepeat: {
		title: "Image Repeat",
		css: "background-repeat",
		summary: "Whether the image tiles to fill the block.",
		details: [
			"CSS tiles by default, which suits a small texture and almost never suits a " +
				"photo. Show once with Cover is the usual pairing for a photographic " +
				"background.",
		],
	},

	borderWidth: {
		title: "Border Width",
		css: "border-width",
		summary: "How thick the border is, on all four sides.",
		details: [
			"A bare number is taken as pixels — 1 and 1px are the same thing.",
			"Border style is what switches a border on — CSS draws nothing without one. A " +
				"width alone, with style still None, shows no border.",
		],
		examples: [
			{ code: "1px", note: "A hairline rule" },
			{ code: "2px", note: "Deliberately visible" },
		],
	},

	borderStyle: {
		title: "Border Style",
		css: "border-style",
		summary: "The line's style. None removes the border entirely.",
		details: [
			"Dashed reads as provisional, which is useful for placeholder panels you intend " +
				"to fill in later.",
		],
	},

	borderColor: {
		title: "Border Color",
		css: "border-color",
		summary:
			"Any CSS color. Click the swatch to pick one with an opacity slider, or type " +
			"a value directly.",
		details: [
			"A translucent border is a good way to edge a panel over a photo without a hard " +
				"line — try white at 20–30%.",
		],
		examples: [
			{
				code: "var(--background-modifier-border)",
				note: "The theme's own divider color",
			},
			{ code: "var(--text-faint)", note: "Quieter still" },
		],
	},

	borderRadius: {
		title: "Corner Radius",
		css: "border-radius",
		summary: "How rounded each corner is, clockwise from the top left.",
		details: [
			"A bare number is taken as pixels, so 8 and 8px are the same thing here.",
			"Rounding only some corners is what makes a panel look attached to what is above " +
				"or below it.",
		],
		examples: [
			{ code: "8px in all four", note: "An evenly rounded panel" },
			{ code: "8px / 8px / 0 / 0", note: "Rounded top, square bottom" },
			{ code: "50% in all four", note: "A circle, if the block is square" },
		],
	},

	fontSize: {
		title: "Font Size",
		css: "font-size",
		summary:
			"Size of this block's text. Left empty, it inherits whatever the note around " +
			"it is using.",
		details: [
			"A bare number is taken as pixels. Other units still work if you type them — " +
				"em scales with the surrounding text, where px does not.",
		],
		examples: [
			{ code: "14", note: "Body text" },
			{ code: "12", note: "Quieter than its surroundings" },
			{ code: "32", note: "Headline scale" },
		],
	},

	fontFamily: {
		title: "Font Family",
		css: "font-family",
		summary:
			"Any CSS font stack. The bookmark beside the field name offers Obsidian's own " +
			"font variables, which respect whatever fonts the reader has chosen, and every " +
			"font imported into this vault.",
		details: [
			"Import a font under Settings → Layout Forge → Fonts. It is saved in the vault, " +
				"so it works on every device the vault syncs to, and a layout using it " +
				"carries the font file when exported.",
			"A font named but not imported is a gamble on the reader having it installed — " +
				"always end a custom stack with a generic family so there is something to " +
				"fall back to.",
		],
		examples: [
			{ code: "var(--font-text)", note: "The reading font" },
			{ code: "var(--font-monospace)", note: "For code-like content" },
			{ code: "Iowan Old Style, Georgia, serif", note: "A stack with fallbacks" },
		],
	},

	fontWeight: {
		title: "Font Weight",
		css: "font-weight",
		summary:
			"How heavy the block's text is. Bold markdown inside the block still goes " +
			"bolder; this sets where it starts from.",
		details: [
			"This is how a family's in-between weights are reached — Medium and Semibold " +
				"have no markdown of their own. A font imported with those files uses them.",
			"Asking for a weight the font does not have uses the nearest one it does, and " +
				"a font with only one file may be thickened by the browser instead.",
		],
		examples: [
			{ code: "500", note: "Medium" },
			{ code: "600", note: "Semibold — a quieter bold for labels" },
		],
	},

	fontStyle: {
		title: "Italic",
		css: "font-style",
		summary: "Sets the whole block in italic, or keeps it upright.",
		details: [
			"A font imported with an italic file uses it. One without is slanted by the " +
				"browser, which reads as a poorer imitation.",
			"Upright is for undoing an italic the block would otherwise inherit.",
		],
	},

	textAlign: {
		title: "Text Align",
		css: "text-align",
		summary: "How text sits horizontally inside the block.",
		details: [
			"Inherit takes whatever the surrounding note or a parent block already does, " +
				"which is usually what you want for body text.",
			"Justified spreads lines to both edges. It reads well in narrow newspaper-style " +
				"columns and badly in wide ones, where it opens rivers of white space.",
		],
	},

	minHeight: {
		title: "Min Height",
		css: "min-height",
		summary:
			"Floor for the block's height. Useful to stop an empty block collapsing to " +
			"nothing.",
		examples: [{ code: "48", note: "Holds its space when empty" }],
	},

	maxHeight: {
		title: "Max Height",
		css: "max-height",
		summary: "Ceiling for the block's height.",
		details: [
			"Setting this alone would clip whatever does not fit, so Overflow switches to " +
				"Scroll automatically unless you choose otherwise.",
		],
		examples: [{ code: "420px", note: "A long sidebar that scrolls on its own" }],
	},

	overflow: {
		title: "Overflow",
		css: "overflow",
		summary: "What happens to content taller than the block.",
		details: [
			"Automatic scrolls when a Max height is set and otherwise leaves it alone. " +
				"Show anyway lets content spill out. Clip cuts it off. Scroll always scrolls.",
		],
	},

	textColumns: {
		title: "Text Columns",
		css: "column-count",
		summary:
			"Flows this one block's text into newspaper-style columns, filling one before " +
			"the next.",
		details: [
			"Different from the grid's columns, which place separate blocks side by side. " +
				"This splits a single block's own text.",
		],
	},
} satisfies Record<string, HelpEntry>;

export type HelpKey = keyof typeof HELP;

class HelpModal extends Modal {
	constructor(app: App, private entry: HelpEntry) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.entry.title);
		this.contentEl.addClass("lf-help");

		this.contentEl.createEl("p", { text: this.entry.summary });
		for (const paragraph of this.entry.details ?? []) {
			this.contentEl.createEl("p", { cls: "lf-help-detail", text: paragraph });
		}

		if (this.entry.css) {
			this.contentEl.createEl("p", {
				cls: "lf-help-css",
				text: `Sets the CSS ${this.entry.css}.`,
			});
		}

		if (!this.entry.examples?.length) return;

		this.contentEl.createEl("p", { cls: "lf-help-examples-title", text: "Examples" });
		const list = this.contentEl.createEl("ul", { cls: "lf-help-examples" });
		for (const example of this.entry.examples) {
			const item = list.createEl("li");
			item.createEl("code", { text: example.code });
			item.createSpan({ cls: "lf-help-note", text: ` — ${example.note}` });
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/**
 * Adds a "?" beside a setting's name that opens its help.
 *
 * `hint` is the one-line description that used to sit under the field name. Sixty
 * fields each carrying a line of grey text turned the panel into a wall, so it moved
 * onto this icon: hover for the hint, click for the full entry.
 */
export function addHelpIcon(
	app: App,
	setting: Setting,
	key: HelpKey,
	hint?: string
): void {
	const entry = HELP[key];
	const button = setting.nameEl.createSpan({
		cls: "lf-help-icon",
		attr: { role: "button", tabindex: "0", "aria-label": `About ${entry.title}` },
	});
	setIcon(button, "help-circle");
	setTooltip(button, hint ?? entry.summary, { delay: 250 });

	const open = (evt: Event): void => {
		// The row itself is clickable in places — do not let this bubble into it.
		evt.stopPropagation();
		evt.preventDefault();
		new HelpModal(app, entry).open();
	};

	button.addEventListener("click", open);
	button.addEventListener("keydown", (evt) => {
		if (evt.key === "Enter" || evt.key === " ") open(evt);
	});
}
