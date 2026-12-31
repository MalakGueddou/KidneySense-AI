from __future__ import annotations
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
import hashlib
import json
import math
import re
import secrets

import joblib
import pandas as pd

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from database import (
    create_patient,
    create_session,
    create_user,
    delete_session,
    get_connection,
    get_database_status,
    get_patient_assessments,
    get_patient_by_user_id,
    get_session_user,
    get_user_by_email,
    init_db,
    save_assessment,
    update_patient_assigned_doctor,
    update_patient_demographics,
    update_user_full_name,
    verify_and_consume_doctor_id,
    utc_now,
)


# =====================================================
# AUTHENTICATION & HELPERS
# =====================================================

bearer_scheme = HTTPBearer(auto_error=False)
SESSION_DAYS = 7


def validate_email_address(email: str) -> str:
    normalized = email.strip().lower()

    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
        raise HTTPException(status_code=422, detail="Invalid email address.")

    return normalized


def normalize_doctor_name(name: str | None) -> str:
    if not name:
        return ""
    cleaned = name.strip().lower()
    cleaned = re.sub(r"^dr\.?\s+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


def get_doctor_display_name(user: dict) -> str:
    full_name = (user.get("full_name") or "").strip()
    return full_name if full_name else user["email"]


def is_patient_followed_by_doctor(assigned_doctor_name: str | None, doctor_user: dict) -> bool:
    assigned_norm = normalize_doctor_name(assigned_doctor_name)
    if not assigned_norm:
        return False

    doctor_name_norm = normalize_doctor_name(doctor_user.get("full_name"))
    doctor_email_norm = (doctor_user.get("email") or "").strip().lower()

    if doctor_name_norm and assigned_norm == doctor_name_norm:
        return True
    if doctor_email_norm and assigned_doctor_name.strip().lower() == doctor_email_norm:
        return True
    return False


def format_gender_label(raw_gender) -> str | None:
    if raw_gender is None:
        return None
    if isinstance(raw_gender, (int, float)):
        if raw_gender == 1:
            return "Male"
        if raw_gender == 0:
            return "Female"
        return None
    text = str(raw_gender).strip().lower()
    if text in {"1", "1.0", "male", "m"}:
        return "Male"
    if text in {"0", "0.0", "female", "f"}:
        return "Female"
    return str(raw_gender).strip() or None


def infer_demographics_from_assessments(assessments: list[dict]) -> tuple[int | None, str | None]:
    inferred_age: int | None = None
    inferred_gender: str | None = None

    for item in assessments:
        inp = item.get("input_data") or {}
        if inferred_age is None:
            raw_age = inp.get("age") if inp.get("age") is not None else inp.get("AgeBaseline")
            if raw_age is not None:
                try:
                    val = int(round(float(raw_age)))
                    if val > 0:
                        inferred_age = val
                except (TypeError, ValueError):
                    pass

        if inferred_gender is None:
            raw_g = inp.get("gender") if inp.get("gender") is not None else inp.get("Gender")
            inferred_gender = format_gender_label(raw_g)

        if inferred_age is not None and inferred_gender is not None:
            break

    return inferred_age, inferred_gender


def get_ckd_stage_from_egfr(egfr: float | None) -> tuple[str, str]:
    if egfr is None or not math.isfinite(egfr):
        return "Unknown", "eGFR unavailable"
    if egfr >= 90:
        return "G1", "Normal or High"
    if egfr >= 60:
        return "G2", "Mildly Decreased"
    if egfr >= 45:
        return "G3a", "Mild to Moderate"
    if egfr >= 30:
        return "G3b", "Moderate to Severe"
    if egfr >= 15:
        return "G4", "Severely Decreased"
    return "G5", "Kidney Failure"


def build_model2_tracking(assessments: list[dict]) -> dict:
    model2_items = [
        a for a in assessments if a.get("model_name") == "model2_survival"
    ]
    model2_items.sort(key=lambda a: (a.get("created_at") or "", a.get("id") or 0))

    visits = []
    for idx, item in enumerate(model2_items, start=1):
        inp = item.get("input_data") or {}
        res = item.get("result_data") or {}

        raw_egfr = inp.get("eGFRBaseline")
        egfr = float(raw_egfr) if raw_egfr is not None else None

        raw_surv = res.get("survival_probability")
        surv_prob = float(raw_surv) if raw_surv is not None else None

        raw_event = res.get("event_probability")
        event_prob = (
            float(raw_event)
            if raw_event is not None
            else (1.0 - surv_prob if surv_prob is not None else None)
        )

        stage, stage_label = get_ckd_stage_from_egfr(egfr)

        visits.append({
            "visit_number": idx,
            "assessment_id": item.get("id"),
            "created_at": item.get("created_at"),
            "egfr": egfr,
            "stage": stage,
            "stage_label": stage_label,
            "survival_probability": surv_prob,
            "event_probability": event_prob,
            "months": res.get("months", inp.get("months", 12)),
            "sbp": inp.get("sBPBaseline"),
            "hba1c": inp.get("HgbA1C"),
        })

    if len(visits) == 0:
        return {
            "total_visits": 0,
            "trend": "no_data",
            "trend_label": "No visits yet",
            "current_stage": None,
            "current_stage_label": None,
            "explanation": "No Disease Progression & Follow-up visits have been recorded for this patient yet.",
            "visits": [],
        }

    latest = visits[-1]
    first = visits[0]

    if len(visits) == 1:
        risk_pct = (
            f"{latest['event_probability'] * 100:.1f}%"
            if latest["event_probability"] is not None
            else "N/A"
        )
        egfr_txt = (
            f"{latest['egfr']:.1f} mL/min/1.73m²"
            if latest["egfr"] is not None
            else "N/A"
        )
        return {
            "total_visits": 1,
            "trend": "single_visit",
            "trend_label": "Baseline visit recorded",
            "current_stage": latest["stage"],
            "current_stage_label": latest["stage_label"],
            "explanation": (
                f"1 baseline visit is recorded. The patient is currently at CKD Stage {latest['stage']} "
                f"({latest['stage_label']}, eGFR: {egfr_txt}) with an estimated {latest['months']}-month "
                f"progression risk of {risk_pct}. Additional visits are needed to plot disease progression over time."
            ),
            "visits": visits,
        }

    first_risk = (first["event_probability"] or 0.0) * 100.0
    latest_risk = (latest["event_probability"] or 0.0) * 100.0
    risk_delta_pct = latest_risk - first_risk

    first_egfr = first["egfr"]
    latest_egfr = latest["egfr"]
    egfr_delta = (
        (latest_egfr - first_egfr)
        if (first_egfr is not None and latest_egfr is not None)
        else 0.0
    )

    if risk_delta_pct >= 3.0 or (abs(risk_delta_pct) < 3.0 and egfr_delta <= -5.0):
        trend = "worsening"
        trend_label = "Worsening"
        trend_sentence = (
            f"Across {len(visits)} recorded visits, the patient's condition shows signs of worsening: "
            f"estimated {latest['months']}-month progression risk increased from {first_risk:.1f}% (Visit 1) "
            f"to {latest_risk:.1f}% (Visit {len(visits)})."
        )
    elif risk_delta_pct <= -3.0 or (abs(risk_delta_pct) < 3.0 and egfr_delta >= 5.0):
        trend = "improving"
        trend_label = "Improving"
        trend_sentence = (
            f"Across {len(visits)} recorded visits, the patient's condition shows improvement: "
            f"estimated {latest['months']}-month progression risk decreased from {first_risk:.1f}% (Visit 1) "
            f"to {latest_risk:.1f}% (Visit {len(visits)})."
        )
    else:
        trend = "stable"
        trend_label = "Stable"
        trend_sentence = (
            f"Across {len(visits)} recorded visits, the patient's condition remains relatively stable "
            f"(progression risk changed slightly from {first_risk:.1f}% at Visit 1 to {latest_risk:.1f}% at Visit {len(visits)})."
        )

    egfr_sentence = ""
    if first_egfr is not None and latest_egfr is not None:
        egfr_sentence = (
            f" Kidney filtration (eGFR) moved from {first_egfr:.1f} to {latest_egfr:.1f} mL/min/1.73m²."
        )

    stage_sentence = (
        f" Current status: CKD Stage {latest['stage']} ({latest['stage_label']})."
    )

    return {
        "total_visits": len(visits),
        "trend": trend,
        "trend_label": trend_label,
        "current_stage": latest["stage"],
        "current_stage_label": latest["stage_label"],
        "explanation": trend_sentence + egfr_sentence + stage_sentence,
        "visits": visits,
    }


def get_dialysis_status_from_esrd(
    prob_esrd: float | None,
    class_label: str | None,
    egfr: float | None,
) -> tuple[str, str]:
    risk_pct = (
        prob_esrd * 100.0
        if prob_esrd is not None
        else (100.0 if class_label == "ESRD" else 0.0)
    )
    if class_label == "ESRD" or risk_pct >= 50.0 or (egfr is not None and egfr < 15.0):
        return "high", "High Dialysis Risk (ESRD)"
    if risk_pct >= 25.0 or (egfr is not None and egfr < 30.0):
        return "moderate", "Moderate Risk — Dialysis Planning"
    return "low", "Low Dialysis Risk"


def build_model3_tracking(assessments: list[dict]) -> dict:
    model3_items = [
        a for a in assessments if a.get("model_name") == "model3_esrd"
    ]
    model3_items.sort(key=lambda a: (a.get("created_at") or "", a.get("id") or 0))

    visits = []
    for idx, item in enumerate(model3_items, start=1):
        inp = item.get("input_data") or {}
        res = item.get("result_data") or {}

        raw_egfr = inp.get("egfr")
        egfr = float(raw_egfr) if raw_egfr is not None else None

        raw_acr = inp.get("acr_mg_g")
        acr = float(raw_acr) if raw_acr is not None else None

        raw_prob = res.get("probability_esrd")
        prob_esrd = float(raw_prob) if raw_prob is not None else None

        class_label = res.get("class_label") or (
            "ESRD" if res.get("prediction") == 1 else "Non-ESRD"
        )
        dialysis_status, dialysis_status_label = get_dialysis_status_from_esrd(
            prob_esrd, class_label, egfr
        )

        visits.append({
            "visit_number": idx,
            "assessment_id": item.get("id"),
            "created_at": item.get("created_at"),
            "egfr": egfr,
            "acr_mg_g": acr,
            "prediction": res.get("prediction"),
            "class_label": class_label,
            "probability_esrd": prob_esrd,
            "dialysis_status": dialysis_status,
            "dialysis_status_label": dialysis_status_label,
        })

    if len(visits) == 0:
        return {
            "total_visits": 0,
            "trend": "no_data",
            "trend_label": "No visits yet",
            "dialysis_status": None,
            "dialysis_status_label": None,
            "current_class_label": None,
            "explanation": "No Dialysis / ESRD Risk assessments have been recorded for this patient yet.",
            "visits": [],
        }

    latest = visits[-1]
    first = visits[0]

    latest_risk_pct = (
        latest["probability_esrd"] * 100.0
        if latest["probability_esrd"] is not None
        else (100.0 if latest["class_label"] == "ESRD" else 0.0)
    )

    if len(visits) == 1:
        acr_txt = f"{latest['acr_mg_g']:.0f} mg/g" if latest["acr_mg_g"] is not None else "N/A"
        egfr_txt = f"{latest['egfr']:.1f} mL/min" if latest["egfr"] is not None else "N/A"
        return {
            "total_visits": 1,
            "trend": "single_visit",
            "trend_label": "Baseline visit recorded",
            "dialysis_status": latest["dialysis_status"],
            "dialysis_status_label": latest["dialysis_status_label"],
            "current_class_label": latest["class_label"],
            "explanation": (
                f"1 baseline assessment recorded. The assessment classifies the patient as {latest['class_label']} "
                f"(estimated ESRD / dialysis risk: {latest_risk_pct:.1f}%, eGFR: {egfr_txt}, ACR: {acr_txt}). "
                f"Current status: {latest['dialysis_status_label']}. Additional visits are needed to track dialysis risk over time."
            ),
            "visits": visits,
        }

    first_risk_pct = (
        first["probability_esrd"] * 100.0
        if first["probability_esrd"] is not None
        else (100.0 if first["class_label"] == "ESRD" else 0.0)
    )
    risk_delta_pct = latest_risk_pct - first_risk_pct

    first_egfr = first["egfr"]
    latest_egfr = latest["egfr"]
    egfr_delta = (
        (latest_egfr - first_egfr)
        if (first_egfr is not None and latest_egfr is not None)
        else 0.0
    )

    if risk_delta_pct >= 3.0 or (abs(risk_delta_pct) < 3.0 and egfr_delta <= -5.0):
        trend = "worsening"
        trend_label = "Risk Increasing"
        trend_sentence = (
            f"Across {len(visits)} recorded visits, ESRD / dialysis risk increased from {first_risk_pct:.1f}% "
            f"(Visit 1) to {latest_risk_pct:.1f}% (Visit {len(visits)}), indicating progression toward potential dialysis need."
        )
    elif risk_delta_pct <= -3.0 or (abs(risk_delta_pct) < 3.0 and egfr_delta >= 5.0):
        trend = "improving"
        trend_label = "Risk Decreasing"
        trend_sentence = (
            f"Across {len(visits)} recorded visits, ESRD / dialysis risk decreased from {first_risk_pct:.1f}% "
            f"(Visit 1) to {latest_risk_pct:.1f}% (Visit {len(visits)}), showing a lower likelihood of needing dialysis."
        )
    else:
        trend = "stable"
        trend_label = "Stable"
        trend_sentence = (
            f"Across {len(visits)} recorded visits, ESRD / dialysis risk remained stable "
            f"(from {first_risk_pct:.1f}% at Visit 1 to {latest_risk_pct:.1f}% at Visit {len(visits)})."
        )

    markers_parts = []
    if first["acr_mg_g"] is not None and latest["acr_mg_g"] is not None:
        markers_parts.append(
            f"urine ACR changed from {first['acr_mg_g']:.0f} to {latest['acr_mg_g']:.0f} mg/g"
        )
    if first_egfr is not None and latest_egfr is not None:
        markers_parts.append(
            f"eGFR moved from {first_egfr:.1f} to {latest_egfr:.1f} mL/min"
        )
    markers_sentence = (
        f" Key renal markers: {', and '.join(markers_parts)}."
        if markers_parts
        else ""
    )

    advice_sentence = (
        f" Latest status: {latest['class_label']} — {latest['dialysis_status_label']}."
    )
    if latest["dialysis_status"] == "high":
        advice_sentence += " Prompt nephrology and dialysis preparation evaluation is recommended."
    elif latest["dialysis_status"] == "moderate":
        advice_sentence += " Close monitoring and proactive renal replacement planning are advised."
    else:
        advice_sentence += " Continue preventive follow-up."

    return {
        "total_visits": len(visits),
        "trend": trend,
        "trend_label": trend_label,
        "dialysis_status": latest["dialysis_status"],
        "dialysis_status_label": latest["dialysis_status_label"],
        "current_class_label": latest["class_label"],
        "explanation": trend_sentence + markers_sentence + advice_sentence,
        "visits": visits,
    }


def get_patient_dialysis_status(assessments: list[dict], sessions_count: int = 0) -> dict:
    m2 = build_model2_tracking(assessments)
    m3 = build_model3_tracking(assessments)

    stage = m2.get("current_stage")
    dialysis_status = m3.get("dialysis_status")
    class_label = m3.get("current_class_label")

    needs_dialysis = bool(
        stage == "G5"
        or dialysis_status == "high"
        or class_label == "ESRD"
        or sessions_count > 0
    )

    return {
        "ckd_stage": stage,
        "ckd_stage_label": m2.get("current_stage_label"),
        "needs_dialysis": needs_dialysis,
        "dialysis_status": dialysis_status,
    }


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)

    derived = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        310_000,
    )

    return f"pbkdf2_sha256$310000${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, iterations, salt_hex, expected_hex = stored_hash.split("$", 3)

        if algorithm != "pbkdf2_sha256":
            return False

        actual = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            int(iterations),
        )

        return secrets.compare_digest(actual.hex(), expected_hex)

    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_login_session(user_id: int):
    token = secrets.token_urlsafe(48)
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)

    create_session(
        user_id,
        hash_token(token),
        expires.isoformat(timespec="seconds"),
    )

    return token, expires.isoformat(timespec="seconds")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Authentication required.")

    user = get_session_user(hash_token(credentials.credentials))

    if not user:
        raise HTTPException(status_code=401, detail="Session is invalid or expired.")

    return user


