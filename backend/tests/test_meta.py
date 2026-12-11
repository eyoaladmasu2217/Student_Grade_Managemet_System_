import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import create_app


def test_meta_endpoint(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.sqlite3")
    with TestClient(create_app()) as client:
        response = client.get("/api/meta")

    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "sgms-api"
    assert body["database_ok"] is True
    assert "utc_time" in body