import { useState } from 'react';
import kidneyImage from '../assets/images/single_kidney_transparent.png';
import { TrendingUp } from 'lucide-react';
import type { PredictionResult } from '../types';

export const KIDNEY_3D_IMAGE_URL = kidneyImage;

interface KidneyAnatomyHeroProps {
  prediction: PredictionResult;
  egfrHistory: number[];
  /** When true, uses warmer plain-English labels for the Patient Portal */
  patientFriendly?: boolean;
}

export function KidneyAnatomyHero({
  prediction,
  egfrHistory,
  patientFriendly = false,
}: KidneyAnatomyHeroProps) {
  const [isActive, setIsActive] = useState(false);
  const [imgError, setImgError] = useState(false);

  const points =
    egfrHistory.length >= 2 ? egfrHistory.slice(-10) : [88, 90, 86, 92, prediction.egfr];
  const minVal = Math.min(...points) - 8;
  const maxVal = Math.max(...points) + 8;
  const range = Math.max(10, maxVal - minVal);
  const sparkPath = points
    .map((val, i) => {
      const x = (i / (points.length - 1)) * 100;
      const y = 34 - ((val - minVal) / range) * 28;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const bp = Math.round(prediction.inputs.bloodPressure);
  const bpInfo =
    bp < 90
      ? {
          status: patientFriendly ? 'Low' : 'Hypotension',
          comment: patientFriendly
            ? 'Low pressure — may reduce kidney flow'
            : 'Reduced Perfusion Pressure',
          tone: 'ochre' as const,
        }
      : bp < 120
        ? {
            status: patientFriendly ? 'Good' : 'Optimal',
            comment: patientFriendly
              ? 'Healthy, gentle blood flow'
              : 'Optimal Perfusion',
            tone: 'sage' as const,
          }
        : bp < 130
          ? {
              status: patientFriendly ? 'Elevated' : 'Elevated',
              comment: patientFriendly
                ? 'Mildly elevated — worth watching'
                : 'Mildly Elevated Load',
              tone: 'ochre' as const,
            }
          : bp < 140
            ? {
                status: patientFriendly ? 'High-ish' : 'Stage 1 Load',
                comment: patientFriendly
                  ? 'Extra pressure on kidney vessels'
                  : 'Borderline Resistance',
                tone: 'ochre' as const,
              }
            : bp < 180
              ? {
                  status: patientFriendly ? 'High' : 'Hypertensive',
                  comment: patientFriendly
                    ? 'High pressure straining kidney filters'
                    : 'Elevated Perfusion Load',
                  tone: 'clay' as const,
                }
              : {
                  status: patientFriendly ? 'Very high' : 'Critical Load',
                  comment: patientFriendly
                    ? 'Very high — seek prompt care'
                    : 'Severe Vascular Load',
                  tone: 'clay' as const,
                };

  const healthInfo =
    prediction.riskLevel === 'Low Risk'
      ? {
          status: patientFriendly ? 'Healthy' : `${prediction.stage} · Low Risk`,
          comment: patientFriendly ? 'Looks good right now' : 'Within target range',
          tone: 'sage' as const,
        }
      : prediction.riskLevel === 'Moderate Risk'
        ? {
            status: patientFriendly ? 'Needs watching' : `${prediction.stage} · Moderate`,
            comment: patientFriendly ? 'Early signs to follow' : 'Monitor progression',
            tone: 'ochre' as const,
          }
        : {
            status: patientFriendly ? 'Consult doctor' : `${prediction.stage} · High Risk`,
            comment: patientFriendly ? 'Possible kidney strain' : 'Clinical review advised',
            tone: 'clay' as const,
          };

  const egfrInfo =
    prediction.egfr >= 90
      ? {
          comment: patientFriendly ? 'Strong filtering' : 'Normal clearance',
          stroke: '#2C6B8A',
          dot: '#1E4E68',
          tone: 'sage' as const,
        }
      : prediction.egfr >= 60
        ? {
            comment: patientFriendly ? 'Mild dip to track' : 'Mildly decreased',
            stroke: '#3D718C',
            dot: '#1E4E68',
            tone: 'neutral' as const,
          }
        : prediction.egfr >= 45
          ? {
              comment: patientFriendly ? 'Reduced filtering' : 'Mild-to-moderate drop',
              stroke: '#B07D34',
              dot: '#7A5420',
              tone: 'ochre' as const,
            }
          : prediction.egfr >= 30
            ? {
                comment: patientFriendly ? 'Low filtering power' : 'Moderate-to-severe',
                stroke: '#A94E48',
                dot: '#843631',
                tone: 'clay' as const,
              }
            : {
                comment: patientFriendly ? 'Needs prompt care' : 'Severely reduced',
                stroke: '#843631',
                dot: '#843631',
                tone: 'clay' as const,
              };

  const fluidInfo =
    prediction.fluidGainKg <= 1.6
      ? {
          comment: patientFriendly ? 'Well balanced' : 'Balanced volume',
          tone: 'sage' as const,
        }
      : prediction.fluidGainKg <= 2.8
        ? {
            comment: patientFriendly ? 'Mild retention' : 'Watch fluid load',
            tone: 'ochre' as const,
          }
        : {
            comment: patientFriendly ? 'High fluid load' : 'Retention risk',
            tone: 'clay' as const,
          };

  const tonePalette = {
    sage: {
      dot: 'bg-[#3D7A64]',
      text: 'text-[#275847]',
      badgeBg: 'bg-[#EEF4F1] text-[#275847]',
      ringColor: 'rgba(61, 122, 100, 0.16)',
      orbColor: 'rgba(61, 113, 140, 0.18)',
      pinBg: 'bg-[#1A242D] hover:bg-[#1E4E68]',
      pinDot: 'bg-[#7BB7A0]',
    },
    neutral: {
      dot: 'bg-[#3D718C]',
      text: 'text-[#1E4E68]',
      badgeBg: 'bg-[#EEF3F6] text-[#1E4E68]',
      ringColor: 'rgba(61, 113, 140, 0.16)',
      orbColor: 'rgba(61, 113, 140, 0.18)',
      pinBg: 'bg-[#1A242D] hover:bg-[#1E4E68]',
      pinDot: 'bg-[#8BB4C9]',
    },
    ochre: {
      dot: 'bg-[#B07D34]',
      text: 'text-[#7A5420]',
      badgeBg: 'bg-[#F7F2E8] text-[#7A5420]',
      ringColor: 'rgba(176, 125, 52, 0.22)',
      orbColor: 'rgba(176, 125, 52, 0.16)',
      pinBg: 'bg-[#6E4E1F] hover:bg-[#593E18]',
      pinDot: 'bg-[#E6C58B]',
    },
    clay: {
      dot: 'bg-[#A94E48]',
      text: 'text-[#843631]',
      badgeBg: 'bg-[#F7EEED] text-[#843631]',
      ringColor: 'rgba(169, 78, 72, 0.22)',
      orbColor: 'rgba(169, 78, 72, 0.15)',
      pinBg: 'bg-[#7D3530] hover:bg-[#662925]',
      pinDot: 'bg-[#E6ADA9]',
    },
  };

  const orbPalette = tonePalette[healthInfo.tone];

  return (
    <div
      className="group relative w-full max-w-[440px] min-h-[310px] sm:min-h-[355px] flex items-center justify-center select-none"
      onMouseEnter={() => setIsActive(true)}
      onMouseLeave={() => setIsActive(false)}
    >
      {/* Layered concentric rounded ambient backdrop effects */}
      <div
        className={`absolute inset-0 m-auto rounded-full pointer-events-none transition-all duration-500 ease-out border border-[#C5D5DF]/60 ${
          isActive
            ? 'w-[300px] h-[300px] sm:w-[350px] sm:h-[350px] opacity-95 scale-[1.04]'
            : 'w-[285px] h-[285px] sm:w-[330px] sm:h-[330px] opacity-80 scale-100'
        }`}
        style={{
          background: `radial-gradient(circle, ${orbPalette.orbColor} 0%, rgba(255, 255, 255, 0.42) 55%, rgba(210, 224, 232, 0.18) 100%)`,
          boxShadow: 'inset 0 0 36px rgba(255, 255, 255, 0.65)',
        }}
        aria-hidden="true"
      />
      <div
        className={`absolute inset-0 m-auto rounded-full pointer-events-none transition-all duration-500 ease-out border ${
          isActive
            ? 'w-[235px] h-[235px] sm:w-[272px] sm:h-[272px] opacity-100 scale-[1.03]'
            : 'w-[222px] h-[222px] sm:w-[258px] sm:h-[258px] opacity-85 scale-100'
        }`}
        style={{
          borderColor: orbPalette.ringColor,
          background:
            'radial-gradient(circle, rgba(255, 255, 255, 0.55) 0%, rgba(235, 241, 245, 0.2) 72%, transparent 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className={`absolute inset-0 m-auto rounded-full pointer-events-none transition-all duration-700 ease-out border border-dashed border-[#B2C6D2]/45 ${
          isActive
            ? 'w-[325px] h-[325px] sm:w-[376px] sm:h-[376px] opacity-75 rotate-6'
            : 'w-[312px] h-[312px] sm:w-[360px] sm:h-[360px] opacity-40 rotate-0'
        }`}
        aria-hidden="true"
      />

      {/* Interactive Kidney Button — slightly smaller so rounded effects shine clearly around it */}
      <button
        type="button"
        onClick={() => setIsActive((v) => !v)}
        aria-expanded={isActive}
        aria-label="Inspect kidney details and blood flow"
        className="relative z-10 flex items-center justify-center w-[186px] sm:w-[222px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E68]/30 rounded-full"
      >
        {!imgError ? (
          <img
            src={KIDNEY_3D_IMAGE_URL}
            alt="Photorealistic 3D anatomical human kidney showing the renal artery, renal vein, and ureter"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-auto object-contain transition-transform duration-500 ease-out ${
              isActive ? 'scale-[1.035]' : 'scale-100'
            }`}
          />
        ) : (
          <div className="w-44 h-44 rounded-full bg-[#EBF2F6]/80 border border-[#BDD0DC] flex flex-col items-center justify-center text-center p-5">
            <TrendingUp className="w-6 h-6 text-[#1E4E68] mb-2" />
            <span className="text-sm font-semibold text-[#1A242D]">Kidney Model</span>
            <span className="text-xs text-[#5C6873] mt-1">eGFR {prediction.egfr}</span>
          </div>
        )}
      </button>

      {/* Top-Left Status Chip — reacts to overall risk & adds a short comment */}
      <div className="absolute top-3 left-0 sm:left-1 z-20 nephro-glass rounded-2xl px-3.5 py-2 transition-all duration-300 max-w-[152px]">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#5C6873] leading-tight">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tonePalette[healthInfo.tone].dot}`} />
          <span>{patientFriendly ? 'Kidney Health' : 'Kidney Rate'}</span>
        </div>
        <div className={`text-xs font-semibold mt-0.5 tabular-nums ${tonePalette[healthInfo.tone].text}`}>
          {healthInfo.status}
        </div>
        <div className="text-[10px] text-[#5C6873] leading-tight mt-0.5">
          {healthInfo.comment}
        </div>
      </div>

      {/* Upper-Right Interactive Blood Flow Pin + Dynamic Expandable Card on Hover/Tap */}
      <div className="absolute top-10 right-0 sm:right-1 z-30 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setIsActive((v) => !v)}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-white shadow-sm transition-all cursor-pointer ${
            isActive && bpInfo.tone === 'sage'
              ? 'bg-[#1E4E68]'
              : tonePalette[bpInfo.tone].pinBg
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full transition-transform ${tonePalette[bpInfo.tone].pinDot} ${
              isActive ? 'scale-125' : ''
            }`}
          />
          <span>{patientFriendly ? 'Blood Flow' : 'Vascular'}</span>
        </button>

        {isActive && (
          <div className="mt-2 w-52 nephro-glass rounded-2xl p-3 text-left animate-nephro-in">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-medium text-[#5C6873]">
                {patientFriendly ? 'Blood Pressure' : 'Renal Perfusion'}
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${tonePalette[bpInfo.tone].badgeBg}`}
              >
                {bpInfo.status}
              </span>
            </div>
            <div className="text-sm font-semibold text-[#1A242D] tabular-nums mt-1">
              {bp} mmHg
            </div>
            <div className={`text-[11px] mt-0.5 leading-snug font-medium ${tonePalette[bpInfo.tone].text}`}>
              {bpInfo.comment}
            </div>
          </div>
        )}
      </div>

      {/* Floating Frosted Glass eGFR Sparkline Card — color & comment react to eGFR */}
      <div className="absolute bottom-3 right-0 sm:right-1 z-20 w-[166px] nephro-glass rounded-2xl p-3 transition-transform duration-300 group-hover:-translate-y-0.5">
        <div className="flex items-center gap-2 mb-1">
          <span
            className="w-6 h-6 rounded-full text-white flex items-center justify-center"
            style={{ backgroundColor: egfrInfo.dot }}
          >
            <TrendingUp className="w-3 h-3" />
          </span>
          <span className="text-[11px] font-semibold text-[#1A242D]">
            {patientFriendly ? 'Filtering Power' : 'eGFR'}
          </span>
        </div>

        <svg viewBox="0 0 100 38" className="w-full h-8 overflow-visible" aria-hidden="true">
          <path
            d={sparkPath}
            fill="none"
            stroke={egfrInfo.stroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="100"
            cy={
              34 -
              (((points[points.length - 1] ?? prediction.egfr) - minVal) / range) * 28
            }
            r="3"
            fill={egfrInfo.dot}
          />
        </svg>

        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-xl font-bold text-[#1A242D] tabular-nums leading-none">
            {prediction.egfr}
          </span>
          <span className="text-[10px] font-medium text-[#5C6873]">
            {patientFriendly ? 'eGFR' : 'mL/min'}
          </span>
        </div>
        <div className="text-[10px] text-[#5C6873] leading-tight mt-0.5">
          {egfrInfo.comment}
        </div>
      </div>

      {/* Bottom-left Fluid Balance Card — reacts with status dot & short comment */}
      <div className="absolute bottom-3 left-0 sm:left-1 z-20 nephro-glass rounded-2xl px-3.5 py-2 transition-transform duration-300 group-hover:-translate-y-0.5 max-w-[148px]">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#5C6873] leading-tight">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tonePalette[fluidInfo.tone].dot}`} />
          <span>{patientFriendly ? 'Fluid Balance' : 'Avg Fluid Balance'}</span>
        </div>
        <div className="text-sm font-semibold text-[#1A242D] mt-0.5 tabular-nums">
          {prediction.fluidGainKg.toFixed(1)} kg
        </div>
        <div className={`text-[10px] leading-tight mt-0.5 font-medium ${tonePalette[fluidInfo.tone].text}`}>
          {fluidInfo.comment}
        </div>
      </div>
    </div>
  );
}
export function KidneyAnatomyHeroEmpty() {
  return (
    <div className="relative w-full max-w-[440px] min-h-[310px] sm:min-h-[355px] flex items-center justify-center">
      <div
        className="absolute w-[285px] h-[285px] sm:w-[330px] sm:h-[330px] rounded-full border border-[#C5D5DF]/60"
        style={{
          background:
            'radial-gradient(circle, rgba(61, 113, 140, 0.18) 0%, rgba(255,255,255,0.42) 55%, rgba(210,224,232,0.18) 100%)',
        }}
      />
      <div className="absolute w-[222px] h-[222px] sm:w-[258px] sm:h-[258px] rounded-full border border-[#B2C6D2]/60" />
      <div className="absolute w-[312px] h-[312px] sm:w-[360px] sm:h-[360px] rounded-full border border-dashed border-[#B2C6D2]/45" />

      <img
        src={KIDNEY_3D_IMAGE_URL}
        alt="3D anatomical kidney illustration"
        className="relative z-10 w-[186px] sm:w-[222px] h-auto object-contain"
      />

      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 nephro-glass rounded-xl px-4 py-2 text-xs text-[#5C6873] whitespace-nowrap">
        Your kidney health overview
      </div>
    </div>
  );
}