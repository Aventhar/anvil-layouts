import { Notice } from "obsidian";
import { Block } from "../../types";
import { finalizeBlockId, slugifyBlockId, uniqueBlockId } from "../tree";
import { renderLayoutSection } from "./arrangement";
import { renderBackgroundFields } from "./background";
import { renderBoxFields, renderEffectsFields } from "./box";
import { renderByValueSection } from "./by-value";
import { renderContentSection, renderImageContentSection, renderTemplateRefSection } from "./content";
import { InspectorContext } from "./context";
import { renderBorderFields } from "./edges";
import { field, sectionHeading } from "./fields";
import { renderDividerFields } from "./line";
import { renderPictureEffectsFields, renderPictureFields } from "./picture";
import { renderPlacementSection } from "./placement";
import { renderSavedStyleSection } from "./saved-style";
import { renderListsFields, renderTablesFields } from "./tables-lists";
import { renderTextEffectsFields, renderTextFields, renderTypographyFields } from "./text";

/*
 * The block panel. Draws the selected block's sections in order; each section lives
 * in its own file beside this one.
 */

export const BLOCK_TYPES: Record<string, string> = {
	container: "Container (holds other blocks)",
	markdown: "Markdown",
	heading: "Heading",
	image: "Image",
	// Kept so existing references still render and can be edited; new nesting is a
	// copy, offered from the Blocks pane rather than as a block type.
	templateRef: "Nested layout (linked)",
	divider: "Divider",
};

export function renderInspector(
	el: HTMLElement,
	block: Block,
	ctx: InspectorContext
): void {
	el.empty();

	sectionHeading(el, "Block");

	if (block.id !== ctx.root.id && !ctx.fixedBlocks) renderNameSetting(el, block, ctx);

	if (!ctx.fixedBlocks) renderTypeSetting(el, block, ctx);

	if (block.type === "heading") {
		field(
			el,
			ctx,
			"headingLevel",
			"Heading level",
			undefined,
			{
				isSet: () => block.level !== undefined && block.level !== 2,
				clear: () => {
					delete block.level;
				},
			}
		).addDropdown((dd) => {
			for (let i = 1; i <= 6; i++) dd.addOption(String(i), `H${i}`);
			dd.setValue(String(block.level ?? 2)).onChange((v) => {
				block.level = Number(v);
				ctx.onChange({ tree: true });
			});
		});
	}

	// A container's emptiness is its blocks', so it is decided with the block itself;
	// for everything else it is about content, and sits at the end of that section.
	if (block.type === "container") renderHideWhenEmpty(el, block, ctx);

	if (block.type === "container") renderLayoutSection(el, block, ctx);
	else if (block.type === "templateRef") renderTemplateRefSection(el, block, ctx);
	else if (block.type === "image") renderImageContentSection(el, block, ctx);
	else if (block.type !== "divider") renderContentSection(el, block, ctx);

	// Every type but Divider, which has no content to be missing.
	if (block.type !== "container" && block.type !== "divider") {
		renderHideWhenEmpty(el, block, ctx);
	}

	if (block.type === "markdown" || block.type === "heading") renderByValueSection(el, block, ctx);

	// The block's own subject — its picture, its line — before how it sits and looks.
	const style = (block.style = block.style ?? {});
	if (block.type === "image") {
		renderPictureFields(el, block, style, ctx);
		renderPictureEffectsFields(el, style, ctx);
	}
	if (block.type === "divider") renderDividerFields(el, style, ctx);

	renderPlacementSection(el, block, ctx);
	renderStyleSection(el, block, ctx);
}

