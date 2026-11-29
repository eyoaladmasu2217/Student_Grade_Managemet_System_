import base64
import binascii
import hashlib
import hmac
import secrets

MAX_PASSWORD_BYTES = 1024


def _password_bytes(password: str) -> bytes:
    encoded = password.encode("utf-8")
    if len(encoded) > MAX_PASSWORD_BYTES:
        raise ValueError("Password exceeds the maximum length")
    return encoded


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived_key = hashlib.scrypt(
        _password_bytes(password),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=64,
    )
    salt_text = base64.urlsafe_b64encode(salt).decode("ascii")
    key_text = base64.urlsafe_b64encode(derived_key).decode("ascii")
    return f"scrypt$16384${salt_text}${key_text}"


def verify_password(password: str, password_hash: str) -> bool:
    try:
        password_bytes = _password_bytes(password)
        algorithm, cost_text, salt_text, expected_key_text = password_hash.split("$", 3)
        if algorithm != "scrypt" or cost_text != "16384":
            return False
        salt = base64.b64decode(salt_text.encode("ascii"), altchars=b"-_", validate=True)
        expected_key = base64.b64decode(
            expected_key_text.encode("ascii"), altchars=b"-_", validate=True
        )
    except (ValueError, UnicodeEncodeError, binascii.Error):
        return False

    if not 16 <= len(salt) <= 64 or len(expected_key) != 64:
        return False

    actual_key = hashlib.scrypt(
        password_bytes,
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=len(expected_key),
    )
    return hmac.compare_digest(actual_key, expected_key)


_dummy_password_hash: str | None = None


def dummy_password_hash() -> str:
    global _dummy_password_hash
    if _dummy_password_hash is None:
        _dummy_password_hash = hash_password(secrets.token_urlsafe(32))
    return _dummy_password_hash


def verify_login_password(password: str, password_hash: str | None) -> bool:
    return verify_password(
        password, password_hash if password_hash is not None else dummy_password_hash()
    )


def create_session_token() -> str:
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
