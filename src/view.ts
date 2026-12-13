import {
	ItemView,
	MarkdownRenderChild,
	Menu,
	setIcon,
	type ViewStateResult,
	type WorkspaceLeaf,
} from "obsidian";
import { CommentModal, CoverModal, FinishModal, STATUS_ICON, StatusModal } from "./modals.ts";
import {
	CATEGORY_INFO,
	filterRows,
	hueOf,
	initials,
	parseCategory,
	parseEmbed,
	progressText,
	shelf,
	shortDate,
	sortRows,
	STATUSES,
	finishedWord,
	statusHint,
	statusLabel,
	TABLE_COLUMNS,
	timeline,
	VIEWS,
	type Category,
	type Column,
	type Status,
	type Title,
	type ViewKind,
} from "./model.ts";
import type Marquee from "./main.ts";

export const COCKPIT_VIEW = "marquee-cockpit";


const VIEW_INFO: Record<ViewKind, { label: string; icon: string }> = {
	timeline: { label: "Timeline", icon: "git-commit-vertical" },
	shelf: { label: "Shelf", icon: "layout-grid" },
	table: { label: "Table", icon: "table" },
};

const COLUMN_LABEL: Record<Column, string> = {
	title: "Title",
	creator: "Creator",
	year: "Year",
	status: "Status",
	started: "Started",
	finished: "Finished",
	rating: "Rating",
	progress: "Progress",
	platform: "Platform",
};

interface State {
	category: Category;
	view: ViewKind;
	query: string;
	status: Status | "all";
	sort: Column;
	descending: boolean;
}

/**
 * Draws the cockpit into `root` and redraws it when a title changes. The tab
 * and the code block share it; a block can fix the category, view and length.
 */
export class Cockpit {
	state: State;
	private unsubscribe: (() => void) | null = null;

	constructor(
		private readonly plugin: Marquee,
		private readonly root: HTMLElement,
		private readonly fixed: {
			category: Category | null;
			view: ViewKind | null;
			limit: number | null;
		} = { category: null, view: null, limit: null },
		private readonly embedded = false,
	) {
		this.state = {
			category: fixed.category ?? plugin.enabledCategories()[0] ?? "series",
			view: fixed.view ?? plugin.settings.defaultView,
			query: "",
			status: "all",
			sort: "finished",
			descending: true,
		};
	}

	start(): void {
		this.unsubscribe = this.plugin.onChange(() => this.render());
		this.render();
	}

	stop(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
	}

	setCategory(category: Category): void {
		this.state.category = category;
		this.render();
		this.saveLayout();
	}

	/** The tab remembers its category and view across restarts. */
	private saveLayout(): void {
		if (!this.embedded) this.plugin.app.workspace.requestSaveLayout();
	}

	render(): void {
		const root = this.root;
		// Keep the search box focused across redraws.
		const active = root.doc.activeElement;
		const searching = active !== null && root.contains(active) && active.classList.contains("mq-search");
		root.empty();
		root.addClass("mq-cockpit");
		root.toggleClass("mq-embedded", this.embedded);
		const enabled = this.plugin.enabledCategories();
		if (!enabled.includes(this.state.category) && enabled.length)
			this.state.category = enabled[0];
		if (!enabled.length) {
			root.createDiv({
				cls: "mq-empty",
				text: "Every category is turned off. Turn one on in the settings.",
			});
			return;
		}
		const titles = this.plugin.titles(this.state.category);
		if (!this.fixed.category || !this.fixed.view) this.header(root, enabled);
		const body = root.createDiv({ cls: "mq-body" });
		// A status chosen elsewhere that this category does not have would leave the shelf empty.
		if (this.state.status !== "all" && !titles.some((t) => t.status === this.state.status))
			this.state.status = "all";
		const filtering = this.state.view === "shelf" && this.state.status !== "all";
		if (this.state.view !== "table" && !this.fixed.view && !filtering) this.now(body, titles);
		if (this.state.view === "timeline") this.timeline(body, titles);
		else if (this.state.view === "shelf") this.shelf(body, titles);
		else this.table(body, titles);
		if (searching) {
			const search = root.querySelector<HTMLInputElement>(".mq-search");
			search?.focus();
			search?.setSelectionRange(search.value.length, search.value.length);
		}
	}

