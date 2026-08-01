import { NavLink, Route, Routes } from 'react-router-dom';
import { SeleneProvider, useSelene } from './lib/DataContext';
import Today from './pages/Today';
import Trends from './pages/Trends';
import Insights from './pages/Insights';
import Report from './pages/Report';
import Checkin from './pages/Checkin';

const tabs = [
  {
    to: '/',
    label: 'Today',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    to: '/trends',
    label: 'Trends',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M4 17l4.5-5 3.5 3 4-6 4 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    to: '/insights',
    label: 'Insights',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path
          d="M12 4a6 6 0 014 10.5c-.8.7-1.3 1.5-1.5 2.5h-5c-.2-1-.7-1.8-1.5-2.5A6 6 0 0112 4z"
          strokeLinejoin="round"
        />
        <path d="M10 20h4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    to: '/report',
    label: 'Report',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M7 3.5h7l3.5 3.5v13.5h-10.5z" strokeLinejoin="round" />
        <path d="M9.5 12h5M9.5 15.5h5" strokeLinecap="round" />
      </svg>
    ),
  },
];

function SourceBadge() {
  const selene = useSelene();
  if (!selene) return null;
  return (
    <div className={`source-badge ${selene.data.source === 'medplum' ? 'live' : ''}`}>
      {selene.data.source === 'medplum' ? 'Live · Medplum FHIR' : 'Demo data'}
    </div>
  );
}

export default function App() {
  return (
    <SeleneProvider>
      <div className="stage">
        <div className="device">
          <SourceBadge />
          <div className="screen">
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/trends" element={<Trends />} />
              <Route path="/insights" element={<Insights />} />
              <Route path="/report" element={<Report />} />
              <Route path="/checkin" element={<Checkin />} />
            </Routes>
          </div>
          <nav className="tabbar">
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) => (isActive ? 'active' : '')}
              >
                {t.icon}
                {t.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
    </SeleneProvider>
  );
}
