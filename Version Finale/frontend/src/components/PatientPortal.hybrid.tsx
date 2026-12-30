import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ShieldAlert,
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
  estimateSerumAlbumin,
  urineAlbuminToAcr,
} from '../utils/kidneyEngine';

import {
  KidneyAnatomyHero,
  KidneyAnatomyHeroEmpty,
} from './KidneyAnatomyHero';
import { BalanceIndexGauge, FiltrationBarChart } from './DashboardCharts';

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

/** String-backed draft for all 24 UCI CKD features so numeric inputs can be fully cleared */
type LabDraft = Record<string, string>;

function toDraft(inputs: LabInputs): LabDraft {
  const draft: LabDraft = {};
  for (const meta of UCI_24_FEATURES) {
    const val = inputs[meta.key];
    if (meta.key === 'sg' && typeof val === 'number') {
      draft[meta.key] = val.toFixed(3);
    } else {
      draft[meta.key] = String(val ?? '');
    }
  }
  return draft;
}

function createEmptyDraft(): LabDraft {
  const draft: LabDraft = {};

  for (const meta of UCI_24_FEATURES) {
    draft[meta.key] = '';
  }

  return draft;
}

export function PatientPortal({
  patient,
  displayName,
  assignedDoctorName,
  savedCkdLabel,
  doctorNotes = [],
  onSaveAssignedDoctor,
  onRunFullAssessment,
}: PatientPortalProps) {
  const firstName = (displayName || patient.name).split(' ')[0];
  const latestAssessment = patient.assessments[patient.assessments.length - 1];

  const [draft, setDraft] = useState<LabDraft>(() =>
    latestAssessment ? toDraft(latestAssessment.inputs) : createEmptyDraft()
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>(
    latestAssessment?.id ?? ''
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [justAnalyzed, setJustAnalyzed] = useState(false);
  const [showNumberDetails, setShowNumberDetails] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const activePrediction = useMemo(() => {
    return (
      patient.assessments.find((a) => a.id === selectedAssessmentId) ??
      patient.assessments[patient.assessments.length - 1]
    );
  }, [patient.assessments, selectedAssessmentId]);

  const egfrHistory = useMemo(
    () => patient.assessments.map((a) => a.egfr),
    [patient.assessments]
  );

  const filledCount = useMemo(() => {
    return UCI_24_FEATURES.reduce((count, meta) => {
      const val = draft[meta.key];
      return val && val.trim() !== '' ? count + 1 : count;
    }, 0);
  }, [draft]);

  const riskStyle = getRiskStyle(activePrediction.riskLevel);

  const handleFieldChange = (key: string, kind: 'number' | 'select', raw: string) => {
    setFormError(null);
    if (kind === 'select') {
      setDraft((prev) => ({ ...prev, [key]: raw }));
      return;
    }
    if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
      setDraft((prev) => ({ ...prev, [key]: raw }));
    }
  };

  const handleApplyPreset = (inputs: LabInputs) => {
    setDraft(toDraft(inputs));
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    for (const meta of UCI_24_FEATURES) {
      const raw = draft[meta.key];
      if (!raw || raw.trim() === '') {
        setFormError(`Please enter a value for ${meta.patientLabel}.`);
        return;
      }
      if (meta.kind === 'number' && !Number.isFinite(parseFloat(raw))) {
        setFormError(`Please enter a valid number for ${meta.patientLabel}.`);
        return;
      }
    }

    const urineAl = parseInt(draft.al, 10) || 0;

    const parsedInputs: LabInputs = {
      age: parseFloat(draft.age),
      bloodPressure: parseFloat(draft.bloodPressure),
      sg: parseFloat(draft.sg),
      al: urineAl,
      su: parseInt(draft.su, 10) || 0,
      rbc: draft.rbc as LabInputs['rbc'],
      pc: draft.pc as LabInputs['pc'],
      pcc: draft.pcc as LabInputs['pcc'],
      ba: draft.ba as LabInputs['ba'],
      bloodGlucose: parseFloat(draft.bloodGlucose),
      urea: parseFloat(draft.urea),
      creatinine: parseFloat(draft.creatinine),
      sod: parseFloat(draft.sod),
      pot: parseFloat(draft.pot),
      hemo: parseFloat(draft.hemo),
      pcv: parseFloat(draft.pcv),
      wc: parseFloat(draft.wc),
      rc: parseFloat(draft.rc),
      htn: draft.htn as LabInputs['htn'],
      dm: draft.dm as LabInputs['dm'],
      cad: draft.cad as LabInputs['cad'],
      appet: draft.appet as LabInputs['appet'],
      pe: draft.pe as LabInputs['pe'],
      ane: draft.ane as LabInputs['ane'],
      // Derived helpers kept automatically consistent for eGFR / KFRE / display
      albumin: estimateSerumAlbumin(urineAl),
      acr: urineAlbuminToAcr(urineAl),
      sex: patient.sex,
    };

    setFormError(null);
    setIsAnalyzing(true);
    try {
      const result = await onRunAnalysis(parsedInputs);
      setSelectedAssessmentId(result.id);
      setJustAnalyzed(true);
      window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
      window.setTimeout(() => setJustAnalyzed(false), 3200);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const RiskIcon =
    activePrediction.riskLevel === 'High Risk'
      ? ShieldAlert
      : activePrediction.riskLevel === 'Moderate Risk'
        ? AlertTriangle
        : ShieldCheck;

  const diseaseStatus =
    activePrediction.riskLevel === 'Low Risk'
      ? {
          verdictShort: 'No CKD',
          bannerTitle: 'No signs of CKD detected',
          bannerTone: 'bg-[#EEF4F1] border-[#C5D7CF]',
          iconWrap: 'bg-[#DCE8E2] text-[#275847]',
          labelTone: 'text-[#275847]',
        }
      : activePrediction.riskLevel === 'Moderate Risk'
        ? {
            verdictShort: 'Possible CKD',
            bannerTitle: 'Possible early signs of CKD',
            bannerTone: 'bg-[#F7F2E8] border-[#E1D3B9]',
            iconWrap: 'bg-[#EAE0CC] text-[#7A5420]',
            labelTone: 'text-[#7A5420]',
          }
        : {
            verdictShort: 'CKD likely',
            bannerTitle: 'Strong signs of CKD detected',
            bannerTone: 'bg-[#F7EEED] border-[#DFCAC7]',
            iconWrap: 'bg-[#ECDAD7] text-[#843631]',
            labelTone: 'text-[#843631]',
          };

  const inputClass =
    'w-full h-10 px-3 rounded-lg bg-[#F6F8F9] border border-[#DCE2E6] text-sm font-medium text-[#1A242D] placeholder:text-[#9AA6B0] tabular-nums focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/12 transition-all';

  return (
    <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 pt-2 animate-nephro-in">
      {/* SECTION 1 — Frameless hero directly on page background */}
      <section className="px-2 sm:px-4 pt-2 pb-8 mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex items-center justify-center">
            <KidneyAnatomyHeroEmpty />
          </div>

          <div className="lg:col-span-6 flex flex-col items-start">
            <h1 className="text-4xl sm:text-[46px] lg:text-[54px] font-semibold tracking-[-0.03em] text-[#1A242D] leading-[1.06]">
              Welcome, {firstName}
              <span className="text-[#1E4E68]">.</span>
            </h1>

            <p className="text-sm sm:text-[15px] text-[#5C6873] leading-relaxed mt-3.5 max-w-sm">
              Enter your 24 lab results below to check for signs of Chronic Kidney Disease (CKD). Your values are automatically shared with your doctor.
            </p>

            <button
              type="button"
              onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="mt-6 h-11 px-6 rounded-full bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Enter Lab Results</span>
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 2 — Grouped 24-Input Lab Form + Sticky CKD Result */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: All 24 UCI CKD Inputs grouped cleanly */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="lg:col-span-7 nephro-card p-6 sm:p-7 scroll-mt-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4 border-b border-[#E6ECEF]">
            <div>
              <h2 className="text-lg font-semibold text-[#1A242D]">Lab Results</h2>
              <p className="text-xs text-[#6B7782] mt-0.5">
                Complete panel · {filledCount} / {UCI_24_FEATURES.length} filled
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-[#87939E]">Try example:</span>
              {LAB_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleApplyPreset(preset.inputs)}
                  className="text-[#1E4E68] hover:underline font-medium cursor-pointer whitespace-nowrap"
                >
                  {preset.label.replace(' Example', '')}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#EAEFF1]">
            {UCI_24_GROUPS.map((group) => {
              const fields = UCI_24_FEATURES.filter((f) => f.group === group.id);
              return (
                <div key={group.id} className="py-5 first:pt-5 last:pb-2">
                  <div className="flex items-baseline justify-between mb-3.5">
                    <h3 className="text-sm font-semibold text-[#1A242D]">{group.title}</h3>
                    <span className="text-xs text-[#87939E] tabular-nums">
                      {group.count} inputs
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5">
                    {fields.map((meta) => (
                      <label key={meta.key} className="block">
                        <span className="flex items-baseline justify-between gap-2 mb-1">
                          <span className="text-xs font-medium text-[#3C4854]">
                            {meta.patientLabel}
                            {meta.unit ? (
                              <span className="text-[#87939E] font-normal"> ({meta.unit})</span>
                            ) : null}
                          </span>
                          {meta.normalHint && (
                            <span className="text-[11px] text-[#87939E] shrink-0">
                              {meta.normalHint}
                            </span>
                          )}
                        </span>

                        {meta.kind === 'select' ? (
                          <select
                            value={draft[meta.key] ?? ''}
                            onChange={(e) => handleFieldChange(meta.key, 'select', e.target.value)}
                            className={`${inputClass} cursor-pointer`}
                          >
                            {meta.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            inputMode={meta.inputMode ?? 'decimal'}
                            placeholder={meta.placeholder}
                            value={draft[meta.key] ?? ''}
                            onChange={(e) => handleFieldChange(meta.key, 'number', e.target.value)}
                            className={inputClass}
                          />
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {formError && (
            <p className="mt-4 rounded-xl bg-[#F7EEED] border border-[#DFCAC7] px-3.5 py-2.5 text-xs font-medium text-[#843631]">
              {formError}
            </p>
          )}

          <div className="mt-5 pt-4 border-t border-[#E6ECEF] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#6B7782]">
              All 24 values are saved for your doctor&apos;s review.
            </span>

            <button
              type="submit"
              disabled={isAnalyzing}
              className="w-full sm:w-auto sm:min-w-[180px] h-11 px-7 rounded-full bg-[#1E4E68] hover:bg-[#163B50] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-semibold transition-all cursor-pointer"
            >
              {isAnalyzing ? 'Analyzing...' : 'Analyze'}
            </button>
          </div>

          {justAnalyzed && (
            <div className="mt-3 flex items-center justify-end gap-1.5 text-xs text-[#275847] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Results updated and shared with your doctor.</span>
            </div>
          )}
        </form>

        {/* RIGHT: Focused CKD Verdict (Single Model) + Past Checks */}
        <section ref={resultRef} className="lg:col-span-5 lg:sticky lg:top-6 flex flex-col gap-5">
          <div className="nephro-card p-6 sm:p-7">
            <div
              className={`rounded-2xl border p-5 flex items-start gap-3.5 ${diseaseStatus.bannerTone}`}
            >
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${diseaseStatus.iconWrap}`}
              >
                <RiskIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className={`text-[11px] font-medium ${diseaseStatus.labelTone}`}>
                  {activePrediction.displayDate} · Kidney screening result
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1A242D] leading-snug mt-0.5">
                  {diseaseStatus.bannerTitle}
                </h2>
              </div>
            </div>

            <p className="mt-5 text-[15px] text-[#36424E] leading-[1.7]">
              {activePrediction.patientExplanation}
            </p>

            {/* Three Quiet Numbers */}
            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F6F8F9] border border-[#E6ECEF] px-3 py-3">
                <div className="text-[11px] font-medium text-[#5C6873]">eGFR</div>
                <div className="text-xl font-bold text-[#1E4E68] tabular-nums mt-0.5">
                  {activePrediction.egfr}
                </div>
              </div>

              <div className="rounded-xl bg-[#F6F8F9] border border-[#E6ECEF] px-3 py-3">
                <div className="text-[11px] font-medium text-[#5C6873]">CKD Result</div>
                <div className={`text-sm font-bold mt-1 leading-tight ${riskStyle.text}`}>
                  {diseaseStatus.verdictShort}
                </div>
              </div>

              <div className="rounded-xl bg-[#F6F8F9] border border-[#E6ECEF] px-3 py-3">
                <div className="text-[11px] font-medium text-[#5C6873]">Stage</div>
                <div className="text-xl font-bold text-[#1A242D] tabular-nums mt-0.5">
                  {activePrediction.stage}
                </div>
              </div>
            </div>

            {activePrediction.kfre.eligible && (
              <div className="mt-4 rounded-xl bg-[#F7F2E8] border border-[#E1D3B9] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-[#7A5420]">
                  2- &amp; 5-year risk outlook
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <div className="text-right">
                    <span className="text-base font-bold text-[#1A242D]">
                      {activePrediction.kfre.nonNorthAmerican2Yr}%
                    </span>
                    <span className="text-[11px] text-[#7A5420] ml-1">2 yr</span>
                  </div>
                  <div className="text-right border-l border-[#DFD0B5] pl-4">
                    <span className="text-base font-bold text-[#1A242D]">
                      {activePrediction.kfre.nonNorthAmerican5Yr}%
                    </span>
                    <span className="text-[11px] text-[#7A5420] ml-1">5 yr</span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 pt-5 border-t border-[#E6ECEF] space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[#1A242D] mb-2">Next steps</h3>
                <ol className="space-y-2">
                  {activePrediction.patientNextSteps.map((step, i) => (
                    <li key={step} className="flex items-start gap-2.5 text-sm text-[#4D5A66]">
                      <span className="w-5 h-5 rounded-full bg-[#EBF1F4] text-[#1E4E68] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-4 border-t border-[#F0F4F6]">
                <h3 className="text-sm font-semibold text-[#1A242D] mb-2">
                  Questions for your doctor
                </h3>
                <ul className="space-y-1.5">
                  {activePrediction.patientQuestionsToAsk.map((q) => (
                    <li key={q} className="text-sm text-[#4D5A66] leading-relaxed flex items-start gap-2">
                      <span className="text-[#1E4E68] font-bold">?</span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Quiet Past Checks */}
          <div className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EBF0F3] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1A242D]">Past Checks</h2>
              <span className="text-xs text-[#87939E] tabular-nums">
                {patient.assessments.length}
              </span>
            </div>

            <div className="divide-y divide-[#F0F4F6] overflow-y-auto max-h-[220px] nephro-scroll">
              {[...patient.assessments].reverse().map((entry) => {
                const isSelected = entry.id === activePrediction.id;
                const st = getRiskStyle(entry.riskLevel);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setSelectedAssessmentId(entry.id);
                      setDraft(toDraft(entry.inputs));
                      setFormError(null);
                    }}
                    className={`w-full text-left flex items-center justify-between gap-3 px-5 py-3 transition-colors cursor-pointer relative ${
                      isSelected ? 'bg-[#F2F6F8]' : 'bg-white hover:bg-[#FAFBFB]'
                    }`}
                  >
                    {isSelected && (
                      <span
                        className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#1E4E68]"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex items-center gap-3">
                      <span className="text-xs font-semibold text-[#1A242D] tabular-nums whitespace-nowrap">
                        {entry.displayDate}
                      </span>
                      <span className="text-xs text-[#6A7682] truncate">
                        eGFR {entry.egfr} · {entry.stage}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${st.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                      {entry.riskLevel === 'Low Risk'
                        ? 'No CKD'
                        : entry.riskLevel === 'Moderate Risk'
                          ? 'Possible'
                          : 'CKD'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* SECTION 3 — Clean Trends */}
      <section className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <FiltrationBarChart
            assessments={patient.assessments}
            selectedId={activePrediction.id}
            onSelectAssessment={setSelectedAssessmentId}
          />
        </div>
        <div className="lg:col-span-5">
          <BalanceIndexGauge
            score={activePrediction.balanceIndex}
            status={activePrediction.balanceStatus}
          />
        </div>
      </section>

      {/* SECTION 4 — Collapsed Lab Number Guide */}
      <section className="mt-6 bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowNumberDetails((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#FAFBFB] transition-colors"
        >
          <span className="text-sm font-semibold text-[#1A242D]">
            What each lab number means
          </span>
          <span className="text-[#6A7682]">
            {showNumberDetails ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {showNumberDetails && (
          <ul className="divide-y divide-[#EBF0F3] border-t border-[#EBF0F3]">
            {activePrediction.biomarkerGuides.map((item) => {
              const statusClasses =
                item.status === 'Good'
                  ? { text: 'text-[#275847]', dot: 'bg-[#3D7A64]', label: 'Good' }
                  : item.status === 'Watch'
                    ? { text: 'text-[#7A5420]', dot: 'bg-[#B07D34]', label: 'Watch' }
                    : { text: 'text-[#843631]', dot: 'bg-[#A94E48]', label: 'High' };

              return (
                <li
                  key={item.key}
                  className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 items-start"
                >
                  <div className="md:col-span-4">
                    <div className="text-sm font-semibold text-[#1A242D]">{item.label}</div>
                    <div className="text-xs text-[#7D8994] mt-0.5">{item.normalRange}</div>
                  </div>

                  <div className="md:col-span-3 flex items-center gap-3 tabular-nums">
                    <span className="text-base font-semibold text-[#1A242D]">
                      {item.valueDisplay}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusClasses.text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusClasses.dot}`} />
                      {statusClasses.label}
                    </span>
                  </div>

                  <div className="md:col-span-5 text-xs leading-relaxed">
                    <p className="text-[#5C6873]">{item.plainMeaning}</p>
                    <p className="text-[#1A242D] font-medium mt-1">{item.everydayTakeaway}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
