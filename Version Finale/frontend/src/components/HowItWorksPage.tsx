import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import type { UserSession } from '../types';

interface HowItWorksPageProps {
  session: UserSession | null;
  onEnterPatientPortal: () => void;
  onEnterDoctorPortal: () => void;
}

const PATIENT_STEPS = [
  {
    step: '01',
    title: 'Sign in to your private space',
    description:
      'Enter your email and password, then select “I am a Patient”. Your personal results and appointments remain separate from the doctor workspace.',
    tip: 'If you are only visiting to learn first, you can browse this entire guide before signing in.',
  },
  {
    step: '02',
    title: 'Copy numbers straight from your lab sheet',
    description:
      'Open your most recent blood or urine test report and enter Creatinine, Urea, Albumin, Blood Pressure, Blood Sugar, Age, and Sex. Each box is placed on its own line so nothing feels crowded.',
    tip: 'Urine ACR is optional — leave it blank if your lab sheet did not include a urine test.',
  },
  {
    step: '03',
    title: 'Click “Analyze” for a clear written summary',
    description:
      'Right away, KidneySense states whether your numbers show signs of kidney disease or not, followed by a calm explanation in everyday language — no medical jargon required.',
    tip: 'Scroll back up to touch or hover the kidney illustration to inspect your blood flow, filtering power, and fluid balance.',
  },
  {
    step: '04',
    title: 'Track trends, ask questions, and book visits',
    description:
      'Every analysis saves to Past Checks so you can watch how your numbers change over time. Use the suggested questions during your doctor visit, and manage appointments from the top menu.',
    tip: 'If dialysis is part of your care plan (active sessions or stage G4/G5), the Dialysis tab appears automatically.',
  },
];

const PATIENT_RESULTS = [
  {
    label: 'No signs detected',
    dot: 'bg-[#3D7A64]',
    titleTone: 'text-[#275847]',
    surface: 'bg-[#F5F9F7]',
    meaning:
      'Your lab numbers fall within healthy ranges for filtering strength, waste removal, and blood pressure.',
    action:
      'Keep drinking adequate water, limit excess salt, stay active, and repeat routine blood work once a year.',
  },
  {
    label: 'Possible early signs',
    dot: 'bg-[#B07D34]',
    titleTone: 'text-[#7A5420]',
    surface: 'bg-[#FBF8F2]',
    meaning:
      'One or more markers are slightly outside typical levels. A single test alone does not confirm kidney disease, because dehydration or recent illness can shift values.',
    action:
      'Share your report with your doctor and plan a repeat lab check within a few weeks to confirm the trend.',
  },
  {
    label: 'Strong signs found',
    dot: 'bg-[#A94E48]',
    titleTone: 'text-[#843631]',
    surface: 'bg-[#FBF5F4]',
    meaning:
      'Several numbers suggest your kidneys may be working under noticeable strain and need closer medical evaluation.',
    action:
      'Book a doctor or kidney specialist appointment promptly and bring both this summary and your original lab printout.',
  },
];

const EGFR_STAGES = [
  { stage: 'G1', range: '90 or higher', plain: 'Normal, strong filtering power.' },
  { stage: 'G2', range: '60 – 89', plain: 'Slightly lower filtering, often still healthy with routine monitoring.' },
  { stage: 'G3a', range: '45 – 59', plain: 'Mild to moderate decrease — worth discussing with your doctor.' },
  { stage: 'G3b', range: '30 – 44', plain: 'Moderate to notable decrease — regular kidney follow-up helps.' },
  { stage: 'G4', range: '15 – 29', plain: 'Low filtering power — specialist nephrology care is important.' },
  { stage: 'G5', range: 'Under 15', plain: 'Very low filtering power — close ongoing treatment is needed.' },
];

