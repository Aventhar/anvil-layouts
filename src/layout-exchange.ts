/**
 * Layouts, saved styles and presets going to and from files: exports for another vault,
 * imports from one, and the sample layouts. Everything here writes through the plugin's
 * data, and nothing is replaced: an import adds beside what is there.
 */

import { TFile, TFolder, normalizePath, requestUrl } from "obsidian";
import type AnvilLayoutsPlugin from "../main";
import {
	BUNDLE_FORMAT_WITH_IMAGES,
	BUNDLE_FORMAT_WITH_STYLES,
	BundledFont,
	BundledImage,
	buildBundle,
	familiesNamedBy,
	imageRefsIn,
	parseBundle,
	planImport,
	remapImageRefs,
} from "./bundle";
import { fromBase64, toBase64 } from "./bytes";
import { relinkLayouts } from "./fences";
import { ExchangeKind, ensureFolder, exportAs, isPicture, readExchange, safeFileName, sameBytes } from "./kit";
import { missingColors } from "./palette";
import { importPresets, parseConfig } from "./presets";
import { stripEmbedSyntax } from "./renderer";
import { SampleFile, planSamples, sampleFileUrl, sha256Hex } from "./samples";
import { SampleReport } from "./samples-modal";
import { SavedStyle, importStyles, planStyleImport, remapStyles, stylesUsedBy } from "./saved-styles";
import { LayoutTemplate } from "./types";

/**
 * Every sample file this build was made with, as [path from examples/, SHA-256],
 * written in by esbuild from the source (scripts/sample-files.mjs).
 */
declare const SAMPLE_FILES: Array<[string, string]>;

/** An export of saved styles, for another vault. */
export const SAVED_STYLES_EXCHANGE: ExchangeKind = {
	kind: "anvil-layouts/saved-styles",
	format: 1,
	what: "saved styles",
	plugin: "Anvil-Layouts",
};

/** An export of saved presets, for another vault. */
export const PRESETS_EXCHANGE: ExchangeKind = {
	kind: "anvil-layouts/saved-presets",
	format: 1,
	what: "saved presets",
	plugin: "Anvil-Layouts",
};

/** What importing a file of layouts did, for the message that says so. */
export interface LayoutImport {
	added: string[];
	skipped: string[];
	renamed: string[];
	fontsAdded: string[];
	fontsKept: string[];
	/** Families an older export carried that Anvil-Tools wasn't there to install. */
	fontsSkipped: string[];
	stylesAdded: string[];
	imagesAdded: number;
	colorsAdded: string[];
	/** original id -> the id it was stored under. */
	renames: Map<string, string>;
	/** Sites the arriving layouts load pictures from. */
	remoteHosts: string[];
}

export class LayoutExchange {
	constructor(private plugin: AnvilLayoutsPlugin) {}

	// ------------------------------------------- saved styles and presets --

	/** Saved styles as a file, for another vault: every one, or just one. Returns its path. */
	exportSavedStyles(ids?: string[]): Promise<string> {
		const plugin = this.plugin;
		const styles = plugin.data.savedStyles.filter((s) => !ids || ids.includes(s.id));
		const name = styles.length === 1 ? `${styles[0].name} style` : "Saved styles";
		return exportAs(plugin.app, plugin.exportFolder(), name, SAVED_STYLES_EXCHANGE, { styles });
	}

	/**
	 * Adds the saved styles from an export. One the same as a style here is skipped; one
	 * whose name or id is taken comes in as "Name (imported)", so no style of yours, and
	 * no block using it, changes. The colors they name and this vault lacks come too.
	 */
	async importSavedStyles(body: Record<string, unknown>): Promise<{ added: string[]; skipped: number }> {
		const plugin = this.plugin;
		const plan = importStyles(plugin.data.savedStyles, body.styles);
		if (plan.add.length > 0) {
			await this.addColors(missingColors([], plan.add, plugin.palette.colors()));
			plugin.data.savedStyles.push(...plan.add);
			await plugin.save();
		}
		return { added: plan.add.map((s) => s.name), skipped: plan.skipped };
	}

	/** Saved presets as a file, for another vault. Returns its path. */
	exportPresets(): Promise<string> {
		const plugin = this.plugin;
		return exportAs(plugin.app, plugin.exportFolder(), "Saved presets", PRESETS_EXCHANGE, { presets: plugin.data.presets });
	}

