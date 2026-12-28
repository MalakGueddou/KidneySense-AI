import os
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
import seaborn as sns
import streamlit as st
from model3_prediction import is_model_available, predict_esrd_ml

from module3_logic import (
    calculer_egfr_ckdepi_2021,
    classer_stade_kdigo,
    calculer_kfre,
    analyser_progression,
)
from database import (
    init_db,
    generer_nouvel_id,
    ajouter_ou_maj_patient,
    ajouter_consultation_m3,
    enregistrer_prediction_m1_m2,
    charger_predictions_m1_m2,
    lister_patients,
    charger_toutes_visites,
)

st.set_page_config(
    page_title="KidneySense AI — Module 3 (CKD Avancée)",
    page_icon="🩺",
    layout="wide",
    initial_sidebar_state="expanded",
)

init_db()

# Style léger et lisible (compatible thème clair & sombre)
st.markdown("""
<style>
.hero-box {
    padding: 1.1rem 1.4rem;
    border-radius: 12px;
    border-left: 6px solid #1565C0;
    background: rgba(21, 101, 192, 0.08);
    margin-bottom: 1rem;
}
.step-card {
    padding: 0.85rem 1rem;
    border-radius: 10px;
    border: 1px solid rgba(128, 128, 128, 0.25);
    background: rgba(128, 128, 128, 0.05);
    height: 100%;
}
.interpret-box {
    padding: 1rem 1.2rem;
    border-radius: 10px;
    border: 1px solid rgba(21, 101, 192, 0.30);
    background: rgba(21, 101, 192, 0.06);
    margin-top: 0.6rem;
    margin-bottom: 0.8rem;
}
</style>
""", unsafe_allow_html=True)

if "flash_msg" in st.session_state and st.session_state["flash_msg"]:
    st.toast(st.session_state["flash_msg"])
    st.success(st.session_state.pop("flash_msg"))


@st.cache_data
def charger_cohorte():
    chemins = ["/clean_kfre.csv", "clean_kfre.csv", "/content/clean_kfre.csv"]
    for chemin in chemins:
        if os.path.exists(chemin):
            data = pd.read_csv(chemin)
            data["stade_kdigo"] = data["egfr"].apply(classer_stade_kdigo)
            data["kfre_2ans_pct"], data["kfre_5ans_pct"] = calculer_kfre(
                data["age"], data["gender"], data["egfr"], data["acr_mg_g"]
            )
            return data
    return None


def decrire_stade_kdigo(stade: str):
    infos = {
        "G3a": ("Diminution légère à modérée (45–59)", "🟢"),
        "G3b": ("Diminution modérée à sévère (30–44)", "🟡"),
        "G4":  ("Insuffisance rénale sévère (15–29)", "🟠"),
        "G5":  ("Insuffisance rénale terminale (< 15)", "🔴"),
    }
    return infos.get(stade, ("Hors périmètre Module 3", "⚪"))


def interpreter_kfre_simple(r2: float, r5: float):
    if r5 >= 15.0:
        niv = "Élevé (≥ 15 % à 5 ans)"
        action = "Préparation spécialisée en néphrologie fortement recommandée."
    elif r5 >= 3.0:
        niv = "Modéré (3 % – 15 % à 5 ans)"
        action = "Suivi médical régulier et contrôle des facteurs de risque."
    else:
        niv = "Faible (< 3 % à 5 ans)"
        action = "Risque faible à moyen terme ; poursuivre la surveillance habituelle."
    environ_sur_100 = max(1, round(r5)) if r5 >= 0.5 else "< 1"
    return niv, action, environ_sur_100