const LAB_GLOSSARY = [
  {
    name: 'Creatinine',
    unit: 'mg/dL',
    typical: '0.6 – 1.2',
    where: 'Blood test (BMP / Renal panel)',
    meaning: 'A normal waste created by everyday muscle use that healthy kidneys clear smoothly.',
  },
  {
    name: 'Urea',
    unit: 'mg/dL',
    typical: '15 – 42',
    where: 'Blood test (BUN / Urea)',
    meaning: 'Waste left over when your body digests protein from food.',
  },
  {
    name: 'Albumin',
    unit: 'g/dL',
    typical: '3.6 – 5.0',
    where: 'Blood test (Serum Albumin)',
    meaning: 'An important blood protein that helps keep fluid properly balanced inside vessels.',
  },
  {
    name: 'Urine ACR',
    unit: 'mg/g',
    typical: 'Under 30',
    where: 'Urine test (optional)',
    meaning: 'Checks whether tiny amounts of protein are leaking into your urine.',
  },
  {
    name: 'Blood Pressure',
    unit: 'mmHg',
    typical: '90 – 119',
    where: 'Upper arm cuff (top number)',
    meaning: 'Measures how strongly blood presses against delicate kidney blood vessels.',
  },
  {
    name: 'Blood Sugar',
    unit: 'mg/dL',
    typical: '70 – 105',
    where: 'Fasting blood test',
    meaning: 'Shows glucose levels; steady sugar helps protect tiny kidney filters over time.',
  },
];

const PATIENT_FAQ = [
  {
    q: 'Does KidneySense replace a diagnosis from my doctor?',
    a: 'No. KidneySense is an educational screening tool that helps you understand lab values clearly before speaking with a qualified healthcare professional.',
  },
  {
    q: 'What if I do not have a Urine ACR value on my report?',
    a: 'You can safely leave the Urine ACR field empty. The summary still evaluates your blood markers, eGFR, blood pressure, and blood sugar.',
  },
  {
    q: 'Why can I not see the Dialysis tab in my menu?',
    a: 'To keep your workspace calm and relevant, Dialysis is only shown for doctors and for patients who have recorded dialysis care or advanced kidney stages (G4 or G5).',
  },
  {
    q: 'Can I erase a field and retype my number manually?',
    a: 'Yes. Every input box clears completely without locking to zero, so you can enter your exact lab printout values smoothly.',
  },
  {
    q: 'What if my lab report uses different units (like mmol/L or µmol/L)?',
    a: 'Check the unit written next to each number on your report. Values here use standard mg/dL (creatinine, urea, blood sugar), g/dL (albumin), mg/g (ACR), and mmHg (blood pressure). Ask your doctor or lab if you need a unit conversion.',
  },
];

const DOCTOR_STEPS = [
  {
    step: '01',
    title: 'Sign in with Doctor access',
    description:
      'Choose “I am a Doctor” after signing in to access the clinical workspace. Doctor and Patient portals remain strictly isolated.',
    tip: 'Patient search appears automatically in the top bar while working inside the Doctor Portal.',
  },
  {
    step: '02',
    title: 'Filter and select monitored patients',
    description:
      'Use the right-side directory to scan eGFR, stage, and risk level at a glance. Filter by High, Moderate, or Low risk or search by name and MRN.',
    tip: 'The selected patient’s next scheduled visit displays directly under their identity header.',
  },
  {
    step: '03',
    title: 'Evaluate staging, persistence, and risk drivers',
    description:
      'Review CKD-EPI 2021 eGFR staging (G1–G5) paired with albuminuria categories (A1–A3), 3-month persistence checks, conditional 2- and 5-year kidney failure risk estimates, and biomarker attribution.',
    tip: 'Each chart presents a single unified clinical assessment derived consistently across the patient’s latest panel.',
  },
  {
    step: '04',
    title: 'Document notes, visits, and dialysis logs',
    description:
      'Write medical observations, follow-up statuses, and next appointment dates directly below the patient summary card. Manage clinic visits in Appointments and patient treatments in Dialysis.',
    tip: 'Notes save persistently to the patient’s longitudinal record immediately.',
  },
];

const DOCTOR_STANDARDS = [
  {
    title: 'CKD-EPI 2021 & KDIGO staging',
    body: 'Race-free eGFR calculation paired with albuminuria categories (A1–A3) to standardize stage reporting across longitudinal visits.',
  },
  {
    title: '3-month persistence verification',
    body: 'Automatically checks the span between recorded assessments and flags whether findings meet the >90-day chronicity criterion.',
  },
  {
    title: 'Conditional 2- & 5-year risk',
    body: 'Displayed strictly when clinically eligible (eGFR below 60 mL/min/1.73m² with a documented urine ACR value), comparing standard and recalibrated estimates.',
  },
  {
    title: 'Longitudinal trends & attribution',
    body: 'Inspect eGFR, risk score, creatinine, urea, blood pressure, and glucose evolution alongside clear positive and negative biomarker contributions.',
  },
];

