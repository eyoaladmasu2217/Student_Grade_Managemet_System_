from contextlib import closing
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import app
from app.security import hash_password

PASSWORD = "a-secure-password"


@pytest.fixture
def client(tmp_path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SGMS_COOKIE_SECURE", "false")
    monkeypatch.setenv("SGMS_ALLOW_INSECURE_COOKIES", "true")
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.sqlite3")
    with TestClient(app) as test_client:
        with closing(sqlite3.connect(tmp_path / "test.sqlite3")) as connection:
            connection.execute(
                "INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, ?)",
                ("admin@example.edu", "Admin", hash_password(PASSWORD), "admin"),
            )
            connection.execute(
                "INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, ?)",
                ("instructor@example.edu", "Instructor", hash_password(PASSWORD), "instructor"),
            )
            connection.execute(
                "INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, ?)",
                ("student@example.edu", "Student", hash_password(PASSWORD), "student"),
            )
            connection.commit()
        yield test_client


def login(client: TestClient, email: str) -> None:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200


def setup_section(client: TestClient) -> dict:
    login(client, "admin@example.edu")
    year = client.post(
        "/api/academic-years",
        json={"name": "2026-2027", "start_date": "2026-09-01", "end_date": "2027-06-30"},
    ).json()
    term = client.post(
        f"/api/academic-years/{year['id']}/terms",
        json={"name": "Fall", "start_date": "2026-09-01", "end_date": "2026-12-20"},
    ).json()
    course = client.post("/api/courses", json={"code": "CS101", "title": "Intro"}).json()
    section = client.post(
        f"/api/courses/{course['id']}/sections",
        json={"term_id": term["id"], "instructor_id": 2, "section_code": "A"},
    ).json()
    return {"course": course, "section": section}


def test_course_and_section_detail_endpoints(client: TestClient) -> None:
    ids = setup_section(client)

    course = client.get(f"/api/courses/{ids['course']['id']}")
    section = client.get(f"/api/sections/{ids['section']['id']}")
    missing = client.get("/api/courses/9999")

    assert course.status_code == 200
    assert course.json()["code"] == "CS101"
    assert section.status_code == 200
    assert section.json()["section_code"] == "A"
    assert missing.status_code == 404


def test_student_cannot_access_unenrolled_section_detail(client: TestClient) -> None:
    ids = setup_section(client)
    client.post("/api/auth/logout")
    login(client, "student@example.edu")

    response = client.get(f"/api/sections/{ids['section']['id']}")

    assert response.status_code == 403