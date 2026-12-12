// Online cover lookup. Runs only when the user clicks Find cover with cover
// lookup turned on in the settings; nothing else in Marquee uses the network.
import { requestUrl } from "obsidian";
import { youtubeId, type Category } from "./model.ts";

export interface CoverCandidate {
	/** The full-size image. */
	url: string;
	/** A smaller image for the picker. */
	thumb: string;
	label: string;
}

const ITUNES: Record<Exclude<Category, "anime" | "video">, string> = {
	film: "media=movie&entity=movie",
	series: "media=tvShow&entity=tvSeason",
	book: "media=ebook&entity=ebook",
	game: "media=software&entity=software,macSoftware",
};

interface ItunesResult {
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
	const url = `https://itunes.apple.com/search?term=${encodeURIComponent(title)}&${ITUNES[category]}&limit=12`;
	const response = await requestUrl({ url });
	const data: unknown = response.json;
	const results =
		isRecord(data) && Array.isArray(data.results)
			? (data.results as ItunesResult[])
			: [];
	return results
		.filter((r) => typeof r.artworkUrl100 === "string")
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

/** Cover candidates for a title; a video with a YouTube link uses its thumbnail. */
export async function findCovers(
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
	if (category === "anime") return anilist(title);
	return itunes(category, title);
}

/** The image bytes and a file extension from its content type. */
export async function downloadImage(
	url: string,
): Promise<{ data: ArrayBuffer; extension: string }> {
	const response = await requestUrl({ url });
	const type = (
		response.headers["content-type"] ??
		response.headers["Content-Type"] ??
		""
	).toLowerCase();
	const extension = type.includes("png")
		? "png"
		: type.includes("webp")
			? "webp"
			: "jpg";
	if (!type.startsWith("image/"))
		throw new Error(`Not an image (${type || "unknown type"})`);
	return { data: response.arrayBuffer, extension };
}
