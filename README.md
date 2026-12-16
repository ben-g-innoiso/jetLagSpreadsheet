# THIS LEAGUE.

[Open Jet Lag Football](https://bgriff26.github.io/jetLagSpreadsheet/). The record book covers **Rome Odunze Breakout Year?** (Dynasty) and **Jet lag so no** (Redraft). The two league IDs in `scripts/refresh.mjs` identify the current Sleeper leagues even if the display names change.

GitHub Pages serves a standalone HTML file from Ben’s fork. The build embeds the scores, charts, CSS and JavaScript. Visitors make no calls to Sleeper. Deep links use the hash, so they also work under the repository subdirectory. The Pages workflow deploys only the generated `site/` directory. This fork has no custom domain. The original root CNAME belongs to Noah and stays out of this fork’s build.

## Make a change

1. Start from the latest `bgriff26/jetLagSpreadsheet` main. Use a short feature branch on this fork. Keep `ben-first-commit` as the archive. It inspired the all-play analysis, scoring charts, schedule comparisons and trade network.
2. Describe the change to Codex or work in VS Code. Edit `src/`, the snapshots in `data/` or the scripts. Use Node 22. No dependencies or API keys are required.
3. Run the following commands from the repository root. Open `preview.html` directly or share the same file through a private review site.

```sh
node --test tests/*.test.mjs
node scripts/build.mjs preview.html
```

4. Check both league filters, a phone layout, an owner profile and browser Back. Try a playoff pick and a schedule swap. For a local HTTP check run `node scripts/build.mjs` then `python3 -m http.server 8000 --bind 127.0.0.1 --directory site`.
5. After review, merge the change into **Ben’s main**. Check [the Pages run](https://github.com/bgriff26/jetLagSpreadsheet/actions/workflows/deploy.yml) and the public link. To roll back, revert the offending commit on this fork and wait for the new deployment. There is no need to open a pull request against Noah’s repository.

## Update the scores

GitHub Actions schedules a refresh on Tuesdays at 16:17 UTC (9:17 a.m. Denver in winter and 10:17 a.m. in summer). To run early, open **Actions → Jet Lag Pages → Run workflow** on main and tick the refresh box. Leave it unchecked to rebuild from the saved data. The workflow runs the tests and build before committing any refreshed snapshots. A failed refresh leaves the last published site in place. Review the failed step for league changes, official score corrections or missing games.

For a local import on a branch, run these commands. The [Sleeper API](https://docs.sleeper.com/) player directory is large. The importer loads it once for both leagues. Avoid repeated imports on the same day.

```sh
node scripts/update.mjs
node --test tests/*.test.mjs
node scripts/build.mjs preview.html
git diff --stat
```

## What the numbers mean

- `data/teams.json` maps league members. The public page omits Sleeper account IDs. `data/leagueHistory.json` holds completed seasons starting in 2015, team names and confirmed Finals MVPs. Empty final tables stay out of career rankings.
- `data/archive.json` contains weekly scores, trades and picks from 2022–25 Dynasty and 2023–25 Redraft. `data/current.json` holds 2026. The recaps use only games through the selected week. Optional commissioner notes can go in the top-level `notes` array of current.json with fields `league`, `year`, `week`, `text` and `author`.
- Each game stores week, both owners and both scores. Six verified 2024 Redraft commissioner adjustments are stored separately from the original starter scores. Two changed game outcomes. Noah’s 2023 Redraft weekly scores total one point more than his official season total. Both sources are preserved.
- `data/postseason.json` uses actual championship and consolation brackets. The simulator changes only on-screen picks. Combined rivalry records add completed championship-bracket games. The weekly record book covers the regular season.
- `data/lineups.json` contains starter and optimized totals plus draft-season production. Historical reserve and taxi designations are incomplete, so the model measures full-roster potential. Draft grades use same-position peers and require enough scored weeks. They exclude future dynasty value.
- Each draft pick stores overall pick, round, selecting owner, name, position and original slot owner. Traded pick arrays store year, round and original owner. Two ownership gaps in the Dynasty archive are labeled in the trade trees.

## Season rollover

After the playoffs, confirm placements and Finals MVPs in the history file. Freeze both completed regular seasons in the archive before replacing the current data. Add the new league IDs and owner mappings, verify draft slots and playoff rules, and update the importer and season-specific tests together. Review any change to settled games before publishing. The weekly job never invents a final table or switches leagues on its own.
