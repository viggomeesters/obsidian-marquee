// Settings and their repair, free of Obsidian.
import {
	CATEGORIES,
	CATEGORY_INFO,
	VIEWS,
	type Category,
	type Layout,
	type ViewKind,
} from "./model.ts";

export interface CategorySettings {
	enabled: boolean;
	/** Where new titles of this category are created. */
	folder: string;
	/** Notes in these folders count as this category even without a `media` property. */
	extraFolders: string[];
}

export interface MarqueeSettings {
	categories: Record<Category, CategorySettings>;
	layout: Layout;
	/** Added as text to every new title note, for vault rules (type: note). */
	extraProperties: Record<string, string>;
	/** Look up covers online, only when asked with Find cover. Off by default. */
	coverLookup: boolean;
	/** A note copied into every new title, with {{placeholders}} filled in; empty for none. */
	template: string;
	defaultView: ViewKind;
}

function defaultCategories(): Record<Category, CategorySettings> {
	const result = {} as Record<Category, CategorySettings>;
	for (const c of CATEGORIES)
		result[c] = {
			enabled: true,
			folder: CATEGORY_INFO[c].defaultFolder,
			extraFolders: [],
		};
	return result;
}

export const DEFAULT_SETTINGS: MarqueeSettings = {
	categories: defaultCategories(),
	layout: "flat",
	extraProperties: {},
	coverLookup: false,
	template: "",
	defaultView: "timeline",
};

/** A vault folder path without leading or trailing slashes; "" for the vault root. */
export function cleanFolder(value: string): string {
	return value
		.trim()
		.replace(/\\/g, "/")
		.replace(/\/{2,}/g, "/")
		.replace(/^\/+|\/+$/g, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Saved data as valid settings: anything missing or broken gets its default. */
export function normalizeSettings(data: unknown): MarqueeSettings {
	const raw = isRecord(data) ? data : {};
	const categories = defaultCategories();
	const savedCategories = isRecord(raw.categories) ? raw.categories : {};
	for (const c of CATEGORIES) {
		const saved = savedCategories[c];
		if (!isRecord(saved)) continue;
		if (typeof saved.enabled === "boolean")
			categories[c].enabled = saved.enabled;
		if (typeof saved.folder === "string")
			categories[c].folder = cleanFolder(saved.folder);
		if (Array.isArray(saved.extraFolders))
			categories[c].extraFolders = saved.extraFolders
				.filter((f): f is string => typeof f === "string")
				.map(cleanFolder)
				.filter(Boolean);
	}
	return {
		categories,
		layout: raw.layout === "package" ? "package" : "flat",
		extraProperties: isRecord(raw.extraProperties)
			? Object.fromEntries(
					Object.entries(raw.extraProperties).filter(
						(e): e is [string, string] =>
							typeof e[1] === "string" && /^[\w-]+$/.test(e[0]),
					),
				)
			: {},
		coverLookup: raw.coverLookup === true,
		template: typeof raw.template === "string" ? cleanFolder(raw.template) : "",
		defaultView: VIEWS.find((v) => v === raw.defaultView) ?? "timeline",
	};
}

/** `key: value` lines; keys of letters, digits, - and _. Other lines are ignored. */
export function parseProperties(text: string): Record<string, string> {
	const result: Record<string, string> = {};
	for (const line of text.split("\n")) {
		const match = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(line);
		if (match && match[2] !== "") result[match[1]] = match[2];
	}
	return result;
}

/** The category whose extra folder holds `path` (the deepest match wins), or null. */
export function folderCategory(
	path: string,
	settings: MarqueeSettings,
): Category | null {
	let best: Category | null = null;
	let depth = -1;
	for (const c of CATEGORIES) {
		if (!settings.categories[c].enabled) continue;
		for (const folder of settings.categories[c].extraFolders) {
			if (path.startsWith(`${folder}/`) && folder.length > depth) {
				best = c;
				depth = folder.length;
			}
		}
	}
	return best;
}
