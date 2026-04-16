from datetime import datetime, timedelta, timezone

import pytest

from db.models import ReportSchedule
from services.report_run_service import is_report_due, schedule_interval


def test_schedule_interval_manual_none() -> None:
    assert schedule_interval(ReportSchedule.manual) is None


@pytest.mark.parametrize(
    ("schedule", "days"),
    [
        (ReportSchedule.daily, 1),
        (ReportSchedule.weekly, 7),
    ],
)
def test_schedule_interval(schedule: ReportSchedule, days: int) -> None:
    delta = schedule_interval(schedule)
    assert delta is not None
    assert delta == timedelta(days=days)


def test_schedule_interval_monthly() -> None:
    assert schedule_interval(ReportSchedule.monthly) == timedelta(days=30)


def test_is_report_due_never_run() -> None:
    now = datetime(2026, 1, 15, 12, 0, tzinfo=timezone.utc)
    assert is_report_due(schedule=ReportSchedule.daily, last_run_at=None, now=now) is True


def test_is_report_due_not_yet() -> None:
    now = datetime(2026, 1, 15, 12, 0, tzinfo=timezone.utc)
    last = now - timedelta(hours=12)
    assert is_report_due(schedule=ReportSchedule.daily, last_run_at=last, now=now) is False


def test_is_report_due_daily_elapsed() -> None:
    now = datetime(2026, 1, 15, 12, 0, tzinfo=timezone.utc)
    last = now - timedelta(days=1, seconds=1)
    assert is_report_due(schedule=ReportSchedule.daily, last_run_at=last, now=now) is True


def test_is_report_due_naive_last_run_treated_as_utc() -> None:
    now = datetime(2026, 1, 15, 12, 0, tzinfo=timezone.utc)
    last = datetime(2026, 1, 14, 11, 0, 0)
    assert last.tzinfo is None
    assert is_report_due(schedule=ReportSchedule.daily, last_run_at=last, now=now) is True


def test_is_report_due_manual_false() -> None:
    now = datetime(2026, 1, 15, 12, 0, tzinfo=timezone.utc)
    assert is_report_due(schedule=ReportSchedule.manual, last_run_at=None, now=now) is False
