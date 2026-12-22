import { Notice, Setting } from "obsidian";
import { askConfirm, askText, plural } from "../../kit";
import { resolveStyle } from "../../saved-styles";
import { Block, BlockStyle } from "../../types";
import { InspectorContext } from "./context";
import { field, sectionHeading } from "./fields";

// Saved style: the named look a block takes from the vault's list, and the ways to
// make one, change one, or let go of one.

/** The block's own settings that are part of its look — not where it sits on the page. */
function ownLook(style: BlockStyle | undefined): BlockStyle {
	const own: BlockStyle = {};
	for (const [key, value] of Object.entries(style ?? {})) {
		if (value !== undefined && key !== "pageAlign") (own as Record<string, unknown>)[key] = value;
	}
	return own;
}

/** Leaves only where the block sits, once its look has gone into a style. */
function keepPlacementOnly(block: Block): void {
	const pageAlign = block.style?.pageAlign;
	block.style = pageAlign ? { pageAlign } : {};
}

export function renderSavedStyleSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const styles = ctx.savedStyles;
	if (!styles) return;

	sectionHeading(el, "Saved styles");

	const linked = block.savedStyle ? styles.get(block.savedStyle) : undefined;
	const ownCount = (): number => Object.keys(ownLook(block.style)).length;

	// The panel is not redrawn for every keystroke, so the summary and buttons
	// below follow the block's settings as they change.
	const refreshers: Array<() => void> = [];
	const parentChange = ctx.onChange.bind(ctx);
	ctx.onChange = (redraw) => {
		parentChange(redraw);
		for (const refresh of refreshers) refresh();
	};

	field(
		el,
		ctx,
		"savedStyle",
		"Saved style",
		undefined,
		{
			isSet: () => block.savedStyle !== undefined,
			clear: () => {
				delete block.savedStyle;
			},
		}
	).addDropdown((dd) => {
		dd.addOption("", "None");
		const sorted = [...styles.all()].sort((a, b) => a.name.localeCompare(b.name));
		for (const style of sorted) dd.addOption(style.id, style.name);
		// A style deleted elsewhere while this layout still names it.
		if (block.savedStyle && !linked) dd.addOption(block.savedStyle, `${block.savedStyle} (missing)`);
		dd.setValue(block.savedStyle ?? "").onChange((value) => {
			if (value) block.savedStyle = value;
			else delete block.savedStyle;
			ctx.onChange({ fields: true });
		});
	});

	if (!linked) {
		const setting = new Setting(el);
		setting.addButton((b) => {
			b.setButtonText("Save as new style…").onClick(async () => {
				const name = await askText(ctx.app, {
					title: "New style",
					label: "Name",
					desc: "Shown in the Use style list of every block, in every layout.",
					placeholder: "Sidebar card",
					confirm: "Save",
					check: (value) =>
						styles.all().some((s) => s.name.toLowerCase() === value.toLowerCase()) ? "A style has this name already." : null,
				});
				if (name === null) return;
				const saved = await styles.create(name, ownLook(block.style));
				block.savedStyle = saved.id;
				keepPlacementOnly(block);
				ctx.onChange({ fields: true });
				new Notice(`Saved the style “${saved.name}”. This block now uses it.`);
			});
			const refresh = (): void => {
				const count = ownCount();
				setting.setDesc(
					count > 0
						? "Keep this block's style under a name, to give other blocks the same one."
						: "Style this block below, then save its style under a name to reuse it."
				);
				b.setDisabled(count === 0);
			};
			refreshers.push(refresh);
			refresh();
		});
		return;
	}

	const uses = styles.uses(linked.id);
	const setting = new Setting(el);
	const describe = (): void => {
		const count = ownCount();
		setting.setDesc(
			count === 0
				? `This block looks exactly like “${linked.name}”. Settings changed below apply to this block only.`
				: `${plural(count, "setting")} below ${count === 1 ? "is" : "are"} this block's own, on top of “${linked.name}”.`
		);
	};
	refreshers.push(describe);
	describe();
	const needsOwn = (b: { setDisabled(disabled: boolean): unknown }): void => {
		const refresh = (): void => void b.setDisabled(ownCount() === 0);
		refreshers.push(refresh);
		refresh();
	};
	setting
		.addButton((b) => {
			needsOwn(b);
			b
				.setButtonText("Update style")
				.setTooltip(`Make “${linked.name}” look like this block, everywhere it is used`)
				.onClick(() => {
					const apply = (): void => {
						const merged = ownLook(resolveStyle(block, () => linked));
						void styles.update(linked.id, merged).then(() => {
							keepPlacementOnly(block);
							ctx.onChange({ fields: true });
							new Notice(`Updated “${linked.name}”.`);
						});
					};
					// Saving the layout is not involved, and undo does not reach the
					// style — so when other blocks would change too, ask first. The saved
					// copy of this very block is not one of the others.
					const others = uses.blocks - (savedCopyUses(ctx, block.id, linked.id) ? 1 : 0);
					if (others <= 0) apply();
					else
						void askConfirm(ctx.app, {
							title: `Update ${linked.name}?`,
							message:
								`It's used by ${plural(uses.blocks, "block")} in ${uses.layouts.join(", ")}. ` +
								"They'll all take this block's style. This happens straight away, and Undo doesn't reverse it.",
							confirm: "Update",
							destructive: true,
						}).then((yes) => {
							if (yes) apply();
						});
				});
		})
		.addButton((b) => {
			needsOwn(b);
			b
				.setButtonText("Clear own settings")
				.setTooltip(`Make this block look exactly like “${linked.name}”`)
				.onClick(() => {
					keepPlacementOnly(block);
					ctx.onChange({ fields: true });
				});
		})
		.addButton((b) =>
			b
				.setButtonText("Unlink")
				.setTooltip("Stop using the saved style, keeping its settings as this block's own")
				.onClick(() => {
					block.style = resolveStyle(block, () => linked);
					delete block.savedStyle;
					ctx.onChange({ fields: true });
				})
		);
}

/** Whether the saved version of this block already uses the style. */
function savedCopyUses(ctx: InspectorContext, blockId: string, styleId: string): boolean {
	const saved = ctx.templates.find((t) => t.id === ctx.editingId);
	const find = (b: Block): Block | undefined =>
		b.id === blockId ? b : (b.children ?? []).map(find).find(Boolean);
	return saved ? find(saved.root)?.savedStyle === styleId : false;
}
