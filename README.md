# Layout Forge

Compose reusable, data-bound page layouts for [Obsidian](https://obsidian.md).

One layout template, applied across many notes, filled from each note's own data —
or free-typed. Recipe cards, character sheets, project dashboards, magazine spreads.

> **Status: v0.1, early.** The renderer, template library, and a form-based editor
> work. Drag-and-drop editing is not built yet.

## What it does

Define a layout once, then apply it to any note. Each block in the layout can:

- **Take free-typed markdown** — the default. No configuration needed.
- **Bind to a note property** — `title`, `ingredients`, whatever is in the frontmatter.
- **Pull a section from the note body** — everything under a given `## Heading`.
- **Nest another saved layout** — as an editable copy, or as a live link.
- **Embed another note.**

Binding is always optional and always falls back, so notes with incomplete
frontmatter degrade gracefully instead of breaking.

### Layout engine

Layouts are CSS Grid. Column and row tracks are written directly, which means
fixed and dynamic sizing in the same layout:

| Track | Behavior |
|---|---|
| `1fr`, `2fr` | Dynamic — shares leftover space |
| `240px`, `18rem` | Fixed |
| `minmax(180px, 1fr)` | Fixed floor, flexible above it |
| `auto` | Sized to content |

Blocks can span (`1 / -1` for full width), and a single block can flow its text
into newspaper-style columns.

### Composing layouts

A layout can be nested inside another two ways, both in the Blocks pane:

| | **Nested layout (editable copy)** | **Nested layout (linked)** |
|---|---|---|
| Blocks belong to | this layout | the other layout |
| Editable here | yes | no |
| A note can type into them | yes | no |
| Source changes later | no effect | flow through |

A copy arrives with its names made unique, so the same layout can be copied in twice.
A linked block offers **Replace with a copy** if you later want to adjust it here.

### Portability

Layouts export as JSON with their styling embedded and their nested dependencies
bundled, so an exported layout arrives in another vault fully styled and intact.
Export one layout at a time, or every layout in the vault as a single package.

Import merges rather than replaces. A layout you already have, unchanged, is skipped,
so re-importing your own backup is a no-op. One whose id collides but whose content
differs is kept under a new id and every nested reference is rewritten to match —
importing never silently overwrites a layout you have edited.

Presets and editor preferences travel separately, as a **config** file: same copy and
paste flow, kept apart so "my setup" and "this design" can move independently.

## Usage

Add a block to any note:

````markdown
```layout-forge
layout: recipe-card
blocks:
  rc_intro: |
    Free-typed markdown for *this note only*.
```
````

Then open the editor via the ribbon icon or the **Open layout editor** command to
build and style layouts visually.

### Block names

Each key under `blocks:` is a block's **Name**, set in the editor's inspector and
shown beside every block in the tree. Names are slugged as you type, so they are
always safe to use unquoted in YAML, and no two blocks in a layout can share one.

Renaming a block changes the key notes must use. When you **save** the layout,
Layout Forge scans the vault for notes bound to it that still use the old name and
offers to update them, listing exactly which notes it would touch. Declining leaves
every note untouched — they fall back to the block's placeholder, so nothing breaks
visibly, but the free-typed text stops appearing until the key is updated.

The scan runs at save, not at rename, because the editor works on a copy: renaming
a block and then discarding the edit must not have rewritten your notes in between.

> **Live Preview note:** Obsidian shows the raw source of whichever block contains
> the cursor. A `layout-forge` fence on line 1 of a note will therefore appear
> unrendered when the note opens. Start notes with frontmatter, or leave a blank
> line above the fence — the **Insert layout block** command does this for you.

## Development

Requires Node.js 16+.

```bash
npm install
npm run dev     # watch and rebuild on save
npm run build   # typecheck + production bundle
npm run check   # typecheck only
```

Clone into `<vault>/.obsidian/plugins/layout-forge/`. Pair with
[Hot Reload](https://github.com/pjeby/hot-reload) and add a `.hotreload` file to
this folder to reload automatically on rebuild.

Demo notes live in the vault root rather than in this repo, since notes only work
inside a vault and `.obsidian/` is not indexed by Obsidian.

## Design

Architecture, schema, and the reasoning behind the tradeoffs are in
[DESIGN.md](DESIGN.md). Worth reading before changing the schema or renderer —
it records invariants that are not obvious from the code, such as why layout
styles must never live in `styles.css`.

## Prior art

Built after surveying the community plugin registry. Layout Forge deliberately does
not compete on callout styling ([Callout Manager](https://github.com/eth-p/obsidian-callout-manager))
or columns ([Multi-Column Markdown](https://github.com/ckRobinson/multi-column-markdown)).
[Fantasy Statblocks](https://github.com/Obsidian-TTRPG-Community/fantasy-statblocks)
is the closest architectural precedent — frontmatter binding, JSON import/export,
a form-based layout editor — but is TTRPG-specific.

## License

MIT