	// --- Header ---

	private header(root: HTMLElement, enabled: Category[]): void {
		const header = root.createDiv({ cls: "mq-header" });
		if (!this.fixed.category) {
			const tabs = header.createDiv({
				cls: "mq-categories",
				attr: { role: "tablist", "aria-label": "Category" },
			});
			for (const c of enabled) {
				const info = CATEGORY_INFO[c];
				const count = this.plugin.titles(c).length;
				const tab = tabs.createEl("button", {
					cls: ["mq-category", c === this.state.category ? "is-active" : ""],
					attr: {
						role: "tab",
						"aria-selected": String(c === this.state.category),
						type: "button",
					},
				});
				setIcon(tab.createSpan({ cls: "mq-category-icon" }), info.icon);
				tab.createSpan({ text: info.label });
				tab.createSpan({ cls: "mq-count", text: String(count) });
				tab.addEventListener("click", () => this.setCategory(c));
			}
		}
		const bar = header.createDiv({ cls: "mq-toolbar" });
		if (!this.fixed.view) {
			const views = bar.createDiv({
				cls: "mq-views",
				attr: { role: "group", "aria-label": "View" },
			});
			for (const v of VIEWS) {
				const button = views.createEl("button", {
					cls: ["mq-view-button", v === this.state.view ? "is-active" : ""],
					attr: {
						"aria-pressed": String(v === this.state.view),
						type: "button",
					},
				});
				setIcon(button.createSpan(), VIEW_INFO[v].icon);
				button.createSpan({ text: VIEW_INFO[v].label });
				button.addEventListener("click", () => {
					this.state.view = v;
					this.render();
					this.saveLayout();
				});
			}
		}
		const add = bar.createEl("button", {
			cls: "mq-add mod-cta",
			attr: { type: "button" },
		});
		setIcon(add.createSpan(), "plus");
		add.createSpan({ text: "Add" });
		add.addEventListener("click", () =>
			this.plugin.openAdd(this.state.category),
		);
	}

	// --- Shared pieces ---

	private cover(
		parent: HTMLElement,
		title: Title,
		size: "large" | "medium" | "small",
	): HTMLElement {
		const frame = coverFrame(this.plugin, parent, title, size);
		frame.addEventListener("click", (event) => this.open(title, event));
		return frame;
	}

	private open(title: Title, event: MouseEvent): void {
		void this.plugin.app.workspace.openLinkText(
			title.path,
			"",
			event.metaKey || event.ctrlKey ? "tab" : false,
		);
	}

	private stars(parent: HTMLElement, rating: number | null): void {
		if (rating === null) return;
		const el = parent.createSpan({
			cls: "mq-rating",
			attr: { "aria-label": `${rating} of 5 stars` },
		});
		el.setText("★".repeat(Math.floor(rating)) + (rating % 1 ? "½" : ""));
	}

	private menuButton(parent: HTMLElement, title: Title): void {
		const button = parent.createEl("button", {
			cls: "mq-more clickable-icon",
			attr: { "aria-label": "Actions", type: "button" },
		});
		setIcon(button, "more-horizontal");
		button.addEventListener("click", (event) => {
			event.stopPropagation();
			this.menu(title).showAtMouseEvent(event);
		});
	}

	private menu(title: Title): Menu {
		return titleMenu(this.plugin, title);
	}

	private attachMenu(el: HTMLElement, title: Title): void {
		el.addEventListener("contextmenu", (event) => {
			event.preventDefault();
			this.menu(title).showAtMouseEvent(event);
		});
	}

