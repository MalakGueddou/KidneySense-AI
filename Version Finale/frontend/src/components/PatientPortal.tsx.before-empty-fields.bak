import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import type { LabInputs, PatientRecord } from '../types';
import type {
  DoctorNoteRecord,
  FullAssessmentPatientResponse,
  FullAssessmentPayload,
} from '../services/diagnosisApi';
import {
  LAB_PRESETS,
  UCI_24_FEATURES,
  UCI_24_GROUPS,
} from '../utils/kidneyEngine';

interface PatientPortalProps {
  patient: PatientRecord;
  displayName?: string;
  assignedDoctorName?: string | null;
  savedCkdLabel?: 'CKD' | 'Non-CKD' | null;
  doctorNotes?: DoctorNoteRecord[];
  onSaveAssignedDoctor: (doctorName: string) => Promise<void>;
  onRunFullAssessment: (
    payload: FullAssessmentPayload
  ) => Promise<FullAssessmentPatientResponse>;
}

type Draft = Record<string, string>;

function makeDraft(inputs: LabInputs): Draft {
  const draft: Draft = {};
  UCI_24_FEATURES.forEach((feature) => {
    const key = String(feature.key);
    const value = (inputs as unknown as Record<string, unknown>)[key];
    draft[key] = value == null ? '' : String(value);
  });
  return draft;
}

function formatNoteDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[#3C4854] block">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full h-11 px-3.5 rounded-xl bg-[#F7F9FA] border border-[#D8DFE4] text-sm text-[#1A242D] outline-none transition focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 cursor-pointer"
      >
        <option value="">Select...</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 'any',
  placeholder = 'Enter value',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  step?: string;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[#3C4854] block">{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="w-full h-11 px-3.5 rounded-xl bg-[#F7F9FA] border border-[#D8DFE4] text-sm text-[#1A242D] placeholder:text-[#98A4AE] outline-none transition focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 tabular-nums"
      />
    </label>
  );
}

const YES_NO_OPTIONS = [
  { value: '0', label: 'No' },
  { value: '1', label: 'Yes' },
];

const GENDER_OPTIONS = [
  { value: '0', label: 'Female' },
  { value: '1', label: 'Male' },
];

