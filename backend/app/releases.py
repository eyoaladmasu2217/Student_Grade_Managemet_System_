import sqlite3
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.auth import get_current_user, require_roles
from app.database import get_db
from app.feedback import acknowledgement_pending
from app.grade_math import calculate_grades_for_students
from app.grade_scale import letter_grade_from, load_grade_bands
from app.gradebook import require_section_manager

router = APIRouter(tags=["grade release"])


class ReleasedGradeResponse(BaseModel):
    section_id: int
    term_id: int
    course_code: str
    course_title: str
    section_code: str
    term_name: str
    percentage: float | None
    letter_grade: str | None
    released_at: str
    feedback_text: str | None = None
    feedback_by_name: str | None = None
    feedback_updated_at: str | None = None
    acknowledgement_required: bool = False
    acknowledged: bool = False
    acknowledged_at: str | None = None
    reflection: str | None = None


RELEASED_GRADE_SELECT = """
    SELECT released_grades.section_id, sections.term_id,
           courses.code AS course_code,
           courses.title AS course_title, sections.section_code,
           terms.name AS term_name, released_grades.percentage,
           released_grades.letter_grade, section_releases.released_at,
           grade_feedback.feedback_text,
           grade_feedback.updated_at AS feedback_updated_at,
           feedback_author.full_name AS feedback_by_name,
           latest.reflection,
           latest.acknowledged_at
    FROM released_grades
    JOIN section_releases ON section_releases.section_id = released_grades.section_id
    JOIN sections ON sections.id = released_grades.section_id
    JOIN courses ON courses.id = sections.course_id
    JOIN terms ON terms.id = sections.term_id
    LEFT JOIN grade_feedback
        ON grade_feedback.section_id = released_grades.section_id
        AND grade_feedback.student_id = released_grades.student_id
    LEFT JOIN users feedback_author ON feedback_author.id = grade_feedback.created_by
    LEFT JOIN feedback_acknowledgements latest ON latest.id = (
        SELECT id FROM feedback_acknowledgements
        WHERE feedback_id = grade_feedback.id
        ORDER BY acknowledged_at DESC, id DESC
        LIMIT 1
    )
"""


def released_grade_response(row: sqlite3.Row) -> ReleasedGradeResponse:
    pending = row["feedback_text"] is not None and acknowledgement_pending(
        row["feedback_updated_at"], row["acknowledged_at"]
    )
    acknowledged = row["feedback_text"] is not None and not pending
    return ReleasedGradeResponse(
        section_id=row["section_id"],
        term_id=row["term_id"],
        course_code=row["course_code"],
        course_title=row["course_title"],
        section_code=row["section_code"],
        term_name=row["term_name"],
        percentage=None if pending else row["percentage"],
        letter_grade=None if pending else row["letter_grade"],
        released_at=row["released_at"],
        feedback_text=row["feedback_text"],
        feedback_by_name=row["feedback_by_name"],
        feedback_updated_at=row["feedback_updated_at"],
        acknowledgement_required=pending,
        acknowledged=acknowledged,
        acknowledged_at=row["acknowledged_at"] if acknowledged else None,
        reflection=row["reflection"] if acknowledged else None,
    )


class ReleaseResult(BaseModel):
    section_id: int
    released_at: str
    student_count: int


@router.post(
    "/api/sections/{section_id}/release",
    response_model=ReleaseResult,
)
def release_section_grades(
    section_id: int,
    user: Annotated[sqlite3.Row, Depends(get_current_user)],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> ReleaseResult:
    require_section_manager(connection, section_id, user)
    connection.execute("BEGIN IMMEDIATE")
    if connection.execute(
        "SELECT 1 FROM section_releases WHERE section_id = ?",
        (section_id,),
    ).fetchone():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Grades for this section have already been released",
        )

    students = connection.execute(
        """
        SELECT users.id
        FROM enrollments
        JOIN users ON users.id = enrollments.student_id
        WHERE enrollments.section_id = ?
          AND enrollments.status = 'active'
          AND users.is_active = 1
        ORDER BY users.id
        """,
        (section_id,),
    ).fetchall()
    if not students:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="A section must have active students before grades can be released",
        )

    student_ids = [student["id"] for student in students]
    summaries = calculate_grades_for_students(connection, section_id, student_ids)
    bands = load_grade_bands(connection)
    grades: list[tuple[int, float, str]] = []
    incomplete_student_ids: list[int] = []
    for student_id in student_ids:
        summary = summaries[student_id]
        if not summary.is_complete or summary.final_percentage is None:
            incomplete_student_ids.append(student_id)
            continue
        letter_grade = letter_grade_from(bands, summary.final_percentage)
        if letter_grade is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Grade scale does not cover every final percentage",
            )
        grades.append((student_id, summary.final_percentage, letter_grade))

    if incomplete_student_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "message": "All category weights and student assessment scores must be complete",
                "incomplete_student_ids": incomplete_student_ids,
            },
        )

    released_at = datetime.now(timezone.utc).isoformat()
    connection.execute(
        "INSERT INTO section_releases (section_id, released_by, released_at) VALUES (?, ?, ?)",
        (section_id, user["id"], released_at),
    )
    connection.executemany(
        """
        INSERT INTO released_grades (section_id, student_id, percentage, letter_grade)
        VALUES (?, ?, ?, ?)
        """,
        [(section_id, student_id, percentage, letter) for student_id, percentage, letter in grades],
    )
    connection.commit()
    return ReleaseResult(
        section_id=section_id,
        released_at=released_at,
        student_count=len(grades),
    )


@router.get(
    "/api/sections/{section_id}/my-grade",
    response_model=ReleasedGradeResponse,
)
def get_my_released_grade(
    section_id: int,
    user: Annotated[sqlite3.Row, Depends(require_roles("student"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> ReleasedGradeResponse:
    enrollment = connection.execute(
        """
        SELECT 1 FROM enrollments
        WHERE section_id = ? AND student_id = ? AND status = 'active'
        """,
        (section_id, user["id"]),
    ).fetchone()
    if enrollment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrollment not found")

    row = connection.execute(
        RELEASED_GRADE_SELECT
        + """
        WHERE released_grades.section_id = ? AND released_grades.student_id = ?
        """,
        (section_id, user["id"]),
    ).fetchone()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Grades for this section have not been released",
        )
    return released_grade_response(row)


@router.get(
    "/api/enrollments/mine/grades",
    response_model=list[ReleasedGradeResponse],
)
def list_my_released_grades(
    user: Annotated[sqlite3.Row, Depends(require_roles("student"))],
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> list[ReleasedGradeResponse]:
    rows = connection.execute(
        RELEASED_GRADE_SELECT
        + """
        WHERE released_grades.student_id = ?
        ORDER BY section_releases.released_at DESC, courses.code
        """,
        (user["id"],),
    ).fetchall()
    return [released_grade_response(row) for row in rows]
