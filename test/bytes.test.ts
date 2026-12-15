import { describe, expect, it } from "vitest";
import { fromBase64, sameBytes, toBase64 } from "../src/bytes";

function bytesOf(length: number, seed: number): ArrayBuffer {
	const view = new Uint8Array(length);
	let x = seed;
	for (let i = 0; i < length; i++) {
		x = (x * 1103515245 + 12345) >>> 0;
		view[i] = x >>> 24;
	}
	return view.buffer;
}

describe("base64", () => {
	it("matches the standard encoding at every length around the padding", () => {
		for (let length = 0; length < 40; length++) {
			const data = bytesOf(length, length + 1);
			expect(toBase64(data)).toBe(Buffer.from(data).toString("base64"));
		}
	});

	it("round-trips a large file", () => {
		const data = bytesOf(300_001, 7);
		const text = toBase64(data);
		expect(text).toBe(Buffer.from(data).toString("base64"));
		expect(sameBytes(fromBase64(text), data)).toBe(true);
	});

	it("reads what atob reads", () => {
		for (const text of ["", "TQ==", "TQ", "TWE=", "TWE", "TWFu", " TW\nFu\t", "AAAA//++"]) {
			const expected = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
			expect(new Uint8Array(fromBase64(text))).toEqual(expected);
		}
	});

	it("rejects what atob rejects", () => {
		for (const text of ["T", "TWFuT", "TW=u", "TQ===", "T@==", "TWF-", "TWFu=", "ÿÿÿÿ"]) {
			expect(() => atob(text)).toThrow();
			expect(() => fromBase64(text)).toThrow();
		}
	});
});
