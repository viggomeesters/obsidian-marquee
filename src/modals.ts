import { Modal, Notice, Platform, Setting, setIcon, type App } from "obsidian";
import { findCovers } from "./covers.ts";
import {
	CATEGORY_INFO,
	dateKey,
	hueOf,
	initials,
	STATUSES,
	statusHint,
	statusLabel,
	toDateKey,
	type Category,
	type Status,
	type Title,
} from "./model.ts";
import type Marquee from "./main.ts";

/** Add a title: name, category, maker, status; optionally find a cover right after. */
export class AddTitleModal extends Modal {
	private title = "";
	private creator = "";
	private status: Status = "backlog";
	private lookup: boolean;

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private category: Category,
	) {
		super(app);
		this.lookup = plugin.settings.coverLookup;
	}

	onOpen(): void {
		this.modalEl.addClass("mq-modal");
		this.setTitle("Add title");
		const { contentEl } = this;
		new Setting(contentEl).setName("Title").addText((text) => {
			text
				.setPlaceholder("Dr. Stone")
				.onChange((value) => (this.title = value.trim()));
			text.inputEl.addEventListener("keydown", (event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					void this.submit();
				}
			});
			window.setTimeout(() => text.inputEl.focus(), 0);
		});
		new Setting(contentEl).setName("Category").addDropdown((dropdown) => {
			for (const c of this.plugin.enabledCategories())
				dropdown.addOption(c, CATEGORY_INFO[c].label);
			dropdown.setValue(this.category).onChange((value) => {
				this.category =
					this.plugin.enabledCategories().find((c) => c === value) ??
					this.category;
				this.drawStatus();
			});
		});
		new Setting(contentEl)
			.setName("Creator")
			.setDesc("Author, director, studio, developer or channel.")
			.addText((text) =>
				text.onChange((value) => (this.creator = value.trim())),
			);
		this.statusEl = contentEl.createDiv();
		this.drawStatus();
		if (this.plugin.settings.coverLookup) {
			new Setting(contentEl)
				.setName("Find a cover after adding")
				.addToggle((toggle) =>
					toggle
						.setValue(this.lookup)
						.onChange((value) => (this.lookup = value)),
				);
		}
		new Setting(contentEl).addButton((button) =>
			button
				.setButtonText("Add")
				.setCta()
				.onClick(() => void this.submit()),
		);
	}

	private statusEl: HTMLElement | null = null;

	private drawStatus(): void {
		const el = this.statusEl;
		if (!el) return;
		el.empty();
		new Setting(el).setName("Status").addDropdown((dropdown) => {
			for (const s of STATUSES)
				dropdown.addOption(s, statusLabel(s, this.category));
			dropdown.setValue(this.status).onChange((value) => {
				this.status = STATUSES.find((s) => s === value) ?? "backlog";
			});
		});
	}

	private async submit(): Promise<void> {
		if (!this.title) {
			new Notice("Give the title a name first.");
			return;
		}
		try {
			const add = {
				title: this.title,
				category: this.category,
				status: this.status,
				creator: this.creator,
			};
			const { file, created } = await this.plugin.addTitle(add);
			this.close();
			new Notice(
				created ? `Added ${add.title}` : `${add.title} is already in Marquee`,
			);
			if (created && this.lookup) {
				const title = this.plugin
					.titles(add.category)
					.find((t) => t.path === file.path) ?? {
					...placeholder(file.path, add.category, add.title, add.status),
				};
				new CoverModal(this.app, this.plugin, title).open();
			}
		} catch (error) {
			console.error("Marquee: could not add", error);
			new Notice(`Marquee: could not add ${this.title}. Nothing was changed.`);
		}
	}
}

/** A title just created, before the metadata cache has read it. */
function placeholder(path: string, category: Category, name: string, status: Status): Title {
	return {
		path,
		category,
		title: name,
		creator: "",
		year: null,
		status,
		started: null,
		finished: null,
		finishedLog: [],
		rating: null,
		cover: null,
		season: null,
		episode: null,
		progress: "",
		platform: "",
		url: "",
		verdict: "",
		review: "",
		added: null,
	};
}

/** The icon for each status, shared by covers, chips and dialogs. */
export const STATUS_ICON: Record<Status, string> = {
	backlog: "inbox",
	want: "bookmark",
	active: "play",
	waiting: "hourglass",
	paused: "pause",
	done: "check",
	dropped: "x",
};

