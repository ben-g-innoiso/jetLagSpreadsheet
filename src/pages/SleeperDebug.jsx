import { useEffect, useMemo, useState } from "react";
import { sleeperLeagueIds } from "../data/sleeperLeagueIds";
import { getLeague, getUsers, getRosters } from "../data/sleeper";
import { sleeperUserMap } from "../data/sleeperUserMap";

export default function SleeperDebug() {
  const [leagueType, setLeagueType] = useState("dynasty");
  const [year, setYear] = useState(2025);

  const leagueId = sleeperLeagueIds?.[leagueType]?.[year];

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [league, setLeague] = useState(null);
  const [users, setUsers] = useState([]);
  const [rosters, setRosters] = useState([]);

  const years = useMemo(() => {
    return Object.keys(sleeperLeagueIds?.[leagueType] || {})
      .map((y) => Number(y))
      .sort((a, b) => b - a);
  }, [leagueType]);

  useEffect(() => {
    if (!leagueId) return;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const [l, u, r] = await Promise.all([
          getLeague(leagueId),
          getUsers(leagueId),
          getRosters(leagueId),
        ]);

        setLeague(l);
        setUsers(u);
        setRosters(r);
      } catch (e) {
        setError(e?.message || "Failed to load Sleeper data");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [leagueId]);

  const userById = useMemo(() => {
    const m = new Map();
    for (const u of users) m.set(String(u.user_id), u);
    return m;
  }, [users]);

  return (
    <div style={{ padding: 16, fontFamily: "system-ui" }}>
      <h1 style={{ fontSize: 22, marginBottom: 10 }}>Sleeper Debug</h1>

      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <label>
          League:
          <select
            value={leagueType}
            onChange={(e) => {
              const next = e.target.value;
              setLeagueType(next);
              const nextYears = Object.keys(sleeperLeagueIds?.[next] || {})
                .map(Number)
                .sort((a, b) => b - a);
              setYear(nextYears[0] || 2025);
            }}
            style={{ marginLeft: 8 }}
          >
            <option value="dynasty">dynasty</option>
            <option value="redraft">redraft</option>
          </select>
        </label>

        <label>
          Year:
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            style={{ marginLeft: 8 }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>

        <div style={{ opacity: 0.8 }}>
          league_id: <code>{leagueId || "N/A"}</code>
        </div>
      </div>

      {loading && <div>Loading…</div>}
      {error && <div style={{ color: "crimson" }}>Error: {error}</div>}

      {league && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700 }}>{league.name}</div>
          <div style={{ opacity: 0.8 }}>
            Season: {league.season} • Teams: {league.total_rosters}
          </div>
        </div>
      )}

      <h2 style={{ fontSize: 18, margin: "14px 0 8px" }}>
        Owners (copy these IDs)
      </h2>
      <div style={{ display: "grid", gap: 8 }}>
        {users.map((u) => {
          const mappedTeamId =
            sleeperUserMap?.[leagueType]?.[String(u.user_id)] || null;

          return (
            <div
              key={u.user_id}
              style={{ border: "1px solid #ddd", borderRadius: 10, padding: 10 }}
            >
              <div style={{ fontWeight: 700 }}>{u.display_name}</div>
              <div>
                user_id: <code>{u.user_id}</code>
              </div>
              <div style={{ opacity: 0.85 }}>
                mapped teamId: <code>{mappedTeamId ?? "—"}</code>
              </div>
            </div>
          );
        })}
      </div>

      <h2 style={{ fontSize: 18, margin: "14px 0 8px" }}>Rosters</h2>
      <div style={{ display: "grid", gap: 8 }}>
        {rosters.map((r) => {
          const owner = userById.get(String(r.owner_id));
          const mappedTeamId =
            sleeperUserMap?.[leagueType]?.[String(r.owner_id)] || null;

          return (
            <div
              key={r.roster_id}
              style={{ border: "1px solid #ddd", borderRadius: 10, padding: 10 }}
            >
              <div style={{ fontWeight: 700 }}>
                {owner?.display_name ?? "Unknown"} (roster {r.roster_id})
              </div>
              <div>
                owner_id: <code>{r.owner_id}</code>
              </div>
              <div>
                mapped teamId: <code>{mappedTeamId ?? "—"}</code>
              </div>
              <div style={{ opacity: 0.85 }}>
                record: {r.settings?.wins ?? 0}-{r.settings?.losses ?? 0}-{r.settings?.ties ?? 0} •
                PF: {r.settings?.fpts ?? 0}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