def get_authenticated_patient(current_user):
    if current_user["role"] != "patient":
        raise HTTPException(status_code=403, detail="Patient account required.")

    patient = get_patient_by_user_id(current_user["id"])

    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found.")

    return patient


# =====================================================
# MODELS
# =====================================================

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"

MODEL1_PATH = ARTIFACTS_DIR / "model1_uci_pipeline (4).joblib"
MODEL2_PATH = ARTIFACTS_DIR / "model2_tawam_cox.joblib"
MODEL3_PATH = ARTIFACTS_DIR / "kidneysense_model3.joblib"

models = {}
model_errors = {}


def load_model(name, path):
    try:
        if not path.exists():
            raise FileNotFoundError(f"Model file not found: {path}")

        models[name] = joblib.load(path)
        print(f"[OK] {name} loaded")

    except Exception as exc:
        models[name] = None
        model_errors[name] = str(exc)
        print(f"[ERROR] {name}: {exc}")


load_model("model1", MODEL1_PATH)
load_model("model2", MODEL2_PATH)
load_model("model3", MODEL3_PATH)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    print("[OK] SQLite database initialized")
    yield


app = FastAPI(
    title="KidneySense AI Backend",
    description="Three trained kidney prediction models with authentication and persistence",
    version="3.4.0",
    lifespan=lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================================
# SCHEMAS
# =====================================================

class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(default="patient", pattern="^(patient|doctor)$")
    doctor_id_code: str | None = Field(default=None, max_length=60)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class ProfileNameRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)


