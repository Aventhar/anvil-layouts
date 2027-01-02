# Anvil-Layouts

Anvil-Layouts lets you design a page once, then reuse it in as many notes as you like: recipe cards, character sheets, book notes, magazine-style articles, encyclopedia entries. Each note fills the layout with its own text and properties, and your notes stay ordinary Markdown that still reads fine without the plugin.

![The layout editor in Obsidian: the list of blocks at the top right, the table settings of the selected block at the bottom left, and a live preview of a fifth edition statblock filled with a note's data at the bottom right](docs/anvil-layouts-editor.jpg)

<table>
<tr>
<td width="33%"><img src="docs/recipe-card.jpg" alt="A recipe card drawn by a layout: a tilted photo of a cheeseburger beside the title, marks for time and heat, ingredients and a timing table beside a numbered method"></td>
<td width="33%"><img src="docs/gazetteer-entry.jpg" alt="A gazetteer entry for an invented harbor town on parchment in a gilded frame: the article with a drop cap beside a fact box with a map, distances, dates and trade goods as pills"></td>
<td width="33%"><img src="docs/magazine-feature.jpg" alt="A magazine feature about the Moon: a photo cover with the title over it, a drop-capped opening in two columns, a pull quote between double rules and a strip of the eight phases"></td>
</tr>
<tr>
<td>A recipe card. Marks the note leaves out don't appear, and the timing table is a section of the note.</td>
<td>A gazetteer entry. Lengths show in your unit and dates in your calendar, with Anvil-Landmarks and Anvil-Chronicles.</td>
<td>A magazine feature, with a drop cap, two columns and a strip of figures sharing one saved style.</td>
</tr>
<tr>
<td><img src="docs/pf2e-statblock.jpg" alt="A Pathfinder Second Edition statblock for an invented queen: trait pills, a band with her coat of arms and motto, and her stats, strikes and actions"></td>
<td><img src="docs/pf2e-creature.jpg" alt="The same Pathfinder Second Edition statblock layout for an invented fire spider, with no coat of arms, so the band is left out"></td>
<td><img src="docs/statblock-5e.jpg" alt="A fifth edition statblock for an invented undead captain, under a banner of a ruined keep in moonlight, with an ability table and its traits, actions and reactions"></td>
</tr>
<tr>
<td>A Pathfinder Second Edition statblock. Rarity is colored by value, and each trait is a pill.</td>
<td>The same layout for a creature with no art: the band for it is left out.</td>
<td>A fifth edition statblock, its ability table and actions pulled from the note's sections.</td>
</tr>
</table>

## Contents

- [Installing](#installing)
  - [From Community plugins](#from-community-plugins)
  - [With BRAT, for testing pre-releases](#with-brat)
  - [Manually](#by-hand)
  - [Requirements](#requirements)
- [Getting started](#getting-started)
  - [Make your first layout](#make-your-first-layout)
  - [Try the sample layouts](#try-the-sample-layouts)
- [Using a layout in a note](#using-a-layout-in-a-note)
  - [Add a layout to a note](#add-a-layout-to-a-note)
  - [Read and change the layout block](#read-and-change-the-layout-block)
  - [Fill in a note's text with a form](#fill-in-a-notes-text-with-a-form)
  - [Edit text right on the page](#edit-text-right-on-the-page)
  - [Fold note sections into the layout block](#fold-note-sections-into-the-layout-block)
  - [Show another note's layout block](#show-another-notes-layout-block)
  - [Use the Anvil sidebar](#use-the-anvil-sidebar)
- [The layout editor](#the-layout-editor)
  - [Open the editor](#open-the-editor)
  - [Find your way around](#find-your-way-around)
  - [Start a new layout](#start-a-new-layout)
  - [Save, undo, revert and duplicate](#save-undo-revert-and-duplicate)
  - [Preview with a different note](#preview-with-a-different-note)
  - [Find and fold settings](#find-and-fold-settings)
  - [Help, presets and reset buttons](#help-presets-and-reset-buttons)
  - [Typing sizes and colors](#typing-sizes-and-colors)
- [Building with blocks](#building-with-blocks)
  - [Add a block](#add-a-block)
  - [Name a block](#name-a-block)
  - [Move or delete a block](#move-or-delete-a-block)
  - [Put one layout inside another](#put-one-layout-inside-another)
- [Filling blocks from your notes](#filling-blocks-from-your-notes)
  - [Choose where a block's content comes from](#choose-where-a-blocks-content-comes-from)
  - [Show a note property](#show-a-note-property)
  - [Show lengths in your unit](#show-lengths-in-your-unit)
  - [Show dates in your calendar](#show-dates-in-your-calendar)
  - [Show a section of the note](#show-a-section-of-the-note)
  - [Embed another note](#embed-another-note)
  - [Show a picture](#show-a-picture)
  - [Add a label or a placeholder](#add-a-label-or-a-placeholder)
  - [Decide what an empty block shows](#decide-what-an-empty-block-shows)
- [Arranging blocks](#arranging-blocks)
  - [Put blocks in columns](#put-blocks-in-columns)
  - [Put blocks side by side](#put-blocks-side-by-side)
  - [Place a block in a grid](#place-a-block-in-a-grid)
  - [Position the layout on the page](#position-the-layout-on-the-page)
- [Styling blocks](#styling-blocks)
  - [Text and typography](#text-and-typography)
  - [Tables and lists](#tables-and-lists)
  - [Size and space](#size-and-space)
  - [Borders and frames](#borders-and-frames)
  - [Backgrounds](#backgrounds)
  - [Shadows and other effects](#shadows-and-other-effects)
  - [Pictures](#pictures)
  - [Dividers](#dividers)
  - [Copy and paste a style](#copy-and-paste-a-style)
  - [Saved styles](#saved-styles)
  - [Your colors](#your-colors)
  - [Hard-to-read text warnings](#hard-to-read-text-warnings)
- [Fonts](#fonts)
  - [Choose a font](#choose-a-font)
  - [Fonts that aren't installed](#fonts-that-arent-installed)
  - [Fonts from Anvil-Layouts 1.x](#fonts-from-anvil-layouts-1x)
- [Showing only what a note has](#showing-only-what-a-note-has)
  - [Hide empty blocks](#hide-empty-blocks)
  - [List in a line](#list-in-a-line)
  - [One block per list item](#one-block-per-list-item)
  - [Style by value](#style-by-value)
- [Saving a layout and updating notes](#saving-a-layout-and-updating-notes)
- [Printing and PDF](#printing-and-pdf)
- [Sharing layouts](#sharing-layouts)
  - [Export one layout](#export-one-layout)
  - [Export several layouts](#export-several-layouts)
  - [Import layouts](#import-layouts)
  - [What travels with a layout](#what-travels-with-a-layout)
  - [Move your setup to another vault](#move-your-setup-to-another-vault)
- [Settings](#settings)
  - [Layouts](#layouts)
  - [Saved styles list](#saved-styles-list)
  - [Colors](#colors)
  - [Saved presets](#saved-presets)
  - [Editor](#editor)
  - [Samples](#samples)
  - [Files and fonts](#files-and-fonts)
- [Commands](#commands)
- [Using it with the other Anvil plugins](#using-it-with-the-other-anvil-plugins)
- [On phones and tablets](#on-phones-and-tablets)
- [Troubleshooting](#troubleshooting)
- [What it changes in your vault](#what-it-changes-in-your-vault)
- [Getting help](#getting-help)
- [More](#more)

## Installing

### From Community plugins

1. Open **Settings → Community plugins**.
2. If you see **Turn on community plugins**, select it.
3. Select **Browse**, and search for "Anvil-Layouts".
4. Select **Anvil-Layouts**, then **Install**.
5. Select **Enable**.

Updates arrive the same way as for any community plugin: **Settings → Community plugins → Check for updates**.

### With BRAT

Use BRAT only if you want to try a version before it reaches the community list. BRAT installs plugins straight from GitHub.

1. Install and enable **Obsidian42 - BRAT** from Community plugins.
2. Open the command palette (Cmd+P on a Mac, Ctrl+P on Windows and Linux) and run **BRAT: Add a beta plugin for testing**.
3. Paste `Aventhar/anvil-layouts` and confirm.
4. Enable **Anvil-Layouts** under **Settings → Community plugins**.

To update later, run **BRAT: Check for updates to all beta plugins**.

### By hand

1. Open the [latest release](https://github.com/Aventhar/anvil-layouts/releases) on GitHub.
2. Download `main.js`, `manifest.json` and `styles.css`.
3. In your vault, open the hidden `.obsidian` folder, then `plugins`, and make a folder named `anvil-layouts`. Put the three files in it.
4. Restart Obsidian, then enable **Anvil-Layouts** under **Settings → Community plugins**.

Those three files are the whole plugin.

### Requirements

- Obsidian 1.14.0 or newer.
- Works on desktop (Mac, Windows, Linux) and on phones and tablets. Opening the editor as **A separate window** is Desktop only; see [On phones and tablets](#on-phones-and-tablets).
- Nothing else is needed. [Anvil-Tools](https://github.com/Aventhar/anvil-tools) is optional; install it if you want to use your own font files in layouts.

## Getting started

### Make your first layout

This walkthrough makes a small card that shows a heading and one of the note's properties, with a border and a background. It takes about five minutes.

1. Make a new note named "My first card".
2. Give it a property: open the command palette (Cmd+P or Ctrl+P), run **Add file property**, name it `subtitle`, and type a value such as "Made with Anvil-Layouts".
3. Select the grid icon in the left ribbon (its tooltip says **Open layout editor**). The layout editor opens over Obsidian.
4. Select **New…**. The **New layout** gallery opens. Select **Blank**.
5. In **Layout name** at the top, type "First card".
6. In the **Blocks** pane at the top right, select **+ Add block**, then **Heading**. A heading block is added and selected.
7. In the **Selected block** pane at the bottom left, find **Default text** and type "Hello".
8. In the **Blocks** pane, select **+ Add block**, then **Markdown**. A text block is added under the heading.
9. In **Selected block**, set **Block identifier** to `subtitle`. Set **Content source** to **Note property (frontmatter)** ("frontmatter" is another word for a note's properties). In **Source property**, type `subtitle`, or pick it from the list that appears.
10. Select the top row in the **Blocks** pane. This is the container that holds everything else. Now style it:
    - Under **Border**, set **Border width** to `1`, **Border style** to **Solid**, and **Corner radius** to `8`.
    - Under **Content**, type `16` in each box of **Inner spacing**.
    - Under **Background**, select the color swatch beside **Background color** and pick a color.

    The **Preview** pane at the bottom right shows the result as you go, filled with the note you have open.
11. Select **Save**, then close the editor.
12. In your note, put the cursor on an empty line below the properties. Open the command palette and run **Anvil-Layouts: Insert layout block**.
13. Move the cursor away from the inserted lines, or switch to Reading view. Your card appears, showing "Hello" and your subtitle.

To change the heading for this note only, point at the card and select **Fill in** at its top right.

> **Tip:** **Insert layout block** names your first layout. If you already had other layouts, it may name one of those. See [Read and change the layout block](#read-and-change-the-layout-block) to switch it.

> **Tip:** Instead of **Blank** in step 4, you can start from a built-in starter: **Card**, **Article**, **Profile**, **Stat Block**, **Gallery** or **Pull Quote**. Each one is drawn live in the gallery, ready to rename and restyle.

### Try the sample layouts

Five finished layouts and the notes that use them show what the plugin can do: a recipe card, a magazine feature, a gazetteer entry, and statblocks for Pathfinder Second Edition and fifth edition. Most are set in the Reach, the made-up world the other Anvil plugins' samples share.

1. Open **Settings → Anvil-Layouts**.
2. Under **Samples**, find **Sample layouts** and select **Install…**.
3. Choose a **Folder** (it's `Anvil/Samples/Layouts` unless you change it). A new folder is made if needed.
4. Select **Install**.

The samples are downloaded from GitHub (about 1 MB) and put in that folder. Open any of the sample notes to see its layout, then open the editor to see how it is built. A file already in that folder with the same name is kept, not replaced. The [examples page](examples/README.md) says what each sample shows.

## Using a layout in a note

### Add a layout to a note

A note shows a layout through a **layout block**. This is a kind of code block: a few lines of text between two lines of three backticks (the ` key, usually left of the 1 key). Obsidian draws a code block specially instead of showing its text, and Anvil-Layouts draws the layout in its place.

The quickest way to add one:

1. Open the note and put the cursor where the layout should go.
2. Open the command palette and run **Anvil-Layouts: Insert layout block**.

It inserts a layout block naming your first layout. If that layout reads any properties, it lists them too, so you can see where the content comes from.

> **Tip:** In Live Preview, Obsidian shows the raw text of a code block while the cursor is inside it. A layout block on the very first line of a note shows as raw text when the note opens, because the cursor starts there. Put properties or a blank line above it. **Insert layout block** adds the blank line for you when the cursor is on the first line.

### Read and change the layout block

A layout block looks like this:

````markdown
```anvil-layouts
layout: layout_k3x9f2
blocks:
  intro: |
    Text for this note only.
    It can run over several lines.
  method: Step one, step two.
  title: # Property > title
```
````

- ` ```anvil-layouts ` opens the block and says it belongs to Anvil-Layouts. The last line, ` ``` `, closes it.
- `layout:` names the layout to draw. This is the layout's **id**, not its name. You can see each layout's id under its name in **Settings → Anvil-Layouts → Layouts**. To switch a note to another layout, replace the id.
- `blocks:` lists text this note gives to the layout. Each line starts with two spaces, then a block's **Block identifier**, a colon, and the text. Blocks you don't list show the layout's own text.
- `|` after the colon means "the text continues on the next lines". Indent those lines by four spaces.
- `# Property > title` is a reminder, not a setting. It shows that the `title` block takes its content from the note's `title` property.

You rarely need to type this by hand: [Fill in](#fill-in-a-notes-text-with-a-form) writes it for you. If you do type it, put text that contains a colon in quotes, like `title: "Genus: Quercus"`. The [reference](docs/REFERENCE.md#the-layout-block) has the full rules.

### Fill in a note's text with a form

**Fill in** gives you a form for every piece of text this note supplies to its layout, so you never have to edit the layout block by hand.

1. Point at a layout in a note and select **Fill in** at its top right. On touch screens the button is always shown. You can also run **Anvil-Layouts: Fill in this note's layout** from the command palette.
2. The form lists each block that takes text from the note, with the note's current text. The layout's own text shows grayed out as a hint. Blocks from layouts nested inside are grouped under **From "…"**. Picture blocks have a **Choose…** button to pick a picture from your vault.
3. Change what you like, then select **Save**, or press Cmd+Enter (Mac) or Ctrl+Enter (Windows and Linux).

Only the fields you changed are written into the note. Every other line stays as it was. Leave a field empty to show the layout's own text again.

Blocks that read a property or section also appear in the form when they fall back to free text, with a note saying when that text is shown.

### Edit text right on the page

In Live Preview you can change a block's text where it is drawn.

1. Point at the layout. Blocks whose text comes from the note show a dashed outline.
2. Click one. It becomes a text box in the block's own font and colors.
3. Type your change.
4. Click away, or press Cmd+Enter or Ctrl+Enter, to save. Press Escape to cancel. In a heading, Enter saves too.

Saving writes that one entry into the layout block, as **Fill in** does. Emptying the box brings back the layout's own text. Links inside the text still open when clicked. Reading view stays read-only.

> **Tip:** A block set to **Hide when empty** has nothing to click until it has text. Give it its first text with **Fill in**.

### Fold note sections into the layout block

A block can show a section of the note (everything under a heading). The section then appears twice: once in the layout, and once in the note below it. This command moves the text into the layout block, so it only shows once.

1. Open the note.
2. Run **Anvil-Layouts: Fold sections into the layout block** from the command palette.

A message says how many sections were folded. If a section can't be folded safely, a dialog explains why and, where it can, offers to fix it.

### Show another note's layout block

To show one note's layout in another, such as a character's card in the note of the town they live in, write a layout block with a `show:` line in place of `layout:`, linking to the note:

````markdown
```anvil-layouts
show: "[[Quercus robur#Infobox]]"
```
````

It draws that note's layout block as it is there, with that note's properties and text, and draws it again when the note changes. After the `#` comes which of the note's layout blocks to show:

- **A heading**: the first layout block under it.
- **`^` and a block id**: the layout block with that id on the line after it, as Obsidian writes `^facts` after a block you link to.
- **A layout's name or id**: the first layout block using that layout.
- **Nothing**: the note's first layout block.

`[[#Infobox]]` shows a layout block of the same note. A block that shows another has no **Fill in** button, and its text can't be edited on the page: change it in its own note. Rename or move that note and the `show:` lines follow it.

### Use the Anvil sidebar

The Anvil sidebar is one panel in Obsidian's right sidebar, shared by every Anvil plugin
you have installed. It follows the note you're reading and shows what each plugin can do
with it, one section each:

- **Landmarks** (Anvil-Landmarks): the scene in the note: its views, layers and overlays
  (with settings each view can have its own), measuring, study, tours and landmarks.
- **Layouts** (Anvil-Layouts): which layout the note uses, with buttons to fill in its
  text, edit the layout, and change a block's style right there.
- **Tools (note)** (Anvil-Tools): the note's properties folded or not, hidden properties,
  Note view's lock, and the inline glyphs the note uses.
- **Tools (vault)** (Anvil-Tools): the last backup with **Back up now**, the trash and the
  spelling list.

![A note with a map window and a gazetteer layout, and the Anvil sidebar beside it: Layouts with the layout the note uses, Landmarks and Chronicles folded, Tools (note) with its properties, hidden properties, lock and glyphs, and Tools (vault) with the last backup, the trash and the spelling list](docs/anvil-sidebar.jpg)

*The Anvil sidebar with all three plugins installed. Landmarks is folded here; select its heading to open it.*

To open it, select the anvil button in the left ribbon, or run **Show Anvil sidebar**
from the command palette. A section with nothing for the note you're reading says so under its heading.
Select a section's heading to fold or unfold it; the panel remembers which are folded. The gear at the right of a heading opens that plugin's settings.

In the **Layouts** section, **Uses** shows the note's layout. Choose another from the menu
to switch the note to it: only the block's `layout:` line changes. A note with several
layout blocks gets one row each. Beside the menu are **Fill in** (the pencil, for a
layout with text the note gives it), **Edit layout** (the grid) and **Layout settings**
(the cog). A change made here keeps anything you've typed in the note and not yet saved.

For a note with no layout block yet, the section offers **Add a layout**: choose one from
the menu and select **Add**. The block goes at the end of the note. To put one where your
cursor is instead, run **Anvil-Layouts: Insert layout block**.

To change the layout without opening the editor, select **Layout settings** (the
cog). Choose a **Block**, or **Whole layout**, and its settings
show below, the same ones the layout editor shows: what it shows, where it sits, its
text, colors, borders and more. **All settings** shows the ones most layouts never
need, as in the editor. Changes are saved as you make them, for every note that uses the
layout, and **Undo** takes back the last change made there, while Obsidian is open.

Renaming, adding and removing blocks, and changing a block's type, are left to the
layout editor, since they change what notes keep their text under. A layout open in the
editor is changed there: the sidebar says so, with **Show the editor**.

If the block has text under a name its layout has no block for, the row says
**Not shown** and names it. That text doesn't appear in the note. This usually happens
after a block is renamed in the editor and you chose not to update the notes. Rename
the entry in the note to match the block, or add a block with that name to the layout.

## The layout editor

### Open the editor

Do any of these:

- Select the grid icon in the left ribbon (**Open layout editor**).
- Run **Anvil-Layouts: Open layout editor** from the command palette.
- In **Settings → Anvil-Layouts → Layouts**, select **Edit** (the pencil) beside a layout.

The editor opens on the layout the current note uses. If the note uses several, it asks **Which layout do you want to edit?**

It opens as a dialog over Obsidian, titled **Edit** and the layout's name (**New layout** for one not saved yet); a tab or window shows the same title. To have it open as a separate window or a tab instead, change **Open the editor as** in [settings](#editor). As a dialog, closing it with unsaved changes asks **Save**, **Discard** or **Keep editing**. Switching to another layout or starting a new one asks the same. As a tab or window, it keeps unsaved changes when it closes, and tells you to open the editor again to get them back.

### Find your way around

The editor has four panes:

| Pane | Where | What it's for |
|---|---|---|
| Header | Top left | Choose a layout, **New…**, **Duplicate**, undo and redo, **Revert**, **Save**. Below them: **Layout name**, **Layout description**, **Layout default font**, **Gallery visibility** and **Preview grid** |
| **Blocks** | Top right | The tree of blocks in the layout. Select, add, move and delete blocks |
| **Selected block** | Bottom left | Every setting for the selected block |
| **Preview** | Bottom right | The layout as a note will show it, filled with a real note's data |

**Preview grid** (on by default) outlines every block in the preview, even empty ones. With it on, you can click a block in the preview to select it.

Right-click a block in the preview for **Copy style**, **Paste style**, and **Select the container around it**, which steps out to the block that holds it.

### Start a new layout

1. Select **New…** in the header, or **+** (**New layout**) under **Layouts** in **Settings → Anvil-Layouts**.
2. The **New layout** gallery opens:
   - **Blank** starts empty.
   - **Built in** offers the starters: **Card**, **Article**, **Profile**, **Stat Block**, **Gallery** and **Pull Quote**.
   - **Your starters** lists your own layouts that have **Gallery visibility** turned on.
3. Pick one. You get an unsaved copy to change as you like.

To offer one of your layouts in the gallery, open it and turn on **Gallery visibility** (the layout must be saved first). To take it out, select the × on its card in the gallery; the layout itself is kept.

### Save, undo, revert and duplicate

- **Save** stores the layout. It shows as **Save •** while there are unsaved changes. Every note using the layout updates straight away.
- **Undo** and **Redo** are the two arrow buttons. You can also press Cmd+Z and Shift+Cmd+Z on a Mac, or Ctrl+Z and Ctrl+Y on Windows and Linux. Changes made close together undo as one step.
- **Revert** throws away everything since the last save, after asking.
- **Duplicate** makes an unsaved copy named "… copy".
- **Layout name** is the layout's display name. **Layout description** is an optional note to yourself, shown in the settings list.

Saving can offer to update the notes that use the layout; see [Saving a layout and updating notes](#saving-a-layout-and-updating-notes).

### Preview with a different note

The preview fills the layout with a real note's properties, sections and text. A line at the top of the preview says which note it is using.

By default it follows the note you have open. To keep it on one note:

1. Select **Preview with…** at the top of the preview.
2. Pick a note. Notes that use this layout come first, marked **uses this layout**.

The choice is saved with the layout, and follows the note if you rename or move it. To go back to following the open note, pick **The open note**.

### Find and fold settings

The **Selected block** pane can hold many settings. These help you find the one you want:

- **Find a setting**: the search box at the top of the pane (or press Cmd+F or Ctrl+F). It shows only matching settings, and also matches common web design words (for example, "margin" finds **Outer spacing**) and words in the help text. Press Escape to clear it.
- **Fold a section**: click a section's heading to fold or unfold it. Option-click (Mac) or Alt-click (Windows and Linux) folds or unfolds them all. Folded sections stay folded next time.
- **Fewer settings** and **All settings**: the switch beside the pane's title. **Fewer settings** (the default) hides the settings a first layout doesn't need. Switch to **All settings** to see everything. If a setting in this manual is missing, switch to **All settings**.
- **Reorder the buttons** beside the pane's title by dragging one onto another, or right-click one for **Move left**, **Move right** and **Reset toolbar order**.

The pane only shows settings that do something for the selected kind of block. Some appear only once they would matter, such as **Border sides** once a border has a style.

### Help, presets and reset buttons

Each setting has three small buttons:

- **?** explains the setting, with examples.
- The bookmark button (**Presets**) saves the current value as a named preset, so you can reuse it on any layout. Choose **Save current value as preset…**. Saved presets appear in the same menu, and are listed in [settings](#saved-presets).
- The reset arrow returns the setting to its default. A setting that isn't at its default is marked with a dot, so you can see what you've changed at a glance.

### Typing sizes and colors

- Sizes are in pixels. Type a plain number, such as `12`, and pixels are assumed.
- For a color, select the swatch to open the color picker. It offers **Your colors** (see [Your colors](#your-colors)), a **Theme color** that follows light and dark themes, any color you pick, and an **Opacity** slider. You can also type a color name, such as `teal`, or a color code, such as `#336699`.

## Building with blocks

A layout is a tree of blocks. The top block is a container that holds all the others.

| Block | What it does |
|---|---|
| **Container** | Holds other blocks and arranges them in a grid, a row or a stack |
| **Markdown** | Shows text, with bold, links, lists and anything else a note can show. The everyday block |
| **Heading** | Shows a heading, from H1 to H6 (set it with **Heading level**) |
| **Picture** | Shows a picture from your vault or the web |
| **Divider** | A line across the page, with an optional ornament in the middle |
| **Nested layout (linked)** | Draws another of your layouts, kept up to date with it |

### Add a block

1. In the **Blocks** pane, find the container you want to add to. Its **+ Add block** button sits right under it.
2. Select **+ Add block**, then the kind of block: **Markdown**, **Heading**, **Picture**, **Container** or **Divider**, most used first, then **Nested layout (linked)** or **Nested layout (editable copy)…**.

The new block is added at the end of that container and selected, ready to set up. To change a block's kind later, use **Block type** in **Selected block**.

### Name a block

Every block except the top one has a **Block identifier**. This is the word a note uses in its layout block to give that block text. New blocks get a plain name such as `text` or `heading`. Rename them to something meaningful, like `intro` or `method`. Names are made safe as you type (lowercase, no spaces), and no two blocks in a layout can share one.

If you rename a block that notes already use, Anvil-Layouts offers to update those notes when you save.

### Move or delete a block

Point at a block's row in the **Blocks** pane, or select it, to show its buttons: **Move up** and **Move down** move it among the blocks beside it, and **More** (or a right-click on the row) has the rest:

- **Move into the container above** puts it inside the container directly above it.
- **Move out of this container** moves it up a level.
- **Move into another container…** lists every container it can go to.
- **Copy style** and **Paste style**.
- **Delete** removes it, along with anything inside it. Undo brings it back.

### Put one layout inside another

You can reuse a whole layout as part of another, for example a shared header.

- **Nested layout (editable copy)…**, under **+ Add block**, copies the other layout's blocks in. They become part of this layout and you can change them freely. They don't follow later changes to the original.
- **Nested layout (linked)**, under **+ Add block**, draws the other layout live. Choose it under **Nested layout**. When you change the other layout, this one changes too. To turn a linked layout into a copy later, use **Unlink layout** → **Copy into this layout**.

A layout can't contain itself, directly or through other layouts.

## Filling blocks from your notes

### Choose where a block's content comes from

Select a Markdown or Heading block and set **Content source**, under **Content**:

| Choice | Where the content comes from |
|---|---|
| **Free text — type it in the note** | Text the note supplies (with **Fill in**, or typed in the layout block), or the layout's own **Default text** |
| **Note property (frontmatter)** | One of the note's properties |
| **Note body section (## heading)** | Everything under a heading in the note |
| **Embed another note** | Another note, or part of one, shown in place |

### Show a note property

1. Set **Content source** to **Note property (frontmatter)**.
2. In **Source property**, type the property's name. Suggestions appear as you type: first the properties of the note in the preview, with their values, then those used across your vault. Picking from the list avoids typos; a misspelled name doesn't cause an error, it leaves the block empty. Capitals don't matter: `level` reads a property named `Level`.

A property that holds a list shows as a bulleted list. To show it in a line of text, see [List in a line](#list-in-a-line). To show each item in its own copy of the block, see [One block per list item](#one-block-per-list-item). To show lengths converted to one unit, see [Show lengths in your unit](#show-lengths-in-your-unit); to show dates in one of your calendars, see [Show dates in your calendar](#show-dates-in-your-calendar).

**Properties inside a group.** A dot in **Source property** reaches inside a group of properties. For example, `saves.fort` reads the `fort` value inside a `saves` group. Obsidian's Properties panel can't edit groups, so for properties you type yourself, it is simpler to name the property `saves.fort` directly; Anvil-Layouts reads it the same way. The [reference](docs/REFERENCE.md#where-content-comes-from) has more detail.

### Show lengths in your unit

With [Anvil-Landmarks](https://github.com/Aventhar/anvil-landmarks) installed, a block can show a property that's a length in the unit you choose. A note can say `distance: 12 mi` and the layout shows **19.3 km**.

1. Select a block that shows a note property.
2. In **Length units**, type a unit, such as `km`, `ft` or `league`. Suggestions list the units your vault knows.

The units are Anvil-Landmarks': the built-in ones, and any you've added in its settings (Settings → Anvil-Landmarks → Measuring), such as a league of 3 miles. Its **Decimals** setting decides how many decimal places show.

Only a value that is a length and nothing else converts: `12 mi`, `1,200 ft`, `3.5 leagues`. A bare number, words, or a unit that doesn't convert to the one chosen shows as written. Each item of a list converts on its own. Without Anvil-Landmarks, every value shows as written, and the setting is hidden until you've set it.

### Show dates in your calendar

With [Anvil-Chronicles](https://github.com/Aventhar/anvil-chronicles) installed, a block can show a property that's a date in one of your calendars, written the calendar's way. A note can say `founded: 1042-3-15` and the layout shows **15 Thawmoot 1042 AF**.

1. Select a block that shows a note property.
2. In **Date calendar**, choose **Default calendar**, or a calendar by name.

**Default calendar** follows the one set in Anvil-Chronicles' settings, so changing it there changes every block that uses it. A calendar chosen by name stays that calendar. Layouts redraw when you add, change or remove a calendar.

A value Anvil-Chronicles reads as a date in that calendar shows in its words: a year alone, a month, or a day, with a time if it has one. Anything else shows as written. Each item of a list is read on its own. Without Anvil-Chronicles, every value shows as written, and the setting is grayed out.

### Show a section of the note

1. Set **Content source** to **Note body section (## heading)**.
2. In **Source heading**, type the heading's text (without the `#` signs), or pick it from the suggestions.

The block shows everything under that heading. The section also still shows in the note itself; to show it only once, use [Fold note sections into the layout block](#fold-note-sections-into-the-layout-block).

### Embed another note

1. Set **Content source** to **Embed another note**.
2. In **Source note or block**, type the note's name, as you would inside a `[[link]]`.

### Show a picture

1. Add a **Picture** block.
2. Under **Picture**, set **Picture source**:
   - **A fixed picture** shows the same picture in every note. Type its path in **Picture from file**, or select the picture button beside it (**Choose picture**). A web address starting with `https://` works too.
   - **Note property (frontmatter)** lets each note bring its own picture. Type the property's name in **Picture from property**. The property can hold a path or a link, such as `[[cover.jpg]]`. **Fallback picture** is shown when a note has none.
3. Fill in **Alt text**: it describes the picture for screen readers, and shows if the file is missing.
4. Optionally add **Label text**, shown above the picture as a caption.

How the picture is sized, cropped and styled is under [Pictures](#pictures).

### Add a label or a placeholder

- **Label text** puts text before the block's content, such as `**Servings:**`. It uses the same formatting as a note: `**bold**` for bold. When the block is empty, the label disappears too, so a missing property doesn't leave a lonely label. **Label placement** (under **Text**) puts it before the text, above it, or **Beside the text, in two columns**, like the rows of a fact box. **Label text color** colors the label alone.
- **Placeholder text** is a grayed hint shown in an empty block while you're writing the note.

### Decide what an empty block shows

For a block that reads a property, section or embed, **Fallback source** decides what a note without it shows:

- **Free text typed in the note**: the note's own text for that block, if it has some.
- **A fixed message**: the text you type in **Fallback text**.
- **Nothing**.

To leave an empty block out altogether, turn on [Hide when empty](#hide-empty-blocks).

## Arranging blocks

Select a container and look under **Arrangement**. **Arrangement** sets how the blocks inside it are laid out:

| Choice | What it does |
|---|---|
| **In a grid of columns** | You choose how many columns and how wide each is. Blocks fill them in order |
| **Side by side, wrapping** | Each block takes only the width it needs, and the row wraps onto a new line when it fills |
| **One under another** | Blocks stack like ordinary text |

**Gap between blocks** sets the gap (16 pixels unless you change it). **Vertical alignment** and **Horizontal alignment** decide where blocks sit when there is room to spare.

### Put blocks in columns

1. Select a container and set **Arrangement** to **In a grid of columns**.
2. Set **Column count** (up to 12).
3. Under **Column widths**, choose each column's width:
   - **Shares the space**: takes a share of the room left over. A column set to `2` beside one set to `1` is twice as wide.
   - **Fixed width**: always that many pixels.
   - **At least this wide**: never narrower than the number, and grows to share the space.
   - **Fits its content**: exactly as wide as what's inside.

For anything these can't describe, **Grid CSS** lets you type the column widths as web code. See the [reference](docs/REFERENCE.md#columns).

### Put blocks side by side

Set **Arrangement** to **Side by side, wrapping**. This suits rows of short items whose number changes from note to note, such as tags or "pills", because a block that is hidden leaves no gap.

### Place a block in a grid

Inside a grid, select a block and look under **Arrangement**:

- **Grid column** puts it in a particular column, or **Full width** across all of them. **Automatic — next free slot** is the default.
- **Column span** makes it span several columns.
- **Grid row** puts it in a particular row.

### Position the layout on the page

Select the top block. Under **Arrangement**, **Page alignment** places the whole layout at the center, left or right. This matters when the layout is narrower than the note, for example after setting **Maximum width**.

## Styling blocks

Every block has style settings, grouped in sections in the **Selected block** pane. Everything is optional, and every style is stored with the layout, so it travels when you share it. This chapter names each group and what it is for. The [reference](docs/REFERENCE.md#styling) describes every setting in detail.

Headings inside a block follow the block's text settings, too.

### Text and typography

- **Text**: **Text font**, **Text color**, **Link color**, **Link underline**, **Text size**, **Text weight**, **Text italic**, **Text alignment**, (in **All settings**) **Text columns**, which flows the text in columns like a magazine, and for a block with a label, **Label text color** and **Label placement**. For links that match the text around them, choose **Same as the text** from **Link color**'s presets.
- **Typography**: **Line height**, **Letter spacing**, **Letter case** (such as UPPERCASE or Title Case), **Small caps**, and **Drop cap**, a large first letter that sinks two to five lines deep. **All settings** adds **Paragraph spacing**, **First-line indent**, **Hyphenation**, **Line wrapping**, **Digit style**, **Ligatures**, and **Maximum lines**, which cuts text off with "…". Then **Text shadow**, **Text outline width** and **Text outline color**.

Fonts have their own chapter: [Fonts](#fonts).

### Tables and lists

Markdown, Container and Nested layout blocks have two more sections. Their settings reach every table and list in the block, and in the blocks inside it, so you can set them once on a container for a whole layout. A block inside with its own settings wins. Left unset, tables and lists keep your theme's style.

- **Tables**: **Table width** (full width, or as wide as its content), **Table lines** (around every cell, between rows, around the table only, or none), **Table line color**, **Header background color** and **Stripe color**, a color behind every other row. **All settings** adds **Table line width**, **Header text color**, **Cell padding** and **Cell alignment** (top, middle or bottom). A base embedded in the block takes its **Table line color**, **Header background color** and **Header text color** too. To style every base in your vault, use Anvil-Tools' **Base styles**.
- **Lists**: **Bullet character**, any text such as a dash, an arrow or ★ in place of the theme's dot, or `none`; **Bullet and number color**; and **List numbering**: 1, 2, 3, 01, 02, letters, or Roman numerals. **All settings** adds **List number font**, **List item spacing** and **List nest indent**.

### Size and space

Under **Content**:

- **Block width**, **Maximum width** and **Maximum height**. **All settings** adds **Minimum height**.
- **Inner spacing** (padding) and **Outer spacing** (margin). Each has four boxes: top, right, bottom and left.
- **Overflow** (**All settings**) decides what happens when content is taller than **Maximum height**: **Show anyway**, **Clip**, or **Scroll**.
- **Print page breaks** (**All settings**); see [Printing and PDF](#printing-and-pdf).

### Borders and frames

Under **Border**:

- **Border width**, **Border style** (**Solid**, **Dashed**, **Dotted**, **Double**), **Border color**, and **Border sides** to draw it on some sides only.
- **Corner radius**, set per corner.
- **Frame width** draws another line around the block, with its own **Frame style**, **Frame color** and **Frame gap**. A negative gap draws it inside the block.
- **Border picture** (**All settings**) uses a picture as an ornamental frame. Its corners stay as drawn, and its sides stretch or tile (**Border picture edges**).

### Backgrounds

Under **Background**:

- **Background color**.
- A two-color gradient: **Gradient start color**, **Gradient end color** and **Gradient direction**.
- **Background picture**, from your vault or the web, with **Background picture size**, **Background picture position** and **Background picture repeat**.
- **Background picture dimming** lays a wash over the picture so text on top stays readable. **Dimming tone** sets dark or light.
- **Background picture blend** mixes the picture into what's beneath it.

### Shadows and other effects

Under **Effects**: **Block shadow**. **All settings** adds **Block opacity**, and **Backdrop blur** for a frosted-glass effect over a picture.

### Pictures

Picture blocks have a **Picture** section near the end of their settings. After where the picture comes from, it has:

- **Picture size**, **Picture shape** (such as square, 4 : 3 or 16 : 9), **Picture fit**, **Picture position**, **Picture alignment**, **Picture corner radius**, **Picture border width** and color, **Picture shadow**, and **Picture recolor**.
- **Grayscale**, **Sepia**, **Brightness**, **Contrast**, **Saturation**, **Picture blur**, **Picture blend**, **Picture rotation** (including a slight tilt) and **Picture flip**.

**Picture recolor** paints a one-color SVG picture (such as an icon) in any color, so it can match your theme. It is grayed out for photos and other pictures, where it would flatten the picture into a silhouette.

### Dividers

Divider blocks have a section called **Dividers**: **Divider line width**, **Divider line style**, **Divider line color**, **Divider line length**, **Divider space around**, and **Divider ornament**, a character or short text set in the middle of the line, such as `❦` or `* * *`. On a divider, the **Text** section becomes **Ornament text**, for the ornament's font, size and weight.

### Copy and paste a style

Give one block another's style.

1. Select the block whose style you want, and select the **Copy style** button beside the **Selected block** title. You can also right-click the block in the **Blocks** pane or the preview and choose **Copy style**.
2. Select the block to change, and select **Paste style** (or right-click and choose it).

The target block takes on the copied style, except for where it sits on the page. Settings that don't apply to the target (such as picture effects pasted onto a heading) are left out, and a message says how many. A paste is one undo step. The copied style lasts until Obsidian closes, so you can paste it into another layout.

### Saved styles

A saved style is a named style, such as "Card" with its border, background and padding, that any block in any layout can use. Change the style, and every block using it changes.

Under **Saved styles**, after a block's **Arrangement**:

- **Save as new style…** names the block's current style and links the block to it.
- **Saved style** links the block to an existing saved style. A block uses one style at most.
- The block's own settings sit on top of the style's. Empty settings show the style's values grayed out, and anything you set wins.
- **Update style** makes the style look like this block everywhere it is used. If other blocks use it, it asks first. This can't be undone with the editor's undo.
- **Clear own settings** makes the block look exactly like its style again.
- **Unlink** stops using the style but keeps its settings as the block's own.

You can rename, duplicate, export or delete saved styles in [settings](#saved-styles-list). Deleting a style that blocks use copies its settings into each of those blocks first, so nothing changes how it looks.

### Your colors

Give names to the colors you use, such as "Accent", "Ink" or "Paper", and pick them in any color setting. Change a named color, and every layout using it changes too.

- To add one, go to **Settings → Anvil-Layouts → Colors** and select **Add color**. Type its name and choose the color.
- Or, in the color picker, pick a color and use **Save to your colors** → **Save and use**.
- To use one, open any color setting's picker. Your colors are listed at the top, under **Your colors**.

Your colors are shared with every Anvil plugin: a color named here is offered in Anvil-Landmarks too, and changing it in either changes it in both. Deleting a color writes its value into every setting that used it, so nothing changes how it looks.

A layout you export carries its colors with it, so it looks right in another vault, and importing it adds those colors to that vault's list.

To take all your colors to another vault, use **Export and import colors** at the end of **Settings → Anvil-Layouts → Colors**. **Export** saves them to a file in the `Exports` folder inside your Anvil folder. In the other vault, **Import…** adds the file's colors to that vault's list. A color whose name it uses for another color comes in as "Name (imported)", so nothing there changes.

### Hard-to-read text warnings

The editor checks each block's text color against the background behind it. If the text is too faint to read comfortably, the block gets a warning mark in the **Blocks** pane, and a note under **Text color** says how faint it is. The warning goes away as soon as the colors read well.

It checks the current theme only, so try both light and dark if your notes are read in both. Text over a picture or gradient, or with a shadow or outline, isn't checked.

## Fonts

Font files belong to [Anvil-Tools](https://github.com/Aventhar/anvil-tools): its **Import fonts** tool brings font files into your vault and loads them everywhere. Anvil-Layouts uses those fonts by name. Without Anvil-Tools, you can still use the fonts on your computer and Obsidian's own fonts.

### Choose a font

1. Select a block. Under **Text**, find **Text font**.
2. Select the bookmark button beside **Text font**. Fonts imported with Anvil-Tools are listed, each shown in its own typeface.
3. For more, choose **Choose any font…**. The font picker also offers Obsidian's own font settings (so a block can follow your text font), every font loaded in Obsidian, your computer's fonts, and any name you type.

**Text weight** and **Text italic**, below it, choose among the font's styles. For a font imported with Anvil-Tools, the list says what you will actually see. For example, **Light (shows as 400)** means the font has no light file, so the nearest one is used. **(faked from 400)** and **(slanted)** mean the bold or italic is imitated rather than designed.

### Fonts that aren't installed

A layout remembers the names of its fonts. If one isn't installed in the vault where the layout is shown (for example, a layout from someone else), the layout uses its **Layout default font** until the font is installed, then switches by itself. The editor marks such a font as not installed under **Text font**.

To choose a layout's default font, use **Layout default font** → **Choose…** in the editor's header. It is the note's text font unless you choose another.

### Fonts from Anvil-Layouts 1.x

Version 1 of Anvil-Layouts imported fonts itself. If you have any, they are listed under **Settings → Anvil-Layouts → Files and fonts**. Select **Hand over to Anvil-Tools** to move them into Anvil-Tools (its **Import fonts** tool must be on). Their old copies then go to the trash. Until you do, layouts show them in their default font.

## Showing only what a note has

### Hide empty blocks

Turn on **Hide when empty** for a block, and it is left out entirely when it has nothing to show, rather than drawing an empty box. The blocks after it move up to fill the space. A container with **Hide when empty** disappears once everything inside it has gone, so a whole section can vanish when a note has none of its parts.

For a row of items whose number varies, use **Side by side, wrapping**: a hidden block leaves no gap. A grid keeps its column spacing either way.

The editor's preview still shows hidden blocks, dimmed and dashed, so you can select and set them up.

### List in a line

A property that holds a list normally shows as a bulleted list. To show it as a line of text, choose what goes between its items from **List in a line** (under **One block per list item**): commas, semicolons, dots, slashes or bars.

For example, `skills: [Arcana +28, Stealth +20]` with the label `**Skills**` and commas shows as "**Skills** Arcana +28, Stealth +20".

- Semicolons read better when the items have commas of their own.
- A list that holds a group of values stays a bulleted list, since a group can't fit in a line.
- The menu isn't there while **One block per list item** is on.

### One block per list item

A property that holds a list normally shows as a bulleted list in one block. Turn on **One block per list item** (under **Source property**) and the block is drawn once for each item, each with the block's styling and label.

For example, with these properties:

```yaml
rarity: Uncommon
size: Medium
traits: [Animal, Spider, Venomous]
```

a row with a `rarity` block, a `size` block and a `traits` block with **One block per list item** turned on shows five "pills": Uncommon, Medium, Animal, Spider, Venomous. A note with eight traits shows ten, from the same layout.

- A single value, not a list, draws the block once.
- An empty or missing list counts as empty, so **Fallback source** and **Hide when empty** apply.
- On a picture block, a list of pictures draws one picture per item.

### Style by value

**Style by value** (on Markdown and Heading blocks) changes a block's style, or hides it, depending on what its text says.

1. Select the block and find **Style by value**.
2. Select **Add** to add a rule.
3. In **Rule condition**, type a word, such as `Rare`.
4. In **Rule style**, choose **Change its colors** (and pick the background, text and border colors) or **Hide the block**.

For example, a rarity pill can hide when it says "Common", show orange for "Uncommon" and purple for "Unique". The note can keep `rarity: Common` for sorting and searching, without it showing.

- Matching ignores capital letters, spaces around the text, and bold or link formatting. The rule must match the whole text.
- The first matching rule wins. Text that matches no rule keeps the block's own style.
- With **One block per list item**, each copy is matched on its own item.
- To delete a rule, select its trash button (**Delete this rule**).

## Saving a layout and updating notes

Some changes to a layout mean the notes using it should change too: a renamed block, a new order of blocks, or blocks that now read properties. When you **Save**, Anvil-Layouts looks for notes that use the layout and, if any need it, opens one dialog that:

- lists what would change,
- lists the notes affected, and
- offers to update them, or **Leave them**.

Choosing **Leave them** changes no notes. A block whose name changed then shows the layout's own text in those notes until they are updated. Turn on **Always update, without asking** in the dialog, or **Update notes without asking** in [settings](#editor), to skip the question from then on.

## Printing and PDF

Layouts print and export to PDF as they look: columns stay columns, and background colors and pictures are kept. Pages break between blocks rather than through them.

To make a PDF, use Obsidian's own export: select the **⋯** menu at the top right of the note, then **Export to PDF**. To print, print the PDF.

To control page breaks for one block, select it and set **Print page breaks** under **Content** (in **All settings**):

- **Keep on one page**: for example, keep a whole statblock together.
- **Start a new page**: for example, start each chapter on a fresh page.
- **Split across pages if needed**.

## Sharing layouts

Layouts can be copied to another vault or sent to a friend. Everything below is in **Settings → Anvil-Layouts**.

### Export one layout

1. Under **Layouts**, find the layout and select **Export** (the download button).
2. The layout is saved as a file in the `Exports` folder inside your Anvil folder, with any layouts and pictures it uses. A message says where.

### Export several layouts

1. Under **Layouts**, find **Export and import layouts** and select **Export…**.
2. Tick the layouts you want, or use **Select all** or **Select none**.
3. Select **Export**. They're saved as one file in the `Exports` folder inside your Anvil folder.

### Import layouts

1. Put the file you were sent in your vault.
2. Under **Layouts**, find **Export and import layouts** and select **Import…**.
3. Choose the file. Files in the `Exports` folder are listed first, newest first.

Importing never overwrites your own work:

- A layout you already have, unchanged, is skipped. Re-importing your own backup changes nothing.
- A layout with the same id as one of yours but different content is added as a new layout.
- A saved style with the same id or name as yours but different settings is added as "Name (imported)", and your own is left alone.
- Pictures that come with the layouts go into the `Images` folder inside your Anvil folder. A different picture with the same file name is saved under a new name, never replaced.
- If the layouts load pictures from websites, a message names the sites.
- A damaged export, or one from a newer version that this version can't read fully, is refused whole, with a message.

### What travels with a layout

An export includes:

- the layout itself, and any layouts nested inside it;
- the saved styles its blocks use;
- the pictures the layout supplies (a fixed picture, a background or a frame picture), and the named colors it uses.

It doesn't include:

- pictures each note brings, from a property or typed into the note;
- fonts. The export message says which Anvil-Tools fonts the layout uses; Anvil-Tools can export those fonts separately as a font package.

An export made with Anvil-Layouts 1.x may carry fonts. When imported, they're handed to Anvil-Tools' **Import fonts** tool if it is on; otherwise they're skipped and the message names them.

### Move your setup to another vault

Your saved styles, saved presets and colors each have their own **Export and import** row at the end of their list in **Settings → Anvil-Layouts**:

1. Select **Export**. A file is saved in the `Exports` folder inside your Anvil folder.
2. In the other vault, select **Import…** in the same row and choose the file.

Importing adds to what you have; nothing of yours is replaced. Something you have already is skipped, and one whose name you use for something else comes in as "Name (imported)". **Import…** under **Saved presets** also reads a `.config.json` file exported by an earlier version, taking its presets.

## Settings

Open **Settings → Anvil-Layouts**. Every setting here also turns up in Obsidian's settings search. The groups come in the same order as in every Anvil plugin: what you make first, then how the editor behaves, then samples and files.

### Layouts

One row per layout, showing its name, its id and its description, with these buttons:

- **Edit** (pencil): open it in the editor.
- **Duplicate** (copy): save a copy, "Name copy", beside it.
- **Export** (download): save it as a file in the `Exports` folder, with any layouts and pictures it uses.
- **Delete** (trash): delete it, after asking. Notes using it say it's missing, straight away, until it's back.

**+** at the top of the list (**New layout**) opens the editor on a new layout, blank or from a starter. **Export and import layouts**, at the end, exports the layouts you choose as one file, or imports a file of them. See [Sharing layouts](#sharing-layouts).

### Saved styles list

Under **Saved styles**, one row per saved style, saying how many blocks use it and in which layouts, with **Edit** (rename it), **Duplicate**, **Export** and **Delete**. Deleting asks first; blocks using the style keep their style. **Export and import saved styles**, at the end, takes them to another vault. See [Move your setup to another vault](#move-your-setup-to-another-vault).

### Colors

The named colors every Anvil plugin shares. **+** (**Add color**) adds one. Each row has the color's name, the color itself (select it to pick, or type any color), where your layouts use it, and **Delete**. **Export and import colors**, at the end, saves them to a file for another vault or adds a file's colors. See [Your colors](#your-colors).

### Saved presets

Under **Saved presets**, each value you saved with a setting's bookmark button in the editor, with the setting it belongs to. **Delete** (the trash button) removes it, after asking. **Export and import saved presets**, at the end, takes them to another vault.

### Editor

- **Open the editor as**: where the layout editor opens. **A dialog over Obsidian** (the default) sits over your notes and closes when you're done. **A separate window** (Desktop only) can sit beside the note you are styling. **A tab** sits among your notes. On phones and tablets it is always a tab.
- **Update notes without asking**: off by default. When off, saving a layout asks before updating the notes that use it. When on, it updates them without asking. See [Saving a layout and updating notes](#saving-a-layout-and-updating-notes).

### Samples

- **Sample layouts**: **Install…** downloads four finished layouts and their notes from GitHub into a folder you choose. See [Try the sample layouts](#try-the-sample-layouts).

### Files and fonts

- **Use Anvil folder location from Anvil-Tools settings**: on by default. When on, Anvil-Layouts uses the Anvil folder set in Anvil-Tools, and changing it here changes it for every Anvil plugin. When off, Anvil-Layouts keeps its own folder and its own colors, apart from the other Anvil plugins. It is grayed out while Anvil-Tools isn't installed or is turned off.
- **Anvil folder**: the folder where Anvil-Layouts keeps its files: `Exports`, `Images` (pictures that come with imported layouts) and its samples, in `Samples/Layouts`. It is `Anvil` unless you change it. A change is taken when you leave the field or press Enter. It moves `Images`, the samples and the shared colors file to the new place, and links follow. The other Anvil plugins' samples and exports stay where they are.
- **Fonts**: says where fonts come from now (Anvil-Tools). If you have fonts from Anvil-Layouts 1.x, they are listed here with **Hand over to Anvil-Tools**. See [Fonts from Anvil-Layouts 1.x](#fonts-from-anvil-layouts-1x).

Folding a note's properties as it opens is no longer part of Anvil-Layouts. It is now **Fold properties** in Anvil-Tools.

## Commands

Open the command palette (Cmd+P on a Mac, Ctrl+P on Windows and Linux) and type "Anvil-Layouts" to see these.

| Command | What it does |
|---|---|
| **Anvil-Layouts: Fill in this note's layout** | Opens a form for the text this note gives its layout. See [Fill in a note's text with a form](#fill-in-a-notes-text-with-a-form) |
| **Anvil-Layouts: Insert layout block** | Inserts a layout block at the cursor, naming your first layout and listing the properties it reads |
| **Anvil-Layouts: Fold sections into the layout block** | Moves note sections that a layout shows into the layout block, so they show only once |
| **Anvil-Layouts: Open layout editor** | Opens the layout editor on the current note's layout. Also on the ribbon, as a grid icon |
| **Show Anvil sidebar** | Opens the [Anvil sidebar](#use-the-anvil-sidebar). It's offered by one Anvil plugin at a time, so its name starts with whichever that is. Also on the ribbon, as an anvil |

**Insert layout block** and **Fold sections into the layout block** are only available while a note is open for editing.

## Using it with the other Anvil plugins

Anvil-Layouts is part of the Anvil suite: Obsidian plugins by the same author that work on their own and fit together when used side by side. Install any of them, in any order.

- **[Anvil-Tools](https://github.com/Aventhar/anvil-tools)** is a set of everyday helpers, each off until you turn it on. With Anvil-Layouts:
  - **Import fonts** brings your own font files into the vault, and Anvil-Layouts lists them in its font picker. It can also package the fonts a layout uses, so they travel with an export.
  - **Fold properties** can leave notes that hold a layout unfolded, so the properties the layout reads stay in view while you fill them in.
  - **Inline glyphs** work inside layouts, so a statblock can show symbols from an icon font.
- **[Anvil-Landmarks](https://github.com/Aventhar/anvil-landmarks)** turns a picture or map into a scene you can explore: zoom in, add layers, measure distances, and place landmarks that link to notes. With Anvil-Layouts, a block can [show lengths in your unit](#show-lengths-in-your-unit), using Anvil-Landmarks' units, your own included.
- **[Anvil-Chronicles](https://github.com/Aventhar/anvil-chronicles)** gives the worlds you build calendars of their own, and timelines of the events in your notes. With Anvil-Layouts, a block can [show dates in your calendar](#show-dates-in-your-calendar).

What the plugins share:

- **One sidebar.** The [Anvil sidebar](#use-the-anvil-sidebar) has a section from each plugin for the note you're reading.
- **One Anvil folder.** Everything the plugins make (exports, imported fonts, pictures, samples) goes into one folder, each kind in its own subfolder. Anvil-Tools holds the setting, and the others follow it unless you turn that off.
- **Your fonts.** Fonts imported with Anvil-Tools appear in every Anvil plugin's font picker.
- **Your colors.** Named colors are one palette for every Anvil plugin. Name a color in one, pick it in another, and changing it changes both.
- **The same pickers.** Choosing a color or a font opens the same window in every Anvil plugin.

## On phones and tablets

Anvil-Layouts works on phones and tablets as well as on desktop.

- Layouts show in notes in Reading view and Live Preview, as on desktop.
- **Fill in** is always shown on layouts on touch screens, since there is no pointer to hover with.
- The layout editor always opens as a tab. **A separate window** is Desktop only.
- The editor has four panes and many settings, so it is easiest to use on a tablet or a computer. A layout made on a computer works on your phone if your vault syncs.

The plugin has been tested mostly on desktop. If something doesn't work on your phone or tablet, please [report it](#getting-help).

## Troubleshooting

**A red box appears where my layout should be.**
The box says what's wrong and how to fix it. The most common messages:

- **No layout named "…" in this vault.** The `layout:` line must hold the layout's id, not its name. The box lists the ids your vault has. You can also find each id under the layout's name in **Settings → Anvil-Layouts → Layouts**.
- **Could not read this block.** The layout block's text has a typing mistake. Usually it is text containing a colon without quotes around it, or lines under `blocks:` not indented by two spaces. The box shows a correct example to copy. Using **Fill in** avoids these mistakes.
- **This block needs a "layout:" line.** Add a `layout:` line with the layout's id.
- **Nested layout "…" not found in this vault.** A layout inside this one was deleted or came from another vault. Import it, or select the block in the editor and choose a different **Nested layout**.
- **Circular layout reference.** Two layouts contain each other. Remove one of the nested layouts.

**A picture shows "Picture not found".**
Paths start from the top of your vault, like `Attachments/photo.jpg`. Check that the file still exists and that the spelling and capital letters match. Picking the picture with the **Choose picture** button avoids typos.

**The layout shows as plain text.**
In Live Preview, a code block shows its raw text while the cursor is inside it. Click elsewhere in the note. If the layout block is on the very first line of the note, add a blank line or properties above it.

**A block that reads a property is empty.**
Check the spelling of **Source property** against the note's properties. Capitals don't matter. Pick it from the suggestions to be sure. Also check **Preview with…** in the editor: the preview may be showing a note that doesn't have that property.

**A font doesn't show.**
The font may not be installed in this vault. The layout then uses its default font, and the editor marks the font as not installed under **Text font**. Import the font with Anvil-Tools' **Import fonts** tool; the layout switches to it by itself. If you used fonts in Anvil-Layouts 1.x, hand them over to Anvil-Tools under **Settings → Anvil-Layouts → Files and fonts**.

**The "Fill in" form says there's nothing to fill in.**
Every block in the layout reads a property or a section, so the note has no text to give it. Edit the properties instead, or change a block's **Content source** to **Free text — type it in the note**.

**Fill in says it couldn't save.**
The `blocks:` lines in the note's layout block are written in a way the form can't edit. Put each entry on a line of its own, then try again.

**I closed the editor and lost my changes.**
If the editor was a tab or a window, your unsaved changes were kept. Open the layout editor again to get them back. As a dialog, the editor asks before closing: **Save**, **Discard** or **Keep editing**.

**I changed a block's name and notes lost their text.**
The notes still use the old name. Save the layout again and accept the offer to update notes, or change the name in each note's layout block by hand.

**A PDF splits a block across pages, or puts a break in the wrong place.**
Select the block in the editor, switch to **All settings**, and set **Print page breaks** under **Content**.

**The editor warns that text is hard to read.**
The text color is too close to the background behind it. Change either one until the warning goes. See [Hard-to-read text warnings](#hard-to-read-text-warnings).

**The samples didn't install.**
Installing the samples needs an internet connection, since they are downloaded from GitHub. The message says what went wrong. Files that were already in the folder are kept.

**A message says the settings were saved by a newer version.**
You use Anvil-Layouts on several devices and one has a newer version. Update the plugin on this device.

## What it changes in your vault

**Your notes.** Anvil-Layouts changes a note only when you ask it to:

- **Insert layout block** adds a layout block at the cursor.
- Saving in **Fill in**, or editing text on the page, writes that layout block's entries.
- **Fold sections into the layout block** moves sections into the layout block.
- Saving a layout and accepting the offer to update notes changes block names and the order of entries in those notes' layout blocks.
- Renaming or moving a note that other notes show with `show:` changes their `show:` lines to match, as Obsidian does for links outside code blocks.
- Installing the samples adds new notes.

Your notes stay ordinary Markdown. Without the plugin, a layout block shows as a plain code block, and all your text is still there.

**Its own files.** Your layouts, saved styles, presets and editor preferences are kept in the plugin's own settings file inside the hidden `.obsidian` folder. Inside your Anvil folder (`Anvil` unless you change it), it writes:

- `Exports`: layouts, saved styles, presets and colors you export.
- `Images`: pictures that came with imported layouts.
- `Samples/Layouts`: the sample layouts' notes and pictures, if you install them (or the folder you choose).
- `Palettes/palette.json`: your named colors, shared with the other Anvil plugins.

Handing fonts over to Anvil-Tools sends their old copies to the trash once Anvil-Tools has its own.

**The internet.** Anvil-Layouts connects to the internet only when you select **Install…** for the sample layouts. It then downloads the sample files from this plugin's GitHub page. It sends nothing about you or your vault, and has no tracking.

One thing to know: a picture in a layout can be a web address. A note showing such a picture loads it from that website whenever the note is drawn, as any web picture in a note would, and the website can see that. When you import layouts that load web pictures, a message names the sites. To keep a layout offline, use pictures saved in your vault.

An imported layout can't run anything. It is a description of blocks and styles, like a note someone sends you.

## Getting help

Found a problem, or have an idea? [Open an issue on GitHub](https://github.com/Aventhar/anvil-layouts/issues/new/choose) (you need a free GitHub account). First check the [open issues](https://github.com/Aventhar/anvil-layouts/issues), in case it's already there.

Please include:

- which part it is about: a layout in a note, the editor, fonts, or sharing;
- what happened, what you expected, and the steps that make it happen;
- your Anvil-Layouts version (**Settings → Community plugins**) and Obsidian version (**Settings → General**);
- your device: Mac, Windows, Linux, iPhone, iPad or Android;
- the layout, if one is involved: **Export** beside it in **Settings → Anvil-Layouts → Layouts** saves it as a file in `Exports`, ready to attach to the issue;
- the text of any red error box.

Leave anything private out of screenshots and sample notes.

## More

- [Anvil-Layouts reference](docs/REFERENCE.md): the layout block's syntax, every setting in depth, and notes for developers.
- [Sample layouts](examples/README.md): what each sample shows, and their credits.
- [Design notes](DESIGN.md): how the plugin is built and why.
- [Contributing](CONTRIBUTING.md): how to report problems and suggest changes.
- [License](LICENSE): MIT.
- [Anvil-Tools](https://github.com/Aventhar/anvil-tools) and [Anvil-Landmarks](https://github.com/Aventhar/anvil-landmarks), the other Anvil plugins.
