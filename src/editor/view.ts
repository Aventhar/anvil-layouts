import { makeReorderable } from "../kit/ui/reorder";
import {
	App,
	ButtonComponent,
	Component,
	ItemView,
	Menu,
	Modal,
	Notice,
	Platform,
	Setting,
	TFile,
	WorkspaceLeaf,
	parseYaml,
	setIcon,
} from "obsidian";
import type AnvilLayoutsPlugin from "../../main";
import { LayoutRenderChild } from "../renderer";
import { renameTargets, rewriteBlockKeysFor } from "../rename";
import { rewritePropertyComment } from "../bindings";
import {
	NoteUpdateModal,
	Rewrite,
	applyNoteUpdates,
	findNoteUpdates,
} from "../note-sync";
import { blockListPlan, syncBlockList } from "../reorder";
import { addPreset, removePreset } from "../presets";
import { fontFamilyValue, isFontKey } from "../font-names";
import { FontPickerModal, askConfirm, askUnsaved, descriptionsAsHelp, fontLabel, guardUnsaved, loadedFamilies, plural } from "../kit";
import { Block, BlockType, InstanceSpec, LayoutTemplate } from "../types";
import { ChooseLayoutModal, PickLayoutModal } from "./choose-layout";
import { renderInspector } from "./inspector";
import { StarterModal } from "./starter-modal";
import { PreviewNoteModal } from "./preview-note";
import { FENCE_HINT, findFences, indentOf, layoutIdOf } from "../fences";
import { contrastRatio, composite, effectiveBackground, parseComputedColor, requiredRatio } from "../contrast";
import { Starter } from "../starters";
import { InspectorContext } from "./inspector/context";
import { filterSections, groupSections } from "./sections";
import { copyStyle, pasteStyle } from "./style-copy";
import {
	blockLabel,
	findBlock,
	findParent,
	indentBlock,
	copyOfTemplate,
	makeBlock,
	makeTemplate,
	moveBlock,
	moveBlockTo,
	moveTargets,
	newBlockId,
	outdentBlock,
	removeBlock,
} from "./tree";

export const EDITOR_VIEW_TYPE = "anvil-layouts-editor";

/** What a newly opened editor shows first: the current note's layout, or a new one. */
/**
 * Where an editor starts: the current note's layout, a new layout, or one layout
 * asked for by name, which wins over anything the current note uses.
 */
export type EditorStart = "note" | "new" | { layout: string };

/** Edits closer together than this merge into one undo step. */
const COALESCE_MS = 600;
/** Bounds memory; each entry is a full copy of the layout. */
const MAX_HISTORY = 100;

/**
 * The Add block menu, most used first: text, headings and pictures make most layouts,
 * containers arrange them, and nesting another layout comes last. A nested layout is a
 * link, not a copy: its blocks stay with the other layout and follow it as it changes.
 * Its editable copy is offered beside it.
 */
const ADDABLE: Array<{ type: BlockType; label: string }> = [
	{ type: "markdown", label: "Markdown" },
	{ type: "heading", label: "Heading" },
	{ type: "image", label: "Picture" },
	{ type: "container", label: "Container" },
	{ type: "divider", label: "Divider" },
	{ type: "templateRef", label: "Nested layout (linked)" },
];

/**
 * The layout editor itself, independent of what holds it.
 *
 * A Component rather than a view so the same editor can live in a tab, a popout
 * window or a modal: the host supplies the element to draw into and says when the
 * editor is the thing the user is working in, and owns nothing else.
 */
export class LayoutEditor extends Component {
	private draft: LayoutTemplate | null = null;
	private selectedId: string | null = null;
	private dirty = false;
	/** The preview note chosen for a layout not yet saved, stored when it is. */
	private unsavedPreview: { id: string; file: TFile } | null = null;
	/**
	 * Block renames made since the last save, as originally-referenced name -> current.
	 * Held rather than applied immediately because the draft is a copy: propagating on
	 * every keystroke-committed rename would rewrite notes for edits later discarded.
	 */
	private pendingRenames = new Map<string, string>();

	/**
	 * Undo history, as whole-draft JSON snapshots.
	 *
	 * Snapshots rather than inverse operations: every edit here is a small mutation of
	 * one plain object, so copying it is cheap and cannot drift out of step with the
	 * real state the way a hand-written inverse can.
	 */
	private undoStack: string[] = [];
	private redoStack: string[] = [];
	/** The draft as of the last pushed snapshot — what an undo would return to. */
	private baseline: string | null = null;
	private lastPushAt = 0;

	/** The block the inspector currently shows, for deciding whether to keep scroll. */
	private inspectorBlock: Block | null = null;

	/** Columns edited as a raw track list rather than with the simple controls. */
	private cssColumns = false;

	/** A section to bring to the top of the panel on the next rebuild, once. */
	private revealSection: string | null = null;

	/** What the block panel is filtered to. Kept across rebuilds, like the scroll. */
	private inspectorQuery = "";
	private searchInputEl: HTMLInputElement | null = null;

	private treeEl!: HTMLElement;
	private inspectorEl!: HTMLElement;
	private previewEl!: HTMLElement;
	private headerEl!: HTMLElement;
	private undoButton: ButtonComponent | null = null;
	private saveButton: ButtonComponent | null = null;
	private revertButton: ButtonComponent | null = null;
	private redoButton: ButtonComponent | null = null;
	private previewChild: LayoutRenderChild | null = null;
	/** Counts preview redraws, so one that finishes reading late does not win. */
	private previewRun = 0;
	/** The note the preview currently shows data from. */
	private previewPath: string | null = null;
	/** Text blocks the preview drew too faint to read easily, by block name. */
	private contrastIssues = new Map<string, { ratio: number; required: number }>();

	/**
	 * @param isActive whether keyboard shortcuts pressed anywhere in this window are
	 *   meant for this editor. Each host answers differently — a tab by being the active
	 *   view, a modal by being the topmost one.
	 */
	constructor(
		readonly app: App,
		private plugin: AnvilLayoutsPlugin,
		readonly contentEl: HTMLElement,
		private isActive: () => boolean
	) {
		super();
	}

	/** Told when the title may have changed, so a tab can show the new one. */
	onTitleChange: (() => void) | null = null;

	/**
	 * The window's or tab's title, as the suite names an editing window: "Edit Recipe
	 * card" for a saved layout, "New layout" for one not saved yet.
	 */
	get title(): string {
		if (!this.draft) return "Layout editor";
		if (!this.plugin.get(this.draft.id)) return "New layout";
		return `Edit ${this.draft.name.trim() || "layout"}`;
	}

	/** Whether there are edits that closing the editor now would throw away. */
	get isDirty(): boolean {
		return this.dirty;
	}

	/** A copy of the edits not yet saved, or null when there are none. */
	unsavedDraft(): LayoutTemplate | null {
		return this.dirty && this.draft
			? (JSON.parse(JSON.stringify(this.draft)) as LayoutTemplate)
			: null;
	}

	/**
	 * Offers back edits rescued when an editor closed with them unsaved. Asked
	 * whatever this editor opened on, and only once: declined, they are gone.
	 */
	private async offerRescuedDraft(): Promise<void> {
		const rescued = await this.plugin.takeRescuedDraft();
		if (!rescued) return;
		const restore = await askConfirm(this.app, {
			title: "Restore unsaved changes?",
			message: `The editor you closed had changes to “${rescued.name}” that weren't saved. Restore them here, or let them go.`,
			confirm: "Restore",
		});
		if (!restore || !(await this.settleUnsaved())) return;
		this.draft = rescued;
		this.selectedId = rescued.root.id;
		const saved = this.plugin.get(rescued.id);
		this.dirty = saved === undefined || JSON.stringify(saved) !== JSON.stringify(rescued);
		this.pendingRenames.clear();
		this.resetHistory();
		this.rebuild(true);
	}

	/**
	 * Before unsaved edits would be thrown away: Save, Discard or Keep editing. True when
	 * it's fine to go ahead, the edits saved or let go.
	 */
	async settleUnsaved(): Promise<boolean> {
		if (!this.dirty || !this.draft) return true;
		const choice = await askUnsaved(this.app, `“${this.draft.name || "This layout"}” has changes that aren't saved.`);
		if (choice === "keep") return false;
		if (choice === "discard") return true;
		await this.save();
		return !this.dirty;
	}

	/**
	 * Draws the editor, then starts on the current note's layout — or on a new, unsaved
	 * one. Call once, after load().
	 */
	async open(start: EditorStart = "note"): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass("al-editor");

