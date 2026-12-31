import math
from datetime import datetime, timezone
import pandas as pd

from database import (
    _json_dump,
    get_connection,
    init_db,
)
from main import (
    MODEL1_FEATURES,
    MODEL2_FEATURES,
    MODEL3_FEATURES,
    encode_model1_categories,
    get_ckd_stage_from_egfr,
    get_dialysis_status_from_esrd,
    hash_password,
    make_feature_row,
    models,
    positive_probability,
    utc_now,
)


def clear_database(conn):
    tables = [
        "auth_sessions",
        "medical_notes",
        "appointments",
        "dialysis_sessions",
        "assessments",
        "patients",
        "users",
    ]
    for table in tables:
        conn.execute(f"DELETE FROM {table}")
    try:
        conn.execute("DELETE FROM sqlite_sequence")
    except Exception:
        pass
    print("[1/5] Base de données nettoyée avec succès.")


def create_user(conn, email, password, role, full_name):
    pwd_hash = hash_password(password)
    cur = conn.execute(
        """
        INSERT INTO users (email, password_hash, role, full_name, is_active, created_at)
        VALUES (?, ?, ?, ?, 1, ?)
        """,
        (email.strip().lower(), pwd_hash, role, full_name.strip(), utc_now()),
    )
    return int(cur.lastrowid)


def create_patient(conn, user_id, full_name, email, age, gender, assigned_doctor, phone, address):
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO patients
            (user_id, full_name, email, age, gender, phone, address,
             assigned_doctor_name, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (user_id, full_name, email, age, gender, phone, address, assigned_doctor, now, now),
    )
    return int(cur.lastrowid)


def record_visit(conn, patient_id, user_id, date_iso, m1_raw, m2_raw, m3_raw):
    m1_model = models["model1"]
    m2_art = models["model2"]
    m3_art = models["model3"]

    # --- Model 1 ---
    m1_encoded = encode_model1_categories(dict(m1_raw))
    row1 = make_feature_row(m1_encoded, MODEL1_FEATURES)
    pred1 = int(m1_model.predict(row1)[0])
    prob1 = positive_probability(m1_model, row1)
    class1 = "CKD" if pred1 == 1 else "Non-CKD"

    m1_res = {
        "model": "CKD Classification",
        "task": "CKD Classification",
        "prediction": pred1,
        "class_label": class1,
        "probability_ckd": prob1,
    }
    conn.execute(
        """
        INSERT INTO assessments
            (patient_id, created_by_user_id, model_name, task_name,
             input_data_json, result_data_json, created_at)
        VALUES (?, ?, 'model1_uci_ckd', 'CKD Classification', ?, ?, ?)
        """,
        (patient_id, user_id, _json_dump(m1_encoded), _json_dump(m1_res), date_iso),
    )

    # --- Model 2 ---
    months = float(m2_raw.get("months", 12.0))
    m2_features_only = {k: m2_raw[k] for k in MODEL2_FEATURES}
    row2 = pd.DataFrame([[m2_features_only[n] for n in MODEL2_FEATURES]], columns=MODEL2_FEATURES)
    imputed2 = pd.DataFrame(m2_art["imputer"].transform(row2), columns=MODEL2_FEATURES)
    surv_fn = m2_art["cph_model"].predict_survival_function(imputed2, times=[months])
    surv_prob = float(surv_fn.iloc[0, 0])
    event_prob = 1.0 - surv_prob
    stage2, stage_label2 = get_ckd_stage_from_egfr(m2_features_only["eGFRBaseline"])

    m2_res = {
        "model": "Disease Progression & Follow-up",
        "task": "Cox Survival Analysis",
        "months": months,
        "survival_probability": surv_prob,
        "event_probability": event_prob,
        "event_name": "EventCKD35",
        "ckd_stage": stage2,
        "ckd_stage_label": stage_label2,
    }
    conn.execute(
        """
        INSERT INTO assessments
            (patient_id, created_by_user_id, model_name, task_name,
             input_data_json, result_data_json, created_at)
        VALUES (?, ?, 'model2_survival', 'Cox Survival Analysis', ?, ?, ?)
        """,
        (patient_id, user_id, _json_dump({**m2_features_only, "months": months}), _json_dump(m2_res), date_iso),
    )

    # --- Model 3 ---
    features3 = m3_art.get("features", MODEL3_FEATURES)
    row3 = pd.DataFrame([[m3_raw[n] for n in features3]], columns=features3)
    pred3 = int(m3_art["pipeline"].predict(row3)[0])
    prob3 = positive_probability(m3_art["pipeline"], row3)
    class3 = "ESRD" if pred3 == 1 else "Non-ESRD"
    d_status, d_label = get_dialysis_status_from_esrd(prob3, class3, m3_raw["egfr"])

    m3_res = {
        "model": "Dialysis / ESRD Risk Follow-up",
        "task": "ESRD / Dialysis Risk Classification",
        "prediction": pred3,
        "class_label": class3,
        "probability_esrd": prob3,
        "dialysis_status": d_status,
        "dialysis_status_label": d_label,
    }
    conn.execute(
        """
        INSERT INTO assessments
            (patient_id, created_by_user_id, model_name, task_name,
             input_data_json, result_data_json, created_at)
        VALUES (?, ?, 'model3_esrd', 'ESRD / Dialysis Risk Classification', ?, ?, ?)
        """,
        (patient_id, user_id, _json_dump(m3_raw), _json_dump(m3_res), date_iso),
    )


