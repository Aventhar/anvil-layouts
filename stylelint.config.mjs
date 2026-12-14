/**
 * The browser-feature check Obsidian's community plugin review runs on styles.css.
 * `npm run lint` includes it, so the release workflow does too.
 *
 * The review judges features against the Chromium of an older Obsidian (1.11.4
 * when last checked), so this targets a Chromium from around then. A flagged
 * feature that does work in Obsidian can be allowed on the line above it:
 *
 *   /* stylelint-disable-next-line plugin/no-unsupported-browser-features -- why *\/
 */
export default {
	plugins: ["stylelint-no-unsupported-browser-features"],
	rules: {
		"plugin/no-unsupported-browser-features": [true, { browsers: ["Chrome 130"] }],
	},
};
