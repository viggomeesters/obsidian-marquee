# Agent notes

- Obsidian plugin in TypeScript, bundled with esbuild into `main.js` (not tracked).
- The one check: `./scripts/check.sh` (shared `check-obsidian.sh`: manifest, versions, build, `node --test`, official lint). CI and the pre-push hook run it too.
- Domain rules live in `src/model.ts` and `src/config.ts`, free of Obsidian, and are tested in `test/`. A title is one note with a `media` property (or in a category's extra folder); its properties are the truth. Write in the note's own vocabulary (`reading_status`, `finished_date`) when it has one.
- The network is used only for an explicit *Find cover* with cover lookup turned on. No telemetry.
- Never commit real watch, reading or game history: tests and screenshots use made-up titles and generated covers.
- UI text in English, sentence case.
- Work goes Issue → branch → pull request with green CI → merge. Releases follow `RELEASING.md`.
- GitHub Actions is unavailable on this account. CI: push the branch, run `./scripts/ci-local.sh`; main requires the `ci/local` status. Releases: `./scripts/release-local.sh <version>`, only on the maintainer's instruction. Keep the Actions workflows intact for when it returns.
