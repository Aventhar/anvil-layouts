/**
 * Grid tracks, described the way a person would rather than as CSS.
 *
 * A column is one of three things: it shares the leftover space, it is a fixed width,
 * or it is fixed at a minimum and shares from there. That covers almost every real
 * layout, and none of it requires knowing what `minmax(180px, 1fr)` means.
 *
 * Anything outside those three is kept as written and shown as-is, so a hand-tuned
 * track is never quietly rewritten into something simpler.
 */

export type TrackMode = "flexible" | "fixed" | "atLeast" | "custom";

export interface Track {
	mode: TrackMode;
	/** Share for flexible, pixels for fixed and at-least, raw CSS for custom. */
	value: string;
}

const FLEXIBLE = /^([\d.]+)fr$/;
const FIXED = /^([\d.]+)px$/;
/** minmax(<n>px, <m>fr) — a floor, flexible above it. */
const AT_LEAST = /^minmax\(\s*([\d.]+)px\s*,\s*[\d.]+fr\s*\)$/;

export function parseTrack(css: string): Track {
	const text = css.trim();

	const flexible = FLEXIBLE.exec(text);
	if (flexible) return { mode: "flexible", value: flexible[1] };

	const fixed = FIXED.exec(text);
	if (fixed) return { mode: "fixed", value: fixed[1] };

	const atLeast = AT_LEAST.exec(text);
	if (atLeast) return { mode: "atLeast", value: atLeast[1] };

	return { mode: "custom", value: text };
}

export function formatTrack(track: Track): string {
	const number = track.value.trim();

	switch (track.mode) {
		case "flexible":
			return `${number || "1"}fr`;
		case "fixed":
			return `${number || "0"}px`;
		case "atLeast":
			// The 1fr is what lets it grow past its floor; minmax(200px, auto) would not.
			return `minmax(${number || "0"}px, 1fr)`;
		default:
			return number;
	}
}

export function parseTracks(tracks: string[] | undefined): Track[] {
	const list = (tracks ?? []).map(parseTrack);
	// A container with no tracks set still renders as one full-width column.
	return list.length > 0 ? list : [{ mode: "flexible", value: "1" }];
}

export function formatTracks(tracks: Track[]): string[] {
	return tracks.map(formatTrack);
}

/**
 * Grows or shrinks the list to `count`, keeping what is already there.
 *
 * New columns arrive flexible, which is the one choice that cannot leave a layout
 * looking broken — a fixed column of an invented width could.
 */
export function resizeTracks(tracks: Track[], count: number): Track[] {
	const next = tracks.slice(0, count);
	while (next.length < count) next.push({ mode: "flexible", value: "1" });
	return next;
}

/** True when every track is one the builder can describe. */
export function isSimple(tracks: Track[]): boolean {
	return tracks.every((track) => track.mode !== "custom");
}
