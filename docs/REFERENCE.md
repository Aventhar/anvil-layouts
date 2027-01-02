# Anvil-Layouts reference

This is the detailed reference: the layout block's syntax, every setting in depth, and notes for developers. For a step-by-step guide, see the user manual in the [README](../README.md).

Design a page once, then reuse it in as many notes as you like. Recipe cards, character sheets, book notes, magazine-style articles, encyclopedia entries: build the design in a visual editor, then drop a small layout block into any note.

Each part of a layout can show text you type straight into the note, or fill itself in from the note's properties, so a recipe's servings or a character's stats appear on their own. Change a layout and every note using it updates. Your notes stay ordinary Markdown, so they still read fine without the plugin.

The editor shows a live preview as you work. Arrange blocks in rows or grids. Add headings, pictures, dividers and even layouts inside layouts. Style each block with colors, borders, backgrounds and fonts. Save looks you like as reusable styles, and keep a palette of named colors that every layout can share. To fill in a note, use a simple form, or click the text right where it appears.

Share your designs by exporting a layout along with the pictures and styles it uses. Import other people's layouts without ever overwriting your own. Four finished sample layouts are one click away to get you started.

Layouts show in Reading view and Live Preview, on desktop and mobile; the editor works best on desktop. Pairs nicely with Anvil-Tools for your own fonts.

