// Marquee's domain rules, free of Obsidian so they can be tested with node:test.
// A title is one Markdown note; its properties are the truth.

export const CATEGORIES = [
	"series",
	"film",
	"anime",
	"video",
	"game",
	"book",
] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * In the order a title goes through them: a tip in the backlog, chosen to
 * watch, started, waiting or paused, completed or dropped.
 */
export const STATUSES = [
	"backlog",
	"want",
	"active",
	"waiting",
	"paused",
	"done",
	"dropped",
] as const;
export type Status = (typeof STATUSES)[number];

export const VIEWS = ["timeline", "shelf", "table"] as const;
export type ViewKind = (typeof VIEWS)[number];

interface CategoryInfo {
	label: string;
	icon: string;
	/** The verb in status labels: watch, play, read. */
	verb: "watch" | "play" | "read";
	/** Has seasons and episodes. */
	episodic: boolean;
	defaultFolder: string;
}

export const CATEGORY_INFO: Record<Category, CategoryInfo> = {
	series: {
		label: "Series",
		icon: "tv",
		verb: "watch",
		episodic: true,
		defaultFolder: "Marquee/Series",
	},
	film: {
		label: "Films",
		icon: "clapperboard",
		verb: "watch",
		episodic: false,
		defaultFolder: "Marquee/Films",
	},
	anime: {
		label: "Anime",
		icon: "sparkles",
		verb: "watch",
		episodic: true,
		defaultFolder: "Marquee/Anime",
	},
	video: {
		label: "Videos",
		icon: "monitor-play",
		verb: "watch",
		episodic: false,
		defaultFolder: "Marquee/Videos",
	},
	game: {
		label: "Games",
		icon: "gamepad-2",
		verb: "play",
		episodic: false,
		defaultFolder: "Marquee/Games",
	},
	book: {
		label: "Books",
		icon: "book-open",
		verb: "read",
		episodic: false,
		defaultFolder: "Marquee/Books",
	},
};

const ACTIVE_VERB = {
	watch: "Watching",
	play: "Playing",
	read: "Reading",
} as const;
const WANT_VERB = {
	watch: "To watch",
	play: "To play",
	read: "To read",
} as const;
/** What "waiting" waits for, per category. */
const NEXT_PART = {
	watch: "new episodes or the next season",
	play: "an update or the next part",
	read: "the next book",
} as const;

/** The short status name for this category: "To watch", "Reading", "Completed". */
export function statusLabel(status: Status, category: Category): string {
	const verb = CATEGORY_INFO[category].verb;
	switch (status) {
		case "active":
			return ACTIVE_VERB[verb];
		case "backlog":
			return "Backlog";
		case "want":
			return WANT_VERB[verb];
		case "done":
			return "Completed";
		case "waiting":
			return "Waiting";
		case "paused":
			return "Paused";
		case "dropped":
			return "Dropped";
	}
}

/** The past tense for a finish date on the title card: "Watched", "Read", "Played". */
export function finishedWord(category: Category): string {
	return { watch: "Watched", play: "Played", read: "Read" }[CATEGORY_INFO[category].verb];
}

/** One line on what a status means, for tooltips and the status dialog. */
export function statusHint(status: Status, category: Category): string {
	const verb = CATEGORY_INFO[category].verb;
	switch (status) {
		case "backlog":
			return "A tip or idea from friends, the internet or a list; not chosen yet.";
		case "want":
			return `Picked to ${verb} next; shown in Up next when nothing is in progress.`;
		case "active":
			return `You are ${ACTIVE_VERB[verb].toLowerCase()} it now.`;
		case "waiting":
			return `You want to go on, but ${NEXT_PART[verb]} is not out yet.`;
		case "paused":
			return "You are taking a break yourself; you can pick it up any time.";
		case "done":
			return "Finished.";
		case "dropped":
			return "You stopped and do not plan to go on.";
	}
}

