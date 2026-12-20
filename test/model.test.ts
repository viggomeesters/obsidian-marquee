import assert from "node:assert/strict";
import { test } from "node:test";
import {
	folderCategory,
	normalizeSettings,
	parseProperties,
} from "../src/config.ts";
import {
	applyEdit,
	categoryOfRecord,
	eventProperties,
	noteCategory,
	recordCategory,
	titleBody,
	CATEGORIES,
	correctFinish,
	STATUSES,
	statusHint,
	statusLabel,
	applyFinish,
	applyNextEpisode,
	applyStatus,
	filterRows,
	initials,
	newTitlePath,
	parseEmbed,
	parseUri,
	progressText,
	shelf,
	shortDate,
	slugify,
	sortRows,
	timeline,
	toTitle,
	youtubeId,
	type Frontmatter,
} from "../src/model.ts";

test("a note with media is a title; one without is not", () => {
	assert.equal(toTitle("a.md", { title: "Dune" }), null);
	const t = toTitle("Films/dune.md", {
		media: "movie",
		title: "Dune",
		director: "Denis Villeneuve",
		rating: 4,
	});
	assert.equal(t?.category, "film");
	assert.equal(t?.creator, "Denis Villeneuve");
	assert.equal(t?.status, "backlog"); // no status yet: a tip, not chosen
	assert.equal(t?.rating, 4);
});

test("existing book notes read through aliases and a folder category", () => {
	const fm = {
		title: "Reaper",
		author: "Will Wight",
		reading_status: "read",
		finished_date: "2026-09-01",
		cover: "../covers/r.png",
	};
	const t = toTitle("books/r.md", fm, "book");
	assert.equal(t?.category, "book");
	assert.equal(t?.status, "done");
	assert.equal(t?.finished, "2026-09-01");
	assert.equal(t?.creator, "Will Wight");
	assert.equal(t?.cover, "../covers/r.png");
	assert.equal(
		toTitle("books/x.md", { reading_status: "to-read" }, "book")?.status,
		"want",
	);
});

test("a finished date without a status means done; a title falls back to the file name", () => {
	const t = toTitle("Anime/20261212-dr-stone/20261212-dr-stone.md", {
		media: "anime",
		finished: "2026-12-10",
	});
	assert.equal(t?.status, "done");
	assert.equal(t?.title, "dr stone");
});

test("finishing twice keeps both dates", () => {
	const fm: Frontmatter = {
		media: "film",
		status: "done",
		finished: "2025-03-10",
	};
	applyFinish(fm, "2026-12-01", 5);
	assert.deepEqual(fm.finished_log, ["2025-03-10", "2026-12-01"]);
	assert.equal(fm.finished, "2026-12-01");
	assert.equal(fm.rating, 5);
	const t = toTitle("x.md", fm);
	assert.equal(
		timeline(t ? [t] : []).years.flatMap((y) => y.entries).length,
		2,
	);
});

test("finishing a book writes its own vocabulary", () => {
	const fm: Frontmatter = { reading_status: "reading", finished_date: null };
	applyFinish(fm, "2026-12-12", null);
	assert.equal(fm.reading_status, "read");
	assert.equal(fm.finished_date, "2026-12-12");
	assert.equal("status" in fm, false);
	assert.equal("rating" in fm, false);
});

test("starting sets started once; next episode starts a title", () => {
	const fm: Frontmatter = { media: "series", status: "want" };
	assert.equal(applyNextEpisode(fm, "2026-12-12"), 1);
	assert.equal(fm.status, "active");
	assert.equal(fm.started, "2026-12-12");
	assert.equal(fm.season, 1);
	applyStatus(fm, "active", "2026-12-20");
	assert.equal(fm.started, "2026-12-12");
	assert.equal(applyNextEpisode(fm, "2026-12-13"), 2);
});

