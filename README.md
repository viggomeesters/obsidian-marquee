# Marquee

An entertainment cockpit for Obsidian. Series, films, anime, videos, games and books in one place, each with a calm timeline of what you finished, a shelf of covers and a sortable table. Every title is a plain Markdown note you own.

![The timeline in a dark theme: a thin rail with dates, large covers and serif titles with the release year and the rating as stars underneath](docs/images/timeline-dark.png)

> Install it from Obsidian's community plugins: search for **Marquee**, or see its [page in the community directory](https://community.obsidian.md/plugins/marquee) ([Install](#install)). Tested on desktop (macOS). Screenshots use made-up titles and generated covers.

## What it does

- **One cockpit, six categories.** Series, Films, Anime, Videos, Games and Books as buttons at the top, each with its count. Turn off what you do not use.
- **Timeline.** Everything you finished, newest first, grouped by year: the date on a thin rail, a large cover with a soft shadow, the title in a bold serif with the year and your stars underneath. A rewatch shows up twice.
- **Shelf.** Covers grouped by status, with a filter on top: Backlog, To watch, Watching, Waiting, Paused, Completed and Dropped (*To read* and *Reading* for books, *To play* and *Playing* for games). What you are watching now sits in a strip on top instead of in a group of its own. Every cover carries its status in the corner (a bookmark for *To watch*, a check for *Completed*), and titles still on the list are dimmed, so what you finished stands out.
- **Release year.** On every cover, in the timeline and in the table.
- **Title card.** Put a `marquee` block with `show: title` in a title note and it shows its poster, year, status, rating, verdict and review, with the quick actions.
- **Activity.** Optionally Marquee adds a dated bubble to the note for everything you do: added to the list, started, each episode, watched with stars and review. Bubble Vault's format, readable without it.
- **Table.** A small database: sort by any column, filter by text and status, change a status in place.
- **Now watching.** What you are in the middle of sits on top, with **+1 episode** and **Finish** one tap away.
- **Quick actions.** Add a title, change its status (Marquee asks why, for the activity log), finish it with a date, a rating of one to five stars and a review, or move one episode on. Enter saves a dialog. Right-click any title (or use **⋯**) for the menu.
- **Your notes, your properties.** One note per title. Marquee reads common property names from other plugins and imports, such as `author`, `reading_status` and `finished_date`, and writes back in the note's own vocabulary.
- **Offline by default.** Covers are images in your vault. Online cover lookup is off until you turn it on (see *Privacy and access*).

<table>
<tr>
<td><img src="docs/images/shelf-dark.png" alt="The shelf: the series being watched on top, a status filter, and covers grouped by to watch, paused and completed, each with its status in the corner"></td>
<td><img src="docs/images/timeline-light.png" alt="The anime timeline in a light theme, with the title being watched on top"></td>
</tr>
</table>

![The table: films with their creator, year, status, finished date and rating, sortable by column](docs/images/table-dark.png)

## Use

Click the clapperboard in the ribbon, or run **Marquee: Open cockpit**. Pick a category, then a view. **Add** (or **Marquee: Add title**) opens a short form: title, category, creator and status.

A title note looks like this:

```yaml
---
type: event
category: title-anime
media: anime
title: Moss & Iron
creator: Studio Hane
status: done
added: 2026-11-15
started: 2026-11-16
finished: 2026-12-05
rating: 5
season: 2
episode: 12
cover: "[[moss-and-iron-cover.png]]"
---
```

| Property | Meaning |
| --- | --- |
| `category` | `title-series`, `title-film`, `title-anime`, `title-video`, `title-game` or `title-book`. A note with one of these is a title, wherever it lives. New titles are Bubble Vault events (`type: event`) with this category. |
| `media` | `series`, `film`, `anime`, `video`, `game` or `book`. Marquee writes it too, and a note with only this property is still a title (older notes). When both are there, `category` wins. |
| `status` | `backlog` (a tip, not chosen yet; where new titles start), `want` (picked to watch; shown as *To watch*, *To read* or *To play*, and under *Up next* while nothing is in progress), `active`, `waiting` (for new episodes, the next book or an update), `paused` (a break of your own), `done` or `dropped`. Words like `watching`, `to-read`, `read`, `on-hold` and `completed` are understood too. |
| `started`, `finished` | Dates as `YYYY-MM-DD`. A finished date without a status counts as done. |
| `finished_log` | Every finish when you watched or read it more than once; Marquee keeps it for you. |
| `rating` | 1 to 5; halves are allowed. |
| `review`, `verdict` | Your own words (asked when you finish) and a short verdict such as *S-tier*; both on the title card. |
| `added` | The day it went on the list. |
| `season`, `episode`, `progress` | Where you are. `progress` is free text, such as *Chapter 3*. |
| `cover` | A link (`[[image.png]]`), a path relative to the note or the vault, or a web address. Without one you get a placeholder with initials. |
| `creator`, `year`, `platform`, `url` | Optional details. `url` holds a YouTube link for a video. |

