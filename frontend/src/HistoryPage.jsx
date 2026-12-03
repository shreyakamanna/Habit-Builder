import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, ChevronRight, Clock3, LoaderCircle, RotateCcw } from 'lucide-react'
import { useAuth } from './AuthContext.jsx'
import { getStudyHistory, recordRevisionActivity } from './lib/profileApi.js'
import { getPlaceholderRevisionPack, dateFromKey } from './studyData.js'
import RevisionFlow from './RevisionFlow.jsx'

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'

function dayLabel(key, options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  return dateFromKey(key).toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' })
}

function minutes(seconds) {
  const total = Math.round((seconds || 0) / 60)
  if (!total) return '0 min'
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return hours ? `${hours} hr${hours === 1 ? '' : 's'}${rest ? ` ${rest} min` : ''}` : `${total} min`
}

function StatusPill({ status }) {
  const label = status === 'completed' ? 'Completed' : status === 'missed' ? 'Missed' : 'Today'
  return <span className={`history-status ${status}`}>{label}</span>
}

function HistoryList({ days, onOpenDay }) {
  const completed = days.filter((day) => day.status === 'completed').length
  return <>
    <div className="history-overview"><div><span className="history-overview-number">{completed}</span><span>study days</span></div><div><span className="history-overview-number">{days.length}</span><span>days tracked</span></div></div>
    <div className="history-list">{days.map((day) => {
      const done = day.sessions.filter((session) => session.status === 'completed')
      const preview = done.slice(0, 2).map((session) => `${session.subject} · ${session.topic}`)
      return <button type="button" key={day.date} className={`history-row ${day.status}`} onClick={() => onOpenDay(day.date)}>
        <span className="history-date"><strong>{dayLabel(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><small>{dayLabel(day.date, { weekday: 'long' })}</small></span>
        <span className="history-summary">{preview.length ? <>{preview.map((item) => <small key={item}>{item}</small>)}{done.length > preview.length && <small className="history-more">+ {done.length - preview.length} more session{done.length - preview.length > 1 ? 's' : ''}</small>}</> : <small>{day.status === 'today' ? 'No completed session yet' : day.sessions.length ? 'No completed session' : 'No study sessions'}</small>}</span>
        <span className="history-duration"><Clock3 size={13} />{minutes(day.total_seconds)}</span>
        <StatusPill status={day.status} /><ChevronRight className="history-chevron" size={17} />
      </button>
    })}</div>
  </>
}

function DayDetail({ day, onBack, onRevise }) {
  const completed = day.sessions.filter((session) => session.status === 'completed')
  const incomplete = day.sessions.filter((session) => session.status !== 'completed')
  const revisionCount = day.sessions.reduce((sum, session) => sum + session.revision_activity.length, 0)
  return <section className="history-detail">
    <button type="button" className="text-back" onClick={onBack}><ArrowLeft size={16} /> All days</button>
    <div className="detail-heading"><div><p className="eyebrow">DAY SUMMARY</p><h2>{dayLabel(day.date)}</h2></div><StatusPill status={day.status} /></div>
    <div className="detail-stats"><div><strong>{minutes(day.total_seconds)}</strong><span>study time</span></div><div><strong>{day.completed_sessions}</strong><span>completed session{day.completed_sessions === 1 ? '' : 's'}</span></div><div><strong>{revisionCount}</strong><span>revision activit{revisionCount === 1 ? 'y' : 'ies'}</span></div></div>
    {completed.length > 0 ? <section className="detail-section"><div className="detail-section-heading"><h3>Completed sessions</h3></div>{completed.map((session) => <article key={session.id} className="history-session"><span className="history-session-check"><Check size={16} /></span><div className="history-session-main"><strong>{session.subject}</strong><span>{session.topic}</span><small>{minutes(session.elapsed_seconds)} focused</small>
      {session.revision_activity.length > 0 && <div className="revision-log">{session.revision_activity.map((activity) => <div key={activity.id}><span>{activity.activity_type === 'flashcards' ? 'Flashcards' : 'Quiz'}</span><small>{activity.activity_type === 'flashcards' ? `${activity.details.cards_viewed ?? 0} cards reviewed` : activity.details.graded_questions ? `${activity.details.correct_answers ?? 0}/${activity.details.graded_questions} graded correct` : `${activity.details.questions_answered ?? 0} questions answered · awaiting verified answer key`}</small></div>)}</div>}
      </div><button className="secondary-button history-revise" type="button" onClick={() => onRevise(session)}>Revise</button></article>)}</section> : <div className="history-empty-day"><p>{day.status === 'today' ? 'Your day is still in progress.' : 'No completed study sessions were recorded for this day.'}</p>{incomplete.length === 0 && <span>Completed study time will appear here.</span>}</div>}
    {incomplete.length > 0 && <section className="detail-section incomplete-section"><div className="detail-section-heading"><h3>Incomplete sessions</h3><span>Do not count toward a study day</span></div>{incomplete.map((session) => <article key={session.id} className="history-session incomplete-session"><span className="incomplete-mark">·</span><div className="history-session-main"><strong>{session.subject}</strong><span>{session.topic}</span><small>{minutes(session.elapsed_seconds)} recorded · stopped before completion</small></div><span className="incomplete-label">Incomplete</span></article>)}</section>}
  </section>
}

export default function HistoryPage() {
  const { session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const selectedDate = location.pathname.match(/^\/days\/(\d{4}-\d{2}-\d{2})$/)?.[1] || ''
  const [history, setHistory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revisionSession, setRevisionSession] = useState(null)
  const day = useMemo(() => history?.days.find((entry) => entry.date === selectedDate), [history, selectedDate])

  useEffect(() => {
    let active = true
    getStudyHistory(session, timezone()).then((data) => { if (active) setHistory(data) }).catch((loadError) => { if (active) setError(loadError.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [session])

  async function saveRevision(sourceSessionId, activity) {
    await recordRevisionActivity(session, sourceSessionId, activity)
    try { setHistory(await getStudyHistory(session, timezone())) } catch { /* The revision itself was saved; the history can refresh on the next visit. */ }
  }

  if (loading) return <section className="study-loading"><LoaderCircle size={23} className="spin" /><span>Loading your study history…</span></section>
  if (error) return <section className="history-error"><p className="form-message error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={() => window.location.reload()}><RotateCcw size={15} /> Try again</button></section>
  if (!history) return null

  if (revisionSession) return <RevisionFlow pack={getPlaceholderRevisionPack(revisionSession.subject, revisionSession.topic)} sourceSessionId={revisionSession.id} onRecord={saveRevision} onHome={() => setRevisionSession(null)} backLabel="Day summary" returnLabel="Day summary" />
  if (selectedDate) {
    if (!day) return <section className="history-error"><p>This date is outside your study history.</p><button type="button" className="secondary-button" onClick={() => navigate('/days')}>Back to My Days</button></section>
    return <DayDetail day={day} onBack={() => navigate('/days')} onRevise={setRevisionSession} />
  }
  return <HistoryList days={history.days} onOpenDay={(date) => navigate(`/days/${date}`)} />
}
