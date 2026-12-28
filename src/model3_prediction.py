import os
import joblib
import pandas as pd

MODEL_PATH = "kidneysense_model3.joblib"
_CACHE = None

def is_model_available(path: str = MODEL_PATH) -> bool:
    return os.path.exists(path)

def load_model3_artifact(path: str = MODEL_PATH):
    global _CACHE
    if _CACHE is None:
        if not os.path.exists(path):
            raise FileNotFoundError(
                f"Modèle introuvable : {path}. Exécutez d'abord train_model3.py."
            )
        _CACHE = joblib.load(path)
    return _CACHE

def predict_esrd_ml(
    age: float,
    gender: int,
    egfr: float,
    acr_mg_g: float,
    dm: int = 0,
    hf: int = 0,
    cvd: int = 0,
    htn: int = 0,
    path: str = MODEL_PATH,
) -> dict:
    artifact = load_model3_artifact(path)
    features = artifact["features"]
    row = pd.DataFrame([{
        "age": float(age),
        "gender": int(gender),
        "egfr": float(egfr),
        "acr_mg_g": max(float(acr_mg_g), 0.0),
        "dm": int(dm),
        "hf": int(hf),
        "cvd": int(cvd),
        "htn": int(htn),
    }])[features]

    proba = float(artifact["pipeline"].predict_proba(row)[0, 1])
    pred_class = int(artifact["pipeline"].predict(row)[0])

    if proba >= 0.70:
        niveau = "Élevé"
    elif proba >= 0.35:
        niveau = "Modéré"
    else:
        niveau = "Faible"

    return {
        "model_name": artifact["model_name"],
        "esrd_score_pct": round(proba * 100.0, 2),
        "prediction_classe": pred_class,
        "niveau": niveau,
        "metrics": artifact["metrics"],
        "comparison": artifact["comparison"],
        "scientific_note": artifact["scientific_note"],
    }
