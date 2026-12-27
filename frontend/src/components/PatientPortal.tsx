import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { LabInputs, PatientRecord, PredictionResult } from '../types';
import { getRiskStyle } from '../utils/kidneyEngine';
import { KidneyAnatomyHero } from './KidneyAnatomyHero';
import { BalanceIndexGauge, FiltrationBarChart } from './DashboardCharts';

interface PatientPortalProps {
  patient: PatientRecord;
  displayName?: string;
  onRunAnalysis: (inputs: LabInputs) => Promise<PredictionResult>;
}

/** String-backed draft so fields can be completely cleared without forcing "0" */
interface LabDraft {
  creatinine: string;
  urea: string;
  albumin: string;
  acr: string;
  bloodPressure: string;
  bloodGlucose: string;
  age: string;
  sex: 'Female' | 'Male';
}

function toDraft(inputs: LabInputs): LabDraft {
  return {
    creatinine: String(inputs.creatinine),
    urea: String(inputs.urea),
    albumin: String(inputs.albumin),
    acr: inputs.acr > 0 ? String(inputs.acr) : '',
    bloodPressure: String(inputs.bloodPressure),
    bloodGlucose: String(inputs.bloodGlucose),
    age: String(inputs.age),
    sex: inputs.sex,
  };
}

