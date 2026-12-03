import unittest
from datetime import date, timedelta

from streaks import calculate_progress, rank_leaderboard


class CalculateProgressTests(unittest.TestCase):
    def dates(self, start: date, count: int) -> list[date]:
        return [start + timedelta(days=offset) for offset in range(count)]

    def test_four_consecutive_days_have_no_point(self) -> None:
        start = date(2026, 1, 1)
        result = calculate_progress(self.dates(start, 4), start + timedelta(days=3))
        self.assertEqual(result["total_points"], 0)
        self.assertEqual(result["current_streak"], 4)

    def test_five_consecutive_days_award_one_point(self) -> None:
        start = date(2026, 1, 1)
        result = calculate_progress(self.dates(start, 5), start + timedelta(days=4))
        self.assertEqual(result["total_points"], 1)
        self.assertEqual(result["current_streak"], 5)

    def test_ten_consecutive_days_award_two_points(self) -> None:
        start = date(2026, 1, 1)
        result = calculate_progress(self.dates(start, 10), start + timedelta(days=9))
        self.assertEqual(result["total_points"], 2)
        self.assertEqual(result["current_streak"], 10)

    def test_gap_resets_streak_but_keeps_points_and_history(self) -> None:
        start = date(2026, 1, 1)
        days = self.dates(start, 5) + self.dates(start + timedelta(days=6), 3)
        result = calculate_progress(days, start + timedelta(days=8))
        self.assertEqual(result["total_points"], 1)
        self.assertEqual(result["total_study_days"], 8)
        self.assertEqual(result["current_streak"], 3)

    def test_yesterday_keeps_streak_alive_but_earlier_gap_resets_it(self) -> None:
        start = date(2026, 1, 1)
        days = self.dates(start, 4)
        self.assertEqual(calculate_progress(days, start + timedelta(days=4))["current_streak"], 4)
        self.assertEqual(calculate_progress(days, start + timedelta(days=5))["current_streak"], 0)

    def test_equal_points_use_streak_then_username_as_tie_breakers(self) -> None:
        ranked = rank_leaderboard([
            {"username": "@zeta", "points": 3, "current_streak": 4, "is_self": False},
            {"username": "@bravo", "points": 3, "current_streak": 5, "is_self": False},
            {"username": "@alpha", "points": 3, "current_streak": 5, "is_self": True},
        ])
        self.assertEqual([entry["username"] for entry in ranked], ["@alpha", "@bravo", "@zeta"])
        self.assertEqual([entry["rank"] for entry in ranked], [1, 2, 3])


if __name__ == "__main__":
    unittest.main()
