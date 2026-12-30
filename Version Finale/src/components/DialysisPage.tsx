import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Plus, RefreshCw, X } from 'lucide-react';
import type {
  DialysisFeeling,
  DialysisModality,
  DialysisSession,
  PatientRecord,
  UserSession,
} from '../types';
import {
  createDialysisSession,
  fetchDialysisData,
  type DialysisEligiblePatient,
} from '../services/diagnosisApi';

interface DialysisPageProps {
  session: UserSession;
  patients: PatientRecord[];
  sessions: DialysisSession[];
  checklist: Record<string, boolean>;
  ckdStage?: string | null;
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
  checklist,
  ckdStage = null,
  onToggleChecklist,
  onAddSession,
}: DialysisPageProps) {
  const isDoctor = session.role === 'doctor';

  const [dbSessions, setDbSessions] = useState<DialysisSession[]>([]);
  const [dbPatients, setDbPatients] = useState<DialysisEligiblePatient[]>([]);
  const [resolvedStage, setResolvedStage] = useState<string | null>(ckdStage);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [tab, setTab] = useState<'sessions' | 'guide'>('sessions');
  const [showForm, setShowForm] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [modality, setModality] = useState<DialysisModality>('Hemodialysis');
  const [durationDraft, setDurationDraft] = useState<string>('');
  const [preWeightDraft, setPreWeightDraft] = useState<string>('');
  const [postWeightDraft, setPostWeightDraft] = useState<string>('');
  const [bpDraft, setBpDraft] = useState<string>('');
  const [feeling, setFeeling] = useState<DialysisFeeling>('Good');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const loadDialysis = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchDialysisData(session.accessToken);
      setDbSessions(data.sessions ?? []);
      setDbPatients(data.patients ?? []);
      if (data.ckd_stage) setResolvedStage(data.ckd_stage);

      if (data.patients?.length > 0) {
        const firstDialysis =
          data.patients.find((p) => p.needs_dialysis) ?? data.patients[0];
        setSelectedPatientId((prev) => prev || firstDialysis.id);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not load dialysis data.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDialysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.accessToken]);

  const dialysisPatients = useMemo(() => {
    const flagged = dbPatients.filter((p) => p.needs_dialysis);
    return flagged.length > 0 ? flagged : dbPatients;
  }, [dbPatients]);

  const visibleSessions = useMemo(() => {
    return [...dbSessions].sort((a, b) => b.date.localeCompare(a.date));
  }, [dbSessions]);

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

  const handleSubmit = async (e: FormEvent) => {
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

    if (isDoctor && !selectedPatientId) {
      setFormError('Please select a patient.');
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const created = await createDialysisSession(
        {
          patient_id: isDoctor ? Number(selectedPatientId) : undefined,
          date,
          modality,
          duration_hours: duration,
          pre_weight_kg: preW,
          post_weight_kg: postW,
          blood_pressure: Math.round(bp),
          feeling,
          notes: notes.trim(),
        },
        session.accessToken
      );

      setDbSessions((prev) => [created, ...prev]);
      onAddSession({
        patientId: created.patientId,
        patientName: created.patientName,
        date: created.date,
        modality: created.modality,
        durationHours: created.durationHours,
        preWeightKg: created.preWeightKg,
        postWeightKg: created.postWeightKg,
        bloodPressure: created.bloodPressure,
        feeling: created.feeling,
        notes: created.notes,
      });

      setDurationDraft('');
      setPreWeightDraft('');
      setPostWeightDraft('');
      setBpDraft('');
      setNotes('');
      setShowForm(false);
      setTab('sessions');
      setSavedMessage('Dialysis session saved to database.');
      window.setTimeout(() => setSavedMessage(null), 3500);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save dialysis session.'
      );
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    'w-full h-12 px-4 rounded-lg bg-[#F7F9FA] border border-[#D8DFE4] text-[15px] text-[#1A242D] placeholder:text-[#98A4AE] tabular-nums focus:outline-none focus:bg-white focus:border-[#1E4E68] transition-colors';

  if (loading) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-20">
        <div className="bg-white border border-[#E2E7EB] rounded-xl p-10 text-center">
          <RefreshCw className="w-6 h-6 mx-auto mb-3 text-[#1E4E68] animate-spin" />
          <p className="text-sm text-[#5C6873]">Loading dialysis records...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 animate-nephro-in">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[#1A242D]">
              Dialysis
            </h1>
            {!isDoctor && (
              <span className="inline-flex items-center rounded-full bg-[#F7EEED] border border-[#DFCAC7] px-3 py-0.5 text-xs font-semibold text-[#843631]">
                {resolvedStage ? `Stage ${resolvedStage} · ` : ''}Dialysis Care Active
              </span>
            )}
          </div>
          <p className="text-sm text-[#5C6873] mt-1">
            {isDoctor
              ? 'Session records and fluid balance for Stage 5 / ESRD patients receiving dialysis.'
              : 'Your treatment log, fluid removal tracking, and daily dialysis care guide.'}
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

      <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3 py-4 mb-6 border-y border-[#DFE5E9] tabular-nums">
        <div>
          <span className="text-xs text-[#6A7682] block">Sessions logged</span>
          <span className="text-xl font-semibold text-[#1A242D]">
            {visibleSessions.length}
          </span>
        </div>
        <div>
          <span className="text-xs text-[#6A7682] block">Average fluid removed</span>
          <span className="text-xl font-semibold text-[#1A242D]">
            {avgFluidRemoved} kg
          </span>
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

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E7EB] rounded-xl p-6 sm:p-7 mb-7"
        >
          <h2 className="text-base font-semibold text-[#1A242D] mb-5">
            Record a session
          </h2>

          <div className="flex flex-col gap-4 w-full">
            {isDoctor && (
              <label className="block">
                <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                  Patient (Stage 5 / Dialysis patients listed first)
                </span>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className={`${fieldClass} cursor-pointer`}
                >
                  {dialysisPatients.length === 0 ? (
                    <option value="">No registered patients yet</option>
                  ) : (
                    dbPatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.ckd_stage ? ` (Stage ${p.ckd_stage})` : ''}
                        {p.needs_dialysis ? ' — Needs Dialysis' : ''}
                      </option>
                    ))
                  )}
                </select>
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Date
              </span>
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
                onChange={(e) =>
                  handleNumberInput(setPreWeightDraft)(e.target.value)
                }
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
                onChange={(e) =>
                  handleNumberInput(setPostWeightDraft)(e.target.value)
                }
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
                onChange={(e) =>
                  handleNumberInput(setDurationDraft)(e.target.value)
                }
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

            {formError && (
              <p className="text-xs text-[#843631] font-medium">{formError}</p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-6 rounded-lg bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save session'}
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
              No dialysis sessions recorded yet. Click &ldquo;Log session&rdquo;
              above to record your first treatment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EBF0F3] text-[11px] font-medium text-[#6A7682]">
                    <th className="py-3.5 px-5 sm:px-6 font-medium">Date</th>
                    {isDoctor && (
                      <th className="py-3.5 px-4 font-medium">Patient</th>
                    )}
                    <th className="py-3.5 px-4 font-medium">Type</th>
                    <th className="py-3.5 px-4 font-medium">Weight</th>
                    <th className="py-3.5 px-4 font-medium">Fluid removed</th>
                    <th className="py-3.5 px-4 font-medium">BP</th>
                    <th className="py-3.5 px-5 sm:px-6 font-medium text-right">
                      Feeling
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF0F3] text-sm">
                  {visibleSessions.map((entry) => {
                    const removed = Math.max(
                      0,
                      entry.preWeightKg - entry.postWeightKg
                    );
                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-[#FAFBFB] transition-colors"
                      >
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
                          {entry.preWeightKg.toFixed(1)} →{' '}
                          {entry.postWeightKg.toFixed(1)} kg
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
              <h2 className="text-base font-semibold text-[#1A242D] mb-2">
                Hemodialysis
              </h2>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                A machine gently filters waste and extra water from your blood,
                then returns it to your body. Most people go three times a week
                for around three to four hours.
              </p>
              <p className="text-sm text-[#5C6873] leading-relaxed mt-3">
                Rest briefly afterwards, and tell your nurse right away if you
                feel dizzy or get muscle cramps.
              </p>
            </div>
            <div className="md:border-l md:border-[#EBF0F3] md:pl-8">
              <h2 className="text-base font-semibold text-[#1A242D] mb-2">
                Peritoneal dialysis
              </h2>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                Uses the lining of your abdomen and a gentle cleansing fluid to
                slowly remove waste at home — either during short daytime
                exchanges or overnight while you sleep.
              </p>
              <p className="text-sm text-[#5C6873] leading-relaxed mt-3">
                Wash your hands carefully and keep your supplies clean and dry
                before each exchange.
              </p>
            </div>
          </div>

          <div className="pt-7">
            <h3 className="text-sm font-semibold text-[#1A242D] mb-4">
              Daily care checklist
            </h3>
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