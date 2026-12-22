import { Setting } from "obsidian";
import { Block, GridLayout, LayoutMode, resolveLayoutMode } from "../../types";
import { collapseGap, expandGap } from "../shorthand";
import { Track, TrackMode, formatTracks, isSimple, parseTracks, resizeTracks } from "../tracks";
import { InspectorContext } from "./context";
import { choiceField, field, partsField, valueField } from "./fields";

// Arrangement: how a container lays out what it holds — the column builder and the raw track list.

/**
 * How far the column count offers to go on its own. Past this, the builder still
 * handles whatever a layout already has — see the dropdown.
 */
export const COLUMN_CHOICES = 12;

/**
 * Columns, asked as "how many, and how wide is each" rather than as a track list.
 *
 * The text box is still there behind Grid CSS, and takes over entirely when the
 * tracks are beyond what the builder can describe — a hand-written track is shown as
 * written rather than flattened into the nearest simple thing.
 */
export function renderColumnBuilder(
	el: HTMLElement,
	ctx: InspectorContext,
	layout: GridLayout
): void {
	const tracks = parseTracks(layout.columns);
	const simple = isSimple(tracks);
	// The panel isn't redrawn while a width is typed, so every control reads the
	// columns as they are now: one drawn-time copy per box let typing in one undo
	// what had just been typed in another.
	const current = (): Track[] => parseTracks(layout.columns);

	const write = (next: Track[]): void => {
		layout.columns = formatTracks(next);
		ctx.onChange({ tree: true, fields: true });
	};

	if (!simple || ctx.cssColumns) {
		valueField(
			el,
			ctx,
			"columns",
			"Column widths",
			"2fr, 240px",
			() => (layout.columns ?? []).join(", ") || undefined,
			(v) => {
				layout.columns = splitTracks(v ?? "");
			},
			// A bare number here would mean pixels, but a track list almost always wants fr.
			{ redraw: { tree: true }, assumePx: false }
		);
	} else {
		field(el, ctx, "columnCount", "Column count").addDropdown((dd) => {
			// Always at least as far as the layout already goes. A count with no matching
			// option would leave the dropdown showing "1", and the next click would
			// silently cut the layout down to one column.
			const most = Math.max(COLUMN_CHOICES, tracks.length);
			for (let i = 1; i <= most; i++) dd.addOption(String(i), String(i));
			dd.setValue(String(tracks.length)).onChange((v) => {
				write(resizeTracks(current(), Number(v)));
			});
		});

		tracks.forEach((track, index) => {
			const setting = field(
				el,
				ctx,
				"columnWidth",
				tracks.length === 1 ? "Column width" : `Column ${index + 1} width`
			);
			setting.controlEl.addClass("al-parts");

			const modeCell = setting.controlEl.createDiv({ cls: "al-parts-cell" });
			const select = modeCell.createEl("select", { cls: "dropdown al-parts-input" });
			for (const [value, label] of [
				["flexible", "Shares the space"],
				["fixed", "Fixed width"],
				["atLeast", "At least this wide"],
				["content", "Fits its content"],
			]) {
				select.createEl("option", { value, text: label });
			}
			select.value = track.mode;
			modeCell.createSpan({ cls: "al-parts-caption", text: "width" });

			// "Fits its content" has no number to give, so it gets no box — an empty one
			// beside it would read as a value that had been left blank.
			const input =
				track.mode === "content"
					? undefined
					: (() => {
							const valueCell = setting.controlEl.createDiv({ cls: "al-parts-cell" });
							const box = valueCell.createEl("input", {
								cls: "al-parts-input",
								attr: { type: "text", "aria-label": `Column ${index + 1} size` },
							});
							box.value = track.value;
							valueCell.createSpan({
								cls: "al-parts-caption",
								text: track.mode === "flexible" ? "share" : "pixels",
							});
							return box;
					  })();

			const commit = (mode: TrackMode, value: string): void => {
				const next = current();
				next[index] = { mode, value };
				write(next);
			};

			select.addEventListener("change", () =>
				// Rebuilt on purpose: the box beside it now means something else, its caption
				// has to say so, and switching to "fits its content" removes it altogether.
				commit(
					select.value as TrackMode,
					current()[index]?.mode === select.value ? input?.value ?? "" : ""
				)
			);
			input?.addEventListener("input", () => {
				const next = current();
				// Spread, so a shrink guard or a non-default share survives retyping the number.
				next[index] = { ...(next[index] ?? track), value: input.value };
				layout.columns = formatTracks(next);
				ctx.onChange({ tree: true });
			});
		});
	}
}

