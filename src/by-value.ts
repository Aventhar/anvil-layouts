/**
 * Style by value: a block restyled, or left out, depending on what its text says.
 * "Rare" gets a blue pill and "Common" none at all, from one block in the layout.
 */

import { BlockStyle, ValueRule } from "./types";

/**
 * Text as a rule compares it: no capitals, no space around it, and none of the
 * markdown a value is often wrapped in — `**Rare**`, `[[Rare]]` and `rare` are all
 * the same word to someone writing the rule.
 */
export function comparable(text: string): string {
	let t = text.trim();
	const link = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(t);
	if (link) t = link[2] ?? link[1];
	t = t.replace(/^([*_`~]+)(.*?)\1$/s, "$2");
	return t.trim().toLowerCase();
}

/** The first rule the text matches, if any. A rule with nothing to match never does. */
export function matchRule(rules: ValueRule[] | undefined, text: string): ValueRule | undefined {
	if (!rules?.length) return undefined;
	const wanted = comparable(text);
	return rules.find((rule) => rule.is.trim() !== "" && comparable(rule.is) === wanted);
}

/** The block's style with a matching rule's colours laid over it. */
export function styleWithRule(style: BlockStyle | undefined, rule: ValueRule | undefined): BlockStyle | undefined {
	if (!rule || (!rule.background && !rule.color)) return style;
	const next: BlockStyle = { ...style };
	if (rule.background) {
		next.background = rule.background;
		// A gradient would paint over the colour the rule asked for.
		delete next.gradientFrom;
		delete next.gradientTo;
	}
	if (rule.color) next.color = rule.color;
	return next;
}