		// The preview note's own typed text is read once per redraw, so an edit to the
		// note redraws the preview. Following the open note means following it as soon
		// as another is opened, rather than at the next edit here.
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				if (file.path === this.previewPath) void this.renderPreview();
			})
		);
		this.registerEvent(
			this.app.workspace.on("file-open", (file) => {
				if (!this.draft || this.chosenPreviewNote(this.draft.id)) return;
				if (file && file.path !== this.previewPath) void this.renderPreview();
			})
		);

		const body = root.createDiv({ cls: "al-editor-body" });

		// Four panes in one 2x2 grid rather than two independent columns: sharing the
		// rows is what lets Blocks match the header's height exactly, and the inspector
		// and preview start at the same line. Created in reading order, left to right
		// and top to bottom, so keyboard focus travels the way the eye does.
		this.headerEl = body.createDiv({ cls: "al-editor-header" });

		// The slot is the grid item; the pane fills it absolutely. That is what keeps
		// the Blocks list out of the row's height calculation — see the CSS.
		const treeSlot = body.createDiv({ cls: "al-editor-tree-slot" });
		const treePane = treeSlot.createDiv({ cls: "al-editor-pane al-editor-tree-pane" });
		this.treeEl = treePane.createDiv({ cls: "al-editor-tree" });

		const inspectorPane = body.createDiv({
			cls: "al-editor-pane al-editor-inspector-pane",
		});
		this.inspectorEl = inspectorPane.createDiv({ cls: "al-editor-inspector" });
		// Explanations sit in a "?" beside each name, as the block fields' help does.
		descriptionsAsHelp(this.headerEl);
		descriptionsAsHelp(this.inspectorEl);

		const previewPane = body.createDiv({ cls: "al-editor-pane al-editor-preview-pane" });
		previewPane.createDiv({ cls: "al-editor-pane-title", text: "Preview" });
		// Drawn as a note draws it: Obsidian's own table and list rules, which the Tables
		// and Lists settings feed with their variables, only apply under markdown-rendered.
		this.previewEl = previewPane.createDiv({ cls: "al-editor-preview markdown-rendered" });

		// One listener on the container, not per render: the preview is rebuilt
		// constantly and per-block handlers would have to be re-attached every time.
		this.registerDomEvent(this.previewEl, "click", (evt) => this.handlePreviewClick(evt));
		this.registerDomEvent(this.previewEl, "contextmenu", (evt) =>
			this.handlePreviewMenu(evt)
		);

		// Lets the pane itself hold focus when a rebuild destroys whatever button had it.
		root.tabIndex = -1;

		// Undo/redo, listened for document-wide rather than on this element.
		//
		// A structural edit rebuilds the tree, which destroys the button that was
		// clicked — focus falls back to <body>, and a listener bound to this view's own
		// element would never see the keypress. Gating on this being the active view
		// keeps it from reaching notes, a second editor, or a dialog opened over this one.
		//
		// Bound to this view's own document, not the global one: in a popout window the
		// editor's DOM belongs to a different document entirely, and a listener on the
		// main window's document would never see a key pressed in the popout.
		//
		// And re-bound when the editor moves. Opened as its own window, the view is
		// built in the main window and only then carried into the popout — so the
		// document it started in is not the one its keys will be pressed in.
		const onKey = (evt: KeyboardEvent): void => {
			if (!this.isActive()) return;
			this.handleShortcut(evt);
		};
		let keyDoc = root.doc;
		keyDoc.addEventListener("keydown", onKey);
		const stopFollowing = root.onWindowMigrated((win) => {
			keyDoc.removeEventListener("keydown", onKey);
			keyDoc = win.document;
			keyDoc.addEventListener("keydown", onKey);
		});
		this.register(() => {
			stopFollowing();
			keyDoc.removeEventListener("keydown", onKey);
		});

		if (typeof start === "object") {
			this.loadTemplate(start.layout);
		} else if (start === "new") {
			// Empty behind the gallery, so closing it without a choice leaves nothing
			// half-made — just the editor, ready to pick a layout.
			this.loadTemplate(null);
			this.chooseStarter();
		} else {
			await this.loadForActiveNote();
		}
		await this.offerRescuedDraft();
	}

	/**
	 * Offers a blank layout or a starter. Unsaved work is only asked about once
	 * something has been chosen: closing the gallery changes nothing, so there is
	 * nothing to warn about until then.
	 */
	private chooseStarter(): void {
		new StarterModal(
			this.app,
			(starter) => {
				void this.settleUnsaved().then((go) => {
					if (go) this.startNew(starter);
				});
			},
			{
				templates: this.plugin.userStarters(),
				lookup: {
					get: (id) => this.plugin.get(id),
					allTemplates: () => this.plugin.allTemplates(),
					savedStyle: (id) => this.plugin.savedStyle(id),
				},
				remove: (id) => {
					void this.plugin.setStarter(id, false);
					// The switch in the header shows it, when that layout is the one open.
					if (this.draft?.id === id) this.renderHeader();
				},
			}
		).open();
	}

	/**
	 * Starts an unsaved layout, blank or as a copy of a starter. Marked as changed from
	 * the outset, so a dialog asks before it is closed away and a closed tab keeps it
	 * to restore: it does not exist anywhere until it is saved.
	 */
	private startNew(starter: Starter | null = null): void {
		const id = newBlockId("layout");
		this.draft = starter
			? { ...(JSON.parse(JSON.stringify(starter.template)) as LayoutTemplate), id }
			: makeTemplate("Untitled layout", id);
		// One of your layouts is copied, as Duplicate would, so it says so.
		if (starter?.own) this.draft.name = `${starter.template.name} copy`;
		this.selectedId = this.draft.root.id;
		this.dirty = true;
		this.resetHistory();
		this.rebuild(true);
	}

	/**
	 * Opens the layout the current note actually uses, so the editor lands where the
	 * user already is rather than on whichever layout happens to sort first.
	 */
	private async loadForActiveNote(): Promise<void> {
		const ids = await this.plugin.activeNoteLayouts();

		if (ids.length === 0) {
			// Nothing to take a cue from — no note, or a note that uses no layout — so
			// the picker starts empty. Opening on whichever layout happens to sort first
			// suggests it is the one you meant, and invites editing it by accident.
			this.loadTemplate(null);
			return;
		}

		if (ids.length === 1) {
			this.loadTemplate(ids[0]);
			return;
		}

		// More than one: ask rather than guess. The editor waits on the empty picker
		// until the question is answered, so nothing is loaded that was not chosen.
		this.loadTemplate(null);

		const options = ids
			.map((id) => this.plugin.get(id))
			.filter((t): t is LayoutTemplate => t !== undefined);

		new ChooseLayoutModal(this.app, options, (id) => this.loadTemplate(id)).open();
	}

	/**
	 * Lists the containers this block could move into, and moves it on choice.
	 *
	 * Up and down only reach siblings, and indent only reaches the container directly
	 * above — so anywhere else meant a sequence of outdents and nudges. Its own subtree
	 * is never offered: moving a block inside itself would take that branch with it.
	 */
	private offerMove(block: Block, evt: MouseEvent): void {
		if (!this.draft) return;
		const draft = this.draft;
		const targets = moveTargets(draft.root, block.id);

		const menu = new Menu();
		if (targets.length === 0) {
			menu.addItem((item) => item.setTitle("Nowhere else to put it").setDisabled(true));
		}

		for (const target of targets) {
			menu.addItem((item) =>
				item
					.setTitle(target.label)
					.setIcon("corner-down-right")
					.onClick(() => {
						if (!moveBlockTo(draft.root, block.id, target.id)) return;
						this.selectedId = block.id;
						this.structuralChange();
						// It has landed somewhere else in the tree, possibly off screen.
						this.revealSelectedRow();
					})
			);
		}

		this.showMenu(menu, evt);
	}

	/**
	 * Drops another layout's blocks into this one as editable copies.
	 *
	 * Nothing links back afterwards: later changes to the source layout do not reach
	 * this one, which is the point — the blocks are now part of this layout, editable
	 * here and able to take a note's free text.
	 */
	private insertCopy(parent: Block): void {
		if (!this.draft) return;
		const draft = this.draft;

		const options = this.plugin
			.allTemplates()
			.filter((template) => template.id !== draft.id);

		new PickLayoutModal(
			this.app,
			options,
			{
				title: "Copy a layout into this one",
				body:
					"Its blocks are copied in as they are now, with names made unique. " +
					"They become part of this layout — editing the original later won't " +
					"change them.",
				confirm: "Copy it in",
			},
			(id) => {
				const source = this.plugin.get(id);
				if (!source) return;

				const copy = copyOfTemplate(source, draft.root);
				parent.children = parent.children ?? [];
				parent.children.push(copy);
				this.selectedId = copy.id;
				this.structuralChange();
				this.revealSelectedRow();
				new Notice(`Copied “${source.name}” into this layout.`);
			}
		).open();
	}

	/** Which layout this editor holds. */
	get loadedTemplateId(): string | null {
		return this.draft?.id ?? null;
	}

	onunload(): void {
		this.teardownPreview();
	}

	/** Opens a layout for editing. Always works on a deep copy so Cancel is real. */
	loadTemplate(id: string | null): void {
		const source = id ? this.plugin.get(id) : null;
		this.draft = source ? (JSON.parse(JSON.stringify(source)) as LayoutTemplate) : null;
		this.selectedId = this.draft?.root.id ?? null;
		this.dirty = false;
		this.pendingRenames.clear();
		this.resetHistory();
		this.rebuild(true);
	}

	private rebuild(structural: boolean): void {
		this.renderHeader();
		if (structural) this.renderTree();
		this.renderInspectorPane();
		void this.renderPreview();
	}

	private renderHeader(): void {
		this.onTitleChange?.();
		const el = this.headerEl;
		el.empty();
		this.saveButton = null;
		this.revertButton = null;

		const picker = new Setting(el).setClass("al-editor-picker").addDropdown((dd) => {
			dd.addOption("", "(Choose a layout)");
			for (const t of this.plugin.allTemplates()) dd.addOption(t.id, t.name);
			dd.setValue(this.draft?.id ?? "").onChange((v) => {
				void this.settleUnsaved().then((go) => {
					if (go) this.loadTemplate(v || null);
					else this.renderHeader();
				});
			});
		});

		picker.addButton((b) =>
			b
				.setButtonText("New…")
				.setTooltip("Create a new layout, blank or from a starter")
				.onClick(() => this.chooseStarter())
		);

		if (this.draft) {
			picker.addButton((b) =>
				b
					.setButtonText("Duplicate")
					.onClick(() => {
						if (!this.draft) return;
						const chosen = this.chosenPreviewNote(this.draft.id);
						this.draft = JSON.parse(JSON.stringify(this.draft)) as LayoutTemplate;
						this.draft.id = newBlockId("layout");
						// Held with the copy until it is saved, so a copy thrown away leaves
						// nothing behind in the settings.
						this.unsavedPreview = chosen ? { id: this.draft.id, file: chosen } : null;
						this.draft.name = `${this.draft.name} copy`;
						this.dirty = true;
						this.resetHistory();
						this.rebuild(true);
					})
			);

			const mod = Platform.isMacOS ? "⌘" : "Ctrl+";
			picker.addButton((b) => {
				this.undoButton = b
					.setIcon("undo-2")
					.setTooltip(`Undo (${mod}Z)`)
					.setClass("al-history-button")
					.onClick(() => this.undo());
				b.buttonEl.setAttr("aria-label", "Undo");
			});
			picker.addButton((b) => {
				this.redoButton = b
					.setIcon("redo-2")
					.setTooltip(`Redo (${Platform.isMacOS ? "⇧⌘Z" : "Ctrl+Y"})`)
					.setClass("al-history-button")
					.onClick(() => this.redo());
				b.buttonEl.setAttr("aria-label", "Redo");
			});
			this.syncHistoryButtons();

			// A layout that has never been saved has nothing to revert to — discarding it
			// is what the layout picker does, and closing a tab keeps it to restore later.
			const saved = this.plugin.get(this.draft.id) !== undefined;
			picker.addButton((b) => {
				this.revertButton = b
					.setButtonText("Revert")
					.setTooltip(
						saved
							? "Discard changes made since the last save"
							: "This layout has never been saved"
					)
					.onClick(() => void this.revert());
			});

			// Save stays last so the primary action sits at the end of the row.
			picker.addButton((b) => {
				this.saveButton = b.setCta().onClick(() => void this.save());
			});
			this.syncDirtyMarks();
		}

		if (!this.draft) {
			el.createDiv({
				cls: "al-editor-hint",
				text: "Choose a layout to edit, or create a new one.",
			});
			return;
		}

		new Setting(el).setName("Layout name").addText((t) =>
			t.setValue(this.draft?.name ?? "").onChange((v) => {
				if (!this.draft) return;
				this.draft.name = v;
				this.recordChange();
				this.markDirty();
				this.onTitleChange?.();
			})
		);

		new Setting(el)
			.setName("Layout description")
			.addText((t) =>
				t.setValue(this.draft?.description ?? "").onChange((v) => {
					if (!this.draft) return;
					this.draft.description = v || undefined;
					this.recordChange();
					this.markDirty();
				})
			);

		const fallback = new Setting(el)
			.setName("Layout default font")
			.setDesc(
				(this.draft.fallbackFont ? `${fontLabel(this.draft.fallbackFont)}. ` : "The note's text font. ") +
					"Shown for any font this layout names that isn't installed where it's viewed."
			)
			.addButton((btn) =>
				btn.setButtonText("Choose…").onClick(() =>
					this.chooseFont((value) => {
						if (!this.draft) return;
						this.draft.fallbackFont = value;
						this.recordChange(true);
						this.markDirty();
						this.renderHeader();
						void this.renderPreview();
					})
				)
			);
		if (this.draft.fallbackFont) {
			fallback.addExtraButton((btn) =>
				btn
					.setIcon("rotate-ccw")
					.setTooltip("Use the note's text font")
					.onClick(() => {
						if (!this.draft) return;
						delete this.draft.fallbackFont;
						this.recordChange(true);
						this.markDirty();
						this.renderHeader();
						void this.renderPreview();
					})
			);
		}

		const savedHere = this.plugin.get(this.draft.id) !== undefined;
		const layoutId = this.draft.id;
		new Setting(el)
			.setName("Gallery visibility")
			.setDesc(
				savedHere
					? "Offer this layout as a starting point when making a new one. The gallery always shows it as it is now."
					: "Save the layout first, then it can be offered as a starting point."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.isStarter(layoutId))
					.setDisabled(!savedHere)
					.onChange((value) => void this.plugin.setStarter(layoutId, value))
			);

		new Setting(el)
			.setName("Preview grid")
			.setDesc("Outlines every block so you can see the structure, including empty ones.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.data.showGridInPreview).onChange((value) => {
					this.plugin.data.showGridInPreview = value;
					// A class swap on the container — no re-render, so the preview does not flicker.
					this.applyGridClass();
					void this.plugin.save();
				})
			);
	}

	private applyGridClass(): void {
		this.previewEl.toggleClass("al-show-grid", this.plugin.data.showGridInPreview);
	}

	/** Selects the block that was clicked in the preview. */
	private handlePreviewClick(evt: MouseEvent): void {
		// Finishing a drag-select of text should not also move the selection.
		if (this.hasTextSelection()) return;
		const block = this.blockInPreview(evt.target);
		if (block) this.selectBlock(block.id, true);
	}

	/**
	 * Copy style and Paste style on the block under the pointer, which is selected
	 * first so the highlight and the panel show what the menu will act on.
	 *
	 * With text selected the browser's own menu is left alone, so the words can still
	 * be copied.
	 */
	private handlePreviewMenu(evt: MouseEvent): void {
		if (this.hasTextSelection()) return;
		const block = this.blockInPreview(evt.target);
		if (!block || !this.draft) return;
		evt.preventDefault();

		this.selectBlock(block.id, true);

		const menu = new Menu();
		this.addStyleItems(menu, block, true);

		// A container is mostly covered by what it holds, so it is hard to point at
		// directly. This steps out to it — and again from there, one level at a time.
		const parent = findParent(this.draft.root, block.id);
		if (parent) {
			menu.addSeparator();
			menu.addItem((item) =>
				item
					.setTitle(`Select the container around it (${this.blockName(parent)})`)
					.setIcon("square-dashed")
					.onClick(() => this.selectBlock(parent.id, true))
			);
		}

		menu.showAtMouseEvent(evt);
	}

	/** Read from this view's window, which in a popout is not the global one. */
	private hasTextSelection(): boolean {
		const selection = this.contentEl.win.getSelection();
		return selection !== null && !selection.isCollapsed && selection.toString().length > 0;
	}

	/**
	 * The block of this layout under a point in the preview.
	 *
	 * Walks outwards rather than trusting the nearest match: a nested layout renders
	 * ITS blocks with ITS ids, which do not exist in this draft. Climbing until an id
	 * resolves lands on the templateRef block that owns them, which is the only thing
	 * in this layout the user can actually edit.
	 */
	private blockInPreview(target: EventTarget | null): Block | null {
		if (!this.draft) return null;
		let el = (target as HTMLElement | null)?.closest<HTMLElement>("[data-al-block-id]") ?? null;
		while (el) {
			const id = el.dataset.alBlockId;
			const block = id ? findBlock(this.draft.root, id) : null;
			if (block) return block;
			el = el.parentElement?.closest<HTMLElement>("[data-al-block-id]") ?? null;
		}
		return null;
	}

	/** How a block is named to the user: the outermost one has no name of its own. */
	private blockName(block: Block): string {
		return block.id === this.draft?.root.id ? "the whole layout" : `“${block.id}”`;
	}

	/** `fromPreview` keeps the preview still and reveals the row in the tree instead. */
	private selectBlock(id: string, fromPreview = false): void {
		this.selectedId = id;
		this.renderTree();
		this.renderInspectorPane();

		if (fromPreview) this.revealSelectedRow();
		this.applyPreviewHighlight(!fromPreview);
	}

	/**
	 * Throws away everything since the last save and reloads from disk.
	 *
	 * Nothing is written, so open notes are untouched — they have been showing the
	 * saved version all along. Pending block renames go too, which is the point: a
	 * rename that is reverted must not still offer to rewrite notes later.
	 */
	private async revert(): Promise<void> {
		if (!this.draft || !this.dirty) return;

		const id = this.draft.id;
		const saved = this.plugin.get(id);
		if (!saved) return;

		const sure = await askConfirm(this.app, {
			title: `Revert ${this.draft.name || saved.name}?`,
			message: "The changes made since the last save are discarded, and the layout goes back to how it was saved.",
			confirm: "Revert",
			destructive: true,
		});
		if (!sure || this.draft?.id !== id) return;

		// Keep the selection where it was, unless the block only existed in the
		// discarded edits.
		const keep = this.selectedId;
		this.loadTemplate(id);

		if (keep && this.draft && findBlock(this.draft.root, keep)) {
			this.selectedId = keep;
			this.renderTree();
			this.renderInspectorPane();
			this.applyPreviewHighlight(false);
		}

		new Notice(`Reverted to the last saved “${saved.name}”.`);
	}

	/**
	 * Marks the layout changed. The header's buttons are updated in place: redrawing
	 * the header would take the Name box out from under the cursor mid-word.
	 */
	private markDirty(): void {
		if (this.dirty) return;
		this.dirty = true;
		this.syncDirtyMarks();
	}

	/** Save's dot and Revert's state, to match whether there are unsaved changes. */
	private syncDirtyMarks(): void {
		const saved = this.draft ? this.plugin.get(this.draft.id) !== undefined : false;
		this.saveButton?.setButtonText(this.dirty ? "Save •" : "Save");
		this.revertButton?.setDisabled(!this.dirty || !saved);
	}

	private renderTree(): void {
		const el = this.treeEl;
		el.empty();
		if (!this.draft) return;

		el.createDiv({ cls: "al-editor-pane-title", text: "Blocks" });
		el.setAttr("role", "tree");
		el.setAttr("aria-label", "Blocks");
		this.renderTreeNode(this.draft.root, el);
		this.showContrastIssues();
	}

	private renderTreeNode(block: Block, parent: HTMLElement): void {
		const container = block.type === "container";
		const selected = block.id === this.selectedId;

		// A container is drawn as a box around everything it holds — its own row, the
		// buttons that add to it, and its children — so the border says what is inside
		// it. Indentation then comes from that nesting rather than a margin per row.
		const group = container ? parent.createDiv({ cls: "al-tree-group" }) : undefined;
		if (group && selected) group.addClass("is-selected");

		const row = (group ?? parent).createDiv({ cls: "al-tree-row" });
		row.dataset.alTreeId = block.id;
		if (container) row.addClass("al-tree-head");
		if (selected) row.addClass("is-selected");

		const icon = row.createSpan({ cls: "al-tree-icon" });
		setIcon(icon, iconFor(block.type));

		// Name first: it is what a note has to write in its blocks: list.
		if (block.id !== this.draft?.root.id) {
			row.createSpan({ cls: "al-tree-name", text: block.id });
		}
		row.createSpan({ cls: "al-tree-label", text: blockLabel(block) });
		row.addEventListener("click", (evt) => {
			if ((evt.target as HTMLElement).closest(".al-tree-actions")) return;
			this.selectBlock(block.id);
		});
		// Reachable from the keyboard: Tab to the list, arrows to move along it, Enter or
		// Space to select. The inspector only ever shows the selected block, so without
		// this a keyboard could never get back to one.
		row.tabIndex = selected || (!this.selectedId && block.id === this.draft?.root.id) ? 0 : -1;
		row.setAttr("role", "treeitem");
		row.setAttr("aria-selected", selected ? "true" : "false");
		row.setAttr("aria-label", block.id === this.draft?.root.id ? blockLabel(block) : `${block.id}, ${blockLabel(block)}`);
		row.addEventListener("keydown", (evt) => {
			if (evt.target !== row) return;
			if (evt.key === "Enter" || evt.key === " ") {
				evt.preventDefault();
				this.selectBlock(block.id);
				this.focusTreeRow(block.id);
			} else if (evt.key === "ArrowDown" || evt.key === "ArrowUp") {
				evt.preventDefault();
				const rows = Array.from(this.treeEl.querySelectorAll<HTMLElement>(".al-tree-row"));
				const next = rows[rows.indexOf(row) + (evt.key === "ArrowDown" ? 1 : -1)];
				if (next) {
					row.tabIndex = -1;
					next.tabIndex = 0;
					next.focus();
				}
			}
		});
		const isRoot = block.id === this.draft?.root.id;
		// The More menu, or for the whole layout, which doesn't move, its style.
		row.addEventListener("contextmenu", (evt) => {
			evt.preventDefault();
			if (!isRoot) return this.offerMore(block, evt);
			const menu = new Menu();
			this.addStyleItems(menu, block);
			menu.showAtMouseEvent(evt);
		});

		const actions = row.createDiv({ cls: "al-tree-actions" });

		this.actionButton(actions, "chevron-up", "Move up", () => {
			if (this.draft && moveBlock(this.draft.root, block.id, -1)) this.structuralChange();
		}, isRoot);

		this.actionButton(actions, "chevron-down", "Move down", () => {
			if (this.draft && moveBlock(this.draft.root, block.id, 1)) this.structuralChange();
		}, isRoot);

		// The rest behind one More button, so a row shows three icons, not six.
		this.actionButton(actions, "more-horizontal", "More", (evt) => this.offerMore(block, evt), isRoot);

		if (group) {
			// The button belongs to the container, not to the things it holds, so it sits
			// at its own indent, outside the block that steps the children in.
			const adder = group.createDiv({ cls: "al-tree-add" });
			const body = group.createDiv({ cls: "al-tree-children" });
			const add = adder.createEl("button", { cls: "al-tree-add-btn", text: "+ Add block" });
			add.setAttr("aria-label", block.id === this.draft?.root.id ? "Add a block" : `Add a block to ${block.id}`);
			add.addEventListener("click", (evt) => this.offerAdd(block, evt));

			for (const child of block.children ?? []) {
				this.renderTreeNode(child, body);
			}
		}
	}

	/**
	 * The Add block menu: each kind of block, most used first, and a nested layout
	 * linked or as an editable copy. The new block goes at the end of the container.
	 */
	private offerAdd(container: Block, evt: MouseEvent): void {
		const menu = new Menu();
		for (const { type, label } of ADDABLE) {
			if (type === "templateRef") menu.addSeparator();
			menu.addItem((item) =>
				item
					.setTitle(label)
					.setIcon(iconFor(type))
					.onClick(() => {
						const created = makeBlock(type, this.draft?.root);
						container.children = container.children ?? [];
						container.children.push(created);
						this.selectedId = created.id;
						this.structuralChange();
						this.revealSelectedRow();
					})
			);
		}
		// The two forms of nesting sit together: same idea, one live link and one copy.
		menu.addItem((item) =>
			item
				.setTitle("Nested layout (editable copy)…")
				.setIcon("copy")
				.onClick(() => this.insertCopy(container))
		);
		this.showMenu(menu, evt);
	}

	/** A block's other moves, its style, and Delete. */
	private offerMore(block: Block, evt: MouseEvent): void {
		const draft = this.draft;
		if (!draft) return;
		const menu = new Menu();
		menu.addItem((item) =>
			item
				.setTitle("Move into the container above")
				.setIcon("indent")
				.onClick(() => {
					if (indentBlock(draft.root, block.id)) this.structuralChange();
					else new Notice("Couldn't move this block: there's no container directly above it.");
				})
		);
		menu.addItem((item) =>
			item
				.setTitle("Move out of this container")
				.setIcon("outdent")
				.setDisabled(findParent(draft.root, block.id)?.id === draft.root.id)
				.onClick(() => {
					if (outdentBlock(draft.root, block.id)) this.structuralChange();
				})
		);
		menu.addItem((item) =>
			item
				.setTitle("Move into another container…")
				.setIcon("move")
				.onClick(() => this.offerMove(block, evt))
		);
		menu.addSeparator();
		this.addStyleItems(menu, block);
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle("Delete")
				.setIcon("trash-2")
				.setWarning(true)
				.onClick(() => {
					if (!removeBlock(draft.root, block.id)) return;
					// The selection may have been inside the container that went with it.
					if (this.selectedId && !findBlock(draft.root, this.selectedId)) this.selectedId = draft.root.id;
					this.structuralChange();
				})
		);
		this.showMenu(menu, evt);
	}

	/** Under the button for a keyboard press, which has no position; at the pointer otherwise. */
	private showMenu(menu: Menu, evt: MouseEvent): void {
		const button = (evt.target as HTMLElement | null)?.closest("button");
		if (evt.detail === 0 && button) {
			const box = button.getBoundingClientRect();
			menu.showAtPosition({ x: box.left, y: box.bottom }, button.doc);
			return;
		}
		menu.showAtMouseEvent(evt);
	}

	/**
	 * Redraws the panel if the block's settings now call for different fields than
	 * are showing — a border's sides once it has a border, a picture's options once it
	 * has a picture. Drawn off screen first and compared, so the common case of a value
	 * that changes nothing else costs no rebuild and moves nothing.
	 *
	 * The field that was being moved into keeps focus across a redraw.
	 */
	private redrawIfFieldsChanged(body: HTMLElement, block: Block, ctx: InspectorContext): void {
		if (!body.isConnected || this.inspectorBlock !== block) return;

		const probe = createDiv();
		renderInspector(probe, block, {
			...ctx,
			onChange: () => undefined,
			onRename: () => undefined,
			onCssColumns: () => undefined,
		});
		if (fieldSignature(probe) === fieldSignature(body)) return;

		const active = body.doc.activeElement as HTMLElement | null;
		const focusKey = active && body.contains(active) ? focusAddress(active) : null;

		this.renderInspectorPane();

		if (focusKey) {
			const setting = this.inspectorEl.querySelector<HTMLElement>(
				`.setting-item[data-al-key="${CSS.escape(focusKey.key)}"]`
			);
			const controls = setting?.querySelectorAll<HTMLElement>(FOCUSABLE);
			controls?.[focusKey.index]?.focus();
		}
	}

	/** Copy style and Paste style, for a block's right-click menu. */
	/**
	 * `named` spells out which block the items act on — needed in the preview, where
	 * nothing else under the pointer says which of several nested blocks was hit.
	 */
	private addStyleItems(menu: Menu, block: Block, named = false): void {
		const copied = this.plugin.styleClipboard;
		const name = this.blockName(block);
		menu.addItem((item) =>
			item
				.setTitle(named ? `Copy the style of ${name}` : "Copy style")
				.setIcon("copy")
				.onClick(() => this.copyStyleOf(block))
		);
		menu.addItem((item) =>
			item
				.setTitle(
					named && copied
						? `Paste the style of ${copied.from} onto ${name}`
						: this.pasteTooltip()
				)
				.setIcon("clipboard-paste")
				.setDisabled(this.plugin.styleClipboard === null)
				.onClick(() => this.pasteStyleOnto(block))
		);
	}

	private pasteTooltip(): string {
		const copied = this.plugin.styleClipboard;
		return copied ? `Paste the style of ${copied.from}` : "Paste style — copy one first";
	}

	private copyStyleOf(block: Block): void {
		const copied = copyStyle(block);
		// Kept as the user sees it, so later messages read right for the whole layout too.
		copied.from = this.blockName(block);
		this.plugin.styleClipboard = copied;
		const count = Object.keys(copied.style).length;
		const saved = copied.savedStyle ? this.plugin.savedStyle(copied.savedStyle) : undefined;
		const settings = plural(count, "setting");
		new Notice(
			saved
				? `Copied the style of ${copied.from}: “${saved.name}”` +
						(count > 0 ? `, plus ${settings} of its own.` : ".")
				: count === 0
					? `Copied the style of ${copied.from}. It has none of its own, so pasting it clears a style.`
					: `Copied the style of ${copied.from}: ${settings}.`
		);
		// The paste button's tooltip names the source; the panel is otherwise unchanged.
		this.renderInspectorPane();
	}

	private pasteStyleOnto(block: Block): void {
		const copied = this.plugin.styleClipboard;
		if (!copied || !this.draft) return;
		// The block from this draft, not a stale object from before an undo.
		const target = findBlock(this.draft.root, block.id);
		if (!target) return;
		const skipped = pasteStyle(copied, target);
		this.structuralChange();
		if (skipped.length > 0) {
			new Notice(
				`Pasted the style of ${copied.from}, leaving out ${plural(skipped.length, "setting")} ` +
					"this kind of block doesn't have."
			);
		}
	}

	private actionButton(
		parent: HTMLElement,
		icon: string,
		tooltip: string,
		onClick: (evt: MouseEvent) => void,
		hidden = false
	): void {
		if (hidden) return;
		const btn = new ButtonComponent(parent);
		btn.setIcon(icon).setTooltip(tooltip).setClass("al-tree-action").onClick(onClick);
	}

	/** Puts keyboard focus back on a block's row, which a redraw of the tree replaces. */
	private focusTreeRow(id: string): void {
		const row = Array.from(this.treeEl.querySelectorAll<HTMLElement>(".al-tree-row")).find(
			(el) => el.dataset.alTreeId === id
		);
		row?.focus();
	}

	/**
	 * Scrolls the selected row into view in the Blocks pane.
	 *
	 * Called after anything that selects a block the user cannot already see — a new
	 * block lands at the end of its container, which is often below the fold in a pane
	 * that only takes 45% of the height.
	 */
	private revealSelectedRow(): void {
		this.treeEl
			.querySelector(".al-tree-row.is-selected")
			?.scrollIntoView({ block: "nearest" });
	}

	/** The shared font picker, offering Anvil-Tools' fonts first. Gives back a family or var(). */
	private chooseFont(apply: (value: string) => void): void {
		new FontPickerModal(
			this.app,
			() => this.plugin.installedFonts().map((f) => f.family),
			apply
		).open();
	}

	/** Lower-cased names of the fonts this device is known to have. */
	private knownFamilies(): Set<string> {
		const names = new Set(loadedFamilies(this.contentEl.doc).map((f) => f.toLowerCase()));
		for (const f of this.plugin.installedFonts()) names.add(f.family.toLowerCase());
		return names;
	}

	private structuralChange(): void {
		this.recordChange(true);
		this.markDirty();
		this.renderTree();
		this.renderInspectorPane();
		void this.renderPreview();
		this.reclaimFocus();
	}

	/**
	 * Rebuilding the tree or inspector destroys the control that was just clicked,
	 * dropping focus to <body>. Pulling it back to the pane keeps the editor keyboard-
	 * addressable — otherwise the next Cmd+Z would be aimed at nothing in particular.
	 */
	private reclaimFocus(): void {
		if (this.contentEl.contains(this.contentEl.doc.activeElement)) return;
		this.contentEl.focus({ preventScroll: true });
	}

	/**
	 * Notes the state before an edit, for undo.
	 *
	 * Consecutive edits inside COALESCE_MS collapse into one step, so typing a color
	 * or dragging a slider is a single undo rather than one per character or per
	 * pixel. A structural edit — adding, deleting or moving a block — always starts
	 * its own step, because those are the ones a user thinks of as discrete.
	 */
	private recordChange(structural = false): void {
		if (!this.draft) return;

		const now = Date.now();
		if (this.baseline !== null && (structural || now - this.lastPushAt > COALESCE_MS)) {
			this.undoStack.push(this.baseline);
			if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
			// Any new edit invalidates the redo branch, as in every other editor.
			this.redoStack = [];
			this.lastPushAt = now;
		}

		this.baseline = JSON.stringify(this.draft);
		this.syncHistoryButtons();
	}

	/**
	 * Enables Undo and Redo to match the history. Updated in place rather than by
	 * redrawing the header, which would take the Name box out from under the cursor.
	 */
	private syncHistoryButtons(): void {
		this.undoButton?.setDisabled(this.undoStack.length === 0);
		this.redoButton?.setDisabled(this.redoStack.length === 0);
	}

	private undo(): void {
		if (!this.draft || this.undoStack.length === 0) {
			new Notice("Nothing to undo.");
			return;
		}
		this.redoStack.push(JSON.stringify(this.draft));
		this.applySnapshot(this.undoStack.pop() as string);
	}

	private redo(): void {
		if (!this.draft || this.redoStack.length === 0) {
			new Notice("Nothing to redo.");
			return;
		}
		this.undoStack.push(JSON.stringify(this.draft));
		this.applySnapshot(this.redoStack.pop() as string);
	}

	private applySnapshot(json: string): void {
		this.draft = JSON.parse(json) as LayoutTemplate;
		this.baseline = json;

		// Block names can move in either direction across an undo, so the record of
		// what to rewrite in notes is no longer trustworthy. Dropping it errs toward
		// leaving notes alone: the worst case is re-typing a key, not silent damage.
		this.pendingRenames.clear();
		// Starts a fresh coalescing window, so the next edit is its own step rather
		// than merging into whatever was undone.
		this.lastPushAt = 0;

		// Dirty is recomputed rather than assumed: undoing back to the saved state
		// should clear the marker, not leave a false "unsaved" badge.
		const saved = this.plugin.get(this.draft.id);
		this.dirty = saved === undefined || JSON.stringify(saved) !== json;

		if (this.selectedId && !findBlock(this.draft.root, this.selectedId)) {
			this.selectedId = this.draft.root.id;
		}

		this.rebuild(true);
		this.reclaimFocus();
	}

	/**
	 * Cmd+Z / Ctrl+Z to undo; Cmd+Shift+Z, Ctrl+Shift+Z or Ctrl+Y to redo.
	 *
	 * Deliberately intercepted even inside text fields. Edits here are coalesced into
	 * whole steps, so undoing a half-typed value and undoing the change it belongs to
	 * are the same action — leaving the browser's per-field undo in play would undo
	 * the text on screen while the layout kept the new value.
	 */
	private handleShortcut(evt: KeyboardEvent): void {
		if (!(evt.metaKey || evt.ctrlKey) || evt.altKey) return;

		const key = evt.key.toLowerCase();
		if (key === "f" && !evt.shiftKey && this.searchInputEl?.isConnected) {
			evt.preventDefault();
			evt.stopPropagation();
			this.searchInputEl.focus();
			this.searchInputEl.select();
			return;
		}
		const isUndo = key === "z" && !evt.shiftKey;
		const isRedo = (key === "z" && evt.shiftKey) || key === "y";
		if (!isUndo && !isRedo) return;

		evt.preventDefault();
		evt.stopPropagation();

		// A field mid-edit has not necessarily committed to the draft yet — the block
		// name field only commits on blur — so settle it first.
		(evt.target as HTMLElement | null)?.blur?.();

		if (isUndo) this.undo();
		else this.redo();
	}

	private resetHistory(): void {
		this.undoStack = [];
		this.redoStack = [];
		this.baseline = this.draft ? JSON.stringify(this.draft) : null;
		this.lastPushAt = 0;
		this.syncHistoryButtons();
	}

	private renderInspectorPane(): void {
		const scroller = this.inspectorEl.parentElement;
		const block = this.draft && this.selectedId
			? findBlock(this.draft.root, this.selectedId)
			: null;

		/*
		 * Hold the scroll position when the same block is redrawn — changing a content
		 * source or picking a color rebuilds the whole panel, and being thrown back to
		 * the top each time makes the lower sections unusable.
		 *
		 * "Same block" means either the same object or the same name. Identity covers a
		 * rename, which changes the id; the id covers undo, which rebuilds the draft
		 * from JSON and so replaces every object. Selecting a *different* block
		 * deliberately starts at the top: its settings are unrelated to wherever you
		 * had scrolled to.
		 */
		const previous = this.inspectorBlock;
		const keepScroll =
			block !== null &&
			previous !== null &&
			(block === previous || block.id === previous.id);
		const top = keepScroll ? scroller?.scrollTop ?? 0 : 0;

		this.inspectorEl.empty();
		this.inspectorBlock = block;

		if (!this.draft) return;

		const titleRow = this.inspectorEl.createDiv({ cls: "al-editor-pane-title al-title-row" });
		titleRow.createSpan({ text: "Selected block" });
		const titleTools = titleRow.createDiv({ cls: "al-title-tools" });

		if (block) {
			const copy = new ButtonComponent(titleTools)
				.setIcon("copy")
				.setTooltip("Copy this block's style")
				.setClass("al-title-icon")
				.onClick(() => this.copyStyleOf(block));
			copy.buttonEl.setAttr("aria-label", "Copy style");
			copy.buttonEl.dataset.anvilItem = "copy-style";
			const paste = new ButtonComponent(titleTools)
				.setIcon("clipboard-paste")
				.setTooltip(this.pasteTooltip())
				.setClass("al-title-icon")
				.setDisabled(this.plugin.styleClipboard === null)
				.onClick(() => this.pasteStyleOnto(block));
			paste.buttonEl.setAttr("aria-label", "Paste style");
			paste.buttonEl.dataset.anvilItem = "paste-style";
		}

		const advanced = titleTools.createEl("button", {
			cls: "al-advanced-toggle",
			text: this.plugin.data.showAdvancedFields ? "Fewer settings" : "All settings",
		});
		advanced.dataset.anvilItem = "all-settings";
		advanced.addEventListener("click", () => {
			this.plugin.data.showAdvancedFields = !this.plugin.data.showAdvancedFields;
			void this.plugin.save();
			this.renderInspectorPane();
		});
		// In the order the person dragged them into.
		makeReorderable(this.app, titleTools, "anvil-layouts.block-tools");

		if (!block) {
			this.inspectorEl.createDiv({
				cls: "al-editor-hint",
				text: "Select a block on the left.",
			});
			return;
		}

		const search = this.inspectorEl.createDiv({ cls: "al-inspector-search" });
		const searchInput = search.createEl("input", {
			attr: {
				type: "search",
				placeholder: `Find a setting… (${Platform.isMacOS ? "⌘F" : "Ctrl+F"})`,
				"aria-label": "Find a setting",
				spellcheck: "false",
			},
		});
		searchInput.value = this.inspectorQuery;
		this.searchInputEl = searchInput;
		const searchNote = search.createDiv({ cls: "al-inspector-search-note" });

		const body = this.inspectorEl.createDiv({ cls: "al-inspector-body" });
		const applySearch = (): void => {
			const found = filterSections(body, this.inspectorQuery);
			const searching = this.inspectorQuery.trim() !== "";
			searchNote.toggle(searching && found === 0);
			searchNote.setText(
				this.plugin.data.showAdvancedFields
					? "No setting matches."
					: "No setting matches. More are shown under All settings."
			);
		};
		searchInput.addEventListener("input", () => {
			this.inspectorQuery = searchInput.value;
			applySearch();
		});
		searchInput.addEventListener("keydown", (evt) => {
			if (evt.key !== "Escape" || searchInput.value === "") return;
			// Clears the search first; a second Escape is left to close the dialog.
			evt.preventDefault();
			evt.stopPropagation();
			searchInput.value = "";
			this.inspectorQuery = "";
			applySearch();
		});

		const ctx: InspectorContext = {
			app: this.app,
			palette: this.plugin.palette,
			previewNote: () => {
				const file = this.previewPath ? this.app.vault.getAbstractFileByPath(this.previewPath) : null;
				return file instanceof TFile ? file : null;
			},
			templates: this.plugin.allTemplates(),
			editingId: this.draft.id,
			root: this.draft.root,
			onChange: (redraw) => {
				this.recordChange();
				this.markDirty();
				if (redraw?.tree) this.renderTree();
				if (redraw?.fields) this.renderInspectorPane();
				void this.renderPreview();
			},
			redraw: () => this.renderInspectorPane(),
			onRename: (oldId, newId) => {
				if (this.selectedId === oldId) this.selectedId = newId;
				this.recordRename(oldId, newId);
				this.structuralChange();
			},
			advanced: this.plugin.data.showAdvancedFields,
			fonts: () =>
				this.plugin.installedFonts().flatMap((f) => f.faces.map((face) => ({ family: f.family, ...face }))),
			knownFamilies: () => this.knownFamilies(),
			savedStyles: {
				all: () => this.plugin.data.savedStyles,
				get: (id) => this.plugin.savedStyle(id),
				create: (name, style) => this.plugin.addSavedStyle(name, style),
				update: (id, style) => this.plugin.updateSavedStyle(id, style),
				uses: (id) => this.plugin.savedStyleUses(id),
			},
			inherited: block.savedStyle ? this.plugin.savedStyle(block.savedStyle)?.style : undefined,
			cssColumns: this.cssColumns,
			onCssColumns: (value) => {
				this.cssColumns = value;
				// Swapping the builder for the text box changes the height of everything
				// below it, so holding the old scroll position would leave the section
				// that just changed somewhere off screen.
				this.revealSection = "Arrangement";
				this.renderInspectorPane();
			},
			presets: {
				all: () => this.plugin.data.presets,
				// Saved immediately rather than with the layout: a preset belongs to the
				// vault's setup, not to whichever layout happened to be open.
				save: (preset) => {
					this.plugin.data.presets = addPreset(this.plugin.data.presets, preset);
					void this.plugin.save();
				},
				remove: (field, label) => {
					this.plugin.data.presets = removePreset(
						this.plugin.data.presets,
						field,
						label
					);
					void this.plugin.save();
				},
				extras: (field) => {
					if (!isFontKey(field)) return [];
					return this.plugin
						.installedFonts()
						.map((f) => f.family)
						.sort((a, b) => a.localeCompare(b))
						.map((family) => [fontFamilyValue(family), family]);
				},
				chooseFont: (apply) => this.chooseFont((value) => apply(fontFamilyValue(value))),
			},
		};
		renderInspector(body, block, ctx);

		// A finished edit — a box left, Enter, a dropdown, a switch — can change which
		// fields apply. See whether it did, now that rebuilding cannot take a box out from
		// under the cursor. Deferred, so the field's own handler has stored the value.
		body.addEventListener("change", () => {
			body.win.setTimeout(() => this.redrawIfFieldsChanged(body, block, ctx), 0);
		});

		groupSections(body, {
			isCollapsed: (name) => this.plugin.data.collapsedSections.includes(name),
			setCollapsed: (names, collapsed) => {
				const set = new Set(this.plugin.data.collapsedSections);
				for (const name of names) {
					if (collapsed) set.add(name);
					else set.delete(name);
				}
				this.plugin.data.collapsedSections = Array.from(set);
				void this.plugin.save();
			},
		});
		applySearch();
		this.showContrastIssues();

		// Restored only now the panel has been rebuilt, so the container has its full
		// height again. The browser clamps if the new panel is shorter — switching a
		// block to a type with fewer fields lands at the bottom rather than nowhere.
		if (scroller && top > 0) scroller.scrollTop = top;

		// A requested section wins over the remembered position, and only applies once.
		if (this.revealSection) {
			const heading = this.inspectorEl.querySelector(
				`[data-al-section="${CSS.escape(this.revealSection)}"]`
			);
			heading?.closest(".al-section")?.removeClass("is-collapsed");
			heading?.scrollIntoView({ block: "start" });
			this.revealSection = null;
		}
	}

	/**
	 * Previews the draft against the last-open note, so property and section blocks
	 * show real data instead of placeholders wherever possible.
	 */
	private async renderPreview(): Promise<void> {
		const run = ++this.previewRun;
		const draft = this.draft;
		const chosen = draft ? this.chosenPreviewNote(draft.id) : null;
		const file = chosen ?? this.previewFile();
		// Read before anything is taken down, so the old preview stays up meanwhile.
		const typed = draft && file ? await this.typedTextIn(file, draft.id) : null;
		// Edits redraw on every keystroke; only the latest redraw gets to draw.
		if (run !== this.previewRun) return;

		this.teardownPreview();
		this.previewEl.empty();
		this.applyGridClass();
		this.previewPath = file?.path ?? null;
		if (!draft) return;

		const banner = this.previewEl.createDiv({ cls: "al-editor-preview-source" });
		banner.createSpan({
			cls: "al-editor-preview-source-text",
			text: file
				? `Showing data from “${file.basename}”${chosen ? "" : ", the open note"}` +
					(typed ? ", with the text typed into it." : ".")
				: "No note open — property and section blocks show placeholders.",
		});
		const choose = banner.createEl("button", {
			cls: "al-editor-preview-source-button",
			text: "Preview with…",
			attr: { "aria-label": "Choose which note the preview takes its data from" },
		});
		const layoutId = draft.id;
		choose.addEventListener("click", () => {
			void PreviewNoteModal.open(this.app, layoutId, file, (picked) => {
				void this.choosePreviewNote(layoutId, picked).then(() => this.renderPreview());
			});
		});

		// The draft is not saved yet, so the preview resolves layouts from a lookup
		// that prefers the in-progress copy over what is on disk.
		const lookup = {
			get: (id: string): LayoutTemplate | undefined =>
				id === draft.id ? draft : this.plugin.get(id),
			// So an error about a missing layout can name the ones that do exist. The
			// unsaved draft stands in for its saved self, which may not exist yet.
			allTemplates: (): LayoutTemplate[] => [
				draft,
				...this.plugin.allTemplates().filter((t) => t.id !== draft.id),
			],
			savedStyle: (id: string) => this.plugin.savedStyle(id),
		};

		const spec: InstanceSpec = { layout: draft.id, ...(typed ? { blocks: typed } : {}) };
		const child = new LayoutRenderChild(
			this.previewEl.createDiv(),
			this.app,
			lookup,
			spec,
			file?.path ?? ""
		);
		// The preview is the one place these stay visible — see showHidden.
		child.showHidden = true;
		// Re-applied after every pass, including the metadata-triggered re-renders
		// that would otherwise silently drop the highlight.
		child.onRendered = () => {
			this.applyPreviewHighlight(false);
			this.checkContrast();
		};

		this.previewChild = child;
		this.addChild(child);
	}

	/**
	 * Measures each text block the preview drew: its text color against whatever is
	 * behind it, as the browser actually painted them — theme, saved style and
	 * transparency included. Blocks over a picture or gradient, or with a shadow or
	 * outline helping the text, are not judged: there is no single number for those.
	 */
	private checkContrast(): void {
		this.contrastIssues.clear();
		const win = this.previewEl.win;
		const page = parseComputedColor(win.getComputedStyle(this.previewEl.doc.body).backgroundColor);
		const base = page && page.a > 0 ? composite(page, { r: 255, g: 255, b: 255, a: 1 }) : undefined;

		for (const el of Array.from(this.previewEl.querySelectorAll<HTMLElement>("[data-al-block-id]"))) {
			const id = el.dataset.alBlockId;
			if (!id || this.contrastIssues.has(id)) continue;
			if (!el.hasClass("al-markdown") && !el.hasClass("al-heading")) continue;
			// Placeholder text is meant to look faint, and there is nothing else to read.
			if (el.hasClass("al-empty") || !el.textContent?.trim()) continue;

			const style = win.getComputedStyle(el);
			if (style.textShadow !== "none") continue;
			if (parseFloat(style.getPropertyValue("-webkit-text-stroke-width")) > 0) continue;
			const text = parseComputedColor(style.color);
			if (!text) continue;

			const layers: Array<{ color: string; image: string }> = [];
			for (let node: HTMLElement | null = el; node; node = node.parentElement) {
				const css = win.getComputedStyle(node);
				layers.push({ color: css.backgroundColor, image: css.backgroundImage });
			}
			const background = effectiveBackground(layers, base);
			if (!background) continue;

			const ratio = contrastRatio(composite(text, background), background);
			const required = requiredRatio(parseFloat(style.fontSize), parseInt(style.fontWeight, 10) || 400);
			if (ratio < required) this.contrastIssues.set(id, { ratio, required });
		}
		this.showContrastIssues();
	}

	/** Marks faint blocks in the tree, and explains under Text color for the selected one. */
	private showContrastIssues(): void {
		for (const mark of Array.from(this.contentEl.querySelectorAll(".al-contrast-mark, .al-contrast-note"))) {
			mark.remove();
		}
		for (const [id, issue] of this.contrastIssues) {
			const row = this.treeEl?.querySelector<HTMLElement>(`.al-tree-row[data-al-tree-id="${CSS.escape(id)}"]`);
			if (!row) continue;
			const mark = createSpan({
				cls: "al-contrast-mark",
				attr: { "aria-label": `Hard to read: ${issue.ratio.toFixed(1)} : 1 contrast` },
			});
			setIcon(mark, "alert-triangle");
			row.querySelector(".al-tree-label")?.after(mark);
		}

		const issue = this.selectedId ? this.contrastIssues.get(this.selectedId) : undefined;
		const field = this.inspectorEl?.querySelector<HTMLElement>('.setting-item[data-al-key="color"]');
		if (!issue || !field) return;
		const note = createDiv({ cls: "al-contrast-note" });
		setIcon(note.createSpan({ cls: "al-contrast-note-icon" }), "alert-triangle");
		note.createSpan({
			text:
				`Hard to read: ${issue.ratio.toFixed(1)} : 1 against its background, in the current ` +
				`theme. Text this size needs at least ${issue.required} : 1 — choose a darker or ` +
				"lighter Text color, or change the background.",
		});
		field.after(note);
	}

	/**
	 * Rings the selected block's rendered counterpart. Works off data attributes
	 * stamped by the renderer, so selecting a block costs a query, not a re-render.
	 */
	private applyPreviewHighlight(scroll = true): void {
		const previous = this.previewEl.querySelectorAll(".al-preview-selected");
		previous.forEach((el) => el.removeClass("al-preview-selected"));
		if (!this.selectedId) return;

		// All of them: a block drawn once per list item has a copy for each.
		const matches = Array.from(
			this.previewEl.querySelectorAll<HTMLElement>(`[data-al-block-id="${CSS.escape(this.selectedId)}"]`)
		);
		if (matches.length === 0) return;

		for (const match of matches) match.addClass("al-preview-selected");
		if (scroll) matches[0].scrollIntoView({ block: "nearest", behavior: "smooth" });
	}

	/**
	 * What the note typed into its own block for this layout — the text a note
	 * supplies for free-text blocks — or null when it has none. The first block naming
	 * the layout is the one used, as a note normally holds only one.
	 */
	private async typedTextIn(file: TFile, layoutId: string): Promise<Record<string, string> | null> {
		if (file.extension !== "md") return null;
		const content = await this.app.vault.cachedRead(file);
		if (!FENCE_HINT.test(content)) return null;

		const lines = content.split("\n");
		const fence = findFences(lines).find((f) => layoutIdOf(lines, f) === layoutId);
		if (!fence) return null;
		// A block inside a list item is indented; its YAML is read without that indent.
		const source = lines
			.slice(fence.start, fence.end)
			.map((line) => line.slice(Math.min(fence.indent, indentOf(line))))
			.join("\n");
		try {
			const blocks = (parseYaml(source) as InstanceSpec | null)?.blocks;
			if (!blocks || typeof blocks !== "object") return null;
			const typed: Record<string, string> = {};
			for (const [id, value] of Object.entries(blocks)) {
				if (value !== null && value !== undefined) typed[id] = String(value);
			}
			return Object.keys(typed).length > 0 ? typed : null;
		} catch {
			// The note shows its own error box for this; the preview just goes without.
			return null;
		}
	}

	private previewFile(): TFile | null {
		// getActiveFile() keeps returning the last markdown note even while this
		// editor tab has focus, which is exactly the note we want to preview against.
		return this.app.workspace.getActiveFile();
	}

	private teardownPreview(): void {
		if (this.previewChild) {
			this.removeChild(this.previewChild);
			this.previewChild = null;
		}
	}

	/** The note chosen to preview a layout with, saved or still held for a new one. */
	private chosenPreviewNote(id: string): TFile | null {
		const saved = this.plugin.previewNote(id);
		if (saved) return saved;
		return this.unsavedPreview?.id === id ? this.unsavedPreview.file : null;
	}

	/** Chooses the preview note: stored for a saved layout, held for an unsaved one. */
	private async choosePreviewNote(id: string, file: TFile | null): Promise<void> {
		if (this.plugin.get(id)) await this.plugin.setPreviewNote(id, file);
		else this.unsavedPreview = file ? { id, file } : null;
	}

	async save(): Promise<void> {
		if (!this.draft) return;
		if (!this.draft.name.trim()) {
			new Notice("Couldn't save: give the layout a name first.");
			return;
		}

		const index = this.plugin.data.templates.findIndex((t) => t.id === this.draft?.id);
		const copy = JSON.parse(JSON.stringify(this.draft)) as LayoutTemplate;
		// References to palette colors are brought up to date as a layout is saved.
		this.plugin.currentColors([copy]);
		if (index === -1) this.plugin.data.templates.push(copy);
		else this.plugin.data.templates[index] = copy;

		await this.plugin.save();
		if (this.unsavedPreview?.id === copy.id) {
			await this.plugin.setPreviewNote(copy.id, this.unsavedPreview.file);
			this.unsavedPreview = null;
		}
		this.dirty = false;
		this.renderHeader();
		new Notice(`Saved “${copy.name}”.`);

		// Open notes redraw themselves rather than waiting to be reopened.
		this.plugin.notifyTemplateChanged(copy.id);

		await this.syncNotes(copy);
	}

	/**
	 * Records a rename against the name notes actually contain. Renaming a to b and
	 * then b to c has to reach the vault as a -> c; b never existed on disk.
	 */
	private recordRename(oldId: string, newId: string): void {
		let origin = oldId;
		for (const [from, to] of this.pendingRenames) {
			if (to !== oldId) continue;
			origin = from;
			break;
		}
		// Renaming back to where it started leaves notes correct as they are.
		if (origin === newId) this.pendingRenames.delete(origin);
		else this.pendingRenames.set(origin, newId);
	}

	/**
	 * Brings notes back into step with the layout just saved.
	 *
	 * All three changes are found in one pass and applied together: they touch the
	 * same fences, and asking three times for one save is a gauntlet rather than a
	 * safeguard. Renames go first because they change what a note must say; the
	 * comment and the ordering only change how it reads.
	 */
	private async syncNotes(template: LayoutTemplate): Promise<void> {
		const renames = new Map(this.pendingRenames);
		this.pendingRenames.clear();
		const targets = renameTargets(template, renames, this.plugin.allTemplates());

		const plan = blockListPlan(template);
		const counts = { renames: 0, comment: 0, list: 0 };
		let conflicts = 0;

		const rewrite: Rewrite = (content: string) => {
			const keys = rewriteBlockKeysFor(content, targets);
			conflicts += keys.conflicts;
			// The old header comment is superseded by the per-block lines, so it goes.
			const noted = rewritePropertyComment(keys.text, template.id, []);
			const listed = syncBlockList(noted.text, template.id, plan);

			counts.renames += keys.count;
			counts.comment += noted.count;
			counts.list += listed.count;

			return { text: listed.text, count: keys.count + noted.count + listed.count };
		};

		const hits = await findNoteUpdates(this.app, rewrite);
		if (hits.length === 0) return;

		const summary: string[] = [];
		if (counts.renames > 0) {
			summary.push(
				`Block names: ${Array.from(renames)
					.map(([from, to]) => `${from} → ${to}`)
					.join(", ")}`
			);
		}
		if (counts.list > 0) {
			summary.push("The block list: order, and which blocks read a property");
		}
		if (counts.comment > 0) summary.push("The old property comment, now replaced");

		let applied = false;
		const apply = async (): Promise<void> => {
			applied = true;
			conflicts = 0;
			const updated = await applyNoteUpdates(this.app, hits, rewrite);
			new Notice(`Updated ${plural(updated, "note")}.`);
			if (conflicts > 0) {
				new Notice(
					`Left ${plural(conflicts, "block name")} as ${conflicts === 1 ? "it was" : "they were"}: ` +
						"the note already had an entry under the new name. Merge the two by hand."
				);
			}
		};

		if (this.plugin.data.autoUpdateNotes) {
			await apply();
			return;
		}

		await new Promise<void>((done) => {
			new NoteUpdateModal(
				this.app,
				hits,
				{
					title: (count: number, noteWord: string) =>
						`Update ${count} ${noteWord} that use this layout?`,
					body: (count: number, noteWord: string) =>
						`Saving changed things ${
							count === 1 ? "that note" : `those ${noteWord}`
						} refers to. Block names have to match or the note's own text stops ` +
						"showing; the rest is how the note reads, not how it renders.",
					summary,
					confirm: `Update ${plural(hits.length, "note")}`,
				},
				async (always: boolean) => {
					if (always) {
						this.plugin.data.autoUpdateNotes = true;
						await this.plugin.save();
					}
					await apply();
				},
				done
			).open();
		});

		// Left alone, the notes still use the old names, so the renames stay pending
		// and the next save offers them again rather than forgetting them.
		if (!applied) this.restoreRenames(renames);
	}

	/** Puts declined renames back ahead of any made since, so the chains still join. */
	private restoreRenames(renames: Map<string, string>): void {
		const later = new Map(this.pendingRenames);
		this.pendingRenames = new Map(renames);
		for (const [from, to] of later) this.recordRename(from, to);
	}
}

