#!/usr/bin/env node
// Retake the README screenshots from a real Obsidian. See docs/screenshots.md.
//
//   node scripts/screenshots.mjs vault <dir>   write the demo vault (made-up titles, drawn covers)
//   node scripts/screenshots.mjs shoot [port]  capture docs/images/*.png from the Obsidian that
//                                              has that vault open with --remote-debugging-port
//
// Needs Node 22 or newer (built-in fetch and WebSocket) and a built main.js.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// --- Demo data: every title, maker and date is invented. ---
// [title, creator, year, status, finished, rating, extra]
const DATA = {
	series: [
		["The Glass Orchard", "Mara Linde", 2024, "active", "", null, { started: "2026-11-28", season: 2, episode: 5 }],
		["Quiet Engines", "Tomas Vey", 2026, "want", "", null, { cover: false }],
		["The Long Census", "Ruth Penn", 2023, "paused", "", null, { started: "2026-10-02", season: 1, episode: 4 }],
		["Harbor Lights", "Odile Marsh", 2021, "done", "2026-12-06", 5],
		["Northbound", "Kasper Dijk", 2019, "done", "2026-11-09", 4],
		["Saltwater Saints", "Ines Corwin", 2022, "done", "2026-09-21", 3.5],
		["Velvet Static", "Juno Aldane", 2025, "done", "2026-08-02", 4],
	],
	film: [
		["Paper Comets", "Ada Lindqvist", 2024, "done", "2026-12-10", 5],
		["A Quiet Signal", "Ruben Sato", 2019, "done", "2026-11-26", 4],
		["Low Tide", "Nell Arbuckle", 2022, "done", "2026-11-20", 3],
		["The Lantern Clerk", "Bo Haverkamp", 2016, "done", "2026-11-14", 4],
		["Orchids for Ghosts", "Yara Mends", 2021, "done", "2026-09-03", 5],
		["Fieldwork", "Pim Castell", 2012, "done", "2025-12-24", 3],
		["Midnight Ferry", "Ines Varga", 2025, "want", "", null],
		["Second Breakfast Club", "Jo Wint", 2026, "want", "", null, { cover: false }],
	],
	anime: [
		["Starforge Academy", "Studio Aoi", 2026, "active", "", null, { started: "2026-11-30", season: 1, episode: 7 }],
		["Moss & Iron", "Studio Hane", 2025, "done", "2026-12-05", 5, { started: "2026-11-16", season: 2, episode: 12 }],
		["Clockwork Fox", "Studio Rin", 2023, "done", "2026-11-11", 4],
		["Lantern Tide", "Studio Kumo", 2020, "done", "2026-06-18", 4],
		["Paper Kites at Dusk", "Studio Sora", 2026, "want", "", null],
	],
	video: [
		["How Bridges Sing", "Field Notes", 2026, "done", "2026-12-08", 4],
		["A Year of Sourdough", "Crumb Lab", 2025, "done", "2026-11-22", 3],
		["Tiny Trains, Big Hills", "Gauge and Grade", 2026, "want", "", null],
	],
	game: [
		["Hollow Lantern", "Pinecone Works", 2025, "active", "", null, { started: "2026-12-01" }],
		["Tidewrights", "Brass Otter", 2022, "done", "2026-10-19", 5],
		["Cartographer's Rest", "Slow Compass", 2024, "want", "", null],
	],
	book: [
		["A Field Guide to Fog", "Tessel Brandt", 2025, "active", "", null, { started: "2026-12-12" }],
		["The Patient Garden", "Ada Wolfe", 2023, "done", "2026-12-11", 5],
		["The Salt Cartographer 7", "Wren Halloway", 2024, "done", "2026-12-10", 4],
		["The Salt Cartographer 6", "Wren Halloway", 2022, "done", "2026-11-30", 4.5],
		["The Salt Cartographer 5", "Wren Halloway", 2020, "done", "2026-10-12", 3],
		["Letters to a Lighthouse", "Imre Solano", 2018, "done", "2026-07-04", 5],
		["The Clockmaker's Tenant", "Fenna Oort", 2011, "done", "2025-11-02", null],
		["Small Hours Almanac", "Daan Veldt", 2021, "done", "2025-08-17", 4],
		["An Atlas of Quiet Rooms", "Lior Mace", 2026, "want", "", null],
	],
};
// Written into the demo vault; both commands only touch a vault that has it.
const MARKER = ".marquee-demo-vault";
const FOLDER = { series: "Series", film: "Films", anime: "Anime", video: "Videos", game: "Games", book: "Books" };

