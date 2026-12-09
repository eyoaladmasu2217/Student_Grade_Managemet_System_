from contextlib import closing
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import database
from app.login_guard import login_throttle
from app.main import create_app
from app.security import hash_password

EMAIL = "learner@example.edu"
PASSWORD = "a-secure-password"


@pytest.fixture
def client(tmp_path, monkeypatch: pytest.MonkeyPatch):
    login_throttle.reset()
    monkeypatch.setenv("SGMS_COOKIE_SECURE", "false")
    monkeypatch.setenv("SGMS_ALLOW_INSECURE_COOKIES", "true")
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.sqlite3")
    with TestClient(create_app()) as test_client:
        with closing(sqlite3.connect(tmp_path / "test.sqlite3")) as connection:
            connection.execute(
                "INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, ?)",
                (EMAIL, "Learner", hash_password(PASSWORD), "student"),
            )
            connection.commit()
        yield test_client
    login_throttle.reset()


@pytest.mark.parametrize(
    "submitted_email",
    ["learner@example.edu", "LEARNER@EXAMPLE.EDU", "  Learner@Example.Edu  "],
)
def test_sign_in_accepts_any_email_case(client: TestClient, submitted_email: str) -> None:
    response = client.post(
        "/api/auth/login",
        json={"email": submitted_email, "password": PASSWORD},
    )

    assert response.status_code == 200
    assert response.json()["email"] == EMAIL
