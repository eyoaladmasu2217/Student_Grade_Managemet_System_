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
            connection.commit()
        yield test_client


def login(client: TestClient) -> None:
    response = client.post(
        "/api/auth/login", json={"email": "admin@example.edu", "password": PASSWORD}
    )
    assert response.status_code == 200


def test_academic_year_and_term_detail_endpoints(client: TestClient) -> None:
    login(client)
    year = client.post(
        "/api/academic-years",
        json={"name": "2026-2027", "start_date": "2026-09-01", "end_date": "2027-06-30"},
    ).json()
    term = client.post(
        f"/api/academic-years/{year['id']}/terms",
        json={"name": "Fall", "start_date": "2026-09-01", "end_date": "2026-12-20"},
    ).json()

    year_response = client.get(f"/api/academic-years/{year['id']}")
    term_response = client.get(f"/api/academic-years/{year['id']}/terms/{term['id']}")
    missing_term = client.get(f"/api/academic-years/{year['id']}/terms/9999")

    assert year_response.status_code == 200
    assert year_response.json()["name"] == "2026-2027"
    assert term_response.status_code == 200
    assert term_response.json()["name"] == "Fall"
    assert missing_term.status_code == 404