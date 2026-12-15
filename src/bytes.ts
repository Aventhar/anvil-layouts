/**
 * Bytes as exports carry them.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Each character code's value in the alphabet, or -1. */
const VALUES = new Int8Array(128).fill(-1);
for (let i = 0; i < ALPHABET.length; i++) VALUES[ALPHABET.charCodeAt(i)] = i;

/**
 * Base64, written out rather than through btoa and atob, which the community
 * review notes, and kept as plain code so the tests can run it without Obsidian.
 */
export function toBase64(bytes: ArrayBuffer): string {
	const view = new Uint8Array(bytes);
	const parts: string[] = [];
	let chunk = "";
	for (let i = 0; i < view.length; i += 3) {
		const a = view[i];
		const b = i + 1 < view.length ? view[i + 1] : 0;
		const c = i + 2 < view.length ? view[i + 2] : 0;
		chunk +=
			ALPHABET[a >> 2] +
			ALPHABET[((a & 3) << 4) | (b >> 4)] +
			(i + 1 < view.length ? ALPHABET[((b & 15) << 2) | (c >> 6)] : "=") +
			(i + 2 < view.length ? ALPHABET[c & 63] : "=");
		// Joined in pieces, so a large file is not one ever-growing string.
		if (chunk.length >= 0x8000) {
			parts.push(chunk);
			chunk = "";
		}
	}
	parts.push(chunk);
	return parts.join("");
}

/**
 * Reads what atob reads: whitespace is skipped and the padding is optional, and
 * anything else that isn't base64 throws, so a damaged export is caught.
 */
export function fromBase64(text: string): ArrayBuffer {
	let clean = text.replace(/[\t\n\f\r ]+/g, "");
	if (clean.length % 4 === 0) clean = clean.replace(/={1,2}$/, "");
	if (clean.length % 4 === 1) throw new Error("Not base64: wrong length.");
	const view = new Uint8Array(Math.floor((clean.length * 3) / 4));
	let bits = 0;
	let count = 0;
	let at = 0;
	for (let i = 0; i < clean.length; i++) {
		const code = clean.charCodeAt(i);
		const value = code < 128 ? VALUES[code] : -1;
		if (value < 0) throw new Error("Not base64: unexpected character.");
		bits = (bits << 6) | value;
		count += 6;
		if (count >= 8) {
			count -= 8;
			view[at++] = (bits >> count) & 0xff;
		}
	}
	return view.buffer;
}

export function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
	if (a.byteLength !== b.byteLength) return false;
	const x = new Uint8Array(a);
	const y = new Uint8Array(b);
	for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
	return true;
}
