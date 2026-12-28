import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, CheckCircle2, ChevronDown, ChevronUp, Save, Users } from 'lucide-react';
import type { FollowUpStatus, PatientRecord, PredictionResult, RiskLevel, SHAPContribution } from '../types';
import {
  UCI_24_FEATURES,
  UCI_24_GROUPS,
  getRiskStyle,
  hasThreeMonthPersistence,
} from '../utils/kidneyEngine';
import { analyzeDoctorModels, type DoctorModelSummary } from '../services/diagnosisApi';

interface DoctorPortalProps {
  patients: PatientRecord[];
  selectedPatientId: string;
  onSelectPatient: (id: string) => void;
  searchQuery: string;
  onSaveFollowUp: (
    patientId: string,
    payload: { text: string; status: FollowUpStatus; nextVisit: string }
  ) => void;
}

type ChartTab = 'egfr' | 'renal' | 'metabolic';
type RiskFilter = 'All' | RiskLevel;

/**
 * Quietly combines the underlying clinical evaluations into one single unified assessment
 * so the doctor always sees a single consistent score and factor breakdown.
 */
function combineAssessments(base: PredictionResult, predictions: PredictionResult[]): PredictionResult {
  if (predictions.length === 0) return base;

  const avgRiskProb = Math.round(
    predictions.reduce((sum, p) => sum + p.riskProbability, 0) / predictions.length
  );
  const consensusRiskLevel: RiskLevel =
    avgRiskProb >= 60 ? 'High Risk' : avgRiskProb >= 32 ? 'Moderate Risk' : 'Low Risk';

  const shapMap = new Map<string, { ref: SHAPContribution; total: number; count: number }>();
  predictions.forEach((p) => {
    p.shapContributions.forEach((s) => {
      const prev = shapMap.get(s.feature);
      if (prev) {
        prev.total += s.impact;
        prev.count += 1;
      } else {
        shapMap.set(s.feature, { ref: s, total: s.impact, count: 1 });
      }
    });
  });

  const avgShap: SHAPContribution[] = Array.from(shapMap.values())
    .map(({ ref, total, count }) => ({
      ...ref,
      impact: Number((total / count).toFixed(1)),
    }))
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    ...base,
    riskProbability: avgRiskProb,
    riskLevel: consensusRiskLevel,
    shapContributions: avgShap,
  };
}