/** Words found in existing notes and other apps, mapped to Marquee's five statuses. */
const STATUS_WORDS: Record<string, Status> = {
	active: "active",
	watching: "active",
	reading: "active",
	playing: "active",
	"in-progress": "active",
	"in progress": "active",
	started: "active",
	current: "active",
	bezig: "active",
	want: "want",
	"to-read": "want",
	"to read": "want",
	"to-watch": "want",
	"to watch": "want",
	"want-to-read": "want",
	"want to read": "want",
	"want-to-watch": "want",
	"want to watch": "want",
	"to play": "want",
	"to-play": "want",
	"want to play": "want",
	"want-to-play": "want",
	planned: "want",
	plan: "want",
	todo: "want",
	"up next": "want",
	"up-next": "want",
	backlog: "backlog",
	wishlist: "backlog",
	later: "backlog",
	inbox: "backlog",
	suggested: "backlog",
	tip: "backlog",
	waiting: "waiting",
	"waiting-for-more": "waiting",
	hiatus: "waiting",
	"on-hiatus": "waiting",
	"wacht op vervolg": "waiting",
	"wachten op vervolg": "waiting",
	"wacht op nieuwe afleveringen": "waiting",
	paused: "paused",
	"on-hold": "paused",
	"on hold": "paused",
	onhold: "paused",
	done: "done",
	read: "done",
	watched: "done",
	played: "done",
	finished: "done",
	completed: "done",
	complete: "done",
	gezien: "done",
	gelezen: "done",
	dropped: "dropped",
	abandoned: "dropped",
	stopped: "dropped",
	gestopt: "dropped",
};

export type Frontmatter = Record<string, unknown>;

/** Property names read for each field, first match wins. Marquee writes the first name. */
export const FIELD_ALIASES = {
	title: ["title", "name"],
	creator: ["creator", "author", "director", "studio", "developer", "channel"],
	status: ["status", "reading_status", "watch_status"],
	started: ["started", "started_date", "start_date"],
	finished: ["finished", "finished_date", "completed", "end_date"],
	rating: ["rating"],
	cover: ["cover", "image", "poster"],
	year: ["year", "publication_year", "release_year"],
	review: ["review"],
} as const;

