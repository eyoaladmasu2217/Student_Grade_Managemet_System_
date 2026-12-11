import sqlite3
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth import require_roles
from app.database import get_db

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
            (SELECT COUNT(*) FROM users) AS users,
            (SELECT COUNT(*) FROM users WHERE is_active = 1) AS active_users,
            (SELECT COUNT(*) FROM courses) AS courses,
            (SELECT COUNT(*) FROM sections) AS sections,
            (SELECT COUNT(*) FROM enrollments WHERE status = 'active') AS enrollments_active,
            (SELECT COUNT(*) FROM grade_corrections WHERE status = 'pending') AS pending_corrections,
            (SELECT COUNT(*) FROM sections s WHERE NOT EXISTS (
                SELECT 1 FROM section_releases r WHERE r.section_id = s.id
            )) AS unreleased_sections
        """
    ).fetchone()
    return AdminStatsResponse(**dict(row))


@router.get("/audit-events", response_model=list[AuditEventResponse])
def list_recent_audit_events(
    _: Annotated[sqlite3.Row, Depends(require_roles("admin"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
    limit: int = 50,
) -> list[AuditEventResponse]:
    safe_limit = max(1, min(limit, 200))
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
        (safe_limit,),
    ).fetchall()
    return [AuditEventResponse(**dict(row)) for row in rows]


@router.post("/sessions/purge-expired")
def purge_expired_sessions_endpoint(
    _: Annotated[sqlite3.Row, Depends(require_roles("admin"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> dict[str, int]:
    now = datetime.now(UTC)
    idle_cutoff = now - timedelta(hours=2)
    cursor = connection.execute(
        """
        DELETE FROM sessions
        WHERE expires_at <= ?
           OR last_seen_at < ?
           OR (last_seen_at IS NULL AND created_at < ?)
        """,
        (now.isoformat(), idle_cutoff.isoformat(), idle_cutoff.isoformat()),
    )
    connection.commit()
    return {"removed": cursor.rowcount if cursor.rowcount != -1 else 0}