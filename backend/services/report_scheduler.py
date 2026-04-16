"""Background execution of reports with non-manual schedules."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy import select

from config import get_settings
from db.connection import get_db_session
from db.models import Report, ReportSchedule
from services.report_run_service import is_report_due, persist_report_run

logger = logging.getLogger(__name__)


def _iso_utc(dt: datetime) -> str:
    if dt.tzinfo:
        return dt.isoformat()
    return dt.replace(tzinfo=timezone.utc).isoformat()


async def _notify_webhook(url: str, payload: dict) -> None:
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.post(url, json=payload)
    except Exception:
        logger.exception("report schedule webhook failed")


async def run_due_scheduled_reports() -> None:
    settings = get_settings()
    if not settings.report_scheduler_enabled:
        return

    now = datetime.now(timezone.utc)
    async with get_db_session() as session:
        res = await session.execute(
            select(Report).where(Report.is_deleted.is_(False)).where(Report.schedule != ReportSchedule.manual)
        )
        candidates = list(res.scalars().all())

        for snapshot in candidates:
            if not is_report_due(schedule=snapshot.schedule, last_run_at=snapshot.last_run_at, now=now):
                continue

            r = await session.get(Report, snapshot.id)
            if r is None or r.is_deleted or r.schedule == ReportSchedule.manual:
                continue
            now2 = datetime.now(timezone.utc)
            if not is_report_due(schedule=r.schedule, last_run_at=r.last_run_at, now=now2):
                continue

            rr, err = await persist_report_run(session, r)
            if err:
                logger.warning("scheduled report run failed report_id=%s: %s", r.id, err)
                r.last_run_at = now2
                await session.commit()
                continue

            await session.commit()
            logger.info(
                "scheduled report run ok report_id=%s name=%s rows=%s",
                r.id,
                r.name,
                rr.row_count if rr else 0,
            )

            webhook = (settings.report_schedule_webhook_url or "").strip()
            if webhook and rr is not None:
                payload = {
                    "event": "report.scheduled_run",
                    "reportId": str(r.id),
                    "name": r.name,
                    "rowCount": rr.row_count,
                    "ranAt": _iso_utc(rr.ran_at),
                }
                asyncio.create_task(_notify_webhook(webhook, payload))