def main():
    init_db()

    for name in ["model1", "model2", "model3"]:
        if models.get(name) is None:
            raise RuntimeError(f"Le modèle {name} n'est pas chargé. Vérifiez backend/artifacts/")

    with get_connection() as conn:
        clear_database(conn)

        # -----------------------------------------------------------------
        # 1. CRÉATION DES DEUX MÉDECINS : DR. AMIN DHAILI & DR. ADAM DHAILI
        # -----------------------------------------------------------------
        doc1_id = create_user(
            conn,
            email="doctor@kidneysense.com",
            password="Doctor123!",
            role="doctor",
            full_name="Dr. Amin Dhaili",
        )
        doc2_id = create_user(
            conn,
            email="adam.dhaili@kidneysense.com",
            password="Doctor123!",
            role="doctor",
            full_name="Dr. Adam Dhaili",
        )
        print("[2/5] 2 Médecins créés (Dr. Amin Dhaili & Dr. Adam Dhaili).")

        # -----------------------------------------------------------------
        # 2. PATIENT 1 : SARAH MANSOURI (Cas Sain / Non-CKD, Stade G1)
        # -----------------------------------------------------------------
        p1_user_id = create_user(
            conn,
            email="sarah.mansouri@example.com",
            password="Patient123!",
            role="patient",
            full_name="Sarah Mansouri",
        )
        p1_id = create_patient(
            conn,
            user_id=p1_user_id,
            full_name="Sarah Mansouri",
            email="sarah.mansouri@example.com",
            age=34,
            gender="Female",
            assigned_doctor="Dr. Amin Dhaili",
            phone="+212 6 11 22 33 44",
            address="14 Boulevard d'Anfa, Casablanca",
        )

        # Visite 1
        record_visit(
            conn, p1_id, p1_user_id, "2026-06-15T09:30:00+00:00",
            m1_raw={
                "age": 34, "bp": 115, "sg": 1.020, "al": 0, "su": 0,
                "bgr": 92, "bu": 24, "sc": 0.82, "sod": 140, "pot": 4.1,
                "hemo": 14.2, "pcv": 43, "wc": 6800, "rc": 4.9,
                "rbc": "normal", "pc": "normal", "pcc": "notpresent", "ba": "notpresent",
                "htn": "no", "dm": "no", "cad": "no", "appet": "good", "pe": "no", "ane": "no",
            },
            m2_raw={
                "AgeBaseline": 34, "Gender": 0, "eGFRBaseline": 104,
                "HistoryCHD": 0, "HgbA1C": 5.2, "sBPBaseline": 115,
                "BMIBaseline": 22.4, "CholesterolBaseline": 4.5,
                "HistorySmoking": 0, "ACEIARB": 0, "months": 12,
            },
            m3_raw={
                "age": 34, "gender": 0, "egfr": 104, "acr_mg_g": 12,
                "dm": 0, "hf": 0, "cvd": 0, "htn": 0,
            },
        )
        # Visite 2
        record_visit(
            conn, p1_id, p1_user_id, "2026-12-10T10:00:00+00:00",
            m1_raw={
                "age": 34, "bp": 118, "sg": 1.025, "al": 0, "su": 0,
                "bgr": 90, "bu": 25, "sc": 0.84, "sod": 139, "pot": 4.2,
                "hemo": 14.4, "pcv": 44, "wc": 7000, "rc": 5.0,
                "rbc": "normal", "pc": "normal", "pcc": "notpresent", "ba": "notpresent",
                "htn": "no", "dm": "no", "cad": "no", "appet": "good", "pe": "no", "ane": "no",
            },
            m2_raw={
                "AgeBaseline": 34, "Gender": 0, "eGFRBaseline": 102,
                "HistoryCHD": 0, "HgbA1C": 5.3, "sBPBaseline": 118,
                "BMIBaseline": 22.6, "CholesterolBaseline": 4.6,
                "HistorySmoking": 0, "ACEIARB": 0, "months": 12,
            },
            m3_raw={
                "age": 34, "gender": 0, "egfr": 102, "acr_mg_g": 10,
                "dm": 0, "hf": 0, "cvd": 0, "htn": 0,
            },
        )

        conn.execute(
            """
            INSERT INTO medical_notes (patient_id, doctor_user_id, doctor_name, note_text, created_at, updated_at)
            VALUES (?, ?, 'Dr. Amin Dhaili', 'Preserved renal function (Stage G1, normal filtration). No proteinuria. Maintain healthy lifestyle and annual routine follow-up.', '2026-12-10T10:30:00+00:00', '2026-12-10T10:30:00+00:00')
            """,
            (p1_id, doc1_id),
        )
        conn.execute(
            """
            INSERT INTO appointments (patient_id, doctor_user_id, appointment_at, status, ui_status, clinician_name, appointment_type, location, notes, reason, created_at, updated_at)
            VALUES (?, ?, '2027-06-15 09:30', 'scheduled', 'Confirmed', 'Dr. Amin Dhaili', 'Nephrology Checkup', 'Renal Care Clinic, Room 204', 'Annual preventive screening checkup.', 'Routine screening', '2026-12-10T10:35:00+00:00', '2026-12-10T10:35:00+00:00')
            """,
            (p1_id, doc1_id),
        )

        # -----------------------------------------------------------------
        # 3. PATIENT 2 : RAYHAN ALAMI (Risque Modéré / Diabète, G3a)
        # Suivi par Dr. Adam Dhaili (pour tester "Followed by Dr. Adam Dhaili")
        # -----------------------------------------------------------------
        p2_user_id = create_user(
            conn,
            email="rayhan.alami@example.com",
            password="Patient123!",
            role="patient",
            full_name="Rayhan Alami",
        )
        p2_id = create_patient(
            conn,
            user_id=p2_user_id,
            full_name="Rayhan Alami",
            email="rayhan.alami@example.com",
            age=54,
            gender="Male",
            assigned_doctor="Dr. Adam Dhaili",
            phone="+212 6 22 33 44 55",
            address="45 Avenue Hassan II, Rabat",
        )

        # Visite 1
        record_visit(
            conn, p2_id, p2_user_id, "2026-05-18T11:00:00+00:00",
            m1_raw={
                "age": 54, "bp": 135, "sg": 1.015, "al": 1, "su": 1,
                "bgr": 136, "bu": 42, "sc": 1.35, "sod": 138, "pot": 4.5,
                "hemo": 13.1, "pcv": 38, "wc": 8200, "rc": 4.5,
                "rbc": "normal", "pc": "normal", "pcc": "notpresent", "ba": "notpresent",
                "htn": "yes", "dm": "yes", "cad": "no", "appet": "good", "pe": "no", "ane": "no",
            },
            m2_raw={
                "AgeBaseline": 54, "Gender": 1, "eGFRBaseline": 56,
                "HistoryCHD": 0, "HgbA1C": 6.8, "sBPBaseline": 135,
                "BMIBaseline": 27.2, "CholesterolBaseline": 5.2,
                "HistorySmoking": 0, "ACEIARB": 1, "months": 12,
            },
            m3_raw={
                "age": 54, "gender": 1, "egfr": 56, "acr_mg_g": 72,
                "dm": 1, "hf": 0, "cvd": 0, "htn": 1,
            },
        )
        # Visite 2
        record_visit(
            conn, p2_id, p2_user_id, "2026-11-20T11:30:00+00:00",
            m1_raw={
                "age": 54, "bp": 138, "sg": 1.015, "al": 1, "su": 1,
                "bgr": 142, "bu": 44, "sc": 1.38, "sod": 137, "pot": 4.6,
                "hemo": 12.9, "pcv": 37, "wc": 8400, "rc": 4.4,
                "rbc": "normal", "pc": "normal", "pcc": "notpresent", "ba": "notpresent",
                "htn": "yes", "dm": "yes", "cad": "no", "appet": "good", "pe": "no", "ane": "no",
            },
            m2_raw={
                "AgeBaseline": 54, "Gender": 1, "eGFRBaseline": 53,
                "HistoryCHD": 0, "HgbA1C": 7.0, "sBPBaseline": 138,
                "BMIBaseline": 27.4, "CholesterolBaseline": 5.3,
                "HistorySmoking": 0, "ACEIARB": 1, "months": 12,
            },
            m3_raw={
                "age": 54, "gender": 1, "egfr": 53, "acr_mg_g": 85,
                "dm": 1, "hf": 0, "cvd": 0, "htn": 1,
            },
        )

        conn.execute(
            """
            INSERT INTO medical_notes (patient_id, doctor_user_id, doctor_name, note_text, created_at, updated_at)
            VALUES (?, ?, 'Dr. Adam Dhaili', 'Moderate diabetic kidney strain (Stage G3a). Microalbuminuria steady. Optimize SGLT2 inhibitor and tight blood pressure control under 130/80.', '2026-11-20T12:00:00+00:00', '2026-11-20T12:00:00+00:00')
            """,
            (p2_id, doc2_id),
        )

        # -----------------------------------------------------------------
        # 4. PATIENT 3 : SALIM AMRANI (Risque Élevé / Évolution Progressive G3b ➔ G4)
        # -----------------------------------------------------------------
        p3_user_id = create_user(
            conn,
            email="salim.amrani@example.com",
            password="Patient123!",
            role="patient",
            full_name="Salim Amrani",
        )
        p3_id = create_patient(
            conn,
            user_id=p3_user_id,
            full_name="Salim Amrani",
            email="salim.amrani@example.com",
            age=65,
            gender="Male",
            assigned_doctor="Dr. Amin Dhaili",
            phone="+212 6 33 44 55 66",
            address="78 Rue Al Fourat, Casablanca",
        )

        s_visits = [
            ("2026-03-12T09:00:00+00:00", 138, 1.015, 1, 0, 126, 48, 1.7, 137, 4.6, 12.0, 36, 8100, 4.2, "no", 42, 6.7, 138, 27.6, 5.2, 0, 1, 42, 110, 0, 1),
            ("2026-06-25T09:30:00+00:00", 145, 1.015, 2, 0, 134, 55, 1.9, 135, 4.8, 11.4, 34, 8600, 4.0, "yes", 36, 7.1, 145, 27.9, 5.4, 0, 1, 36, 180, 0, 1),
            ("2026-09-30T10:00:00+00:00", 152, 1.010, 2, 1, 146, 64, 2.3, 133, 5.0, 10.8, 32, 9200, 3.8, "yes", 29, 7.5, 152, 28.2, 5.6, 1, 1, 29, 290, 1, 1),
            ("2026-12-22T11:15:00+00:00", 158, 1.010, 3, 1, 155, 76, 2.7, 131, 5.3, 10.1, 30, 9900, 3.6, "yes", 23, 7.8, 158, 28.5, 5.8, 1, 1, 23, 410, 1, 1),
        ]

        for dt, bp, sg, al, su, bgr, bu, sc, sod, pot, hemo, pcv, wc, rc, pe, egfr_m2, hba1c, sbp, bmi, chol, chd, acei, egfr_m3, acr, cvd, htn in s_visits:
            record_visit(
                conn, p3_id, p3_user_id, dt,
                m1_raw={
                    "age": 65, "bp": bp, "sg": sg, "al": al, "su": su,
                    "bgr": bgr, "bu": bu, "sc": sc, "sod": sod, "pot": pot,
                    "hemo": hemo, "pcv": pcv, "wc": wc, "rc": rc,
                    "rbc": "abnormal" if al >= 2 else "normal",
                    "pc": "abnormal" if al >= 3 else "normal",
                    "pcc": "present" if al >= 3 else "notpresent",
                    "ba": "notpresent",
                    "htn": "yes", "dm": "yes", "cad": "yes" if chd else "no",
                    "appet": "poor" if al >= 3 else "good",
                    "pe": pe, "ane": "yes" if hemo < 11 else "no",
                },
                m2_raw={
                    "AgeBaseline": 65, "Gender": 1, "eGFRBaseline": egfr_m2,
                    "HistoryCHD": chd, "HgbA1C": hba1c, "sBPBaseline": sbp,
                    "BMIBaseline": bmi, "CholesterolBaseline": chol,
                    "HistorySmoking": 0, "ACEIARB": acei, "months": 12,
                },
                m3_raw={
                    "age": 65, "gender": 1, "egfr": egfr_m3, "acr_mg_g": acr,
                    "dm": 1, "hf": 0, "cvd": cvd, "htn": htn,
                },
            )

        conn.execute(
            """
            INSERT INTO medical_notes (patient_id, doctor_user_id, doctor_name, note_text, created_at, updated_at)
            VALUES (?, ?, 'Dr. Amin Dhaili', 'Progressive filtration decline across 4 visits (eGFR dropped from 42 to 23 mL/min, Stage G4). Macroalbuminuria increasing. Vascular access planning discussion advised.', '2026-12-22T11:45:00+00:00', '2026-12-22T11:45:00+00:00')
            """,
            (p3_id, doc1_id),
        )
        conn.execute(
            """
            INSERT INTO appointments (patient_id, doctor_user_id, appointment_at, status, ui_status, clinician_name, appointment_type, location, notes, reason, created_at, updated_at)
            VALUES (?, ?, '2027-01-20 11:00', 'scheduled', 'Confirmed', 'Dr. Amin Dhaili', 'Nephrology Checkup', 'Renal Care Clinic, Room 204', 'Review creatinine rise, potassium control, and vascular access options.', 'Progression follow-up', '2026-12-22T11:50:00+00:00', '2026-12-22T11:50:00+00:00')
            """,
            (p3_id, doc1_id),
        )

        # -----------------------------------------------------------------
        # 5. PATIENT 4 : BADR BENNANI (Insuffisance Terminale G5 & Dialyse Active)
        # -----------------------------------------------------------------
        p4_user_id = create_user(
            conn,
            email="badr.bennani@example.com",
            password="Patient123!",
            role="patient",
            full_name="Badr Bennani",
        )
        p4_id = create_patient(
            conn,
            user_id=p4_user_id,
            full_name="Badr Bennani",
            email="badr.bennani@example.com",
            age=61,
            gender="Male",
            assigned_doctor="Dr. Amin Dhaili",
            phone="+212 6 55 66 77 88",
            address="12 Boulevard Zerktouni, Casablanca",
        )

        b_visits = [
            ("2026-03-05T09:00:00+00:00", 145, 1.015, 2, 1, 150, 52, 2.2, 135, 4.9, 11.2, 34, 8800, 4.1, 38, 7.2, 145, 28.0, 5.3, 0, 1, 38, 220),
            ("2026-06-18T10:00:00+00:00", 152, 1.010, 3, 1, 168, 68, 3.1, 133, 5.2, 10.3, 31, 9500, 3.7, 26, 7.6, 152, 28.3, 5.5, 1, 1, 26, 380),
            ("2026-09-24T10:30:00+00:00", 160, 1.010, 4, 2, 185, 84, 4.3, 130, 5.5, 9.5, 28, 10600, 3.4, 18, 7.9, 160, 28.6, 5.7, 1, 1, 18, 520),
            ("2026-12-28T14:20:00+00:00", 166, 1.005, 4, 2, 204, 98, 5.4, 128, 5.8, 8.8, 26, 11800, 3.0, 11, 8.2, 166, 28.8, 5.9, 1, 1, 11, 680),
        ]

        for dt, bp, sg, al, su, bgr, bu, sc, sod, pot, hemo, pcv, wc, rc, egfr_val, hba1c, sbp, bmi, chol, chd, acei, egfr_m3, acr in b_visits:
            record_visit(
                conn, p4_id, p4_user_id, dt,
                m1_raw={
                    "age": 61, "bp": bp, "sg": sg, "al": al, "su": su,
                    "bgr": bgr, "bu": bu, "sc": sc, "sod": sod, "pot": pot,
                    "hemo": hemo, "pcv": pcv, "wc": wc, "rc": rc,
                    "rbc": "abnormal", "pc": "abnormal",
                    "pcc": "present" if al >= 3 else "notpresent",
                    "ba": "present" if al >= 4 else "notpresent",
                    "htn": "yes", "dm": "yes", "cad": "yes" if chd else "no",
                    "appet": "poor", "pe": "yes", "ane": "yes",
                },
                m2_raw={
                    "AgeBaseline": 61, "Gender": 1, "eGFRBaseline": egfr_val,
                    "HistoryCHD": chd, "HgbA1C": hba1c, "sBPBaseline": sbp,
                    "BMIBaseline": bmi, "CholesterolBaseline": chol,
                    "HistorySmoking": 0, "ACEIARB": acei, "months": 12,
                },
                m3_raw={
                    "age": 61, "gender": 1, "egfr": egfr_m3, "acr_mg_g": acr,
                    "dm": 1, "hf": 1, "cvd": 1, "htn": 1,
                },
            )

        # 3 séances de dialyse réelles dans SQLite pour Badr
        dialysis_records = [
            ("2026-12-22", 240, "Hemodialysis", 79.4, 76.5, 154, "Good", "Tolerated 2.9 kg fluid removal well with stable pulse."),
            ("2026-12-25", 240, "Hemodialysis", 78.8, 76.1, 148, "Tired", "Mild end-of-session fatigue; advised reduced dietary sodium."),
            ("2026-12-28", 240, "Hemodialysis", 79.1, 76.2, 142, "Good", "Fistula clean and functional. Target dry weight maintained."),
        ]
        for s_date, dur, mod, pre_w, post_w, bp_val, feel, note in dialysis_records:
            conn.execute(
                """
                INSERT INTO dialysis_sessions
                    (patient_id, session_at, duration_minutes, modality,
                     pre_weight_kg, post_weight_kg, blood_pressure, feeling,
                     created_by_user_id, status, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
                """,
                (p4_id, s_date, dur, mod, pre_w, post_w, bp_val, feel, doc1_id, note, f"{s_date}T16:00:00+00:00"),
            )

        conn.execute(
            """
            INSERT INTO medical_notes (patient_id, doctor_user_id, doctor_name, note_text, created_at, updated_at)
            VALUES (?, ?, 'Dr. Amin Dhaili', 'Stage G5 End-Stage Kidney Failure (eGFR 11 mL/min). Regular thrice-weekly hemodialysis established. Maintain strict 2-liter fluid limit and phosphate binders.', '2026-12-28T16:15:00+00:00', '2026-12-28T16:15:00+00:00')
            """,
            (p4_id, doc1_id),
        )
        conn.execute(
            """
            INSERT INTO appointments (patient_id, doctor_user_id, appointment_at, status, ui_status, clinician_name, appointment_type, location, notes, reason, created_at, updated_at)
            VALUES (?, ?, '2027-01-08 14:00', 'scheduled', 'Confirmed', 'Dr. Amin Dhaili', 'Dialysis Consult', 'Nephrology Unit, Suite 302', 'Monthly dialysis prescription review and dry-weight reassessment.', 'Dialysis Review', '2026-12-28T16:20:00+00:00', '2026-12-28T16:20:00+00:00')
            """,
            (p4_id, doc1_id),
        )

        # -----------------------------------------------------------------
        # 6. PATIENT 5 : TAHA CHRAIBI (Nouveau patient sans analyses)
        # -----------------------------------------------------------------
        p5_user_id = create_user(
            conn,
            email="taha.chraibi@example.com",
            password="Patient123!",
            role="patient",
            full_name="Taha Chraibi",
        )
        create_patient(
            conn,
            user_id=p5_user_id,
            full_name="Taha Chraibi",
            email="taha.chraibi@example.com",
            age=29,
            gender="Male",
            assigned_doctor=None,
            phone="+212 6 99 88 77 66",
            address="5 Rue Ibn Khaldoun, Fès",
        )

        print("[3/5] 5 Patients créés (Sarah, Rayhan, Salim, Badr, Taha).")
        print("[4/5] Visites, courbes ML, notes et dialyses générées avec succès.")

    print("\n" + "=" * 78)
    print("  BASE DE DONNEES REINITIALISEE AVEC SUCCES !")
    print("=" * 78)
    print("  MEDECINS :")
    print("   * doctor@kidneysense.com       / Doctor123! -> Dr. Amin Dhaili")
    print("   * adam.dhaili@kidneysense.com  / Doctor123! -> Dr. Adam Dhaili")
    print("-" * 78)
    print("  PATIENTS :")
    print("   * badr.bennani@example.com     / Patient123! -> Badr Bennani (🔴 High Risk / G5 Dialyse)")
    print("   * salim.amrani@example.com     / Patient123! -> Salim Amrani (🔴 High Risk / G3b ➔ G4)")
    print("   * rayhan.alami@example.com     / Patient123! -> Rayhan Alami (🟠 Moderate Risk / G3a)")
    print("   * sarah.mansouri@example.com   / Patient123! -> Sarah Mansouri (🟢 Low Risk / G1 Sain)")
    print("   * taha.chraibi@example.com     / Patient123! -> Taha Chraibi (⚪ No Data / Nouveau)")
    print("=" * 78 + "\n")


if __name__ == "__main__":
    main()