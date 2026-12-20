import { useState } from 'react';
import { AlertTriangle, Check, FlaskConical, Lock, Sparkles } from 'lucide-react';
import type { GameState, TechCategory } from '../game/types';
import { TECH_BY_ID, TECH_ITEMS } from '../game/techData';
import { getCurrentYear, getNodeMaturity } from '../game/simulation';
import { getTechEffectiveResearch } from '../game/balance';
import { formatMoney, UI_STRINGS } from '../game/i18n';

interface RdTabProps {
  state: GameState;
  onStartResearch: (techId: string) => void;
}

const CATEGORIES: TechCategory[] = [
  'node',
  'microtech',
  'class',
  'topology',
  'arch',
  'cores',
  'cache',
  'isa',
  'socket',
];

export function RdTab({ state, onStartResearch }: RdTabProps) {
  const [selectedCategory, setSelectedCategory] = useState<TechCategory>('node');
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const unlockedSet = new Set(state.unlockedTechIds);
  const currentYear = getCurrentYear(state);

  const items = TECH_ITEMS.filter((item) => item.category === selectedCategory);
  const activeTech = state.activeResearch
    ? TECH_BY_ID[state.activeResearch.techId]
    : null;

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-white">{t.rd.title}</h2>
        <span className="font-mono-num text-xs text-slate-400">
          {state.unlockedTechIds.length}/{TECH_ITEMS.length}
        </span>
      </div>

      {/* Active Research Progress Card */}
      {state.activeResearch && activeTech && (() => {
        const dDone = Math.floor(
          state.activeResearch.daysDone ?? state.activeResearch.weeksDone * 7
        );
        const dTotal = Math.max(
          1,
          state.activeResearch.daysTotal ?? state.activeResearch.weeksTotal * 7
        );
        const pct = Math.min(100, Math.round((dDone / dTotal) * 100));
        return (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-200">
              <span className="flex items-center gap-1.5 truncate">
                <FlaskConical className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  {lang === 'ru' ? activeTech.nameRu : activeTech.nameEn}
                </span>
              </span>
              <span className="font-mono-num shrink-0 ml-2">
                {dDone}/{dTotal} {t.overview.daysLeft}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })()}

      {/* Category Segmented Filter Bar (scrollable touch tabs) */}
      <div
        className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1"
        role="tablist"
        aria-label="R&D Categories"
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          const catItems = TECH_ITEMS.filter((i) => i.category === cat);
          const doneCount = catItems.filter((i) => unlockedSet.has(i.id)).length;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 active:scale-95 transition-all ${
                active
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-800 bg-[#0D131F] text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.rd.categories[cat]}{' '}
              <span className="font-mono-num opacity-70">
                {doneCount}/{catItems.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tech Nodes List */}
      <div className="space-y-2.5">
        {items.map((item) => {
          const isUnlocked = unlockedSet.has(item.id);
          const isResearching = state.activeResearch?.techId === item.id;
          const prereqItem = item.prereq ? TECH_BY_ID[item.prereq] : null;
          const prereqMet = !item.prereq || unlockedSet.has(item.prereq);
          const eff = getTechEffectiveResearch(item, currentYear, state.difficulty);
          const canAfford = state.cash >= eff.effectiveCost;
          const isBusy = state.activeResearch !== null && !isResearching;
          const canStart =
            !isUnlocked && !isResearching && prereqMet && canAfford && !isBusy;

          const isExtremeWall = !isUnlocked && eff.isAhead && eff.multiplier >= 10;
          const isAheadCard = !isUnlocked && eff.isAhead;
          const multLabel = Number.isInteger(eff.multiplier)
            ? String(eff.multiplier)
            : eff.multiplier.toFixed(1);
          const aheadBadgeText = t.rd.aheadBadge
            .replace('{years}', String(eff.yearsAhead))
            .replace('{mult}', multLabel);
          const normalFromText = t.rd.normalCostFrom.replace(
            '{year}',
            String(eff.targetYear)
          );

          return (
            <div
              key={item.id}
              className={`console-card rounded-xl p-3.5 transition-colors ${
                isUnlocked
                  ? '!border-emerald-500/35'
                  : isResearching
                  ? '!border-cyan-400/55'
                  : isExtremeWall && prereqMet
                  ? '!border-red-500/50 shadow-[0_0_16px_rgba(239,68,68,0.12)]'
                  : isAheadCard && prereqMet
                  ? '!border-amber-500/45'
                  : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-white">
                      {lang === 'ru' ? item.nameRu : item.nameEn}
                    </span>
                    {item.category === 'microtech' && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-semibold bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        {t.rd.passiveBonusTag}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono-num text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span>
                      {t.rd.eraYear} {eff.targetYear}
                    </span>
                    {eff.effectiveDays > 0 && (
                      <>
                        <span>·</span>
                        <span
                          className={
                            isExtremeWall
                              ? 'text-red-300 font-semibold'
                              : isAheadCard
                              ? 'text-amber-300 font-semibold'
                              : ''
                          }
                        >
                          {eff.effectiveDays} {t.overview.daysLeft}
                        </span>
                      </>
                    )}
                    {eff.effectiveCost > 0 && (
                      <>
                        <span>·</span>
                        {isAheadCard ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="line-through text-slate-500">
                              {formatMoney(eff.baseCost, true)}
                            </span>
                            <span className="text-slate-500">→</span>
                            <span
                              className={`font-bold ${
                                isExtremeWall ? 'text-red-400' : 'text-amber-300'
                              }`}
                            >
                              {formatMoney(eff.effectiveCost, true)}
                            </span>
                          </span>
                        ) : (
                          <span>{formatMoney(eff.effectiveCost, true)}</span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Status / Action button */}
                <div className="shrink-0">
                  {isUnlocked ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 py-1.5">
                      <Check className="h-4 w-4" />
                      {t.rd.unlocked}
                    </span>
                  ) : isResearching ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono-num font-semibold text-cyan-300 py-1.5">
                      {Math.floor(
                        state.activeResearch!.daysDone ??
                          state.activeResearch!.weeksDone * 7
                      )}
                      /
                      {state.activeResearch!.daysTotal ??
                        state.activeResearch!.weeksTotal * 7}{' '}
                      {t.overview.daysLeft}
                    </span>
                  ) : !prereqMet ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 py-1.5">
                      <Lock className="h-3.5 w-3.5" />
                      {t.rd.lockedPrereq}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canStart}
                      onClick={() => onStartResearch(item.id)}
                      className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                        canStart
                          ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 active:scale-95 shadow-[0_2px_10px_rgba(34,211,238,0.25)]'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {isBusy
                        ? t.rd.busyNotice
                        : !canAfford
                        ? t.designer.notEnoughCash
                        : t.rd.researchBtn}
                    </button>
                  )}
                </div>
              </div>

              {isAheadCard && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <div
                    data-testid="rd-ahead-badge"
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-mono-num font-bold ${
                      isExtremeWall
                        ? 'border-red-500/60 bg-red-950/60 text-red-300 shadow-[0_0_10px_rgba(239,68,68,0.22)]'
                        : 'border-amber-500/50 bg-amber-950/50 text-amber-300'
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>{aheadBadgeText}</span>
                  </div>
                  <span className="text-[10px] font-mono-num text-slate-400">
                    {normalFromText}
                  </span>
                </div>
              )}

              <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                {lang === 'ru' ? item.descRu : item.descEn}
              </p>

              {isUnlocked && item.category === 'node' && (
                <div className="mt-2.5 pt-2 border-t border-slate-800/70">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{t.wafer.nodeMaturity}</span>
                    <span className="font-mono-num font-bold text-cyan-300">
                      {Math.round(getNodeMaturity(state.nodeMaturity, item.id))}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-300"
                      style={{
                        width: `${Math.max(
                          3,
                          Math.min(100, getNodeMaturity(state.nodeMaturity, item.id))
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {!prereqMet && prereqItem && (
                <div className="mt-1.5 text-[11px] text-amber-400/80">
                  {t.rd.lockedPrereq}:{' '}
                  {lang === 'ru' ? prereqItem.nameRu : prereqItem.nameEn}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
