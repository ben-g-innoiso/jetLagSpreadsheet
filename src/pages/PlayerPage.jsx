// src/pages/PlayerPage.jsx
// Player Detail Page - shows year-by-year stats and acquisition history (Dynasty only)

import { useParams, Link } from 'react-router-dom';
import { useMemo } from 'react';
import playerNamesData from '../data/playerNames.generated.json';
import draftsData from '../data/drafts.generated.json';
import transactionsData from '../data/transactions.generated.json';
import teams from '../data/teams.json';
import playerStatsData from '../data/playerStats.generated.json';

const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
  success: '#28a745',
  danger: '#dc3545',
  drafted: '#FFD700',
  traded: '#A5C3FF',
  waiver: '#28a745',
};

const POSITION_COLORS = {
  QB: '#FF6B6B',
  RB: '#4ECDC4',
  WR: '#45B7D1',
  TE: '#96CEB4',
  K: '#DDA0DD',
  DEF: '#778899',
};

function PlayerPage() {
  const { playerId } = useParams();

  // Get player metadata
  const player = playerNamesData.players[playerId];

  // Get year-by-year stats
  const playerStats = playerStatsData.players?.[playerId]?.seasons || {};
  const availableSeasons = Object.keys(playerStats).map(Number).sort((a, b) => b - a);

  // Build acquisition history
  const acquisitionHistory = useMemo(() => {
    return buildAcquisitionHistory(playerId);
  }, [playerId]);

  // Calculate age from birthdate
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

  const playerAge = player?.age || calculateAge(player?.birthdate);

  if (!player) {
    return (
      <div style={containerStyle}>
        <div style={contentStyle}>
          <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
            <h2 style={{ color: COLORS.text, marginBottom: '1rem' }}>Player Not Found</h2>
            <p style={{ color: COLORS.textMuted, marginBottom: '2rem' }}>
              Player ID: {playerId} was not found in the database.
            </p>
            <Link to="/" style={{ color: COLORS.primary, textDecoration: 'none' }}>
              &larr; Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const posColor = POSITION_COLORS[player.position] || COLORS.textMuted;

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Player Header */}
        <div style={{
          background: COLORS.bg,
          borderRadius: 12,
          padding: '2rem',
          marginBottom: '1.5rem',
          textAlign: 'center',
        }}>
          <div style={{
            display: 'inline-block',
            padding: '0.25rem 0.75rem',
            background: `${posColor}30`,
            borderRadius: 4,
            color: posColor,
            fontWeight: 700,
            fontSize: 14,
            marginBottom: '0.75rem',
          }}>
            {player.position}
          </div>
          <h1 style={{ fontSize: 'clamp(1.75rem, 5vw, 2.5rem)', margin: '0.5rem 0', color: COLORS.text }}>
            {player.name}
          </h1>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', flexWrap: 'wrap', marginTop: '1rem' }}>
            {player.team && (
              <div>
                <div style={{ fontSize: 12, color: COLORS.textMuted }}>Team</div>
                <div style={{ fontSize: 18, fontWeight: 600, color: COLORS.text }}>{player.team}</div>
              </div>
            )}
            {playerAge && (
              <div>
                <div style={{ fontSize: 12, color: COLORS.textMuted }}>Age</div>
                <div style={{ fontSize: 18, fontWeight: 600, color: COLORS.text }}>{playerAge}</div>
              </div>
            )}
          </div>
        </div>

        {/* Stats Section */}
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18, color: COLORS.text }}>Season Stats</h3>
          {availableSeasons.length > 0 ? (
            <StatsTable stats={playerStats} seasons={availableSeasons} position={player.position} playerId={playerId} />
          ) : (
            <p style={{ color: COLORS.textMuted, textAlign: 'center', padding: '2rem 0' }}>
              No stats data available. Run the player stats generation script to populate this section.
            </p>
          )}
        </div>

        {/* Acquisition History Section */}
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18, color: COLORS.text }}>Acquisition History</h3>
          {acquisitionHistory.length > 0 ? (
            <AcquisitionTimeline history={acquisitionHistory} />
          ) : (
            <p style={{ color: COLORS.textMuted, textAlign: 'center', padding: '2rem 0' }}>
              No acquisition history found. This player may not have been on any dynasty roster.
            </p>
          )}
        </div>

        {/* Back Link */}
        <div style={{ textAlign: 'center', marginTop: '2rem' }}>
          <Link to="/" style={{ color: COLORS.primary, textDecoration: 'none', fontSize: 14 }}>
            &larr; Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

