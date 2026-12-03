from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from supabase import Client, create_client
from streaks import calculate_progress, rank_leaderboard


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str | None = None
    supabase_publishable_key: str | None = None
    frontend_origin: str = "http://localhost:5173"


settings = Settings()


def get_supabase() -> Client:
    if not settings.supabase_url or not settings.supabase_publishable_key:
        raise HTTPException(status_code=503, detail="Profile storage is not configured yet.")
    return create_client(settings.supabase_url, settings.supabase_publishable_key)


def get_student(
    authorization: Annotated[str | None, Header()] = None,
) -> tuple[Client, str, str]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    token = authorization.removeprefix("Bearer ").strip()
    client = get_supabase()
    try:
        user = client.auth.get_user(token).user
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Your session has expired. Sign in again.") from exc
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    client.postgrest.auth(token)
    return client, str(user.id), token


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=80)
    username: str = Field(pattern=r"^@[A-Za-z0-9_]{3,20}$")
    grade: int = Field(ge=9, le=12)
    subjects: list[str] = Field(min_length=1, max_length=5)
    leaderboard_visible: bool

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter your name.")
        return value

    @field_validator("subjects")
    @classmethod
    def unique_subjects(cls, values: list[str]) -> list[str]:
        allowed = {"Mathematics", "Science", "English", "Social Science", "Physics", "Chemistry", "Biology"}
        if len(values) != len(set(values)) or any(value not in allowed for value in values):
            raise ValueError("Choose valid subjects.")
        return values


class SessionStart(BaseModel):
    subject: str = Field(min_length=1, max_length=80)
    topic: str = Field(min_length=1, max_length=120)
    duration_minutes: int


class RevisionRecord(BaseModel):
    activity_type: Literal["flashcards", "quiz"]
    cards_viewed: int | None = Field(default=None, ge=0, le=10)
    questions_answered: int | None = Field(default=None, ge=0, le=5)
    correct_answers: int | None = Field(default=None, ge=0, le=5)
    graded_questions: int | None = Field(default=None, ge=0, le=5)

app = FastAPI(
    title="Study Habit Companion API",
    version="0.1.0",
    description="API foundation for the Study Habit Companion.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/api/health", tags=["system"])
def health() -> dict[str, str]:
    """Report that the API process is responding."""
    return {"status": "ok"}