const slug = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A drawn cover: a gradient, a soft circle, the title (below the status badge) and the maker. No artwork. */
function coverSvg(title, creator, n) {
	const hue = (n * 47 + 265) % 360;
	const words = title.toUpperCase().split(" ");
	const lines = [];
	for (const w of words) {
		const last = lines[lines.length - 1];
		if (last !== undefined && `${last} ${w}`.length <= 14) lines[lines.length - 1] = `${last} ${w}`;
		else lines.push(w);
	}
	const text = lines
		.map((l, i) => `<text x="200" y="${178 + i * 42}" font-size="34">${esc(l)}</text>`)
		.join("");
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="hsl(${hue} 52% 40%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 55% 11%)"/>
</linearGradient></defs>
<rect width="400" height="600" fill="url(#g)"/>
<circle cx="275" cy="330" r="125" fill="#fff" fill-opacity="0.13"/>
<g fill="#fff" font-family="Georgia, 'Times New Roman', serif" font-weight="bold" text-anchor="middle">${text}
<text x="200" y="558" font-size="17" font-weight="normal" fill-opacity="0.85">${esc(creator.toUpperCase())}</text></g>
</svg>
`;
}

function writeVault(dir) {
	const vault = resolve(dir);
	// Marquee/ is where real titles live by default: never write into somebody's own vault.
	if (existsSync(vault) && readdirSync(vault).length && !existsSync(join(vault, MARKER)))
		throw new Error(`${vault} is not empty and not a demo vault made by this script`);
	mkdirSync(vault, { recursive: true });
	writeFileSync(join(vault, MARKER), "Made by scripts/screenshots.mjs of obsidian-marquee; safe to delete.\n");
	rmSync(join(vault, "Marquee"), { recursive: true, force: true });
	let n = 0;
	for (const [media, rows] of Object.entries(DATA)) {
		const folder = join(vault, "Marquee", FOLDER[media]);
		mkdirSync(folder, { recursive: true });
		for (const [title, creator, year, status, finished, rating, extra = {}] of rows) {
			n++;
			const name = slug(title);
			const fm = { media, title: JSON.stringify(title), creator: JSON.stringify(creator), year, status };
			if (extra.started) fm.started = extra.started;
			if (finished) fm.finished = finished;
			if (rating !== null) fm.rating = rating;
			if (extra.season) fm.season = extra.season;
			if (extra.episode) fm.episode = extra.episode;
			if (extra.cover !== false) {
				fm.cover = `"[[${name}-cover.svg]]"`;
				writeFileSync(join(folder, `${name}-cover.svg`), coverSvg(title, creator, n));
			}
			const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join("\n");
			writeFileSync(join(folder, `${name}.md`), `---\n${yaml}\n---\n`);
		}
	}
	const config = join(vault, ".obsidian");
	const plugin = join(config, "plugins", "marquee");
	mkdirSync(plugin, { recursive: true });
	for (const file of ["main.js", "manifest.json", "styles.css"])
		copyFileSync(join(root, file), join(plugin, file));
	writeFileSync(join(config, "community-plugins.json"), '["marquee"]\n');
	writeFileSync(join(config, "appearance.json"), '{"theme":"obsidian","accentColor":"#31addd","showRibbon":false}\n');
	console.log(`demo vault with ${n} titles in ${vault}`);
}

// --- Capture over the Chrome DevTools Protocol ---

const SHOTS = [
	{ file: "timeline-dark.png", category: "book", view: "timeline", theme: "obsidian", height: 972 },
	{ file: "shelf-dark.png", category: "series", view: "shelf", theme: "obsidian", height: 972 },
	{ file: "timeline-light.png", category: "anime", view: "timeline", theme: "moonstone", height: 972 },
	{ file: "table-dark.png", category: "film", view: "table", theme: "obsidian", height: 630 },
];
const WIDTH = 900;
// Taller than any view, so no scrollbar is drawn in the picture.
const TALL = 4000;

async function shoot(port) {
	const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
	// Obsidian may keep a second, blank page (its settings window): take the app itself.
	const page = targets.find((t) => t.type === "page" && t.url.startsWith("app://"));
	if (!page) throw new Error("no Obsidian window on that port");
	const ws = new WebSocket(page.webSocketDebuggerUrl);
	let id = 0;
	const pending = new Map();
	ws.onmessage = (m) => {
		const d = JSON.parse(m.data);
		if (!d.id) return;
		pending.get(d.id)?.(d);
		pending.delete(d.id);
	};
	await new Promise((ok, fail) => ((ws.onopen = ok), (ws.onerror = fail)));
	const send = (method, params = {}) =>
		new Promise((ok, fail) => {
			pending.set(++id, (d) => (d.error ? fail(new Error(`${method}: ${d.error.message}`)) : ok(d.result)));
			ws.send(JSON.stringify({ id, method, params }));
		});
	const run = async (fn, ...args) => {
		const r = await send("Runtime.evaluate", {
			expression: `(${fn})(...${JSON.stringify(args)})`,
			awaitPromise: true,
			returnByValue: true,
		});
		if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
		return r.result.value;
	};
	const metrics = (width, height) =>
		send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });

	if (!(await run((marker) => app.vault.adapter.exists(marker), MARKER)))
		throw new Error("this Obsidian has another vault open than the demo vault; nothing was changed");
	const theme = await run(() => (document.body.classList.contains("theme-light") ? "moonstone" : "obsidian"));

	try {
		const seen = await run(async () => {
			// A vault opened for the first time asks whether to trust its plugins.
			for (const button of document.querySelectorAll(".modal button"))
				if (/trust/i.test(button.textContent)) button.click();
			await new Promise((r) => setTimeout(r, 1000));
			if (!app.plugins.plugins.marquee) {
				await app.plugins.setEnable(true);
				await app.plugins.enablePluginAndSave("marquee");
			}
			app.workspace.leftSplit.collapse();
			app.workspace.rightSplit.collapse();
			await app.commands.executeCommandById("marquee:open-cockpit");
			await new Promise((r) => setTimeout(r, 1500));
			const marquee = app.plugins.plugins.marquee;
			return { vault: app.vault.getName(), version: marquee.manifest.version, titles: marquee.titles().length };
		});
		console.log(`Marquee ${seen.version}, ${seen.titles} titles in vault "${seen.vault}"`);
		const expected = Object.values(DATA).reduce((sum, rows) => sum + rows.length, 0);
		if (seen.titles !== expected)
			throw new Error(`expected ${expected} titles; write the demo vault again`);

		// Size the window so the cockpit itself is exactly WIDTH wide.
		await metrics(WIDTH + 200, TALL);
		const chrome = await run(() => {
			const el = app.workspace.getMostRecentLeaf().view.containerEl;
			return window.innerWidth - el.getBoundingClientRect().width;
		});
		await metrics(WIDTH + Math.round(chrome), TALL);

		for (const shot of SHOTS) {
			const clip = await run(async (shot) => {
				app.changeTheme(shot.theme);
				const leaf = app.workspace.getMostRecentLeaf();
				await leaf.setViewState({
					type: leaf.view.getViewType(),
					active: true,
					state: { category: shot.category, view: shot.view },
				});
				document.activeElement?.blur?.();
				document.querySelectorAll(".notice").forEach((n) => n.remove());
				await document.fonts.ready;
				const el = leaf.view.contentEl;
				el.scrollTop = 0;
				const r = el.getBoundingClientRect();
				// Covers load lazily: wait for those inside the picture, not the ones below it.
				const inShot = () =>
					[...el.querySelectorAll("img")].filter((img) => img.getBoundingClientRect().top < r.y + shot.height);
				for (let i = 0; i < 50 && !inShot().every((img) => img.complete && img.naturalWidth); i++)
					await new Promise((r) => setTimeout(r, 100));
				await new Promise((r) => setTimeout(r, 600));
				return { x: r.x, y: r.y, width: r.width };
			}, shot);
			if (Math.round(clip.width) !== WIDTH) throw new Error(`cockpit is ${clip.width}px wide, not ${WIDTH}`);
			await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
			const png = await send("Page.captureScreenshot", {
				format: "png",
				clip: { x: clip.x, y: clip.y, width: WIDTH, height: shot.height, scale: 1 },
			});
			const out = join(root, "docs", "images", shot.file);
			writeFileSync(out, Buffer.from(png.data, "base64"));
			console.log(`wrote ${out}`);
		}
	} finally {
		await run((theme) => app.changeTheme(theme), theme).catch(() => {});
		await send("Emulation.clearDeviceMetricsOverride").catch(() => {});
		ws.close();
	}
}

const [, , command, arg] = process.argv;
if (command === "vault" && arg) writeVault(arg);
else if (command === "shoot") await shoot(arg ?? "9223");
else {
	console.error("usage: screenshots.mjs vault <dir> | shoot [port]");
	process.exit(2);
}
