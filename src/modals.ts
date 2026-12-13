import { Modal, Notice, Platform, Setting, setIcon, type App } from "obsidian";
import { findCovers } from "./covers.ts";
import {
	CATEGORY_INFO,
	dateKey,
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

/** Finish: the date (today by default) and an optional rating of one to five stars. */
export class FinishModal extends Modal {
	private date = dateKey(new Date());
	private stars: number | null;
	private review = "";

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
	) {
		super(app);
		this.stars = item.rating;
	}

	onOpen(): void {
		this.modalEl.addClass("mq-modal");
		this.setTitle(`Finish ${this.item.title}`);
		const { contentEl } = this;
		new Setting(contentEl).setName("Date").addText((text) => {
			text.inputEl.type = "date";
			text.setValue(this.date).onChange((value) => {
				this.date = toDateKey(value) ?? this.date;
			});
		});
		const rating = new Setting(contentEl).setName("Rating");
		const stars = rating.controlEl.createDiv({ cls: "mq-stars-input" });
		const draw = () => {
			stars.empty();
			for (let n = 1; n <= 5; n++) {
				const star = stars.createEl("button", {
					cls: [
						"mq-star",
						"clickable-icon",
						n <= (this.stars ?? 0) ? "is-on" : "is-off",
					],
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
		new Setting(contentEl)
			.setName("Review")
			.setClass("mq-setting-stacked")
			.setDesc("Optional. Your own words; shown on the title card.")
			.addTextArea((text) => {
				text.inputEl.rows = 3;
				text.inputEl.addClass("mq-review-input");
				text.setPlaceholder("What did you think?").onChange((value) => {
					this.review = value;
				});
			});
		new Setting(contentEl)
			.setDesc("Enter saves; Shift+Enter starts a new line.")
			.addButton((button) =>
				button.setButtonText("Finish").setCta().onClick(() => this.submit()),
			);
		saveOnEnter(this.modalEl, () => this.submit());
	}

	private submit(): void {
		this.close();
		void this.plugin.finish(this.item, this.date, this.stars, this.review);
	}
}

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

/** A new status with the reason for it; the reason goes into the activity bubble. */
export class StatusModal extends Modal {
	private reason = "";

	constructor(
		app: App,
		private readonly plugin: Marquee,
		private readonly item: Title,
		private readonly status: Status,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("mq-modal");
		this.setTitle(`${this.item.title}: ${statusLabel(this.status, this.item.category).toLowerCase()}`);
		const { contentEl } = this;
		contentEl.createDiv({ cls: "mq-muted mq-status-hint", text: statusHint(this.status, this.item.category) });
		let input: HTMLTextAreaElement | null = null;
		new Setting(contentEl)
			.setName("Reason")
			.setClass("mq-setting-stacked")
			.setDesc("Why? It is saved as a bubble in the note.")
			.addTextArea((text) => {
				input = text.inputEl;
				text.inputEl.rows = 3;
				text.inputEl.addClass("mq-review-input");
				text.setPlaceholder("For example: lost interest after season 1").onChange((value) => {
					this.reason = value;
					input?.removeClass("mq-invalid");
				});
			});
		new Setting(contentEl)
			.setDesc("Enter saves; Shift+Enter starts a new line.")
			.addButton((button) =>
				button.setButtonText("Save").setCta().onClick(() => this.submit(input)),
			);
		saveOnEnter(this.modalEl, () => this.submit(input));
		window.setTimeout(() => input?.focus(), 0);
	}

	private submit(input: HTMLTextAreaElement | null): void {
		if (!this.reason.trim()) {
			input?.addClass("mq-invalid");
			input?.focus();
			new Notice("Give a reason first.");
			return;
		}
		this.close();
		void this.plugin.setStatus(this.item, this.status, this.reason);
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
