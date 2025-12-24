const BASE = "https://api.sleeper.app/v1";

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} - ${url}`);
  return res.json();
}

export function getLeague(leagueId) {
  return getJson(`${BASE}/league/${leagueId}`);
}

export function getUsers(leagueId) {
  return getJson(`${BASE}/league/${leagueId}/users`);
}

export function getRosters(leagueId) {
  return getJson(`${BASE}/league/${leagueId}/rosters`);
}
export function getDraft(leagueId) {
  return getJson(`${BASE}/league/${leagueId}/draft`);
}

export function getDraftPicks(leagueId) {
  return getJson(`${BASE}/league/${leagueId}/draft_picks`);
}

export function getMatchups(leagueId, week) {
  return getJson(`${BASE}/league/${leagueId}/matchups/${week}`);
}

export function getTransactions(leagueId, week) {
  return getJson(`${BASE}/league/${leagueId}/transactions/${week}`);
}

export function getPlayerStats(season, week) {
  return getJson(`${BASE}/stats/nfl/${season}/${week}`);
}

export function getAllPlayers() {
  return getJson(`${BASE}/players/nfl`);
}