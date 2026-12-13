import assert from "node:assert/strict";
import { test } from "node:test";
import { activityText, addBubble, longDate, type ActivityFormat, type Bubble } from "../src/activity.ts";
import { applyFinish, toTitle } from "../src/model.ts";

const en: ActivityFormat = { dayCallout: "activity-day", messageCallout: "activity-message", language: "en" };
const nl: ActivityFormat = { ...en, language: "nl" };
const bubble = (date: string, text: string, time: string | null = "21:40"): Bubble => ({
	date,
	time,
	author: "Alex",
	text,
	source: "Marquee",
});

test("day headers in English and Dutch", () => {
	assert.equal(longDate("2026-12-02", "en"), "Wednesday 2 December 2026");
	assert.equal(longDate("2026-11-21", "nl"), "Zaterdag 21 november 2026");
	assert.ok(addBubble("", bubble("2026-11-21", "Gekeken."), nl).includes("> [!activity-day|2026-11-21] Zaterdag 21 november 2026"));
});

test("a note without Activity gets the section at the end; the rest stays", () => {
	const note = "---\nmedia: film\n---\n\n# Dune\n\nSome text.\n";
	const out = addBubble(note, bubble("2026-12-02", "Watched. ★★★★"), en);
	assert.ok(out.startsWith("---\nmedia: film\n---\n\n# Dune\n\nSome text.\n\n## Activity\n\n"));
	assert.ok(out.includes("> [!activity-day|2026-12-02] Wednesday 2 December 2026\n\n> [!activity-message|human] Alex\n> Watched. ★★★★\n>\n> *21:40 · Alex · Marquee*"));
});

test("bubbles go in date order: same day at its end, an older day before later ones", () => {
	let note = "# Dune\n\n## Activity\n";
	note = addBubble(note, bubble("2026-12-05", "Third"), en);
	note = addBubble(note, bubble("2026-12-01", "First", null), en);
	note = addBubble(note, bubble("2026-12-05", "Fourth"), en);
	note = addBubble(note, bubble("2026-12-03", "Second"), en);
	const order = ["First", "Second", "Third", "Fourth"].map((w) => note.indexOf(`> ${w}`));
	assert.deepEqual([...order].sort((a, b) => a - b), order);
	assert.equal((note.match(/activity-day\|2026-12-05/g) ?? []).length, 1);
	assert.ok(note.includes("> *— · Alex · Marquee*"));
});

test("text after the Activity section is not moved", () => {
	const note = "# X\n\n## Activity\n\n> [!activity-day|2026-12-01] Tuesday 1 December 2026\n\n## Later\n\nkeep\n";
	const out = addBubble(note, bubble("2026-12-09", "New"), en);
	assert.ok(out.indexOf("> New") < out.indexOf("## Later"));
	assert.ok(out.endsWith("## Later\n\nkeep\n"));
});

test("what Marquee says", () => {
	assert.equal(activityText({ kind: "added", status: "want" }, "film", "en"), "Added to the list: want to watch.");
	assert.equal(activityText({ kind: "added", status: "want" }, "film", "nl"), "Op de lijst gezet: wil kijken.");
	assert.equal(
		activityText({ kind: "finished", again: false, rating: 4.5, review: "Great." }, "book", "en"),
		"Read. ★★★★½\n\n**Review:** Great.",
	);
	assert.equal(activityText({ kind: "episode", season: 2, episode: 5 }, "series", "nl"), "S2E5 gekeken.");
	assert.equal(activityText({ kind: "status", status: "active", reason: "" }, "game", "en"), "Status: playing.");
	assert.equal(
		activityText({ kind: "status", status: "dropped", reason: " Lost interest. " }, "series", "nl"),
		"Status: gestopt.\n\n**Reden:** Lost interest.",
	);
});

test("a review is kept as the note's own words", () => {
	const fm: Record<string, unknown> = { media: "film", title: "Dune" };
	applyFinish(fm, "2026-12-02", 5, "  Loved it.  ");
	assert.equal(fm.review, "Loved it.");
	const title = toTitle("Dune.md", { ...fm, verdict: "S-tier", added: "2026-11-01" });
	assert.equal(title?.review, "Loved it.");
	assert.equal(title?.verdict, "S-tier");
	assert.equal(title?.added, "2026-11-01");
});

test("code fences: a # line or a sample Activity heading in code is left alone", () => {
	const fenceInSection = "## Activity\n\n```bash\n# comment\necho\n```\n";
	const out = addBubble(fenceInSection, bubble("2026-12-02", "New"), en);
	assert.ok(out.startsWith("## Activity\n\n```bash\n# comment\necho\n```\n"));
	assert.ok(out.indexOf("> New") > out.indexOf("echo\n```"));
	const sample = "# Help\n\n```markdown\n## Activity\n```\n\nText.\n";
	const out2 = addBubble(sample, bubble("2026-12-02", "New"), en);
	assert.ok(out2.startsWith(sample.trimEnd()));
	assert.equal((out2.match(/^## Activity$/gm) ?? []).length, 2);
	assert.ok(out2.indexOf("> New") > out2.indexOf("Text."));
});

test("an empty note starts with the heading; an older day goes before the nearest later one", () => {
	assert.ok(addBubble("", bubble("2026-12-02", "A"), en).startsWith("## Activity\n"));
	let note = "## Activity\n\n> [!activity-day|2026-12-05] Saturday 5 December 2026\n\n> x\n\n> [!activity-day|2026-12-01] Tuesday 1 December 2026\n\n> y\n";
	note = addBubble(note, bubble("2026-12-03", "Mid"), en);
	assert.ok(note.indexOf("> Mid") < note.indexOf("2026-12-05]"));
});

test("an unclosed fence does not swallow the bubble or later headings", () => {
	const note = "## Activity\n\n> [!activity-day|2026-12-02] Wednesday 2 December 2026\n\n```\nfoo\n\n## Notes\n\nkeep\n";
	const out = addBubble(note, bubble("2026-12-02", "Same day"), en);
	assert.ok(out.indexOf("> Same day") < out.indexOf("## Notes"));
	assert.ok(out.endsWith("## Notes\n\nkeep\n"));
});

test("waiting: wants to go on, the next part is not out yet", () => {
	assert.equal(activityText({ kind: "status", status: "waiting", reason: "" }, "series", "nl"), "Status: wacht op nieuwe afleveringen.");
	assert.equal(activityText({ kind: "status", status: "waiting", reason: "" }, "book", "en"), "Status: waiting for the next book.");
	assert.equal(toTitle("x.md", { media: "anime", status: "wacht op vervolg" })?.status, "waiting");
	assert.equal(toTitle("x.md", { media: "series", status: "hiatus" })?.status, "waiting");
});

test("a tip added to the backlog", () => {
	assert.equal(activityText({ kind: "added", status: "backlog" }, "film", "nl"), "Op de backlog gezet.");
	assert.equal(activityText({ kind: "status", status: "backlog", reason: "" }, "series", "en"), "Status: backlog.");
});

test("a comment is the text itself", () => {
	assert.equal(activityText({ kind: "comment", text: "  Season 2 trailer is out.  " }, "series", "nl"), "Season 2 trailer is out.");
});
