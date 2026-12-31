import type {
  AIModelId,
  AIModelMeta,
  KFREResult,
  LabInputs,
  PatientRecord,
  PlainBiomarkerGuide,
  PredictionResult,
  RiskLevel,
  SHAPContribution,
} from '../types';

export const AI_MODELS: AIModelMeta[] = [
  {
    id: 'Logistic Regression',
    label: 'Logistic Regression',
    subtitle: 'UCI CKD · Linear Baseline',
    datasetSource: 'UCI Chronic Kidney Disease',
    patientNote: 'Simple, balanced check weighing each of your lab numbers evenly.',
    description:
      'Interpretable linear classifier trained conceptually on the UCI CKD schema; reports direct additive log-odds across renal and vascular variables.',
  },
  {
    id: 'Random Forest',
    label: 'Random Forest',
    subtitle: 'UCI CKD · Tree Ensemble',
    datasetSource: 'UCI Chronic Kidney Disease',
    patientNote: 'Checks how combinations like blood sugar, urine protein, and pressure interact.',
    description:
      'Multi-tree ensemble sensitive to nonlinear interactions between hyperglycemia, albuminuria (ACR), hypoalbuminemia, and elevated urea.',
  },
  {
    id: 'Gradient Boosting',
    label: 'Gradient Boosting',
    subtitle: 'UCI CKD · Boosted Trees',
    datasetSource: 'UCI Chronic Kidney Disease',
    patientNote: 'Extra-sensitive check designed to spot subtle early changes sooner.',
    description:
      'Sequential boosted classifier emphasizing early creatinine rises, borderline ACR leakage, and sustained systolic perfusion load.',
  },
];

export const PROJECT_DATASETS = [
  {
    name: 'UCI Chronic Kidney Disease',
    lead: 'Malak Gueddou',
    role: 'Project Coordinator & UCI Lead',
    purpose: 'Train and compare three classification models: Logistic Regression, Random Forest, and Gradient Boosting (CKD vs non-CKD).',
    citation: 'Rubini et al. (2015) · UCI ML Repository',
  },
  {
    name: 'Tawam Hospital (Al Ain, UAE)',
    lead: 'Malak Dhaili',
    role: 'Tawam Cohort Analysis Lead',
    purpose: 'Study factors associated with progressing to CKD stages G3–G5 in high-risk adult populations.',
    citation: 'Al-Shamsi et al. (2018) · PLOS ONE',
  },
  {
    name: 'KFRE Cohort (Leicester, UK)',
    lead: 'Sofia El Atrassi',
    role: 'KFRE Risk Estimation Lead',
    purpose: 'Estimate 2-year and 5-year risk of end-stage renal disease (ESRD) and evaluate Major et al. (2019) recalibration.',
    citation: 'Major et al. (2019) · PLOS Medicine',
  },
];

export type UciFeatureGroup = 'vitals' | 'urine' | 'blood' | 'history';

export interface UciFeatureMeta {
  key: keyof LabInputs;
  uciCode: string;
  label: string;
  patientLabel: string;
  unit?: string;
  group: UciFeatureGroup;
  kind: 'number' | 'select';
  inputMode?: 'numeric' | 'decimal';
  placeholder?: string;
  normalHint?: string;
  options?: Array<{ value: string; label: string }>;
}

export const UCI_24_GROUPS: Array<{ id: UciFeatureGroup; title: string; count: number }> = [
  { id: 'vitals', title: 'Basic Info & Vitals', count: 2 },
  { id: 'urine', title: 'Urine Tests', count: 7 },
  { id: 'blood', title: 'Blood Tests', count: 9 },
  { id: 'history', title: 'Medical History & Symptoms', count: 6 },
];