export function DoctorPortal({
  patients,
  selectedPatientId,
  onSelectPatient,
  searchQuery,
  onSaveFollowUp,
}: DoctorPortalProps) {
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('All');
  const [chartTab, setChartTab] = useState<ChartTab>('egfr');
  const [noteText, setNoteText] = useState('');
  const [followUpStatus, setFollowUpStatus] = useState<FollowUpStatus>('Follow-up Scheduled');
  const [nextVisit, setNextVisit] = useState('2027-01-28');
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [unifiedAssessment, setUnifiedAssessment] = useState<PredictionResult | null>(null);
  const [modelResults, setModelResults] = useState<DoctorModelSummary[]>([]);
  const [showAll24Inputs, setShowAll24Inputs] = useState(false);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patients.filter((p) => {
      const latest = p.assessments[p.assessments.length - 1];
      const matchesRisk = riskFilter === 'All' || latest.riskLevel === riskFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.conditionTag.toLowerCase().includes(q);
      return matchesRisk && matchesQuery;
    });
  }, [patients, riskFilter, searchQuery]);

  const selectedPatient = useMemo(() => {
    return (
      patients.find((p) => p.id === selectedPatientId) ??
      filteredPatients[0] ??
      patients[0]
    );
  }, [patients, filteredPatients, selectedPatientId]);

  const latest = selectedPatient.assessments[selectedPatient.assessments.length - 1];
  const previous =
    selectedPatient.assessments.length > 1
      ? selectedPatient.assessments[selectedPatient.assessments.length - 2]
      : latest;

  // Run all three models on the exact 24 values submitted by the patient
  useEffect(() => {
    let active = true;
    analyzeDoctorModels(latest.inputs)
      .then((res) => {
        if (!active) return;
        setModelResults(res);
        setUnifiedAssessment(
          combineAssessments(
            latest,
            res.map((r) => r.prediction)
          )
        );
      })
      .catch(() => {
        if (active) {
          setModelResults([]);
          setUnifiedAssessment(latest);
        }
      });
    return () => {
      active = false;
    };
  }, [latest]);

  const assessment = unifiedAssessment?.id === latest.id ? unifiedAssessment : latest;

  const persistence = useMemo(
    () => hasThreeMonthPersistence(selectedPatient.assessments),
    [selectedPatient.assessments]
  );

  const riskStyle = getRiskStyle(assessment.riskLevel);

  const chartData = useMemo(() => {
    return selectedPatient.assessments.map((a) => ({
      date: a.displayDate,
      egfr: a.egfr,
      risk: a.riskProbability,
      creatinine: Number(a.inputs.creatinine.toFixed(2)),
      urea: Math.round(a.inputs.urea),
      albumin: Number(a.inputs.albumin.toFixed(1)),
      acr: Math.round(a.inputs.acr),
      glucose: Math.round(a.inputs.bloodGlucose),
      bp: Math.round(a.inputs.bloodPressure),
    }));
  }, [selectedPatient]);

  const factorData = useMemo(
    () =>
      assessment.shapContributions.map((s) => ({
        name: s.feature,
        impact: s.impact,
        value: s.valueLabel,
      })),
    [assessment.shapContributions]
  );

  const riskCounts = useMemo(() => {
    const counts = { high: 0, mod: 0, low: 0 };
    patients.forEach((p) => {
      const r = p.assessments[p.assessments.length - 1].riskLevel;
      if (r === 'High Risk') counts.high += 1;
      else if (r === 'Moderate Risk') counts.mod += 1;
      else counts.low += 1;
    });
    return counts;
  }, [patients]);

  const handleSaveNote = (e: FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    onSaveFollowUp(selectedPatient.id, {
      text: noteText.trim(),
      status: followUpStatus,
      nextVisit,
    });
    setNoteText('');
    setSaveToast(`Saved to ${selectedPatient.name}'s chart`);
    window.setTimeout(() => setSaveToast(null), 2800);
  };

  const clinicalSynthesis =
    assessment.riskLevel === 'Low Risk'
      ? `Preserved glomerular filtration (CKD-EPI 2021 eGFR ${latest.egfr} mL/min/1.73m², KDIGO ${latest.stage}${
          latest.albuminuriaStage !== 'N/A' ? ` / ${latest.albuminuriaStage}` : ''
        }). Confirm persistence over 3 months if structural injury is suspected.`
      : assessment.riskLevel === 'Moderate Risk'
        ? `Early renal stress indicators (eGFR ${latest.egfr}, KDIGO ${latest.stage}${
            latest.albuminuriaStage !== 'N/A' ? ` / ${latest.albuminuriaStage}` : ''
          }). Repeat BMP and uACR to verify persistence and optimize blood pressure and glycemic targets.`
        : `High progression risk profile (eGFR ${latest.egfr}, KDIGO ${latest.stage}${
            latest.albuminuriaStage !== 'N/A' ? ` / ${latest.albuminuriaStage}` : ''
          }). Timely nephrology review and nephroprotective adjustment are indicated.`;

  const deltaEgfr = latest.egfr - previous.egfr;

  const modelConsensusLabel = useMemo(() => {
    if (modelResults.length === 0) return 'Evaluating...';
    const counts = { low: 0, mod: 0, high: 0 };
    modelResults.forEach((m) => {
      if (m.prediction.riskLevel === 'High Risk') counts.high += 1;
      else if (m.prediction.riskLevel === 'Moderate Risk') counts.mod += 1;
      else counts.low += 1;
    });
    const top = Math.max(counts.low, counts.mod, counts.high);
    return `${top} of ${modelResults.length} models agree`;
  }, [modelResults]);

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 pb-16 pt-3 animate-nephro-in">
      {/* Understated Editorial Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 pb-4 mb-6 border-b border-[#D8E0E4]">
        <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.02em] text-[#1A242D]">
          Patients
        </h1>

        <div className="flex items-center gap-5 text-xs text-[#5C6873] tabular-nums">
          <span className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#A94E48]" />
            <span>
              <strong className="text-[#1A242D] font-semibold">{riskCounts.high}</strong> High
            </span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#B07D34]" />
            <span>
              <strong className="text-[#1A242D] font-semibold">{riskCounts.mod}</strong> Moderate
            </span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3D7A64]" />
            <span>
              <strong className="text-[#1A242D] font-semibold">{riskCounts.low}</strong> Low
            </span>
          </span>
        </div>
      </header>

      {/* Main Layout: Full Patient Chart on LEFT, Sticky Monitored Patients Directory on RIGHT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Clinical Patient Chart */}
        <section className="lg:col-span-8 flex flex-col gap-6">
          {/* Patient Header + Unified Assessment Readout */}
          <div className="nephro-card overflow-hidden">
            <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#EAEFF1]">
              <div className="flex items-center gap-4">
                <span
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-semibold shrink-0"
                  style={{
                    backgroundColor: selectedPatient.avatarBg,
                    color: selectedPatient.avatarText,
                  }}
                >
                  {selectedPatient.initials}
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-[#1A242D] tracking-[-0.015em] leading-tight">
                    {selectedPatient.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6873] mt-1 tabular-nums">
                    <span className="font-mono text-[11px]">{selectedPatient.mrn}</span>
                    <span className="text-[#C8D1D7]">/</span>
                    <span>
                      {selectedPatient.age} yrs, {selectedPatient.sex}
                    </span>
                    <span className="text-[#C8D1D7]">/</span>
                    <span>{selectedPatient.conditionTag}</span>
                    {selectedPatient.nextAppointment && (
                      <>
                        <span className="text-[#C8D1D7]">/</span>
                        <span className="text-[#1E4E68] font-medium">
                          Next visit {selectedPatient.nextAppointment}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${riskStyle.bg} ${riskStyle.text} ${riskStyle.border}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${riskStyle.dot}`} />
                {assessment.riskLevel} · {assessment.riskProbability}%
              </span>
            </div>

            {/* Clean Hairline Metric Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEFF1]">
              <div className="px-6 py-5">
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7782]">
                  eGFR
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-semibold text-[#1E4E68] tabular-nums tracking-tight leading-none">
                    {latest.egfr}
                  </span>
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      deltaEgfr >= 0 ? 'text-[#275847]' : 'text-[#843631]'
                    }`}
                  >
                    {deltaEgfr > 0 ? `+${deltaEgfr}` : deltaEgfr}
                  </span>
                </div>
                <div className="text-[11px] text-[#7D8994] mt-1.5 tabular-nums">
                  Stage {latest.stage} · Prev {previous.egfr}
                </div>
              </div>

              <div className="px-6 py-5">
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7782]">
                  Urine ACR
                </div>
                <div className="text-3xl font-semibold text-[#1A242D] tabular-nums tracking-tight leading-none mt-2">
                  {latest.inputs.acr > 0 ? Math.round(latest.inputs.acr) : '—'}
                </div>
                <div className="text-[11px] text-[#7D8994] mt-1.5">
                  mg/g · {latest.albuminuriaStage}
                </div>
              </div>

              <div className="px-6 py-5">
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7782]">
                  Creatinine
                </div>
                <div className="text-3xl font-semibold text-[#1A242D] tabular-nums tracking-tight leading-none mt-2">
                  {latest.inputs.creatinine.toFixed(2)}
                </div>
                <div className="text-[11px] text-[#7D8994] mt-1.5 tabular-nums">
                  mg/dL · Urea {Math.round(latest.inputs.urea)}
                </div>
              </div>

              <div className="px-6 py-5">
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7782]">
                  BP / Glucose
                </div>
                <div className="text-2xl font-semibold text-[#1A242D] tabular-nums tracking-tight leading-none mt-2.5">
                  {Math.round(latest.inputs.bloodPressure)}
                  <span className="text-[#B8C3CB] mx-1 font-normal">/</span>
                  {Math.round(latest.inputs.bloodGlucose)}
                </div>
                <div className="text-[11px] text-[#7D8994] mt-1.5 tabular-nums">
                  mmHg · mg/dL · Alb {latest.inputs.albumin.toFixed(1)}
                </div>
              </div>
            </div>

            {/* Clinical Synthesis */}
            <div className="px-6 py-5 bg-[#FAFBFB] border-t border-[#EAEFF1] grid grid-cols-1 md:grid-cols-12 gap-5 text-xs">
              <div className="md:col-span-7">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7782] mb-1.5">
                  Clinical Synthesis
                </div>
                <p className="text-[13px] text-[#36424E] leading-relaxed">{clinicalSynthesis}</p>
                <p className="text-[11px] text-[#6B7782] mt-2 tabular-nums">
                  Longitudinal span:{' '}
                  <strong className="text-[#1A242D]">{persistence.spanDays} days</strong> (
                  {persistence.meetsDuration
                    ? 'meets >3-month persistence criterion'
                    : 'under 90 days — repeat panel advised'}
                  )
                </p>
              </div>
              <div className="md:col-span-5 md:border-l md:border-[#E2E8EC] md:pl-5">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7782] mb-1.5">
                  Key Drivers
                </div>
                <ul className="space-y-1 text-[#4D5A66]">
                  {latest.drivers.slice(0, 3).map((d) => (
                    <li key={d} className="leading-snug flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-[#1E4E68] mt-1.5 shrink-0" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Three-Model CKD Assessment — runs all 3 models on the patient's exact 24 inputs */}
          <div className="nephro-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EAEFF1] flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-[#1A242D]">
                  Three-Model Assessment
                </h3>
                <p className="text-xs text-[#6B7782] mt-0.5">
                  Computed from the 24 lab values submitted by {selectedPatient.name}
                </p>
              </div>
              <span className="text-xs font-medium text-[#1E4E68] tabular-nums">
                {modelConsensusLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEFF1]">
              {modelResults.map((entry) => {
                const st = getRiskStyle(entry.prediction.riskLevel);
                const ckdVerdict =
                  entry.prediction.riskLevel === 'Low Risk'
                    ? 'No CKD'
                    : entry.prediction.riskLevel === 'Moderate Risk'
                      ? 'Possible CKD'
                      : 'CKD Positive';
                return (
                  <div key={entry.id} className="px-6 py-5">
                    <div className="text-xs font-medium text-[#5C6873]">{entry.id}</div>
                    <div className="flex items-baseline justify-between gap-2 mt-2">
                      <span className={`text-base font-semibold ${st.text}`}>
                        {ckdVerdict}
                      </span>
                      <span className="text-2xl font-semibold text-[#1A242D] tabular-nums leading-none">
                        {entry.prediction.riskProbability}%
                      </span>
                    </div>
                    <div className="text-[11px] text-[#7D8994] mt-2 tabular-nums">
                      eGFR {entry.prediction.egfr} · Stage {entry.prediction.stage}
                      {entry.prediction.albuminuriaStage !== 'N/A'
                        ? `/${entry.prediction.albuminuriaStage}`
                        : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible 24 Patient-Submitted Lab Inputs */}
          <div className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAll24Inputs((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#FAFBFB] transition-colors"
            >
              <div>
                <span className="text-[15px] font-semibold text-[#1A242D] block">
                  Patient-Submitted Inputs (24)
                </span>
                <span className="text-xs text-[#6B7782] mt-0.5 block">
                  Exact values recorded on {latest.displayDate} used by all three models
                </span>
              </div>
              <span className="text-[#6A7682] shrink-0">
                {showAll24Inputs ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {showAll24Inputs && (
              <div className="border-t border-[#EAEFF1] divide-y divide-[#EAEFF1]">
                {UCI_24_GROUPS.map((group) => {
                  const fields = UCI_24_FEATURES.filter((f) => f.group === group.id);
                  return (
                    <div key={group.id} className="px-6 py-4">
                      <div className="text-xs font-semibold text-[#1E4E68] mb-3">
                        {group.title}
                      </div>
                      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                        {fields.map((meta) => {
                          const rawVal = latest.inputs[meta.key];
                          const displayVal =
                            meta.key === 'sg' && typeof rawVal === 'number'
                              ? rawVal.toFixed(3)
                              : String(rawVal);
                          return (
                            <div key={meta.key}>
                              <dt className="text-[11px] text-[#6B7782]">
                                {meta.label}
                                {meta.unit ? ` (${meta.unit})` : ''}
                              </dt>
                              <dd className="text-sm font-semibold text-[#1A242D] tabular-nums mt-0.5 capitalize">
                                {displayVal}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2- & 5-Year Progression Risk Estimate — shown ONLY when clinically eligible */}
          {latest.kfre.eligible && (
            <div className="nephro-card p-6">
              <h3 className="text-[15px] font-semibold text-[#1A242D] mb-4">
                Kidney Failure Risk (2- &amp; 5-Year)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#F7F9FA] border border-[#E4E9EC] p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6873] mb-3">
                    Standard
                  </div>
                  <div className="flex items-end gap-8 tabular-nums">
                    <div>
                      <div className="text-2xl font-semibold text-[#1A242D]">
                        {latest.kfre.nonNorthAmerican2Yr}%
                      </div>
                      <div className="text-[11px] text-[#6B7782] mt-0.5">2-Year</div>
                    </div>
                    <div className="border-l border-[#DDE3E7] pl-8">
                      <div className="text-2xl font-semibold text-[#843631]">
                        {latest.kfre.nonNorthAmerican5Yr}%
                      </div>
                      <div className="text-[11px] text-[#6B7782] mt-0.5">5-Year</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#EEF3F6] border border-[#C9D8E0] p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1E4E68] mb-3">
                    Recalibrated
                  </div>
                  <div className="flex items-end gap-8 tabular-nums">
                    <div>
                      <div className="text-2xl font-semibold text-[#1A242D]">
                        {latest.kfre.majorRecalibrated2Yr}%
                      </div>
                      <div className="text-[11px] text-[#5C6873] mt-0.5">2-Year</div>
                    </div>
                    <div className="border-l border-[#C1D2DC] pl-8">
                      <div className="text-2xl font-semibold text-[#1E4E68]">
                        {latest.kfre.majorRecalibrated5Yr}%
                      </div>
                      <div className="text-[11px] text-[#5C6873] mt-0.5">5-Year</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Medical Opinion & Follow-up — prominently visible right on the chart */}
          <div className="nephro-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#1A242D]">
                  Medical Opinion &amp; Follow-up
                </h3>
                <p className="text-xs text-[#6B7782] mt-0.5">
                  Clinical note recorded directly under {selectedPatient.name}
                </p>
              </div>

              {saveToast && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#275847] bg-[#EEF4F1] border border-[#C5D7CF] rounded-full px-3 py-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {saveToast}
                </span>
              )}
            </div>

            <form onSubmit={handleSaveNote} className="space-y-4">
              <label className="block">
                <span className="text-xs font-medium text-[#3C4854] block mb-1.5">
                  Physician Assessment
                </span>
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write clinical observations, medication adjustments, repeat lab schedule, or referral instructions..."
                  required
                  className="w-full p-3.5 rounded-xl bg-[#F6F8F9] border border-[#DCE2E6] text-sm text-[#1A242D] placeholder:text-[#9AA6B0] focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/12 transition-all resize-y"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <label className="sm:col-span-5 block">
                  <span className="text-xs font-medium text-[#3C4854] block mb-1">
                    Follow-up Status
                  </span>
                  <select
                    value={followUpStatus}
                    onChange={(e) => setFollowUpStatus(e.target.value as FollowUpStatus)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F6F8F9] border border-[#DCE2E6] text-sm font-medium text-[#1A242D] focus:outline-none focus:bg-white focus:border-[#1E4E68] cursor-pointer"
                  >
                    <option value="Routine Monitoring">Routine Monitoring</option>
                    <option value="Follow-up Scheduled">Follow-up Scheduled</option>
                    <option value="Urgent Referral">Urgent Referral</option>
                  </select>
                </label>

                <label className="sm:col-span-4 block">
                  <span className="text-xs font-medium text-[#3C4854] block mb-1">
                    Next Visit Date
                  </span>
                  <input
                    type="date"
                    value={nextVisit}
                    onChange={(e) => setNextVisit(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F6F8F9] border border-[#DCE2E6] text-sm font-medium text-[#1A242D] tabular-nums focus:outline-none focus:bg-white focus:border-[#1E4E68]"
                  />
                </label>

                <button
                  type="submit"
                  className="sm:col-span-3 h-10 px-4 rounded-xl bg-[#1E4E68] hover:bg-[#163B50] active:scale-[0.99] text-white text-sm font-semibold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Note</span>
                </button>
              </div>
            </form>

            {/* Saved Notes Timeline */}
            <div className="mt-6 pt-5 border-t border-[#EAEFF1]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7782] mb-3">
                Clinical Notes ({selectedPatient.notes.length})
              </div>

              {selectedPatient.notes.length === 0 ? (
                <p className="text-xs text-[#7D8994] italic py-2">
                  No follow-up notes recorded yet for {selectedPatient.name}.
                </p>
              ) : (
                <ul className="divide-y divide-[#EEF2F4]">
                  {selectedPatient.notes.map((note) => (
                    <li key={note.id} className="py-4 first:pt-1 last:pb-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="font-semibold text-[#1A242D]">{note.doctorName}</span>
                        <div className="flex items-center gap-2 text-[#6B7782] tabular-nums">
                          <span>{note.status}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {new Date(note.date).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>
                      <p className="text-[13px] text-[#36424E] leading-relaxed">{note.text}</p>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#6B7782] mt-2 tabular-nums">
                        <Calendar className="w-3 h-3" />
                        <span>Next scheduled visit: {note.nextVisit}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Risk Factor Breakdown Chart (no mention of internal models) */}
          <div className="nephro-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-[15px] font-semibold text-[#1A242D]">
                Biomarker Attribution
              </h3>
              <div className="flex items-center gap-4 text-[11px] text-[#5C6873] shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#A94E48]" />
                  Increases risk
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#3D718C]" />
                  Lowers risk
                </span>
              </div>
            </div>

            <div className="h-[248px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={factorData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E4E9EC" />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#6B7782' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={145}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#36424E' }}
                  />
                  <ReferenceLine x={0} stroke="#9AA6B0" strokeWidth={1} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A242D',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#F4F6F7',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => {
                      const num = Number(val);
                      return [`${num > 0 ? '+' : ''}${num.toFixed(1)} pts`, 'Contribution'];
                    }}
                  />
                  <Bar dataKey="impact" radius={[3, 3, 3, 3]} barSize={15}>
                    {factorData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.impact >= 0 ? '#A94E48' : '#3D718C'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Longitudinal Evolution Curves */}
          <div className="nephro-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h3 className="text-[15px] font-semibold text-[#1A242D]">
                Longitudinal Evolution
              </h3>

              <div className="inline-flex items-center p-1 rounded-lg bg-[#F1F4F6]">
                {(
                  [
                    { id: 'egfr', label: 'eGFR & Risk' },
                    { id: 'renal', label: 'Creatinine & Urea' },
                    { id: 'metabolic', label: 'BP & Glucose' },
                  ] as Array<{ id: ChartTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChartTab(tab.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      chartTab === tab.id
                        ? 'bg-white text-[#1E4E68] shadow-xs'
                        : 'text-[#5C6873] hover:text-[#1A242D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartTab === 'egfr' ? (
                  <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="egfrNaturalFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3D718C" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#3D718C" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E9EC" />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                      domain={[0, 125]}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1A242D',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#F4F6F7',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="egfr"
                      name="eGFR (mL/min)"
                      stroke="#1E4E68"
                      strokeWidth={2.2}
                      fillOpacity={1}
                      fill="url(#egfrNaturalFill)"
                      activeDot={{ r: 5, fill: '#1E4E68', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="risk"
                      name="Risk Score (%)"
                      stroke="#A94E48"
                      strokeWidth={1.8}
                      fill="none"
                      strokeDasharray="4 4"
                      activeDot={{ r: 4, fill: '#A94E48' }}
                    />
                  </AreaChart>
                ) : chartTab === 'renal' ? (
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E9EC" />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                    />
                    <YAxis
                      yAxisId="left"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1A242D',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#F4F6F7',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="creatinine"
                      name="Creatinine (mg/dL)"
                      stroke="#1E4E68"
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: '#1E4E68' }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="urea"
                      name="Urea (mg/dL)"
                      stroke="#B07D34"
                      strokeWidth={2}
                      dot={{ r: 3.5, fill: '#B07D34' }}
                    />
                  </LineChart>
                ) : (
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E9EC" />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7782' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1A242D',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#F4F6F7',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="bp"
                      name="Systolic BP (mmHg)"
                      stroke="#1E4E68"
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: '#1E4E68' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="glucose"
                      name="Blood Glucose (mg/dL)"
                      stroke="#3D7A64"
                      strokeWidth={2}
                      dot={{ r: 3.5, fill: '#3D7A64' }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Visit History Table */}
          <div className="nephro-card overflow-hidden">
            <div className="px-6 py-4 flex items-center justify-between border-b border-[#EAEFF1]">
              <h3 className="text-[15px] font-semibold text-[#1A242D]">
                Visit History &amp; Biomarkers
              </h3>
              <span className="text-xs text-[#6B7782] tabular-nums">
                {selectedPatient.assessments.length} visits
              </span>
            </div>

            <div className="overflow-x-auto nephro-scroll">
              <table className="w-full text-left border-collapse min-w-[620px]">
                <thead>
                  <tr className="bg-[#FAFBFB] border-b border-[#EAEFF1] text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6B7782]">
                    <th className="py-3 pl-6 pr-3">Date</th>
                    <th className="py-3 px-2.5 text-right">Cr</th>
                    <th className="py-3 px-2.5 text-right">Urea</th>
                    <th className="py-3 px-2.5 text-right">Alb</th>
                    <th className="py-3 px-2.5 text-right">ACR</th>
                    <th className="py-3 px-2.5 text-right">BP</th>
                    <th className="py-3 px-2.5 text-right">Glucose</th>
                    <th className="py-3 px-2.5 text-right">eGFR</th>
                    <th className="py-3 pl-3 pr-6 text-right">Stage / Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F4] text-xs">
                  {[...selectedPatient.assessments].reverse().map((entry) => {
                    const st = getRiskStyle(entry.riskLevel);
                    return (
                      <tr key={entry.id} className="hover:bg-[#F7F9FA] transition-colors">
                        <td className="py-3 pl-6 pr-3 font-medium text-[#1A242D] whitespace-nowrap">
                          {entry.displayDate}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-[#36424E]">
                          {entry.inputs.creatinine.toFixed(2)}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-[#36424E]">
                          {Math.round(entry.inputs.urea)}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-[#36424E]">
                          {entry.inputs.albumin.toFixed(1)}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-[#36424E]">
                          {entry.inputs.acr > 0 ? Math.round(entry.inputs.acr) : '—'}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-[#36424E]">
                          {Math.round(entry.inputs.bloodPressure)}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-[#36424E]">
                          {Math.round(entry.inputs.bloodGlucose)}
                        </td>
                        <td className="py-3 px-2.5 text-right tabular-nums font-semibold text-[#1E4E68]">
                          {entry.egfr}
                        </td>
                        <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                          <span className="text-[#6B7782] mr-2 tabular-nums">
                            {entry.stage}
                            {entry.albuminuriaStage !== 'N/A' ? `/${entry.albuminuriaStage}` : ''}
                          </span>
                          <span className={`font-semibold tabular-nums ${st.text}`}>
                            {entry.riskProbability}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* RIGHT: Sticky Monitored Patients Directory */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6">
          <div className="nephro-card overflow-hidden flex flex-col max-h-[calc(100vh-3.5rem)]">
            <div className="px-5 pt-5 pb-4 border-b border-[#EAEFF1]">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-[#5C6873]" />
                  <h2 className="text-[15px] font-semibold text-[#1A242D]">
                    Monitored Patients
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#6B7782] tabular-nums">
                  {filteredPatients.length}/{patients.length}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F1F4F6]">
                {(
                  [
                    { id: 'All', label: 'All' },
                    { id: 'High Risk', label: 'High' },
                    { id: 'Moderate Risk', label: 'Mod' },
                    { id: 'Low Risk', label: 'Low' },
                  ] as Array<{ id: RiskFilter; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRiskFilter(f.id)}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      riskFilter === f.id
                        ? 'bg-[#1E4E68] text-white'
                        : 'text-[#5C6873] hover:text-[#1A242D]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#EEF2F4] overflow-y-auto nephro-scroll">
              {filteredPatients.length === 0 ? (
                <div className="py-12 text-center px-4">
                  <p className="text-sm text-[#5C6873]">No matching patients found.</p>
                  <button
                    type="button"
                    onClick={() => setRiskFilter('All')}
                    className="mt-2 text-xs font-medium text-[#1E4E68] hover:underline cursor-pointer"
                  >
                    Reset filter
                  </button>
                </div>
              ) : (
                filteredPatients.map((patient) => {
                  const pLatest = patient.assessments[patient.assessments.length - 1];
                  const isActive = patient.id === selectedPatient.id;
                  const st = getRiskStyle(pLatest.riskLevel);

                  return (
                    <button
                      key={patient.id}
                      type="button"
                      onClick={() => onSelectPatient(patient.id)}
                      className={`w-full text-left flex items-center gap-3.5 px-5 py-3.5 transition-colors cursor-pointer relative ${
                        isActive ? 'bg-[#EEF3F6]/90' : 'bg-white hover:bg-[#F7F9FA]'
                      }`}
                    >
                      {isActive && (
                        <span
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#1E4E68]"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-xs font-semibold"
                        style={{
                          backgroundColor: isActive ? '#1E4E68' : patient.avatarBg,
                          color: isActive ? '#FFFFFF' : patient.avatarText,
                        }}
                      >
                        {patient.initials}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#1A242D] truncate">
                            {patient.name}
                          </span>
                          <span className="text-xs font-semibold text-[#1E4E68] tabular-nums shrink-0">
                            {pLatest.egfr}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-0.5 text-[11px]">
                          <span className="text-[#5C6873] truncate">
                            {patient.age}y · {pLatest.stage}
                            {pLatest.albuminuriaStage !== 'N/A'
                              ? `/${pLatest.albuminuriaStage}`
                              : ''}
                          </span>
                          <span className={`font-semibold shrink-0 ${st.text}`}>
                            {pLatest.riskLevel.replace(' Risk', '')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-1 text-[10px] text-[#7D8994]">
                          <span>{patient.followUpStatus}</span>
                          <span className="tabular-nums">{pLatest.displayDate}</span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
