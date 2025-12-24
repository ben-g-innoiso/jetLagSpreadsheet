// src/pages/Analytics.jsx
// Analytics Dashboard - Interactive charts and league-wide statistics

import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip,
  BarChart, Bar, Cell, LineChart, Line, Legend, PieChart, Pie,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Area, AreaChart
} from 'recharts';
import teams from '../data/teams.json';
import leagueHistory from '../data/leagueHistory.json';
import playerNames from '../data/playerNames.generated.json';
import {
  getAllOwnerStats,
  getLeaderboard,
  getTradeSummary,
  getWaiverSummary,
  getWaiverTransactions,
  getActiveOwners,
  getTradeNetwork,
  getWeeklyHeatmapData,
  getMatchupYears,
  getTradeYears,
  getWaiverYears,
  getClosestMargins,
  getWeeklyMedians,
  getHighestMatchupScores,
  getAllPlayRecords,
  getScheduleComparisons
} from '../data/statsEngine';

// Color scheme
const COLORS = {
  primary: '#FFD700',
  secondary: '#A5C3FF',
  bg: 'rgba(0,0,0,0.35)',
  text: '#F5F5F5',
  textMuted: 'rgba(255,255,255,0.6)',
  success: '#28a745',
  danger: '#dc3545',
};

// Maximally distinct colors - no similar shades
const CHART_COLORS = [
  '#FFD700', // Gold
  '#E74C3C', // Red
  '#2ECC71', // Green
  '#3498DB', // Blue (only one blue!)
  '#9B59B6', // Purple
  '#FF9800', // Orange
  '#E91E63', // Pink
  '#795548', // Brown
  '#CDDC39', // Lime
  '#607D8B', // Gray
  '#8B0000', // Dark Red/Maroon
  '#00897B', // Teal (distinct from blue)
  '#FF6F00', // Amber
];