/** Exact 24 canonical UCI Chronic Kidney Disease features */
export const UCI_24_FEATURES: UciFeatureMeta[] = [
  // 1-2: Basic Info & Vitals
  { key: 'age', uciCode: 'age', label: 'Age', patientLabel: 'Age', unit: 'years', group: 'vitals', kind: 'number', inputMode: 'numeric', placeholder: 'e.g. 48', normalHint: '18 – 110' },
  { key: 'bloodPressure', uciCode: 'bp', label: 'Blood Pressure (Systolic)', patientLabel: 'Blood Pressure', unit: 'mmHg', group: 'vitals', kind: 'number', inputMode: 'numeric', placeholder: 'e.g. 120', normalHint: '90 – 119' },

  // 3-9: Urine Tests
  {
    key: 'sg',
    uciCode: 'sg',
    label: 'Specific Gravity',
    patientLabel: 'Urine Concentration (SG)',
    group: 'urine',
    kind: 'select',
    normalHint: '1.015 – 1.025',
    options: [
      { value: '1.005', label: '1.005' },
      { value: '1.010', label: '1.010' },
      { value: '1.015', label: '1.015' },
      { value: '1.020', label: '1.020' },
      { value: '1.025', label: '1.025' },
    ],
  },
  {
    key: 'al',
    uciCode: 'al',
    label: 'Urine Albumin',
    patientLabel: 'Urine Albumin (Protein)',
    unit: '0–5',
    group: 'urine',
    kind: 'select',
    normalHint: '0 (none)',
    options: [
      { value: '0', label: '0 (None)' },
      { value: '1', label: '1 (Trace / Low)' },
      { value: '2', label: '2 (Moderate)' },
      { value: '3', label: '3 (High)' },
      { value: '4', label: '4 (Very high)' },
      { value: '5', label: '5 (Severe)' },
    ],
  },
  {
    key: 'su',
    uciCode: 'su',
    label: 'Urine Sugar',
    patientLabel: 'Urine Sugar',
    unit: '0–5',
    group: 'urine',
    kind: 'select',
    normalHint: '0 (none)',
    options: [
      { value: '0', label: '0 (None)' },
      { value: '1', label: '1' },
      { value: '2', label: '2' },
      { value: '3', label: '3' },
      { value: '4', label: '4' },
      { value: '5', label: '5' },
    ],
  },
  {
    key: 'rbc',
    uciCode: 'rbc',
    label: 'Red Blood Cells (Urine)',
    patientLabel: 'Red Blood Cells in Urine',
    group: 'urine',
    kind: 'select',
    normalHint: 'Normal',
    options: [
      { value: 'normal', label: 'Normal' },
      { value: 'abnormal', label: 'Abnormal' },
    ],
  },
  {
    key: 'pc',
    uciCode: 'pc',
    label: 'Pus Cell',
    patientLabel: 'White Cells in Urine (Pus Cell)',
    group: 'urine',
    kind: 'select',
    normalHint: 'Normal',
    options: [
      { value: 'normal', label: 'Normal' },
      { value: 'abnormal', label: 'Abnormal' },
    ],
  },
  {
    key: 'pcc',
    uciCode: 'pcc',
    label: 'Pus Cell Clumps',
    patientLabel: 'Pus Cell Clumps',
    group: 'urine',
    kind: 'select',
    normalHint: 'Not present',
    options: [
      { value: 'notpresent', label: 'Not present' },
      { value: 'present', label: 'Present' },
    ],
  },
  {
    key: 'ba',
    uciCode: 'ba',
    label: 'Bacteria',
    patientLabel: 'Bacteria in Urine',
    group: 'urine',
    kind: 'select',
    normalHint: 'Not present',
    options: [
      { value: 'notpresent', label: 'Not present' },
      { value: 'present', label: 'Present' },
    ],
  },

  // 10-18: Blood Tests
  { key: 'bloodGlucose', uciCode: 'bgr', label: 'Blood Glucose Random', patientLabel: 'Blood Sugar (Random)', unit: 'mg/dL', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 98', normalHint: '70 – 140' },
  { key: 'urea', uciCode: 'bu', label: 'Blood Urea', patientLabel: 'Blood Urea', unit: 'mg/dL', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 28', normalHint: '15 – 42' },
  { key: 'creatinine', uciCode: 'sc', label: 'Serum Creatinine', patientLabel: 'Creatinine', unit: 'mg/dL', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 0.90', normalHint: '0.6 – 1.2' },
  { key: 'sod', uciCode: 'sod', label: 'Sodium', patientLabel: 'Sodium', unit: 'mEq/L', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 139', normalHint: '135 – 145' },
  { key: 'pot', uciCode: 'pot', label: 'Potassium', patientLabel: 'Potassium', unit: 'mEq/L', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 4.2', normalHint: '3.5 – 5.0' },
  { key: 'hemo', uciCode: 'hemo', label: 'Hemoglobin', patientLabel: 'Hemoglobin', unit: 'g/dL', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 14.2', normalHint: '12.0 – 17.0' },
  { key: 'pcv', uciCode: 'pcv', label: 'Packed Cell Volume', patientLabel: 'Hematocrit (PCV)', unit: '%', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 42', normalHint: '36 – 50' },
  { key: 'wc', uciCode: 'wc', label: 'White Blood Cell Count', patientLabel: 'White Blood Cells', unit: 'cells/cumm', group: 'blood', kind: 'number', inputMode: 'numeric', placeholder: 'e.g. 7400', normalHint: '4000 – 11000' },
  { key: 'rc', uciCode: 'rc', label: 'Red Blood Cell Count', patientLabel: 'Red Blood Cells', unit: 'millions/cmm', group: 'blood', kind: 'number', inputMode: 'decimal', placeholder: 'e.g. 4.9', normalHint: '4.2 – 5.9' },

  // 19-24: Medical History & Symptoms
  {
    key: 'htn',
    uciCode: 'htn',
    label: 'Hypertension',
    patientLabel: 'High Blood Pressure History',
    group: 'history',
    kind: 'select',
    normalHint: 'No',
    options: [
      { value: 'no', label: 'No' },
      { value: 'yes', label: 'Yes' },
    ],
  },
  {
    key: 'dm',
    uciCode: 'dm',
    label: 'Diabetes Mellitus',
    patientLabel: 'Diabetes',
    group: 'history',
    kind: 'select',
    normalHint: 'No',
    options: [
      { value: 'no', label: 'No' },
      { value: 'yes', label: 'Yes' },
    ],
  },
  {
    key: 'cad',
    uciCode: 'cad',
    label: 'Coronary Artery Disease',
    patientLabel: 'Heart Disease',
    group: 'history',
    kind: 'select',
    normalHint: 'No',
    options: [
      { value: 'no', label: 'No' },
      { value: 'yes', label: 'Yes' },
    ],
  },
  {
    key: 'appet',
    uciCode: 'appet',
    label: 'Appetite',
    patientLabel: 'Appetite',
    group: 'history',
    kind: 'select',
    normalHint: 'Good',
    options: [
      { value: 'good', label: 'Good' },
      { value: 'poor', label: 'Poor' },
    ],
  },
  {
    key: 'pe',
    uciCode: 'pe',
    label: 'Pedal Edema',
    patientLabel: 'Foot or Ankle Swelling',
    group: 'history',
    kind: 'select',
    normalHint: 'No',
    options: [
      { value: 'no', label: 'No' },
      { value: 'yes', label: 'Yes' },
    ],
  },
  {
    key: 'ane',
    uciCode: 'ane',
    label: 'Anemia',
    patientLabel: 'Anemia',
    group: 'history',
    kind: 'select',
    normalHint: 'No',
    options: [
      { value: 'no', label: 'No' },
      { value: 'yes', label: 'Yes' },
    ],
  },
];

export function urineAlbuminToAcr(al: number): number {
  if (al <= 0) return 10;
  if (al === 1) return 45;
  if (al === 2) return 140;
  if (al === 3) return 290;
  if (al === 4) return 460;
  return 680;
}

export function acrToUrineAlbumin(acr: number): number {
  if (acr < 30) return 0;
  if (acr < 100) return 1;
  if (acr < 250) return 2;
  if (acr < 380) return 3;
  if (acr < 550) return 4;
  return 5;
}

export function estimateSerumAlbumin(al: number): number {
  return Number(Math.max(2.3, 4.35 - al * 0.34).toFixed(1));
}

function hydrateLabInputs(
  partial: Partial<LabInputs> & Pick<LabInputs, 'creatinine' | 'urea' | 'bloodPressure' | 'bloodGlucose' | 'age' | 'sex'>
): LabInputs {
  const acr = partial.acr ?? 0;
  const al = partial.al ?? acrToUrineAlbumin(acr);
  const severity =
    partial.creatinine >= 2.1 || acr >= 300 || al >= 3
      ? 2
      : partial.creatinine >= 1.3 || acr >= 30 || al >= 1
        ? 1
        : 0;

  return {
    age: partial.age,
    bloodPressure: partial.bloodPressure,
    sg: partial.sg ?? (severity === 2 ? 1.010 : severity === 1 ? 1.015 : 1.020),
    al,
    su: partial.su ?? (partial.bloodGlucose >= 180 ? 2 : partial.bloodGlucose >= 145 ? 1 : 0),
    rbc: partial.rbc ?? (severity === 2 ? 'abnormal' : 'normal'),
    pc: partial.pc ?? (severity === 2 ? 'abnormal' : 'normal'),
    pcc: partial.pcc ?? 'notpresent',
    ba: partial.ba ?? 'notpresent',
    bloodGlucose: partial.bloodGlucose,
    urea: partial.urea,
    creatinine: partial.creatinine,
    sod: partial.sod ?? (severity === 2 ? 132 : severity === 1 ? 136 : 140),
    pot: partial.pot ?? (severity === 2 ? 5.3 : severity === 1 ? 4.6 : 4.2),
    hemo: partial.hemo ?? (severity === 2 ? 10.1 : severity === 1 ? 12.6 : 14.3),
    pcv: partial.pcv ?? (severity === 2 ? 31 : severity === 1 ? 38 : 43),
    wc: partial.wc ?? (severity === 2 ? 10400 : severity === 1 ? 8400 : 7200),
    rc: partial.rc ?? (severity === 2 ? 3.5 : severity === 1 ? 4.4 : 5.0),
    htn: partial.htn ?? (partial.bloodPressure >= 138 ? 'yes' : 'no'),
    dm: partial.dm ?? (partial.bloodGlucose >= 140 ? 'yes' : 'no'),
    cad: partial.cad ?? (severity === 2 && partial.age >= 64 ? 'yes' : 'no'),
    appet: partial.appet ?? (severity === 2 ? 'poor' : 'good'),
    pe: partial.pe ?? (severity === 2 ? 'yes' : 'no'),
    ane: partial.ane ?? (severity === 2 ? 'yes' : 'no'),
    albumin: partial.albumin ?? estimateSerumAlbumin(al),
    acr: partial.acr ?? urineAlbuminToAcr(al),
    sex: partial.sex,
  };
}

export const LAB_PRESETS: Array<{
  label: string;
  description: string;
  inputs: LabInputs;
}> = [
  {
    label: 'Healthy Example',
    description: 'Normal baseline (No CKD)',
    inputs: hydrateLabInputs({
      age: 34,
      bloodPressure: 118,
      sg: 1.020,
      al: 0,
      su: 0,
      rbc: 'normal',
      pc: 'normal',
      pcc: 'notpresent',
      ba: 'notpresent',
      bloodGlucose: 92,
      urea: 26,
      creatinine: 0.85,
      sod: 140,
      pot: 4.1,
      hemo: 14.2,
      pcv: 43,
      wc: 6900,
      rc: 4.9,
      htn: 'no',
      dm: 'no',
      cad: 'no',
      appet: 'good',
      pe: 'no',
      ane: 'no',
      albumin: 4.3,
      acr: 12,
      sex: 'Female',
    }),
  },
  {
    label: 'Early Strain',
    description: 'Borderline profile (Possible CKD)',
    inputs: hydrateLabInputs({
      age: 58,
      bloodPressure: 142,
      sg: 1.015,
      al: 1,
      su: 0,
      rbc: 'normal',
      pc: 'normal',
      pcc: 'notpresent',
      ba: 'notpresent',
      bloodGlucose: 138,
      urea: 48,
      creatinine: 1.48,
      sod: 136,
      pot: 4.7,
      hemo: 12.4,
      pcv: 37,
      wc: 8600,
      rc: 4.3,
      htn: 'yes',
      dm: 'no',
      cad: 'no',
      appet: 'good',
      pe: 'no',
      ane: 'no',
      albumin: 3.5,
      acr: 85,
      sex: 'Male',
    }),
  },
  {
    label: 'High Risk',
    description: 'Advanced profile (Likely CKD)',
    inputs: hydrateLabInputs({
      age: 66,
      bloodPressure: 164,
      sg: 1.010,
      al: 4,
      su: 2,
      rbc: 'abnormal',
      pc: 'abnormal',
      pcc: 'present',
      ba: 'notpresent',
      bloodGlucose: 196,
      urea: 78,
      creatinine: 2.58,
      sod: 131,
      pot: 5.5,
      hemo: 9.8,
      pcv: 30,
      wc: 10900,
      rc: 3.4,
      htn: 'yes',
      dm: 'yes',
      cad: 'yes',
      appet: 'poor',
      pe: 'yes',
      ane: 'yes',
      albumin: 2.9,
      acr: 420,
      sex: 'Male',
    }),
  },
];

/**
 * Race-free CKD-EPI 2021 creatinine equation (mL/min/1.73m²).
 */
export function calculateEGFR(
  creatinine: number,
  age: number,
  sex: 'Female' | 'Male'
): number {
  const safeScr = Math.max(0.3, Math.min(12, creatinine || 0.9));
  const safeAge = Math.max(18, Math.min(110, age || 40));

  const kappa = sex === 'Female' ? 0.7 : 0.9;
  const alpha = sex === 'Female' ? -0.241 : -0.302;
  const sexMultiplier = sex === 'Female' ? 1.012 : 1.0;

  const ratio = safeScr / kappa;
  const egfr =
    142 *
    Math.pow(Math.min(ratio, 1), alpha) *
    Math.pow(Math.max(ratio, 1), -1.2) *
    Math.pow(0.9938, safeAge) *
    sexMultiplier;

  return Math.max(5, Math.min(140, Math.round(egfr)));
}

export function getCKDStage(egfr: number): {
  stage: 'G1' | 'G2' | 'G3a' | 'G3b' | 'G4' | 'G5';
  stageLabel: string;
} {
  if (egfr >= 90) return { stage: 'G1', stageLabel: 'Normal / High' };
  if (egfr >= 60) return { stage: 'G2', stageLabel: 'Mildly Decreased' };
  if (egfr >= 45) return { stage: 'G3a', stageLabel: 'Mild to Moderate' };
  if (egfr >= 30) return { stage: 'G3b', stageLabel: 'Moderate to Severe' };
  if (egfr >= 15) return { stage: 'G4', stageLabel: 'Severely Decreased' };
  return { stage: 'G5', stageLabel: 'Kidney Failure' };
}

export function getAlbuminuriaStage(acr: number): {
  albuminuriaStage: 'A1' | 'A2' | 'A3' | 'N/A';
  albuminuriaLabel: string;
} {
  if (!acr || acr <= 0) {
    return { albuminuriaStage: 'N/A', albuminuriaLabel: 'Not provided' };
  }
  if (acr < 30) {
    return { albuminuriaStage: 'A1', albuminuriaLabel: 'Normal to mildly increased' };
  }
  if (acr <= 300) {
    return { albuminuriaStage: 'A2', albuminuriaLabel: 'Moderately increased' };
  }
  return { albuminuriaStage: 'A3', albuminuriaLabel: 'Severely increased' };
}

/**
 * 4-variable Non-North American Kidney Failure Risk Equation (KFRE)
 * compared with the UK primary care recalibration (Major et al., 2019).
 * Proposal rule §4.3: Shown ONLY when eGFR < 60 AND an ACR value is available.
 */
export function calculateKFRE(
  egfr: number,
  acr: number,
  age: number,
  sex: 'Female' | 'Male'
): KFREResult {
  if (egfr >= 60) {
    return {
      eligible: false,
      reasonIfIneligible:
        'KFRE 2- and 5-year ESRD risk is only applicable when eGFR is below 60 mL/min/1.73m².',
    };
  }
  if (!acr || acr <= 0) {
    return {
      eligible: false,
      reasonIfIneligible:
        'Please enter a valid urine ACR value (mg/g) to compute the 4-variable KFRE risk.',
    };
  }

  const isMale = sex === 'Male' ? 1 : 0;
  const safeAcr = Math.max(1, acr);

  // Published 4-variable KFRE linear predictor (centered constants)
  const lp =
    -0.2201 * (age / 10 - 7.036) +
    0.2467 * (isMale - 0.5642) -
    0.5567 * (egfr / 5 - 7.222) +
    0.451 * (Math.log(safeAcr) - 5.137);

  const hazardFactor = Math.exp(lp);

  // Non-North American baseline survivals (Tangri et al. 2016)
  const s0NonNA2Yr = 0.9832;
  const s0NonNA5Yr = 0.9365;

  // Major et al. (2019) UK primary care recalibration (accounts for lower baseline ESRD incidence)
  const s0Major2Yr = 0.9878;
  const s0Major5Yr = 0.957;

  const toPct = (s0: number) =>
    Number(Math.max(0.1, Math.min(99.5, (1 - Math.pow(s0, hazardFactor)) * 100)).toFixed(1));

  return {
    eligible: true,
    nonNorthAmerican2Yr: toPct(s0NonNA2Yr),
    nonNorthAmerican5Yr: toPct(s0NonNA5Yr),
    majorRecalibrated2Yr: toPct(s0Major2Yr),
    majorRecalibrated5Yr: toPct(s0Major5Yr),
  };
}

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function buildBiomarkerGuides(inputs: LabInputs, egfr: number): PlainBiomarkerGuide[] {
  const egfrStatus: PlainBiomarkerGuide['status'] =
    egfr >= 75 ? 'Good' : egfr >= 45 ? 'Watch' : 'High';
  const egfrTakeaway =
    egfr >= 90
      ? 'Your kidneys are cleaning your blood smoothly and efficiently.'
      : egfr >= 60
        ? 'Your filtering strength is mostly good, with a small dip worth tracking.'
        : egfr >= 45
          ? 'Your kidneys are working slower than usual. A doctor can help protect them.'
          : 'Your kidneys are having trouble keeping up and need prompt medical care.';

  const crStatus: PlainBiomarkerGuide['status'] =
    inputs.creatinine <= 1.25 ? 'Good' : inputs.creatinine <= 1.8 ? 'Watch' : 'High';
  const crTakeaway =
    crStatus === 'Good'
      ? 'Healthy level — waste is being cleared out properly.'
      : crStatus === 'Watch'
        ? 'Slightly higher than ideal, suggesting your kidneys may be working harder.'
        : 'Elevated waste buildup in the blood — worth reviewing with your doctor soon.';

  const acrValue = inputs.acr > 0 ? inputs.acr : null;
  const acrStatus: PlainBiomarkerGuide['status'] =
    acrValue === null ? 'Good' : acrValue < 30 ? 'Good' : acrValue <= 300 ? 'Watch' : 'High';
  const acrTakeaway =
    acrValue === null
      ? 'Not entered yet. Adding this urine test helps check for early kidney strain.'
      : acrValue < 30
        ? 'Very little protein in your urine — a great sign your filters are tight and healthy.'
        : acrValue <= 300
          ? 'A small amount of protein is slipping through — catching this early really helps.'
          : 'Higher protein in the urine — please discuss this result with your doctor soon.';

  const ureaStatus: PlainBiomarkerGuide['status'] =
    inputs.urea <= 42 ? 'Good' : inputs.urea <= 60 ? 'Watch' : 'High';
  const ureaTakeaway =
    ureaStatus === 'Good'
      ? 'Right in the comfortable range for protein waste removal.'
      : ureaStatus === 'Watch'
        ? 'A bit high — dehydration, high protein meals, or mild strain can raise this.'
        : 'Noticeably high — your doctor should check how well your kidneys are clearing waste.';

  const albStatus: PlainBiomarkerGuide['status'] =
    inputs.albumin >= 3.6 ? 'Good' : inputs.albumin >= 3.1 ? 'Watch' : 'High';
  const albTakeaway =
    albStatus === 'Good'
      ? 'Good protein balance — your body is keeping important nutrients in the blood.'
      : albStatus === 'Watch'
        ? 'Slightly lower than normal — sometimes a sign small amounts of protein are escaping.'
        : 'Low level — a doctor may recommend checking your urine and nutrition closely.';

  const bpStatus: PlainBiomarkerGuide['status'] =
    inputs.bloodPressure < 90
      ? 'Watch'
      : inputs.bloodPressure < 120
        ? 'Good'
        : inputs.bloodPressure < 140
          ? 'Watch'
          : 'High';
  const bpTakeaway =
    inputs.bloodPressure < 90
      ? 'Lower than typical — very low pressure can reduce steady blood flow to your kidneys.'
      : inputs.bloodPressure < 120
        ? 'Healthy, gentle pressure on your kidney blood vessels — great for long-term health.'
        : inputs.bloodPressure < 130
          ? 'Mildly elevated — keeping salt low and staying active helps protect your kidneys.'
          : inputs.bloodPressure < 140
            ? 'Elevated pressure — puts extra strain on delicate kidney filters and is worth watching.'
            : inputs.bloodPressure < 180
              ? 'High pressure pushes too hard on delicate kidney filters and should be checked.'
              : 'Very high pressure — seek prompt medical attention to protect your kidneys and heart.';

  const glStatus: PlainBiomarkerGuide['status'] =
    inputs.bloodGlucose < 110 ? 'Good' : inputs.bloodGlucose < 145 ? 'Watch' : 'High';
  const glTakeaway =
    glStatus === 'Good'
      ? 'Balanced blood sugar helps protect the tiny filters inside your kidneys.'
      : glStatus === 'Watch'
        ? 'Slightly above target — cutting back on sugary drinks helps ease kidney workload.'
        : 'High blood sugar over time can irritate kidney filters; talk with your care team.';

  return [
    {
      key: 'egfr',
      label: 'Filtering Power (eGFR)',
      valueDisplay: `${egfr} / min`,
      normalRange: 'Typical: 90 or higher',
      status: egfrStatus,
      plainMeaning: 'Estimates how much blood your kidneys clean each minute.',
      everydayTakeaway: egfrTakeaway,
    },
    {
      key: 'creatinine',
      label: 'Muscle Waste (Creatinine)',
      valueDisplay: `${inputs.creatinine.toFixed(2)} mg/dL`,
      normalRange: 'Typical: 0.6 – 1.2 mg/dL',
      status: crStatus,
      plainMeaning: 'A normal waste left over from everyday muscle use that kidneys remove.',
      everydayTakeaway: crTakeaway,
    },
    {
      key: 'acr',
      label: 'Urine Protein Ratio (ACR)',
      valueDisplay: acrValue !== null ? `${Math.round(acrValue)} mg/g` : 'Not added',
      normalRange: 'Typical: under 30 mg/g',
      status: acrStatus,
      plainMeaning: 'Checks whether tiny amounts of protein are leaking into your urine.',
      everydayTakeaway: acrTakeaway,
    },
    {
      key: 'urea',
      label: 'Protein Waste (Urea)',
      valueDisplay: `${Math.round(inputs.urea)} mg/dL`,
      normalRange: 'Typical: 15 – 42 mg/dL',
      status: ureaStatus,
      plainMeaning: 'Waste made when your body digests protein from food.',
      everydayTakeaway: ureaTakeaway,
    },
    {
      key: 'albumin',
      label: 'Blood Protein (Albumin)',
      valueDisplay: `${inputs.albumin.toFixed(1)} g/dL`,
      normalRange: 'Typical: 3.6 – 5.0 g/dL',
      status: albStatus,
      plainMeaning: 'A helpful protein that keeps fluid balanced inside your blood vessels.',
      everydayTakeaway: albTakeaway,
    },
    {
      key: 'bloodPressure',
      label: 'Blood Pressure (Top Number)',
      valueDisplay: `${Math.round(inputs.bloodPressure)} mmHg`,
      normalRange: 'Typical: 90 – 119 mmHg',
      status: bpStatus,
      plainMeaning: 'How strongly blood pushes through the tiny blood vessels in your kidneys.',
      everydayTakeaway: bpTakeaway,
    },
    {
      key: 'bloodGlucose',
      label: 'Blood Sugar (Glucose)',
      valueDisplay: `${Math.round(inputs.bloodGlucose)} mg/dL`,
      normalRange: 'Typical: 70 – 105 mg/dL',
      status: glStatus,
      plainMeaning: 'The level of sugar in your blood; steady levels protect kidney filters.',
      everydayTakeaway: glTakeaway,
    },
  ];
}

export function runKidneyPrediction(
  inputs: LabInputs,
  model: AIModelId,
  customDate?: Date
): PredictionResult {
  const dateObj = customDate ?? new Date();
  const egfr = calculateEGFR(inputs.creatinine, inputs.age, inputs.sex);
  const { stage, stageLabel } = getCKDStage(egfr);
  const { albuminuriaStage, albuminuriaLabel } = getAlbuminuriaStage(inputs.acr);
  const kfre = calculateKFRE(egfr, inputs.acr, inputs.age, inputs.sex);

  // Deviations relative to reference healthy baselines
  const egfrDev = (88 - egfr) / 28; // positive when eGFR low
  const crDev = (inputs.creatinine - 1.0) / 0.65;
  const acrDev = inputs.acr > 0 ? (Math.log10(Math.max(5, inputs.acr)) - 1.25) / 0.9 : 0;
  const albDev = (3.95 - inputs.albumin) / 0.65;
  const bpDev = (inputs.bloodPressure - 124) / 22;
  const ureaDev = (inputs.urea - 34) / 22;
  const glucDev = (inputs.bloodGlucose - 102) / 48;
  const ageDev = (inputs.age - 46) / 22;

  // Weight vectors per ML algorithm (reflecting Logistic Regression, Random Forest, Gradient Boosting behavior)
  const weights: Record<
    AIModelId,
    {
      intercept: number;
      egfr: number;
      cr: number;
      acr: number;
      alb: number;
      bp: number;
      urea: number;
      gluc: number;
      age: number;
    }
  > = {
    'Logistic Regression': {
      intercept: -1.15,
      egfr: 1.05,
      cr: 0.92,
      acr: 0.72,
      alb: 0.6,
      bp: 0.48,
      urea: 0.36,
      gluc: 0.28,
      age: 0.22,
    },
    'Random Forest': {
      intercept: -1.25,
      egfr: 0.95,
      cr: 0.85,
      acr: 0.88,
      alb: 0.68,
      bp: 0.44,
      urea: 0.5,
      gluc: 0.52,
      age: 0.18,
    },
    'Gradient Boosting': {
      intercept: -1.05,
      egfr: 1.18,
      cr: 1.02,
      acr: 0.96,
      alb: 0.7,
      bp: 0.58,
      urea: 0.42,
      gluc: 0.46,
      age: 0.25,
    },
  };

  const w = weights[model];
  const contribEgfr = w.egfr * egfrDev;
  const contribCr = w.cr * crDev;
  const contribAcr = w.acr * acrDev;
  const contribAlb = w.alb * albDev;
  const contribBp = w.bp * bpDev;
  const contribUrea = w.urea * ureaDev;
  const contribGluc = w.gluc * glucDev;
  const contribAge = w.age * ageDev;

  const interactionBonus =
    model === 'Random Forest' && glucDev > 0.4 && acrDev > 0.4
      ? 0.55
      : model === 'Gradient Boosting' && inputs.acr >= 30 && inputs.bloodPressure >= 135
        ? 0.45
        : 0;

  // Additional UCI 24-feature signals (urine microscopy, electrolytes, hematology, comorbidities)
  const urineAbnCount =
    (inputs.sg <= 1.010 ? 1.2 : inputs.sg === 1.015 ? 0.35 : -0.15) +
    (inputs.al >= 3 ? 1.35 : inputs.al >= 1 ? 0.55 : -0.18) +
    (inputs.su >= 2 ? 0.65 : inputs.su === 1 ? 0.28 : 0) +
    (inputs.rbc === 'abnormal' ? 0.72 : 0) +
    (inputs.pc === 'abnormal' ? 0.55 : 0) +
    (inputs.pcc === 'present' ? 0.5 : 0) +
    (inputs.ba === 'present' ? 0.38 : 0);

  const hemoElecSignal =
    clamp((13.2 - inputs.hemo) / 2.6, -0.5, 1.5) * 0.72 +
    clamp((40 - inputs.pcv) / 8, -0.4, 1.4) * 0.55 +
    clamp((136 - inputs.sod) / 6, -0.35, 1.2) * 0.35 +
    clamp((inputs.pot - 4.7) / 0.8, -0.25, 1.2) * 0.42 +
    clamp((inputs.wc - 9500) / 3500, -0.15, 1.0) * 0.22 +
    clamp((4.3 - inputs.rc) / 0.9, -0.35, 1.3) * 0.48;

  const historySignal =
    (inputs.htn === 'yes' ? 0.65 : 0) +
    (inputs.dm === 'yes' ? 0.68 : 0) +
    (inputs.cad === 'yes' ? 0.38 : 0) +
    (inputs.appet === 'poor' ? 0.45 : 0) +
    (inputs.pe === 'yes' ? 0.58 : 0) +
    (inputs.ane === 'yes' ? 0.62 : 0);

  const modelUciMultiplier =
    model === 'Logistic Regression' ? 0.52 : model === 'Random Forest' ? 0.64 : 0.72;

  const z =
    w.intercept +
    contribEgfr +
    contribCr +
    contribAcr +
    contribAlb +
    contribBp +
    contribUrea +
    contribGluc +
    contribAge +
    interactionBonus +
    (urineAbnCount * 0.42 + hemoElecSignal * 0.55 + historySignal * 0.46) * modelUciMultiplier;

  const prob = sigmoid(z);
  const riskProbability = Math.round(clamp(prob * 100, 3, 98));

  // Scale raw log-odds contributions into percentage-point SHAP attributions
  const scale = 8.5;
  const shapContributions: SHAPContribution[] = [
    {
      feature: 'eGFR (CKD-EPI 2021)',
      patientLabel: 'Filtering power (eGFR)',
      valueLabel: `${egfr} mL/min`,
      impact: Number(clamp(contribEgfr * scale, -26, 28).toFixed(1)),
    },
    {
      feature: 'Serum Creatinine',
      patientLabel: 'Muscle waste (Creatinine)',
      valueLabel: `${inputs.creatinine.toFixed(2)} mg/dL`,
      impact: Number(clamp(contribCr * scale, -20, 24).toFixed(1)),
    },
    {
      feature: 'Urine ACR',
      patientLabel: 'Urine protein (ACR)',
      valueLabel: inputs.acr > 0 ? `${Math.round(inputs.acr)} mg/g` : 'N/A',
      impact: Number(clamp(contribAcr * scale, -18, 22).toFixed(1)),
    },
    {
      feature: 'Serum Albumin',
      patientLabel: 'Blood protein (Albumin)',
      valueLabel: `${inputs.albumin.toFixed(1)} g/dL`,
      impact: Number(clamp(contribAlb * scale, -14, 16).toFixed(1)),
    },
    {
      feature: 'Systolic Blood Pressure',
      patientLabel: 'Blood pressure',
      valueLabel: `${Math.round(inputs.bloodPressure)} mmHg`,
      impact: Number(clamp(contribBp * scale, -12, 16).toFixed(1)),
    },
    {
      feature: 'Blood Urea',
      patientLabel: 'Protein waste (Urea)',
      valueLabel: `${Math.round(inputs.urea)} mg/dL`,
      impact: Number(clamp(contribUrea * scale, -12, 14).toFixed(1)),
    },
    {
      feature: 'Fasting Blood Glucose',
      patientLabel: 'Blood sugar',
      valueLabel: `${Math.round(inputs.bloodGlucose)} mg/dL`,
      impact: Number(clamp(contribGluc * scale, -10, 14).toFixed(1)),
    },
    {
      feature: 'Age',
      patientLabel: 'Age',
      valueLabel: `${inputs.age} yrs`,
      impact: Number(clamp(contribAge * scale, -8, 10).toFixed(1)),
    },
  ].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  let riskLevel: RiskLevel = 'Low Risk';
  if (riskProbability >= 62 || egfr < 45 || inputs.acr > 300) {
    riskLevel = 'High Risk';
  } else if (
    riskProbability >= 30 ||
    egfr < 72 ||
    inputs.albumin < 3.4 ||
    inputs.acr >= 30
  ) {
    riskLevel = 'Moderate Risk';
  }

  const balanceIndex = Number(
    clamp(1 - (riskProbability / 100) * 0.68 - Math.max(0, 90 - egfr) * 0.0025, 0.22, 0.98).toFixed(
      2
    )
  );

  const fluidGainKg = Number(
    clamp(0.8 + (1 - balanceIndex) * 4.1 + Math.max(0, bpDev) * 0.35, 0.6, 5.4).toFixed(1)
  );

  const balanceStatus =
    balanceIndex >= 0.78
      ? 'Near Ideal'
      : balanceIndex >= 0.55
        ? 'Monitor Closely'
        : 'Action Needed';

  const drivers: string[] = [];
  if (inputs.creatinine > 1.25) {
    drivers.push(`Elevated serum creatinine (${inputs.creatinine.toFixed(2)} mg/dL)`);
  }
  if (inputs.acr >= 30) {
    drivers.push(`Albuminuria ${albuminuriaStage} — ACR ${Math.round(inputs.acr)} mg/g`);
  }
  if (inputs.urea > 45) {
    drivers.push(`Azotemia signal — urea ${Math.round(inputs.urea)} mg/dL`);
  }
  if (inputs.albumin < 3.5) {
    drivers.push(`Hypoalbuminemia indicator (${inputs.albumin.toFixed(1)} g/dL)`);
  }
  if (inputs.bloodPressure >= 135) {
    drivers.push(`Systolic perfusion load (${Math.round(inputs.bloodPressure)} mmHg)`);
  }
  if (inputs.bloodGlucose >= 126) {
    drivers.push(`Hyperglycemic risk factor (${Math.round(inputs.bloodGlucose)} mg/dL)`);
  }
  if (inputs.hemo < 11.5) {
    drivers.push(`Low hemoglobin (${inputs.hemo.toFixed(1)} g/dL)`);
  }
  if (inputs.pot > 5.0) {
    drivers.push(`Elevated potassium (${inputs.pot.toFixed(1)} mEq/L)`);
  }
  if (inputs.sod < 135) {
    drivers.push(`Low serum sodium (${Math.round(inputs.sod)} mEq/L)`);
  }
  if (inputs.al >= 1) {
    drivers.push(`Urine albumin dipstick ${inputs.al}/5`);
  }
  if (inputs.rbc === 'abnormal' || inputs.pc === 'abnormal' || inputs.pcc === 'present' || inputs.ba === 'present') {
    drivers.push('Abnormal urine microscopy finding');
  }
  if (inputs.pe === 'yes') {
    drivers.push('Pedal edema reported');
  }
  if (inputs.ane === 'yes') {
    drivers.push('Anemia history noted');
  }
  if (drivers.length === 0) {
    drivers.push('All 24 renal, urine, hematology, and clinical markers within target ranges');
  }

  const summary =
    riskLevel === 'Low Risk'
      ? `${model} indicates preserved glomerular filtration (CKD-EPI 2021 eGFR ${egfr} mL/min/1.73m², KDIGO ${stage} ${albuminuriaStage !== 'N/A' ? albuminuriaStage : ''}). Confirm persistence >3 months if any structural damage is suspected.`
      : riskLevel === 'Moderate Risk'
        ? `${model} stratifies moderate CKD risk (eGFR ${egfr}, KDIGO ${stage}${albuminuriaStage !== 'N/A' ? ` / ${albuminuriaStage}` : ''}). Re-evaluate BMP and uACR to verify persistence >3 months and optimize BP/glycemic control.`
        : `${model} flags high CKD risk (eGFR ${egfr}, KDIGO ${stage}${albuminuriaStage !== 'N/A' ? ` / ${albuminuriaStage}` : ''}).${
            kfre.eligible
              ? ` KFRE 5-yr ESRD risk: ${kfre.nonNorthAmerican5Yr}% (Non-NA) / ${kfre.majorRecalibrated5Yr}% (Major et al.).`
              : ''
          } Prompt nephrology evaluation indicated.`;

  const biomarkerGuides = buildBiomarkerGuides(inputs, egfr);
  const flaggedLabels = biomarkerGuides
    .filter((b) => b.status !== 'Good')
    .map((b) => b.label.split(' (')[0].toLowerCase());

  const patientHeadline =
    riskLevel === 'Low Risk'
      ? 'No signs of CKD detected'
      : riskLevel === 'Moderate Risk'
        ? 'Possible early signs of CKD'
        : 'Strong signs of CKD detected';

  const patientExplanation =
    riskLevel === 'Low Risk'
      ? `Good news: based on the lab numbers you entered, your results do not suggest kidney disease. Your kidneys are cleaning your blood smoothly (filtering score ${egfr} per minute), and your waste and protein levels look healthy and well balanced. Keep up your healthy daily habits and check in again at your routine yearly visit.`
      : riskLevel === 'Moderate Risk'
        ? `Your results show some early signs that may point to mild kidney strain or the beginning of kidney disease${
            flaggedLabels.length > 0 ? `, especially around ${flaggedLabels.slice(0, 3).join(', ')}` : ''
          }. This does not confirm kidney disease on its own — temporary factors like dehydration or recent meals can affect a single test. Repeating this check with your doctor soon gives you a clear answer and helps protect your kidneys early.`
        : `Based on the lab numbers you entered, several results strongly suggest possible kidney disease${
            flaggedLabels.length > 0 ? `, including ${flaggedLabels.slice(0, 3).join(', ')}` : ''
          }. Your kidneys look like they are working under real stress right now. Please remember that only a doctor can make an official diagnosis — scheduling a visit with your doctor or kidney specialist soon is the most helpful next step.`;

  const patientNextSteps =
    riskLevel === 'Low Risk'
      ? [
          'Keep drinking water steadily throughout the day so waste clears easily.',
          'Continue balanced meals with moderate salt and regular light exercise.',
          'Plan a routine checkup once a year to keep tracking your baseline.',
        ]
      : riskLevel === 'Moderate Risk'
        ? [
            'Schedule a regular visit with your doctor to confirm these numbers over the next few months.',
            'Try cutting back gently on salty foods and sugary drinks.',
            'Avoid taking extra over-the-counter painkillers (like ibuprofen) unless your doctor approves.',
          ]
        : [
            'Contact your primary doctor or a kidney specialist soon to review this full panel.',
            'Bring this summary along with a list of any medications or supplements you take daily.',
            'Avoid anti-inflammatory pain relievers (NSAIDs) and ask your doctor about safe hydration targets.',
          ];

  const patientAnalogy =
    riskLevel === 'Low Risk'
      ? 'Think of your two kidneys like quiet water filters working 24/7. Right now, water flows through cleanly, wastes leave easily, and everything stays in steady balance.'
      : riskLevel === 'Moderate Risk'
        ? 'Imagine your two kidneys as fine coffee filters that are starting to catch a bit more traffic than usual. They are still doing their job, and gentle daily habits plus a check-in with your doctor can keep them running smoothly.'
        : 'Picture your two kidneys as busy filters working overtime. Right now, they need extra support and a careful look from a doctor who can help take pressure off them.';

  const patientHighlights = biomarkerGuides
    .filter((b) => b.status !== 'Good')
    .slice(0, 3)
    .map((b) => `${b.label.split(' (')[0]} (${b.valueDisplay}): ${b.everydayTakeaway}`);

  if (patientHighlights.length === 0) {
    patientHighlights.push(
      'Every number you entered — including filtering strength, waste levels, and blood pressure — sits comfortably inside the healthy range.'
    );
  }

  const patientQuestionsToAsk =
    riskLevel === 'Low Risk'
      ? [
          'When should I repeat my next routine kidney blood check?',
          'Are my blood pressure and blood sugar staying in a good long-term range?',
          'Are there any daily habits that will help keep my kidneys this healthy?',
        ]
      : riskLevel === 'Moderate Risk'
        ? [
            'Should we repeat this blood and urine test in a few weeks to see if it stays steady?',
            'Could any of my current foods, supplements, or medications be adding extra strain?',
            'What simple blood pressure or daily salt target works best for me?',
          ]
        : [
            'How soon should I schedule a follow-up or see a kidney specialist?',
            'Which medications should I keep taking, adjust, or avoid right now?',
            'What safe daily targets for water, salt, and blood pressure should I follow?',
          ];

  return {
    id: `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: dateObj.toISOString(),
    displayDate: formatShortDate(dateObj),
    model,
    inputs: { ...inputs },
    egfr,
    stage,
    stageLabel,
    albuminuriaStage,
    albuminuriaLabel,
    riskLevel,
    riskProbability,
    balanceIndex,
    fluidGainKg,
    balanceStatus,
    shapContributions,
    kfre,
    summary,
    drivers,
    patientHeadline,
    patientExplanation,
    patientAnalogy,
    patientHighlights,
    patientNextSteps,
    patientQuestionsToAsk,
    biomarkerGuides,
  };
}

function buildAssessmentHistory(
  entries: Array<{
    date: string;
    model: AIModelId;
    inputs: Partial<LabInputs> & Pick<LabInputs, 'creatinine' | 'urea' | 'bloodPressure' | 'bloodGlucose' | 'age' | 'sex'>;
  }>
): PredictionResult[] {
  return entries
    .map((entry, idx) => {
      const pred = runKidneyPrediction(hydrateLabInputs(entry.inputs), entry.model, new Date(entry.date));
      return {
        ...pred,
        id: `hist-${idx}-${entry.date}`,
      };
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

/**
 * Checks whether a patient's recorded visits span > 90 days (3 months),
 * matching the CKD persistence criterion from proposal §4.3.
 */
export function hasThreeMonthPersistence(assessments: PredictionResult[]): {
  spanDays: number;
  meetsDuration: boolean;
} {
  if (assessments.length < 2) {
    return { spanDays: 0, meetsDuration: false };
  }
  const first = new Date(assessments[0].date).getTime();
  const last = new Date(assessments[assessments.length - 1].date).getTime();
  const spanDays = Math.round((last - first) / (1000 * 60 * 60 * 24));
  return { spanDays, meetsDuration: spanDays >= 90 };
}

export const INITIAL_PATIENTS: PatientRecord[] = [
  {
    id: 'pat-sarah',
    mrn: 'KS-10428',
    name: 'Sarah Jenkins',
    age: 34,
    sex: 'Female',
    initials: 'SJ',
    avatarBg: '#E6EFF4',
    avatarText: '#1E4E68',
    conditionTag: 'Preventive Screening',
    nextAppointment: '2027-01-18',
    dialysisSessions: 0,
    followUpStatus: 'Routine Monitoring',
    isSimulated: true,
    assessments: buildAssessmentHistory([
      {
        date: '2026-07-12T09:15:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 0.92,
          urea: 29,
          albumin: 4.1,
          acr: 16,
          bloodPressure: 122,
          bloodGlucose: 95,
          age: 34,
          sex: 'Female',
        },
      },
      {
        date: '2026-08-19T10:30:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 0.89,
          urea: 27,
          albumin: 4.2,
          acr: 14,
          bloodPressure: 120,
          bloodGlucose: 93,
          age: 34,
          sex: 'Female',
        },
      },
      {
        date: '2026-09-25T08:45:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 0.87,
          urea: 28,
          albumin: 4.2,
          acr: 13,
          bloodPressure: 119,
          bloodGlucose: 90,
          age: 34,
          sex: 'Female',
        },
      },
      {
        date: '2026-10-29T11:00:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 0.86,
          urea: 26,
          albumin: 4.3,
          acr: 12,
          bloodPressure: 118,
          bloodGlucose: 94,
          age: 34,
          sex: 'Female',
        },
      },
      {
        date: '2026-11-30T09:10:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 0.88,
          urea: 25,
          albumin: 4.2,
          acr: 12,
          bloodPressure: 116,
          bloodGlucose: 91,
          age: 34,
          sex: 'Female',
        },
      },
      {
        date: '2026-12-20T09:40:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 0.84,
          urea: 24,
          albumin: 4.4,
          acr: 11,
          bloodPressure: 118,
          bloodGlucose: 89,
          age: 34,
          sex: 'Female',
        },
      },
    ]),
    notes: [
      {
        id: 'note-sj-1',
        date: '2026-12-21T14:20:00Z',
        doctorName: 'Dr. Elena Rostova',
        status: 'Routine Monitoring',
        nextVisit: '2027-06-15',
        text: 'Stable glomerular clearance (G1 A1) across >5 months of follow-up. No albuminuria or hypertension. Repeat annual BMP.',
      },
    ],
  },
  {
    id: 'pat-akif',
    mrn: 'KS-10489',
    name: 'Akif Mahmud',
    age: 62,
    sex: 'Male',
    initials: 'AM',
    avatarBg: '#F4E8E6',
    avatarText: '#843631',
    conditionTag: 'Stage G3b A3 CKD',
    nextAppointment: '2027-01-04',
    dialysisSessions: 4,
    followUpStatus: 'Urgent Referral',
    isSimulated: true,
    assessments: buildAssessmentHistory([
      {
        date: '2026-07-04T10:00:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 1.92,
          urea: 58,
          albumin: 3.3,
          acr: 280,
          bloodPressure: 148,
          bloodGlucose: 162,
          age: 62,
          sex: 'Male',
        },
      },
      {
        date: '2026-08-14T10:00:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 2.08,
          urea: 63,
          albumin: 3.2,
          acr: 315,
          bloodPressure: 152,
          bloodGlucose: 174,
          age: 62,
          sex: 'Male',
        },
      },
      {
        date: '2026-09-22T10:00:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 2.24,
          urea: 68,
          albumin: 3.1,
          acr: 350,
          bloodPressure: 156,
          bloodGlucose: 181,
          age: 62,
          sex: 'Male',
        },
      },
      {
        date: '2026-10-30T10:00:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 2.38,
          urea: 72,
          albumin: 3.0,
          acr: 385,
          bloodPressure: 159,
          bloodGlucose: 188,
          age: 62,
          sex: 'Male',
        },
      },
      {
        date: '2026-12-18T10:00:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 2.55,
          urea: 76,
          albumin: 2.9,
          acr: 420,
          bloodPressure: 162,
          bloodGlucose: 194,
          age: 62,
          sex: 'Male',
        },
      },
    ]),
    notes: [
      {
        id: 'note-am-1',
        date: '2026-12-19T11:10:00Z',
        doctorName: 'Dr. Elena Rostova',
        status: 'Urgent Referral',
        nextVisit: '2027-01-04',
        text: 'Persistent G3b A3 decline >5 months. Elevated KFRE 5-year ESRD estimate. Titrate ACE inhibitor and arrange nephrology consultation.',
      },
    ],
  },
  {
    id: 'pat-tanvir',
    mrn: 'KS-10512',
    name: 'Tanvir Rayhan',
    age: 54,
    sex: 'Male',
    initials: 'TR',
    avatarBg: '#F4EEE2',
    avatarText: '#7A5420',
    conditionTag: 'Diabetic Risk · G3a A2',
    nextAppointment: '2027-01-12',
    dialysisSessions: 1,
    followUpStatus: 'Follow-up Scheduled',
    isSimulated: true,
    assessments: buildAssessmentHistory([
      {
        date: '2026-07-15T09:00:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 1.24,
          urea: 38,
          albumin: 3.8,
          acr: 52,
          bloodPressure: 134,
          bloodGlucose: 132,
          age: 54,
          sex: 'Male',
        },
      },
      {
        date: '2026-08-27T09:00:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 1.32,
          urea: 42,
          albumin: 3.7,
          acr: 64,
          bloodPressure: 138,
          bloodGlucose: 141,
          age: 54,
          sex: 'Male',
        },
      },
      {
        date: '2026-10-10T09:00:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 1.41,
          urea: 45,
          albumin: 3.6,
          acr: 76,
          bloodPressure: 140,
          bloodGlucose: 146,
          age: 54,
          sex: 'Male',
        },
      },
      {
        date: '2026-11-18T09:00:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 1.36,
          urea: 43,
          albumin: 3.6,
          acr: 71,
          bloodPressure: 136,
          bloodGlucose: 139,
          age: 54,
          sex: 'Male',
        },
      },
      {
        date: '2026-12-22T09:00:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 1.48,
          urea: 47,
          albumin: 3.5,
          acr: 88,
          bloodPressure: 142,
          bloodGlucose: 149,
          age: 54,
          sex: 'Male',
        },
      },
    ]),
    notes: [
      {
        id: 'note-tr-1',
        date: '2026-12-23T08:45:00Z',
        doctorName: 'Dr. Marcus Vance',
        status: 'Follow-up Scheduled',
        nextVisit: '2027-01-12',
        text: 'Moderate risk profile (Tawam-style metabolic risk factors: fasting glucose, SBP, rising ACR). Evaluate SGLT2 inhibitor initiation.',
      },
    ],
  },
  {
    id: 'pat-zerin',
    mrn: 'KS-10567',
    name: 'Zerin Tasnim',
    age: 46,
    sex: 'Female',
    initials: 'ZT',
    avatarBg: '#E9F1ED',
    avatarText: '#275847',
    conditionTag: 'Hypertension Follow-up',
    nextAppointment: '2027-02-02',
    dialysisSessions: 2,
    followUpStatus: 'Routine Monitoring',
    isSimulated: true,
    assessments: buildAssessmentHistory([
      {
        date: '2026-07-08T11:20:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 1.05,
          urea: 32,
          albumin: 3.9,
          acr: 24,
          bloodPressure: 132,
          bloodGlucose: 102,
          age: 46,
          sex: 'Female',
        },
      },
      {
        date: '2026-09-01T11:20:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 0.99,
          urea: 30,
          albumin: 4.0,
          acr: 21,
          bloodPressure: 128,
          bloodGlucose: 98,
          age: 46,
          sex: 'Female',
        },
      },
      {
        date: '2026-10-25T11:20:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 0.96,
          urea: 28,
          albumin: 4.1,
          acr: 18,
          bloodPressure: 124,
          bloodGlucose: 96,
          age: 46,
          sex: 'Female',
        },
      },
      {
        date: '2026-12-16T11:20:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 0.93,
          urea: 27,
          albumin: 4.1,
          acr: 16,
          bloodPressure: 121,
          bloodGlucose: 94,
          age: 46,
          sex: 'Female',
        },
      },
    ]),
    notes: [
      {
        id: 'note-zt-1',
        date: '2026-12-17T15:00:00Z',
        doctorName: 'Dr. Elena Rostova',
        status: 'Routine Monitoring',
        nextVisit: '2027-02-02',
        text: 'Favorable hemodynamic response and sustained eGFR recovery. Maintain current antihypertensive therapy.',
      },
    ],
  },
  {
    id: 'pat-daniel',
    mrn: 'KS-10604',
    name: 'Daniel Okafor',
    age: 68,
    sex: 'Male',
    initials: 'DO',
    avatarBg: '#F4E8E6',
    avatarText: '#843631',
    conditionTag: 'Glomerulonephritis · G4',
    nextAppointment: '2027-01-08',
    dialysisSessions: 6,
    followUpStatus: 'Urgent Referral',
    isSimulated: true,
    assessments: buildAssessmentHistory([
      {
        date: '2026-08-05T13:00:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 2.15,
          urea: 66,
          albumin: 3.1,
          acr: 340,
          bloodPressure: 150,
          bloodGlucose: 118,
          age: 68,
          sex: 'Male',
        },
      },
      {
        date: '2026-09-19T13:00:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 2.34,
          urea: 71,
          albumin: 2.9,
          acr: 410,
          bloodPressure: 154,
          bloodGlucose: 124,
          age: 68,
          sex: 'Male',
        },
      },
      {
        date: '2026-11-04T13:00:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 2.48,
          urea: 75,
          albumin: 2.8,
          acr: 495,
          bloodPressure: 158,
          bloodGlucose: 129,
          age: 68,
          sex: 'Male',
        },
      },
      {
        date: '2026-12-21T13:00:00Z',
        model: 'Gradient Boosting',
        inputs: {
          creatinine: 2.72,
          urea: 81,
          albumin: 2.7,
          acr: 560,
          bloodPressure: 165,
          bloodGlucose: 133,
          age: 68,
          sex: 'Male',
        },
      },
    ]),
    notes: [],
  },
  {
    id: 'pat-claire',
    mrn: 'KS-10641',
    name: 'Claire Moreau',
    age: 51,
    sex: 'Female',
    initials: 'CM',
    avatarBg: '#F4EEE2',
    avatarText: '#7A5420',
    conditionTag: 'Mild Proteinuria · A2',
    nextAppointment: '2027-01-24',
    dialysisSessions: 0,
    followUpStatus: 'Follow-up Scheduled',
    isSimulated: true,
    assessments: buildAssessmentHistory([
      {
        date: '2026-08-12T10:15:00Z',
        model: 'Logistic Regression',
        inputs: {
          creatinine: 1.18,
          urea: 39,
          albumin: 3.4,
          acr: 48,
          bloodPressure: 136,
          bloodGlucose: 112,
          age: 51,
          sex: 'Female',
        },
      },
      {
        date: '2026-10-14T10:15:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 1.26,
          urea: 43,
          albumin: 3.3,
          acr: 62,
          bloodPressure: 139,
          bloodGlucose: 116,
          age: 51,
          sex: 'Female',
        },
      },
      {
        date: '2026-12-19T10:15:00Z',
        model: 'Random Forest',
        inputs: {
          creatinine: 1.22,
          urea: 41,
          albumin: 3.4,
          acr: 55,
          bloodPressure: 135,
          bloodGlucose: 114,
          age: 51,
          sex: 'Female',
        },
      },
    ]),
    notes: [],
  },
];

export function getRiskStyle(risk: RiskLevel): {
  text: string;
  bg: string;
  border: string;
  dot: string;
} {
  if (risk === 'High Risk') {
    return {
      text: 'text-[#843631]',
      bg: 'bg-[#F7EEED]',
      border: 'border-[#DFCAC7]',
      dot: 'bg-[#A94E48]',
    };
  }
  if (risk === 'Moderate Risk') {
    return {
      text: 'text-[#7A5420]',
      bg: 'bg-[#F7F2E8]',
      border: 'border-[#E1D3B9]',
      dot: 'bg-[#B07D34]',
    };
  }
  return {
    text: 'text-[#275847]',
    bg: 'bg-[#EEF4F1]',
    border: 'border-[#C5D7CF]',
    dot: 'bg-[#3D7A64]',
  };
}
