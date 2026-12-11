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
                ("student@example.edu", "Student", hash_password(PASSWORD), "student"),
            )
            connection.commit()
        yield test_client


def login(client: TestClient, email: str) -> None:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200


def test_admin_can_get_user_detail(client: TestClient) -> None:
    login(client, "admin@example.edu")

    response = client.get("/api/users/2")

    assert response.status_code == 200
    assert response.json()["email"] == "student@example.edu"
    assert "password_hash" not in response.json()


def test_non_admin_cannot_get_user_detail(client: TestClient) -> None:
    login(client, "student@example.edu")

    response = client.get("/api/users/1")

    assert response.status_code == 403