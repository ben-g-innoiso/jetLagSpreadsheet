// src/pages/LiveDashboard.jsx
// Live Dashboard - Real-time matchups, standings, and transactions

import { Link } from 'react-router-dom';
import { useLiveUpdates, formatLastUpdated } from '../data/LiveUpdatesContext';
import LiveStatus from '../components/LiveStatus';
import teams from '../data/teams.json';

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

function LiveDashboard() {
  const { dynasty, redraft, currentWeek, isLoading, error } = useLiveUpdates();

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #001f3f 0%, #003366 50%, #001f3f 100%)',
    padding: '2rem',
    fontFamily: 'system-ui, sans-serif',
  };

  const contentStyle = {
    maxWidth: 1400,
    margin: '0 auto',
    color: COLORS.text,
  };

  const cardStyle = {
    background: COLORS.bg,
    borderRadius: 12,
    padding: '1.5rem',
    marginBottom: '1rem',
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
            <span style={{ marginRight: 8, animation: 'pulse 2s infinite' }}>🔴</span>
            Live Dashboard
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            Week {currentWeek} • Real-time matchups and transactions
          </p>
        </div>

        {/* Live Status Panel */}
        <div style={cardStyle}>
          <LiveStatus />
        </div>

        {/* Matchups Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '1rem' }}>
          {/* Dynasty Matchups */}
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 1rem', fontSize: 20, color: COLORS.primary }}>
              Dynasty Matchups
            </h2>
            {isLoading && !dynasty ? (
              <LoadingState />
            ) : dynasty?.matchups?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {dynasty.matchups.map((m, i) => (
                  <MatchupCard key={i} matchup={m} />
                ))}
              </div>
            ) : (
              <EmptyState message="No dynasty matchups available" />
            )}
          </div>

          {/* Redraft Matchups */}
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 1rem', fontSize: 20, color: COLORS.secondary }}>
              Redraft Matchups
            </h2>
            {isLoading && !redraft ? (
              <LoadingState />
            ) : redraft?.matchups?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {redraft.matchups.map((m, i) => (
                  <MatchupCard key={i} matchup={m} />
                ))}
              </div>
            ) : (
              <EmptyState message="No redraft matchups available" />
            )}
          </div>
        </div>

        {/* Standings */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem', marginTop: '1rem' }}>
          <StandingsCard title="Dynasty Standings" data={dynasty} color={COLORS.primary} />
          <StandingsCard title="Redraft Standings" data={redraft} color={COLORS.secondary} />
        </div>

        {/* Recent Transactions */}
        <div style={{ ...cardStyle, marginTop: '1rem' }}>
          <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Recent Transactions</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>
            <TransactionsCard title="Dynasty" transactions={dynasty?.transactions} color={COLORS.primary} />
            <TransactionsCard title="Redraft" transactions={redraft?.transactions} color={COLORS.secondary} />
          </div>
        </div>

        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
          }
        `}</style>
      </div>
    </div>
  );
}

function MatchupCard({ matchup }) {
  const { team1, team2 } = matchup;

  const getOwnerName = (team) => {
    const mapped = teamMap[team.teamId];
    return mapped?.owner || team.username || 'Unknown';
  };

  const team1Leading = team1.points > team2.points;
  const team2Leading = team2.points > team1.points;

  return (
    <div
      style={{
        background: 'rgba(255,255,255,0.05)',
        borderRadius: 8,
        padding: '0.75rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {/* Team 1 */}
      <div style={{ flex: 1, textAlign: 'left' }}>
        <div style={{ fontWeight: team1Leading ? 700 : 400, color: team1Leading ? COLORS.success : COLORS.text }}>
          {getOwnerName(team1)}
        </div>
        <div style={{ fontSize: 11, color: COLORS.textMuted }}>{team1.username}</div>
      </div>

      {/* Scores */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0 1rem' }}>
        <span style={{ fontSize: 20, fontWeight: 700, color: team1Leading ? COLORS.success : COLORS.text }}>
          {team1.points?.toFixed(2) || '0.00'}
        </span>
        <span style={{ color: COLORS.textMuted, fontSize: 14 }}>vs</span>
        <span style={{ fontSize: 20, fontWeight: 700, color: team2Leading ? COLORS.success : COLORS.text }}>
          {team2.points?.toFixed(2) || '0.00'}
        </span>
      </div>

      {/* Team 2 */}
      <div style={{ flex: 1, textAlign: 'right' }}>
        <div style={{ fontWeight: team2Leading ? 700 : 400, color: team2Leading ? COLORS.success : COLORS.text }}>
          {getOwnerName(team2)}
        </div>
        <div style={{ fontSize: 11, color: COLORS.textMuted }}>{team2.username}</div>
      </div>
    </div>
  );
}

function StandingsCard({ title, data, color }) {
  if (!data?.standings?.length) {
    return (
      <div style={{ background: COLORS.bg, borderRadius: 12, padding: '1.5rem' }}>
        <h3 style={{ margin: '0 0 1rem', fontSize: 16, color }}>{title}</h3>
        <EmptyState message="No standings available" />
      </div>
    );
  }

  return (
    <div style={{ background: COLORS.bg, borderRadius: 12, padding: '1.5rem' }}>
      <h3 style={{ margin: '0 0 1rem', fontSize: 16, color }}>{title}</h3>
      <div style={{ fontSize: 12 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '2rem 1fr 3rem 4rem',
            gap: '0.5rem',
            padding: '0.5rem 0',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            color: COLORS.textMuted,
          }}
        >
          <span>#</span>
          <span>Owner</span>
          <span>W-L</span>
          <span>PF</span>
        </div>
        {data.standings.slice(0, 8).map((team, i) => (
          <div
            key={team.rosterId}
            style={{
              display: 'grid',
              gridTemplateColumns: '2rem 1fr 3rem 4rem',
              gap: '0.5rem',
              padding: '0.5rem 0',
              borderBottom: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <span style={{ color: i < 6 ? color : COLORS.textMuted }}>{i + 1}</span>
            <span>{teamMap[team.teamId]?.owner || team.username}</span>
            <span>{team.wins}-{team.losses}</span>
            <span style={{ color: COLORS.textMuted }}>{team.pointsFor?.toFixed(0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TransactionsCard({ title, transactions, color }) {
  if (!transactions?.length) {
    return (
      <div>
        <h4 style={{ margin: '0 0 0.5rem', fontSize: 14, color }}>{title}</h4>
        <p style={{ color: COLORS.textMuted, fontSize: 12 }}>No recent transactions</p>
      </div>
    );
  }

  return (
    <div>
      <h4 style={{ margin: '0 0 0.5rem', fontSize: 14, color }}>{title}</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {transactions.slice(0, 5).map((t, i) => (
          <div
            key={i}
            style={{
              background: 'rgba(255,255,255,0.05)',
              borderRadius: 6,
              padding: '0.5rem',
              fontSize: 12,
            }}
          >
            <span
              style={{
                display: 'inline-block',
                padding: '2px 6px',
                borderRadius: 4,
                background: t.type === 'trade' ? 'rgba(255,215,0,0.2)' : 'rgba(165,195,255,0.2)',
                color: t.type === 'trade' ? COLORS.primary : COLORS.secondary,
                fontSize: 10,
                marginRight: 8,
              }}
            >
              {t.type.toUpperCase()}
            </span>
            <span style={{ color: COLORS.textMuted }}>
              {new Date(t.timestamp).toLocaleDateString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div style={{ textAlign: 'center', padding: '2rem', color: COLORS.textMuted }}>
      <div style={{ fontSize: 24, marginBottom: '0.5rem', animation: 'pulse 1s infinite' }}>
        ⏳
      </div>
      Loading...
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div style={{ textAlign: 'center', padding: '2rem', color: COLORS.textMuted }}>
      {message}
    </div>
  );
}

export default LiveDashboard;