def importer_dataframe_longitudinal(df_import: pd.DataFrame, acr_defaut: float = 30.0):
    df_in = df_import.copy()
    colonnes_req = {"patient_id", "visit_date", "age", "gender"}
    manquantes = colonnes_req - set(df_in.columns)
    if manquantes:
        raise ValueError(f"Colonnes manquantes dans le CSV : {sorted(manquantes)}")
    if "egfr" not in df_in.columns and "creatinine" not in df_in.columns:
        raise ValueError("Le CSV doit contenir au moins 'egfr' ou 'creatinine'.")

    nb_importees = 0
    nb_hors_m3 = 0

    for _, row in df_in.iterrows():
        pid = str(row["patient_id"]).strip()
        vdate = str(row["visit_date"])[:10]
        age_v = float(row["age"])

        sexe_raw = str(row["gender"]).strip().upper()
        if sexe_raw in ("0", "F", "FEMME", "FEMALE"):
            gender_v = 0
        elif sexe_raw in ("1", "M", "H", "HOMME", "MALE"):
            gender_v = 1
        else:
            continue

        creat_v = float(row["creatinine"]) if ("creatinine" in df_in.columns and pd.notna(row["creatinine"])) else None
        if "egfr" in df_in.columns and pd.notna(row["egfr"]):
            egfr_v = round(float(row["egfr"]), 2)
        elif creat_v is not None and creat_v > 0:
            egfr_v = calculer_egfr_ckdepi_2021(creat_v, age_v, gender_v)
        else:
            continue

        if egfr_v >= 60:
            nb_hors_m3 += 1
            continue

        acr_v = float(row["acr_mg_g"]) if ("acr_mg_g" in df_in.columns and pd.notna(row["acr_mg_g"])) else float(acr_defaut)
        stade_v = classer_stade_kdigo(egfr_v)
        r2_v, r5_v = calculer_kfre(age_v, gender_v, egfr_v, acr_v)
        nom_v = str(row["nom_code"]) if ("nom_code" in df_in.columns and pd.notna(row["nom_code"])) else ""

        ajouter_ou_maj_patient(pid, nom_v, int(round(age_v)), gender_v)
        ajouter_consultation_m3(
            pid, vdate, creat_v, egfr_v, acr_v, stade_v, round(float(r2_v), 2), round(float(r5_v), 2)
        )
        nb_importees += 1

    return nb_importees, nb_hors_m3


def construire_tableau_alertes(df_visites: pd.DataFrame) -> pd.DataFrame:
    badges = {
        "CRITIQUE": "🔴 CRITIQUE (G5)",
        "ELEVE": "🔴 DÉGRADATION RAPIDE",
        "MODERE": "🟠 VIGILANCE",
        "SUIVI INITIAL": "🔵 1ère VISITE",
        "FAIBLE": "🟢 STABLE",
    }
    lignes = []
    for pid, grp in df_visites.groupby("patient_id"):
        analyse = analyser_progression(grp)
        derniere = grp.sort_values("visit_date").iloc[-1]
        if analyse["suffisant"]:
            pente_txt = f"{analyse['pente_annuelle']:+.2f}"
            code_alerte = analyse["niveau"]
        else:
            pente_txt = "N/A (1 visite)"
            code_alerte = "CRITIQUE" if derniere["egfr"] < 15 else "SUIVI INITIAL"
        lignes.append({
            "Statut": badges.get(code_alerte, code_alerte),
            "Patient ID": pid,
            "Dossier": derniere.get("nom_code") or "-",
            "Visites": len(grp),
            "Dernière date": derniere["visit_date"],
            "eGFR actuel": derniere["egfr"],
            "Stade": derniere["stade_kdigo"],
            "KFRE 2 ans (%)": derniere["kfre_2ans"],
            "KFRE 5 ans (%)": derniere["kfre_5ans"],
            "Pente (/an)": pente_txt,
            "_niveau": code_alerte,
        })
    priorite = {"CRITIQUE": 0, "ELEVE": 1, "MODERE": 2, "SUIVI INITIAL": 3, "FAIBLE": 4}
    res = pd.DataFrame(lignes)
    res["_ord"] = res["_niveau"].map(priorite).fillna(5)
    return res.sort_values(["_ord", "KFRE 5 ans (%)"], ascending=[True, False]).drop(columns=["_ord"])


# ==============================================================================
# CHARGEMENT INITIAL SQLITE & BARRE LATÉRALE GUIDÉE
# ==============================================================================
df_hist = charger_toutes_visites()

