import {
	PluginSettingTab,
	Setting,
	type App,
	type SettingDefinitionItem,
} from "obsidian";
import { cleanFolder, DEFAULT_ACTIVITY, parseProperties } from "./config.ts";
import { CATEGORIES, CATEGORY_INFO, VIEWS, type Category } from "./model.ts";
import type Marquee from "./main.ts";

const FOLDER_DESC =
	"New titles go here. Marquee shows every note with a title category (or a media property), wherever it is.";
const EXTRA_DESC =
	"Notes in these folders count as this category even without a category or media property, for example an existing book collection. One folder per line.";
const LAYOUT_DESC =
	"Flat: Films/dune.md. Package: Films/20261212-dune/20261212-dune.md, a folder per title for its cover and notes.";
const PROPS_DESC =
	"One key: value per line, added as text to every new title note. For vault rules, for example type: note. Leave empty if you do not need it.";
const TEMPLATE_DESC =
	"A note copied into every new title, properties and text, before Marquee adds its own properties. Placeholders: {{date}}, {{time}}, {{title}}, {{media}}, {{category}}, {{creator}}, {{folder}}, {{folderUrl}}, {{parent}}, {{parentName}}. Leave empty for a plain note.";
const ACTIVITY_DESC =
	"When Marquee adds a title, changes its status, finishes it or counts an episode, it adds a dated bubble to the note's Activity section, in the Bubble Vault format. Off: Marquee only changes properties.";
const AUTHOR_DESC = "The name on bubbles Marquee writes for you.";
const LANGUAGE_DESC = "Language of the bubble text and day headers.";
const CALLOUT_DESC = "Callout names for a day and a bubble. Change them only when your vault uses other names.";
const LOOKUP_DESC =
	"Adds Find cover, which searches iTunes, TVmaze, AniList, Steam or Wikipedia (depending on the category) when you click it, and saves the image you pick in your vault. Off: Marquee never looks anything up; only a cover you set to a web address is loaded from there.";

/**
 * Obsidian 1.13 and later render the tab from getSettingDefinitions(), which
 * also puts every setting in the settings search; older versions call display().
 */
