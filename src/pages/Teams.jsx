// src/pages/Teams.jsx
// Teams directory page with dropdown filter to view all league members

import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import teams from '../data/teams.json';
import leagueHistory from '../data/leagueHistory.json';
import { getOwnerStats } from '../data/statsEngine';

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

// Get active and inactive members
const activeMembers = teams.filter(t => t.dynastyActive || t.redraftActive);
const inactiveMembers = teams.filter(t => !t.dynastyActive && !t.redraftActive);

export default function Teams() {
  const navigate = useNavigate();
  const [selectedTeam, setSelectedTeam] = useState(activeMembers[0]?.id || '');
  const [showInactive, setShowInactive] = useState(false);
  const [leagueFilter, setLeagueFilter] = useState('dynasty'); // 'dynasty' or 'redraft'

  // Get stats for selected team filtered by league type
  const teamStats = useMemo(() => {
    if (!selectedTeam) return null;
    return getOwnerStats(selectedTeam, leagueFilter);
  }, [selectedTeam, leagueFilter]);

  // Get team data
  const team = teams.find(t => t.id === selectedTeam);

  // Get season history for the selected team filtered by league type
  const seasonHistory = useMemo(() => {
    if (!selectedTeam) return [];
    const history = [];
    for (const season of leagueHistory) {
      // Filter by selected league type
      if (season.league !== leagueFilter) continue;
      const result = season.results.find(r => r.teamId === selectedTeam);
      if (result) {
        history.push({
          year: season.year,
          league: season.league,
          ...result,
        });
      }
    }
    return history.sort((a, b) => b.year - a.year);
  }, [selectedTeam, leagueFilter]);

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #001f3f 0%, #003366 50%, #001f3f 100%)',
    padding: '2rem',
    fontFamily: 'system-ui, sans-serif',
  };

  const contentStyle = {
    maxWidth: 1000,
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
    border: `2px solid ${COLORS.primary}`,
    background: 'rgba(0,0,0,0.3)',
    color: COLORS.text,
    fontSize: 16,
    cursor: 'pointer',
    minWidth: 200,
  };

  const handleTeamChange = (e) => {
    setSelectedTeam(e.target.value);
  };

  const goToFullProfile = () => {
    if (selectedTeam) {
      navigate(`/team/${selectedTeam}`);
    }
  };

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <Link to="/" style={{ color: COLORS.secondary, textDecoration: 'none', fontSize: 14 }}>
            ← Back to Leaderboard
          </Link>
          <h1 style={{ margin: '0.5rem 0', fontSize: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
            League Members
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            View profiles for all {activeMembers.length} active members
          </p>
        </div>

        {/* Team Selector */}
        <div style={{ ...cardStyle, display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ color: COLORS.textMuted, fontSize: 14 }}>Select Member:</span>
            <select
              value={selectedTeam}
              onChange={handleTeamChange}
              style={selectStyle}
            >
              <optgroup label="Active Members">
                {activeMembers.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.owner}
                  </option>
                ))}
              </optgroup>
              {showInactive && inactiveMembers.length > 0 && (
                <optgroup label="Inactive Members">
                  {inactiveMembers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.owner} (Inactive)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* League Type Filter */}
          <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', border: `1px solid ${COLORS.border}` }}>
            <button
              onClick={() => setLeagueFilter('dynasty')}
              style={{
                padding: '0.5rem 1rem',
                border: 'none',
                background: leagueFilter === 'dynasty' ? COLORS.primary : 'rgba(255,255,255,0.1)',
                color: leagueFilter === 'dynasty' ? '#001f3f' : COLORS.textMuted,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: leagueFilter === 'dynasty' ? 600 : 400,
              }}
            >
              Dynasty
            </button>
            <button
              onClick={() => setLeagueFilter('redraft')}
              style={{
                padding: '0.5rem 1rem',
                border: 'none',
                background: leagueFilter === 'redraft' ? COLORS.primary : 'rgba(255,255,255,0.1)',
                color: leagueFilter === 'redraft' ? '#001f3f' : COLORS.textMuted,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: leagueFilter === 'redraft' ? 600 : 400,
              }}
            >
              Redraft
            </button>
          </div>

          <button
            onClick={() => setShowInactive(!showInactive)}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: 6,
              border: 'none',
              background: 'rgba(255,255,255,0.1)',
              color: COLORS.textMuted,
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            {showInactive ? 'Hide' : 'Show'} Inactive ({inactiveMembers.length})
          </button>

          <button
            onClick={goToFullProfile}
            style={{
              marginLeft: 'auto',
              padding: '0.5rem 1.25rem',
              borderRadius: 6,
              border: 'none',
              background: COLORS.primary,
              color: '#001f3f',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            View Full Profile →
          </button>
        </div>

        {/* Team Preview Card */}
        {team && teamStats && (
          <div style={cardStyle}>
            {/* Team Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: '50%',
                  background: `linear-gradient(135deg, ${COLORS.primary} 0%, ${COLORS.secondary} 100%)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 24,
                  fontWeight: 700,
                  color: '#001f3f',
                }}
              >
                {team.owner.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 24 }}>{team.owner}</h2>
                <div style={{ color: COLORS.textMuted, fontSize: 14 }}>
                  {leagueFilter === 'dynasty'
                    ? team.dynastyName && <span>Team: {team.dynastyName}</span>
                    : team.redraftName && <span>Team: {team.redraftName}</span>
                  }
                  <span style={{
                    marginLeft: 8,
                    padding: '2px 6px',
                    background: 'rgba(255,215,0,0.2)',
                    borderRadius: 4,
                    fontSize: 11
                  }}>
                    {leagueFilter === 'dynasty' ? 'Dynasty' : 'Redraft'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 4 }}>
                  Member since {team.joinedYear || 'Unknown'}
                  {teamStats.championships > 0 && (
                    <span style={{ marginLeft: 8 }}>{'💍'.repeat(teamStats.championships)}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Stats Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(120px, 100%), 1fr))',
              gap: '1rem',
              marginBottom: '1.5rem',
            }}>
              <StatBox label="Seasons" value={teamStats.seasonsPlayed} />
              <StatBox label="Record" value={`${teamStats.totalWins}-${teamStats.totalLosses}`} subtext={`${(teamStats.winPct * 100).toFixed(0)}%`} />
              <StatBox label="Championships" value={teamStats.championships} highlight={teamStats.championships > 0} />
              <StatBox label="Playoffs" value={teamStats.playoffAppearances} subtext={`${(teamStats.playoffPct * 100).toFixed(0)}%`} />
              <StatBox label="Avg Finish" value={teamStats.avgFinish?.toFixed(1)} />
              <StatBox label="Avg Pts/Week" value={teamStats.avgWeeklyPoints?.toFixed(1)} />
            </div>

            {/* Recent Seasons */}
            <h3 style={{ margin: '0 0 0.75rem', fontSize: 16, color: COLORS.textMuted }}>Season History</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 300, overflowY: 'auto' }}>
              {seasonHistory.length === 0 ? (
                <div style={{ color: COLORS.textMuted, fontSize: 14 }}>No season history found</div>
              ) : (
                seasonHistory.map((s, i) => (
                  <div
                    key={`${s.year}-${s.league}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(60px, 80px) 1fr auto auto',
                      gap: '0.5rem',
                      alignItems: 'center',
                      padding: '0.5rem 0.75rem',
                      background: 'rgba(255,255,255,0.05)',
                      borderRadius: 6,
                      fontSize: 14,
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600 }}>{s.year}</span>
                      <span style={{ fontSize: 10, color: COLORS.textMuted, marginLeft: 4 }}>
                        {s.league === 'dynasty' ? 'D' : 'R'}
                      </span>
                    </div>
                    <div style={{ color: COLORS.textMuted }}>{s.teamName}</div>
                    <div>{s.wins}-{s.losses}</div>
                    <div style={{
                      fontWeight: 600,
                      color: s.place === 1 ? COLORS.primary :
                             s.place <= 3 ? COLORS.success :
                             s.place <= 6 ? COLORS.secondary : COLORS.text,
                    }}>
                      {s.place === 1 ? '🏆' : `#${s.place}`}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Member Grid */}
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18 }}>
            {showInactive ? 'All Members' : 'All Active Members'}
            <span style={{ fontSize: 12, color: COLORS.textMuted, marginLeft: 8, fontWeight: 400 }}>
              ({leagueFilter === 'dynasty' ? 'Dynasty' : 'Redraft'} stats)
            </span>
          </h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(140px, 100%), 1fr))',
            gap: '0.75rem',
          }}>
            {activeMembers.map(t => {
              const stats = getOwnerStats(t.id, leagueFilter);
              const isSelected = t.id === selectedTeam;

              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeam(t.id)}
                  style={{
                    padding: '1rem',
                    borderRadius: 8,
                    border: isSelected ? `2px solid ${COLORS.primary}` : '2px solid transparent',
                    background: isSelected ? 'rgba(255,215,0,0.15)' : 'rgba(255,255,255,0.05)',
                    color: COLORS.text,
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.owner}</div>
                  <div style={{ fontSize: 11, color: COLORS.textMuted }}>
                    {stats?.championships > 0 && <span>{'💍'.repeat(stats.championships)} </span>}
                    {stats?.seasonsPlayed || 0} szns
                  </div>
                </button>
              );
            })}
            {showInactive && inactiveMembers.map(t => {
              const stats = getOwnerStats(t.id, leagueFilter);
              const isSelected = t.id === selectedTeam;

              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeam(t.id)}
                  style={{
                    padding: '1rem',
                    borderRadius: 8,
                    border: isSelected ? `2px solid ${COLORS.primary}` : '2px solid transparent',
                    background: isSelected ? 'rgba(255,215,0,0.15)' : 'rgba(255,255,255,0.08)',
                    color: COLORS.text,
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.2s',
                    opacity: 0.7,
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.owner}</div>
                  <div style={{ fontSize: 11, color: COLORS.textMuted }}>
                    {stats?.championships > 0 && <span>{'💍'.repeat(stats.championships)} </span>}
                    {stats?.seasonsPlayed || 0} szns
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value, subtext, highlight }) {
  return (
    <div style={{
      background: 'rgba(255,255,255,0.05)',
      borderRadius: 8,
      padding: '0.75rem',
      textAlign: 'center',
    }}>
      <div style={{
        fontSize: 20,
        fontWeight: 700,
        color: highlight ? COLORS.primary : COLORS.text,
      }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: COLORS.textMuted }}>{label}</div>
      {subtext && <div style={{ fontSize: 10, color: COLORS.textMuted }}>{subtext}</div>}
    </div>
  );
}
