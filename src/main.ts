import {
	FileSystemAdapter,
	parseYaml,
	normalizePath,
	Notice,
	Plugin,
	TFile,
	TFolder,
	type ObsidianProtocolData,
} from "obsidian";
import {
	folderCategory,
	normalizeSettings,
	type MarqueeSettings,
} from "./config.ts";
import { activityText, addBubble, type ActivityEvent } from "./activity.ts";
import { downloadImage, type CoverCandidate } from "./covers.ts";
import {
	applyEdit,
	applyFinish,
	applyNextEpisode,
	applyStatus,
	CATEGORY_INFO,
	clockTime,
	dateKey,
	fieldKey,
	newTitlePath,
	parseEmbed,
	parseCategory,
	parseUri,
	statusLabel,
	toTitle,
	type Category,
	type EditChange,
	type EditEvent,
	type Frontmatter,
	type Status,
	type Title,
	type UriAdd,
} from "./model.ts";
import { AddTitleModal } from "./modals.ts";
import { fillTemplate, type FilledTemplate, type TemplateValues } from "./template.ts";
import { MarqueeSettingTab } from "./settings.ts";
import { COCKPIT_VIEW, CockpitBlock, CockpitView, TitleCardBlock } from "./view.ts";

export const URI_ACTION = "marquee";

export default class Marquee extends Plugin {
	settings: MarqueeSettings = normalizeSettings(undefined);

	/** Every title in the vault by path; rebuilt after a change. */
	private index: Map<string, Title> | null = null;

	async onload(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.registerView(COCKPIT_VIEW, (leaf) => new CockpitView(leaf, this));
		this.registerMarkdownCodeBlockProcessor("marquee", (source, el, ctx) => {
			ctx.addChild(
				parseEmbed(source).card
					? new TitleCardBlock(this, el, ctx.sourcePath)
					: new CockpitBlock(this, el, source),
			);
		});
		this.addRibbonIcon(
			"clapperboard",
			"Open entertainment cockpit",
			() => void this.openCockpit(),
		);
		this.addCommand({
			id: "open-cockpit",
			name: "Open cockpit",
			callback: () => void this.openCockpit(),
		});
		this.addCommand({
			id: "add-title",
			name: "Add title",
			callback: () => this.openAdd(),
		});
		this.registerObsidianProtocolHandler(
			URI_ACTION,
			(params) => void this.handleUri(params),
		);
		this.addSettingTab(new MarqueeSettingTab(this.app, this));
		this.watch();
	}

	onunload(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
		this.listeners.clear();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.changed();
	}

	async onExternalSettingsChange(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.changed();
	}

	/** Opens the cockpit, reusing an open one; `category` switches it there. */
	async openCockpit(category?: Category): Promise<void> {
		const { workspace } = this.app;
		const leaf =
			workspace.getLeavesOfType(COCKPIT_VIEW)[0] ?? workspace.getLeaf("tab");
		await leaf.setViewState({
			type: COCKPIT_VIEW,
			active: true,
			state: category ? { category } : {},
		});
		await workspace.revealLeaf(leaf);
	}

	openAdd(category?: Category): void {
		new AddTitleModal(
			this.app,
			this,
			category ?? this.enabledCategories()[0] ?? "series",
		).open();
	}

	enabledCategories(): Category[] {
		return (Object.keys(CATEGORY_INFO) as Category[]).filter(
			(c) => this.settings.categories[c].enabled,
		);
	}

	// --- Reading ---

	/** All titles, or those of one category. */
	titles(category?: Category): Title[] {
		if (!this.index) this.index = this.buildIndex();
		const all = [...this.index.values()];
		return category ? all.filter((t) => t.category === category) : all;
	}

	private titleOf(file: TFile): Title | null {
		// The template for new notes is never a title itself.
		if (this.settings.template && file.path === normalizePath(/\.md$/i.test(this.settings.template) ? this.settings.template : `${this.settings.template}.md`)) return null;
		// A note in a category's extra folder counts even without any properties.
		const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? (folderCategory(file.path, this.settings) ? {} : null);
		if (!fm) return null;
		const title = toTitle(
			file.path,
			{ ...fm },
			folderCategory(file.path, this.settings),
		);
		return title && this.settings.categories[title.category].enabled
			? title
			: null;
	}

	private buildIndex(): Map<string, Title> {
		const index = new Map<string, Title>();
		for (const file of this.app.vault.getMarkdownFiles()) {
			const title = this.titleOf(file);
			if (title) index.set(file.path, title);
		}
		return index;
	}

