import { useState } from 'react';
import type { PredictionResult } from '../types';

interface FiltrationBarChartProps {
  assessments: PredictionResult[];
  selectedId: string;
  onSelectAssessment: (id: string) => void;
}

export function FiltrationBarChart({
  assessments,
  selectedId,
  onSelectAssessment,
}: FiltrationBarChartProps) {
  const [metric, setMetric] = useState<'egfr' | 'risk'>('egfr');

  const recent = assessments.slice(-12);
  const bars = recent.map((a) => ({
    id: a.id,
    displayDate: a.displayDate,
    value: metric === 'egfr' ? a.egfr : a.riskProbability,
  }));

  const maxVal = metric === 'egfr' ? 130 : 100;
  const activeIdx = Math.max(
    0,
    bars.findIndex((b) => b.id === selectedId)
  );
  const activeBar = bars[activeIdx] ?? bars[bars.length - 1];

  return (
    <div className="bg-white border border-[#E2E7EB] rounded-xl p-6 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#6A7682]">
            {metric === 'egfr' ? 'Filtering power over time' : 'Risk score over time'}
          </div>
          <div className="flex items-baseline gap-2 mt-1 tabular-nums">
            <span className="text-2xl font-semibold text-[#1A242D]">
              {activeBar ? activeBar.value : '—'}
            </span>
            {activeBar && (
              <span className="text-xs text-[#6A7682]">
                {metric === 'egfr' ? 'mL/min' : '%'} · {activeBar.displayDate}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setMetric('egfr')}
            className={`pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              metric === 'egfr'
                ? 'border-[#1E4E68] text-[#1A242D] font-semibold'
                : 'border-transparent text-[#6A7682] hover:text-[#1A242D]'
            }`}
          >
            eGFR
          </button>
          <button
            type="button"
            onClick={() => setMetric('risk')}
            className={`pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              metric === 'risk'
                ? 'border-[#1E4E68] text-[#1A242D] font-semibold'
                : 'border-transparent text-[#6A7682] hover:text-[#1A242D]'
            }`}
          >
            Risk %
          </button>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-end justify-between gap-2 h-[140px]">
          {bars.map((bar) => {
            const isActive = bar.id === (activeBar?.id ?? '');
            const heightPct = Math.max(14, Math.min(100, (bar.value / maxVal) * 100));
            return (
              <button
                key={bar.id}
                type="button"
                onClick={() => onSelectAssessment(bar.id)}
                title={`${bar.displayDate}: ${bar.value}${metric === 'egfr' ? ' mL/min' : '%'}`}
                className="group flex-1 h-full flex flex-col items-center justify-end cursor-pointer focus-visible:outline-none"
                aria-label={`Select check from ${bar.displayDate}`}
              >
                <span
                  className={`w-full max-w-[12px] rounded-t-sm transition-colors duration-200 ${
                    isActive
                      ? 'bg-[#1E4E68]'
                      : 'bg-[#DDE5EA] group-hover:bg-[#A6BFCE]'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#87939E] pt-2.5 mt-1 border-t border-[#EDF1F3] tabular-nums">
          <span>{bars[0]?.displayDate ?? ''}</span>
          {bars.length > 2 && <span>{bars[Math.floor(bars.length / 2)]?.displayDate ?? ''}</span>}
          <span>{bars[bars.length - 1]?.displayDate ?? ''}</span>
        </div>
      </div>
    </div>
  );
}

interface BalanceIndexGaugeProps {
  score: number;
  status: 'Near Ideal' | 'Monitor Closely' | 'Action Needed';
}

export function BalanceIndexGauge({ score, status }: BalanceIndexGaugeProps) {
  const totalTicks = 36;
  const activeTicks = Math.round(score * totalTicks);

  const meta =
    status === 'Near Ideal'
      ? { dot: 'bg-[#3D7A64]', text: 'text-[#275847]', fill: 'bg-[#2C6B8A]' }
      : status === 'Monitor Closely'
        ? { dot: 'bg-[#B07D34]', text: 'text-[#7A5420]', fill: 'bg-[#B07D34]' }
        : { dot: 'bg-[#A94E48]', text: 'text-[#843631]', fill: 'bg-[#A94E48]' };

  return (
    <div className="bg-white border border-[#E2E7EB] rounded-xl p-6 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-[#6A7682]">Overall balance score</div>
          <div className="text-2xl font-semibold text-[#1A242D] tabular-nums mt-1">
            {score.toFixed(2)}
            <span className="text-xs font-normal text-[#87939E] ml-1">/ 1.00</span>
          </div>
        </div>

        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.text} whitespace-nowrap`}>
          <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
          <span>{status}</span>
        </span>
      </div>

      <div className="mt-6">
        <div
          className="flex items-end justify-between gap-[3px] h-10"
          role="img"
          aria-label={`Balance score ${score.toFixed(2)} out of 1.00, ${status}`}
        >
          {Array.from({ length: totalTicks }).map((_, idx) => {
            const isFilled = idx < activeTicks;
            const heightClass = idx % 5 === 0 ? 'h-9' : idx % 2 === 0 ? 'h-7' : 'h-6';
            return (
              <span
                key={idx}
                className={`flex-1 rounded-[1px] transition-colors duration-300 ${heightClass} ${
                  isFilled ? meta.fill : 'bg-[#E6ECEF]'
                }`}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] text-[#87939E] pt-2.5 mt-1 border-t border-[#EDF1F3]">
          <span>Needs care</span>
          <span>Balanced</span>
        </div>
      </div>
    </div>
  );
}