export function PatientPortal({
  patient,
  displayName,
  onRunAnalysis,
}: PatientPortalProps) {
  const firstName = (displayName || patient.name).split(' ')[0];
  const latestAssessment = patient.assessments[patient.assessments.length - 1];

  const [draft, setDraft] = useState<LabDraft>(() => toDraft(latestAssessment.inputs));
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>(
    latestAssessment.id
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

  const riskStyle = getRiskStyle(activePrediction.riskLevel);

  const handleFieldChange = (field: keyof LabDraft, raw: string) => {
    setFormError(null);
    if (field === 'sex') {
      setDraft((prev) => ({ ...prev, sex: raw as 'Female' | 'Male' }));
      return;
    }
    if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
      setDraft((prev) => ({ ...prev, [field]: raw }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const requiredFields: Array<{ key: keyof LabDraft; label: string }> = [
      { key: 'creatinine', label: 'Creatinine' },
      { key: 'urea', label: 'Urea' },
      { key: 'albumin', label: 'Albumin' },
      { key: 'bloodPressure', label: 'Blood Pressure' },
      { key: 'bloodGlucose', label: 'Blood Sugar' },
      { key: 'age', label: 'Age' },
    ];

    for (const f of requiredFields) {
      const value = draft[f.key];
      if (!value || value.trim() === '' || !Number.isFinite(parseFloat(value))) {
        setFormError(`Please enter a value for ${f.label}.`);
        return;
      }
    }

    const parsedInputs: LabInputs = {
      creatinine: parseFloat(draft.creatinine),
      urea: parseFloat(draft.urea),
      albumin: parseFloat(draft.albumin),
      acr: draft.acr.trim() === '' ? 0 : Math.max(0, parseFloat(draft.acr) || 0),
      bloodPressure: parseFloat(draft.bloodPressure),
      bloodGlucose: parseFloat(draft.bloodGlucose),
      age: parseFloat(draft.age),
      sex: draft.sex,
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
      window.setTimeout(() => setJustAnalyzed(false), 3000);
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
          shortLabel: 'No signs detected',
          bannerTitle: 'No signs of kidney disease detected',
          bannerTone: 'bg-[#EEF4F1] border-[#C5D7CF]',
          iconWrap: 'bg-[#DCE8E2] text-[#275847]',
          labelTone: 'text-[#275847]',
        }
      : activePrediction.riskLevel === 'Moderate Risk'
        ? {
            shortLabel: 'Possible early signs',
            bannerTitle: 'Possible early signs of kidney disease',
            bannerTone: 'bg-[#F7F2E8] border-[#E1D3B9]',
            iconWrap: 'bg-[#EAE0CC] text-[#7A5420]',
            labelTone: 'text-[#7A5420]',
          }
        : {
            shortLabel: 'Strong signs found',
            bannerTitle: 'Strong signs of possible kidney disease',
            bannerTone: 'bg-[#F7EEED] border-[#DFCAC7]',
            iconWrap: 'bg-[#ECDAD7] text-[#843631]',
            labelTone: 'text-[#843631]',
          };

  const friendlySummaryLine =
    activePrediction.riskLevel === 'Low Risk'
      ? 'Healthy'
      : activePrediction.riskLevel === 'Moderate Risk'
        ? 'Monitor'
        : 'Consult doctor';

  const inputClass =
    'w-full h-11 px-4 rounded-xl bg-[#F6F8F9] border border-[#DCE2E6] text-sm font-medium text-[#1A242D] placeholder:text-[#9AA6B0] tabular-nums focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/12 transition-all';

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 pt-2 animate-nephro-in">
      {/* SECTION 1 — Frameless hero directly on page background: Kidney on LEFT, large balanced Welcome on RIGHT */}
      <section className="px-2 sm:px-4 pt-2 pb-8 mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* LEFT: Transparent 3D Kidney floating homogeneously on the page canvas */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <KidneyAnatomyHero
              prediction={activePrediction}
              egfrHistory={egfrHistory}
              patientFriendly
            />
          </div>

          {/* RIGHT: Clean, balanced Welcome title + single line + primary action */}
          <div className="lg:col-span-6 flex flex-col items-start">
            <h1 className="text-4xl sm:text-[46px] lg:text-[54px] font-semibold tracking-[-0.03em] text-[#1A242D] leading-[1.06]">
              Welcome, {firstName}
              <span className="text-[#1E4E68]">.</span>
            </h1>

            <p className="text-sm sm:text-[15px] text-[#5C6873] leading-relaxed mt-3.5 max-w-sm">
              Enter your lab results below for a clear summary.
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

      {/* SECTION 2 — Single-column Lab Form (1 input per line) + Clear Written Result */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: One input per line, zero clutter */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="lg:col-span-5 nephro-card p-6 sm:p-7 scroll-mt-6"
        >
          <h2 className="text-lg font-semibold text-[#1A242D] mb-5">Lab Results</h2>

          <div className="flex flex-col gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Creatinine (mg/dL)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 0.90"
                value={draft.creatinine}
                onChange={(e) => handleFieldChange('creatinine', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Urea (mg/dL)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 28"
                value={draft.urea}
                onChange={(e) => handleFieldChange('urea', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Albumin (g/dL)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 4.2"
                value={draft.albumin}
                onChange={(e) => handleFieldChange('albumin', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Urine ACR (mg/g)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Optional"
                value={draft.acr}
                onChange={(e) => handleFieldChange('acr', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Blood Pressure (mmHg)
              </span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="e.g. 120"
                value={draft.bloodPressure}
                onChange={(e) => handleFieldChange('bloodPressure', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Blood Sugar (mg/dL)
              </span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="e.g. 92"
                value={draft.bloodGlucose}
                onChange={(e) => handleFieldChange('bloodGlucose', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                Age (years)
              </span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="e.g. 34"
                value={draft.age}
                onChange={(e) => handleFieldChange('age', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#3C4854] block mb-1.5">Sex</span>
              <select
                value={draft.sex}
                onChange={(e) => handleFieldChange('sex', e.target.value)}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </label>
          </div>

          {formError && (
            <p className="mt-4 rounded-xl bg-[#F7EEED] border border-[#DFCAC7] px-3.5 py-2 text-xs font-medium text-[#843631]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={isAnalyzing}
            className="w-full h-11 mt-6 px-6 rounded-full bg-[#1E4E68] hover:bg-[#163B50] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-semibold transition-all cursor-pointer"
          >
            {isAnalyzing ? 'Analyzing...' : 'Analyze'}
          </button>

          {justAnalyzed && (
            <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#275847] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Updated.</span>
            </div>
          )}
        </form>

        {/* RIGHT: Focused Written Result — Zero distraction */}
        <section ref={resultRef} className="lg:col-span-7 flex flex-col gap-5">
          <div className="nephro-card p-6 sm:p-7">
            {/* Direct Verdict */}
            <div
              className={`rounded-2xl border p-5 flex items-start gap-3.5 ${diseaseStatus.bannerTone}`}
            >
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${diseaseStatus.iconWrap}`}
              >
                <RiskIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className={`text-[11px] font-semibold tracking-[0.06em] uppercase ${diseaseStatus.labelTone}`}>
                  {activePrediction.displayDate}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1A242D] leading-snug mt-0.5">
                  {diseaseStatus.bannerTitle}
                </h2>
              </div>
            </div>

            {/* Clear Written Explanation */}
            <p className="mt-5 text-[15px] sm:text-base text-[#36424E] leading-[1.72]">
              {activePrediction.patientExplanation}
            </p>

            {/* Three Quiet Numbers */}
            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F6F8F9] border border-[#E6ECEF] px-3.5 py-3">
                <div className="text-[11px] font-medium text-[#5C6873]">eGFR</div>
                <div className="text-xl font-bold text-[#1E4E68] tabular-nums mt-0.5">
                  {activePrediction.egfr}
                </div>
              </div>

              <div className="rounded-xl bg-[#F6F8F9] border border-[#E6ECEF] px-3.5 py-3">
                <div className="text-[11px] font-medium text-[#5C6873]">Status</div>
                <div className={`text-sm sm:text-base font-bold mt-1 leading-tight ${riskStyle.text}`}>
                  {friendlySummaryLine}
                </div>
              </div>

              <div className="rounded-xl bg-[#F6F8F9] border border-[#E6ECEF] px-3.5 py-3">
                <div className="text-[11px] font-medium text-[#5C6873]">Stage</div>
                <div className="text-xl font-bold text-[#1A242D] tabular-nums mt-0.5">
                  {activePrediction.stage}
                </div>
              </div>
            </div>

            {/* 2- & 5-year outlook ONLY shown when eligible */}
            {activePrediction.kfre.eligible && (
              <div className="mt-5 rounded-xl bg-[#F7F2E8] border border-[#E1D3B9] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs font-semibold text-[#7A5420]">
                  2- &amp; 5-year kidney risk outlook
                </div>
                <div className="flex items-center gap-5 tabular-nums">
                  <div className="text-right">
                    <span className="text-lg font-bold text-[#1A242D]">
                      {activePrediction.kfre.nonNorthAmerican2Yr}%
                    </span>
                    <span className="text-[11px] text-[#7A5420] ml-1.5">2 yr</span>
                  </div>
                  <div className="text-right border-l border-[#DFD0B5] pl-5">
                    <span className="text-lg font-bold text-[#1A242D]">
                      {activePrediction.kfre.nonNorthAmerican5Yr}%
                    </span>
                    <span className="text-[11px] text-[#7A5420] ml-1.5">5 yr</span>
                  </div>
                </div>
              </div>
            )}

            {/* Next Steps & Questions */}
            <div className="mt-6 pt-5 border-t border-[#E6ECEF] grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <h3 className="text-sm font-semibold text-[#1A242D] mb-2.5">Next steps</h3>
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

              <div className="md:border-l md:border-[#E6ECEF] md:pl-5">
                <h3 className="text-sm font-semibold text-[#1A242D] mb-2.5">
                  Questions for your doctor
                </h3>
                <ul className="space-y-2">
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

          {/* Quiet Past Checks — clean hairline rows */}
          <div className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EBF0F3] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1A242D]">Past Checks</h2>
              <span className="text-xs text-[#87939E] tabular-nums">
                {patient.assessments.length}
              </span>
            </div>

            <div className="divide-y divide-[#F0F4F6] overflow-y-auto max-h-[240px] nephro-scroll">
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
                        ? 'Healthy'
                        : entry.riskLevel === 'Moderate Risk'
                          ? 'Monitor'
                          : 'Consult'}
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

      {/* SECTION 4 — Clean Collapsed Lab Number Guide (hairline rows instead of box grid) */}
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
