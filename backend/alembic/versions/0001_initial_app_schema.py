"""Initial app schema: users, query_history, reports, report_results.

Revision ID: 0001
Revises:
Create Date: 2026-04-11

"""
from typing import Sequence, Union

from alembic import op

from db.models import QueryHistory, Report, ReportResult, User

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    User.__table__.create(bind=bind, checkfirst=True)
    QueryHistory.__table__.create(bind=bind, checkfirst=True)
    Report.__table__.create(bind=bind, checkfirst=True)
    ReportResult.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    ReportResult.__table__.drop(bind=bind, checkfirst=True)
    Report.__table__.drop(bind=bind, checkfirst=True)
    QueryHistory.__table__.drop(bind=bind, checkfirst=True)
    User.__table__.drop(bind=bind, checkfirst=True)
    for column in (Report.__table__.c.schedule, User.__table__.c.role):
        enum_name = getattr(column.type, "name", None)
        if enum_name:
            op.execute(f"DROP TYPE IF EXISTS {enum_name} CASCADE")
