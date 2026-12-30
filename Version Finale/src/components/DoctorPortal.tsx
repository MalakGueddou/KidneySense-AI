import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Users,
  RefreshCw,
  AlertCircle,
  Activity,
  Calendar,
  ChevronDown,
  FileText,
  Send,
  Stethoscope,
  Pencil,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';

import type { FollowUpStatus, PatientRecord } from '../types';
import {
  addDoctorNote,
  fetchDoctorPatients,
  updateDoctorProfileName,
  type DoctorNoteRecord,
} from '../services/diagnosisApi';

interface DoctorPortalProps {
  accessToken: string;
  doctorName?: string;
  onDoctorNameUpdated?: (newName: string) => void;
  patients: PatientRecord[];
  selectedPatientId: string;
  onSelectPatient: (id: string) => void;
  searchQuery: string;
  onSaveFollowUp?: (
    patientId: string,
    payload: {
      text: string;
      status: FollowUpStatus;
      nextVisit: string;
    }
  ) => void;
}

interface StoredAssessment {
  id: number | string;
  patient_id?: number;
  model_name: string;
  task_name?: string;
  input_data?: Record<string, unknown>;
  result_data?: Record<string, unknown>;
  created_at: string;
}

interface Model2VisitPoint {
  visit_number: number;
  assessment_id: number | string;
  created_at: string;
  egfr: number | null;
  stage: string;
  stage_label: string;
  survival_probability: number | null;
  event_probability: number | null;
  months: number | string | null;
  sbp?: unknown;
  hba1c?: unknown;
}

interface Model2Tracking {
  total_visits: number;
  trend: 'no_data' | 'single_visit' | 'improving' | 'stable' | 'worsening';
  trend_label: string;
  current_stage: string | null;
  current_stage_label: string | null;
  explanation: string;
  visits: Model2VisitPoint[];
}

interface Model3VisitPoint {
  visit_number: number;
  assessment_id: number | string;
  created_at: string;
  egfr: number | null;
  acr_mg_g: number | null;
  prediction?: number | null;
  class_label: string;
  probability_esrd: number | null;
  dialysis_status: 'low' | 'moderate' | 'high';
  dialysis_status_label: string;
}

interface Model3Tracking {
  total_visits: number;
  trend: 'no_data' | 'single_visit' | 'improving' | 'stable' | 'worsening';
  trend_label: string;
  dialysis_status: 'low' | 'moderate' | 'high' | null;
  dialysis_status_label: string | null;
  current_class_label: string | null;
  explanation: string;
  visits: Model3VisitPoint[];
}

interface DoctorPatient {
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
  assessments?: StoredAssessment[];
  model2_tracking?: Model2Tracking;
  model3_tracking?: Model3Tracking;
  notes?: DoctorNoteRecord[];
}

export type OverallRiskLevel = 'High Risk' | 'Moderate Risk' | 'Low Risk' | 'No Data';

function getPatientOverallRisk(patient: DoctorPatient): OverallRiskLevel {
  const assessments = patient.assessments ?? [];
  if (assessments.length === 0) return 'No Data';

  const m2 = patient.model2_tracking;
  const m3 = patient.model3_tracking;

  // Check High Risk indicators
  const isHighDialysis =
    m3?.dialysis_status === 'high' || m3?.current_class_label === 'ESRD';
  const stage = m2?.current_stage;
  const isHighStage = stage === 'G4' || stage === 'G5';

  const latestM2Visit = m2?.visits?.[m2.visits.length - 1];
  const m2RiskPct =
    latestM2Visit?.event_probability != null
      ? latestM2Visit.event_probability * 100
      : 0;
  const isHighProgression = m2RiskPct >= 35;

  if (isHighDialysis || isHighStage || isHighProgression) {
    return 'High Risk';
  }

  // Check Moderate Risk indicators
  const isModDialysis = m3?.dialysis_status === 'moderate';
  const isModStage = stage === 'G3a' || stage === 'G3b';
  const isModProgression = m2RiskPct >= 15;

  const latestM1 = assessments.find((a) => a.model_name === 'model1_uci_ckd');
  const m1Label = latestM1?.result_data?.class_label;
  const isCkd = m1Label === 'CKD';

  if (isModDialysis || isModStage || isModProgression || isCkd) {
    return 'Moderate Risk';
  }

  return 'Low Risk';
}

function PatientRiskBadge({ risk }: { risk: OverallRiskLevel }) {
  if (risk === 'High Risk') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7EEED] border border-[#DFCAC7] px-2.5 py-0.5 text-[10px] font-semibold text-[#843631]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#A94E48]" />
        High Risk
      </span>
    );
  }

  if (risk === 'Moderate Risk') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF4E8] border border-[#E9DEC6] px-2.5 py-0.5 text-[10px] font-semibold text-[#7A5420]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#B07D34]" />
        Moderate Risk
      </span>
    );
  }

  if (risk === 'Low Risk') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF4F1] border border-[#C5D7CF] px-2.5 py-0.5 text-[10px] font-semibold text-[#275847]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#3D7A64]" />
        Low Risk
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[10px] font-medium text-slate-500">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      No Data
    </span>
  );
}

const SECTION_INFO: Record<string, { title: string; subtitle: string }> = {
  model1_uci_ckd: {
    title: 'CKD Classification',
    subtitle: 'Chronic Kidney Disease screening across visits',
  },
  model2_survival: {
    title: 'Disease Progression & Follow-up',
    subtitle: 'Cox Proportional Hazards · Multi-visit longitudinal tracking',
  },
  model3_esrd: {
    title: 'Dialysis / ESRD Risk Follow-up',
    subtitle: 'End-Stage Renal Disease · Longitudinal dialysis need tracking',
  },
};

function cleanExplanationText(text: string): string {
  return text
    .replaceAll('Model 1', 'CKD Classification')
    .replaceAll('Model 2', 'Disease Progression & Follow-up')
    .replaceAll('Model 3 (Dialysis / ESRD)', 'Dialysis / ESRD Risk Follow-up')
    .replaceAll('Latest Model 3 status:', 'Latest status:')
    .replaceAll('Model 3 classifies', 'The assessment classifies')
    .replaceAll('Model 3', 'Dialysis / ESRD Risk');
}

