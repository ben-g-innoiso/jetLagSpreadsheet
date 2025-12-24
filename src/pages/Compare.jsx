// src/pages/Compare.jsx
// Owner Comparison Tool - Compare two owners head-to-head

import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend,
  BarChart, Bar, Cell
} from 'recharts';
import teams from '../data/teams.json';
import transactionsData from '../data/transactions.generated.json';
import playerNamesData from '../data/playerNames.generated.json';
import {
  compareOwners,
  getHeadToHeadRecord,
  getScoringTrends,
  getActiveOwners
} from '../data/statsEngine';

const activeOwners = getActiveOwners().sort((a, b) => a.owner.localeCompare(b.owner));

// Helper to get player name from ID
const getPlayerName = (playerId) => {
  const player = playerNamesData.players[playerId];
  return player ? player.name : `Player #${playerId}`;
};

// Helper to get owner display name from ID
const getOwnerName = (ownerId) => {
  const team = teams.find(t => t.id === ownerId);
  return team ? team.owner : ownerId;
};

// Color scheme
const COLORS = {
  team1: '#FFD700',
  team2: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
};

function Compare() {
  const [team1Id, setTeam1Id] = useState(activeOwners[0]?.id || '');
  const [team2Id, setTeam2Id] = useState(activeOwners[1]?.id || '');
  const [leagueFilter, setLeagueFilter] = useState('both');

  // Calculate comparison data
  const comparison = useMemo(() => {
    if (!team1Id || !team2Id || team1Id === team2Id) return null;
    const league = leagueFilter === 'both' ? null : leagueFilter;
    return compareOwners(team1Id, team2Id, league);
  }, [team1Id, team2Id, leagueFilter]);

  const h2hData = useMemo(() => {
    if (!team1Id || !team2Id || team1Id === team2Id) return null;
    const league = leagueFilter === 'both' ? null : leagueFilter;
    return getHeadToHeadRecord(team1Id, team2Id, league);
  }, [team1Id, team2Id, leagueFilter]);

  const scoringTrends = useMemo(() => {
    if (!team1Id || !team2Id) return [];
    const league = leagueFilter === 'both' ? null : leagueFilter;
    const t1 = getScoringTrends(team1Id, league);
    const t2 = getScoringTrends(team2Id, league);

    // Combine into chart data
    const years = [...new Set([...t1.map(s => s.year), ...t2.map(s => s.year)])].sort();
    return years.map(year => {
      const t1Season = t1.find(s => s.year === year);
      const t2Season = t2.find(s => s.year === year);
      return {
        year,
        team1Avg: t1Season?.avgPoints || null,
        team2Avg: t2Season?.avgPoints || null,
      };
    });
  }, [team1Id, team2Id, leagueFilter]);

  // Filter trades between the two owners
  const tradesBetween = useMemo(() => {
    if (!team1Id || !team2Id || team1Id === team2Id) return [];

    return transactionsData.trades
      .filter(trade => {
        // Both owners must be involved in the trade
        const hasTeam1 = trade.parties.includes(team1Id);
        const hasTeam2 = trade.parties.includes(team2Id);
        if (!hasTeam1 || !hasTeam2) return false;

        // Apply league filter
        if (leagueFilter !== 'both' && trade.leagueType !== leagueFilter) return false;

        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp); // Most recent first
  }, [team1Id, team2Id, leagueFilter]);

  // Radar chart data
  const radarData = useMemo(() => {
    if (!comparison) return [];
    const { team1, team2 } = comparison;

    // Normalize stats to 0-100 scale
    const normalize = (val, min, max, inverse = false) => {
      const norm = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
      return inverse ? 100 - norm : norm;
    };

    return [
      { stat: 'Win %', team1: normalize(team1.winPct, 0, 0.8), team2: normalize(team2.winPct, 0, 0.8) },
      { stat: 'Avg Finish', team1: normalize(team1.avgFinish, 12, 1, true), team2: normalize(team2.avgFinish, 12, 1, true) },
      { stat: 'Playoff %', team1: normalize(team1.playoffPct, 0, 1), team2: normalize(team2.playoffPct, 0, 1) },
      { stat: 'Consistency', team1: team1.consistency, team2: team2.consistency },
      { stat: 'Avg Points', team1: normalize(team1.avgWeeklyPoints, 80, 140), team2: normalize(team2.avgWeeklyPoints, 80, 140) },
      { stat: 'Championships', team1: normalize(team1.championships, 0, 4), team2: normalize(team2.championships, 0, 4) },
    ];
  }, [comparison]);

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #001f3f 0%, #FFD700 100%)',
    padding: '2rem',
    fontFamily: 'system-ui, sans-serif',
  };

  const contentStyle = {
    maxWidth: 1200,
    margin: '0 auto',
    color: COLORS.text,
  };

  const cardStyle = {
    background: COLORS.bg,
    borderRadius: 12,
    padding: '1.5rem',
    marginBottom: '1rem',
  };

  const selectStyle = {
    padding: '0.75rem 1rem',
    borderRadius: 8,
    border: '1px solid rgba(255,255,255,0.2)',
    background: 'rgba(0,0,0,0.4)',
    color: COLORS.text,
    fontSize: 16,
    minWidth: 180,
    cursor: 'pointer',
  };

  const toggleStyle = (active) => ({
    padding: '0.5rem 1rem',
    borderRadius: 6,
    border: 'none',
    cursor: 'pointer',
    background: active ? '#FFD700' : 'rgba(255,255,255,0.1)',
    color: active ? '#001f3f' : COLORS.text,
    fontWeight: active ? 600 : 400,
  });

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <Link to="/" style={{ color: COLORS.team2, textDecoration: 'none', fontSize: 14 }}>
            ← Back to Leaderboard
          </Link>
          <h1 style={{ margin: '0.5rem 0', fontSize: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
            Owner Comparison
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            Compare two owners head-to-head across all statistics
          </p>
        </div>

        {/* Selectors */}
        <div style={{ ...cardStyle, display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
              Owner 1
            </label>
            <select
              value={team1Id}
              onChange={(e) => setTeam1Id(e.target.value)}
              style={{ ...selectStyle, borderColor: COLORS.team1 }}
            >
              {activeOwners.map(t => (
                <option key={t.id} value={t.id}>{t.owner}</option>
              ))}
            </select>
          </div>

          <div style={{ fontSize: 24, fontWeight: 700, color: COLORS.textMuted }}>vs</div>

          <div>
            <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
              Owner 2
            </label>
            <select
              value={team2Id}
              onChange={(e) => setTeam2Id(e.target.value)}
              style={{ ...selectStyle, borderColor: COLORS.team2 }}
            >
              {activeOwners.map(t => (
                <option key={t.id} value={t.id}>{t.owner}</option>
              ))}
            </select>
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button style={toggleStyle(leagueFilter === 'both')} onClick={() => setLeagueFilter('both')}>Both</button>
            <button style={toggleStyle(leagueFilter === 'dynasty')} onClick={() => setLeagueFilter('dynasty')}>Dynasty</button>
            <button style={toggleStyle(leagueFilter === 'redraft')} onClick={() => setLeagueFilter('redraft')}>Redraft</button>
          </div>
        </div>

        {team1Id === team2Id && (
          <div style={{ ...cardStyle, textAlign: 'center', color: COLORS.textMuted }}>
            Select two different owners to compare
          </div>
        )}

        {comparison && team1Id !== team2Id && (
          <>
            {/* Head-to-Head Record */}
            {h2hData && h2hData.games > 0 && (
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Head-to-Head Record</h2>
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '2rem', flexWrap: 'wrap' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 48, fontWeight: 700, color: COLORS.team1 }}>{h2hData.wins}</div>
                    <div style={{ fontSize: 14, color: COLORS.textMuted }}>{comparison.team1.owner} Wins</div>
                  </div>
                  <div style={{ fontSize: 24, color: COLORS.textMuted }}>-</div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 48, fontWeight: 700, color: COLORS.team2 }}>{h2hData.losses}</div>
                    <div style={{ fontSize: 14, color: COLORS.textMuted }}>{comparison.team2.owner} Wins</div>
                  </div>
                  {h2hData.ties > 0 && (
                    <>
                      <div style={{ fontSize: 24, color: COLORS.textMuted }}>-</div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 48, fontWeight: 700, color: COLORS.textMuted }}>{h2hData.ties}</div>
                        <div style={{ fontSize: 14, color: COLORS.textMuted }}>Ties</div>
                      </div>
                    </>
                  )}
                </div>
                <div style={{ marginTop: '1rem', textAlign: 'center', fontSize: 14, color: COLORS.textMuted }}>
                  {h2hData.games} total matchups • Avg pts: {h2hData.avgPtsFor.toFixed(1)} vs {h2hData.avgPtsAgainst.toFixed(1)}
                </div>
              </div>
            )}

            {/* Stat Comparison Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '1rem', marginBottom: '1rem' }}>
              <StatCompareCard
                label="Win Percentage"
                team1={{ name: comparison.team1.owner, value: (comparison.team1.winPct * 100).toFixed(1) + '%', color: COLORS.team1 }}
                team2={{ name: comparison.team2.owner, value: (comparison.team2.winPct * 100).toFixed(1) + '%', color: COLORS.team2 }}
                winner={comparison.comparison.winPct.winner}
              />
              <StatCompareCard
                label="Average Finish"
                team1={{ name: comparison.team1.owner, value: comparison.team1.avgFinish.toFixed(1), color: COLORS.team1 }}
                team2={{ name: comparison.team2.owner, value: comparison.team2.avgFinish.toFixed(1), color: COLORS.team2 }}
                winner={comparison.comparison.avgFinish.winner}
                lowerIsBetter
              />
              <StatCompareCard
                label="Championships"
                team1={{ name: comparison.team1.owner, value: comparison.team1.championships + ' 💍', color: COLORS.team1 }}
                team2={{ name: comparison.team2.owner, value: comparison.team2.championships + ' 💍', color: COLORS.team2 }}
                winner={comparison.comparison.championships.winner}
              />
              <StatCompareCard
                label="Playoff Rate"
                team1={{ name: comparison.team1.owner, value: (comparison.team1.playoffPct * 100).toFixed(0) + '%', color: COLORS.team1 }}
                team2={{ name: comparison.team2.owner, value: (comparison.team2.playoffPct * 100).toFixed(0) + '%', color: COLORS.team2 }}
              />
              <StatCompareCard
                label="Avg Weekly Points"
                team1={{ name: comparison.team1.owner, value: comparison.team1.avgWeeklyPoints.toFixed(1), color: COLORS.team1 }}
                team2={{ name: comparison.team2.owner, value: comparison.team2.avgWeeklyPoints.toFixed(1), color: COLORS.team2 }}
                winner={comparison.comparison.avgWeeklyPoints.winner}
              />
              <StatCompareCard
                label="Consistency Score"
                team1={{ name: comparison.team1.owner, value: comparison.team1.consistency.toFixed(1), color: COLORS.team1 }}
                team2={{ name: comparison.team2.owner, value: comparison.team2.consistency.toFixed(1), color: COLORS.team2 }}
                winner={comparison.comparison.consistency.winner}
              />
            </div>

            {/* Radar Chart */}
            <div style={cardStyle}>
              <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Stat Profile Comparison</h2>
              <ResponsiveContainer width="100%" height={350}>
                <RadarChart data={radarData} margin={{ top: 20, right: 30, bottom: 20, left: 30 }}>
                  <PolarGrid stroke="rgba(255,255,255,0.2)" />
                  <PolarAngleAxis dataKey="stat" tick={{ fill: COLORS.text, fontSize: 12 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name={comparison.team1.owner}
                    dataKey="team1"
                    stroke={COLORS.team1}
                    fill={COLORS.team1}
                    fillOpacity={0.3}
                    strokeWidth={2}
                  />
                  <Radar
                    name={comparison.team2.owner}
                    dataKey="team2"
                    stroke={COLORS.team2}
                    fill={COLORS.team2}
                    fillOpacity={0.3}
                    strokeWidth={2}
                  />
                  <Legend />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* Scoring Trends */}
            {scoringTrends.length > 0 && (
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Scoring Trends Over Time</h2>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={scoringTrends} margin={{ top: 20, right: 30, bottom: 20, left: 0 }}>
                    <XAxis dataKey="year" stroke={COLORS.textMuted} />
                    <YAxis stroke={COLORS.textMuted} domain={['auto', 'auto']} />
                    <Tooltip
                      contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8 }}
                      labelStyle={{ color: COLORS.text }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="team1Avg"
                      name={comparison.team1.owner}
                      stroke={COLORS.team1}
                      strokeWidth={3}
                      dot={{ fill: COLORS.team1, r: 4 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="team2Avg"
                      name={comparison.team2.owner}
                      stroke={COLORS.team2}
                      strokeWidth={3}
                      dot={{ fill: COLORS.team2, r: 4 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* H2H Matchup History */}
            {h2hData && h2hData.matchups.length > 0 && (
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Matchup History</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.2)' }}>
                        <th style={{ textAlign: 'left', padding: '0.5rem' }}>Season</th>
                        <th style={{ textAlign: 'left', padding: '0.5rem' }}>Week</th>
                        <th style={{ textAlign: 'right', padding: '0.5rem', color: COLORS.team1 }}>{comparison.team1.owner}</th>
                        <th style={{ textAlign: 'right', padding: '0.5rem', color: COLORS.team2 }}>{comparison.team2.owner}</th>
                        <th style={{ textAlign: 'center', padding: '0.5rem' }}>Winner</th>
                      </tr>
                    </thead>
                    <tbody>
                      {h2hData.matchups.slice(0, 20).map((m, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                          <td style={{ padding: '0.5rem' }}>{m.year} {m.leagueType}</td>
                          <td style={{ padding: '0.5rem' }}>Week {m.week}</td>
                          <td style={{
                            padding: '0.5rem',
                            textAlign: 'right',
                            fontWeight: m.winner === team1Id ? 700 : 400,
                            color: m.winner === team1Id ? COLORS.team1 : COLORS.text
                          }}>
                            {m.team1Pts.toFixed(1)}
                          </td>
                          <td style={{
                            padding: '0.5rem',
                            textAlign: 'right',
                            fontWeight: m.winner === team2Id ? 700 : 400,
                            color: m.winner === team2Id ? COLORS.team2 : COLORS.text
                          }}>
                            {m.team2Pts.toFixed(1)}
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'center' }}>
                            {m.winner === team1Id ? comparison.team1.owner :
                             m.winner === team2Id ? comparison.team2.owner : 'Tie'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {h2hData.matchups.length > 20 && (
                    <div style={{ textAlign: 'center', padding: '1rem', color: COLORS.textMuted }}>
                      Showing 20 of {h2hData.matchups.length} matchups
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Trade History Between Owners */}
            {tradesBetween.length > 0 && (
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>
                  Trade History ({tradesBetween.length} trade{tradesBetween.length !== 1 ? 's' : ''})
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {tradesBetween.map((trade, idx) => {
                    const team1Receives = trade.adds[team1Id] || [];
                    const team2Receives = trade.adds[team2Id] || [];
                    const team1PicksReceived = trade.draftPicks?.filter(p => p.toTeamId === team1Id) || [];
                    const team2PicksReceived = trade.draftPicks?.filter(p => p.toTeamId === team2Id) || [];
                    const tradeDate = new Date(trade.timestamp).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    });

                    return (
                      <div key={trade.transactionId || idx} style={{
                        background: 'rgba(0,0,0,0.3)',
                        borderRadius: 8,
                        padding: '1rem',
                        border: '1px solid rgba(255,255,255,0.1)'
                      }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '0.75rem',
                          paddingBottom: '0.5rem',
                          borderBottom: '1px solid rgba(255,255,255,0.1)'
                        }}>
                          <span style={{ fontSize: 12, color: COLORS.textMuted }}>
                            {trade.year} {trade.leagueType.charAt(0).toUpperCase() + trade.leagueType.slice(1)} • Week {trade.week}
                          </span>
                          <span style={{ fontSize: 12, color: COLORS.textMuted }}>{tradeDate}</span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '1rem', alignItems: 'start' }}>
                          {/* Team 1 receives */}
                          <div>
                            <div style={{ fontSize: 12, color: COLORS.team1, marginBottom: '0.5rem', fontWeight: 600 }}>
                              {comparison.team1.owner} receives
                            </div>
                            {team1Receives.map(playerId => (
                              <div key={playerId} style={{ fontSize: 14, marginBottom: 4 }}>
                                {getPlayerName(playerId)}
                              </div>
                            ))}
                            {team1PicksReceived.map((pick, i) => (
                              <div key={i} style={{ fontSize: 14, marginBottom: 4, color: COLORS.textMuted }}>
                                {pick.season} Round {pick.round} pick
                                {pick.originalOwner !== pick.fromTeamId && ` (${getOwnerName(pick.originalOwner)}'s)`}
                              </div>
                            ))}
                            {team1Receives.length === 0 && team1PicksReceived.length === 0 && (
                              <div style={{ fontSize: 14, color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</div>
                            )}
                          </div>

                          {/* Trade arrow */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                            color: COLORS.textMuted,
                            padding: '0 0.5rem'
                          }}>
                            ⇄
                          </div>

                          {/* Team 2 receives */}
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 12, color: COLORS.team2, marginBottom: '0.5rem', fontWeight: 600 }}>
                              {comparison.team2.owner} receives
                            </div>
                            {team2Receives.map(playerId => (
                              <div key={playerId} style={{ fontSize: 14, marginBottom: 4 }}>
                                {getPlayerName(playerId)}
                              </div>
                            ))}
                            {team2PicksReceived.map((pick, i) => (
                              <div key={i} style={{ fontSize: 14, marginBottom: 4, color: COLORS.textMuted }}>
                                {pick.season} Round {pick.round} pick
                                {pick.originalOwner !== pick.fromTeamId && ` (${getOwnerName(pick.originalOwner)}'s)`}
                              </div>
                            ))}
                            {team2Receives.length === 0 && team2PicksReceived.length === 0 && (
                              <div style={{ fontSize: 14, color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// Stat comparison card component
function StatCompareCard({ label, team1, team2, winner, lowerIsBetter = false }) {
  const isTeam1Winner = winner === undefined ? null :
    (lowerIsBetter ? parseFloat(team1.value) < parseFloat(team2.value) : winner === team1.name?.toLowerCase() || parseFloat(team1.value) > parseFloat(team2.value));

  return (
    <div style={{
      background: COLORS.bg,
      borderRadius: 12,
      padding: '1rem',
    }}>
      <div style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: '0.5rem' }}>{label}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ textAlign: 'left' }}>
          <div style={{
            fontSize: 24,
            fontWeight: 700,
            color: isTeam1Winner === true ? COLORS.team1 : COLORS.text
          }}>
            {team1.value} {isTeam1Winner === true && '✓'}
          </div>
          <div style={{ fontSize: 12, color: team1.color }}>{team1.name}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{
            fontSize: 24,
            fontWeight: 700,
            color: isTeam1Winner === false ? COLORS.team2 : COLORS.text
          }}>
            {isTeam1Winner === false && '✓'} {team2.value}
          </div>
          <div style={{ fontSize: 12, color: team2.color }}>{team2.name}</div>
        </div>
      </div>
    </div>
  );
}

export default Compare;