with st.sidebar:
    st.header("🩺 KidneySense AI")
    st.caption("**Module 3 — CKD Avancée (eGFR < 60)**")
    st.divider()

    st.subheader("⚡ Actions rapides")
    if st.button("📥 Charger 2 cas démo (P-101 & P-202)", use_container_width=True):
        exemples = [
            ("P-101", "Cas Dégradation Rapide", "2024-01-10", 68, 1, 1.45, 180.0),
            ("P-101", "Cas Dégradation Rapide", "2024-07-15", 68, 1, 1.72, 210.0),
            ("P-101", "Cas Dégradation Rapide", "2025-01-20", 69, 1, 2.10, 250.0),
            ("P-101", "Cas Dégradation Rapide", "2025-07-10", 69, 1, 2.45, 310.0),
            ("P-202", "Cas Stable", "2024-02-05", 72, 0, 1.15, 40.0),
            ("P-202", "Cas Stable", "2024-08-12", 72, 0, 1.17, 42.0),
            ("P-202", "Cas Stable", "2025-02-18", 73, 0, 1.16, 38.0),
            ("P-202", "Cas Stable", "2025-08-22", 73, 0, 1.18, 45.0),
        ]
        for pid, nom, d, age_ex, sex_ex, creat_ex, acr_ex in exemples:
            egfr_ex = calculer_egfr_ckdepi_2021(creat_ex, age_ex, sex_ex)
            stade_ex = classer_stade_kdigo(egfr_ex)
            r2_ex, r5_ex = calculer_kfre(age_ex, sex_ex, egfr_ex, acr_ex)
            ajouter_ou_maj_patient(pid, nom, age_ex, sex_ex)
            ajouter_consultation_m3(
                pid, d, creat_ex, egfr_ex, acr_ex, stade_ex, round(float(r2_ex), 2), round(float(r5_ex), 2)
            )
        st.session_state["flash_msg"] = "Patients exemples P-101 et P-202 chargés dans SQLite !"
        st.rerun()

    with st.expander("📂 Importer un fichier CSV / MIMIC-IV"):
        acr_par_defaut = st.number_input(
            "ACR par défaut (mg/g) si absent :",
            min_value=0.0, max_value=5000.0, value=30.0, step=5.0,
        )
        if os.path.exists("mimic_longitudinal_m3.csv"):
            if st.button("Importer cohorte réelle MIMIC-IV", use_container_width=True):
                df_m = pd.read_csv("mimic_longitudinal_m3.csv")
                n_ok, n_skip = importer_dataframe_longitudinal(df_m, acr_defaut=acr_par_defaut)
                st.session_state["flash_msg"] = f"{n_ok} visites MIMIC-IV importées ({n_skip} avec eGFR ≥ 60 ignorées)."
                st.rerun()

        fichier_csv = st.file_uploader("Ou choisir un CSV :", type=["csv"])
        if fichier_csv is not None and st.button("Valider l'import CSV", use_container_width=True):
            try:
                df_up = pd.read_csv(fichier_csv)
                n_ok, n_skip = importer_dataframe_longitudinal(df_up, acr_defaut=acr_par_defaut)
                st.session_state["flash_msg"] = f"{n_ok} visites importées ({n_skip} avec eGFR ≥ 60 ignorées)."
                st.rerun()
            except Exception as exc:
                st.error(f"Erreur d'import : {exc}")

    st.divider()
    st.subheader("🎨 Repères visuels KDIGO")
    st.markdown("""
    - 🟢 **G3a (45–59)** : Atteinte modérée
    - 🟡 **G3b (30–44)** : Atteinte modérée-sévère
    - 🟠 **G4 (15–29)** : Insuffisance sévère
    - 🔴 **G5 (< 15)** : Stade terminal
    """)
    st.caption("⚠️ Prototype académique d'aide à l'analyse. Ne remplace pas un avis médical.")


# ==============================================================================
# EN-TÊTE PÉDAGOGIQUE POUR TOUS LES UTILISATEURS
# ==============================================================================
st.markdown("""
<div class="hero-box">
  <h2 style="margin:0 0 0.3rem 0;">🩺 KidneySense AI — Suivi & Pronostic de la Maladie Rénale Avancée</h2>
  <p style="margin:0; opacity:0.9;">
    Outil dédié aux patients ayant un <b>eGFR &lt; 60 mL/min/1,73 m²</b>. Il classe automatiquement la gravité, estime le risque d’évolution vers la dialyse et surveille la vitesse de dégradation dans le temps.
  </p>
</div>
""", unsafe_allow_html=True)

