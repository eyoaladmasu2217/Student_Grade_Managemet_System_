import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import app
from app.security import hash_password

PASSWORD = "a-secure-password"


@pytest.fixture
def released_feedback_setup(tmp_path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SGMS_COOKIE_SECURE", "false")
    monkeypatch.setenv("SGMS_ALLOW_INSECURE_COOKIES", "true")
    path = tmp_path / "test.sqlite3"
    monkeypatch.setattr(database, "DATABASE_PATH", path)
    with TestClient(app) as client:
        with closing(sqlite3.connect(path)) as connection:
            connection.executemany(
                "INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, ?)",
                [
                    ("admin@example.edu", "Administrator", hash_password(PASSWORD), "admin"),
                    ("instructor@example.edu", "Instructor", hash_password(PASSWORD), "instructor"),
                    ("other-instructor@example.edu", "Other Instructor", hash_password(PASSWORD), "instructor"),
                    ("student@example.edu", "Student", hash_password(PASSWORD), "student"),
                ],
            )
            instructor_id = connection.execute(
                "SELECT id FROM users WHERE email = 'instructor@example.edu'"
            ).fetchone()[0]
            other_instructor_id = connection.execute(
                "SELECT id FROM users WHERE email = 'other-instructor@example.edu'"
            ).fetchone()[0]
            student_id = connection.execute(
                "SELECT id FROM users WHERE email = 'student@example.edu'"
            ).fetchone()[0]
            connection.execute(
                "INSERT INTO academic_years (name, start_date, end_date) VALUES (?, ?, ?)",
                ("2026-2027", "2026-09-01", "2027-06-30"),
            )
            year_id = connection.execute("SELECT id FROM academic_years").fetchone()[0]
            connection.execute(
                "INSERT INTO terms (academic_year_id, name, start_date, end_date) VALUES (?, ?, ?, ?)",
                (year_id, "Fall", "2026-09-01", "2026-12-20"),
            )
            term_id = connection.execute("SELECT id FROM terms").fetchone()[0]
            connection.execute("INSERT INTO courses (code, title) VALUES (?, ?)", ("CS101", "Computing"))
            course_id = connection.execute("SELECT id FROM courses").fetchone()[0]
            connection.execute(
                "INSERT INTO sections (course_id, term_id, instructor_id, section_code) VALUES (?, ?, ?, ?)",
                (course_id, term_id, instructor_id, "A"),
            )
            section_id = connection.execute("SELECT id FROM sections").fetchone()[0]
            connection.execute("INSERT INTO courses (code, title) VALUES (?, ?)", ("CS102", "Computing II"))
            other_course_id = connection.execute(
                "SELECT id FROM courses WHERE code = 'CS102'"
            ).fetchone()[0]
            connection.execute(
                "INSERT INTO sections (course_id, term_id, instructor_id, section_code) VALUES (?, ?, ?, ?)",
                (other_course_id, term_id, other_instructor_id, "B"),
            )
            other_section_id = connection.execute(
                "SELECT id FROM sections WHERE section_code = 'B'"
            ).fetchone()[0]
            connection.execute(
                "INSERT INTO enrollments (section_id, student_id) VALUES (?, ?)",
                (section_id, student_id),
            )
            connection.execute(
                "INSERT INTO assessment_categories (section_id, name, weight) VALUES (?, ?, ?)",
                (section_id, "Exams", 100),
            )
            category_id = connection.execute(
                "SELECT id FROM assessment_categories"
            ).fetchone()[0]
            connection.execute(
                "INSERT INTO assessments (category_id, title, max_points) VALUES (?, ?, ?)",
                (category_id, "Final", 100),
            )
            assessment_id = connection.execute("SELECT id FROM assessments").fetchone()[0]
            connection.execute(
                "INSERT INTO assessment_scores (assessment_id, student_id, points, updated_by) VALUES (?, ?, ?, ?)",
                (assessment_id, student_id, 92, instructor_id),
            )
            connection.execute(
                "INSERT INTO section_releases (section_id, released_by) VALUES (?, ?)",
                (section_id, instructor_id),
            )
            connection.execute(
                "INSERT INTO released_grades (section_id, student_id, percentage, letter_grade) VALUES (?, ?, ?, ?)",
                (section_id, student_id, 92, "A"),
            )
            connection.commit()
        yield client, path, section_id, other_section_id, student_id


def login(client: TestClient, email: str) -> None:
    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": PASSWORD},
    )
    assert response.status_code == 200


def submit_feedback(client: TestClient, section_id: int, student_id: int, text: str):
    return client.put(
        f"/api/sections/{section_id}/students/{student_id}/feedback",
        json={"feedback_text": text},
    )