/** Enter (without Shift, outside an IME) anywhere in the dialog saves it. */
function saveOnEnter(el: HTMLElement, save: () => void): void {
	el.addEventListener("keydown", (event) => {
		// keyCode 229: iOS confirms an IME word with an Enter that is not marked as composing.
		if (event.key !== "Enter" || event.shiftKey || event.isComposing || Reflect.get(event, "keyCode") === 229) return;
		const target = event.target as HTMLElement | null;
		// A focused button or the close button handles Enter itself.
		if (target?.tagName === "BUTTON" || target?.classList.contains("modal-close-button")) return;
		// On a phone the return key is the only way to start a new line.
		if (Platform.isMobile && target?.tagName === "TEXTAREA") return;
		event.preventDefault();
		if (event.repeat) return;
		save();
	});
}

interface Sheet {
	date: HTMLInputElement;
	text: HTMLTextAreaElement;
	/** Room next to the date, for the stars of Finish. */
	extra: HTMLElement;
}

/**
 * One compact layout for every change: the cover and title with what happens
 * (a status pill, or "Comment"), a date, a text field and Save.
 */
function sheet(
	modal: Modal,
	plugin: Marquee,
	item: Title,
	what: { status: Status } | { label: string; icon: string },
	placeholder: string,
	save: () => void,
): Sheet {
	modal.modalEl.addClass("mq-modal", "mq-sheet");
	const root = modal.contentEl;
	const head = root.createDiv({ cls: "mq-sheet-head" });
	const src = plugin.coverSrc(item);
	const cover = head.createDiv({ cls: ["mq-sheet-cover", `mq-cover-${item.category}`] });
	if (src) cover.createEl("img", { attr: { src, alt: "" } });
	else {
		cover.addClass("is-placeholder");
		cover.setCssProps({ "--mq-hue": String(hueOf(item.title)) });
		cover.createDiv({ cls: "mq-cover-initials", text: initials(item.title) });
	}
	const name = head.createDiv({ cls: "mq-sheet-name" });
	name.createDiv({ cls: "mq-sheet-title", text: item.title });
	const pill = name.createDiv({
		cls: ["mq-status-badge", "is-inline", "status" in what ? `mq-status-${what.status}` : "mq-status-comment"],
	});
	setIcon(pill.createSpan({ cls: "mq-status-icon" }), "status" in what ? STATUS_ICON[what.status] : what.icon);
	pill.createSpan({ text: "status" in what ? statusLabel(what.status, item.category) : what.label });
	if ("status" in what) pill.setAttr("title", statusHint(what.status, item.category));

	const row = root.createDiv({ cls: "mq-sheet-row" });
	const dateWrap = row.createEl("label", { cls: "mq-sheet-date" });
	const date = dateWrap.createEl("input", {
		attr: { type: "date", "aria-label": "Date", max: dateKey(new Date()) },
	});
	date.value = dateKey(new Date());
	const extra = row.createDiv({ cls: "mq-sheet-extra" });
	const text = root.createEl("textarea", {
		cls: "mq-sheet-text",
		attr: { rows: "3", placeholder, "aria-label": placeholder },
	});
	text.addEventListener("input", () => text.removeClass("mq-invalid"));
	const foot = root.createDiv({ cls: "mq-sheet-foot" });
	foot.createSpan({ cls: "mq-sheet-keys", text: "↵ save · ⇧↵ new line" });
	const button = foot.createEl("button", { cls: "mod-cta", text: "Save", attr: { type: "button" } });
	button.addEventListener("click", save);
	saveOnEnter(modal.modalEl, save);
	window.setTimeout(() => text.focus(), 0);
	return { date, text, extra };
}

/** The date in the field; today when it is empty, not a date or in the future. */
function chosenDate(input: HTMLInputElement): string {
	const today = dateKey(new Date());
	const date = toDateKey(input.value) ?? today;
	return date > today ? today : date;
}

/** Text that may not be empty: marks the field and keeps the dialog open. */
function required(input: HTMLTextAreaElement, what: string): string | null {
	const value = input.value.trim();
	if (value) return value;
	input.addClass("mq-invalid");
	input.focus();
	new Notice(`Write a ${what} first.`);
	return null;
}