export class MarqueeSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: Marquee,
	) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: "group",
				heading: "Categories",
				items: CATEGORIES.map((c) => ({
					name: CATEGORY_INFO[c].label,
					desc: FOLDER_DESC,
					render: (s: Setting) => this.categoryRow(s, c),
				})),
			},
			{
				type: "group",
				heading: "Existing notes",
				items: CATEGORIES.map((c) => ({
					name: `${CATEGORY_INFO[c].label}: also read from`,
					desc: EXTRA_DESC,
					render: (s: Setting) => this.extraRow(s, c),
				})),
			},
			{
				type: "group",
				heading: "New notes",
				items: [
					{
						name: "Note layout",
						desc: LAYOUT_DESC,
						render: (s) => this.layoutRow(s),
					},
					{
						name: "Properties for new notes",
						desc: PROPS_DESC,
						render: (s) => this.propertiesRow(s),
					},
					{ name: "Template for new notes", desc: TEMPLATE_DESC, render: (s) => this.templateRow(s) },
				],
			},
			{
				type: "group",
				heading: "Cockpit",
				items: [
					{ name: "Default view", render: (s) => this.viewRow(s) },
					{
						name: "Online cover lookup",
						desc: LOOKUP_DESC,
						render: (s) => this.lookupRow(s),
					},
				],
			},
			{
				type: "group",
				heading: "Activity",
				items: [
					{ name: "Write activity bubbles", desc: ACTIVITY_DESC, render: (s) => this.activityRow(s) },
					{ name: "Author", desc: AUTHOR_DESC, render: (s) => this.authorRow(s) },
					{ name: "Language", desc: LANGUAGE_DESC, render: (s) => this.languageRow(s) },
					{ name: "Callouts", desc: CALLOUT_DESC, render: (s) => this.calloutRow(s) },
				],
			},
		];
	}

	/** Before Obsidian 1.13 only. */
	display(): void {
		const el = this.containerEl;
		el.empty();
		new Setting(el).setName("Categories").setHeading();
		for (const c of CATEGORIES)
			this.categoryRow(
				new Setting(el).setName(CATEGORY_INFO[c].label).setDesc(FOLDER_DESC),
				c,
			);
		new Setting(el).setName("Existing notes").setHeading();
		for (const c of CATEGORIES)
			this.extraRow(
				new Setting(el)
					.setName(`${CATEGORY_INFO[c].label}: also read from`)
					.setDesc(EXTRA_DESC),
				c,
			);
		new Setting(el).setName("New notes").setHeading();
		this.layoutRow(new Setting(el).setName("Note layout").setDesc(LAYOUT_DESC));
		this.propertiesRow(
			new Setting(el).setName("Properties for new notes").setDesc(PROPS_DESC),
		);
		this.templateRow(new Setting(el).setName("Template for new notes").setDesc(TEMPLATE_DESC));
		new Setting(el).setName("Cockpit").setHeading();
		this.viewRow(new Setting(el).setName("Default view"));
		this.lookupRow(
			new Setting(el).setName("Online cover lookup").setDesc(LOOKUP_DESC),
		);
		new Setting(el).setName("Activity").setHeading();
		this.activityRow(new Setting(el).setName("Write activity bubbles").setDesc(ACTIVITY_DESC));
		this.authorRow(new Setting(el).setName("Author").setDesc(AUTHOR_DESC));
		this.languageRow(new Setting(el).setName("Language").setDesc(LANGUAGE_DESC));
		this.calloutRow(new Setting(el).setName("Callouts").setDesc(CALLOUT_DESC));
	}

	private activityRow(s: Setting): void {
		s.addToggle((toggle) =>
			toggle.setValue(this.plugin.settings.activity.enabled).onChange(async (value) => {
				this.plugin.settings.activity.enabled = value;
				await this.plugin.saveSettings();
			}),
		);
	}

	private authorRow(s: Setting): void {
		s.addText((text) =>
			text
				.setPlaceholder(DEFAULT_ACTIVITY.author)
				.setValue(this.plugin.settings.activity.author)
				.onChange(async (value) => {
					this.plugin.settings.activity.author = value.replace(/[\r\n]+/g, " ").trim() || DEFAULT_ACTIVITY.author;
					await this.plugin.saveSettings();
				}),
		);
	}

	private languageRow(s: Setting): void {
		s.addDropdown((dropdown) =>
			dropdown
				.addOption("en", "English")
				.addOption("nl", "Nederlands")
				.setValue(this.plugin.settings.activity.language)
				.onChange(async (value) => {
					this.plugin.settings.activity.language = value === "nl" ? "nl" : "en";
					await this.plugin.saveSettings();
				}),
		);
	}

	private calloutRow(s: Setting): void {
		const activity = this.plugin.settings.activity;
		const valid = (value: string, fallback: string) => (/^[\w-]+$/.test(value.trim()) ? value.trim() : fallback);
		s.addText((text) =>
			text
				.setPlaceholder(DEFAULT_ACTIVITY.dayCallout)
				.setValue(activity.dayCallout)
				.onChange(async (value) => {
					activity.dayCallout = valid(value, DEFAULT_ACTIVITY.dayCallout);
					await this.plugin.saveSettings();
				}),
		).addText((text) =>
			text
				.setPlaceholder(DEFAULT_ACTIVITY.messageCallout)
				.setValue(activity.messageCallout)
				.onChange(async (value) => {
					activity.messageCallout = valid(value, DEFAULT_ACTIVITY.messageCallout);
					await this.plugin.saveSettings();
				}),
		);
	}

	private categoryRow(s: Setting, category: Category): void {
		const settings = this.plugin.settings.categories[category];
		s.addText((text) =>
			text
				.setPlaceholder(CATEGORY_INFO[category].defaultFolder)
				.setValue(settings.folder)
				.onChange(async (value) => {
					settings.folder =
						cleanFolder(value) || CATEGORY_INFO[category].defaultFolder;
					await this.plugin.saveSettings();
				}),
		).addToggle((toggle) =>
			toggle
				.setTooltip("Show this category")
				.setValue(settings.enabled)
				.onChange(async (value) => {
					settings.enabled = value;
					await this.plugin.saveSettings();
				}),
		);
	}

	private extraRow(s: Setting, category: Category): void {
		const settings = this.plugin.settings.categories[category];
		s.addTextArea((text) =>
			text
				.setValue(settings.extraFolders.join("\n"))
				.onChange(async (value) => {
					settings.extraFolders = value
						.split("\n")
						.map(cleanFolder)
						.filter(Boolean);
					await this.plugin.saveSettings();
				}),
		);
	}

	private layoutRow(s: Setting): void {
		s.addDropdown((dropdown) =>
			dropdown
				.addOption("flat", "Flat")
				.addOption("package", "Package")
				.setValue(this.plugin.settings.layout)
				.onChange(async (value) => {
					this.plugin.settings.layout =
						value === "package" ? "package" : "flat";
					await this.plugin.saveSettings();
				}),
		);
	}

	private propertiesRow(s: Setting): void {
		const settings = this.plugin.settings;
		s.addTextArea((text) =>
			text
				.setPlaceholder("type: note")
				.setValue(
					Object.entries(settings.extraProperties)
						.map(([k, v]) => `${k}: ${v}`)
						.join("\n"),
				)
				.onChange(async (value) => {
					settings.extraProperties = parseProperties(value);
					await this.plugin.saveSettings();
				}),
		);
	}

	private templateRow(s: Setting): void {
		s.addText((text) =>
			text
				.setPlaceholder("templates/title.md")
				.setValue(this.plugin.settings.template)
				.onChange(async (value) => {
					this.plugin.settings.template = cleanFolder(value);
					await this.plugin.saveSettings();
				}),
		);
	}

	private viewRow(s: Setting): void {
		s.addDropdown((dropdown) => {
			for (const v of VIEWS)
				dropdown.addOption(v, v[0].toUpperCase() + v.slice(1));
			dropdown
				.setValue(this.plugin.settings.defaultView)
				.onChange(async (value) => {
					this.plugin.settings.defaultView =
						VIEWS.find((v) => v === value) ?? "timeline";
					await this.plugin.saveSettings();
				});
		});
	}

	private lookupRow(s: Setting): void {
		s.addToggle((toggle) =>
			toggle
				.setValue(this.plugin.settings.coverLookup)
				.onChange(async (value) => {
					this.plugin.settings.coverLookup = value;
					await this.plugin.saveSettings();
				}),
		);
	}
}
