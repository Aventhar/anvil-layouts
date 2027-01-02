# Anvil-Layouts — Design

## Positioning

GUI-composed, data-bound, portable layout templates for Obsidian.

Not a callout styler (Callout Manager owns that). Not a column plugin (Multi-Column
Markdown owns that). The gap: **one layout template, applied across many notes,
filled from each note's own data.**

## The unifying insight

Three very different use cases run on one engine:

| Use case | Reusable template? | Where content lives |
|---|---|---|
| Recipe cards, book notes, project cards | Yes — one template, many notes | Frontmatter properties |
| Statblocks (Fantasy Statblocks replacement) | Yes | Frontmatter properties |
| Magazine page layouts | Usually bespoke per page | The note body |

These look incompatible, but they differ in only **one** dimension: where a block
gets its content. Same block tree, same renderer, same editor.

So the core abstraction is a **block tree where every leaf declares a content source.**

## Template vs. instance

A hard separation, and the thing everything else follows from:

- **Template** — the reusable layout in the library. Carries structure, styling,
  content *bindings*, and optional *placeholder* content.
- **Instance** — one note using that template, carrying its own actual content.

Free-typed markdown is **instance** data. If it lived in the template, every recipe
using Recipe Card would share one method text.

## Content sources

Property binding is **optional**, never required. Every block can be free-typed.

- `literal` — free-typed markdown (the default)
- `property` — pull from note frontmatter (`ingredients`, `prep_time`)
- `section` — pull a `## Heading` section from the note body
- `template` — nest another saved layout template by reference
- `embed` — a linked note or block reference

A block can also **fall back**: bind to `prep_time`, and if the property is absent,
show free-typed text instead. Binding is an enhancement layered on typing, not a
replacement for it.

A `property` block with `eachItem: true` repeats for a list: the renderer draws the
block once per item, each copy given that item as its whole content. Repetition lives
on the block rather than in numbered slots (`trait_1` … `trait_10`) so a layout never
caps how many items a note can have, and never carries empty slots for notes with
fewer. Copies share the block's id: the layout has one block, and the editor treats
every copy as that block. A non-list value or an empty list does not repeat, so it
takes the ordinary path through fallback and Hide when empty.

`listBetween` shows a list in a line instead, with that text between its items. It's the
text itself, not a name for it, so a layout file can hold any, and an older version that
doesn't know it shows bullets. `eachItem` wins when both are there.

`linkColor` and `linkUnderline` are Obsidian's own link variables, set on the block
(`src/links.ts`), as the table and list settings are. "Same as the text" is stored as
`currentColor`, which stays a word inside a variable, so it follows a rule's color and a
nested block's without the renderer working anything out.

`byValue` rules restyle or hide a markdown or heading block by its text. The renderer
resolves the content before creating the block's element, since a rule decides both
the style the element is created with and whether it is created at all; the resolved
content is then handed down so it is not read twice. Matching is whole-text, ignoring
case and surrounding markup — a rule is a word, not a pattern, which keeps it
writable by someone who has never seen a regular expression. A rule carries its own
colors rather than naming a saved style for now, so saved-style export, renaming and
deletion need not reach into rules.

## Where free-typed content lives

Two storage strategies, chosen per block by content weight. The GUI lets you type
directly into any block either way — it just routes to the right store.

**Short content → instance YAML**, inside the note's `anvil-layouts` block. YAML block
scalars (`|`) hold multiline markdown without escaping:

````````
```````anvil-layouts
layout: recipe-card
blocks:
  title: Roast Chicken
  method: |
    Preheat the oven to 200°C.

    ```dataview
    table from #timer
    ```
```````
````````

Good for titles, captions, stat values, short prose. Note the outer fence must use
more backticks than anything inside it — the renderer must emit fences accordingly.

**Long or rich content → note body sections.** The layout references a `## Heading`
and arranges it into a slot. Better for long-form prose and anything containing other
plugins' code blocks, because:

1. **No fence nesting at all** — a `dataview` block is just ordinary note content
2. **Graceful degradation** — without the plugin, the note is still a readable document
3. **Authoring ergonomics** — you edit prose in the normal editor with Live Preview

