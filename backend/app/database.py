import logging
import os
import sqlite3
from collections.abc import Iterator
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from app.config import SESSION_IDLE_TIMEOUT

logger = logging.getLogger("sgms.security")

DATABASE_PATH = Path(
    os.getenv(
        "SGMS_DATABASE_PATH",
        str(Path(__file__).resolve().parents[1] / "data" / "gradebook.sqlite3"),
    )
)

_PERMISSIONS_VERIFIED_PATH: str | None = None


def _restrict_permissions(path: Path, mode: int) -> None:
    try:
        os.chmod(path, mode)
    except OSError as error:
        logger.warning("Could not restrict permissions on %s: %s", path.name, error)


def _ensure_storage_permissions(*, include_db: bool = False) -> None:
    global _PERMISSIONS_VERIFIED_PATH
    db_key = str(DATABASE_PATH)
    if _PERMISSIONS_VERIFIED_PATH == db_key:
        return
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    _restrict_permissions(DATABASE_PATH.parent, 0o700)
    if include_db and DATABASE_PATH.exists():
        _restrict_permissions(DATABASE_PATH, 0o600)
        for suffix in ("-wal", "-shm"):
            sidecar = Path(str(DATABASE_PATH) + suffix)
            if sidecar.exists():
                _restrict_permissions(sidecar, 0o600)
        _PERMISSIONS_VERIFIED_PATH = str(DATABASE_PATH)


def connect() -> sqlite3.Connection:
    _ensure_storage_permissions()
    connection = sqlite3.connect(
        DATABASE_PATH,
        timeout=10,
        check_same_thread=False,
        cached_statements=128,
    )
    _ensure_storage_permissions(include_db=True)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA journal_mode = WAL")
    connection.execute("PRAGMA synchronous = NORMAL")
    connection.execute("PRAGMA busy_timeout = 10000")
    connection.execute("PRAGMA temp_store = MEMORY")
    connection.execute("PRAGMA cache_size = -64000")
    connection.execute("PRAGMA mmap_size = 134217728")
    return connection


def get_db() -> Iterator[sqlite3.Connection]:
    connection = connect()
    try:
        yield connection
    finally:
        try:
            connection.execute("PRAGMA optimize")
        except sqlite3.Error:
            pass
        connection.close()


def _legacy_timestamp(value: datetime) -> str:
    return value.strftime("%Y-%m-%dT%H:%M:%fZ")


def purge_expired_sessions() -> int:
    now = datetime.now(timezone.utc)
    idle_cutoff = now - SESSION_IDLE_TIMEOUT
    now_iso = now.isoformat()
    now_legacy = _legacy_timestamp(now)
    idle_iso = idle_cutoff.isoformat()
    idle_legacy = _legacy_timestamp(idle_cutoff)
    with closing(connect()) as connection:
        cursor = connection.execute(
            """
            DELETE FROM sessions
            WHERE expires_at <= ?
               OR expires_at <= ?
               OR last_seen_at < ?
               OR last_seen_at < ?
               OR (
                    last_seen_at IS NULL
                    AND (created_at < ? OR created_at < ?)
               )
            """,
            (now_iso, now_legacy, idle_iso, idle_legacy, idle_iso, idle_legacy),
        )
        removed = cursor.rowcount
        connection.commit()
    return removed


