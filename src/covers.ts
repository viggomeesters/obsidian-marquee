// Online cover lookup. Runs only when the user clicks Find cover with cover
// lookup turned on in the settings; nothing else in Marquee uses the network.
// Sources: iTunes Search API, TVmaze, AniList, Steam, Wikipedia and YouTube thumbnails.
import { requestUrl } from "obsidian";
import { rankCovers, sameName, youtubeId, type Category } from "./model.ts";

export type { CoverCandidate } from "./model.ts";
import type { CoverCandidate } from "./model.ts";

const ITUNES = {
	// media=movie stopped returning results; media=all still lists feature films.
	film: { query: "media=all&limit=50", kind: "feature-movie" },
	series: { query: "media=tvShow&entity=tvSeason&limit=12", kind: null },
	book: { query: "media=ebook&entity=ebook&limit=12", kind: null },
} as const;

interface ItunesResult {
	kind?: string;
	trackName?: string;
	collectionName?: string;
	artistName?: string;
	releaseDate?: string;
	artworkUrl100?: string;
}

interface AniListMedia {
	title?: { english?: string | null; romaji?: string | null };
	seasonYear?: number | null;
	coverImage?: { extraLarge?: string | null; large?: string | null };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

async function itunes(
	category: keyof typeof ITUNES,
	title: string,
): Promise<CoverCandidate[]> {
	const { query, kind } = ITUNES[category];
	const url = `https://itunes.apple.com/search?term=${encodeURIComponent(title)}&${query}`;
	const response = await requestUrl({ url });
	const data: unknown = response.json;
	const results =
		isRecord(data) && Array.isArray(data.results)
			? (data.results as ItunesResult[])
			: [];
	return results
		.filter((r) => typeof r.artworkUrl100 === "string" && (kind === null || r.kind === kind))
		.slice(0, 12)
		.map((r) => {
			const art = r.artworkUrl100 ?? "";
			const name = r.collectionName ?? r.trackName ?? title;
			const year = r.releaseDate?.slice(0, 4);
			return {
				url: art.replace(/\/\d+x\d+bb\./, "/600x900bb."),
				thumb: art.replace(/\/\d+x\d+bb\./, "/200x300bb."),
				label: [name, r.artistName, year].filter(Boolean).join(" · "),
			};
		});
}

async function anilist(title: string): Promise<CoverCandidate[]> {
	const query =
		"query ($s: String) { Page(perPage: 12) { media(search: $s, type: ANIME) { title { english romaji } seasonYear coverImage { extraLarge large } } } }";
	const response = await requestUrl({
		url: "https://graphql.anilist.co",
		method: "POST",
		contentType: "application/json",
		headers: { Accept: "application/json" },
		body: JSON.stringify({ query, variables: { s: title } }),
	});
	const data: unknown = response.json;
	const page =
		isRecord(data) && isRecord(data.data) && isRecord(data.data.Page)
			? data.data.Page
			: null;
	const media =
		page && Array.isArray(page.media) ? (page.media as AniListMedia[]) : [];
	return media
		.filter((m) => m.coverImage?.large)
		.map((m) => ({
			url: m.coverImage?.extraLarge ?? m.coverImage?.large ?? "",
			thumb: m.coverImage?.large ?? "",
			label: [m.title?.english ?? m.title?.romaji ?? title, m.seasonYear]
				.filter(Boolean)
				.join(" · "),
		}));
}

interface TvmazeResult {
	show?: { name?: string; premiered?: string | null; image?: { medium?: string; original?: string } | null };
}

/** Series posters from TVmaze. */
async function tvmaze(title: string): Promise<CoverCandidate[]> {
	const response = await requestUrl({ url: `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(title)}` });
	const data: unknown = response.json;
	const results = Array.isArray(data) ? (data as TvmazeResult[]) : [];
	return results
		.filter((r) => r.show?.image?.original)
		.map((r) => ({
			url: r.show?.image?.original ?? "",
			thumb: r.show?.image?.medium ?? r.show?.image?.original ?? "",
			label: [r.show?.name ?? title, r.show?.premiered?.slice(0, 4)].filter(Boolean).join(" · "),
		}));
}

interface SteamItem {
	id?: number;
	name?: string;
	tiny_image?: string;
}

/** Games from the Steam store search, with the portrait library image. */
async function steam(title: string): Promise<CoverCandidate[]> {
	const response = await requestUrl({ url: `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=US` });
	const data: unknown = response.json;
	const items = isRecord(data) && Array.isArray(data.items) ? (data.items as SteamItem[]) : [];
	return items
		.filter((i) => typeof i.id === "number")
		.map((i) => {
			const base = `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${i.id}`;
			// Not every Steam item has a portrait image (old games, demos, DLC): fall back to the store capsule.
			const fallbacks = [`${base}/library_600x900.jpg`, `${base}/header.jpg`, i.tiny_image ?? ""].filter(Boolean);
			return { url: `${base}/library_600x900_2x.jpg`, thumb: `${base}/library_600x900.jpg`, label: i.name ?? title, fallbacks };
		});
}

/** The lead image of the English Wikipedia article on the film. */
async function wikipedia(title: string): Promise<CoverCandidate[]> {
	const found: CoverCandidate[] = [];
	for (const page of [`${title} (film)`, title]) {
		try {
			const response = await requestUrl({ url: `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page.replace(/ /g, "_"))}` });
			const data: unknown = response.json;
			if (!isRecord(data) || !isRecord(data.originalimage)) continue;
			const description = typeof data.description === "string" ? data.description : "";
			if (!/film/i.test(description)) continue;
			const url = typeof data.originalimage.source === "string" ? data.originalimage.source : "";
			const thumb = isRecord(data.thumbnail) && typeof data.thumbnail.source === "string" ? data.thumbnail.source : url;
			if (url) found.push({ url, thumb, label: `Wikipedia · ${description}` });
			break;
		} catch (error) {
			// A missing article (404) means: try the next name. Anything else is a network problem.
			if (isRecord(error) && error.status === 404) continue;
			throw error;
		}
	}
	return found;
}

/** Results of every source that answered; a source that fails is skipped unless all fail. */
async function gather(sources: (() => Promise<CoverCandidate[]>)[]): Promise<CoverCandidate[]> {
	const settled = await Promise.allSettled(sources.map((s) => s()));
	const ok = settled.filter((r): r is PromiseFulfilledResult<CoverCandidate[]> => r.status === "fulfilled");
	if (!ok.length) {
		const first = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
		throw first?.reason instanceof Error ? first.reason : new Error("No cover service answered.");
	}
	return ok.flatMap((r) => r.value);
}

/** Cover candidates for a title, best match first; a video with a YouTube link uses its thumbnail. */
export async function findCovers(
	category: Category,
	title: string,
	link: string,
): Promise<CoverCandidate[]> {
	return rankCovers(await lookup(category, title, link), title);
}

async function lookup(
	category: Category,
	title: string,
	link: string,
): Promise<CoverCandidate[]> {
	if (category === "video") {
		const id = youtubeId(link);
		if (!id) return [];
		return [
			{
				url: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
				thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
				label: "Video thumbnail",
			},
			{
				url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
				thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
				label: "Video thumbnail (smaller)",
			},
		];
	}
	switch (category) {
		case "anime":
			return gather([() => anilist(title), () => tvmaze(title)]);
		case "series":
			return gather([() => tvmaze(title), () => itunes("series", title)]);
		case "film":
			// iTunes lists many unrelated films for a title: keep only exact names.
			return gather([async () => (await itunes("film", title)).filter((c) => sameName(c.label, title)), () => wikipedia(title)]);
		case "game":
			return steam(title);
		case "book":
			return itunes("book", title);
	}
}

/** The image bytes and a file extension; tries each address in turn until one is an image. */
export async function downloadImage(urls: string[]): Promise<{ data: ArrayBuffer; extension: string }> {
	let last: unknown = new Error("No image address.");
	for (const url of urls) {
		try {
			const response = await requestUrl({ url });
			const type = (response.headers["content-type"] ?? response.headers["Content-Type"] ?? "").toLowerCase();
			if (!type.startsWith("image/")) throw new Error(`Not an image (${type || "unknown type"})`);
			const extension = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
			return { data: response.arrayBuffer, extension };
		} catch (error) {
			last = error;
		}
	}
	throw last instanceof Error ? last : new Error("Could not download the image.");
}
