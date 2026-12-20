import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { ActiveCpu, Language } from '../game/types';
import { formatMoney, UI_STRINGS } from '../game/i18n';

interface LivePriceControlsProps {
  cpu: ActiveCpu;
  lang: Language;
  onAdjustPrice: (cpuId: string, nextPrice: number) => void;
  onAdjustMarketing: (cpuId: string, nextMarketing: number) => void;
}

export function LivePriceControls({
  cpu,
  lang,
  onAdjustPrice,
  onAdjustMarketing,
}: LivePriceControlsProps) {
  const [showPromo, setShowPromo] = useState(false);
  const t = UI_STRINGS[lang];

  const stepDown = Math.max(
    5,
    Math.min(cpu.retailPrice - 1, Math.round(cpu.retailPrice * 0.95))
  );
  const stepUp = Math.max(
    cpu.retailPrice + 1,
    Math.round(cpu.retailPrice * 1.05)
  );
  const currentPromo = cpu.weeklyMarketing ?? 0;
  const maxPromo = Math.max(10_000, Math.round(cpu.retailPrice * 120 / 500) * 500);
  const promoStep = maxPromo >= 50_000 ? 1_000 : 250;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAdjustPrice(cpu.id, stepDown)}
            aria-label={`${t.pricing.livePrice} -5% ${cpu.name}`}
            className="min-h-[36px] min-w-[46px] px-2 rounded-lg border border-slate-700/80 bg-[#0B0F17] font-mono-num text-xs font-bold text-slate-200 hover:border-cyan-400 active:scale-95 transition-all"
          >
            -5%
          </button>
          <span
            className="font-mono-num text-xs font-bold text-white min-w-[54px] text-center"
            data-testid={`live-price-${cpu.id}`}
          >
            {formatMoney(cpu.retailPrice)}
          </span>
          <button
            type="button"
            onClick={() => onAdjustPrice(cpu.id, stepUp)}
            aria-label={`${t.pricing.livePrice} +5% ${cpu.name}`}
            className="min-h-[36px] min-w-[46px] px-2 rounded-lg border border-slate-700/80 bg-[#0B0F17] font-mono-num text-xs font-bold text-slate-200 hover:border-cyan-400 active:scale-95 transition-all"
          >
            +5%
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowPromo((v) => !v)}
          aria-expanded={showPromo}
          className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
            showPromo || currentPromo > 0
              ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-700/80 bg-[#0B0F17] text-slate-300 hover:border-slate-600'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>
            {showPromo
              ? t.pricing.closeTune
              : currentPromo > 0
              ? `${formatMoney(currentPromo, true)}/${t.overview.weeksLeft}`
              : t.pricing.livePromo}
          </span>
        </button>
      </div>

      {showPromo && (
        <div className="rounded-lg border border-slate-800 bg-[#080C14] px-2.5 py-2 space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <label
              htmlFor={`promo-slider-${cpu.id}`}
              className="text-slate-400 font-medium"
            >
              {t.pricing.livePromo}
            </label>
            <span className="font-mono-num font-bold text-cyan-300">
              {formatMoney(currentPromo)} / {t.overview.weeksLeft}
            </span>
          </div>
          <input
            id={`promo-slider-${cpu.id}`}
            type="range"
            min={0}
            max={maxPromo}
            step={promoStep}
            value={Math.min(maxPromo, currentPromo)}
            onChange={(e) => onAdjustMarketing(cpu.id, Number(e.target.value))}
            className="silicon-slider"
          />
        </div>
      )}
    </div>
  );
}
