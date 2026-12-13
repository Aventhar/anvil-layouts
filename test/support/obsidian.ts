// A stand-in for the "obsidian" module, which only exists inside the app. Modules
// under test import these names, and some extend the classes at load time, so each
// has to exist; none of them is called by the code the tests reach.
export class App {}
export class TFile {}
export class Component {}
export class Events {}
export class MarkdownRenderChild extends Component {
	constructor(public containerEl?: unknown) {
		super();
	}
}
export class MarkdownRenderer {}
export class Modal {}
export class Notice {}
export class Setting {}
export const Platform = { isMobile: false, isDesktopApp: true };
export const normalizePath = (path: string): string => path;
