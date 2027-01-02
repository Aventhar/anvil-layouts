/**
 * Per-field help for the Selected block inspector.
 *
 * Kept beside the inspector rather than in the README because it documents the
 * fields as they behave, not as they were designed — if a field's behavior changes,
 * this text is in the same pull as the change.
 */

import { App, Setting } from "obsidian";
import { HelpEntry, addHelpIcon as addKitHelpIcon } from "../kit";

export type { HelpEntry };

export const HELP = {
	name: {
		title: "Name",
		summary:
			"This block's identity, and the key a note uses to type its own text into " +
			"this block.",
		details: [
			"Typing is slugged automatically, so names stay safe to use unquoted in YAML. " +
				"Two blocks in one layout can't share a name.",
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
		title: "Hide when empty",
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

	byValue: {
		title: "Style by value",
		summary:
			"Rules that restyle this block, or hide it, depending on what its text says.",
		details: [
			"Each rule names a word and what to do when the block's text is that word: " +
				"change its colors, or leave the block out. The first rule that matches " +
				"wins, and text no rule matches keeps the block's own style.",
			"Matching ignores capitals, the space around the text, and bold or link " +
				"markup around it — Rare, RARE, **Rare** and [[Rare]] all match a rule " +
				"for rare.",
			"With One block per list item, each copy is matched on its own item, so one " +
				"trait in a row can stand out from the rest.",
		],
		examples: [
			{ code: "Uncommon → orange background", note: "A PF2e rarity pill" },
			{ code: "Common → hide", note: "Keep the property, show nothing" },
		],
	},

	ruleIs: {
		title: "When the text is",
		summary: "The word this rule looks for. It must be the block's whole text.",
		details: [
			"Capitals and the space around it don't matter. A rule left empty matches " +
				"nothing.",
		],
	},

	ruleThen: {
		title: "Then",
		summary: "What happens when the text matches: new colors, or no block at all.",
		details: [
			"Hide leaves the block out as Hide when empty does, so the blocks after it " +
				"move up. The editor preview still shows it, dimmed and dashed.",
		],
	},

	ruleBackground: {
		title: "Background",
		summary: "The background when this rule matches, in place of the block's own.",
		details: ["Leave it empty to keep the block's background."],
	},

	ruleColor: {
		title: "Text color",
		summary: "The text color when this rule matches, in place of the block's own.",
		details: ["Leave it empty to keep the block's text color."],
	},

	ruleBorderColor: {
		title: "Border color",
		summary: "The border's color when this rule matches.",
		details: [
			"Only the color changes; the width and style stay the block's own. A block " +
				"with no border gets none from this.",
		],
	},

	headingLevel: {
		title: "Heading level",
		summary: "Which HTML heading this renders as, H1 through H6.",
		details: [
			"The content renders inline inside the heading, so bold, links and other " +
				"inline markdown still work within it.",
		],
	},

	layoutMode: {
		title: "Arrange blocks",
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
		title: "Horizontal alignment",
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
		title: "How many columns",
		css: "grid-template-columns",
		summary: "How many columns this container is divided into.",
		details: [
			"Blocks fill the columns in the order they are listed, wrapping to a new row " +
				"when they run out — unless a block says which column it wants, under Where " +
				"it sits.",
			"Adding a column makes it flexible to begin with, which can't leave a layout " +
				"looking broken the way an invented fixed width could.",
			"The list offers up to twenty. Past that, write the widths under Grid CSS " +
				"and the builder will show every one of them.",
		],
	},

	columnWidth: {
		title: "Column width",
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
			"Commas inside minmax() are safe — they don't split the track.",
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
			"Setting a fixed row height can clip whatever doesn't fit — pair it with Max " +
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
		title: "Vertical alignment",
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
		title: "Layout to nest",
		summary:
			"Renders another saved layout in place, live — it follows that layout as it " +
			"changes.",
		details: [
			"The other form, “Nested layout (editable copy)”, brings the blocks in as this " +
				"layout's own instead. Copy when you want to adjust them here; link when one " +
				"change should reach every layout using it.",
			"A link's blocks belong to the other layout: they can't be edited here, a note " +
				"can't type into them, and clicking one in the preview selects this block. " +
				"“Replace with a copy” below hands them over to this layout for good.",
			"Nesting is capped at 10 levels, and linked layouts travel with an export so one " +
				"arrives complete in another vault.",
		],
	},

	source: {
		title: "Comes from",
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
				"multi-line text put the label on its own line above, because they can't " +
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
		title: "Property name",
		summary: "The frontmatter key to read from whichever note the layout renders in.",
		details: [
			"A YAML list renders as a markdown list unless List in a line is set. Nested " +
				"objects render as a JSON code block.",
			"A key that is missing, empty, or an empty list counts as absent and triggers " +
				"the fallback below.",
			"A dot reaches inside a group: saves.fort reads fort from a saves property " +
				"written as saves: { fort: 5, ref: 10 }. Suggestions list these paths too.",
			"Capitals don't matter: level reads a property named Level. A name with the " +
				"same capitals comes first when a note has both.",
		],
		examples: [
			{ code: "title", note: "A single value" },
			{ code: "saves.fort", note: "One value inside a group" },
			{ code: "ingredients", note: "A YAML list, rendered as a bulleted list" },
		],
	},

	eachItem: {
		title: "One block per item",
		summary:
			"When the property is a list, draws this block once for each item instead of " +
			"once with a bulleted list.",
		details: [
			"Every copy has this block's styling and its label, and sits where the block " +
				"would: side by side in a row, one under another in a stack. Three items " +
				"draw three copies and twelve draw twelve, with no slots to set up in advance.",
			"A single value rather than a list draws the block once, as usual. An empty or " +
				"missing list counts as absent, so the fallback and Hide when empty apply.",
			"On a picture block, a list of pictures draws one picture per item.",
			"The layout still has one block, so clicking any copy in the preview selects it.",
		],
		examples: [
			{ code: "traits: [Animal, Spider]", note: "Two copies: Animal, then Spider" },
		],
	},

	listBetween: {
		title: "List in a line",
		summary:
			"When the property is a list, shows its items in a line of text, with commas or " +
			"something else between them, instead of as a bulleted list.",
		details: [
			"The block's label goes in front, on the same line, unless Label placement puts " +
				"it elsewhere.",
			"Semicolons read better when the items have commas of their own.",
			"A single value shows as usual. So does a list holding a group of values, which " +
				"can't fit in a line: it stays a bulleted list.",
			"Not offered while One block per list item is on.",
		],
		examples: [
			{ code: "skills: [Arcana +28, Stealth +20]", note: "With commas: Arcana +28, Stealth +20" },
		],
	},

	unit: {
		title: "Show lengths in",
		summary:
			"Shows a property that's a length in the unit you choose, converted: 12 mi in a " +
			"block set to km shows as 19.3 km.",
		details: [
			"The units are Anvil-Landmarks': the built-in ones and any you've added in its " +
				"settings, such as league. Its Decimals setting says how many places show.",
			"Only a value that is a length and nothing else converts: 12 mi, 1,200 ft, " +
				"3.5 leagues. A bare number, a length in words, or a unit that doesn't " +
				"convert to this one shows as written.",
			"With one block per item, each item converts on its own. Without " +
				"Anvil-Landmarks, every value shows as written.",
		],
		examples: [
			{ code: "km", note: "12 mi shows as 19.3 km" },
			{ code: "league", note: "6 mi shows as 2 leagues" },
		],
	},

	dateCalendar: {
		title: "Show as a date in",
		summary:
			"Shows a property that's a date in one of your calendars, in its own words: " +
			"1042-3-15 shows as 15 Thawmoot 1042 AF.",
		details: [
			"The calendars are Anvil-Chronicles': Default calendar follows the one set in " +
				"its settings, and changes when that does. Or choose a calendar by name.",
			"A value Anvil-Chronicles reads as a date in that calendar shows in its words: " +
				"a year, a month or a day, with a time if it has one. Anything else shows as written.",
			"With one block per item, each item is read on its own. Without " +
				"Anvil-Chronicles, the field is grayed out and every value shows as written.",
		],
		examples: [
			{ code: "1042-3-15", note: "A day: 15 Thawmoot 1042 AF, in a calendar that writes days that way" },
			{ code: "1042", note: "A year alone: 1042 AF" },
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
		title: "Note or block to embed",
		summary:
			"Renders an Obsidian embed. Whatever you would put inside ![[…]] goes here.",
		examples: [
			{ code: "Some Note", note: "The whole note" },
			{ code: "Some Note#Heading", note: "One section of it" },
			{ code: "Some Note#^blockid", note: "A single block" },
			{ code: "diagram.png", note: "A picture" },
		],
	},

	fallback: {
		title: "If empty, fall back to",
		summary: "What to show when the bound source resolves to nothing.",
		details: [
			"Free text falls back to whatever the note typed for this block, then to the " +
				"default text below. A fixed message shows the same words in every note. " +
				"Nothing leaves the block empty.",
		],
	},

	fallbackText: {
		title: "Fallback text",
		summary: "The fixed message shown when the bound source is empty. Markdown works.",
		examples: [
			{ code: "_Not set_", note: "Italic, quiet — reads as deliberate" },
			{ code: "—", note: "An em dash holds the space without saying anything" },
		],
	},

	defaultText: {
		title: "Default text",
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
		examples: [{ code: "Headline / hero picture…", note: "Says what belongs here" }],
	},

	pageAlign: {
		title: "Position on the page",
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
			"A partly transparent background lets a parent's color or picture show through — " +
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
		title: "Text color",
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

	linkColor: {
		title: "Link color",
		summary: "The color of links in this block. Leave empty for the theme's.",
		details: [
			"For links that match the text around them, choose Same as the text from the " +
				"presets, or type currentColor. They then follow the block's Text color, and " +
				"the text color of a Style by value rule.",
			"It reaches links in the blocks inside this one too, so set it once on a " +
				"container for a whole layout. A block inside with its own setting wins.",
		],
		examples: [
			{ code: "currentColor", note: "Same as the text" },
			{ code: "#ffffff", note: "For links on a dark background" },
		],
	},

	linkUnderline: {
		title: "Link underline",
		summary: "Whether links in this block are underlined: always, only when pointed at, or never.",
		details: [
			"It reaches links in the blocks inside this one too. A block inside with its own " +
				"setting wins.",
			"A link with no underline, in the same color as the text, looks like plain text " +
				"until it's pointed at. That suits tags in boxes, where the box marks it.",
		],
	},

	labelPosition: {
		title: "Label position",
		summary: "Where the block's label sits: before the text, above it, or beside it.",
		details: [
			"Before the text is the default: the label starts the line, and moves above " +
				"the text when the text runs to more than one paragraph or starts with a " +
				"list or heading.",
			"Beside puts the label in a column of its own on the left, with the text in " +
				"a column on the right — the rows of a fact box. The label column takes " +
				"40% of the block's width; set --al-label-width in a CSS snippet to change it.",
			"A block with nothing to show still disappears entirely, label and all, when " +
				"it hides when empty — so a fact box shows only the rows a note has.",
		],
		examples: [
			{ code: "Beside", note: "Opened · May 27, 1937" },
		],
	},

	labelColor: {
		title: "Label color",
		summary:
			"Colors the block's label independently of its value. Leave empty and the " +
			"label takes the block's own text color.",
		details: [
			"This is what makes a label read as a field name rather than as part of the " +
				"sentence — a muted label beside full-strength text is the usual pairing.",
			"Applies to labels on every block type, including a picture block's caption.",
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
			"A side left blank while others are filled counts as 0 — a CSS shorthand can't " +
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
		title: "Picture",
		summary:
			"The picture this block shows. Pick one from the vault, or type a path or an " +
			"external URL.",
		details: [
			"Raster formats and SVG both work — png, jpg, gif, webp, avif, bmp, svg.",
			"A bare filename resolves the same way it would inside a wikilink, so the full " +
				"folder path is rarely needed.",
			"A note can supply its own picture for this block through its blocks: list, the " +
				"same as any free-text block.",
			"This is content, not decoration: it paints above the block's background picture " +
				"rather than replacing it, so the two can be combined.",
		],
		examples: [
			{ code: "Attachments/cover.jpg", note: "A file in the vault" },
			{ code: "[[cover.png]]", note: "A wikilink — the brackets are stripped" },
			{ code: "https://example.com/photo.jpg", note: "A picture on the web" },
		],
	},

	imageProperty: {
		title: "Property name",
		summary:
			"A frontmatter key naming the picture, so each note brings its own while the " +
			"layout stays the same.",
		details: [
			"The value can be a path or a wikilink — Obsidian writes a wikilink when you " +
				"drag a file into a property, and both forms work here.",
			"When the property is missing, the fallback picture below is used.",
		],
		examples: [
			{ code: "cover", note: "Reads the note's cover: property" },
			{ code: "banner", note: "Reads banner:, as several themes already use" },
		],
	},

	alt: {
		title: "Alt text",
		summary:
			"Describes the picture for screen readers, and appears in its place if the file " +
			"can't be found.",
		details: [
			"Leave it empty only for pictures that are purely decorative — a description that " +
				"repeats a nearby caption is worse than none.",
		],
	},

	imageSize: {
		title: "Picture size",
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
		title: "Picture fit",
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
		title: "Picture position",
		css: "object-position",
		summary: "Which part of the picture survives when Cover crops it.",
		details: [
			"Only matters alongside Cover or None. Top is often right for photographs of " +
				"people, whose faces sit above the middle.",
		],
	},

	savedStyle: {
		title: "Saved style",
		summary:
			"A named style, kept with the vault's settings, that any block in any layout can " +
			"use. Changing the style changes every block using it.",
		details: [
			"The block's own settings sit on top of its style: an empty field shows the " +
				"style's value as a gray hint, and anything typed in it applies to this block only.",
			"Save as new style turns this block's style into a saved style and links the block to " +
				"it. Update style makes the style look like this block, everywhere it is used. " +
				"Clear own settings drops this block's changes; Unlink keeps the style but stops " +
				"following the style.",
			"Updating a style takes effect at once, outside the layout's own Save and Undo. " +
				"Saved styles are listed, renamed and deleted in Settings → Anvil-Layouts. Deleting " +
				"one copies its settings into the blocks that used it, so no note changes.",
			"An export carries the saved styles its layouts use.",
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
			"A picture bound to a property is left available, since what it will be isn't " +
				"known until the note is rendered. Recoloring is ignored for anything that " +
				"turns out not to be an SVG.",
		],
	},

	imageAlign: {
		title: "Picture alignment",
		css: "margin",
		summary:
			"Where the picture sits horizontally when it is narrower than its block.",
		details: [
			"Does nothing at full width. Center is the usual choice for a picture given a " +
				"fixed pixel width inside a wider column.",
		],
	},

	backgroundImage: {
		title: "Background picture",
		css: "background-image",
		summary:
			"A picture painted behind the block's content. Use the picker to choose one " +
			"from the vault, or type a path or an external URL.",
		details: [
			"The vault path is what gets saved, not a resolved link — Obsidian's internal " +
				"picture URLs are only valid for the current session, so the path is resolved " +
				"fresh on every render.",
			"A bare filename resolves the same way it would inside a wikilink, so you rarely " +
				"need the full folder path.",
			"Exporting a layout doesn't carry the picture file with it. In another vault the " +
				"path won't resolve and the block simply renders without a background.",
			"Text over a photo often needs help: set a Text color, or pick a picture with a " +
				"quiet area where the text sits.",
		],
		examples: [
			{ code: "Attachments/paper.jpg", note: "A file in the vault" },
			{ code: "texture.png", note: "A bare filename, resolved like a wikilink" },
			{ code: "https://example.com/bg.jpg", note: "A picture on the web" },
		],
	},

	backgroundSize: {
		title: "Picture size",
		css: "background-size",
		summary: "How the picture fills the block.",
		details: [
			"Cover fills the block completely and crops whatever overflows — right for " +
				"photos. Contain fits the whole picture inside, which may leave gaps at the " +
				"sides. Original size uses the file's own dimensions, and is what you want " +
				"for a repeating texture. Stretch distorts the picture to fit exactly.",
		],
	},

	backgroundPosition: {
		title: "Picture position",
		css: "background-position",
		summary: "Which part of the picture stays visible when it is cropped.",
		details: [
			"Only has a visible effect when the picture is larger than the block — with Cover, " +
				"this chooses what survives the crop.",
		],
	},

	backgroundDim: {
		title: "Dim picture",
		summary:
			"Lays a flat wash over the picture so text on top stays readable. 0 leaves the " +
			"picture untouched.",
		details: [
			"This dims the picture only — not the block's own text, which is what would " +
				"happen if the whole block were made transparent instead.",
			"The wash always covers the whole block, even when the picture itself is set to " +
				"Contain or Show once and doesn't reach the edges.",
			"30–50 is usually enough to hold body text over a busy photo.",
		],
	},

	backgroundDimTone: {
		title: "Dim toward",
		summary: "Whether the wash darkens the picture or washes it out.",
		details: [
			"Dark for light text over the picture, light for dark text. Which one you need " +
				"depends on your text color, not on the reader's theme — the picture doesn't " +
				"change between light and dark mode, so neither should the wash.",
		],
	},

	backgroundRepeat: {
		title: "Picture repeat",
		css: "background-repeat",
		summary: "Whether the picture tiles to fill the block.",
		details: [
			"CSS tiles by default, which suits a small texture and almost never suits a " +
				"photo. Show once with Cover is the usual pairing for a photographic " +
				"background.",
		],
	},

	borderWidth: {
		title: "Border width",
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
		title: "Border style",
		css: "border-style",
		summary: "The line's style. None removes the border entirely.",
		details: [
			"Dashed reads as provisional, which is useful for placeholder panels you intend " +
				"to fill in later.",
		],
	},

	borderColor: {
		title: "Border color",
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
		title: "Corner radius",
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
		title: "Font size",
		css: "font-size",
		summary:
			"Size of this block's text. Left empty, it inherits whatever the note around " +
			"it is using.",
		details: [
			"A bare number is taken as pixels. Other units still work if you type them — " +
				"em scales with the surrounding text, where px doesn't.",
		],
		examples: [
			{ code: "14", note: "Body text" },
			{ code: "12", note: "Quieter than its surroundings" },
			{ code: "32", note: "Headline scale" },
		],
	},

	fontFamily: {
		title: "Font family",
		css: "font-family",
		summary:
			"Any CSS font stack. The bookmark beside the field name offers Obsidian's own " +
			"font variables, which respect whatever fonts the reader has chosen, every font " +
			"Anvil-Tools has installed, and Choose any font… for the rest.",
		details: [
			"Fonts are imported with Anvil-Tools' Import fonts tool. They are saved in the vault, " +
				"so they work on every device the vault syncs to.",
			"A font that isn't installed where the note is read shows in the layout's " +
				"default font (Layout default font, at the top of the editor) until it is.",
		],
		examples: [
			{ code: "var(--font-text)", note: "The reading font" },
			{ code: "var(--font-monospace)", note: "For code-like content" },
			{ code: "Iowan Old Style, Georgia, serif", note: "A stack with fallbacks" },
		],
	},

	fontWeight: {
		title: "Font weight",
		css: "font-weight",
		summary:
			"How heavy the block's text is. Bold markdown inside the block still goes " +
			"bolder; this sets where it starts from.",
		details: [
			"This is how a family's in-between weights are reached — Medium and Semibold " +
				"have no markdown of their own. A font imported with those files uses them.",
			"Asking for a weight the font doesn't have uses the nearest one it does, and " +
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
		title: "Text align",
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
		title: "Min height",
		css: "min-height",
		summary:
			"Floor for the block's height. Useful to stop an empty block collapsing to " +
			"nothing.",
		examples: [{ code: "48", note: "Holds its space when empty" }],
	},

	maxHeight: {
		title: "Max height",
		css: "max-height",
		summary: "Ceiling for the block's height.",
		details: [
			"Setting this alone would clip whatever doesn't fit, so Overflow switches to " +
				"Scroll automatically unless you choose otherwise.",
		],
		examples: [{ code: "420px", note: "A long sidebar that scrolls on its own" }],
	},

	printBreak: {
		title: "When printed",
		css: "break-inside, break-before",
		summary: "Where pages break when the note is printed or exported to PDF.",
		details: [
			"By default a block that holds content is kept on one page, and a container may " +
				"split between its blocks, so a long layout flows across pages without cutting " +
				"a stat line or a picture in half.",
			"Keep on one page moves the whole block to the next page rather than split it — " +
				"right for a stat block or a card. Start a new page puts the block at the top " +
				"of a fresh page. Split across pages lets a long block run on.",
			"It has no effect on screen.",
		],
	},

	overflow: {
		title: "Overflow",
		css: "overflow",
		summary: "What happens to content taller than the block.",
		details: [
			"Automatic scrolls when a Maximum height is set and otherwise leaves it alone. " +
				"Show anyway lets content spill out. Clip cuts it off. Scroll always scrolls.",
		],
	},

	textColumns: {
		title: "Text columns",
		css: "column-count",
		summary:
			"Flows this one block's text into newspaper-style columns, filling one before " +
			"the next.",
		details: [
			"Different from the grid's columns, which place separate blocks side by side. " +
				"This splits a single block's own text.",
		],
	},

	// ------------------------------------------------------------- typography --

	lineHeight: {
		title: "Line height",
		css: "line-height",
		summary: "The space each line of text takes, top to bottom.",
		details: [
			"Best as a plain number, which multiplies each element's own size: 1.5 means " +
				"one and a half times the text size, for headings and body text alike. A " +
				"size in pixels is the same for both.",
			"Headings want it tight, around 1.1; body text loose, around 1.5. Display " +
				"headlines can go below 1.",
		],
		examples: [
			{ code: "1.1", note: "Tight — headlines" },
			{ code: "1.5", note: "Comfortable body text" },
		],
	},

	letterSpacing: {
		title: "Letter spacing",
		css: "letter-spacing",
		summary: "Space added between letters. Negative pulls them closer.",
		details: [
			"In em it scales with the text: 0.05em is the same proportion at any size. " +
				"Capitals and small caps nearly always want a little; large headlines often " +
				"want a little less.",
		],
		examples: [
			{ code: "0.08em", note: "Spaced capitals or small caps" },
			{ code: "-0.02em", note: "Tightened display type" },
		],
	},

	textTransform: {
		title: "Letter case",
		css: "text-transform",
		summary:
			"Shows the text in capitals, lower case or title case, whatever case it was " +
			"typed in.",
		details: [
			"The note's text isn't changed — only how it is shown. Title Case capitalizes " +
				"every word, small ones included.",
		],
	},

	smallCaps: {
		title: "Small caps",
		css: "font-variant-caps",
		summary: "Lower-case letters drawn as small capitals.",
		details: [
			"Small caps keeps capitals as they are; All Small caps shrinks them too, so " +
				"an acronym sits evenly in a line of text.",
			"A font with real small caps uses them. Without, the browser shrinks ordinary " +
				"capitals, which come out a little thin — most of Obsidian's default fonts " +
				"lack them; many imported text fonts have them.",
		],
	},

	paragraphSpacing: {
		title: "Paragraph spacing",
		summary: "The gap between one paragraph, list or quote and the next inside this block.",
		details: [
			"0 runs paragraphs together, which pairs with Indent — the usual book style, " +
				"where paragraphs are told apart by their indent rather than a gap.",
		],
		examples: [
			{ code: "0", note: "No gap — use with an indent" },
			{ code: "12px", note: "A clear gap" },
		],
	},

	textIndent: {
		title: "Indent",
		css: "text-indent",
		summary: "Indents the first line of every paragraph except the first.",
		details: [
			"The first is left alone, as in printed books: it follows a heading or opens " +
				"the block, so nothing needs separating it.",
		],
		examples: [{ code: "1.5em", note: "A classic indent" }],
	},

	dropCap: {
		title: "Drop cap",
		summary:
			"Sets the first letter of the first paragraph large, sunk into the lines " +
			"beside it.",
		details: [
			"The number is how many lines it spans. It takes the block's font, color and " +
				"weight — a heavy or decorative font makes it.",
		],
	},

	hyphens: {
		title: "Hyphenation",
		css: "hyphens",
		summary: "Breaks long words across lines with a hyphen.",
		details: [
			"Worth turning on with Justified text or narrow columns, which otherwise open " +
				"wide gaps between words. Uses the vault's language for where words may break.",
		],
	},

	textWrap: {
		title: "Line breaks",
		css: "text-wrap",
		summary: "How the browser chooses where lines end.",
		details: [
			"Balanced evens out the lines, so a two-line headline doesn't end on a lone " +
				"word — best for headings and short text.",
			"Avoid Lone Words does the same for only the last line, and suits paragraphs.",
		],
	},

	numbers: {
		title: "Numbers",
		css: "font-variant-numeric",
		summary: "Which style of figures the font draws.",
		details: [
			"Lining figures are all capital height; old-style figures rise and fall like " +
				"lower-case letters, and sit more quietly in running text.",
			"Tabular figures are all the same width, so numbers line up in columns — " +
				"statblocks, tables, prices.",
			"Only a font that has these figures can draw them. Many imported text fonts do.",
		],
	},

	ligatures: {
		title: "Ligatures",
		css: "font-variant-ligatures",
		summary: "Whether letter pairs like fi and fl are joined into one shape.",
		details: [
			"On is the font's normal joined pairs. Extra adds its decorative ones, where " +
				"it has any — st, ct and the like in old-style fonts.",
		],
	},

	maxLines: {
		title: "Limit to lines",
		css: "-webkit-line-clamp",
		summary: "Cuts the text off after this many lines, ending the last in an ellipsis.",
		details: [
			"Keeps cards even when one note's text runs longer than the rest. The text is " +
				"still all there in the note.",
		],
	},

	// ----------------------------------------------------------- text effects --

	textShadow: {
		title: "Text shadow",
		css: "text-shadow",
		summary: "A shadow behind the letters: across, down, softness, color.",
		details: [
			"A soft dark shadow holds light text over a busy picture. Several shadows can " +
				"be listed, separated by commas.",
		],
		examples: [
			{ code: "0 1px 3px rgb(0 0 0 / 0.5)", note: "Soft, for text over pictures" },
			{ code: "2px 2px 0 var(--text-accent)", note: "Hard, offset" },
		],
	},

	textOutlineWidth: {
		title: "Text outline",
		css: "-webkit-text-stroke",
		summary: "An outline around every letter.",
		details: [
			"Drawn behind the letters, so only the part outside them shows: half the width " +
				"set here. With a Text color of transparent, the letters become hollow.",
		],
		examples: [{ code: "4px", note: "A sticker-like outline" }],
	},

	textOutlineColor: {
		title: "Outline color",
		summary: "The outline's color. Unset, it is the note's background color.",
	},

	tableWidth: {
		title: "Table width",
		css: "width",
		summary: "Whether tables stretch across the block or stay as wide as their content.",
		details: [
			"Every Tables setting reaches the tables in this block and in the blocks inside " +
				"it, so set them once on a container for a whole layout. A block inside with " +
				"its own setting wins.",
		],
	},

	tableLines: {
		title: "Lines",
		css: "border",
		summary: "Which lines a table is drawn with: around every cell, between rows only, around the outside only, or none.",
		details: ["Unset, tables keep your theme's lines."],
	},

	tableLineColor: {
		title: "Line color",
		css: "--table-border-color",
		summary: "The color of a table's lines.",
	},

	tableLineWidth: {
		title: "Line width",
		css: "--table-border-width",
		summary: "How thick a table's lines are.",
		examples: [
			{ code: "1px", note: "Fine, as most themes draw them" },
			{ code: "2px", note: "Bold" },
		],
	},

	tableHeaderBackground: {
		title: "Header background",
		css: "--table-header-background",
		summary: "The color behind a table's first row, its headings.",
	},

	tableHeaderColor: {
		title: "Header text color",
		css: "--table-header-color",
		summary: "The color of a table's headings.",
	},

	tableStripes: {
		title: "Stripes",
		css: "--table-row-alt-background",
		summary: "A color behind every other row, which makes a wide table easier to follow across.",
		details: ["A faint color works best: text has to stay readable on it."],
	},

	tableCellPadding: {
		title: "Cell padding",
		css: "padding",
		summary: "The space inside each cell, around its text.",
		examples: [
			{ code: "2px 6px", note: "Tight: above and below, then either side" },
			{ code: "8px 12px", note: "Roomy" },
		],
	},

	tableCellAlign: {
		title: "Cell alignment",
		css: "vertical-align",
		summary: "Where text sits in a cell that's taller than it: at the top, in the middle or at the bottom.",
		details: ["Left, center or right is the table's own, set in its markdown with colons in the line under the headings."],
	},

	listBullet: {
		title: "Bullet",
		css: "content",
		summary: "What bulleted items are marked with, in place of your theme's dot: any text, such as a dash, an arrow or a symbol.",
		details: [
			"Type none to have no bullets at all. A numbered list keeps its numbers; List numbering sets their style.",
			"Every Lists setting reaches the lists in this block and in the blocks inside it. A block inside with its own setting wins.",
		],
		examples: [
			{ code: "–", note: "A dash" },
			{ code: "★", note: "A star" },
			{ code: "none", note: "No bullets" },
		],
	},

	listMarkerColor: {
		title: "Bullet and number color",
		css: "--list-marker-color",
		summary: "The color of bullets and of the numbers in numbered lists.",
	},

	listNumbers: {
		title: "Numbering",
		css: "list-style-type",
		summary: "How numbered lists count: 1, 2, 3, or letters, or Roman numerals.",
	},

	listNumberFont: {
		title: "Number font",
		css: "font-family",
		summary: "The font a numbered list's numbers are drawn in, which can differ from the text's.",
		details: ["Fonts imported with Anvil-Tools are offered in the menu, as for Font."],
	},

	listSpacing: {
		title: "Space between items",
		summary: "The gap between one list item and the next.",
		examples: [
			{ code: "0", note: "Packed tight" },
			{ code: "8px", note: "Open" },
		],
	},

	listIndent: {
		title: "Nested indent",
		css: "--list-indent",
		summary: "How far a list inside a list is pushed in from the one it's in.",
	},

	// ------------------------------------------------------------ size, space --

	width: {
		title: "Width",
		css: "width",
		summary: "The block's own width, rather than whatever its column gives it.",
		details: [
			"Percentages are of the space the block sits in. Pair with Outer spacing set " +
				"to auto on the left and right to center it.",
		],
		examples: [
			{ code: "320px", note: "A fixed card" },
			{ code: "60%", note: "Part of the width" },
		],
	},

	maxWidth: {
		title: "Width at most",
		css: "max-width",
		summary: "Lets the block grow with the page, but no wider than this.",
		details: [
			"Long lines are hard to read: around 680px keeps body text comfortable on a " +
				"wide screen.",
		],
		examples: [{ code: "680px", note: "A readable line length" }],
	},

	margin: {
		title: "Space outside",
		css: "margin",
		summary: "Space between this block's edge and whatever is around it.",
		details: [
			"Adds to the container's Gap between blocks. auto on both left and right " +
				"centers a block narrower than its space.",
		],
	},

	boxShadow: {
		title: "Shadow",
		css: "box-shadow",
		summary: "A shadow under the block, as if it were lifted off the page.",
		details: [
			"Across, down, softness, spread and color, in that order. inset puts it inside " +
				"the block instead.",
		],
	},

	opacity: {
		title: "Opacity",
		css: "opacity",
		summary: "Fades the whole block — text, picture and background together.",
		details: [
			"To fade only a background picture, use Background picture dimming instead; to see through the " +
				"background but keep the text solid, use a translucent Background color.",
		],
	},

	backdropBlur: {
		title: "Blur behind",
		css: "backdrop-filter",
		summary: "Blurs whatever shows through the block: frosted glass.",
		details: [
			"Only visible where the block's background is see-through — give it a " +
				"translucent Background color, which the Background color presets offer.",
		],
	},

	// ------------------------------------------------------------------ edges --

	borderSides: {
		title: "Border on",
		summary: "Which sides the border is drawn on.",
		details: [
			"A line under a title, a rule above a section, a bar down the left like a " +
				"quote. Thickness, style and color come from the fields above.",
		],
	},

	frameWidth: {
		title: "Second frame",
		css: "outline",
		summary:
			"A second line around the block, apart from its border — the double frame of " +
			"certificates and book plates.",
		details: [
			"Its gap sets how far from the block's edge it runs. A negative gap draws it " +
				"inside, between the border and the text.",
		],
	},

	frameStyle: {
		title: "Frame style",
		summary: "Solid, dashed, dotted or double.",
	},

	frameColor: {
		title: "Frame color",
		summary: "The second frame's color.",
	},

	frameGap: {
		title: "Frame gap",
		css: "outline-offset",
		summary: "How far the frame sits from the block's edge. Negative draws it inside.",
		examples: [
			{ code: "4px", note: "Just outside the border" },
			{ code: "-8px", note: "Inset, inside the border" },
		],
	},

	borderImage: {
		title: "Frame picture",
		css: "border-image",
		summary: "A picture used as the block's frame: ornate corners, torn parchment.",
		details: [
			"The picture is cut into nine pieces: four corners, which are drawn as they " +
				"are, four edges, which are stretched or repeated along each side, and a " +
				"middle, which is left out.",
			"Pictures made for this are usually sold or shared as “border images” or " +
				"nine-slice frames.",
		],
	},

	borderImageSlice: {
		title: "Corner size in the picture",
		css: "border-image-slice",
		summary: "How far in from each edge of the picture its corners end.",
		details: [
			"A plain number is pixels of the picture itself; a percentage is of its size. " +
				"Set it to where the ornament stops and the plain edge begins.",
		],
		examples: [{ code: "30", note: "Corners 30 pixels of the picture across" }],
	},

	borderImageWidth: {
		title: "Frame thickness",
		css: "border-image-width",
		summary: "How wide the frame is drawn on the page.",
		details: ["Give the block Inner spacing at least this wide, or text runs under the frame."],
	},

	borderImageRepeat: {
		title: "Frame edges",
		css: "border-image-repeat",
		summary: "How the edges fill each side: stretched, or repeated as a pattern.",
		details: [
			"Repeat fits whole copies, scaling them slightly so none is cut off; Repeat " +
				"Exactly keeps their size and cuts the last.",
		],
	},

	// ------------------------------------------------------------- background --

	gradientFrom: {
		title: "Gradient",
		css: "linear-gradient",
		summary: "A background that fades from one color to another.",
		details: [
			"Drawn beneath a background picture, and above the Background color. A " +
				"translucent color lets the one beneath show through.",
		],
	},

	gradientTo: {
		title: "Gradient to",
		summary: "The color the gradient ends in.",
	},

	gradientDirection: {
		title: "Gradient direction",
		summary: "Which way the gradient runs, or outward from the center.",
	},

	backgroundBlend: {
		title: "Blend picture",
		css: "background-blend-mode",
		summary: "Blends the background picture into the color and gradient beneath it.",
		details: [
			"Multiply darkens — a texture tinted by the color beneath. Screen lightens. " +
				"Luminosity keeps the picture's light and dark, in the colors beneath.",
		],
	},

	// -------------------------------------------------------- the picture itself --

	imageRadius: {
		title: "Picture corners",
		css: "border-radius",
		summary: "Rounds the picture's corners. 50% on a square picture makes a circle.",
		examples: [
			{ code: "8px", note: "Softened" },
			{ code: "50%", note: "Circle, with Proportions set to Square" },
		],
	},

	imageBorderWidth: {
		title: "Picture border",
		summary: "A line around the picture itself, inside the block.",
	},

	imageBorderColor: {
		title: "Picture border color",
		summary: "The picture border's color.",
	},

	imageShadow: {
		title: "Picture shadow",
		css: "filter: drop-shadow()",
		summary: "A shadow cast by the picture's own shape.",
		details: [
			"Follows transparency: a cut-out character casts its own outline, not a box. " +
				"Across, down, softness, color.",
		],
		examples: [{ code: "0 4px 8px rgb(0 0 0 / 0.4)", note: "Soft, lifted" }],
	},

	imageGrayscale: {
		title: "Grayscale",
		css: "filter: grayscale()",
		summary: "Drains the color. 100 is black and white.",
	},

	imageSepia: {
		title: "Sepia",
		css: "filter: sepia()",
		summary: "Old-photograph brown. Pairs with some grayscale.",
	},

	imageBrightness: {
		title: "Brightness",
		css: "filter: brightness()",
		summary: "100 is unchanged; lower darkens, higher lightens.",
	},

	imageContrast: {
		title: "Contrast",
		css: "filter: contrast()",
		summary: "100 is unchanged; lower flattens, higher punches.",
	},

	imageSaturation: {
		title: "Saturation",
		css: "filter: saturate()",
		summary: "100 is unchanged; 0 is gray, above 100 is more vivid.",
	},

	imageBlur: {
		title: "Blur",
		css: "filter: blur()",
		summary: "Softens the picture, in pixels.",
	},

	imageAspect: {
		title: "Proportions",
		css: "aspect-ratio",
		summary: "Crops the picture to a fixed shape, so pictures of any size line up.",
		details: [
			"The picture fills the shape and the overflow is cut, unless Picture fit says " +
				"otherwise. Picture position chooses which part is kept.",
		],
	},

	imageBlend: {
		title: "Blend",
		css: "mix-blend-mode",
		summary: "Blends the picture into whatever is behind it.",
		details: [
			"Multiply drops a white background out — a sketch on white sits on parchment " +
				"as if drawn there. Screen does the same for black.",
		],
	},

	imageRotate: {
		title: "Rotate",
		css: "transform: rotate()",
		summary: "Turns the picture. Its space in the layout stays where it was.",
	},

	imageFlip: {
		title: "Flip",
		css: "transform: scale()",
		summary: "Mirrors the picture across or up and down.",
	},

	// ---------------------------------------------------------------- dividers --

	dividerThickness: {
		title: "Line thickness",
		summary: "How thick the divider's line is. Unset follows the theme.",
	},

	dividerStyle: {
		title: "Line style",
		summary: "Solid, dashed, dotted or double.",
	},

	dividerColor: {
		title: "Line color",
		summary: "The divider's color, ornament included. Unset follows the theme.",
	},

	dividerLength: {
		title: "Line length",
		summary: "How much of the width the divider spans. A short one is centered.",
		examples: [
			{ code: "40%", note: "A short centered rule" },
			{ code: "120px", note: "A fixed flourish" },
		],
	},

	dividerSpacing: {
		title: "Space around",
		summary: "Space above and below the divider.",
	},

	dividerOrnament: {
		title: "Ornament",
		summary: "A character or short text in the middle of the line.",
		details: [
			"Any character works, including the font's own ornaments. Takes the block's " +
				"font and size.",
		],
		examples: [
			{ code: "❦", note: "Floral heart" },
			{ code: "⁂", note: "Asterism" },
			{ code: "◆", note: "Diamond" },
		],
	},
} satisfies Record<string, HelpEntry>;

export type HelpKey = keyof typeof HELP;

/**
 * Adds a "?" beside a setting's name that opens its help, the suite's help icon.
 *
 * `hint` is the one-line description that used to sit under the field name. Sixty
 * fields each carrying a line of gray text turned the panel into a wall, so it moved
 * onto this icon: hover for the hint, click for the full entry.
 */
export function addHelpIcon(app: App, setting: Setting, key: HelpKey, hint?: string, title?: string): void {
	// Titled as the field is named, so renaming a field can't leave its help behind.
	addKitHelpIcon(app, setting.nameEl, title ? { ...HELP[key], title } : HELP[key], hint);
}