s1, s2, s3 = st.columns(3)
with s1:
    st.markdown("""
    <div class="step-card">
      <b>1️⃣ Stadifier (KDIGO)</b><br/>
      <small>Classe le patient automatiquement en stade <b>G3a, G3b, G4 ou G5</b> selon son eGFR.</small>
    </div>
    """, unsafe_allow_html=True)
with s2:
    st.markdown("""
    <div class="step-card">
      <b>2️⃣ Prédire le risque (KFRE)</b><br/>
      <small>Calcule par équation médicale validée le risque de dialyse/greffe à <b>2 ans et 5 ans</b>.</small>
    </div>
    """, unsafe_allow_html=True)
with s3:
    st.markdown("""
    <div class="step-card">
      <b>3️⃣ Détecter les alertes (Suivi)</b><br/>
      <small>Trace la courbe dans le temps et signale toute <b>dégradation rapide</b> (pente ≤ −5/an).</small>
    </div>
    """, unsafe_allow_html=True)

st.write("")

tab1, tab2, tab3, tab4 = st.tabs([
    "🏥 Espace Médecin & Suivi",
    "➕ Nouvelle Consultation",
    "📊 Cohorte Clinique (N = 35 538)",
    "🔗 Passerelle M1/M2 & Méthode",
])

# ==============================================================================
# ONGLET 1 : TABLEAU DE BORD & FICHE PATIENT COMPRÉHENSIBLE PAR TOUS
# ==============================================================================
with tab1:
    if df_hist.empty:
        st.info(
            "👋 **Bienvenue ! Aucun dossier patient enregistré pour l'instant.**\n\n"
            "👉 Pour démarrer en 1 clic, utilisez le bouton **« Charger 2 cas démo (P-101 & P-202) »** dans le menu à gauche, "
            "ou allez dans l'onglet **« ➕ Nouvelle Consultation »**."
        )
    else:
        tableau_alertes = construire_tableau_alertes(df_hist)
        nb_total = len(tableau_alertes)
        nb_crit = int(tableau_alertes["_niveau"].isin(["CRITIQUE", "ELEVE"]).sum())
        nb_vig = int((tableau_alertes["_niveau"] == "MODERE").sum())
        nb_stab = int((tableau_alertes["_niveau"] == "FAIBLE").sum())

        k1, k2, k3, k4 = st.columns(4)
        k1.metric("👥 Patients suivis", nb_total)
        k2.metric("🔴 Alertes critiques / rapides", nb_crit)
        k3.metric("🟠 Vigilance modérée", nb_vig)
        k4.metric("🟢 Fonction stable", nb_stab)

        st.subheader("1. Liste prioritaire des patients (du plus urgent au plus stable)")
        filtre = st.radio(
            "Filtrer l'affichage :",
            ["Tous les patients", "🔴 Urgents uniquement", "🟠 Vigilance", "🟢 Stables"],
            horizontal=True,
        )
        df_aff = tableau_alertes.copy()
        if filtre.startswith("🔴"):
            df_aff = df_aff[df_aff["_niveau"].isin(["CRITIQUE", "ELEVE"])]
        elif filtre.startswith("🟠"):
            df_aff = df_aff[df_aff["_niveau"] == "MODERE"]
        elif filtre.startswith("🟢"):
            df_aff = df_aff[df_aff["_niveau"] == "FAIBLE"]

        st.dataframe(df_aff.drop(columns=["_niveau"]), use_container_width=True, hide_index=True)

        st.divider()
        st.subheader("2. Analyse détaillée d'un patient")

        patients_dispo = tableau_alertes["Patient ID"].tolist()
        col_sel, col_badge = st.columns([1.2, 2])
        with col_sel:
            patient_selectionne = st.selectbox("Choisir un patient à explorer :", patients_dispo)

        df_pat = df_hist[df_hist["patient_id"] == patient_selectionne].copy()
        analyse = analyser_progression(df_pat)
        derniere = df_pat.sort_values("visit_date").iloc[-1]
        desc_stade, icone_stade = decrire_stade_kdigo(derniere["stade_kdigo"])
        niv_kfre, action_kfre, env_100 = interpreter_kfre_simple(derniere["kfre_2ans"], derniere["kfre_5ans"])

        with col_badge:
            if analyse["suffisant"]:
                if analyse["niveau"] in ["CRITIQUE", "ELEVE"]:
                    st.error(f"### 🚨 {analyse['statut']}\nPente mesurée : **{analyse['pente_annuelle']:+.2f} mL/min/1,73 m²/an**")
                elif analyse["niveau"] == "MODERE":
                    st.warning(f"### ⚠️ {analyse['statut']}\nPente mesurée : **{analyse['pente_annuelle']:+.2f} mL/min/1,73 m²/an**")
                else:
                    st.success(f"### ✅ {analyse['statut']}\nPente mesurée : **{analyse['pente_annuelle']:+.2f} mL/min/1,73 m²/an**")
            else:
                st.info(f"### ℹ️ Suivi initial (1 visite)\n{analyse['message']}")

        m1, m2, m3, m4 = st.columns(4)
        m1.metric("eGFR actuel", f"{derniere['egfr']} mL/min")
        m2.metric("Stade KDIGO", f"{icone_stade} {derniere['stade_kdigo']}")
        m3.metric("Risque dialyse (2 ans)", f"{derniere['kfre_2ans']} %")
        m4.metric("Risque dialyse (5 ans)", f"{derniere['kfre_5ans']} %")

        # Traduction simple et claire pour tous
        st.markdown(f"""
        <div class="interpret-box">
          <b>💡 Explication simple des résultats pour {patient_selectionne} :</b>
          <ul style="margin:0.4rem 0 0 1.2rem;">
            <li><b>État actuel des reins :</b> Stade <b>{derniere['stade_kdigo']}</b> — {desc_stade}.</li>
            <li><b>Pronostic KFRE :</b> Risque <b>{niv_kfre}</b>. Concrètement, sur 100 patients ayant ces mêmes valeurs, environ <b>{env_100}</b> risquent d'évoluer vers une dialyse ou greffe d'ici 5 ans. <i>{action_kfre}</i></li>
          </ul>
        </div>
        """, unsafe_allow_html=True)

        # Deux graphiques côte à côte : Évolution eGFR + Jauge KFRE
        col_g1, col_g2 = st.columns([1.45, 1])

        with col_g1:
            if analyse["suffisant"]:
                pat_trie = analyse["df_trie"]
                fig, ax = plt.subplots(figsize=(7.5, 4.3))
                ax.axhspan(45, 65, color="#C8E6C9", alpha=0.35, label="G3a (45–59)")
                ax.axhspan(30, 45, color="#FFF9C4", alpha=0.45, label="G3b (30–44)")
                ax.axhspan(15, 30, color="#FFE0B2", alpha=0.45, label="G4 (15–29)")
                ax.axhspan(0, 15, color="#FFCDD2", alpha=0.45, label="G5 (< 15)")

                ax.plot(pat_trie["visit_date"], pat_trie["egfr"], marker="o", markersize=7, linewidth=2.3, color="#1565C0", label="eGFR mesuré")
                egfr_tendance = analyse["pente_annuelle"] * analyse["t_annees"] + analyse["intercept"]
                ax.plot(pat_trie["visit_date"], egfr_tendance, linestyle="--", linewidth=2, color=analyse["couleur"], label=f"Pente : {analyse['pente_annuelle']:+.2f}/an")

                if len(pat_trie) <= 10:
                    indices_annot = list(range(len(pat_trie)))
                else:
                    indices_annot = sorted({0, int(pat_trie["egfr"].idxmin()), int(pat_trie["egfr"].idxmax()), len(pat_trie) - 1})

                for idx in indices_annot:
                    r = pat_trie.iloc[idx]
                    label_pt = f"{r['egfr']:.1f}" if pd.isna(r["creatinine"]) else f"{r['egfr']:.1f}\n(Cr:{r['creatinine']:.2f})"
                    ax.annotate(label_pt, (r["visit_date"], r["egfr"]), textcoords="offset points", xytext=(0, 8), ha="center", fontsize=8.5, fontweight="bold")

                ax.set_ylim(0, max(65, pat_trie["egfr"].max() + 8))
                ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))
                ax.set_title(f"Évolution de la fonction rénale (eGFR) — {patient_selectionne}", fontweight="bold")
                ax.set_xlabel("Date de consultation")
                ax.set_ylabel("eGFR (mL/min/1,73 m²)")
                ax.legend(loc="lower left", fontsize=8, ncol=2)
                ax.grid(axis="x", linestyle=":", alpha=0.5)
                plt.tight_layout()
                st.pyplot(fig)
                plt.close(fig)
            else:
                st.info("Ajoutez au moins une 2ème consultation à une date différente pour tracer la courbe d'évolution.")

        with col_g2:
            fig_k, ax_k = plt.subplots(figsize=(5.2, 4.3))
            horizons = ["Risque à 2 ans", "Risque à 5 ans"]
            valeurs = [float(derniere["kfre_2ans"]), float(derniere["kfre_5ans"])]
            couleurs_bar = [
                "#D32F2F" if v >= 15 else ("#F57C00" if v >= 3 else "#2E7D32")
                for v in valeurs
            ]
            ymax = max(25.0, max(valeurs) * 1.28)
            ax_k.axhspan(0, 3, color="#C8E6C9", alpha=0.35, label="Zone Faible (< 3 %)")
            ax_k.axhspan(3, 15, color="#FFF9C4", alpha=0.45, label="Zone Modérée (3–15 %)")
            ax_k.axhspan(15, ymax, color="#FFCDD2", alpha=0.35, label="Zone Élevée (≥ 15 %)")

            bars = ax_k.bar(horizons, valeurs, color=couleurs_bar, width=0.48, edgecolor="black", linewidth=0.6)
            for bar, val in zip(bars, valeurs):
                ax_k.text(bar.get_x() + bar.get_width() / 2, val + ymax * 0.02, f"{val:.2f} %", ha="center", va="bottom", fontsize=11, fontweight="bold")

            ax_k.set_ylim(0, ymax)
            ax_k.set_ylabel("Probabilité (%)")
            ax_k.set_title(f"Risque KFRE — {patient_selectionne}", fontweight="bold")
            ax_k.legend(loc="upper left", fontsize=8)
            plt.tight_layout()
            st.pyplot(fig_k)
            plt.close(fig_k)

        with st.expander("📋 Voir toutes les visites enregistrées de ce patient"):
            st.dataframe(df_pat.sort_values("visit_date", ascending=False), use_container_width=True, hide_index=True)