function Analytics() {
  const [activeChart, setActiveChart] = useState('luckSkill');
  const [leagueFilter, setLeagueFilter] = useState(null); // null = all, 'dynasty', 'redraft'

  // Year filters for each chart section (null = all years)
  const [luckSkillYear, setLuckSkillYear] = useState(null);
  const [winRateYear, setWinRateYear] = useState(null);
  const [tradeYear, setTradeYear] = useState(null);
  const [tradeNetworkYear, setTradeNetworkYear] = useState(null);
  const [waiverYear, setWaiverYear] = useState(null);
  const [heatmapYear, setHeatmapYear] = useState(2025);
  const [closestMarginsYear, setClosestMarginsYear] = useState(null);
  const [weeklyMediansYear, setWeeklyMediansYear] = useState(2025);
  const [highestPointsYear, setHighestPointsYear] = useState(null);
  const [allPlayYear, setAllPlayYear] = useState(2025);
  const [scheduleCompYear, setScheduleCompYear] = useState(2025);

  // Selected owner for trade details
  const [selectedTradeOwner, setSelectedTradeOwner] = useState(null);

  // Selected owner for waiver details
  const [selectedWaiverOwner, setSelectedWaiverOwner] = useState(null);

  // Selected championship year for standings modal
  const [selectedChampionship, setSelectedChampionship] = useState(null);

  // Get available years for each data type
  const matchupYears = useMemo(() => getMatchupYears(leagueFilter), [leagueFilter]);
  const tradeYears = useMemo(() => getTradeYears(leagueFilter), [leagueFilter]);
  const waiverYears = useMemo(() => getWaiverYears(leagueFilter), [leagueFilter]);

  // Data with year filters
  const allStats = useMemo(() => getAllOwnerStats(leagueFilter, luckSkillYear), [leagueFilter, luckSkillYear]);
  const winRateStats = useMemo(() => getAllOwnerStats(leagueFilter, winRateYear), [leagueFilter, winRateYear]);
  const performanceStats = useMemo(() => getAllOwnerStats(leagueFilter, null), [leagueFilter]); // Always aggregate across all years
  const unfilteredStats = useMemo(() => getAllOwnerStats(leagueFilter, null), [leagueFilter]); // For championships/quick stats
  const tradeSummary = useMemo(() => getTradeSummary(leagueFilter, tradeYear), [leagueFilter, tradeYear]);
  const waiverSummary = useMemo(() => getWaiverSummary(leagueFilter, waiverYear), [leagueFilter, waiverYear]);
  const tradeNetwork = useMemo(() => getTradeNetwork(leagueFilter, tradeNetworkYear), [leagueFilter, tradeNetworkYear]);
  const heatmapData = useMemo(() => getWeeklyHeatmapData(leagueFilter, heatmapYear), [leagueFilter, heatmapYear]);

  // New analytics data
  const closestMarginsData = useMemo(() => getClosestMargins(leagueFilter, closestMarginsYear, 25), [leagueFilter, closestMarginsYear]);
  const weeklyMediansData = useMemo(() => getWeeklyMedians(leagueFilter, weeklyMediansYear), [leagueFilter, weeklyMediansYear]);
  const highestPointsData = useMemo(() => getHighestMatchupScores(leagueFilter, highestPointsYear, 25), [leagueFilter, highestPointsYear]);
  const allPlayRecordsData = useMemo(() => getAllPlayRecords(leagueFilter, allPlayYear), [leagueFilter, allPlayYear]);
  const scheduleCompData = useMemo(() => getScheduleComparisons(leagueFilter, scheduleCompYear), [leagueFilter, scheduleCompYear]);

  // Get all trades for selected owner in Trade Activity chart
  const selectedOwnerTrades = useMemo(() => {
    if (!selectedTradeOwner) return null;

    const ownerTeam = teams.find(t => t.owner === selectedTradeOwner);
    if (!ownerTeam) return null;

    const network = getTradeNetwork(leagueFilter, tradeYear);
    const allTrades = [];

    network.links.forEach(link => {
      if (link.source === ownerTeam.id || link.target === ownerTeam.id) {
        link.trades.forEach(trade => {
          allTrades.push({
            ...trade,
            otherPartyId: link.source === ownerTeam.id ? link.target : link.source,
            otherPartyOwner: teams.find(t => t.id === (link.source === ownerTeam.id ? link.target : link.source))?.owner,
          });
        });
      }
    });

    return {
      owner: selectedTradeOwner,
      teamId: ownerTeam.id,
      trades: allTrades.sort((a, b) => b.timestamp - a.timestamp),
    };
  }, [selectedTradeOwner, leagueFilter, tradeYear]);

  // Get all waivers for selected owner in Waiver Activity chart
  const selectedOwnerWaivers = useMemo(() => {
    if (!selectedWaiverOwner) return null;

    const ownerTeam = teams.find(t => t.owner === selectedWaiverOwner);
    if (!ownerTeam) return null;

    const waivers = getWaiverTransactions(ownerTeam.id, leagueFilter, waiverYear);

    return {
      owner: selectedWaiverOwner,
      teamId: ownerTeam.id,
      waivers,
    };
  }, [selectedWaiverOwner, leagueFilter, waiverYear]);

  // Trade-specific stats for Quick Stats Grid
  const tradeStats = useMemo(() => {
    const network = activeChart === 'tradeNetwork' ? tradeNetwork : getTradeNetwork(leagueFilter, tradeYear);

    // Most common trading partners (by number of trades)
    const partnerCounts = {};
    network.links.forEach(link => {
      const id1 = link.source;
      const id2 = link.target;
      const owner1 = teams.find(t => t.id === id1)?.owner;
      const owner2 = teams.find(t => t.id === id2)?.owner;

      if (!partnerCounts[id1]) partnerCounts[id1] = { owner: owner1, partners: {} };
      if (!partnerCounts[id2]) partnerCounts[id2] = { owner: owner2, partners: {} };

      partnerCounts[id1].partners[id2] = link.count;
      partnerCounts[id2].partners[id1] = link.count;
    });

    const mostCommonPartner = Object.entries(partnerCounts).map(([id, data]) => {
      const maxPartner = Object.entries(data.partners).reduce((max, [partnerId, count]) =>
        count > (max?.count || 0) ? { partnerId, count } : max
      , null);

      return {
        owner: data.owner,
        partner: maxPartner ? teams.find(t => t.id === maxPartner.partnerId)?.owner : null,
        count: maxPartner?.count || 0,
      };
    }).sort((a, b) => b.count - a.count)[0];

    // Least common trading partners (owners who rarely trade)
    const leastCommonPartner = Object.entries(partnerCounts)
      .map(([id, data]) => ({
        owner: data.owner,
        totalPartners: Object.keys(data.partners).length,
        totalTrades: Object.values(data.partners).reduce((sum, count) => sum + count, 0),
      }))
      .sort((a, b) => a.totalPartners - b.totalPartners || a.totalTrades - b.totalTrades)[0];

    // Draft capital stats
    const draftCapitalReceived = {};
    const draftCapitalTraded = {};

    network.links.forEach(link => {
      link.trades.forEach(trade => {
        if (trade.draftPicks) {
          trade.draftPicks.forEach(pick => {
            const receiverId = pick.toTeamId;
            const giverId = trade.parties.find(p => p !== receiverId);

            if (!draftCapitalReceived[receiverId]) draftCapitalReceived[receiverId] = 0;
            if (!draftCapitalTraded[giverId]) draftCapitalTraded[giverId] = 0;

            draftCapitalReceived[receiverId]++;
            draftCapitalTraded[giverId]++;
          });
        }
      });
    });

    const mostPicksReceived = Object.entries(draftCapitalReceived)
      .map(([id, count]) => ({ owner: teams.find(t => t.id === id)?.owner, count }))
      .sort((a, b) => b.count - a.count)[0];

    const mostPicksTraded = Object.entries(draftCapitalTraded)
      .map(([id, count]) => ({ owner: teams.find(t => t.id === id)?.owner, count }))
      .sort((a, b) => b.count - a.count)[0];

    return {
      mostCommonPartner,
      leastCommonPartner,
      mostPicksReceived,
      mostPicksTraded,
    };
  }, [activeChart, tradeNetwork, leagueFilter, tradeYear]);

  // Get available years for heatmap from matchups data
  const heatmapYears = useMemo(() => {
    const allHeatmapData = getWeeklyHeatmapData(leagueFilter, null);
    const years = [...new Set(allHeatmapData.weeks.map(w => parseInt(w.split('-W')[0])))];
    return years.sort((a, b) => b - a);
  }, [leagueFilter]);

  // Luck vs Skill data (Points For vs Points Against)
  const luckSkillData = useMemo(() => {
    return allStats.map((s, i) => ({
      owner: s.owner,
      teamId: s.teamId,
      avgPtsFor: s.avgWeeklyPoints || 0,
      winPct: (s.winPct * 100).toFixed(1),
      consistency: s.consistency,
      color: CHART_COLORS[i % CHART_COLORS.length],
    }));
  }, [allStats]);

  // Win rate bar chart
  const winRateData = useMemo(() => {
    return [...winRateStats]
      .sort((a, b) => b.winPct - a.winPct)
      .map((s, i) => ({
        owner: s.owner,
        winPct: (s.winPct * 100),
        color: CHART_COLORS[i % CHART_COLORS.length],
      }));
  }, [winRateStats]);

  // Championship distribution (uses unfiltered stats so year filters don't affect it)
  const championshipData = useMemo(() => {
    const data = unfilteredStats
      .filter(s => s.championships > 0)
      .map(s => ({
        name: s.owner,
        value: s.championships,
      }))
      .sort((a, b) => b.value - a.value);
    return data;
  }, [unfilteredStats]);

  // Season-by-season champions
  const championsTimeline = useMemo(() => {
    const data = [];
    const years = [...new Set(leagueHistory.map(s => s.year))].sort();

    for (const year of years) {
      const seasons = leagueHistory.filter(s => {
        // Apply league filter
        if (leagueFilter && s.league !== leagueFilter) return false;
        return s.year === year;
      });
      for (const season of seasons) {
        const champion = season.results.find(r => r.place === 1);
        if (champion) {
          data.push({
            year,
            leagueType: season.league,
            owner: teams.find(t => t.id === champion.teamId)?.owner || champion.teamId,
            teamName: champion.teamName,
          });
        }
      }
    }
    return data;
  }, [leagueFilter]);

  // Trade activity by owner
  const tradeActivityData = useMemo(() => {
    return Object.entries(tradeSummary)
      .filter(([id]) => !id.startsWith('UNMAPPED'))
      .map(([teamId, stats]) => ({
        owner: teams.find(t => t.id === teamId)?.owner || teamId,
        trades: stats.totalTrades,
        playersIn: stats.playersAcquired,
        playersOut: stats.playersTraded,
      }))
      .sort((a, b) => b.trades - a.trades)
      .slice(0, 12);
  }, [tradeSummary]);

  // Waiver activity
  const waiverActivityData = useMemo(() => {
    return Object.entries(waiverSummary)
      .filter(([id]) => !id.startsWith('UNMAPPED'))
      .map(([teamId, count]) => ({
        owner: teams.find(t => t.id === teamId)?.owner || teamId,
        waivers: count,
      }))
      .sort((a, b) => b.waivers - a.waivers)
      .slice(0, 12);
  }, [waiverSummary]);

  // Playoff rate vs average finish scatter
  const performanceData = useMemo(() => {
    return performanceStats.map((s, i) => ({
      owner: s.owner,
      playoffPct: (s.playoffPct * 100),
      avgFinish: s.avgFinish,
      championships: s.championships,
      color: CHART_COLORS[i % CHART_COLORS.length],
    }));
  }, [performanceStats]);

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #001f3f 0%, #FFD700 100%)',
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

  const chartButtons = [
    { id: 'luckSkill', label: 'Luck vs Skill' },
    { id: 'winRate', label: 'Win Rates' },
    { id: 'championships', label: 'Championships' },
    { id: 'timeline', label: 'Champions Timeline' },
    { id: 'closestMargins', label: 'Closest Margins' },
    { id: 'highestPoints', label: 'Highest Scores' },
    { id: 'weeklyMedians', label: 'Weekly Medians' },
    { id: 'allPlay', label: 'All-Play Records' },
    { id: 'scheduleComp', label: 'Schedule Luck' },
    { id: 'trades', label: 'Trade Activity' },
    { id: 'tradeNetwork', label: 'Trade Network' },
    { id: 'waivers', label: 'Waiver Activity' },
    { id: 'heatmap', label: 'Consistency Heatmap' },
    { id: 'performance', label: 'Performance Matrix' },
  ];

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <Link to="/" style={{ color: COLORS.secondary, textDecoration: 'none', fontSize: 14 }}>
            ← Back to Leaderboard
          </Link>
          <h1 style={{ margin: '0.5rem 0', fontSize: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
            Analytics Dashboard
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            Interactive charts and league-wide statistics
          </p>
        </div>

        {/* League Filter */}
        <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
          <span style={{ fontSize: 14, color: COLORS.textMuted }}>League:</span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {[
              { value: null, label: 'All' },
              { value: 'dynasty', label: 'Dynasty' },
              { value: 'redraft', label: 'Redraft' },
            ].map(opt => (
              <button
                key={opt.label}
                onClick={() => setLeagueFilter(opt.value)}
                style={{
                  padding: '0.4rem 1rem',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  background: leagueFilter === opt.value ? COLORS.primary : 'rgba(255,255,255,0.1)',
                  color: leagueFilter === opt.value ? '#001f3f' : COLORS.text,
                  fontWeight: leagueFilter === opt.value ? 600 : 400,
                  fontSize: 14,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Selector */}
        <div style={{ ...cardStyle, display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {chartButtons.map(btn => (
            <button
              key={btn.id}
              onClick={() => setActiveChart(btn.id)}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: activeChart === btn.id ? COLORS.primary : 'rgba(255,255,255,0.1)',
                color: activeChart === btn.id ? '#001f3f' : COLORS.text,
                fontWeight: activeChart === btn.id ? 600 : 400,
                fontSize: 14,
              }}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Charts */}
        {activeChart === 'luckSkill' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Luck vs Skill Analysis</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              Higher average points + higher win % = skilled. High win % with low points = lucky.
            </p>
            <YearFilter years={matchupYears} selectedYear={luckSkillYear} onChange={setLuckSkillYear} />
            <ResponsiveContainer width="100%" height={400}>
              <ScatterChart margin={{ top: 20, right: 20, bottom: 60, left: 20 }}>
                <XAxis
                  type="number"
                  dataKey="avgPtsFor"
                  name="Avg Weekly Points"
                  stroke={COLORS.textMuted}
                  domain={['auto', 'auto']}
                  label={{ value: 'Average Weekly Points', position: 'bottom', fill: COLORS.textMuted, offset: 0 }}
                />
                <YAxis
                  type="number"
                  dataKey="winPct"
                  name="Win %"
                  stroke={COLORS.textMuted}
                  domain={[30, 70]}
                  label={{ value: 'Win %', angle: -90, position: 'insideLeft', fill: COLORS.textMuted }}
                />
                <ZAxis type="number" dataKey="consistency" range={[100, 400]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const data = payload[0].payload;
                    return (
                      <div style={{ background: '#001f3f', border: 'none', borderRadius: 8, padding: '0.75rem', color: '#F5F5F5' }}>
                        <div style={{ fontWeight: 700, marginBottom: '0.5rem', color: COLORS.primary }}>{data.owner}</div>
                        <div>Avg Weekly Points: {data.avgPtsFor.toFixed(1)}</div>
                        <div>Win %: {data.winPct}%</div>
                        <div>Consistency: {data.consistency?.toFixed(1)}</div>
                      </div>
                    );
                  }}
                />
                <Scatter name="Owners" data={luckSkillData}>
                  {luckSkillData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '1rem', justifyContent: 'center' }}>
              {luckSkillData.map((d, i) => (
                <div key={d.teamId} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: d.color }} />
                  <span>{d.owner}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeChart === 'winRate' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Win Rate by Owner</h2>
            <YearFilter years={matchupYears} selectedYear={winRateYear} onChange={setWinRateYear} />
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={winRateData} layout="vertical" margin={{ top: 5, right: 30, left: 80, bottom: 5 }}>
                <XAxis type="number" domain={[0, 100]} stroke={COLORS.textMuted} />
                <YAxis type="category" dataKey="owner" stroke={COLORS.textMuted} width={75} />
                <Tooltip
                  contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8, color: '#F5F5F5' }}
                  itemStyle={{ color: '#F5F5F5' }}
                  labelStyle={{ color: '#F5F5F5' }}
                  formatter={(value) => [value.toFixed(1) + '%', 'Win Rate']}
                />
                <Bar dataKey="winPct" radius={[0, 4, 4, 0]}>
                  {winRateData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {activeChart === 'championships' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Championship Distribution</h2>
            {championshipData.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '2rem' }}>
                <ResponsiveContainer width={300} height={300}>
                  <PieChart>
                    <Pie
                      data={championshipData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={120}
                      paddingAngle={2}
                      dataKey="value"
                    >
                      {championshipData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8, color: '#F5F5F5' }}
                      itemStyle={{ color: '#F5F5F5' }}
                      labelStyle={{ color: '#F5F5F5' }}
                      formatter={(value) => [value + ' 💍', 'Championships']}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {championshipData.map((d, i) => (
                    <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 16, height: 16, borderRadius: 4, background: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span style={{ minWidth: 80 }}>{d.name}</span>
                      <span style={{ fontWeight: 700 }}>{'💍'.repeat(d.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p style={{ color: COLORS.textMuted, textAlign: 'center' }}>No championship data available</p>
            )}
          </div>
        )}

        {activeChart === 'timeline' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 1rem', fontSize: 20 }}>Champions Timeline</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              Click on a card to view that year's standings
            </p>
            <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'flex', gap: '0.5rem', minWidth: 'max-content', padding: '1rem 0' }}>
                {championsTimeline.map((c, i) => (
                  <div
                    key={i}
                    onClick={() => setSelectedChampionship(c)}
                    style={{
                      background: 'rgba(255,215,0,0.2)',
                      border: '2px solid ' + COLORS.primary,
                      borderRadius: 8,
                      padding: '1rem',
                      minWidth: 140,
                      textAlign: 'center',
                      cursor: 'pointer',
                      transition: 'transform 0.2s, box-shadow 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'scale(1.05)';
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(255,215,0,0.3)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'scale(1)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div style={{ fontSize: 24, fontWeight: 700 }}>{c.year}</div>
                    <div style={{ fontSize: 10, color: COLORS.textMuted, textTransform: 'uppercase' }}>
                      {c.leagueType}
                    </div>
                    <div style={{ fontSize: 18, marginTop: '0.5rem' }}>👑</div>
                    <div style={{ fontWeight: 600 }}>{c.owner}</div>
                    <div style={{ fontSize: 12, color: COLORS.textMuted }}>{c.teamName}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Standings Modal */}
            {selectedChampionship && (() => {
              const season = leagueHistory.find(s =>
                s.year === selectedChampionship.year &&
                s.league === selectedChampionship.leagueType
              );
              const standings = season?.results || [];

              return (
                <div
                  style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0,0,0,0.8)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                    padding: '2rem',
                  }}
                  onClick={() => setSelectedChampionship(null)}
                >
                  <div
                    style={{
                      background: 'linear-gradient(135deg, #001f3f 0%, #003d7a 100%)',
                      borderRadius: 12,
                      padding: '2rem',
                      maxWidth: 800,
                      width: '100%',
                      maxHeight: '80vh',
                      overflowY: 'auto',
                      position: 'relative',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                      <h2 style={{ margin: 0, fontSize: 24 }}>
                        {selectedChampionship.year} {selectedChampionship.leagueType.charAt(0).toUpperCase() + selectedChampionship.leagueType.slice(1)} Standings
                      </h2>
                      <button
                        onClick={() => setSelectedChampionship(null)}
                        style={{
                          background: 'rgba(255,255,255,0.1)',
                          border: 'none',
                          borderRadius: 6,
                          padding: '0.5rem 1rem',
                          color: COLORS.text,
                          cursor: 'pointer',
                          fontSize: 14,
                          fontWeight: 600,
                        }}
                      >
                        Close
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {standings.map((result, idx) => {
                        const isPodium = result.place <= 3;
                        const isChampion = result.place === 1;

                        let medal = '';
                        if (result.place === 1) medal = '🥇';
                        else if (result.place === 2) medal = '🥈';
                        else if (result.place === 3) medal = '🥉';

                        return (
                          <div
                            key={idx}
                            style={{
                              background: isChampion
                                ? 'rgba(255,215,0,0.2)'
                                : isPodium
                                  ? 'rgba(255,215,0,0.1)'
                                  : 'rgba(255,255,255,0.05)',
                              border: isChampion ? `2px solid ${COLORS.primary}` : '2px solid transparent',
                              borderRadius: 8,
                              padding: '1rem',
                              display: 'grid',
                              gridTemplateColumns: '50px 1fr 100px 100px 100px 80px',
                              gap: '1rem',
                              alignItems: 'center',
                            }}
                          >
                            <div style={{ fontSize: 20, fontWeight: 700, textAlign: 'center' }}>
                              {medal || `#${result.place}`}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 16 }}>
                                {teams.find(t => t.id === result.teamId)?.owner || result.teamId}
                              </div>
                              <div style={{ fontSize: 12, color: COLORS.textMuted }}>
                                {result.teamName}
                              </div>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: 12, color: COLORS.textMuted }}>Record</div>
                              <div style={{ fontWeight: 600 }}>{result.wins}-{result.losses}</div>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: 12, color: COLORS.textMuted }}>Points</div>
                              <div style={{ fontWeight: 600 }}>{result.points?.toFixed(2) || '-'}</div>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: 12, color: COLORS.textMuted }}>Max PF</div>
                              <div style={{ fontWeight: 600 }}>{result.maxPointsFor?.toFixed(2) || '-'}</div>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: 12, color: COLORS.textMuted }}>Seed</div>
                              <div style={{ fontWeight: 600 }}>#{result.regularSeasonRank}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Finals MVP if available */}
                    {standings[0]?.finalsMVP && (
                      <div style={{
                        marginTop: '1.5rem',
                        padding: '1rem',
                        background: 'rgba(255,215,0,0.1)',
                        borderRadius: 8,
                        borderLeft: `4px solid ${COLORS.primary}`,
                      }}>
                        <div style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>Finals MVP</div>
                        <div style={{ fontWeight: 600 }}>{standings[0].finalsMVP}</div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {activeChart === 'closestMargins' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Closest Margin of Victory</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              The nail-biters - matchups decided by the smallest margins.
            </p>
            <YearFilter years={matchupYears} selectedYear={closestMarginsYear} onChange={setClosestMarginsYear} />
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ borderBottom: `2px solid ${COLORS.primary}` }}>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.textMuted }}>Week</th>
                    <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Winner</th>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>Score</th>
                    <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Loser</th>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.primary }}>Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {closestMarginsData.map((m, i) => (
                    <tr key={i} style={{
                      borderBottom: '1px solid rgba(255,255,255,0.1)',
                      background: i === 0 ? 'rgba(255,215,0,0.1)' : 'transparent'
                    }}>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.textMuted }}>
                        {m.year} W{m.week}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 500, color: COLORS.success }}>
                        {m.winnerName}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>
                        {m.winnerPoints.toFixed(2)} - {m.loserPoints.toFixed(2)}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', color: COLORS.danger }}>
                        {m.loserName}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 700, color: COLORS.primary }}>
                        {m.margin.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeChart === 'highestPoints' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Highest Points in Matchups</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              The biggest scoring performances in league history.
            </p>
            <YearFilter years={matchupYears} selectedYear={highestPointsYear} onChange={setHighestPointsYear} />
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ borderBottom: `2px solid ${COLORS.primary}` }}>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.textMuted }}>Week</th>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.primary }}>Points</th>
                    <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Team</th>
                    <th style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>Score</th>
                    <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Opponent</th>
                  </tr>
                </thead>
                <tbody>
                  {highestPointsData.map((s, i) => (
                    <tr key={i} style={{
                      borderBottom: '1px solid rgba(255,255,255,0.1)',
                      background: i < 3 ? 'rgba(255,215,0,0.1)' : 'transparent'
                    }}>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', color: COLORS.textMuted }}>
                        {s.year} W{s.week}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 700, color: COLORS.primary }}>
                        {s.points.toFixed(2)}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 500 }}>
                        {s.teamName}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem' }}>
                        {s.points.toFixed(2)} - {s.opponentPoints.toFixed(2)}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', color: s.won ? COLORS.danger : COLORS.success }}>
                        {s.opponentName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeChart === 'weeklyMedians' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Weekly Medians</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              League-wide median scoring by week. Shows scoring environment trends.
            </p>
            <YearFilter years={matchupYears} selectedYear={weeklyMediansYear} onChange={setWeeklyMediansYear} />
            <ResponsiveContainer width="100%" height={400}>
              <AreaChart data={weeklyMediansData} margin={{ top: 20, right: 30, bottom: 60, left: 20 }}>
                <defs>
                  <linearGradient id="medianGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00BFFF" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#00BFFF" stopOpacity={0.1}/>
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="weekLabel"
                  stroke={COLORS.textMuted}
                  angle={-45}
                  textAnchor="end"
                  height={60}
                  interval={0}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  stroke={COLORS.textMuted}
                  domain={['auto', 'auto']}
                  label={{ value: 'Points', angle: -90, position: 'insideLeft', fill: COLORS.textMuted }}
                />
                <Tooltip
                  contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8, color: '#F5F5F5' }}
                  formatter={(value, name) => [value.toFixed(2), name === 'median' ? 'Median' : name]}
                  labelFormatter={(label) => label}
                />
                <Area
                  type="monotone"
                  dataKey="median"
                  stroke="#00BFFF"
                  strokeWidth={3}
                  fill="url(#medianGradient)"
                  dot={{ fill: '#00BFFF', r: 4 }}
                  activeDot={{ r: 6, fill: COLORS.primary }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {activeChart === 'allPlay' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>All League Play Records</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              Each team's record if they played everyone every week. Shows true team strength vs schedule luck.
            </p>
            <YearFilter years={matchupYears} selectedYear={allPlayYear} onChange={setAllPlayYear} />
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `2px solid ${COLORS.primary}` }}>
                    <th style={{ textAlign: 'left', padding: '0.5rem', minWidth: 80, position: 'sticky', left: 0, background: 'rgba(0,31,63,0.95)' }}>Team</th>
                    {allPlayRecordsData.length > 0 && Object.keys(allPlayRecordsData[0].byWeek).sort((a, b) => {
                      const [yA, wA] = a.split('-W');
                      const [yB, wB] = b.split('-W');
                      return yA - yB || wA - wB;
                    }).map(weekKey => (
                      <th key={weekKey} style={{ textAlign: 'center', padding: '0.5rem', minWidth: 50 }}>
                        W{weekKey.split('-W')[1]}
                      </th>
                    ))}
                    <th style={{ textAlign: 'center', padding: '0.5rem', minWidth: 70, background: 'rgba(255,215,0,0.1)' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {allPlayRecordsData.map((team, i) => {
                    const weekKeys = Object.keys(team.byWeek).sort((a, b) => {
                      const [yA, wA] = a.split('-W');
                      const [yB, wB] = b.split('-W');
                      return yA - yB || wA - wB;
                    });
                    const totalWins = team.total.wins;
                    const totalLosses = team.total.losses;
                    const winPct = totalWins / (totalWins + totalLosses);

                    return (
                      <tr key={team.teamId} style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                        <td style={{
                          padding: '0.5rem',
                          fontWeight: 500,
                          position: 'sticky',
                          left: 0,
                          background: 'rgba(0,31,63,0.95)',
                          borderRight: '1px solid rgba(255,255,255,0.1)'
                        }}>
                          {team.teamName}
                        </td>
                        {weekKeys.map(weekKey => {
                          const week = team.byWeek[weekKey];
                          const isGood = week.wins > week.losses;
                          const isBad = week.losses > week.wins;
                          return (
                            <td key={weekKey} style={{
                              textAlign: 'center',
                              padding: '0.5rem',
                              background: isGood ? 'rgba(40,167,69,0.3)' : isBad ? 'rgba(220,53,69,0.3)' : 'transparent',
                              color: isGood ? COLORS.success : isBad ? COLORS.danger : COLORS.text,
                              fontWeight: 500,
                            }}>
                              {week.wins}-{week.losses}
                            </td>
                          );
                        })}
                        <td style={{
                          textAlign: 'center',
                          padding: '0.5rem',
                          fontWeight: 700,
                          background: 'rgba(255,215,0,0.1)',
                          color: winPct > 0.5 ? COLORS.success : winPct < 0.5 ? COLORS.danger : COLORS.text,
                        }}>
                          {totalWins}-{totalLosses}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeChart === 'scheduleComp' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Schedule Comparisons</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              What each team's record would be with another team's schedule. Diagonal shows actual record.
            </p>
            <YearFilter years={matchupYears} selectedYear={scheduleCompYear} onChange={setScheduleCompYear} />
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `2px solid ${COLORS.primary}` }}>
                    <th style={{ textAlign: 'left', padding: '0.5rem', minWidth: 80, position: 'sticky', left: 0, background: 'rgba(0,31,63,0.95)' }}>
                      Team ↓ / Schedule →
                    </th>
                    {scheduleCompData.map(team => (
                      <th key={team.teamId} style={{ textAlign: 'center', padding: '0.5rem', minWidth: 70 }}>
                        {team.teamName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scheduleCompData.map((team, i) => (
                    <tr key={team.teamId} style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                      <td style={{
                        padding: '0.5rem',
                        fontWeight: 500,
                        position: 'sticky',
                        left: 0,
                        background: 'rgba(0,31,63,0.95)',
                        borderRight: '1px solid rgba(255,255,255,0.1)'
                      }}>
                        {team.teamName}
                      </td>
                      {scheduleCompData.map(scheduleOwner => {
                        const record = team.records[scheduleOwner.teamId];
                        const isOwnSchedule = team.teamId === scheduleOwner.teamId;
                        const wins = record?.wins || 0;
                        const losses = record?.losses || 0;
                        const winPct = (wins + losses) > 0 ? wins / (wins + losses) : 0.5;
                        const isGood = winPct > 0.55;
                        const isBad = winPct < 0.45;

                        return (
                          <td key={scheduleOwner.teamId} style={{
                            textAlign: 'center',
                            padding: '0.5rem',
                            background: isOwnSchedule
                              ? 'rgba(255,215,0,0.2)'
                              : isGood
                                ? 'rgba(40,167,69,0.3)'
                                : isBad
                                  ? 'rgba(220,53,69,0.3)'
                                  : 'transparent',
                            color: isOwnSchedule ? COLORS.primary : isGood ? COLORS.success : isBad ? COLORS.danger : COLORS.text,
                            fontWeight: isOwnSchedule ? 700 : 500,
                            border: isOwnSchedule ? `2px solid ${COLORS.primary}` : 'none',
                          }}>
                            {wins}-{losses}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeChart === 'trades' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Trade Activity by Owner</h2>
            <YearFilter years={tradeYears} selectedYear={tradeYear} onChange={setTradeYear} />
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={tradeActivityData} layout="vertical" margin={{ top: 5, right: 30, left: 80, bottom: 5 }}>
                <XAxis type="number" stroke={COLORS.textMuted} />
                <YAxis type="category" dataKey="owner" stroke={COLORS.textMuted} width={75} />
                <Tooltip
                  contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8, color: '#F5F5F5' }}
                  itemStyle={{ color: '#F5F5F5' }}
                  labelStyle={{ color: '#F5F5F5' }}
                />
                <Legend />
                <Bar
                  dataKey="trades"
                  name="Total Trades"
                  fill={COLORS.primary}
                  radius={[0, 4, 4, 0]}
                  onClick={(data) => setSelectedTradeOwner(data.owner === selectedTradeOwner ? null : data.owner)}
                  cursor="pointer"
                />
              </BarChart>
            </ResponsiveContainer>
            <p style={{ color: COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: '1rem' }}>
              Based on Sleeper data (Dynasty 2022+, Redraft 2023+)
            </p>

            {/* Selected Owner Trade Details */}
            {selectedOwnerTrades && (
              <div style={{
                marginTop: '1.5rem',
                background: 'rgba(0,0,0,0.3)',
                borderRadius: 8,
                padding: '1rem',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    All Trades by {selectedOwnerTrades.owner}
                    <span style={{ fontWeight: 400, marginLeft: '0.5rem', color: COLORS.textMuted }}>
                      ({selectedOwnerTrades.trades.length} trades)
                    </span>
                  </h3>
                  <button
                    onClick={() => setSelectedTradeOwner(null)}
                    style={{
                      background: 'rgba(255,255,255,0.1)',
                      border: 'none',
                      borderRadius: 4,
                      padding: '0.25rem 0.75rem',
                      color: COLORS.text,
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                  >
                    Close
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: 400, overflowY: 'auto' }}>
                  {selectedOwnerTrades.trades.map((trade, idx) => {
                    const date = new Date(trade.timestamp).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    });

                    // Get player name helper
                    const getPlayerName = (playerId) => {
                      const player = playerNames.players[playerId];
                      return player ? player.name : `Player #${playerId}`;
                    };

                    // Determine what this owner received and gave away
                    const ownerReceived = trade.adds?.[selectedOwnerTrades.teamId] || [];
                    const otherPartyReceived = trade.adds?.[trade.otherPartyId] || [];
                    const ownerPicksReceived = trade.draftPicks?.filter(p => p.toTeamId === selectedOwnerTrades.teamId) || [];
                    const otherPartyPicksReceived = trade.draftPicks?.filter(p => p.toTeamId === trade.otherPartyId) || [];

                    return (
                      <div
                        key={trade.transactionId || idx}
                        style={{
                          background: 'rgba(255,255,255,0.05)',
                          borderRadius: 6,
                          padding: '0.75rem',
                          borderLeft: `3px solid ${trade.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                          <span style={{ fontSize: 12, color: COLORS.textMuted }}>
                            {date} • {trade.leagueType} • {trade.year} • vs {trade.otherPartyOwner}
                          </span>
                          <span style={{
                            fontSize: 10,
                            padding: '2px 6px',
                            borderRadius: 4,
                            background: trade.leagueType === 'dynasty' ? 'rgba(255,215,0,0.2)' : 'rgba(165,195,255,0.2)',
                            color: trade.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary,
                          }}>
                            {trade.leagueType}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.5rem', alignItems: 'start' }}>
                          {/* Owner receives */}
                          <div>
                            <div style={{ fontSize: 11, color: COLORS.primary, marginBottom: 4 }}>{selectedOwnerTrades.owner} receives:</div>
                            <div style={{ fontSize: 12 }}>
                              {ownerReceived.map(playerId => (
                                <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                              ))}
                              {ownerPicksReceived.map((pick, i) => (
                                <div key={i} style={{ marginBottom: 2, color: COLORS.textMuted }}>
                                  {pick.season} Round {pick.round} pick
                                </div>
                              ))}
                              {ownerReceived.length === 0 && ownerPicksReceived.length === 0 && (
                                <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</span>
                              )}
                            </div>
                          </div>

                          {/* Arrow */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                            color: COLORS.textMuted,
                            padding: '0 0.5rem',
                          }}>
                            ↔
                          </div>

                          {/* Other party receives */}
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 11, color: COLORS.secondary, marginBottom: 4 }}>{trade.otherPartyOwner} receives:</div>
                            <div style={{ fontSize: 12 }}>
                              {otherPartyReceived.map(playerId => (
                                <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                              ))}
                              {otherPartyPicksReceived.map((pick, i) => (
                                <div key={i} style={{ marginBottom: 2, color: COLORS.textMuted }}>
                                  {pick.season} Round {pick.round} pick
                                </div>
                              ))}
                              {otherPartyReceived.length === 0 && otherPartyPicksReceived.length === 0 && (
                                <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeChart === 'tradeNetwork' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Trade Network</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              Who trades with whom? Node size = total trades, line thickness = trades between pair.
            </p>
            <YearFilter years={tradeYears} selectedYear={tradeNetworkYear} onChange={setTradeNetworkYear} />
            <TradeNetworkDiagram network={tradeNetwork} colors={CHART_COLORS} />
          </div>
        )}

        {activeChart === 'waivers' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Waiver Wire Activity</h2>
            <YearFilter years={waiverYears} selectedYear={waiverYear} onChange={setWaiverYear} />
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={waiverActivityData} layout="vertical" margin={{ top: 5, right: 30, left: 80, bottom: 5 }}>
                <XAxis type="number" stroke={COLORS.textMuted} />
                <YAxis type="category" dataKey="owner" stroke={COLORS.textMuted} width={75} />
                <Tooltip
                  contentStyle={{ background: '#001f3f', border: 'none', borderRadius: 8, color: '#F5F5F5' }}
                  itemStyle={{ color: '#F5F5F5' }}
                  labelStyle={{ color: '#F5F5F5' }}
                  formatter={(value) => [value, 'Waiver Moves']}
                />
                <Bar
                  dataKey="waivers"
                  name="Waiver Moves"
                  fill={COLORS.secondary}
                  radius={[0, 4, 4, 0]}
                  onClick={(data) => setSelectedWaiverOwner(data.owner === selectedWaiverOwner ? null : data.owner)}
                  cursor="pointer"
                >
                  {waiverActivityData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p style={{ color: COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: '1rem' }}>
              Based on Sleeper data (Dynasty 2022+, Redraft 2023+)
            </p>

            {/* Selected Owner Waiver Details */}
            {selectedOwnerWaivers && (
              <div style={{
                marginTop: '1.5rem',
                background: 'rgba(0,0,0,0.3)',
                borderRadius: 8,
                padding: '1rem',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    All Waiver Moves by {selectedOwnerWaivers.owner}
                    <span style={{ fontWeight: 400, marginLeft: '0.5rem', color: COLORS.textMuted }}>
                      ({selectedOwnerWaivers.waivers.length} moves)
                    </span>
                  </h3>
                  <button
                    onClick={() => setSelectedWaiverOwner(null)}
                    style={{
                      background: 'rgba(255,255,255,0.1)',
                      border: 'none',
                      borderRadius: 4,
                      padding: '0.25rem 0.75rem',
                      color: COLORS.text,
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                  >
                    Close
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: 400, overflowY: 'auto' }}>
                  {selectedOwnerWaivers.waivers.map((waiver, idx) => {
                    const date = new Date(waiver.timestamp).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    });

                    // Get player name helper
                    const getPlayerName = (playerId) => {
                      const player = playerNames.players[playerId];
                      return player ? player.name : `Player #${playerId}`;
                    };

                    const addedPlayers = waiver.added || [];
                    const droppedPlayers = waiver.dropped || [];

                    return (
                      <div
                        key={waiver.transactionId || idx}
                        style={{
                          background: 'rgba(255,255,255,0.05)',
                          borderRadius: 6,
                          padding: '0.75rem',
                          borderLeft: `3px solid ${waiver.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                          <span style={{ fontSize: 12, color: COLORS.textMuted }}>
                            {date} • {waiver.leagueType} • {waiver.year} • Week {waiver.week}
                          </span>
                          <span style={{
                            fontSize: 10,
                            padding: '2px 6px',
                            borderRadius: 4,
                            background: waiver.leagueType === 'dynasty' ? 'rgba(255,215,0,0.2)' : 'rgba(165,195,255,0.2)',
                            color: waiver.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary,
                          }}>
                            {waiver.type === 'waiver' ? 'Waiver' : 'Free Agent'}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.5rem', alignItems: 'start' }}>
                          {/* Added players */}
                          <div>
                            <div style={{ fontSize: 11, color: COLORS.success, marginBottom: 4 }}>Added:</div>
                            <div style={{ fontSize: 12 }}>
                              {addedPlayers.map(playerId => (
                                <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                              ))}
                              {addedPlayers.length === 0 && (
                                <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>None</span>
                              )}
                            </div>
                          </div>

                          {/* Arrow */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                            color: COLORS.textMuted,
                            padding: '0 0.5rem',
                          }}>
                            ↔
                          </div>

                          {/* Dropped players */}
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 11, color: COLORS.danger, marginBottom: 4 }}>Dropped:</div>
                            <div style={{ fontSize: 12 }}>
                              {droppedPlayers.map(playerId => (
                                <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                              ))}
                              {droppedPlayers.length === 0 && (
                                <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>None</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeChart === 'heatmap' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Weekly Consistency Heatmap</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              Green = above league average, Red = below average. Hover for details.
            </p>
            <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {heatmapYears.map(year => (
                <button
                  key={year}
                  onClick={() => setHeatmapYear(year)}
                  style={{
                    padding: '0.25rem 0.75rem',
                    borderRadius: 4,
                    border: 'none',
                    cursor: 'pointer',
                    background: heatmapYear === year ? COLORS.primary : 'rgba(255,255,255,0.1)',
                    color: heatmapYear === year ? '#001f3f' : COLORS.text,
                    fontSize: 12,
                  }}
                >
                  {year}
                </button>
              ))}
            </div>
            <ConsistencyHeatmap data={heatmapData} />
          </div>
        )}

        {activeChart === 'performance' && (
          <div style={cardStyle}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: 20 }}>Performance Matrix</h2>
            <p style={{ color: COLORS.textMuted, margin: '0 0 1rem', fontSize: 14 }}>
              Playoff Rate vs Average Finish (lower is better). Bubble size = championships.
            </p>
            <ResponsiveContainer width="100%" height={400}>
              <ScatterChart margin={{ top: 20, right: 20, bottom: 60, left: 20 }}>
                <XAxis
                  type="number"
                  dataKey="playoffPct"
                  name="Playoff Rate"
                  stroke={COLORS.textMuted}
                  domain={[0, 100]}
                  label={{ value: 'Playoff Rate (%)', position: 'bottom', fill: COLORS.textMuted, offset: 0 }}
                />
                <YAxis
                  type="number"
                  dataKey="avgFinish"
                  name="Avg Finish"
                  stroke={COLORS.textMuted}
                  domain={[1, 12]}
                  reversed
                  label={{ value: 'Avg Finish', angle: -90, position: 'insideLeft', fill: COLORS.textMuted }}
                />
                <ZAxis type="number" dataKey="championships" range={[100, 600]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const data = payload[0].payload;
                    return (
                      <div style={{ background: '#001f3f', border: 'none', borderRadius: 8, padding: '0.75rem', color: '#F5F5F5' }}>
                        <div style={{ fontWeight: 700, marginBottom: '0.5rem', color: COLORS.primary }}>{data.owner}</div>
                        <div>Playoff Rate: {data.playoffPct.toFixed(0)}%</div>
                        <div>Avg Finish: {data.avgFinish.toFixed(1)}</div>
                        <div>Championships: {data.championships}</div>
                      </div>
                    );
                  }}
                />
                <Scatter name="Owners" data={performanceData}>
                  {performanceData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '1rem', justifyContent: 'center' }}>
              {performanceData.map((d, i) => (
                <div key={d.owner} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: d.color }} />
                  <span>{d.owner}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '1rem', marginTop: '1rem' }}>
          {(activeChart === 'trades' || activeChart === 'tradeNetwork') ? (
            <>
              <QuickStatCard
                label="Most Common Partners"
                value={tradeStats.mostCommonPartner?.owner || '-'}
                subtext={tradeStats.mostCommonPartner?.partner
                  ? `${tradeStats.mostCommonPartner.count} w/ ${tradeStats.mostCommonPartner.partner}`
                  : 'No trades'}
              />
              <QuickStatCard
                label="Least Active Trader"
                value={tradeStats.leastCommonPartner?.owner || '-'}
                subtext={`${tradeStats.leastCommonPartner?.totalPartners || 0} partners, ${tradeStats.leastCommonPartner?.totalTrades || 0} trades`}
              />
              <QuickStatCard
                label="Most Picks Acquired"
                value={tradeStats.mostPicksReceived?.owner || '-'}
                subtext={`${tradeStats.mostPicksReceived?.count || 0} picks`}
              />
              <QuickStatCard
                label="Most Picks Traded Away"
                value={tradeStats.mostPicksTraded?.owner || '-'}
                subtext={`${tradeStats.mostPicksTraded?.count || 0} picks`}
              />
            </>
          ) : (
            <>
              <QuickStatCard
                label="Most Championships"
                value={getLeaderboard('championships', 1, leagueFilter)[0]?.owner || '-'}
                subtext={`${getLeaderboard('championships', 1, leagueFilter)[0]?.value || 0} titles`}
              />
              <QuickStatCard
                label="Highest Win Rate"
                value={getLeaderboard('winPct', 1, leagueFilter)[0]?.owner || '-'}
                subtext={`${((getLeaderboard('winPct', 1, leagueFilter)[0]?.value || 0) * 100).toFixed(1)}%`}
              />
              <QuickStatCard
                label="Best Avg Finish"
                value={getLeaderboard('avgFinish', 1, leagueFilter)[0]?.owner || '-'}
                subtext={`${getLeaderboard('avgFinish', 1, leagueFilter)[0]?.value?.toFixed(1) || '-'} place`}
              />
              <QuickStatCard
                label="Most Consistent"
                value={getLeaderboard('consistency', 1, leagueFilter)[0]?.owner || '-'}
                subtext={`${getLeaderboard('consistency', 1, leagueFilter)[0]?.value?.toFixed(1) || '-'} score`}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function QuickStatCard({ label, value, subtext }) {
  return (
    <div style={{
      background: COLORS.bg,
      borderRadius: 12,
      padding: '1rem',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.primary }}>{value}</div>
      <div style={{ fontSize: 14, color: COLORS.text }}>{subtext}</div>
    </div>
  );
}

// Year filter component for charts
function YearFilter({ years, selectedYear, onChange }) {
  return (
    <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
      <button
        onClick={() => onChange(null)}
        style={{
          padding: '0.25rem 0.75rem',
          borderRadius: 4,
          border: 'none',
          cursor: 'pointer',
          background: selectedYear === null ? COLORS.primary : 'rgba(255,255,255,0.1)',
          color: selectedYear === null ? '#001f3f' : COLORS.text,
          fontSize: 12,
        }}
      >
        All
      </button>
      {years.map(year => (
        <button
          key={year}
          onClick={() => onChange(year)}
          style={{
            padding: '0.25rem 0.75rem',
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
            background: selectedYear === year ? COLORS.primary : 'rgba(255,255,255,0.1)',
            color: selectedYear === year ? '#001f3f' : COLORS.text,
            fontSize: 12,
          }}
        >
          {year}
        </button>
      ))}
    </div>
  );
}

// Trade Network Diagram - Force-directed style visualization using SVG
function TradeNetworkDiagram({ network, colors }) {
  const [hoveredNode, setHoveredNode] = useState(null);
  const [hoveredLink, setHoveredLink] = useState(null);
  const [selectedLink, setSelectedLink] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);

  const width = 700;
  const height = 500;
  const centerX = width / 2;
  const centerY = height / 2;

  // Arrange nodes in a circle
  const nodePositions = useMemo(() => {
    const positions = {};
    const n = network.nodes.length;
    const radius = Math.min(width, height) * 0.35;

    network.nodes.forEach((node, i) => {
      const angle = (2 * Math.PI * i) / n - Math.PI / 2;
      positions[node.id] = {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
      };
    });

    return positions;
  }, [network.nodes, centerX, centerY, width, height]);

  // Find max trade count for scaling
  const maxTradeCount = Math.max(...network.nodes.map(n => n.tradeCount), 1);
  const maxLinkCount = Math.max(...network.links.map(l => l.count), 1);

  // Get player name helper
  const getPlayerName = (playerId) => {
    const player = playerNames.players[playerId];
    return player ? player.name : `Player #${playerId}`;
  };

  // Handle link click - toggle selection
  const handleLinkClick = (linkIndex) => {
    if (selectedLink === linkIndex) {
      setSelectedLink(null); // Deselect if clicking the same link
    } else {
      setSelectedLink(linkIndex); // Select new link
      setSelectedNode(null); // Clear node selection when selecting a link
    }
  };

  // Handle node click - toggle selection
  const handleNodeClick = (nodeId) => {
    if (selectedNode === nodeId) {
      setSelectedNode(null); // Deselect if clicking the same node
    } else {
      setSelectedNode(nodeId); // Select new node
      setSelectedLink(null); // Clear link selection when selecting a node
    }
  };

  // Get selected link data
  const selectedLinkData = selectedLink !== null ? network.links[selectedLink] : null;

  // Get selected node data - all trades involving this owner
  const selectedNodeData = useMemo(() => {
    if (selectedNode === null) return null;

    const allTrades = [];
    network.links.forEach(link => {
      if (link.source === selectedNode || link.target === selectedNode) {
        link.trades.forEach(trade => {
          allTrades.push({
            ...trade,
            otherPartyId: link.source === selectedNode ? link.target : link.source,
            otherPartyOwner: network.nodes.find(n => n.id === (link.source === selectedNode ? link.target : link.source))?.owner,
          });
        });
      }
    });

    return {
      nodeId: selectedNode,
      owner: network.nodes.find(n => n.id === selectedNode)?.owner,
      trades: allTrades.sort((a, b) => b.timestamp - a.timestamp),
    };
  }, [selectedNode, network]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: width }}>
        {/* Links */}
        {network.links.map((link, i) => {
          const source = nodePositions[link.source];
          const target = nodePositions[link.target];
          if (!source || !target) return null;

          const isSelected = selectedLink === i;
          const isHovered = hoveredLink === i ||
            hoveredNode === link.source || hoveredNode === link.target;
          const isHighlighted = isSelected || isHovered;

          return (
            <line
              key={`link-${i}`}
              x1={source.x}
              y1={source.y}
              x2={target.x}
              y2={target.y}
              stroke={isSelected ? '#00FF00' : isHovered ? COLORS.primary : 'rgba(255,255,255,0.3)'}
              strokeWidth={Math.max(1, (link.count / maxLinkCount) * 8)}
              strokeOpacity={isHighlighted ? 1 : 0.5}
              style={{ cursor: 'pointer', transition: 'all 0.2s' }}
              onMouseEnter={() => setHoveredLink(i)}
              onMouseLeave={() => setHoveredLink(null)}
              onClick={() => handleLinkClick(i)}
            />
          );
        })}

        {/* Nodes */}
        {network.nodes.map((node, i) => {
          const pos = nodePositions[node.id];
          if (!pos) return null;

          const radius = 15 + (node.tradeCount / maxTradeCount) * 25;
          const isHovered = hoveredNode === node.id;
          const isSelected = selectedNode === node.id;

          return (
            <g
              key={node.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoveredNode(node.id)}
              onMouseLeave={() => setHoveredNode(null)}
              onClick={() => handleNodeClick(node.id)}
            >
              <circle
                r={radius}
                fill={colors[i % colors.length]}
                stroke={isSelected ? COLORS.primary : isHovered ? '#fff' : 'transparent'}
                strokeWidth={isSelected ? 4 : 3}
                style={{ transition: 'all 0.2s' }}
              />
              <text
                textAnchor="middle"
                dy={radius + 14}
                fill={COLORS.text}
                fontSize={11}
                fontWeight={isHovered || isSelected ? 700 : 400}
              >
                {node.owner}
              </text>
              <text
                textAnchor="middle"
                dy={4}
                fill="#001f3f"
                fontSize={10}
                fontWeight={700}
              >
                {node.tradeCount}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Tooltip for hover (only show when not selected) */}
      {hoveredLink !== null && selectedLink === null && (
        <div style={{
          background: 'rgba(0,31,63,0.95)',
          padding: '0.75rem 1rem',
          borderRadius: 8,
          fontSize: 13,
        }}>
          <strong style={{ color: COLORS.primary }}>
            {network.nodes.find(n => n.id === network.links[hoveredLink].source)?.owner}
          </strong>
          {' ↔ '}
          <strong style={{ color: COLORS.secondary }}>
            {network.nodes.find(n => n.id === network.links[hoveredLink].target)?.owner}
          </strong>
          {': '}
          <span>{network.links[hoveredLink].count} trades</span>
        </div>
      )}

      {/* Selected link info box */}
      {selectedLinkData && (
        <div style={{
          background: 'rgba(0,31,63,0.95)',
          padding: '0.75rem 1rem',
          borderRadius: 8,
          fontSize: 13,
          border: '2px solid #00FF00',
        }}>
          <strong style={{ color: COLORS.primary }}>
            {network.nodes.find(n => n.id === selectedLinkData.source)?.owner}
          </strong>
          {' ↔ '}
          <strong style={{ color: COLORS.secondary }}>
            {network.nodes.find(n => n.id === selectedLinkData.target)?.owner}
          </strong>
          {': '}
          <span>{selectedLinkData.count} trades</span>
        </div>
      )}

      {/* Legend */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center', fontSize: 11 }}>
        {network.nodes.sort((a, b) => b.tradeCount - a.tradeCount).slice(0, 6).map((node, i) => (
          <div key={node.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: colors[network.nodes.indexOf(node) % colors.length] }} />
            <span>{node.owner}: {node.tradeCount}</span>
          </div>
        ))}
      </div>

      {/* Trade Details Section - shown when a link is selected */}
      {selectedLinkData && (
        <div style={{
          width: '100%',
          marginTop: '1rem',
          background: 'rgba(0,0,0,0.3)',
          borderRadius: 8,
          padding: '1rem',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>
              Trade History: {network.nodes.find(n => n.id === selectedLinkData.source)?.owner} ↔ {network.nodes.find(n => n.id === selectedLinkData.target)?.owner}
              <span style={{ fontWeight: 400, marginLeft: '0.5rem', color: COLORS.textMuted }}>
                ({selectedLinkData.count} trades)
              </span>
            </h3>
            <button
              onClick={() => setSelectedLink(null)}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                borderRadius: 4,
                padding: '0.25rem 0.75rem',
                color: COLORS.text,
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              Close
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: 400, overflowY: 'auto' }}>
            {selectedLinkData.trades
              .sort((a, b) => b.timestamp - a.timestamp)
              .map((trade, idx) => {
                const sourceOwner = network.nodes.find(n => n.id === selectedLinkData.source)?.owner;
                const targetOwner = network.nodes.find(n => n.id === selectedLinkData.target)?.owner;
                const date = new Date(trade.timestamp).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric'
                });

                // Determine what each party received
                const sourceReceived = trade.adds?.[selectedLinkData.source] || [];
                const targetReceived = trade.adds?.[selectedLinkData.target] || [];
                const sourcePicksReceived = trade.draftPicks?.filter(p => p.toTeamId === selectedLinkData.source) || [];
                const targetPicksReceived = trade.draftPicks?.filter(p => p.toTeamId === selectedLinkData.target) || [];

                return (
                  <div
                    key={trade.transactionId || idx}
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      borderRadius: 6,
                      padding: '0.75rem',
                      borderLeft: `3px solid ${trade.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: 12, color: COLORS.textMuted }}>
                        {date} • {trade.leagueType} • {trade.year}
                      </span>
                      <span style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: trade.leagueType === 'dynasty' ? 'rgba(255,215,0,0.2)' : 'rgba(165,195,255,0.2)',
                        color: trade.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary,
                      }}>
                        {trade.leagueType}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.5rem', alignItems: 'start' }}>
                      {/* Source owner receives */}
                      <div>
                        <div style={{ fontSize: 11, color: COLORS.primary, marginBottom: 4 }}>{sourceOwner} receives:</div>
                        <div style={{ fontSize: 12 }}>
                          {sourceReceived.map(playerId => (
                            <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                          ))}
                          {sourcePicksReceived.map((pick, i) => (
                            <div key={i} style={{ marginBottom: 2, color: COLORS.textMuted }}>
                              {pick.season} Round {pick.round} pick
                            </div>
                          ))}
                          {sourceReceived.length === 0 && sourcePicksReceived.length === 0 && (
                            <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</span>
                          )}
                        </div>
                      </div>

                      {/* Arrow */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 20,
                        color: COLORS.textMuted,
                        padding: '0 0.5rem',
                      }}>
                        ↔
                      </div>

                      {/* Target owner receives */}
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 11, color: COLORS.secondary, marginBottom: 4 }}>{targetOwner} receives:</div>
                        <div style={{ fontSize: 12 }}>
                          {targetReceived.map(playerId => (
                            <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                          ))}
                          {targetPicksReceived.map((pick, i) => (
                            <div key={i} style={{ marginBottom: 2, color: COLORS.textMuted }}>
                              {pick.season} Round {pick.round} pick
                            </div>
                          ))}
                          {targetReceived.length === 0 && targetPicksReceived.length === 0 && (
                            <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* All Trades by Owner - shown when a node is selected */}
      {selectedNodeData && (
        <div style={{
          width: '100%',
          marginTop: '1rem',
          background: 'rgba(0,0,0,0.3)',
          borderRadius: 8,
          padding: '1rem',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>
              All Trades by {selectedNodeData.owner}
              <span style={{ fontWeight: 400, marginLeft: '0.5rem', color: COLORS.textMuted }}>
                ({selectedNodeData.trades.length} trades)
              </span>
            </h3>
            <button
              onClick={() => setSelectedNode(null)}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                borderRadius: 4,
                padding: '0.25rem 0.75rem',
                color: COLORS.text,
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              Close
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: 400, overflowY: 'auto' }}>
            {selectedNodeData.trades.map((trade, idx) => {
              const date = new Date(trade.timestamp).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
              });

              // Determine what this owner received and gave away
              const ownerReceived = trade.adds?.[selectedNodeData.nodeId] || [];
              const otherPartyReceived = trade.adds?.[trade.otherPartyId] || [];
              const ownerPicksReceived = trade.draftPicks?.filter(p => p.toTeamId === selectedNodeData.nodeId) || [];
              const otherPartyPicksReceived = trade.draftPicks?.filter(p => p.toTeamId === trade.otherPartyId) || [];

              return (
                <div
                  key={trade.transactionId || idx}
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    borderRadius: 6,
                    padding: '0.75rem',
                    borderLeft: `3px solid ${trade.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: 12, color: COLORS.textMuted }}>
                      {date} • {trade.leagueType} • {trade.year} • vs {trade.otherPartyOwner}
                    </span>
                    <span style={{
                      fontSize: 10,
                      padding: '2px 6px',
                      borderRadius: 4,
                      background: trade.leagueType === 'dynasty' ? 'rgba(255,215,0,0.2)' : 'rgba(165,195,255,0.2)',
                      color: trade.leagueType === 'dynasty' ? COLORS.primary : COLORS.secondary,
                    }}>
                      {trade.leagueType}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.5rem', alignItems: 'start' }}>
                    {/* Owner receives */}
                    <div>
                      <div style={{ fontSize: 11, color: COLORS.primary, marginBottom: 4 }}>{selectedNodeData.owner} receives:</div>
                      <div style={{ fontSize: 12 }}>
                        {ownerReceived.map(playerId => (
                          <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                        ))}
                        {ownerPicksReceived.map((pick, i) => (
                          <div key={i} style={{ marginBottom: 2, color: COLORS.textMuted }}>
                            {pick.season} Round {pick.round} pick
                          </div>
                        ))}
                        {ownerReceived.length === 0 && ownerPicksReceived.length === 0 && (
                          <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</span>
                        )}
                      </div>
                    </div>

                    {/* Arrow */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      color: COLORS.textMuted,
                      padding: '0 0.5rem',
                    }}>
                      ↔
                    </div>

                    {/* Other party receives */}
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: COLORS.secondary, marginBottom: 4 }}>{trade.otherPartyOwner} receives:</div>
                      <div style={{ fontSize: 12 }}>
                        {otherPartyReceived.map(playerId => (
                          <div key={playerId} style={{ marginBottom: 2 }}>{getPlayerName(playerId)}</div>
                        ))}
                        {otherPartyPicksReceived.map((pick, i) => (
                          <div key={i} style={{ marginBottom: 2, color: COLORS.textMuted }}>
                            {pick.season} Round {pick.round} pick
                          </div>
                        ))}
                        {otherPartyReceived.length === 0 && otherPartyPicksReceived.length === 0 && (
                          <span style={{ color: COLORS.textMuted, fontStyle: 'italic' }}>Nothing</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Consistency Heatmap - Grid visualization of weekly scores
function ConsistencyHeatmap({ data }) {
  const [hoveredCell, setHoveredCell] = useState(null);

  const { teams, weeks } = data;

  // Group data by team
  const dataByTeam = useMemo(() => {
    const grouped = {};
    for (const d of data.data) {
      if (!grouped[d.teamId]) grouped[d.teamId] = {};
      grouped[d.teamId][d.week] = d;
    }
    return grouped;
  }, [data.data]);

  // Color scale: red (below avg) to green (above avg)
  const getColor = (diff) => {
    if (diff === undefined) return 'rgba(255,255,255,0.05)';
    const maxDiff = 40; // Points from average
    const normalized = Math.max(-1, Math.min(1, diff / maxDiff));

    if (normalized > 0) {
      // Green for above average
      const intensity = Math.round(normalized * 200);
      return `rgba(40, ${100 + intensity}, 69, ${0.3 + normalized * 0.6})`;
    } else {
      // Red for below average
      const intensity = Math.round(Math.abs(normalized) * 200);
      return `rgba(${100 + intensity}, 53, 69, ${0.3 + Math.abs(normalized) * 0.6})`;
    }
  };

  // Only show recent weeks if there are many
  const displayWeeks = weeks.length > 20 ? weeks.slice(-20) : weeks;

  const cellSize = 24;
  const labelWidth = 70;

  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ minWidth: 'max-content' }}>
        {/* Header row with week labels */}
        <div style={{ display: 'flex', marginLeft: labelWidth + 14, marginBottom: 8, marginTop: 30, height: 20 }}>
          {displayWeeks.map(week => {
            // Extract just the week number from "2025-W1" format
            const weekNum = week.split('-W')[1];
            return (
              <div
                key={week}
                style={{
                  width: cellSize + 2, // Account for margin (cellSize + 2px margin)
                  fontSize: 9,
                  color: COLORS.textMuted,
                  transform: 'rotate(-45deg)',
                  transformOrigin: 'center bottom',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                }}
              >
                Wk {weekNum}
              </div>
            );
          })}
        </div>

        {/* Data rows */}
        {teams.map(team => (
          <div key={team.id} style={{ display: 'flex', alignItems: 'center', marginBottom: 2 }}>
            <div style={{ width: labelWidth, fontSize: 11, color: COLORS.text, paddingRight: 8, textAlign: 'right' }}>
              {team.owner}
            </div>
            <div style={{ display: 'flex' }}>
              {displayWeeks.map(week => {
                const cellData = dataByTeam[team.id]?.[week];
                const isHovered = hoveredCell?.teamId === team.id && hoveredCell?.week === week;

                return (
                  <div
                    key={week}
                    style={{
                      width: cellSize,
                      height: cellSize,
                      background: getColor(cellData?.diff),
                      borderRadius: 3,
                      margin: 1,
                      cursor: cellData ? 'pointer' : 'default',
                      border: isHovered ? '2px solid white' : '2px solid transparent',
                      boxSizing: 'border-box',
                      transition: 'all 0.1s',
                    }}
                    onMouseEnter={() => cellData && setHoveredCell({ teamId: team.id, week })}
                    onMouseLeave={() => setHoveredCell(null)}
                  />
                );
              })}
            </div>
          </div>
        ))}

        {/* Tooltip */}
        {hoveredCell && (() => {
          const cellData = dataByTeam[hoveredCell.teamId]?.[hoveredCell.week];
          const weekNum = hoveredCell.week.split('-W')[1];
          const year = hoveredCell.week.split('-W')[0];
          return (
            <div style={{
              position: 'fixed',
              bottom: 20,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(0,31,63,0.95)',
              padding: '0.75rem 1rem',
              borderRadius: 8,
              fontSize: 13,
              zIndex: 100,
              boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
            }}>
              <strong style={{ color: COLORS.primary }}>
                {teams.find(t => t.id === hoveredCell.teamId)?.owner}
              </strong>
              {' - '}
              <span style={{ color: COLORS.textMuted }}>{year} Week {weekNum}</span>
              <br />
              <span>Score: <strong>{cellData?.score?.toFixed(1)}</strong></span>
              {' | '}
              <span>Avg: {cellData?.leagueAvg?.toFixed(1)}</span>
              {' | '}
              <span style={{
                color: (cellData?.diff || 0) >= 0 ? COLORS.success : COLORS.danger
              }}>
                {(cellData?.diff || 0) >= 0 ? '+' : ''}
                {cellData?.diff?.toFixed(1)}
              </span>
              {/* Matchup info */}
              {cellData?.opponent && (
                <>
                  <br />
                  <span style={{ color: cellData.won ? COLORS.success : COLORS.danger, fontWeight: 600 }}>
                    {cellData.won ? 'W' : 'L'}
                  </span>
                  {' vs '}
                  <span>{cellData.opponent}</span>
                  {' '}
                  <span style={{ color: COLORS.textMuted }}>
                    ({cellData.opponentScore?.toFixed(1)})
                  </span>
                </>
              )}
            </div>
          );
        })()}

        {/* Color legend */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', marginTop: '1rem', fontSize: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 16, height: 16, background: 'rgba(220,53,69,0.7)', borderRadius: 3 }} />
            <span>Below Avg</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 16, height: 16, background: 'rgba(255,255,255,0.1)', borderRadius: 3 }} />
            <span>Average</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 16, height: 16, background: 'rgba(40,167,69,0.7)', borderRadius: 3 }} />
            <span>Above Avg</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Analytics;