// Build acquisition history from drafts and transactions
function buildAcquisitionHistory(playerId) {
  const history = [];

  // 1. Check dynasty drafts
  for (const draft of draftsData.drafts || []) {
    if (draft.leagueType !== 'dynasty') continue;
    const pick = draft.picks?.find(p => p.playerId === playerId);
    if (pick) {
      history.push({
        type: 'drafted',
        year: draft.year,
        teamId: pick.teamId,
        details: `Round ${pick.round}, Pick ${pick.pickNumber}`,
        timestamp: 0, // Drafts happen before season
      });
    }
  }

  // 2. Check trades (dynasty only)
  for (const trade of transactionsData.trades || []) {
    if (trade.leagueType !== 'dynasty') continue;
    for (const [teamId, players] of Object.entries(trade.adds || {})) {
      if (players.includes(playerId)) {
        // Find which team gave up this player
        const fromTeam = Object.entries(trade.drops || {})
          .find(([, droppedPlayers]) => droppedPlayers.includes(playerId))?.[0];
        history.push({
          type: 'traded',
          year: trade.year,
          week: trade.week,
          teamId: teamId,
          fromTeamId: fromTeam,
          timestamp: trade.timestamp || 0,
        });
      }
    }
  }

  // 3. Check waivers (dynasty only)
  for (const waiver of transactionsData.waivers || []) {
    if (waiver.leagueType !== 'dynasty') continue;
    if (waiver.added?.includes(playerId)) {
      history.push({
        type: 'waiver',
        year: waiver.year,
        week: waiver.week,
        teamId: waiver.teamId,
        waiverType: waiver.type, // 'waiver' or 'free_agent'
        timestamp: waiver.timestamp || 0,
      });
    }
  }

  // Sort by timestamp (draft first since timestamp=0, then chronologically)
  return history.sort((a, b) => a.timestamp - b.timestamp);
}

// Calculate position rankings for each season within the league
function getPositionRankings(playerId, position) {
  const rankings = {};

  // Get all players at this position from our league data
  const positionPlayers = Object.entries(playerStatsData.players || {})
    .filter(([id, data]) => {
      const playerInfo = playerNamesData.players[id];
      return playerInfo?.position === position;
    });

  // For each season, calculate rankings
  const allSeasons = new Set();
  positionPlayers.forEach(([id, data]) => {
    Object.keys(data.seasons || {}).forEach(year => allSeasons.add(Number(year)));
  });

  allSeasons.forEach(year => {
    // Get all players with stats for this year
    const playersWithStats = positionPlayers
      .filter(([id, data]) => data.seasons?.[year]?.fantasyPoints?.halfPpr > 0)
      .map(([id, data]) => ({
        id,
        points: data.seasons[year].fantasyPoints.halfPpr,
      }))
      .sort((a, b) => b.points - a.points);

    // Find rank for our player
    const rank = playersWithStats.findIndex(p => p.id === playerId) + 1;
    if (rank > 0) {
      rankings[year] = {
        rank,
        total: playersWithStats.length,
      };
    }
  });

  return rankings;
}