	/** The image for a title's `cover`: a link, a path relative to the note or the vault, or a web address. */
	coverSrc(title: Title): string | null {
		const raw = title.cover;
		if (!raw) return null;
		if (/^https?:\/\//i.test(raw)) return raw;
		const link = raw
			.replace(/^!?\[\[/, "")
			.replace(/\]\]$/, "")
			.split("|")[0]
			.trim();
		const byLink = this.app.metadataCache.getFirstLinkpathDest(
			link,
			title.path,
		);
		if (byLink) return this.app.vault.getResourcePath(byLink);
		const parent = title.path.includes("/")
			? title.path.slice(0, title.path.lastIndexOf("/"))
			: "";
		for (const candidate of [joinPath(parent, link), link]) {
			const file = this.app.vault.getAbstractFileByPath(
				normalizePath(candidate),
			);
			if (file instanceof TFile) return this.app.vault.getResourcePath(file);
		}
		return null;
	}

	// --- Changes ---

	private listeners = new Set<() => void>();
	private timer: number | null = null;

	/** Calls `listener` (debounced) when a title changes; returns an unsubscribe. */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Forgets the index and redraws every open cockpit once, after a burst of changes. */
	private changed(): void {
		this.index = null;
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			this.timer = null;
			for (const listener of this.listeners) listener();
		}, 120);
	}

	private watch(): void {
		const known = (path: string) => this.index === null || this.index.has(path);
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				if (known(file.path) || this.titleOf(file)) this.changed();
			}),
		);
		this.registerEvent(
			this.app.vault.on("delete", (file) => {
				if (known(file.path)) this.changed();
			}),
		);
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (known(oldPath) || (file instanceof TFile && this.titleOf(file)))
					this.changed();
			}),
		);
		// The cache is complete only after startup; draw again then.
		this.app.workspace.onLayoutReady(() => this.changed());
		this.registerEvent(
			this.app.metadataCache.on("resolved", () => {
				if (this.index === null) this.changed();
			}),
		);
	}

	// --- Writing ---

	/** Writes run one after the other, so quick taps never lose one another. */
	private writes: Promise<unknown> = Promise.resolve();

	private queue<T>(work: () => Promise<T>): Promise<T> {
		const run = this.writes.then(work);
		this.writes = run.catch(() => undefined);
		return run;
	}

	/** The title at `path` as it is now, from the index. */
	titleAt(path: string): Title | null {
		if (!this.index) this.index = this.buildIndex();
		return this.index.get(path) ?? null;
	}

	/**
	 * Changes the note's properties, then (when activity is on) adds a bubble.
	 * `activity` sees the properties after the change; null writes no bubble.
	 */
	private update(
		path: string,
		change: (fm: Frontmatter) => void,
		activity?: (fm: Frontmatter) => { event: ActivityEvent; date: string } | { event: ActivityEvent; date: string }[] | null,
	): Promise<void> {
		return this.queue(async () => {
			const file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile))
				throw new Error(`${path} no longer exists.`);
			let logged: { event: ActivityEvent; date: string }[] = [];
			await this.app.fileManager.processFrontMatter(file, (fm: Frontmatter) => {
				change(fm);
				const result = activity ? activity(fm) : null;
				logged = result === null ? [] : Array.isArray(result) ? result : [result];
			});
			try {
				for (const entry of logged) await this.addActivity(file, entry);
			} catch (error) {
				// The change itself is saved; only its bubble is missing.
				console.error("Marquee: could not add a bubble", error);
				new Notice("Marquee: saved, but could not add the activity bubble.");
			}
		});
	}

	/** Adds a bubble for what happened, at its own date; now when it is today, else an unknown time. */
	private async addActivity(
		file: TFile,
		{ event, date }: { event: ActivityEvent; date: string },
		known: Category | null = null,
	): Promise<void> {
		const settings = this.settings.activity;
		if (!settings.enabled) return;
		const media =
			known ??
			parseCategory(this.app.metadataCache.getFileCache(file)?.frontmatter?.media) ??
			this.titleAt(file.path)?.category ??
			folderCategory(file.path, this.settings);
		if (!media) return;
		const now = new Date();
		await this.app.vault.process(file, (text) =>
			addBubble(
				text,
				{
					date,
					time: date === dateKey(now) ? clockTime(now) : null,
					author: settings.author,
					text: activityText(event, media, settings.language),
					source: "Marquee",
				},
				settings,
			),
		);
	}

	private async report(work: Promise<unknown>, done: string | (() => string)): Promise<void> {
		try {
			await work;
			new Notice(typeof done === "string" ? done : done());
		} catch (error) {
			console.error("Marquee:", error);
			new Notice(
				`Marquee: ${error instanceof Error ? error.message : "could not save."} Nothing else was changed.`,
			);
		}
	}

	/** A new status on `date` (today by default); its bubble carries the reason. */
	setStatus(title: Title, status: Status, reason = "", date = dateKey(new Date())): Promise<void> {
		return this.report(
			this.update(
				title.path,
				(fm) => applyStatus(fm, status, date),
				() => (status === title.status ? null : { event: { kind: "status", status, reason }, date }),
			),
			`${title.title}: ${statusLabel(status, title.category).toLowerCase()}`,
		);
	}

	/** Status, stars, date and a comment in one go, with a bubble for each change. */
	edit(title: Title, change: EditChange): Promise<void> {
		let events: EditEvent[] = [];
		return this.report(
			this.update(
				title.path,
				(fm) => {
					events = applyEdit(fm, title, change);
				},
				() => events.map((event) => ({ event, date: change.date })),
			),
			() => (events.length ? `${title.title}: saved` : `${title.title}: nothing changed`),
		);
	}

	/** A comment as a bubble on `date`; nothing else in the note changes. */
	addComment(title: Title, text: string, date: string): Promise<void> {
		if (!this.settings.activity.enabled) {
			new Notice("Marquee: turn on activity bubbles in the settings to add comments.");
			return Promise.resolve();
		}
		return this.report(
			this.queue(async () => {
				const file = this.app.vault.getAbstractFileByPath(title.path);
				if (!(file instanceof TFile)) throw new Error(`${title.path} no longer exists.`);
				await this.addActivity(file, { event: { kind: "comment", text }, date }, title.category);
			}),
			`${title.title}: comment saved`,
		);
	}

	finish(title: Title, date: string, stars: number | null, review = ""): Promise<void> {
		const again = title.finishedLog.length > 0;
		return this.report(
			this.update(
				title.path,
				(fm) => applyFinish(fm, date, stars, review),
				() => ({ event: { kind: "finished", again, rating: stars, review }, date }),
			),
			`${title.title}: finished`,
		);
	}

	nextEpisode(title: Title): Promise<void> {
		let episode = 0;
		return this.report(
			this.update(
				title.path,
				(fm) => {
					episode = applyNextEpisode(fm, dateKey(new Date()));
				},
				(fm) => {
					const season = Number(fm.season);
					return {
						event: { kind: "episode", season: Number.isInteger(season) && season > 0 ? season : null, episode },
						date: dateKey(new Date()),
					};
				},
			),
			() => `${title.title}: episode ${episode}`,
		);
	}

	/** Creates the note for a new title and returns it; an existing note is returned untouched. */
	addTitle(add: UriAdd): Promise<{ file: TFile; created: boolean }> {
		return this.queue(async () => {
			const today = dateKey(new Date());
			const existing = this.titles(add.category).find(
				(t) => t.title.toLowerCase() === add.title.toLowerCase(),
			);
			if (existing) {
				const file = this.app.vault.getAbstractFileByPath(existing.path);
				if (file instanceof TFile) return { file, created: false };
			}
			const folder = this.settings.categories[add.category].folder;
			const path = normalizePath(
				newTitlePath(folder, add.title, today, this.settings.layout),
			);
			const there = this.app.vault.getAbstractFileByPath(path);
			if (there instanceof TFile) return { file: there, created: false };
			const folderOfNote = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
			// The category folder: one level above the package folder, or the note's own folder.
			const parent =
				this.settings.layout === "package"
					? folderOfNote.includes("/")
						? folderOfNote.slice(0, folderOfNote.lastIndexOf("/"))
						: ""
					: folderOfNote;
			// Fill the template first: an invalid one stops before any folder or note is made.
			const template = await this.readTemplate();
			const filled =
				template === null
					? { properties: {}, body: "" }
					: this.fillChecked(template, {
							date: today,
							time: clockTime(new Date()),
							title: add.title,
							media: add.category,
							category: CATEGORY_INFO[add.category].label,
							creator: add.creator,
							folder: folderOfNote,
							folderUrl: this.folderUrl(folderOfNote),
							parent,
							parentName: parent.split("/").pop() ?? "",
						});
			await this.ensureFolder(folderOfNote);
			const file = await this.app.vault.create(path, filled.body);
			try {
				await this.app.fileManager.processFrontMatter(file, (fm: Frontmatter) => {
					for (const [key, value] of Object.entries(filled.properties)) fm[key] = value;
					for (const [key, value] of Object.entries(this.settings.extraProperties)) if (!(key in fm)) fm[key] = value;
					fm.media = add.category;
					fm.title = add.title;
					if (add.creator) fm.creator = add.creator;
					fm.status = add.status;
					fm.added = today;
					if (add.status === "active") fm.started = today;
					fm.rating = null;
					fm.cover = null;
				});
			} catch (error) {
				// No half-made title: remove the note again.
				await this.app.fileManager.trashFile(file).catch(() => undefined);
				throw error;
			}
			try {
				await this.addActivity(file, { event: { kind: "added", status: add.status }, date: today }, add.category);
			} catch (error) {
				// The note is fine without its first bubble.
				console.error("Marquee: could not add the first bubble", error);
			}
			return { file, created: true };
		});
	}

	/** Saves a chosen cover next to the note (per the attachment settings) and links it. */
	saveCover(title: Title, candidate: CoverCandidate): Promise<void> {
		// Download first, outside the write queue, so a slow server never holds up other writes.
		const download = downloadImage([candidate.url, ...(candidate.fallbacks ?? [])]);
		return this.report(
			download.then(({ data, extension }) => this.queue(async () => {
				const note = this.app.vault.getAbstractFileByPath(title.path);
				if (!(note instanceof TFile))
					throw new Error(`${title.path} no longer exists.`);
				const path = await this.app.fileManager.getAvailablePathForAttachment(
					`${note.basename}-cover.${extension}`,
					note.path,
				);
				await this.ensureFolder(
					path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "",
				);
				const image = await this.app.vault.createBinary(path, data);
				const link = this.app.metadataCache.fileToLinktext(
					image,
					note.path,
					false,
				);
				await this.app.fileManager.processFrontMatter(
					note,
					(fm: Frontmatter) => {
						fm[fieldKey(fm, "cover")] = `[[${link}]]`;
					},
				);
			})),
			`${title.title}: cover saved`,
		);
	}

	/** The template's text, or null when none is set or it is missing (with a notice). */
	private async readTemplate(): Promise<string | null> {
		const path = this.settings.template;
		if (!path) return null;
		const file = this.app.vault.getAbstractFileByPath(normalizePath(/\.md$/i.test(path) ? path : `${path}.md`));
		if (file instanceof TFile) return this.app.vault.cachedRead(file);
		new Notice(`Marquee: template "${path}" not found; created a plain note.`);
		return null;
	}

	/** The filled template; throws before anything is written when its properties are not valid YAML. */
	private fillChecked(template: string, values: TemplateValues): FilledTemplate {
		try {
			return fillTemplate(template, values, parseYaml);
		} catch (error) {
			throw new Error(`the template's properties are not valid YAML (${String(error)}).`);
		}
	}

	/** A file:// address of a vault folder on desktop, for "open in Finder" links; empty on mobile. */
	private folderUrl(folder: string): string {
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return "";
		const full = `${adapter.getBasePath()}/${folder}`.replace(/\/+$/, "");
		return `file://${encodeURI(full.startsWith("/") ? full : `/${full}`)}`;
	}

	private async ensureFolder(folder: string): Promise<void> {
		if (!folder || folder === "/") return;
		let path = "";
		for (const part of folder.split("/")) {
			path = path ? `${path}/${part}` : part;
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFolder) continue;
			if (existing) throw new Error(`${path} is a file, not a folder.`);
			try {
				await this.app.vault.createFolder(path);
			} catch (error) {
				// Created meanwhile (sync, another device) is fine; anything else is not.
				if (!(this.app.vault.getAbstractFileByPath(path) instanceof TFolder))
					throw error;
			}
		}
	}

	private async handleUri(params: ObsidianProtocolData): Promise<void> {
		const result = parseUri(params);
		if (result.kind === "error") {
			new Notice(`Marquee: ${result.message}`);
			return;
		}
		if (result.kind === "open") {
			await this.openCockpit(result.category ?? undefined);
			return;
		}
		try {
			const { created } = await this.addTitle(result.add);
			new Notice(
				created
					? `Added ${result.add.title}`
					: `${result.add.title} is already in Marquee`,
			);
		} catch (error) {
			console.error("Marquee: could not add", error);
			new Notice(
				`Marquee: could not add ${result.add.title}. Nothing was changed.`,
			);
		}
	}
}

/** `a/b` + `../c` → `a/c`. */
function joinPath(base: string, relative: string): string {
	const parts = base ? base.split("/") : [];
	for (const part of relative.split("/")) {
		if (part === "..") parts.pop();
		else if (part && part !== ".") parts.push(part);
	}
	return parts.join("/");
}
