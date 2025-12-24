// src/pages/Simulator.jsx
// Season Simulator - What-if playoff scenarios

import { useState, useMemo } from 'react';
import teams from '../data/teams.json';
import leagueHistory from '../data/leagueHistory.json';
import matchupsData from '../data/matchups.generated.json';

const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
  success: '#28a745',
  danger: '#dc3545',
};

const teamMap = Object.fromEntries(teams.map(t => [t.id, t]));

function Simulator() {
  // Get available seasons from matchups data
  const availableSeasons = useMemo(() => {
    return matchupsData.seasons.map(s => ({
      key: `${s.year}-${s.leagueType}`,
      year: s.year,
      leagueType: s.leagueType,
      label: `${s.year} ${s.leagueType.charAt(0).toUpperCase() + s.leagueType.slice(1)}`,
    })).sort((a, b) => b.year - a.year || a.leagueType.localeCompare(b.leagueType));
  }, []);

  const [selectedSeason, setSelectedSeason] = useState(availableSeasons[0]?.key || '');
  const [simulationMode, setSimulationMode] = useState('bracket'); // 'bracket' or 'standings'
  const [customScores, setCustomScores] = useState({});

  // Get season data
  const seasonData = useMemo(() => {
    if (!selectedSeason) return null;
    const [year, leagueType] = selectedSeason.split('-');
    return matchupsData.seasons.find(s => s.year === parseInt(year) && s.leagueType === leagueType);
  }, [selectedSeason]);

  // Get historical results for this season
  const historicalResults = useMemo(() => {
    if (!selectedSeason) return null;
    const [year, leagueType] = selectedSeason.split('-');
    const season = leagueHistory.find(s => s.year === parseInt(year) && s.league === leagueType);
    return season?.results || null;
  }, [selectedSeason]);

  // Calculate standings from matchups
  const standings = useMemo(() => {
    if (!seasonData) return [];

    const teamStats = {};

    for (const week of seasonData.weeks) {
      for (const matchup of week.matchups) {
        const t1 = matchup.team1.teamId;
        const t2 = matchup.team2.teamId;
        const p1 = matchup.team1.points;
        const p2 = matchup.team2.points;

        if (!teamStats[t1]) teamStats[t1] = { wins: 0, losses: 0, points: 0 };
        if (!teamStats[t2]) teamStats[t2] = { wins: 0, losses: 0, points: 0 };

        teamStats[t1].points += p1;
        teamStats[t2].points += p2;

        if (p1 > p2) {
          teamStats[t1].wins++;
          teamStats[t2].losses++;
        } else if (p2 > p1) {
          teamStats[t2].wins++;
          teamStats[t1].losses++;
        }
      }
    }

    return Object.entries(teamStats)
      .map(([teamId, stats]) => ({
        teamId,
        ownerName: teamMap[teamId]?.owner || teamId,
        ...stats,
        winPct: (stats.wins + stats.losses) > 0 ? stats.wins / (stats.wins + stats.losses) : 0,
      }))
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.points - a.points;
      })
      .map((team, idx) => ({ ...team, seed: idx + 1 }));
  }, [seasonData]);

  // Get playoff teams (top 6)
  const playoffTeams = useMemo(() => {
    return standings.slice(0, 6);
  }, [standings]);

  // Simulate playoff bracket
  const [bracketState, setBracketState] = useState({
    // Round 1: Seeds 3-6 play
    round1: {
      match1: { team1: null, team2: null, winner: null }, // 3 vs 6
      match2: { team1: null, team2: null, winner: null }, // 4 vs 5
    },
    // Round 2: Seeds 1-2 get bye, play winners from round 1
    round2: {
      match1: { team1: null, team2: null, winner: null }, // 1 vs winner(4v5)
      match2: { team1: null, team2: null, winner: null }, // 2 vs winner(3v6)
    },
    // Championship
    championship: { team1: null, team2: null, winner: null },
  });

  // Initialize bracket when playoff teams change
  useMemo(() => {
    if (playoffTeams.length >= 6) {
      setBracketState({
        round1: {
          match1: { team1: playoffTeams[2], team2: playoffTeams[5], winner: null },
          match2: { team1: playoffTeams[3], team2: playoffTeams[4], winner: null },
        },
        round2: {
          match1: { team1: playoffTeams[0], team2: null, winner: null },
          match2: { team1: playoffTeams[1], team2: null, winner: null },
        },
        championship: { team1: null, team2: null, winner: null },
      });
    }
  }, [playoffTeams]);

  // Handle selecting a winner
  const selectWinner = (round, match, team) => {
    setBracketState(prev => {
      const newState = JSON.parse(JSON.stringify(prev));

      if (round === 'round1') {
        newState.round1[match].winner = team;

        // Advance winner to round 2
        if (match === 'match1') {
          // Winner of 3v6 plays seed 2
          newState.round2.match2.team2 = team;
        } else {
          // Winner of 4v5 plays seed 1
          newState.round2.match1.team2 = team;
        }
      } else if (round === 'round2') {
        newState.round2[match].winner = team;

        // Advance to championship
        if (match === 'match1') {
          newState.championship.team1 = team;
        } else {
          newState.championship.team2 = team;
        }
      } else if (round === 'championship') {
        newState.championship.winner = team;
      }

      return newState;
    });
  };

  // Reset bracket
  const resetBracket = () => {
    if (playoffTeams.length >= 6) {
      setBracketState({
        round1: {
          match1: { team1: playoffTeams[2], team2: playoffTeams[5], winner: null },
          match2: { team1: playoffTeams[3], team2: playoffTeams[4], winner: null },
        },
        round2: {
          match1: { team1: playoffTeams[0], team2: null, winner: null },
          match2: { team1: playoffTeams[1], team2: null, winner: null },
        },
        championship: { team1: null, team2: null, winner: null },
      });
    }
  };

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
    padding: '0.5rem 1rem',
    borderRadius: 6,
    border: '1px solid rgba(255,255,255,0.2)',
    background: 'rgba(0,0,0,0.3)',
    color: COLORS.text,
    fontSize: 14,
    cursor: 'pointer',
  };

  const toggleStyle = (active) => ({
    padding: '0.5rem 1rem',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    background: active ? COLORS.primary : 'rgba(255,255,255,0.1)',
    color: active ? '#001f3f' : COLORS.text,
    fontWeight: active ? 600 : 400,
    fontSize: 14,
  });

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ margin: '0 0 0.5rem', fontSize: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
            Season Simulator
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            Explore what-if playoff scenarios
          </p>
        </div>

        {/* Controls */}
        <div style={{ ...cardStyle, display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
              Season
            </label>
            <select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              style={selectStyle}
            >
              {availableSeasons.map(s => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
              View
            </label>
            <div style={{ display: 'flex', gap: 4 }}>
              <button style={toggleStyle(simulationMode === 'bracket')} onClick={() => setSimulationMode('bracket')}>
                Playoff Bracket
              </button>
              <button style={toggleStyle(simulationMode === 'standings')} onClick={() => setSimulationMode('standings')}>
                Standings
              </button>
            </div>
          </div>

          {simulationMode === 'bracket' && (
            <button
              onClick={resetBracket}
              style={{ ...toggleStyle(false), marginLeft: 'auto' }}
            >
              Reset Bracket
            </button>
          )}
        </div>

        {/* Standings View */}
        {simulationMode === 'standings' && standings.length > 0 && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Regular Season Standings</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${COLORS.textMuted}` }}>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem', width: 50 }}>Seed</th>
                    <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Owner</th>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>Record</th>
                    <th style={{ textAlign: 'right', padding: '0.75rem 0.5rem' }}>Points</th>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>Playoff</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((team, idx) => (
                    <tr
                      key={team.teamId}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.1)',
                        background: idx < 6 ? 'rgba(255,215,0,0.1)' : 'transparent',
                      }}
                    >
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 700 }}>
                        {team.seed}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>{team.ownerName}</td>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>
                        {team.wins}-{team.losses}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.75rem 0.5rem' }}>
                        {team.points.toFixed(1)}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>
                        {idx < 2 ? '🏆 Bye' : idx < 6 ? '✓' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Bracket View */}
        {simulationMode === 'bracket' && playoffTeams.length >= 6 && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Playoff Bracket</h2>
            <p style={{ color: COLORS.textMuted, fontSize: 14, marginBottom: '1.5rem' }}>
              Click on a team to advance them to the next round
            </p>

            <div style={{ display: 'flex', gap: '2rem', overflowX: 'auto', padding: '1rem 0' }}>
              {/* Round 1 */}
              <div style={{ minWidth: 200 }}>
                <h3 style={{ fontSize: 14, color: COLORS.textMuted, marginBottom: '1rem' }}>Wild Card</h3>

                <BracketMatch
                  match={bracketState.round1.match1}
                  onSelect={(team) => selectWinner('round1', 'match1', team)}
                  label="3 vs 6"
                />

                <div style={{ height: 20 }} />

                <BracketMatch
                  match={bracketState.round1.match2}
                  onSelect={(team) => selectWinner('round1', 'match2', team)}
                  label="4 vs 5"
                />
              </div>

              {/* Round 2 */}
              <div style={{ minWidth: 200 }}>
                <h3 style={{ fontSize: 14, color: COLORS.textMuted, marginBottom: '1rem' }}>Semifinals</h3>

                <BracketMatch
                  match={bracketState.round2.match1}
                  onSelect={(team) => selectWinner('round2', 'match1', team)}
                  label="1 seed vs Winner"
                  disabled={!bracketState.round2.match1.team2}
                />

                <div style={{ height: 20 }} />

                <BracketMatch
                  match={bracketState.round2.match2}
                  onSelect={(team) => selectWinner('round2', 'match2', team)}
                  label="2 seed vs Winner"
                  disabled={!bracketState.round2.match2.team2}
                />
              </div>

              {/* Championship */}
              <div style={{ minWidth: 200 }}>
                <h3 style={{ fontSize: 14, color: COLORS.textMuted, marginBottom: '1rem' }}>Championship</h3>

                <BracketMatch
                  match={bracketState.championship}
                  onSelect={(team) => selectWinner('championship', 'championship', team)}
                  label="Finals"
                  disabled={!bracketState.championship.team1 || !bracketState.championship.team2}
                  isChampionship
                />
              </div>

              {/* Winner */}
              <div style={{ minWidth: 150, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <h3 style={{ fontSize: 14, color: COLORS.textMuted, marginBottom: '1rem' }}>Champion</h3>
                {bracketState.championship.winner ? (
                  <div style={{
                    background: 'rgba(255,215,0,0.2)',
                    border: `2px solid ${COLORS.primary}`,
                    borderRadius: 8,
                    padding: '1rem',
                    textAlign: 'center',
                  }}>
                    <div style={{ fontSize: 32, marginBottom: '0.5rem' }}>🏆</div>
                    <div style={{ fontWeight: 700, fontSize: 18 }}>
                      {bracketState.championship.winner.ownerName}
                    </div>
                    <div style={{ fontSize: 12, color: COLORS.textMuted }}>
                      #{bracketState.championship.winner.seed} seed
                    </div>
                  </div>
                ) : (
                  <div style={{
                    background: 'rgba(255,255,255,0.05)',
                    border: '2px dashed rgba(255,255,255,0.2)',
                    borderRadius: 8,
                    padding: '1rem',
                    textAlign: 'center',
                    color: COLORS.textMuted,
                  }}>
                    TBD
                  </div>
                )}
              </div>
            </div>

            {/* Actual Results Comparison */}
            {historicalResults && (
              <div style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: 8 }}>
                <h3 style={{ margin: '0 0 0.5rem', fontSize: 16 }}>Actual Results</h3>
                <p style={{ color: COLORS.textMuted, fontSize: 14, margin: 0 }}>
                  Champion: <strong style={{ color: COLORS.primary }}>
                    {teamMap[historicalResults.find(r => r.place === 1)?.teamId]?.owner || 'Unknown'}
                  </strong>
                  {' • '}
                  Runner-up: {teamMap[historicalResults.find(r => r.place === 2)?.teamId]?.owner || 'Unknown'}
                  {' • '}
                  3rd: {teamMap[historicalResults.find(r => r.place === 3)?.teamId]?.owner || 'Unknown'}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Instructions */}
        <div style={{ ...cardStyle, background: 'rgba(165,195,255,0.1)' }}>
          <h3 style={{ margin: '0 0 0.5rem', fontSize: 16 }}>How to Use</h3>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', color: COLORS.textMuted, fontSize: 14 }}>
            <li>Select a season to view the regular season standings</li>
            <li>Switch to Bracket view to simulate playoff outcomes</li>
            <li>Click on a team in each matchup to advance them</li>
            <li>Compare your simulation with actual results (if available)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function BracketMatch({ match, onSelect, label, disabled = false, isChampionship = false }) {
  const { team1, team2, winner } = match;

  const teamBoxStyle = (team, isWinner) => ({
    padding: '0.75rem',
    background: isWinner ? 'rgba(255,215,0,0.2)' : 'rgba(255,255,255,0.05)',
    border: isWinner ? `2px solid ${COLORS.primary}` : '1px solid rgba(255,255,255,0.1)',
    borderRadius: 6,
    cursor: team && !disabled ? 'pointer' : 'default',
    opacity: team ? 1 : 0.5,
    transition: 'all 0.2s ease',
  });

  return (
    <div style={{ marginBottom: '0.5rem' }}>
      <div style={{ fontSize: 11, color: COLORS.textMuted, marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div
          style={teamBoxStyle(team1, winner?.teamId === team1?.teamId)}
          onClick={() => team1 && !disabled && onSelect(team1)}
        >
          {team1 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 500 }}>{team1.ownerName}</span>
              <span style={{ fontSize: 12, color: COLORS.textMuted }}>#{team1.seed}</span>
            </div>
          ) : (
            <span style={{ color: COLORS.textMuted }}>TBD</span>
          )}
        </div>

        <div style={{ textAlign: 'center', fontSize: 11, color: COLORS.textMuted }}>vs</div>

        <div
          style={teamBoxStyle(team2, winner?.teamId === team2?.teamId)}
          onClick={() => team2 && !disabled && onSelect(team2)}
        >
          {team2 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 500 }}>{team2.ownerName}</span>
              <span style={{ fontSize: 12, color: COLORS.textMuted }}>#{team2.seed}</span>
            </div>
          ) : (
            <span style={{ color: COLORS.textMuted }}>TBD</span>
          )}
        </div>
      </div>
    </div>
  );
}

export default Simulator;
