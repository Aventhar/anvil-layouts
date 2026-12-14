import { Block, ValueRule } from "../../types";
import { InspectorContext } from "./context";
import { colorField, field, sectionHeading, syncField } from "./fields";

/*
 * Style by Value: rules that restyle or hide a block depending on what its text says.
 * Each rule is a small group of fields — the text to match, then what to do.
 */

export function renderByValueSection(el: HTMLElement, block: Block, ctx: InspectorContext): void {
	sectionHeading(el, "Style by Value");
	const rules = block.byValue ?? [];

	rules.forEach((rule, index) => renderRule(el.createDiv({ cls: "al-value-rule" }), block, rule, index, ctx));

	field(
		el,
		ctx,
		"byValue",
		rules.length ? "Another Rule" : "Add a Rule",
		"Restyle or hide this block when its text is a particular word, like Rare or Common."
	).addButton((btn) =>
		btn.setButtonText("Add").onClick(() => {
			block.byValue = [...rules, { is: "" }];
			ctx.onChange({ fields: true });
		})
	);
}

function renderRule(
	el: HTMLElement,
	block: Block,
	rule: ValueRule,
	index: number,
	ctx: InspectorContext
): void {
	const remove = (): void => {
		const rest = (block.byValue ?? []).filter((r) => r !== rule);
		if (rest.length) block.byValue = rest;
		else delete block.byValue;
		ctx.onChange({ fields: true });
	};

	const match = field(el, ctx, "ruleIs", "When the Text Is", undefined, {
		isSet: () => rule.is.trim() !== "",
		clear: () => {
			rule.is = "";
		},
	});
	match
		.addText((t) => {
			t.setPlaceholder("Rare")
				.setValue(rule.is)
				.onChange((v) => {
					rule.is = v;
					syncField(match);
					ctx.onChange();
				});
			// The first box is where typing starts, so a new rule can be filled in at once.
			if (index === (block.byValue?.length ?? 0) - 1 && rule.is === "") {
				t.inputEl.win.setTimeout(() => t.inputEl.focus(), 0);
			}
		})
		.addExtraButton((b) => b.setIcon("trash-2").setTooltip("Remove this rule").onClick(remove));

	field(el, ctx, "ruleThen", "Then", undefined, {
		isSet: () => rule.hide === true,
		clear: () => {
			delete rule.hide;
		},
	}).addDropdown((dd) => {
		dd.addOption("style", "Change its colors");
		dd.addOption("hide", "Hide the block");
		dd.setValue(rule.hide ? "hide" : "style").onChange((v) => {
			if (v === "hide") rule.hide = true;
			else delete rule.hide;
			ctx.onChange({ fields: true });
		});
	});

	if (rule.hide) return;

	const colors: Array<["background" | "color" | "borderColor", "ruleBackground" | "ruleColor" | "ruleBorderColor", string]> = [
		["background", "ruleBackground", "Background"],
		["color", "ruleColor", "Text Color"],
		["borderColor", "ruleBorderColor", "Border Color"],
	];
	for (const [key, help, name] of colors) {
		colorField(
			el,
			ctx,
			help,
			name,
			"unchanged",
			() => rule[key],
			(v) => {
				if (v) rule[key] = v;
				else delete rule[key];
			}
		);
	}
}