	private empty(parent: HTMLElement, text: string): void {
		const empty = parent.createDiv({ cls: "mq-empty" });
		empty.createDiv({ text });
		const add = empty.createEl("button", {
			text: "Add title",
			attr: { type: "button" },
		});
		add.addEventListener("click", () =>
			this.plugin.openAdd(this.state.category),
		);
	}

	// --- Now ---

	private now(parent: HTMLElement, titles: Title[]): void {
		const active =
			shelf(titles).find((g) => g.status === "active")?.titles ?? [];
		if (!active.length) {
			this.upNext(parent, titles);
			return;
		}
		const section = parent.createDiv({ cls: "mq-now" });
		section.createDiv({
			cls: "mq-section-label",
			text: statusLabel("active", this.state.category),
		});
		const strip = section.createDiv({ cls: "mq-now-strip" });
		for (const title of active) {
			const card = strip.createDiv({ cls: "mq-now-card" });
			this.attachMenu(card, title);
			this.cover(card, title, "small");
			const text = card.createDiv({ cls: "mq-now-text" });
			text.createDiv({ cls: "mq-now-title", text: title.title });
			if (title.year) text.createDiv({ cls: "mq-muted", text: String(title.year) });
			const progress = progressText(title);
			if (progress) text.createDiv({ cls: "mq-muted", text: progress });
			const actions = text.createDiv({ cls: "mq-now-actions" });
			if (CATEGORY_INFO[title.category].episodic) {
				const next = actions.createEl("button", {
					cls: "mq-chip",
					text: "+1 episode",
					attr: { type: "button" },
				});
				next.addEventListener(
					"click",
					() => void this.plugin.nextEpisode(title),
				);
			}
			const finish = actions.createEl("button", {
				cls: "mq-chip",
				text: "Finish",
				attr: { type: "button" },
			});
			finish.addEventListener("click", () =>
				new FinishModal(this.plugin.app, this.plugin, title).open(),
			);
		}
	}

	/** Nothing in progress: the hand-picked To watch list, one tap from starting. */
	private upNext(parent: HTMLElement, titles: Title[]): void {
		// The order you picked them in: oldest on the list first.
		const picks = titles
			.filter((t) => t.status === "want")
			.sort((a, b) => (a.added ?? "9999").localeCompare(b.added ?? "9999") || a.title.localeCompare(b.title));
		if (!picks.length) return;
		const section = parent.createDiv({ cls: "mq-now mq-up-next" });
		const head = section.createDiv({ cls: "mq-section-label" });
		head.createSpan({ text: "Up next" });
		head.createSpan({ cls: "mq-count", text: String(picks.length) });
		const strip = section.createDiv({ cls: "mq-now-strip" });
		for (const title of picks) {
			const card = strip.createDiv({ cls: "mq-now-card" });
			this.attachMenu(card, title);
			this.cover(card, title, "small");
			const text = card.createDiv({ cls: "mq-now-text" });
			text.createDiv({ cls: "mq-now-title", text: title.title });
			if (title.year) text.createDiv({ cls: "mq-muted", text: String(title.year) });
			const actions = text.createDiv({ cls: "mq-now-actions" });
			const start = actions.createEl("button", {
				cls: "mq-chip mod-cta",
				text: "Start",
				attr: { type: "button" },
			});
			start.addEventListener("click", () =>
				new StatusModal(this.plugin.app, this.plugin, title, "active").open(),
			);
		}
	}

	// --- Timeline ---

