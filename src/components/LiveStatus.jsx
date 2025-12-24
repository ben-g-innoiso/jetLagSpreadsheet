// src/components/LiveStatus.jsx
// Live status indicator showing update status and refresh controls

import { useLiveUpdates, formatLastUpdated } from '../data/LiveUpdatesContext';

const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  success: '#28a745',
  warning: '#ffc107',
  danger: '#dc3545',
  bg: 'rgba(0,0,0,0.5)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
};

function LiveStatus({ compact = false }) {
  const {
    lastUpdated,
    isLoading,
    error,
    isEnabled,
    currentWeek,
    refresh,
    toggleAutoRefresh,
    dynasty,
    redraft,
  } = useLiveUpdates();

  const statusColor = error ? COLORS.danger : isLoading ? COLORS.warning : isEnabled ? COLORS.success : COLORS.textMuted;

  if (compact) {
    // Minimal indicator for header
    return (
      <button
        onClick={refresh}
        disabled={isLoading}
        title={`Last updated: ${formatLastUpdated(lastUpdated)}${error ? ` - Error: ${error}` : ''}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'transparent',
          border: 'none',
          cursor: isLoading ? 'wait' : 'pointer',
          color: COLORS.text,
          padding: '4px 8px',
          borderRadius: 4,
          fontSize: 12,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: statusColor,
            animation: isLoading ? 'pulse 1s infinite' : isEnabled ? 'pulse 2s infinite' : 'none',
          }}
        />
        <span style={{ color: COLORS.textMuted }}>
          {isLoading ? 'Updating...' : `Week ${currentWeek}`}
        </span>
        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
          }
        `}</style>
      </button>
    );
  }

  // Full status panel
  return (
    <div
      style={{
        background: COLORS.bg,
        borderRadius: 12,
        padding: '1rem',
        color: COLORS.text,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: statusColor,
              animation: isLoading ? 'pulse 1s infinite' : isEnabled ? 'pulse 2s infinite' : 'none',
            }}
          />
          <span style={{ fontWeight: 600 }}>
            {isLoading ? 'Updating...' : error ? 'Error' : isEnabled ? 'Live' : 'Paused'}
          </span>
        </div>
        <div style={{ fontSize: 12, color: COLORS.textMuted }}>
          Week {currentWeek} • {formatLastUpdated(lastUpdated)}
        </div>
      </div>

      {error && (
        <div style={{ background: 'rgba(220,53,69,0.2)', padding: '0.5rem', borderRadius: 6, marginBottom: '0.75rem', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* League status */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <LeagueStatusCard
          label="Dynasty"
          data={dynasty}
          isLoading={isLoading}
        />
        <LeagueStatusCard
          label="Redraft"
          data={redraft}
          isLoading={isLoading}
        />
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button
          onClick={refresh}
          disabled={isLoading}
          style={{
            flex: 1,
            padding: '0.5rem',
            borderRadius: 6,
            border: 'none',
            background: COLORS.primary,
            color: '#001f3f',
            fontWeight: 600,
            cursor: isLoading ? 'wait' : 'pointer',
            opacity: isLoading ? 0.7 : 1,
          }}
        >
          {isLoading ? 'Refreshing...' : '↻ Refresh Now'}
        </button>
        <button
          onClick={toggleAutoRefresh}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: 6,
            border: `1px solid ${isEnabled ? COLORS.success : COLORS.textMuted}`,
            background: 'transparent',
            color: isEnabled ? COLORS.success : COLORS.textMuted,
            cursor: 'pointer',
          }}
        >
          {isEnabled ? '⏸ Pause' : '▶ Resume'}
        </button>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}

function LeagueStatusCard({ label, data, isLoading }) {
  return (
    <div
      style={{
        background: 'rgba(255,255,255,0.05)',
        borderRadius: 8,
        padding: '0.5rem',
        fontSize: 12,
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {isLoading ? (
        <div style={{ color: COLORS.textMuted }}>Loading...</div>
      ) : data ? (
        <div>
          <div style={{ color: COLORS.textMuted }}>{data.matchups?.length || 0} matchups</div>
          <div style={{ color: COLORS.textMuted }}>{data.transactions?.length || 0} recent moves</div>
        </div>
      ) : (
        <div style={{ color: COLORS.textMuted }}>Not available</div>
      )}
    </div>
  );
}

export default LiveStatus;