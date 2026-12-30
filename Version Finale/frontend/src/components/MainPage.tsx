import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  ClipboardList,
  HeartHandshake,
  Stethoscope,
  TrendingUp,
} from 'lucide-react';
import type { UserSession } from '../types';
export const BILATERAL_KIDNEYS_IMAGE_URL = "/src/assets/images/bilateral_kidneys_3d_1798337391286.jpg";

interface MainPageProps {
  session: UserSession | null;
  onEnterPatientPortal: () => void;
  onEnterDoctorPortal: () => void;
}

type FocusItemId = 'patient' | 'kidneys' | 'trends' | 'doctor';

interface FocusItem {
  id: FocusItemId;
  title: string;
  subtitle: string;
  pointerLabel: string;
  calloutTitle: string;
  calloutBody: string;
  target: 'patient' | 'doctor';
}

const ALL_FOCUS_ITEMS: FocusItem[] = [
  {
    id: 'patient',
    title: 'Patient Check',
    subtitle: 'Simple, human guidance',
    pointerLabel: 'Check results',
    calloutTitle: 'Built for everyday clarity',
    calloutBody:
      'Enter your lab numbers to get warm, plain-language explanations with clear next steps.',
    target: 'patient',
  },
  {
    id: 'kidneys',
    title: 'Kidneys',
    subtitle: 'Early health screening',
    pointerLabel: 'Explore kidneys',
    calloutTitle: 'Both kidneys at a glance',
    calloutBody:
      'Follow filtering strength, protein balance, and early warning signs in a calm visual layout.',
    target: 'patient',
  },
  {
    id: 'trends',
    title: 'Lab History',
    subtitle: 'Follow visits over time',
    pointerLabel: 'View trends',
    calloutTitle: 'See change clearly',
    calloutBody:
      'Every checkup builds a clear timeline so subtle shifts in kidney health never go unnoticed.',
    target: 'doctor',
  },
  {
    id: 'doctor',
    title: 'Doctor Review',
    subtitle: 'Clinical follow-up space',
    pointerLabel: 'Doctor access',
    calloutTitle: 'Designed for care teams',
    calloutBody:
      'Inspect biomarkers, progression curves, and long-term estimates while recording follow-up notes.',
    target: 'doctor',
  },
];

