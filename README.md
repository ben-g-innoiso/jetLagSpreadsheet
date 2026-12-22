# THIS LEAGUE.

[Open Jet Lag Football](https://bgriff26.github.io/jetLagSpreadsheet/). The record book covers **Rome Odunze Breakout Year?** (Dynasty) and **Jet lag so no** (Redraft). The two league IDs in `scripts/refresh.mjs` identify the current Sleeper leagues even if the display names change.

GitHub Pages serves a standalone HTML file from Ben’s fork. The build embeds the scores, charts, CSS and JavaScript. Visitors make no calls to Sleeper. Deep links use the hash, so they also work under the repository subdirectory. The Pages workflow deploys only the generated `site/` directory. This fork has no custom domain. The original root CNAME belongs to Noah and stays out of this fork’s build.

## Home and sharing

Choose your team above the cover to personalize Home in this browser. Use **Change team** to switch or reset. With no saved team, **My week** offers the owners available for that season. A shared link with an owner goes straight to that report without changing the saved team.

The opening round shows the championship matchups for the selected leagues. The points explanation appears only when the final regular-season standings and the official opening games agree. A new issue replaces the opening-round cover automatically. Use the four shortcuts under the header for My Week, Standings, Scores and Playoffs. Older links such as [Week 8 scores](https://bgriff26.github.io/jetLagSpreadsheet/#home/both/8) open that week on the Scores page.

| Section | What you’ll find |
| --- | --- |
| Home | The cover story, your team, Ask Jet Lag and the Insider lead |
| Game Day | Scores, box scores, standings, matchups, weekly recaps, Clubhouse and playoffs |
| Teams | Owners, comparisons, GM ratings, team outlook and roster moves |
| Trades | Insider, deals, grades, partners and trade trees |
| Draft | Draft room, grades, future picks, rookie classes, Redraft tools and mock drafts |
| Stats | Rankings, schedule swaps, charts, lineups and player logs with draft and trade history |
| Museum | Trophy room, seasons, records, career honors, Legends, Wrapped and exhibits |

Escape closes the phone menu. Each section has its own links below the header. Data notes live in the footer. The original hash routes remain available.

Draft and deal searches cover every matching season. The lists initially show 24 picks or 12 trades. Use **Show more** to expand them. Search text, owner, season, trade partner and expanded count travel in the link. For example, `#draft/dynasty/2023/jeremy/Bryce%20Young` opens one pick, and `#trades/both/all/bennyg~jaylos` opens the pair’s deals. Trade grades show 12 deals at a time and use the entire selection for standings.

**Draft → Future picks** has one inventory with two views. **By owner** shows picks held across years. **By year** groups them by original slot. Both use the latest saved transfers and show first-round totals by year.

For the next Dynasty rookie draft, identify the six playoff teams from the confirmed championship bracket, including both byes and any commissioner changes. The other six pick in ascending order of regular-season Max PF. Use Sleeper’s potential points (`ppts` and `ppts_decimal`) saved as `maxPF` in Dynasty standings. Assign slots to the original teams before applying transfers in each round. Later draft years show ownership only.

**Playoff order is provisional.** Use slots 7–8 for first-round exits and 9–10 for semifinal exits. Within each pair, project lower regular-season Max PF first. The runner-up gets 11 and the champion gets 12. Ignore third-place, fifth-place and consolation games. This reproduces the 2026 rookie draft, but earlier seasons differ. Historical drafts stay unchanged.

The Future picks page uses saved results only. Wait for the full field and Week 14 standings, then wait for both winners in each elimination round. Missing Max PF leaves the affected group open and a tie leaves the tied slots open. In **Playoffs → Dynasty → Championship**, choosing winners previews the impact on next year’s firsts with current ownership. Resetting or leaving clears the scenario.

The standard Pages build copies `src/jet-lag.jpg` for link previews. All hash links share the same image and description. Use a weekly share card for a specific matchup or story.

## Weekly desk

Start at [Jet Lag Weekly](https://bgriff26.github.io/jetLagSpreadsheet/#recaps/both). Choose a season and week for the edition. **Copy recap** includes the permanent link for the chat. **Share card** makes an image on your device. Open a matchup for the starters, then follow the box score for the bench. The issue links to the next preview. [My week](https://bgriff26.github.io/jetLagSpreadsheet/#cross/both) combines the two formats for shared owners and follows playoff games and byes separately.

Tuesday’s scheduled refresh uses one player directory and caches each league response for the run. It validates the two current leagues, saves the settled results and writes the dates and result checksums in `data/editions.json`. A weekly issue requires every game in both brackets to settle. The previous edition remains available during play. The Git history preserves each publication. The site assembles old editions from saved data, so corrections can appear in earlier weeks.

- To add a cover, use the Week 14 `copy` object in `data/editions.json` as a template. Its keys are `both`, `dynasty` and `redraft`. Use a relative hash path without the leading # for the evidence. The optional `games` text is keyed by format and winning owner. Use `data/current.json` notes for approved owner quotes. Review and restore any retired copy after a score correction.
- For a Thursday preview, share [Game previews](https://bgriff26.github.io/jetLagSpreadsheet/#preview/both) and [Pick ’em](https://bgriff26.github.io/jetLagSpreadsheet/#club/both/picks). Automatic favorites use the last complete regular-season power rankings. The next known slate locks during the weekly import, before Thursday 00:00 UTC. Never enter retrospective picks. Confirm any early kickoffs before publishing guest cards.
- Picks and ballots are local to each browser. Owners can copy an entry to the group chat. Verify the message arrived before kickoff and approve the public nickname. Append the reviewed entry objects from the export to `guests` or `ballots` in `data/community.json`. Keep one guest per league and week and one ballot per owner, league and season. The guest timestamp comes from the device. Only approved entries should be committed. The model’s locked picks stay in `picks`. A tied game is void. The higher score wins Pick ’em even where the lower score advances in the toilet bowl.
- For a rivalry story, append an approved object to `rivalries` with `league`, `a`, `b`, `title` and `story`. Use owner keys for both sides. The [Museum](https://bgriff26.github.io/jetLagSpreadsheet/#museum/both/trophies) automatically links the series and a printable poster. The belt, survival, combined standings and museum awards are unofficial side competitions.
- After the three playoff issues, ask in the group chat which pieces people shared and who wants to make next season’s first picks. No chat messages are sent by the site.

## Jet Lag Insider

Open **Trades → Insider** or `#insider/both`. The trade wire uses this season’s completed deals from the saved Sleeper snapshot. The lead is the latest league tip or editorial update, or a hypothetical trade idea when no tips are available. Filter by league and owner. A story link uses `#insider/dynasty/tracker/all/story-key`. The current model’s scenarios have individual links, too. A scenario can drop out after a roster or price refresh.

### Posting a tip

**Submit a tip** uses the shared league code and explicit public consent. A rumor appears immediately as **Rumored**. Rejected offers require an extra confirmation that both managers agreed to publish the terms. The sender goes straight to the story after a successful post. An empty byline displays as Anonymous. A code proves access to the league code only, so aliases and reports are unverified. There is no access to private Sleeper offers.

Home and the Insider feed, tracker and rejected offers use one public endpoint, `https://jetlag-insider.bengriffith.chatgpt.site/tips`. These views refresh when opened and every minute while visible. The latest 500 submissions live separately from GitHub Pages in the Jet Lag Insider service’s D1 database. If the service is down the league archive still works. The form keeps its text for a retry. Identical submissions return the existing story. No submissions are written to the league repository automatically.

The service checks the code, managers, field lengths, consent and common contact details. It limits new stories to 12 a minute across both leagues. Keep the code out of public copy, source, URLs and the browser’s saved preferences. Share it privately with members. To rotate, set the service’s `LEAGUE_CODE_SHA256` secret to the lowercase SHA-256 hex digest of the new 12-character uppercase alphanumeric code without separators and redeploy the service. To withdraw a live submission add its story key to the comma-separated `HIDDEN_TIPS` service variable and redeploy. Also remove any editorial copy. If league membership changes, update the service’s active manager lists.

### Updating a story or adding an editorial report

Initial tips require no editor review. To update a published report, reuse its story key and original date in the saved list below. The saved entry takes precedence on the league site. Only editorial reports can change status or count toward a source’s record.

1. Keep drafts and private messages out of Git. Verify consent for the public wording and alias, including permission from both managers for a rejected offer. Remove contact details, screenshots, account IDs and identifying material. Check the relevant assets and dates.
2. Add only reviewed public copy to `insider` in `data/community.json`. Each entry needs `approved: true`, a unique lowercase `key` (letters, digits and hyphens), `league`, manager keys `a` and `b`, first publication `date` (UTC YYYY-MM-DD), `headline` (up to 100 characters) and `body` (up to 500). Optional `byline` is a public alias of up to 24 characters. Omit it for Anonymous. Reserve `all` and the four status words for filters.
3. For `kind: "tip"` add `updated` (UTC date) and `status`. Start at `rumored`. Use `confirmed` when a manager acknowledges discussions and `dead` once talks end. For `done` verify the terms yourself and add the matching `tradeId` string from the saved trades. Build checks enforce league, participants, dates and one tip per completed trade. Keep the same story key and first publication date when updating the status. For `kind: "rejected"` include `toA` and `toB` (up to 150 characters each) describing what each manager would receive. Omit status fields.
4. Run the tests and preview build below. Review the filtered feed and direct link before publishing. The build rejects drafts, unknown fields and invalid closures. Public alias hit rates count done deals divided by done plus dead, with at least two closed tips in the selected league and owner scope. Use consistent aliases and verify ownership privately. Anonymous tips and unresolved reports are excluded.

### How trade ideas work

The model checks one-for-one swaps between different QB, RB, WR and TE positions on the saved rosters. A player needs at least four recorded regular-season weeks in that league. Count bench results and recorded zeroes. Skip missing weeks and round each average to hundredths. Both players need at least five points per week. The gap may be at most 20% of the higher Superflex market value for Dynasty or scoring average for Redraft. Both Dynasty quotes are required.

Reseat each roster with the box score lineup solver, including flex and superflex and omitting kickers and defenses. Both full lineups must improve. Keep one swap per manager pair. In weekly points, rank by both gains plus the smaller gain again, minus five times the fractional gap. Add 0.20 per previous deal together in that league (up to three) and 0.25 per Dynasty team that fits its outlook. Contender and Win now need at least a one-point gain. Building and Retool need a market gain. These are what-if comparisons without injury, schedule or trade deadline adjustments. They have no effect on grades, official results or rumor accuracy.


## Matchups, charts and owner stories

If browser storage is unavailable, the chosen team lasts for the tab session. There is no sign-in or server-side profile.

- [Matchup Center](https://bgriff26.github.io/jetLagSpreadsheet/#match/dynasty/2026/15/jeremy) opens from weekly scores, previews and box scores. Rankings and radar use earlier regular-season games. The form and position comparison can also include earlier postseason games. Use **Compare** for any two owners and their career radar.
- [Doubleheader](https://bgriff26.github.io/jetLagSpreadsheet/#double/both/2026/15/joemass) compares the two scheduled opponents against earlier scores from the same NFL week. Byes have no replay. The higher score wins the comparison, including on the lower side of a bracket. Ties stay separate. [Playoff rewind](https://bgriff26.github.io/jetLagSpreadsheet/#rewind/dynasty/2026/14/chris) shows model estimates and confirmed brackets as of each selected week.
- [League charts](https://bgriff26.github.io/jetLagSpreadsheet/#charts/both) links each schedule cell to the weekly replay. Career and transaction charts explain which seasons and scores they count. [Offseason HQ](https://bgriff26.github.io/jetLagSpreadsheet/#offseason/dynasty/window) switches between the dynasty roster and the redraft draft board.
- [Legends](https://bgriff26.github.io/jetLagSpreadsheet/#legends/both) includes all-time starters, title runs, rivalries and record chases. [Wrapped](https://bgriff26.github.io/jetLagSpreadsheet/#wrapped/both) supports chapter links and individual downloads in PNG and SVG. Older years without weekly results get a shorter edition.
- **The back page** uses the records available at the selected week. Butterfly Effect looks backward for a single modeled bench substitution that would change the field, keeping every other score fixed. Fraud Watch requires a winning record at least one win above all-play expectation. Pain Index explains its weights beside each edition.
- Approved, attributed paragraphs in `current.notes` appear in Commissioner’s Corner. For optional preseason playoff predictions add reviewed entries to the `preseason` array in `data/community.json`. Each needs `league`, `year`, a public `name`, an ISO timestamp `lockedAt` and a `field` of six unique owner keys. The site grades these from Week 14 and uses the same conservative first-Thursday deadline as the weekly publisher. Check for earlier kickoffs before accepting entries. Leave the array absent when nobody submitted picks.

## League museum and team building

- **Museum → Trophy room** (`#museum/both/room/2025`) opens the championship wall. Select a year for both champions or filter to a league. Titles, runners-up, team names and Finals MVPs come from completed results in `leagueHistory.json`. The asterisks from 2021 remain. A score appears only if the saved championship game matches both finalists and the archived winner. The closest final counts only verified scores. Open **Title card** for a team-colored PNG or SVG with the Finals MVP and archived result. The rivalry trophies remain a separate exhibit.
- **Teams → GM ratings** (`#museum/both/ratings/bennyg`) shows an unofficial report card and allows a PNG or SVG download. Each completed league season with roster and lineup data ranks each skill against peers on a 50–99 scale. Ties share the average rank. Draft class score and graded trade win rate have 20% weight each. Lineup efficiency, points from starts by in-season waiver and free-agent additions, regular-season win rate and playoff finish each have 15%. Ties earn half a win. Non-playoff finishes tie. Unresolved trades and missing skills are omitted. Four skills qualify a season. Career ratings weight the average score for each skill across eligible league seasons and redistribute missing weights. Badges require an 85. Dynasty trade and draft outcomes use the latest saved production, so previous years can change.
- **Ask Jet Lag** indexes preset questions and drafted players locally. Home searches the whole selected league. In the museum, filter by manager, type a keyword or surname, and open the source for the answer. The sent-picks question traces two-team Dynasty deals through subsequent transfers. Try `#museum/dynasty/ask/bennyg/flips` or `#museum/dynasty/ask/jeremy/pick-dynasty-2023-3`. **This week in league history** in Weekly replays a close game from the same week in an earlier season. A Dynasty market reveal appears only in the latest saved issue.
- **Teams → Outlook → Team grades** (`#offseason/dynasty/grades`) compares official regular-season PPG with the future value of each roster. Future weights the relative rank of the ten most valuable priced players at 70% and the rank of the next two drafts’ pick value at 30%. Unknown prices, small samples and the as-of dates matter. A team needs ten priced players and all its picks priced for a future grade.
- **Draft → Mock draft** (`#offseason/dynasty/mock/2026/bennyg`) runs locally. Select a manager before editing the board. Dynasty respects saved results, byes and transfers. For practice only, advance the higher Max PF team in open games. Use alphabetical placeholders for ties and missing totals. Redraft uses the latest player pool in snake order. Edit the original seats or paste one position and name per line, in ranked order. Search available players by name or position. Simulated trades exchange unspent picks and never change saved rights. Navigation resets the simulation. The board is a practice watchlist. Check declarations and add a new class in `src/mock.js` each offseason. If no class exists, paste a custom board.
- **Dynasty auto-picks** draw from the top 9, 12, 15 or 18 remaining names in rounds 1 through 4. The five scoring weights are 45% board rank, 25% position need, 15% past rookie picks in this round, 10% positional scarcity and 5% team outlook. Board rank measures rookie value. The market snapshot prices current roster depth. Redraft keeps its original rank curve and 45% relative boost per historical pick at the position in the same round, capped at three.
- **Position need** compares every team at QB, RB, WR and TE using inverse league percentiles. Points per start gets 50%, market value at the last required starting spot gets 35% and roster headcount gets 15%. Use QB2 for Superflex and exclude ordinary flex spots from fixed requirements. Missing measures receive the midpoint. Each selection leaves 35% of that team’s prior need at the position, including manual and traded picks. Undo and restart rebuild these counts from the remaining draft log.
- **Other factors** use a linear board score starting at 1 and falling by the reciprocal of the round’s candidate limit per rank. History counts up to three selections divided by three, excluding the startup. Scarcity divides required slots by required slots plus available players at that position in the next 12. Contender and Win now teams lean toward RB. Building and Retool teams favor QB and WR over RB. Unknown outlooks are neutral.
- **Odds** use the same weights for every auto-pick. Convert the 100-point score to a relative weight with `exp((score - 45) / 15)`. This preserves the original ranking curve for equally fitting players. The on-clock bars show each position’s share of the total weight. Player availability is the percentage remaining at your next pick in 100 separate simulations. Each trial starts with the mock’s picks so far and adjusts needs after every simulated selection. On the clock, the estimate assumes you pass this pick.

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
- `data/lineups.json` contains starter and optimized totals plus draft-season production. Historical reserve and taxi designations are incomplete, so the model measures full-roster potential. The original draft grades and draft honors use same-position peers and require enough scored weeks.
- Each draft pick stores overall pick, round, selecting owner, name, position and original slot owner. Traded pick arrays store year, round and original owner. Two ownership gaps in the Dynasty archive are labeled in the trade trees.

- `data/boxes.json` saves roster rows with starters first, then reserves. The replay holds all other scores fixed. The swap model can rearrange slots and uses available position information. Some reserves might have been ineligible at kickoff. Regular-season ranks and all-play use official totals.
- `data/office.json` records adds, drops, drafts, deals and current pick ownership. Moves use completion time in Denver. The trade tracker uses completion dates in UTC. Missing bids stay unknown.
- Both leagues award five spots by record and the sixth to the remaining team with the most points. The [Playoff Machine](https://bgriff26.github.io/jetLagSpreadsheet/#race/dynasty) uses 3,000 simulated seasons and lists its tiebreak and matchup assumptions. Confirmed brackets take priority.

### Draft grades

Under **Draft → Grades**, choose an owner and open a pick. `#assets/dynasty/grades/2025/bennyg/career/13` opens the 13th pick of the 2025 Dynasty draft. **To date** follows Dynasty selections across seasons. **Year 1** limits the same method to the draft season. Redraft always stops at season end. **Original** preserves the old draft-season comparison and the Hall of Fame and Shame records.

- Join the draft slot to the player ID in `office.json`, then follow regular-season roster rows in `boxes.json`. The weekly benchmark is the median starter score at the player’s position in that league, including flex and superflex starts. We use the draft position when available for that season, otherwise the saved player directory. Round weekly medians and peer averages to the nearest hundredth before subtracting.
- Each rostered week earns only points above that benchmark. Include bench results and performances after a trade. Show actual starts for the drafter separately. No playoff games, team score adjustments, trade proceeds or future estimates enter the grade. Missing weeks are unobserved, so limited roster coverage can depress returns.
- Require at least four recorded weeks. Compare the total with the mean of the 12 nearest other eligible picks in that draft across positions, with earlier picks winning distance ties. The best player taken in the next 12 slots is for context only.
- Divide the difference by the population standard deviation of eligible pick values within that draft. Scores at or above 1 and ⅓ earn A and B. Scores at or below −1 and −⅓ earn F and D. Everything between −⅓ and ⅓ earns C. Missing comparisons and zero spread leave a dash. Owner scores divide the sum of graded pick scores by the square root of graded pick count, with the same thresholds. Owner rankings use this score and show the unscaled net point difference alongside it.

Every player in the Draft room opens a pick breakdown. Use **Previous** and **Next** to move between picks and **Draft room** to return to the season. Redraft shows the selected season’s starts and rank. Dynasty includes links to trades involving that exact draft slot, including trades made before draft day. Picks below the four-week minimum retain their available weekly scores and links.

#### Dynasty market and recent form

On **To date**, open [Bryce Young’s pick](https://bgriff26.github.io/jetLagSpreadsheet/#assets/dynasty/grades/2023/jeremy/career/3) to compare production with the latest season and the Superflex market. Season rank uses total regular-season points in this league’s starting lineups at the same position, including Superflex, across all owners. Ties share a rank. Average points per start excludes bench weeks. These figures and market values are context only. Neither changes a grade.

[Data from Stats Guy Fantasy](https://statsguyfantasy.com) via the [rankings API](https://statsguyfantasy.com/developers/docs). Use Superflex Dynasty, four-point passing TDs and no TE premium. The market reflects trades across leagues and does not filter for our exact half-PPR settings. Compare ranks across dates. The value scale can change. “No quote” means the player was missing from that snapshot.

Tuesday’s league refresh also checks prices. Run `node scripts/market.mjs` to update `data/market.json` separately. The importer joins by player ID and saves drafted and traded Dynasty players as `[position, position rank, overall rank, trade value]`. It reuses the day before each draft and September 1 of the latest season when available. Add the day before each new Denver-local draft date to `cutoff` in the script. A failed lookup keeps the previous file. No market or Sleeper requests run in the browser.

### Trade records

**Dynasty → Rank by** switches between **Starter points**, **Market then** and **Market now**. **Both** keeps the two leagues’ starter records together and shows the market breakdown for Dynasty trades. Redraft has no Dynasty prices. Select **Changed winners only** for the deals where each owner led at one of the two dates. Open `#verdicts/dynasty/all/all/1228025415973490688` to follow a future second-round pick to Denzel Boston.

- **Market then** uses the latest price before the archived UTC trade date. The [Stats Guy Fantasy batch evaluator](https://statsguyfantasy.com/developers/docs) looks back up to 14 days from the previous day. Use the actual quote dates. A future pick is priced by year and round. For trades dated on or after draft day, prefer a known slot price and fall back to a generic round estimate if needed. The rookie market excludes 2022 startup slots.
- **Market now** follows the original players and the players actually selected with traded picks, even after another owner takes over the pick. Future picks remain round estimates. Use the latest saved player rankings and 12-team rookie pick quotes. One absent price on either side leaves that market comparison open. An unpriced player never gets zero. Ignore later proceeds from selling those assets.
- Total each package separately on each date. A larger total wins and an exact tie earns half a win. The net value column sums those margins for the selected view. Compare prices within each date because the scale can move. Ties and incomplete comparisons never count as changes of winner. Each view has its own count of graded trades.
- `node scripts/market.mjs` also updates trade prices. The weekly job reuses historical quotes in `data/market.json` and refreshes outstanding picks. The batch importer pools public asset IDs by date, with no owners, league IDs or transaction IDs in pricing requests. Failed validation leaves the previous file in place.

#### Starter points

Open **Trades → Grades → Trade records**. Choose an owner to rank their deals worst or best first. For example, `#verdicts/both/all/jeremy/worst` shows Jeremy’s entire archive. Open a deal, then **Deal & box scores** for a link to that comparison and every counted start. The trade year selects transactions, not the year in which the players scored.

- Each two-owner deal compares the original packages by regular-season starter points in that league, rounded to hundredths per start. The completion week counts only starts attributed to that acquisition or a later one. Dynasty follows production through the latest snapshot. Redraft stops after the trade season. Bench points, commissioner adjustments, postseason games and later returns from flipping the package are excluded.
- Players follow their IDs across owners. A pick follows the actual player selected for its league, year, round and original slot owner, whoever drafted him. The same player can appear in different deals. **Trades → Grades → Recipient points** separately measures direct starts until each recipient loses the player.
- The higher total earns one win and the other side one loss. Equal totals earn a tie worth half a win in win percentage. Open trades with future picks, incomplete records or more than two sides are listed separately and excluded from W–L–T and net points. These unofficial grades measure production to date. They can change as games are played and favor packages with more time to produce.

## Season rollover

After the playoffs, confirm placements and Finals MVPs in the history file. Freeze both completed regular seasons in the archive before replacing the current data. Add the new league IDs and owner mappings, verify draft slots and playoff rules, and update the importer and season-specific tests together. Review any change to settled games before publishing. The weekly job never invents a final table or switches leagues on its own.
