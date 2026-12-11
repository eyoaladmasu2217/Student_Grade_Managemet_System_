from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.request_context import PROCESS_TIME_HEADER, REQUEST_ID_HEADER, add_request_context


def build_client() -> TestClient:
    app = FastAPI()
    app.middleware("http")(add_request_context)

    @app.get("/ping")
    def ping() -> dict[str, bool]:
        return {"ok": True}

    return TestClient(app)


def test_request_id_is_generated_when_missing() -> None:
    with build_client() as client:
        response = client.get("/ping")

    assert response.status_code == 200
    assert len(response.headers[REQUEST_ID_HEADER]) >= 16
    assert float(response.headers[PROCESS_TIME_HEADER]) >= 0


def test_request_id_is_preserved_from_client() -> None:
    with build_client() as client:
        response = client.get("/ping", headers={REQUEST_ID_HEADER: "req-12345"})

    assert response.headers[REQUEST_ID_HEADER] == "req-12345"