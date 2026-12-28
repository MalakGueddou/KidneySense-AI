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
 * Exact 24-feature UCI CKD payload sent to Python (FastAPI / Flask) backend models.
 */
export function toUci24Payload(inputs: LabInputs) {
  return {
    age: inputs.age,
    bp: inputs.bloodPressure,
    sg: inputs.sg,
    al: inputs.al,
    su: inputs.su,
    rbc: inputs.rbc,
    pc: inputs.pc,
    pcc: inputs.pcc,
    ba: inputs.ba,
    bgr: inputs.bloodGlucose,
    bu: inputs.urea,
    sc: inputs.creatinine,
    sod: inputs.sod,
    pot: inputs.pot,
    hemo: inputs.hemo,
    pcv: inputs.pcv,
    wc: inputs.wc,
    rc: inputs.rc,
    htn: inputs.htn,
    dm: inputs.dm,
    cad: inputs.cad,
    appet: inputs.appet,
    pe: inputs.pe,
    ane: inputs.ane,
  };
}

/**
 * Patient Portal endpoint: runs ONE primary model (Gradient Boosting locally)
 * using the 24 features entered by the patient to give a clear CKD / No CKD result.
 * Expected backend route: POST `${API_BASE_URL}/api/predict/patient`
 * Request body: { ...inputs, features24: toUci24Payload(inputs) }
 */
export async function analyzePatientPanel(inputs: LabInputs): Promise<PredictionResult> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/api/predict/patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...inputs, features24: toUci24Payload(inputs) }),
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
 * Doctor Portal endpoint: runs ALL THREE models side-by-side on the exact 24 features
 * submitted by the patient.
 * Expected backend route: POST `${API_BASE_URL}/api/predict/doctor`
 * Request body: { ...inputs, features24: toUci24Payload(inputs) }
 * Response body: Array<{ slot: 'Model 1' | 'Model 2' | 'Model 3'; id: AIModelId; prediction: PredictionResult }>
 */
export async function analyzeDoctorModels(inputs: LabInputs): Promise<DoctorModelSummary[]> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/api/predict/doctor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...inputs, features24: toUci24Payload(inputs) }),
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
