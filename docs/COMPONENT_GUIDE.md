# Component Guide

Patterns and conventions for React components in this codebase.

## Project Architecture

```
src/
├── components/          # Shared/reusable components
├── pages/               # Route-level page components
├── data/                # Data layer (no React)
├── App.jsx              # Root component with routing
└── main.jsx             # React DOM entry point
```

---

## Styling Conventions

### Color Palette

| Variable | Value | Usage |
|----------|-------|-------|
| Background | `#001f3f` → `#FFD700` gradient | Page background |
| Text Primary | `#F5F5F5` | Main text |
| Text Secondary | `rgba(255,255,255,0.53)` | Muted text |
| Accent | `#A5C3FF` | Links, highlights |
| Gold | `#FFD700` | Championships, special |
| Success Green | `#28a745` | Positive stats |
| Danger Red | `#dc3545` | Negative stats |

### Background Gradient

```javascript
const backgroundStyle = {
  minHeight: '100vh',
  background: 'linear-gradient(135deg, #001f3f 0%, #FFD700 100%)',
  padding: '2rem',
};
```

### Inline Styles Pattern

This codebase primarily uses inline React styles rather than CSS classes:

```javascript
const containerStyle = {
  maxWidth: 900,
  margin: '0 auto',
  color: '#F5F5F5',
  fontFamily: 'system-ui, sans-serif',
};

const cardStyle = {
  background: 'rgba(0,0,0,0.35)',
  borderRadius: 12,
  padding: '1.5rem',
  marginBottom: '1rem',
};
```

### CSS Files

Minimal CSS is used for specific cases:
- `Home.css` - Custom scrollbar styling
- `TeamPage.css` - Graph-specific styles

---

## Page Component Pattern

Every page follows this structure:

```javascript
// src/pages/SomePage.jsx
import teams from '../data/teams.json';
import { useState } from 'react';

function SomePage() {
  // 1. State
  const [filter, setFilter] = useState('all');

  // 2. Data processing
  const filteredData = teams.filter(t => t.redraftActive);

  // 3. Style objects
  const containerStyle = {
    maxWidth: 900,
    margin: '0 auto',
    padding: '2rem',
    color: '#F5F5F5',
  };

  // 4. Render
  return (
    <div style={containerStyle}>
      {/* Content */}
    </div>
  );
}

export default SomePage;
```

---

## Common Component Patterns

### Card Component

```javascript
const Card = ({ children, style = {} }) => (
  <div style={{
    background: 'rgba(0,0,0,0.35)',
    borderRadius: 12,
    padding: '1.5rem',
    marginBottom: '1rem',
    ...style,
  }}>
    {children}
  </div>
);
```

### Stat Block

```javascript
const StatBlock = ({ label, value, subtext }) => (
  <div style={{ textAlign: 'center' }}>
    <div style={{ fontSize: 24, fontWeight: 700, color: '#FFD700' }}>
      {value}
    </div>
    <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.7)' }}>
      {label}
    </div>
    {subtext && (
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>
        {subtext}
      </div>
    )}
  </div>
);
```

### Toggle Button Group

```javascript
const ToggleGroup = ({ options, value, onChange }) => (
  <div style={{ display: 'flex', gap: 8 }}>
    {options.map(opt => (
      <button
        key={opt.value}
        onClick={() => onChange(opt.value)}
        style={{
          padding: '0.5rem 1rem',
          borderRadius: 6,
          border: 'none',
          cursor: 'pointer',
          background: value === opt.value ? '#FFD700' : 'rgba(255,255,255,0.1)',
          color: value === opt.value ? '#001f3f' : '#F5F5F5',
        }}
      >
        {opt.label}
      </button>
    ))}
  </div>
);
```

---

## Routing

Uses React Router with HashRouter (required for GitHub Pages):

```javascript
// App.jsx
import { HashRouter, Routes, Route } from 'react-router-dom';

function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/team/:teamId" element={<TeamPage />} />
        <Route path="/standings" element={<Standings />} />
        <Route path="/debug" element={<SleeperDebug />} />
      </Routes>
    </HashRouter>
  );
}
```

### Linking to Team Pages

