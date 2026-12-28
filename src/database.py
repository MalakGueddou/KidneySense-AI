import re
import sqlite3
import pandas as pd

DB_PATH = "kidneysense.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    """Crée les tables partagées pour Modules 1, 2 et 3 si elles n'existent pas."""
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS patients (
                patient_id TEXT PRIMARY KEY,
                nom_code TEXT,
                age INTEGER NOT NULL,
                gender INTEGER NOT NULL CHECK (gender IN (0, 1)),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS consultations_m3 (
                visit_id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_id TEXT NOT NULL,
                visit_date TEXT NOT NULL,
                creatinine REAL,
                egfr REAL NOT NULL,
                acr_mg_g REAL NOT NULL,
                stade_kdigo TEXT NOT NULL,
                kfre_2ans REAL NOT NULL,
                kfre_5ans REAL NOT NULL,
                FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
                UNIQUE (patient_id, visit_date)
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS predictions_m1_m2 (
                pred_id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_id TEXT NOT NULL,
                date_eval TEXT NOT NULL,
                module1_ckd INTEGER,
                module2_cox_risk REAL,
                FOREIGN KEY (patient_id) REFERENCES patients(patient_id)
            )
        """)


def generer_nouvel_id() -> str:
    """Génère un identifiant unique P-001, P-002... sans collision même après suppression."""
    with get_connection() as conn:
        rows = conn.execute("SELECT patient_id FROM patients").fetchall()
    nums = []
    for (pid,) in rows:
        m = re.match(r"^P-(\d+)$", str(pid).strip())
        if m:
            nums.append(int(m.group(1)))
    prochain = (max(nums) + 1) if nums else 1
    return f"P-{prochain:03d}"


def ajouter_ou_maj_patient(patient_id: str, nom_code: str, age: int, gender: int):
    """Enregistre un nouveau patient ou met à jour ses informations."""
    if int(gender) not in (0, 1):
        raise ValueError("gender doit valoir 0 (Femme) ou 1 (Homme).")
    nom_propre = nom_code.strip() if nom_code else None
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO patients (patient_id, nom_code, age, gender)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(patient_id) DO UPDATE SET
                age = excluded.age,
                nom_code = COALESCE(NULLIF(excluded.nom_code, ''), patients.nom_code)
        """, (patient_id.strip(), nom_propre, int(age), int(gender)))


def ajouter_consultation_m3(patient_id, visit_date, creatinine, egfr, acr_mg_g, stade_kdigo, kfre_2ans, kfre_5ans):
    """Ajoute ou met à jour une visite de suivi Module 3 (1 visite par patient et par date)."""
    creat_val = None if (creatinine is None or pd.isna(creatinine)) else float(creatinine)
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO consultations_m3
            (patient_id, visit_date, creatinine, egfr, acr_mg_g, stade_kdigo, kfre_2ans, kfre_5ans)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(patient_id, visit_date) DO UPDATE SET
                creatinine = excluded.creatinine,
                egfr = excluded.egfr,
                acr_mg_g = excluded.acr_mg_g,
                stade_kdigo = excluded.stade_kdigo,
                kfre_2ans = excluded.kfre_2ans,
                kfre_5ans = excluded.kfre_5ans
        """, (
            patient_id.strip(),
            str(visit_date),
            creat_val,
            float(egfr),
            float(acr_mg_g),
            stade_kdigo,
            float(kfre_2ans),
            float(kfre_5ans),
        ))


def enregistrer_prediction_m1_m2(patient_id: str, date_eval: str, module1_ckd: int, module2_cox_risk: float):
    """Enregistre les résultats transmis par le Module 1 (CKD) et le Module 2 (Cox PH) pour un patient."""
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO predictions_m1_m2 (patient_id, date_eval, module1_ckd, module2_cox_risk)
            VALUES (?, ?, ?, ?)
        """, (patient_id.strip(), str(date_eval), int(module1_ckd), float(module2_cox_risk)))


def charger_predictions_m1_m2() -> pd.DataFrame:
    with get_connection() as conn:
        return pd.read_sql_query(
            """
            SELECT pr.pred_id, pr.patient_id, p.nom_code, p.age, p.gender,
                   pr.date_eval, pr.module1_ckd, pr.module2_cox_risk
            FROM predictions_m1_m2 pr
            JOIN patients p ON p.patient_id = pr.patient_id
            ORDER BY pr.date_eval DESC, pr.pred_id DESC
            """,
            conn,
        )


def lister_patients() -> pd.DataFrame:
    with get_connection() as conn:
        return pd.read_sql_query("SELECT * FROM patients ORDER BY patient_id", conn)


def charger_visites_patient(patient_id: str) -> pd.DataFrame:
    with get_connection() as conn:
        return pd.read_sql_query(
            """
            SELECT c.visit_id, c.patient_id, p.nom_code, p.age, p.gender,
                   c.visit_date, c.creatinine, c.egfr, c.acr_mg_g,
                   c.stade_kdigo, c.kfre_2ans, c.kfre_5ans
            FROM consultations_m3 c
            JOIN patients p ON p.patient_id = c.patient_id
            WHERE c.patient_id = ?
            ORDER BY c.visit_date
            """,
            conn,
            params=(patient_id,),
        )


def charger_toutes_visites() -> pd.DataFrame:
    with get_connection() as conn:
        return pd.read_sql_query(
            """
            SELECT c.visit_id, c.patient_id, p.nom_code, p.age, p.gender,
                   c.visit_date, c.creatinine, c.egfr, c.acr_mg_g,
                   c.stade_kdigo, c.kfre_2ans, c.kfre_5ans
            FROM consultations_m3 c
            JOIN patients p ON p.patient_id = c.patient_id
            ORDER BY c.patient_id, c.visit_date
            """,
            conn,
        )
