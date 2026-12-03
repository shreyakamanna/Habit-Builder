# Study Habit Companion

A responsive study companion for students in Classes 9-12, built in approved phases.

## Phase 1 foundation

- React and Vite frontend in `frontend/`
- FastAPI backend in `backend/`
- Supabase client configuration placeholder
- Four navigation destinations with responsive desktop and mobile layouts
- Shared design tokens use the requested blue, yellow, white, and black palette

## Phase 2: accounts and profile

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase/migrations/202612030001_profiles.sql`.
3. Copy `frontend/.env.example` to `frontend/.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase project's API settings. These browser values are safe to use with the database policies enabled by the migration.
4. Copy `backend/.env.example` to `backend/.env`. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the same project values. Keep any future server-only secret exclusively in `backend/.env` or server environment settings.
5. In Supabase Auth settings, set the local development URL to `http://localhost:5173` and allow that URL for email confirmation redirects.

Registration collects a private name, a unique `@username`, class, and subject preferences. Email confirmation behavior follows the Supabase project's Auth settings. Leaderboard visibility starts turned off. Private profile reads and changes go through FastAPI using the student's Supabase access token; the database RLS policies still enforce that only the matching account can access its row.

## Phase 3: home and study sessions

After the profile migration, also run `supabase/migrations/202612030002_study_sessions.sql` in the Supabase SQL Editor. The Home screen shows the current week, recorded study days, current streak progress, and subjects selected in the student's profile. Subject/topic selection, 15/30/60-minute sessions, pause/resume, stop confirmation, and completion are connected to authenticated API calls. The timer can recover an active or paused session after a refresh. Completed sessions count toward the day; abandoned sessions do not.

The study session table blocks direct browser writes. Security-definer database functions validate session state and use server time before marking a session complete. Placeholder topic names are included for the initial study flow; verified flashcard and quiz content is not included in this phase.

## Phase 4: revision

The completed-session **Revise** action opens Flashcards or Quiz for that same subject and topic. The current cards and questions are visibly marked as placeholders. The quiz therefore shows an unscored result until verified questions and answer keys are supplied; it does not invent educational answers. Replace the placeholder entries from `getPlaceholderRevisionPack` in `frontend/src/studyData.js` with the supplied material when it is ready.

## Phase 5: My Days and study history

Run `supabase/migrations/202612030003_revision_activity.sql` after the first two migrations. My Days lists each day from account creation through today, including completed, missed, and current-day states. Day details show completed and incomplete sessions, topics, recorded time, and revision activity. A completed topic can be reopened in Flashcards or Quiz. Revision completion is stored privately against the original session; quiz placeholders remain ungraded until verified answer keys are supplied.

## Phase 6: points and grade leaderboard

Run `supabase/migrations/202612030004_points_leaderboard.sql` after migrations 001-003. Points are derived on the server from distinct completed study days: every five days in a consecutive run adds one point, and a missed day starts a new run without removing prior points. The leaderboard is scoped to the signed-in student's current class. It returns only usernames, points, current streaks, and rank; students who turn visibility off are omitted from other students' results while still seeing their own private rank. Ties are ordered by current streak, then username alphabetically.

The pure calculation edge cases are covered in `backend/tests/test_streaks.py`. Run them from `backend/` with `python -m unittest discover -s tests` when Python is installed.

## Run locally

Install Node.js (LTS) and Python 3.11 or newer.

Frontend:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

The interface can load without Supabase credentials, but account, profile, and study data require a configured project and the listed migrations. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and (if the API is not on localhost) `VITE_API_BASE_URL` in `frontend/.env.local`. The publishable key is intended for browser use; never put a Supabase secret/service-role key in frontend variables.

Backend, in a second terminal:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
uvicorn main:app --reload --port 8000
```

The API health endpoint is `/api/health`. Backend configuration belongs in `backend/.env`; copy the placeholders from `backend/.env.example` when those settings are needed.

## Phase 7: verification and deployment preparation

The repository is prepared for two Vercel projects:

1. Create a Vercel project with this repository and set its Root Directory to `frontend`. The included `frontend/vercel.json` builds the Vite app and sends client-side routes to the app entry point.
2. Create a second Vercel project from the same repository with Root Directory `backend`. Vercel detects the FastAPI application in `main.py`; `.python-version` selects Python 3.12.
3. In the frontend project's Production environment, set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_API_BASE_URL` to the production Supabase URL, publishable key, and backend URL.
4. In the backend project's Production environment, set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `FRONTEND_ORIGIN` to the production Supabase URL, publishable key, and exact frontend origin (scheme and host, no trailing path).
5. In Supabase Auth URL Configuration, set the production frontend URL as the Site URL and allow the production callback URL. Keep only the actual preview URLs needed for testing.
6. Apply all four migrations in order to the production Supabase project, then verify the database policies and RPC permissions against the migrations before inviting students.
7. After the first production build, check `/api/health` on the backend, then sign in with two test accounts in different classes and confirm private profile access, session timer persistence, day history, streak/points calculation, and class-scoped leaderboard visibility.

Never put a Supabase secret/service-role key in frontend settings or `VITE_` variables. The current app does not need that elevated key. `.env.example` files contain placeholders only and are safe to copy; keep populated `.env` files out of source control. Set separate Preview and Production variables deliberately. For preview deployments, configure the backend `FRONTEND_ORIGIN` and Supabase redirect allowlist to the preview origin being tested.

### Verification status

The source includes focused streak/points unit tests in `backend/tests/test_streaks.py`. Run them from `backend/` with `python -m unittest discover -s tests`. Build the frontend from `frontend/` with `npm ci` and `npm run build`. Also verify the mobile, tablet, and desktop layouts and the live Supabase flows described above. These environment-dependent checks require Node.js/Python, populated project settings, and a connected Supabase project; do not treat source review alone as proof that live authentication or database policies work.

Deployment is intentionally not performed as part of this preparation. Review the production project settings and complete the checks above before approving a public release.
