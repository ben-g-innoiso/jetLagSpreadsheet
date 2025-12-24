// src/data/statsEngine.js
// Core statistics calculation module
//
// Provides computed stats from raw data for:
// - Head-to-head records
// - Weekly scoring trends
// - Trade analysis
// - Draft performance
// - Waiver activity
// - Owner career stats

import teams from './teams.json';
import leagueHistory from './leagueHistory.json';
import matchupsData from './matchups.generated.json';
import transactionsData from './transactions.generated.json';
import draftsData from './drafts.generated.json';

// ============================================================================
// HELPERS
// ============================================================================

const teamMap = Object.fromEntries(teams.map(t => [t.id, t]));

function isActiveOwner(teamId, leagueType = null) {
  const team = teamMap[teamId];
  if (!team) return false;
  if (leagueType === 'dynasty') return team.dynastyActive;
  if (leagueType === 'redraft') return team.redraftActive;
  return team.dynastyActive || team.redraftActive;
}

function getActiveOwners(leagueType = null) {
  return teams.filter(t => {
    if (leagueType === 'dynasty') return t.dynastyActive;
    if (leagueType === 'redraft') return t.redraftActive;
    return t.dynastyActive || t.redraftActive;
  });
}

// ============================================================================
// HEAD-TO-HEAD STATS
// ============================================================================

/**
 * Get head-to-head record between two owners
 * @param {string} team1Id
 * @param {string} team2Id
 * @param {string} leagueType - "dynasty" | "redraft" | null (both)
 * @returns {Object} H2H stats including wins, losses, points, matchups
 */
export function getHeadToHeadRecord(team1Id, team2Id, leagueType = null) {
  const seasons = leagueType
    ? matchupsData.seasons.filter(s => s.leagueType === leagueType)
    : matchupsData.seasons;

  let wins = 0, losses = 0, ties = 0;
  let ptsFor = 0, ptsAgainst = 0;
  let highestPts = 0, lowestPts = Infinity;
  let highestPtsAgainst = 0, lowestPtsAgainst = Infinity;
  const matchups = [];

  for (const season of seasons) {
    for (const week of season.weeks) {
      for (const matchup of week.matchups) {
        const isTeam1In = matchup.team1.teamId === team1Id || matchup.team2.teamId === team1Id;
        const isTeam2In = matchup.team1.teamId === team2Id || matchup.team2.teamId === team2Id;

        if (isTeam1In && isTeam2In) {
          // This is a matchup between team1 and team2
          const team1Data = matchup.team1.teamId === team1Id ? matchup.team1 : matchup.team2;
          const team2Data = matchup.team1.teamId === team2Id ? matchup.team1 : matchup.team2;

          if (team1Data.points > team2Data.points) wins++;
          else if (team1Data.points < team2Data.points) losses++;
          else ties++;

          ptsFor += team1Data.points;
          ptsAgainst += team2Data.points;

          highestPts = Math.max(highestPts, team1Data.points);
          lowestPts = Math.min(lowestPts, team1Data.points);
          highestPtsAgainst = Math.max(highestPtsAgainst, team2Data.points);
          lowestPtsAgainst = Math.min(lowestPtsAgainst, team2Data.points);

          matchups.push({
            year: season.year,
            leagueType: season.leagueType,
            week: week.week,
            team1Pts: team1Data.points,
            team2Pts: team2Data.points,
            winner: matchup.winner,
          });
        }
      }
    }
  }

  const games = wins + losses + ties;

  return {
    team1Id,
    team2Id,
    wins,
    losses,
    ties,
    games,
    winPct: games > 0 ? wins / games : 0,
    ptsFor,
    ptsAgainst,
    avgPtsFor: games > 0 ? ptsFor / games : 0,
    avgPtsAgainst: games > 0 ? ptsAgainst / games : 0,
    highestPts: games > 0 ? highestPts : 0,
    lowestPts: games > 0 ? lowestPts : 0,
    highestPtsAgainst: games > 0 ? highestPtsAgainst : 0,
    lowestPtsAgainst: games > 0 ? lowestPtsAgainst : 0,
    matchups,
  };
}

/**
 * Get full H2H matrix for all owners
 * @param {string} leagueType - "dynasty" | "redraft" | null
 * @returns {Object} Matrix of { [team1Id]: { [team2Id]: H2H stats } }
 */
export function getHeadToHeadMatrix(leagueType = null) {
  const seasons = leagueType
    ? matchupsData.seasons.filter(s => s.leagueType === leagueType)
    : matchupsData.seasons;

  const matrix = {};

  for (const season of seasons) {
    const h2h = season.h2hSummary || {};

    for (const [team1, opponents] of Object.entries(h2h)) {
      if (!matrix[team1]) matrix[team1] = {};

      for (const [team2, stats] of Object.entries(opponents)) {
        if (!matrix[team1][team2]) {
          matrix[team1][team2] = { wins: 0, losses: 0, ties: 0, ptsFor: 0, ptsAgainst: 0 };
        }

        matrix[team1][team2].wins += stats.wins || 0;
        matrix[team1][team2].losses += stats.losses || 0;
        matrix[team1][team2].ties += stats.ties || 0;
        matrix[team1][team2].ptsFor += stats.ptsFor || 0;
        matrix[team1][team2].ptsAgainst += stats.ptsAgainst || 0;
      }
    }
  }

  return matrix;
}

// ============================================================================
// WEEKLY SCORING STATS
// ============================================================================

/**
 * Get weekly scoring data for an owner
 * @param {string} teamId
 * @param {string} leagueType - "dynasty" | "redraft" | null
 * @param {number} year - Specific year or null for all
 * @returns {Object} Scoring stats including weeks, avg, boom/bust
 */
