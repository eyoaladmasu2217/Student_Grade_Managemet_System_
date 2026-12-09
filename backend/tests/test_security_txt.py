from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import create_app
from app.security_txt import DISCLOSURE_WINDOW, render_security_txt


def test_render_security_txt_includes_required_fields() -> None:
    issued = datetime(2026, 1, 1, tzinfo=timezone.utc)

    text = render_security_txt(
        "https://grades.example.edu/",
        contact="mailto:security@example.edu",
        now=issued,
    )

    expires = issued + DISCLOSURE_WINDOW
    assert "Contact: mailto:security@example.edu" in text
    assert f"Expires: {expires.strftime('%Y-%m-%dT%H:%M:%SZ')}" in text
    assert "Canonical: https://grades.example.edu/.well-known/security.txt" in text
    assert "Preferred-Languages: en" in text


def test_security_txt_uses_configured_contact(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SGMS_SECURITY_CONTACT", "mailto:soc@example.edu")

    assert "Contact: mailto:soc@example.edu" in render_security_txt("https://a.example")


def test_security_txt_endpoint_is_served(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SGMS_COOKIE_SECURE", "false")
    monkeypatch.setenv("SGMS_ALLOW_INSECURE_COOKIES", "true")
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.sqlite3")

    with TestClient(create_app()) as client:
        response = client.get("/.well-known/security.txt")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert "Contact:" in response.text
    assert "Expires:" in response.text
