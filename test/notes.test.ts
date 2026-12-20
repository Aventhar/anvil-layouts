import { describe, expect, it } from "vitest";
import { App, MarkdownView, TFile } from "obsidian";
import { processNote, textChange } from "../src/kit/notes";

const apply = (before: string, edit: ReturnType<typeof textChange>): string =>
	edit ? before.slice(0, edit.start) + edit.text + before.slice(edit.end) : before;

describe("textChange", () => {
	it("is nothing when the texts are the same", () => {
		expect(textChange("a\nb", "a\nb")).toBeNull();
	});

	it("replaces only the run that differs", () => {
		expect(textChange("one\ntwo\nthree", "one\n2\nthree")).toEqual({ start: 4, end: 7, text: "2" });
		expect(textChange("a\nb", "a")).toEqual({ start: 1, end: 3, text: "" });
		expect(textChange("a", "a\nb")).toEqual({ start: 1, end: 1, text: "\nb" });
		expect(textChange("aaa", "aa")).toEqual({ start: 2, end: 3, text: "" });
	});

	it("always turns the old text into the new", () => {
		// Random texts made of a few characters, so they share runs often.
		let seed = 7;
		const random = (n: number): number => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return seed % n;
		};
		const text = (): string => Array.from({ length: random(12) }, () => "ab\n "[random(4)]).join("");
		for (let i = 0; i < 2000; i++) {
			const before = text();
			const after = text();
			expect(apply(before, textChange(before, after))).toBe(after);
		}
	});
});

/** An editor holding text, as Obsidian's does, recording the edits made. */
class FakeEditor {
	edits = 0;
	constructor(public text: string) {}
	getValue(): string {
		return this.text;
	}
	offsetToPos(offset: number): { line: number; ch: number } {
		const lines = this.text.slice(0, offset).split("\n");
		return { line: lines.length - 1, ch: lines[lines.length - 1].length };
	}
	private posToOffset(pos: { line: number; ch: number }): number {
		const lines = this.text.split("\n");
		return lines.slice(0, pos.line).reduce((n, l) => n + l.length + 1, 0) + pos.ch;
	}
	replaceRange(text: string, from: { line: number; ch: number }, to: { line: number; ch: number }): void {
		this.text = this.text.slice(0, this.posToOffset(from)) + text + this.text.slice(this.posToOffset(to));
		this.edits++;
	}
}

function fakeApp(onDisk: string, open: FakeEditor | null, mode: "source" | "preview" = "source"): { app: App; file: TFile; disk: () => string } {
	let disk = onDisk;
	const file = Object.assign(new TFile(), { path: "Note.md" });
	const view = open ? Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, { file, editor: open, getMode: () => mode }) : null;
	const app = {
		workspace: {
			iterateAllLeaves: (visit: (leaf: { view: unknown }) => void) => {
				if (view) visit({ view });
				visit({ view: {} });
			},
		},
		vault: {
			process: async (_file: TFile, change: (text: string) => string) => {
				disk = change(disk);
				return disk;
			},
		},
	} as unknown as App;
	return { app, file, disk: () => disk };
}

describe("processNote", () => {
	const block = (text: string): string => `before\n\`\`\`anvil-layouts\nlayout: x\nblocks:\n  title: ${text}\n\`\`\`\nafter`;

	it("changes a note open nowhere on disk", async () => {
		const { app, file, disk } = fakeApp(block("Old"), null);
		await processNote(app, file, (text) => text.replace("Old", "New"));
		expect(disk()).toBe(block("New"));
	});

	it("changes an open note through its editor, keeping typing not yet saved", async () => {
		// The editor has typing the file doesn't have yet.
		const editor = new FakeEditor(`${block("Old")}\nTyped just now`);
		const { app, file, disk } = fakeApp(block("Old"), editor);
		await processNote(app, file, (text) => text.replace("Old", "New"));
		expect(editor.text).toBe(`${block("New")}\nTyped just now`);
		expect(editor.edits).toBe(1);
		// The file itself is left for Obsidian to save from the editor.
		expect(disk()).toBe(block("Old"));
	});

	it("changes a note open only in reading view on disk: its hidden editor is never saved", async () => {
		const editor = new FakeEditor(block("Old"));
		const { app, file, disk } = fakeApp(block("Old"), editor, "preview");
		await processNote(app, file, (text) => text.replace("Old", "New"));
		expect(disk()).toBe(block("New"));
		expect(editor.edits).toBe(0);
	});

	it("leaves an open note alone when nothing changes", async () => {
		const editor = new FakeEditor(block("Same"));
		const { app, file } = fakeApp(block("Same"), editor);
		await processNote(app, file, (text) => text);
		expect(editor.edits).toBe(0);
	});
});
