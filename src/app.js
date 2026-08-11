// "THIS LEAGUE." — fantasy football league history

let leagueHistory = [];
let teams = [];
let teamMap = {};
let graphFilter = 'both';

async function init() {
  [leagueHistory, teams] = await Promise.all([
    fetch('/data/leagueHistory.json').then(r => r.json()),
    fetch('/data/teams.json').then(r => r.json()),
  ]);
  teamMap = Object.fromEntries(teams.map(t => [t.id, t]));
  window.addEventListener('hashchange', route);
  route();
}

function route() {
  window.scrollTo({ top: 0, behavior: 'instant' });
  const hash = window.location.hash.slice(1);
  if (hash.startsWith('team/')) {
    graphFilter = 'both';
    renderTeamPage(hash.slice(5));
  } else {
    renderHome();
  }
}

// ── Stats ─────────────────────────────────────────────────────────────────────

function isActive(team) {
  return team?.dynastyActive || team?.redraftActive;
}

function calcStats(entries) {
  const n = entries.length;
  const winPct = entries.reduce((acc, e) => {
    const t = (e.wins || 0) + (e.losses || 0);
    return acc + (t > 0 ? (e.wins || 0) / t : 0);
  }, 0) / n;
  const playoffPct = entries.filter(e => e.place <= 6).length / n;
  const avgFinish  = entries.reduce((s, r) => s + (r.place || 0), 0) / n;
  const avgReg     = entries.reduce((s, r) => s + (r.regularSeasonRank || 0), 0) / n;
  const avgDelta   = entries.reduce((s, e) =>
    s + ((e.regularSeasonRank || e.place) - (e.place || e.regularSeasonRank)), 0) / n;
  const rings  = entries.filter(r => r.place === 1).length;
  const top3   = entries.filter(r => r.place && r.place <= 3).length;
  const bestReg = entries.reduce((best, r) => {
    const t = (r.wins || 0) + (r.losses || 0);
    return t > 0 ? Math.max(best, (r.wins || 0) / t) : best;
  }, 0);
  return { winPct, playoffPct, avgFinish, avgReg, avgDelta, rings, top3, bestReg };
}

function computeLeaderboard() {
  const byTeam = {};
  let totalSeasons = 0;
  leagueHistory.forEach(season => {
    if (!season.results.length) return;
    totalSeasons++;
    season.results.forEach(r => {
      if (!byTeam[r.teamId]) byTeam[r.teamId] = [];
      byTeam[r.teamId].push({ ...r, year: season.year, league: season.league });
    });
  });
  return Object.entries(byTeam)
    .filter(([, e]) => e.length >= totalSeasons / 2)
    .map(([id, entries]) => ({ id, owner: teamMap[id]?.owner, ...calcStats(entries) }));
}

function rankBy(stats, key, desc, filter) {
  return stats.filter(filter).sort((a, b) => desc ? b[key] - a[key] : a[key] - b[key]);
}

function fmtVal(cat, value) {
  if (cat.key === 'winPct' || cat.key === 'playoffPct') return `(${(value * 100).toFixed(1)}%)`;
  if (cat.key === 'avgFinish' || cat.key === 'avgReg')   return `(${value.toFixed(2)})`;
  if (cat.key === 'avgDelta') return cat.title.includes('Postseason') ? `(+${value.toFixed(2)})` : `(${value.toFixed(2)})`;
  return `(${value})`;
}

// ── Leaderboard categories ────────────────────────────────────────────────────

const CATS = [
  { title: 'Mr. GOAT 🐐',                             key: 'avgFinish', desc: false, sub: 'Highest Average Final Ranking',         xf: () => true },
  { title: 'Mr. Winner Winner Chicken Dinner 🍗',      key: 'winPct',               sub: 'Highest Win Percentage',                 xf: () => true },
  { title: 'Mr. Playoff Perennial 📈',                 key: 'playoffPct',           sub: 'Highest Playoff Appearance Percentage',  xf: () => true },
  { title: 'Mr. Postseason 🔥',                        key: 'avgDelta',             sub: 'Best Playoff Performer',                 xf: x => x.avgDelta > 0 },
  { title: 'Mr. Meltdown 😬',                          key: 'avgDelta', desc: false, sub: 'Worst Playoff Performer',                xf: x => x.avgDelta <= 0 },
  { title: 'Mr. Bust Down 💍',                         key: 'rings',                sub: 'Most Rings',                             f:  x => x.rings >= 2 },
  { title: 'Mr. Podium 🏆',                            key: 'top3',                 sub: 'Most Top 3 Finishes',                    xf: x => x.top3 > 0 },
  { title: 'Mr. No Clothes No Money No Hoes 🫵😹',     key: 'rings',                sub: 'Zero Rings',                             f:  x => x.rings === 0 },
];

// ── Home ──────────────────────────────────────────────────────────────────────