const DOCTOR_FAQ = [
  {
    q: 'Why is the 2- and 5-year risk card hidden for some patients?',
    a: 'By clinical guideline, long-term kidney failure risk estimates are only valid when eGFR is below 60 mL/min/1.73m² and a valid urine ACR value is recorded.',
  },
  {
    q: 'How are dialysis patients tracked?',
    a: 'Doctors see all active clinic dialysis sessions under the Dialysis page, can log new sessions with pre/post weights and blood pressure, and automatically update session counts on each patient record.',
  },
  {
    q: 'Can patients view my internal clinical view?',
    a: 'No. Authentication strictly separates roles — patients can only access the Patient Portal, their own Appointments, How it works, and Dialysis when clinically applicable.',
  },
];

export function HowItWorksPage({
  session,
  onEnterPatientPortal,
  onEnterDoctorPortal,
}: HowItWorksPageProps) {
  const canSeePatient = !session || session.role === 'patient';
  const canSeeDoctor = !session || session.role === 'doctor';
  const [audience, setAudience] = useState<'patient' | 'doctor'>(
    session?.role === 'doctor' ? 'doctor' : 'patient'
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const showPatient = canSeePatient && (!canSeeDoctor || audience === 'patient');
  const showDoctor = canSeeDoctor && (!canSeePatient || audience === 'doctor');
  const faqList = showPatient ? PATIENT_FAQ : DOCTOR_FAQ;

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 animate-nephro-in">
      {/* Editorial Header */}
      <header className="pb-6 border-b border-[#DFE5E9]">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#1A242D]">
          How it works
        </h1>
        <p className="text-sm sm:text-base text-[#5C6873] leading-relaxed mt-2.5 max-w-2xl">
          Everything you need to know about entering kidney lab results, understanding what each
          message means, scheduling visits, and navigating KidneySense safely.
        </p>

        {/* Underline role switch when signed out */}
        {canSeePatient && canSeeDoctor && (
          <div className="flex items-center gap-7 mt-6 -mb-[25px]">
            <button
              type="button"
              onClick={() => {
                setAudience('patient');
                setOpenFaqIndex(0);
              }}
              className={`pb-3 text-sm border-b-2 transition-colors cursor-pointer ${
                audience === 'patient'
                  ? 'border-[#1E4E68] text-[#1A242D] font-semibold'
                  : 'border-transparent text-[#6A7682] hover:text-[#1A242D]'
              }`}
            >
              Patient guide
            </button>
            <button
              type="button"
              onClick={() => {
                setAudience('doctor');
                setOpenFaqIndex(0);
              }}
              className={`pb-3 text-sm border-b-2 transition-colors cursor-pointer ${
                audience === 'doctor'
                  ? 'border-[#1E4E68] text-[#1A242D] font-semibold'
                  : 'border-transparent text-[#6A7682] hover:text-[#1A242D]'
              }`}
            >
              Doctor guide
            </button>
          </div>
        )}
      </header>

      {showPatient && (
        <div className="mt-8 space-y-10 animate-nephro-in">
          {/* Quick Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-8 border-b border-[#E3E8EC]">
            <div>
              <div className="text-xs font-semibold text-[#1E4E68] mb-1">1. Enter lab numbers</div>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                Copy six everyday values from your blood report (plus optional urine ACR).
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#1E4E68] mb-1">2. Get a direct answer</div>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                Read a plain-English summary stating whether signs of kidney strain were detected.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#1E4E68] mb-1">3. Follow up calmly</div>
              <p className="text-sm text-[#4D5A66] leading-relaxed">
                Track past checks, bring suggested questions, and book checkups in Appointments.
              </p>
            </div>
          </div>

          {/* Detailed Step-by-Step Sheet */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">Step-by-step instructions</h2>
            </div>
            <ol className="divide-y divide-[#EEF2F4]">
              {PATIENT_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="px-6 sm:px-8 py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-start"
                >
                  <div className="sm:col-span-1 text-xs font-semibold text-[#1E4E68] tabular-nums pt-0.5">
                    {item.step}
                  </div>
                  <div className="sm:col-span-11">
                    <h3 className="text-base font-semibold text-[#1A242D]">{item.title}</h3>
                    <p className="text-sm text-[#4D5A66] leading-relaxed mt-1.5">
                      {item.description}
                    </p>
                    <p className="text-xs text-[#6A7682] mt-2 leading-relaxed">
                      Tip: {item.tip}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Example Walkthrough */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">
                Example: from a lab sheet to your summary
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#EBF0F3]">
              <div className="p-6 sm:p-8">
                <div className="text-xs font-semibold text-[#6A7682] mb-3">Sample inputs</div>
                <dl className="divide-y divide-[#F0F4F6] text-sm tabular-nums">
                  <div className="flex justify-between py-2">
                    <dt className="text-[#5C6873]">Creatinine</dt>
                    <dd className="font-medium text-[#1A242D]">0.85 mg/dL</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#5C6873]">Urea</dt>
                    <dd className="font-medium text-[#1A242D]">26 mg/dL</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#5C6873]">Albumin</dt>
                    <dd className="font-medium text-[#1A242D]">4.3 g/dL</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#5C6873]">Blood Pressure</dt>
                    <dd className="font-medium text-[#1A242D]">118 mmHg</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#5C6873]">Blood Sugar</dt>
                    <dd className="font-medium text-[#1A242D]">92 mg/dL</dd>
                  </div>
                </dl>
              </div>
              <div className="p-6 sm:p-8 bg-[#F8FAFB]">
                <div className="text-xs font-semibold text-[#6A7682] mb-3">What you see back</div>
                <div className="flex items-center gap-2 text-base font-semibold text-[#275847]">
                  <span className="w-2 h-2 rounded-full bg-[#3D7A64]" />
                  <span>No signs of kidney disease detected</span>
                </div>
                <p className="text-sm text-[#4D5A66] leading-relaxed mt-3">
                  Your filtering power (eGFR) looks strong, your waste levels are well controlled,
                  and your blood pressure puts gentle, healthy pressure on your kidney vessels.
                </p>
                <p className="text-xs text-[#6A7682] mt-4">
                  Alongside this explanation, you receive clear next steps and questions you can
                  bring to your next routine checkup.
                </p>
              </div>
            </div>
          </section>

          {/* What the 3 Result Messages Mean */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">
                What your three possible results mean
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EBF0F3]">
              {PATIENT_RESULTS.map((r) => (
                <div key={r.label} className={`p-6 ${r.surface}`}>
                  <div className={`flex items-center gap-2 text-sm font-semibold ${r.titleTone}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${r.dot}`} />
                    <span>{r.label}</span>
                  </div>
                  <p className="text-xs text-[#3C4854] leading-relaxed mt-3">{r.meaning}</p>
                  <p className="text-xs text-[#5C6873] leading-relaxed mt-3 pt-3 border-t border-black/5">
                    <strong className="text-[#1A242D] font-medium">Next step:</strong> {r.action}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Understanding eGFR Stages */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">
                Understanding kidney stages (eGFR)
              </h2>
              <p className="text-xs text-[#6A7682] mt-0.5">
                eGFR estimates how much blood your kidneys clean every minute. Higher numbers mean
                stronger filtering.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EBF0F3] text-[11px] font-medium text-[#6A7682]">
                    <th className="py-3 px-6 sm:px-8 font-medium">Stage</th>
                    <th className="py-3 px-4 font-medium">eGFR range</th>
                    <th className="py-3 px-6 sm:px-8 font-medium">Plain meaning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4F6] text-sm">
                  {EGFR_STAGES.map((row) => (
                    <tr key={row.stage}>
                      <td className="py-3 px-6 sm:px-8 font-semibold text-[#1E4E68] whitespace-nowrap">
                        {row.stage}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-xs text-[#5C6873] whitespace-nowrap">
                        {row.range}
                      </td>
                      <td className="py-3 px-6 sm:px-8 text-xs text-[#4D5A66]">{row.plain}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Complete Lab Report Glossary */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">
                Where to find each number on your lab sheet
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#EBF0F3] text-[11px] font-medium text-[#6A7682]">
                    <th className="py-3 px-6 sm:px-8 font-medium">Measurement</th>
                    <th className="py-3 px-4 font-medium">Typical range</th>
                    <th className="py-3 px-4 font-medium">Found on</th>
                    <th className="py-3 px-6 sm:px-8 font-medium">Why it matters</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4F6] text-xs">
                  {LAB_GLOSSARY.map((item) => (
                    <tr key={item.name}>
                      <td className="py-3.5 px-6 sm:px-8 whitespace-nowrap font-semibold text-[#1A242D]">
                        {item.name}
                        <span className="font-normal text-[#87939E] ml-1">({item.unit})</span>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#5C6873] whitespace-nowrap">
                        {item.typical}
                      </td>
                      <td className="py-3.5 px-4 text-[#5C6873] whitespace-nowrap">
                        {item.where}
                      </td>
                      <td className="py-3.5 px-6 sm:px-8 text-[#4D5A66] leading-relaxed">
                        {item.meaning}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {showDoctor && (
        <div className="mt-8 space-y-10 animate-nephro-in">
          {/* Clinical Workflow Steps */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">Clinical workflow</h2>
            </div>
            <ol className="divide-y divide-[#EEF2F4]">
              {DOCTOR_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="px-6 sm:px-8 py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-start"
                >
                  <div className="sm:col-span-1 text-xs font-semibold text-[#1E4E68] tabular-nums pt-0.5">
                    {item.step}
                  </div>
                  <div className="sm:col-span-11">
                    <h3 className="text-base font-semibold text-[#1A242D]">{item.title}</h3>
                    <p className="text-sm text-[#4D5A66] leading-relaxed mt-1.5">
                      {item.description}
                    </p>
                    <p className="text-xs text-[#6A7682] mt-2 leading-relaxed">
                      Tip: {item.tip}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Clinical Standards Grid */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">
                Reference standards inside each chart
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#EBF0F3]">
              <div className="divide-y divide-[#EBF0F3]">
                {DOCTOR_STANDARDS.slice(0, 2).map((item) => (
                  <div key={item.title} className="p-6 sm:p-7">
                    <h3 className="text-sm font-semibold text-[#1A242D]">{item.title}</h3>
                    <p className="text-xs text-[#4D5A66] leading-relaxed mt-2">{item.body}</p>
                  </div>
                ))}
              </div>
              <div className="divide-y divide-[#EBF0F3]">
                {DOCTOR_STANDARDS.slice(2, 4).map((item) => (
                  <div key={item.title} className="p-6 sm:p-7">
                    <h3 className="text-sm font-semibold text-[#1A242D]">{item.title}</h3>
                    <p className="text-xs text-[#4D5A66] leading-relaxed mt-2">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Workspace Access Matrix */}
          <section className="bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
            <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
              <h2 className="text-base font-semibold text-[#1A242D]">
                Navigation &amp; role access
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EBF0F3] text-[11px] font-medium text-[#6A7682]">
                    <th className="py-3 px-6 sm:px-8 font-medium">Page</th>
                    <th className="py-3 px-4 font-medium">Patients</th>
                    <th className="py-3 px-6 sm:px-8 font-medium">Doctors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4F6] text-xs">
                  <tr>
                    <td className="py-3.5 px-6 sm:px-8 font-semibold text-[#1A242D]">
                      Patient / Doctor Portal
                    </td>
                    <td className="py-3.5 px-4 text-[#4D5A66]">Own lab results &amp; summary</td>
                    <td className="py-3.5 px-6 sm:px-8 text-[#4D5A66]">
                      All monitored charts, trends &amp; notes
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-6 sm:px-8 font-semibold text-[#1A242D]">
                      Appointments
                    </td>
                    <td className="py-3.5 px-4 text-[#4D5A66]">Book &amp; view personal visits</td>
                    <td className="py-3.5 px-6 sm:px-8 text-[#4D5A66]">
                      Manage schedule across all patients
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-6 sm:px-8 font-semibold text-[#1A242D]">Dialysis</td>
                    <td className="py-3.5 px-4 text-[#4D5A66]">
                      Only patients on dialysis or stage G4/G5
                    </td>
                    <td className="py-3.5 px-6 sm:px-8 text-[#4D5A66]">
                      Full session history &amp; logging
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Common Questions Accordion (tailored to active audience) */}
      <section className="mt-10 bg-white border border-[#E2E7EB] rounded-xl overflow-hidden">
        <div className="px-6 sm:px-8 py-4 border-b border-[#EBF0F3]">
          <h2 className="text-base font-semibold text-[#1A242D]">Common questions</h2>
        </div>
        <ul className="divide-y divide-[#EEF2F4]">
          {faqList.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <li key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full px-6 sm:px-8 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#FAFBFB] transition-colors"
                >
                  <span className="text-sm font-medium text-[#1A242D]">{item.q}</span>
                  <span className="text-[#6A7682] shrink-0">
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="px-6 sm:px-8 pb-5 text-sm text-[#4D5A66] leading-relaxed">
                    {item.a}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Primary Action */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-[#6A7682]">
          KidneySense supports informed conversations and never replaces professional medical care.
        </p>
        <button
          type="button"
          onClick={showDoctor ? onEnterDoctorPortal : onEnterPatientPortal}
          className="h-11 px-6 rounded-lg bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-medium transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <span>{showDoctor ? 'Open Doctor Portal' : 'Open Patient Portal'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </main>
  );
}
