import { useMemo, useState, type FormEvent } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type {
  DialysisFeeling,
  DialysisModality,
  DialysisSession,
  PatientRecord,
  UserSession,
} from '../types';

interface DialysisPageProps {
  session: UserSession;
  patients: PatientRecord[];
  sessions: DialysisSession[];
  checklist: Record<string, boolean>;
  onToggleChecklist: (key: string) => void;
  onAddSession: (item: Omit<DialysisSession, 'id'>) => void;
}

const CHECKLIST_ITEMS = [
  { key: 'weight', label: 'Weigh yourself at the same time each morning.' },
  { key: 'salt', label: 'Limit salty foods to reduce thirst and fluid build-up.' },
  { key: 'access', label: 'Check your access site daily for redness, warmth, or swelling.' },
  { key: 'bp', label: 'Take a calm resting blood pressure reading before each session.' },
];

const FEELING_COLOR: Record<DialysisFeeling, string> = {
  Good: 'text-[#275847]',
  Tired: 'text-[#7A5420]',
  Lightheaded: 'text-[#7A5420]',
  Cramps: 'text-[#843631]',
};

function formatDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function DialysisPage({
  session,
  patients,
  sessions,
  checklist,
  onToggleChecklist,
  onAddSession,
}: DialysisPageProps) {
  const isDoctor = session.role === 'doctor';
  const activePatient = patients[0];
  const dialysisPatients = useMemo(
    () =>
      patients.filter((p) => {
        const latest = p.assessments[p.assessments.length - 1];
        return p.dialysisSessions > 0 || latest?.stage === 'G4' || latest?.stage === 'G5';
      }),
    [patients]
  );

  const [tab, setTab] = useState<'sessions' | 'guide'>('sessions');
  const [showForm, setShowForm] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    dialysisPatients[0]?.id ?? activePatient?.id ?? ''
  );
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [modality, setModality] = useState<DialysisModality>('Hemodialysis');
  const [durationDraft, setDurationDraft] = useState<string>('');
  const [preWeightDraft, setPreWeightDraft] = useState<string>('');
  const [postWeightDraft, setPostWeightDraft] = useState<string>('');
  const [bpDraft, setBpDraft] = useState<string>('');
  const [feeling, setFeeling] = useState<DialysisFeeling>('Good');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const visibleSessions = useMemo(() => {
    const base = isDoctor
      ? sessions
      : sessions.filter((s) => s.patientId === activePatient?.id);
    return [...base].sort((a, b) => b.date.localeCompare(a.date));
  }, [sessions, isDoctor, activePatient?.id]);

  const latest = visibleSessions[0];
  const avgFluidRemoved = useMemo(() => {
    if (visibleSessions.length === 0) return 0;
    const total = visibleSessions.reduce(
      (sum, s) => sum + Math.max(0, s.preWeightKg - s.postWeightKg),
      0
    );
    return Number((total / visibleSessions.length).toFixed(1));
  }, [visibleSessions]);

  const handleNumberInput = (setter: (v: string) => void) => (raw: string) => {
    if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
      setter(raw);
      setFormError(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const duration = parseFloat(durationDraft);
    const preW = parseFloat(preWeightDraft);
    const postW = parseFloat(postWeightDraft);
    const bp = parseFloat(bpDraft);

    if (
      !date ||
      !Number.isFinite(duration) ||
      !Number.isFinite(preW) ||
      !Number.isFinite(postW) ||
      !Number.isFinite(bp)
    ) {
      setFormError('Please enter duration, weights before and after, and blood pressure.');
      return;
    }

    const chosenPatient = isDoctor
      ? patients.find((p) => p.id === selectedPatientId) ?? dialysisPatients[0] ?? activePatient
      : activePatient;

    if (!chosenPatient) return;

    onAddSession({
      patientId: chosenPatient.id,
      patientName: isDoctor ? chosenPatient.name : session.name || chosenPatient.name,
      date,
      modality,
      durationHours: duration,
      preWeightKg: preW,
      postWeightKg: postW,
      bloodPressure: Math.round(bp),
      feeling,
      notes: notes.trim(),
    });

    setDurationDraft('');
    setPreWeightDraft('');
    setPostWeightDraft('');
    setBpDraft('');
    setNotes('');
    setFormError(null);
    setShowForm(false);
    setTab('sessions');
    setSavedMessage('Session saved.');
    window.setTimeout(() => setSavedMessage(null), 3500);
  };

  const fieldClass =
    'w-full h-12 px-4 rounded-lg bg-[#F7F9FA] border border-[#D8DFE4] text-[15px] text-[#1A242D] placeholder:text-[#98A4AE] tabular-nums focus:outline-none focus:bg-white focus:border-[#1E4E68] transition-colors';

  return (
    <main className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 animate-nephro-in">
      {/* Calm editorial header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[#1A242D]">Dialysis</h1>
          <p className="text-sm text-[#5C6873] mt-1">
            {isDoctor
              ? 'Session records and fluid balance for patients receiving dialysis.'
              : 'Your treatment log and plain-language care notes.'}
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
          <span>{showForm ? 'Close' : 'Log session'}</span>
        </button>
      </div>

      {savedMessage && (
        <div className="mb-5 py-2.5 px-4 rounded-lg bg-[#EEF4F1] text-[#275847] text-sm">
          {savedMessage}
        </div>
      )}

      {/* Clean horizontal summary line (no boxed KPI tiles) */}
      <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3 py-4 mb-6 border-y border-[#DFE5E9] tabular-nums">
        <div>
          <span className="text-xs text-[#6A7682] block">Sessions logged</span>
          <span className="text-xl font-semibold text-[#1A242D]">{visibleSessions.length}</span>
        </div>
        <div>
          <span className="text-xs text-[#6A7682] block">Average fluid removed</span>
          <span className="text-xl font-semibold text-[#1A242D]">{avgFluidRemoved} kg</span>
        </div>
        {latest && (
          <div>
            <span className="text-xs text-[#6A7682] block">Last blood pressure</span>
            <span className="text-xl font-semibold text-[#1A242D]">
              {latest.bloodPressure}{' '}
              <span className="text-xs font-normal text-[#6A7682]">mmHg</span>
            </span>
          </div>
        )}
      </div>

      {/* Collapsible single-column form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E7EB] rounded-xl p-6 sm:p-7 mb-7"
        >
          <h2 className="text-base font-semibold text-[#1A242D] mb-5">Record a session</h2>

          <div className="flex flex-col gap-4 w-full">
            {isDoctor && (
              <label className="block">
                <span className="text-xs font-medium text-[#3C4854] block mb-1.5">Patient</span>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className={`${fieldClass} cursor-pointer`}
                >
                  {(dialysisPatients.length > 0 ? dialysisPatients : patients).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Treatment type
              </span>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as DialysisModality)}
                className={`${fieldClass} cursor-pointer`}
              >
                <option value="Hemodialysis">Hemodialysis</option>
                <option value="Peritoneal Dialysis">Peritoneal Dialysis</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Weight before session (kg)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 72.5"
                value={preWeightDraft}
                onChange={(e) => handleNumberInput(setPreWeightDraft)(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Weight after session (kg)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 70.8"
                value={postWeightDraft}
                onChange={(e) => handleNumberInput(setPostWeightDraft)(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Length of session (hours)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 4"
                value={durationDraft}
                onChange={(e) => handleNumberInput(setDurationDraft)(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Blood pressure (mmHg)
              </span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="e.g. 124"
                value={bpDraft}
                onChange={(e) => handleNumberInput(setBpDraft)(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                How did you feel afterwards?
              </span>
              <select
                value={feeling}
                onChange={(e) => setFeeling(e.target.value as DialysisFeeling)}
                className={`${fieldClass} cursor-pointer`}
              >
                <option value="Good">Good</option>
                <option value="Tired">Tired</option>
                <option value="Lightheaded">Lightheaded</option>
                <option value="Cramps">Cramps</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Note (optional)
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything to tell your nurse or doctor"
                className="w-full px-4 py-3 rounded-lg bg-[#F7F9FA] border border-[#D8DFE4] text-[15px] text-[#1A242D] placeholder:text-[#98A4AE] focus:outline-none focus:bg-white focus:border-[#1E4E68] transition-colors resize-none"
              />
            </label>

            {formError && <p className="text-xs text-[#843631] font-medium">{formError}</p>}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                className="h-10 px-6 rounded-lg bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Save session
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

      {/* Simple underline tabs */}
      <div className="flex items-center gap-7 border-b border-[#DFE5E9] mb-1">
        {(
          [
            { id: 'sessions', label: 'Session history' },
            { id: 'guide', label: 'Care guide' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pb-3 text-sm transition-colors border-b-2 -mb-px cursor-pointer ${
                active
                  ? 'border-[#1E4E68] text-[#1A242D] font-semibold'
                  : 'border-transparent text-[#6A7682] hover:text-[#1A242D]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'sessions' ? (
        <section className="bg-white border border-[#E2E7EB] border-t-0 rounded-b-xl overflow-hidden">
          {visibleSessions.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#6A7682]">
              No dialysis sessions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EBF0F3] text-[11px] font-medium text-[#6A7682]">
                    <th className="py-3.5 px-5 sm:px-6 font-medium">Date</th>
                    {isDoctor && <th className="py-3.5 px-4 font-medium">Patient</th>}
                    <th className="py-3.5 px-4 font-medium">Type</th>
                    <th className="py-3.5 px-4 font-medium">Weight</th>
                    <th className="py-3.5 px-4 font-medium">Fluid removed</th>
                    <th className="py-3.5 px-4 font-medium">BP</th>
                    <th className="py-3.5 px-5 sm:px-6 font-medium text-right">Feeling</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF0F3] text-sm">
                  {visibleSessions.map((entry) => {
                    const removed = Math.max(0, entry.preWeightKg - entry.postWeightKg);
                    return (
                      <tr key={entry.id} className="hover:bg-[#FAFBFB] transition-colors">
                        <td className="py-4 px-5 sm:px-6 whitespace-nowrap tabular-nums text-[#1A242D] font-medium">
                          {formatDate(entry.date)}
                        </td>
                        {isDoctor && (
                          <td className="py-4 px-4 whitespace-nowrap text-[#3C4854]">
                            {entry.patientName}
                          </td>
                        )}
                        <td className="py-4 px-4 whitespace-nowrap text-[#5C6873]">
                          {entry.modality}
                          <span className="text-xs text-[#8A96A1] ml-1.5 tabular-nums">
                            {entry.durationHours}h
                          </span>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap tabular-nums text-[#3C4854]">
                          {entry.preWeightKg.toFixed(1)} → {entry.postWeightKg.toFixed(1)} kg
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap tabular-nums font-medium text-[#1A242D]">
                          {removed.toFixed(1)} kg
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap tabular-nums text-[#3C4854]">
                          {entry.bloodPressure}
                        </td>
                        <td
                          className={`py-4 px-5 sm:px-6 whitespace-nowrap text-right text-xs font-medium ${FEELING_COLOR[entry.feeling]}`}
                        >
                          {entry.feeling}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white border border-[#E2E7EB] border-t-0 rounded-b-xl p-6 sm:p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-8 border-b border-[#EBF0F3]">
            <div>
              <h2 className="text-base font-semibold text-[#1A242D] mb-2">Hemodialysis</h2>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                A machine gently filters waste and extra water from your blood, then returns it to
                your body. Most people go three times a week for around three to four hours.
              </p>
              <p className="text-sm text-[#5C6873] leading-relaxed mt-3">
                Rest briefly afterwards, and tell your nurse right away if you feel dizzy or get
                muscle cramps.
              </p>
            </div>
            <div className="md:border-l md:border-[#EBF0F3] md:pl-8">
              <h2 className="text-base font-semibold text-[#1A242D] mb-2">Peritoneal dialysis</h2>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                Uses the lining of your abdomen and a gentle cleansing fluid to slowly remove waste
                at home — either during short daytime exchanges or overnight while you sleep.
              </p>
              <p className="text-sm text-[#5C6873] leading-relaxed mt-3">
                Wash your hands carefully and keep your supplies clean and dry before each exchange.
              </p>
            </div>
          </div>

          <div className="pt-7">
            <h3 className="text-sm font-semibold text-[#1A242D] mb-4">Daily care checklist</h3>
            <ul className="divide-y divide-[#F0F4F6]">
              {CHECKLIST_ITEMS.map((item) => {
                const done = Boolean(checklist[item.key]);
                return (
                  <li key={item.key} className="py-3">
                    <button
                      type="button"
                      onClick={() => onToggleChecklist(item.key)}
                      className="w-full flex items-center gap-3 text-left cursor-pointer group"
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-[#275847] border-[#275847] text-white'
                            : 'bg-white border-[#C5CFD6] group-hover:border-[#1E4E68]'
                        }`}
                      >
                        {done && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`text-sm ${
                          done ? 'text-[#87939E] line-through' : 'text-[#3C4854]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </main>
  );
}