# ==============================================================================
# ONGLET 2 : SAISIE GUIDÉE D'UNE CONSULTATION
# ==============================================================================
with tab2:
    st.subheader("Enregistrer une nouvelle consultation médicale")
    st.caption("Pour ajouter un nouveau patient, gardez l'identifiant proposé. Pour suivre un patient existant, saisissez son identifiant (ex. P-101).")

    col_left, col_right = st.columns([1.2, 1])
    with col_left:
        mode_saisie = st.radio(
            "Comment souhaitez-vous indiquer la fonction rénale ?",
            ["Calculer automatiquement l'eGFR depuis la Créatinine (CKD-EPI 2021)", "Saisir directement la valeur d'eGFR"],
            horizontal=True,
        )

        id_par_defaut = generer_nouvel_id()
        with st.form("form_consultation"):
            c_id, c_nom = st.columns(2)
            patient_id = c_id.text_input("Identifiant Patient *", value=id_par_defaut)
            nom_code = c_nom.text_input("Code dossier / Nom anonymisé", value="")

            c_date, c_age, c_sex = st.columns(3)
            visit_date = c_date.date_input("Date de visite *")
            age = c_age.number_input("Âge (ans) *", min_value=18, max_value=110, value=68)
            sexe_label = c_sex.selectbox("Sexe *", ["Femme", "Homme"])
            gender = 0 if sexe_label == "Femme" else 1

            c_rein, c_acr = st.columns(2)
            if mode_saisie.startswith("Calculer"):
                creatinine = c_rein.number_input("Créatinine sérique (mg/dL) *", min_value=0.3, max_value=20.0, value=1.80, step=0.05)
                egfr_manuel = None
            else:
                egfr_manuel = c_rein.number_input("eGFR (mL/min/1,73 m²) *", min_value=1.0, max_value=150.0, value=42.0, step=1.0)
                creatinine = None

            acr_mg_g = c_acr.number_input("Ratio Albumine/Créatinine — ACR (mg/g) *", min_value=0.0, max_value=10000.0, value=120.0, step=5.0)
            submitted = st.form_submit_button("✅ Calculer et enregistrer dans SQLite", use_container_width=True)

        if submitted:
            pid_propre = patient_id.strip()
            if not pid_propre:
                st.error("Veuillez renseigner un identifiant patient.")
            else:
                egfr_val = (
                    calculer_egfr_ckdepi_2021(creatinine, age, gender)
                    if egfr_manuel is None
                    else float(egfr_manuel)
                )

                if egfr_val >= 60:
                    st.warning(
                        f"eGFR = {egfr_val} mL/min/1,73 m² (≥ 60). "
                        "Ce patient ne relève pas du Module 3 (CKD avancée), mais des Modules 1 ou 2."
                    )
                else:
                    stade = classer_stade_kdigo(egfr_val)
                    r2, r5 = calculer_kfre(age, gender, egfr_val, acr_mg_g)
                    ajouter_ou_maj_patient(pid_propre, nom_code, age, gender)
                    ajouter_consultation_m3(
                        pid_propre,
                        str(visit_date),
                        creatinine,
                        round(egfr_val, 2),
                        acr_mg_g,
                        stade,
                        round(float(r2), 2),
                        round(float(r5), 2),
                    )
                    st.session_state["flash_msg"] = (
                        f"Consultation enregistrée pour {pid_propre} : eGFR = {egfr_val}, "
                        f"Stade {stade}, KFRE 2 ans = {round(float(r2), 2)} %, KFRE 5 ans = {round(float(r5), 2)} %."
                    )
                    st.rerun()

    with col_right:
        st.info("""
        **À quoi servent ces 4 variables ?**
        - **Âge & Sexe :** utilisés dans les équations validées **CKD-EPI 2021** et **KFRE**.
        - **Créatinine (ou eGFR) :** mesure la capacité de filtration des reins et détermine le stade **KDIGO**.
        - **ACR urinaire (mg/g) :** mesure la fuite d’albumine dans les urines, indispensable pour prédire le risque d’insuffisance rénale terminale (**KFRE**).
        """)

