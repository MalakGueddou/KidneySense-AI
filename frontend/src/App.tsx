/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { TopNav, type AppView } from './components/TopNav';
import { MainPage } from './components/MainPage';
import { LoginPage } from './components/LoginPage';
import { PatientPortal } from './components/PatientPortal';
import { DoctorPortal } from './components/DoctorPortal';
import { HowItWorksPage } from './components/HowItWorksPage';
import { AppointmentsPage } from './components/AppointmentsPage';
import { DialysisPage } from './components/DialysisPage';
import type {
  AppointmentRecord,
  AppointmentStatus,
  DialysisSession,
  FollowUpStatus,
  LabInputs,
  MedicalNote,
  PatientRecord,
  PredictionResult,
  UserRole,
  UserSession,
} from './types';
import { INITIAL_PATIENTS } from './utils/kidneyEngine';
import { analyzeLabPanel } from './services/diagnosisApi';
import { clearSession, loadSavedSession } from './services/authApi';

const STORAGE_KEY = 'kidneysense_patients_v7';
const APPOINTMENTS_KEY = 'kidneysense_appointments_v1';
const DIALYSIS_KEY = 'kidneysense_dialysis_v2';
const DIALYSIS_CHECKLIST_KEY = 'kidneysense_dialysis_checklist_v1';

const INITIAL_APPOINTMENTS: AppointmentRecord[] = [
  {
    id: 'appt-1',
    patientId: INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[0].name,
    clinician: 'Dr. Elena Rostova',
    type: 'Nephrology Checkup',
    date: '2027-01-14',
    time: '09:30',
    location: 'Renal Care Clinic · Room 204',
    status: 'Confirmed',
    notes: 'Routine 6-month kidney function check and blood pressure review.',
  },
  {
    id: 'appt-2',
    patientId: INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[0].name,
    clinician: 'Dr. Karim Benali',
    type: 'Lab Blood Panel',
    date: '2027-01-08',
    time: '08:15',
    location: 'Central Lab Wing · Floor 1',
    status: 'Confirmed',
    notes: 'Fasting morning draw recommended (creatinine, urea, albumin).',
  },
  {
    id: 'appt-3',
    patientId: INITIAL_PATIENTS[1]?.id ?? INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[1]?.name ?? INITIAL_PATIENTS[0].name,
    clinician: 'Dr. Elena Rostova',
    type: 'Dialysis Consult',
    date: '2027-01-11',
    time: '14:00',
    location: 'Nephrology Unit · Suite 302',
    status: 'Pending',
    notes: 'Review weekly fluid removal goals and home blood pressure log.',
  },
  {
    id: 'appt-4',
    patientId: INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[0].name,
    clinician: 'Dr. Nadia Mansour',
    type: 'Blood Pressure Review',
    date: '2026-12-10',
    time: '11:00',
    location: 'Renal Care Clinic · Room 108',
    status: 'Completed',
    notes: 'Home readings remained steady in normal target range.',
  },
];

const INITIAL_DIALYSIS_SESSIONS: DialysisSession[] = [
  {
    id: 'dial-1',
    patientId: INITIAL_PATIENTS[1]?.id ?? INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[1]?.name ?? INITIAL_PATIENTS[0].name,
    date: '2026-12-25',
    modality: 'Hemodialysis',
    durationHours: 4,
    preWeightKg: 78.9,
    postWeightKg: 76.2,
    bloodPressure: 146,
    feeling: 'Tired',
    notes: 'Mild fatigue in the last 30 minutes; advised lower sodium intake.',
  },
  {
    id: 'dial-2',
    patientId: INITIAL_PATIENTS[4]?.id ?? INITIAL_PATIENTS[1]?.id ?? INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[4]?.name ?? INITIAL_PATIENTS[1]?.name ?? INITIAL_PATIENTS[0].name,
    date: '2026-12-24',
    modality: 'Hemodialysis',
    durationHours: 4,
    preWeightKg: 84.1,
    postWeightKg: 81.3,
    bloodPressure: 152,
    feeling: 'Good',
    notes: 'Tolerated fluid removal well with steady pulse.',
  },
  {
    id: 'dial-3',
    patientId: INITIAL_PATIENTS[3]?.id ?? INITIAL_PATIENTS[1]?.id ?? INITIAL_PATIENTS[0].id,
    patientName: INITIAL_PATIENTS[3]?.name ?? INITIAL_PATIENTS[1]?.name ?? INITIAL_PATIENTS[0].name,
    date: '2026-12-26',
    modality: 'Peritoneal Dialysis',
    durationHours: 8,
    preWeightKg: 72.4,
    postWeightKg: 71.1,
    bloodPressure: 128,
    feeling: 'Good',
    notes: 'Overnight automated exchange completed comfortably.',
  },
];

