import React, { useMemo, useState } from 'react';
import { Flame, Gauge, RefreshCw, Sparkles, X, Zap } from 'lucide-react';
import type { ActiveCpu, Language } from '../game/types';
import { calculateRevisionPreview, detectRevisionBadge } from '../game/simulation';
import { UI_STRINGS, formatMoney, formatNodeSize } from '../game/i18n';
import { playSliderTick, playTick } from '../game/soundEngine';

interface RevisionModalProps {
  cpu: ActiveCpu;
  currentYear: number;
  nodeMaturity: number;
  cash: number;
  lang: Language;
  onStart: (targetCpuId: string, newName: string, newRetailPrice: number) => void;
  onClose: () => void;
}

export const RevisionModal: React.FC<RevisionModalProps> = ({
  cpu,
  currentYear,
  nodeMaturity,
  cash,
  lang,
  onStart,
  onClose,
}) => {
  const t = UI_STRINGS[lang];
  const preview = useMemo(
    () => calculateRevisionPreview(cpu, currentYear, nodeMaturity),
    [cpu, currentYear, nodeMaturity]
  );

  const [newName, setNewName] = useState(preview.suggestedNames[0]);
  const [retailPrice, setRetailPrice] = useState(preview.suggestedPrice);

  const minPrice = Math.max(10, Math.round(cpu.unitCost * 0.9));
  const maxPrice = Math.max(
    minPrice + 200,
    Math.round(Math.max(cpu.retailPrice, preview.suggestedPrice) * 2.2)
  );
  const priceStep = maxPrice > 5000 ? 100 : maxPrice > 1000 ? 25 : 5;
  const canAfford = cash >= preview.revisionCost;
  const badge = detectRevisionBadge(newName);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-cyan-500/40 bg-[#0D131F] shadow-2xl shadow-cyan-950/50">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0D131F]/95 backdrop-blur">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-100 truncate">
                {t.revision.modalTitle}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {cpu.name} · {formatNodeSize(cpu.nodeNm)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              playTick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <p className="text-xs text-slate-300 leading-relaxed">
            {t.revision.modalSubtitle}
          </p>

          {/* Before / After Comparison */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-emerald-300 font-semibold mb-1">
                <Gauge className="w-3 h-3" />
                <span>{t.revision.perfGain}</span>
              </div>
              <div className="font-mono text-sm font-bold text-emerald-300">
                +{preview.perfBoostPct}%
              </div>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5 truncate">
                {cpu.multiCoreScore} → {preview.newMultiCore}
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-cyan-300 font-semibold mb-1">
                <Flame className="w-3 h-3" />
                <span>{t.revision.tdpDrop}</span>
              </div>
              <div className="font-mono text-sm font-bold text-cyan-300">
                -{preview.tdpReductionPct}%
              </div>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5 truncate">
                {cpu.tdpWatts}W → {preview.newTdpWatts}W
              </div>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-amber-300 font-semibold mb-1">
                <Sparkles className="w-3 h-3" />
                <span>{t.revision.freshness}</span>
              </div>
              <div className="font-mono text-sm font-bold text-amber-300">
                85%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {badge}
              </div>
            </div>
          </div>

          {/* Name Input + Quick Preset Buttons */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-300">
                {t.revision.newNameLabel}
              </label>
              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-500/25 to-cyan-500/25 border border-amber-400/40 font-mono text-[10px] font-bold text-amber-200">
                {badge}
              </span>
            </div>
            <input
              type="text"
              maxLength={28}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {preview.suggestedNames.map((preset) => {
                const active = newName === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      playTick();
                      setNewName(preset);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono border transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 font-bold'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Retail Price Slider */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300 font-semibold">
                {t.revision.retailPrice}
              </span>
              <span className="font-mono text-sm font-bold text-emerald-300">
                {formatMoney(retailPrice)}
              </span>
            </div>
            <input
              type="range"
              min={minPrice}
              max={maxPrice}
              step={priceStep}
              value={Math.min(maxPrice, Math.max(minPrice, retailPrice))}
              onChange={(e) => {
                playSliderTick();
                setRetailPrice(Number(e.target.value));
              }}
              className="w-full accent-cyan-400"
            />
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>COGS: {formatMoney(cpu.unitCost)}</span>
              <span>
                {t.designer.margin}:{' '}
                <strong
                  className={
                    retailPrice - cpu.unitCost > 0
                      ? 'text-emerald-300'
                      : 'text-red-400'
                  }
                >
                  {formatMoney(retailPrice - cpu.unitCost)}
                </strong>
              </span>
            </div>
          </div>

          {/* Cost & Duration Summary */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
              <div className="text-[10px] text-slate-400">
                {t.revision.costLabel}
              </div>
              <div
                className={`font-mono text-sm font-bold mt-0.5 ${
                  canAfford ? 'text-cyan-300' : 'text-red-400'
                }`}
              >
                {formatMoney(preview.revisionCost, true)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
              <div className="text-[10px] text-slate-400">
                {t.revision.durationLabel}
              </div>
              <div className="font-mono text-sm font-bold text-slate-100 mt-0.5">
                {preview.durationDays} {t.overview.daysLeft}
              </div>
            </div>
          </div>

          {/* CTA */}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                playTick();
                onClose();
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={!canAfford}
              onClick={() => {
                playTick();
                onStart(cpu.id, newName, retailPrice);
                onClose();
              }}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                canAfford
                  ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 shadow-lg shadow-cyan-500/25 active:scale-[0.98]'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>
                {canAfford ? t.revision.startBtn : t.designer.notEnoughCash}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
