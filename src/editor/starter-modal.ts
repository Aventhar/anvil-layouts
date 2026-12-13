import { App, Component, Modal } from "obsidian";
import { LayoutRenderChild } from "../renderer";
import { STARTERS, Starter } from "../starters";
import { LayoutTemplate } from "../types";

/**
 * New layout: a blank one, or a copy of a starter. Each starter is drawn live by the
 * same renderer notes use, shrunk to fit its card, so what is offered is exactly what
 * arrives. Nothing happens until a card is chosen; closing leaves everything as it was.
 */
export class StarterModal extends Modal {
	private previews = new Component();

	constructor(
		app: App,
		private onChoose: (starter: Starter | null) => void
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
		const grid = this.contentEl.createDiv({ cls: "lf-starter-grid" });
		this.card(grid, null);
		for (const starter of STARTERS) this.card(grid, starter);

		grid.querySelector<HTMLElement>(".lf-starter-card")?.focus();
	}

	onClose(): void {
		this.previews.unload();
		this.contentEl.empty();
	}

	private card(grid: HTMLElement, starter: Starter | null): void {
		const card = grid.createEl("button", { cls: "lf-starter-card" });
		const frame = card.createDiv({ cls: "lf-starter-preview" });

		if (starter) {
			const template: LayoutTemplate = { ...starter.template, id: "lf-starter-preview" };
			const stage = frame.createDiv({ cls: "lf-starter-stage" });
			const child = new LayoutRenderChild(
				stage.createDiv(),
				this.app,
				{ get: (id) => (id === template.id ? template : undefined), allTemplates: () => [template] },
				{ layout: template.id },
				""
			);
			this.previews.addChild(child);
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
	}
}