test("timeline: newest first, grouped by year, undated done titles apart", () => {
	const titles = [
		toTitle("a.md", { media: "book", title: "A", finished: "2026-11-20" }),
		toTitle("b.md", { media: "book", title: "B", finished: "2026-12-10" }),
		toTitle("c.md", { media: "book", title: "C", finished: "2025-01-02" }),
		toTitle("d.md", { media: "book", title: "D", status: "read" }),
		toTitle("e.md", { media: "book", title: "E", status: "reading" }),
	].filter((t) => t !== null);
	const { years, undated } = timeline(titles);
	assert.deepEqual(
		years.map((y) => y.year),
		["2026", "2025"],
	);
	assert.deepEqual(
		years[0].entries.map((e) => e.title.title),
		["B", "A"],
	);
	assert.deepEqual(
		undated.map((t) => t.title),
		["D"],
	);
	assert.equal(shortDate("2026-12-10"), "10 Dec");
});

test("shelf groups by status in life-cycle order; names are short", () => {
	const titles = [
		toTitle("a.md", { media: "anime", title: "A", status: "want" }),
		toTitle("b.md", { media: "anime", title: "B", status: "watching" }),
		toTitle("c.md", { media: "anime", title: "C", status: "on-hold" }),
	].filter((t) => t !== null);
	assert.deepEqual(
		shelf(titles).map((g) => g.status),
		["want", "active", "paused"],
	);
	assert.deepEqual(
		STATUSES.map((s) => statusLabel(s, "book")),
		["Backlog", "To read", "Reading", "Waiting", "Paused", "Completed", "Dropped"],
	);
	assert.match(statusHint("waiting", "series"), /new episodes/);
});

test("table: sort keeps empty values last, filter matches every word", () => {
	const titles = [
		toTitle("a.md", { media: "film", title: "Alpha", rating: 3 }),
		toTitle("b.md", { media: "film", title: "Beta" }),
		toTitle("c.md", {
			media: "film",
			title: "Gamma",
			rating: 5,
			platform: "Netflix",
		}),
	].filter((t) => t !== null);
	assert.deepEqual(
		sortRows(titles, "rating", true).map((t) => t.title),
		["Gamma", "Alpha", "Beta"],
	);
	assert.deepEqual(
		sortRows(titles, "rating", false).map((t) => t.title),
		["Alpha", "Gamma", "Beta"],
	);
	assert.deepEqual(
		filterRows(titles, "gam netf", "all").map((t) => t.title),
		["Gamma"],
	);
	assert.deepEqual(filterRows(titles, "", "done").length, 0);
});

test("paths, slugs and placeholders", () => {
	assert.equal(slugify("Dr. Stone: New World"), "dr-stone-new-world");
	assert.equal(slugify("Amélie"), "amelie");
	assert.equal(slugify("!!!"), "untitled");
	assert.equal(
		newTitlePath("dossiers/anime/", "Dr. Stone", "2026-12-12", "package"),
		"dossiers/anime/20261212-dr-stone/20261212-dr-stone.md",
	);
	assert.equal(newTitlePath("", "Dune", "2026-12-12", "flat"), "dune.md");
	assert.equal(initials("Dr. Stone"), "DS");
	assert.equal(initials("1917"), "1");
	assert.equal(
		progressText({
			...toTitle("a.md", { media: "series", season: 2, episode: 5 })!,
		}),
		"S2 · E5",
	);
});

test("youtube ids from common links", () => {
	assert.equal(
		youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10"),
		"dQw4w9WgXcQ",
	);
	assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
	assert.equal(youtubeId("https://example.com"), null);
});

test("embed options and URI", () => {
	assert.deepEqual(parseEmbed("category: anime\nview: timeline\nlimit: 5"), {
		category: "anime",
		view: "timeline",
		limit: 5,
		card: false,
	});
	assert.deepEqual(parseEmbed("view: nope"), {
		category: null,
		view: null,
		limit: null,
		card: false,
	});
	assert.equal(parseEmbed("show: title").card, true);
	assert.deepEqual(parseUri({}), { kind: "open", category: null });
	assert.equal(parseUri({ title: "Dune" }).kind, "error");
	const add = parseUri({ title: " Dune ", media: "movie", status: "watched" });
	assert.deepEqual(add, {
		kind: "add",
		add: { title: "Dune", category: "film", status: "done", creator: "" },
	});
});

