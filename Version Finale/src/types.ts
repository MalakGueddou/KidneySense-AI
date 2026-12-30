export type UserRole = 'patient' | 'doctor';

export interface UserSession {
  name: string;
  email: string;
  role: UserRole;
  signedInAt: string;

  // Real backend authentication
  accessToken: string;
  userId: number;
  patientId: number | null;
}

export type AIModelId =
  | 'Logistic Regression'
  | 'Random Forest'
  | 'Gradient Boosting';

export type RiskLevel = 'Low Risk' | 'Moderate Risk' | 'High Risk';

export type FollowUpStatus =
  | 'Routine Monitoring'
  | 'Follow-up Scheduled'
  | 'Urgent Referral';

export type PatientSex = 'Female' | 'Male';

export type UciNormalAbnormal = 'normal' | 'abnormal';
export type UciPresentState = 'present' | 'notpresent';
export type UciYesNo = 'yes' | 'no';
export type UciAppetite = 'good' | 'poor';

export interface LabInputs {
  // Core 24 UCI Chronic Kidney Disease features
  age: number; // 1. age (years)
  bloodPressure: number; // 2. bp (mmHg, systolic)
  sg: number; // 3. specific gravity (1.005, 1.010, 1.015, 1.020, 1.025)
  al: number; // 4. urine albumin (0-5)
  su: number; // 5. urine sugar (0-5)
  rbc: UciNormalAbnormal; // 6. red blood cells in urine
  pc: UciNormalAbnormal; // 7. pus cell
  pcc: UciPresentState; // 8. pus cell clumps
  ba: UciPresentState; // 9. bacteria
  bloodGlucose: number; // 10. bgr — blood glucose random (mg/dL)
  urea: number; // 11. bu — blood urea (mg/dL)
  creatinine: number; // 12. sc — serum creatinine (mg/dL)
  sod: number; // 13. sodium (mEq/L)
  pot: number; // 14. potassium (mEq/L)
  hemo: number; // 15. hemoglobin (g/dL)
  pcv: number; // 16. packed cell volume (%)
  wc: number; // 17. white blood cell count (cells/cumm)
  rc: number; // 18. red blood cell count (millions/cmm)
  htn: UciYesNo; // 19. hypertension
  dm: UciYesNo; // 20. diabetes mellitus
  cad: UciYesNo; // 21. coronary artery disease
  appet: UciAppetite; // 22. appetite
  pe: UciYesNo; // 23. pedal edema
  ane: UciYesNo; // 24. anemia

  // Derived / clinical helper fields for CKD-EPI 2021 & KFRE (computed automatically if omitted)
  albumin: number; // serum albumin g/dL (normal ~3.6 - 5.0)
  acr: number; // urine ACR mg/g (derived from urine albumin dipstick 0-5 when not separately measured)
  sex: PatientSex;
}

export interface PlainBiomarkerGuide {
  key: string;
  label: string;
  valueDisplay: string;
  normalRange: string;
  status: 'Good' | 'Watch' | 'High';
  plainMeaning: string;
  everydayTakeaway: string;
}

export interface SHAPContribution {
  feature: string; // Scientific feature name
  patientLabel: string; // Plain-English name
  valueLabel: string;
  impact: number; // Positive pushes toward higher CKD risk; negative reduces risk (%)
}

export interface KFREResult {
  eligible: boolean;
  reasonIfIneligible?: string;
  nonNorthAmerican2Yr?: number;
  nonNorthAmerican5Yr?: number;
  majorRecalibrated2Yr?: number;
  majorRecalibrated5Yr?: number;
}

export interface PredictionResult {
  id: string;
  date: string;
  displayDate: string;
  model: AIModelId;
  inputs: LabInputs;
  egfr: number;
  stage: 'G1' | 'G2' | 'G3a' | 'G3b' | 'G4' | 'G5';
  stageLabel: string;
  albuminuriaStage: 'A1' | 'A2' | 'A3' | 'N/A';
  albuminuriaLabel: string;
  riskLevel: RiskLevel;
  riskProbability: number;
  balanceIndex: number;
  fluidGainKg: number;
  balanceStatus: 'Near Ideal' | 'Monitor Closely' | 'Action Needed';
  shapContributions: SHAPContribution[];
  kfre: KFREResult;
  // Scientific clinical fields (for Doctor Portal)
  summary: string;
  drivers: string[];
  // Warm, human plain-language fields (for Patient Portal)
  patientHeadline: string;
  patientExplanation: string;
  patientAnalogy: string;
  patientHighlights: string[];
  patientNextSteps: string[];
  patientQuestionsToAsk: string[];
  biomarkerGuides: PlainBiomarkerGuide[];
}

export interface MedicalNote {
  id: string;
  date: string;
  doctorName: string;
  status: FollowUpStatus;
  nextVisit: string;
  text: string;
}

export interface PatientRecord {
  id: string;
  mrn: string;
  name: string;
  age: number;
  sex: PatientSex;
  initials: string;
  avatarBg: string;
  avatarText: string;
  conditionTag: string;
  nextAppointment: string;
  dialysisSessions: number;
  followUpStatus: FollowUpStatus;
  isSimulated: boolean;
  assessments: PredictionResult[];
  notes: MedicalNote[];
}

export interface AIModelMeta {
  id: AIModelId;
  label: string;
  subtitle: string;
  datasetSource: string;
  patientNote: string;
  description: string;
}

export type AppointmentStatus = 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';

export type AppointmentType =
  | 'Nephrology Checkup'
  | 'Lab Blood Panel'
  | 'Blood Pressure Review'
  | 'Dialysis Consult';

export interface AppointmentRecord {
  id: string;
  patientId: string;
  patientName: string;
  clinician: string;
  type: AppointmentType;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  location: string;
  status: AppointmentStatus;
  notes: string;
}

export type DialysisModality = 'Hemodialysis' | 'Peritoneal Dialysis';

export type DialysisFeeling = 'Good' | 'Tired' | 'Lightheaded' | 'Cramps';

export interface DialysisSession {
  id: string;
  patientId: string;
  patientName: string;
  date: string; // YYYY-MM-DD
  modality: DialysisModality;
  durationHours: number;
  preWeightKg: number;
  postWeightKg: number;
  bloodPressure: number;
  feeling: DialysisFeeling;
  notes: string;
}

export interface CKDModelResult {
  model: string;
  task: string;
  prediction: number;
  class_label: 'CKD' | 'Non-CKD';
  probability_ckd: number | null;
}

export interface SurvivalModelResult {
  model: string;
  task: string;
  months: number;
  survival_probability: number;
  event_probability: number;
  event_name: string;
}

export interface ESRDModelResult {
  model: string;
  task: string;
  prediction: number;
  class_label: 'ESRD' | 'Non-ESRD';
  probability_esrd: number | null;
}