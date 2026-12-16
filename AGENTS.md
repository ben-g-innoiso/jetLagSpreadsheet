# Jet Lag · THIS LEAGUE.

Build for the owners of two Sleeper leagues, Dynasty and Redraft. Help them settle a debate, relive a matchup or share a weekly story from a phone. Keep the league's voice and make every record traceable to the games behind it.

## Start here

- Work in `bgriff26/jetLagSpreadsheet`. Start new work on a short branch from the fork's latest `main`. Leave `ben-first-commit` as an archive. If this folder has no checkout, inspect the fork on GitHub before editing.
- Read the relevant section of `README.md`, then check the source and tests. Flag conflicting evidence, especially if a proposed change would alter a published result.
- Keep changes focused. Preserve unrelated work. Update the README when behavior, calculations or operating steps change.

## Build and design

- Use Node 22 and the existing dependency-free build. Edit `src/`, `scripts/`, `data/` and `tests/` as needed. Keep generated `preview.html` and `site/` out of commits.
- Register new scripts and styles in `src/index.html` using the existing tag format and load order. `scripts/build.mjs` inlines them and the saved data into one standalone page. Keep Sleeper requests in the importer and account IDs out of the public build.
- Reuse the typography, navy and gold palette, and focus styles in `src/style.css`. Give charts readable labels, units and a way to inspect values without relying on color or hover.
- Keep hash links shareable under `/jetLagSpreadsheet/`. A linked owner takes precedence over a saved preference. Apply the selected league, season and week consistently to totals, charts and game logs.

## Protect the record book

- Use `data/teams.json` for owner identity and `data/leagueHistory.json` for confirmed finishes and Finals MVPs. Match leagues by ID and owners by stable key. Names can change.
- Preserve official scores, raw starter totals and commissioner adjustments separately. Use official totals for standings and all-play. Flag discrepancies and missing history instead of silently rewriting records or filling gaps with zeroes.
- Keep regular-season, championship and consolation games distinct. Use confirmed brackets ahead of projections. Label simulations and unofficial awards. For historical previews, exclude results that were unknown at the time.
- Refresh only when needed with `node scripts/update.mjs`. Inspect the snapshot diff before publishing. Keep the last validated data if a check fails. Never backfill locked picks or publish unapproved guest entries.

## Verify and deliver

For code or data changes, run from the repository root with Node 22.

```sh
node --test tests/*.test.mjs
node scripts/build.mjs preview.html
```

- For calculation changes, add a regression test and check a known matchup by hand. Include relevant edge cases such as ties, byes or adjusted scores.
- For UI changes, open the generated preview at phone and desktop widths. Check the affected views in Dynasty, Redraft and Both where available. Test a direct link, browser Back and keyboard navigation.
- Review the diff. Report what changed, checks run and any gaps. Include a preview for visible changes. For documentation alone, verify referenced paths and commands against the repository.
- Merging to this fork's `main` publishes through GitHub Pages. Keep changes on the branch until reviewed. Keep the original `CNAME` out of this fork's build and leave Noah's repository unchanged. After a release, check the Pages run and the live page.
