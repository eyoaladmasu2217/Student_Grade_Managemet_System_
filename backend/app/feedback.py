import sqlite3
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.auth import require_roles
from app.database import get_db
from app.gradebook import require_section_manager

router = APIRouter(tags=["feedback"])

FEEDBACK_SELECT = """
    SELECT enrollments.section_id,
           users.id AS student_id,
           users.full_name AS student_name,
           users.email AS student_email,
           grade_feedback.id AS feedback_id,
           grade_feedback.feedback_text,
           grade_feedback.updated_at,
           creator.full_name AS created_by_name,
           latest.reflection,
           latest.acknowledged_at
    FROM enrollments
    JOIN users ON users.id = enrollments.student_id
    LEFT JOIN grade_feedback
        ON grade_feedback.section_id = enrollments.section_id
        AND grade_feedback.student_id = users.id
    LEFT JOIN users creator ON creator.id = grade_feedback.created_by
    LEFT JOIN feedback_acknowledgements latest ON latest.id = (
        SELECT id FROM feedback_acknowledgements
        WHERE feedback_id = grade_feedback.id
        ORDER BY acknowledged_at DESC, id DESC
        LIMIT 1
    )
    WHERE enrollments.section_id = ? AND enrollments.status = 'active'
"""


class FeedbackUpsert(BaseModel):
    feedback_text: str = Field(min_length=1, max_length=4000)

    @field_validator("feedback_text")
    @classmethod
    def normalize_feedback(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Feedback cannot be blank")
        return normalized


class FeedbackAcknowledge(BaseModel):
    reflection: str = Field(min_length=1, max_length=1000)

    @field_validator("reflection")
    @classmethod
    def normalize_reflection(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Reflection cannot be blank")
        return normalized


class FeedbackResponse(BaseModel):
    section_id: int
    student_id: int
    student_name: str
    student_email: str
    feedback_text: str | None
    updated_at: str | None
    created_by_name: str | None
    acknowledgement_required: bool
    acknowledged: bool
    acknowledged_at: str | None
    reflection: str | None


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def parse_timestamp(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def acknowledgement_pending(
    feedback_updated_at: str | None,
    acknowledged_at: str | None,
) -> bool:
    if feedback_updated_at is None:
        return False
    if acknowledged_at is None:
        return True
    return parse_timestamp(acknowledged_at) < parse_timestamp(feedback_updated_at)


def require_active_enrollment(
    connection: sqlite3.Connection,
    section_id: int,
    student_id: int,
) -> None:
    enrollment = connection.execute(
        """
        SELECT 1 FROM enrollments
        WHERE section_id = ? AND student_id = ? AND status = 'active'
        """,
        (section_id, student_id),
    ).fetchone()
    if enrollment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active enrollment not found for this section",
        )


def load_feedback_rows(
    connection: sqlite3.Connection,
    section_id: int,
    student_id: int | None = None,
) -> list[sqlite3.Row]:
    query = FEEDBACK_SELECT
    params: list[int] = [section_id]
    if student_id is not None:
        query += " AND users.id = ?"
        params.append(student_id)
    query += " ORDER BY users.full_name, users.email"
    return connection.execute(query, params).fetchall()


def feedback_response(row: sqlite3.Row) -> FeedbackResponse:
    feedback_text = row["feedback_text"]
    pending = feedback_text is not None and acknowledgement_pending(
        row["updated_at"], row["acknowledged_at"]
    )
    acknowledged = feedback_text is not None and not pending
    return FeedbackResponse(
        section_id=row["section_id"],
        student_id=row["student_id"],
        student_name=row["student_name"],
        student_email=row["student_email"],
        feedback_text=feedback_text,
        updated_at=row["updated_at"],
        created_by_name=row["created_by_name"],
        acknowledgement_required=pending,
        acknowledged=acknowledged,
        acknowledged_at=row["acknowledged_at"] if acknowledged else None,
        reflection=row["reflection"] if acknowledged else None,
    )


@router.put(
    "/api/sections/{section_id}/students/{student_id}/feedback",
    response_model=FeedbackResponse,
)
def upsert_feedback(
    section_id: int,
    student_id: int,
    payload: FeedbackUpsert,
    user: Annotated[sqlite3.Row, Depends(require_roles("instructor", "admin"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> FeedbackResponse:
    require_section_manager(connection, section_id, user)
    require_active_enrollment(connection, section_id, student_id)
    now = now_iso()
    connection.execute("BEGIN IMMEDIATE")
    connection.execute(
        """
        INSERT INTO grade_feedback
            (section_id, student_id, feedback_text, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (section_id, student_id)
        DO UPDATE SET feedback_text = excluded.feedback_text,
                      created_by = excluded.created_by,
                      updated_at = excluded.updated_at
        """,
        (section_id, student_id, payload.feedback_text, user["id"], now, now),
    )
    connection.commit()
    rows = load_feedback_rows(connection, section_id, student_id)
    return feedback_response(rows[0])


@router.get(
    "/api/sections/{section_id}/feedback",
    response_model=list[FeedbackResponse],
)
def list_section_feedback(
    section_id: int,
    user: Annotated[sqlite3.Row, Depends(require_roles("instructor", "admin"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> list[FeedbackResponse]:
    require_section_manager(connection, section_id, user)
    rows = load_feedback_rows(connection, section_id)
    return [feedback_response(row) for row in rows]


@router.get(
    "/api/sections/{section_id}/feedback/mine",
    response_model=FeedbackResponse,
)
def get_my_feedback(
    section_id: int,
    user: Annotated[sqlite3.Row, Depends(require_roles("student"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> FeedbackResponse:
    require_active_enrollment(connection, section_id, user["id"])
    rows = load_feedback_rows(connection, section_id, user["id"])
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback not found")
    return feedback_response(rows[0])


@router.post(
    "/api/sections/{section_id}/feedback/acknowledge",
    response_model=FeedbackResponse,
)
def acknowledge_feedback(
    section_id: int,
    payload: FeedbackAcknowledge,
    user: Annotated[sqlite3.Row, Depends(require_roles("student"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> FeedbackResponse:
    require_active_enrollment(connection, section_id, user["id"])
    feedback = connection.execute(
        """
        SELECT id, updated_at FROM grade_feedback
        WHERE section_id = ? AND student_id = ?
        """,
        (section_id, user["id"]),
    ).fetchone()
    if feedback is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No feedback is available to acknowledge",
        )

    latest = connection.execute(
        """
        SELECT acknowledged_at FROM feedback_acknowledgements
        WHERE feedback_id = ?
        ORDER BY acknowledged_at DESC, id DESC
        LIMIT 1
        """,
        (feedback["id"],),
    ).fetchone()
    if not acknowledgement_pending(
        feedback["updated_at"], latest["acknowledged_at"] if latest else None
    ):
        rows = load_feedback_rows(connection, section_id, user["id"])
        return feedback_response(rows[0])

    connection.execute("BEGIN IMMEDIATE")
    connection.execute(
        """
        INSERT INTO feedback_acknowledgements
            (feedback_id, section_id, student_id, reflection, acknowledged_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (feedback["id"], section_id, user["id"], payload.reflection, now_iso()),
    )
    connection.commit()
    rows = load_feedback_rows(connection, section_id, user["id"])
    return feedback_response(rows[0])