// Stats table component - shows different columns based on position
function StatsTable({ stats, seasons, position, playerId }) {
  // Calculate position rankings
  const positionRankings = useMemo(() => {
    return getPositionRankings(playerId, position);
  }, [playerId, position]);

  // Define columns based on position (using halfPpr for 0.5 PPR league)
  const getColumns = () => {
    switch (position) {
      case 'QB':
        return [
          { key: 'gamesPlayed', label: 'G' },
          { key: 'passingYards', label: 'Pass Yds' },
          { key: 'passingTDs', label: 'Pass TD' },
          { key: 'interceptions', label: 'INT' },
          { key: 'rushingYards', label: 'Rush Yds' },
          { key: 'rushingTDs', label: 'Rush TD' },
          { key: 'fantasyPoints.halfPpr', label: 'Pts', highlight: true },
          { key: 'posRank', label: 'Rank', isRank: true },
        ];
      case 'RB':
        return [
          { key: 'gamesPlayed', label: 'G' },
          { key: 'rushingAttempts', label: 'Att' },
          { key: 'rushingYards', label: 'Rush Yds' },
          { key: 'rushingTDs', label: 'Rush TD' },
          { key: 'receptions', label: 'Rec' },
          { key: 'receivingYards', label: 'Rec Yds' },
          { key: 'receivingTDs', label: 'Rec TD' },
          { key: 'fantasyPoints.halfPpr', label: 'Pts', highlight: true },
          { key: 'posRank', label: 'Rank', isRank: true },
        ];
      case 'WR':
      case 'TE':
        return [
          { key: 'gamesPlayed', label: 'G' },
          { key: 'targets', label: 'Tgt' },
          { key: 'receptions', label: 'Rec' },
          { key: 'receivingYards', label: 'Rec Yds' },
          { key: 'receivingTDs', label: 'Rec TD' },
          { key: 'fantasyPoints.halfPpr', label: 'Pts', highlight: true },
          { key: 'posRank', label: 'Rank', isRank: true },
        ];
      case 'K':
        return [
          { key: 'gamesPlayed', label: 'G' },
          { key: 'fgMade', label: 'FGM' },
          { key: 'fgAttempts', label: 'FGA' },
          { key: 'xpMade', label: 'XPM' },
          { key: 'xpAttempts', label: 'XPA' },
          { key: 'fantasyPoints.halfPpr', label: 'Pts', highlight: true },
          { key: 'posRank', label: 'Rank', isRank: true },
        ];
      default:
        return [
          { key: 'gamesPlayed', label: 'G' },
          { key: 'fantasyPoints.halfPpr', label: 'Pts', highlight: true },
          { key: 'posRank', label: 'Rank', isRank: true },
        ];
    }
  };

  const columns = getColumns();

  // Helper to get nested value
  const getValue = (seasonStats, key) => {
    const keys = key.split('.');
    let value = seasonStats;
    for (const k of keys) {
      value = value?.[k];
    }
    return value ?? '-';
  };

  const formatValue = (value, key) => {
    if (value === '-' || value === null || value === undefined) return '-';
    if (key.includes('fantasyPoints')) return value.toFixed(1);
    return value;
  };

  // Get rank color based on position
  const getRankColor = (rank) => {
    if (rank <= 5) return COLORS.success;
    if (rank <= 12) return COLORS.primary;
    if (rank <= 24) return COLORS.text;
    return COLORS.textMuted;
  };

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ borderBottom: `1px solid ${COLORS.textMuted}` }}>
            <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem', color: COLORS.textMuted }}>Year</th>
            {columns.map(col => (
              <th key={col.key} style={{
                textAlign: 'right',
                padding: '0.75rem 0.5rem',
                color: col.highlight ? COLORS.primary : COLORS.textMuted,
              }}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {seasons.map(year => {
            const seasonStats = stats[year];
            const ranking = positionRankings[year];
            return (
              <tr key={year} style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                <td style={{ padding: '0.75rem 0.5rem', fontWeight: 500, color: COLORS.text }}>{year}</td>
                {columns.map(col => {
                  if (col.isRank) {
                    return (
                      <td key={col.key} style={{
                        textAlign: 'right',
                        padding: '0.75rem 0.5rem',
                      }}>
                        {ranking ? (
                          <span style={{
                            display: 'inline-block',
                            padding: '0.125rem 0.5rem',
                            borderRadius: 4,
                            background: `${getRankColor(ranking.rank)}20`,
                            color: getRankColor(ranking.rank),
                            fontWeight: 600,
                            fontSize: 12,
                          }}>
                            {position}{ranking.rank}
                          </span>
                        ) : '-'}
                      </td>
                    );
                  }
                  return (
                    <td key={col.key} style={{
                      textAlign: 'right',
                      padding: '0.75rem 0.5rem',
                      color: col.highlight ? COLORS.primary : COLORS.text,
                      fontWeight: col.highlight ? 600 : 400,
                    }}>
                      {formatValue(getValue(seasonStats, col.key), col.key)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Acquisition timeline component
function AcquisitionTimeline({ history }) {
  const getTeamName = (teamId) => {
    const team = teams.find(t => t.id === teamId);
    return team?.owner || teamId || 'Unknown';
  };

  const getTypeColor = (type) => {
    switch (type) {
      case 'drafted': return COLORS.drafted;
      case 'traded': return COLORS.traded;
      case 'waiver': return COLORS.waiver;
      default: return COLORS.textMuted;
    }
  };

  const getTypeLabel = (type) => {
    switch (type) {
      case 'drafted': return 'DRAFTED';
      case 'traded': return 'TRADED';
      case 'waiver': return 'WAIVER';
      default: return type?.toUpperCase();
    }
  };

  return (
    <div style={{ position: 'relative', paddingLeft: '2rem' }}>
      {/* Timeline line */}
      <div style={{
        position: 'absolute',
        left: '0.5rem',
        top: 0,
        bottom: 0,
        width: 2,
        background: 'rgba(255,255,255,0.1)',
      }} />

      {history.map((event, idx) => {
        const color = getTypeColor(event.type);
        const isLast = idx === history.length - 1;

        return (
          <div key={idx} style={{
            position: 'relative',
            marginBottom: isLast ? 0 : '1.5rem',
          }}>
            {/* Timeline dot */}
            <div style={{
              position: 'absolute',
              left: '-1.5rem',
              top: '0.25rem',
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: color,
              border: '2px solid #001f3f',
            }} />

            {/* Event card */}
            <div style={{
              background: `${color}15`,
              borderRadius: 8,
              padding: '1rem',
              borderLeft: `3px solid ${color}`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <span style={{
                    display: 'inline-block',
                    padding: '0.125rem 0.5rem',
                    background: `${color}30`,
                    borderRadius: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    color: color,
                    marginBottom: '0.5rem',
                  }}>
                    {getTypeLabel(event.type)}
                  </span>
                  <div style={{ fontSize: 15, fontWeight: 500, color: COLORS.text }}>
                    {event.type === 'drafted' && (
                      <>Drafted by <span style={{ color: COLORS.primary }}>{getTeamName(event.teamId)}</span></>
                    )}
                    {event.type === 'traded' && (
                      <>
                        Traded to <span style={{ color: COLORS.primary }}>{getTeamName(event.teamId)}</span>
                        {event.fromTeamId && (
                          <span style={{ color: COLORS.textMuted }}> from {getTeamName(event.fromTeamId)}</span>
                        )}
                      </>
                    )}
                    {event.type === 'waiver' && (
                      <>
                        Picked up by <span style={{ color: COLORS.primary }}>{getTeamName(event.teamId)}</span>
                        <span style={{ color: COLORS.textMuted }}> ({event.waiverType === 'free_agent' ? 'Free Agent' : 'Waiver Claim'})</span>
                      </>
                    )}
                  </div>
                  {event.details && (
                    <div style={{ fontSize: 12, color: COLORS.textMuted, marginTop: '0.25rem' }}>
                      {event.details}
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 12, color: COLORS.textMuted, textAlign: 'right' }}>
                  {event.year}
                  {event.week && ` Week ${event.week}`}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Styles
const containerStyle = {
  background: 'linear-gradient(135deg, #001f3f 0%, #FFD700 100%)',
  color: COLORS.text,
  minHeight: '100vh',
  padding: '2rem',
  fontFamily: 'system-ui, sans-serif',
};

const contentStyle = {
  maxWidth: 800,
  margin: '0 auto',
};

const cardStyle = {
  background: COLORS.bg,
  borderRadius: 12,
  padding: '1.5rem',
  marginBottom: '1rem',
};

export default PlayerPage;
