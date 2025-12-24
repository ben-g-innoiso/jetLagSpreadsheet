// src/pages/TeamPage.jsx
// Enhanced Team Page with tabs for different stat sections

import { useParams, Link } from 'react-router-dom';
import teams from '../data/teams.json';
import leagueHistory from '../data/leagueHistory.json';
import playerNamesData from '../data/playerNames.generated.json';
import rostersData from '../data/rosters.generated.json';
import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend
} from 'recharts';
import {
  getOwnerStats,
  getHeadToHeadMatrix,
  getScoringTrends,
  getLeagueAverageScoring,
  getTradeHistory,
  getWaiverActivity
} from '../data/statsEngine';

const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
  success: '#28a745',
  danger: '#dc3545',
};

// Simple SVG line graph component (original)
function PlayoffFinishGraph({ results, filter }) {
  const filteredResults = React.useMemo(() => {
    if (filter === 'redraft') return results.filter(r => r.league === 'redraft');
    if (filter === 'dynasty') return results.filter(r => r.league === 'dynasty');
    return results;
  }, [results, filter]);

  if (!filteredResults.length) return (
    <div style={{ color: '#fff', marginTop: 40, textAlign: 'center' }}>
      No results for {filter.charAt(0).toUpperCase() + filter.slice(1)} seasons.
    </div>
  );

  const normalizedFinishes = filteredResults.map(r => r.place > 12 ? 12 : r.place);
  const height = 420;
  const padding = 60;
  const bottomExtra = 50;
  // Make width responsive - use dynamic calculation that works on mobile
  const baseWidth = Math.max(filteredResults.length * 60, 320);
  const width = typeof window !== 'undefined' ? Math.min(baseWidth, Math.max(window.innerWidth - 64, 280)) : baseWidth;
  const yScale = place => padding + ((place - 1) * ((height - bottomExtra - 2 * padding) / 11));
  const xScale = idx => padding + idx * ((width - 2 * padding) / (filteredResults.length - 1 || 1));

  const points = normalizedFinishes.map((place, idx) => ({
    x: xScale(idx),
    y: yScale(place),
    year: filteredResults[idx].year,
    league: filteredResults[idx].league,
    place: filteredResults[idx].place,
  }));

  const yLabels = Array.from({ length: 12 }, (_, i) => i + 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', overflowX: 'auto' }}>
      <div style={{ width: '100%', maxWidth: 700 }}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ background: 'rgba(0,51,102,0.5)', borderRadius: 8 }}>
          {yLabels.map(i => (
            <g key={i}>
              <line x1={padding - 5} x2={width - padding + 5} y1={yScale(i)} y2={yScale(i)} stroke="#fff2" strokeDasharray="2,4" />
              <text x={padding - 20} y={yScale(i) + 5} fill="#fff" fontSize={16} textAnchor="end">{i}</text>
            </g>
          ))}
          <polyline fill="none" stroke="#FFD700" strokeWidth={4} points={points.map(pt => `${pt.x},${pt.y}`).join(' ')} />
          {points.map((pt, idx) => (
            <g key={idx}>
              <circle cx={pt.x} cy={pt.y} r={10} fill="#FFD700" stroke="#fff" strokeWidth={3} />
              <text x={pt.x} y={pt.y - 16} fill="#fff" fontSize={18} textAnchor="middle" fontWeight="bold">{pt.place}</text>
            </g>
          ))}
          {points.map((pt, idx) => (
            <text key={idx} x={pt.x + 10} y={height - bottomExtra} fill="#fff" fontSize={16} textAnchor="start"
              transform={`rotate(-35,${pt.x - 5},${height - bottomExtra + 50})`}>
              {pt.year} {pt.league[0].toUpperCase()}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}

function TeamPage() {
  const { teamId } = useParams();
  const team = teams.find(t => t.id === teamId);
  const [activeTab, setActiveTab] = useState('overview');
  const [leagueFilter, setLeagueFilter] = useState('dynasty'); // 'dynasty' or 'redraft'
  const [selectedRosterYear, setSelectedRosterYear] = useState(null); // null = current/latest
  const [txnTypeFilter, setTxnTypeFilter] = useState('all'); // 'all', 'trades', 'waivers'
  const [txnYearFilter, setTxnYearFilter] = useState('all'); // 'all' or specific year

  // Get stats from engine - filtered by league type
  const ownerStats = useMemo(() => team ? getOwnerStats(teamId, leagueFilter) : null, [teamId, team, leagueFilter]);
  const h2hMatrix = useMemo(() => getHeadToHeadMatrix(leagueFilter), [leagueFilter]);
  const scoringTrends = useMemo(() => team ? getScoringTrends(teamId, leagueFilter) : [], [teamId, team, leagueFilter]);
  const leagueAverages = useMemo(() => getLeagueAverageScoring(leagueFilter), [leagueFilter]);
  const tradeHistoryAll = useMemo(() => team ? getTradeHistory(teamId, leagueFilter) : [], [teamId, team, leagueFilter]);
  const waiverActivityAll = useMemo(() => team ? getWaiverActivity(teamId, null, leagueFilter) : null, [teamId, team, leagueFilter]);

  // Get available years for transaction filter
  const txnAvailableYears = useMemo(() => {
    const tradeYears = tradeHistoryAll.map(t => t.year);
    const waiverYears = waiverActivityAll?.waivers?.map(w => w.year) || [];
    const allYears = [...new Set([...tradeYears, ...waiverYears])].sort((a, b) => b - a);
    return allYears;
  }, [tradeHistoryAll, waiverActivityAll]);

  // Filter trades by year
  const tradeHistory = useMemo(() => {
    if (txnYearFilter === 'all') return tradeHistoryAll;
    return tradeHistoryAll.filter(t => t.year === parseInt(txnYearFilter));
  }, [tradeHistoryAll, txnYearFilter]);

  // Filter waiver activity by year
  const waiverActivity = useMemo(() => {
    if (!waiverActivityAll) return null;
    if (txnYearFilter === 'all') return waiverActivityAll;

    const filteredWaivers = waiverActivityAll.waivers.filter(w => w.year === parseInt(txnYearFilter));
    return {
      totalMoves: filteredWaivers.length,
      pickups: filteredWaivers.reduce((sum, w) => sum + (w.added?.length || 0), 0),
      drops: filteredWaivers.reduce((sum, w) => sum + (w.dropped?.length || 0), 0),
      byType: {
        waiver: filteredWaivers.filter(w => w.type === 'waiver').length,
        freeAgent: filteredWaivers.filter(w => w.type === 'free_agent').length,
      },
      waivers: filteredWaivers,
    };
  }, [waiverActivityAll, txnYearFilter]);

  // Combine scoring trends with league averages for chart
  const scoringChartData = useMemo(() => {
    return scoringTrends.map(st => {
      const leagueAvg = leagueAverages.find(la => la.year === st.year);
      return {
        ...st,
        leagueAvg: leagueAvg?.avgPoints || null,
      };
    });
  }, [scoringTrends, leagueAverages]);

  // Get available roster years for dropdown
  const availableRosterYears = useMemo(() => {
    return rostersData.rosters
      .filter(r => r.leagueType === leagueFilter)
      .map(r => r.year)
      .sort((a, b) => b - a); // Most recent first
  }, [leagueFilter]);

  // Get current roster year (default to latest)
  const currentRosterYear = selectedRosterYear || availableRosterYears[0];

  // Get roster data for the selected year and team
  const rosterSeasonData = useMemo(() => {
    return rostersData.rosters.find(
      r => r.leagueType === leagueFilter && r.year === currentRosterYear
    );
  }, [leagueFilter, currentRosterYear]);

  const teamRoster = useMemo(() => {
    if (!rosterSeasonData) return null;
    return rosterSeasonData.rosters.find(r => r.teamId === teamId);
  }, [rosterSeasonData, teamId]);

  // Get future draft picks for Dynasty (from traded picks data)
  const futureDraftPicks = useMemo(() => {
    if (leagueFilter !== 'dynasty') return [];

    const currentYear = new Date().getFullYear();
    const allTeams = teams.map(t => t.id);

    // Start with all teams owning their own picks for FUTURE years (next year onwards)
    const pickOwnership = {};
    for (let year = currentYear + 1; year <= currentYear + 3; year++) {
      pickOwnership[year] = {};
      for (let round = 1; round <= 4; round++) {
        pickOwnership[year][round] = {};
        allTeams.forEach(tid => {
          pickOwnership[year][round][tid] = tid; // Original owner = current owner by default
        });
      }
    }

    // Apply traded picks to update ownership
    const dynastyTradedPicks = rostersData.tradedPicks?.filter(p => p.leagueType === 'dynasty') || [];
    dynastyTradedPicks.forEach(pick => {
      const year = parseInt(pick.season);
      const round = pick.round;
      if (pickOwnership[year]?.[round]) {
        pickOwnership[year][round][pick.originalOwner] = pick.toTeamId;
      }
    });

    // Find all picks owned by this team
    const ownedPicks = [];
    Object.entries(pickOwnership).forEach(([year, rounds]) => {
      Object.entries(rounds).forEach(([round, owners]) => {
        Object.entries(owners).forEach(([originalOwner, currentOwner]) => {
          if (currentOwner === teamId) {
            ownedPicks.push({
              year: parseInt(year),
              round: parseInt(round),
              originalOwner,
              isOwn: originalOwner === teamId,
            });
          }
        });
      });
    });

    return ownedPicks.sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.round - b.round;
    });
  }, [leagueFilter, teamId]);

  // Helper to calculate age from birthdate
  const calculateAge = (birthdate) => {
    if (!birthdate) return null;
    const birth = new Date(birthdate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  // Helper to get player info
  const getPlayerInfo = (playerId) => {
    const player = playerNamesData.players[playerId];
    if (!player) return { name: `Player #${playerId}`, position: '??', team: '', age: null };
    const age = player.age || calculateAge(player.birthdate);
    return { ...player, age };
  };

  // Group players by position category
  const groupedRoster = useMemo(() => {
    if (!teamRoster) return null;

    const starters = teamRoster.starters || [];
    const allPlayers = teamRoster.players || [];
    const reserve = teamRoster.reserve || [];
    const taxi = teamRoster.taxi || [];

    const bench = allPlayers.filter(p =>
      !starters.includes(p) && !reserve.includes(p) && !taxi.includes(p)
    );

    const categorizeByPosition = (playerIds) => {
      const groups = { QB: [], RB: [], WR: [], TE: [], K: [], DEF: [] };
      playerIds.forEach(id => {
        const info = getPlayerInfo(id);
        const pos = info.position || 'Unknown';
        if (groups[pos]) {
          groups[pos].push({ id, ...info });
        } else {
          // Handle flex/other positions
          groups['DEF'] = groups['DEF'] || [];
          groups['DEF'].push({ id, ...info });
        }
      });
      return groups;
    };

    return {
      starters: starters.map(id => ({ id, ...getPlayerInfo(id) })),
      bench: categorizeByPosition(bench),
      reserve: reserve.map(id => ({ id, ...getPlayerInfo(id) })),
      taxi: taxi.map(id => ({ id, ...getPlayerInfo(id) })),
    };
  }, [teamRoster]);

  // Calculate average age for this roster
  const rosterAverageAge = useMemo(() => {
    if (!teamRoster?.players) return null;
    const ages = teamRoster.players
      .map(id => getPlayerInfo(id).age)
      .filter(age => age !== null && age !== undefined);
    if (ages.length === 0) return null;
    return (ages.reduce((sum, age) => sum + age, 0) / ages.length).toFixed(1);
  }, [teamRoster]);

  // Calculate league average age for comparison
  const leagueAverageAge = useMemo(() => {
    if (!rosterSeasonData?.rosters) return null;
    const allAges = [];
    rosterSeasonData.rosters.forEach(roster => {
      if (roster.players) {
        roster.players.forEach(id => {
          const age = getPlayerInfo(id).age;
          if (age !== null && age !== undefined) {
            allAges.push(age);
          }
        });
      }
    });
    if (allAges.length === 0) return null;
    return (allAges.reduce((sum, age) => sum + age, 0) / allAges.length).toFixed(1);
  }, [rosterSeasonData]);

  // Calculate position breakdown for roster
  const positionBreakdown = useMemo(() => {
    if (!teamRoster?.players) return null;
    const counts = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0 };
    teamRoster.players.forEach(id => {
      const info = getPlayerInfo(id);
      if (counts.hasOwnProperty(info.position)) {
        counts[info.position]++;
      }
    });
    return counts;
  }, [teamRoster]);

  // Calculate league average position counts
  const leagueAveragePositions = useMemo(() => {
    if (!rosterSeasonData?.rosters) return null;
    const positions = ['QB', 'RB', 'WR', 'TE', 'K'];
    const totals = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0 };
    let teamCount = 0;

    rosterSeasonData.rosters.forEach(roster => {
      if (roster.players) {
        teamCount++;
        roster.players.forEach(id => {
          const info = getPlayerInfo(id);
          if (totals.hasOwnProperty(info.position)) {
            totals[info.position]++;
          }
        });
      }
    });

    if (teamCount === 0) return null;

    const averages = {};
    positions.forEach(pos => {
      averages[pos] = (totals[pos] / teamCount).toFixed(1);
    });
    return averages;
  }, [rosterSeasonData]);

  if (!team) {
    return (
      <div style={{ background: 'linear-gradient(135deg, #001f3f 0%, #FFD700 100%)', color: COLORS.text, minHeight: '100vh', padding: '2rem' }}>
        <h2 style={{ textAlign: 'center' }}>Team not found</h2>
      </div>
    );
  }

  // Build display string
  let teamNames = '';
  if (team.dynastyName && team.redraftName && team.dynastyName !== team.redraftName) {
    teamNames = `${team.dynastyName} // ${team.redraftName}`;
  } else if (team.dynastyName) {
    teamNames = team.dynastyName;
  } else if (team.redraftName) {
    teamNames = team.redraftName;
  }

  // Gather all results for this team
  const allResults = leagueHistory.flatMap(season =>
    season.results.filter(result => result.teamId === team.id).map(result => ({
      ...result, year: season.year, league: season.league,
    }))
  );

  const sortedResults = [...allResults].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.league === 'redraft' ? -1 : 1;
  });

  const graphResults = sortedResults.filter(r => typeof r.place === 'number' && r.place >= 1);

  const numRings = allResults.filter(r => r.place === 1).length;
  const rings = numRings > 0 ? ' ' + '💍'.repeat(numRings) : '';

  // H2H data for this owner
  const h2hRecords = h2hMatrix[teamId] || {};
  const h2hList = Object.entries(h2hRecords)
    .filter(([opp]) => !opp.startsWith('UNMAPPED'))
    .map(([oppId, stats]) => ({
      oppId,
      oppName: teams.find(t => t.id === oppId)?.owner || oppId,
      ...stats,
      games: stats.wins + stats.losses + stats.ties,
      winPct: (stats.wins + stats.losses + stats.ties) > 0
        ? stats.wins / (stats.wins + stats.losses + stats.ties) : 0,
    }))
    .sort((a, b) => b.games - a.games);

  const containerStyle = {
    background: 'linear-gradient(135deg, #001f3f 0%, #FFD700 100%)',
    color: COLORS.text,
    minHeight: '100vh',
    padding: '2rem',
    fontFamily: 'system-ui, sans-serif',
  };

  const contentStyle = { maxWidth: 1000, margin: '0 auto' };

  const cardStyle = {
    background: COLORS.bg,
    borderRadius: 12,
    padding: '1.5rem',
    marginBottom: '1rem',
  };

  const tabStyle = (active) => ({
    padding: '0.75rem 1.25rem',
    border: 'none',
    borderRadius: '8px 8px 0 0',
    cursor: 'pointer',
    background: active ? COLORS.bg : 'transparent',
    color: active ? COLORS.primary : COLORS.textMuted,
    fontWeight: active ? 600 : 400,
    fontSize: 14,
    borderBottom: active ? `2px solid ${COLORS.primary}` : '2px solid transparent',
  });

  const toggleStyle = (active) => ({
    padding: '0.5rem 1rem',
    border: 'none',
    borderRadius: 20,
    cursor: 'pointer',
    background: active ? COLORS.primary : 'rgba(255,255,255,0.1)',
    color: active ? '#001f3f' : COLORS.text,
    fontWeight: active ? 600 : 400,
    fontSize: 14,
  });

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'roster', label: 'Roster' },
    { id: 'h2h', label: 'Head-to-Head' },
    { id: 'scoring', label: 'Scoring' },
    { id: 'transactions', label: 'Transactions' },
  ];

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h1 style={{ fontSize: 'clamp(2rem, 6vw, 3rem)', margin: 0 }}>{team.owner}{rings}</h1>
          <p style={{ color: COLORS.textMuted, margin: '0.5rem 0' }}>{teamNames}</p>
        </div>

        {/* Tabs and League Filter */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: 0 }}>
          <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
            {tabs.map(tab => (
              <button key={tab.id} style={tabStyle(activeTab === tab.id)} onClick={() => setActiveTab(tab.id)}>
                {tab.label}
              </button>
            ))}
          </div>

          {/* League Type Filter */}
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <button style={toggleStyle(leagueFilter === 'dynasty')} onClick={() => setLeagueFilter('dynasty')}>Dynasty</button>
            <button style={toggleStyle(leagueFilter === 'redraft')} onClick={() => setLeagueFilter('redraft')}>Redraft</button>
          </div>
        </div>

        {/* Tab Content */}
        <div style={cardStyle}>
          {activeTab === 'overview' && ownerStats && (
            <>
              {/* Stats Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                <StatCard label="Seasons" value={ownerStats.seasonsPlayed} />
                <StatCard label="Record" value={`${ownerStats.totalWins}-${ownerStats.totalLosses}`} subtext={`${(ownerStats.winPct * 100).toFixed(0)}%`} />
                <StatCard label="Playoffs" value={ownerStats.playoffAppearances} subtext={`${(ownerStats.playoffPct * 100).toFixed(0)}%`} />
                <StatCard label="Avg Finish" value={ownerStats.avgFinish.toFixed(1)} />
                <StatCard label="Avg Weekly Pts" value={ownerStats.avgWeeklyPoints.toFixed(1)} />
                <StatCard label="Consistency" value={ownerStats.consistency.toFixed(1)} />
              </div>

              <h3 style={{ margin: '0 0 1rem', fontSize: 18 }}>Playoff Finish History</h3>
              <PlayoffFinishGraph results={graphResults} filter={leagueFilter} />
            </>
          )}

          {activeTab === 'roster' && (
            <>
              {/* Season Selector and Age Stats */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: 18 }}>
                  {currentRosterYear} Roster
                </h3>
                <select
                  value={currentRosterYear || ''}
                  onChange={(e) => setSelectedRosterYear(parseInt(e.target.value))}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: 8,
                    border: 'none',
                    background: 'rgba(255,255,255,0.1)',
                    color: COLORS.text,
                    fontSize: 14,
                    cursor: 'pointer',
                  }}
                >
                  {availableRosterYears.map(year => (
                    <option key={year} value={year} style={{ background: '#001f3f' }}>
                      {year} Season
                    </option>
                  ))}
                </select>
              </div>

              {/* Roster Stats Bar */}
              <div style={{
                display: 'flex',
                gap: '1.5rem',
                marginBottom: '1.5rem',
                padding: '0.75rem 1rem',
                background: 'rgba(255,255,255,0.05)',
                borderRadius: 8,
                alignItems: 'center',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
              }}>
                {/* Age Stats */}
                {rosterAverageAge && (
                  <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                      <span style={{ fontSize: 12, color: COLORS.textMuted }}>Roster Avg Age:</span>
                      <span style={{
                        fontSize: 18,
                        fontWeight: 600,
                        color: parseFloat(rosterAverageAge) <= parseFloat(leagueAverageAge) ? COLORS.success : COLORS.primary
                      }}>
                        {rosterAverageAge}
                      </span>
                    </div>
                    {leagueAverageAge && (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                        <span style={{ fontSize: 12, color: COLORS.textMuted }}>League Avg:</span>
                        <span style={{ fontSize: 16, color: COLORS.textMuted }}>{leagueAverageAge}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Position Breakdown */}
                {positionBreakdown && (
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {['QB', 'RB', 'WR', 'TE', 'K'].map(pos => {
                      const teamCount = positionBreakdown[pos];
                      const leagueAvg = leagueAveragePositions?.[pos];
                      const isAboveAvg = leagueAvg && teamCount > parseFloat(leagueAvg);
                      const isBelowAvg = leagueAvg && teamCount < parseFloat(leagueAvg);
                      return (
                        <div
                          key={pos}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            padding: '0.25rem 0.5rem',
                            borderRadius: 4,
                            background: `${POSITION_COLORS[pos]}20`,
                            minWidth: 42,
                          }}
                        >
                          <span style={{ fontSize: 14, fontWeight: 600, color: POSITION_COLORS[pos] }}>
                            {teamCount}
                          </span>
                          <span style={{ fontSize: 9, color: COLORS.textMuted }}>{pos}</span>
                          {leagueAvg && (
                            <span style={{
                              fontSize: 9,
                              color: isAboveAvg ? COLORS.success : isBelowAvg ? COLORS.danger : COLORS.textMuted,
                              marginTop: 2,
                            }}>
                              avg: {leagueAvg}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {groupedRoster ? (
                <>
                  {/* Starters */}
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h4 style={{ margin: '0 0 0.75rem', fontSize: 14, color: COLORS.primary, textTransform: 'uppercase', letterSpacing: 1 }}>
                      Starters ({groupedRoster.starters.length})
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: '0.5rem' }}>
                      {groupedRoster.starters.map(player => (
                        <PlayerCard key={player.id} player={player} />
                      ))}
                    </div>
                  </div>

                  {/* Bench */}
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h4 style={{ margin: '0 0 0.75rem', fontSize: 14, color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: 1 }}>
                      Bench
                    </h4>
                    {['QB', 'RB', 'WR', 'TE', 'K'].map(pos => {
                      const players = groupedRoster.bench[pos] || [];
                      if (players.length === 0) return null;
                      return (
                        <div key={pos} style={{ marginBottom: '0.75rem' }}>
                          <div style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: '0.25rem' }}>{pos}</div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: '0.5rem' }}>
                            {players.map(player => (
                              <PlayerCard key={player.id} player={player} isBench />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* IR / Reserve */}
                  {groupedRoster.reserve.length > 0 && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <h4 style={{ margin: '0 0 0.75rem', fontSize: 14, color: COLORS.danger, textTransform: 'uppercase', letterSpacing: 1 }}>
                        Injured Reserve ({groupedRoster.reserve.length})
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: '0.5rem' }}>
                        {groupedRoster.reserve.map(player => (
                          <PlayerCard key={player.id} player={player} isIR />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Taxi Squad (Dynasty only) */}
                  {leagueFilter === 'dynasty' && groupedRoster.taxi.length > 0 && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <h4 style={{ margin: '0 0 0.75rem', fontSize: 14, color: COLORS.secondary, textTransform: 'uppercase', letterSpacing: 1 }}>
                        Taxi Squad ({groupedRoster.taxi.length})
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: '0.5rem' }}>
                        {groupedRoster.taxi.map(player => (
                          <PlayerCard key={player.id} player={player} isTaxi />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Future Draft Picks (Dynasty only) */}
                  {leagueFilter === 'dynasty' && futureDraftPicks.length > 0 && (
                    <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                      <h4 style={{ margin: '0 0 1rem', fontSize: 14, color: COLORS.primary, textTransform: 'uppercase', letterSpacing: 1 }}>
                        Future Draft Picks
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(150px, 100%), 1fr))', gap: '0.5rem' }}>
                        {futureDraftPicks.map((pick, idx) => {
                          const originalOwnerName = teams.find(t => t.id === pick.originalOwner)?.owner || pick.originalOwner;
                          return (
                            <div
                              key={idx}
                              style={{
                                padding: '0.75rem',
                                background: pick.isOwn ? 'rgba(255,215,0,0.1)' : 'rgba(165,195,255,0.1)',
                                borderRadius: 8,
                                borderLeft: `3px solid ${pick.isOwn ? COLORS.primary : COLORS.secondary}`,
                              }}
                            >
                              <div style={{ fontSize: 14, fontWeight: 600 }}>
                                {pick.year} Round {pick.round}
                              </div>
                              {!pick.isOwn && (
                                <div style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>
                                  via {originalOwnerName}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p style={{ color: COLORS.textMuted }}>No roster data available for this season.</p>
              )}
            </>
          )}

          {activeTab === 'h2h' && (
            <>
              <h3 style={{ margin: '0 0 1rem', fontSize: 18 }}>Head-to-Head Records</h3>
              {h2hList.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${COLORS.textMuted}` }}>
                        <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Opponent</th>
                        <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>W</th>
                        <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>L</th>
                        <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>Win %</th>
                        <th style={{ textAlign: 'right', padding: '0.75rem 0.5rem' }}>Avg Pts For</th>
                        <th style={{ textAlign: 'right', padding: '0.75rem 0.5rem' }}>Avg Pts Against</th>
                      </tr>
                    </thead>
                    <tbody>
                      {h2hList.map(h => (
                        <tr key={h.oppId} style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                          <td style={{ padding: '0.75rem 0.5rem', fontWeight: 500 }}>{h.oppName}</td>
                          <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.success }}>{h.wins}</td>
                          <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.danger }}>{h.losses}</td>
                          <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 600,
                            color: h.winPct > 0.5 ? COLORS.success : h.winPct < 0.5 ? COLORS.danger : COLORS.text }}>
                            {(h.winPct * 100).toFixed(0)}%
                          </td>
                          <td style={{ textAlign: 'right', padding: '0.75rem 0.5rem' }}>
                            {h.games > 0 ? (h.ptsFor / h.games).toFixed(1) : '-'}
                          </td>
                          <td style={{ textAlign: 'right', padding: '0.75rem 0.5rem' }}>
                            {h.games > 0 ? (h.ptsAgainst / h.games).toFixed(1) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: COLORS.textMuted }}>No head-to-head data available from Sleeper seasons.</p>
              )}
            </>
          )}

          {activeTab === 'scoring' && (
            <>
              <h3 style={{ margin: '0 0 1rem', fontSize: 18 }}>Scoring Trends</h3>
              {scoringChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={scoringChartData} margin={{ top: 20, right: 30, bottom: 20, left: 0 }}>
                    <XAxis dataKey="year" stroke={COLORS.textMuted} />
                    <YAxis stroke={COLORS.textMuted} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8 }} />
                    <Legend />
                    <Line type="monotone" dataKey="avgPoints" name={`${team.owner} Avg`} stroke={COLORS.primary} strokeWidth={3} dot={{ fill: COLORS.primary, r: 5 }} />
                    <Line type="monotone" dataKey="leagueAvg" name="League Avg" stroke={COLORS.secondary} strokeWidth={2} strokeDasharray="5 5" dot={{ fill: COLORS.secondary, r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p style={{ color: COLORS.textMuted }}>No scoring data available from Sleeper seasons.</p>
              )}

              {ownerStats && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(120px, 100%), 1fr))', gap: '1rem', marginTop: '1.5rem' }}>
                  <StatCard label="Boom Weeks" value={`${(ownerStats.boomPct * 100).toFixed(0)}%`} subtext="Top 25% scoring" />
                  <StatCard label="Bust Weeks" value={`${(ownerStats.bustPct * 100).toFixed(0)}%`} subtext="Bottom 25% scoring" />
                  <StatCard label="Consistency" value={ownerStats.consistency.toFixed(1)} subtext="Higher = more consistent" />
                </div>
              )}
            </>
          )}

          {activeTab === 'transactions' && (
            <>
              {/* Transaction Filters */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', marginBottom: '1.5rem' }}>
                {/* Type Filter */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
                    Type
                  </label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button style={toggleStyle(txnTypeFilter === 'all')} onClick={() => setTxnTypeFilter('all')}>All</button>
                    <button style={toggleStyle(txnTypeFilter === 'trades')} onClick={() => setTxnTypeFilter('trades')}>Trades</button>
                    <button style={toggleStyle(txnTypeFilter === 'waivers')} onClick={() => setTxnTypeFilter('waivers')}>Waivers</button>
                  </div>
                </div>

                {/* Year Filter */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
                    Year
                  </label>
                  <select
                    value={txnYearFilter}
                    onChange={(e) => setTxnYearFilter(e.target.value)}
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: 8,
                      border: 'none',
                      background: 'rgba(255,255,255,0.1)',
                      color: COLORS.text,
                      fontSize: 14,
                      cursor: 'pointer',
                    }}
                  >
                    <option value="all" style={{ background: '#001f3f' }}>All Years</option>
                    {txnAvailableYears.map(year => (
                      <option key={year} value={year} style={{ background: '#001f3f' }}>{year}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Trade History Section */}
              {(txnTypeFilter === 'all' || txnTypeFilter === 'trades') && (
                <>
                  <h3 style={{ margin: '0 0 1rem', fontSize: 18 }}>Trade History</h3>
                  {tradeHistory.length > 0 ? (
                    <div style={{ marginBottom: '2rem' }}>
                      <p style={{ color: COLORS.textMuted, marginBottom: '1rem' }}>
                        {tradeHistory.length} total trades{txnYearFilter !== 'all' ? ` in ${txnYearFilter}` : ''}
                      </p>
                      <div style={{ maxHeight: 500, overflowY: 'auto' }}>
                    {tradeHistory.map((trade, i) => {
                      const otherParty = trade.parties.find(p => p !== teamId);
                      const otherOwner = teams.find(t => t.id === otherParty)?.owner || otherParty;

                      // What this team received
                      const received = trade.adds?.[teamId] || [];
                      const receivedPicks = trade.draftPicks?.filter(p => p.toTeamId === teamId) || [];

                      // What this team gave away
                      const gave = trade.drops?.[teamId] || [];
                      // For picks: you gave away picks where you were the original owner and they went to someone else
                      const gavePicks = trade.draftPicks?.filter(p => 
                        p.originalOwner === teamId && p.toTeamId !== teamId
                      ) || [];

                      const getPlayerName = (id) => {
                        const player = playerNamesData.players[id];
                        return player ? `${player.name} (${player.position})` : `Player #${id}`;
                      };

                      const formatPick = (pick) => {
                        const originalOwner = teams.find(t => t.id === pick.originalOwner)?.owner || pick.originalOwner;
                        return `${pick.season} Round ${pick.round}${pick.originalOwner !== pick.fromTeamId ? ` (${originalOwner}'s)` : ''}`;
                      };

                      return (
                        <div key={i} style={{ padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: 8, marginBottom: '0.75rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <div style={{ fontSize: 12, color: COLORS.textMuted }}>
                              {trade.year} {trade.leagueType} - Week {trade.week}
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 500 }}>
                              Trade with <span style={{ color: COLORS.primary }}>{otherOwner}</span>
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '1rem' }}>
                            {/* Received */}
                            <div style={{ padding: '0.75rem', background: 'rgba(40, 167, 69, 0.15)', borderRadius: 6, borderLeft: `3px solid ${COLORS.success}` }}>
                              <div style={{ fontSize: 11, color: COLORS.success, fontWeight: 600, marginBottom: '0.5rem' }}>RECEIVED</div>
                              {received.length === 0 && receivedPicks.length === 0 ? (
                                <div style={{ fontSize: 12, color: COLORS.textMuted }}>Nothing</div>
                              ) : (
                                <>
                                  {received.map((id, j) => (
                                    <div key={j} style={{ fontSize: 13, marginBottom: 2 }}>{getPlayerName(id)}</div>
                                  ))}
                                  {receivedPicks.map((pick, j) => (
                                    <div key={`pick-${j}`} style={{ fontSize: 13, marginBottom: 2, color: COLORS.secondary }}>
                                      📋 {formatPick(pick)}
                                    </div>
                                  ))}
                                </>
                              )}
                            </div>

                            {/* Gave */}
                            <div style={{ padding: '0.75rem', background: 'rgba(220, 53, 69, 0.15)', borderRadius: 6, borderLeft: `3px solid ${COLORS.danger}` }}>
                              <div style={{ fontSize: 11, color: COLORS.danger, fontWeight: 600, marginBottom: '0.5rem' }}>SENT</div>
                              {gave.length === 0 && gavePicks.length === 0 ? (
                                <div style={{ fontSize: 12, color: COLORS.textMuted }}>Nothing</div>
                              ) : (
                                <>
                                  {gave.map((id, j) => (
                                    <div key={j} style={{ fontSize: 13, marginBottom: 2 }}>{getPlayerName(id)}</div>
                                  ))}
                                  {gavePicks.map((pick, j) => (
                                    <div key={`pick-${j}`} style={{ fontSize: 13, marginBottom: 2, color: COLORS.secondary }}>
                                      📋 {formatPick(pick)}
                                    </div>
                                  ))}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p style={{ color: COLORS.textMuted, marginBottom: '2rem' }}>No trades found{txnYearFilter !== 'all' ? ` in ${txnYearFilter}` : ''}.</p>
                  )}
                </>
              )}

              {/* Waiver Activity Section */}
              {(txnTypeFilter === 'all' || txnTypeFilter === 'waivers') && (
                <>
                  <h3 style={{ margin: '0 0 1rem', fontSize: 18 }}>Waiver Activity</h3>
                  {waiverActivity && waiverActivity.totalMoves > 0 ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(120px, 100%), 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                        <StatCard label="Total Moves" value={waiverActivity.totalMoves} subtext={txnYearFilter !== 'all' ? txnYearFilter : undefined} />
                        <StatCard label="Pickups" value={waiverActivity.pickups} />
                        <StatCard label="Drops" value={waiverActivity.drops} />
                      </div>

                      {/* Waiver Moves List */}
                      <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                        {waiverActivity.waivers
                          .sort((a, b) => {
                            if (a.year !== b.year) return b.year - a.year;
                            return (b.week || 0) - (a.week || 0);
                          })
                          .map((waiver, i) => {
                            const getPlayerName = (id) => {
                              const player = playerNamesData.players[id];
                              return player ? `${player.name} (${player.position})` : `Player #${id}`;
                            };

                            const added = waiver.added || [];
                            const dropped = waiver.dropped || [];

                            return (
                              <div key={i} style={{ padding: '0.75rem', background: 'rgba(255,255,255,0.05)', borderRadius: 8, marginBottom: '0.5rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                  <div style={{ fontSize: 12, color: COLORS.textMuted }}>
                                    {waiver.year} - Week {waiver.week || '?'}
                                  </div>
                                  <div style={{
                                    fontSize: 11,
                                    padding: '2px 8px',
                                    borderRadius: 4,
                                    background: waiver.type === 'waiver' ? 'rgba(255,215,0,0.2)' : 'rgba(165,195,255,0.2)',
                                    color: waiver.type === 'waiver' ? COLORS.primary : COLORS.secondary,
                                  }}>
                                    {waiver.type === 'waiver' ? 'Waiver' : 'Free Agent'}
                                  </div>
                                </div>

                                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                                  {added.length > 0 && (
                                    <div style={{ flex: 1, minWidth: 120 }}>
                                      <div style={{ fontSize: 10, color: COLORS.success, fontWeight: 600, marginBottom: 4 }}>ADDED</div>
                                      {added.map((id, j) => (
                                        <div key={j} style={{ fontSize: 12 }}>{getPlayerName(id)}</div>
                                      ))}
                                    </div>
                                  )}
                                  {dropped.length > 0 && (
                                    <div style={{ flex: 1, minWidth: 120 }}>
                                      <div style={{ fontSize: 10, color: COLORS.danger, fontWeight: 600, marginBottom: 4 }}>DROPPED</div>
                                      {dropped.map((id, j) => (
                                        <div key={j} style={{ fontSize: 12, color: COLORS.textMuted }}>{getPlayerName(id)}</div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </>
                  ) : (
                    <p style={{ color: COLORS.textMuted }}>No waiver activity found{txnYearFilter !== 'all' ? ` in ${txnYearFilter}` : ''}.</p>
                  )}
                </>
              )}
            </>
          )}

        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, subtext }) {
  return (
    <div style={{ textAlign: 'center', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: 8 }}>
      <div style={{ fontSize: 24, fontWeight: 700, color: COLORS.primary }}>{value}</div>
      <div style={{ fontSize: 12, color: COLORS.textMuted }}>{label}</div>
      {subtext && <div style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>{subtext}</div>}
    </div>
  );
}

const POSITION_COLORS = {
  QB: '#FF6B6B',
  RB: '#4ECDC4',
  WR: '#45B7D1',
  TE: '#96CEB4',
  K: '#DDA0DD',
  DEF: '#778899',
};

function PlayerCard({ player, isBench, isIR, isTaxi }) {
  const posColor = POSITION_COLORS[player.position] || COLORS.textMuted;

  let bgStyle = 'rgba(255,255,255,0.05)';
  if (isIR) bgStyle = 'rgba(220,53,69,0.1)';
  if (isTaxi) bgStyle = 'rgba(165,195,255,0.1)';

  return (
    <Link
      to={`/player/${player.id}`}
      style={{ textDecoration: 'none', color: 'inherit' }}
    >
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.5rem 0.75rem',
        background: bgStyle,
        borderRadius: 6,
        borderLeft: `3px solid ${posColor}`,
        cursor: 'pointer',
        transition: 'transform 0.15s, background 0.15s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateX(4px)';
        e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateX(0)';
        e.currentTarget.style.background = bgStyle;
      }}
      >
        <div style={{
          fontSize: 10,
          fontWeight: 700,
          color: posColor,
          minWidth: 24,
          textAlign: 'center',
        }}>
          {player.position}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}>
            <span style={{
              fontSize: 13,
              fontWeight: 500,
              color: isBench ? COLORS.textMuted : COLORS.text,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {player.name}
            </span>
            {player.age && (
              <span style={{
                fontSize: 10,
                color: COLORS.textMuted,
                flexShrink: 0,
              }}>
                Age: {player.age}
              </span>
            )}
          </div>
          {player.team && (
            <div style={{ fontSize: 10, color: COLORS.textMuted }}>
              {player.team}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

export default TeamPage;
