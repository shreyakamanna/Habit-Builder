import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Clock3, Flame, LoaderCircle, Pause, Play, RotateCcw, Square, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { getActiveSession, getHome, sessionAction, startStudySession } from './lib/profileApi.js'
import RevisionFlow from './RevisionFlow.jsx'
import { dateFromKey, dateKey, getPlaceholderRevisionPack, topicCatalog } from './studyData.js'

const durations = [15, 30, 60]
const currentTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'

function formatTime(seconds) {
  const safe = Math.max(0, seconds)
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

function WeekStrip({ home, onOpenDay }) {
  const days = useMemo(() => {
    if (!home) return []
    const start = dateFromKey(home.week_start)
    const complete = new Set(home.completed_days)
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start)
      day.setUTCDate(day.getUTCDate() + index)
      const key = dateKey(day)
      const today = key === home.today
      const future = key > home.today
      const beforeJoined = key < home.joined_date
      return { key, day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index], date: day.getUTCDate(), today, future, beforeJoined, complete: complete.has(key), missed: !today && !future && !beforeJoined && !complete.has(key) }
    })
  }, [home])

  return <section className="week-card" aria-label="Study progress this week">
    <div className="section-heading"><div><p className="eyebrow">YOUR WEEK</p><h2>Show up, one day at a time</h2></div><span className="week-count">{days.filter((day) => day.complete).length} of 7 days</span></div>
    <div className="week-strip">{days.map((day) => <button key={day.key} type="button" disabled={!day.complete || day.today} onClick={() => onOpenDay(day.key)} className={`week-day${day.complete ? ' complete' : ''}${day.missed ? ' missed' : ''}${day.today ? ' today' : ''}${day.future ? ' future' : ''}`} aria-label={`${day.day}, ${day.date}${day.complete ? ', completed study day' : day.missed ? ', missed' : day.today ? ', today' : ', upcoming'}`}>
      <span className="week-day-label">{day.day}</span><span className="week-day-circle">{day.complete ? <Check size={16} strokeWidth={2.5} /> : day.date}</span>
    </button>)}</div>
  </section>
}

function StreakCard({ home }) {
  const streak = home?.current_streak || 0
  const progress = streak % 5
  return <section className="streak-card" aria-label="Study streak progress">
    <div className="streak-icon"><Flame size={20} fill="currentColor" /></div>
    <div className="streak-main"><div className="streak-topline"><strong>{streak} day{streak === 1 ? '' : 's'}</strong><span>current streak</span></div><div className="streak-progress-copy">{progress}/5 days towards a point</div><div className="streak-track"><span style={{ width: `${progress * 20}%` }} /></div></div>
  </section>
}

function SessionTimer({ session, onPause, onResume, onStop, onFinish, busy, error }) {
  const [elapsed, setElapsed] = useState(session.elapsed_now ?? session.elapsed_seconds ?? 0)
  const anchor = useRef(Date.now())
  const completing = useRef(false)
  const remaining = Math.max(0, (session.duration_seconds || 0) - elapsed)

  useEffect(() => {
    setElapsed(session.elapsed_now ?? session.elapsed_seconds ?? 0)
    anchor.current = Date.now()
    completing.current = false
  }, [session.id, session.status, session.elapsed_now, session.elapsed_seconds])

  useEffect(() => {
    if (session.status !== 'active') return undefined
    const tick = () => {
      const base = session.elapsed_now ?? session.elapsed_seconds ?? 0
      const next = Math.min(session.duration_seconds, base + Math.floor((Date.now() - anchor.current) / 1000))
      setElapsed(next)
      if (next >= session.duration_seconds && !completing.current) {
        completing.current = true
        Promise.resolve(onFinish()).then((complete) => { if (!complete) completing.current = false })
      }
    }
    const timer = window.setInterval(tick, 250)
    tick()
    return () => window.clearInterval(timer)
  }, [session, onFinish])

  const secondsLeft = Math.max(0, session.duration_seconds - elapsed)
  const progress = Math.min(1, elapsed / session.duration_seconds)
  return <section className="timer-screen">
    <div className="timer-heading"><button className="text-back" type="button" onClick={onStop}><ArrowLeft size={16} /> Study session</button><p className="eyebrow">FOCUS TIME</p><h2>{session.subject}</h2><p>{session.topic}</p></div>
    <div className="timer-ring" style={{ '--timer-progress': `${progress * 100}%` }}><div><span className="timer-time" aria-live="polite">{formatTime(secondsLeft)}</span><span className="timer-caption">{session.status === 'paused' ? 'PAUSED' : 'REMAINING'}</span></div></div>
    <p className="timer-duration"><Clock3 size={15} /> {Math.round(session.duration_seconds / 60)} minute focus session</p>
    {error && <p className="form-message error timer-error" role="alert">{error}</p>}
    <div className="timer-actions">{session.status === 'paused' ? <button type="button" className="primary-button" disabled={busy} onClick={onResume}><Play size={17} fill="currentColor" /> Resume</button> : <button type="button" className="secondary-button" disabled={busy} onClick={onPause}><Pause size={17} /> Pause</button>}<button type="button" className="text-stop" disabled={busy} onClick={onStop}><Square size={15} /> Stop session</button></div>
  </section>
}

