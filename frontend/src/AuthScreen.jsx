import { useState } from 'react'
import { BookOpen, Check, ChevronDown, LoaderCircle } from 'lucide-react'
import { supabase } from './lib/supabase'

const subjectsFor = (grade) => Number(grade) <= 10
  ? ['Mathematics', 'Science', 'English', 'Social Science']
  : ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English']

export default function AuthScreen({ configured }) {
  const [mode, setMode] = useState('signup')
  const [values, setValues] = useState({ full_name: '', username: '', grade: '11', email: '', password: '', subjects: ['Physics', 'Chemistry', 'Mathematics'] })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const signup = mode === 'signup'
  const subjects = subjectsFor(values.grade)

  function change(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setError('')
    setNotice('')
  }

  function changeGrade(value) {
    const available = subjectsFor(value)
    setValues((current) => ({ ...current, grade: value, subjects: current.subjects.filter((subject) => available.includes(subject)) }))
    setError('')
  }

  function toggleSubject(subject) {
    setValues((current) => ({
      ...current,
      subjects: current.subjects.includes(subject)
        ? current.subjects.filter((item) => item !== subject)
        : [...current.subjects, subject],
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!configured) return setError('Add your Supabase project settings to frontend/.env.local, then restart the app.')
    if (signup && !/^@[A-Za-z0-9_]{3,20}$/.test(values.username)) return setError('Choose a username beginning with @ (3-20 letters, numbers, or underscores).')
    if (signup && values.subjects.length === 0) return setError('Choose at least one subject.')
    setBusy(true)
    try {
      if (signup) {
        const { data, error: authError } = await supabase.auth.signUp({
          email: values.email.trim(),
          password: values.password,
          options: { data: { full_name: values.full_name.trim(), username: values.username, grade: Number(values.grade), subjects: values.subjects, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata' } },
        })
        if (authError) throw authError
        if (!data.session) setNotice('Account created. Check your email to confirm your address, then sign in.')
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: values.email.trim(), password: values.password })
        if (authError) throw authError
      }
    } catch (submissionError) {
      setError(submissionError.message || 'We could not complete that request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <a className="auth-brand" href="/" aria-label="Study Companion"><span className="brand-mark"><BookOpen size={20} /></span><span>Study Companion</span></a>
        <p className="eyebrow">A STEADIER WAY TO STUDY</p>
        <h1 id="auth-title">{signup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-lead">{signup ? 'Set up your student profile to get started.' : 'Sign in to continue your study journey.'}</p>
        {!configured && <div className="setup-callout">Supabase is not connected yet. Add the project URL and publishable key in <strong>frontend/.env.local</strong> to enable accounts.</div>}
        <form className="auth-form" onSubmit={submit}>
          {signup && <>
            <label>Full name<input autoComplete="name" maxLength="80" required value={values.full_name} onChange={(event) => change('full_name', event.target.value)} placeholder="Your name" /></label>
            <label>Username<div className="input-prefix"><span>@</span><input autoComplete="username" maxLength="20" required value={values.username.startsWith('@') ? values.username.slice(1) : values.username} onChange={(event) => change('username', `@${event.target.value.replace(/^@/, '')}`)} placeholder="student11" /></div><small>This is the name other students can see.</small></label>
            <label>Class<div className="select-wrap"><select value={values.grade} onChange={(event) => changeGrade(event.target.value)}>{[9, 10, 11, 12].map((grade) => <option key={grade} value={grade}>Class {grade}</option>)}</select><ChevronDown size={17} /></div></label>
            <fieldset className="subject-fieldset"><legend>Subjects</legend><p>Choose at least one. You can change these later.</p><div className="subject-options">{subjects.map((subject) => <button type="button" key={subject} onClick={() => toggleSubject(subject)} className={`subject-chip${values.subjects.includes(subject) ? ' selected' : ''}`} aria-pressed={values.subjects.includes(subject)}>{values.subjects.includes(subject) && <Check size={14} />}{subject}</button>)}</div></fieldset>
          </>}
          <label>Email address<input autoComplete="email" type="email" required value={values.email} onChange={(event) => change('email', event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input autoComplete={signup ? 'new-password' : 'current-password'} type="password" minLength="8" required value={values.password} onChange={(event) => change('password', event.target.value)} placeholder="At least 8 characters" /></label>
          {error && <p className="form-message error" role="alert">{error}</p>}
          {notice && <p className="form-message notice" role="status">{notice}</p>}
          <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={17} className="spin" /> Please wait…</> : signup ? 'Create account' : 'Sign in'}</button>
        </form>
        <p className="auth-switch">{signup ? 'Already have an account?' : 'New to Study Companion?'} <button type="button" onClick={() => { setMode(signup ? 'signin' : 'signup'); setError(''); setNotice('') }}>{signup ? 'Sign in' : 'Create account'}</button></p>
        <p className="privacy-copy">Your real name and study records stay private to your account.</p>
      </section>
    </main>
  )
}