	/**
	 * Adds the presets from a file: an export of saved presets, or a config file from an
	 * earlier version, whose editor preferences are left out. One you have already is
	 * skipped; one whose name its field already uses for another value comes in as
	 * "Name (imported)". Nothing of yours is replaced.
	 */
	async importPresetsFrom(text: string): Promise<{ added: number; renamed: string[]; skipped: number }> {
		const plugin = this.plugin;
		const read = readExchange(text, PRESETS_EXCHANGE);
		let incoming: unknown;
		if ("body" in read) incoming = read.body.presets;
		else {
			try {
				incoming = parseConfig(text).presets;
			} catch {
				throw new Error(read.problem);
			}
		}
		const result = importPresets(plugin.data.presets, incoming);
		plugin.data.presets = result.presets;
		if (result.added > 0) await plugin.save();
		return { added: result.added, renamed: result.renamed, skipped: result.skipped };
	}

	// ---------------------------------------------------------- layouts --

	async exportBundle(id: string): Promise<string> {
		return this.exportLayouts([id], this.plugin.get(id)?.id ?? id);
	}

	/**
	 * The chosen layouts as one file. Nested dependencies come along once, and so do
	 * the saved styles and pictures they use. Fonts don't: they belong to Anvil-Tools,
	 * which exports them as font packages. A layout names its fonts, and shows its
	 * fallback until they're installed.
	 */
	async exportLayouts(ids: string[], primary = ""): Promise<string> {
		const plugin = this.plugin;
		const bundle = buildBundle(ids, (t) => plugin.get(t), primary);
		const styles = stylesUsedBy(Object.values(bundle.templates), plugin.data.savedStyles);
		if (styles.length > 0) {
			bundle.formatVersion = BUNDLE_FORMAT_WITH_STYLES;
			bundle.styles = styles;
		}

		const images: BundledImage[] = [];
		for (const { file, refs } of this.imagesFor(ids)) {
			images.push({ file: file.name, refs, data: toBase64(await plugin.app.vault.readBinary(file)) });
		}
		if (images.length > 0) {
			bundle.formatVersion = BUNDLE_FORMAT_WITH_IMAGES;
			bundle.images = images;
		}
		return JSON.stringify(bundle, null, 2);
	}

	/**
	 * The vault pictures exporting these layouts would carry, each file once with every
	 * reference that names it. A reference to a file that is not there is left out: the
	 * layout shows the same "not found" box in the other vault as it does here.
	 */
	imagesFor(ids: string[]): Array<{ file: TFile; refs: string[] }> {
		const plugin = this.plugin;
		const bundle = buildBundle(ids, (t) => plugin.get(t));
		const templates = Object.values(bundle.templates);
		const byPath = new Map<string, { file: TFile; refs: string[] }>();
		for (const ref of imageRefsIn(templates, stylesUsedBy(templates, plugin.data.savedStyles))) {
			const file = this.vaultImage(ref);
			if (!file) continue;
			const entry = byPath.get(file.path) ?? { file, refs: [] };
			entry.refs.push(ref);
			byPath.set(file.path, entry);
		}
		return Array.from(byPath.values());
	}

	/**
	 * Anvil-Tools' fonts these layouts use, by family name as installed: the other
	 * vault needs them too, and they don't travel in the export.
	 */
	fontsNamedBy(ids: string[]): string[] {
		const plugin = this.plugin;
		const bundle = buildBundle(ids, (t) => plugin.get(t));
		const templates = Object.values(bundle.templates);
		const named = familiesNamedBy(templates, stylesUsedBy(templates, plugin.data.savedStyles));
		return plugin
			.installedFonts()
			.map((f) => f.family)
			.filter((family) => named.has(family.toLowerCase()));
	}

	/**
	 * Saves an export into the vault rather than the clipboard: a layout carrying
	 * pictures is too large to paste comfortably, and a file can be sent as it is.
	 */
	async saveExport(json: string, name: string, extension = ".layout.json"): Promise<string> {
		const safe = safeFileName(name, "Layouts");
		const bytes = new TextEncoder().encode(json);
		return this.writeUnique(
			this.plugin.exportFolder(),
			`${safe}${extension}`,
			bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
		);
	}

