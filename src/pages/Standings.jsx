// src/pages/Standings.jsx
// League standings with proper site styling

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSeason, getSeasonResults, getAvailableYears } from "../data/historyStore";
import teams from "../data/teams.json";

const teamMap = Object.fromEntries(teams.map(t => [t.id, t]));

const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  cardBg: 'rgba(0,0,0,0.25)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
  success: '#28a745',
  border: 'rgba(255,215,0,0.2)',
};

export default function Standings() {
  const [leagueType, setLeagueType] = useState("dynasty");

  const years = useMemo(() => getAvailableYears(leagueType), [leagueType]);
  const defaultYear = years[0] ?? 2025;
  const [year, setYear] = useState(defaultYear);

  useEffect(() => {
    if (!years.length) {
      setYear(2025);
      return;
    }
    if (!years.includes(year)) {
      setYear(years[0]);
    }
  }, [leagueType, years, year]);

  const seasonObj = useMemo(() => getSeason(leagueType, year), [leagueType, year]);
  const season = seasonObj?.season ?? null;
  const results = useMemo(() => getSeasonResults(leagueType, year), [leagueType, year]);

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #001f3f 0%, #003366 50%, #001f3f 100%)',
    padding: '2rem',
    fontFamily: 'system-ui, sans-serif',
  };

  const contentStyle = {
    maxWidth: 900,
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
    borderRadius: 8,
    border: `1px solid ${COLORS.border}`,
    background: 'rgba(0,0,0,0.3)',
    color: COLORS.text,
    fontSize: 14,
    cursor: 'pointer',
  };

  const getPlaceStyle = (place) => {
    if (place === 1) return { background: 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)', color: '#001f3f' };
    if (place === 2) return { background: 'linear-gradient(135deg, #C0C0C0 0%, #A0A0A0 100%)', color: '#001f3f' };
    if (place === 3) return { background: 'linear-gradient(135deg, #CD7F32 0%, #8B4513 100%)', color: '#fff' };
    if (place <= 6) return { background: 'rgba(40,167,69,0.2)', color: COLORS.success };
    return { background: COLORS.cardBg, color: COLORS.text };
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
            Standings
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            {season?.leagueName || `${leagueType.charAt(0).toUpperCase() + leagueType.slice(1)} ${year}`}
          </p>
        </div>

        {/* Filters */}
        <div style={{ ...cardStyle, display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ color: COLORS.textMuted, fontSize: 14 }}>League:</span>
            <select
              value={leagueType}
              onChange={(e) => setLeagueType(e.target.value)}
              style={selectStyle}
            >
              <option value="dynasty">Dynasty</option>
              <option value="redraft">Redraft</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ color: COLORS.textMuted, fontSize: 14 }}>Year:</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              style={selectStyle}
            >
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div style={{ marginLeft: 'auto', fontSize: 12, color: COLORS.textMuted }}>
            Source: {seasonObj?.source || 'unknown'}
          </div>
        </div>

        {/* Standings List */}
        {!results?.length ? (
          <div style={{ ...cardStyle, textAlign: 'center', color: COLORS.textMuted }}>
            No standings found for {leagueType} {year}.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {results.map((r, idx) => {
              const teamId = r.teamId ?? r.team_id ?? r.id ?? `unknown-${idx}`;
              const place = r.place ?? r.rank ?? r.finish ?? idx + 1;
              const team = teamMap[teamId];
              const ownerName = team?.owner || teamId;

              const wins = r.wins ?? 0;
              const losses = r.losses ?? 0;
              const ties = r.ties ?? 0;

              const ptsRaw = r.points ?? r.fpts ?? 0;
              const pts = typeof ptsRaw === "number"
                ? ptsRaw.toFixed(2)
                : (Number(ptsRaw) || 0).toFixed(2);

              const placeStyle = getPlaceStyle(place);

              return (
                <Link
                  key={`${leagueType}-${year}-${teamId}-${place}`}
                  to={`/team/${teamId}`}
                  style={{ textDecoration: 'none' }}
                >
                  <div
                    style={{
                      ...placeStyle,
                      borderRadius: 12,
                      padding: '1rem 1.25rem',
                      display: 'grid',
                      gridTemplateColumns: '50px 1fr auto',
                      alignItems: 'center',
                      gap: '0.75rem',
                      transition: 'transform 0.2s, box-shadow 0.2s',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateX(4px)';
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateX(0)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    {/* Place */}
                    <div style={{
                      fontSize: 24,
                      fontWeight: 700,
                      textAlign: 'center',
                    }}>
                      {place <= 3 ? ['🥇', '🥈', '🥉'][place - 1] : `#${place}`}
                    </div>

                    {/* Team Info */}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 2 }}>
                        {ownerName}
                      </div>
                      <div style={{ opacity: 0.8, fontSize: 14 }}>
                        {r.teamName || team?.dynastyName || team?.redraftName || ''}
                      </div>
                    </div>

                    {/* Stats */}
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 600, fontSize: 16 }}>
                        {wins}-{losses}{ties > 0 ? `-${ties}` : ''}
                      </div>
                      <div style={{ opacity: 0.8, fontSize: 13 }}>
                        {pts} pts
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Quick navigation to Teams page */}
        <div style={{ ...cardStyle, marginTop: '1.5rem', textAlign: 'center' }}>
          <Link
            to="/teams"
            style={{
              display: 'inline-block',
              padding: '0.75rem 2rem',
              background: COLORS.primary,
              color: '#001f3f',
              borderRadius: 8,
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            View All Team Profiles →
          </Link>
        </div>
      </div>
    </div>
  );
}
