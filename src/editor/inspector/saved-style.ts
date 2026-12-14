import { App, Modal, Notice, Setting } from "obsidian";
import { resolveStyle } from "../../saved-styles";
import { Block, BlockStyle } from "../../types";
import { InspectorContext } from "./context";
import { field, sectionHeading } from "./fields";

// Saved Style: the named look a block takes from the vault's list, and the ways to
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

	sectionHeading(el, "Saved Style");

	const linked = block.savedStyle ? styles.get(block.savedStyle) : undefined;
	const ownCount = (): number => Object.keys(ownLook(block.style)).length;

	// The panel is not redrawn for every keystroke, so the summary and buttons
	// below follow the block's settings as they change.
	const refreshers: Array<() => void> = [];
	const parentChange = ctx.onChange.bind(ctx) as InspectorContext["onChange"];
	ctx.onChange = (redraw) => {
		parentChange(redraw);
		for (const refresh of refreshers) refresh();
	};

	field(
		el,
		ctx,
		"savedStyle",
		"Use Style",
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
			b.setButtonText("Save as new style…").onClick(() => {
				new NameStyleModal(ctx.app, (name) => {
					void styles.create(name, ownLook(block.style)).then((saved) => {
						block.savedStyle = saved.id;
						keepPlacementOnly(block);
						ctx.onChange({ fields: true });
						new Notice(`Saved the style “${saved.name}”. This block now uses it.`);
					});
				}).open();
			});
			const refresh = (): void => {
				const count = ownCount();
				setting.setDesc(
					count > 0
						? "Keep this block's look as a named style, to give other blocks the same one."
						: "Set this block's look below, then save it as a named style to reuse."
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
				: `${count} setting${count === 1 ? "" : "s"} below ${
						count === 1 ? "is" : "are"
					} this block's own, on top of “${linked.name}”.`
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
						new ConfirmModal(
							ctx.app,
							`Update “${linked.name}”?`,
							`It is used by ${uses.blocks} block${uses.blocks === 1 ? "" : "s"} in ` +
								`${uses.layouts.join(", ")}. They will all take this block's look. ` +
								"This happens straight away, and Undo does not reverse it.",
							"Update",
							apply
						).open();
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
				.setTooltip("Stop using the style, keeping its look as this block's own settings")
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

class NameStyleModal extends Modal {
	constructor(
		app: App,
		private onName: (name: string) => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText("Save as a new style");
		let name = "";
		const submit = (): void => {
			if (!name.trim()) return;
			this.close();
			this.onName(name.trim());
		};
		new Setting(this.contentEl)
			.setName("Name")
			.setDesc("Shown in the Use Style list of every block, in every layout.")
			.addText((t) => {
				t.setPlaceholder("Sidebar card").onChange((v) => (name = v));
				t.inputEl.addEventListener("keydown", (evt) => {
					if (evt.key === "Enter") submit();
				});
				window.setTimeout(() => t.inputEl.focus(), 0);
			});
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) => b.setButtonText("Save").setCta().onClick(submit));
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class ConfirmModal extends Modal {
	constructor(
		app: App,
		private heading: string,
		private message: string,
		private confirm: string,
		private onConfirm: () => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.heading);
		this.contentEl.createEl("p", { text: this.message });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) =>
				b
					.setButtonText(this.confirm)
					.setDestructive()
					.onClick(() => {
						this.close();
						this.onConfirm();
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
