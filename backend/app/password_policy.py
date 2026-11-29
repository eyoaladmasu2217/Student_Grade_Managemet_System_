import re

COMMON_PASSWORDS = frozenset(
    {
        "password123456",
        "password12345",
        "qwerty123456",
        "letmein12345",
        "adminadmin123",
        "welcome123456",
        "123456789012",
        "aaaaaaaaaaaa",
        "password1234",
        "password1234567",
        "password12345678",
        "qwerty12345",
        "letmein123456",
        "admin12345678",
        "welcome12345",
        "iloveyou12345",
        "abc123456789",
        "111111111111",
        "000000000000",
    }
)
SIMPLE_SEQUENCES = re.compile(r"(0123|1234|2345|3456|4567|5678|6789|abcd|qwer)")


def validate_password(
    password: str, email: str | None = None, full_name: str | None = None
) -> str:
    lowered = password.casefold()
    if lowered in COMMON_PASSWORDS:
        raise ValueError("Choose a password that is not commonly used")
    if len(set(password)) < 4:
        raise ValueError("Password must contain at least four distinct characters")
    if SIMPLE_SEQUENCES.search(lowered):
        raise ValueError("Password must not contain a simple sequence")
    if email:
        local_part = email.split("@", 1)[0].casefold()
        if len(local_part) >= 4 and local_part in lowered:
            raise ValueError("Password must not contain your email name")
    if full_name:
        name_parts = re.findall(r"[^\W\d_]{4,}", full_name.casefold())
        if any(part in lowered for part in name_parts):
            raise ValueError("Password must not contain your name")
    return password