class AssignedDoctorRequest(BaseModel):
    assigned_doctor_name: str = Field(max_length=120)


class DialysisSessionCreate(BaseModel):
    patient_id: int | None = Field(default=None, gt=0)
    date: str = Field(min_length=8, max_length=32)
    modality: str = Field(min_length=2, max_length=60)
    duration_hours: float = Field(gt=0, le=24)
    pre_weight_kg: float = Field(gt=0, le=350)
    post_weight_kg: float = Field(gt=0, le=350)
    blood_pressure: int = Field(ge=40, le=300)
    feeling: str = Field(min_length=2, max_length=40)
    notes: str = Field(default="", max_length=1000)


class AppointmentCreate(BaseModel):
    patient_id: int | None = Field(default=None, gt=0)
    clinician: str = Field(min_length=2, max_length=120)
    type: str = Field(min_length=2, max_length=80)
    date: str = Field(min_length=8, max_length=20)
    time: str = Field(min_length=4, max_length=10)
    location: str = Field(min_length=2, max_length=160)
    notes: str = Field(default="", max_length=1000)


class AppointmentStatusUpdate(BaseModel):
    status: str = Field(pattern="^(Confirmed|Pending|Completed|Cancelled)$")


MODEL1_FEATURES = [
    "age", "bp", "sg", "al", "su", "bgr", "bu", "sc",
    "sod", "pot", "hemo", "pcv", "wc", "rc",
    "rbc", "pc", "pcc", "ba", "htn", "dm",
    "cad", "appet", "pe", "ane",
]

MODEL2_FEATURES = [
    "AgeBaseline", "Gender", "eGFRBaseline", "HistoryCHD",
    "HgbA1C", "sBPBaseline", "BMIBaseline",
    "CholesterolBaseline", "HistorySmoking", "ACEIARB",
]

MODEL3_FEATURES = [
    "age", "gender", "egfr", "acr_mg_g", "dm", "hf", "cvd", "htn",
]


class PatientFeatures(BaseModel):
    age: float = Field(ge=1, le=120)
    bp: float | None = None
    sg: float | None = None
    al: float | None = None
    su: float | None = None
    bgr: float | None = None
    bu: float | None = None
    sc: float | None = None
    sod: float | None = None
    pot: float | None = None
    hemo: float | None = None
    pcv: float | None = None
    wc: float | None = None
    rc: float | None = None

    rbc: str | float | None = None
    pc: str | float | None = None
    pcc: str | float | None = None
    ba: str | float | None = None
    htn: str | float | None = None
    dm: str | float | None = None
    cad: str | float | None = None
    appet: str | float | None = None
    pe: str | float | None = None
    ane: str | float | None = None

    patient_id: int | None = Field(default=None, gt=0)


class SurvivalFeatures(BaseModel):
    AgeBaseline: float = Field(gt=0)
    Gender: float
    eGFRBaseline: float
    HistoryCHD: float
    HgbA1C: float
    sBPBaseline: float
    BMIBaseline: float
    CholesterolBaseline: float
    HistorySmoking: float
    ACEIARB: float

    months: float = Field(default=12, gt=0, le=120)
    patient_id: int | None = Field(default=None, gt=0)


class ESRDFeatures(BaseModel):
    age: float = Field(gt=0, le=120)
    gender: float
    egfr: float
    acr_mg_g: float = Field(ge=0)
    dm: float
    hf: float
    cvd: float
    htn: float

    patient_id: int | None = Field(default=None, gt=0)


class FullAssessmentRequest(BaseModel):
    assigned_doctor_name: str | None = Field(default=None, max_length=120)

    age: float = Field(ge=1, le=120)
    bp: float
    sg: float
    al: float
    su: float
    bgr: float
    bu: float
    sc: float
    sod: float
    pot: float
    hemo: float
    pcv: float
    wc: float
    rc: float
    rbc: str | float
    pc: str | float
    pcc: str | float
    ba: str | float
    htn: str | float
    dm: str | float
    cad: str | float
    appet: str | float
    pe: str | float
    ane: str | float

    gender: float
    egfr: float
    HistoryCHD: float
    HgbA1C: float
    BMIBaseline: float
    CholesterolBaseline: float
    HistorySmoking: float
    ACEIARB: float
    months: float = Field(default=12, gt=0, le=120)

    acr_mg_g: float = Field(ge=0)
    hf: float
    cvd: float