Compose reusable, data-bound page layouts for [Obsidian](https://obsidian.md).

One layout, applied across many notes, filled from each note's own data — or
free-typed. Recipe cards, character sheets, project dashboards, magazine spreads.

> **Status: 2.0.** The renderer, the layout library and a form-based editor all work.
> Blocks are moved with buttons; drag-and-drop editing is not built yet.

![The layout editor: blocks, settings and a live preview](anvil-layouts-editor.jpg)

*The editor. Blocks on the right, every setting for the selected one on the left, and
a preview filled with the current note's data.*

<table>
<tr>
<td width="33%"><img src="recipe-card.jpg" alt="A recipe card drawn by a layout: a tilted photo of a cheeseburger beside the title, marks for time and heat, ingredients and a timing table beside a numbered method"></td>
<td width="33%"><img src="gazetteer-entry.jpg" alt="A gazetteer entry for an invented harbor town on parchment in a gilded frame: the article with a drop cap beside a fact box with a map, distances, dates and trade goods as pills"></td>
<td width="33%"><img src="magazine-feature.jpg" alt="A magazine feature about the Moon: a photo cover with the title over it, a drop-capped opening in two columns, a pull quote between double rules and a strip of the eight phases"></td>
</tr>
<tr>
<td>A recipe card. Marks the note leaves out don't appear, and the timing table is a section of the note.</td>
<td>A gazetteer entry. Lengths show in your unit and dates in your calendar, with Anvil-Landmarks and Anvil-Chronicles.</td>
<td>A magazine feature, with a drop cap, two columns and a strip of figures sharing one saved style.</td>
</tr>
<tr>
<td><img src="pf2e-statblock.jpg" alt="A Pathfinder Second Edition statblock for an invented queen: trait pills, a band with her coat of arms and motto, and her stats, strikes and actions"></td>
<td><img src="pf2e-creature.jpg" alt="The same Pathfinder Second Edition statblock layout for an invented fire spider, with no coat of arms, so the band is left out"></td>
<td><img src="statblock-5e.jpg" alt="A fifth edition statblock for an invented undead captain, under a banner of a ruined keep in moonlight, with an ability table and its traits, actions and reactions"></td>
</tr>
<tr>
<td>A Pathfinder Second Edition statblock. Rarity is colored by value, and each trait is a pill.</td>
<td>The same layout for a creature with no art: the band for it is left out.</td>
<td>A fifth edition statblock, its ability table and actions pulled from the note's sections.</td>
</tr>
</table>

---

## Contents

- [Installing](#installing)
- [Quick start](#quick-start)
- [The layout block](#the-layout-block)
- [The editor](#the-editor)
- [Blocks](#blocks)
- [Where content comes from](#where-content-comes-from)
- [Arranging blocks](#arranging-blocks)
- [Styling](#styling)
- [Fonts](#fonts)
- [Showing only what a note has](#showing-only-what-a-note-has)
- [Saving, and what it does to your notes](#saving-and-what-it-does-to-your-notes)
- [Sharing layouts](#sharing-layouts)
- [Better together](#better-together)
- [Commands](#commands)
- [Settings](#settings)
- [When something will not render](#when-something-will-not-render)
- [What it touches](#what-it-touches)
- [Reporting a problem](#reporting-a-problem)
- [Development](#development)

---

## Installing

Requires Obsidian 1.14.0 or newer.

> **Mobile support is still in the works.** Anvil-Layouts can be installed on phones
> and tablets, but so far it has been tested on desktop only. Drawing layouts, the
> editor and installing the samples may not work well on mobile yet.
> Please report anything that goes wrong there.

### Community plugins

Anvil-Layouts is in Obsidian's
[community plugin directory](https://community.obsidian.md/plugins/anvil-layouts).
In Obsidian: Settings → Community plugins → Browse → search "Anvil-Layouts" →
Install → Enable.

BRAT or a manual install still work, for trying a version before it reaches the
directory.

### BRAT (recommended for testing)

[BRAT](https://github.com/TfTHacker/obsidian42-brat) installs plugins straight from
GitHub and keeps them updated as new versions are released — which is what you want
while this is still changing.

1. Install **Obsidian42 - BRAT** from Community plugins, and enable it.
2. Open the command palette and run **BRAT: Add a beta plugin for testing**.
3. Paste `Aventhar/anvil-layouts` and confirm.
4. Enable **Anvil-Layouts** under Settings → Community plugins.

To update later, run **BRAT: Check for updates to all beta plugins**.

### Manually

1. Download `main.js`, `manifest.json` and `styles.css` from the
   [latest release](https://github.com/Aventhar/anvil-layouts/releases).
2. Put all three in `<your vault>/.obsidian/plugins/anvil-layouts/`.
3. Reload Obsidian, then enable the plugin under Settings → Community plugins.

Those three files are the whole plugin. Nothing else needs to be copied.

---

## Quick start

A fresh install has no layouts. **New…** offers starters to adapt — Card, Article,
Profile, Stat Block, Gallery and Pull Quote, each drawn live in the picker — or a blank
layout. For finished worked examples, go to Settings → Anvil-Layouts → **Sample
layouts** → **Install…**: four layouts and a note using each, put in a folder you
choose. [examples/](../examples/) says what each one shows.

To make your first layout by hand:

1. Click the **grid icon** in the ribbon, or run **Anvil-Layouts: Open layout editor**,
   and press **New…** — or go straight to Settings → Anvil-Layouts → **New layout**.
   Choose **Blank**. (Choosing a starter instead skips the next three steps.)
2. Give the layout a name.
3. In the **Blocks** pane, press **+ Heading**, then **+ Markdown**.
4. Select a block and set what it shows under **Content source** in the Selected block
   panel — free text, or a note property.
5. Press **Save**.
6. In any note, run **Anvil-Layouts: Insert layout block**. It inserts a fence
   naming your first layout, with any property-filled blocks already listed —
   change the `layout:` line if you meant a different one.

The note now renders the layout. Editing the layout updates every note using it,
live — no need to reopen anything.

---

## The layout block

A note uses a layout by way of a fenced code block:

````markdown
```anvil-layouts
layout: recipe-card
blocks:
  intro: |
    Free-typed markdown for *this note only*.
  method: Step one, step two.
```
````

**`layout:`** names the layout. It is the layout's **id** — shown under its name in
the editor — not its display title.

**`blocks:`** is optional. Each key is a block's **Block identifier**, and the value is markdown
that this note contributes to that block. Blocks you do not list fall back to
whatever the layout itself provides.

Use `|` for anything spanning several lines, and quote any single-line value
containing a colon:

```yaml
blocks:
  title: "Genus: Quercus"
  notes: |
    Several lines,
    kept as written.
```

### Showing another note's layout block

A layout block with a **`show:`** line, in place of `layout:`, draws another note's
layout block as it is there, with that note's properties and text:

````markdown
```anvil-layouts
show: "[[Quercus robur#Infobox]]"
```
````

After the `#`: a heading (the first layout block under it), `^` and a block id (the
layout block with that id on the line after it), or a layout's name or id (the first
layout block using it). Without one, the note's first layout block. `[[#Infobox]]`
names the same note. Any other line of a block that shows another is ignored, a
block that shows another isn't shown by a third, and renaming or moving the note
rewrites the `show:` lines that point to it.

### Property-filled blocks

Blocks bound to a note property appear in the fence as a comment, so the note shows
where its content comes from:

```yaml
blocks:
  hero_title: # Property > title
  intro: |
    Free text for this note.
```

The comment is a signpost, not a setting — the binding lives in the layout. The
editor offers to add and update these lines when you save.

### Filling in a note's text

You never have to write the `blocks:` list by hand. Point at a rendered layout and
press **Fill in** (top right; always shown on touch screens), or run **Fill in this
note's layout** from the command palette. A form lists every block whose text the
note supplies — nested layouts' included — with the note's current text, and the
layout's own text as a hint. Blocks bound to a property or section appear too when
they fall back to free text, marked with when that text is shown.

**Save** writes only the fields you changed into the note's layout block; every
other line stays exactly as it was. Clearing a field removes the note's text, so the
layout's own shows again. `Cmd/Ctrl+Enter` saves from anywhere in the form.

In **Live Preview** you can also edit that text where it is drawn. Blocks whose text
the note supplies show a dashed outline on hover; click one and it becomes a text box
in the block's own font and colors. Click away or press `Cmd/Ctrl+Enter` to save,
`Escape` to cancel. On a heading, `Enter` saves too. Saving writes that one entry, as
Fill in does, and an empty box brings the layout's own text back. Links inside the
text still open when clicked, and Reading view stays read-only.

A block set to **Hide when empty** has nothing to click until it has text: give it
its first text with Fill in.

> **Live Preview note:** Obsidian shows the raw source of whichever block contains
> the cursor, so a fence on line 1 of a note appears unrendered when the note opens.
> Start notes with frontmatter, or leave a blank line above the fence — the **Insert
> layout block** command adds one for you when the cursor is on line 1.

---

## The editor

Open it from the ribbon's grid icon, or the **Open layout editor** command. It opens
as a dialog over Obsidian by default; a separate window or a tab instead if you
prefer (Settings → Editor).

As a dialog, it asks before closing if there are unsaved changes — so a stray
`Esc` or a click outside it cannot throw away your work.

**New…** opens a gallery: Blank, the built-in starters, and **Your starters** — any
of your own layouts with **Gallery visibility** switched on in the editor's
header. Your starters are shown as they are now, and picking one starts an unsaved
copy, as Duplicate does. The × on one of your cards takes it out of the gallery; the
layout itself is kept.

As a separate window it opens at a regular size. On a Mac with Obsidian in full
screen, it floats over Obsidian, as the Settings window does, instead of taking a
full-screen space of its own; it stays in front of the main window while it is open.

It opens on the layout the **current note** uses, so you land where you already are.
If the note uses several, it asks which. In a window or a tab, editors opened
repeatedly stack up rather than replacing one another.

### The four panes

| Pane | What it is for |
|---|---|
| **Header** (top left) | Name, Description, New, Duplicate, Save, Revert, and the preview grid switch |
| **Blocks** (top right) | The tree of blocks. Select, add, reorder, move, delete |
| **Selected block** (bottom left) | Every setting for whatever is selected |
| **Preview** (bottom right) | The layout as a note will show it |

**Save** carries a dot — `Save •` — while there are unsaved changes. **Revert**
throws them away and returns to the last saved state.

**Preview grid** outlines every block, and makes them clickable: click a
block in the preview to select it in the tree.

The preview fills the layout with a real note's data — its properties, its sections,
and the text it typed into its own block for this layout — named at the top of the
preview. By default that is the note you have open, and the preview follows you as
you open others. **Preview with…** beside it picks a note to stay on: notes using the
layout are listed first, marked *uses this layout*, then every other note, most
recently changed first. The choice is saved with that layout, follows the note if it
is renamed or moved, and lasts until you pick another — or **The open note**, to go
back to following.

### Editing

- **Undo / redo** — the arrow buttons beside Save, or `Cmd/Ctrl+Z` and
  `Cmd/Ctrl+Shift+Z` (or `Ctrl+Y`), in a tab, a dialog or the editor's own window.
  Edits made close together merge into one step, so a typed word undoes as a word.
- New blocks are **selected automatically** and scrolled into view.
- The Selected block panel keeps its scroll position as you work, and jumps to the
  relevant section when a setting changes which other settings exist.

### Finding and folding settings

- **Find a setting** — the box at the top of the Selected block panel (`Cmd/Ctrl+F`)
  shows only the fields that match. It knows the CSS names too: `margin` finds Space
  Outside, `radius` finds Rounded corners. When nothing matches by name it searches
  the help text, so `frosted` finds Blur behind. Type a section's name to see all of
  that section. `Esc` clears it.
- **Fold a section** — click its heading. `Option/Alt`-click folds or unfolds them
  all. Folded sections stay folded between blocks and sessions, and open on their own
  while a search finds something inside them.
- **Only what applies** — the panel leaves out fields that would do nothing on the
  selected kind of block: no label color on a container, no text color or alignment
  on a divider (its ornament gets its own font settings instead). A field that does
  nothing here but still holds a value is shown anyway, so it can be cleared.

### Copying a style

The two icons beside the panel title **Copy style** and **Paste style**, and so does
right-clicking a block, either in the Blocks pane or in the preview. A right-click in
the preview selects the block it lands on and names it in the menu; since a container
is mostly covered by what it holds, **Select the container around it** steps out to
it, one level at a time. Pasting makes the block look like the one copied:
its own style is replaced, apart from where it sits on the page. Settings the target
cannot use, such as picture effects pasted onto a heading, are left out, and a notice
says how many. A paste is one undo step, and the copy carries across layouts until
Obsidian closes.

### Every setting has three controls

- **?** — what the field does, with examples and the CSS it drives.
- **Bookmark** — save this value as a named preset, then reuse it on any layout.
  Presets belong to the vault, not the layout.
- **Reset arrow** — return the field to its default. A field holding something other
  than its default is marked with a dot, so a block's changes can be counted at a
  glance.

### Simple and all settings

The panel title carries a **Fewer settings / All settings** switch. Fewer is the
default: the fields it hides are the ones a first layout can be built without. The
choice is remembered between sessions.

### Sizes are in pixels

Every size is whole pixels. Type a bare number and the unit is assumed — `12`
becomes `12px`. Colors accept anything CSS does, including theme variables like
`var(--text-muted)`, which is usually the better answer than a fixed color because
it follows light and dark themes.

---

## Blocks

Add blocks with the **+** buttons inside a container. Every block has a **Block identifier**,
which is what notes type under `blocks:`. Names are slugged as you type, so they
stay safe in YAML, and no two blocks in one layout can share one.

| Type | What it does |
|---|---|
| **Container** | Holds other blocks and arranges them |
| **Markdown** | Renders markdown — the everyday block |
| **Heading** | Renders as H1–H6, with markdown inline |
| **Picture** | A picture, from the vault or a URL |
| **Nested layout (linked)** | Draws another saved layout, live |
| **Divider** | A horizontal rule |

### Moving blocks

Each row in the tree has, on hover or selection:

- **Move up** / **Move down** — among its siblings
- **Move into the container above** / **Move out of this container**
- **Move into another container** — pick any container in the layout
- **Delete**

### Two ways to nest a layout

- **+ Nested layout (editable copy)** copies the other layout's blocks in. They
  become part of this layout and can be edited freely. It does not follow the
  original afterwards.
- **+ Nested layout (linked)** keeps a live link. Editing the other layout changes
  this one. A linked layout can be turned into a copy later with **Unlink
  layout**.

Two layouts cannot link each other — the renderer refuses, since drawing them would
never finish.

---

## Where content comes from

Select a block and set **Content source**:

| Source | Where the content comes from |
|---|---|
| **Free text** | Typed in the note under `blocks:`, or a default carried by the layout |
| **Note property (frontmatter)** | A named property of whichever note is showing it |
| **Note body section** | Everything under a given `## Heading` in the note |
| **Embed another note** | A wikilink target, rendered in place |

A list property shows as a bulleted list, in a line of text, or as one block per item — see
[One block per list item](#one-block-per-list-item).

**List in a line** (a property block, while **One block per list item** is off): what goes
between a list's items: commas, semicolons, dots, slashes or bars. `skills: [Arcana +28,
Stealth +20]` shows as `Arcana +28, Stealth +20`. A list holding a group of values stays
bulleted. Saved in the layout as the block's `listBetween`, the text between two items,
spaces included; a layout file can have any other text there.

**Length units** (a property block, with Anvil-Landmarks on): a unit by name or
symbol, such as `km` or `league`. A value that is a length and nothing else (`12 mi`,
`1,200 ft`) shows converted to it, written with Anvil-Landmarks' Decimals setting:
`19.3 km`. Anything else, or anything without Anvil-Landmarks, shows as written. The
units are Anvil-Landmarks', custom ones included; layouts redraw when they change.
Saved in the layout as the block's `unit`.

**Date calendar** (a property block): Off, Default calendar, or one of
Anvil-Chronicles' calendars by name. A value Anvil-Chronicles reads as a date in that
calendar (`1042-3-15`, `1042`, or the calendar's own words) shows as the calendar writes
it: `15 Thawmoot 1042 AF`. Anything else, or anything without Anvil-Chronicles, shows as
written; without it, the field is grayed out. Default calendar follows the one set in
Anvil-Chronicles. Layouts redraw when a calendar is added, changed or removed. Saved in
the layout as the block's `dateCalendar`: `""` for the default, or the calendar's name.

Binding is always optional and always falls back. **Fallback source** decides
what a note without that property shows: free text, or a fixed message.

A dot in **Source property** reaches inside a group of properties. With

```yaml
saves:
  fort: 5
  ref: 10
  will: 5
```

`saves.fort` reads 5. A key that is itself spelled with a dot still reads as that key,
so a flat property named `saves.fort` reads the same way.

Capitals don't matter: `level` reads a property named `Level`. When a note has two
properties that differ only in capitals, the one spelled exactly like **Source
property** is read.

Obsidian's Properties panel cannot edit groups: it shows one as raw text, marked as
a type it does not support, and changing it means switching to Source mode. For
properties you type yourself, dotted names are the easier choice — `saves.fort: 5`
stays an ordinary, editable property, and the layout reads it the same way. Groups
suit data that arrives from elsewhere, such as an import or another plugin.
Paths go into groups only, not into lists: a list's items are shown with
[One block per list item](#one-block-per-list-item).

**Source property** and **Source heading** suggest names as you type: first the ones in the
note the preview is showing — a property with its value, to recognize it by — then
those used across the vault, most widely used first. A misspelled name does not raise
an error, it just leaves the block empty, so picking from the list is the safe way.

Two more fields shape it:

- **Label text** — a prefix, written as markdown and used exactly as typed. `**Name**`
  for bold, `Name` for plain. It disappears entirely when the block is empty, so a
  missing property leaves no orphaned label.
  **Label placement**, under Text, moves it above the text or **beside** it: label in
  a column on the left, text on the right, like the rows of a fact box. With Hide
  When Empty, a row whose property is missing disappears, label and all.
- **Placeholder text** — grayed hint shown in an empty block while you are writing.

### Folding sections into the fence

A block bound to a **note body section** shows that section's text in the layout —
and the section is still there in the note, so it appears twice.

The command **Fold sections into the layout block** moves that text into the
fence, where it is only shown once, through the layout. Anything it cannot fold
safely is reported with the reason.

---

## Arranging blocks

Select a container and set **Arrangement**:

| Arrangement | Behavior |
|---|---|
| **In a grid of columns** | You say how many columns and how wide each is; blocks fill them in order |
| **Side by side, wrapping** | Each block takes only the width it needs; the line wraps when it fills |
| **One under another** | No arrangement — blocks stack like ordinary text |

### Columns

For a grid, set **Column count** (up to 12), then each column's width:

| Width | Meaning |
|---|---|
| **Shares the space** | Takes a portion of what is left after the fixed ones. `2` beside a `1` is twice as wide |
| **Fixed width** | Always that many pixels |
| **At least this wide** | Never narrower than the number, and shares the space above it |
| **Fits its content** | Exactly as wide as what is inside, and no wider |

**Grid CSS** swaps the builder for the raw track list, for anything the four
choices cannot describe — `repeat(3, max-content)`, say. A layout written that way
keeps its text box; simplify the value and the builder comes back.

### Where a block sits

Inside a grid, a block can claim a specific **Grid column** and a **Column span**, or
be left automatic. In a row or a stack there are no columns to claim, and the panel
says so rather than offering a control that would do nothing.

The **root** block has **Page alignment** — center, left or right — which
matters once the layout is narrower than the note.

---

## Styling

The Selected block panel runs in this order: **Block** (Block type, Heading level, Hide
when empty, Block identifier), **Arrangement**, **Saved styles**, **Content** (what it
shows, then its size and spacing), **Nested layouts**, then its look — **Text**,
**Typography**, **Tables**, **Lists**, **Dividers**, **Background**, **Border**,
**Effects** — then **Picture** and **Style by value**. A section a block has nothing
for is left out. All settings are optional, and everything is stored with the layout,
so it travels with an export. Fields marked *all settings* only show when the panel is
switched to **All settings**.

A few fields only appear once they would do something: **Border sides** once a border
has a style, **Gradient direction** once a gradient has a color, and a picture's
border color once its border has a width. The panel adds them as you go, keeping
your place.

**Saved styles** — **Saved style**; see [Saved styles](#saved-styles).

**Content** — after what the block shows: Block width, Maximum width, Maximum height,
Inner spacing (padding, per side), Outer spacing (margin, per side). *All settings:*
Minimum height, **Overflow** for when a capped height would clip content, and
**Print page breaks** — keep the block on one page, start it on a new page, or let it
split.

**Text** — Text font, Text color, Link color, Link underline (always, when pointed at,
never), Text size, Text weight, Text italic, Text alignment, *all settings:* Text columns
(magazine flow inside one block), and for a block with a label, Label text color and
Label placement. The link settings reach links in the blocks inside too, and a link color
of `currentColor`, **Same as the text** in its presets, follows the text color, a Style by
value rule's included.

**Typography** — Line height, Letter spacing, Letter case (UPPERCASE, lowercase, Title
Case), Small caps, and **Drop cap** (markdown blocks; the first letter sinks 2–5 lines
deep). *All settings:* Paragraph spacing, First-line indent (every paragraph after the
first), Hyphenation, Line wrapping (balanced lines for headings, no lone last words for
paragraphs), Digit style (lining, old-style, tabular), Ligatures, and Maximum lines,
which cuts the text off with an ellipsis. Then Text shadow, Text outline width and
Text outline color.

**Tables** (markdown, container and nested layout blocks) — Table width (full, or
fit to content), Table lines (every cell, between rows, outside only, none), Table line
color, Header background color, Stripe color. *All settings:* Table line width, Header
text color, Cell padding, Cell alignment, each in its place in that list. Set as
Obsidian's own table variables (`--table-border-color`, `--table-header-background`,
`--table-row-alt-background` and the like), so a theme's drawing stays. Table line
color, Header background color and Header text color also set the Bases variables
(`--bases-table-border-color`, `--bases-table-header-background`,
`--bases-table-header-color`), so an embedded base follows the block. Anvil-Tools'
Base styles tool styles every base in the vault.

**Lists** (the same blocks) — Bullet character (any text, or `none`), Bullet and
number color, List numbering (decimal, leading zero, letters, Roman). *All settings:*
List number font, List item spacing, List nest indent. Bullets and numbers use
Obsidian's list variables (`--list-marker-color`, `--list-numbered-style`,
`--list-spacing`, `--list-indent`).

Tables and Lists settings reach the blocks inside, too: set once on a container, they
apply to every table and list in it, and a block inside with its own wins.

Headings inside a block follow all of these. Obsidian normally styles headings
itself, so a heading keeps its own weight, spacing and so on until the block says
otherwise.

**Dividers** (divider blocks) — Divider line width, Divider line style, Divider line
color, Divider line length, Divider space around, and a **Divider ornament** — a
character or short text such as `❦` or `* * *` set in the middle of the line. On a
divider the Text section becomes **Ornament text**: the ornament's font, size, weight
and italic.

**Background** — Background color, a two-color gradient over it (Gradient start color,
Gradient end color, Gradient direction), and a Background picture on top with its
Background picture size, position and repeat, **Background picture dimming** (a wash
over the picture so text on top stays readable, with Dimming tone toward dark or
light), and Background picture blend to mix the picture into what is beneath it.

**Border** — Border width, Border style, Border color, Border sides (to draw the border
on chosen sides only), Corner radius (per corner). **Frame width** draws another line
around the block, with its own style, color, and gap (negative to draw it inside).
*All settings:* **Border picture**, an image used as an ornamental frame — its corners
stay as drawn (Border picture corner size, Border picture width) and its sides stretch
or tile (Border picture edges).

**Effects** — Block shadow. *All settings:* Block opacity, and Backdrop blur — frosted
glass, for a translucent background over a picture.

**Picture** (picture blocks) — where it comes from (Picture source, Picture from
property or Picture from file, Alt text, Label text, Placeholder text), then Picture
size, Picture shape (square, 4 : 3, 16 : 9…), Picture fit, Picture position, Picture
alignment, Picture corner radius, Picture border width and color, Picture shadow, and
**Picture recolor**; then Grayscale, Sepia, Brightness, Contrast, Saturation and
Picture blur sliders, Picture blend, Picture rotation (including a slight tilt) and
Picture flip.

### Recoloring an SVG

**Picture recolor** paints a single-color SVG in any color, by using its shape as a mask —
useful for interface icons that should follow your theme. It is grayed out for
photographs and other formats, where masking would flatten the picture to a
silhouette.

### Saved styles

A saved style is a named set of style settings — a card's border, background and padding, say — that
any block in any layout can use. Change the style and every block using it changes,
in every layout.

- **Save as new style…** at the top of a block's panel names the block's style and
  links the block to it.
- **Saved style** links any block to a saved style. A block uses one at most.
- The block's own settings sit on top of its style's: the empty fields show the
  style's values grayed out, and anything you set wins. The panel says how many of
  the block's settings are its own.
- **Update style** makes the style look like this block, everywhere. When other
  blocks use the style it asks first — this happens straight away, outside the
  editor's Undo.
- **Clear own settings** makes the block look exactly like its style again.
- **Unlink** keeps the block's style but copies it into the block, so later changes to
  the style leave it alone.

Styles are listed under Settings → Anvil-Layouts → Saved styles, where they can be
renamed. Deleting a style that blocks use copies its settings into each of them
first, so nothing changes how it looks. Copying a block's style (see
[Copying a style](#copying-a-style)) carries the link along with it.

### Colors

Name the colors you use — "Accent", "Ink", "Paper" — under Settings → Anvil-Layouts →
Colors, and every color field offers them as **Your colors**, at the top of its
picker. A color being picked can be saved there too, with **Save to your colors**.
Picking one links the setting to it: change the color in settings and every
layout using it changes too, in every note.

Your colors are shared by every Anvil plugin: a color named here is offered in
Anvil-Landmarks too, and changing it in either changes it in both. They're kept in
`Palettes/palette.json` in the Anvil folder, so they sync with the vault and move
with the folder.

A linked setting is written as `var(--anvil-color-accent, #b33)` — the color's name,
and the color itself to fall back on. So a layout exported to another vault still
shows the right color there, and importing it adds the colors it uses to that vault's
list. Deleting a color writes its value into each setting that used it, so nothing
changes how it looks, whichever Anvil plugin it was deleted in. The colors are
ordinary CSS variables, so your own CSS snippets can use them too.

Before 2.3.0 the colors were Anvil-Layouts' own, written `var(--al-color-accent, …)`.
They move into the shared palette by themselves. Old references keep working, and
are rewritten as their layout or style is next saved. Where the shared palette
already had a color by that name with another value, it keeps its own, and a notice
says which.

### Hard-to-read text

The editor checks each text block's color against the background behind it, as the
preview actually draws them — theme, saved style and see-through colors included. A
block below the reading guideline (WCAG: 4.5 : 1 for body text, 3 : 1 for large
text) gets a warning mark in the Blocks pane, and a note under **Text color** saying
how faint it is. Change either color and the warning goes as soon as it reads well.

It checks in the current theme only, so try light and dark if your notes are read in
both. Text over a picture or gradient, or with a shadow or outline, is not checked:
there is no one number for it.

### Printing and PDF

Layouts print, and export to PDF, the way they look: columns stay columns, and
background colors and pictures are kept. Pages break between blocks rather than
through them — a block that holds content stays on one page, and a container may
split between its blocks. **Print page breaks**, under Content in *all settings*,
changes that for one block: keep a whole stat block together, or start a chapter on a
new page.

To make a PDF, use Obsidian's own export: **⋯** at the top right of the note →
**Export to PDF**, or "Export to PDF" in the command palette. Obsidian has no
separate Print command, so print from the PDF.

---

## Fonts

Fonts belong to [Anvil-Tools](https://github.com/Aventhar/anvil-tools): its **Fonts**
tool imports font files into the vault, keeps them, and loads them in every window,
so any layout, theme or CSS snippet can use them. Anvil-Layouts names fonts; it
doesn't keep them.

### Choosing one

Select a block, open the bookmark beside **Text font**: Anvil-Tools' fonts are listed there,
each in its own face. **Choose any font…** opens the font picker, which also offers
Obsidian's own font settings (so a block can follow your text font), every font loaded
in Obsidian, your computer's fonts, and any name you type.

**Text weight** and **Text italic**, just below, choose among the family's files. Bold and
italic markdown inside the block reach the bold and italic files by themselves; Font
Weight is how the weights in between — Medium, Semibold — are reached at all.

For one of Anvil-Tools' fonts, the weight list says what you will actually get. A
weight the family has no file for reads, for instance, **Light (shows as 400)**: the
browser uses the nearest file instead. A bold with only lighter files to draw from
reads **(faked from 400)**. **Text italic** reads **(slanted)** when the family has no
italic file. Fonts installed on your computer show the plain list, since their files
cannot be seen.

### A font that isn't installed

A layout keeps the names of the fonts it uses. Where one isn't installed — a layout
from another vault, say — it's drawn in the layout's **Layout default font** until it is,
then switches by itself. The editor marks such a font as not installed under
**Text font**.

Each layout chooses its fallback under **Layout default font**, at the top of the editor:
the note's text font unless you pick another.

### From Anvil-Layouts 1.x

Anvil-Layouts 1.x imported fonts itself. Those are listed under Settings →
Anvil-Layouts → Files and fonts until you **Hand over to Anvil-Tools**: its Import fonts tool
installs them, and their old files go the way of any deleted file. Until then, layouts
show them in their default font.

---

## Showing only what a note has

**Hide when empty**, on any block, leaves it out of the note entirely when its
content resolves to nothing — rather than drawing an empty box.

The block takes no space when it goes, so the blocks after it move up to fill the
gap. A container disappears once everything inside it has gone, so an entire section
can vanish when a note supplies none of its parts.

For a row of things whose length varies from note to note, pair it with **Side by
side, wrapping**: a row makes a slot for each block that exists, so there is no gap
where a missing one would have been. A grid declares its columns up front and keeps
their spacing either way.

The editor's preview deliberately ignores this and shows those blocks as ghosts —
dimmed and dashed. Whichever note the preview borrows its data from, honoring it there
would hide the very blocks you are configuring.

### One block per list item

A property that holds a list normally shows as a bulleted list in one block. Turn on
**One block per list item**, under the block's Property name, and the block is drawn once
for each item instead. Every copy has the block's styling and label.

```yaml
rarity: Uncommon
size: Medium
traits: [Animal, Spider, Venomous]
```

A row holding a `rarity` block, a `size` block and one `traits` block with this
turned on shows five pills: Uncommon, Medium, Animal, Spider, Venomous. Another note
with eight traits shows ten pills, all from the same layout, with no numbered slots to
set up in advance.

- A single value instead of a list draws the block once, as usual.
- An empty or missing list counts as absent, so **Fallback source** and
  **Hide when empty** apply.
- On an image block, a list of pictures draws one picture per item.
- The layout still has one block. The Blocks pane shows it as "each item of traits",
  and clicking any copy in the preview selects it.

### Style by value

**Style by value**, on markdown and heading blocks, restyles or hides a block depending
on what its text says. Each rule names a word, then what to do when the block's text
is that word: change its background, text and border colors, or hide the block.

| When the text is | Then |
|---|---|
| Common | Hide the block |
| Uncommon | Orange background |
| Rare | Dark blue background |
| Unique | Purple background |

That is the rarity pill in the PF2e example. A note can keep `rarity: Common` for
sorting and searches, and the layout simply does not show it.

- Matching ignores capitals, the space around the text, and bold or link markup
  around it: `Rare`, `RARE`, `**Rare**` and `[[Rare]]` all match a rule for rare. The
  rule has to match the whole text, not part of it.
- The first rule that matches wins. Text that no rule matches keeps the block's own
  style.
- Hide works like Hide when empty: the blocks after it move up, and the editor
  preview shows the block as a ghost so it can still be selected.
- With **One block per list item**, each copy is matched on its own item, so one trait in
  a row can stand out from the rest.
- Rule colors can be palette colors, and deleting a palette color writes its value
  into rules as it does everywhere else.

---

## Saving, and what it does to your notes

Saving a layout can change what its notes should say. Anvil-Layouts scans the vault
for notes using the layout and offers, in one dialog, to:

- **Update renamed blocks** — a renamed block changes the key notes must use.
- **Reorder the `blocks:` list** to match the layout's new order.
- **Add or update the `# Property >` comments** on property-filled blocks.

It lists exactly which notes it would touch, and declining leaves every note
untouched — those blocks fall back to their placeholders until the keys are updated.
Turn on **Update notes without asking** in settings if you would rather it just
happened.

The scan runs at save, not at rename, because the editor works on a copy: renaming a
block and then discarding the edit must not have rewritten your notes in between.

---

## Sharing layouts

Layouts are portable text, exported as files in `Anvil/Exports/`, beside every Anvil
plugin's exports. Under Settings → Anvil-Layouts → Layouts:

- **Export** (the download button) on any layout saves it as a `.layout.json` file,
  **with any layouts it nests, the saved styles its blocks use and the pictures it
  names**, so it never arrives broken. Fonts don't travel in a layout export: the
  export says which of Anvil-Tools' fonts the layouts use, and Anvil-Tools exports
  them as a font package. A nested layout can also be exported on its own — the
  parent is not dragged along.
- **Export and import layouts → Export…** picks several at once and saves them as one
  file. The dialog says how much any pictures add.
- **Export and import layouts → Import…** takes a file of one layout or a whole
  package, chosen from the vault with the `Exports` folder's files first. A layout you
  already have, unchanged, is skipped, so re-importing your own backup does nothing.
  One whose id collides but whose content differs is kept under a new id, with every
  nested reference rewritten to match — importing never silently overwrites your work.
- Saved styles in an import are added to yours. One you already have, unchanged (the
  same id, or the same name and settings), is skipped, and the imported layouts use
  yours; one with the same id or name as yours but different settings is added as
  "Name (imported)", and the imported layouts use that one — your own style, which
  other layouts may use, is left alone.
- An export made with Anvil-Layouts 1.x may carry fonts. They're handed to
  Anvil-Tools' Import fonts tool, which installs them; a font it already has is never
  replaced. Without it, they're skipped and the notice names them.
- Pictures in an import go into `Anvil/Images/`, and the imported layouts are
  pointed at them. A picture your vault already has at the place the layout names is
  used where it is, so re-importing your own backup writes nothing. A different
  picture with the same file name is never replaced: the new one is saved under a
  new name.

Which pictures travel: the ones the layout itself supplies — a picture chosen for an
picture block, and any block's or saved style's background or frame picture. A picture
each note fills in, from a property or typed into the note, belongs to the note and
stays behind. Web addresses travel as they are: when an import brings layouts that
load pictures from the web, a notice names the sites, since each note showing one
contacts that site.

An export without saved styles or pictures can be imported by any version of
Anvil-Layouts. One with any of them needs a version that knows them; an older one
refuses it with a message rather than importing half. A damaged export is refused
whole too: everything in it is checked before anything is saved.

Saved styles, saved presets and colors each end their list with an **Export and
import** row: **Export** saves them all to a file in `Exports`, and **Import…** adds a
file's, skipping what you have and bringing a name you use for something else in as
"Name (imported)". Nothing of yours is replaced. Presets' **Import…** also reads the
`.config.json` files earlier versions exported, taking their presets.

---

## Better together

Anvil-Layouts is part of the **Anvil suite**: plugins for Obsidian by the same author, built to work on their own and to work better side by side. They share one look, one folder and one set of habits, so moving between them feels like using one tool.

| Plugin | What it does |
|---|---|
| [Anvil-Layouts](https://github.com/Aventhar/anvil-layouts) | Design a page once and reuse it across notes, filled from each note's properties or typed in place. |
| [Anvil-Tools](https://github.com/Aventhar/anvil-tools) | Everyday helpers, each off until you want it: fonts, glyphs, folding, views, backups and more. |
| [Anvil-Landmarks](https://github.com/Aventhar/anvil-landmarks) | Turn any picture into a scene to explore: zoom, layers, measuring and travel time, and landmarks that link to notes. |
| [Anvil-Chronicles](https://github.com/Aventhar/anvil-chronicles) | Calendars for the worlds you build, with your own months, weeks, eras and moons, and timelines of the events in your notes. |

What they share:

- **One Anvil folder.** Everything the plugins make (exports, imported fonts,
  pictures, icon sets, samples, backups) goes in one folder of your choosing, each
  kind in its own subfolder. Anvil-Tools holds the setting. The other plugins follow
  it by default, and changing it in any of them changes it for all.
- **Your fonts, everywhere.** Anvil-Tools' Import fonts brings font files into the
  vault. Every other Anvil plugin lists them in its font picker, each shown in itself,
  and follows along when one is renamed.
- **Your colors, everywhere.** The named colors you keep are one palette for every
  Anvil plugin: name a color in one, pick it in another, and changing it changes both.
- **The same pickers.** Choosing a color, a font, or a glyph (a font character, an
  emoji, an icon or an SVG picture), opens the same window in every plugin. The glyph picker
  remembers its size, folder and skin tone across them.
- **One owner per job.** Where two plugins could do the same thing, one does it and
  the other steps aside, so it never happens twice. Folding a note's properties as it
  opens, for example, belongs to Anvil-Tools' Fold properties.
- **They look and feel alike.** Settings, dialogs and wording follow the same rules,
  colors always come from your theme, and everything works on phones and tablets
  unless it says **Desktop only**.
- **Each stands alone.** The plugins talk through small published interfaces, never
  each other's insides. Install one, two or all of them in any order. When one is
  missing, switched off or older, the others carry on with what they have.

With Anvil-Layouts in particular:

- **Fonts from Anvil-Tools** appear in the editor's font list. A layout export says
  which of them it uses, and Anvil-Tools can pack those fonts so they travel with it.
- **Fold properties** in Anvil-Tools can leave notes that hold a layout open, so the
  properties a layout reads stay in view while you fill them in.
- **Inline glyphs** in Anvil-Tools work inside layouts, so a statblock can show
  action symbols from an icon font, or a recipe card its status markers.
- **Anvil-Landmarks** (planned): a landmark's popup showing its note drawn with its
  layout, so a place on a map pops up as a finished card, and a block showing a
  place's spot on its map inside a layout.

## Commands

| Command | What it does |
|---|---|
| **Open layout editor** | Opens the editor, on the current note's layout |
| **Fill in this note's layout** | A form for the text this note supplies to its layout |
| **Insert layout block** | Inserts a fence at the cursor, naming your first layout and listing its property-filled blocks |
| **Fold sections into the layout block** | Moves section text into the fence so it is not shown twice |

---

## Settings

Every setting below turns up in Obsidian's settings search.

**Layouts** — a row per layout with **Edit**, **Duplicate**, **Export** and
**Delete** (which asks first, and redraws the notes using it at once), **+** for a new
layout, and **Export and import layouts** last.

**Saved styles** — a row per saved style, with how many blocks use it, and **Edit**
(its name), **Duplicate**, **Export** and **Delete**, then **Export and import saved
styles**.

**Colors** — the colors every Anvil plugin shares. **+** adds one, and a row per
color: its name, the color (a picker, or any CSS color typed in), where Anvil-Layouts
uses it, and **Delete**, then **Export and import colors**.

**Saved presets** — each preset you saved on a field in the editor, with **Delete**,
then **Export and import saved presets**.

**Editor**

- *Open the editor as* — a dialog over Obsidian (the default), a separate window,
  or a tab. Always a tab on mobile.
- *Update notes without asking* — apply note updates on save without the dialog.

**Samples** — *Sample layouts*: **Install…** downloads the worked examples from GitHub
and puts them in a folder you choose, `Anvil/Samples/Anvil-Layouts Examples` unless you
pick another: four layouts, a note using each, and their pictures. A file already in
that folder by the same name is kept, and a layout you have changed is kept beside the
sample rather than replaced; the sample notes then use the sample. Each file is checked
against the samples your version was built with, and nothing is installed if one
differs.

**Files and fonts** — where fonts are now (any imported before 2.0 are listed, with
**Hand over to Anvil-Tools**), and the *Anvil folder*, shared by every Anvil plugin
(`Anvil` unless you change it):

- **Use Anvil folder location from Anvil-Tools settings** — on by default. Anvil-Layouts
  then uses the folder set in [Anvil-Tools](https://github.com/Aventhar/anvil-tools),
  and changing the folder here changes it there, for every Anvil plugin. Off,
  Anvil-Layouts keeps a folder of its own, and its own colors. Grayed out while Anvil-Tools (1.0 or later)
  isn't installed or is off; the folder last used stays in use meanwhile.
- **Anvil folder** — taken when you leave the field. Changing it moves Anvil-Layouts'
  `Images` folder and its samples (`Samples/Anvil-Layouts Examples`, not the other
  plugins' samples), and the shared `Palettes/palette.json`, there, with Obsidian's own
  rename, so links follow. Where a folder of that name is already, files move in beside
  what's there, and a name taken gets " 2". Exports stay where they were saved.

A picture a layout names by its path follows it when it's renamed or moved, in the
Anvil folder or anywhere else in the vault.

Folding properties as a note opens is now
[Anvil-Tools](https://github.com/Aventhar/anvil-tools)' *Fold properties*.

---

## When something will not render

A red box appears in place of the layout, saying what is wrong and what to do about
it. The common causes:

- **No layout of that name** — the box lists the layouts your vault does have. The
  name is the layout's id, not its title.
- **Could not read this block** — the YAML is malformed. The box shows a correct
  block to copy. Usually an unquoted colon, or the wrong indentation under `blocks:`.
- **Picture not found** — paths are relative to the vault root, like
  `Attachments/photo.jpg`. Check capitalization: a file the editor finds may not be
  found by the renderer.

---

## What it touches

Anvil-Layouts itself makes one network request, and only when you ask for it:
**Install…** under *Sample layouts* downloads the sample files in `examples/` from this
repository on GitHub, as tagged for the version you have (30 files, about 1 MB). It sends nothing
about you or your vault, and what arrives is notes, pictures and layouts — data, not
code. It has no telemetry and no remote code, and it writes nothing outside your
vault. The only other thing it reads from outside is a file you pick yourself, with
**Choose files…** or **Choose file…**.

**Pictures from the web are the exception.** An image block, a background or a frame
can name a web address, and a layout showing one loads it from that site whenever a
note using the layout is drawn, as any web picture in a note would. The site sees
your IP address and when the note was opened. A layout someone sends you can carry
such addresses, so importing one that does names the sites it loads from. To keep a
layout offline, use pictures saved in your vault.

It writes to notes only when you ask it to: saving in **Fill in** or editing text in
place writes that layout block's entries; **Fold sections into the layout
block** moves sections into the block; saving a layout and accepting the offered
note updates rewrites block names and the block list; and installing the samples
adds new notes. A note open in an editor is changed through that editor, so typing
not yet saved is kept, and only the text that changes is replaced; a note open
nowhere goes through Obsidian's own locked read-modify-write, so an edit made
meanwhile is not overwritten.

It creates files in the Anvil folder, `Anvil/` unless you change it: pictures that
arrive with an import in `Images/`, and exports you save to the vault, layouts and
config, in `Exports/`. Your colors are kept in `Palettes/palette.json` there,
shared with the other Anvil plugins.
Changing the Anvil folder moves `Images/`, `Samples/` and the palette with it.
Installing the samples writes them into the folder you choose, `Samples/` unless you
pick another. Handing fonts over to Anvil-Tools sends their old files to the trash,
as any deleted file goes, once Anvil-Tools has its own copies.

An imported layout is **data, not code** — it cannot run anything. It does carry
markdown that gets rendered and styling applied to its own blocks, so treat a layout
someone sends you the way you would treat a note someone sends you.

---

## Reporting a problem

Found a bug, or have an idea? [Open an issue](https://github.com/Aventhar/anvil-layouts/issues/new/choose)
on GitHub (a free GitHub account is needed). The form asks for what's useful:

- which part it is: a layout in a note, the editor, fonts, sharing;
- what happened, and the steps that make it happen;
- your Anvil-Layouts version (Settings → Community plugins) and Obsidian version
  (Settings → General);
- your device: macOS, Windows, Linux, iPhone or iPad, or Android.

Please check the [open issues](https://github.com/Aventhar/anvil-layouts/issues) first, in
case it's already there, and leave anything private out of screenshots and sample
notes.

## Development

Requires Node.js 20.19 or later.

```
npm install
npm run dev     # watch and rebuild on save
npm run build   # typecheck + production bundle
npm run check   # typecheck only
npm test        # run the tests
npm run lint    # Obsidian's own lint rules and CSS check, as its plugin review runs them
```

The tests in `test/` cover what runs without Obsidian: font names and matching,
settings from earlier versions, export and import, saved styles, copying styles, background CSS and
the starter layouts, and the sample layouts as they ship. `test/support/obsidian.ts`
stands in for the `obsidian` module.

`npm run lint` runs [eslint-plugin-obsidianmd](https://github.com/obsidianmd/eslint-plugin),
the rules Obsidian's community plugin review applies. Its `no-unsupported-api` rule
also fails on any Obsidian API newer than `minAppVersion` in `manifest.json`, so the
version promised there is checked, not just hoped for. It then runs `npm run lint:css`,
the review's check of `styles.css` for browser features Obsidian only partly supports.
Like the review, it ignores stylelint-disable comments, so a flagged feature is written
another way. Both should report nothing.

Clone into `<vault>/.obsidian/plugins/anvil-layouts/`. A fresh clone has no `main.js`
until you build. Pair with [Hot Reload](https://github.com/pjeby/hot-reload) and add
a `.hotreload` file here to reload automatically on rebuild.

Release with `npm version patch|minor|major`, which carries the new number into
`manifest.json` and `versions.json` and tags the bare version — `0.2.0`, not
`v0.2.0`, which Obsidian will not match. Pushing the tag (`git push origin 0.2.0`)
runs the tests, builds, and leaves a draft GitHub release with `main.js`,
`manifest.json` and `styles.css` attached and the tag's message as its notes;
publish it from GitHub once it reads right.

## Design

Architecture, schema and the reasoning behind the tradeoffs are in
[DESIGN.md](../DESIGN.md). Worth reading before changing the schema or renderer — it
records invariants that are not obvious from the code, such as why layout styles
must never live in `styles.css`.

## Prior art

Built after surveying the community plugin registry. Anvil-Layouts deliberately does
not compete on callout styling ([Callout Manager](https://github.com/eth-p/obsidian-callout-manager))
or columns ([Multi-Column Markdown](https://github.com/ckRobinson/multi-column-markdown)).
[Fantasy Statblocks](https://github.com/Obsidian-TTRPG-Community/fantasy-statblocks)
is the closest architectural precedent — frontmatter binding, JSON import/export, a
form-based layout editor — but is TTRPG-specific.

## License

MIT — see [LICENSE](../LICENSE). The sample layouts' credits are in [examples/README.md](../examples/README.md).
