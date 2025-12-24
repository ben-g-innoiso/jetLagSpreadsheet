// File: src/App.jsx
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { LiveUpdatesProvider } from './data/LiveUpdatesContext';
import Home from './pages/Home';
import TeamPage from './pages/TeamPage';
import ScrollToTop from './components/ScrollToTop';
import Header from './components/Header';
import Standings from './pages/Standings';
import SleeperDebug from './pages/SleeperDebug';
import Compare from './pages/Compare';
import Analytics from './pages/Analytics';
import History from './pages/History';
import Simulator from './pages/Simulator';
import LiveDashboard from './pages/LiveDashboard';
import Teams from './pages/Teams';
import PlayerPage from './pages/PlayerPage';
import Drafts from './pages/Drafts';

function App() {
  return (
    <LiveUpdatesProvider autoRefresh={true} refreshInterval={300000}>
      <Router>
        <Header />
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/team/:teamId" element={<TeamPage />} />
          <Route path="/player/:playerId" element={<PlayerPage />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/history" element={<History />} />
          <Route path="/simulator" element={<Simulator />} />
          <Route path="/live" element={<LiveDashboard />} />
          <Route path="/debug" element={<SleeperDebug />} />
          <Route path="/standings" element={<Standings />} />
          <Route path="/drafts" element={<Drafts />} />
        </Routes>
      </Router>
    </LiveUpdatesProvider>
  );
}

export default App;
