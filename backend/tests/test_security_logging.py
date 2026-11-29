from contextlib import closing
import logging
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import database
from app.audit import log_security_event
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


def security_messages(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [record.getMessage() for record in caplog.records if record.name == "sgms.security"]


def test_failed_login_is_logged_without_the_password(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.WARNING, logger="sgms.security"):
        response = client.post(
            "/api/auth/login",
            json={"email": "admin@example.edu", "password": "never-log-this-password"},
        )

    assert response.status_code == 401
    messages = security_messages(caplog)
    assert any("event=login outcome=failure" in message for message in messages)
    assert all("never-log-this-password" not in message for message in messages)


def test_successful_login_is_logged(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO, logger="sgms.security"):
        client.post(
            "/api/auth/login", json={"email": "admin@example.edu", "password": PASSWORD}
        )

    assert any("event=login outcome=success" in message for message in security_messages(caplog))


def test_admin_user_creation_is_logged(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    client.post("/api/auth/login", json={"email": "admin@example.edu", "password": PASSWORD})
    with caplog.at_level(logging.INFO, logger="sgms.security"):
        response = client.post(
            "/api/users",
            json={
                "email": "new@example.edu",
                "full_name": "New User",
                "password": "another-secure-password",
                "role": "student",
            },
        )

    assert response.status_code == 201
    messages = security_messages(caplog)
    assert any("event=user_created outcome=success" in message for message in messages)
    assert all("another-secure-password" not in message for message in messages)


def test_self_deactivation_attempt_is_logged(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    client.post("/api/auth/login", json={"email": "admin@example.edu", "password": PASSWORD})

    with caplog.at_level(logging.WARNING, logger="sgms.security"):
        response = client.patch("/api/users/1/active", json={"is_active": False})

    assert response.status_code == 400
    assert any(
        "event=account_status_changed outcome=failure" in message
        and "self_deactivation" in message
        for message in security_messages(caplog)
    )


def test_invalid_session_is_logged(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    client.cookies.set("sgms_session", "valid-looking-but-unknown-token")

    with caplog.at_level(logging.WARNING, logger="sgms.security"):
        response = client.get("/api/auth/me")

    assert response.status_code == 401
    assert any(
        "event=session outcome=failure" in message
        and "invalid_session" in message
        for message in security_messages(caplog)
    )


def test_blocked_cross_origin_write_is_logged(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.WARNING, logger="sgms.security"):
        response = client.post(
            "/api/auth/login",
            json={"email": "admin@example.edu", "password": PASSWORD},
            headers={"origin": "https://attacker.example"},
        )

    assert response.status_code == 403
    assert any("event=csrf outcome=failure" in message for message in security_messages(caplog))


def test_authorization_denial_is_logged(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    client.post("/api/auth/login", json={"email": "admin@example.edu", "password": PASSWORD})

    with caplog.at_level(logging.WARNING, logger="sgms.security"):
        response = client.get("/api/enrollments/mine")

    assert response.status_code == 403
    assert any(
        "event=authorization outcome=failure" in message for message in security_messages(caplog)
    )


def test_sensitive_details_are_redacted(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO, logger="sgms.security"):
        log_security_event(
            "test_event",
            "failure",
            password="never-log-this-password",
            session_token="never-log-this-token",
        )

    message = security_messages(caplog)[0]
    assert "never-log-this-password" not in message
    assert "never-log-this-token" not in message
    assert message.count("redacted") == 2


def test_log_details_are_single_line(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO, logger="sgms.security"):
        log_security_event("test_event", "success", detail="first\nsecond")

    message = security_messages(caplog)[0]
    assert "first\\\\nsecond" in message
    assert "\n" not in message


def test_log_details_escape_all_control_characters(
    caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.INFO, logger="sgms.security"):
        log_security_event("test_event", "success", detail="first\rsecond\tthird\x00")

    message = security_messages(caplog)[0]
    assert "first\\\\rsecond" in message
    assert "second\\\\tthird" in message
    assert all(character not in message for character in "\r\t\x00")
