import { apiBaseUrl } from './supabase'

async function requestProfile(path, session, options = {}) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Something went wrong. Please try again.')
  return body
}

export const getProfile = (session) => requestProfile('/api/profile', session)
export const getProgress = (session) => requestProfile('/api/progress', session)
export const getLeaderboard = (session) => requestProfile('/api/leaderboard', session)
export const saveProfile = (session, profile) => requestProfile('/api/profile', session, {
  method: 'PATCH',
  body: JSON.stringify(profile),
})
export const getHome = (session, timezone) => requestProfile(`/api/home?timezone=${encodeURIComponent(timezone)}`, session)
export const getActiveSession = (session) => requestProfile('/api/sessions/active', session)
export const getDaySessions = (session, day) => requestProfile(`/api/sessions/by-date/${day}`, session)
export const getStudyHistory = (session, timezone) => requestProfile(`/api/history?timezone=${encodeURIComponent(timezone)}`, session)
export const recordRevisionActivity = (session, sessionId, activity) => requestProfile(`/api/sessions/${sessionId}/revisions`, session, {
  method: 'POST',
  body: JSON.stringify(activity),
})
export const startStudySession = (session, data) => requestProfile('/api/sessions', session, { method: 'POST', body: JSON.stringify(data) })
export const sessionAction = (session, id, action) => requestProfile(`/api/sessions/${id}/${action}`, session, { method: 'POST' })
