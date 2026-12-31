# KidneySense-AI 🩺

**An Interpretable Multi-Model System for Chronic Kidney Disease Analysis, Risk Prediction and Longitudinal Monitoring.**

KidneySense-AI is an academic AI-powered web platform designed to support chronic kidney disease (CKD) screening, progression analysis, ESRD risk estimation, and longitudinal patient monitoring.

The project combines three independent machine learning models in a unified application for patients and doctors.

## 🚀 Main Features

- **CKD Screening:** Binary classification to identify potential CKD cases.
- **Survival Analysis:** Cox Proportional Hazards model for CKD stage 3–5 progression.
- **ESRD Risk Prediction:** KFRE-based estimation and supervised machine learning.
- **Longitudinal Monitoring:** Tracking eGFR, KDIGO stages, and patient follow-up.
- **Web Application:** Separate Patient Portal and Doctor Dashboard.
- **Secure Access:** Role-based authentication and SQLite database.

## 🧠 Machine Learning Models

| Model | Objective | Dataset |
|---|---|---|
| Model 1 | Binary CKD Screening | UCI CKD |
| Model 2 | CKD35 Survival Analysis (Cox PH) | Tawam Hospital |
| Model 3 | Advanced CKD & ESRD Risk Prediction | Leicester / KFRE |

## 🛠️ Technologies

- **Frontend:** React, TypeScript
- **Backend:** Python, FastAPI
- **Database:** SQLite
- **Machine Learning:** Scikit-learn, Lifelines, SHAP

## 👥 Team & Contributions

| Member | Responsibilities |
|---|---|
| **Malak Gueddou** — Team Leader | Model 1 development and Frontend development |
| **Malak Dhaili** | Model 2 development and Backend development |
| **Sofia El Atrassi** | Model 3 development and Technical report writing |

## ⚠️ Disclaimer

KidneySense-AI is an academic research prototype intended for educational and experimental purposes. It is not a validated medical device and must not replace professional medical diagnosis or clinical judgment.
