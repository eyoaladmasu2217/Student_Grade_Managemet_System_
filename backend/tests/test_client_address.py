from starlette.requests import Request

from app.auth import client_address


def make_request(headers: dict[str, str] | None = None) -> Request:
    raw_headers = [
        (name.lower().encode("latin-1"), value.encode("latin-1"))
        for name, value in (headers or {}).items()
    ]
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": raw_headers,
            "client": ("10.0.0.5", 4242),
        }
    )


def test_uses_socket_address_by_default(monkeypatch) -> None:
    monkeypatch.delenv("SGMS_TRUST_PROXY", raising=False)
    request = make_request({"x-forwarded-for": "203.0.113.9"})

    assert client_address(request) == "10.0.0.5"


def test_uses_first_forwarded_hop_when_trusted(monkeypatch) -> None:
    monkeypatch.setenv("SGMS_TRUST_PROXY", "true")
    request = make_request({"x-forwarded-for": " 203.0.113.9 , 10.0.0.1"})

    assert client_address(request) == "203.0.113.9"


def test_falls_back_when_forwarded_header_is_empty(monkeypatch) -> None:
    monkeypatch.setenv("SGMS_TRUST_PROXY", "true")
    request = make_request({"x-forwarded-for": "   "})

    assert client_address(request) == "10.0.0.5"


def test_caps_forwarded_address_length(monkeypatch) -> None:
    monkeypatch.setenv("SGMS_TRUST_PROXY", "1")
    request = make_request({"x-forwarded-for": "a" * 200})

    assert client_address(request) == "a" * 64