function renderHome() {
  const stats    = computeLeaderboard();
  const expanded = JSON.parse(sessionStorage.getItem('expandedCategories') || '{}');

  const leaderboard = CATS.map(cat => {
    const desc   = cat.desc !== false;
    const isNC   = cat.title.includes('No Clothes');
    const isRings = cat.key === 'rings' && (cat.title.includes('Bust Down') || isNC);
    const cid    = 'c' + cat.title.replace(/[^a-z0-9]/gi, '');

    const allSorted  = rankBy(stats, cat.key, desc, () => true);
    const expandList = rankBy(stats, cat.key, desc, cat.xf || cat.f || (() => true));

    const makeItem = (team, i, arr) => {
      const noNum = isRings && arr.every(t => t.rings === arr[0]?.rings);
      const nameEl = isActive(teamMap[team.id])
        ? `<a href="#team/${team.id}" class="link">${esc(team.owner)}</a>`
        : `<strong>${esc(team.owner)}</strong>`;
      return `<li>${noNum ? '' : `${i + 1}. `}${nameEl} <span class="muted">${fmtVal(cat, team[cat.key])}</span></li>`;
    };

    let listHtml, btnHtml = '';

    if (isNC) {
      listHtml = expandList.map((t, i) => makeItem(t, i, expandList)).join('');
    } else {
      const top3   = allSorted.slice(0, 3);
      const extras = expandList.slice(3);
      const isExp  = !!expanded[cat.title];

      const extraHtml = extras.map((t, i) => makeItem(t, 3 + i, [...top3, ...extras])).join('');
      listHtml = top3.map((t, i) => makeItem(t, i, top3)).join('');

      if (extras.length) {
        listHtml += `<div id="${cid}-x" style="display:${isExp ? 'block' : 'none'}">${extraHtml}</div>`;
        btnHtml = `<button class="expand-btn" data-id="${cid}-x" data-title="${esc(cat.title)}">(${isExp ? '-' : '+'})</button>`;
      }
    }

    return `
      <section class="cat-section">
        <h3>${cat.title}</h3>
        <div class="cat-meta"><span class="muted">${cat.sub}</span>${btnHtml}</div>
        <ol>${listHtml}</ol>
      </section>`;
  }).join('');

  document.getElementById('app').innerHTML = `
    <div class="page">
      <h1 class="site-title">THIS LEAGUE.</h1>
      <h2 class="section-title">🏅 League Leaderboard</h2>
      ${leaderboard}
      <hr class="divider">
      ${renderHistory()}
    </div>`;

  document.querySelectorAll('.expand-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const xDiv  = document.getElementById(btn.dataset.id);
      const show  = xDiv.style.display === 'none';
      xDiv.style.display = show ? 'block' : 'none';
      btn.textContent = show ? '(-)' : '(+)';
      const s = JSON.parse(sessionStorage.getItem('expandedCategories') || '{}');
      s[btn.dataset.title] = show;
      sessionStorage.setItem('expandedCategories', JSON.stringify(s));
    });
  });
}

function renderHistory() {
  const seasons = [...leagueHistory].sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return a.league === 'dynasty' ? -1 : 1;
  });

  return seasons.map(season => {
    const label = season.league.charAt(0).toUpperCase() + season.league.slice(1);
    const ast   = season.year === 2021 ? '*' : '';

    const items = [...season.results].sort((a, b) => a.place - b.place).map(r => {
      const team   = teamMap[r.teamId];
      const owner  = team?.owner || r.teamId;
      const name   = r.teamName || 'Unnamed Team';
      const emoji  = r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : '';
      const cls    = r.place === 1 ? 'place-1' : r.place === 2 ? 'place-2' : r.place === 3 ? 'place-3' : 'place-other';
      const prefix = r.place > 3 ? `${r.place}. ` : '';
      const rec    = typeof r.wins === 'number'
        ? `${r.wins}-${r.losses} (#${r.regularSeasonRank})` : `(#${r.regularSeasonRank})`;
      const nameEl = isActive(team)
        ? `<a href="#team/${team.id}" class="link">${esc(owner)} - ${esc(name)}</a>`
        : `<strong>${esc(owner)} - ${esc(name)}</strong>`;
      const mvp = (r.place === 1 && r.finalsMVP)
        ? `<div class="mvp">Finals MVP: <span>${esc(r.finalsMVP)}</span></div>` : '';
      return `<li class="${cls}">${prefix}${emoji} ${nameEl} <span class="muted rec">${rec}</span>${mvp}</li>`;
    }).join('');

    return `
      <section class="season-section">
        <h2>${season.year} ${label}${ast}</h2>
        <ol>${items}</ol>
      </section>`;
  }).join('');
}

// ── Team page ─────────────────────────────────────────────────────────────────

