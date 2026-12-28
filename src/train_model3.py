import os
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

# 1. تحميل البيانات والتأكد من جودتها
DATA_PATH = "/clean_kfre.csv" if os.path.exists("/clean_kfre.csv") else "clean_kfre.csv"
MODEL_OUT = "kidneysense_model3.joblib"

df = pd.read_csv(DATA_PATH)
print(f"Dataset chargé : {df.shape[0]} patients x {df.shape[1]} colonnes")
print("Valeurs manquantes totales :", int(df.isna().sum().sum()))
print("Doublons :", int(df.duplicated().sum()))

# 2. اختيار Features و Target (بدون تسريب بيانات: بدون id / time_* / death / esrd)
FEATURES = ["age", "gender", "egfr", "acr_mg_g", "dm", "hf", "cvd", "htn"]
TARGET = "esrd"

X = df[FEATURES].copy()
y = df[TARGET].astype(int)

print(f"\nRépartition Target ({TARGET}) : 0 = {(y == 0).sum()} | 1 = {(y == 1).sum()} ({y.mean()*100:.2f} %)")
print(f"Note suivi : time_years min={df['time_years'].min():.2f}, max={df['time_years'].max():.2f} | décès (death=1)={int(df['death'].sum())} ({df['death'].mean()*100:.2f} %)")

# 3. تقسيم Training / Testing (80% / 20% مع Stratification)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

# 4. تعريف الموديل Baseline (Logistic Regression) وموديل Random Forest
pipelines = {
    "Baseline (LogisticRegression)": Pipeline([
        ("scaler", StandardScaler()),
        ("clf", LogisticRegression(class_weight="balanced", max_iter=1000, random_state=42)),
    ]),
    "Random Forest": Pipeline([
        ("clf", RandomForestClassifier(
            n_estimators=200,
            max_depth=12,
            min_samples_leaf=5,
            class_weight="balanced",
            random_state=42,
            n_jobs=-1,
        )),
    ]),
}

def evaluer_modele(nom, pipe):
    pipe.fit(X_train, y_train)
    y_pred = pipe.predict(X_test)
    y_proba = pipe.predict_proba(X_test)[:, 1]
    metrics = {
        "accuracy": float(accuracy_score(y_test, y_pred)),
        "precision": float(precision_score(y_test, y_pred, zero_division=0)),
        "recall": float(recall_score(y_test, y_pred, zero_division=0)),
        "f1": float(f1_score(y_test, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_test, y_proba)),
    }
    print(f"\n=== {nom} ===")
    for k, v in metrics.items():
        print(f"  {k.upper():10s}: {v:.4f}")
    return metrics

# 5. التدريب والمقارنة
all_metrics = {}
for nom, pipe in pipelines.items():
    all_metrics[nom] = evaluer_modele(nom, pipe)

# اختيار الأفضل حسب ROC-AUC
best_name = max(all_metrics, key=lambda n: all_metrics[n]["roc_auc"])
best_pipeline = pipelines[best_name]
best_metrics = all_metrics[best_name]

print(f"\n>>> Modèle retenu : {best_name} (ROC-AUC = {best_metrics['roc_auc']:.4f})")

# 6. حفظ الـ Pipeline وكل معلومات التقييم داخل joblib
artifact = {
    "model_name": best_name,
    "pipeline": best_pipeline,
    "features": FEATURES,
    "target": TARGET,
    "metrics": best_metrics,
    "comparison": all_metrics,
    "train_size": int(len(X_train)),
    "test_size": int(len(X_test)),
    "scientific_note": (
        "Classification binaire sur l'événement ESRD observé (dataset clean_kfre.csv). "
        "Ne remplace pas une analyse de survie avec censure (time_years) ni le risque "
        "concurrent de décès (death = 26.58 %). Les probabilités issues d'un modèle "
        "class_weight='balanced' sont indicatives pour le dépistage du risque."
    ),
}

joblib.dump(artifact, MODEL_OUT)
print(f"\n✅ Modèle sauvegardé dans : {MODEL_OUT}")
