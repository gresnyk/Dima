import {
  ArrowUpCircle,
  CheckCircle2,
  Factory,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { GameState } from '../game/types';
import {
  FOUNDRY_TIERS,
  getFoundrySpec,
  getNextFoundrySpec,
} from '../game/foundry';
import { formatMoney, formatUnits, UI_STRINGS } from '../game/i18n';
import { RadialGauge } from './RadialGauge';

interface FoundrySubTabProps {
  state: GameState;
  onUpgradeFoundry: () => void;
  onToggleLeaseSpare: () => void;
}

export function FoundrySubTab({
  state,
  onUpgradeFoundry,
  onToggleLeaseSpare,
}: FoundrySubTabProps) {
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const foundry = state.foundry;
  const currentSpec = getFoundrySpec(foundry.tier);
  const nextSpec = getNextFoundrySpec(foundry.tier);
  const isOwned = foundry.tier > 0;
  const canAffordNext = nextSpec ? state.cash >= nextSpec.upgradeCost : false;

  return (
    <div className="space-y-3.5 pb-6" data-testid="foundry-subtab">
      {/* Current Foundry Status Hero Card */}
      <section className="console-card rounded-xl p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold uppercase tracking-wider text-cyan-400">
              <Factory className="h-3.5 w-3.5 shrink-0" />
              <span>{t.foundry.currentMode}</span>
            </div>
            <h2 className="mt-1 text-base font-extrabold text-white leading-snug">
              {lang === 'ru' ? currentSpec.nameRu : currentSpec.nameEn}
            </h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              {lang === 'ru' ? currentSpec.subtitleRu : currentSpec.subtitleEn}
            </p>
          </div>

          {isOwned && (
            <div className="flex flex-col items-center gap-1 shrink-0">
              <RadialGauge
                progress={foundry.utilizationPct / 100}
                size={52}
                strokeWidth={4.5}
                accentColor={foundry.utilizationPct > 85 ? '#F59E0B' : '#22D3EE'}
              />
              <span className="text-[9px] font-mono-num uppercase text-slate-400 text-center leading-tight max-w-[74px]">
                {t.foundry.utilizationTitle}
              </span>
            </div>
          )}
        </div>

        {/* Telemetry Readout Grid */}
        <div className="grid grid-cols-2 gap-2">
          <div className="recessed-well rounded-lg px-2.5 py-2">
            <div className="text-[10px] text-slate-400">{t.foundry.waferDiscount}</div>
            <div
              className={`mt-0.5 font-mono-num text-sm font-bold ${
                currentSpec.waferCostDiscountPct > 0
                  ? 'text-emerald-400'
                  : 'text-slate-300'
              }`}
            >
              {currentSpec.waferCostDiscountPct > 0
                ? `-${currentSpec.waferCostDiscountPct}%`
                : '0%'}
            </div>
          </div>

          <div className="recessed-well rounded-lg px-2.5 py-2">
            <div className="text-[10px] text-slate-400">{t.foundry.maturitySpeed}</div>
            <div
              className={`mt-0.5 font-mono-num text-sm font-bold ${
                currentSpec.maturitySpeedMult > 1
                  ? 'text-cyan-300'
                  : 'text-slate-300'
              }`}
            >
              {currentSpec.maturitySpeedMult > 1 ? '+50% (1.5×)' : '1.0×'}
            </div>
          </div>

          <div className="recessed-well rounded-lg px-2.5 py-2">
            <div className="text-[10px] text-slate-400">{t.foundry.shortageShield}</div>
            <div className="mt-0.5 flex items-center gap-1 font-mono-num text-xs font-bold">
              {currentSpec.shortageImmune ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400">{t.foundry.protected}</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="text-amber-300">{t.foundry.vulnerable}</span>
                </>
              )}
            </div>
          </div>

          <div className="recessed-well rounded-lg px-2.5 py-2">
            <div className="text-[10px] text-slate-400">{t.foundry.totalSavings}</div>
            <div className="mt-0.5 font-mono-num text-sm font-bold text-emerald-300">
              {formatMoney(foundry.totalWaferSavings, true)}
            </div>
          </div>
        </div>

        {/* Capacity Bar & Spare Capacity Leasing Toggle (when player owns Fab Tier 1-4) */}
        {isOwned && (
          <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">
                  {t.foundry.utilizationTitle} ({formatUnits(currentSpec.weeklyCapacityUnits)} / {t.overview.weeksLeft})
                </span>
                <span className="font-mono-num font-bold text-cyan-300">
                  {foundry.utilizationPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    foundry.utilizationPct > 85
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-cyan-500 to-emerald-400'
                  }`}
                  style={{ width: `${Math.max(4, foundry.utilizationPct)}%` }}
                />
              </div>
            </div>

            {/* Lease Spare Capacity Toggle */}
            <div className="recessed-well rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100">
                    {t.foundry.leaseToggleTitle}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {t.foundry.leaseToggleDesc}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={foundry.leaseSpareCapacity}
                  onClick={onToggleLeaseSpare}
                  data-testid="foundry-lease-toggle"
                  className={`relative h-7 w-12 rounded-full border transition-colors shrink-0 ${
                    foundry.leaseSpareCapacity
                      ? 'border-emerald-400/70 bg-emerald-500/30'
                      : 'border-slate-700 bg-slate-900'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full transition-transform ${
                      foundry.leaseSpareCapacity
                        ? 'translate-x-6 bg-emerald-400 shadow-[0_0_8px_#34D399]'
                        : 'translate-x-0.5 bg-slate-500'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono-num pt-1 border-t border-slate-800/70">
                <span className="text-slate-400">
                  {t.foundry.weeklyUpkeep}:{' '}
                  <strong className="text-slate-300">
                    -{formatMoney(currentSpec.weeklyUpkeep, true)}/{t.overview.weeksLeft}
                  </strong>
                </span>
                <span className="text-emerald-400 font-bold">
                  {t.foundry.estLeaseIncome}: +
                  {formatMoney(foundry.lastWeekLeaseIncome, true)}/{t.overview.weeksLeft}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Next Tier Upgrade CTA Card */}
      {nextSpec ? (
        <section className="console-card rounded-xl p-3.5 space-y-3 border-cyan-500/35">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-300">
                {foundry.tier === 0
                  ? t.foundry.buildBtn
                  : `${t.foundry.upgradeBtn} ${nextSpec.tier}`}
              </div>
              <h3 className="text-sm font-extrabold text-white mt-0.5">
                {lang === 'ru' ? nextSpec.nameRu : nextSpec.nameEn}
              </h3>
            </div>
            <span className="font-mono-num text-sm font-extrabold text-cyan-300 shrink-0">
              {formatMoney(nextSpec.upgradeCost, true)}
            </span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {lang === 'ru' ? nextSpec.subtitleRu : nextSpec.subtitleEn}
          </p>

          <div className="grid grid-cols-3 gap-1.5 font-mono-num text-[11px]">
            <div className="recessed-well rounded-lg px-2 py-1.5 text-center">
              <div className="text-[9px] text-slate-400">{t.foundry.waferDiscount}</div>
              <div className="font-bold text-emerald-400">
                -{nextSpec.waferCostDiscountPct}%
              </div>
            </div>
            <div className="recessed-well rounded-lg px-2 py-1.5 text-center">
              <div className="text-[9px] text-slate-400">{t.foundry.capacityLabel}</div>
              <div className="font-bold text-cyan-300">
                {formatUnits(nextSpec.weeklyCapacityUnits)}
              </div>
            </div>
            <div className="recessed-well rounded-lg px-2 py-1.5 text-center">
              <div className="text-[9px] text-slate-400">{t.foundry.estLeaseIncome}</div>
              <div className="font-bold text-amber-300">
                ≤{formatMoney(nextSpec.maxWeeklyLeaseIncome, true)}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!canAffordNext}
            onClick={onUpgradeFoundry}
            data-testid="foundry-upgrade-btn"
            className={`w-full min-h-[46px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
              canAffordNext
                ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 active:scale-95 shadow-[0_4px_14px_rgba(34,211,238,0.3)]'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <ArrowUpCircle className="h-4 w-4 shrink-0" />
            <span>
              {canAffordNext
                ? `${foundry.tier === 0 ? t.foundry.buildBtn : `${t.foundry.upgradeBtn} ${nextSpec.tier}`} · ${formatMoney(nextSpec.upgradeCost, true)}`
                : t.designer.notEnoughCash}
            </span>
          </button>
        </section>
      ) : (
        <div className="console-card rounded-xl p-3.5 flex items-center gap-2.5 border-emerald-500/40 text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span className="text-xs font-bold">{t.foundry.maxTierReached}</span>
        </div>
      )}

      {/* 4-Tier Foundry Roadmap Overview */}
      <section className="console-card rounded-xl p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
          <Zap className="h-3.5 w-3.5 text-amber-400" />
          <span>{t.foundry.title}</span>
        </div>
        <div className="space-y-1.5">
          {FOUNDRY_TIERS.slice(1).map((spec) => {
            const owned = foundry.tier >= spec.tier;
            const current = foundry.tier === spec.tier;
            return (
              <div
                key={spec.tier}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                  current
                    ? 'border-cyan-400/60 bg-cyan-950/30 text-white'
                    : owned
                    ? 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200'
                    : 'border-slate-800 bg-[#080C14] text-slate-400'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    {lang === 'ru' ? spec.nameRu : spec.nameEn}
                  </div>
                  <div className="font-mono-num text-[10px] opacity-80">
                    -{spec.waferCostDiscountPct}% wafer · {formatUnits(spec.weeklyCapacityUnits)}/{t.overview.weeksLeft}
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-bold shrink-0">
                  {owned ? '✓' : formatMoney(spec.upgradeCost, true)}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
