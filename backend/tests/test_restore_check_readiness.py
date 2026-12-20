from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.restore_drill import drills_all_passed

NOW = datetime(2026, 12, 20, 9, 0, tzinfo=UTC)


def drill(status: str = "passed", hours_ago: float = 8) -> dict:
    return {"status": status, "ran_at": (NOW - timedelta(hours=hours_ago)).isoformat()}


def test_both_databases_passed_recently_counts_as_a_restore_test():
    assert drills_all_passed({"primary": drill(), "care": drill()}, NOW)


def test_one_failed_drill_does_not_count():
    assert not drills_all_passed({"primary": drill(), "care": drill("failed")}, NOW)


def test_a_missing_drill_does_not_count():
    assert not drills_all_passed({"primary": drill(), "care": None}, NOW)
    assert not drills_all_passed({}, NOW)


def test_a_pass_older_than_three_days_does_not_count():
    assert not drills_all_passed({"primary": drill(), "care": drill(hours_ago=24 * 4)}, NOW)


def test_a_bad_timestamp_does_not_count():
    assert not drills_all_passed({"primary": drill(), "care": {"status": "passed", "ran_at": "nope"}}, NOW)
