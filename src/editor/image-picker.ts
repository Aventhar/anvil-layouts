import { App, FuzzySuggestModal, TFile } from "obsidian";

/** What Obsidian itself treats as an embeddable image. */
const IMAGE_EXTENSIONS = new Set([
	"png",
	"jpg",
	"jpeg",
	"gif",
	"webp",
	"svg",
	"avif",
	"bmp",
]);

export function isImageFile(file: TFile): boolean {
	return IMAGE_EXTENSIONS.has(file.extension.toLowerCase());
}

/**
 * Vault image chooser, matching how Obsidian's own quick switcher behaves — there is
 * no public media-picker API to call, so this is the idiomatic stand-in.
 */
export class ImagePickerModal extends FuzzySuggestModal<TFile> {
	constructor(app: App, private onPick: (file: TFile) => void) {
		super(app);
		this.setPlaceholder("Search images in this vault…");
	}

	getItems(): TFile[] {
		return this.app.vault
			.getFiles()
			.filter(isImageFile)
			.sort((a, b) => a.path.localeCompare(b.path));
	}

	getItemText(file: TFile): string {
		return file.path;
	}

	onChooseItem(file: TFile): void {
		this.onPick(file);
	}
}
