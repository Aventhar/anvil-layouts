import { describe, expect, it } from "vitest";
import { styleKeyApplies } from "../src/editor/style-copy";
import { STARTERS } from "../src/starters";
import { Block, BlockStyle } from "../src/types";

const blocks = (root: Block): Block[] => [root, ...(root.children ?? []).flatMap(blocks)];

describe("starter layouts", () => {
	it("have distinct names", () => {
		const names = STARTERS.map((s) => s.name);
		expect(new Set(names).size).toBe(names.length);
	});

	for (const starter of STARTERS) {
		describe(starter.name, () => {
			const all = blocks(starter.template.root);

			it("has unique block ids", () => {
				const ids = all.map((b) => b.id);
				expect(new Set(ids).size).toBe(ids.length);
			});

			it("only uses settings its blocks can show", () => {
				// The panel hides what does not apply, so a starter setting one would
				// leave a value nobody can see or change.
				for (const block of all) {
					for (const key of Object.keys(block.style ?? {}) as Array<keyof BlockStyle>) {
						if (key === "pageAlign" && block === starter.template.root) continue;
						expect(styleKeyApplies(key, block.type), `${block.id}.${key}`).toBe(true);
					}
				}
			});

			it("survives being copied as JSON", () => {
				expect(JSON.parse(JSON.stringify(starter.template))).toEqual(starter.template);
			});
		});
	}
});