test("settings repair and folder categories", () => {
	const s = normalizeSettings({
		layout: "package",
		categories: { book: { extraFolders: ["/books/lib/", 3] } },
		coverLookup: "yes",
	});
	assert.equal(s.layout, "package");
	assert.equal(s.coverLookup, false);
	assert.deepEqual(s.categories.book.extraFolders, ["books/lib"]);
	assert.equal(s.categories.film.folder, "Marquee/Films");
	assert.equal(folderCategory("books/lib/x.md", s), "book");
	assert.equal(folderCategory("books/libx.md", s), null);
	assert.deepEqual(parseProperties("type: note\nbad line\nx:"), {
		type: "note",
	});
});

test("reading and writing use the same alias; unrelated properties stay", () => {
	const evergreen: Frontmatter = { status: "evergreen", reading_status: "read", finished_date: "2025-05-01" };
	assert.equal(toTitle("b.md", evergreen, "book")?.status, "done");
	applyFinish(evergreen, "2026-12-12", null);
	assert.equal(evergreen.status, "evergreen");
	assert.equal(evergreen.reading_status, "read");
	assert.deepEqual(evergreen.finished_log, ["2025-05-01", "2026-12-12"]);
	assert.equal(evergreen.finished_date, "2026-12-12");
	assert.equal("finished" in evergreen, false);

	const template: Frontmatter = { status: null, reading_status: "to-read", finished: null, finished_date: "2024-03-01" };
	applyStatus(template, "active", "2026-12-12");
	assert.equal(template.reading_status, "reading");
	assert.equal(template.status, null);
	applyFinish(template, "2026-12-12", null);
	assert.deepEqual(template.finished_log, ["2024-03-01", "2026-12-12"]);
	assert.equal(template.finished, null);

	const flag: Frontmatter = { media: "game", completed: false };
	applyFinish(flag, "2026-12-12", 4);
	assert.equal(flag.completed, false);
	assert.equal(flag.finished, "2026-12-12");
});

test("a Date from YAML keeps its local day", () => {
	assert.equal(toTitle("x.md", { media: "film", finished: new Date(2026, 11, 12, 0, 30) })?.finished, "2026-12-12");
});

test("templates: values fill in after parsing, so no title can break the YAML", async () => {
	const { fillTemplate } = await import("../src/template.ts");
	const { parse } = await import("yaml");
	const values = {
		date: "2026-12-12",
		time: "20:40",
		title: 'Dune: Part "Two", #1 - *yes*',
		media: "anime",
		category: "Anime",
		creator: "",
		folder: "dossiers/anime/20261212-dune",
		folderUrl: "file:///v/dossiers/anime/20261212-dune",
		parent: "dossiers/anime",
		parentName: "anime",
	};
	const template =
		"---\ncreated: {{date}}\nsource: \"{{folder}}\"\nname: {{title}}\nlabel: {{title}} ({{date}})\ntags: [{{title}}, x]\ncssclasses: [a, b]\n---\n\n# {{title}}\n- [[{{parent}}/{{parentName}}|Back]]\n";
	const filled = fillTemplate(template, values, parse);
	assert.deepEqual(filled.properties, {
		created: "2026-12-12",
		source: "dossiers/anime/20261212-dune",
		name: values.title,
		label: `${values.title} (2026-12-12)`,
		tags: [values.title, "x"],
		cssclasses: ["a", "b"],
	});
	assert.equal(filled.body, `\n# ${values.title}\n- [[dossiers/anime/anime|Back]]\n`);
	assert.throws(() => fillTemplate("---\na: [\n---\n", values, parse));
	assert.deepEqual(fillTemplate("no properties {{title}}", values, parse), { properties: {}, body: `no properties ${values.title}` });
});

test("cover candidates: exact names first", async () => {
	const { rankCovers } = await import("../src/model.ts");
	const c = (label: string) => ({ url: label, thumb: label, label });
	const ranked = rankCovers([c("Epic Odysseys 10-Movie Collection · Christopher Nolan · 2014"), c("Interstellar · Christopher Nolan · 2014"), c("Wikipedia · 2014 film by Christopher Nolan")], "Interstellar");
	assert.deepEqual(ranked.map((r) => r.label.slice(0, 12)), ["Interstellar", "Wikipedia · ", "Epic Odyssey"]);
});