function loadInitialPatients(): PatientRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PATIENTS;
    const parsed = JSON.parse(raw) as PatientRecord[];
    const sampleInputs = parsed?.[0]?.assessments?.[0]?.inputs;
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed[0].assessments?.length > 0 &&
      typeof sampleInputs?.sg === 'number' &&
      typeof sampleInputs?.hemo === 'number' &&
      sampleInputs?.htn !== undefined
    ) {
      return parsed;
    }
    return INITIAL_PATIENTS;
  } catch {
    return INITIAL_PATIENTS;
  }
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [session, setSession] = useState<UserSession | null>(loadSavedSession);
  const [activeView, setActiveView] = useState<AppView>('home');
  const [preferredRole, setPreferredRole] = useState<UserRole | null>(null);
  const [patients, setPatients] = useState<PatientRecord[]>(loadInitialPatients);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(INITIAL_PATIENTS[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [appointments, setAppointments] = useState<AppointmentRecord[]>(() =>
    loadFromStorage(APPOINTMENTS_KEY, INITIAL_APPOINTMENTS)
  );
  const [dialysisSessions, setDialysisSessions] = useState<DialysisSession[]>(() =>
    loadFromStorage(DIALYSIS_KEY, INITIAL_DIALYSIS_SESSIONS)
  );
  const [dialysisChecklist, setDialysisChecklist] = useState<Record<string, boolean>>(() =>
    loadFromStorage(DIALYSIS_CHECKLIST_KEY, { weight: true })
  );

  const portalPatient = patients[0] ?? INITIAL_PATIENTS[0];
  const latestPortalAssessment =
    portalPatient.assessments[portalPatient.assessments.length - 1];
  const patientHasDialysis =
    portalPatient.dialysisSessions > 0 ||
    latestPortalAssessment?.stage === 'G4' ||
    latestPortalAssessment?.stage === 'G5';
  const canAccessDialysis =
    Boolean(session && (session.role === 'doctor' || patientHasDialysis));

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
    } catch {
      // Ignore storage quota errors
    }
  }, [patients]);

  useEffect(() => {
    try {
      window.localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(appointments));
    } catch {
      // Ignore storage quota errors
    }
  }, [appointments]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DIALYSIS_KEY, JSON.stringify(dialysisSessions));
    } catch {
      // Ignore storage quota errors
    }
  }, [dialysisSessions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DIALYSIS_CHECKLIST_KEY, JSON.stringify(dialysisChecklist));
    } catch {
      // Ignore storage quota errors
    }
  }, [dialysisChecklist]);

  // Strict role-based route guard: Appointments require sign-in; Dialysis only for doctors & dialysis patients
  const navigateSafely = (targetView: AppView) => {
    if (targetView === 'home' || targetView === 'guide') {
      setActiveView(targetView);
      return;
    }
    if (targetView === 'login') {
      setActiveView(session ? session.role : 'login');
      return;
    }
    if (!session) {
      setPreferredRole(targetView === 'doctor' ? 'doctor' : 'patient');
      setActiveView('login');
      return;
    }
    if (targetView === 'appointments') {
      setActiveView('appointments');
      return;
    }
    if (targetView === 'dialysis') {
      if (canAccessDialysis) {
        setActiveView('dialysis');
      } else {
        setActiveView(session.role);
      }
      return;
    }
    if (session.role !== targetView) {
      setActiveView(session.role);
      return;
    }
    setActiveView(targetView);
  };

  const handleOpenRoleEntry = (role: UserRole) => {
    if (!session) {
      setPreferredRole(role);
      setActiveView('login');
      return;
    }
    setActiveView(session.role);
  };

  const handleAuthenticated = (newSession: UserSession) => {
    setSession(newSession);
    setSearchQuery('');
    setActiveView(newSession.role);
  };

  const handleSignOut = () => {
    clearSession();
    setSession(null);
    setPreferredRole(null);
    setSearchQuery('');
    setActiveView('home');
  };

  const handleRunAnalysis = async (inputs: LabInputs): Promise<PredictionResult> => {
    const prediction = await analyzeLabPanel(inputs);

    setPatients((prev) =>
      prev.map((p, idx) => {
        if (idx !== 0) return p;
        return {
          ...p,
          age: inputs.age,
          sex: inputs.sex,
          assessments: [...p.assessments, prediction],
        };
      })
    );

    return prediction;
  };

  const handleSaveFollowUp = (
    patientId: string,
    payload: { text: string; status: FollowUpStatus; nextVisit: string }
  ) => {
    const newNote: MedicalNote = {
      id: `note-${Date.now()}`,
      date: new Date().toISOString(),
      doctorName: session?.role === 'doctor' ? session.name : 'Dr. Elena Rostova',
      status: payload.status,
      nextVisit: payload.nextVisit,
      text: payload.text,
    };

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId) return p;
        return {
          ...p,
          followUpStatus: payload.status,
          nextAppointment: payload.nextVisit || p.nextAppointment,
          notes: [newNote, ...p.notes],
        };
      })
    );
  };

  const handleAddAppointment = (item: Omit<AppointmentRecord, 'id' | 'status'>) => {
    const record: AppointmentRecord = {
      ...item,
      id: `appt-${Date.now()}`,
      status: 'Confirmed',
    };
    setAppointments((prev) => [record, ...prev]);
  };

  const handleUpdateAppointmentStatus = (id: string, status: AppointmentStatus) => {
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  };

  const handleAddDialysisSession = (item: Omit<DialysisSession, 'id'>) => {
    const record: DialysisSession = {
      ...item,
      id: `dial-${Date.now()}`,
    };
    setDialysisSessions((prev) => [record, ...prev]);
    setPatients((prev) =>
      prev.map((p) =>
        p.id === item.patientId ? { ...p, dialysisSessions: p.dialysisSessions + 1 } : p
      )
    );
  };

  const handleToggleChecklist = (key: string) => {
    setDialysisChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className={`min-h-screen flex flex-col ${
        activeView === 'home' || activeView === 'login' ? 'bg-[#F3F5F8]' : 'nephro-canvas'
      }`}
    >
      <TopNav
        activeView={activeView}
        session={session}
        canAccessDialysis={canAccessDialysis}
        onChangeView={navigateSafely}
        onSignOut={handleSignOut}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <div className="flex-1">
        {activeView === 'home' ? (
          <MainPage
            session={session}
            onEnterPatientPortal={() => handleOpenRoleEntry('patient')}
            onEnterDoctorPortal={() => handleOpenRoleEntry('doctor')}
          />
        ) : activeView === 'guide' ? (
          <HowItWorksPage
            session={session}
            onEnterPatientPortal={() => handleOpenRoleEntry('patient')}
            onEnterDoctorPortal={() => handleOpenRoleEntry('doctor')}
          />
        ) : activeView === 'appointments' && session ? (
          <AppointmentsPage
            session={session}
            patients={patients}
            appointments={appointments}
            onAddAppointment={handleAddAppointment}
            onUpdateStatus={handleUpdateAppointmentStatus}
          />
        ) : activeView === 'dialysis' && session && canAccessDialysis ? (
          <DialysisPage
            session={session}
            patients={patients}
            sessions={dialysisSessions}
            checklist={dialysisChecklist}
            onToggleChecklist={handleToggleChecklist}
            onAddSession={handleAddDialysisSession}
          />
        ) : activeView === 'login' && !session ? (
          <LoginPage
            preferredRole={preferredRole}
            onAuthenticated={handleAuthenticated}
            onBackHome={() => setActiveView('home')}
          />
        ) : session?.role === 'patient' ? (
          <PatientPortal
            patient={portalPatient}
            displayName={session.name}
            onRunAnalysis={handleRunAnalysis}
          />
        ) : session?.role === 'doctor' ? (
          <DoctorPortal
            patients={patients}
            selectedPatientId={selectedPatientId}
            onSelectPatient={setSelectedPatientId}
            searchQuery={searchQuery}
            onSaveFollowUp={handleSaveFollowUp}
          />
        ) : (
          <MainPage
            session={session}
            onEnterPatientPortal={() => handleOpenRoleEntry('patient')}
            onEnterDoctorPortal={() => handleOpenRoleEntry('doctor')}
          />
        )}
      </div>

      <footer className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 pb-6 pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>KidneySense · Clear kidney health &amp; clinical monitoring</span>
        <span>Informational screening tool · Does not replace a physician&apos;s judgment</span>
      </footer>
    </div>
  );
}