Editing experience and storage format are separate concerns. Long-term the GUI writes
through to either store; for v1, clicking a `section` block can simply scroll the
editor to that heading, with true inline editing added later.

**Write-back risk:** editing note-body content from the GUI means the plugin modifies
markdown it doesn't exclusively own. Needs stable anchors and must never clobber edits
made in the raw editor. MaxMiksa's Multi-Column Layout does exactly this for column
ratios, so it is proven — but it is real work. Treat inline editing of `section` blocks
as a deliberate later milestone.

## Layout engine: CSS Grid

Grid handles everything asked for in magazine layouts — fixed and dynamic sizing,
spanning, and named areas — in one primitive that maps cleanly onto drag-to-resize.

- `1fr`, `2fr` → dynamic, shares leftover space
- `240px`, `18rem` → fixed
- `minmax(180px, 1fr)` → fixed floor, dynamic above it
- `auto` → sized to content

Column *widths* are straightforward. Row *heights* are harder: a fixed height needs an
overflow policy (clip / scroll / shrink). Default to `auto`; treat fixed heights as an
opt-in with an explicit overflow choice.

## Schema draft

```jsonc
{
  "id": "recipe-card",
  "name": "Recipe Card",
  "schemaVersion": 1,
  "dependencies": ["nutrition-facts"],  // nested templates, bundled on export
  "styles": { /* travels WITH the layout — see Portability */ },
  "root": {
    "id": "blk_root",
    "type": "container",
    "layout": {
      "mode": "grid",
      "columns": ["2fr", "240px"],   // dynamic main + fixed sidebar
      "rows": ["auto"],
      "gap": "1rem"
    },
    "children": [
      {
        "id": "blk_title",
        "type": "heading",
        "placement": { "col": "1 / -1" },        // span all columns
        // bound to a property, but falls back to free-typed text if absent
        "content": { "source": "property", "property": "title", "fallback": "literal" }
      },
      {
        "id": "blk_intro",
        "type": "markdown",
        "placement": { "col": "1 / -1" },
        // pure free-typing — no binding at all. This is the default block.
        "content": { "source": "literal", "placeholder": "Introduce the dish…" }
      },
      {
        "id": "blk_method",
        "type": "markdown",
        "placement": { "col": "1" },
        "content": { "source": "section", "heading": "Method" }
      },
      {
        "id": "blk_nutrition",
        "type": "templateRef",
        "placement": { "col": "2" },
        "content": { "source": "template", "templateId": "nutrition-facts" }
      }
    ]
  }
}
```

## Nested templates — required guards

Template references are component composition, and they bring the classic hazards:

- **Cycle detection** — A→B→A must not infinite-loop. Enforce a visited-set *and* a
  hard depth cap (suggest 10)
- **Data scope** — a nested template sees the host note's frontmatter by default.
  Parameter passing/overrides is a v2 feature, not v1.
  **Known v1 limitation:** block ids in the instance `blocks:` map are global, so
  nesting the *same* template twice in one layout makes both copies show identical
  free-typed content. Fixing this needs instance-scoped block paths — do it when a
  real use case demands it, not before
- **Dependency bundling** — exporting a template that references three sub-templates
  must bundle all four, or the import lands broken. Hence `dependencies` in the schema
- **ID collision on import** — an incoming `nutrition-facts` may clash with an existing
  one. Need a rename-or-merge prompt

## Portability rule

**Styles must travel inside the layout JSON, never in `styles.css`.** An exported layout
that arrives at another vault unstyled is a broken feature. This constrains the styling
implementation from day one — scoped CSS custom properties per layout instance, not
global classes.

## Fonts

Imported fonts follow the portability rule: a layout that names one must arrive in
another vault able to draw it.

- **A font is a file in the vault plus an entry in the plugin's data** — family,
  weight, style, path, and the embedding permission read from the file. The file is
  what syncs; the entry is what the editor offers. Never the bytes in data.json: a
  font is easily half a megabyte, and data.json is read whole on every load