class DoctorNoteRequest(BaseModel):
    note_text: str = Field(min_length=2, max_length=2000)


# =====================================================
# GENERAL MODEL HELPERS
# =====================================================

def check_model(name):
    if models.get(name) is None:
        raise HTTPException(
            status_code=503,
            detail={
                "message": f"{name} is unavailable",
                "error": model_errors.get(name, "Unknown error"),
            },
        )


def positive_probability(model, row):
    if not hasattr(model, "predict_proba"):
        return None

    probabilities = model.predict_proba(row)[0]
    classes = list(model.classes_)

    if 1 not in classes:
        return None

    prob = float(probabilities[classes.index(1)])
    return prob if math.isfinite(prob) else None


def sanitize_for_json(data):
    if isinstance(data, dict):
        return {k: sanitize_for_json(v) for k, v in data.items()}
    if isinstance(data, list):
        return [sanitize_for_json(v) for v in data]
    if isinstance(data, float) and not math.isfinite(data):
        return None
    return data


def make_feature_row(values, feature_names):
    missing = [name for name in feature_names if name not in values]

    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Missing features: {missing}",
        )

    return pd.DataFrame(
        [[values[name] for name in feature_names]],
        columns=feature_names,
    )


def persist_assessment(
    model_name,
    task_name,
    input_data,
    result_data,
    patient_id=None,
    user_id=None,
):
    try:
        return save_assessment(
            model_name=model_name,
            task_name=task_name,
            input_data=sanitize_for_json(input_data),
            result_data=sanitize_for_json(result_data),
            patient_id=patient_id,
            created_by_user_id=user_id,
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Prediction was calculated but could not be saved: {exc}",
        )


def encode_binary(value, field):
    if value is None:
        return None

    if isinstance(value, (int, float)):
        if value in (0, 1):
            return float(value)

        raise HTTPException(
            status_code=422,
            detail=f"Invalid binary value for {field}: {value}",
        )

    text = str(value).strip().lower()

    mappings = {
        "rbc": {"normal": 1, "abnormal": 0},
        "pc": {"normal": 1, "abnormal": 0},
        "pcc": {"present": 1, "not present": 0, "not_present": 0, "notpresent": 0},
        "ba": {"present": 1, "not present": 0, "not_present": 0, "notpresent": 0},
        "htn": {"yes": 1, "no": 0},
        "dm": {"yes": 1, "no": 0},
        "cad": {"yes": 1, "no": 0},
        "appet": {"good": 1, "poor": 0},
        "pe": {"yes": 1, "no": 0},
        "ane": {"yes": 1, "no": 0},
    }

    if field not in mappings or text not in mappings[field]:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid value '{value}' for {field}",
        )

    return float(mappings[field][text])


def encode_model1_categories(values):
    for field in [
        "rbc", "pc", "pcc", "ba", "htn",
        "dm", "cad", "appet", "pe", "ane",
    ]:
        values[field] = encode_binary(values[field], field)

    return values


# =====================================================
# AUTH ROUTES (WITH DOCTOR AUTHORIZATION ID)
# =====================================================

@app.post("/api/auth/register", status_code=201)
def register(request: RegisterRequest):
    email = validate_email_address(request.email)

    if get_user_by_email(email):
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )

    role = request.role.strip().lower()
    if role not in {"patient", "doctor"}:
        raise HTTPException(status_code=422, detail="Invalid role specified.")

    if role == "doctor":
        code = request.doctor_id_code
        if not code or not code.strip():
            raise HTTPException(
                status_code=400,
                detail="Doctor Authorization ID is required to create a doctor account.",
            )

        with get_connection() as conn:
            auth_row = conn.execute(
                "SELECT id, is_used FROM doctor_authorizations WHERE doctor_id_code = ?",
                (code.strip(),),
            ).fetchone()

            if not auth_row:
                raise HTTPException(
                    status_code=403,
                    detail="Invalid Doctor Authorization ID. Access denied.",
                )
            if auth_row["is_used"] == 1:
                raise HTTPException(
                    status_code=403,
                    detail="This Doctor Authorization ID has already been used.",
                )

    try:
        password_hash = hash_password(request.password)
        user_id = create_user(
            email,
            password_hash,
            role=role,
            full_name=request.full_name,
        )

        patient_id = None
        if role == "patient":
            patient_id = create_patient(
                full_name=request.full_name,
                user_id=user_id,
                email=email,
            )
        else:
            verify_and_consume_doctor_id(request.doctor_id_code, user_id)

        token, expires_at = create_login_session(user_id)

        return {
            "message": f"{role.capitalize()} account created successfully.",
            "access_token": token,
            "token_type": "bearer",
            "expires_at": expires_at,
            "user": {
                "id": user_id,
                "email": email,
                "role": role,
                "patient_id": patient_id,
                "full_name": request.full_name.strip(),
            },
        }

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not create account: {exc}",
        )


@app.post("/api/auth/login")
def login(request: LoginRequest):
    email = validate_email_address(request.email)
    user = get_user_by_email(email)

    if not user or not verify_password(
        request.password,
        user["password_hash"],
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password.",
        )

    if user["is_active"] != 1:
        raise HTTPException(status_code=403, detail="Account disabled.")

    token, expires_at = create_login_session(user["id"])

    patient = (
        get_patient_by_user_id(user["id"])
        if user["role"] == "patient"
        else None
    )

    display_name = (
        patient["full_name"]
        if patient
        else get_doctor_display_name(user)
    )

    return {
        "message": "Login successful.",
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires_at,
        "user": {
            "id": user["id"],
            "email": user["email"],
            "role": user["role"],
            "patient_id": patient["id"] if patient else None,
            "full_name": display_name,
        },
    }


@app.get("/api/auth/me")
def auth_me(current_user=Depends(get_current_user)):
    patient = (
        get_patient_by_user_id(current_user["id"])
        if current_user["role"] == "patient"
        else None
    )

    display_name = (
        patient["full_name"]
        if patient
        else get_doctor_display_name(current_user)
    )

    return {
        "id": current_user["id"],
        "email": current_user["email"],
        "role": current_user["role"],
        "patient_id": patient["id"] if patient else None,
        "full_name": display_name,
    }


@app.put("/api/auth/me/profile")
def update_my_profile(
    payload: ProfileNameRequest,
    current_user=Depends(get_current_user),
):
    update_user_full_name(current_user["id"], payload.full_name)
    return {
        "id": current_user["id"],
        "email": current_user["email"],
        "role": current_user["role"],
        "full_name": payload.full_name.strip(),
    }


@app.post("/api/auth/logout")
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    current_user=Depends(get_current_user),
):
    if credentials:
        delete_session(hash_token(credentials.credentials))

    return {"message": "Logged out successfully."}


# =====================================================
# GENERAL ROUTES
# =====================================================

@app.get("/")
def home():
    return {
        "message": "KidneySense AI API is running",
        "models": {
            name: models.get(name) is not None
            for name in ["model1", "model2", "model3"]
        },
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "models": {
            name: {
                "loaded": models.get(name) is not None,
                "error": model_errors.get(name),
            }
            for name in ["model1", "model2", "model3"]
        },
    }


@app.get("/api/database/health")
def database_health():
    try:
        return get_database_status()

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Database unavailable: {exc}",
        )


# =====================================================
# PATIENT DASHBOARD
# =====================================================