function renderGraph(results, filter) {
  const f = filter === 'redraft' ? results.filter(r => r.league === 'redraft')
          : filter === 'dynasty' ? results.filter(r => r.league === 'dynasty')
          : results;

  if (!f.length) return `<p style="text-align:center;color:#fff;margin-top:2rem">No results for ${filter} seasons.</p>`;

  const H = 420, pad = 60, bx = 50;
  const W = Math.max(600, f.length * 60);
  const yS = p => pad + ((Math.min(p, 12) - 1) * ((H - bx - 2 * pad) / 11));
  const xS = i => pad + i * ((W - 2 * pad) / (f.length - 1 || 1));
  const pts = f.map((r, i) => ({ x: xS(i), y: yS(r.place), place: r.place, year: r.year, league: r.league }));

  const grid = Array.from({ length: 12 }, (_, i) => i + 1).map(i => `
    <line x1="${pad-5}" x2="${W-pad+5}" y1="${yS(i)}" y2="${yS(i)}" stroke="#fff2" stroke-dasharray="2,4"/>
    <text x="${pad-20}" y="${yS(i)+5}" fill="#fff" font-size="16" text-anchor="end">${i}</text>`).join('');

  const line = `<polyline fill="none" stroke="#FFD700" stroke-width="4" points="${pts.map(p=>`${p.x},${p.y}`).join(' ')}"/>`;

  const dots = pts.map(p => `
    <circle cx="${p.x}" cy="${p.y}" r="10" fill="#FFD700" stroke="#fff" stroke-width="3"/>
    <text x="${p.x}" y="${p.y-16}" fill="#fff" font-size="18" text-anchor="middle" font-weight="bold">${p.place}</text>`).join('');

  const labels = pts.map(p => `
    <text x="${p.x+10}" y="${H-bx}" fill="#fff" font-size="16" text-anchor="start"
      transform="rotate(-35,${p.x-5},${H-bx+50})">${p.year} ${p.league[0].toUpperCase()}</text>`).join('');

  return `
    <div class="graph-wrap">
      <svg viewBox="0 0 ${W} ${H}" style="background:#003366;border-radius:8px;display:block;width:100%;height:auto">
        ${grid}${line}${dots}${labels}
      </svg>
    </div>`;
}

function renderTeamPage(teamId) {
  const team = teams.find(t => t.id === teamId);
  if (!team) {
    document.getElementById('app').innerHTML = `
      <div class="page">
        <p class="back-link"><a href="#" class="link">← Back</a></p>
        <h2 style="text-align:center">Team not found</h2>
      </div>`;
    return;
  }

  let teamNames = '';
  if (team.dynastyName && team.redraftName && team.dynastyName !== team.redraftName) {
    teamNames = `${team.dynastyName} // ${team.redraftName}`;
  } else {
    teamNames = team.dynastyName || team.redraftName || '';
  }

  const all = leagueHistory.flatMap(s =>
    s.results.filter(r => r.teamId === team.id).map(r => ({ ...r, year: s.year, league: s.league }))
  );
  const graphResults = [...all]
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.league === 'redraft' ? -1 : 1)
    .filter(r => r.place >= 1);

  const n      = all.length;
  const years  = all.map(r => r.year);
  const W      = all.reduce((s, r) => s + (r.wins   || 0), 0);
  const L      = all.reduce((s, r) => s + (r.losses || 0), 0);
  const wPct   = W + L > 0 ? Math.round(W / (W + L) * 100) : 0;
  const po     = all.filter(r => r.place >= 1 && r.place <= 6).length;
  const rings  = all.filter(r => r.place === 1).length;
  const ringStr = rings > 0 ? ' ' + '💍'.repeat(rings) : '';
  const avgReg = n ? (all.reduce((s, r) => s + (r.regularSeasonRank || 0), 0) / n).toFixed(2) : '-';
  const avgFin = n ? (all.reduce((s, r) => s + (r.place || 0), 0) / n).toFixed(2) : '-';

  document.getElementById('app').innerHTML = `
    <div class="page">
      <p class="back-link"><a href="#" class="link">← Back</a></p>
      <h1 class="team-title">${esc(team.owner)}${ringStr}</h1>
      <h2 class="team-subtitle">${esc(teamNames)}</h2>
      <div class="stats-card">
        <div><strong>Seasons played:</strong> ${n}${n > 0 ? ` (${Math.min(...years)} - ${Math.max(...years)})` : ''}</div>
        <div><strong>Overall Record:</strong> ${W} - ${L} (${wPct}%)</div>
        <div><strong>Playoff Appearances:</strong> ${po} / ${n}${n > 0 ? ` (${((po/n)*100).toFixed(0)}%)` : ''}</div>
        <div><strong>Avg Regular Season Finish:</strong> ${avgReg}</div>
        <div><strong>Avg Playoff Finish:</strong> ${avgFin}</div>
      </div>
      <div class="filter-row">
        <button class="filter-btn${graphFilter==='redraft'?' selected':''}" data-f="redraft">Redraft</button>
        <button class="filter-btn${graphFilter==='dynasty'?' selected':''}" data-f="dynasty">Dynasty</button>
        <button class="filter-btn${graphFilter==='both'   ?' selected':''}" data-f="both">Both</button>
      </div>
      <div id="graph">${renderGraph(graphResults, graphFilter)}</div>
    </div>`;

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      graphFilter = btn.dataset.f;
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('selected', b.dataset.f === graphFilter));
      document.getElementById('graph').innerHTML = renderGraph(graphResults, graphFilter);
    });
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Boot ──────────────────────────────────────────────────────────────────────

init().catch(err => {
  document.getElementById('app').textContent = 'Error loading data: ' + err.message;
});