/**
 * The editor as a tab, or as a popout window — a popout is a tab in a window of its
 * own, so one view serves both.
 */
export class LayoutEditorView extends ItemView {
	private editor: LayoutEditor | null = null;

	constructor(leaf: WorkspaceLeaf, private plugin: AnvilLayoutsPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return EDITOR_VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.editor?.title ?? "Layout editor";
	}

	getIcon(): string {
		return "layout-grid";
	}

	/** Which layout this tab holds, so a second tab is not opened on the same one. */
	get loadedTemplateId(): string | null {
		return this.editor?.loadedTemplateId ?? null;
	}

	loadTemplate(id: string | null): void {
		this.editor?.loadTemplate(id);
	}

	async onOpen(): Promise<void> {
		const editor = new LayoutEditor(
			this.app,
			this.plugin,
			this.contentEl,
			// The active view, and no dialog open over it: Cmd+Z typed in a dialog
			// belongs to the dialog, not to the layout behind it.
			() =>
				this.app.workspace.getActiveViewOfType(LayoutEditorView) === this &&
				this.contentEl.doc.querySelector(".modal-container") === null
		);
		this.editor = editor;
		// Obsidian redraws a tab's title only when asked, and asking isn't in its public
		// API: where the method is missing, the title waits for the next redraw.
		editor.onTitleChange = () =>
			(this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
		this.addChild(editor);
		// A tab is opened by name, so it cannot be handed arguments; the plugin holds
		// the request until the tab that was opened for it asks.
		await editor.open(this.plugin.takeEditorStart());
	}

	async onClose(): Promise<void> {
		// A tab or window closes without asking, so unsaved edits are kept instead.
		const unsaved = this.editor?.unsavedDraft();
		if (this.editor) this.removeChild(this.editor);
		this.editor = null;
		if (unsaved) await this.plugin.rescueDraft(unsaved);
	}
}

/**
 * The editor as a dialog over the workspace.
 *
 * Every way of dismissing it (Escape, the close button, a click outside) comes
 * through close(), which guardUnsaved watches.
 */
export class LayoutEditorModal extends Modal {
	private editor: LayoutEditor | null = null;

