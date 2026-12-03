import { useEffect, useState } from 'react'
import { Check, Eye, EyeOff, Flame, LoaderCircle, LogOut, Save } from 'lucide-react'
import { useAuth } from './AuthContext'
import { supabase } from './lib/supabase'
import { getProfile, getProgress, saveProfile } from './lib/profileApi'

const subjectsFor = (grade) => Number(grade) <= 10
  ? ['Mathematics', 'Science', 'English', 'Social Science']
  : ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English']

export default function ProfilePage() {
  const { session } = useAuth()
  const [profile, setProfile] = useState(null)
  const [progress, setProgress] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getProfile(session), getProgress(session)]).then(([data, stats]) => {
      if (!active) return
      setProfile(data)
      setProgress(stats)
      setForm({ full_name: data.full_name, username: data.username, grade: String(data.grade), subjects: data.subjects || [], leaderboard_visible: data.leaderboard_visible })
      }).catch((loadError) => { if (active) setError(loadError.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [session])

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setError('')
    setNotice('')
  }

  function changeGrade(value) {
    const allowed = subjectsFor(value)
    setForm((current) => ({ ...current, grade: value, subjects: current.subjects.filter((subject) => allowed.includes(subject)) }))
  }

  function toggleSubject(subject) {
    setForm((current) => ({ ...current, subjects: current.subjects.includes(subject) ? current.subjects.filter((item) => item !== subject) : [...current.subjects, subject] }))
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!/^@[A-Za-z0-9_]{3,20}$/.test(form.username)) return setError('Username must start with @ and contain 3-20 letters, numbers, or underscores.')
    if (!form.subjects.length) return setError('Choose at least one subject.')
    setSaving(true)
    try {
      const updated = await saveProfile(session, { ...form, grade: Number(form.grade) })
      setProfile(updated)
      setForm({ ...form, grade: String(updated.grade) })
      setNotice('Your profile is saved.')
    } catch (saveError) { setError(saveError.message) } finally { setSaving(false) }
  }

  async function signOut() { await supabase.auth.signOut() }

  if (loading) return <section className="profile-state"><LoaderCircle size={22} className="spin" /><p>Loading your profile…</p></section>
  if (!form) return <section className="profile-state"><h2>Your profile could not be loaded</h2><p>{error}</p><button type="button" className="secondary-button" onClick={signOut}>Sign out</button></section>

  const subjectOptions = subjectsFor(form.grade)
  return (
    <div className="profile-layout">
      <form className="profile-card" onSubmit={submit}>
        <div className="profile-card-heading"><div><p className="eyebrow">PRIVATE ACCOUNT DETAILS</p><h2>Your profile</h2><p>Keep your details and study preferences up to date.</p></div><div className="profile-avatar">{(profile?.full_name || '?').trim().slice(0, 1).toUpperCase()}</div></div>
        <div className="profile-progress"><div><strong>{progress.total_study_days}</strong><span>Study days</span></div><div><strong>{progress.total_points}</strong><span>Points</span></div><div><strong><Flame size={14} fill="currentColor" /> {progress.current_streak}</strong><span>Current streak</span></div></div>
        <p className="points-explainer">Every five consecutive completed study days add one point. Missed days reset your streak; earned points stay.</p>
        <div className="profile-fields">
          <label>Full name<input autoComplete="name" maxLength="80" required value={form.full_name} onChange={(event) => update('full_name', event.target.value)} /></label>
          <label>Username<div className="input-prefix"><span>@</span><input maxLength="20" required value={form.username.startsWith('@') ? form.username.slice(1) : form.username} onChange={(event) => update('username', `@${event.target.value.replace(/^@/, '')}`)} /></div><small>Your username is the only profile detail shown on the leaderboard.</small></label>
          <label>Class<div className="select-wrap"><select value={form.grade} onChange={(event) => changeGrade(event.target.value)}>{[9, 10, 11, 12].map((grade) => <option key={grade} value={grade}>Class {grade}</option>)}</select></div></label>
          <fieldset className="subject-fieldset"><legend>Study subjects</legend><p>Your preferences can be changed any time.</p><div className="subject-options">{subjectOptions.map((subject) => <button type="button" key={subject} onClick={() => toggleSubject(subject)} className={`subject-chip${form.subjects.includes(subject) ? ' selected' : ''}`} aria-pressed={form.subjects.includes(subject)}>{form.subjects.includes(subject) && <Check size={14} />}{subject}</button>)}</div></fieldset>
        </div>
        <div className="visibility-setting"><div className="visibility-icon">{form.leaderboard_visible ? <Eye size={19} /> : <EyeOff size={19} />}</div><div className="visibility-copy"><strong>Show me on my grade leaderboard</strong><span>{form.leaderboard_visible ? 'Your username, points, and streak can appear.' : 'You are hidden from the leaderboard.'}</span></div><label className="switch"><input type="checkbox" checked={form.leaderboard_visible} onChange={(event) => update('leaderboard_visible', event.target.checked)} /><span /></label></div>
        {error && <p className="form-message error" role="alert">{error}</p>}
        {notice && <p className="form-message notice" role="status">{notice}</p>}
        <div className="profile-actions"><button type="submit" className="primary-button" disabled={saving}>{saving ? <><LoaderCircle size={17} className="spin" /> Saving…</> : <><Save size={17} /> Save changes</>}</button><button type="button" className="secondary-button signout-button" onClick={signOut}><LogOut size={16} /> Sign out</button></div>
      </form>
      <aside className="privacy-panel"><div className="privacy-mark"><EyeOff size={19} /></div><h3>Your details stay yours</h3><p>Your real name and email are private. The leaderboard only uses your username when you choose to be visible.</p><div className="account-email">SIGNED IN AS <strong>{session.user.email}</strong></div></aside>
    </div>
  )
}