	private timeline(parent: HTMLElement, titles: Title[]): void {
		const section = parent.createDiv({ cls: "mq-timeline" });
		section.createEl("h2", { cls: "mq-display", text: "Finished" });
		const { years, undated } = timeline(titles);
		if (!years.length && !undated.length) {
			this.empty(
				section,
				"Nothing finished yet. What you finish shows up here, newest first.",
			);
			return;
		}
		let left = this.fixed.limit ?? Number.POSITIVE_INFINITY;
		const thisYear = String(new Date().getFullYear());
		for (const year of years) {
			if (left <= 0) break;
			if (year.year !== thisYear || years.length > 1)
				section.createDiv({ cls: "mq-year", text: year.year });
			const list = section.createDiv({
				cls: "mq-rail",
				attr: { role: "list" },
			});
			for (const entry of year.entries) {
				if (left-- <= 0) break;
				const { title } = entry;
				const row = list.createDiv({
					cls: "mq-entry",
					attr: { role: "listitem" },
				});
				this.attachMenu(row, title);
				row.createDiv({ cls: "mq-entry-date", text: shortDate(entry.date) });
				row.createDiv({ cls: "mq-entry-dot" });
				this.cover(row, title, "large");
				const text = row.createDiv({ cls: "mq-entry-text" });
				const name = text.createEl("a", {
					cls: "mq-entry-title",
					text: title.title,
					href: "#",
				});
				name.addEventListener("click", (event) => {
					event.preventDefault();
					this.open(title, event);
				});
				if (title.creator)
					text.createDiv({ cls: "mq-entry-creator", text: title.creator });
				const meta = text.createDiv({ cls: "mq-entry-meta" });
				this.stars(meta, title.rating);
				if (entry.time > 1)
					meta.createSpan({ cls: "mq-badge", text: ordinal(entry.time) });
				if (title.year)
					meta.createSpan({ cls: "mq-year-tag", text: String(title.year) });
				this.menuButton(text, title);
			}
		}
		if (undated.length && left > 0) {
			section.createDiv({ cls: "mq-year", text: "No date" });
			const grid = section.createDiv({ cls: "mq-undated" });
			for (const title of undated.slice(0, left)) {
				const item = grid.createDiv({
					cls: "mq-undated-item",
					attr: { title: title.title },
				});
				this.attachMenu(item, title);
				this.cover(item, title, "small");
				item.createDiv({ cls: "mq-undated-title", text: title.title });
				if (title.year) item.createDiv({ cls: "mq-muted mq-undated-year", text: String(title.year) });
			}
		}
	}

	// --- Shelf ---

	private shelf(parent: HTMLElement, titles: Title[]): void {
		const section = parent.createDiv({ cls: "mq-shelf" });
		const groups = shelf(titles);
		if (!groups.length) {
			this.empty(
				section,
				`No ${CATEGORY_INFO[this.state.category].label.toLowerCase()} yet.`,
			);
			return;
		}
		if (!this.fixed.view) this.statusChips(section, titles);
		for (const group of groups) {
			if (this.state.status !== "all" && group.status !== this.state.status) continue;
			if (group.status === "active" && !this.fixed.view && this.state.status === "all") continue; // already in the strip above
			const head = section.createDiv({ cls: "mq-section-label" });
			head.createSpan({ text: statusLabel(group.status, this.state.category) });
			head.createSpan({ cls: "mq-count", text: String(group.titles.length) });
			const grid = section.createDiv({ cls: "mq-grid" });
			for (const title of group.titles.slice(
				0,
				this.fixed.limit ?? undefined,
			)) {
				const card = grid.createDiv({ cls: "mq-card" });
				this.attachMenu(card, title);
				this.cover(card, title, "medium");
				const text = card.createDiv({ cls: "mq-card-text" });
				text.createDiv({ cls: "mq-card-title", text: title.title });
				const sub = text.createDiv({ cls: "mq-card-sub" });
				if (title.year) sub.createSpan({ cls: "mq-year-tag", text: String(title.year) });
				const detail =
					group.status === "done" && title.finished
						? `${statusLabel("done", title.category)} ${datedLabel(title.finished)}`
						: progressText(title) || title.creator;
				if (detail) sub.createSpan({ cls: "mq-muted", text: detail });
				this.stars(sub, title.rating);
				this.menuButton(card, title);
			}
		}
	}