export function renderLayoutSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const layout = (block.layout = block.layout ?? { mode: "grid" });
	const mode = resolveLayoutMode(layout);

	// Written out rather than via choiceField, which has no way to rebuild the panel
	// and would read a grid — the default — as a changed value on every block.
	field(
		el,
		ctx,
		"layoutMode",
		"Arrangement",
		undefined,
		{
			isSet: () => mode !== "grid",
			clear: () => {
				delete layout.mode;
			},
		}
	).addDropdown((dd) => {
		dd.addOption("grid", "In a grid of columns");
		dd.addOption("row", "Side by side, wrapping");
		dd.addOption("stack", "One under another");
		dd.setValue(mode).onChange((v) => {
			layout.mode = v as LayoutMode;
			// Which fields apply changes with the mode, so the panel is rebuilt.
			ctx.onChange({ tree: true, fields: true });
		});
	});

	// Columns and rows belong to the grid alone. A row makes its slots as it goes, and
	// a stack has one block per line.
	if (mode === "grid") renderColumnBuilder(el, ctx, layout);

	if (ctx.advanced && mode === "grid")
		valueField(
		el,
		ctx,
		"rows",
		"Row heights",
		"auto, 300px",
		() => (layout.rows ?? []).join(", ") || undefined,
		(v) => {
			layout.rows = splitTracks(v ?? "");
		},
		{
			desc: "Usually leave empty so rows size to their content.",
			// Like Columns: a bare number in a track list is not a pixel value.
			assumePx: false,
		}
	);

	if (mode !== "stack")
		partsField(
		el,
		ctx,
		"gap",
		"Gap between blocks",
		["row", "column"],
		() => expandGap(layout.gap),
		([row, column]) => {
			layout.gap = collapseGap([row, column]);
		},
		"Space between blocks, in pixels. Leave both empty for the 16px default.",
		{
			read: () => layout.gap,
			write: (v) => {
				layout.gap = v;
			},
		},
		"16"
	);

	if (ctx.advanced && mode !== "stack")
		choiceField(
		el,
		ctx,
		"align",
		"Vertical block alignment",
		[
			["", "Stretch (default)"],
			["start", "Top"],
			["center", "Middle"],
			["end", "Bottom"],
		],
		() => layout.align,
		(v) => {
			layout.align = v;
		},
		"How blocks sit inside their row when the row is taller than they are."
	);

	if (mode === "row")
		choiceField(
			el,
			ctx,
			"justify",
			"Horizontal block alignment",
			[
				["", "Left (default)"],
				["center", "Center"],
				["end", "Right"],
				["space-between", "Spread out"],
			],
			() => layout.justify,
			(v) => {
				layout.justify = v;
			},
			"Where the blocks sit along the row, since they take only the width they need."
		);

	if (mode === "grid") renderGridCss(el, ctx, layout);
}

/**
 * The switch between the column builder and the text box, after the grid's other
 * settings. Tracks beyond the builder get a note instead.
 */
function renderGridCss(el: HTMLElement, ctx: InspectorContext, layout: GridLayout): void {
	const simple = isSimple(parseTracks(layout.columns));
	if (simple) {
		new Setting(el)
			.setName("Grid CSS")
			.addToggle((toggle) =>
				toggle.setTooltip("Edit as CSS").setValue(ctx.cssColumns).onChange((value) => ctx.onCssColumns(value))
			);
	} else {
		// No switch at all rather than one wired to nothing: these tracks can only be
		// edited as CSS, and a disabled toggle just invites clicking. Simplify the text
		// box back to widths the builder knows and the builder comes back on its own.
		new Setting(el).setDesc(
			"These column widths are written in CSS, so the simple controls can't show them."
		);
	}
}

export function splitTracks(value: string): string[] | undefined {
	// Commas inside minmax(180px, 1fr) must not split the track.
	const tracks: string[] = [];
	let depth = 0;
	let current = "";
	for (const char of value) {
		if (char === "(") depth++;
		if (char === ")") depth--;
		if (char === "," && depth === 0) {
			if (current.trim()) tracks.push(current.trim());
			current = "";
			continue;
		}
		current += char;
	}
	if (current.trim()) tracks.push(current.trim());
	return tracks.length ? tracks : undefined;
}
