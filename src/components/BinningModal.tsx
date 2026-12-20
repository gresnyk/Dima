import { useMemo, useState } from 'react';
import { Layers, X, Zap } from 'lucide-react';
import type { ActiveCpu, Language } from '../game/types';
import { calculateBinnedPreview } from '../game/simulation';
import { formatClock, formatMoney, UI_STRINGS } from '../game/i18n';
import { ChipVisual } from './ChipVisual';

interface BinningModalProps {
  parentCpu: ActiveCpu;
  currentYear: number;
  lang: Language;
  onCancel: () => void;
  onLaunchBinned: (parentCpuId: string, name: string, retailPrice: number) => void;
}

export function BinningModal({
  parentCpu,
  currentYear,
  lang,
  onCancel,
  onLaunchBinned,
}: BinningModalProps) {
  const t = UI_STRINGS[lang];
  const preview = useMemo(
    () => calculateBinnedPreview(parentCpu, currentYear),
    [parentCpu, currentYear]
  );

  const [skuName, setSkuName] = useState(preview.suggestedName);
  const [retailPrice, setRetailPrice] = useState(preview.expectedPrice);

  const minPrice = Math.max(8, preview.unitCost + 3);
  const maxPrice = Math.max(
    minPrice + 40,
    Math.round(parentCpu.retailPrice * 0.95)
  );
  const margin = retailPrice - preview.unitCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="binning-modal-title"
      data-testid="binning-modal"
    >
      <div className="console-card !border-amber-500/45 w-full max-w-sm rounded-2xl p-5 shadow-2xl space-y-4">
        {/* Header with Physical Binned Chip Preview */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="recessed-well rounded-xl p-1 shrink-0">
              <ChipVisual
                name={skuName || preview.suggestedName}
                nodeNm={parentCpu.nodeNm}
                cores={preview.cores}
                hardwareClass={parentCpu.hardwareClass ?? 'cpu'}
                topology={parentCpu.topology ?? 'monolithic'}
                substrateColorway={parentCpu.substrateColorway}
                vramGb={parentCpu.vramGb}
                hbmStacks={parentCpu.hbmStacks}
                isBinned
                ownerId="player"
                size="sm"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.binning.modalTitle}</span>
              </div>
              <h2
                id="binning-modal-title"
                className="mt-0.5 font-mono-num text-sm font-extrabold text-white truncate"
              >
                {parentCpu.name} → Lite
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t.cancel}
            className="h-9 w-9 rounded-lg border border-slate-700/80 bg-[#0B0F17] flex items-center justify-center text-slate-400 hover:text-white active:scale-95 transition-all shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          {t.binning.modalSubtitle}
        </p>

        {/* Trimmed Specs Comparison */}
        <div className="rounded-xl border border-slate-800 bg-[#080C14] p-3 space-y-2">
          <div className="text-[11px] font-semibold text-slate-400">
            {t.binning.trimmedSpecs}
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
            <div>
              <div className="text-[10px] text-slate-500">{t.designer.cores}</div>
              <div className="font-bold text-amber-300">
                {parentCpu.cores}C → {preview.cores}C
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">{t.designer.clock}</div>
              <div className="font-bold text-cyan-300">
                {formatClock(preview.clockMhz, lang)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">{t.designer.tdp}</div>
              <div className="font-bold text-emerald-400">
                {preview.tdpWatts}W
              </div>
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-2 flex items-center justify-between text-[11px] font-mono-num">
            <span className="text-slate-400">
              SC {preview.singleCoreScore} / MC {preview.multiCoreScore}
            </span>
            <span className="text-amber-300 font-semibold">
              {parentCpu.binnablePercent ?? 0}% {t.wafer.binnable}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono-num">
            <span className="text-slate-400">{t.binning.supplyCap}</span>
            <span className="text-slate-200 font-semibold">
              ~{preview.estimatedWeeklySupply} {t.overview.unitsPerWeek}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono-num">
            <span className="text-slate-400">{t.binning.fabCost}</span>
            <span className="text-emerald-400 font-bold">
              {formatMoney(preview.unitCost)}
            </span>
          </div>
        </div>

        {/* Name & Retail Price inputs */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="binned-sku-name"
              className="block text-[11px] font-medium text-slate-400 mb-1"
            >
              {t.binning.skuName}
            </label>
            <input
              id="binned-sku-name"
              type="text"
              maxLength={24}
              value={skuName}
              onChange={(e) => setSkuName(e.target.value)}
              className="w-full h-11 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 text-sm font-mono-num text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label
                htmlFor="binned-price-slider"
                className="text-slate-400 font-medium"
              >
                {t.binning.retailPrice}
              </label>
              <span className="font-mono-num text-sm font-bold text-white">
                {formatMoney(retailPrice)}
              </span>
            </div>
            <input
              id="binned-price-slider"
              type="range"
              min={minPrice}
              max={maxPrice}
              step={1}
              value={Math.min(maxPrice, Math.max(minPrice, retailPrice))}
              onChange={(e) => setRetailPrice(Number(e.target.value))}
              className="silicon-slider"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-400 -mt-1">
              <span>
                {t.designer.marketRec}:{' '}
                <strong className="font-mono-num text-slate-200">
                  {formatMoney(preview.expectedPrice)}
                </strong>
              </span>
              <span>
                {t.designer.margin}:{' '}
                <strong
                  className={`font-mono-num ${
                    margin > 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  +{formatMoney(margin)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onLaunchBinned(parentCpu.id, skuName, retailPrice)}
          className="w-full h-12 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-amber-300 active:scale-95 transition-all shadow-[0_4px_14px_rgba(245,158,11,0.28)]"
        >
          <Zap className="h-4 w-4 fill-current" />
          <span>{t.binning.launchBtn}</span>
        </button>
      </div>
    </div>
  );
}