```javascript
import { Link } from 'react-router-dom';

// Active owner - link to their page
{isActive(teamMap[result.teamId]) ? (
  <Link to={`/team/${result.teamId}`} style={{ color: '#A5C3FF' }}>
    {result.teamName}
  </Link>
) : (
  <span>{result.teamName}</span>
)}
```

---

## State Management

### Session Storage for UI State

```javascript
const [expanded, setExpanded] = useState(() => {
  const saved = sessionStorage.getItem('expandedCategories');
  return saved ? JSON.parse(saved) : {};
});

const toggle = (key) => {
  setExpanded(prev => {
    const next = { ...prev, [key]: !prev[key] };
    sessionStorage.setItem('expandedCategories', JSON.stringify(next));
    return next;
  });
};
```

### URL Params for Filters

```javascript
import { useParams, useSearchParams } from 'react-router-dom';

function TeamPage() {
  const { teamId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const filter = searchParams.get('filter') || 'both';
}
```

---

## Data Processing Patterns

### Build Team Map

```javascript
import teams from '../data/teams.json';

const teamMap = Object.fromEntries(
  teams.map(team => [team.id, team])
);

// Usage: teamMap['jeremy'].owner → "Jeremy"
```

### Calculate Owner Stats

```javascript
function calcOwnerStats(teamId, results) {
  const entries = results.filter(r => r.teamId === teamId);

  return {
    seasonsPlayed: entries.length,
    totalWins: entries.reduce((sum, e) => sum + (e.wins || 0), 0),
    totalLosses: entries.reduce((sum, e) => sum + (e.losses || 0), 0),
    championships: entries.filter(e => e.place === 1).length,
    avgFinish: entries.reduce((sum, e) => sum + e.place, 0) / entries.length,
  };
}
```

### Sort and Format Leaderboard

```javascript
const sortedOwners = owners
  .filter(o => o.seasonsPlayed >= minSeasons)
  .sort((a, b) => b.winPct - a.winPct)
  .slice(0, limit);
```

---

## Responsive Patterns

### Flexible Grid

```javascript
const gridStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1rem',
};

const gridItemStyle = {
  flex: '1 1 300px',  // Grow, shrink, min 300px
  minWidth: 0,
};
```

### Mobile-First Text

```javascript
const titleStyle = {
  fontSize: 'clamp(1.5rem, 4vw, 2.5rem)',
  fontWeight: 700,
};
```

---

## Emoji Usage

| Emoji | Meaning |
|-------|---------|
| 🥇🥈🥉 | 1st, 2nd, 3rd place |
| 💍 | Championship ring |
| 🐐 | GOAT (best average finish) |
| 📈 | Positive trend |
| 🔥 | Hot streak / playoff performer |
| 😬 | Underperformer |

---

## Adding a New Page

1. Create `src/pages/NewPage.jsx`:
   ```javascript
   function NewPage() {
     return (
       <div style={{ minHeight: '100vh', padding: '2rem' }}>
         <h1>New Page</h1>
       </div>
     );
   }
   export default NewPage;
   ```

2. Add route in `src/App.jsx`:
   ```javascript
   import NewPage from './pages/NewPage';

   <Route path="/new" element={<NewPage />} />
   ```

3. Add navigation link (when Header component exists):
   ```javascript
   <Link to="/new">New Page</Link>
   ```

---

## Future: Recharts Integration

Charts will use the Recharts library:

```javascript
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const ScoringChart = ({ data }) => (
  <ResponsiveContainer width="100%" height={300}>
    <LineChart data={data}>
      <XAxis dataKey="week" stroke="#F5F5F5" />
      <YAxis stroke="#F5F5F5" />
      <Tooltip
        contentStyle={{ background: '#001f3f', border: 'none' }}
        labelStyle={{ color: '#FFD700' }}
      />
      <Line
        type="monotone"
        dataKey="points"
        stroke="#FFD700"
        strokeWidth={2}
        dot={false}
      />
    </LineChart>
  </ResponsiveContainer>
);
```

---

## Testing

- **Unit tests**: Vitest for data processing functions
- **Component tests**: Testing Library for React components
- **E2E tests**: Playwright for full user flows

```bash
npm run test        # Run unit tests
npm run test:e2e    # Run Playwright tests
```