	/** All · Want to watch · Watched …: the statuses this category has, with counts. */
	private statusChips(parent: HTMLElement, titles: Title[]): void {
		const bar = parent.createDiv({
			cls: "mq-status-chips",
			attr: { role: "group", "aria-label": "Status" },
		});
		const counts = new Map<Status, number>();
		for (const t of titles) counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
		const choices: (Status | "all")[] = ["all", ...STATUSES.filter((s) => counts.has(s))];
		for (const choice of choices) {
			const on = this.state.status === choice;
			const chip = bar.createEl("button", {
				cls: ["mq-status-chip", choice === "all" ? "" : `mq-status-${choice}`, on ? "is-active" : ""],
				attr: {
					type: "button",
					"aria-pressed": String(on),
					title: choice === "all" ? "Every status" : statusHint(choice, this.state.category),
				},
			});
			if (choice !== "all") setIcon(chip.createSpan({ cls: "mq-status-icon" }), STATUS_ICON[choice]);
			chip.createSpan({
				text: choice === "all" ? "All" : statusLabel(choice, this.state.category),
			});
			chip.createSpan({
				cls: "mq-count",
				text: String(choice === "all" ? titles.length : counts.get(choice) ?? 0),
			});
			chip.addEventListener("click", () => {
				this.state.status = choice;
				this.render();
			});
		}
	}

	// --- Table ---

	private table(parent: HTMLElement, titles: Title[]): void {
		const section = parent.createDiv({ cls: "mq-table-wrap" });
		const tools = section.createDiv({ cls: "mq-table-tools" });
		const search = tools.createEl("input", {
			cls: "mq-search",
			attr: {
				type: "search",
				placeholder: "Filter by title, creator or platform",
				"aria-label": "Filter",
			},
		});
		search.value = this.state.query;
		search.addEventListener("input", () => {
			this.state.query = search.value;
			this.render();
		});
		const status = tools.createEl("select", {
			cls: "dropdown",
			attr: { "aria-label": "Status" },
		});
		status.createEl("option", { value: "all", text: "All statuses" });
		for (const s of STATUSES)
			status.createEl("option", {
				value: s,
				text: statusLabel(s, this.state.category),
			});
		status.value = this.state.status;
		status.addEventListener("change", () => {
			this.state.status = STATUSES.find((s) => s === status.value) ?? "all";
			this.render();
		});
		const rows = sortRows(
			filterRows(titles, this.state.query, this.state.status),
			this.state.sort,
			this.state.descending,
		);
		tools.createSpan({
			cls: "mq-muted",
			text: `${rows.length} of ${titles.length}`,
		});
		if (!titles.length) {
			this.empty(
				section,
				`No ${CATEGORY_INFO[this.state.category].label.toLowerCase()} yet.`,
			);
			return;
		}
		const scroller = section.createDiv({ cls: "mq-table-scroll" });
		const table = scroller.createEl("table", { cls: "mq-table" });
		const headRow = table.createEl("thead").createEl("tr");
		for (const column of TABLE_COLUMNS) {
			const active = this.state.sort === column;
			const th = headRow.createEl("th", {
				cls: `mq-col-${column}`,
				attr: {
					"aria-sort": active
						? this.state.descending
							? "descending"
							: "ascending"
						: "none",
				},
			});
			const button = th.createEl("button", {
				cls: "mq-sort",
				text: COLUMN_LABEL[column],
				attr: { type: "button" },
			});
			if (active)
				setIcon(
					button.createSpan({ cls: "mq-sort-icon" }),
					this.state.descending ? "arrow-down" : "arrow-up",
				);
			button.addEventListener("click", () => {
				if (active) this.state.descending = !this.state.descending;
				else {
					this.state.sort = column;
					this.state.descending = [
						"finished",
						"started",
						"rating",
						"year",
					].includes(column);
				}
				this.render();
			});
		}
		const tbody = table.createEl("tbody");
		for (const title of rows.slice(0, this.fixed.limit ?? undefined)) {
			const tr = tbody.createEl("tr");
			this.attachMenu(tr, title);
			for (const column of TABLE_COLUMNS) {
				const td = tr.createEl("td", { cls: `mq-col-${column}` });
				this.cell(td, title, column);
			}
		}
	}

