import { useEffect, useState } from 'react'
import { EyeOff, Flame, LoaderCircle, Trophy } from 'lucide-react'
import { useAuth } from './AuthContext.jsx'
import { getLeaderboard } from './lib/profileApi.js'

export default function LeaderboardPage() {
  const { session } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getLeaderboard(session).then((result) => { if (active) setData(result) }).catch((loadError) => { if (active) setError(loadError.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [session])

  if (loading) return <section className="study-loading"><LoaderCircle size={23} className="spin" /><span>Loading your grade leaderboard…</span></section>
  if (error || !data) return <section className="leaderboard-error"><p className="form-message error" role="alert">{error || 'The leaderboard is unavailable.'}</p><button type="button" className="secondary-button" onClick={() => window.location.reload()}>Try again</button></section>

  const ownRank = data.entries.find((entry) => entry.is_self)?.rank
  return <section className="leaderboard-panel">
    <div className="leaderboard-summary"><div className="leaderboard-trophy"><Trophy size={20} /></div><div><p className="eyebrow">YOUR GRADE</p><h2>Class {data.grade}</h2></div><div className="your-rank"><span>Your rank</span><strong>#{ownRank ?? '—'}</strong></div></div>
    <div className={`leaderboard-visibility ${data.leaderboard_visible ? 'visible' : 'private'}`}>{data.leaderboard_visible ? <><Trophy size={15} /><span>You’re visible to students in your grade.</span></> : <><EyeOff size={15} /><span>Your entry is private to you. Change this in Profile settings.</span></>}</div>
    <div className="leaderboard-columns"><span>RANK</span><span>STUDENT</span><span>POINTS</span><span>STREAK</span></div>
    <div className="leaderboard-rows">{data.entries.map((entry) => <div key={entry.username} className={`leaderboard-row${entry.is_self ? ' own-row' : ''}`} aria-current={entry.is_self ? 'true' : undefined}>
      <span className="leaderboard-rank">{entry.rank === 1 ? <span className="top-rank"><Trophy size={14} /> 1</span> : entry.rank}</span>
      <span className="leaderboard-name">{entry.username}{entry.is_self && <small>YOU</small>}</span>
      <strong className="leaderboard-points">{entry.points}</strong>
      <span className="leaderboard-streak"><Flame size={14} />{entry.current_streak}</span>
    </div>)}</div>
    <div className="leaderboard-footnote"><span>{data.tie_breaker}</span><span>Only usernames, points, and current streaks are shown.</span></div>
  </section>
}
