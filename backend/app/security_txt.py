import os
from datetime import datetime, timedelta, timezone

DEFAULT_SECURITY_CONTACT = "mailto:security@bitscollege.edu.et"
DISCLOSURE_WINDOW = timedelta(days=365)


def security_contact() -> str:
    return (
        os.getenv("SGMS_SECURITY_CONTACT", "").strip() or DEFAULT_SECURITY_CONTACT
    )


def render_security_txt(
    base_url: str,
    *,
    contact: str | None = None,
    now: datetime | None = None,
) -> str:
    issued = now or datetime.now(timezone.utc)
    expires = issued + DISCLOSURE_WINDOW
    lines = [
        f"Contact: {contact or security_contact()}",
        f"Expires: {expires.strftime('%Y-%m-%dT%H:%M:%SZ')}",
        "Preferred-Languages: en",
        f"Canonical: {base_url.rstrip('/')}/.well-known/security.txt",
    ]
    return "\n".join(lines) + "\n"
