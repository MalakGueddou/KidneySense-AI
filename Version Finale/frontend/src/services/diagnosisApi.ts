import type {
  LabInputs,
  CKDModelResult,
  SurvivalModelResult,
  ESRDModelResult,
  DialysisFeeling,
  DialysisModality,
  DialysisSession,
  AppointmentRecord,
  AppointmentStatus,
  AppointmentType,
} from '../types';

const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  'http://127.0.0.1:8000'
).replace(/\/$/, '');

function getApiUrl(path: string) {
  return `${API_BASE_URL}${path}`;
}

async function postPrediction<T>(
  path: string,
  payload: object,
  accessToken?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(getApiUrl(path), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ?? `Prediction failed (${response.status})`;

    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as T;
}

export interface DoctorNoteRecord {
  id: number | string;
  note_text: string;
  created_at: string;
  doctor_name?: string | null;
  doctor_email?: string | null;
}

export interface FullAssessmentPayload {
  assigned_doctor_name?: string;

  age: number;
  bp: number;
  sg: number;
  al: number;
  su: number;
  bgr: number;
  bu: number;
  sc: number;
  sod: number;
  pot: number;
  hemo: number;
  pcv: number;
  wc: number;
  rc: number;
  rbc: string;
  pc: string;
  pcc: string;
  ba: string;
  htn: string;
  dm: string;
  cad: string;
  appet: string;
  pe: string;
  ane: string;

  gender: number;
  egfr: number;
  HistoryCHD: number;
  HgbA1C: number;
  BMIBaseline: number;
  CholesterolBaseline: number;
  HistorySmoking: number;
  ACEIARB: number;
  months: number;

  acr_mg_g: number;
  hf: number;
  cvd: number;
}

export interface FullAssessmentPatientResponse {
  class_label: 'CKD' | 'Non-CKD';
  prediction: number;
  ckd_stage?: string | null;
  saved_all_models: boolean;
  warnings: string[];
}

export async function runFullAssessment(
  payload: FullAssessmentPayload,
  accessToken: string
): Promise<FullAssessmentPatientResponse> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return postPrediction<FullAssessmentPatientResponse>(
    '/api/predict/full',
    payload,
    accessToken
  );
}

export async function updatePatientDoctor(
  assignedDoctorName: string,
  accessToken: string
): Promise<{ patient_id: number; assigned_doctor_name: string | null }> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(getApiUrl('/api/patient/me/doctor'), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ assigned_doctor_name: assignedDoctorName }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ?? `Could not update doctor (${response.status})`;
    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as {
    patient_id: number;
    assigned_doctor_name: string | null;
  };
}

export async function updateDoctorProfileName(
  fullName: string,
  accessToken: string
): Promise<{ id: number; email: string; role: string; full_name: string }> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(getApiUrl('/api/auth/me/profile'), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ full_name: fullName }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ?? `Could not update name (${response.status})`;
    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as {
    id: number;
    email: string;
    role: string;
    full_name: string;
  };
}

export function toUci24Payload(inputs: LabInputs) {
  return {
    age: inputs.age,
    bp: inputs.bloodPressure,
    sg: inputs.sg,
    al: inputs.al,
    su: inputs.su,
    bgr: inputs.bloodGlucose,
    bu: inputs.urea,
    sc: inputs.creatinine,
    sod: inputs.sod,
    pot: inputs.pot,
    hemo: inputs.hemo,
    pcv: inputs.pcv,
    wc: inputs.wc,
    rc: inputs.rc,
    rbc: inputs.rbc,
    pc: inputs.pc,
    pcc: inputs.pcc,
    ba: inputs.ba,
    htn: inputs.htn,
    dm: inputs.dm,
    cad: inputs.cad,
    appet: inputs.appet,
    pe: inputs.pe,
    ane: inputs.ane,
  };
}

export async function predictModel1(
  inputs: LabInputs,
  accessToken: string
): Promise<CKDModelResult> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return postPrediction<CKDModelResult>(
    '/api/predict/patient',
    toUci24Payload(inputs),
    accessToken
  );
}

export interface StoredAssessment {
  id: number;
  patient_id: number;
  model_name: string;
  task_name: string;
  input_data: Record<string, unknown>;
  result_data: Record<string, unknown>;
  created_at: string;
}

export interface PatientDashboardResponse {
  patient: {
    id: number;
    full_name: string;
    email: string | null;
    date_of_birth: string | null;
    age?: number | null;
    gender: string | null;
    phone: string | null;
    address: string | null;
    assigned_doctor_name?: string | null;
    ckd_stage?: string | null;
    needs_dialysis?: boolean;
  };
  assessments: StoredAssessment[];
  notes?: DoctorNoteRecord[];
}