def initialize_database() -> None:
    global _PERMISSIONS_VERIFIED_PATH
    _PERMISSIONS_VERIFIED_PATH = None
    _ensure_storage_permissions()
    with closing(connect()) as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('admin', 'instructor', 'student')),
                is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            );

            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                last_seen_at TEXT,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            );

            CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);

            CREATE INDEX IF NOT EXISTS users_name_email_idx
                ON users(full_name, email, id);

            CREATE TABLE IF NOT EXISTS academic_years (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                CHECK (start_date <= end_date)
            );

            CREATE TABLE IF NOT EXISTS terms (
                id INTEGER PRIMARY KEY,
                academic_year_id INTEGER NOT NULL
                    REFERENCES academic_years(id) ON DELETE RESTRICT,
                name TEXT NOT NULL COLLATE NOCASE,
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                CHECK (start_date <= end_date),
                UNIQUE (academic_year_id, name)
            );

            CREATE INDEX IF NOT EXISTS terms_academic_year_idx
                ON terms(academic_year_id);

            CREATE TABLE IF NOT EXISTS courses (
                id INTEGER PRIMARY KEY,
                code TEXT NOT NULL UNIQUE COLLATE NOCASE,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS sections (
                id INTEGER PRIMARY KEY,
                course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
                term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
                instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                section_code TEXT NOT NULL,
                UNIQUE (course_id, term_id, section_code)
            );

            CREATE INDEX IF NOT EXISTS sections_term_id_idx ON sections(term_id);
            CREATE INDEX IF NOT EXISTS sections_instructor_id_idx ON sections(instructor_id);

            CREATE TABLE IF NOT EXISTS enrollments (
                id INTEGER PRIMARY KEY,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn')),
                enrolled_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                UNIQUE (section_id, student_id)
            );

            CREATE INDEX IF NOT EXISTS enrollments_student_id_idx
                ON enrollments(student_id, status);
            CREATE INDEX IF NOT EXISTS enrollments_section_status_idx
                ON enrollments(section_id, status, student_id);
            CREATE INDEX IF NOT EXISTS enrollments_status_idx
                ON enrollments(status);

            CREATE TABLE IF NOT EXISTS assessment_categories (
                id INTEGER PRIMARY KEY,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
                name TEXT NOT NULL COLLATE NOCASE,
                weight REAL NOT NULL CHECK (weight > 0 AND weight <= 100),
                UNIQUE (section_id, name)
            );

            CREATE TABLE IF NOT EXISTS assessments (
                id INTEGER PRIMARY KEY,
                category_id INTEGER NOT NULL
                    REFERENCES assessment_categories(id) ON DELETE RESTRICT,
                title TEXT NOT NULL COLLATE NOCASE,
                max_points REAL NOT NULL CHECK (max_points > 0),
                due_date TEXT,
                effort_hours REAL NOT NULL DEFAULT 1 CHECK (effort_hours > 0),
                UNIQUE (category_id, title)
            );

            CREATE INDEX IF NOT EXISTS assessments_category_id_idx
                ON assessments(category_id);

            CREATE TABLE IF NOT EXISTS assessment_scores (
                id INTEGER PRIMARY KEY,
                assessment_id INTEGER NOT NULL
                    REFERENCES assessments(id) ON DELETE RESTRICT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                points REAL NOT NULL CHECK (points >= 0),
                updated_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                UNIQUE (assessment_id, student_id)
            );

            CREATE INDEX IF NOT EXISTS assessment_scores_student_idx
                ON assessment_scores(student_id);

            CREATE TABLE IF NOT EXISTS grade_bands (
                code TEXT PRIMARY KEY COLLATE NOCASE,
                minimum_percentage REAL NOT NULL UNIQUE
                    CHECK (minimum_percentage >= 0 AND minimum_percentage <= 100)
            );

            CREATE TABLE IF NOT EXISTS section_releases (
                section_id INTEGER PRIMARY KEY REFERENCES sections(id) ON DELETE RESTRICT,
                released_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                released_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            );

            CREATE TABLE IF NOT EXISTS released_grades (
                section_id INTEGER NOT NULL REFERENCES section_releases(section_id) ON DELETE RESTRICT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                percentage REAL NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
                letter_grade TEXT NOT NULL,
                PRIMARY KEY (section_id, student_id)
            );

            CREATE INDEX IF NOT EXISTS released_grades_student_idx
                ON released_grades(student_id);

            CREATE TABLE IF NOT EXISTS grade_corrections (
                id INTEGER PRIMARY KEY,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE RESTRICT,
                previous_points REAL NOT NULL,
                new_points REAL NOT NULL,
                previous_percentage REAL NOT NULL,
                new_percentage REAL NOT NULL,
                previous_letter_grade TEXT NOT NULL,
                new_letter_grade TEXT NOT NULL,
                changed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                reason TEXT NOT NULL,
                reason_code TEXT NOT NULL DEFAULT 'other',
                status TEXT NOT NULL DEFAULT 'approved'
                    CHECK (status IN ('pending', 'approved', 'rejected')),
                requested_by INTEGER REFERENCES users(id) ON DELETE RESTRICT,
                reviewed_by INTEGER REFERENCES users(id) ON DELETE RESTRICT,
                reviewed_at TEXT,
                review_note TEXT,
                changed_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS grade_corrections_section_idx
                ON grade_corrections(section_id, changed_at DESC);

            CREATE TABLE IF NOT EXISTS grade_change_events (
                id INTEGER PRIMARY KEY,
                correction_id INTEGER NOT NULL
                    REFERENCES grade_corrections(id) ON DELETE CASCADE,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
                event TEXT NOT NULL CHECK (event IN ('requested', 'approved', 'rejected')),
                actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                note TEXT NOT NULL DEFAULT '',
                occurred_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS grade_change_events_section_idx
                ON grade_change_events(section_id, occurred_at DESC);

            CREATE TRIGGER IF NOT EXISTS grade_change_events_no_update
            BEFORE UPDATE ON grade_change_events
            BEGIN
                SELECT RAISE(ABORT, 'grade change events are immutable');
            END;

            CREATE TRIGGER IF NOT EXISTS grade_change_events_no_delete
            BEFORE DELETE ON grade_change_events
            BEGIN
                SELECT RAISE(ABORT, 'grade change events are immutable');
            END;

            CREATE TABLE IF NOT EXISTS grade_feedback (
                id INTEGER PRIMARY KEY,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                feedback_text TEXT NOT NULL,
                created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                UNIQUE (section_id, student_id)
            );

            CREATE INDEX IF NOT EXISTS grade_feedback_student_idx
                ON grade_feedback(student_id);

            CREATE TABLE IF NOT EXISTS feedback_acknowledgements (
                id INTEGER PRIMARY KEY,
                feedback_id INTEGER NOT NULL
                    REFERENCES grade_feedback(id) ON DELETE CASCADE,
                section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
                student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                reflection TEXT NOT NULL DEFAULT '',
                acknowledged_at TEXT NOT NULL
                    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            );

            CREATE INDEX IF NOT EXISTS feedback_acknowledgements_feedback_idx
                ON feedback_acknowledgements(feedback_id, acknowledged_at DESC);

            CREATE TRIGGER IF NOT EXISTS feedback_acknowledgements_no_update
            BEFORE UPDATE ON feedback_acknowledgements
            BEGIN
                SELECT RAISE(ABORT, 'feedback acknowledgements are immutable');
            END;

            CREATE TRIGGER IF NOT EXISTS feedback_acknowledgements_no_delete
            BEFORE DELETE ON feedback_acknowledgements
            BEGIN
                SELECT RAISE(ABORT, 'feedback acknowledgements are immutable');
            END;
            """
        )
        session_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(sessions)")
        }
        if "last_seen_at" not in session_columns:
            connection.execute("ALTER TABLE sessions ADD COLUMN last_seen_at TEXT")

        correction_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(grade_corrections)")
        }
        if "reason_code" not in correction_columns:
            connection.execute(
                "ALTER TABLE grade_corrections "
                "ADD COLUMN reason_code TEXT NOT NULL DEFAULT 'other'"
            )
        if "status" not in correction_columns:
            connection.execute(
                "ALTER TABLE grade_corrections "
                "ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'"
            )
        if "requested_by" not in correction_columns:
            connection.execute(
                "ALTER TABLE grade_corrections ADD COLUMN requested_by INTEGER"
            )
        if "reviewed_by" not in correction_columns:
            connection.execute(
                "ALTER TABLE grade_corrections ADD COLUMN reviewed_by INTEGER"
            )
        if "reviewed_at" not in correction_columns:
            connection.execute("ALTER TABLE grade_corrections ADD COLUMN reviewed_at TEXT")
        if "review_note" not in correction_columns:
            connection.execute("ALTER TABLE grade_corrections ADD COLUMN review_note TEXT")
        connection.execute(
            "CREATE INDEX IF NOT EXISTS grade_corrections_status_idx "
            "ON grade_corrections(status, changed_at DESC)"
        )

        assessment_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(assessments)")
        }
        if "effort_hours" not in assessment_columns:
            connection.execute(
                "ALTER TABLE assessments "
                "ADD COLUMN effort_hours REAL NOT NULL DEFAULT 1"
            )

        connection.executemany(
            """
            INSERT OR IGNORE INTO grade_bands (code, minimum_percentage)
            VALUES (?, ?)
            """,
            [("A", 90), ("B", 80), ("C", 70), ("D", 60), ("F", 0)],
        )
        connection.commit()
    _restrict_permissions(DATABASE_PATH, 0o600)
    for suffix in ("-wal", "-shm"):
        sidecar = Path(str(DATABASE_PATH) + suffix)
        if sidecar.exists():
            _restrict_permissions(sidecar, 0o600)

    try:
        from app.grade_scale import invalidate_grade_bands_cache

        invalidate_grade_bands_cache()
    except Exception:
        pass