	private cell(td: HTMLElement, title: Title, column: Column): void {
		switch (column) {
			case "title": {
				this.cover(td, title, "small");
				const link = td.createEl("a", { text: title.title, href: "#" });
				link.addEventListener("click", (event) => {
					event.preventDefault();
					this.open(title, event);
				});
				return;
			}
			case "status": {
				const select = td.createEl("select", {
					cls: "dropdown mq-status-select",
					attr: { "aria-label": `Status of ${title.title}` },
				});
				for (const s of STATUSES)
					select.createEl("option", {
						value: s,
						text: statusLabel(s, title.category),
						attr: { title: statusHint(s, title.category) },
					});
				select.value = title.status;
				select.addEventListener("change", () => {
					const next = STATUSES.find((s) => s === select.value);
					if (!next) return;
					if (next === "done") {
						select.value = title.status;
						new FinishModal(this.plugin.app, this.plugin, title).open();
					} else {
						// The dropdown shows the old status until the reason is saved.
						select.value = title.status;
						if (next !== title.status) new StatusModal(this.plugin.app, this.plugin, title, next).open();
					}
				});
				return;
			}
			case "rating":
				this.stars(td, title.rating);
				return;
			case "progress":
				td.setText(progressText(title));
				return;
			case "year":
				td.setText(title.year ? String(title.year) : "");
				return;
			case "started":
			case "finished":
				td.setText(title[column] ?? "");
				return;
			default:
				td.setText(title[column]);
		}
	}
}

/** Open, finish, next episode, status and Find cover for one title. */
function titleMenu(plugin: Marquee, title: Title): Menu {
	const menu = new Menu();
	menu.addItem((item) =>
		item
			.setTitle("Open note")
			.setIcon("file-text")
			.onClick(
				() =>
					void plugin.app.workspace.openLinkText(title.path, "", false),
			),
	);
	if (plugin.settings.activity.enabled)
		menu.addItem((item) =>
			item
				.setTitle("Add comment…")
				.setIcon("message-square")
				.onClick(() => new CommentModal(plugin.app, plugin, title).open()),
		);
	menu.addSeparator();
	if (CATEGORY_INFO[title.category].episodic) {
		menu.addItem((item) =>
			item
				.setTitle("Next episode")
				.setIcon("plus")
				.onClick(() => void plugin.nextEpisode(title)),
		);
	}
	menu.addSeparator();
	for (const status of STATUSES) {
		menu.addItem((item) =>
			item
				.setTitle(
					status === "done" && title.status === "done"
						? `${statusLabel(status, title.category)} again…`
						: statusLabel(status, title.category),
				)
				.setChecked(title.status === status)
				.onClick(() => {
					// Completed asks for the date, stars and review; it can happen again (a rewatch).
					if (status === "done") new FinishModal(plugin.app, plugin, title).open();
					else if (status !== title.status) new StatusModal(plugin.app, plugin, title, status).open();
				}),
		);
	}
	if (plugin.settings.coverLookup) {
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle("Find cover")
				.setIcon("image")
				.onClick(() =>
					new CoverModal(plugin.app, plugin, title).open(),
				),
		);
	}
	return menu;
}

/**
 * A cover with its status in the corner: a bookmark for want, a check for
 * done. Titles still on the list are a little dimmed, so what you finished stands out.
 */
