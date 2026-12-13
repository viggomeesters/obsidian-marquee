// Activity bubbles: a dated log at the end of a title note, free of Obsidian.
// The format is Bubble Vault's, so notes read the same with or without it:
//
//   ## Activity
//
//   > [!activity-day|2026-12-02] Wednesday 2 December 2026
//
//   > [!activity-message|human] Alex
//   > Watched. ★★★★★
//   >
//   > *21:40 · Alex · Marquee*

import { CATEGORY_INFO, type Category, type Status } from "./model.ts";

export type ActivityLanguage = "en" | "nl";

export interface ActivityFormat {
	dayCallout: string;
	messageCallout: string;
	language: ActivityLanguage;
}

export interface Bubble {
	/** YYYY-MM-DD: the day it happened, not the day it was written down. */
	date: string;
	/** HH:MM, or null when the time is not known (shown as —). */
	time: string | null;
	author: string;
	text: string;
	source: string;
}

const HEADING = "## Activity";

const DAYS = {
	en: [
		"Sunday",
		"Monday",
		"Tuesday",
		"Wednesday",
		"Thursday",
		"Friday",
		"Saturday",
	],
	nl: [
		"Zondag",
		"Maandag",
		"Dinsdag",
		"Woensdag",
		"Donderdag",
		"Vrijdag",
		"Zaterdag",
	],
};
const MONTHS = {
	en: [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	],
	nl: [
		"januari",
		"februari",
		"maart",
		"april",
		"mei",
		"juni",
		"juli",
		"augustus",
		"september",
		"oktober",
		"november",
		"december",
	],
};

/** "Wednesday 2 December 2026" / "Woensdag 2 december 2026". */
export function longDate(date: string, language: ActivityLanguage): string {
	const [y, m, d] = date.split("-").map(Number);
	const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
	return `${DAYS[language][weekday]} ${d} ${MONTHS[language][m - 1]} ${y}`;
}

export function dayHeader(date: string, format: ActivityFormat): string {
	return `> [!${format.dayCallout}|${date}] ${longDate(date, format.language)}`;
}

/** One bubble as callout lines; blank lines in the text stay inside it. */
export function bubbleLines(bubble: Bubble, format: ActivityFormat): string[] {
	const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
	const lines = [`> [!${format.messageCallout}|human] ${clean(bubble.author)}`];
	for (const line of bubble.text.trim().split(/\r?\n/))
		lines.push(line.trim() ? `> ${line.trimEnd()}` : ">");
	lines.push(
		">",
		`> *${bubble.time ?? "—"} · ${clean(bubble.author)} · ${clean(bubble.source)}*`,
	);
	return lines;
}

const DAY_LINE = /^> \[!([\w-]+)\|(\d{4}-\d{2}-\d{2})\]/;

/** For each line, whether it is inside (or opens or closes) a ``` or ~~~ code fence. */
function fenced(lines: string[]): boolean[] {
	const result: boolean[] = [];
	let fence: string | null = null;
	let opener = -1;
	for (const [i, line] of lines.entries()) {
		const match = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
		if (fence === null) {
			if (match) {
				fence = match[1];
				opener = i;
			}
			result.push(match !== null);
			continue;
		}
		if (match && match[1][0] === fence[0] && match[1].length >= fence.length && line.trim() === match[1])
			fence = null;
		result.push(true);
	}
	// A fence never closed is a typo, not code: treat its lines as text, so a
	// bubble never disappears into it and later headings still count.
	if (fence !== null) for (let i = opener; i < result.length; i++) result[i] = false;
	return result;
}

/**
 * The note with the bubble added in date order (days run oldest first, as in
 * Bubble Vault): at the end of its day, or as a new day before the nearest
 * later one. Adds `## Activity` at the end when the note has none. Text
 * outside the Activity section and anything in a code fence is never touched.
 */
export function addBubble(
	note: string,
	bubble: Bubble,
	format: ActivityFormat,
): string {
	const block = bubbleLines(bubble, format);
	const eol = note.includes("\r\n") ? "\r\n" : "\n";
	const lines = note.split(/\r?\n/);
	const code = fenced(lines);
	// The last real Activity heading: a sample inside a code block does not count.
	let start = -1;
	for (let i = 0; i < lines.length; i++)
		if (!code[i] && lines[i].trim() === HEADING) start = i;
	if (start === -1) {
		const body = note.replace(/\s+$/, "");
		const section = [HEADING, "", dayHeader(bubble.date, format), "", ...block, ""];
		return (body ? [body, "", ...section] : section).join(eol);
	}
	// The section ends at the next heading of the same or a higher level.
	let end = lines.length;
	for (let i = start + 1; i < lines.length; i++) {
		if (!code[i] && /^#{1,2}\s/.test(lines[i])) {
			end = i;
			break;
		}
	}
	const days: { date: string; line: number }[] = [];
	for (let i = start + 1; i < end; i++) {
		const match = code[i] ? null : DAY_LINE.exec(lines[i]);
		if (match && match[1] === format.dayCallout)
			days.push({ date: match[2], line: i });
	}
	const same = days.find((d) => d.date === bubble.date);
	// The nearest later day by date, also when an older log is not in order.
	const later = days
		.filter((d) => d.date > bubble.date)
		.sort((a, b) => (a.date === b.date ? a.line - b.line : a.date < b.date ? -1 : 1))[0];
	let insertAt: number;
	let insert: string[];
	if (same) {
		// After the last line of that day: just before the next day, or the end of the section.
		const next = days.find((d) => d.line > same.line);
		insertAt = lastContent(lines, same.line, next ? next.line : end) + 1;
		insert = ["", ...block];
	} else if (later) {
		insertAt = later.line;
		insert = [dayHeader(bubble.date, format), "", ...block, ""];
	} else {
		insertAt = lastContent(lines, start, end) + 1;
		insert = ["", dayHeader(bubble.date, format), "", ...block];
	}
	lines.splice(insertAt, 0, ...insert);
	return lines.join(eol);
}