	constructor(
		app: App,
		private plugin: AnvilLayoutsPlugin,
		private templateId?: string,
		private start: EditorStart = "note"
	) {
		super(app);
	}

	async onOpen(): Promise<void> {
		this.modalEl.addClass("al-editor-modal");
		// Escape, the close button or a click outside, with changes not saved, asks
		// Save, Discard or Keep editing: losing an afternoon's work to a stray Escape is
		// the one thing this window must not do.
		const guard = guardUnsaved(this, {
			changed: () => this.editor?.isDirty === true,
			message: "This layout has changes that aren't saved.",
			save: async () => {
				await this.editor?.save();
				if (this.editor?.isDirty) return;
				guard.leave();
				this.close();
			},
		});

		const editor = new LayoutEditor(this.app, this.plugin, this.contentEl, () =>
			this.isTopmost()
		);
		this.editor = editor;
		// Titled as the suite titles an editing window, following the layout it holds.
		editor.onTitleChange = () => this.setTitle(editor.title);
		this.setTitle(editor.title);
		editor.load();
		// A layout asked for by name is opened directly: aiming at the active note first
		// would ask which of its layouts to edit, and that answer would win.
		await editor.open(this.templateId ? { layout: this.templateId } : this.start);
	}

	onClose(): void {
		this.editor?.unload();
		this.editor = null;
		this.contentEl.empty();
	}

