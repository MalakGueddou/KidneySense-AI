import { useState } from 'react';
import kidneyImage from '../assets/images/single_kidney_transparent.png';
import { TrendingUp, Activity, FlaskConical } from 'lucide-react';

interface KidneyAnatomyHeroLiveProps {
  resultLabel: 'CKD' | 'Non-CKD' | null;
  bloodPressure: number | null;
  egfr: number | null;
  creatinine: number | null;
  urineAlbumin: number | null;
}

export function KidneyAnatomyHeroLive({
  resultLabel,
  bloodPressure,
  egfr,
  creatinine,
  urineAlbumin,
}: KidneyAnatomyHeroLiveProps) {
  const [isActive, setIsActive] = useState(false);

  const valid = (value: number | null) =>
    value !== null && Number.isFinite(value);

  const resultTone =
    resultLabel === 'CKD'
      ? 'text-[#843631]'
      : resultLabel === 'Non-CKD'
        ? 'text-[#275847]'
        : 'text-[#5C6873]';

  const egfrTone = valid(egfr)
    ? egfr! < 60
      ? '#A94E48'
      : egfr! < 90
        ? '#B07D34'
        : '#1E4E68'
    : '#8BAFC2';

  return (
    <div
      className="group relative w-full max-w-[440px] min-h-[310px] sm:min-h-[355px] flex items-center justify-center select-none"
      onMouseEnter={() => setIsActive(true)}
      onMouseLeave={() => setIsActive(false)}
    >
      {/* Original ambient kidney background */}
      <div
        className={`absolute inset-0 m-auto rounded-full pointer-events-none transition-all duration-500 ease-out border border-[#C5D5DF]/60 ${
          isActive
            ? 'w-[300px] h-[300px] sm:w-[350px] sm:h-[350px] opacity-95 scale-[1.04]'
            : 'w-[285px] h-[285px] sm:w-[330px] sm:h-[330px] opacity-80 scale-100'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(61,113,140,0.18) 0%, rgba(255,255,255,0.42) 55%, rgba(210,224,232,0.18) 100%)',
          boxShadow: 'inset 0 0 36px rgba(255,255,255,0.65)',
        }}
      />

      <div
        className="absolute inset-0 m-auto rounded-full pointer-events-none border border-[#B2C6D2]/60 transition-all duration-500"
        style={{
          width: isActive ? '272px' : '258px',
          height: isActive ? '272px' : '258px',
          background:
            'radial-gradient(circle, rgba(255,255,255,0.55) 0%, rgba(235,241,245,0.2) 72%, transparent 100%)',
        }}
      />

      <div
        className={`absolute inset-0 m-auto rounded-full pointer-events-none border border-dashed border-[#B2C6D2]/45 transition-all duration-700 ${
          isActive ? 'w-[376px] h-[376px] rotate-6' : 'w-[360px] h-[360px]'
        }`}
      />

      {/* Original central kidney image */}
      <button
        type="button"
        onClick={() => setIsActive((value) => !value)}
        aria-expanded={isActive}
        aria-label="Inspect kidney overview"
        className="relative z-10 flex items-center justify-center w-[186px] sm:w-[222px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E68]/30 rounded-full"
      >
        <img
          src={kidneyImage}
          alt="3D anatomical kidney illustration"
          className={`w-full h-auto object-contain transition-transform duration-500 ${
            isActive ? 'scale-[1.035]' : 'scale-100'
          }`}
        />
      </button>

      {/* Top-left: real backend screening result */}
      <div className="absolute top-3 left-0 sm:left-1 z-20 nephro-glass rounded-2xl px-3.5 py-2 transition-all duration-300 max-w-[152px]">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#5C6873] leading-tight">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              resultLabel === 'CKD'
                ? 'bg-[#A94E48]'
                : resultLabel === 'Non-CKD'
                  ? 'bg-[#3D7A64]'
                  : 'bg-[#8BAFC2]'
            }`}
          />
          Kidney Health
        </div>
        <div className={`text-xs font-semibold mt-0.5 ${resultTone}`}>
          {resultLabel ?? 'Awaiting analysis'}
        </div>
        <div className="text-[10px] text-[#5C6873] leading-tight mt-0.5">
          Backend screening result
        </div>
      </div>

      {/* Top-right: interactive blood pressure card */}
      <div className="absolute top-10 right-0 sm:right-1 z-30 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setIsActive((value) => !value)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-white shadow-sm transition-all cursor-pointer bg-[#1E4E68] hover:bg-[#163B50]"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#8BB4C9]" />
          Blood Flow
        </button>

        {isActive && (
          <div className="mt-2 w-52 nephro-glass rounded-2xl p-3 text-left animate-nephro-in">
            <div className="text-[10px] font-medium text-[#5C6873]">
              Systolic Blood Pressure
            </div>
            <div className="text-sm font-semibold text-[#1A242D] tabular-nums mt-1">
              {valid(bloodPressure)
                ? `${bloodPressure} mmHg`
                : 'Not entered'}
            </div>
            <div className="text-[11px] mt-0.5 leading-snug text-[#5C6873]">
              {valid(bloodPressure)
                ? 'Value entered in your laboratory profile'
                : 'Enter your blood pressure in the form'}
            </div>
          </div>
        )}
      </div>

      {/* Bottom-right: eGFR card, without fabricated history */}
      <div className="absolute bottom-3 right-0 sm:right-1 z-20 w-[166px] nephro-glass rounded-2xl p-3 transition-transform duration-300 group-hover:-translate-y-0.5">
        <div className="flex items-center gap-2 mb-1">
          <span
            className="w-6 h-6 rounded-full text-white flex items-center justify-center"
            style={{ backgroundColor: egfrTone }}
          >
            <TrendingUp className="w-3 h-3" />
          </span>
          <span className="text-[11px] font-semibold text-[#1A242D]">
            Filtering Power
          </span>
        </div>

        <div className="h-8 flex items-center">
          <Activity className="w-full h-5 text-[#9CB7C5]" />
        </div>

        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-xl font-bold text-[#1A242D] tabular-nums leading-none">
            {valid(egfr) ? egfr : '—'}
          </span>
          <span className="text-[10px] font-medium text-[#5C6873]">
            mL/min/1.73m²
          </span>
        </div>
        <div className="text-[10px] text-[#5C6873] leading-tight mt-0.5">
          {valid(egfr) ? 'Entered eGFR value' : 'eGFR not available'}
        </div>
      </div>

      {/* Bottom-left: real laboratory profile instead of invented fluid balance */}
      <div className="absolute bottom-3 left-0 sm:left-1 z-20 nephro-glass rounded-2xl px-3.5 py-2 transition-transform duration-300 group-hover:-translate-y-0.5 max-w-[148px]">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#5C6873] leading-tight">
          <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[#3D718C]" />
          Laboratory Profile
        </div>

        <div className="flex items-center gap-1.5 mt-1">
          <FlaskConical className="w-3.5 h-3.5 text-[#1E4E68] shrink-0" />
          <span className="text-xs font-semibold text-[#1A242D] tabular-nums">
            {valid(creatinine) ? `${creatinine} mg/dL` : '—'}
          </span>
        </div>

        <div className="text-[10px] text-[#5C6873] leading-tight mt-0.5">
          Creatinine
        </div>

        <div className="text-[10px] text-[#5C6873] leading-tight mt-1">
          Urine albumin: {valid(urineAlbumin) ? `${urineAlbumin}/5` : '—'}
        </div>
      </div>
    </div>
  );
}