/** The last non-blank line in [from, to). */
function lastContent(lines: string[], from: number, to: number): number {
	for (let i = to - 1; i > from; i--) if (lines[i].trim()) return i;
	return from;
}

// --- What Marquee says ---

const VERB = {
	en: {
		watch: { want: "Want to watch", active: "Watching", done: "Watched" },
		play: { want: "Want to play", active: "Playing", done: "Played" },
		read: { want: "Want to read", active: "Reading", done: "Read" },
	},
	nl: {
		watch: { want: "Wil kijken", active: "Aan het kijken", done: "Gekeken" },
		play: { want: "Wil spelen", active: "Aan het spelen", done: "Gespeeld" },
		read: { want: "Wil lezen", active: "Aan het lezen", done: "Gelezen" },
	},
} as const;

function statusWord(
	status: Status,
	category: Category,
	language: ActivityLanguage,
): string {
	const verb = VERB[language][CATEGORY_INFO[category].verb];
	if (status === "paused") return language === "nl" ? "Gepauzeerd" : "Paused";
	if (status === "backlog") return "Backlog";
	if (status === "waiting") {
		const nl = { watch: "Wacht op nieuwe afleveringen", play: "Wacht op een update", read: "Wacht op het volgende boek" };
		const en = { watch: "Waiting for new episodes", play: "Waiting for an update", read: "Waiting for the next book" };
		return (language === "nl" ? nl : en)[CATEGORY_INFO[category].verb];
	}
	if (status === "dropped") return language === "nl" ? "Gestopt" : "Dropped";
	return verb[status];
}

export function stars(rating: number): string {
	return "★".repeat(Math.floor(rating)) + (rating % 1 ? "½" : "");
}

export type ActivityEvent =
	| { kind: "added"; status: Status }
	| { kind: "status"; status: Status; reason: string }
	| { kind: "finished"; again: boolean; rating: number | null; review: string }
	| { kind: "episode"; season: number | null; episode: number }
	| { kind: "comment"; text: string }
	| { kind: "corrected"; to: string }
	| { kind: "rating"; rating: number | null };

/** The bubble text for something that happened to a title. */
export function activityText(
	event: ActivityEvent,
	category: Category,
	language: ActivityLanguage,
): string {
	const nl = language === "nl";
	switch (event.kind) {
		case "added":
			if (event.status === "backlog") return nl ? "Op de backlog gezet." : "Added to the backlog.";
			return nl
				? `Op de lijst gezet: ${statusWord(event.status, category, language).toLowerCase()}.`
				: `Added to the list: ${statusWord(event.status, category, language).toLowerCase()}.`;
		case "status": {
			const text = `Status: ${statusWord(event.status, category, language).toLowerCase()}.`;
			return event.reason.trim()
				? `${text}\n\n**${nl ? "Reden" : "Reason"}:** ${event.reason.trim()}`
				: text;
		}
		case "finished": {
			const word = statusWord("done", category, language);
			let text = event.again
				? nl
					? `Opnieuw ${word.toLowerCase()}.`
					: `${word} again.`
				: `${word}.`;
			if (event.rating !== null) text += ` ${stars(event.rating)}`;
			if (event.review.trim()) text += `\n\n**Review:** ${event.review.trim()}`;
			return text;
		}
		case "comment":
			return event.text.trim();
		case "corrected": {
			const day = longDate(event.to, language);
			const lower = day.charAt(0).toLowerCase() + day.slice(1);
			return nl ? `Datum afgerond aangepast naar ${lower}.` : `Completion date changed to ${day}.`;
		}
		case "rating":
			if (event.rating === null) return nl ? "Beoordeling verwijderd." : "Rating removed.";
			return nl ? `Beoordeling: ${stars(event.rating)}.` : `Rating: ${stars(event.rating)}.`;
		case "episode": {
			const code =
				event.season !== null
					? `S${event.season}E${event.episode}`
					: `${nl ? "Aflevering" : "Episode"} ${event.episode}`;
			return nl ? `${code} gekeken.` : `Watched ${code}.`;
		}
	}
}
