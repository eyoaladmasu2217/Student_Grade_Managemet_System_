import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.auth import require_roles
from app.database import get_db, purge_expired_sessions

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AdminStatsResponse(BaseModel):
    users: int
    active_users: int
    courses: int
    sections: int
    enrollments_active: int
    pending_corrections: int
    unreleased_sections: int


class AuditEventResponse(BaseModel):
    id: int
    section_id: int
    event: str
    actor_id: int
    actor_name: str
    note: str
    occurred_at: str


@router.get("/stats", response_model=AdminStatsResponse)
def get_admin_stats(
    _: Annotated[sqlite3.Row, Depends(require_roles("admin"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> AdminStatsResponse:
    row = connection.execute(
        """
        SELECT
            user_stats.users,
            user_stats.active_users,
            (SELECT COUNT(*) FROM courses) AS courses,
            (SELECT COUNT(*) FROM sections) AS sections,
            (SELECT COUNT(*) FROM enrollments WHERE status = 'active') AS enrollments_active,
            (SELECT COUNT(*) FROM grade_corrections WHERE status = 'pending') AS pending_corrections,
            (SELECT COUNT(*) FROM sections s WHERE NOT EXISTS (
                SELECT 1 FROM section_releases r WHERE r.section_id = s.id
            )) AS unreleased_sections
        FROM (
            SELECT
                COUNT(*) AS users,
                COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS active_users
            FROM users
        ) AS user_stats
        """
    ).fetchone()
    return AdminStatsResponse(**dict(row))


@router.get("/audit-events", response_model=list[AuditEventResponse])
def list_recent_audit_events(
    _: Annotated[sqlite3.Row, Depends(require_roles("admin"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[AuditEventResponse]:
    rows = connection.execute(
        """
        SELECT grade_change_events.id, grade_change_events.section_id,
               grade_change_events.event, grade_change_events.actor_id,
               users.full_name AS actor_name, grade_change_events.note,
               grade_change_events.occurred_at
        FROM grade_change_events
        JOIN users ON users.id = grade_change_events.actor_id
        ORDER BY grade_change_events.occurred_at DESC, grade_change_events.id DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    return [AuditEventResponse(**dict(row)) for row in rows]


@router.post("/sessions/purge-expired")
def purge_expired_sessions_endpoint(
    _: Annotated[sqlite3.Row, Depends(require_roles("admin"))],
) -> dict[str, int]:
    return {"removed": purge_expired_sessions()}