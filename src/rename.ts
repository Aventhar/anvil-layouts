/**
 * Propagating a block rename into the notes that reference it.
 *
 * Notes are rewritten by line, not by parse-and-restringify: round-tripping the
 * YAML through parseYaml/stringifyYaml would reflow block scalars and drop
 * comments, which is a heavy price for changing one key. Only the key token
 * itself is touched; everything else on the line survives byte for byte.
 */

import { App, Modal, Setting, TFile } from "obsidian";
import { FENCE_HINT, Fence, findFences, indentOf, layoutIdOf, unquote } from "./fences";

export interface RenameHit {
	file: TFile;
	/** How many block keys in this note would change. */
	count: number;
}

const BLOCKS_LINE = /^(\s*)blocks\s*:\s*$/;
/** An entry key: bare, "double quoted", or 'single quoted'. */
const ENTRY_KEY = /^(\s*)("[^"]+"|'[^']+'|[^\s:#][^:]*?)\s*:(?=\s|$)/;

/**
 * Renames keys in every `layout-forge` fence in `content` that is bound to
 * `layoutId`. Returns the new text and how many keys changed.
 */
export function rewriteBlockKeys(
	content: string,
	layoutId: string,
	renames: Map<string, string>
): { text: string; count: number } {
	if (renames.size === 0) return { text: content, count: 0 };

	const lines = content.split("\n");
	let count = 0;

	for (const fence of findFences(lines)) {
		if (layoutIdOf(lines, fence) !== layoutId) continue;
		count += rewriteFence(lines, fence, renames);
	}

	return { text: lines.join("\n"), count };
}

/** Rewrites the `blocks:` keys of one fence, in place. */
function rewriteFence(lines: string[], fence: Fence, renames: Map<string, string>): number {
	let blocksAt = -1;

	// Top-level keys sit at the fence's own indent — a fence nested in a list item
	// carries that indentation through into the file, though not into the renderer.
	for (let i = fence.start; i < fence.end; i++) {
		if (indentOf(lines[i]) !== fence.indent) continue;
		if (BLOCKS_LINE.test(lines[i])) {
			blocksAt = i;
			break;
		}
	}

	// `blocks: {}` and other inline mappings never match BLOCKS_LINE — they carry
	// no free-typed content worth preserving, so skipping them costs nothing.
	if (blocksAt === -1) return 0;

	const parentIndent = indentOf(lines[blocksAt]);
	let entryIndent = -1;
	let count = 0;

	for (let i = blocksAt + 1; i < fence.end; i++) {
		const line = lines[i];
		if (line.trim().length === 0) continue;

		const indent = indentOf(line);
		if (indent <= parentIndent) break; // back out to a sibling of blocks:
		if (entryIndent === -1) entryIndent = indent;

		// Only the mapping's own keys. Block scalars and plain multi-line values are
		// always indented deeper than their key, so this cannot reach inside them.
		if (indent !== entryIndent) continue;

		const entry = ENTRY_KEY.exec(line);
		if (!entry) continue;

		const next = renames.get(unquote(entry[2]));
		if (next === undefined) continue;

		lines[i] = entry[1] + next + line.slice(entry[1].length + entry[2].length);
		count++;
	}

	return count;
}

/** Every note whose fences would change. Reads from cache — nothing is written. */
export async function findAffectedNotes(
	app: App,
	layoutId: string,
	renames: Map<string, string>
): Promise<RenameHit[]> {
	if (renames.size === 0) return [];
	const hits: RenameHit[] = [];

	for (const file of app.vault.getMarkdownFiles()) {
		const content = await app.vault.cachedRead(file);
		if (!FENCE_HINT.test(content)) continue;
		const { count } = rewriteBlockKeys(content, layoutId, renames);
		if (count > 0) hits.push({ file, count });
	}

	return hits;
}

/**
 * Applies the renames. Each note is re-read inside process() rather than reusing
 * what the scan saw, so an edit made while the dialog was open is not clobbered.
 */
export async function applyRenames(
	app: App,
	hits: RenameHit[],
	layoutId: string,
	renames: Map<string, string>
): Promise<{ notes: number; keys: number }> {
	let notes = 0;
	let keys = 0;

	for (const hit of hits) {
		let changed = 0;
		await app.vault.process(hit.file, (data) => {
			const result = rewriteBlockKeys(data, layoutId, renames);
			changed = result.count;
			return result.text;
		});
		if (changed > 0) {
			notes++;
			keys += changed;
		}
	}

	return { notes, keys };
}

/** How many notes to name before collapsing the rest into a count. */
const LISTED = 12;

/** Asks before touching the vault. Declining leaves every note exactly as it was. */
export class RenamePropagationModal extends Modal {
	constructor(
		app: App,
		private hits: RenameHit[],
		private renames: Map<string, string>,
		private onConfirm: () => Promise<void>
	) {
		super(app);
	}

	onOpen(): void {
		const keys = this.hits.reduce((sum, hit) => sum + hit.count, 0);
		const noteWord = this.hits.length === 1 ? "note" : "notes";

		this.titleEl.setText(`Update ${this.hits.length} ${noteWord}?`);

		this.contentEl.createEl("p", {
			text:
				`${keys} block key${keys === 1 ? "" : "s"} in ${this.hits.length} ${noteWord} ` +
				`still use${this.hits.length === 1 ? "s" : ""} the old name. Left alone, ` +
				`the free-typed text in ${this.hits.length === 1 ? "it" : "them"} stops showing.`,
		});

		const list = this.contentEl.createEl("ul", { cls: "lf-rename-list" });
		for (const [from, to] of this.renames) {
			list.createEl("li").createEl("code", { text: `${from} → ${to}` });
		}

		this.contentEl.createEl("p", { cls: "lf-rename-files-title", text: "Notes affected:" });
		const files = this.contentEl.createEl("ul", { cls: "lf-rename-list" });
		for (const hit of this.hits.slice(0, LISTED)) {
			files.createEl("li", { text: `${hit.file.path} (${hit.count})` });
		}
		if (this.hits.length > LISTED) {
			files.createEl("li", { text: `…and ${this.hits.length - LISTED} more` });
		}

		new Setting(this.contentEl)
			.addButton((btn) => btn.setButtonText("Leave unchanged").onClick(() => this.close()))
			.addButton((btn) =>
				btn
					.setButtonText("Update notes")
					.setCta()
					.onClick(async () => {
						this.close();
						await this.onConfirm();
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