export function MainPage({
  session,
  onEnterPatientPortal,
  onEnterDoctorPortal,
}: MainPageProps) {
  // Strictly scope visible navigation options to the authenticated user's role
  const visibleItems = session
    ? session.role === 'patient'
      ? ALL_FOCUS_ITEMS.filter((i) => i.target === 'patient')
      : ALL_FOCUS_ITEMS.filter((i) => i.target === 'doctor')
    : ALL_FOCUS_ITEMS;

  const defaultId: FocusItemId =
    session?.role === 'doctor' ? 'doctor' : 'kidneys';

  const [selectedId, setSelectedId] = useState<FocusItemId>(defaultId);

  const activeItem =
    visibleItems.find((i) => i.id === selectedId) ?? visibleItems[0];

  const handleGo = (target: 'patient' | 'doctor') => {
    // Enforce strict role separation on click as well
    if (session?.role === 'patient') {
      onEnterPatientPortal();
      return;
    }
    if (session?.role === 'doctor') {
      onEnterDoctorPortal();
      return;
    }
    if (target === 'patient') onEnterPatientPortal();
    else onEnterDoctorPortal();
  };

  const canSeePatient = !session || session.role === 'patient';
  const canSeeDoctor = !session || session.role === 'doctor';

  return (
    <main className="w-full pb-12 animate-nephro-in">
      {/* Frameless full-bleed editorial hero — kidneys float directly on the page canvas */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-8 min-h-[420px] lg:min-h-[560px] flex flex-col justify-between overflow-x-clip">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 items-center flex-1">
          {/* Title + Bilateral Kidneys stay side-by-side at ALL viewport widths */}
          <div className="lg:col-span-9 grid grid-cols-12 gap-3 sm:gap-6 lg:gap-8 items-center">
            {/* LEFT: Monumental Typography + Role-Appropriate Primary Action */}
            <div className="col-span-6 sm:col-span-5 z-20 flex flex-col items-start min-w-0">
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] text-slate-500 mb-3 sm:mb-5">
                KIDNEY HEALTH SYSTEM
              </span>

              <h1 className="text-[30px] sm:text-[50px] md:text-[58px] lg:text-[62px] xl:text-[74px] font-semibold tracking-[-0.035em] text-slate-900 leading-[1.01]">
                Kidneys
                <br />
                Decoded<span className="text-[#1E4E68]">.</span>
              </h1>

              <p className="text-xs sm:text-sm lg:text-[15px] text-slate-500 leading-relaxed mt-3.5 sm:mt-6 max-w-[310px]">
                {session?.role === 'patient'
                  ? 'Welcome back. Review your kidney lab numbers in plain, reassuring language.'
                  : session?.role === 'doctor'
                    ? 'Welcome back. Review your monitored patients, curves, and follow-up plans.'
                    : 'Clear, human-friendly kidney screening for patients and precise clinical tracking for doctors.'}
              </p>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-5 sm:mt-8">
                {canSeePatient && (
                  <button
                    type="button"
                    onClick={() => handleGo('patient')}
                    className="h-10 sm:h-12 px-4 sm:px-8 rounded-full bg-[#1E4E68] hover:bg-[#163B50] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold shadow-[0_12px_26px_-10px_rgba(30,78,104,0.45)] transition-all cursor-pointer whitespace-nowrap"
                  >
                    {session?.role === 'patient' ? 'Open my portal' : 'Start diagnosis'}
                  </button>
                )}

                {canSeeDoctor && (
                  <button
                    type="button"
                    onClick={() => handleGo('doctor')}
                    className={
                      session?.role === 'doctor'
                        ? 'h-10 sm:h-12 px-4 sm:px-8 rounded-full bg-[#1E4E68] hover:bg-[#163B50] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold shadow-[0_12px_26px_-10px_rgba(30,78,104,0.45)] transition-all cursor-pointer whitespace-nowrap'
                        : 'h-10 sm:h-12 px-2.5 sm:px-5 rounded-full text-slate-600 hover:text-[#1E4E68] text-xs sm:text-sm font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap'
                    }
                  >
                    <span>Doctor Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* RIGHT of Title: Clean pair of TWO Kidneys with a simple, soft blue hover effect */}
            <div className="col-span-6 sm:col-span-7 relative flex items-center justify-center min-w-0 py-2 sm:py-0 group">
              {/* Simple soft blue glow appears gently ONLY on mouse hover */}
              <div
                aria-hidden="true"
                className="absolute inset-0 m-auto w-[210px] h-[210px] sm:w-[340px] sm:h-[340px] lg:w-[410px] lg:h-[410px] rounded-full pointer-events-none opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 transition-all duration-500 ease-out"
                style={{
                  background:
                    'radial-gradient(circle, rgba(30, 78, 104, 0.16) 0%, rgba(61, 113, 140, 0.08) 48%, transparent 72%)',
                }}
              />

              <img
                src={BILATERAL_KIDNEYS_IMAGE_URL}
                alt="Photorealistic pair of two human kidneys with adrenal glands, renal vessels, and ureters"
                referrerPolicy="no-referrer"
                onClick={() => handleGo(activeItem.target)}
                className="relative z-10 w-full max-w-[230px] sm:max-w-[360px] md:max-w-[420px] lg:max-w-[460px] xl:max-w-[480px] h-auto object-contain select-none cursor-pointer transition-transform duration-500 ease-out group-hover:scale-[1.035] group-hover:-translate-y-1 group-hover:drop-shadow-[0_18px_28px_rgba(30,78,104,0.16)]"
              />

              {/* Clean dynamic floating pointer label */}
              <button
                type="button"
                onClick={() => handleGo(activeItem.target)}
                className="absolute top-[6%] right-0 sm:top-[18%] sm:right-[2%] z-20 flex items-center gap-1.5 sm:gap-2 cursor-pointer focus-visible:outline-none"
                aria-label={activeItem.pointerLabel}
              >
                <span className="relative flex items-center justify-center w-6 h-6 sm:w-9 sm:h-9 rounded-full bg-white/85 backdrop-blur-sm shadow-sm group-hover:scale-105 transition-transform">
                  <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#1E4E68]" />
                </span>
                <span className="px-2.5 py-1 sm:px-4 sm:py-1.5 rounded-full bg-white/95 text-[10px] sm:text-xs font-semibold text-slate-800 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.16)] group-hover:bg-[#1E4E68] group-hover:text-white transition-colors whitespace-nowrap">
                  {activeItem.pointerLabel}
                </span>
              </button>
            </div>
          </div>

          {/* RIGHT on desktop / Clean row below on smaller viewports */}
          <aside className="lg:col-span-3 z-20 flex flex-col">
            <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 mb-3 text-left lg:text-right">
              {session ? 'YOUR WORKSPACE' : 'EXPLORE SYSTEM'}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {visibleItems.map((item) => {
                const isActive = item.id === activeItem.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    onDoubleClick={() => handleGo(item.target)}
                    className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'bg-[#EBF2F6] border-[#9BB7C7] shadow-[0_10px_24px_-16px_rgba(30,78,104,0.35)]'
                        : 'bg-white/90 border-white hover:bg-white shadow-[0_6px_18px_-14px_rgba(15,23,42,0.12)]'
                    }`}
                  >
                    <span
                      className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center overflow-hidden ${
                        isActive ? 'bg-white/90' : 'bg-slate-50'
                      }`}
                    >
                      {item.id === 'kidneys' ? (
                        <img
                          src={BILATERAL_KIDNEYS_IMAGE_URL}
                          alt=""
                          aria-hidden="true"
                          className="w-9 h-9 object-contain"
                        />
                      ) : item.id === 'patient' ? (
                        <HeartHandshake className="w-5 h-5 text-[#1E4E68]" />
                      ) : item.id === 'trends' ? (
                        <TrendingUp className="w-5 h-5 text-[#1E4E68]" />
                      ) : (
                        <Stethoscope className="w-5 h-5 text-[#1E4E68]" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200/70">
              <div className="text-xs font-semibold text-slate-900">{activeItem.calloutTitle}</div>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-1">
                {activeItem.calloutBody}
              </p>
            </div>
          </aside>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-8 mt-4 text-[10px] font-medium tracking-[0.14em] text-slate-400">
          <span>KIDNEYSENSE</span>
          <span>MEDICAL INTELLIGENCE / HUMAN INSIGHT</span>
        </div>
      </section>

      {/* Role-isolated bottom cards */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 mt-4">
        <div
          className={`grid grid-cols-1 gap-5 ${
            canSeePatient && canSeeDoctor ? 'md:grid-cols-2' : 'max-w-2xl'
          }`}
        >
          {canSeePatient && (
            <div className="nephro-card p-7 flex flex-col justify-between">
              <div>
                <span className="w-11 h-11 rounded-2xl bg-[#EBF2F6] text-[#1E4E68] flex items-center justify-center mb-4">
                  <ClipboardList className="w-5 h-5" />
                </span>
                <h2 className="text-xl font-bold text-slate-900">Patient Portal</h2>
                <p className="text-sm text-slate-600 leading-relaxed mt-2">
                  Understand your kidney lab report in plain, reassuring language. Enter your
                  numbers and get a clear written result explaining what your values mean and what
                  to do next.
                </p>
              </div>
              <button
                type="button"
                onClick={onEnterPatientPortal}
                className="mt-6 h-11 px-5 rounded-full bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer w-fit"
              >
                <span>Open Patient Portal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {canSeeDoctor && (
            <div className="nephro-card p-7 flex flex-col justify-between">
              <div>
                <span className="w-11 h-11 rounded-2xl bg-[#0F172A] text-white flex items-center justify-center mb-4">
                  <Activity className="w-5 h-5" />
                </span>
                <h2 className="text-xl font-bold text-slate-900">Doctor Portal</h2>
                <p className="text-sm text-slate-600 leading-relaxed mt-2">
                  Review monitored patients with full clinical biomarkers, stage progression,
                  long-term risk estimates, longitudinal evolution curves, and a dedicated space to
                  record medical follow-up notes.
                </p>
              </div>
              <button
                type="button"
                onClick={onEnterDoctorPortal}
                className="mt-6 h-11 px-5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer w-fit"
              >
                <span>Open Doctor Portal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