function coverFrame(
	plugin: Marquee,
	parent: HTMLElement,
	title: Title,
	size: "large" | "medium" | "small" | "card",
): HTMLElement {
	const frame = parent.createDiv({
		cls: [
			"mq-cover",
			`mq-cover-${size}`,
			`mq-cover-${title.category}`,
			`mq-status-${title.status}`,
		],
	});
	const src = plugin.coverSrc(title);
	if (src) {
		frame.createEl("img", {
			attr: { src, alt: "", loading: "lazy", draggable: "false" },
		});
	} else {
		frame.addClass("is-placeholder");
		frame.setCssProps({ "--mq-hue": String(hueOf(title.title)) });
		frame.createDiv({
			cls: "mq-cover-initials",
			text: initials(title.title),
		});
		if (size !== "small")
			frame.createDiv({ cls: "mq-cover-name", text: title.title });
	}
	if (size !== "card") statusBadge(frame, title, size === "small");
	return frame;
}

function statusBadge(parent: HTMLElement, title: Title, iconOnly: boolean): HTMLElement {
	const label = statusLabel(title.status, title.category);
	const badge = parent.createDiv({
		cls: ["mq-status-badge", `mq-status-${title.status}`, iconOnly ? "is-icon" : ""],
		attr: { "aria-label": label, title: `${label}: ${statusHint(title.status, title.category)}` },
	});
	setIcon(badge.createSpan({ cls: "mq-status-icon" }), STATUS_ICON[title.status]);
	if (!iconOnly) badge.createSpan({ text: label });
	return badge;
}

/** "10 Dec", with the year when it is not this year: "30 Nov 2025". */
function datedLabel(date: string): string {
	return date.startsWith(String(new Date().getFullYear())) ? shortDate(date) : `${shortDate(date)} ${date.slice(0, 4)}`;
}

function ordinal(n: number): string {
	const suffix =
		n % 10 === 2 && n % 100 !== 12
			? "nd"
			: n % 10 === 3 && n % 100 !== 13
				? "rd"
				: n % 10 === 1 && n % 100 !== 11
					? "st"
					: "th";
	return `${n}${suffix} time`;
}

export class CockpitView extends ItemView {
	private cockpit: Cockpit | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: Marquee,
	) {
		super(leaf);
	}

	getViewType(): string {
		return COCKPIT_VIEW;
	}

	getDisplayText(): string {
		return "Marquee";
	}

	getIcon(): string {
		return "clapperboard";
	}

	async onOpen(): Promise<void> {
		this.cockpit = new Cockpit(this.plugin, this.contentEl);
		this.cockpit.start();
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const saved =
			typeof state === "object" && state !== null
				? (state as Record<string, unknown>)
				: {};
		const category = parseCategory(saved.category);
		const view = VIEWS.find((v) => v === saved.view);
		if (this.cockpit && (category || view)) {
			if (category) this.cockpit.state.category = category;
			if (view) this.cockpit.state.view = view;
			this.cockpit.render();
		}
		await super.setState(state, result);
	}

	getState(): Record<string, unknown> {
		return {
			category: this.cockpit?.state.category,
			view: this.cockpit?.state.view,
		};
	}

	async onClose(): Promise<void> {
		this.cockpit?.stop();
	}
}

/** A `marquee` code block: `category: anime`, `view: timeline`, `limit: 5`. Empty shows the whole cockpit. */
export class CockpitBlock extends MarkdownRenderChild {
	private cockpit: Cockpit;

	constructor(plugin: Marquee, el: HTMLElement, source: string) {
		super(el);
		this.cockpit = new Cockpit(plugin, el, parseEmbed(source), true);
	}

	onload(): void {
		this.cockpit.start();
	}

	onunload(): void {
		this.cockpit.stop();
	}
}

/**
 * `show: title` in a `marquee` block: the note's own title as a card with
 * poster, year, status, rating and review, and the quick actions.
 */
export class TitleCardBlock extends MarkdownRenderChild {
	private unsubscribe: (() => void) | null = null;

	constructor(
		private readonly plugin: Marquee,
		el: HTMLElement,
		private readonly path: string,
	) {
		super(el);
	}

	onload(): void {
		this.unsubscribe = this.plugin.onChange(() => this.render());
		this.render();
	}

	onunload(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
	}

