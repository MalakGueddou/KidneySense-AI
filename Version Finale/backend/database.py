"""
KidneySense-AI SQLite persistence layer.
Passwords are hashed in main.py; this module stores only password hashes.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "kidneysense.db"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    connection = sqlite3.connect(DATABASE_PATH, timeout=30)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA journal_mode = WAL")
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def _ensure_column(
    connection: sqlite3.Connection,
    table_name: str,
    column_name: str,
    column_definition: str,
) -> None:
    existing = {
        row["name"]
        for row in connection.execute(f"PRAGMA table_info({table_name})").fetchall()
    }
    if column_name not in existing:
        connection.execute(
            f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_definition}"
        )


def init_db() -> None:
    schema = """
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('patient', 'doctor', 'admin')),
        full_name TEXT,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doctor_authorizations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doctor_id_code TEXT NOT NULL UNIQUE,
        clinic_name TEXT,
        is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1)),
        used_by_user_id INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (used_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER UNIQUE,
        full_name TEXT NOT NULL,
        date_of_birth TEXT,
        age INTEGER,
        gender TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        assigned_doctor_name TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS assessments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER,
        created_by_user_id INTEGER,
        model_name TEXT NOT NULL CHECK (
            model_name IN ('model1_uci_ckd', 'model2_survival', 'model3_esrd')
        ),
        task_name TEXT NOT NULL,
        input_data_json TEXT NOT NULL,
        result_data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS medical_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        doctor_user_id INTEGER,
        doctor_name TEXT,
        note_text TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
        FOREIGN KEY (doctor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        doctor_user_id INTEGER,
        appointment_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'scheduled'
            CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
        ui_status TEXT,
        clinician_name TEXT,
        appointment_type TEXT,
        location TEXT,
        notes TEXT,
        reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
        FOREIGN KEY (doctor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS dialysis_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        session_at TEXT NOT NULL,
        duration_minutes INTEGER,
        modality TEXT,
        pre_weight_kg REAL,
        post_weight_kg REAL,
        blood_pressure INTEGER,
        feeling TEXT,
        created_by_user_id INTEGER,
        status TEXT NOT NULL DEFAULT 'completed'
            CHECK (status IN ('scheduled', 'completed', 'cancelled')),
        notes TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_assessments_patient_created
        ON assessments(patient_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_assessments_model
        ON assessments(model_name);
    CREATE INDEX IF NOT EXISTS idx_appointments_patient_date
        ON appointments(patient_id, appointment_at);
    CREATE INDEX IF NOT EXISTS idx_dialysis_patient_date
        ON dialysis_sessions(patient_id, session_at);
    CREATE INDEX IF NOT EXISTS idx_notes_patient_created
        ON medical_notes(patient_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_expiry
        ON auth_sessions(user_id, expires_at);
    """
    with get_connection() as connection:
        connection.executescript(schema)
        _ensure_column(connection, "users", "full_name", "TEXT")
        _ensure_column(connection, "patients", "age", "INTEGER")
        _ensure_column(connection, "patients", "assigned_doctor_name", "TEXT")
        _ensure_column(connection, "medical_notes", "doctor_name", "TEXT")
        _ensure_column(connection, "dialysis_sessions", "modality", "TEXT")
        _ensure_column(connection, "dialysis_sessions", "pre_weight_kg", "REAL")
        _ensure_column(connection, "dialysis_sessions", "post_weight_kg", "REAL")
        _ensure_column(connection, "dialysis_sessions", "blood_pressure", "INTEGER")
        _ensure_column(connection, "dialysis_sessions", "feeling", "TEXT")
        _ensure_column(connection, "dialysis_sessions", "created_by_user_id", "INTEGER")
        _ensure_column(connection, "appointments", "ui_status", "TEXT")
        _ensure_column(connection, "appointments", "clinician_name", "TEXT")
        _ensure_column(connection, "appointments", "appointment_type", "TEXT")
        _ensure_column(connection, "appointments", "location", "TEXT")
        _ensure_column(connection, "appointments", "notes", "TEXT")


def _json_dump(value: dict[str, Any]) -> str:
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


def create_user(
    email: str,
    password_hash: str,
    role: str = "patient",
    full_name: str | None = None,
) -> int:
    normalized_email = email.strip().lower()
    normalized_role = role.strip().lower()
    normalized_name = full_name.strip() if full_name and full_name.strip() else None
    if not normalized_email or not password_hash:
        raise ValueError("Email and password hash are required.")
    if normalized_role not in {"patient", "doctor", "admin"}:
        raise ValueError("Invalid user role.")

    with get_connection() as connection:
        cursor = connection.execute(
            """INSERT INTO users (email, password_hash, role, full_name, created_at)
               VALUES (?, ?, ?, ?, ?)""",
            (normalized_email, password_hash, normalized_role, normalized_name, utc_now()),
        )
        return int(cursor.lastrowid)


def update_user_full_name(user_id: int, full_name: str) -> None:
    cleaned = full_name.strip()
    if not cleaned:
        raise ValueError("Full name cannot be empty.")
    with get_connection() as connection:
        connection.execute(
            "UPDATE users SET full_name = ? WHERE id = ?",
            (cleaned, user_id),
        )


def get_user_by_email(email: str) -> dict[str, Any] | None:
    with get_connection() as connection:
        row = connection.execute(
            """SELECT id, email, password_hash, role, full_name, is_active, created_at
               FROM users WHERE email = ? COLLATE NOCASE""",
            (email.strip().lower(),),
        ).fetchone()
    return dict(row) if row else None


def get_user_by_id(user_id: int) -> dict[str, Any] | None:
    with get_connection() as connection:
        row = connection.execute(
            """SELECT id, email, role, full_name, is_active, created_at
               FROM users WHERE id = ?""",
            (user_id,),
        ).fetchone()
    return dict(row) if row else None


def create_doctor_authorization(doctor_id_code: str, clinic_name: str = "KidneySense Clinic") -> int:
    code = doctor_id_code.strip()
    with get_connection() as connection:
        cur = connection.execute(
            """INSERT INTO doctor_authorizations (doctor_id_code, clinic_name, created_at)
               VALUES (?, ?, ?)""",
            (code, clinic_name.strip(), utc_now()),
        )
        return int(cur.lastrowid)


def verify_and_consume_doctor_id(doctor_id_code: str, user_id: int) -> bool:
    code = doctor_id_code.strip()
    with get_connection() as connection:
        row = connection.execute(
            """SELECT id, is_used FROM doctor_authorizations
               WHERE doctor_id_code = ?""",
            (code,),
        ).fetchone()

        if not row or row["is_used"] == 1:
            return False

        connection.execute(
            """UPDATE doctor_authorizations
               SET is_used = 1, used_by_user_id = ?
               WHERE id = ?""",
            (user_id, row["id"]),
        )
        return True


def create_patient(
    full_name: str,
    user_id: int | None = None,
    date_of_birth: str | None = None,
    age: int | None = None,
    gender: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    address: str | None = None,
    assigned_doctor_name: str | None = None,
) -> int:
    if not full_name.strip():
        raise ValueError("Patient full name is required.")
    now = utc_now()
    doctor_name = (
        assigned_doctor_name.strip()
        if assigned_doctor_name and assigned_doctor_name.strip()
        else None
    )
    with get_connection() as connection:
        cursor = connection.execute(
            """INSERT INTO patients
               (user_id, full_name, date_of_birth, age, gender, phone, email,
                address, assigned_doctor_name, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user_id,
                full_name.strip(),
                date_of_birth,
                age,
                gender,
                phone,
                email,
                address,
                doctor_name,
                now,
                now,
            ),
        )
        return int(cursor.lastrowid)


def get_patient_by_user_id(user_id: int) -> dict[str, Any] | None:
    with get_connection() as connection:
        row = connection.execute(
            """SELECT id, user_id, full_name, date_of_birth, age, gender, phone,
                      email, address, assigned_doctor_name, created_at, updated_at
               FROM patients WHERE user_id = ?""",
            (user_id,),
        ).fetchone()
    return dict(row) if row else None


def update_patient_assigned_doctor(patient_id: int, doctor_name: str | None) -> str | None:
    cleaned = doctor_name.strip() if doctor_name and doctor_name.strip() else None
    with get_connection() as connection:
        connection.execute(
            """UPDATE patients
               SET assigned_doctor_name = ?, updated_at = ?
               WHERE id = ?""",
            (cleaned, utc_now(), patient_id),
        )
    return cleaned


def update_patient_demographics(
    patient_id: int,
    age: int | None = None,
    gender: str | None = None,
) -> None:
    updates = []
    params: list[Any] = []
    if age is not None:
        updates.append("age = ?")
        params.append(int(age))
    if gender is not None and gender.strip():
        updates.append("gender = ?")
        params.append(gender.strip())
    if not updates:
        return

    updates.append("updated_at = ?")
    params.append(utc_now())
    params.append(patient_id)

    with get_connection() as connection:
        connection.execute(
            f"UPDATE patients SET {', '.join(updates)} WHERE id = ?",
            params,
        )


def create_session(user_id: int, token_hash: str, expires_at: str) -> None:
    with get_connection() as connection:
        connection.execute(
            """INSERT INTO auth_sessions
               (user_id, token_hash, expires_at, created_at)
               VALUES (?, ?, ?, ?)""",
            (user_id, token_hash, expires_at, utc_now()),
        )


def get_session_user(token_hash: str) -> dict[str, Any] | None:
    now = utc_now()
    with get_connection() as connection:
        row = connection.execute(
            """SELECT u.id, u.email, u.role, u.full_name, u.is_active, u.created_at
               FROM auth_sessions s
               JOIN users u ON u.id = s.user_id
               WHERE s.token_hash = ? AND s.expires_at > ?""",
            (token_hash, now),
        ).fetchone()
    return dict(row) if row and row["is_active"] == 1 else None


def delete_session(token_hash: str) -> None:
    with get_connection() as connection:
        connection.execute(
            "DELETE FROM auth_sessions WHERE token_hash = ?",
            (token_hash,),
        )


def save_assessment(
    model_name: str,
    task_name: str,
    input_data: dict[str, Any],
    result_data: dict[str, Any],
    patient_id: int | None = None,
    created_by_user_id: int | None = None,
) -> int:
    allowed_models = {"model1_uci_ckd", "model2_survival", "model3_esrd"}
    if model_name not in allowed_models:
        raise ValueError(f"Unsupported model_name: {model_name}")
    with get_connection() as connection:
        cursor = connection.execute(
            """INSERT INTO assessments
               (patient_id, created_by_user_id, model_name, task_name,
                input_data_json, result_data_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                patient_id,
                created_by_user_id,
                model_name,
                task_name,
                _json_dump(input_data),
                _json_dump(result_data),
                utc_now(),
            ),
        )
        return int(cursor.lastrowid)


def get_patient_assessments(patient_id: int) -> list[dict[str, Any]]:
    with get_connection() as connection:
        rows = connection.execute(
            """SELECT id, patient_id, created_by_user_id, model_name,
                      task_name, input_data_json, result_data_json, created_at
               FROM assessments
               WHERE patient_id = ?
               ORDER BY created_at DESC, id DESC""",
            (patient_id,),
        ).fetchall()
    items = []
    for row in rows:
        item = dict(row)
        item["input_data"] = json.loads(item.pop("input_data_json"))
        item["result_data"] = json.loads(item.pop("result_data_json"))
        items.append(item)
    return items


def get_database_status() -> dict[str, Any]:
    tables = [
        "users", "patients", "assessments", "medical_notes",
        "appointments", "dialysis_sessions", "auth_sessions",
        "doctor_authorizations",
    ]
    with get_connection() as connection:
        counts = {
            table: int(connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])
            for table in tables
        }
    return {"database": DATABASE_PATH.name, "status": "connected", "tables": counts}