- **Registered per document.** `document.fonts` belongs to one window, so every
  popout gets its own FontFace objects, built with that window's own constructor.
  Registered globally rather than scoped to layouts, which is what lets a user's own
  CSS snippets name the font too
- **Reloads run one at a time.** Reading font files is asynchronous, so two reloads
  side by side can finish in either order, and an early one — started before every
  path was updated — would win. A folder move renames each file in turn, and the
  likely result was seen: only the first file's face survived. Calls during a reload fold into
  one follow-up, and file events are debounced into a single reread
- **Exports carry fonts as base64**, every face of each family a layout names, so
  bold and italic markdown find real faces. Such a bundle is format 2. A bundle with
  no fonts is still written as format 1 — 0.1.0 refuses any version it does not know,
  and most exports should stay importable there
- **Import never replaces a font.** A face the vault already has (same family,
  weight, style) is kept, and a different file under that name is reported, not
  written. Same rule as layouts: importing must not destroy work
- **Licenses are asked about, not enforced.** OS/2 `fsType` says whether a font may be
  embedded; a restricted one prompts before export. WOFF2 is read like the rest, with
  a bundled Brotli decoder (the browser only decompresses it for itself), so its
  permission is known too; only a file with its names stripped falls back to the file
  name.

## Pictures in exports

Layouts name pictures by vault path, which means nothing in another vault, so exports
carry the pictures too (format 4, written only when there are any).

- **Only the layout's own pictures.** An image block's chosen picture (or its
  literal fallback), and backgrounds and frames on blocks and on the saved styles
  they use. A picture a note supplies is the note's, and stays behind
- **One entry per file, with every reference as written.** "cover.png",
  "Art/cover.png" and "![[cover.png]]" can all name one file; the import rewrites each
  exact string, so nothing has to re-resolve a path from the other vault
- **Import reuses before it writes.** A reference that already finds identical bytes
  here is left alone, so re-importing a backup writes nothing. Otherwise the picture
  goes into the Images folder, and a different file by that name gets a new name —
  never replaced

## Saved styles

A named style any block in any layout can use — the one place to restyle a set of
notes. It bends the portability rule (the style lives in the plugin's data, not the
layout), so exports have to make up for it.

- **One per block, own settings on top.** No chains or stacks of styles: one link is
  enough for "every card looks like this, except this one's color", and it keeps
  "where does this value come from?" answerable at a glance. An empty own setting
  never hides the style's
- **Resolved at render time.** The renderer folds the style into a copy of the
  block, so every other part of the code still sees one `BlockStyle`
- **Updating a style is not undoable.** It changes other layouts, which the editor's
  history does not hold — so when other blocks use it, it asks first
- **Deleting a style bakes it in.** Every block using it gets the style's settings as
  its own, so tidying the list never changes how a note looks
- **Exports carry the styles their blocks use**, as format 3, written only when there
  are any. Import follows the layout rule: identical (same id, or same name and
  settings) is skipped and the incoming blocks pointed at yours; a clash of id or name
  is added as "(imported)" and the incoming blocks pointed at it, never replacing a
  style other layouts here may use
- **Styles travel on their own too**, as the kit's exchange file
  (`anvil-layouts/saved-styles`), with the same import rule. So do saved presets
  (`anvil-layouts/saved-presets`), whose import also reads the old `.config.json`;
  the config export, presets plus editor preferences, is gone

## The palette

