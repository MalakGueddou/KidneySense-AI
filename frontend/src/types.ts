export type UserRole = 'patient' | 'doctor';

export interface UserSession {
  name: string;
  email: string;
  role: UserRole;
  signedInAt: string;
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

export interface LabInputs {
  creatinine: number; // mg/dL (normal ~0.6 - 1.2)
  urea: number; // mg/dL (total urea ~15 - 42)
  albumin: number; // g/dL (serum albumin ~3.6 - 5.0)
  acr: number; // mg/g (urine albumin-to-creatinine ratio; normal <30; 0 = not provided)
  bloodPressure: number; // Systolic mmHg (normal <130)
  bloodGlucose: number; // mg/dL fasting (normal 70 - 105)
  age: number; // years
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

