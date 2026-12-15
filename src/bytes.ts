/**
 * Bytes as exports carry them.
 */

/**
 * Obsidian has helpers for this; these are kept as plain code so the tests can run
 * them without Obsidian.
 * Chunked so a large file does not overflow the argument list of fromCharCode.
 */
export function toBase64(bytes: ArrayBuffer): string {
	const view = new Uint8Array(bytes);
	let binary = "";
	for (let i = 0; i < view.length; i += 0x8000) {
		binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}

export function fromBase64(text: string): ArrayBuffer {
	const binary = atob(text);
	const view = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i);
	return view.buffer;
}

export function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
	if (a.byteLength !== b.byteLength) return false;
	const x = new Uint8Array(a);
	const y = new Uint8Array(b);
	for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
	return true;
}
