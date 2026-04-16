"""Persist a report SQL run (shared by HTTP handler and scheduled jobs)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from db.models import Report, ReportResult, ReportSchedule
from services.report_execution import execute_readonly_select, rows_columns_to_json


def schedule_interval(schedule: ReportSchedule) -> timedelta | None:
    if schedule == ReportSchedule.manual:
        return None
    if schedule == ReportSchedule.daily:
        return timedelta(days=1)
    if schedule == ReportSchedule.weekly:
        return timedelta(weeks=1)
    if schedule == ReportSchedule.monthly:
        return timedelta(days=30)
    return None


def is_report_due(
    *,
    schedule: ReportSchedule,
    last_run_at: datetime | None,
    now: datetime,
) -> bool:
    """True when a scheduled report should run (UTC-aware `now`)."""
    interval = schedule_interval(schedule)
    if interval is None:
        return False
    if last_run_at is None:
        return True
    lr = last_run_at
    if lr.tzinfo is None:
        lr = lr.replace(tzinfo=timezone.utc)
    return lr + interval <= now


async def persist_report_run(session: AsyncSession, report: Report) -> tuple[ReportResult | None, str | None]:
    """
    Execute report SQL and persist ReportResult; update report.last_run_at.
    Returns (result_row, error_message). On error, nothing is persisted.
    """
    rows, columns, err = await execute_readonly_select(report.sql)
    if err:
        return None, err

    rj, cj = rows_columns_to_json(rows, columns)
    rr = ReportResult(
        report_id=report.id,
        row_count=len(rows),
        rows_json=rj,
        columns_json=cj,
    )
    session.add(rr)
    report.last_run_at = datetime.now(timezone.utc)
    await session.flush()
    await session.refresh(rr)
    return rr, None