# ==============================================================================
# ONGLET 3 : ANALYSE DE LA COHORTE CLINIQUE (clean_kfre.csv)
# ==============================================================================
with tab3:
    st.subheader("Validation sur la cohorte clinique réelle (Major et al. — eGFR < 60)")
    cohorte = charger_cohorte()

    if cohorte is None:
        st.warning("Fichier clean_kfre.csv introuvable. Placez-le dans /content/clean_kfre.csv.")
    else:
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Patients (eGFR < 60)", f"{len(cohorte):,}")
        c2.metric("eGFR médian", f"{cohorte['egfr'].median():.1f} mL/min")
        c3.metric("Cas ESRD observés", f"{int(cohorte['esrd'].sum()):,} ({cohorte['esrd'].mean()*100:.2f} %)")
        if "death" in cohorte.columns:
            c4.metric("Décès (risque compétitif)", f"{int(cohorte['death'].sum()):,} ({cohorte['death'].mean()*100:.2f} %)")

        col_g1, col_g2 = st.columns(2)
        ordre = ["G3a", "G3b", "G4", "G5"]

        with col_g1:
            fig1, ax1 = plt.subplots(figsize=(6, 4))
            eff = cohorte["stade_kdigo"].value_counts().reindex(ordre, fill_value=0)
            sns.barplot(
                x=eff.index,
                y=eff.values,
                hue=eff.index,
                palette=["#4CAF50", "#FFC107", "#FF9800", "#F44336"],
                legend=False,
                ax=ax1,
            )
            ax1.set_title("Répartition des stades KDIGO")
            ax1.set_ylabel("Nombre de patients")
            st.pyplot(fig1)
            plt.close(fig1)

        with col_g2:
            fig2, ax2 = plt.subplots(figsize=(6, 4))
            res_stade = cohorte.groupby("stade_kdigo")[["kfre_2ans_pct", "kfre_5ans_pct"]].mean().reindex(ordre)
            res_stade.columns = ["KFRE 2 ans (%)", "KFRE 5 ans (%)"]
            res_stade.plot(kind="bar", color=["#2196F3", "#D32F2F"], ax=ax2)
            ax2.set_title("Risque KFRE moyen par stade KDIGO")
            ax2.set_ylabel("Risque moyen (%)")
            ax2.tick_params(axis="x", rotation=0)
            st.pyplot(fig2)
            plt.close(fig2)