/** Finish: the date (today by default) and an optional rating of one to five stars. */
export class FinishModal extends Modal {
	private stars: number | null;
	private form: Sheet | null = null;

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
	) {
		super(app);
		this.stars = item.rating;
	}

	onOpen(): void {
		this.form = sheet(this, this.plugin, this.item, { status: "done" }, "Review (optional)", () => this.submit());
		const stars = this.form.extra.createDiv({ cls: "mq-stars-input", attr: { role: "group", "aria-label": "Rating" } });
		const draw = () => {
			stars.empty();
			for (let n = 1; n <= 5; n++) {
				const star = stars.createEl("button", {
					cls: ["mq-star", "clickable-icon", n <= (this.stars ?? 0) ? "is-on" : "is-off"],
					attr: { "aria-label": `${n} of 5`, type: "button" },
				});
				setIcon(star, "star");
				star.addEventListener("click", () => {
					this.stars = this.stars === n ? null : n;
					draw();
				});
			}
		};
		draw();
	}

	private submit(): void {
		if (!this.form) return;
		const { date, text } = this.form;
		this.close();
		void this.plugin.finish(this.item, chosenDate(date), this.stars, text.value);
	}
}

/** A new status, its date and the reason for it; the reason becomes a bubble in the note. */
export class StatusModal extends Modal {
	private form: Sheet | null = null;

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
		private readonly status: Status,
	) {
		super(app);
	}

	onOpen(): void {
		this.form = sheet(this, this.plugin, this.item, { status: this.status }, "Reason", () => this.submit());
	}

	private submit(): void {
		if (!this.form) return;
		const reason = required(this.form.text, "reason");
		if (reason === null) return;
		const date = chosenDate(this.form.date);
		this.close();
		void this.plugin.setStatus(this.item, this.status, reason, date);
	}
}

/** A comment on a title: a bubble in the note, without changing anything else. */
export class CommentModal extends Modal {
	private form: Sheet | null = null;

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
	) {
		super(app);
	}

	onOpen(): void {
		this.form = sheet(this, this.plugin, this.item, { label: "Comment", icon: "message-square" }, "Comment", () => this.submit());
	}

	private submit(): void {
		if (!this.form) return;
		const text = required(this.form.text, "comment");
		if (text === null) return;
		const date = chosenDate(this.form.date);
		this.close();
		void this.plugin.addComment(this.item, text, date);
	}
}

/** Cover candidates from the web, picked with one click and saved next to the note. */
export class CoverModal extends Modal {
	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("mq-modal", "mq-cover-modal");
		this.setTitle(`Cover for ${this.item.title}`);
		const { contentEl } = this;
		const status = contentEl.createDiv({ cls: "mq-muted", text: "Looking…" });
		const grid = contentEl.createDiv({ cls: "mq-cover-grid" });
		findCovers(this.item.category, this.item.title, this.item.url)
			.then((candidates) => {
				if (candidates.length === 0) {
					status.setText(
						this.item.category === "video"
							? "Add a YouTube link as url to use its thumbnail."
							: "Nothing found. Try a shorter title, or add an image yourself.",
					);
					return;
				}
				status.setText("Pick one. It is saved next to the note.");
				for (const candidate of candidates) {
					const button = grid.createEl("button", {
						cls: "mq-cover-option",
						attr: { type: "button", "aria-label": candidate.label },
					});
					const img = button.createEl("img", {
						attr: { src: candidate.thumb, alt: "", loading: "lazy" },
					});
					// A missing image tries the item's other images; with none left the tile goes.
					const spare = [...(candidate.fallbacks ?? [])].filter((u) => u !== candidate.thumb);
					img.addEventListener("error", () => {
						const next = spare.shift();
						if (next) img.setAttr("src", next);
						else button.remove();
					});
					button.createDiv({
						cls: "mq-cover-option-label",
						text: candidate.label,
					});
					button.addEventListener("click", () => {
						this.close();
						void this.plugin.saveCover(this.item, candidate);
					});
				}
			})
			.catch((error: unknown) => {
				console.error("Marquee: cover lookup failed", error);
				status.setText(
					"Could not reach the cover service. Check your connection and try again.",
				);
			});
	}
}