	/**
	 * True unless another dialog — help, a picker, the note-update prompt — is open
	 * above this one, in which case Cmd+Z there must not undo an edit in here.
	 */
	private isTopmost(): boolean {
		const open = this.containerEl.doc.querySelectorAll(".modal-container");
		return open.length > 0 && open[open.length - 1] === this.containerEl;
	}
}

function iconFor(type: BlockType): string {
	switch (type) {
		case "container":
			return "layout-grid";
		case "heading":
			return "heading";
		case "image":
			return "image";
		case "templateRef":
			return "package";
		case "divider":
			return "minus";
		default:
			return "text";
	}
}

const FOCUSABLE = "input, select, textarea, button, [tabindex]";

/** Which fields a panel shows, and their choices — enough to tell whether two differ. */
function fieldSignature(panel: HTMLElement): string {
	return Array.from(panel.querySelectorAll<HTMLElement>(".setting-item"))
		.map((item) => {
			const name = item.dataset.alKey ?? item.querySelector(".setting-item-name")?.textContent ?? "";
			// A dropdown's choices count too: they can depend on other settings, as the
			// font weights do on the font.
			// Obsidian adds a hidden copy of each dropdown, holding only the chosen label,
			// to size it; that one changes with every pick, so it is left out.
			const choices = Array.from(item.querySelectorAll("select:not(.is-measuring) option"))
				.map((option) => option.textContent)
				.join(",");
			return choices ? `${name}[${choices}]` : name;
		})
		.join("|");
}

/** A focused control, as its field and its place among that field's controls. */
function focusAddress(el: HTMLElement): { key: string; index: number } | null {
	const setting = el.closest<HTMLElement>(".setting-item[data-al-key]");
	const key = setting?.dataset.alKey;
	if (!setting || !key) return null;
	const index = Array.from(setting.querySelectorAll<HTMLElement>(FOCUSABLE)).indexOf(el);
	return index >= 0 ? { key, index } : null;
}