export default function StudyHome() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [home, setHome] = useState(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState('dashboard')
  const [selectedSubject, setSelectedSubject] = useState('')
  const [selectedTopic, setSelectedTopic] = useState('')
  const [selectedDuration, setSelectedDuration] = useState(null)
  const [activeSession, setActiveSession] = useState(null)
  const [completedSession, setCompletedSession] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const loadHome = useCallback(async () => {
    const data = await getHome(session, currentTimezone())
    setHome(data)
    return data
  }, [session])

  useEffect(() => {
    let mounted = true
    Promise.all([getHome(session, currentTimezone()), getActiveSession(session)]).then(([homeData, active]) => {
      if (!mounted) return
      setHome(homeData)
      if (active) {
        setActiveSession(active)
        setPage('timer')
      }
    }).catch((loadError) => { if (mounted) setError(loadError.message) }).finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [session])

  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(''), 3600)
    return () => window.clearTimeout(timeout)
  }, [toast])

  function backToDashboard() {
    setError('')
    setSelectedSubject('')
    setSelectedTopic('')
    setSelectedDuration(null)
    setPage('dashboard')
  }

  async function start() {
    setBusy(true)
    setError('')
    try {
      const created = await startStudySession(session, { subject: selectedSubject, topic: selectedTopic, duration_minutes: selectedDuration, timezone: currentTimezone() })
      const next = { ...created, elapsed_now: 0 }
      setActiveSession(next)
      setPage('timer')
    } catch (startError) { setError(startError.message) } finally { setBusy(false) }
  }

  async function transition(action) {
    if (!activeSession) return
    setBusy(true)
    setError('')
    try {
      const updated = await sessionAction(session, activeSession.id, action)
      if (action === 'stop') {
        setActiveSession(null)
        backToDashboard()
      } else {
        setActiveSession({ ...updated, elapsed_now: updated.elapsed_seconds })
      }
    } catch (actionError) { setError(actionError.message) } finally { setBusy(false) }
  }

  const finish = useCallback(async () => {
    if (!activeSession || busy) return
    setBusy(true)
    setError('')
    try {
      const finished = await sessionAction(session, activeSession.id, 'complete')
      setCompletedSession(finished)
      setActiveSession(null)
      setPage('complete')
      await loadHome()
      return true
    } catch (finishError) {
      setError(finishError.message)
      return false
    } finally { setBusy(false) }
  }, [activeSession, busy, session, loadHome])

  async function stop() {
    if (!window.confirm('Stop this session? It will be saved as incomplete and will not count as a study day.')) return
    await transition('stop')
  }

  if (loading) return <section className="study-loading"><LoaderCircle size={23} className="spin" /><span>Getting your study space ready…</span></section>
  if (!home) return <section className="study-error"><h2>Home could not load</h2><p>{error || 'Please refresh and try again.'}</p><button className="secondary-button" type="button" onClick={() => window.location.reload()}><RotateCcw size={15} /> Refresh</button></section>

  return <div className="study-home">
    {page === 'dashboard' && <>
      <div className="home-greeting"><p className="eyebrow">YOUR STUDY SPACE</p><h1>Hi, {home.profile.full_name.split(' ')[0]}</h1><p>What would you like to study today?</p></div>
      <WeekStrip home={home} onOpenDay={(day) => navigate(`/days/${day}`)} />
      <StreakCard home={home} />
      <section className="subjects-section"><div className="section-heading"><div><p className="eyebrow">YOUR SUBJECTS</p><h2>Choose a subject</h2></div></div><div className="subject-list">{home.profile.subjects.map((subject) => <button type="button" key={subject} className="subject-row" onClick={() => { setSelectedSubject(subject); setPage('topics'); setError('') }}><span className="subject-symbol">{subject.slice(0, 1)}</span><span className="subject-row-name">{subject}</span><span className="subject-row-meta">Choose a topic</span><ChevronRight size={18} /></button>)}</div></section>
      {home.recent_sessions.length > 0 && <section className="recent-activity"><div className="section-heading"><div><p className="eyebrow">RECENTLY STUDIED</p><h2>Keep your rhythm</h2></div></div><div className="recent-list">{home.recent_sessions.slice(0, 3).map((item) => <div className="recent-row" key={item.id}><span className="recent-check"><Check size={14} /></span><span className="recent-detail"><strong>{item.subject}</strong><small>{item.topic}</small></span><span className="recent-minutes">{Math.round(item.duration_seconds / 60)} min</span></div>)}</div></section>}
    </>}

    {page === 'topics' && <section className="journey-panel"><button type="button" className="text-back" onClick={backToDashboard}><ArrowLeft size={16} /> Home</button><p className="eyebrow">{selectedSubject.toUpperCase()}</p><h1>Choose a topic</h1><p className="journey-lead">Pick one thing to focus on in this session.</p><div className="topic-list">{(topicCatalog[selectedSubject] || []).map((topic) => <button type="button" key={topic} onClick={() => { setSelectedTopic(topic); setPage('duration') }} className="topic-row"><span>{topic}</span><ChevronRight size={17} /></button>)}</div></section>}

    {page === 'duration' && <section className="journey-panel duration-panel"><button type="button" className="text-back" onClick={() => setPage('topics')}><ArrowLeft size={16} /> Topics</button><p className="eyebrow">{selectedSubject.toUpperCase()}</p><h1>{selectedTopic}</h1><p className="journey-lead">Choose how long you want to focus.</p><div className="duration-options">{durations.map((minutes) => <button type="button" key={minutes} className={`duration-option${selectedDuration === minutes ? ' selected' : ''}`} aria-pressed={selectedDuration === minutes} onClick={() => setSelectedDuration(minutes)}><Clock3 size={17} /><strong>{minutes}</strong><span>minutes</span></button>)}</div>{error && <p className="form-message error" role="alert">{error}</p>}<button type="button" className="primary-button start-button" disabled={!selectedDuration || busy} onClick={start}>{busy ? <><LoaderCircle size={16} className="spin" /> Starting…</> : <><Play size={16} fill="currentColor" /> Start session</>}</button></section>}

    {page === 'timer' && activeSession && <SessionTimer session={activeSession} busy={busy} error={error} onPause={() => transition('pause')} onResume={() => transition('resume')} onStop={stop} onFinish={finish} />}

    {page === 'complete' && completedSession && <section className="completion-panel"><div className="completion-check"><Check size={28} strokeWidth={2.5} /></div><p className="eyebrow">SESSION COMPLETE</p><h1>Well done. You showed up.</h1><p className="completion-message">You spent {Math.round(completedSession.duration_seconds / 60)} focused minutes on <strong>{completedSession.topic}</strong> in {completedSession.subject}.</p><button type="button" className="primary-button revise-button" onClick={() => setPage('revision')}>Revise <ChevronRight size={17} /></button><button type="button" className="rest-button" onClick={() => { setCompletedSession(null); backToDashboard() }}>Rest</button></section>}

    {page === 'revision' && completedSession && <RevisionFlow pack={getPlaceholderRevisionPack(completedSession.subject, completedSession.topic)} onHome={() => { setCompletedSession(null); backToDashboard() }} />}

    {toast && <div className="study-toast" role="status">{toast}<button type="button" onClick={() => setToast('')} aria-label="Dismiss"><X size={15} /></button></div>}
  </div>
}