function formatDate(value?: string) {
  if (!value) return 'Date unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatShortDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

function calculateAge(dateOfBirth?: string | null) {
  if (!dateOfBirth) return null;

  const birth = new Date(dateOfBirth);

  if (Number.isNaN(birth.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();

  const birthdayNotReached =
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() &&
      today.getDate() < birth.getDate());

  if (birthdayNotReached) age -= 1;

  return age >= 0 ? age : null;
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '—';

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(Number(value.toFixed(4))) : '—';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
}

function stageFromEgfr(egfr: number | null): { stage: string; label: string } {
  if (egfr === null || !Number.isFinite(egfr)) {
    return { stage: 'Unknown', label: 'eGFR unavailable' };
  }
  if (egfr >= 90) return { stage: 'G1', label: 'Normal or High' };
  if (egfr >= 60) return { stage: 'G2', label: 'Mildly Decreased' };
  if (egfr >= 45) return { stage: 'G3a', label: 'Mild to Moderate' };
  if (egfr >= 30) return { stage: 'G3b', label: 'Moderate to Severe' };
  if (egfr >= 15) return { stage: 'G4', label: 'Severely Decreased' };
  return { stage: 'G5', label: 'Kidney Failure' };
}

function buildFallbackTracking(assessments: StoredAssessment[]): Model2Tracking {
  const m2 = assessments
    .filter((a) => a.model_name === 'model2_survival')
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

  const visits: Model2VisitPoint[] = m2.map((item, index) => {
    const inp = item.input_data ?? {};
    const res = item.result_data ?? {};
    const rawEgfr = Number(inp.eGFRBaseline);
    const egfr = Number.isFinite(rawEgfr) ? rawEgfr : null;
    const rawSurv = Number(res.survival_probability);
    const surv = Number.isFinite(rawSurv) ? rawSurv : null;
    const rawEvt = Number(res.event_probability);
    const evt = Number.isFinite(rawEvt)
      ? rawEvt
      : surv !== null
        ? 1 - surv
        : null;
    const st = stageFromEgfr(egfr);

    return {
      visit_number: index + 1,
      assessment_id: item.id,
      created_at: item.created_at,
      egfr,
      stage: st.stage,
      stage_label: st.label,
      survival_probability: surv,
      event_probability: evt,
      months: (res.months as number | string | undefined) ?? 12,
      sbp: inp.sBPBaseline,
      hba1c: inp.HgbA1C,
    };
  });

  if (visits.length === 0) {
    return {
      total_visits: 0,
      trend: 'no_data',
      trend_label: 'No visits yet',
      current_stage: null,
      current_stage_label: null,
      explanation: 'No follow-up visits recorded yet.',
      visits: [],
    };
  }

  const latest = visits[visits.length - 1];
  if (visits.length === 1) {
    return {
      total_visits: 1,
      trend: 'single_visit',
      trend_label: 'Baseline visit recorded',
      current_stage: latest.stage,
      current_stage_label: latest.stage_label,
      explanation: `1 baseline visit recorded (CKD Stage ${latest.stage} — ${latest.stage_label}). Add more visits to display the evolution curve.`,
      visits,
    };
  }

  const first = visits[0];
  const firstRisk = (first.event_probability ?? 0) * 100;
  const latestRisk = (latest.event_probability ?? 0) * 100;
  const diff = latestRisk - firstRisk;

  const trend =
    diff >= 3 ? 'worsening' : diff <= -3 ? 'improving' : 'stable';
  const trend_label =
    trend === 'worsening'
      ? 'Worsening'
      : trend === 'improving'
        ? 'Improving'
        : 'Stable';

  return {
    total_visits: visits.length,
    trend,
    trend_label,
    current_stage: latest.stage,
    current_stage_label: latest.stage_label,
    explanation: `Across ${visits.length} visits, condition is ${trend_label.toLowerCase()} (progression risk moved from ${firstRisk.toFixed(1)}% to ${latestRisk.toFixed(1)}%). Current CKD Stage: ${latest.stage} (${latest.stage_label}).`,
    visits,
  };
}

function buildFallbackModel3Tracking(
  assessments: StoredAssessment[]
): Model3Tracking {
  const m3 = assessments
    .filter((a) => a.model_name === 'model3_esrd')
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

  const visits: Model3VisitPoint[] = m3.map((item, index) => {
    const inp = item.input_data ?? {};
    const res = item.result_data ?? {};
    const rawEgfr = Number(inp.egfr);
    const egfr = Number.isFinite(rawEgfr) ? rawEgfr : null;
    const rawAcr = Number(inp.acr_mg_g);
    const acr = Number.isFinite(rawAcr) ? rawAcr : null;
    const rawProb = Number(res.probability_esrd);
    const prob = Number.isFinite(rawProb) ? rawProb : null;
    const classLabel =
      (res.class_label as string | undefined) ||
      (res.prediction === 1 ? 'ESRD' : 'Non-ESRD');
    const riskPct =
      prob !== null ? prob * 100 : classLabel === 'ESRD' ? 100 : 0;

    let dialysis_status: 'low' | 'moderate' | 'high' = 'low';
    let dialysis_status_label = 'Low Dialysis Risk';
    if (classLabel === 'ESRD' || riskPct >= 50 || (egfr !== null && egfr < 15)) {
      dialysis_status = 'high';
      dialysis_status_label = 'High Dialysis Risk (ESRD)';
    } else if (riskPct >= 25 || (egfr !== null && egfr < 30)) {
      dialysis_status = 'moderate';
      dialysis_status_label = 'Moderate Risk — Dialysis Planning';
    }

    return {
      visit_number: index + 1,
      assessment_id: item.id,
      created_at: item.created_at,
      egfr,
      acr_mg_g: acr,
      prediction: (res.prediction as number | undefined) ?? null,
      class_label: classLabel,
      probability_esrd: prob,
      dialysis_status,
      dialysis_status_label,
    };
  });

  if (visits.length === 0) {
    return {
      total_visits: 0,
      trend: 'no_data',
      trend_label: 'No visits yet',
      dialysis_status: null,
      dialysis_status_label: null,
      current_class_label: null,
      explanation: 'No Dialysis / ESRD Risk assessments recorded yet.',
      visits: [],
    };
  }

  const latest = visits[visits.length - 1];
  const latestRisk =
    latest.probability_esrd !== null
      ? latest.probability_esrd * 100
      : latest.class_label === 'ESRD'
        ? 100
        : 0;

  if (visits.length === 1) {
    return {
      total_visits: 1,
      trend: 'single_visit',
      trend_label: 'Baseline visit recorded',
      dialysis_status: latest.dialysis_status,
      dialysis_status_label: latest.dialysis_status_label,
      current_class_label: latest.class_label,
      explanation: `1 baseline visit recorded (${latest.class_label}, dialysis/ESRD risk: ${latestRisk.toFixed(1)}%). Status: ${latest.dialysis_status_label}.`,
      visits,
    };
  }

  const first = visits[0];
  const firstRisk =
    first.probability_esrd !== null
      ? first.probability_esrd * 100
      : first.class_label === 'ESRD'
        ? 100
        : 0;
  const diff = latestRisk - firstRisk;
  const trend =
    diff >= 3 ? 'worsening' : diff <= -3 ? 'improving' : 'stable';
  const trend_label =
    trend === 'worsening'
      ? 'Risk Increasing'
      : trend === 'improving'
        ? 'Risk Decreasing'
        : 'Stable';

  return {
    total_visits: visits.length,
    trend,
    trend_label,
    dialysis_status: latest.dialysis_status,
    dialysis_status_label: latest.dialysis_status_label,
    current_class_label: latest.class_label,
    explanation: `Across ${visits.length} visits, ESRD / dialysis risk moved from ${firstRisk.toFixed(1)}% to ${latestRisk.toFixed(1)}%. Current status: ${latest.dialysis_status_label}.`,
    visits,
  };
}

function FollowStatusBadge({ patient }: { patient: DoctorPatient }) {
  if (patient.is_followed_by_me) {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
        Followed by you
      </span>
    );
  }

  if (patient.assigned_doctor_name) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
        Followed by {patient.assigned_doctor_name}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
      No attending doctor
    </span>
  );
}