test("cover names: exact match ignores case and punctuation", async () => {
	const { sameName } = await import("../src/model.ts");
	assert.equal(sameName("Interstellar · Christopher Nolan · 2014", "interstellar"), true);
	assert.equal(sameName("Ring of Fire (IMAX) · 2012", "Inception"), false);
	assert.equal(sameName("Se7en", "Se7en"), true);
});

test("backlog: tips go there first; to watch is the picked list", () => {
	assert.equal(toTitle("x.md", { media: "film", status: "backlog" })?.status, "backlog");
	assert.equal(toTitle("x.md", { media: "film", status: "wishlist" })?.status, "backlog");
	assert.equal(toTitle("x.md", { media: "film", status: "to watch" })?.status, "want");
	assert.equal(parseUri({ title: "Dune", media: "film" }).kind === "add" && (parseUri({ title: "Dune", media: "film" }) as { add: { status: string } }).add.status, "backlog");
});

test("edit: status, stars, date and comment in one go", () => {
	const base = { media: "film", title: "Dune", status: "done", finished: "2026-11-20", rating: 3 };
	const before = toTitle("d.md", base)!;
	// Same status, other date and stars, a comment: a corrected date, a rating and a comment.
	let fm: Record<string, unknown> = { ...base };
	let events = applyEdit(fm, before, { status: "done", date: "2026-11-21", rating: 5, text: "Still great.", again: false, dateSet: true });
	assert.deepEqual(events.map((e) => e.kind), ["corrected", "rating", "comment"]);
	assert.equal(fm.finished, "2026-11-21");
	assert.equal(fm.rating, 5);
	// A rewatch keeps both dates; the text is the review.
	fm = { ...base };
	events = applyEdit(fm, before, { status: "done", date: "2026-12-01", rating: 4, text: "Better the second time.", again: true, dateSet: true });
	assert.deepEqual(events.map((e) => e.kind), ["finished"]);
	assert.deepEqual(fm.finished_log, ["2026-11-20", "2026-12-01"]);
	assert.equal(fm.review, "Better the second time.");
	// A new status: the text is the reason.
	const want = toTitle("w.md", { media: "film", title: "W", status: "backlog" })!;
	fm = { media: "film", title: "W", status: "backlog" };
	events = applyEdit(fm, want, { status: "want", date: "2026-12-13", rating: null, text: "Friend says it is great", again: false, dateSet: true });
	assert.deepEqual(events, [{ kind: "status", status: "want", reason: "Friend says it is great" }]);
	// Nothing changed: no events.
	assert.deepEqual(applyEdit({ ...base }, before, { status: "done", date: "2026-11-20", rating: 3, text: " ", again: false, dateSet: true }), []);
});

test("edit: a date filled in by the dialog never rewrites a completion date", () => {
	const base = { media: "film", title: "X", status: "done", rating: 3 };
	const before = toTitle("x.md", base)!;
	const fm: Record<string, unknown> = { ...base };
	const events = applyEdit(fm, before, { status: "done", date: "2026-12-13", rating: 3, text: "Note", again: false, dateSet: false });
	assert.deepEqual(events.map((e) => e.kind), ["comment"]);
	assert.equal(fm.finished, undefined);
});

test("edit: watched again is a rewatch, and finished stays the latest date", () => {
	const base = { media: "film", title: "Y", status: "done", finished: "2026-11-20" };
	const before = toTitle("y.md", base)!;
	const events = applyEdit({ ...base }, before, { status: "done", date: "2026-12-01", rating: null, text: "", again: true, dateSet: true });
	assert.equal(events[0].kind === "finished" && events[0].again, true);
	const fm: Record<string, unknown> = { ...base, finished: "2026-12-01", finished_log: ["2026-11-20", "2026-12-01"] };
	correctFinish(fm, "2026-11-20", "2026-11-22");
	assert.equal(fm.finished, "2026-12-01");
	assert.deepEqual(fm.finished_log, ["2026-11-22", "2026-12-01"]);
});

