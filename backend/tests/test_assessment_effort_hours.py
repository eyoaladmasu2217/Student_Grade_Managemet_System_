import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import app
from app.security import hash_password

PASSWORD = "a-secure-password"


@pytest.fixture
def effort_setup(tmp_path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SGMS_COOKIE_SECURE", "false")
    monkeypatch.setenv("SGMS_ALLOW_INSECURE_COOKIES", "true")
    path = tmp_path / "test.sqlite3"
    monkeypatch.setattr(database, "DATABASE_PATH", path)
    with TestClient(app) as client:
        with closing(sqlite3.connect(path)) as connection:
            connection.executemany(
                "INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, ?)",
                [
                    ("instructor@example.edu", "Instructor", hash_password(PASSWORD), "instructor"),
                    ("student@example.edu", "Student", hash_password(PASSWORD), "student"),
                ],
            )
            instructor_id = connection.execute(
                "SELECT id FROM users WHERE email = ?", ("instructor@example.edu",)
            ).fetchone()[0]
            student_id = connection.execute(
                "SELECT id FROM users WHERE email = ?", ("student@example.edu",)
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
            connection.execute(
                "INSERT INTO courses (code, title) VALUES (?, ?)", ("CS101", "Computing")
            )
            course_id = connection.execute("SELECT id FROM courses").fetchone()[0]
            connection.execute(
                "INSERT INTO sections (course_id, term_id, instructor_id, section_code) VALUES (?, ?, ?, ?)",
                (course_id, term_id, instructor_id, "A"),
            )
            section_id = connection.execute("SELECT id FROM sections").fetchone()[0]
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
            connection.commit()
        yield client, path, section_id, category_id


def login(client: TestClient, email: str) -> None:
    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": PASSWORD},
    )
    assert response.status_code == 200


def test_assessment_effort_hours_defaults_and_round_trips(effort_setup) -> None:
    client, _, section_id, category_id = effort_setup
    login(client, "instructor@example.edu")

    created = client.post(
        f"/api/categories/{category_id}/assessments",
        json={"title": "Essay", "max_points": 50, "effort_hours": 4.5},
    )

    assert created.status_code == 201
    assert created.json()["effort_hours"] == 4.5

    default_created = client.post(
        f"/api/categories/{category_id}/assessments",
        json={"title": "Quiz", "max_points": 10},
    )
    assert default_created.status_code == 201
    assert default_created.json()["effort_hours"] == 1

    listed = client.get(f"/api/sections/{section_id}/assessments")
    assert listed.status_code == 200
    assert {row["title"]: row["effort_hours"] for row in listed.json()} == {
        "Essay": 4.5,
        "Quiz": 1,
    }


def test_assessment_effort_hours_must_be_positive(effort_setup) -> None:
    client, _, _, category_id = effort_setup
    login(client, "instructor@example.edu")

    response = client.post(
        f"/api/categories/{category_id}/assessments",
        json={"title": "Essay", "max_points": 50, "effort_hours": 0},
    )

    assert response.status_code == 422


def test_gradebook_and_simulation_expose_effort_hours(effort_setup) -> None:
    client, _, section_id, category_id = effort_setup
    login(client, "instructor@example.edu")
    created = client.post(
        f"/api/categories/{category_id}/assessments",
        json={"title": "Essay", "max_points": 50, "effort_hours": 3},
    )
    assert created.status_code == 201

    gradebook = client.get(f"/api/sections/{section_id}/gradebook")
    assert gradebook.status_code == 200
    assert gradebook.json()["assessments"][0]["effort_hours"] == 3

    login(client, "student@example.edu")
    simulation = client.get(f"/api/sections/{section_id}/what-if")
    assert simulation.status_code == 200
    assert simulation.json()["assessments"][0]["effort_hours"] == 3