export function getWeeklyScoring(teamId, leagueType = null, year = null) {
  let seasons = matchupsData.seasons;

  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  const weeklyScores = [];

  for (const season of seasons) {
    for (const week of season.weeks) {
      for (const matchup of week.matchups) {
        const teamData = matchup.team1.teamId === teamId ? matchup.team1 :
                        matchup.team2.teamId === teamId ? matchup.team2 : null;

        if (teamData) {
          weeklyScores.push({
            year: season.year,
            leagueType: season.leagueType,
            week: week.week,
            points: teamData.points,
          });
        }
      }
    }
  }

  if (weeklyScores.length === 0) {
    return { teamId, weeks: [], avg: 0, stdDev: 0, boomWeeks: 0, bustWeeks: 0, consistency: 0 };
  }

  // Calculate stats
  const points = weeklyScores.map(w => w.points);
  const avg = points.reduce((a, b) => a + b, 0) / points.length;
  const variance = points.reduce((sum, p) => sum + Math.pow(p - avg, 2), 0) / points.length;
  const stdDev = Math.sqrt(variance);

  // Boom = top 25%, Bust = bottom 25%
  const sorted = [...points].sort((a, b) => a - b);
  const boomThreshold = sorted[Math.floor(sorted.length * 0.75)];
  const bustThreshold = sorted[Math.floor(sorted.length * 0.25)];

  const boomWeeks = points.filter(p => p >= boomThreshold).length;
  const bustWeeks = points.filter(p => p <= bustThreshold).length;

  // Consistency score (inverse of coefficient of variation, scaled)
  const cv = avg > 0 ? stdDev / avg : 0;
  const consistency = Math.max(0, 100 - (cv * 100));

  return {
    teamId,
    weeks: weeklyScores,
    totalWeeks: weeklyScores.length,
    avg: Math.round(avg * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    boomWeeks,
    bustWeeks,
    boomPct: boomWeeks / weeklyScores.length,
    bustPct: bustWeeks / weeklyScores.length,
    consistency: Math.round(consistency * 10) / 10,
    highestWeek: Math.max(...points),
    lowestWeek: Math.min(...points),
  };
}

/**
 * Get league-wide average scoring by year
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @returns {Array} Array of { year, leagueType, avgPoints }
 */
export function getLeagueAverageScoring(leagueType = null) {
  const seasons = leagueType
    ? matchupsData.seasons.filter(s => s.leagueType === leagueType)
    : matchupsData.seasons;

  const seasonAverages = [];

  for (const season of seasons) {
    const allScores = [];

    for (const week of season.weeks) {
      for (const matchup of week.matchups) {
        if (matchup.team1?.points) allScores.push(matchup.team1.points);
        if (matchup.team2?.points) allScores.push(matchup.team2.points);
      }
    }

    if (allScores.length > 0) {
      const avg = allScores.reduce((sum, pts) => sum + pts, 0) / allScores.length;
      seasonAverages.push({
        year: season.year,
        leagueType: season.leagueType,
        avgPoints: Math.round(avg * 100) / 100,
      });
    }
  }

  return seasonAverages.sort((a, b) => a.year - b.year);
}

/**
 * Get scoring trends across seasons for an owner
 */
export function getScoringTrends(teamId, leagueType = null) {
  const seasonStats = [];

  const seasons = leagueType
    ? matchupsData.seasons.filter(s => s.leagueType === leagueType)
    : matchupsData.seasons;

  for (const season of seasons) {
    const weeklyData = getWeeklyScoring(teamId, season.leagueType, season.year);

    if (weeklyData.totalWeeks > 0) {
      seasonStats.push({
        year: season.year,
        leagueType: season.leagueType,
        avgPoints: weeklyData.avg,
        totalPoints: weeklyData.weeks.reduce((sum, w) => sum + w.points, 0),
        gamesPlayed: weeklyData.totalWeeks,
        consistency: weeklyData.consistency,
      });
    }
  }

  return seasonStats.sort((a, b) => a.year - b.year);
}

// ============================================================================
// TRADE STATS
// ============================================================================

/**
 * Get trade history for an owner
 * @param {string} teamId - Specific owner or null for all
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 */
export function getTradeHistory(teamId = null, leagueType = null) {
  let trades = transactionsData.trades;

  if (teamId) trades = trades.filter(t => t.parties.includes(teamId));
  if (leagueType) trades = trades.filter(t => t.leagueType === leagueType);

  return trades.map(t => ({
    ...t,
    date: new Date(t.timestamp).toISOString().split('T')[0],
  }));
}

/**
 * Get trade partners for an owner
 * @param {string} teamId
 * @returns {Object} Map of { partnerId: tradeCount }
 */
export function getTradePartners(teamId) {
  const trades = getTradeHistory(teamId);
  const partners = {};

  for (const trade of trades) {
    for (const party of trade.parties) {
      if (party !== teamId) {
        partners[party] = (partners[party] || 0) + 1;
      }
    }
  }

  return Object.entries(partners)
    .sort((a, b) => b[1] - a[1])
    .reduce((obj, [k, v]) => ({ ...obj, [k]: v }), {});
}

/**
 * Get trade summary for all owners
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getTradeSummary(leagueType = null, year = null) {
  const summary = {};

  let trades = transactionsData.trades;
  if (leagueType) trades = trades.filter(t => t.leagueType === leagueType);
  if (year) trades = trades.filter(t => t.year === year);

  for (const trade of trades) {
    for (const party of trade.parties) {
      // Skip owners not active in this league type
      if (leagueType && !isActiveOwner(party, leagueType)) continue;

      if (!summary[party]) {
        summary[party] = { totalTrades: 0, playersAcquired: 0, playersTraded: 0, picksAcquired: 0, picksTraded: 0 };
      }

      summary[party].totalTrades++;

      // Count players
      if (trade.adds?.[party]) summary[party].playersAcquired += trade.adds[party].length;
      if (trade.drops?.[party]) summary[party].playersTraded += trade.drops[party].length;

      // Count draft picks
      for (const pick of trade.draftPicks || []) {
        if (pick.toTeamId === party) summary[party].picksAcquired++;
        if (pick.fromTeamId === party) summary[party].picksTraded++;
      }
    }
  }

  return summary;
}

/**
 * Get available years from trade data
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 */
export function getTradeYears(leagueType = null) {
  let trades = transactionsData.trades;
  if (leagueType) trades = trades.filter(t => t.leagueType === leagueType);
  const years = [...new Set(trades.map(t => t.year))];
  return years.sort((a, b) => b - a);
}

// ============================================================================
// WAIVER STATS
// ============================================================================

/**
 * Get waiver activity for an owner
 * @param {string} teamId - Specific owner or null for all
 * @param {number} year - Specific year or null for all
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 */
export function getWaiverActivity(teamId = null, year = null, leagueType = null) {
  let waivers = transactionsData.waivers;

  if (teamId) waivers = waivers.filter(w => w.teamId === teamId);
  if (year) waivers = waivers.filter(w => w.year === year);
  if (leagueType) waivers = waivers.filter(w => w.leagueType === leagueType);

  return {
    totalMoves: waivers.length,
    pickups: waivers.reduce((sum, w) => sum + (w.added?.length || 0), 0),
    drops: waivers.reduce((sum, w) => sum + (w.dropped?.length || 0), 0),
    byType: {
      waiver: waivers.filter(w => w.type === 'waiver').length,
      freeAgent: waivers.filter(w => w.type === 'free_agent').length,
    },
    waivers,
  };
}

/**
 * Get waiver summary for all owners
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getWaiverSummary(leagueType = null, year = null) {
  // If no filters, return pre-computed summary
  if (!leagueType && !year) {
    return transactionsData.summary.waiversByOwner || {};
  }

  // Otherwise, calculate from raw data
  let waivers = transactionsData.waivers;
  if (leagueType) waivers = waivers.filter(w => w.leagueType === leagueType);
  if (year) waivers = waivers.filter(w => w.year === year);

  const summary = {};
  for (const waiver of waivers) {
    if (!summary[waiver.teamId]) summary[waiver.teamId] = 0;
    summary[waiver.teamId]++;
  }

  return summary;
}

/**
 * Get available years from waiver data
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 */
export function getWaiverYears(leagueType = null) {
  let waivers = transactionsData.waivers;
  if (leagueType) waivers = waivers.filter(w => w.leagueType === leagueType);
  const years = [...new Set(waivers.map(w => w.year))];
  return years.sort((a, b) => b - a);
}

/**
 * Get all waiver transactions for a specific owner
 * @param {string} teamId - Team ID to get waivers for
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getWaiverTransactions(teamId, leagueType = null, year = null) {
  let waivers = transactionsData.waivers.filter(w => w.teamId === teamId);

  if (leagueType) waivers = waivers.filter(w => w.leagueType === leagueType);
  if (year) waivers = waivers.filter(w => w.year === year);

  return waivers.sort((a, b) => b.timestamp - a.timestamp);
}

// ============================================================================
// DRAFT STATS
// ============================================================================

/**
 * Get draft history for an owner
 */
export function getDraftHistory(teamId = null, leagueType = null) {
  let drafts = draftsData.drafts;

  if (leagueType) drafts = drafts.filter(d => d.leagueType === leagueType);

  return drafts.map(draft => {
    const picks = teamId
      ? draft.picks.filter(p => p.teamId === teamId)
      : draft.picks;

    return {
      year: draft.year,
      leagueType: draft.leagueType,
      draftId: draft.draftId,
      type: draft.type,
      rounds: draft.rounds,
      picks,
    };
  }).filter(d => d.picks.length > 0);
}

/**
 * Get draft performance metrics
 */
export function getDraftPerformance(teamId = null) {
  const history = getDraftHistory(teamId);
  const allPicks = history.flatMap(d => d.picks);

  const byRound = {};
  for (const pick of allPicks) {
    if (!byRound[pick.round]) byRound[pick.round] = [];
    byRound[pick.round].push(pick);
  }

  const byPosition = {};
  for (const pick of allPicks) {
    const pos = pick.position || 'Unknown';
    byPosition[pos] = (byPosition[pos] || 0) + 1;
  }

  return {
    totalPicks: allPicks.length,
    drafts: history.length,
    byRound,
    byPosition,
    picks: allPicks,
  };
}

// ============================================================================
// OWNER CAREER STATS
// ============================================================================

/**
 * Get comprehensive stats for an owner
 * @param {string} teamId
 * @param {string} leagueType - "dynasty" | "redraft" | null (both)
 * @param {number} year - Specific year or null for all
 */
export function getOwnerStats(teamId, leagueType = null, year = null) {
  const team = teamMap[teamId];
  if (!team) return null;

  // Career results from leagueHistory, optionally filtered by league type and year
  const allResults = leagueHistory.flatMap(s => {
    // If leagueType filter is specified, skip non-matching seasons
    if (leagueType && s.league !== leagueType) return [];
    // If year filter is specified, skip non-matching years
    if (year && s.year !== year) return [];
    return s.results.filter(r => r.teamId === teamId).map(r => ({
      ...r,
      year: s.year,
      leagueType: s.league,
    }));
  });

  // Scoring stats (filtered by leagueType and year if specified)
  const scoring = getWeeklyScoring(teamId, leagueType, year);

  // Calculate wins/losses - use leagueHistory if available, otherwise calculate from matchups
  let totalWins, totalLosses, seasonsPlayed, championships, playoffAppearances, avgFinish;

  if (allResults.length > 0) {
    // Use finalized season results from leagueHistory
    seasonsPlayed = allResults.length;
    totalWins = allResults.reduce((sum, r) => sum + (r.wins || 0), 0);
    totalLosses = allResults.reduce((sum, r) => sum + (r.losses || 0), 0);
    championships = allResults.filter(r => r.place === 1).length;
    playoffAppearances = allResults.filter(r => r.place <= 6).length;
    avgFinish = seasonsPlayed > 0
      ? allResults.reduce((sum, r) => sum + r.place, 0) / seasonsPlayed
      : 0;
  } else if (year && scoring.totalWeeks > 0) {
    // No finalized results but we have matchup data - calculate from weekly scores
    // This handles ongoing seasons like 2025
    let seasons = matchupsData.seasons;
    if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
    if (year) seasons = seasons.filter(s => s.year === year);

    let wins = 0, losses = 0;
    for (const season of seasons) {
      for (const week of season.weeks) {
        for (const matchup of week.matchups) {
          const isTeam1 = matchup.team1.teamId === teamId;
          const isTeam2 = matchup.team2.teamId === teamId;
          if (isTeam1) {
            if (matchup.team1.points > matchup.team2.points) wins++;
            else if (matchup.team1.points < matchup.team2.points) losses++;
          } else if (isTeam2) {
            if (matchup.team2.points > matchup.team1.points) wins++;
            else if (matchup.team2.points < matchup.team1.points) losses++;
          }
        }
      }
    }

    seasonsPlayed = seasons.length > 0 ? 1 : 0; // Ongoing season counts as 1
    totalWins = wins;
    totalLosses = losses;
    championships = 0; // Can't have championships for ongoing season
    playoffAppearances = 0;
    avgFinish = 0;
  } else {
    // No data at all
    seasonsPlayed = 0;
    totalWins = 0;
    totalLosses = 0;
    championships = 0;
    playoffAppearances = 0;
    avgFinish = 0;
  }

  // Trade stats
  const trades = getTradeHistory(teamId);
  const tradePartners = getTradePartners(teamId);

  // Waiver stats
  const waivers = getWaiverActivity(teamId);

  // H2H records
  const h2hMatrix = getHeadToHeadMatrix();
  const h2hRecords = h2hMatrix[teamId] || {};

  return {
    teamId,
    owner: team.owner,
    dynastyName: team.dynastyName,
    redraftName: team.redraftName,
    joinedYear: team.joinedYear,
    isActive: isActiveOwner(teamId),

    // Career
    seasonsPlayed,
    totalWins,
    totalLosses,
    winPct: totalWins + totalLosses > 0 ? totalWins / (totalWins + totalLosses) : 0,
    championships,
    playoffAppearances,
    playoffPct: seasonsPlayed > 0 ? playoffAppearances / seasonsPlayed : 0,
    avgFinish: Math.round(avgFinish * 10) / 10,
    results: allResults,

    // Scoring
    avgWeeklyPoints: scoring.avg,
    consistency: scoring.consistency,
    boomPct: scoring.boomPct,
    bustPct: scoring.bustPct,

    // Transactions
    totalTrades: trades.length,
    topTradePartner: Object.keys(tradePartners)[0] || null,
    waiverMoves: waivers.totalMoves,

    // H2H
    h2hRecords,
  };
}

/**
 * Get all owner stats for comparison
 * @param {string} leagueType - "dynasty" | "redraft" | null (both)
 * @param {number} year - Specific year or null for all
 */
export function getAllOwnerStats(leagueType = null, year = null) {
  const activeOwners = getActiveOwners(leagueType);
  return activeOwners.map(t => getOwnerStats(t.id, leagueType, year)).filter(Boolean);
}

/**
 * Get available years from matchups data
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 */
export function getMatchupYears(leagueType = null) {
  let seasons = matchupsData.seasons;
  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  const years = [...new Set(seasons.map(s => s.year))];
  return years.sort((a, b) => b - a);
}

// ============================================================================
// COMPARISON HELPERS
// ============================================================================

/**
 * Compare two owners head-to-head
 * @param {string} team1Id
 * @param {string} team2Id
 * @param {string} leagueType - "dynasty" | "redraft" | null (both)
 */
export function compareOwners(team1Id, team2Id, leagueType = null) {
  const team1 = getOwnerStats(team1Id, leagueType);
  const team2 = getOwnerStats(team2Id, leagueType);
  const h2h = getHeadToHeadRecord(team1Id, team2Id, leagueType);

  if (!team1 || !team2) return null;

  return {
    team1,
    team2,
    h2h,
    comparison: {
      winPct: { team1: team1.winPct, team2: team2.winPct, winner: team1.winPct > team2.winPct ? team1Id : team2Id },
      avgFinish: { team1: team1.avgFinish, team2: team2.avgFinish, winner: team1.avgFinish < team2.avgFinish ? team1Id : team2Id },
      championships: { team1: team1.championships, team2: team2.championships, winner: team1.championships > team2.championships ? team1Id : team2Id },
      consistency: { team1: team1.consistency, team2: team2.consistency, winner: team1.consistency > team2.consistency ? team1Id : team2Id },
      avgWeeklyPoints: { team1: team1.avgWeeklyPoints, team2: team2.avgWeeklyPoints, winner: team1.avgWeeklyPoints > team2.avgWeeklyPoints ? team1Id : team2Id },
    },
  };
}

// ============================================================================
// LEADERBOARDS
// ============================================================================

/**
 * Get leaderboard for a specific stat
 * @param {string} stat - The stat to rank by
 * @param {number} limit - Number of results to return
 * @param {string} leagueType - "dynasty" | "redraft" | null (both)
 */
export function getLeaderboard(stat, limit = 10, leagueType = null) {
  const allStats = getAllOwnerStats(leagueType);
  const ascending = ['avgFinish', 'bustPct']; // Lower is better for these

  return allStats
    .filter(s => s[stat] !== undefined && s.seasonsPlayed >= 2)
    .sort((a, b) => ascending.includes(stat) ? a[stat] - b[stat] : b[stat] - a[stat])
    .slice(0, limit)
    .map((s, i) => ({
      rank: i + 1,
      teamId: s.teamId,
      owner: s.owner,
      value: s[stat],
    }));
}

// ============================================================================
// TRADE NETWORK
// ============================================================================

/**
 * Get trade network data for visualization
 * Returns nodes (owners) and links (trades between them)
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getTradeNetwork(leagueType = null, year = null) {
  let trades = transactionsData.trades;
  if (leagueType) trades = trades.filter(t => t.leagueType === leagueType);
  if (year) trades = trades.filter(t => t.year === year);

  const linkMap = {};

  // Count trades between each pair
  for (const trade of trades) {
    if (trade.parties.length === 2) {
      // Skip if either party is not active in this league type
      if (leagueType && (!isActiveOwner(trade.parties[0], leagueType) || !isActiveOwner(trade.parties[1], leagueType))) {
        continue;
      }

      const [a, b] = trade.parties.sort();
      const key = `${a}|${b}`;
      if (!linkMap[key]) {
        linkMap[key] = { source: a, target: b, count: 0, trades: [] };
      }
      linkMap[key].count++;
      // Store full trade data for details view
      linkMap[key].trades.push({
        year: trade.year,
        leagueType: trade.leagueType,
        timestamp: trade.timestamp,
        transactionId: trade.transactionId,
        adds: trade.adds,
        drops: trade.drops,
        draftPicks: trade.draftPicks || [],
        parties: trade.parties,
      });
    }
  }

  // Get all owners involved in trades
  const ownerSet = new Set();
  for (const trade of trades) {
    for (const party of trade.parties) {
      // Only add if active in the filtered league type
      if (!leagueType || isActiveOwner(party, leagueType)) {
        ownerSet.add(party);
      }
    }
  }

  // Build nodes with trade counts
  const tradeCounts = {};
  for (const trade of trades) {
    for (const party of trade.parties) {
      if (!leagueType || isActiveOwner(party, leagueType)) {
        tradeCounts[party] = (tradeCounts[party] || 0) + 1;
      }
    }
  }

  const nodes = Array.from(ownerSet)
    .filter(id => !id.startsWith('UNMAPPED'))
    .map(id => ({
      id,
      owner: teamMap[id]?.owner || id,
      tradeCount: tradeCounts[id] || 0,
    }));

  const links = Object.values(linkMap).filter(
    l => !l.source.startsWith('UNMAPPED') && !l.target.startsWith('UNMAPPED')
  );

  return { nodes, links };
}

// ============================================================================
// WEEKLY CONSISTENCY HEATMAP
// ============================================================================

/**
 * Get weekly scoring heatmap data
 * Returns a matrix of scores by owner and week
 */
export function getWeeklyHeatmapData(leagueType = null, year = null) {
  let seasons = matchupsData.seasons;

  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  // Build matrix: { [teamId]: { [weekKey]: { score, opponent, opponentScore, won } } }
  const matrix = {};
  const allWeeks = new Set();
  const allTeams = new Set();

  for (const season of seasons) {
    for (const week of season.weeks) {
      const weekKey = `${season.year}-W${week.week}`;
      allWeeks.add(weekKey);

      for (const matchup of week.matchups) {
        // Process team1
        if (matchup.team1.teamId && !matchup.team1.teamId.startsWith('UNMAPPED')) {
          allTeams.add(matchup.team1.teamId);
          if (!matrix[matchup.team1.teamId]) matrix[matchup.team1.teamId] = {};
          matrix[matchup.team1.teamId][weekKey] = {
            score: matchup.team1.points,
            opponentId: matchup.team2.teamId,
            opponent: teamMap[matchup.team2.teamId]?.owner || matchup.team2.teamId,
            opponentScore: matchup.team2.points,
            won: matchup.team1.points > matchup.team2.points,
          };
        }
        // Process team2
        if (matchup.team2.teamId && !matchup.team2.teamId.startsWith('UNMAPPED')) {
          allTeams.add(matchup.team2.teamId);
          if (!matrix[matchup.team2.teamId]) matrix[matchup.team2.teamId] = {};
          matrix[matchup.team2.teamId][weekKey] = {
            score: matchup.team2.points,
            opponentId: matchup.team1.teamId,
            opponent: teamMap[matchup.team1.teamId]?.owner || matchup.team1.teamId,
            opponentScore: matchup.team1.points,
            won: matchup.team2.points > matchup.team1.points,
          };
        }
      }
    }
  }

  // Calculate league averages per week for comparison
  const weekAverages = {};
  for (const weekKey of allWeeks) {
    const scores = Object.values(matrix)
      .map(m => m[weekKey]?.score)
      .filter(s => s !== undefined);
    weekAverages[weekKey] = scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : 0;
  }

  // Sort weeks chronologically
  const sortedWeeks = Array.from(allWeeks).sort((a, b) => {
    const [yearA, weekA] = a.split('-W');
    const [yearB, weekB] = b.split('-W');
    return yearA - yearB || weekA - weekB;
  });

  // Build heatmap data
  const heatmapData = [];
  for (const teamId of allTeams) {
    const owner = teamMap[teamId]?.owner || teamId;
    for (const weekKey of sortedWeeks) {
      const weekData = matrix[teamId]?.[weekKey];
      if (weekData !== undefined) {
        const avg = weekAverages[weekKey];
        const diff = weekData.score - avg;
        heatmapData.push({
          teamId,
          owner,
          week: weekKey,
          score: weekData.score,
          leagueAvg: avg,
          diff,
          // Matchup info
          opponent: weekData.opponent,
          opponentScore: weekData.opponentScore,
          won: weekData.won,
          // Normalized value: 0 = league worst, 100 = league best that week
          normalized: avg > 0 ? Math.round((weekData.score / avg) * 50) : 50,
        });
      }
    }
  }

  return {
    data: heatmapData,
    weeks: sortedWeeks,
    teams: Array.from(allTeams).map(id => ({
      id,
      owner: teamMap[id]?.owner || id,
    })),
    weekAverages,
  };
}

/**
 * Get consistency scores by year for an owner
 */
export function getConsistencyByYear(teamId) {
  const seasons = matchupsData.seasons;
  const result = [];

  for (const season of seasons) {
    const scores = [];

    for (const week of season.weeks) {
      for (const matchup of week.matchups) {
        const teamData = matchup.team1.teamId === teamId ? matchup.team1 :
                        matchup.team2.teamId === teamId ? matchup.team2 : null;
        if (teamData) {
          scores.push(teamData.points);
        }
      }
    }

    if (scores.length > 0) {
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
      const variance = scores.reduce((sum, s) => sum + Math.pow(s - avg, 2), 0) / scores.length;
      const stdDev = Math.sqrt(variance);
      const cv = avg > 0 ? stdDev / avg : 0;

      result.push({
        year: season.year,
        leagueType: season.leagueType,
        gamesPlayed: scores.length,
        avgScore: Math.round(avg * 100) / 100,
        stdDev: Math.round(stdDev * 100) / 100,
        consistency: Math.round((100 - cv * 100) * 10) / 10,
        highScore: Math.max(...scores),
        lowScore: Math.min(...scores),
      });
    }
  }

  return result;
}

// ============================================================================
// CLOSEST MARGINS OF VICTORY
// ============================================================================

/**
 * Get matchups sorted by closest margin of victory
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 * @param {number} limit - Number of results to return
 */
export function getClosestMargins(leagueType = null, year = null, limit = 20) {
  let seasons = matchupsData.seasons;
  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  const matchups = [];

  for (const season of seasons) {
    for (const week of season.weeks) {
      for (const matchup of week.matchups) {
        const margin = Math.abs(matchup.team1.points - matchup.team2.points);
        const winner = matchup.team1.points > matchup.team2.points ? matchup.team1 : matchup.team2;
        const loser = matchup.team1.points > matchup.team2.points ? matchup.team2 : matchup.team1;

        matchups.push({
          year: season.year,
          leagueType: season.leagueType,
          week: week.week,
          winnerId: winner.teamId,
          winnerName: teamMap[winner.teamId]?.owner || winner.teamId,
          winnerPoints: winner.points,
          loserId: loser.teamId,
          loserName: teamMap[loser.teamId]?.owner || loser.teamId,
          loserPoints: loser.points,
          margin: Math.round(margin * 100) / 100,
        });
      }
    }
  }

  return matchups
    .sort((a, b) => a.margin - b.margin)
    .slice(0, limit);
}

// ============================================================================
// WEEKLY MEDIANS
// ============================================================================

/**
 * Get median score for each week
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getWeeklyMedians(leagueType = null, year = null) {
  let seasons = matchupsData.seasons;
  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  const weeklyData = [];

  for (const season of seasons) {
    for (const week of season.weeks) {
      const scores = [];

      for (const matchup of week.matchups) {
        if (matchup.team1?.points) scores.push(matchup.team1.points);
        if (matchup.team2?.points) scores.push(matchup.team2.points);
      }

      if (scores.length > 0) {
        scores.sort((a, b) => a - b);
        const mid = Math.floor(scores.length / 2);
        const median = scores.length % 2 === 0
          ? (scores[mid - 1] + scores[mid]) / 2
          : scores[mid];

        weeklyData.push({
          year: season.year,
          leagueType: season.leagueType,
          week: week.week,
          weekLabel: `Week ${week.week}`,
          median: Math.round(median * 100) / 100,
          min: Math.min(...scores),
          max: Math.max(...scores),
          avg: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100,
        });
      }
    }
  }

  return weeklyData.sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.week - b.week;
  });
}

// ============================================================================
// HIGHEST POINTS IN MATCHUPS
// ============================================================================

/**
 * Get highest individual scores in matchups
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 * @param {number} limit - Number of results to return
 */
export function getHighestMatchupScores(leagueType = null, year = null, limit = 20) {
  let seasons = matchupsData.seasons;
  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  const scores = [];

  for (const season of seasons) {
    for (const week of season.weeks) {
      for (const matchup of week.matchups) {
        // Add team1 score
        scores.push({
          year: season.year,
          leagueType: season.leagueType,
          week: week.week,
          teamId: matchup.team1.teamId,
          teamName: teamMap[matchup.team1.teamId]?.owner || matchup.team1.teamId,
          points: matchup.team1.points,
          opponentId: matchup.team2.teamId,
          opponentName: teamMap[matchup.team2.teamId]?.owner || matchup.team2.teamId,
          opponentPoints: matchup.team2.points,
          won: matchup.team1.points > matchup.team2.points,
        });

        // Add team2 score
        scores.push({
          year: season.year,
          leagueType: season.leagueType,
          week: week.week,
          teamId: matchup.team2.teamId,
          teamName: teamMap[matchup.team2.teamId]?.owner || matchup.team2.teamId,
          points: matchup.team2.points,
          opponentId: matchup.team1.teamId,
          opponentName: teamMap[matchup.team1.teamId]?.owner || matchup.team1.teamId,
          opponentPoints: matchup.team1.points,
          won: matchup.team2.points > matchup.team1.points,
        });
      }
    }
  }

  return scores
    .sort((a, b) => b.points - a.points)
    .slice(0, limit);
}

// ============================================================================
// ALL LEAGUE PLAY RECORDS (Hypothetical record vs all teams each week)
// ============================================================================

/**
 * Get all-play records - what each team's record would be if they played everyone each week
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getAllPlayRecords(leagueType = null, year = null) {
  let seasons = matchupsData.seasons;
  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  // Structure: { [teamId]: { total: {wins, losses}, byWeek: { [weekKey]: {wins, losses} } } }
  const records = {};
  const weeklyScores = {}; // { [weekKey]: { [teamId]: score } }

  // First pass: collect all scores by week
  for (const season of seasons) {
    for (const week of season.weeks) {
      const weekKey = `${season.year}-W${week.week}`;
      if (!weeklyScores[weekKey]) weeklyScores[weekKey] = {};

      for (const matchup of week.matchups) {
        if (matchup.team1.teamId && !matchup.team1.teamId.startsWith('UNMAPPED')) {
          weeklyScores[weekKey][matchup.team1.teamId] = matchup.team1.points;
        }
        if (matchup.team2.teamId && !matchup.team2.teamId.startsWith('UNMAPPED')) {
          weeklyScores[weekKey][matchup.team2.teamId] = matchup.team2.points;
        }
      }
    }
  }

  // Second pass: calculate all-play records
  for (const [weekKey, scores] of Object.entries(weeklyScores)) {
    const teamIds = Object.keys(scores);

    for (const teamId of teamIds) {
      if (!records[teamId]) {
        records[teamId] = {
          teamId,
          teamName: teamMap[teamId]?.owner || teamId,
          total: { wins: 0, losses: 0 },
          byWeek: {}
        };
      }

      let weekWins = 0;
      let weekLosses = 0;
      const myScore = scores[teamId];

      for (const oppId of teamIds) {
        if (oppId !== teamId) {
          if (myScore > scores[oppId]) {
            weekWins++;
          } else if (myScore < scores[oppId]) {
            weekLosses++;
          }
          // Ties are not counted
        }
      }

      records[teamId].byWeek[weekKey] = { wins: weekWins, losses: weekLosses };
      records[teamId].total.wins += weekWins;
      records[teamId].total.losses += weekLosses;
    }
  }

  // Convert to array and sort by total wins
  return Object.values(records)
    .filter(r => !r.teamId.startsWith('UNMAPPED'))
    .sort((a, b) => {
      const aTotal = a.total.wins - a.total.losses;
      const bTotal = b.total.wins - b.total.losses;
      return bTotal - aTotal;
    });
}

// ============================================================================
// SCHEDULE COMPARISONS (What each team's record would be with another's schedule)
// ============================================================================

/**
 * Get schedule comparison matrix
 * Shows what record each team would have if they had another team's schedule
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 * @param {number} year - Specific year or null for all
 */
export function getScheduleComparisons(leagueType = null, year = null) {
  let seasons = matchupsData.seasons;
  if (leagueType) seasons = seasons.filter(s => s.leagueType === leagueType);
  if (year) seasons = seasons.filter(s => s.year === year);

  // Collect weekly scores and opponents for each team
  // { [weekKey]: { [teamId]: { score, opponentId } } }
  const weeklyData = {};
  // { [weekKey]: { [teamId]: score } }
  const weeklyScores = {};
  // { [weekKey]: median }
  const weeklyMedians = {};

  for (const season of seasons) {
    for (const week of season.weeks) {
      const weekKey = `${season.year}-W${week.week}`;
      if (!weeklyData[weekKey]) weeklyData[weekKey] = {};
      if (!weeklyScores[weekKey]) weeklyScores[weekKey] = {};

      for (const matchup of week.matchups) {
        if (matchup.team1.teamId && !matchup.team1.teamId.startsWith('UNMAPPED')) {
          weeklyData[weekKey][matchup.team1.teamId] = {
            score: matchup.team1.points,
            opponentId: matchup.team2.teamId,
          };
          weeklyScores[weekKey][matchup.team1.teamId] = matchup.team1.points;
        }
        if (matchup.team2.teamId && !matchup.team2.teamId.startsWith('UNMAPPED')) {
          weeklyData[weekKey][matchup.team2.teamId] = {
            score: matchup.team2.points,
            opponentId: matchup.team1.teamId,
          };
          weeklyScores[weekKey][matchup.team2.teamId] = matchup.team2.points;
        }
      }

      // Calculate median for this week
      const scores = Object.values(weeklyScores[weekKey]);
      if (scores.length > 0) {
        scores.sort((a, b) => a - b);
        const mid = Math.floor(scores.length / 2);
        weeklyMedians[weekKey] = scores.length % 2 === 0
          ? (scores[mid - 1] + scores[mid]) / 2
          : scores[mid];
      }
    }
  }

  // Get all unique teams
  const allTeams = new Set();
  for (const week of Object.values(weeklyData)) {
    for (const teamId of Object.keys(week)) {
      if (!teamId.startsWith('UNMAPPED')) {
        allTeams.add(teamId);
      }
    }
  }

  // Build comparison matrix
  // For each team, calculate their record with every other team's schedule
  const matrix = [];

  for (const teamId of allTeams) {
    const teamRow = {
      teamId,
      teamName: teamMap[teamId]?.owner || teamId,
      records: {},
      actualRecord: { wins: 0, losses: 0 },
    };

    // Calculate actual record first
    for (const [weekKey, weekData] of Object.entries(weeklyData)) {
      const myData = weekData[teamId];
      if (myData && myData.opponentId) {
        const oppScore = weeklyScores[weekKey][myData.opponentId];
        if (oppScore !== undefined) {
          if (myData.score > oppScore) teamRow.actualRecord.wins++;
          else if (myData.score < oppScore) teamRow.actualRecord.losses++;
        }
      }
    }

    // Calculate hypothetical record with each team's schedule
    for (const scheduleOwnerId of allTeams) {
      let wins = 0;
      let losses = 0;

      for (const [weekKey, weekData] of Object.entries(weeklyData)) {
        const myData = weekData[teamId];
        const scheduleOwnerData = weekData[scheduleOwnerId];

        if (myData && scheduleOwnerData) {
          // If they played the same team, use median instead (self-matchup handling)
          if (teamId === scheduleOwnerId) {
            // Compare against own schedule - use actual results
            const oppScore = weeklyScores[weekKey][scheduleOwnerData.opponentId];
            if (oppScore !== undefined) {
              if (myData.score > oppScore) wins++;
              else if (myData.score < oppScore) losses++;
            }
          } else if (scheduleOwnerData.opponentId === teamId) {
            // If the schedule owner played this team, use median as opponent score
            const median = weeklyMedians[weekKey] || 0;
            if (myData.score > median) wins++;
            else if (myData.score < median) losses++;
          } else {
            // Normal case: use the schedule owner's opponent's score
            const oppScore = weeklyScores[weekKey][scheduleOwnerData.opponentId];
            if (oppScore !== undefined) {
              if (myData.score > oppScore) wins++;
              else if (myData.score < oppScore) losses++;
            }
          }
        }
      }

      teamRow.records[scheduleOwnerId] = { wins, losses };
    }

    matrix.push(teamRow);
  }

  // Sort by actual wins
  return matrix
    .filter(r => !r.teamId.startsWith('UNMAPPED'))
    .sort((a, b) => {
      const aDiff = a.actualRecord.wins - a.actualRecord.losses;
      const bDiff = b.actualRecord.wins - b.actualRecord.losses;
      return bDiff - aDiff;
    });
}

// ============================================================================
// TRADE TREE (Asset movement lineage)
// ============================================================================

/**
 * Build trade tree for a team showing how assets have moved
 * @param {string} teamId - The team to build the trade tree for
 * @param {string} leagueType - 'dynasty' or 'redraft' or null for all
 */
export function getTradeTree(teamId, leagueType = null) {
  let trades = transactionsData.trades.filter(t => t.parties.includes(teamId));
  if (leagueType) trades = trades.filter(t => t.leagueType === leagueType);

  // Sort by timestamp (oldest first)
  trades = trades.sort((a, b) => a.timestamp - b.timestamp);

  // Build nodes and links
  const nodes = [];
  const links = [];
  const nodeMap = {}; // Track existing nodes by ID

  // Helper to add a node
  const addNode = (id, type, label, isCurrent = false, metadata = {}) => {
    if (!nodeMap[id]) {
      nodeMap[id] = {
        id,
        type, // 'player', 'pick', 'trade'
        label,
        isCurrent,
        ...metadata,
      };
      nodes.push(nodeMap[id]);
    }
    return nodeMap[id];
  };

  // Process each trade
  for (const trade of trades) {
    const otherParty = trade.parties.find(p => p !== teamId);
    const otherOwner = teamMap[otherParty]?.owner || otherParty;

    // Players this team received
    const received = trade.adds?.[teamId] || [];
    // Players this team sent
    const sent = trade.drops?.[teamId] || [];
    // Picks this team received
    const picksReceived = (trade.draftPicks || []).filter(p => p.toTeamId === teamId);
    // Picks this team sent
    const picksSent = (trade.draftPicks || []).filter(p => p.fromTeamId === teamId && p.toTeamId !== teamId);

    // Create trade node
    const tradeDate = new Date(trade.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
    const tradeId = `trade-${trade.transactionId}`;
    addNode(tradeId, 'trade', `Trade ${tradeDate}`, false, {
      timestamp: trade.timestamp,
      year: trade.year,
      otherParty: otherOwner,
    });

    // Link sent assets to the trade
    for (const playerId of sent) {
      const playerNode = addNode(`player-${playerId}-out`, 'player', playerId, false, {
        direction: 'out',
        tradedTo: otherOwner,
      });
      links.push({ source: playerNode.id, target: tradeId, type: 'sent' });
    }

    for (const pick of picksSent) {
      const pickId = `pick-${pick.season}-R${pick.round}-${pick.originalOwner}-out-${trade.transactionId}`;
      const pickLabel = `${pick.season} R${pick.round}`;
      const pickNode = addNode(pickId, 'pick', pickLabel, false, {
        direction: 'out',
        tradedTo: otherOwner,
        season: pick.season,
        round: pick.round,
      });
      links.push({ source: pickNode.id, target: tradeId, type: 'sent' });
    }

    // Link trade to received assets
    for (const playerId of received) {
      const playerNode = addNode(`player-${playerId}-in`, 'player', playerId, true, {
        direction: 'in',
        receivedFrom: otherOwner,
      });
      links.push({ source: tradeId, target: playerNode.id, type: 'received' });
    }

    for (const pick of picksReceived) {
      const pickId = `pick-${pick.season}-R${pick.round}-${pick.originalOwner}-in-${trade.transactionId}`;
      const pickLabel = `${pick.season} R${pick.round}`;
      const pickNode = addNode(pickId, 'pick', pickLabel, true, {
        direction: 'in',
        receivedFrom: otherOwner,
        season: pick.season,
        round: pick.round,
      });
      links.push({ source: tradeId, target: pickNode.id, type: 'received' });
    }
  }

  return {
    teamId,
    teamName: teamMap[teamId]?.owner || teamId,
    nodes,
    links,
    totalTrades: trades.length,
  };
}

// Export helpers
export { teamMap, getActiveOwners, isActiveOwner };