def acknowledge(client: TestClient, section_id: int, reflection: str = "I will revise the essay structure."):
    return client.post(
        f"/api/sections/{section_id}/feedback/acknowledge",
        json={"reflection": reflection},
    )


def test_grade_is_locked_until_feedback_is_acknowledged(released_feedback_setup) -> None:
    client, _, section_id, _, student_id = released_feedback_setup
    login(client, "instructor@example.edu")
    response = submit_feedback(
        client, section_id, student_id, "Strong thesis, but the evidence needs citations."
    )
    assert response.status_code == 200
    assert response.json()["acknowledgement_required"] is True

    login(client, "student@example.edu")
    locked = client.get(f"/api/sections/{section_id}/my-grade")
    assert locked.status_code == 200
    body = locked.json()
    assert body["percentage"] is None
    assert body["letter_grade"] is None
    assert body["acknowledgement_required"] is True
    assert body["feedback_text"].startswith("Strong thesis")

    acknowledged = acknowledge(client, section_id)
    assert acknowledged.status_code == 200
    assert acknowledged.json()["acknowledged"] is True
    assert acknowledged.json()["acknowledgement_required"] is False

    unlocked = client.get(f"/api/sections/{section_id}/my-grade")
    assert unlocked.status_code == 200
    assert unlocked.json()["percentage"] == 92
    assert unlocked.json()["letter_grade"] == "A"
    assert unlocked.json()["reflection"] == "I will revise the essay structure."

    all_grades = client.get("/api/enrollments/mine/grades")
    assert all_grades.status_code == 200
    assert all_grades.json()[0]["percentage"] == 92


def test_editing_feedback_relocks_grade_and_keeps_an_action_log(
    released_feedback_setup,
) -> None:
    client, path, section_id, _, student_id = released_feedback_setup
    login(client, "instructor@example.edu")
    submit_feedback(client, section_id, student_id, "First round of comments.")
    login(client, "student@example.edu")
    assert acknowledge(client, section_id).status_code == 200

    login(client, "instructor@example.edu")
    updated = submit_feedback(client, section_id, student_id, "Updated comments after review.")
    assert updated.status_code == 200
    assert updated.json()["acknowledgement_required"] is True

    login(client, "student@example.edu")
    relocked = client.get(f"/api/sections/{section_id}/my-grade")
    assert relocked.json()["percentage"] is None

    assert acknowledge(client, section_id, "I addressed the new comments.").status_code == 200
    unlocked = client.get(f"/api/sections/{section_id}/my-grade")
    assert unlocked.json()["percentage"] == 92

    with closing(sqlite3.connect(path)) as connection:
        acknowledgements = connection.execute(
            "SELECT reflection FROM feedback_acknowledgements ORDER BY id"
        ).fetchall()
    assert [row[0] for row in acknowledgements] == [
        "I will revise the essay structure.",
        "I addressed the new comments.",
    ]


def test_feedback_authorization_is_enforced(released_feedback_setup) -> None:
    client, _, section_id, other_section_id, student_id = released_feedback_setup

    login(client, "student@example.edu")
    assert submit_feedback(client, section_id, student_id, "nope").status_code == 403
    assert acknowledge(client, other_section_id).status_code == 404

    login(client, "other-instructor@example.edu")
    assert submit_feedback(client, section_id, student_id, "not my section").status_code == 403

    login(client, "admin@example.edu")
    assert submit_feedback(client, section_id, student_id, "Admin note").status_code == 200


def test_feedback_requires_content_and_reflection(released_feedback_setup) -> None:
    client, _, section_id, _, student_id = released_feedback_setup
    login(client, "instructor@example.edu")
    blank = submit_feedback(client, section_id, student_id, "   ")
    assert blank.status_code == 422

    submit_feedback(client, section_id, student_id, "Read these notes.")
    login(client, "student@example.edu")
    empty_reflection = acknowledge(client, section_id, "   ")
    assert empty_reflection.status_code == 422


def test_instructor_feedback_list_shows_acknowledgement_status(
    released_feedback_setup,
) -> None:
    client, _, section_id, _, student_id = released_feedback_setup
    login(client, "instructor@example.edu")
    submit_feedback(client, section_id, student_id, "Please review the rubric.")

    pending = client.get(f"/api/sections/{section_id}/feedback")
    assert pending.status_code == 200
    assert pending.json()[0]["student_id"] == student_id
    assert pending.json()[0]["acknowledgement_required"] is True

    login(client, "student@example.edu")
    acknowledge(client, section_id)

    login(client, "instructor@example.edu")
    done = client.get(f"/api/sections/{section_id}/feedback")
    assert done.json()[0]["acknowledged"] is True
    assert done.json()[0]["reflection"] == "I will revise the essay structure."