export function PatientPortal({
  patient,
  displayName,
  assignedDoctorName = null,
  savedCkdLabel = null,
  doctorNotes = [],
  onSaveAssignedDoctor,
  onRunFullAssessment,
}: PatientPortalProps) {
  const [doctorInput, setDoctorInput] = useState(assignedDoctorName ?? '');
  const [savingDoctor, setSavingDoctor] = useState(false);
  const [doctorSavedMessage, setDoctorSavedMessage] = useState('');

  const [draft, setDraft] = useState<Draft>(() =>
    makeDraft(LAB_PRESETS[0].inputs)
  );

  const [gender, setGender] = useState('0');
  const [egfr, setEgfr] = useState('');

  const [model2, setModel2] = useState({
    HistoryCHD: '0',
    HgbA1C: '',
    BMIBaseline: '',
    CholesterolBaseline: '',
    HistorySmoking: '0',
    ACEIARB: '0',
    months: '12',
  });

  const [model3, setModel3] = useState({
    acr_mg_g: '',
    hf: '0',
    cvd: '0',
  });

  const [resultLabel, setResultLabel] = useState<'CKD' | 'Non-CKD' | null>(
    savedCkdLabel
  );
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    if (assignedDoctorName !== undefined && assignedDoctorName !== null) {
      setDoctorInput(assignedDoctorName);
    }
  }, [assignedDoctorName]);

  useEffect(() => {
    if (savedCkdLabel && !resultLabel) {
      setResultLabel(savedCkdLabel);
    }
  }, [savedCkdLabel, resultLabel]);

  const updateLab = (key: string, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const handleSaveDoctorOnly = async () => {
    setError('');
    setDoctorSavedMessage('');
    setSavingDoctor(true);
    try {
      await onSaveAssignedDoctor(doctorInput.trim());
      setDoctorSavedMessage('Attending doctor saved successfully.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save attending doctor.'
      );
    } finally {
      setSavingDoctor(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setWarning('');
    setDoctorSavedMessage('');

    const missingUci = UCI_24_FEATURES.some(
      (feature) => (draft[String(feature.key)] ?? '').trim() === ''
    );
    const otherValues = [
      gender,
      egfr,
      ...Object.values(model2),
      ...Object.values(model3),
    ];

    if (missingUci || otherValues.some((value) => value.trim() === '')) {
      setError('Please complete all required fields before starting the analysis.');
      return;
    }

    for (const feature of UCI_24_FEATURES) {
      if (feature.kind === 'number') {
        const val = Number(draft[String(feature.key)]);
        if (!Number.isFinite(val)) {
          setError(`Please enter a valid number for ${feature.patientLabel}.`);
          return;
        }
      }
    }

    if (otherValues.map(Number).some((val) => !Number.isFinite(val))) {
      setError('Please enter valid numeric values in the clinical history fields.');
      return;
    }

    const num = (key: string) => Number(draft[key]);

    const payload: FullAssessmentPayload = {
      assigned_doctor_name: doctorInput.trim() || undefined,
      age: num('age'),
      bp: num('bloodPressure'),
      sg: num('sg'),
      al: num('al'),
      su: num('su'),
      bgr: num('bloodGlucose'),
      bu: num('urea'),
      sc: num('creatinine'),
      sod: num('sod'),
      pot: num('pot'),
      hemo: num('hemo'),
      pcv: num('pcv'),
      wc: num('wc'),
      rc: num('rc'),
      rbc: draft.rbc,
      pc: draft.pc,
      pcc: draft.pcc,
      ba: draft.ba,
      htn: draft.htn,
      dm: draft.dm,
      cad: draft.cad,
      appet: draft.appet,
      pe: draft.pe,
      ane: draft.ane,
      gender: Number(gender),
      egfr: Number(egfr),
      HistoryCHD: Number(model2.HistoryCHD),
      HgbA1C: Number(model2.HgbA1C),
      BMIBaseline: Number(model2.BMIBaseline),
      CholesterolBaseline: Number(model2.CholesterolBaseline),
      HistorySmoking: Number(model2.HistorySmoking),
      ACEIARB: Number(model2.ACEIARB),
      months: Number(model2.months),
      acr_mg_g: Number(model3.acr_mg_g),
      hf: Number(model3.hf),
      cvd: Number(model3.cvd),
    };

    setIsAnalyzing(true);
    try {
      const response = await onRunFullAssessment(payload);
      setResultLabel(response.class_label);

      if (!response.saved_all_models && response.warnings.length > 0) {
        setWarning(
          'Your CKD screening result is ready, though one background calculation for your doctor could not be saved.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The analysis could not be completed. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const isCkd = resultLabel === 'CKD';

  return (
    <div className="min-h-screen px-4 sm:px-6 lg:px-10 py-6 pb-20 animate-nephro-in">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <header className="rounded-2xl border border-[#D8E0E4] bg-white p-6 sm:p-7 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="rounded-xl bg-[#EEF4F7] p-3 text-[#1E4E68]">
                <Activity size={26} />
              </div>
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#1A242D]">
                  Kidney Health Assessment
                </h1>
                <p className="text-xs text-[#6B7782] mt-0.5">
                  Welcome, <strong className="text-[#1A242D]">{displayName || patient.name || 'Patient'}</strong>
                </p>
              </div>
            </div>

            {assignedDoctorName && (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#EEF4F7] border border-[#DCE5EA] px-3.5 py-1.5 text-xs font-semibold text-[#1E4E68]">
                <Stethoscope size={15} />
                <span>Attending Doctor: {assignedDoctorName}</span>
              </div>
            )}
          </div>

          <p className="mt-4 max-w-3xl text-xs sm:text-sm leading-relaxed text-[#5C6873]">
            Manage your attending doctor, review your kidney screening results,
            and complete your laboratory profile below.
          </p>
        </header>

        {/* 1. CASE EN PREMIER : ATTENDING DOCTOR */}
        <section className="rounded-2xl border border-[#D8E2E8] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-[#EEF4F7] p-2.5 text-[#1E4E68]">
                <Stethoscope size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1A242D]">
                  Attending Doctor
                </h2>
                <p className="text-xs text-[#6B7782]">
                  The physician who manages your kidney care and reviews your results
                </p>
              </div>
            </div>

            {doctorInput.trim() && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-[#EEF4F7] text-[#1E4E68] border border-[#D8E5EC]">
                <span>Assigned</span>
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1 space-y-1.5">
              <span className="text-xs font-medium text-[#3C4854] block">
                Doctor&apos;s Name or Email
              </span>
              <input
                type="text"
                value={doctorInput}
                onChange={(e) => {
                  setDoctorInput(e.target.value);
                  setDoctorSavedMessage('');
                }}
                placeholder="e.g. Dr. Elena Rostova or doctor@kidneysense.com"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F7F9FA] border border-[#D8DFE4] text-sm text-[#1A242D] placeholder:text-[#98A4AE] outline-none transition focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15"
              />
            </label>

            <button
              type="button"
              onClick={handleSaveDoctorOnly}
              disabled={savingDoctor}
              className="h-11 px-6 rounded-xl bg-[#1E4E68] hover:bg-[#163B50] text-white text-xs font-semibold tracking-wide transition cursor-pointer disabled:opacity-60 whitespace-nowrap shadow-sm"
            >
              {savingDoctor ? 'Saving...' : 'Save Doctor'}
            </button>
          </div>

          {doctorSavedMessage && (
            <p className="mt-2.5 text-xs font-medium text-[#275847] flex items-center gap-1.5">
              <CheckCircle2 size={14} />
              {doctorSavedMessage}
            </p>
          )}
        </section>

        {/* 2. CASE EN DEUXIÈME : RÉSULTAT CKD (SURBRILLANCE ROUGE / ALERTE SI CKD) */}
        {resultLabel && (
          <section
            className={`rounded-2xl border-2 p-6 shadow-sm transition-all ${
              isCkd
                ? 'border-[#E07A70] bg-[#FFF6F5] ring-2 ring-[#E07A70]/15'
                : 'border-[#439678] bg-[#F2FAF6] ring-2 ring-[#439678]/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className={`rounded-xl p-3 shadow-sm ${
                    isCkd
                      ? 'bg-[#E5483B] text-white'
                      : 'bg-[#2E7D64] text-white'
                  }`}
                >
                  {isCkd ? <AlertTriangle size={26} /> : <CheckCircle2 size={26} />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                        isCkd
                          ? 'bg-[#FBE2DF] text-[#8E281F]'
                          : 'bg-[#D7EFE4] text-[#1E5D49]'
                      }`}
                    >
                      {isCkd ? 'Medical Screening Alert' : 'Normal Screening'}
                    </span>
                  </div>
                  <h2
                    className={`text-2xl sm:text-3xl font-extrabold mt-1 tracking-tight ${
                      isCkd ? 'text-[#8E281F]' : 'text-[#1E5D49]'
                    }`}
                  >
                    {resultLabel}
                  </h2>
                </div>
              </div>

              <span
                className={`rounded-full px-4 py-2 text-xs sm:text-sm font-bold border shadow-sm ${
                  isCkd
                    ? 'bg-[#FBE2DF] text-[#8E281F] border-[#E59A93]'
                    : 'bg-[#D7EFE4] text-[#1E5D49] border-[#97D4B7]'
                }`}
              >
                {isCkd
                  ? 'CKD Detected — Consult Your Doctor'
                  : 'Non-CKD (No Disease Detected)'}
              </span>
            </div>

            <div
              className={`mt-4 pt-3.5 border-t text-xs leading-relaxed flex items-start gap-2 ${
                isCkd
                  ? 'border-[#F4C5C0] text-[#7A2A22]'
                  : 'border-[#BCE3D0] text-[#215E49]'
              }`}
            >
              <ShieldCheck size={16} className="mt-0.5 shrink-0" />
              <p>
                {isCkd
                  ? 'Chronic Kidney Disease markers detected based on your laboratory measurements. Please review these results with your attending doctor for comprehensive diagnosis and next steps.'
                  : 'No chronic kidney disease indicators detected from the current laboratory inputs. Continue routine checkups as scheduled.'}
              </p>
            </div>

            {warning && (
              <p className="mt-3 rounded-lg bg-[#FAF4E8] border border-[#E9DEC6] px-3 py-2 text-xs text-[#7A5420]">
                {warning}
              </p>
            )}
          </section>
        )}

        {/* 3. CASE EN TROISIÈME : DOCTOR'S NOTES (SURBRILLANCE BLEUE CLINIQUE) */}
        <section className="rounded-2xl border-2 border-[#9EC2D8] bg-[#F2F7FA] p-6 shadow-sm ring-2 ring-[#9EC2D8]/20">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D2E3ED]">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-[#1E4E68] p-2.5 text-white shadow-sm">
                <FileText size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1A242D]">
                  Doctor&apos;s Follow-up Notes
                </h2>
                <p className="text-xs text-[#526473]">
                  Direct observations and follow-up guidance recorded by your physician
                </p>
              </div>
            </div>

            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white text-[#1E4E68] border border-[#C5DAE5]">
              {doctorNotes.length} note(s)
            </span>
          </div>

          {doctorNotes.length === 0 ? (
            <div className="p-4 rounded-xl bg-white/70 border border-[#D5E4EC] text-center text-xs text-[#6B7782]">
              No medical notes recorded by your doctor yet. When your doctor leaves a note, it will appear highlighted here.
            </div>
          ) : (
            <div className="space-y-3">
              {doctorNotes.map((note) => (
                <div
                  key={note.id}
                  className="p-4 rounded-xl bg-white border border-[#CDDEE7] shadow-sm transition-all"
                >
                  <p className="whitespace-pre-wrap text-sm text-[#1A242D] leading-relaxed font-medium">
                    {note.note_text}
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-[#EDF3F7] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#60717F]">
                    <span>
                      Written by:{' '}
                      <strong className="text-[#1E4E68] font-bold">
                        {note.doctor_name || note.doctor_email || 'Doctor'}
                      </strong>
                    </span>
                    <span>
                      {note.created_at ? formatNoteDate(note.created_at) : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. FORMULAIRE D'ANALYSES MÉDICALES */}
        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          <div className="pb-1">
            <h2 className="text-lg font-bold text-[#1A242D]">
              Medical Analysis Form
            </h2>
            <p className="text-xs text-[#6B7782]">
              Fill out your laboratory values to run your kidney health assessment.
            </p>
          </div>

          {UCI_24_GROUPS.map((group) => {
            const features = UCI_24_FEATURES.filter(
              (feature) => feature.group === group.id
            );

            return (
              <section
                key={group.id}
                className="rounded-2xl border border-[#E2E7EB] bg-white p-5 sm:p-7 shadow-sm"
              >
                <h3 className="mb-4 text-base font-semibold text-[#1A242D]">
                  {group.title}
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {features.map((feature) => {
                    const key = String(feature.key);
                    const label = feature.unit
                      ? `${feature.patientLabel} (${feature.unit})`
                      : feature.patientLabel;

                    if (feature.kind === 'select' && feature.options) {
                      return (
                        <SelectField
                          key={key}
                          label={label}
                          value={draft[key] ?? ''}
                          onChange={(value) => updateLab(key, value)}
                          options={feature.options}
                        />
                      );
                    }

                    return (
                      <NumberField
                        key={key}
                        label={label}
                        value={draft[key] ?? ''}
                        onChange={(value) => updateLab(key, value)}
                        placeholder={feature.placeholder}
                      />
                    );
                  })}
                </div>
              </section>
            );
          })}

          <section className="rounded-2xl border border-[#E2E7EB] bg-white p-5 sm:p-7 shadow-sm">
            <h3 className="text-base font-semibold text-[#1A242D]">
              Clinical History &amp; Risk Profile
            </h3>
            <p className="mb-5 mt-1 text-xs text-[#6B7782]">
              Additional indicators used for longitudinal progression and risk analysis.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <SelectField
                label="Sex"
                value={gender}
                onChange={setGender}
                options={GENDER_OPTIONS}
              />
              <NumberField
                label="eGFR Baseline (mL/min/1.73m²)"
                value={egfr}
                onChange={setEgfr}
                placeholder="e.g. 75"
              />
              <NumberField
                label="Urine ACR (mg/g)"
                value={model3.acr_mg_g}
                onChange={(v) => setModel3((c) => ({ ...c, acr_mg_g: v }))}
                placeholder="e.g. 15"
              />
              <NumberField
                label="HbA1c (%)"
                value={model2.HgbA1C}
                onChange={(v) => setModel2((c) => ({ ...c, HgbA1C: v }))}
                placeholder="e.g. 5.6"
              />
              <NumberField
                label="BMI (kg/m²)"
                value={model2.BMIBaseline}
                onChange={(v) => setModel2((c) => ({ ...c, BMIBaseline: v }))}
                placeholder="e.g. 24.5"
              />
              <NumberField
                label="Total Cholesterol"
                value={model2.CholesterolBaseline}
                onChange={(v) =>
                  setModel2((c) => ({ ...c, CholesterolBaseline: v }))
                }
                placeholder="e.g. 4.8"
              />
              <SelectField
                label="History of Coronary Heart Disease (CHD)"
                value={model2.HistoryCHD}
                onChange={(v) => setModel2((c) => ({ ...c, HistoryCHD: v }))}
                options={YES_NO_OPTIONS}
              />
              <SelectField
                label="Smoking History"
                value={model2.HistorySmoking}
                onChange={(v) =>
                  setModel2((c) => ({ ...c, HistorySmoking: v }))
                }
                options={YES_NO_OPTIONS}
              />
              <SelectField
                label="ACEI / ARB Medication"
                value={model2.ACEIARB}
                onChange={(v) => setModel2((c) => ({ ...c, ACEIARB: v }))}
                options={YES_NO_OPTIONS}
              />
              <SelectField
                label="Heart Failure"
                value={model3.hf}
                onChange={(v) => setModel3((c) => ({ ...c, hf: v }))}
                options={YES_NO_OPTIONS}
              />
              <SelectField
                label="Cardiovascular Disease"
                value={model3.cvd}
                onChange={(v) => setModel3((c) => ({ ...c, cvd: v }))}
                options={YES_NO_OPTIONS}
              />
              <NumberField
                label="Prediction Horizon (months)"
                value={model2.months}
                onChange={(v) => setModel2((c) => ({ ...c, months: v }))}
                step="1"
              />
            </div>
          </section>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F7EEED] border border-[#DFCAC7] text-[#843631] text-xs">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={isAnalyzing}
            className="w-full h-12 rounded-xl bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-semibold tracking-wide shadow-[0_10px_24px_-10px_rgba(30,78,104,0.5)] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isAnalyzing ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Analyzing your health information...</span>
              </>
            ) : (
              <>
                <Activity size={18} />
                <span>Analyze My Health</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

export default PatientPortal;