	private render(): void {
		const root = this.containerEl;
		root.empty();
		root.addClass("mq-title-card-host");
		const title = this.plugin.titleAt(this.path);
		if (!title) {
			root.createDiv({
				cls: "mq-empty",
				text: "This note is not a Marquee title yet: give it a media property, such as media: film.",
			});
			return;
		}
		const card = root.createDiv({ cls: ["mq-title-card", `mq-status-${title.status}`] });
		const poster = coverFrame(this.plugin, card, title, "card");
		poster.addEventListener("contextmenu", (event) => {
			event.preventDefault();
			titleMenu(this.plugin, title).showAtMouseEvent(event);
		});
		const info = card.createDiv({ cls: "mq-title-info" });
		const kicker = info.createDiv({ cls: "mq-kicker" });
		setIcon(kicker.createSpan({ cls: "mq-kicker-icon" }), CATEGORY_INFO[title.category].icon);
		kicker.createSpan({ text: CATEGORY_INFO[title.category].label });
		const name = info.createDiv({ cls: "mq-title-name mq-display" });
		name.createSpan({ text: title.title });
		if (title.year) name.createSpan({ cls: "mq-title-year", text: String(title.year) });
		const sub = [title.creator, title.platform].filter(Boolean).join(" · ");
		if (sub) info.createDiv({ cls: "mq-muted", text: sub });
		const facts = info.createDiv({ cls: "mq-title-facts" });
		statusBadge(facts, title, false).addClass("is-inline");
		if (title.rating !== null) {
			const rating = facts.createSpan({
				cls: "mq-rating mq-title-rating",
				attr: { "aria-label": `${title.rating} of 5 stars` },
			});
			rating.setText("★".repeat(Math.floor(title.rating)) + (title.rating % 1 ? "½" : ""));
		}
		if (title.verdict) facts.createSpan({ cls: "mq-badge mq-verdict", text: title.verdict });
		const progress = progressText(title);
		if (progress) facts.createSpan({ cls: "mq-muted", text: progress });
		const dates: string[] = [];
		if (title.added) dates.push(`Added ${longLabel(title.added)}`);
		if (title.started && title.status !== "want" && title.status !== "backlog") dates.push(`Started ${longLabel(title.started)}`);
		for (const [i, date] of title.finishedLog.entries())
			dates.push(`${finishedWord(title.category)}${i ? ` (${ordinal(i + 1)})` : ""} ${longLabel(date)}`);
		if (dates.length) info.createDiv({ cls: "mq-title-dates mq-muted", text: dates.join(" · ") });
		if (title.review) info.createEl("blockquote", { cls: "mq-review", text: title.review });
		const actions = info.createDiv({ cls: "mq-now-actions" });
		const finish = actions.createEl("button", {
			cls: "mq-chip",
			text: title.status === "done" ? "Finished again" : "Finish",
			attr: { type: "button" },
		});
		finish.addEventListener("click", () =>
			new FinishModal(this.plugin.app, this.plugin, title).open(),
		);
		if (CATEGORY_INFO[title.category].episodic) {
			const next = actions.createEl("button", {
				cls: "mq-chip",
				text: "+1 episode",
				attr: { type: "button" },
			});
			next.addEventListener("click", () => void this.plugin.nextEpisode(title));
		}
		if (this.plugin.settings.activity.enabled) {
			const comment = actions.createEl("button", { cls: "mq-chip", text: "Comment", attr: { type: "button" } });
			comment.addEventListener("click", () => new CommentModal(this.plugin.app, this.plugin, title).open());
		}
		const more = actions.createEl("button", {
			cls: "mq-chip",
			attr: { type: "button", "aria-label": "More actions" },
		});
		setIcon(more, "more-horizontal");
		more.addEventListener("click", (event) =>
			titleMenu(this.plugin, title).showAtMouseEvent(event),
		);
	}
}

/** "21 Nov 2026". */
function longLabel(date: string): string {
	return `${shortDate(date)} ${date.slice(0, 4)}`;
}
