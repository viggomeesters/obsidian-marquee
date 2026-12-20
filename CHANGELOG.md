# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0] - 2026-12-20

### Changed

- New titles are Bubble Vault events: `type: event` and `category: title-<kind>` (`title-film`, `title-series`, …), the event properties, and a note that starts with `# <title>`. Marquee recognizes a title by its `category`; notes with only `media`, or in an extra folder, still count (#60).

## [0.2.4] - 2026-12-15

### Changed

- The *Backlog* status grey now comes from the theme (`--color-base-50`, one step darker in light themes) instead of a fixed colour, so it follows light, dark and custom themes (#53).

## [0.2.3] - 2026-12-15

### Fixed

- A title without a cover image: the status badge no longer sits on top of the initials on the shelf and in the timeline. The initials start below the badge; on the lower video covers they are smaller and sit at the bottom with the title (#49).

### Changed

- Already in 0.2.1, noted here afterwards: text on a status colour (the *To watch*, *To read* or *To play* badge and the chosen status in Edit) uses the theme's `--text-on-accent` instead of fixed white. The default theme looks the same; a theme that sets it dark gets dark text there (#38).

## [0.2.2] - 2026-12-15

### Changed

- The underline under a timeline title on hover has the default thickness instead of 1px, so the community review's CSS lint has no warnings left (#43).

## [0.2.1] - 2026-12-15

### Added

- Comments: a bubble on the day you choose, typed in the Edit dialog (#23).
- Choose the date of a status change (#23).
- *Completed* in the status menu (#23).

### Changed

- One *Edit* dialog for everything: pick the status, set the stars, change the date (the completion date of a completed title, or mark it completed again) and type a comment, a reason or a review, then save once. A bubble records each change. Menu items, the table dropdown and the cockpit buttons open it with that status chosen (#23, #25).
- Every cover has the ⋯ actions button (shelf, timeline, strips, table, title card); the menu holds Open note, Edit…, Next episode and Find cover, since statuses are set in Edit (#27).
- The edit dialog is wider and shows the statuses as one flow in process order, each in its own colour; badges use the same colours (#27).
- Calmer covers: the shelf, the timeline and the strips show only the year and your rating as five stars, empty ones dimmed; the maker, free-text progress and dates stay on the title page. Titles in Backlog or To watch have no stars, also not in Edit (#29).

### Fixed

- The space between the columns of a timeline entry is set with `gap`, which the community review's CSS lint accepts; it looks the same (#41).

## [0.2.0] - 2026-12-13

### Added

- The release year on every cover, in the shelf, the timeline and the "now" strip (#9).
- The status on every cover, a bookmark for want and a check for done, with titles still on the list dimmed, and a status filter on the shelf (#9).
- A title card: `show: title` in a `marquee` block shows the note's poster, year, status, rating, verdict and review with the quick actions (#9).
- Activity bubbles: optionally a dated bubble in the note for adding, a status change, each episode and finishing, with stars and review, in Bubble Vault's format; English or Dutch (#9).
- A review when you finish a title, kept in `review` (#9).
- Changing a status asks for the reason, which goes into the activity bubble; Enter saves in this dialog and in Finish, Shift+Enter starts a new line (#11).
- A status `waiting`: you want to go on, but the next season, book or update is not out yet; apart from `paused`, a break you take yourself (#15).
- Shorter status names in the order a title goes through them, the same everywhere: To watch, Watching, Waiting, Paused, Completed, Dropped (To read and Reading, To play and Playing); a tooltip and the status dialog explain each one (#17).
- A status `backlog` before *To watch*: tips from friends, the internet or other lists land there first; new titles start in the backlog. *To watch* is the list you picked yourself, and when nothing is in progress the cockpit shows it as *Up next* with a Start button (#19).

### Fixed

- The reason and review fields use the full width of their dialog (#13).

## [0.1.0] - 2026-12-13

First release.

### Added

- The cockpit: categories for series, films, anime, videos, games and books, each with a timeline, a shelf and a table, and a strip of what you are in the middle of.
- Quick actions: add a title, change its status, finish it with a date and rating, next episode; a command, a ribbon icon and `obsidian://marquee` links.
- A `marquee` code block to show the cockpit, or one category and view, in a note.
- Reading existing notes through common property names (`author`, `reading_status`, `finished_date`) and extra folders per category.
- A template for new title notes, with placeholders such as `{{date}}`, `{{title}}` and `{{folder}}` (#3).
- Optional online cover lookup (iTunes Search API, TVmaze, AniList, Steam, Wikipedia, YouTube thumbnails), off by default and only on click; exact title matches first (#5).
- Video covers show whole, so a square channel avatar fits the 16:9 frame (#5).

[Unreleased]: https://github.com/viggomeesters/obsidian-marquee/compare/0.2.2...HEAD
[0.2.2]: https://github.com/viggomeesters/obsidian-marquee/compare/0.2.1...0.2.2
[0.2.1]: https://github.com/viggomeesters/obsidian-marquee/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/viggomeesters/obsidian-marquee/compare/0.1.0...0.2.0
[0.1.0]: https://github.com/viggomeesters/obsidian-marquee/releases/tag/0.1.0