@app.get("/api/patient/me")
def patient_dashboard(current_user=Depends(get_current_user)):
    patient = get_authenticated_patient(current_user)
    all_assessments = get_patient_assessments(patient["id"])

    patient_assessments = [
        {
            "id": a["id"],
            "patient_id": a["patient_id"],
            "model_name": a["model_name"],
            "task_name": a["task_name"],
            "input_data": a["input_data"],
            "result_data": {
                "class_label": a["result_data"].get("class_label"),
                "prediction": a["result_data"].get("prediction"),
            },
            "created_at": a["created_at"],
        }
        for a in all_assessments
        if a["model_name"] == "model1_uci_ckd"
    ]

    with get_connection() as connection:
        note_rows = connection.execute(
            """
            SELECT
                medical_notes.id,
                medical_notes.note_text,
                medical_notes.created_at,
                COALESCE(
                    NULLIF(TRIM(medical_notes.doctor_name), ''),
                    NULLIF(TRIM(users.full_name), ''),
                    users.email
                ) AS doctor_name,
                users.email AS doctor_email
            FROM medical_notes
            LEFT JOIN users
                ON users.id = medical_notes.doctor_user_id
            WHERE medical_notes.patient_id = ?
            ORDER BY medical_notes.created_at DESC, medical_notes.id DESC
            """,
            (patient["id"],),
        ).fetchall()

        sessions_count = int(
            connection.execute(
                "SELECT COUNT(*) FROM dialysis_sessions WHERE patient_id = ?",
                (patient["id"],),
            ).fetchone()[0]
        )

    dialysis_info = get_patient_dialysis_status(all_assessments, sessions_count)

    return {
        "patient": {
            "id": patient["id"],
            "full_name": patient["full_name"],
            "email": patient.get("email"),
            "date_of_birth": patient.get("date_of_birth"),
            "age": patient.get("age"),
            "gender": patient.get("gender"),
            "phone": patient.get("phone"),
            "address": patient.get("address"),
            "assigned_doctor_name": patient.get("assigned_doctor_name"),
            "ckd_stage": dialysis_info["ckd_stage"],
            "needs_dialysis": dialysis_info["needs_dialysis"],
        },
        "assessments": patient_assessments,
        "notes": [dict(note) for note in note_rows],
    }


@app.put("/api/patient/me/doctor")
def set_patient_assigned_doctor(
    payload: AssignedDoctorRequest,
    current_user=Depends(get_current_user),
):
    patient = get_authenticated_patient(current_user)
    saved_name = update_patient_assigned_doctor(
        patient["id"],
        payload.assigned_doctor_name,
    )
    return {
        "patient_id": patient["id"],
        "assigned_doctor_name": saved_name,
    }


# =====================================================
# APPOINTMENTS / VISITS
# =====================================================

def _ui_status_to_db_status(ui_status: str) -> str:
    if ui_status == "Completed":
        return "completed"
    if ui_status == "Cancelled":
        return "cancelled"
    return "scheduled"


def _format_appointment_row(row_dict: dict) -> dict:
    raw_at = str(row_dict.get("appointment_at") or "")
    parts = raw_at.strip().split(" ", 1)
    date_part = parts[0] if len(parts) > 0 and parts[0] else ""
    time_part = parts[1][:5] if len(parts) > 1 and parts[1] else "09:00"

    db_status = row_dict.get("status") or "scheduled"
    ui_status = row_dict.get("ui_status")
    if not ui_status:
        if db_status == "completed":
            ui_status = "Completed"
        elif db_status == "cancelled":
            ui_status = "Cancelled"
        else:
            ui_status = "Confirmed"

    return {
        "id": str(row_dict["id"]),
        "patientId": str(row_dict["patient_id"]),
        "patientName": row_dict.get("patient_name") or f"Patient #{row_dict['patient_id']}",
        "clinician": row_dict.get("clinician_name") or "Attending Nephrologist",
        "type": row_dict.get("appointment_type") or row_dict.get("reason") or "Nephrology Checkup",
        "date": date_part,
        "time": time_part,
        "location": row_dict.get("location") or "Renal Care Clinic, Room 204",
        "status": ui_status,
        "notes": row_dict.get("notes") or "",
    }


@app.get("/api/appointments")
def list_appointments(current_user=Depends(get_current_user)):
    role = current_user["role"]

    with get_connection() as connection:
        doctor_rows = connection.execute(
            """
            SELECT id, email, full_name
            FROM users
            WHERE role = 'doctor' AND is_active = 1
            ORDER BY id ASC
            """
        ).fetchall()

        doctors = [
            get_doctor_display_name(dict(d))
            for d in doctor_rows
        ]

        if role == "patient":
            patient = get_authenticated_patient(current_user)
            rows = connection.execute(
                """
                SELECT a.*, p.full_name AS patient_name
                FROM appointments a
                JOIN patients p ON p.id = a.patient_id
                WHERE a.patient_id = ?
                ORDER BY a.appointment_at ASC, a.id DESC
                """,
                (patient["id"],),
            ).fetchall()

            return {
                "appointments": [_format_appointment_row(dict(r)) for r in rows],
                "patients": [
                    {
                        "id": str(patient["id"]),
                        "name": patient["full_name"],
                        "assigned_doctor_name": patient.get("assigned_doctor_name"),
                    }
                ],
                "doctors": doctors,
            }

        if role == "doctor":
            rows = connection.execute(
                """
                SELECT a.*, p.full_name AS patient_name
                FROM appointments a
                JOIN patients p ON p.id = a.patient_id
                ORDER BY a.appointment_at ASC, a.id DESC
                """
            ).fetchall()

            patient_rows = connection.execute(
                """
                SELECT id, full_name, assigned_doctor_name
                FROM patients
                ORDER BY full_name ASC
                """
            ).fetchall()

            return {
                "appointments": [_format_appointment_row(dict(r)) for r in rows],
                "patients": [
                    {
                        "id": str(p["id"]),
                        "name": p["full_name"],
                        "assigned_doctor_name": p["assigned_doctor_name"],
                    }
                    for p in patient_rows
                ],
                "doctors": doctors,
            }

    raise HTTPException(status_code=403, detail="Unauthorized role.")


@app.post("/api/appointments", status_code=201)
def create_appointment_route(
    payload: AppointmentCreate,
    current_user=Depends(get_current_user),
):
    role = current_user["role"]

    if role == "patient":
        patient = get_authenticated_patient(current_user)
        target_patient_id = patient["id"]
        target_patient_name = patient["full_name"]
        ui_status = "Pending"
        doctor_user_id = None
    elif role == "doctor":
        if not payload.patient_id:
            raise HTTPException(status_code=422, detail="patient_id is required for doctors.")
        with get_connection() as connection:
            row = connection.execute(
                "SELECT id, full_name FROM patients WHERE id = ?",
                (payload.patient_id,),
            ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Patient not found.")
        target_patient_id = row["id"]
        target_patient_name = row["full_name"]
        ui_status = "Confirmed"
        doctor_user_id = current_user["id"]
    else:
        raise HTTPException(status_code=403, detail="Unauthorized role.")

    now = utc_now()
    appointment_at = f"{payload.date.strip()} {payload.time.strip()}"
    db_status = _ui_status_to_db_status(ui_status)

    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO appointments
                (patient_id, doctor_user_id, appointment_at, status, ui_status,
                 clinician_name, appointment_type, location, notes, reason,
                 created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                target_patient_id,
                doctor_user_id,
                appointment_at,
                db_status,
                ui_status,
                payload.clinician.strip(),
                payload.type.strip(),
                payload.location.strip(),
                payload.notes.strip(),
                payload.type.strip(),
                now,
                now,
            ),
        )
        new_id = int(cursor.lastrowid)

    return {
        "id": str(new_id),
        "patientId": str(target_patient_id),
        "patientName": target_patient_name,
        "clinician": payload.clinician.strip(),
        "type": payload.type.strip(),
        "date": payload.date.strip(),
        "time": payload.time.strip(),
        "location": payload.location.strip(),
        "status": ui_status,
        "notes": payload.notes.strip(),
    }


