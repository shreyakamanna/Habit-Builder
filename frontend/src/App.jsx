import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { BookOpen, CalendarDays, Home, Menu, Sparkles, Trophy, UserRound } from 'lucide-react'
import AuthScreen from './AuthScreen.jsx'
import { useAuth } from './AuthContext.jsx'
import ProfilePage from './ProfilePage.jsx'
import StudyHome from './StudyHome.jsx'
import HistoryPage from './HistoryPage.jsx'
import LeaderboardPage from './LeaderboardPage.jsx'

const navigation = [
  { label: 'Home', path: '/', Icon: Home },
  { label: 'My Days', path: '/days', Icon: CalendarDays },
  { label: 'Leaderboard', path: '/leaderboard', Icon: Trophy },
  { label: 'Profile', path: '/profile', Icon: UserRound },
]

const pageCopy = {
  '/': { eyebrow: 'YOUR STUDY SPACE', title: 'A little progress, every day.', description: 'Build a steady study habit one focused session at a time.', Icon: BookOpen },
  '/days': { eyebrow: 'YOUR JOURNEY', title: 'My Days', description: 'Your study days, sessions, and topics in one place.', Icon: CalendarDays },
  '/leaderboard': { eyebrow: 'YOUR GRADE', title: 'Leaderboard', description: 'A private-by-default space to see how your study streak compares.', Icon: Trophy },
  '/profile': { eyebrow: 'YOUR ACCOUNT', title: 'Profile', description: 'Your preferences and account settings.', Icon: UserRound },
}

function PageContent() {
  const location = useLocation()
  const { session, loading, configured } = useAuth()
  const page = location.pathname.startsWith('/days') ? pageCopy['/days'] : pageCopy[location.pathname] ?? pageCopy['/']
  const Icon = page.Icon

  if (loading) return <main className="auth-page"><div className="auth-card loading-card">Loading your study space…</div></main>
  if (!session) return <AuthScreen configured={configured} />

  return (
    <main className="main-content">
      <div className="mobile-topbar">
        <a className="brand-mark" href="/" aria-label="Study Companion home"><BookOpen size={19} strokeWidth={2.2} /></a>
        <span>Study Companion</span>
        <button className="icon-button" aria-label="Menu"><Menu size={20} /></button>
      </div>
      <div className={`page-wrap${location.pathname === '/' ? ' home-page-wrap' : ''}`}>
        {location.pathname !== '/' && <header className="page-header">
          <div>
            <p className="eyebrow">{page.eyebrow}</p>
            <h1>{page.title}</h1>
            <p className="lead">{page.description}</p>
          </div>
          <div className="avatar-placeholder" aria-hidden="true"><UserRound size={20} /></div>
        </header>}

        {location.pathname.startsWith('/days') ? <HistoryPage /> : location.pathname === '/leaderboard' ? <LeaderboardPage /> : location.pathname === '/profile' ? <ProfilePage /> : location.pathname === '/' ? <StudyHome /> : (
          <section className="empty-panel">
            <div className="empty-icon"><Icon size={22} /></div>
            <h2>{location.pathname === '/profile' ? 'Your profile is coming together' : 'Your space is ready'}</h2>
            <p>This section will be connected as we build the next product phases.</p>
          </section>
        )}

        <footer className="page-footer"><span className="footer-dot" />Small steps count.</footer>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/">
          <span className="brand-mark"><BookOpen size={20} strokeWidth={2.2} /></span>
          <span>Study Companion</span>
        </a>
        <p className="nav-label">MENU</p>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ label, path, Icon }) => (
            <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon size={19} strokeWidth={1.9} /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note"><Sparkles className="note-spark" size={17} /><p>Consistency grows<br />one day at a time.</p></div>
        <div className="sidebar-bottom">STUDY / TRACK / REPEAT</div>
      </aside>
      <Routes>
        <Route path="*" element={<PageContent />} />
      </Routes>
      <nav className="bottom-nav" aria-label="Main navigation">
        {navigation.map(({ label, path, Icon }) => (
          <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `bottom-link${isActive ? ' active' : ''}`}>
            <Icon size={20} strokeWidth={1.9} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