export async function fetchPatientDashboard(
  accessToken: string
): Promise<PatientDashboardResponse> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(getApiUrl('/api/patient/me'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ??
      `Could not load patient profile (${response.status})`;

    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as PatientDashboardResponse;
}

export interface DoctorPatientRecord {
  id: number | string;
  full_name?: string;
  name?: string;
  email?: string | null;
  date_of_birth?: string | null;
  age?: number | null;
  gender?: string | null;
  phone?: string | null;
  address?: string | null;
  assigned_doctor_name?: string | null;
  is_followed_by_me?: boolean;
  assessments: StoredAssessment[];
  notes?: DoctorNoteRecord[];
}

export interface DoctorPatientsResponse {
  total?: number;
  doctor_name?: string;
  patients: DoctorPatientRecord[];
}

export async function fetchDoctorPatients(
  accessToken: string
): Promise<DoctorPatientsResponse> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(getApiUrl('/api/doctor/patients'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ??
      `Could not load doctor patients (${response.status})`;

    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  const data = await response.json();

  if (Array.isArray(data)) {
    return {
      total: data.length,
      patients: data,
    };
  }

  return {
    total: Number(data?.total ?? data?.patients?.length ?? 0),
    doctor_name: data?.doctor_name,
    patients: Array.isArray(data?.patients) ? data.patients : [],
  };
}

export async function addDoctorNote(
  patientId: number | string,
  noteText: string,
  accessToken: string
): Promise<DoctorNoteRecord> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(
    getApiUrl(`/api/doctor/patients/${patientId}/notes`),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ note_text: noteText }),
    }
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ?? `Could not save note (${response.status})`;

    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as DoctorNoteRecord;
}

// =====================================================
// APPOINTMENTS / VISITS (SQLITE)
// =====================================================

export interface AppointmentPatientOption {
  id: string;
  name: string;
  assigned_doctor_name?: string | null;
}

export interface AppointmentsDataResponse {
  appointments: AppointmentRecord[];
  patients: AppointmentPatientOption[];
  doctors: string[];
}

export interface CreateAppointmentPayload {
  patient_id?: number;
  clinician: string;
  type: AppointmentType;
  date: string;
  time: string;
  location: string;
  notes: string;
}

export async function fetchAppointmentsData(
  accessToken: string
): Promise<AppointmentsDataResponse> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(getApiUrl('/api/appointments'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ?? `Could not load appointments (${response.status})`;
    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as AppointmentsDataResponse;
}

export async function createAppointment(
  payload: CreateAppointmentPayload,
  accessToken: string
): Promise<AppointmentRecord> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return postPrediction<AppointmentRecord>(
    '/api/appointments',
    payload,
    accessToken
  );
}

export async function updateAppointmentStatus(
  appointmentId: string | number,
  status: AppointmentStatus,
  accessToken: string
): Promise<AppointmentRecord> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(
    getApiUrl(`/api/appointments/${appointmentId}/status`),
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ status }),
    }
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ??
      `Could not update appointment (${response.status})`;
    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as AppointmentRecord;
}

// =====================================================
// DIALYSIS SESSIONS (STAGE 5 / ESRD PATIENTS & DOCTORS)
// =====================================================

export interface DialysisEligiblePatient {
  id: string;
  name: string;
  ckd_stage: string | null;
  needs_dialysis: boolean;
}

export interface DialysisDataResponse {
  needs_dialysis: boolean;
  ckd_stage: string | null;
  sessions: DialysisSession[];
  patients: DialysisEligiblePatient[];
}

export interface CreateDialysisSessionPayload {
  patient_id?: number;
  date: string;
  modality: DialysisModality;
  duration_hours: number;
  pre_weight_kg: number;
  post_weight_kg: number;
  blood_pressure: number;
  feeling: DialysisFeeling;
  notes: string;
}

export async function fetchDialysisData(
  accessToken: string
): Promise<DialysisDataResponse> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(getApiUrl('/api/dialysis/sessions'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      errorBody?.detail ??
      `Could not load dialysis records (${response.status})`;
    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return (await response.json()) as DialysisDataResponse;
}

export async function createDialysisSession(
  payload: CreateDialysisSessionPayload,
  accessToken: string
): Promise<DialysisSession> {
  if (!accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return postPrediction<DialysisSession>(
    '/api/dialysis/sessions',
    payload,
    accessToken
  );
}

export interface Model2Inputs {
  AgeBaseline: number;
  Gender: number;
  eGFRBaseline: number;
  HistoryCHD: number;
  HgbA1C: number;
  sBPBaseline: number;
  BMIBaseline: number;
  CholesterolBaseline: number;
  HistorySmoking: number;
  ACEIARB: number;
  months?: number;
}

export async function predictModel2(
  inputs: Model2Inputs,
  accessToken: string
): Promise<SurvivalModelResult> {
  return postPrediction<SurvivalModelResult>(
    '/api/predict/survival',
    {
      ...inputs,
      months: inputs.months ?? 12,
    },
    accessToken
  );
}

export interface Model3Inputs {
  age: number;
  gender: number;
  egfr: number;
  acr_mg_g: number;
  dm: number;
  hf: number;
  cvd: number;
  htn: number;
}

export async function predictModel3(
  inputs: Model3Inputs,
  accessToken: string
): Promise<ESRDModelResult> {
  return postPrediction<ESRDModelResult>(
    '/api/predict/esrd',
    inputs,
    accessToken
  );
}

export const analyzePatientPanel = predictModel1;
export const analyzeLabPanel = analyzePatientPanel;