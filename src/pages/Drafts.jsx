// src/pages/Drafts.jsx
// Drafts page showing draft history for Dynasty and Redraft leagues

import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import draftsData from '../data/drafts.generated.json';
import teams from '../data/teams.json';

const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  cardBg: 'rgba(0,0,0,0.25)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
  success: '#28a745',
  danger: '#dc3545',
  border: 'rgba(255,215,0,0.2)',
};

const POSITION_COLORS = {
  QB: '#FF6B6B',
  RB: '#4ECDC4',
  WR: '#45B7D1',
  TE: '#96CEB4',
  K: '#DDA0DD',
  DEF: '#778899',
};

export default function Drafts() {
  const [leagueFilter, setLeagueFilter] = useState('dynasty');
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedOwner, setSelectedOwner] = useState('all');

  // Get drafts filtered by league type
  const filteredDrafts = useMemo(() => {
    return draftsData.drafts.filter(d => d.leagueType === leagueFilter);
  }, [leagueFilter]);

  // Get available years for the selected league type
  const availableYears = useMemo(() => {
    const years = filteredDrafts.map(d => d.year).sort((a, b) => b - a);
    return years;
  }, [filteredDrafts]);

  // Set default year when league changes
  useMemo(() => {
    if (availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  // Get current draft
  const currentDraft = useMemo(() => {
    return filteredDrafts.find(d => d.year === selectedYear);
  }, [filteredDrafts, selectedYear]);

  // Check if this is the startup draft (dynasty 2022 with many rounds)
  const isStartup = currentDraft?.leagueType === 'dynasty' && currentDraft?.year === 2022;

  // Get unique owners in the current draft
  const ownersInDraft = useMemo(() => {
    if (!currentDraft) return [];
    const ownerIds = [...new Set(currentDraft.picks.map(p => p.teamId))];
    return ownerIds.map(id => ({
      id,
      name: teams.find(t => t.id === id)?.owner || id,
    })).sort((a, b) => a.name.localeCompare(b.name));
  }, [currentDraft]);

  // Only reset owner filter if the selected owner doesn't exist in the new draft
  useMemo(() => {
    if (selectedOwner !== 'all' && currentDraft) {
      const ownerExists = currentDraft.picks.some(p => p.teamId === selectedOwner);
      if (!ownerExists) {
        setSelectedOwner('all');
      }
    }
  }, [currentDraft, selectedOwner]);

  // Get team owner name
  const getOwnerName = (teamId) => {
    const team = teams.find(t => t.id === teamId);
    return team?.owner || teamId;
  };

  // Group picks by round (reverse even rounds for snake drafts)
  const picksByRound = useMemo(() => {
    if (!currentDraft) return [];
    const isSnake = currentDraft.type === 'snake';
    const rounds = [];
    for (let r = 1; r <= currentDraft.rounds; r++) {
      let picks = currentDraft.picks.filter(p => p.round === r).sort((a, b) => a.slotInRound - b.slotInRound);
      // For snake drafts, reverse even rounds for display
      const displayPicks = (isSnake && r % 2 === 0) ? [...picks].reverse() : picks;
      // Filter by selected owner if not 'all'
      const filteredPicks = selectedOwner === 'all'
        ? displayPicks
        : displayPicks.filter(p => p.teamId === selectedOwner);
      if (filteredPicks.length > 0 || selectedOwner === 'all') {
        rounds.push({
          round: r,
          picks: filteredPicks,
          allPicks: displayPicks, // Keep all picks for position reference
        });
      }
    }
    return rounds;
  }, [currentDraft, selectedOwner]);

  // Calculate draft stats (filtered by owner if selected)
  const draftStats = useMemo(() => {
    if (!currentDraft) return null;

    // Filter picks by owner if one is selected
    const picksToCount = selectedOwner === 'all'
      ? currentDraft.picks
      : currentDraft.picks.filter(p => p.teamId === selectedOwner);

    const positionCounts = {};
    const teamCounts = {};

    picksToCount.forEach(pick => {
      // Position counts
      const pos = pick.position || 'Unknown';
      positionCounts[pos] = (positionCounts[pos] || 0) + 1;

      // Team counts (NFL team)
      const nflTeam = pick.team || 'Unknown';
      teamCounts[nflTeam] = (teamCounts[nflTeam] || 0) + 1;
    });

    // Count rounds with picks for this owner
    const roundsWithPicks = selectedOwner === 'all'
      ? currentDraft.rounds
      : new Set(picksToCount.map(p => p.round)).size;

    return {
      positionCounts,
      teamCounts,
      totalPicks: picksToCount.length,
      rounds: roundsWithPicks,
      totalRounds: currentDraft.rounds, // Keep original for reference
    };
  }, [currentDraft, selectedOwner]);

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #001f3f 0%, #003366 50%, #001f3f 100%)',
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

  const tabStyle = (active) => ({
    padding: '0.75rem 1.5rem',
    border: 'none',
    borderRadius: '8px 8px 0 0',
    cursor: 'pointer',
    background: active ? COLORS.bg : 'transparent',
    color: active ? COLORS.primary : COLORS.textMuted,
    fontWeight: active ? 600 : 400,
    fontSize: 16,
    borderBottom: active ? `3px solid ${COLORS.primary}` : '3px solid transparent',
  });

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <Link to="/" style={{ color: COLORS.secondary, textDecoration: 'none', fontSize: 14 }}>
            ← Back to Leaderboard
          </Link>
          <h1 style={{ margin: '0.5rem 0', fontSize: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
            Draft History
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            View all draft results for Dynasty and Redraft leagues
          </p>
        </div>

        {/* League Tabs */}
        <div style={{ display: 'flex', gap: '0.25rem', marginBottom: 0 }}>
          <button
            onClick={() => setLeagueFilter('dynasty')}
            style={tabStyle(leagueFilter === 'dynasty')}
          >
            Dynasty
          </button>
          <button
            onClick={() => setLeagueFilter('redraft')}
            style={tabStyle(leagueFilter === 'redraft')}
          >
            Redraft
          </button>
        </div>

        {/* Year Filter and Stats */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* Year selector */}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {availableYears.map(year => {
                const draft = filteredDrafts.find(d => d.year === year);
                const isStartupYear = leagueFilter === 'dynasty' && year === 2022;
                const isActive = selectedYear === year;

                return (
                  <button
                    key={year}
                    onClick={() => setSelectedYear(year)}
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: 8,
                      border: isActive ? `2px solid ${COLORS.primary}` : '2px solid transparent',
                      background: isActive ? 'rgba(255,215,0,0.2)' : 'rgba(255,255,255,0.1)',
                      color: isActive ? COLORS.primary : COLORS.text,
                      cursor: 'pointer',
                      fontWeight: isActive ? 600 : 400,
                      fontSize: 14,
                    }}
                  >
                    {isStartupYear ? `${year} Startup` : year}
                    <span style={{ fontSize: 11, color: COLORS.textMuted, marginLeft: 6 }}>
                      ({draft?.rounds}R)
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Owner filter dropdown */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: 12, color: COLORS.textMuted }}>Filter by Owner:</span>
              <select
                value={selectedOwner}
                onChange={(e) => setSelectedOwner(e.target.value)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: 8,
                  border: `1px solid ${COLORS.border}`,
                  background: 'rgba(0,0,0,0.3)',
                  color: COLORS.text,
                  fontSize: 14,
                  cursor: 'pointer',
                  minWidth: 150,
                }}
              >
                <option value="all" style={{ background: '#001f3f' }}>All Owners</option>
                {ownersInDraft.map(owner => (
                  <option key={owner.id} value={owner.id} style={{ background: '#001f3f' }}>
                    {owner.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Draft stats summary */}
            {draftStats && (
              <div style={{ display: 'flex', gap: '1.5rem', fontSize: 13 }}>
                <div>
                  <span style={{ color: COLORS.textMuted }}>
                    {selectedOwner === 'all' ? 'Rounds: ' : 'Rounds w/ Picks: '}
                  </span>
                  <span style={{ fontWeight: 600 }}>{draftStats.rounds}</span>
                  {selectedOwner !== 'all' && (
                    <span style={{ color: COLORS.textMuted }}> / {draftStats.totalRounds}</span>
                  )}
                </div>
                <div>
                  <span style={{ color: COLORS.textMuted }}>
                    {selectedOwner === 'all' ? 'Total Picks: ' : 'Picks: '}
                  </span>
                  <span style={{ fontWeight: 600 }}>{draftStats.totalPicks}</span>
                </div>
              </div>
            )}
          </div>

          {/* Position breakdown */}
          {draftStats && (
            <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(pos => {
                const count = draftStats.positionCounts[pos] || 0;
                if (count === 0) return null;
                return (
                  <div
                    key={pos}
                    style={{
                      padding: '0.25rem 0.75rem',
                      borderRadius: 16,
                      background: `${POSITION_COLORS[pos]}30`,
                      color: POSITION_COLORS[pos],
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {pos}: {count}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Draft Board */}
        {currentDraft ? (
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>
                {isStartup ? '2022 Dynasty Startup Draft' : `${selectedYear} ${leagueFilter === 'dynasty' ? 'Rookie' : 'Redraft'} Draft`}
                <span style={{ fontSize: 14, color: COLORS.textMuted, fontWeight: 400, marginLeft: 12 }}>
                  {currentDraft.type === 'snake' ? 'Snake' : 'Linear'} Draft
                </span>
              </h2>
              {selectedOwner !== 'all' && (
                <div style={{ fontSize: 14, color: COLORS.primary }}>
                  Showing {currentDraft.picks.filter(p => p.teamId === selectedOwner).length} picks by {ownersInDraft.find(o => o.id === selectedOwner)?.name}
                </div>
              )}
            </div>

            <div style={{ overflowX: 'auto' }}>
              {picksByRound.map(({ round, picks, allPicks }) => (
                <div key={round} style={{ marginBottom: '1.5rem' }}>
                  <h3 style={{
                    margin: '0 0 0.75rem',
                    fontSize: 14,
                    color: COLORS.primary,
                    textTransform: 'uppercase',
                    letterSpacing: 1,
                  }}>
                    Round {round}
                    {selectedOwner !== 'all' && picks.length > 0 && (
                      <span style={{ fontWeight: 400, fontSize: 12, color: COLORS.textMuted, marginLeft: 8 }}>
                        ({picks.length} pick{picks.length !== 1 ? 's' : ''})
                      </span>
                    )}
                  </h3>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px, 100%), 1fr))',
                    gap: '0.5rem',
                  }}>
                    {picks.map((pick, idx) => {
                      // Find the actual position in the full round (for correct pick number)
                      const displaySlot = allPicks.findIndex(p => p.pickNumber === pick.pickNumber) + 1;
                      return (
                      <Link
                        key={pick.pickNumber}
                        to={`/player/${pick.playerId}`}
                        style={{ textDecoration: 'none', color: 'inherit' }}
                      >
                        <div
                          style={{
                            padding: '0.75rem',
                            background: 'rgba(255,255,255,0.05)',
                            borderRadius: 8,
                            borderLeft: `3px solid ${POSITION_COLORS[pick.position] || COLORS.textMuted}`,
                            cursor: 'pointer',
                            transition: 'transform 0.15s, background 0.15s',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'translateY(-2px)';
                            e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
                          }}
                        >
                          {/* Pick number and team */}
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '0.5rem',
                          }}>
                            <span style={{
                              fontSize: 11,
                              color: COLORS.textMuted,
                              fontWeight: 600,
                            }}>
                              {round}.{String(displaySlot).padStart(2, '0')}
                            </span>
                            <span style={{
                              fontSize: 10,
                              color: COLORS.secondary,
                              background: 'rgba(165,195,255,0.15)',
                              padding: '2px 6px',
                              borderRadius: 4,
                            }}>
                              {getOwnerName(pick.teamId)}
                            </span>
                          </div>

                          {/* Player name */}
                          <div style={{
                            fontWeight: 600,
                            fontSize: 14,
                            marginBottom: '0.25rem',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}>
                            {pick.playerName}
                          </div>

                          {/* Position and NFL team */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: 12,
                          }}>
                            <span style={{
                              color: POSITION_COLORS[pick.position] || COLORS.textMuted,
                              fontWeight: 600,
                            }}>
                              {pick.position}
                            </span>
                            <span style={{ color: COLORS.textMuted }}>
                              {pick.team || 'FA'}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={cardStyle}>
            <p style={{ color: COLORS.textMuted, textAlign: 'center' }}>
              No draft data available for this selection.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
