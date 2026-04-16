import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select

from db.connection import get_db_session
from db.models import Report, ReportResult, ReportSchedule, User, UserRole
from middleware.auth import get_current_user
from services.chart_infer import infer_chart
from services.report_execution import execute_readonly_select
from services.report_run_service import persist_report_run

router = APIRouter()


def _require_admin(user: User) -> None:
    if user.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "Admin role required", "code": "FORBIDDEN"},
        )


def _iso_dt(dt: datetime) -> str:
    if dt.tzinfo:
        return dt.isoformat()
    return dt.replace(tzinfo=timezone.utc).isoformat()


def _report_dict(
    r: Report,
    last_row_count: int | None = None,
    *,
    include_row_count: bool = False,
) -> dict:
    out = {
        "id": str(r.id),
        "userId": str(r.user_id),
        "name": r.name,
        "description": r.description or "",
        "queryText": r.query_text,
        "sql": r.sql,
        "schedule": r.schedule.value,
        "lastRunAt": _iso_dt(r.last_run_at) if r.last_run_at else None,
        "createdAt": _iso_dt(r.created_at),
    }
    if include_row_count:
        out["lastRunRowCount"] = last_row_count
    return out


def _result_dict(
    rr: ReportResult,
    *,
    chart_type: str,
    chart_data: list,
    summary: str,
) -> dict:
    rows = json.loads(rr.rows_json)
    columns = json.loads(rr.columns_json)
    return {
        "id": str(rr.id),
        "reportId": str(rr.report_id),
        "ranAt": _iso_dt(rr.ran_at),
        "rowCount": rr.row_count,
        "rows": rows,
        "columns": columns,
        "chartType": chart_type,
        "chartData": chart_data,
        "summary": summary,
    }


def _hydrate_result(rr: ReportResult) -> dict:
    rows = json.loads(rr.rows_json)
    columns = json.loads(rr.columns_json)
    chart_type, chart_data = infer_chart(rows, columns)
    summary = (
        f"This run returned {rr.row_count} row(s) at {_iso_dt(rr.ran_at)}."
        if rows
        else f"No rows returned at {_iso_dt(rr.ran_at)}."
    )
    return _result_dict(rr, chart_type=chart_type, chart_data=chart_data, summary=summary)


class ReportCreateBody(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(min_length=1, max_length=255)
    description: str = ""
    query_text: str = Field(default="", alias="queryText")
    sql: str = Field(min_length=1)
    schedule: ReportSchedule = ReportSchedule.manual


class PreviewBody(BaseModel):
    sql: str = Field(min_length=1)


@router.get("/")
async def list_reports(current_user: User = Depends(get_current_user)):
    _ = current_user
    async with get_db_session() as session:
        res = await session.execute(
            select(Report).where(Report.is_deleted.is_(False)).order_by(desc(Report.created_at))
        )
        reports = list(res.scalars().all())
        if not reports:
            return []

        ids = [r.id for r in reports]
        subq = (
            select(ReportResult.report_id, ReportResult.row_count, ReportResult.ran_at)
            .where(ReportResult.report_id.in_(ids))
            .order_by(desc(ReportResult.ran_at))
        )
        all_res = (await session.execute(subq)).all()
        latest_count: dict[uuid.UUID, int] = {}
        seen: set[uuid.UUID] = set()
        for row in all_res:
            rid = row.report_id
            if rid not in seen:
                seen.add(rid)
                latest_count[rid] = int(row.row_count)

        return [
            _report_dict(r, latest_count.get(r.id), include_row_count=True) for r in reports
        ]


@router.post("/preview")
async def preview_sql(body: PreviewBody, current_user: User = Depends(get_current_user)):
    _require_admin(current_user)
    rows, columns, err = await execute_readonly_select(body.sql)
    if err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": err, "code": "INVALID_SQL"},
        )
    return {"rows": rows, "columns": columns}


@router.post("/")
async def create_report(body: ReportCreateBody, current_user: User = Depends(get_current_user)):
    _require_admin(current_user)
    async with get_db_session() as session:
        r = Report(
            user_id=current_user.id,
            name=body.name.strip(),
            description=body.description.strip(),
            query_text=body.query_text.strip(),
            sql=body.sql.strip(),
            schedule=body.schedule,
        )
        session.add(r)
        await session.commit()
        await session.refresh(r)
        return _report_dict(r)


@router.get("/{report_id}")
async def get_report(report_id: uuid.UUID, current_user: User = Depends(get_current_user)):
    _ = current_user
    async with get_db_session() as session:
        r = await session.get(Report, report_id)
        if r is None or r.is_deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error": "Report not found", "code": "NOT_FOUND"},
            )

        hist_rows = (
            await session.execute(
                select(ReportResult)
                .where(ReportResult.report_id == report_id)
                .order_by(desc(ReportResult.ran_at))
                .limit(5)
            )
        ).scalars().all()

        run_history = [
            {"id": str(x.id), "ranAt": _iso_dt(x.ran_at), "rowCount": x.row_count} for x in hist_rows
        ]

        last_result = _hydrate_result(hist_rows[0]) if hist_rows else None

        base = _report_dict(
            r,
            hist_rows[0].row_count if hist_rows else None,
            include_row_count=True,
        )
        base["lastResult"] = last_result
        base["runHistory"] = run_history
        return base


@router.post("/{report_id}/run")
async def run_report(report_id: uuid.UUID, current_user: User = Depends(get_current_user)):
    _ = current_user
    async with get_db_session() as session:
        r = await session.get(Report, report_id)
        if r is None or r.is_deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error": "Report not found", "code": "NOT_FOUND"},
            )

        rr, err = await persist_report_run(session, r)
        if err:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"error": err, "code": "INVALID_SQL"},
            )
        await session.commit()
        await session.refresh(rr)

        rows = json.loads(rr.rows_json)
        columns = json.loads(rr.columns_json)
        chart_type, chart_data = infer_chart(rows, columns)
        summary = (
            f"This run returned {len(rows)} row(s) at {_iso_dt(rr.ran_at)}."
            if rows
            else f"No rows returned at {_iso_dt(rr.ran_at)}."
        )
        return _result_dict(rr, chart_type=chart_type, chart_data=chart_data, summary=summary)


@router.delete("/{report_id}")
async def delete_report(report_id: uuid.UUID, current_user: User = Depends(get_current_user)):
    _require_admin(current_user)
    async with get_db_session() as session:
        r = await session.get(Report, report_id)
        if r is None or r.is_deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error": "Report not found", "code": "NOT_FOUND"},
            )
        r.is_deleted = True
        await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
