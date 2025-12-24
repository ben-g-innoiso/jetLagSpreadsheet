// src/components/Header.jsx
// Navigation header for the site

import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import LiveStatus from './LiveStatus';

const navLinks = [
  { path: '/', label: 'Leaderboard' },
  { path: '/teams', label: 'Teams' },
  { path: '/standings', label: 'Standings' },
  { path: '/drafts', label: 'Drafts' },
  { path: '/compare', label: 'Compare' },
  { path: '/analytics', label: 'Analytics' },
  { path: '/history', label: 'History' },
  { path: '/simulator', label: 'Simulator' },
  { path: '/live', label: 'Live', highlight: true },
];

function Header() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const headerStyle = {
    position: 'sticky',
    top: 0,
    zIndex: 100,
    background: 'rgba(0, 31, 63, 0.95)',
    backdropFilter: 'blur(10px)',
    borderBottom: '1px solid rgba(255, 215, 0, 0.2)',
    padding: '0 1rem',
  };

  const containerStyle = {
    maxWidth: 1400,
    margin: '0 auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 60,
  };

  const logoStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    textDecoration: 'none',
    color: '#FFD700',
    fontWeight: 700,
    fontSize: 18,
  };

  const navStyle = {
    display: 'flex',
    gap: '0.25rem',
  };

  const linkStyle = (active, highlight = false) => ({
    padding: '0.75rem 1rem',
    borderRadius: 6,
    textDecoration: 'none',
    color: active ? '#001f3f' : highlight ? '#28a745' : '#F5F5F5',
    background: active ? '#FFD700' : highlight ? 'rgba(40,167,69,0.15)' : 'transparent',
    fontWeight: active || highlight ? 600 : 400,
    fontSize: 14,
    transition: 'all 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
  });

  const mobileButtonStyle = {
    display: 'none',
    background: 'none',
    border: 'none',
    color: '#F5F5F5',
    fontSize: 24,
    cursor: 'pointer',
    padding: '0.75rem',
    minHeight: 44,
    minWidth: 44,
  };

  const mobileNavStyle = {
    display: mobileOpen ? 'flex' : 'none',
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    background: 'rgba(0, 31, 63, 0.98)',
    flexDirection: 'column',
    padding: '1rem',
    gap: '0.5rem',
    borderBottom: '1px solid rgba(255, 215, 0, 0.2)',
  };

  return (
    <header style={headerStyle}>
      <div style={containerStyle}>
        <Link to="/" style={logoStyle}>
          <span style={{ fontSize: 24 }}>🏈</span>
          <span>JetLag League</span>
        </Link>

        {/* Desktop nav */}
        <nav style={navStyle} className="desktop-nav">
          {navLinks.map(link => (
            <Link
              key={link.path}
              to={link.path}
              style={linkStyle(isActive(link.path), link.highlight)}
            >
              {link.highlight && (
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: '#28a745',
                    animation: 'pulse 2s infinite',
                  }}
                />
              )}
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Mobile menu button */}
        <button
          style={mobileButtonStyle}
          className="mobile-menu-btn"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile nav */}
      <nav style={mobileNavStyle} className="mobile-nav">
        {navLinks.map(link => (
          <Link
            key={link.path}
            to={link.path}
            style={{
              ...linkStyle(isActive(link.path), link.highlight),
              justifyContent: 'center',
            }}
            onClick={() => setMobileOpen(false)}
          >
            {link.highlight && (
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: '#28a745',
                  animation: 'pulse 2s infinite',
                }}
              />
            )}
            {link.label}
          </Link>
        ))}
      </nav>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        @media (max-width: 640px) {
          .desktop-nav { display: none !important; }
          .mobile-menu-btn { display: block !important; }
        }
        @media (min-width: 641px) {
          .mobile-nav { display: none !important; }
        }
      `}</style>
    </header>
  );
}

export default Header;
