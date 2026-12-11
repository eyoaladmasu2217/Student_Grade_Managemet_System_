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
            connection.commit()
        yield test_client


def login(client: TestClient, email: str) -> None:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200


def setup_section(client: TestClient) -> int:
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
    return section["id"]


def test_empty_category_can_be_deleted(client: TestClient) -> None:
    section_id = setup_section(client)
    client.post("/api/auth/logout")
    login(client, "instructor@example.edu")
    category = client.post(
        f"/api/sections/{section_id}/categories",
        json={"name": "Homework", "weight": 100},
    ).json()

    response = client.delete(f"/api/categories/{category['id']}")

    assert response.status_code == 204
    rows = client.get(f"/api/sections/{section_id}/categories").json()
    assert rows == []