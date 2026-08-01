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
- **Nest another saved layout** — layouts compose.
- **Embed another note.**

Binding is always optional and always falls back, so notes with incomplete
frontmatter degrade gracefully instead of breaking.

### Layout engine

Layouts are CSS Grid. Column and row tracks are written directly, which means
fixed and dynamic sizing in the same layout:

| Track | Behaviour |
|---|---|
| `1fr`, `2fr` | Dynamic — shares leftover space |
| `240px`, `18rem` | Fixed |
| `minmax(180px, 1fr)` | Fixed floor, flexible above it |
| `auto` | Sized to content |

Blocks can span (`1 / -1` for full width), and a single block can flow its text
into newspaper-style columns.

### Portability

Layouts export as JSON with their styling embedded and their nested dependencies
bundled, so an exported layout arrives in another vault fully styled and intact.
Import detects id collisions, renames, and rewrites internal references.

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