@app.get("/api/profile", tags=["profile"])
def read_profile(student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    client, student_id, _ = student
    try:
        result = client.table("profiles").select(
            "id,full_name,username,grade,subjects,leaderboard_visible,created_at,updated_at"
        ).eq("id", student_id).single().execute()
        return result.data
    except Exception as exc:
        raise HTTPException(status_code=404, detail="Your profile is not available yet.") from exc


@app.patch("/api/profile", tags=["profile"])
def update_profile(
    profile: ProfileUpdate,
    student: tuple[Client, str, str] = Depends(get_student),
) -> dict:
    client, student_id, _ = student
    try:
        result = client.table("profiles").update(profile.model_dump()).eq("id", student_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Your profile is not available yet.")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        message = str(exc).lower()
        if "duplicate key" in message or "profiles_username_lower_unique" in message:
            raise HTTPException(status_code=409, detail="That username is already in use.") from exc
        raise HTTPException(status_code=400, detail="Your profile could not be saved. Check your entries and try again.") from exc


@app.get("/api/home", tags=["study"])
def read_home(
    student: tuple[Client, str, str] = Depends(get_student),
) -> dict:
    client, student_id, _ = student
    try:
        profile = client.table("profiles").select(
            "id,full_name,username,grade,subjects,leaderboard_visible,created_at,timezone"
        ).eq("id", student_id).single().execute().data
        local_zone = ZoneInfo(profile["timezone"])
        today = datetime.now(local_zone).date()
        sessions = client.table("study_sessions").select(
            "id,subject,topic,duration_seconds,elapsed_seconds,study_date,completed_at"
        ).eq("status", "completed").gte(
            "study_date", (today - timedelta(days=370)).isoformat()
        ).order("study_date", desc=True).limit(2000).execute().data
        progress = client.rpc("get_my_progress", {}).execute().data[0]
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Your study data is not available yet. Apply all Supabase migrations and try again.") from exc

    completed_days = sorted({item["study_date"] for item in sessions}, reverse=True)
    week_start = today - timedelta(days=today.weekday())
    created_at = datetime.fromisoformat(profile["created_at"].replace("Z", "+00:00"))
    joined_date = created_at.astimezone(local_zone).date().isoformat()
    return {
        "profile": profile,
        "today": today.isoformat(),
        "joined_date": joined_date,
        "week_start": week_start.isoformat(),
        "completed_days": completed_days,
        "current_streak": progress["current_streak"],
        "total_points": progress["total_points"],
        "recent_sessions": sessions[:12],
    }


@app.get("/api/progress", tags=["profile"])
def read_progress(student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    client, student_id, _ = student
    try:
        profile = client.table("profiles").select("timezone").eq("id", student_id).single().execute().data
        local_zone = ZoneInfo(profile["timezone"])
        today = datetime.now(local_zone).date()
        study_dates: list[str] = []
        offset = 0
        while True:
            page = client.table("study_sessions").select("study_date").eq(
                "user_id", student_id
            ).eq("status", "completed").order("study_date").range(offset, offset + 999).execute().data
            study_dates.extend(item["study_date"] for item in page)
            if len(page) < 1000:
                break
            offset += 1000
        return calculate_progress(study_dates, today)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Your progress could not be loaded. Apply all Supabase migrations and try again.") from exc


@app.get("/api/leaderboard", tags=["leaderboard"])
def read_leaderboard(student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    client, student_id, _ = student
    try:
        profile = client.table("profiles").select("grade,leaderboard_visible").eq(
            "id", student_id
        ).single().execute().data
        result = client.rpc("get_grade_leaderboard", {}).execute().data
        entries = rank_leaderboard(result)
        return {
            "grade": profile["grade"],
            "leaderboard_visible": profile["leaderboard_visible"],
            "entries": entries,
            "tie_breaker": "Points rank first, then current streak, then username alphabetically.",
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail="The grade leaderboard could not be loaded. Apply all Supabase migrations and try again.") from exc


@app.get("/api/sessions/active", tags=["study"])
def get_active_session(student: tuple[Client, str, str] = Depends(get_student)) -> dict | None:
    client, student_id, _ = student
    try:
        result = client.table("study_sessions").select(
            "id,subject,topic,duration_seconds,elapsed_seconds,last_resumed_at,status,started_at,timezone,study_date"
        ).eq("user_id", student_id).in_("status", ["active", "paused"]).order(
            "created_at", desc=True
        ).limit(1).execute()
        if not result.data:
            return None
        session = result.data[0]
        elapsed = int(session["elapsed_seconds"])
        if session["status"] == "active" and session["last_resumed_at"]:
            resumed_at = datetime.fromisoformat(session["last_resumed_at"].replace("Z", "+00:00"))
            elapsed += max(0, int((datetime.now(timezone.utc) - resumed_at).total_seconds()))
        session["elapsed_now"] = min(elapsed, session["duration_seconds"])
        return session
    except Exception as exc:
        raise HTTPException(status_code=503, detail="The active study session could not be loaded.") from exc


@app.get("/api/sessions/by-date/{study_date}", tags=["study"])
def get_day_sessions(
    study_date: date,
    student: tuple[Client, str, str] = Depends(get_student),
) -> list[dict]:
    client, student_id, _ = student
    try:
        result = client.table("study_sessions").select(
            "id,subject,topic,duration_seconds,completed_at"
        ).eq("user_id", student_id).eq("study_date", study_date.isoformat()).eq(
            "status", "completed"
        ).order("completed_at").execute()
        return result.data
    except Exception as exc:
        raise HTTPException(status_code=503, detail="The study summary could not be loaded.") from exc


@app.get("/api/history", tags=["history"])
def get_history(
    student: tuple[Client, str, str] = Depends(get_student),
) -> dict:
    client, student_id, _ = student
    try:
        profile = client.table("profiles").select("created_at,timezone").eq("id", student_id).single().execute().data
        local_zone = ZoneInfo(profile["timezone"])
        today = datetime.now(local_zone).date()
        created_at = datetime.fromisoformat(profile["created_at"].replace("Z", "+00:00"))
        joined_date = created_at.astimezone(local_zone).date()
        sessions: list[dict] = []
        offset = 0
        while True:
            page = client.table("study_sessions").select(
                "id,subject,topic,duration_seconds,elapsed_seconds,study_date,status,started_at,completed_at"
            ).eq("user_id", student_id).in_("status", ["completed", "abandoned"]).gte(
                "study_date", joined_date.isoformat()
            ).lte("study_date", today.isoformat()).order("study_date", desc=True).range(offset, offset + 999).execute().data
            sessions.extend(page)
            if len(page) < 1000:
                break
            offset += 1000

        activity: list[dict] = []
        offset = 0
        while True:
            page = client.table("revision_activity").select(
                "id,session_id,study_date,activity_type,details,created_at"
            ).eq("user_id", student_id).gte("study_date", joined_date.isoformat()).lte(
                "study_date", today.isoformat()
            ).order("created_at", desc=True).range(offset, offset + 999).execute().data
            activity.extend(page)
            if len(page) < 1000:
                break
            offset += 1000
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Your history could not be loaded. Apply all Supabase migrations and try again.") from exc

    session_rows: dict[str, dict] = {}
    sessions_by_day: dict[str, list[dict]] = {}
    for item in sessions:
        row = {**item, "revision_activity": []}
        session_rows[item["id"]] = row
        sessions_by_day.setdefault(item["study_date"], []).append(row)
    for item in activity:
        row = session_rows.get(item["session_id"])
        if row:
            row["revision_activity"].append(item)

    days = []
    current = today
    while current >= joined_date:
        key = current.isoformat()
        day_sessions = sessions_by_day.get(key, [])
        completed_count = sum(item["status"] == "completed" for item in day_sessions)
        if completed_count:
            status = "completed"
        elif current == today:
            status = "today"
        else:
            status = "missed"
        days.append({
            "date": key,
            "status": status,
            "sessions": day_sessions,
            "total_seconds": sum(item["elapsed_seconds"] for item in day_sessions),
            "completed_sessions": completed_count,
        })
        current -= timedelta(days=1)
    return {"today": today.isoformat(), "joined_date": joined_date.isoformat(), "days": days}


@app.post("/api/sessions", tags=["study"])
def start_session(
    request: SessionStart,
    student: tuple[Client, str, str] = Depends(get_student),
) -> dict:
    client, student_id, _ = student
    if request.duration_minutes not in (15, 30, 60):
        raise HTTPException(status_code=422, detail="Choose 15, 30, or 60 minutes.")
    try:
        profile = client.table("profiles").select("timezone").eq("id", student_id).single().execute().data
        result = client.rpc("start_study_session", {
            "p_subject": request.subject.strip(),
            "p_topic": request.topic.strip(),
            "p_duration_minutes": request.duration_minutes,
            "p_timezone": profile["timezone"],
        }).execute()
        return result.data
    except Exception as exc:
        message = str(exc).lower()
        if "one_open_per_student" in message or "duplicate key" in message:
            raise HTTPException(status_code=409, detail="Finish or stop your current session first.") from exc
        raise HTTPException(status_code=400, detail="The study session could not be started. Check your selected subject and try again.") from exc


def run_session_action(client: Client, action: str, session_id: str) -> dict:
    try:
        return client.rpc(action, {"p_session_id": session_id}).execute().data
    except Exception as exc:
        raise HTTPException(status_code=409, detail="That session action could not be completed. Refresh and try again.") from exc


@app.post("/api/sessions/{session_id}/pause", tags=["study"])
def pause_session(session_id: str, student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    return run_session_action(student[0], "pause_study_session", session_id)


@app.post("/api/sessions/{session_id}/resume", tags=["study"])
def resume_session(session_id: str, student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    return run_session_action(student[0], "resume_study_session", session_id)


@app.post("/api/sessions/{session_id}/complete", tags=["study"])
def complete_session(session_id: str, student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    result = run_session_action(student[0], "complete_study_session", session_id)
    if not result:
        raise HTTPException(status_code=409, detail="The timer has not finished yet. Keep studying, then try again.")
    return result


@app.post("/api/sessions/{session_id}/stop", tags=["study"])
def stop_session(session_id: str, student: tuple[Client, str, str] = Depends(get_student)) -> dict:
    return run_session_action(student[0], "abandon_study_session", session_id)


@app.post("/api/sessions/{session_id}/revisions", tags=["history"])
def save_revision_activity(
    session_id: str,
    activity: RevisionRecord,
    student: tuple[Client, str, str] = Depends(get_student),
) -> dict:
    try:
        result = student[0].rpc("record_revision_activity", {
            "p_session_id": session_id,
            "p_activity_type": activity.activity_type,
            "p_details": activity.model_dump(exclude={"activity_type"}, exclude_none=True),
        }).execute()
        return result.data
    except Exception as exc:
        raise HTTPException(status_code=409, detail="Revision activity could not be saved.") from exc
