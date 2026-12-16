# THIS LEAGUE.

The [Jet Lag record book](https://jetlagspreadsheet.com/) covers **Rome Odunze Breakout Year?** (Dynasty) and **Jet lag so no** (Redraft). League names change over time. Use the IDs in the archive to identify each season. The current importer accepts just those two leagues.

## Try it

Use Node 22 or later. There are no packages to install. From the repository root, run the following commands.

```sh
node --test tests/*.test.mjs
node scripts/build.mjs preview.html
```

Open `preview.html` directly for a self-contained copy with all four data files embedded. For the deployed layout and relative URLs, run these commands and visit [the local preview](http://127.0.0.1:8000/).

```sh
node scripts/build.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

## Work together

1. Check the latest upstream main and sync the fork before starting a feature. Keep the old `ben-first-commit` branch as the original archive.
2. Create a small branch in Ben's fork. Describe one change in Codex and use VS Code for manual edits if you like.
3. Run the tests and build a preview. On desktop and a phone, check the standings, both league filters, an owner page and a comparison link such as `#compare/bennyg/noah/redraft`. Verify that filters change the numbers and that Back works.
4. After Ben reviews the preview, open a pull request to Noah's main with a summary and test results. A merge to Noah's main triggers the existing GitHub Pages deployment. Verify the live link after deployment. Revert that pull request if necessary.

Keep the custom domain on Noah's production repo. A fork preview should use its own github.io address, leave the custom domain unset, and exclude the production CNAME. All in-app paths work below a project subdirectory.

## Data and refreshes

- `data/teams.json` and `data/leagueHistory.json` are the curated sources. Empty results represent unfinished seasons. Add confirmed placements and Finals MVPs by hand after the playoffs.
- `data/archive.json` contains the 2022–25 Dynasty and 2023–25 Redraft weekly scores, trades and picks recovered from [the December 2025 branch](https://github.com/bgriff26/jetLagSpreadsheet/tree/90d3331de79bc823ced8e7a26a6a7a7f7e6fa62c/src/data).
- `data/current.json` contains a separate 2026 snapshot. Regular-season standings are independent of playoff placements. Initial data came from the two connected Sleeper leagues via Flaim on December 15, 2026. Both drafts are complete.
- Each weekly game holds week, two owner keys and the two scores. Draft picks hold overall pick, round, selecting owner, player name and position. Each trade groups received assets by owner. Pick arrays hold year, round and original owner. The original import stored the pick of origin under `fromTeamId`. New imports read Sleeper’s `roster_id` for origin, `previous_owner_id` for sender and `owner_id` for recipient.

For a manual update, run this on a new branch after weekly scoring settles. The player directory is large, so run it at most once per day.

```sh
node scripts/refresh.mjs
node --test tests/*.test.mjs
node scripts/build.mjs preview.html
git diff --stat
```

The [Sleeper API](https://docs.sleeper.com/) is used only by the refresh script. It validates league IDs, owner assignments, full weeks, matchups, wins, losses, ties, points for and against, existing trades and completed drafts before replacing the snapshot. A failed import leaves the last working file intact. Check any commissioner scoring overrides before changing an expected total. Review the diff before publishing. No periodic job runs from this branch.

At rollover, freeze the completed weekly data in the archive, add the next two season IDs to the history and update the importer, draft baseline and tests. Confirm the new league names and owner mappings. Keep both final tables separate.

## Known historical discrepancy

The saved 2024 Redraft weekly scores yield different win totals for David, Noah and Jeremy than the original standings. Review Weeks 3 and 11 and any commissioner adjustments before editing the data. Owner careers use the curated final archive. Comparisons, records and schedule luck use the saved weekly results. The app labels affected views.
