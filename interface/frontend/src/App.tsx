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
  MedicalNote,
  PatientRecord,
  UserRole,
  UserSession,
} from './types';

import { INITIAL_PATIENTS } from './utils/kidneyEngine';
import {
  fetchPatientDashboard,
  runFullAssessment,
  updatePatientDoctor,
  type FullAssessmentPayload,
  type PatientDashboardResponse,
} from './services/diagnosisApi';
import {
  logoutFromBackend,
  loadSavedSession,
  saveSession,
} from './services/authApi';

const STORAGE_KEY = 'kidneysense_patients_v7';
const APPOINTMENTS_KEY = 'kidneysense_appointments_v1';
const DIALYSIS_KEY = 'kidneysense_dialysis_v2';
const DIALYSIS_CHECKLIST_KEY = 'kidneysense_dialysis_checklist_v1';

const INITIAL_APPOINTMENTS: AppointmentRecord[] = [];
const INITIAL_DIALYSIS_SESSIONS: DialysisSession[] = [];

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
  const [session, setSession] = useState<UserSession | null>(
    loadSavedSession
  );

  const [activeView, setActiveView] = useState<AppView>('home');
  const [preferredRole, setPreferredRole] = useState<UserRole | null>(null);

  const [patients, setPatients] = useState<PatientRecord[]>(
    loadInitialPatients
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    INITIAL_PATIENTS[0].id
  );

  const [searchQuery, setSearchQuery] = useState('');

  const [patientDashboard, setPatientDashboard] =
    useState<PatientDashboardResponse | null>(null);

  const [appointments, setAppointments] = useState<AppointmentRecord[]>(
    () => loadFromStorage(APPOINTMENTS_KEY, INITIAL_APPOINTMENTS)
  );

  const [dialysisSessions, setDialysisSessions] = useState<DialysisSession[]>(
    () => loadFromStorage(DIALYSIS_KEY, INITIAL_DIALYSIS_SESSIONS)
  );

  const [dialysisChecklist, setDialysisChecklist] = useState<
    Record<string, boolean>
  >(() => loadFromStorage(DIALYSIS_CHECKLIST_KEY, { weight: true }));

  const portalPatient: PatientRecord = {
    ...INITIAL_PATIENTS[0],
    id: String(
      patientDashboard?.patient.id ??
        session?.patientId ??
        session?.userId ??
        'account'
    ),
    name: patientDashboard?.patient.full_name ?? session?.name ?? 'Patient',
    assessments: [],
    notes: [],
    dialysisSessions: 0,
    nextAppointment: 'Not scheduled',
  };

  // Dialysis tab is enabled for Doctors AND for Stage 5 / ESRD patients needing dialysis
  const canAccessDialysis = Boolean(
    session?.role === 'doctor' ||
      (session?.role === 'patient' && patientDashboard?.patient.needs_dialysis)
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
    } catch {
      // Ignore storage quota errors
    }
  }, [patients]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        APPOINTMENTS_KEY,
        JSON.stringify(appointments)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [appointments]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        DIALYSIS_KEY,
        JSON.stringify(dialysisSessions)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [dialysisSessions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        DIALYSIS_CHECKLIST_KEY,
        JSON.stringify(dialysisChecklist)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [dialysisChecklist]);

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
    setPatientDashboard(null);
    setSession(newSession);
    setSearchQuery('');
    setActiveView(newSession.role);
  };

  const handleSignOut = async () => {
    try {
      await logoutFromBackend();
    } catch (error) {
      console.error('Backend logout failed:', error);
    } finally {
      setPatientDashboard(null);
      setSession(null);
      setPreferredRole(null);
      setSearchQuery('');
      setActiveView('home');
    }
  };

  useEffect(() => {
    if (!session || session.role !== 'patient') {
      setPatientDashboard(null);
      return;
    }

    let cancelled = false;
    fetchPatientDashboard(session.accessToken)
      .then((data) => {
        if (!cancelled) setPatientDashboard(data);
      })
      .catch((error) => {
        console.error('Could not load patient dashboard:', error);
        if (!cancelled) setPatientDashboard(null);
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  const latestSavedModel1 = patientDashboard?.assessments.find(
    (assessment) => assessment.model_name === 'model1_uci_ckd'
  );
  const savedCkdLabel =
    (latestSavedModel1?.result_data?.class_label as
      | 'CKD'
      | 'Non-CKD'
      | undefined) ?? null;

  const handleSaveAssignedDoctor = async (doctorName: string) => {
    if (!session?.accessToken) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const updated = await updatePatientDoctor(doctorName, session.accessToken);
    setPatientDashboard((prev) =>
      prev
        ? {
            ...prev,
            patient: {
              ...prev.patient,
              assigned_doctor_name: updated.assigned_doctor_name,
            },
          }
        : prev
    );
  };

  const handleRunFullAssessment = async (payload: FullAssessmentPayload) => {
    if (!session?.accessToken) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const response = await runFullAssessment(payload, session.accessToken);

    fetchPatientDashboard(session.accessToken)
      .then(setPatientDashboard)
      .catch(() => {});

    return response;
  };

  const handleDoctorNameUpdated = (newName: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, name: newName };
      saveSession(updated);
      return updated;
    });
  };

  const handleSaveFollowUp = (
    patientId: string,
    payload: {
      text: string;
      status: FollowUpStatus;
      nextVisit: string;
    }
  ) => {
    const newNote: MedicalNote = {
      id: `note-${Date.now()}`,
      date: new Date().toISOString(),
      doctorName:
        session?.role === 'doctor' ? session.name : 'Dr. Elena Rostova',
      status: payload.status,
      nextVisit: payload.nextVisit,
      text: payload.text,
    };

    setPatients((prev) =>
      prev.map((patient) => {
        if (patient.id !== patientId) return patient;

        return {
          ...patient,
          followUpStatus: payload.status,
          nextAppointment: payload.nextVisit || patient.nextAppointment,
          notes: [newNote, ...patient.notes],
        };
      })
    );
  };

  const handleAddAppointment = (
    item: Omit<AppointmentRecord, 'id' | 'status'>
  ) => {
    const record: AppointmentRecord = {
      ...item,
      id: `appt-${Date.now()}`,
      status: 'Confirmed',
    };

    setAppointments((prev) => [record, ...prev]);
  };

  const handleUpdateAppointmentStatus = (
    id: string,
    status: AppointmentStatus
  ) => {
    setAppointments((prev) =>
      prev.map((appointment) =>
        appointment.id === id ? { ...appointment, status } : appointment
      )
    );
  };

  const handleAddDialysisSession = (
    item: Omit<DialysisSession, 'id'>
  ) => {
    const record: DialysisSession = {
      ...item,
      id: `dial-${Date.now()}`,
    };

    setDialysisSessions((prev) => [record, ...prev]);
  };

  const handleToggleChecklist = (key: string) => {
    setDialysisChecklist((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div
      className={`min-h-screen flex flex-col ${
        activeView === 'home' || activeView === 'login'
          ? 'bg-[#F3F5F8]'
          : 'nephro-canvas'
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
            ckdStage={patientDashboard?.patient.ckd_stage ?? null}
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
            patientAge={patientDashboard?.patient.age ?? null}
            patientGender={patientDashboard?.patient.gender ?? null}
            patientDateOfBirth={patientDashboard?.patient.date_of_birth ?? null}
            displayName={session.name}
            assignedDoctorName={
              patientDashboard?.patient.assigned_doctor_name ?? null
            }
            savedCkdLabel={savedCkdLabel}
            doctorNotes={patientDashboard?.notes ?? []}
            onSaveAssignedDoctor={handleSaveAssignedDoctor}
            onRunFullAssessment={handleRunFullAssessment}
          />
        ) : session?.role === 'doctor' ? (
          <DoctorPortal
            accessToken={session.accessToken}
            doctorName={session.name}
            onDoctorNameUpdated={handleDoctorNameUpdated}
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
        <span>
          Informational screening tool · Does not replace a physician&apos;s
          judgment
        </span>
      </footer>
    </div>
  );
}