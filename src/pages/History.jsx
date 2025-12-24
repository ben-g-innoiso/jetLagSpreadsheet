// src/pages/History.jsx
// Historical Search and Filter Page

import React, { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import teams from '../data/teams.json';
import leagueHistory from '../data/leagueHistory.json';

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
const RESULTS_PER_PAGE = 25;

function History() {
  // URL-based state
  const [searchParams, setSearchParams] = useSearchParams();

  // Derive state from URL params
  const searchQuery = searchParams.get('q') || '';
  const leagueFilter = searchParams.get('league') || 'all';
  const yearFrom = searchParams.get('from') || '';
  const yearTo = searchParams.get('to') || '';
  const placementFilter = searchParams.get('placement') || 'all';
  const sortBy = searchParams.get('sort') || 'year';
  const sortDir = searchParams.get('dir') || 'desc';
  const currentPage = parseInt(searchParams.get('page') || '1', 10);

  // Expandable row state
  const [expandedRowKey, setExpandedRowKey] = useState(null);

  const getRowKey = (r) => `${r.year}-${r.leagueType}-${r.teamId}`;

  // Helper to update URL params
  const updateParams = (updates) => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev);
      Object.entries(updates).forEach(([key, value]) => {
        // Remove params that match defaults to keep URL clean
        const isDefault = value === '' || value === null ||
          (key === 'league' && value === 'all') ||
          (key === 'placement' && value === 'all') ||
          (key === 'sort' && value === 'year') ||
          (key === 'dir' && value === 'desc') ||
          (key === 'page' && (value === 1 || value === '1'));

        if (isDefault) {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });
      return params;
    }, { replace: true });
  };

  // Get all years available
  const allYears = useMemo(() => {
    const years = [...new Set(leagueHistory.map(s => s.year))].sort((a, b) => b - a);
    return years;
  }, []);

  // Flatten all results with season metadata
  const allResults = useMemo(() => {
    return leagueHistory.flatMap(season =>
      season.results.map(result => ({
        ...result,
        year: season.year,
        leagueType: season.league,
        ownerName: teamMap[result.teamId]?.owner || result.teamId,
        isActive: teamMap[result.teamId]?.dynastyActive || teamMap[result.teamId]?.redraftActive,
      }))
    );
  }, []);

  // Apply filters
  const filteredResults = useMemo(() => {
    let results = [...allResults];

    // Search by owner name or team name
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      results = results.filter(r =>
        r.ownerName.toLowerCase().includes(query) ||
        r.teamName?.toLowerCase().includes(query) ||
        r.teamId.toLowerCase().includes(query)
      );
    }

    // League type filter
    if (leagueFilter !== 'all') {
      results = results.filter(r => r.leagueType === leagueFilter);
    }

    // Year range filter
    if (yearFrom) {
      results = results.filter(r => r.year >= parseInt(yearFrom));
    }
    if (yearTo) {
      results = results.filter(r => r.year <= parseInt(yearTo));
    }

    // Placement filter
    if (placementFilter === 'champion') {
      results = results.filter(r => r.place === 1);
    } else if (placementFilter === 'podium') {
      results = results.filter(r => r.place <= 3);
    } else if (placementFilter === 'playoffs') {
      results = results.filter(r => r.place <= 6);
    } else if (placementFilter === 'missed') {
      results = results.filter(r => r.place > 6);
    }

    // Sort
    results.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'year':
          cmp = a.year - b.year;
          break;
        case 'league':
          cmp = a.leagueType.localeCompare(b.leagueType);
          break;
        case 'place':
          cmp = a.place - b.place;
          break;
        case 'owner':
          cmp = a.ownerName.localeCompare(b.ownerName);
          break;
        case 'points':
          cmp = (a.points || 0) - (b.points || 0);
          break;
        case 'wins':
          cmp = (a.wins || 0) - (b.wins || 0);
          break;
        default:
          cmp = a.year - b.year;
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });

    return results;
  }, [allResults, searchQuery, leagueFilter, yearFrom, yearTo, placementFilter, sortBy, sortDir]);

  // Pagination data
  const paginationData = useMemo(() => {
    const totalResults = filteredResults.length;
    const totalPages = Math.ceil(totalResults / RESULTS_PER_PAGE);
    const startIndex = (currentPage - 1) * RESULTS_PER_PAGE;
    const endIndex = Math.min(startIndex + RESULTS_PER_PAGE, totalResults);
    const paginatedResults = filteredResults.slice(startIndex, endIndex);

    return { totalResults, totalPages, startIndex, endIndex, paginatedResults };
  }, [filteredResults, currentPage]);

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

  const inputStyle = {
    padding: '0.5rem 0.75rem',
    borderRadius: 6,
    border: '1px solid rgba(255,255,255,0.2)',
    background: 'rgba(0,0,0,0.3)',
    color: COLORS.text,
    fontSize: 14,
    minWidth: 120,
  };

  const selectStyle = {
    ...inputStyle,
    cursor: 'pointer',
  };

  const toggleStyle = (active) => ({
    padding: '0.4rem 0.8rem',
    border: 'none',
    borderRadius: 4,
    cursor: 'pointer',
    background: active ? COLORS.primary : 'rgba(255,255,255,0.1)',
    color: active ? '#001f3f' : COLORS.text,
    fontWeight: active ? 600 : 400,
    fontSize: 13,
  });

  const getPlaceEmoji = (place) => {
    if (place === 1) return '🥇';
    if (place === 2) return '🥈';
    if (place === 3) return '🥉';
    return '';
  };

  const handleSort = (key) => {
    if (sortBy === key) {
      updateParams({ dir: sortDir === 'asc' ? 'desc' : 'asc', page: 1 });
    } else {
      updateParams({
        sort: key,
        dir: key === 'year' || key === 'points' || key === 'wins' ? 'desc' : 'asc',
        page: 1,
      });
    }
  };

  const exportToCSV = () => {
    const headers = ['Year', 'League', 'Place', 'Owner', 'Team Name', 'Wins', 'Losses', 'Points'];

    const csvRows = [
      headers.join(','),
      ...filteredResults.map(r => [
        r.year,
        r.leagueType,
        r.place,
        `"${(r.ownerName || '').replace(/"/g, '""')}"`,
        `"${(r.teamName || '').replace(/"/g, '""')}"`,
        r.wins ?? '',
        r.losses ?? '',
        r.points?.toFixed(2) || '',
      ].join(','))
    ];

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `league_history_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const SortableHeader = ({ label, sortKey, align = 'left' }) => {
    const isActive = sortBy === sortKey;
    return (
      <th
        onClick={() => handleSort(sortKey)}
        style={{
          textAlign: align,
          padding: '0.75rem 0.5rem',
          cursor: 'pointer',
          userSelect: 'none',
          color: isActive ? COLORS.primary : COLORS.text,
          transition: 'color 0.2s',
        }}
      >
        {label}
        <span style={{ marginLeft: 4, opacity: isActive ? 1 : 0.3 }}>
          {isActive ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
        </span>
      </th>
    );
  };

  return (
    <div style={containerStyle}>
      <div style={contentStyle}>
        {/* Header */}
        <div style={{ marginBottom: '1rem' }}>
          <h1 style={{ margin: '0 0 0.5rem', fontSize: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
            League History
          </h1>
          <p style={{ color: COLORS.textMuted, margin: 0 }}>
            Search and filter through {allResults.length} season records
          </p>
        </div>

        {/* Hero Stats Section */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <QuickStat label="Unique Owners" value={new Set(filteredResults.map(r => r.teamId)).size} />
          <QuickStat label="Championships" value={filteredResults.filter(r => r.place === 1).length} />
          <QuickStat label="Seasons" value={new Set(filteredResults.map(r => `${r.year}-${r.leagueType}`)).size} />
          <QuickStat label="Avg Points" value={
            filteredResults.length > 0
              ? (filteredResults.reduce((sum, r) => sum + (r.points || 0), 0) / filteredResults.length).toFixed(1)
              : '-'
          } />
        </div>

        {/* Filters */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}>
            {/* Search */}
            <div>
              <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
                Search
              </label>
              <input
                type="text"
                placeholder="Owner or team name..."
                value={searchQuery}
                onChange={(e) => updateParams({ q: e.target.value, page: 1 })}
                style={{ ...inputStyle, minWidth: 180 }}
              />
            </div>

            {/* League Type */}
            <div>
              <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
                League
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button style={toggleStyle(leagueFilter === 'all')} onClick={() => updateParams({ league: 'all', page: 1 })}>All</button>
                <button style={toggleStyle(leagueFilter === 'redraft')} onClick={() => updateParams({ league: 'redraft', page: 1 })}>Redraft</button>
                <button style={toggleStyle(leagueFilter === 'dynasty')} onClick={() => updateParams({ league: 'dynasty', page: 1 })}>Dynasty</button>
              </div>
            </div>

            {/* Year Range */}
            <div>
              <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
                Year Range
              </label>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <select value={yearFrom} onChange={(e) => updateParams({ from: e.target.value, page: 1 })} style={selectStyle}>
                  <option value="">From</option>
                  {allYears.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
                <span style={{ color: COLORS.textMuted }}>-</span>
                <select value={yearTo} onChange={(e) => updateParams({ to: e.target.value, page: 1 })} style={selectStyle}>
                  <option value="">To</option>
                  {allYears.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>

            {/* Placement Filter */}
            <div>
              <label style={{ display: 'block', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 }}>
                Placement
              </label>
              <select value={placementFilter} onChange={(e) => updateParams({ placement: e.target.value, page: 1 })} style={selectStyle}>
                <option value="all">All placements</option>
                <option value="champion">Champions (1st)</option>
                <option value="podium">Podium (Top 3)</option>
                <option value="playoffs">Made Playoffs (Top 6)</option>
                <option value="missed">Missed Playoffs</option>
              </select>
            </div>

            {/* Clear */}
            <button
              onClick={() => setSearchParams({})}
              style={{
                ...toggleStyle(false),
                padding: '0.5rem 1rem',
              }}
            >
              Clear Filters
            </button>

            {/* Export */}
            <button
              onClick={exportToCSV}
              style={{
                ...toggleStyle(false),
                padding: '0.5rem 1rem',
              }}
            >
              Export CSV
            </button>
          </div>
        </div>

        {/* Results Count */}
        <div style={{ marginBottom: '1rem', color: COLORS.textMuted, fontSize: 14 }}>
          Showing {paginationData.startIndex + 1}-{paginationData.endIndex} of {paginationData.totalResults} records
        </div>

        {/* Results Table */}
        <div style={{ ...cardStyle, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${COLORS.textMuted}` }}>
                <SortableHeader label="Year" sortKey="year" />
                <SortableHeader label="League" sortKey="league" />
                <SortableHeader label="Place" sortKey="place" align="center" />
                <SortableHeader label="Owner" sortKey="owner" />
                <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem' }}>Team Name</th>
                <SortableHeader label="Record" sortKey="wins" align="center" />
                <SortableHeader label="Points" sortKey="points" align="right" />
              </tr>
            </thead>
            <tbody>
              {paginationData.paginatedResults.map((r) => {
                const rowKey = getRowKey(r);
                const isExpanded = expandedRowKey === rowKey;
                const hasDetails = r.finalsMVP || r.regularSeasonRank;

                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      onClick={() => hasDetails && setExpandedRowKey(isExpanded ? null : rowKey)}
                      style={{
                        borderBottom: isExpanded ? 'none' : '1px solid rgba(255,255,255,0.1)',
                        cursor: hasDetails ? 'pointer' : 'default',
                        background: isExpanded ? 'rgba(255,215,0,0.05)' : 'transparent',
                        transition: 'background 0.2s',
                      }}
                    >
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>
                        {r.year}
                        {hasDetails && (
                          <span style={{ marginLeft: 6, fontSize: 10, color: COLORS.textMuted }}>
                            {isExpanded ? '▼' : '▶'}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textTransform: 'capitalize' }}>{r.leagueType}</td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: r.place <= 3 ? 700 : 400 }}>
                        {getPlaceEmoji(r.place)} {r.place}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>
                        {r.isActive ? (
                          <Link
                            to={`/team/${r.teamId}`}
                            style={{ color: COLORS.secondary, textDecoration: 'none' }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {r.ownerName}
                          </Link>
                        ) : (
                          <span style={{ color: COLORS.textMuted }}>{r.ownerName}</span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', color: COLORS.textMuted }}>{r.teamName}</td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>
                        {r.wins !== undefined ? `${r.wins}-${r.losses}` : '-'}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>
                        {r.points?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '-'}
                      </td>
                    </tr>

                    {/* Expanded Details Row */}
                    {isExpanded && hasDetails && (
                      <tr style={{
                        borderBottom: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,215,0,0.05)',
                      }}>
                        <td colSpan={7} style={{ padding: '0.75rem 1rem 1rem 2rem' }}>
                          <div style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '1.5rem',
                            fontSize: 14,
                          }}>
                            {r.regularSeasonRank && (
                              <div>
                                <span style={{ color: COLORS.textMuted }}>Regular Season Rank: </span>
                                <span style={{ fontWeight: 600 }}>#{r.regularSeasonRank}</span>
                              </div>
                            )}
                            {r.finalsMVP && (
                              <div>
                                <span style={{ color: COLORS.textMuted }}>Finals MVP: </span>
                                <span style={{ fontWeight: 600, color: COLORS.primary }}>{r.finalsMVP}</span>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          {paginationData.totalResults === 0 && (
            <div style={{ textAlign: 'center', padding: '2rem', color: COLORS.textMuted }}>
              No results match your filters
            </div>
          )}
          <Pagination
            currentPage={currentPage}
            totalPages={paginationData.totalPages}
            onPageChange={(page) => updateParams({ page })}
          />
        </div>
      </div>
    </div>
  );
}

function QuickStat({ label, value }) {
  return (
    <div style={{
      background: COLORS.bg,
      borderRadius: 8,
      padding: '1rem',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: 24, fontWeight: 700, color: COLORS.primary }}>{value}</div>
      <div style={{ fontSize: 12, color: COLORS.textMuted }}>{label}</div>
    </div>
  );
}

function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  const pages = [];
  const maxVisible = 5;
  let start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
  let end = Math.min(totalPages, start + maxVisible - 1);

  if (end - start + 1 < maxVisible) {
    start = Math.max(1, end - maxVisible + 1);
  }

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  const buttonStyle = (isActive, isDisabled) => ({
    padding: '0.5rem 0.75rem',
    border: 'none',
    borderRadius: 4,
    cursor: isDisabled ? 'not-allowed' : 'pointer',
    background: isActive ? COLORS.primary : 'rgba(255,255,255,0.1)',
    color: isActive ? '#001f3f' : isDisabled ? COLORS.textMuted : COLORS.text,
    fontWeight: isActive ? 600 : 400,
    fontSize: 14,
    opacity: isDisabled ? 0.5 : 1,
  });

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      gap: '0.5rem',
      marginTop: '1rem',
      flexWrap: 'wrap',
    }}>
      <button
        style={buttonStyle(false, currentPage === 1)}
        onClick={() => currentPage > 1 && onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
      >
        Prev
      </button>

      {start > 1 && (
        <>
          <button style={buttonStyle(currentPage === 1, false)} onClick={() => onPageChange(1)}>1</button>
          {start > 2 && <span style={{ color: COLORS.textMuted }}>...</span>}
        </>
      )}

      {pages.map(page => (
        <button
          key={page}
          style={buttonStyle(currentPage === page, false)}
          onClick={() => onPageChange(page)}
        >
          {page}
        </button>
      ))}

      {end < totalPages && (
        <>
          {end < totalPages - 1 && <span style={{ color: COLORS.textMuted }}>...</span>}
          <button style={buttonStyle(currentPage === totalPages, false)} onClick={() => onPageChange(totalPages)}>
            {totalPages}
          </button>
        </>
      )}

      <button
        style={buttonStyle(false, currentPage === totalPages)}
        onClick={() => currentPage < totalPages && onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
      >
        Next
      </button>

      <span style={{ marginLeft: '1rem', color: COLORS.textMuted, fontSize: 14 }}>
        Page {currentPage} of {totalPages}
      </span>
    </div>
  );
}

export default History;
