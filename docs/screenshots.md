# Screenshots

The pictures in `docs/images/` come from a real Obsidian showing a demo vault. `scripts/screenshots.mjs` writes that vault and takes the pictures, so a retake after a visual change is two commands.

## Demo data

Everything is invented and lives in the script: 35 titles over the six categories, with makers, years, dates and ratings. A cover is an SVG the script draws (a gradient, a circle, the title and the maker); two titles have none, to show the placeholder with initials. No real cover art and no real watch, reading or game history.

## Retake

Needs Node 22 or newer and an Obsidian that is not running yet.

```bash
npm ci && npm run build
node scripts/screenshots.mjs vault ~/.cache/obsidian-marquee/demo-vault
```

Open that folder as a vault in an Obsidian started with a debugging port:

```bash
obsidian --remote-debugging-port=9223
```

Obsidian opens the vault it had open last. To open the demo vault without clicking, add it to `obsidian.json` in Obsidian's configuration folder (`~/.config/obsidian/` on Linux) as an entry with an id of 16 hex characters, its `path` and `"open": true`, after making a copy of that file; put the copy back when you are done.

Then, with the vault open:

```bash
node scripts/screenshots.mjs shoot 9223
```

It answers the trust question for the demo vault, opens the cockpit, sizes the window so the cockpit is 900 pixels wide and writes:

| File | View | Size |
| --- | --- | --- |
| `timeline-dark.png` | Books, timeline, dark | 900 × 972 |
| `shelf-dark.png` | Series, shelf, dark | 900 × 972 |
| `timeline-light.png` | Anime, timeline, light | 900 × 972 |
| `table-dark.png` | Films, table, dark | 900 × 630 |

Both commands only touch a vault with the marker file `.marquee-demo-vault`, which `vault` writes: `vault` refuses a folder that is not empty and lacks it, and `shoot` stops before changing anything when Obsidian has another vault open. Look at every picture before committing it, and check that the alt texts in `README.md` still describe what they show. Fonts differ a little between operating systems; the current pictures were taken on Linux.
