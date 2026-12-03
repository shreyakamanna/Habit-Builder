import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

// The app can run in its foundation phase without credentials. Configure both
// values in frontend/.env.local when Supabase integration is ready.
export const supabase = url && publishableKey
  ? createClient(url, publishableKey)
  : null
