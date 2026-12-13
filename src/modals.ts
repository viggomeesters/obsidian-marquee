import { Modal, Notice, Platform, Setting, setIcon, type App } from "obsidian";
import { findCovers } from "./covers.ts";
import {
	CATEGORY_INFO,
	dateKey,
	hueOf,
	initials,
	STATUSES,
	finishedWord,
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

/** The date in the field; today when it is empty, not a date or in the future. */
function chosenDate(input: HTMLInputElement): string {
	const today = dateKey(new Date());
	const date = toDateKey(input.value) ?? today;
	return date > today ? today : date;
}

/**
 * One dialog for every change: the status, the stars, the date it happened
 * (the completion date of a completed title) and a text. The text is the
 * review of a finish, the reason for a new status, or else a comment.
 */
export class EditModal extends Modal {
	private status: Status;
	private rating: number | null;
	private again = false;
	private dateTouched = false;
	private date: HTMLInputElement | null = null;
	private text: HTMLTextAreaElement | null = null;
	private chips: HTMLElement | null = null;
	private againRow: HTMLElement | null = null;
	private starsEl: HTMLElement | null = null;

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
		preset: Status | null = null,
	) {
		super(app);
		this.status = preset ?? item.status;
		this.rating = item.rating;
	}

	onOpen(): void {
		this.modalEl.addClass("mq-modal", "mq-sheet");
		const root = this.contentEl;
		const head = root.createDiv({ cls: "mq-sheet-head" });
		const src = this.plugin.coverSrc(this.item);
		const cover = head.createDiv({ cls: ["mq-sheet-cover", `mq-cover-${this.item.category}`] });
		if (src) cover.createEl("img", { attr: { src, alt: "" } });
		else {
			cover.addClass("is-placeholder");
			cover.setCssProps({ "--mq-hue": String(hueOf(this.item.title)) });
			cover.createDiv({ cls: "mq-cover-initials", text: initials(this.item.title) });
		}
		const name = head.createDiv({ cls: "mq-sheet-name" });
		name.createDiv({ cls: "mq-sheet-title", text: this.item.title });
		const sub = [this.item.year ? String(this.item.year) : "", this.item.creator].filter(Boolean).join(" · ");
		if (sub) name.createDiv({ cls: "mq-muted", text: sub });

		this.chips = root.createDiv({ cls: "mq-sheet-statuses", attr: { role: "radiogroup", "aria-label": "Status" } });

		const row = root.createDiv({ cls: "mq-sheet-row" });
		const dateWrap = row.createEl("label", { cls: "mq-sheet-date" });
		this.date = dateWrap.createEl("input", { attr: { type: "date", "aria-label": "Date", max: dateKey(new Date()) } });
		this.date.addEventListener("input", () => (this.dateTouched = true));
		const stars = row.createDiv({ cls: "mq-stars-input", attr: { role: "group", "aria-label": "Rating" } });
		this.starsEl = stars;
		const drawStars = () => {
			stars.empty();
			for (let n = 1; n <= 5; n++) {
				const star = stars.createEl("button", {
					cls: ["mq-star", "clickable-icon", n <= (this.rating ?? 0) ? "is-on" : "is-off"],
					attr: { "aria-label": `${n} of 5`, type: "button" },
				});
				setIcon(star, "star");
				star.addEventListener("click", () => {
					this.rating = this.rating === n ? null : n;
					drawStars();
				});
			}
		};
		drawStars();

		this.againRow = root.createEl("label", { cls: "mq-sheet-again" });
		const again = this.againRow.createEl("input", { attr: { type: "checkbox" } });
		this.againRow.createSpan({ text: `${finishedWord(this.item.category)} again` });
		again.addEventListener("change", () => {
			this.again = again.checked;
			this.refresh();
		});

		this.text = root.createEl("textarea", { cls: "mq-sheet-text", attr: { rows: "3" } });
		this.text.addEventListener("input", () => this.text?.removeClass("mq-invalid"));
		const foot = root.createDiv({ cls: "mq-sheet-foot" });
		foot.createSpan({ cls: "mq-sheet-keys", text: "↵ save · ⇧↵ new line" });
		const button = foot.createEl("button", { cls: "mod-cta", text: "Save", attr: { type: "button" } });
		button.addEventListener("click", () => this.submit());
		saveOnEnter(this.modalEl, () => this.submit());
		this.refresh();
		window.setTimeout(() => this.text?.focus(), 0);
	}

	/** Chips, the date's default, the rewatch option and the text's hint follow the chosen status. */
	private refresh(): void {
		const { chips, date, text, againRow } = this;
		if (!chips || !date || !text || !againRow) return;
		chips.empty();
		for (const s of STATUSES) {
			const on = s === this.status;
			const chip = chips.createEl("button", {
				cls: ["mq-sheet-status", `mq-status-${s}`, on ? "is-active" : ""],
				attr: { type: "button", role: "radio", "aria-checked": String(on), title: statusHint(s, this.item.category) },
			});
			setIcon(chip.createSpan({ cls: "mq-status-icon" }), STATUS_ICON[s]);
			chip.createSpan({ text: statusLabel(s, this.item.category) });
			chip.addEventListener("click", () => {
				this.status = s;
				this.refresh();
			});
		}
		// Nothing to rate before you have seen it.
		this.starsEl?.toggleClass("is-hidden", this.status === "backlog" || this.status === "want");
		const done = this.status === "done";
		const editingFinish = done && this.item.status === "done" && !this.again;
		againRow.toggleClass("is-hidden", !(done && this.item.status === "done"));
		if (!this.dateTouched) date.value = editingFinish && this.item.finished ? this.item.finished : dateKey(new Date());
		const changing = this.status !== this.item.status;
		text.placeholder = done && (!editingFinish) ? "Review (optional)" : changing ? "Reason" : "Comment (optional)";
	}

	private submit(): void {
		const { date, text } = this;
		if (!date || !text) return;
		const changing = this.status !== this.item.status && this.status !== "done";
		const review = this.status === "done" && (this.item.status !== "done" || this.again);
		if (text.value.trim() && !review && !this.plugin.settings.activity.enabled)
			new Notice("Marquee: activity bubbles are off, so the text is not saved. Turn them on in the settings.");
		else if (changing && !text.value.trim()) {
			text.addClass("mq-invalid");
			text.focus();
			new Notice("Write a reason first.");
			return;
		}
		this.close();
		void this.plugin.edit(this.item, {
			status: this.status,
			date: chosenDate(date),
			rating: this.status === "backlog" || this.status === "want" ? this.item.rating : this.rating,
			text: text.value,
			again: this.again,
			dateSet: this.dateTouched,
		});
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
