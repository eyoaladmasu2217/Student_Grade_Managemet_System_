import pytest
from fastapi.testclient import TestClient

from app import database
from app.main import create_app


def test_database_health_endpoint(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.sqlite3")
    with TestClient(create_app()) as client:
        response = client.get("/api/health/db")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}