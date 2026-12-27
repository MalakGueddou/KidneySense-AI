import type { AIModelId, LabInputs, PredictionResult } from '../types';
import { runKidneyPrediction } from '../utils/kidneyEngine';

/**
 * Optional backend API base URL (e.g. "https://your-api.onrender.com").
 * Set VITE_API_BASE_URL in your environment file to connect your own Python
 * (FastAPI / Flask) models without changing any UI component code.
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '');

export interface DoctorModelSummary {
  slot: 'Model 1' | 'Model 2' | 'Model 3';
  id: AIModelId;
  prediction: PredictionResult;
}

/**
 * Patient Portal endpoint: runs a single primary model for clear, simple patient guidance.
 * Expected backend route: POST `${API_BASE_URL}/api/predict/patient`
 * Request body: LabInputs JSON
 * Response body: PredictionResult JSON (or merge into local explainability helper)
 */
export async function analyzePatientPanel(inputs: LabInputs): Promise<PredictionResult> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/api/predict/patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs),
    });
    if (!res.ok) {
      throw new Error(`Patient prediction request failed (${res.status})`);
    }
    return (await res.json()) as PredictionResult;
  }

  return runKidneyPrediction(inputs, 'Gradient Boosting', new Date());
}

/**
 * Backwards-compatible alias used by App.tsx for patient analysis.
 */
export const analyzeLabPanel = analyzePatientPanel;

/**
 * Doctor Portal endpoint: evaluates all three models side-by-side for a given lab panel.
 * Expected backend route: POST `${API_BASE_URL}/api/predict/doctor`
 * Request body: LabInputs JSON
 * Response body: Array<{ slot: 'Model 1' | 'Model 2' | 'Model 3'; id: AIModelId; prediction: PredictionResult }>
 */
export async function analyzeDoctorModels(inputs: LabInputs): Promise<DoctorModelSummary[]> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/api/predict/doctor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs),
    });
    if (!res.ok) {
      throw new Error(`Doctor multi-model request failed (${res.status})`);
    }
    return (await res.json()) as DoctorModelSummary[];
  }

  const now = new Date();
  return [
    { slot: 'Model 1', id: 'Logistic Regression', prediction: runKidneyPrediction(inputs, 'Logistic Regression', now) },
    { slot: 'Model 2', id: 'Random Forest', prediction: runKidneyPrediction(inputs, 'Random Forest', now) },
    { slot: 'Model 3', id: 'Gradient Boosting', prediction: runKidneyPrediction(inputs, 'Gradient Boosting', now) },
  ];
}
