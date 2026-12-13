import { App, Component, Modal, setIcon } from "obsidian";
import { LayoutRenderChild, TemplateLookup } from "../renderer";
import { STARTERS, Starter } from "../starters";
import { LayoutTemplate } from "../types";

/**
 * New layout: a blank one, a copy of one of your own starters, or a copy of a built-in
 * one. Each is drawn live by the same renderer notes use, shrunk to fit its card, so
 * what is offered is exactly what arrives. Nothing happens until a card is chosen;
 * closing leaves everything as it was.
 */
export class StarterModal extends Modal {
	private previews = new Component();

	constructor(
		app: App,
		private onChoose: (starter: Starter | null) => void,
		/** The user's layouts marked as starters, and how to draw what they nest. */
		private own: { templates: LayoutTemplate[]; lookup: TemplateLookup; remove: (id: string) => void } | null = null
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("lf-starter-modal");
		this.titleEl.setText("New layout");
		this.contentEl.createEl("p", {
			cls: "lf-starter-intro",
			text: "Start blank, or from a starter to adapt — rename it, restyle it, cut it down.",
		});

		this.previews.load();

		const own = this.own;
		if (own && own.templates.length > 0) {
			const section = this.contentEl.createDiv({ cls: "lf-starter-section" });
			section.createEl("h3", { cls: "lf-starter-heading", text: "Your starters" });
			const grid = section.createDiv({ cls: "lf-starter-grid" });
			for (const template of own.templates) {
				this.card(
					grid,
					{
						name: template.name,
						description: template.description || "One of your layouts.",
						template,
						own: true,
					},
					own.lookup,
					() => {
						own.remove(template.id);
						if (grid.childElementCount === 0) section.remove();
					}
				);
			}
			this.contentEl.createEl("h3", { cls: "lf-starter-heading", text: "Built in" });
		}

		const grid = this.contentEl.createDiv({ cls: "lf-starter-grid" });
		this.card(grid, null);
		for (const starter of STARTERS) this.card(grid, starter);

		this.contentEl.querySelector<HTMLElement>(".lf-starter-card")?.focus();
	}

	onClose(): void {
		this.previews.unload();
		this.contentEl.empty();
	}

	private card(
		grid: HTMLElement,
		starter: Starter | null,
		lookup?: TemplateLookup,
		remove?: () => void
	): void {
		const wrap = grid.createDiv({ cls: "lf-starter-slot" });
		const card = wrap.createEl("button", { cls: "lf-starter-card" });
		const frame = card.createDiv({ cls: "lf-starter-preview" });

		if (starter) {
			// A built-in has no id of its own, and nothing else to look up; one of your
			// layouts keeps its id, so the layouts it nests and its saved styles are found.
			const template: LayoutTemplate = starter.own
				? starter.template
				: { ...starter.template, id: "lf-starter-preview" };
			const draw: TemplateLookup = lookup ?? {
				get: (id) => (id === template.id ? template : undefined),
				allTemplates: () => [template],
			};
			const stage = frame.createDiv({ cls: "lf-starter-stage" });
			this.previews.addChild(
				new LayoutRenderChild(stage.createDiv(), this.app, draw, { layout: template.id }, "")
			);
		} else {
			frame.addClass("lf-starter-blank");
			frame.createSpan({ text: "+" });
		}

		card.createDiv({ cls: "lf-starter-name", text: starter?.name ?? "Blank" });
		card.createDiv({
			cls: "lf-starter-description",
			text: starter?.description ?? "One empty text block, to build from scratch.",
		});

		card.addEventListener("click", () => {
			this.close();
			this.onChoose(starter);
		});

		if (remove) {
			const button = wrap.createEl("button", {
				cls: "lf-starter-remove clickable-icon",
				attr: { "aria-label": `Remove “${starter?.name ?? ""}” from the gallery (the layout is kept)` },
			});
			setIcon(button, "x");
			button.addEventListener("click", () => {
				wrap.remove();
				remove();
			});
		}
	}
}