// --- Bubble Vault records ---

test("a title is recognized by its event category, wherever it lives", () => {
	for (const c of CATEGORIES) assert.equal(categoryOfRecord(recordCategory(c)), c);
	const t = toTitle("anywhere/x.md", { type: "event", category: "title-film", title: "Heat" });
	assert.equal(t?.category, "film");
	// Other events in the same dossier are not titles.
	assert.equal(toTitle("dossiers/films/y.md", { type: "event", category: "source" }), null);
	assert.equal(categoryOfRecord("title-podcast"), null);
	assert.equal(categoryOfRecord("film"), null);
});

test("a note from before the category still counts, by media or by folder", () => {
	assert.equal(toTitle("a.md", { type: "note", category: "source", media: "film" })?.category, "film");
	assert.equal(toTitle("a.md", { category: "source" }, "book")?.category, "book");
	assert.equal(toTitle("a.md", { category: "source" }), null);
});

test("the category wins over media when they disagree", () => {
	assert.equal(noteCategory({ category: "title-anime", media: "series" }), "anime");
	assert.equal(noteCategory({ category: "source", media: "series" }), "series");
});

test("new titles start as an event with the fields Bubble Vault asks for", () => {
	const props = eventProperties("game", "2026-12-20", "dossiers/games/20261220-hades");
	assert.deepEqual(Object.keys(props), [
		"type",
		"category",
		"created",
		"event_date",
		"source",
		"activity_contract",
		"cssclasses",
	]);
	assert.equal(props.type, "event");
	assert.equal(props.category, "title-game");
	assert.equal(props.activity_contract, "provenance-v1");
	assert.ok((props.cssclasses as string[]).includes("vault-event"));
});

test("the body starts with the title, never with loose text", () => {
	const plain = titleBody(" Hades ", "", "dossiers/games", "file:///v/dossiers/games/x");
	assert.ok(plain.startsWith("# Hades\n\n> [!navigation|shortcuts]\n> - [[dossiers/games/games|Back]]\n> - [Finder](file:///v/dossiers/games/x)"));
	assert.ok(plain.includes("> [!event-owner]\n> **[[games]]**"));
	// No Finder link where there is no file system (mobile).
	assert.ok(!titleBody("Hades", "", "dossiers/games", "").includes("Finder"));
	// A template without a heading gets one in front of its blocks.
	assert.equal(titleBody("Hades", "\n> [!event-owner]\n", "p", ""), "# Hades\n\n> [!event-owner]\n");
	// Another heading is not the title: the title still comes first.
	assert.equal(titleBody("Hades", "# Notes\n", "p", ""), "# Hades\n\n# Notes\n");
	// A category folder at the vault root has no dossier note to link to.
	assert.equal(titleBody("Hades", "", "", ""), "# Hades\n");
	// A template that has the heading is left alone.
	assert.equal(titleBody("Hades", "# Hades\n\ntext\n", "p", ""), "# Hades\n\ntext\n");
});

test("the example template fills into a valid event note", async () => {
	const { fillTemplate } = await import("../src/template.ts");
	const { parse } = await import("yaml");
	const { readFile } = await import("node:fs/promises");
	const template = await readFile(new URL("../docs/title-template.md", import.meta.url), "utf8");
	const filled = fillTemplate(
		template,
		{
			date: "2026-12-20",
			time: "10:00",
			title: "Hades: II",
			media: "game",
			category: "Games",
			creator: "",
			folder: "dossiers/games/20261220-hades-ii",
			folderUrl: "file:///v/x",
			parent: "dossiers/games",
			parentName: "games",
		},
		parse,
	);
	assert.equal(filled.properties.type, "event");
	assert.equal(filled.properties.category, "title-game");
	assert.equal(toTitle("x.md", filled.properties as Frontmatter)?.category, "game");
	assert.ok(filled.body.trimStart().startsWith("# Hades: II"));
	assert.equal(titleBody("Hades: II", filled.body, "dossiers/games", "x"), filled.body);
});
