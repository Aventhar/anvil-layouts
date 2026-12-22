# Contributing to Anvil-Layouts

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Reporting a bug

Open an [issue](https://github.com/aventhar/anvil-layouts/issues) and include:

- your Anvil-Layouts and Obsidian versions, and whether you're on desktop or mobile;
- what you did, what you expected, and what happened instead;
- the layout, if one is involved. **Export** (Settings → Anvil-Layouts → Layouts)
  saves it as a file in `Anvil/Exports`, ready to attach to the issue. Leave out anything private;
- any red error box, and any errors in the developer console (`Ctrl+Shift+I`, or
  `Cmd+Opt+I` on macOS) that mention Anvil-Layouts.

If a layout won't render, check
[When something will not render](docs/REFERENCE.md#when-something-will-not-render) first.

Report a security issue privately, not in a public issue. Use GitHub's
[private vulnerability reporting](https://github.com/aventhar/anvil-layouts/security/advisories/new).

## Suggesting a feature

Open an issue that describes what you're trying to make, not only the setting you
want. A note type you'd like to lay out is the most useful example.
[DESIGN.md](DESIGN.md) explains what the plugin is meant to do and what it leaves to
other plugins. Read it before proposing something large.

## Pull requests

For anything bigger than a small fix, open an issue first so we can agree on the
approach.

Setup is in the reference under [Development](docs/REFERENCE.md#development). Requires
Node.js 20.19 or later. Before you open the pull request, these must pass:

```
npm run check   # typecheck
npm test        # tests
npm run lint    # Obsidian's plugin review rules, for the code and styles.css
npm run build
```

The release workflow runs the same checks. Some things to keep in mind:

- **Where things are.** `main.ts` holds the settings data and wires the parts
  together. The code block is in `src/layout-block.ts`, the commands in
  `src/commands.ts`, the settings tab in `src/settings-tab.ts`, exports, imports and
  samples in `src/layout-exchange.ts` (and `src/export-modal.ts`), the shared palette
  in `src/palette-link.ts`, and the links to Anvil-Tools, Anvil-Landmarks and
  Anvil-Chronicles in `src/suite-links.ts`. The layout editor is in `src/editor/`, the Anvil sidebar
  section in `src/sidebar-section.ts`, and `src/kit/` is copied in from anvil-kit:
  change it there.

- **minAppVersion is enforced.** Lint fails on any Obsidian API newer than the
  `minAppVersion` in `manifest.json`. Don't raise it without a good reason.
- **Popout windows.** Create elements and check types against the window they're
  in (`el.doc`, `el.win`), not the global `document` or `window`.
- **Notes are the user's.** The plugin writes to notes only when the user asks it
  to (Fill in, editing in place, folding sections, accepting note updates on save,
  installing samples), and never loses text it can't parse: it leaves the note
  alone and says so. Keep it that way; see
  [What it touches](docs/REFERENCE.md#what-it-touches).
- **No network or remote code.** The one request it makes, downloading the samples,
  happens only when the user asks for it. Pictures a layout names by web address are
  the user's choice, and imports say when they bring any.
- **Tests.** Logic that runs without Obsidian (parsing, fonts, export and import,
  styles) belongs in `test/`. Add or update tests with your change.
- **Docs.** If you change what a user sees or does, update the README (the user manual) and, for syntax and details, docs/REFERENCE.md.

Keep each pull request to one change, and describe in it what you tested inside
Obsidian.

## License

By contributing, you agree that your work is released under the project's
[MIT License](LICENSE).
