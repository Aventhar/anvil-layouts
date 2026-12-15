/**
 * Picking files from outside the vault.
 */

/**
 * Opens the system's file picker. Resolves with nothing if it is cancelled.
 *
 * The one place the plugin reads from outside the vault, and only what the person
 * picks themselves.
 */
export function chooseFiles(doc: Document, accept: string, multiple: boolean): Promise<File[]> {
	return new Promise((resolve) => {
		// Made in the window the person is working in, which in a popout is not the main
		// one, and removed again once they have picked or cancelled.
		const input = doc.body.createEl("input", { type: "file", attr: { accept, hidden: "" } });
		input.multiple = multiple;
		const done = (files: File[]): void => {
			input.remove();
			resolve(files);
		};
		input.addEventListener("change", () => done(Array.from(input.files ?? [])));
		input.addEventListener("cancel", () => done([]));
		input.click();
	});
}
