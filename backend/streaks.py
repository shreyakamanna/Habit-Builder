from datetime import date, timedelta
from typing import Iterable


def calculate_progress(study_dates: Iterable[date | str], today: date) -> dict[str, int]:
    """Calculate lifetime qualifying days, streak-cycle points, and current streak."""
    completed_days = {
        value if isinstance(value, date) else date.fromisoformat(value)
        for value in study_dates
    }

    points = 0
    run_length = 0
    previous = None
    for completed_day in sorted(completed_days):
        if previous is None or completed_day == previous + timedelta(days=1):
            run_length += 1
        else:
            points += run_length // 5
            run_length = 1
        previous = completed_day
    points += run_length // 5

    anchor = today if today in completed_days else today - timedelta(days=1)
    current_streak = 0
    while anchor in completed_days:
        current_streak += 1
        anchor -= timedelta(days=1)

    return {
        "total_study_days": len(completed_days),
        "total_points": points,
        "current_streak": current_streak,
    }


def rank_leaderboard(entries: Iterable[dict]) -> list[dict]:
    """Apply the published points, streak, then username tie-break order."""
    ordered = sorted(
        entries,
        key=lambda entry: (
            -int(entry["points"]),
            -int(entry["current_streak"]),
            str(entry["username"]).casefold(),
        ),
    )
    return [{
        "rank": position,
        "username": str(entry["username"]),
        "points": int(entry["points"]),
        "current_streak": int(entry["current_streak"]),
        "is_self": bool(entry["is_self"]),
    } for position, entry in enumerate(ordered, start=1)]