function ResultValue({
  label,
  value,
}: {
  label: string;
  value: unknown;
}) {
  return (
    <div className="rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] p-3 min-w-0">
      <div className="text-[10px] uppercase tracking-wide text-[#7D8994] mb-1">
        {label.replaceAll('_', ' ')}
      </div>
      <div className="text-sm font-semibold text-[#1A242D] break-words">
        {displayValue(value)}
      </div>
    </div>
  );
}

function ScreeningVisitsCard({ visits }: { visits: StoredAssessment[] }) {
  const [selectedIdx, setSelectedIdx] = useState<number>(
    Math.max(0, visits.length - 1)
  );

  useEffect(() => {
    setSelectedIdx(Math.max(0, visits.length - 1));
  }, [visits.length]);

  const info = SECTION_INFO.model1_uci_ckd;
  const active = visits[selectedIdx] ?? visits[visits.length - 1];

  const classLabel =
    (active?.result_data?.class_label as string | undefined) || '—';
  const rawProb = active?.result_data?.probability_ckd;
  const probText =
    typeof rawProb === 'number' && Number.isFinite(rawProb)
      ? `${(rawProb * 100).toFixed(1)}%`
      : '—';

  return (
    <section className="nephro-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EAEFF1] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[#1E4E68]" />
          <div>
            <h3 className="text-[15px] font-semibold text-[#1A242D]">
              {info.title}
            </h3>
            <p className="text-xs text-[#6B7782] mt-1">{info.subtitle}</p>
          </div>
        </div>

        <span
          className={`text-[10px] font-semibold px-2.5 py-1 rounded-full ${
            active
              ? 'bg-[#E8F3ED] text-[#34745A]'
              : 'bg-[#F1F3F5] text-[#687580]'
          }`}
        >
          {visits.length > 0 ? `${visits.length} visit(s) saved` : 'No result yet'}
        </span>
      </div>

      <div className="p-5">
        {!active ? (
          <p className="text-sm text-[#7D8994]">
            No CKD Classification visits recorded yet.
          </p>
        ) : (
          <>
            {visits.length > 1 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {visits.map((visit, idx) => {
                  const label =
                    (visit.result_data?.class_label as string | undefined) ||
                    'Result';
                  const isActive = idx === selectedIdx;
                  const isCkd = label === 'CKD';
                  return (
                    <button
                      key={visit.id}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'border-[#1E4E68] bg-[#EEF3F6] text-[#1E4E68]'
                          : 'border-[#E2E7EB] bg-white text-[#5C6873] hover:bg-[#F7F9FA]'
                      }`}
                    >
                      Visit {idx + 1} ·{' '}
                      <span
                        className={
                          isCkd ? 'text-[#A94E48]' : 'text-[#2E7D64]'
                        }
                      >
                        {label}
                      </span>{' '}
                      ({formatShortDate(visit.created_at)})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <p className="text-xs text-[#6B7782]">
                <Calendar className="w-3.5 h-3.5 inline mr-1.5" />
                Visit {selectedIdx + 1} · {formatDate(active.created_at)}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ResultValue label="Classification" value={classLabel} />
              <ResultValue label="CKD Probability" value={probText} />
            </div>

            {active.input_data &&
              Object.keys(active.input_data).length > 0 && (
                <details className="mt-5 group">
                  <summary className="cursor-pointer text-xs font-semibold text-[#1E4E68] flex items-center gap-2">
                    <ChevronDown className="w-4 h-4 group-open:rotate-180 transition-transform" />
                    View submitted clinical inputs (Visit {selectedIdx + 1})
                  </summary>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                    {Object.entries(active.input_data).map(([key, value]) => (
                      <div
                        key={key}
                        className="flex justify-between gap-3 border-b border-[#EEF2F4] py-2"
                      >
                        <span className="text-xs text-[#6B7782] break-words">
                          {key}
                        </span>
                        <span className="text-xs font-semibold text-[#1A242D] text-right break-words">
                          {displayValue(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
          </>
        )}
      </div>
    </section>
  );
}

type ProgressionCurveMetric = 'risk' | 'survival' | 'egfr';

function DiseaseProgressionCard({ tracking }: { tracking: Model2Tracking }) {
  const [metric, setMetric] = useState<ProgressionCurveMetric>('risk');
  const [selectedVisitIdx, setSelectedVisitIdx] = useState<number>(
    Math.max(0, tracking.visits.length - 1)
  );

  useEffect(() => {
    setSelectedVisitIdx(Math.max(0, tracking.visits.length - 1));
  }, [tracking.visits.length]);

  const visits = tracking.visits;
  const activeVisit = visits[selectedVisitIdx] ?? visits[visits.length - 1];

  const trendBadgeStyle =
    tracking.trend === 'improving'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : tracking.trend === 'worsening'
        ? 'bg-red-50 text-red-700 border-red-200'
        : tracking.trend === 'stable'
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';

  const TrendIcon =
    tracking.trend === 'improving'
      ? TrendingDown
      : tracking.trend === 'worsening'
        ? TrendingUp
        : Minus;

  const strokeColor =
    metric === 'risk'
      ? '#C0564B'
      : metric === 'survival'
        ? '#2E7D64'
        : '#1E4E68';

  const fillColor =
    metric === 'risk'
      ? 'rgba(192, 86, 75, 0.12)'
      : metric === 'survival'
        ? 'rgba(46, 125, 100, 0.12)'
        : 'rgba(30, 78, 104, 0.12)';

  const getMetricValue = (v: Model2VisitPoint): number => {
    if (metric === 'risk') {
      return Number(((v.event_probability ?? 0) * 100).toFixed(1));
    }
    if (metric === 'survival') {
      return Number(((v.survival_probability ?? 0) * 100).toFixed(1));
    }
    return Number((v.egfr ?? 0).toFixed(1));
  };

  const unit = metric === 'egfr' ? ' mL/min' : '%';

  const width = 680;
  const height = 240;
  const padLeft = 48;
  const padRight = 28;
  const padTop = 24;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = visits.map(getMetricValue);
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 100;

  const yMin =
    metric === 'egfr'
      ? Math.max(0, Math.floor((rawMin - 10) / 10) * 10)
      : 0;
  const yMax =
    metric === 'egfr'
      ? Math.max(yMin + 20, Math.ceil((rawMax + 10) / 10) * 10)
      : 100;

  const points = visits.map((v, idx) => {
    const x =
      visits.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (visits.length - 1)) * plotW;
    const val = getMetricValue(v);
    const ratio = yMax === yMin ? 0.5 : (val - yMin) / (yMax - yMin);
    const y = padTop + plotH - ratio * plotH;
    return { x, y, val, visit: v, idx };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
          padTop + plotH
        ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: Math.round(yMin + t * (yMax - yMin)),
    y: padTop + plotH - t * plotH,
  }));

  return (
    <section className="nephro-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EAEFF1] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[#1E4E68]" />
          <div>
            <h3 className="text-[15px] font-semibold text-[#1A242D]">
              {SECTION_INFO.model2_survival.title}
            </h3>
            <p className="text-xs text-[#6B7782] mt-0.5">
              {SECTION_INFO.model2_survival.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tracking.current_stage && (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#EEF3F6] text-[#1E4E68]">
              Stage {tracking.current_stage}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${trendBadgeStyle}`}
          >
            <TrendIcon className="w-3.5 h-3.5" />
            {tracking.trend_label}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {visits.length === 0 ? (
          <p className="text-sm text-[#7D8994]">
            No Disease Progression &amp; Follow-up visits have been saved for
            this patient yet.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#F2F5F7] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setMetric('risk')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    metric === 'risk'
                      ? 'bg-white text-[#1A242D] shadow-sm'
                      : 'text-[#6B7782] hover:text-[#1A242D]'
                  }`}
                >
                  Progression Risk (%)
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('survival')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    metric === 'survival'
                      ? 'bg-white text-[#1A242D] shadow-sm'
                      : 'text-[#6B7782] hover:text-[#1A242D]'
                  }`}
                >
                  Survival Prob (%)
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('egfr')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    metric === 'egfr'
                      ? 'bg-white text-[#1A242D] shadow-sm'
                      : 'text-[#6B7782] hover:text-[#1A242D]'
                  }`}
                >
                  eGFR (mL/min)
                </button>
              </div>

              <span className="text-xs text-[#6B7782]">
                {visits.length} visit(s) tracked
              </span>
            </div>

            <div className="rounded-xl border border-[#E2E7EB] bg-[#FAFBFD] p-3">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="Disease progression longitudinal evolution curve"
              >
                {yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={padLeft}
                      y1={tick.y}
                      x2={width - padRight}
                      y2={tick.y}
                      stroke="#E5EBEF"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 8}
                      y={tick.y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#7D8994"
                    >
                      {tick.val}
                      {metric === 'egfr' ? '' : '%'}
                    </text>
                  </g>
                ))}

                {areaPath && <path d={areaPath} fill={fillColor} />}

                {points.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {points.map((p) => {
                  const isActive = p.idx === selectedVisitIdx;
                  return (
                    <g
                      key={p.visit.visit_number}
                      className="cursor-pointer"
                      onClick={() => setSelectedVisitIdx(p.idx)}
                    >
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isActive ? 7 : 5}
                        fill={isActive ? strokeColor : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth="2.5"
                      />
                      <text
                        x={p.x}
                        y={p.y - 11}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="#1A242D"
                      >
                        {p.val}
                        {unit}
                      </text>
                      <text
                        x={p.x}
                        y={padTop + plotH + 18}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isActive ? '700' : '500'}
                        fill={isActive ? '#1E4E68' : '#5C6873'}
                      >
                        Visit {p.visit.visit_number}
                      </text>
                      <text
                        x={p.x}
                        y={padTop + plotH + 31}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#7D8994"
                      >
                        {formatShortDate(p.visit.created_at)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {activeVisit && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <ResultValue
                  label={`Visit ${activeVisit.visit_number} Stage`}
                  value={`${activeVisit.stage} (${activeVisit.stage_label})`}
                />
                <ResultValue
                  label="eGFR"
                  value={
                    activeVisit.egfr !== null
                      ? `${activeVisit.egfr.toFixed(1)} mL/min`
                      : '—'
                  }
                />
                <ResultValue
                  label="Progression Risk"
                  value={
                    activeVisit.event_probability !== null
                      ? `${(activeVisit.event_probability * 100).toFixed(1)}%`
                      : '—'
                  }
                />
                <ResultValue
                  label="Survival Probability"
                  value={
                    activeVisit.survival_probability !== null
                      ? `${(activeVisit.survival_probability * 100).toFixed(1)}%`
                      : '—'
                  }
                />
              </div>
            )}

            <div className="rounded-xl border border-[#DCE5EA] bg-[#F4F8FA] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1E4E68] mb-1">
                Clinical Progression Interpretation
              </p>
              <p className="text-sm text-[#1A242D] leading-relaxed">
                {cleanExplanationText(tracking.explanation)}
              </p>
            </div>

            <details className="group">
              <summary className="cursor-pointer text-xs font-semibold text-[#1E4E68] flex items-center gap-2">
                <ChevronDown className="w-4 h-4 group-open:rotate-180 transition-transform" />
                View all visits comparison ({visits.length})
              </summary>

              <div className="overflow-x-auto mt-3">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAFBFB] text-[10px] uppercase text-[#6B7782]">
                      <th className="py-2 px-3">Visit</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Stage</th>
                      <th className="py-2 px-3">eGFR</th>
                      <th className="py-2 px-3">Risk %</th>
                      <th className="py-2 px-3">Survival %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F4]">
                    {visits.map((v) => (
                      <tr key={v.visit_number}>
                        <td className="py-2 px-3 font-semibold text-[#1A242D]">
                          Visit {v.visit_number}
                        </td>
                        <td className="py-2 px-3 text-[#5C6873]">
                          {formatDate(v.created_at)}
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#1E4E68]">
                          {v.stage}
                        </td>
                        <td className="py-2 px-3">
                          {v.egfr !== null ? `${v.egfr.toFixed(1)}` : '—'}
                        </td>
                        <td className="py-2 px-3">
                          {v.event_probability !== null
                            ? `${(v.event_probability * 100).toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="py-2 px-3">
                          {v.survival_probability !== null
                            ? `${(v.survival_probability * 100).toFixed(1)}%`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>
    </section>
  );
}

type DialysisCurveMetric = 'dialysis_risk' | 'acr' | 'egfr';

function DialysisRiskCard({ tracking }: { tracking: Model3Tracking }) {
  const [metric, setMetric] = useState<DialysisCurveMetric>('dialysis_risk');
  const [selectedVisitIdx, setSelectedVisitIdx] = useState<number>(
    Math.max(0, tracking.visits.length - 1)
  );

  useEffect(() => {
    setSelectedVisitIdx(Math.max(0, tracking.visits.length - 1));
  }, [tracking.visits.length]);

  const visits = tracking.visits;
  const activeVisit = visits[selectedVisitIdx] ?? visits[visits.length - 1];

  const statusBadgeStyle =
    tracking.dialysis_status === 'high'
      ? 'bg-red-50 text-red-700 border-red-200'
      : tracking.dialysis_status === 'moderate'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  const trendBadgeStyle =
    tracking.trend === 'improving'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : tracking.trend === 'worsening'
        ? 'bg-red-50 text-red-700 border-red-200'
        : tracking.trend === 'stable'
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';

  const TrendIcon =
    tracking.trend === 'improving'
      ? TrendingDown
      : tracking.trend === 'worsening'
        ? TrendingUp
        : Minus;

  const strokeColor =
    metric === 'dialysis_risk'
      ? '#8E3B46'
      : metric === 'acr'
        ? '#B07D34'
        : '#1E4E68';

  const fillColor =
    metric === 'dialysis_risk'
      ? 'rgba(142, 59, 70, 0.12)'
      : metric === 'acr'
        ? 'rgba(176, 125, 52, 0.12)'
        : 'rgba(30, 78, 104, 0.12)';

  const getMetricValue = (v: Model3VisitPoint): number => {
    if (metric === 'dialysis_risk') {
      if (v.probability_esrd !== null) {
        return Number((v.probability_esrd * 100).toFixed(1));
      }
      return v.class_label === 'ESRD' ? 100 : 0;
    }
    if (metric === 'acr') {
      return Number((v.acr_mg_g ?? 0).toFixed(0));
    }
    return Number((v.egfr ?? 0).toFixed(1));
  };

  const unit =
    metric === 'dialysis_risk'
      ? '%'
      : metric === 'acr'
        ? ' mg/g'
        : ' mL/min';

  const width = 680;
  const height = 240;
  const padLeft = 52;
  const padRight = 32;
  const padTop = 24;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = visits.map(getMetricValue);
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 100;

  const yMin =
    metric === 'dialysis_risk'
      ? 0
      : metric === 'acr'
        ? 0
        : Math.max(0, Math.floor((rawMin - 10) / 10) * 10);

  const yMax =
    metric === 'dialysis_risk'
      ? 100
      : metric === 'acr'
        ? Math.max(100, Math.ceil((rawMax + 50) / 50) * 50)
        : Math.max(yMin + 20, Math.ceil((rawMax + 10) / 10) * 10);

  const points = visits.map((v, idx) => {
    const x =
      visits.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (visits.length - 1)) * plotW;
    const val = getMetricValue(v);
    const ratio = yMax === yMin ? 0.5 : (val - yMin) / (yMax - yMin);
    const y = padTop + plotH - ratio * plotH;
    return { x, y, val, visit: v, idx };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
          padTop + plotH
        ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: Math.round(yMin + t * (yMax - yMin)),
    y: padTop + plotH - t * plotH,
  }));

  return (
    <section className="nephro-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EAEFF1] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[#8E3B46]" />
          <div>
            <h3 className="text-[15px] font-semibold text-[#1A242D]">
              {SECTION_INFO.model3_esrd.title}
            </h3>
            <p className="text-xs text-[#6B7782] mt-0.5">
              {SECTION_INFO.model3_esrd.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tracking.dialysis_status_label && (
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${statusBadgeStyle}`}
            >
              {tracking.dialysis_status_label}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${trendBadgeStyle}`}
          >
            <TrendIcon className="w-3.5 h-3.5" />
            {tracking.trend_label}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {visits.length === 0 ? (
          <p className="text-sm text-[#7D8994]">
            No Dialysis / ESRD Risk Follow-up visits have been saved for this
            patient yet.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#F2F5F7] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setMetric('dialysis_risk')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    metric === 'dialysis_risk'
                      ? 'bg-white text-[#1A242D] shadow-sm'
                      : 'text-[#6B7782] hover:text-[#1A242D]'
                  }`}
                >
                  Dialysis / ESRD Risk (%)
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('acr')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    metric === 'acr'
                      ? 'bg-white text-[#1A242D] shadow-sm'
                      : 'text-[#6B7782] hover:text-[#1A242D]'
                  }`}
                >
                  Urine ACR (mg/g)
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('egfr')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    metric === 'egfr'
                      ? 'bg-white text-[#1A242D] shadow-sm'
                      : 'text-[#6B7782] hover:text-[#1A242D]'
                  }`}
                >
                  eGFR (mL/min)
                </button>
              </div>

              <span className="text-xs text-[#6B7782]">
                {visits.length} visit(s) tracked
              </span>
            </div>

            <div className="rounded-xl border border-[#E2E7EB] bg-[#FAFBFD] p-3">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="Dialysis and ESRD longitudinal curve"
              >
                {yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={padLeft}
                      y1={tick.y}
                      x2={width - padRight}
                      y2={tick.y}
                      stroke="#E5EBEF"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 8}
                      y={tick.y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#7D8994"
                    >
                      {tick.val}
                      {metric === 'dialysis_risk' ? '%' : ''}
                    </text>
                  </g>
                ))}

                {areaPath && <path d={areaPath} fill={fillColor} />}

                {points.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {points.map((p) => {
                  const isActive = p.idx === selectedVisitIdx;
                  return (
                    <g
                      key={p.visit.visit_number}
                      className="cursor-pointer"
                      onClick={() => setSelectedVisitIdx(p.idx)}
                    >
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isActive ? 7 : 5}
                        fill={isActive ? strokeColor : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth="2.5"
                      />
                      <text
                        x={p.x}
                        y={p.y - 11}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="#1A242D"
                      >
                        {p.val}
                        {unit}
                      </text>
                      <text
                        x={p.x}
                        y={padTop + plotH + 18}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isActive ? '700' : '500'}
                        fill={isActive ? '#8E3B46' : '#5C6873'}
                      >
                        Visit {p.visit.visit_number}
                      </text>
                      <text
                        x={p.x}
                        y={padTop + plotH + 31}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#7D8994"
                      >
                        {formatShortDate(p.visit.created_at)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {activeVisit && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <ResultValue
                  label={`Visit ${activeVisit.visit_number} Classification`}
                  value={activeVisit.class_label}
                />
                <ResultValue
                  label="Dialysis / ESRD Risk"
                  value={
                    activeVisit.probability_esrd !== null
                      ? `${(activeVisit.probability_esrd * 100).toFixed(1)}%`
                      : '—'
                  }
                />
                <ResultValue
                  label="Urine ACR"
                  value={
                    activeVisit.acr_mg_g !== null
                      ? `${activeVisit.acr_mg_g.toFixed(0)} mg/g`
                      : '—'
                  }
                />
                <ResultValue
                  label="eGFR"
                  value={
                    activeVisit.egfr !== null
                      ? `${activeVisit.egfr.toFixed(1)} mL/min`
                      : '—'
                  }
                />
              </div>
            )}

            <div className="rounded-xl border border-[#E6D9DC] bg-[#FAF4F5] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E3B46] mb-1">
                Dialysis &amp; ESRD Clinical Interpretation
              </p>
              <p className="text-sm text-[#1A242D] leading-relaxed">
                {cleanExplanationText(tracking.explanation)}
              </p>
            </div>

            <details className="group">
              <summary className="cursor-pointer text-xs font-semibold text-[#1E4E68] flex items-center gap-2">
                <ChevronDown className="w-4 h-4 group-open:rotate-180 transition-transform" />
                View all dialysis / ESRD visits ({visits.length})
              </summary>

              <div className="overflow-x-auto mt-3">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAFBFB] text-[10px] uppercase text-[#6B7782]">
                      <th className="py-2 px-3">Visit</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Class</th>
                      <th className="py-2 px-3">Dialysis Risk %</th>
                      <th className="py-2 px-3">ACR (mg/g)</th>
                      <th className="py-2 px-3">eGFR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F4]">
                    {visits.map((v) => (
                      <tr key={v.visit_number}>
                        <td className="py-2 px-3 font-semibold text-[#1A242D]">
                          Visit {v.visit_number}
                        </td>
                        <td className="py-2 px-3 text-[#5C6873]">
                          {formatDate(v.created_at)}
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#8E3B46]">
                          {v.class_label}
                        </td>
                        <td className="py-2 px-3">
                          {v.probability_esrd !== null
                            ? `${(v.probability_esrd * 100).toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="py-2 px-3">
                          {v.acr_mg_g !== null
                            ? `${v.acr_mg_g.toFixed(0)}`
                            : '—'}
                        </td>
                        <td className="py-2 px-3">
                          {v.egfr !== null ? `${v.egfr.toFixed(1)}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>
    </section>
  );
}

export function DoctorPortal({
  accessToken,
  doctorName,
  onDoctorNameUpdated,
  selectedPatientId,
  onSelectPatient,
  searchQuery,
}: DoctorPortalProps) {
  const [doctorPatients, setDoctorPatients] = useState<DoctorPatient[]>([]);
  const [serverDoctorName, setServerDoctorName] = useState(doctorName || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [editingDoctorName, setEditingDoctorName] = useState(false);
  const [doctorNameDraft, setDoctorNameDraft] = useState(doctorName || '');
  const [savingDoctorName, setSavingDoctorName] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState('');

  const loadPatients = async (showRefresh = false) => {
    if (!accessToken) {
      setError('Your session has expired. Please sign in again.');
      setLoading(false);
      return;
    }

    if (showRefresh) setRefreshing(true);
    else setLoading(true);

    setError('');

    try {
      const response = await fetchDoctorPatients(accessToken);

      const records: DoctorPatient[] = Array.isArray(response)
        ? response
        : Array.isArray(response?.patients)
          ? response.patients
          : [];

      if (response?.doctor_name) {
        setServerDoctorName(response.doctor_name);
        setDoctorNameDraft(response.doctor_name);
      }

      setDoctorPatients(records);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load patients from the server.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadPatients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const filteredPatients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return doctorPatients.filter((patient) => {
      const name = patient.full_name || patient.name || '';
      const email = patient.email || '';
      const doctor = patient.assigned_doctor_name || '';
      const risk = getPatientOverallRisk(patient).toLowerCase();

      return (
        !query ||
        name.toLowerCase().includes(query) ||
        email.toLowerCase().includes(query) ||
        doctor.toLowerCase().includes(query) ||
        risk.includes(query) ||
        String(patient.id).includes(query)
      );
    });
  }, [doctorPatients, searchQuery]);

  const selectedPatient = useMemo(() => {
    return (
      doctorPatients.find(
        (patient) => String(patient.id) === String(selectedPatientId)
      ) ??
      filteredPatients[0] ??
      doctorPatients[0]
    );
  }, [doctorPatients, filteredPatients, selectedPatientId]);

  useEffect(() => {
    if (
      selectedPatient &&
      String(selectedPatient.id) !== String(selectedPatientId)
    ) {
      onSelectPatient(String(selectedPatient.id));
    }
  }, [selectedPatient, selectedPatientId, onSelectPatient]);

  const assessments = useMemo(() => {
    return [...(selectedPatient?.assessments ?? [])].sort((a, b) => {
      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  }, [selectedPatient]);

  const model1Visits = useMemo(() => {
    return assessments
      .filter((a) => a.model_name === 'model1_uci_ckd')
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  }, [assessments]);

  const model2Tracking = useMemo(() => {
    if (selectedPatient?.model2_tracking) {
      return selectedPatient.model2_tracking;
    }
    return buildFallbackTracking(assessments);
  }, [selectedPatient, assessments]);

  const model3Tracking = useMemo(() => {
    if (selectedPatient?.model3_tracking) {
      return selectedPatient.model3_tracking;
    }
    return buildFallbackModel3Tracking(assessments);
  }, [selectedPatient, assessments]);

  const handleSaveDoctorName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = doctorNameDraft.trim();
    if (trimmed.length < 2) return;

    setSavingDoctorName(true);
    try {
      const updated = await updateDoctorProfileName(trimmed, accessToken);
      setServerDoctorName(updated.full_name);
      onDoctorNameUpdated?.(updated.full_name);
      setEditingDoctorName(false);
      await loadPatients(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update doctor name.'
      );
    } finally {
      setSavingDoctorName(false);
    }
  };

  const handleAddNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPatient) return;

    const trimmed = noteText.trim();
    if (trimmed.length < 2) {
      setNoteError('Please enter at least 2 characters for the clinical note.');
      return;
    }

    setNoteError('');
    setSavingNote(true);

    try {
      await addDoctorNote(selectedPatient.id, trimmed, accessToken);
      setNoteText('');
      await loadPatients(true);
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : 'Could not save clinical note.'
      );
    } finally {
      setSavingNote(false);
    }
  };

  const patientName =
    selectedPatient?.full_name ||
    selectedPatient?.name ||
    'Selected patient';

  const resolvedAge =
    selectedPatient?.age ?? calculateAge(selectedPatient?.date_of_birth);

  const selectedPatientRisk = selectedPatient
    ? getPatientOverallRisk(selectedPatient)
    : 'No Data';

  if (loading) {
    return (
      <main className="max-w-[1400px] mx-auto px-6 py-20">
        <div className="nephro-card p-10 text-center">
          <RefreshCw className="w-7 h-7 mx-auto mb-3 text-[#1E4E68] animate-spin" />
          <p className="text-sm text-[#5C6873]">
            Loading patients and saved assessments...
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="max-w-[1400px] mx-auto px-6 py-16">
        <div className="nephro-card p-8 text-center">
          <AlertCircle className="w-8 h-8 mx-auto mb-3 text-[#A94E48]" />
          <h2 className="text-lg font-semibold text-[#1A242D]">
            Could not load the doctor dashboard
          </h2>
          <p className="text-sm text-[#A94E48] mt-2 break-words">{error}</p>
          <button
            type="button"
            onClick={() => void loadPatients(true)}
            disabled={refreshing}
            className="mt-5 h-10 px-5 rounded-xl bg-[#1E4E68] text-white text-sm font-semibold disabled:opacity-60"
          >
            {refreshing ? 'Retrying...' : 'Try again'}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 pb-16 pt-3 animate-nephro-in">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5 mb-6 border-b border-[#D8E0E4]">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-[#1A242D]">
            Doctor Dashboard
          </h1>
          <p className="text-xs text-[#6B7782] mt-1">
            All patient records, clinical results, and longitudinal follow-up
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#1E4E68]">
            <Stethoscope className="w-3.5 h-3.5" />
            {editingDoctorName ? (
              <form
                onSubmit={handleSaveDoctorName}
                className="inline-flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={doctorNameDraft}
                  onChange={(e) => setDoctorNameDraft(e.target.value)}
                  placeholder="e.g. Dr. Elena Rostova"
                  className="h-8 rounded-lg border border-[#DCE2E6] bg-white px-2.5 text-xs text-[#1A242D]"
                />
                <button
                  type="submit"
                  disabled={savingDoctorName}
                  className="h-8 px-3 rounded-lg bg-[#1E4E68] text-white text-xs font-semibold"
                >
                  {savingDoctorName ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingDoctorName(false)}
                  className="h-8 px-2 text-xs text-[#6B7782]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <span>
                  Signed in as:{' '}
                  <strong>{serverDoctorName || doctorName || 'Doctor'}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingDoctorName(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DCE2E6] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1E4E68] hover:bg-[#F6F8F9]"
                >
                  <Pencil className="w-3 h-3" />
                  Edit name
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[#6B7782]">
            {doctorPatients.length} patient(s)
          </span>
          <button
            type="button"
            onClick={() => void loadPatients(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-lg border border-[#DCE2E6] text-xs font-semibold text-[#1E4E68] hover:bg-[#F6F8F9] disabled:opacity-60 inline-flex items-center gap-2"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        </div>
      </header>

      {doctorPatients.length === 0 ? (
        <section className="nephro-card p-10 text-center">
          <Users className="w-8 h-8 mx-auto mb-3 text-[#6B7782]" />
          <h2 className="text-lg font-semibold text-[#1A242D]">
            No patient records available
          </h2>
          <p className="text-sm text-[#6B7782] mt-2">
            Patients will appear here after their accounts are registered.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 flex flex-col gap-5">
            {!selectedPatient ? (
              <div className="nephro-card p-8 text-center text-sm text-[#6B7782]">
                No matching patient selected.
              </div>
            ) : (
              <>
                <section className="nephro-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold text-[#1A242D]">
                        {patientName}
                      </h2>
                      <p className="text-xs text-[#6B7782] mt-1">
                        Patient ID: {selectedPatient.id}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <PatientRiskBadge risk={selectedPatientRisk} />
                      <FollowStatusBadge patient={selectedPatient} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-5">
                    <ResultValue label="Email" value={selectedPatient.email} />
                    <ResultValue label="Age" value={resolvedAge ?? '—'} />
                    <ResultValue
                      label="Gender"
                      value={selectedPatient.gender || '—'}
                    />
                    <ResultValue
                      label="Attending Doctor"
                      value={
                        selectedPatient.is_followed_by_me
                          ? `${selectedPatient.assigned_doctor_name || serverDoctorName} (You)`
                          : selectedPatient.assigned_doctor_name || 'Not assigned'
                      }
                    />
                  </div>

                  {selectedPatient.phone && (
                    <p className="text-xs text-[#6B7782] mt-4">
                      Phone: {selectedPatient.phone}
                    </p>
                  )}

                  {selectedPatient.address && (
                    <p className="text-xs text-[#6B7782] mt-1">
                      Address: {selectedPatient.address}
                    </p>
                  )}
                </section>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[#1A242D]">
                        Clinical Results
                      </h2>
                      <p className="text-xs text-[#6B7782] mt-1">
                        CKD screening per visit, disease progression tracking,
                        and dialysis / ESRD risk across all visits.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4">
                    <ScreeningVisitsCard visits={model1Visits} />
                    <DiseaseProgressionCard tracking={model2Tracking} />
                    <DialysisRiskCard tracking={model3Tracking} />
                  </div>
                </div>

                <section className="nephro-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#EAEFF1] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#1E4E68]" />
                      <h3 className="text-[15px] font-semibold text-[#1A242D]">
                        Medical Follow-up Notes
                      </h3>
                    </div>
                    <span className="text-[11px] text-[#6B7782]">
                      Sent as: {serverDoctorName || doctorName || 'Doctor'}
                    </span>
                  </div>

                  <div className="p-5 space-y-4">
                    <form onSubmit={handleAddNote} className="space-y-3">
                      <textarea
                        rows={3}
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Write clinical observations, follow-up plan, or recommendations for this patient..."
                        className="w-full rounded-xl border border-[#DCE2E6] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1E4E68]"
                      />
                      {noteError && (
                        <p className="text-xs text-[#A94E48]">{noteError}</p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingNote}
                          className="h-9 px-4 rounded-lg bg-[#1E4E68] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {savingNote ? 'Saving...' : 'Send Note'}
                        </button>
                      </div>
                    </form>

                    <div className="divide-y divide-[#EEF2F4]">
                      {(selectedPatient.notes ?? []).length === 0 ? (
                        <p className="text-sm text-[#7D8994] pt-2">
                          No medical notes recorded for this patient yet.
                        </p>
                      ) : (
                        (selectedPatient.notes ?? []).map((note) => (
                          <div key={note.id} className="py-3">
                            <p className="text-sm text-[#1A242D] whitespace-pre-wrap">
                              {note.note_text}
                            </p>
                            <p className="text-[11px] text-[#6B7782] mt-1">
                              Written by:{' '}
                              <strong>
                                {note.doctor_name ||
                                  note.doctor_email ||
                                  'Doctor'}
                              </strong>{' '}
                              · {formatDate(note.created_at)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>

                <div className="rounded-xl border border-[#E2E7EB] bg-[#F8FAFB] p-4 text-xs text-[#5C6873] leading-relaxed">
                  <strong className="text-[#1A242D]">Important:</strong>{' '}
                  These clinical outputs are informational AI-assisted
                  predictions. They are not a confirmed diagnosis and must be
                  interpreted alongside clinical assessment and validated
                  laboratory results.
                </div>
              </>
            )}
          </section>

          <aside className="lg:col-span-4 lg:sticky lg:top-6">
            <section className="nephro-card overflow-hidden">
              <div className="px-5 py-5 border-b border-[#EAEFF1]">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-[#5C6873]" />
                  <h2 className="text-[15px] font-semibold text-[#1A242D]">
                    Monitored Patients
                  </h2>
                </div>
                <p className="text-xs text-[#6B7782] mt-1">
                  Select any patient to review their results or send a note.
                </p>
              </div>

              <div className="divide-y divide-[#EEF2F4] max-h-[65vh] overflow-y-auto">
                {filteredPatients.length === 0 ? (
                  <p className="p-5 text-sm text-[#7D8994]">
                    No matching patients found.
                  </p>
                ) : (
                  filteredPatients.map((patient) => {
                    const active =
                      String(patient.id) === String(selectedPatient?.id);

                    const name =
                      patient.full_name || patient.name || 'Patient';

                    const count = patient.assessments?.length ?? 0;
                    const patientRisk = getPatientOverallRisk(patient);

                    return (
                      <button
                        key={patient.id}
                        type="button"
                        onClick={() => onSelectPatient(String(patient.id))}
                        className={`w-full text-left px-5 py-4 hover:bg-[#F7F9FA] ${
                          active ? 'bg-[#EEF3F6]' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#1A242D] truncate">
                            {name}
                          </span>
                          <span className="text-[10px] text-[#1E4E68] font-semibold shrink-0">
                            {count} result(s)
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B7782] mt-1">
                          {patient.email || `Patient #${patient.id}`}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <PatientRiskBadge risk={patientRisk} />
                          <FollowStatusBadge patient={patient} />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}