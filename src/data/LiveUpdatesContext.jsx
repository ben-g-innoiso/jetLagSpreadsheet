// src/data/LiveUpdatesContext.jsx
// Live Updates system for auto-refreshing Sleeper data during the season
//
// Provides:
// - Auto-refresh on configurable interval (default: 5 minutes)
// - Manual refresh trigger
// - Last updated timestamp
// - Loading and error states
// - Current week matchups, standings, and transactions

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { sleeperLeagueIds } from './sleeperLeagueIds';
import { getLeague, getRosters, getUsers, getMatchups, getTransactions } from './sleeper';
import { sleeperUserMap } from './sleeperUserMap';

const LiveUpdatesContext = createContext(null);

// Default refresh interval: 5 minutes
const DEFAULT_REFRESH_INTERVAL = 5 * 60 * 1000;

// Get current NFL week (approximate - Sleeper API will give actual week)
function estimateCurrentWeek() {
  const now = new Date();
  const seasonStart = new Date(now.getFullYear(), 8, 5); // Sept 5 approx
  if (now < seasonStart) return 1;
  const weeksSinceStart = Math.floor((now - seasonStart) / (7 * 24 * 60 * 60 * 1000));
  return Math.min(Math.max(1, weeksSinceStart + 1), 18);
}

export function LiveUpdatesProvider({ children, autoRefresh = true, refreshInterval = DEFAULT_REFRESH_INTERVAL }) {
  const [liveData, setLiveData] = useState({
    dynasty: null,
    redraft: null,
  });
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isEnabled, setIsEnabled] = useState(autoRefresh);
  const [currentWeek, setCurrentWeek] = useState(estimateCurrentWeek());
  const intervalRef = useRef(null);

  // Fetch live data for a single league
  const fetchLeagueData = useCallback(async (leagueId, leagueType) => {
    try {
      const [league, rosters, users, matchups, transactions] = await Promise.all([
        getLeague(leagueId),
        getRosters(leagueId),
        getUsers(leagueId),
        getMatchups(leagueId, currentWeek),
        getTransactions(leagueId, currentWeek),
      ]);

      // Map rosters to owner info
      const userMap = sleeperUserMap[leagueType] || sleeperUserMap.dynasty;
      const rosterMap = {};
      for (const roster of rosters) {
        const user = users.find(u => u.user_id === roster.owner_id);
        const teamId = userMap[roster.owner_id] || `UNMAPPED_${roster.owner_id}`;

        rosterMap[roster.roster_id] = {
          rosterId: roster.roster_id,
          ownerId: roster.owner_id,
          teamId,
          username: user?.display_name || user?.username || 'Unknown',
          wins: roster.settings?.wins || 0,
          losses: roster.settings?.losses || 0,
          ties: roster.settings?.ties || 0,
          pointsFor: (roster.settings?.fpts || 0) + (roster.settings?.fpts_decimal || 0) / 100,
          pointsAgainst: (roster.settings?.fpts_against || 0) + (roster.settings?.fpts_against_decimal || 0) / 100,
          players: roster.players || [],
          starters: roster.starters || [],
        };
      }

      // Format matchups with team info
      const formattedMatchups = [];
      const matchupGroups = {};

      for (const m of matchups) {
        const key = m.matchup_id;
        if (!matchupGroups[key]) matchupGroups[key] = [];
        matchupGroups[key].push({
          rosterId: m.roster_id,
          points: m.points || 0,
          ...rosterMap[m.roster_id],
        });
      }

      for (const [matchupId, teams] of Object.entries(matchupGroups)) {
        if (teams.length === 2) {
          formattedMatchups.push({
            matchupId: parseInt(matchupId),
            team1: teams[0],
            team2: teams[1],
          });
        }
      }

      // Format transactions
      const recentTransactions = transactions
        .filter(t => t.type === 'trade' || t.type === 'waiver' || t.type === 'free_agent')
        .slice(0, 10)
        .map(t => ({
          type: t.type,
          timestamp: t.status_updated,
          adds: t.adds,
          drops: t.drops,
          rosterIds: t.roster_ids,
        }));

      return {
        leagueId,
        leagueType,
        leagueName: league.name,
        season: league.season,
        week: league.settings?.leg || currentWeek,
        status: league.status,
        rosters: rosterMap,
        matchups: formattedMatchups,
        transactions: recentTransactions,
        standings: Object.values(rosterMap)
          .sort((a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor),
      };
    } catch (err) {
      console.error(`Error fetching ${leagueType} data:`, err);
      throw err;
    }
  }, [currentWeek]);

  // Refresh all leagues
  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const currentYear = new Date().getFullYear();
      const dynastyId = sleeperLeagueIds.dynasty[currentYear];
      const redraftId = sleeperLeagueIds.redraft[currentYear];

      const results = await Promise.allSettled([
        dynastyId ? fetchLeagueData(dynastyId, 'dynasty') : Promise.resolve(null),
        redraftId ? fetchLeagueData(redraftId, 'redraft') : Promise.resolve(null),
      ]);

      const dynastyResult = results[0].status === 'fulfilled' ? results[0].value : null;
      const redraftResult = results[1].status === 'fulfilled' ? results[1].value : null;

      if (dynastyResult?.week) {
        setCurrentWeek(dynastyResult.week);
      }

      setLiveData({
        dynasty: dynastyResult,
        redraft: redraftResult,
      });
      setLastUpdated(new Date());

      // Check for any errors
      const errors = results.filter(r => r.status === 'rejected');
      if (errors.length > 0 && errors.length < results.length) {
        setError('Some data failed to load');
      } else if (errors.length === results.length) {
        throw new Error('Failed to fetch live data');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [fetchLeagueData]);

  // Toggle auto-refresh
  const toggleAutoRefresh = useCallback(() => {
    setIsEnabled(prev => !prev);
  }, []);

  // Set up auto-refresh interval
  useEffect(() => {
    if (isEnabled) {
      // Initial fetch
      refresh();

      // Set up interval
      intervalRef.current = setInterval(refresh, refreshInterval);

      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
        }
      };
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }
  }, [isEnabled, refresh, refreshInterval]);

  const value = {
    // Data
    liveData,
    dynasty: liveData.dynasty,
    redraft: liveData.redraft,
    currentWeek,

    // State
    lastUpdated,
    isLoading,
    error,
    isEnabled,

    // Actions
    refresh,
    toggleAutoRefresh,
    setCurrentWeek,
  };

  return (
    <LiveUpdatesContext.Provider value={value}>
      {children}
    </LiveUpdatesContext.Provider>
  );
}

// Hook to use live updates
export function useLiveUpdates() {
  const context = useContext(LiveUpdatesContext);
  if (!context) {
    throw new Error('useLiveUpdates must be used within a LiveUpdatesProvider');
  }
  return context;
}

// Format relative time
export function formatLastUpdated(date) {
  if (!date) return 'Never';

  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString();
}

export default LiveUpdatesContext;