	/**
	 * Imports a bundle. Layouts already present unchanged are skipped, so re-importing
	 * a backup is a no-op; ones whose id collides but whose content differs are kept
	 * under a new id, because silently overwriting is what could destroy work.
	 */
	async importBundle(json: string): Promise<LayoutImport> {
		const plugin = this.plugin;
		const bundle = parseBundle(json);
		// Every font and picture is decoded before anything is written, so one that
		// can't be read stops the import before it has changed anything.
		for (const item of [...(bundle.fonts ?? []), ...(bundle.images ?? [])]) {
			try {
				fromBase64(item.data);
			} catch {
				throw new Error("a font or picture in this export is damaged, so nothing was imported.");
			}
		}
		const plan = planImport(plugin.allTemplates(), bundle);
		const { added: fontsAdded, kept: fontsKept, skipped: fontsSkipped } = await this.importFonts(bundle.fonts ?? []);

		// Styles before layouts: a style kept under a new id has to be followed by the
		// layouts that use it.
		const styles = planStyleImport(plugin.data.savedStyles, bundle.styles ?? []);
		remapStyles(plan.add, styles.renamed);

		// Pictures before storing anything else: the layouts and styles arriving have to
		// point at wherever each picture ends up.
		const imagesAdded = await this.importImages(bundle.images ?? [], plan.add, styles.add);
		plugin.data.savedStyles.push(...styles.add);

		// Palette colors the arriving layouts name and this vault lacks, from the
		// colors they were made with.
		const colors = missingColors(plan.add, styles.add, plugin.palette.colors());
		await this.addColors(colors);

		for (const template of plan.add) {
			const index = plugin.data.templates.findIndex((t) => t.id === template.id);
			if (index === -1) plugin.data.templates.push(template);
			else plugin.data.templates[index] = template;
		}

		await plugin.save();
		for (const template of plan.add) plugin.notifyTemplateChanged(template.id);

		return {
			added: plan.add.map((t) => t.id),
			skipped: plan.skipped,
			renamed: Array.from(plan.renamed.values()),
			renames: plan.renamed,
			remoteHosts: remoteHostsIn([...plan.add, ...styles.add]),
			fontsAdded,
			fontsKept,
			fontsSkipped,
			stylesAdded: styles.add.map((s) => s.name),
			imagesAdded,
			colorsAdded: colors.map((c) => c.name),
		};
	}

	// ---------------------------------------------------------- samples --

	/**
	 * Downloads the sample layouts this version was built with and installs them:
	 * pictures into the chosen folder, then the layouts, then the notes that use
	 * them. A file already at a path is kept, and the layouts go through the ordinary
	 * import, so a layout you changed is never overwritten.
	 */
	async installSamples(folder: string): Promise<SampleReport> {
		const { app, manifest } = this.plugin;
		const version = manifest.version;
		if (SAMPLE_FILES.length === 0) throw new Error("this build has no samples to install.");
		// Checked against the fingerprints this very build took, so a file that isn't
		// the one published with this version is refused, and nothing is installed.
		const entries = await Promise.all(
			SAMPLE_FILES.map(async ([path, hash]): Promise<SampleFile> => {
				const response = await requestUrl({ url: sampleFileUrl(version, path), throw: false });
				if (response.status === 404) throw new Error(`no samples are published for version ${version}.`);
				if (response.status >= 400) throw new Error(`GitHub answered with status ${response.status}.`);
				if ((await sha256Hex(response.arrayBuffer)) !== hash) {
					throw new Error("the samples downloaded don't match the ones published with this version, so nothing was installed.");
				}
				return { path, data: new Uint8Array(response.arrayBuffer) };
			})
		);
		const plan = planSamples(entries, folder);

		const report: SampleReport = {
			written: 0,
			kept: [],
			layoutsAdded: [],
			layoutsSkipped: [],
			layoutsRenamed: [],
			stylesAdded: [],
			colorsAdded: [],
		};

		const write = async (entry: { path: string; data: Uint8Array }): Promise<void> => {
			const path = normalizePath(entry.path);
			if (app.vault.getAbstractFileByPath(path)) {
				report.kept.push(path);
				return;
			}
			await ensureFolder(app, path.slice(0, path.lastIndexOf("/")));
			await app.vault.createBinary(path, entry.data.slice().buffer);
			report.written++;
		};

		// Pictures first: a layout carrying a picture that is already at the path it
		// names keeps pointing there rather than copying it to the Images folder.
		for (const file of plan.files) await write(file);
		// A sample layout kept under a new id, because one of yours had its name, is the
		// one the sample notes are pointed at: otherwise they would show yours.
		const renames = new Map<string, string>();
		for (const json of plan.layouts) {
			const result = await this.importBundle(json);
			for (const [from, to] of result.renames) renames.set(from, to);
			report.layoutsAdded.push(...result.added);
			report.layoutsSkipped.push(...result.skipped);
			report.layoutsRenamed.push(...result.renamed);
			report.stylesAdded.push(...result.stylesAdded);
			report.colorsAdded.push(...result.colorsAdded);
		}
		const decoder = new TextDecoder("utf-8");
		const encoder = new TextEncoder();
		for (const note of plan.notes) {
			const data = renames.size ? encoder.encode(relinkLayouts(decoder.decode(note.data), renames)) : note.data;
			await write({ path: note.path, data });
		}
		return report;
	}

	// ----------------------------------------------------------- inside --

	/** Adds colors to the palette. One from a newer version isn't written: what uses them shows their fallbacks. */
	private async addColors(colors: ReturnType<typeof missingColors>): Promise<void> {
		if (colors.length === 0) return;
		try {
			await this.plugin.palette.merge(colors);
		} catch (error) {
			console.error("Anvil-Layouts: adding imported colors to the palette failed", error);
		}
	}