/** A block's type. Changing to or from a container rebuilds it. */
function renderTypeSetting(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	field(el, ctx, "type", "Type", "Changing to or from a container rebuilds this block.")
		.addDropdown((dd) => {
			// Sorted here rather than in the map, so a type added later lands in order
			// without anyone having to remember where it belongs.
			const types = Object.entries(BLOCK_TYPES).sort((a, b) =>
				a[1].localeCompare(b[1])
			);
			for (const [value, label] of types) dd.addOption(value, label);
			dd.setValue(block.type).onChange((value) => {
				block.type = value as Block["type"];
				if (block.type === "container") {
					block.layout = block.layout ?? { mode: "grid", columns: ["1fr"], gap: "16px" };
					block.children = block.children ?? [];
					delete block.content;
				} else {
					delete block.children;
					delete block.layout;
					if (block.type !== "divider" && !block.content) {
						block.content = { source: "literal" };
					}
					if (block.type === "templateRef") {
						block.content = { source: "template", templateId: block.content?.templateId };
					}
				}
				ctx.onChange({ tree: true, fields: true });
			});
		});
}

export function renderHideWhenEmpty(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	field(
		el,
		ctx,
		"hideWhenEmpty",
		"Hide when empty",
		undefined,
		{
			isSet: () => block.hideWhenEmpty === true,
			clear: () => {
				delete block.hideWhenEmpty;
			},
		}
	).addToggle((toggle) =>
		toggle.setValue(block.hideWhenEmpty === true).onChange((value) => {
			if (value) block.hideWhenEmpty = true;
			else delete block.hideWhenEmpty;
			ctx.onChange({ tree: true });
		})
	);
}

/**
 * The block's name IS its id, which is also its key in a note's `blocks:` list.
 * Typing is slugged live for feedback; the rename itself lands on blur or Enter,
 * because committing per keystroke would let a half-typed name collide with a
 * sibling and pick up a "_2" suffix nobody asked for.
 */
export function renderNameSetting(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const referenceable = block.type !== "container" && block.type !== "divider";

	field(
		el,
		ctx,
		"name",
		"Name",
		referenceable
			? "This block's key in a note's blocks: list. Notes using the old name after a " +
					"rename fall back to the placeholder — they are not updated for you."
			: "Identifies this block inside the layout. Notes never refer to it."
	)
		.addText((text) => {
			text.setValue(block.id);
			const input = text.inputEl;

			input.addEventListener("input", () => {
				const before = input.value;
				const slug = slugifyBlockId(before);
				if (slug === before) return;
				// Keep the caret where the user left it rather than snapping to the end.
				const tail = before.length - (input.selectionStart ?? before.length);
				input.value = slug;
				const pos = Math.max(0, slug.length - tail);
				input.setSelectionRange(pos, pos);
			});

			const commit = (): void => {
				const oldId = block.id;
				const desired = finalizeBlockId(input.value, oldId);
				const next = uniqueBlockId(ctx.root, desired, oldId);
				input.value = next;
				if (next === oldId) return;
				block.id = next;
				if (next !== desired) {
					new Notice(`Another block is already called "${desired}" — using "${next}".`);
				}
				ctx.onRename(oldId, next);
			};

			input.addEventListener("blur", commit);
			input.addEventListener("keydown", (evt) => {
				if (evt.key !== "Enter") return;
				evt.preventDefault();
				input.blur();
			});
		});
}

/**
 * Everything below Placement, grouped by what each setting affects rather than by
 * which CSS shorthand it belongs to. "Change the border" should be one place to look,
 * not three fields scattered through a run of twenty-five.
 *
 * Each group is a top-level section rather than a subheading under "Style", so every
 * sticky header in the panel names something specific.
 */
export function renderStyleSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	const style = (block.style = block.style ?? {});

	renderSavedStyleSection(el, block, ctx);
	renderTextFields(el, block, style, ctx);
	// A picture and a rule have no running text to set.
	if (block.type !== "image" && block.type !== "divider") {
		renderTypographyFields(el, block, style, ctx);
		renderTextEffectsFields(el, style, ctx);
	}
	renderTablesFields(el, block, style, ctx);
	renderListsFields(el, block, style, ctx);
	renderBoxFields(el, block, style, ctx);
	renderBorderFields(el, style, ctx);
	renderBackgroundFields(el, style, ctx);
	renderEffectsFields(el, style, ctx);
}
