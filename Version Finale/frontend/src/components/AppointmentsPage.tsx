import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, X } from 'lucide-react';
import type {
  AppointmentRecord,
  AppointmentStatus,
  AppointmentType,
  PatientRecord,
  UserSession,
} from '../types';
import {
  createAppointment,
  fetchAppointmentsData,
  updateAppointmentStatus,
  type AppointmentPatientOption,
} from '../services/diagnosisApi';

interface AppointmentsPageProps {
  session: UserSession;
  patients: PatientRecord[];
  appointments: AppointmentRecord[];
  onAddAppointment: (item: Omit<AppointmentRecord, 'id' | 'status'>) => void;
  onUpdateStatus: (id: string, status: AppointmentStatus) => void;
}

const APPOINTMENT_TYPES: AppointmentType[] = [
  'Nephrology Checkup',
  'Lab Blood Panel',
  'Blood Pressure Review',
  'Dialysis Consult',
];

const DEFAULT_CLINICIANS = [
  'Dr. Elena Rostova',
  'Dr. Karim Benali',
  'Dr. Nadia Mansour',
];

const STATUS_TEXT_CLASS: Record<AppointmentStatus, string> = {
  Confirmed: 'text-[#275847]',
  Pending: 'text-[#7A5420]',
  Completed: 'text-[#1E4E68]',
  Cancelled: 'text-[#843631]',
};

const STATUS_DOT_CLASS: Record<AppointmentStatus, string> = {
  Confirmed: 'bg-[#3D7A64]',
  Pending: 'bg-[#B07D34]',
  Completed: 'bg-[#3D718C]',
  Cancelled: 'bg-[#A94E48]',
};

function formatDateParts(dateStr: string): {
  day: string;
  month: string;
  full: string;
} {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { day: dateStr, month: '', full: dateStr };
  }
  return {
    day: parsed.toLocaleDateString('en-GB', { day: '2-digit' }),
    month: parsed.toLocaleDateString('en-GB', { month: 'short' }),
    full: parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
}