Named colors any color field can use: since 2.3.0 the suite's palette, one for every
Anvil plugin, kept by anvil-kit (`PaletteStore`) in the Anvil folder
(`Palettes/palette.json`; see anvil-kit's SUITE.md, Data). The color picker is the
kit's too (`ColorPickerModal`), as is the settings list (`paletteListDefinition`),
to which Layouts adds where each color is used.
`src/palette.ts` is Layouts' side: where its layouts and saved styles keep references.

A field stores `var(--anvil-color-<id>, <color>)`: the variable, which the kit
defines on every window, and the color as it was as the fallback, kept up to date so
an exported layout shows its colors anywhere and importing it adds missing entries to
the shared palette.
- **Moving over**: once the vault is loaded, a palette still in data.json (from
  before 2.3.0, or synced from a device still on it) is merged into the file, matched
  by id; an id the file already has with another value keeps the file's and the user
  is told. data.json then drops it. A file from a newer kit is left alone, and so is
  data.json's copy.
- **References**: new ones are written as `var(--anvil-color-<id>, …)`. Old
  `--al-color-` references keep working (the kit defines both names), and are
  rewritten as their layout or saved style is next saved (`currentColors`), never in
  a sweep.
- **Changes from anywhere** reach Layouts through the store's `onChange`, with the
  palette as last seen to compare. A color deleted is baked into every layout and
  saved style using it; a color changed has its fallbacks refreshed once picking
  settles. Neither changes a look, so neither asks. A missing file (Sync not done, the
  folder moving) isn't a palette emptied: nothing is baked then.
- **The Anvil folder moving** moves the file with Images and Layouts' own samples
  folder, `Samples/Anvil-Layouts Examples` (the kit's `AnvilFolderFollower`, given
  `ownFolders` from src/settings-data.ts); moved by Sync, it's re-read.
- **Settings** redraw when a color is added, renamed or deleted anywhere, not while
  one is being picked, so the picker isn't torn down under the pointer.

## Rendering other plugins' content

`MarkdownRenderer.render(app, markdown, el, sourcePath, component)` invokes all other
registered markdown post-processors and code-block processors — Dataview, Charts,
Tasks, etc. render normally inside a Anvil-Layouts block.

Requirements:
- Pass a real `Component` per rendered region, and unload it on re-render — otherwise
  event listeners leak on every metadata change
- Pass the correct `sourcePath` or internal links resolve against the wrong note
- Rendering is async; the block must handle a paint where content isn't there yet

## Build order

1. **Schema + validator** — this document, made executable
2. **Renderer** — schema + note → styled DOM. Hand-authored layouts work
3. **Content sources** — `literal` first (free-typing is the baseline), then `property`,
   then `section`, then `embed`
4. **Template library** — save, name, apply, import/export with dependency bundling
5. **Form-based editor** — no dragging; ~80% of editing value for ~20% of the cost
6. **Drag-and-drop editor** — a nicer front-end onto the identical data
7. **Fantasy Statblocks layout importer** — adoption lever (FS is MIT licensed)

Steps 1–4 are a genuinely useful plugin. If step 6 stalls, nothing before it is wasted.

## Open questions

- Does a note reference a template in frontmatter (`layout: recipe-card`) or via a
  code block in the body? Frontmatter is cleaner for whole-page layouts; a code block
  is better for a layout used mid-note. Possibly both.
- Mobile: view-only for v1? Touch drag-and-drop is a separate, substantial build.

## Live Preview — tested 2026-07-31

**Works.** Layouts render in place in Live Preview, not just Reading mode.

One inherent caveat: Obsidian shows the raw source of whichever block contains the
cursor, so a `anvil-layouts` fence on **line 1** of a note appears as a raw code block
the moment the note opens (the cursor lands at position 0, inside it). No API can
override this — it is CodeMirror's editing model.

Mitigations, in order of preference:

1. Notes start with frontmatter, which is the common case anyway
2. The "Insert layout block" command should place a blank line above the fence when
   inserting at the top of a document
3. Long term, an "edit in modal" affordance means users rarely need cursor-in-block
   editing at all

## Prior art

- **Fantasy Statblocks** (317k downloads, MIT, last release 2026-01-21) — closest
  architectural precedent; form-based layout editor, frontmatter binding, JSON
  import/export. Study its schema.
- **Special Callouts** (1.8k downloads, new) — drag-and-merge grid designer, JSON style
  import/export. No frontmatter binding.
- **Multi-Column Layout** (MaxMiksa) — proves drag-resize can write ratios back into
  native callout markdown in Live Preview.
- **Callout Manager** (182k), **Multi-Column Markdown** (212k), **Meta Bind** (442k) —
  occupied territory; do not compete here.
