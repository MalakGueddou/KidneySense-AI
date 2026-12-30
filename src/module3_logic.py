import numpy as np
import pandas as pd


def calculer_egfr_ckdepi_2021(creatinine_mg_dl: float, age: float, gender: int) -> float:
    """
    Calcule l'eGFR (mL/min/1.73 m²) selon l'équation CKD-EPI 2021 (sans facteur ethnique).
    gender : 1 = Homme, 0 = Femme
    creatinine_mg_dl : créatinine sérique en mg/dL (> 0)
    """
    if creatinine_mg_dl is None or float(creatinine_mg_dl) <= 0:
        raise ValueError("La créatinine sérique doit être strictement positive (> 0 mg/dL).")
    if age is None or float(age) <= 0:
        raise ValueError("L'âge doit être strictement positif.")
    if int(gender) not in (0, 1):
        raise ValueError("gender doit valoir 0 (Femme) ou 1 (Homme).")

    creatinine_mg_dl = float(creatinine_mg_dl)
    age = float(age)
    gender = int(gender)

    if gender == 0:  # Femme
        kappa, alpha, facteur_sexe = 0.7, -0.241, 1.012
    else:            # Homme
        kappa, alpha, facteur_sexe = 0.9, -0.302, 1.0

    ratio = creatinine_mg_dl / kappa
    egfr = (
        142.0
        * (min(ratio, 1.0) ** alpha)
        * (max(ratio, 1.0) ** -1.200)
        * (0.9938 ** age)
        * facteur_sexe
    )
    return round(float(egfr), 2)


def classer_stade_kdigo(egfr: float) -> str:
    """
    Détermine le stade KDIGO. Le Module 3 cible exclusivement eGFR < 60.
    """
    if egfr >= 60:
        return "Hors Module 3 (eGFR >= 60)"
    elif egfr >= 45:
        return "G3a"
    elif egfr >= 30:
        return "G3b"
    elif egfr >= 15:
        return "G4"
    else:
        return "G5"


def calculer_kfre(age, male, egfr, acr_mg_g):
    """
    Équation validée Kidney Failure Risk Equation (KFRE) à 4 variables
    (Tangri et al., JAMA 2016 - Calibration non-nord-américaine).
    Retourne (risque_2ans_pct, risque_5ans_pct).
    """
    acr_valide = np.clip(acr_mg_g, a_min=0.1, a_max=None)
    egfr_valide = np.clip(egfr, a_min=1.0, a_max=None)

    L = (
        -0.2201 * ((age / 10.0) - 7.036)
        + 0.2467 * (male - 0.5642)
        - 0.5567 * ((egfr_valide / 5.0) - 7.222)
        + 0.4510 * (np.log(acr_valide) - 5.137)
    )

    risque_2ans = (1.0 - (0.9832 ** np.exp(L))) * 100.0
    risque_5ans = (1.0 - (0.9365 ** np.exp(L))) * 100.0
    return risque_2ans, risque_5ans


def analyser_progression(df_visites_patient: pd.DataFrame) -> dict:
    """
    Analyse l'historique longitudinal d'un patient (minimum 2 visites à des dates différentes).
    Retourne un dictionnaire avec la pente eGFR (mL/min/1.73 m²/an) et le verdict d'alerte.
    """
    if df_visites_patient is None or len(df_visites_patient) == 0:
        return {
            "suffisant": False,
            "message": "Aucune consultation enregistrée pour ce patient.",
            "egfr_actuel": None,
            "stade_actuel": None,
            "df_trie": pd.DataFrame(),
        }

    pat = df_visites_patient.copy()
    pat["visit_date"] = pd.to_datetime(pat["visit_date"])
    pat = pat.sort_values("visit_date").drop_duplicates(subset=["visit_date"], keep="last").reset_index(drop=True)

    egfr_actuel = float(pat["egfr"].iloc[-1])
    stade_actuel = classer_stade_kdigo(egfr_actuel)

    if len(pat) < 2:
        return {
            "suffisant": False,
            "message": "Au moins 2 consultations à des dates distinctes sont nécessaires pour calculer la pente d'évolution.",
            "egfr_actuel": egfr_actuel,
            "stade_actuel": stade_actuel,
            "df_trie": pat,
        }

    t_annees = (pat["visit_date"] - pat["visit_date"].iloc[0]).dt.days / 365.25
    if t_annees.iloc[-1] <= 0:
        return {
            "suffisant": False,
            "message": "Les consultations doivent avoir des dates différentes.",
            "egfr_actuel": egfr_actuel,
            "stade_actuel": stade_actuel,
            "df_trie": pat,
        }

    pente, intercept = np.polyfit(t_annees, pat["egfr"], 1)
    egfr_debut = float(pat["egfr"].iloc[0])
    variation_pct = ((egfr_actuel - egfr_debut) / egfr_debut) * 100.0 if egfr_debut > 0 else 0.0

    # Critères cliniques KDIGO
    if egfr_actuel < 15:
        niveau = "CRITIQUE"
        statut = "ALERTE CRITIQUE : Stade G5 atteint (eGFR < 15)"
        couleur = "#B71C1C"
    elif pente <= -5.0:
        niveau = "ELEVE"
        statut = "RISQUE DÉTECTÉ : Dégradation rapide (pente <= -5 mL/min/an)"
        couleur = "#D32F2F"
    elif pente <= -3.0 or variation_pct <= -25.0:
        niveau = "MODERE"
        statut = "VIGILANCE : Déclin modéré — Surveillance rapprochée"
        couleur = "#F57C00"
    else:
        niveau = "FAIBLE"
        statut = "PAS DE DÉGRADATION RAPIDE : Fonction rénale stable"
        couleur = "#2E7D32"

    return {
        "suffisant": True,
        "pente_annuelle": float(pente),
        "intercept": float(intercept),
        "t_annees": t_annees,
        "egfr_debut": egfr_debut,
        "egfr_actuel": egfr_actuel,
        "stade_actuel": stade_actuel,
        "variation_pct": float(variation_pct),
        "niveau": niveau,
        "statut": statut,
        "couleur": couleur,
        "df_trie": pat,
    }