export function AppointmentsPage({ session }: AppointmentsPageProps) {
  const isDoctor = session.role === 'doctor';

  const [dbAppointments, setDbAppointments] = useState<AppointmentRecord[]>([]);
  const [dbPatients, setDbPatients] = useState<AppointmentPatientOption[]>([]);
  const [dbDoctors, setDbDoctors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [tab, setTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming');
  const [showForm, setShowForm] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [type, setType] = useState<AppointmentType>('Nephrology Checkup');
  const [clinician, setClinician] = useState<string>(
    isDoctor && session.name ? session.name : DEFAULT_CLINICIANS[0]
  );
  const [date, setDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [time, setTime] = useState<string>('10:30');
  const [location, setLocation] = useState<string>('Renal Care Clinic, Room 204');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const loadAppointments = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchAppointmentsData(session.accessToken);
      setDbAppointments(data.appointments ?? []);
      setDbPatients(data.patients ?? []);

      const assignedDoc = data.patients?.[0]?.assigned_doctor_name;
      const mergedDoctors = Array.from(
        new Set(
          [
            ...(data.doctors ?? []),
            ...(assignedDoc ? [assignedDoc] : []),
            ...DEFAULT_CLINICIANS,
          ].filter(Boolean)
        )
      );
      setDbDoctors(mergedDoctors);

      if (data.patients?.length > 0) {
        setSelectedPatientId((prev) => prev || data.patients[0].id);
      }

      if (!isDoctor && assignedDoc) {
        setClinician(assignedDoc);
      } else if (isDoctor && session.name) {
        setClinician(session.name);
      } else if (mergedDoctors.length > 0) {
        setClinician((prev) => prev || mergedDoctors[0]);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not load appointments.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAppointments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.accessToken]);

  const clinicianOptions = useMemo(() => {
    return dbDoctors.length > 0 ? dbDoctors : DEFAULT_CLINICIANS;
  }, [dbDoctors]);

  const scopedAppointments = useMemo(() => {
    return [...dbAppointments].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    );
  }, [dbAppointments]);

  const visibleAppointments = useMemo(() => {
    if (tab === 'upcoming') {
      return scopedAppointments.filter(
        (a) => a.status === 'Confirmed' || a.status === 'Pending'
      );
    }
    if (tab === 'past') {
      return scopedAppointments.filter((a) => a.status === 'Completed');
    }
    return scopedAppointments.filter((a) => a.status === 'Cancelled');
  }, [scopedAppointments, tab]);

  const upcomingCount = scopedAppointments.filter(
    (a) => a.status === 'Confirmed' || a.status === 'Pending'
  ).length;
  const pastCount = scopedAppointments.filter(
    (a) => a.status === 'Completed'
  ).length;
  const cancelledCount = scopedAppointments.filter(
    (a) => a.status === 'Cancelled'
  ).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!date.trim() || !time.trim()) {
      setFormError('Please choose both a date and a time.');
      return;
    }

    if (isDoctor && !selectedPatientId) {
      setFormError('Please select a patient.');
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const created = await createAppointment(
        {
          patient_id: isDoctor ? Number(selectedPatientId) : undefined,
          clinician,
          type,
          date,
          time,
          location: location.trim() || 'Renal Care Clinic, Room 204',
          notes: notes.trim(),
        },
        session.accessToken
      );

      setDbAppointments((prev) => [created, ...prev]);
      setNotes('');
      setShowForm(false);
      setTab('upcoming');
      setSavedMessage(
        isDoctor
          ? 'Appointment scheduled and saved.'
          : 'Appointment request submitted and saved.'
      );
      window.setTimeout(() => setSavedMessage(null), 3500);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save appointment.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: AppointmentStatus) => {
    try {
      const updated = await updateAppointmentStatus(
        id,
        status,
        session.accessToken
      );
      setDbAppointments((prev) =>
        prev.map((a) => (a.id === id ? updated : a))
      );
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not update status.'
      );
    }
  };

  const fieldClass =
    'w-full h-11 px-3.5 rounded-lg bg-[#F7F9FA] border border-[#D8DFE4] text-sm text-[#1A242D] placeholder:text-[#98A4AE] focus:outline-none focus:bg-white focus:border-[#1E4E68] transition-colors';

  if (loading) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-20">
        <div className="bg-white border border-[#E2E7EB] rounded-xl p-10 text-center">
          <RefreshCw className="w-6 h-6 mx-auto mb-3 text-[#1E4E68] animate-spin" />
          <p className="text-sm text-[#5C6873]">Loading appointments...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 animate-nephro-in">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[#1A242D]">
            Appointments
          </h1>
          <p className="text-sm text-[#5C6873] mt-1">
            {isDoctor
              ? 'View and schedule clinic visits for your patients.'
              : 'Keep track of your upcoming kidney checkups and lab visits.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowForm((v) => !v);
          }}
          className="h-10 px-5 rounded-lg bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-medium transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>
            {showForm
              ? 'Close'
              : isDoctor
                ? 'Schedule visit'
                : 'Book appointment'}
          </span>
        </button>
      </div>

      {loadError && (
        <div className="mb-5 py-3 px-4 rounded-lg bg-[#F7EEED] border border-[#DFCAC7] text-[#843631] text-sm">
          {loadError}
        </div>
      )}

      {savedMessage && (
        <div className="mb-5 py-2.5 px-4 rounded-lg bg-[#EEF4F1] text-[#275847] text-sm">
          {savedMessage}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E7EB] rounded-xl p-6 sm:p-7 mb-7"
        >
          <h2 className="text-base font-semibold text-[#1A242D] mb-5">
            {isDoctor ? 'New clinic appointment' : 'Book a visit'}
          </h2>

          <div className="flex flex-col gap-4 max-w-md">
            {isDoctor && (
              <label className="block">
                <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                  Patient
                </span>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className={`${fieldClass} cursor-pointer`}
                >
                  {dbPatients.length === 0 ? (
                    <option value="">No registered patients yet</option>
                  ) : (
                    dbPatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))
                  )}
                </select>
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Reason for visit
              </span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AppointmentType)}
                className={`${fieldClass} cursor-pointer`}
              >
                {APPOINTMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Doctor
              </span>
              <select
                value={clinician}
                onChange={(e) => setClinician(e.target.value)}
                className={`${fieldClass} cursor-pointer`}
              >
                {clinicianOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Time
              </span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Location
              </span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Note (optional)
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any questions or symptoms to mention"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8DFE4] text-sm text-[#1A242D] placeholder:text-[#98A4AE] focus:outline-none focus:bg-white focus:border-[#1E4E68] transition-colors resize-none"
              />
            </label>

            {formError && (
              <p className="text-xs text-[#843631] font-medium">{formError}</p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-6 rounded-lg bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save appointment'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="h-10 px-4 text-sm text-[#5C6873] hover:text-[#1A242D] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex items-center gap-7 border-b border-[#DFE5E9] mb-1">
        {(
          [
            { id: 'upcoming', label: 'Upcoming', count: upcomingCount },
            { id: 'past', label: 'Completed', count: pastCount },
            { id: 'cancelled', label: 'Cancelled', count: cancelledCount },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pb-3 text-sm transition-colors border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[#1E4E68] text-[#1A242D] font-semibold'
                  : 'border-transparent text-[#6A7682] hover:text-[#1A242D]'
              }`}
            >
              {item.label}
              <span className="ml-1.5 text-xs text-[#87939E] tabular-nums">
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      <section className="bg-white border border-[#E2E7EB] border-t-0 rounded-b-xl overflow-hidden">
        {visibleAppointments.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#6A7682]">
            No {tab} appointments.
          </div>
        ) : (
          <ul className="divide-y divide-[#EBF0F3]">
            {visibleAppointments.map((appt) => {
              const d = formatDateParts(appt.date);
              return (
                <li
                  key={appt.id}
                  className="px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-7"
                >
                  <div className="sm:w-20 shrink-0 tabular-nums">
                    <div className="text-lg font-semibold text-[#1A242D] leading-tight">
                      {d.day} {d.month}
                    </div>
                    <div className="text-xs text-[#6A7682] mt-0.5">
                      {appt.time}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="text-[15px] font-semibold text-[#1A242D]">
                      {appt.type}
                    </h3>
                    <p className="text-sm text-[#4D5A66] mt-0.5">
                      {isDoctor
                        ? `${appt.patientName} · ${appt.clinician}`
                        : appt.clinician}
                    </p>
                    <p className="text-xs text-[#737F8B] mt-1">
                      {appt.location}
                    </p>
                    {appt.notes && (
                      <p className="text-xs text-[#5C6873] leading-relaxed mt-2">
                        {appt.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${STATUS_TEXT_CLASS[appt.status]}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT_CLASS[appt.status]}`}
                      />
                      {appt.status}
                    </span>

                    {(appt.status === 'Confirmed' ||
                      appt.status === 'Pending') && (
                      <div className="flex items-center gap-4 text-xs mt-1">
                        {isDoctor && appt.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleStatusChange(appt.id, 'Confirmed')
                            }
                            className="text-[#275847] hover:underline font-medium cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        {isDoctor && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleStatusChange(appt.id, 'Completed')
                            }
                            className="text-[#1E4E68] hover:underline font-medium cursor-pointer"
                          >
                            Mark done
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void handleStatusChange(appt.id, 'Cancelled')
                          }
                          className="text-[#843631] hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!isDoctor && (
        <div className="mt-8 pt-6 border-t border-[#E1E7EB] grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs text-[#5C6873]">
          <div>
            <div className="font-semibold text-[#1A242D] mb-1">
              Bring your papers
            </div>
            <p className="leading-relaxed">
              Recent lab results and a list of medicines you take regularly.
            </p>
          </div>
          <div>
            <div className="font-semibold text-[#1A242D] mb-1">
              Home blood pressure
            </div>
            <p className="leading-relaxed">
              If you check your pressure at home, jot down a few recent
              readings.
            </p>
          </div>
          <div>
            <div className="font-semibold text-[#1A242D] mb-1">
              Need to change?
            </div>
            <p className="leading-relaxed">
              Cancel anytime above and book another day that works better for
              you.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}