@app.patch("/api/appointments/{appointment_id}/status")
def update_appointment_status_route(
    appointment_id: int,
    payload: AppointmentStatusUpdate,
    current_user=Depends(get_current_user),
):
    role = current_user["role"]

    with get_connection() as connection:
        existing = connection.execute(
            """
            SELECT a.*, p.full_name AS patient_name
            FROM appointments a
            JOIN patients p ON p.id = a.patient_id
            WHERE a.id = ?
            """,
            (appointment_id,),
        ).fetchone()

        if not existing:
            raise HTTPException(status_code=404, detail="Appointment not found.")

        existing_dict = dict(existing)

        if role == "patient":
            patient = get_authenticated_patient(current_user)
            if existing_dict["patient_id"] != patient["id"]:
                raise HTTPException(status_code=403, detail="Access denied.")
            if payload.status != "Cancelled":
                raise HTTPException(
                    status_code=403,
                    detail="Patients can only cancel their own appointments.",
                )
        elif role != "doctor":
            raise HTTPException(status_code=403, detail="Unauthorized role.")

        db_status = _ui_status_to_db_status(payload.status)
        connection.execute(
            """
            UPDATE appointments
            SET status = ?, ui_status = ?, updated_at = ?
            WHERE id = ?
            """,
            (db_status, payload.status, utc_now(), appointment_id),
        )

        updated = connection.execute(
            """
            SELECT a.*, p.full_name AS patient_name
            FROM appointments a
            JOIN patients p ON p.id = a.patient_id
            WHERE a.id = ?
            """,
            (appointment_id,),
        ).fetchone()

    return _format_appointment_row(dict(updated))


# =====================================================
# DIALYSIS SESSIONS (STAGE 5 / ESRD PATIENTS & DOCTORS)
# =====================================================

def _format_dialysis_row(row_dict: dict) -> dict:
    duration_min = row_dict.get("duration_minutes") or 0
    return {
        "id": str(row_dict["id"]),
        "patientId": str(row_dict["patient_id"]),
        "patientName": row_dict.get("patient_name") or f"Patient #{row_dict['patient_id']}",
        "date": str(row_dict["session_at"])[:10],
        "modality": row_dict.get("modality") or "Hemodialysis",
        "durationHours": round(duration_min / 60.0, 1),
        "preWeightKg": float(row_dict.get("pre_weight_kg") or 0.0),
        "postWeightKg": float(row_dict.get("post_weight_kg") or 0.0),
        "bloodPressure": int(row_dict.get("blood_pressure") or 120),
        "feeling": row_dict.get("feeling") or "Good",
        "notes": row_dict.get("notes") or "",
    }


@app.get("/api/dialysis/sessions")
def list_dialysis_sessions(current_user=Depends(get_current_user)):
    role = current_user["role"]

    if role == "patient":
        patient = get_authenticated_patient(current_user)
        all_assessments = get_patient_assessments(patient["id"])

        with get_connection() as connection:
            rows = connection.execute(
                """
                SELECT d.*, p.full_name AS patient_name
                FROM dialysis_sessions d
                JOIN patients p ON p.id = d.patient_id
                WHERE d.patient_id = ?
                ORDER BY d.session_at DESC, d.id DESC
                """,
                (patient["id"],),
            ).fetchall()

        dialysis_info = get_patient_dialysis_status(all_assessments, len(rows))
        if not dialysis_info["needs_dialysis"]:
            raise HTTPException(
                status_code=403,
                detail="Dialysis log is enabled for Stage G5 / ESRD patients.",
            )

        return {
            "needs_dialysis": True,
            "ckd_stage": dialysis_info["ckd_stage"],
            "sessions": [_format_dialysis_row(dict(r)) for r in rows],
            "patients": [
                {
                    "id": str(patient["id"]),
                    "name": patient["full_name"],
                    "ckd_stage": dialysis_info["ckd_stage"],
                    "needs_dialysis": True,
                }
            ],
        }

    if role == "doctor":
        with get_connection() as connection:
            session_rows = connection.execute(
                """
                SELECT d.*, p.full_name AS patient_name
                FROM dialysis_sessions d
                JOIN patients p ON p.id = d.patient_id
                ORDER BY d.session_at DESC, d.id DESC
                """
            ).fetchall()

            patient_rows = connection.execute(
                "SELECT id, full_name FROM patients ORDER BY full_name ASC"
            ).fetchall()

            eligible_patients = []
            for p_row in patient_rows:
                p_dict = dict(p_row)
                pid = p_dict["id"]
                p_assessments = get_patient_assessments(pid)
                p_sessions = sum(1 for s in session_rows if s["patient_id"] == pid)
                d_info = get_patient_dialysis_status(p_assessments, p_sessions)
                eligible_patients.append({
                    "id": str(pid),
                    "name": p_dict["full_name"],
                    "ckd_stage": d_info["ckd_stage"],
                    "needs_dialysis": d_info["needs_dialysis"],
                })

        eligible_patients.sort(key=lambda x: (not x["needs_dialysis"], x["name"]))

        return {
            "needs_dialysis": True,
            "ckd_stage": None,
            "sessions": [_format_dialysis_row(dict(r)) for r in session_rows],
            "patients": eligible_patients,
        }

    raise HTTPException(status_code=403, detail="Unauthorized role.")


