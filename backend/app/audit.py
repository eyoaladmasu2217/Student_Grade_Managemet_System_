import json
import logging

logger = logging.getLogger("sgms.security")
SENSITIVE_DETAIL_MARKERS = ("password", "token", "secret")


def _safe_detail(key: str, value: object) -> str:
    lowered_key = key.casefold()
    if any(marker in lowered_key for marker in SENSITIVE_DETAIL_MARKERS):
        return "redacted"
    return str(value).replace("\n", "\\n")[:200]


def log_security_event(event: str, outcome: str, **details: object) -> None:
    safe_details = {key: _safe_detail(key, value) for key, value in details.items()}
    logger.log(
        logging.WARNING if outcome == "failure" else logging.INFO,
        "SECURITY event=%s outcome=%s details=%s",
        event,
        outcome,
        json.dumps(safe_details, sort_keys=True),
    )