export interface Title {
	path: string;
	category: Category;
	title: string;
	creator: string;
	year: number | null;
	status: Status;
	started: string | null;
	finished: string | null;
	/** Every finish, oldest first; at least `finished` when that is set. */
	finishedLog: string[];
	rating: number | null;
	cover: string | null;
	season: number | null;
	episode: number | null;
	progress: string;
	platform: string;
	url: string;
	/** A word or short verdict: "S-tier", "aanrader". */
	verdict: string;
	/** The person's own words about it. */
	review: string;
	/** The day it was put on the list. */
	added: string | null;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** YYYY-MM-DD from a date property (YAML may hand over a Date or a timestamp string); null otherwise. */
export function toDateKey(value: unknown): string | null {
	if (value instanceof Date && !Number.isNaN(value.getTime()))
		return dateKey(value);
	if (typeof value !== "string") return null;
	const match = DATE.exec(value.trim());
	if (!match) return null;
	const [, y, m, d] = match;
	const month = Number(m);
	const day = Number(d);
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	return `${y}-${m}-${d}`;
}

/** HH:MM */
export function clockTime(date: Date): string {
	return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function dateKey(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

type Field = keyof typeof FIELD_ALIASES;

function empty(value: unknown): boolean {
	return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

/** Whether a value is something this field can use: a status Marquee understands, a real date, a rating. */
function usable(field: Field, value: unknown): boolean {
	if (empty(value)) return false;
	switch (field) {
		case "status":
			return parseStatus(value) !== null;
		case "started":
		case "finished":
			return toDateKey(value) !== null;
		case "rating":
			return rating(value) !== null;
		case "year":
			return wholeNumber(value) !== null;
		default:
			return text(value) !== "";
	}
}

/** The value of the first alias that holds something usable for this field. */
function first(fm: Frontmatter, field: Field): unknown {
	const name = FIELD_ALIASES[field].find((n) => usable(field, fm[n]));
	return name === undefined ? undefined : fm[name];
}

function text(value: unknown): string {
	if (typeof value === "string") return value.trim();
	if (typeof value === "number") return String(value);
	if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ");
	return "";
}

function wholeNumber(value: unknown): number | null {
	const n =
		typeof value === "number"
			? value
			: typeof value === "string" && value.trim() !== ""
				? Number(value)
				: NaN;
	return Number.isFinite(n) ? Math.trunc(n) : null;
}

export function parseStatus(value: unknown): Status | null {
	const word = text(value).toLowerCase();
	return STATUS_WORDS[word] ?? null;
}

export function parseCategory(value: unknown): Category | null {
	const word = text(value).toLowerCase();
	const aliases: Record<string, Category> = {
		series: "series",
		serie: "series",
		show: "series",
		tv: "series",
		"tv-show": "series",
		film: "film",
		movie: "film",
		films: "film",
		movies: "film",
		anime: "anime",
		video: "video",
		videos: "video",
		youtube: "video",
		game: "game",
		games: "game",
		book: "book",
		books: "book",
		boek: "book",
		audiobook: "book",
	};
	return aliases[word] ?? null;
}

function rating(value: unknown): number | null {
	const n =
		typeof value === "number"
			? value
			: typeof value === "string"
				? Number(value)
				: NaN;
	if (!Number.isFinite(n) || n <= 0) return null;
	return Math.min(5, Math.round(n * 2) / 2);
}

/** The name of a note without folders and `.md`. */
export function basename(path: string): string {
	return (path.split("/").pop() ?? path).replace(/\.md$/i, "");
}

/** Strips a leading YYYYMMDD- so a package name reads as a title. */
function nameAsTitle(path: string): string {
	return basename(path)
		.replace(/^\d{8}-/, "")
		.replace(/-/g, " ");
}

// --- Bubble Vault records ---

/** A title is a Bubble Vault event whose `category` is `title-<media>`: title-film, title-series, … */
export const RECORD_CATEGORY_PREFIX = "title-";

/** The event `category` of a title of this kind. */
export function recordCategory(category: Category): string {
	return `${RECORD_CATEGORY_PREFIX}${category}`;
}

/** The kind named by an event `category` (`title-film` → film), or null for any other value. */
export function categoryOfRecord(value: unknown): Category | null {
	const word = text(value).toLowerCase();
	if (!word.startsWith(RECORD_CATEGORY_PREFIX)) return null;
	return CATEGORIES.find((c) => c === word.slice(RECORD_CATEGORY_PREFIX.length)) ?? null;
}

/**
 * The kind of a note: its event `category` first, else the `media` property
 * of notes made before Marquee wrote a category; null for other notes.
 */
export function noteCategory(fm: Frontmatter): Category | null {
	return categoryOfRecord(fm.category) ?? parseCategory(fm.media);
}

export const EVENT_CSSCLASSES = [
	"vault-navigation",
	"vault-dashboard",
	"vault-event",
	"vault-event-v1-1",
	"vault-event-compact",
];

/** The event properties a new title starts with, in order; the template may add to or change all but `type` and `category`. */
export function eventProperties(
	category: Category,
	today: string,
	source: string,
): Record<string, unknown> {
	return {
		type: "event",
		category: recordCategory(category),
		created: today,
		event_date: today,
		source,
		activity_contract: "provenance-v1",
		cssclasses: [...EVENT_CSSCLASSES],
	};
}

/**
 * The body of a new title: `# title` first, then the template's text, or
 * without a template the navigation and owner blocks Bubble Vault asks of an
 * event. `finder` is the folder as a file:// URL, "" where there is none (mobile).
 */
export function titleBody(
	title: string,
	template: string,
	parent: string,
	finder: string,
): string {
	const heading = `# ${title.trim()}`;
	const given = template.replace(/^\s+/, "");
	if (given.split(/\r?\n/, 1)[0].trim() === heading) return template;
	if (given.trim()) return `${heading}\n\n${given}`;
	const lines = [heading, ""];
	if (parent) {
		const owner = parent.split("/").pop() ?? parent;
		lines.push("> [!navigation|shortcuts]", `> - [[${parent}/${owner}|Back]]`);
		if (finder) lines.push(`> - [Finder](${finder})`);
		lines.push("", "> [!event-owner]", `> **[[${owner}]]**`, ">", "> ![[vault-event-status.base#Wiki status]]", "");
	}
	return lines.join("\n");
}

/**
 * A title from a note's properties; `fallback` is the category when the note
 * has no `media` property but lives in a folder set for a category.
 */
export function toTitle(
	path: string,
	fm: Frontmatter,
	fallback: Category | null = null,
): Title | null {
	const category = noteCategory(fm) ?? fallback;
	if (!category) return null;
	const finished = toDateKey(first(fm, "finished"));
	const log = Array.isArray(fm.finished_log)
		? fm.finished_log.map(toDateKey).filter((d): d is string => d !== null)
		: [];
	if (finished && !log.includes(finished)) log.push(finished);
	log.sort();
	const statusValue = first(fm, "status");
	const status = parseStatus(statusValue) ?? (finished ? "done" : "backlog");
	const year = wholeNumber(first(fm, "year"));
	return {
		path,
		category,
		title: text(first(fm, "title")) || nameAsTitle(path),
		creator: text(first(fm, "creator")),
		year: year && year > 0 ? year : null,
		status,
		started: toDateKey(first(fm, "started")),
		finished: log.length ? log[log.length - 1] : null,
		finishedLog: log,
		rating: rating(first(fm, "rating")),
		cover: text(first(fm, "cover")) || null,
		season: wholeNumber(fm.season),
		episode: wholeNumber(fm.episode),
		progress: text(fm.progress),
		platform: text(fm.platform),
		url: text(fm.url),
		verdict: text(fm.verdict),
		review: text(first(fm, "review")),
		added: toDateKey(fm.added),
	};
}

// --- Writing ---

/** The property that holds a field in this note: an existing alias, else Marquee's own name. */
export function fieldKey(fm: Frontmatter, field: Field): string {
	const names = FIELD_ALIASES[field];
	// Where Marquee read the value; else an empty placeholder the note already has;
	// never a property that holds something else (status: evergreen).
	return names.find((n) => usable(field, fm[n])) ?? names.find((n) => n in fm && empty(fm[n])) ?? names.find((n) => !(n in fm)) ?? names[0];
}

/** Writes a status in the note's own vocabulary where it has one (reading_status: read). */
export function statusValue(fm: Frontmatter, status: Status): string {
	const key = fieldKey(fm, "status");
	const current = text(fm[key]).toLowerCase();
	if (
		key === "reading_status" ||
		["read", "reading", "to-read"].includes(current)
	) {
		return {
			backlog: "backlog",
			active: "reading",
			want: "to-read",
			waiting: "waiting",
			paused: "paused",
			done: "read",
			dropped: "dropped",
		}[status];
	}
	return status;
}

/** Sets the status; starting something sets `started` to `today` when it has none. */
export function applyStatus(
	fm: Frontmatter,
	status: Status,
	today: string,
): void {
	fm[fieldKey(fm, "status")] = statusValue(fm, status);
	if (status === "active") {
		const key = fieldKey(fm, "started");
		if (!toDateKey(fm[key])) fm[key] = today;
	}
}

/** Marks it done on `date`. A second finish (a rewatch) is kept in `finished_log`. */
export function applyFinish(
	fm: Frontmatter,
	date: string,
	stars: number | null,
	review = "",
): void {
	const key = fieldKey(fm, "finished");
	const previous = toDateKey(fm[key]);
	const log = Array.isArray(fm.finished_log)
		? fm.finished_log.map(toDateKey).filter((d): d is string => d !== null)
		: [];
	if (previous && previous !== date && !log.includes(previous))
		log.push(previous);
	if (log.length || (previous && previous !== date)) {
		if (!log.includes(date)) log.push(date);
		log.sort();
		fm.finished_log = log;
	}
	fm[key] = date;
	fm[fieldKey(fm, "status")] = statusValue(fm, "done");
	if (stars !== null) fm[fieldKey(fm, "rating")] = stars;
	if (review.trim()) fm[fieldKey(fm, "review")] = review.trim();
}

/** Moves the latest finish from `from` to `to`, also in `finished_log`: a corrected date, not a rewatch. */
export function correctFinish(fm: Frontmatter, from: string | null, to: string): void {
	const key = fieldKey(fm, "finished");
	if (!Array.isArray(fm.finished_log)) {
		fm[key] = to;
		return;
	}
	const log = fm.finished_log.map(toDateKey).filter((d): d is string => d !== null);
	const at = from ? log.lastIndexOf(from) : -1;
	if (at >= 0) log[at] = to;
	else if (!log.includes(to)) log.push(to);
	const sorted = [...new Set(log)].sort();
	fm.finished_log = sorted;
	// `finished` stays the latest finish.
	fm[key] = sorted[sorted.length - 1];
}

/** What the edit dialog asks to change; `date` is the day it happened. */
export interface EditChange {
	status: Status;
	date: string;
	rating: number | null;
	text: string;
	/** On a completed title: finished once more (a rewatch), not a corrected date. */
	again: boolean;
	/** The date was set by the person, not filled in; only then is a completion date corrected. */
	dateSet: boolean;
}

/** One thing that happened, for the activity bubble. */
export type EditEvent =
	| { kind: "status"; status: Status; reason: string }
	| { kind: "finished"; again: boolean; rating: number | null; review: string }
	| { kind: "corrected"; to: string }
	| { kind: "rating"; rating: number | null }
	| { kind: "comment"; text: string };

/**
 * Applies an edit to the properties and returns what happened, in order. The
 * text is the review of a finish, the reason for a new status, or else a comment.
 */
export function applyEdit(fm: Frontmatter, before: Title, change: EditChange): EditEvent[] {
	const events: EditEvent[] = [];
	const text = change.text.trim();
	let textUsed = false;
	let ratingUsed = false;
	if (change.status === "done") {
		if (before.status !== "done" || change.again) {
			applyFinish(fm, change.date, change.rating, text);
			events.push({
				kind: "finished",
				again: before.status === "done" || before.finishedLog.length > 0,
				rating: change.rating,
				review: text,
			});
			textUsed = true;
			ratingUsed = change.rating !== null;
		} else if (change.dateSet && change.date !== before.finished) {
			correctFinish(fm, before.finished, change.date);
			events.push({ kind: "corrected", to: change.date });
		}
	} else if (change.status !== before.status) {
		applyStatus(fm, change.status, change.date);
		events.push({ kind: "status", status: change.status, reason: text });
		textUsed = true;
	}
	if (!ratingUsed && change.rating !== before.rating) {
		const key = fieldKey(fm, "rating");
		if (change.rating === null) fm[key] = null;
		else fm[key] = change.rating;
		events.push({ kind: "rating", rating: change.rating });
	}
	if (!textUsed && text) events.push({ kind: "comment", text });
	return events;
}

/** One episode further; a title not yet started becomes active. */
export function applyNextEpisode(fm: Frontmatter, today: string): number {
	const next = (wholeNumber(fm.episode) ?? 0) + 1;
	fm.episode = next;
	if (wholeNumber(fm.season) === null) fm.season = 1;
	const status = parseStatus(first(fm, "status"));
	if (status !== "active") applyStatus(fm, "active", today);
	return next;
}

/** kebab-case ASCII for file names: "Dr. Stone: New World" → "dr-stone-new-world". */
export function slugify(title: string): string {
	const slug = title
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/&/g, " and ")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80)
		.replace(/-+$/, "");
	return slug || "untitled";
}

export type Layout = "package" | "flat";

/** Where a new title goes: `<folder>/YYYYMMDD-slug/YYYYMMDD-slug.md` or `<folder>/slug.md`. */
export function newTitlePath(
	folder: string,
	title: string,
	today: string,
	layout: Layout,
): string {
	const slug = slugify(title);
	const base = folder.replace(/^\/+|\/+$/g, "");
	const prefix = base ? `${base}/` : "";
	if (layout === "flat") return `${prefix}${slug}.md`;
	const name = `${today.replace(/-/g, "")}-${slug}`;
	return `${prefix}${name}/${name}.md`;
}

// --- Views ---

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

/** "10 Dec" */
export function shortDate(date: string): string {
	const [, m, d] = date.split("-").map(Number);
	return `${d} ${MONTHS[m - 1]}`;
}

export interface TimelineEntry {
	title: Title;
	date: string;
	/** 2 for the second time it was finished. */
	time: number;
}

export interface TimelineYear {
	year: string;
	entries: TimelineEntry[];
}

/** Finished titles, newest first, grouped by year; every finish of a rewatch is its own entry. */
export function timeline(titles: readonly Title[]): {
	years: TimelineYear[];
	undated: Title[];
} {
	const entries: TimelineEntry[] = [];
	const undated: Title[] = [];
	for (const title of titles) {
		if (title.finishedLog.length === 0) {
			if (title.status === "done") undated.push(title);
			continue;
		}
		title.finishedLog.forEach((date, i) =>
			entries.push({ title, date, time: i + 1 }),
		);
	}
	entries.sort(
		(a, b) =>
			b.date.localeCompare(a.date) ||
			a.title.title.localeCompare(b.title.title),
	);
	const years: TimelineYear[] = [];
	for (const entry of entries) {
		const year = entry.date.slice(0, 4);
		const last = years[years.length - 1];
		if (last && last.year === year) last.entries.push(entry);
		else years.push({ year, entries: [entry] });
	}
	undated.sort((a, b) => a.title.localeCompare(b.title));
	return { years, undated };
}

export interface ShelfGroup {
	status: Status;
	titles: Title[];
}

const SHELF_ORDER: Status[] = [...STATUSES];

/** Titles per status: what is going on first, then what is next. */
export function shelf(titles: readonly Title[]): ShelfGroup[] {
	return SHELF_ORDER.map((status) => {
		const group = titles.filter((t) => t.status === status);
		group.sort((a, b) => {
			if (status === "done")
				return (
					(b.finished ?? "").localeCompare(a.finished ?? "") ||
					a.title.localeCompare(b.title)
				);
			if (status === "active")
				return (
					(b.started ?? "").localeCompare(a.started ?? "") ||
					a.title.localeCompare(b.title)
				);
			return a.title.localeCompare(b.title);
		});
		return { status, titles: group };
	}).filter((g) => g.titles.length > 0);
}

export const TABLE_COLUMNS = [
	"title",
	"creator",
	"year",
	"status",
	"started",
	"finished",
	"rating",
	"progress",
	"platform",
] as const;
export type Column = (typeof TABLE_COLUMNS)[number];

/** "S2 · E5", or the free progress text. */
export function progressText(title: Title): string {
	const parts: string[] = [];
	if (title.season !== null) parts.push(`S${title.season}`);
	if (title.episode !== null) parts.push(`E${title.episode}`);
	const se = parts.join(" · ");
	return [se, title.progress].filter(Boolean).join(" · ");
}

function sortValue(title: Title, column: Column): string | number | null {
	switch (column) {
		case "title":
			return title.title.toLowerCase();
		case "creator":
			return title.creator.toLowerCase() || null;
		case "status":
			return SHELF_ORDER.indexOf(title.status);
		case "progress":
			return progressText(title) || null;
		case "platform":
			return title.platform.toLowerCase() || null;
		default:
			return title[column];
	}
}

/** Sorted rows; empty values always last, whatever the direction. */
export function sortRows(
	titles: readonly Title[],
	column: Column,
	descending: boolean,
): Title[] {
	return [...titles].sort((a, b) => {
		const x = sortValue(a, column);
		const y = sortValue(b, column);
		if (x === null && y === null) return a.title.localeCompare(b.title);
		if (x === null) return 1;
		if (y === null) return -1;
		const order =
			typeof x === "number" && typeof y === "number"
				? x - y
				: String(x).localeCompare(String(y));
		return (descending ? -order : order) || a.title.localeCompare(b.title);
	});
}

/** Titles whose title, creator or platform contains every word of `query`. */
export function filterRows(
	titles: readonly Title[],
	query: string,
	status: Status | "all",
): Title[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return titles.filter((t) => {
		if (status !== "all" && t.status !== status) return false;
		const hay =
			`${t.title} ${t.creator} ${t.platform} ${t.year ?? ""}`.toLowerCase();
		return words.every((w) => hay.includes(w));
	});
}

/** Up to two letters for a cover placeholder: "Dr. Stone" → "DS". */
export function initials(title: string): string {
	const words = title.split(/[\s:–—-]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
	const letters = words
		.slice(0, 2)
		.map((w) => (w.match(/[\p{L}\p{N}]/u) ?? [""])[0].toUpperCase());
	return letters.join("") || "?";
}

/** A stable hue (0–359) per title, so placeholders differ but never flicker. */
export function hueOf(text: string): number {
	let hash = 0;
	for (const ch of text) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
	return hash % 360;
}

/** The YouTube video id in a watch, short or embed link; null for anything else. */
export function youtubeId(url: string): string | null {
	const match =
		/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(
			url,
		);
	return match ? match[1] : null;
}

// --- Embed and URI ---

export interface EmbedOptions {
	category: Category | null;
	view: ViewKind | null;
	limit: number | null;
	/** `show: title`: the card of the note the block is in, instead of the cockpit. */
	card: boolean;
}

/** `category: anime`, `view: timeline`, `limit: 5`, one per line; unknown lines are ignored. */
export function parseEmbed(source: string): EmbedOptions {
	const options: EmbedOptions = { category: null, view: null, limit: null, card: false };
	for (const line of source.split("\n")) {
		const match = /^\s*(\w+)\s*:\s*(.+?)\s*$/.exec(line);
		if (!match) continue;
		const [, key, value] = match;
		if (key === "category" || key === "media")
			options.category = parseCategory(value);
		else if (key === "view")
			options.view = VIEWS.find((v) => v === value.toLowerCase()) ?? null;
		else if (key === "show") options.card = value.toLowerCase() === "title";
		else if (key === "limit") {
			const n = Number(value);
			options.limit = Number.isInteger(n) && n > 0 ? n : null;
		}
	}
	return options;
}

export interface UriAdd {
	title: string;
	category: Category;
	status: Status;
	creator: string;
}

/** `obsidian://marquee?title=…&media=anime&status=active`; without a title it only opens. */
export function parseUri(
	params: Record<string, string | undefined>,
):
	| { kind: "open"; category: Category | null }
	| { kind: "add"; add: UriAdd }
	| { kind: "error"; message: string } {
	const category = params.media ?? params.category;
	const parsed = category ? parseCategory(category) : null;
	if (category && !parsed)
		return { kind: "error", message: `unknown category "${category}".` };
	const title = (params.title ?? "").trim();
	if (!title) return { kind: "open", category: parsed };
	if (!parsed)
		return {
			kind: "error",
			message:
				"add a category: media=series, film, anime, video, game or book.",
		};
	const status = params.status ? parseStatus(params.status) : "backlog";
	if (!status)
		return { kind: "error", message: `unknown status "${params.status}".` };
	return {
		kind: "add",
		add: {
			title,
			category: parsed,
			status,
			creator: (params.creator ?? "").trim(),
		},
	};
}

// --- Cover candidates ---

export interface CoverCandidate {
	/** The full-size image. */
	url: string;
	/** A smaller image for the picker. */
	thumb: string;
	/** "Name · maker · year", or "Wikipedia · description" for an article found by its title. */
	label: string;
	/** Other images of the same item, tried in order when `url` or `thumb` does not load. */
	fallbacks?: string[];
}

function plain(text: string): string {
	return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Whether a candidate's label ("Name · maker · year") names exactly this title. */
export function sameName(label: string, title: string): boolean {
	return plain(label.split(" · ")[0]) === plain(title);
}

/** Candidates named exactly like the title (and Wikipedia articles, found by title) first; otherwise the services' order. */
export function rankCovers(candidates: readonly CoverCandidate[], title: string): CoverCandidate[] {
	const wanted = plain(title);
	const exact = (c: CoverCandidate) => c.label.startsWith("Wikipedia · ") || sameName(c.label, wanted);
	return [...candidates.filter(exact), ...candidates.filter((c) => !exact(c))];
}