# ==============================================================================
# ONGLET 4 : PASSERELLE MODULES 1 & 2 + MÉTHODOLOGIE
# ==============================================================================
with tab4:
    st.subheader("Passerelle KidneySense AI (Modules 1 & 2 → Module 3)")
    st.markdown(
        "La base SQLite `kidneysense.db` est structurée pour relier les **Modules 1 et 2** (patients avec `eGFR ≥ 60`) "
        "au **Module 3** (`eGFR < 60`), tout en gardant des algorithmes totalement indépendants."
    )

    df_patients = lister_patients()
    if df_patients.empty:
        st.info("Enregistrez d'abord au moins un patient pour associer une prédiction amont M1/M2.")
    else:
        col_m12_form, col_m12_tab = st.columns([1, 1.5])
        with col_m12_form:
            with st.form("form_m1_m2"):
                pid_m12 = st.selectbox("Patient ID existant :", df_patients["patient_id"].tolist())
                date_m12 = st.date_input("Date d'évaluation amont")
                m1_ckd = st.selectbox("Sortie Module 1 (Classification CKD) :", [1, 0], format_func=lambda x: "1 — CKD détectée" if x == 1 else "0 — Non-CKD")
                m2_cox = st.slider("Risque Module 2 (Cox PH avant passage < 60) :", 0.0, 1.0, 0.35, 0.01)
                save_m12 = st.form_submit_button("Enregistrer la trace M1/M2")

            if save_m12:
                enregistrer_prediction_m1_m2(pid_m12, str(date_m12), m1_ckd, m2_cox)
                st.session_state["flash_msg"] = f"Prédiction Modules 1/2 associée à {pid_m12} dans SQLite."
                st.rerun()

        with col_m12_tab:
            st.markdown("**Traces enregistrées (`predictions_m1_m2`) :**")
            df_preds = charger_predictions_m1_m2()
            if df_preds.empty:
                st.info("Aucune prédiction amont enregistrée pour le moment.")
            else:
                st.dataframe(df_preds, use_container_width=True, hide_index=True)

    st.divider()
    st.subheader("Méthodologie & Limites scientifiques")
    st.markdown("""
    - **Équations validées :** **CKD-EPI 2021** (eGFR sans facteur ethnique), seuils **KDIGO** (G3a à G5), équation **KFRE à 4 variables** (Tangri *et al.*, *JAMA* 2016, calibration non-nord-américaine), critère KDIGO de progression rapide (`pente ≤ −5 mL/min/1,73 m²/an`).
    - **Validation sur données réelles :** cohorte `clean_kfre.csv` (**N = 35 538**) pour KDIGO & KFRE ; séries temporelles **MIMIC-IV Demo v2.2** (PhysioNet) pour le suivi longitudinal. *(Dans MIMIC-IV, les années calendrier affichées sont décalées pour l'anonymisation mais les durées en jours sont exactes.)*
    - **Limites :** valeurs `acr_mg_g == 0` (2 239 patients) bornées à `0.1 mg/g` pour le logarithme KFRE ; outil académique d'aide à l'analyse ne remplaçant pas un avis médical certifié.
    """)