@app.post("/api/dialysis/sessions", status_code=201)
def create_dialysis_session_route(
    payload: DialysisSessionCreate,
    current_user=Depends(get_current_user),
):
    role = current_user["role"]

    if role == "patient":
        patient = get_authenticated_patient(current_user)
        target_patient_id = patient["id"]
        target_patient_name = patient["full_name"]

        all_assessments = get_patient_assessments(target_patient_id)
        with get_connection() as connection:
            existing_count = int(
                connection.execute(
                    "SELECT COUNT(*) FROM dialysis_sessions WHERE patient_id = ?",
                    (target_patient_id,),
                ).fetchone()[0]
            )
        dialysis_info = get_patient_dialysis_status(all_assessments, existing_count)
        if not dialysis_info["needs_dialysis"]:
            raise HTTPException(
                status_code=403,
                detail="Only Stage G5 / ESRD patients can log dialysis sessions.",
            )
    elif role == "doctor":
        if not payload.patient_id:
            raise HTTPException(status_code=422, detail="patient_id is required for doctors.")
        with get_connection() as connection:
            row = connection.execute(
                "SELECT id, full_name FROM patients WHERE id = ?",
                (payload.patient_id,),
            ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Patient not found.")
        target_patient_id = row["id"]
        target_patient_name = row["full_name"]
    else:
        raise HTTPException(status_code=403, detail="Unauthorized role.")

    duration_minutes = int(round(payload.duration_hours * 60))
    now = utc_now()

    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO dialysis_sessions
                (patient_id, session_at, duration_minutes, modality,
                 pre_weight_kg, post_weight_kg, blood_pressure, feeling,
                 created_by_user_id, status, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
            """,
            (
                target_patient_id,
                payload.date,
                duration_minutes,
                payload.modality,
                payload.pre_weight_kg,
                payload.post_weight_kg,
                payload.blood_pressure,
                payload.feeling,
                current_user["id"],
                payload.notes.strip(),
                now,
            ),
        )
        new_id = int(cursor.lastrowid)

    return {
        "id": str(new_id),
        "patientId": str(target_patient_id),
        "patientName": target_patient_name,
        "date": payload.date[:10],
        "modality": payload.modality,
        "durationHours": round(duration_minutes / 60.0, 1),
        "preWeightKg": payload.pre_weight_kg,
        "postWeightKg": payload.post_weight_kg,
        "bloodPressure": payload.blood_pressure,
        "feeling": payload.feeling,
        "notes": payload.notes.strip(),
    }


# =====================================================
# UNIFIED PREDICTION ROUTE
# =====================================================

@app.post("/api/predict/full")
def predict_full_assessment(
    payload: FullAssessmentRequest,
    current_user=Depends(get_current_user),
):
    patient_profile = get_authenticated_patient(current_user)
    patient_id = patient_profile["id"]
    user_id = current_user["id"]

    if payload.assigned_doctor_name is not None:
        update_patient_assigned_doctor(patient_id, payload.assigned_doctor_name)

    update_patient_demographics(
        patient_id,
        age=int(round(payload.age)),
        gender=format_gender_label(payload.gender),
    )

    failed_models: list[str] = []
    model1_public_result = None

    try:
        check_model("model1")
        m1_values = {
            "age": payload.age, "bp": payload.bp, "sg": payload.sg,
            "al": payload.al, "su": payload.su, "bgr": payload.bgr,
            "bu": payload.bu, "sc": payload.sc, "sod": payload.sod,
            "pot": payload.pot, "hemo": payload.hemo, "pcv": payload.pcv,
            "wc": payload.wc, "rc": payload.rc, "rbc": payload.rbc,
            "pc": payload.pc, "pcc": payload.pcc, "ba": payload.ba,
            "htn": payload.htn, "dm": payload.dm, "cad": payload.cad,
            "appet": payload.appet, "pe": payload.pe, "ane": payload.ane,
        }
        m1_encoded = encode_model1_categories(dict(m1_values))
        row1 = make_feature_row(m1_encoded, MODEL1_FEATURES)
        m1 = models["model1"]
        pred1 = int(m1.predict(row1)[0])
        prob1 = positive_probability(m1, row1)

        m1_result = {
            "model": "CKD Classification",
            "task": "CKD Classification",
            "prediction": pred1,
            "class_label": "CKD" if pred1 == 1 else "Non-CKD",
            "probability_ckd": prob1,
        }
        persist_assessment(
            "model1_uci_ckd",
            "CKD Classification",
            m1_encoded,
            m1_result,
            patient_id=patient_id,
            user_id=user_id,
        )
        model1_public_result = {
            "class_label": m1_result["class_label"],
            "prediction": pred1,
        }
    except Exception as exc:
        failed_models.append(f"CKD Classification: {exc}")

    try:
        check_model("model2")
        artifact2 = models["model2"]
        cph_model = artifact2["cph_model"]
        imputer = artifact2["imputer"]

        m2_values = {
            "AgeBaseline": payload.age,
            "Gender": payload.gender,
            "eGFRBaseline": payload.egfr,
            "HistoryCHD": payload.HistoryCHD,
            "HgbA1C": payload.HgbA1C,
            "sBPBaseline": payload.bp,
            "BMIBaseline": payload.BMIBaseline,
            "CholesterolBaseline": payload.CholesterolBaseline,
            "HistorySmoking": payload.HistorySmoking,
            "ACEIARB": payload.ACEIARB,
        }
        row2 = make_feature_row(m2_values, MODEL2_FEATURES)
        imputed2 = pd.DataFrame(imputer.transform(row2), columns=MODEL2_FEATURES)
        surv_fn = cph_model.predict_survival_function(imputed2, times=[payload.months])
        surv_prob = float(surv_fn.iloc[0, 0])
        stage, stage_label = get_ckd_stage_from_egfr(payload.egfr)

        m2_result = {
            "model": "Disease Progression & Follow-up",
            "task": "Cox Survival Analysis",
            "months": payload.months,
            "survival_probability": surv_prob,
            "event_probability": 1.0 - surv_prob,
            "event_name": "EventCKD35",
            "ckd_stage": stage,
            "ckd_stage_label": stage_label,
        }
        persist_assessment(
            "model2_survival",
            "Cox Survival Analysis",
            {**m2_values, "months": payload.months},
            m2_result,
            patient_id=patient_id,
            user_id=user_id,
        )
    except Exception as exc:
        failed_models.append(f"Disease Progression: {exc}")

    try:
        check_model("model3")
        artifact3 = models["model3"]
        m3 = artifact3["pipeline"]
        features3 = artifact3.get("features", MODEL3_FEATURES)

        htn_num = encode_binary(payload.htn, "htn")
        dm_num = encode_binary(payload.dm, "dm")

        m3_values = {
            "age": payload.age,
            "gender": payload.gender,
            "egfr": payload.egfr,
            "acr_mg_g": payload.acr_mg_g,
            "dm": dm_num,
            "hf": payload.hf,
            "cvd": payload.cvd,
            "htn": htn_num,
        }
        row3 = make_feature_row(m3_values, features3)
        pred3 = int(m3.predict(row3)[0])
        prob3 = positive_probability(m3, row3)
        class_label3 = "ESRD" if pred3 == 1 else "Non-ESRD"
        dial_status, dial_label = get_dialysis_status_from_esrd(
            prob3, class_label3, payload.egfr
        )

        m3_result = {
            "model": "Dialysis / ESRD Risk Follow-up",
            "task": "ESRD / Dialysis Risk Classification",
            "prediction": pred3,
            "class_label": class_label3,
            "probability_esrd": prob3,
            "dialysis_status": dial_status,
            "dialysis_status_label": dial_label,
        }
        persist_assessment(
            "model3_esrd",
            "ESRD / Dialysis Risk Classification",
            m3_values,
            m3_result,
            patient_id=patient_id,
            user_id=user_id,
        )
    except Exception as exc:
        failed_models.append(f"Dialysis / ESRD Risk: {exc}")

    if model1_public_result is None:
        raise HTTPException(
            status_code=500,
            detail=" | ".join(failed_models) if failed_models else "Assessment failed.",
        )

    stage_out, _ = get_ckd_stage_from_egfr(payload.egfr)
    return {
        "class_label": model1_public_result["class_label"],
        "prediction": model1_public_result["prediction"],
        "ckd_stage": stage_out,
        "saved_all_models": len(failed_models) == 0,
        "warnings": failed_models,
    }


# =====================================================
# SINGLE PREDICTION ENDPOINTS
# =====================================================

@app.post("/api/predict/patient")
def predict_patient(
    patient: PatientFeatures,
    current_user=Depends(get_current_user),
):
    check_model("model1")
    patient_profile = get_authenticated_patient(current_user)
    update_patient_demographics(patient_profile["id"], age=int(round(patient.age)))

    try:
        values = patient.model_dump(exclude={"patient_id"})
        values = encode_model1_categories(values)
        row = make_feature_row(values, MODEL1_FEATURES)

        model = models["model1"]
        prediction = int(model.predict(row)[0])
        probability = positive_probability(model, row)

        result = {
            "model": "CKD Classification",
            "task": "CKD Classification",
            "prediction": prediction,
            "class_label": "CKD" if prediction == 1 else "Non-CKD",
            "probability_ckd": probability,
        }

        persist_assessment(
            "model1_uci_ckd",
            "CKD Classification",
            values,
            result,
            patient_id=patient_profile["id"],
            user_id=current_user["id"],
        )

        return result

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/predict/survival")
def predict_survival(
    patient: SurvivalFeatures,
    current_user=Depends(get_current_user),
):
    check_model("model2")
    patient_profile = get_authenticated_patient(current_user)
    update_patient_demographics(
        patient_profile["id"],
        age=int(round(patient.AgeBaseline)),
        gender=format_gender_label(patient.Gender),
    )

    try:
        artifact = models["model2"]
        cph_model = artifact["cph_model"]
        imputer = artifact["imputer"]

        values = patient.model_dump(exclude={"patient_id", "months"})
        months = patient.months

        row = make_feature_row(values, MODEL2_FEATURES)
        imputed_values = imputer.transform(row)
        imputed_row = pd.DataFrame(imputed_values, columns=MODEL2_FEATURES)

        survival_function = cph_model.predict_survival_function(
            imputed_row,
            times=[months],
        )

        survival_probability = float(survival_function.iloc[0, 0])
        event_probability = 1.0 - survival_probability
        stage, stage_label = get_ckd_stage_from_egfr(values.get("eGFRBaseline"))

        result = {
            "model": "Disease Progression & Follow-up",
            "task": "Cox Survival Analysis",
            "months": months,
            "survival_probability": survival_probability,
            "event_probability": event_probability,
            "event_name": "EventCKD35",
            "ckd_stage": stage,
            "ckd_stage_label": stage_label,
        }

        persist_assessment(
            "model2_survival",
            "Cox Survival Analysis",
            {**values, "months": months},
            result,
            patient_id=patient_profile["id"],
            user_id=current_user["id"],
        )

        return result

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/predict/esrd")
def predict_esrd(
    patient: ESRDFeatures,
    current_user=Depends(get_current_user),
):
    check_model("model3")
    patient_profile = get_authenticated_patient(current_user)
    update_patient_demographics(
        patient_profile["id"],
        age=int(round(patient.age)),
        gender=format_gender_label(patient.gender),
    )

    try:
        artifact = models["model3"]
        model = artifact["pipeline"]
        features = artifact.get("features", MODEL3_FEATURES)

        values = patient.model_dump(exclude={"patient_id"})
        row = make_feature_row(values, features)

        prediction = int(model.predict(row)[0])
        probability = positive_probability(model, row)
        class_label = "ESRD" if prediction == 1 else "Non-ESRD"
        dial_status, dial_label = get_dialysis_status_from_esrd(
            probability, class_label, values.get("egfr")
        )

        result = {
            "model": "Dialysis / ESRD Risk Follow-up",
            "task": "ESRD / Dialysis Risk Classification",
            "prediction": prediction,
            "class_label": class_label,
            "probability_esrd": probability,
            "dialysis_status": dial_status,
            "dialysis_status_label": dial_label,
        }

        persist_assessment(
            "model3_esrd",
            "ESRD / Dialysis Risk Classification",
            values,
            result,
            patient_id=patient_profile["id"],
            user_id=current_user["id"],
        )

        return result

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# =====================================================
# DOCTOR PATIENTS LIST
# =====================================================

@app.get("/api/doctor/patients")
def get_all_patients(current_user=Depends(get_current_user)):
    if current_user["role"] != "doctor":
        raise HTTPException(
            status_code=403,
            detail="Only doctors can access the patients list.",
        )

    try:
        with get_connection() as connection:
            patient_rows = connection.execute(
                """
                SELECT
                    id,
                    full_name,
                    email,
                    phone,
                    age,
                    gender,
                    date_of_birth,
                    address,
                    assigned_doctor_name,
                    created_at
                FROM patients
                ORDER BY created_at DESC
                """
            ).fetchall()

            patients = []

            for patient_row in patient_rows:
                patient = dict(patient_row)
                patient_id = patient["id"]

                patient["is_followed_by_me"] = is_patient_followed_by_doctor(
                    patient.get("assigned_doctor_name"),
                    current_user,
                )

                assessment_rows = connection.execute(
                    """
                    SELECT
                        id,
                        patient_id,
                        model_name,
                        task_name,
                        input_data_json,
                        result_data_json,
                        created_at
                    FROM assessments
                    WHERE patient_id = ?
                    ORDER BY created_at DESC, id DESC
                    """,
                    (patient_id,),
                ).fetchall()

                note_rows = connection.execute(
                    """
                    SELECT
                        medical_notes.id,
                        medical_notes.note_text,
                        medical_notes.created_at,
                        COALESCE(
                            NULLIF(TRIM(medical_notes.doctor_name), ''),
                            NULLIF(TRIM(users.full_name), ''),
                            users.email
                        ) AS doctor_name,
                        users.email AS doctor_email
                    FROM medical_notes
                    LEFT JOIN users
                        ON users.id = medical_notes.doctor_user_id
                    WHERE medical_notes.patient_id = ?
                    ORDER BY medical_notes.created_at DESC, medical_notes.id DESC
                    """,
                    (patient_id,),
                ).fetchall()

                assessments = [
                    {
                        "id": item["id"],
                        "patient_id": item["patient_id"],
                        "model_name": item["model_name"],
                        "task_name": item["task_name"],
                        "input_data": json.loads(item["input_data_json"] or "{}"),
                        "result_data": json.loads(item["result_data_json"] or "{}"),
                        "created_at": item["created_at"],
                    }
                    for item in assessment_rows
                ]

                inferred_age, inferred_gender = infer_demographics_from_assessments(
                    assessments
                )
                if patient.get("age") is None and inferred_age is not None:
                    patient["age"] = inferred_age
                if not patient.get("gender") and inferred_gender is not None:
                    patient["gender"] = inferred_gender
                elif patient.get("gender"):
                    patient["gender"] = format_gender_label(patient["gender"])

                patient["assessments"] = assessments
                patient["model2_tracking"] = build_model2_tracking(assessments)
                patient["model3_tracking"] = build_model3_tracking(assessments)
                patient["notes"] = [dict(note) for note in note_rows]
                patients.append(patient)

        return {
            "total": len(patients),
            "doctor_name": get_doctor_display_name(current_user),
            "patients": patients,
        }

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load patients: {str(exc)}",
        )


@app.post("/api/doctor/patients/{patient_id}/notes", status_code=201)
def add_doctor_note(
    patient_id: int,
    payload: DoctorNoteRequest,
    current_user=Depends(get_current_user),
):
    if current_user["role"] != "doctor":
        raise HTTPException(
            status_code=403,
            detail="Only doctors can add medical notes.",
        )

    now = utc_now()
    doctor_name = get_doctor_display_name(current_user)

    with get_connection() as connection:
        patient_exists = connection.execute(
            "SELECT id FROM patients WHERE id = ?",
            (patient_id,),
        ).fetchone()

        if not patient_exists:
            raise HTTPException(status_code=404, detail="Patient not found.")

        cursor = connection.execute(
            """
            INSERT INTO medical_notes
                (patient_id, doctor_user_id, doctor_name, note_text, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                patient_id,
                current_user["id"],
                doctor_name,
                payload.note_text.strip(),
                now,
                now,
            ),
        )
        note_id = int(cursor.lastrowid)

    return {
        "id": note_id,
        "patient_id": patient_id,
        "note_text": payload.note_text.strip(),
        "doctor_name": doctor_name,
        "doctor_email": current_user["email"],
        "created_at": now,
    }