import leagueHistory from "./leagueHistory.json";
import sleeperStandings from "./sleeperStandings.generated.json";

/**
 * leagueHistory.json shape (your file):
 * [
 *   { year: 2015, league: "redraft", results: [...] },
 *   { year: 2016, league: "redraft", results: [...] },
 *   ...
 * ]
 *
 * sleeperStandings.generated.json shape:
 * {
 *   generatedAt: "...",
 *   seasons: [
 *     { leagueType: "dynasty"|"redraft", year: 2022, results: [...] },
 *     ...
 *   ]
 * }
 */

// Normalize league key to a consistent name
function normalizeLeagueType(x) {
  const v = String(x || "").toLowerCase();
  if (v === "dynasty") return "dynasty";
  if (v === "redraft") return "redraft";
  return v; // fallback
}

// --- Helpers: find seasons in each source ---

function getHistorySeason(leagueType, year) {
  const seasons = Array.isArray(leagueHistory) ? leagueHistory : [];
  const lt = normalizeLeagueType(leagueType);

  return seasons.find(
    (s) => normalizeLeagueType(s.league ?? s.leagueType) === lt && Number(s.year) === Number(year)
  );
}

function getSleeperSeason(leagueType, year) {
  const seasons = sleeperStandings?.seasons ?? [];
  const lt = normalizeLeagueType(leagueType);

  return seasons.find(
    (s) => normalizeLeagueType(s.leagueType ?? s.league) === lt && Number(s.year) === Number(year)
  );
}

// --- Public API ---

/**
 * Returns ALL seasons from both sources, normalized to:
 * { year, leagueType, results, _source, ...rest }
 *
 * If the same (leagueType, year) exists in both:
 * - we keep leagueHistory and ignore sleeper for that year (since leagueHistory may include extra fields)
 */
export function getAllSeasons() {
  const history = (Array.isArray(leagueHistory) ? leagueHistory : []).map((s) => ({
    ...s,
    leagueType: normalizeLeagueType(s.league ?? s.leagueType),
    _source: "leagueHistory",
  }));

  const sleeper = (sleeperStandings?.seasons ?? []).map((s) => ({
    ...s,
    leagueType: normalizeLeagueType(s.leagueType ?? s.league),
    _source: "sleeperGenerated",
  }));

  const seen = new Set(history.map((s) => `${s.leagueType}:${Number(s.year)}`));
  const merged = [...history];

  for (const s of sleeper) {
    const key = `${s.leagueType}:${Number(s.year)}`;
    if (!seen.has(key)) merged.push(s);
  }

  // newest first
  merged.sort((a, b) => Number(b.year) - Number(a.year));
  return merged;
}

/**
 * Returns { source, season } where season is from leagueHistory if present, otherwise sleeperGenerated.
 */
export function getSeason(leagueType, year) {
  const historySeason = getHistorySeason(leagueType, year);
  if (historySeason) return { source: "leagueHistory", season: historySeason };

  const sleeperSeason = getSleeperSeason(leagueType, year);
  if (sleeperSeason) return { source: "sleeperGenerated", season: sleeperSeason };

  return { source: "none", season: null };
}

/**
 * Returns a normalized "results array" for the season.
 */
export function getSeasonResults(leagueType, year) {
  const { season } = getSeason(leagueType, year);
  if (!season) return [];

  // Both of your sources use `results`, but keep a few fallbacks just in case.
  if (Array.isArray(season.results)) return season.results;
  if (Array.isArray(season.standings)) return season.standings;
  if (Array.isArray(season.rows)) return season.rows;
  if (Array.isArray(season.teams)) return season.teams;

  return [];
}

/**
 * Returns available years for a leagueType, newest first.
 */
export function getAvailableYears(leagueType) {
  const lt = normalizeLeagueType(leagueType);
  const seasons = getAllSeasons();

  const years = seasons
    .filter((s) => normalizeLeagueType(s.leagueType ?? s.league) === lt)
    .map((s) => Number(s.year))
    .filter((y) => Number.isFinite(y));

  return Array.from(new Set(years)).sort((a, b) => b - a);
}