Marquee also reads `author`, `director`, `studio`, `developer` or `channel` as the creator, `reading_status` as the status, and `started_date` and `finished_date` as the dates. When it changes such a note, it keeps those names.

### In a note

Show the cockpit, or one category and view of it, in any note:

````markdown
```marquee
category: anime
view: timeline
limit: 5
```
````

`category` is one of the six categories, `view` is `timeline`, `shelf` or `table`, and `limit` caps the number of titles. An empty block shows the whole cockpit.

In a title note, `show: title` shows that title as a card instead:

````markdown
```marquee
show: title
```
````

### Activity

With **Write activity bubbles** on, every action adds a bubble to the note's `## Activity` section, on the day it happened: the finish date you pick, not the day you entered it. Bubbles go in date order; the time is shown when it was today and `—` otherwise. Nothing above the Activity section changes.

```markdown
## Activity

> [!activity-day|2026-11-21] Saturday 21 November 2026

> [!activity-message|human] Alex
> Watched. ★★★★★
>
> **Review:** Slow start, then it really pulls you in.
>
> *— · Alex · Marquee*
```

The callouts are those of [Bubble Vault](https://github.com/viggomeesters/obsidian-bubble-vault); without it they show as ordinary callouts.

### Links

For phone shortcuts and launchers:

- `obsidian://marquee` opens the cockpit; `obsidian://marquee?media=anime` opens it on a category.
- `obsidian://marquee?title=Dune&media=film&status=want` adds a title (when it is not there yet). `creator` is optional.

## Settings

- **Categories**: per category, the folder where new titles go, and whether it shows.
- **Existing notes**: folders whose notes count as a category even without `category` or `media`, such as an existing book collection.
- **Note layout**: *Flat* (`Films/dune.md`) or *Package* (`Films/20261212-dune/20261212-dune.md`, a folder per title).
- **Properties for new notes**: extra `key: value` lines for your vault's own rules, for example `owner: me`. Marquee itself writes `type: event` and the `category` of the title.
- **Template for new notes**: a note whose properties and text are copied into every new title before Marquee adds its own properties. Placeholders: `{{date}}`, `{{time}}`, `{{title}}`, `{{media}}`, `{{category}}`, `{{creator}}`, `{{folder}}` (the note's folder), `{{folderUrl}}` (a `file://` link to it on desktop), `{{parent}}` and `{{parentName}}` (the category folder, one level up in the package layout). In the properties a value stays valid YAML. A missing template gives a plain note and a notice. Marquee always puts `# <title>` first in the note and fills in the event properties (`created`, `event_date`, `source`, `activity_contract`, `cssclasses`) the template does not set; an example template for a Bubble Vault is in [docs/title-template.md](docs/title-template.md) (a template owns its own navigation blocks; on mobile `{{folderUrl}}` is empty, so drop the Finder line there if it matters).
- **Default view** and **Online cover lookup**.
- **Activity**: write bubbles (off by default), the author name on them, English or Dutch text, and the callout names for a day and a bubble.

## Privacy and access

Marquee reads the notes in your vault and writes only to title notes (their properties and, when Activity is on, a bubble at the end) and the cover images you choose. It has no telemetry.

The network is used only when you turn on **Online cover lookup** and then click **Find cover**. Marquee then sends the title to:

- films: the [iTunes Search API](https://performance-partners.apple.com/search-api) and the English [Wikipedia](https://en.wikipedia.org) article of the film;
- series: [TVmaze](https://www.tvmaze.com/api) and the iTunes Search API;
- anime: [AniList](https://anilist.co) and TVmaze;
- games: the [Steam](https://store.steampowered.com) store search;
- books: the iTunes Search API;
- videos: YouTube's thumbnail server, for a video with a YouTube `url`.

The images in the picker, and the one you pick, are loaded from those services' image servers: `mzstatic.com` (iTunes), `static.tvmaze.com`, `anilist.co`, `steamstatic.com`, `upload.wikimedia.org` and `ytimg.com`.

The picker shows the images from that service; the one you pick is downloaded into your vault, next to the note (following your attachment settings). Nothing else is sent. With the setting off Marquee never looks anything up. The one exception is a `cover` you set to a web address yourself: Obsidian loads that image from its site, like any image link in a note.

## Install

1. In Obsidian, open *Settings → Community plugins* and choose **Browse**.
2. Search for **Marquee**, choose **Install** and then **Enable**.

The plugin has a [page in the community directory](https://community.obsidian.md/plugins/marquee) too.

To install by hand instead: copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/viggomeesters/obsidian-marquee/releases/latest) (or a local build) into `<vault>/.obsidian/plugins/marquee/` and enable **Marquee** under *Settings → Community plugins*.

## Develop

```bash
npm ci
./scripts/check.sh   # manifest, versions, build, tests and the official Obsidian lint
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [RELEASING.md](RELEASING.md). The screenshots are retaken with a script: [docs/screenshots.md](docs/screenshots.md).

## License

[MIT](LICENSE)