	/**
	 * The vault file a picture reference names, found the way the renderer finds it —
	 * a bare file name works as it would in a wikilink — or null.
	 */
	private vaultImage(ref: string): TFile | null {
		const { app } = this.plugin;
		const value = stripEmbedSyntax(ref);
		if (!value || /^(https?:|data:|app:|file:)/i.test(value)) return null;
		const file = app.metadataCache.getFirstLinkpathDest(value, "") ?? app.vault.getAbstractFileByPath(normalizePath(value));
		// Pictures only: a bare name can also find a note, and an export must never
		// carry a note's text off as though it were a picture.
		return file instanceof TFile && isPicture(file.path) ? file : null;
	}

	/**
	 * Writes a file into a folder under its own name, or, if a different file already
	 * has that name, under "name 2", "name 3"… The same bytes already there are reused
	 * rather than written again.
	 */
	private async writeUnique(folder: string, fileName: string, bytes: ArrayBuffer): Promise<string> {
		const { vault } = this.plugin.app;
		await ensureFolder(this.plugin.app, folder);
		const dot = fileName.lastIndexOf(".");
		const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
		const ext = dot > 0 ? fileName.slice(dot) : "";

		for (let n = 1; ; n++) {
			const path = normalizePath(`${folder}/${n === 1 ? stem : `${stem} ${n}`}${ext}`);
			const existing = vault.getAbstractFileByPath(path);
			if (!existing) {
				await vault.createBinary(path, bytes);
				return path;
			}
			if (existing instanceof TFile && sameBytes(await vault.readBinary(existing), bytes)) {
				return path;
			}
		}
	}

	/**
	 * Stores the pictures an export carried, and points the arriving layouts and
	 * styles at them. Returns how many files were written.
	 *
	 * A reference that already finds the very same picture in this vault is left as
	 * it is — so importing your own backup writes nothing. Otherwise the picture goes
	 * into the Images folder, beside any it already holds: a different picture by the
	 * same name gets a new name rather than replacing it.
	 */
	private async importImages(images: BundledImage[], templates: LayoutTemplate[], styles: SavedStyle[]): Promise<number> {
		const { vault } = this.plugin.app;
		const moved = new Map<string, string>();
		const folder = this.plugin.imageFolder();
		const there = vault.getAbstractFileByPath(folder);
		const before = new Set(there instanceof TFolder ? there.children.map((f) => f.path) : []);
		const written = new Set<string>();

		for (const image of images) {
			const bytes = fromBase64(image.data);
			let stored: string | null = null;
			for (const ref of image.refs) {
				const here = this.vaultImage(ref);
				if (here && sameBytes(await vault.readBinary(here), bytes)) continue;
				if (stored === null) {
					const name = safeFileName(image.file || stripEmbedSyntax(ref).split("/").pop() || "", "picture");
					// The same picture already in the folder is reused rather than copied.
					stored = await this.writeUnique(folder, name, bytes);
					if (!before.has(stored)) written.add(stored);
				}
				moved.set(ref, stored);
			}
		}

		remapImageRefs(templates, styles, moved);
		return written.size;
	}

	/**
	 * Fonts an export made before 2.0 carried: handed to Anvil-Tools' Import fonts tool, which
	 * installs them unless it has them already, and never over a font of its own.
	 * Without it, they're skipped, and the import names them.
	 */
	private async importFonts(fonts: BundledFont[]): Promise<{ added: string[]; kept: string[]; skipped: string[] }> {
		const families = Array.from(new Set(fonts.map((f) => f.family)));
		if (fonts.length === 0) return { added: [], kept: [], skipped: [] };
		const tools = this.plugin.tools.api;
		const result = tools?.installFonts
			? await tools.installFonts(
					fonts.map((font) => ({
						family: font.family,
						weight: font.weight,
						style: font.style === "italic" ? "italic" : "normal",
						embedding: font.embedding,
						fileName: font.file || `${font.family}.woff2`,
						data: fromBase64(font.data),
					}))
				)
			: null;
		if (!result) return { added: [], kept: [], skipped: families };
		return { added: result.added, kept: result.kept, skipped: [] };
	}
}

/**
 * The sites these layouts and styles load pictures from. Every note showing one
 * contacts the site, which learns when it was opened: worth knowing before it lands.
 */
export function remoteHostsIn(items: Array<LayoutTemplate | SavedStyle>): string[] {
	const hosts = new Set<string>();
	for (const match of JSON.stringify(items).matchAll(/https?:\/\/([^/\s"'()\\]+)/gi)) {
		hosts.add(match[1].toLowerCase());
	}
	return Array.from(hosts).sort();
}
