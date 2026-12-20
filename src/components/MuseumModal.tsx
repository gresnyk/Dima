import { useMemo, useState } from 'react';
import { Award, Box, Crown, Flame, TrendingUp, Trophy, X } from 'lucide-react';
import type { ActiveCpu, AwardTier, GameState, HardwareClass } from '../game/types';
import { HARDWARE_CLASSES, STARTING_YEAR, TOPOLOGY_INFO } from '../game/techData';
import { getAwardTierFromScore } from '../game/balance';
import {
  CLASS_LABELS,
  formatMoney,
  formatNodeSize,
  formatUnits,
  UI_STRINGS,
} from '../game/i18n';
import { playTick } from '../game/soundEngine';
import { ChipVisual } from './ChipVisual';

interface MuseumModalProps {
  open: boolean;
  state: GameState;
  onInspect3D: (cpu: ActiveCpu) => void;
  onClose: () => void;
}

function awardChipStyle(tier: AwardTier): {
  labelRu: string;
  labelEn: string;
  cls: string;
} | null {
  if (tier === 'platinum') {
    return {
      labelRu: 'ПЛАТИНА',
      labelEn: 'PLATINUM',
      cls: 'border-cyan-300/70 bg-cyan-950/85 text-cyan-200',
    };
  }
  if (tier === 'gold') {
    return {
      labelRu: 'ЗОЛОТО',
      labelEn: 'GOLD',
      cls: 'border-amber-400/70 bg-amber-950/85 text-amber-200',
    };
  }
  if (tier === 'silver') {
    return {
      labelRu: 'СЕРЕБРО',
      labelEn: 'SILVER',
      cls: 'border-slate-300/60 bg-slate-800/90 text-slate-100',
    };
  }
  if (tier === 'bronze') {
    return {
      labelRu: 'БРОНЗА',
      labelEn: 'BRONZE',
      cls: 'border-orange-400/60 bg-orange-950/80 text-orange-200',
    };
  }
  return null;
}

export function MuseumModal({
  open,
  state,
  onInspect3D,
  onClose,
}: MuseumModalProps) {
  const [classFilter, setClassFilter] = useState<HardwareClass | 'all'>('all');
  const lang = state.language;
  const t = UI_STRINGS[lang];

  const allPlayerChips = useMemo(
    () =>
      state.cpus
        .filter((c) => c.ownerId === 'player')
        .sort((a, b) => b.releaseWeek - a.releaseWeek),
    [state.cpus]
  );

  const filteredChips = useMemo(() => {
    if (classFilter === 'all') return allPlayerChips;
    return allPlayerChips.filter((c) => (c.hardwareClass ?? 'cpu') === classFilter);
  }, [allPlayerChips, classFilter]);

  const records = useMemo(() => {
    if (allPlayerChips.length === 0) return null;
    let mostProfitable = allPlayerChips[0];
    let bestSeller = allPlayerChips[0];
    let highestScore = allPlayerChips[0];

    for (const c of allPlayerChips) {
      if (c.totalProfit > mostProfitable.totalProfit) mostProfitable = c;
      if (c.totalUnits > bestSeller.totalUnits) bestSeller = c;
      if (c.reviewScore > highestScore.reviewScore) highestScore = c;
    }
    return { mostProfitable, bestSeller, highestScore };
  }, [allPlayerChips]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070B13]/96 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="museum-modal-title"
      data-testid="museum-modal"
    >
      <div className="w-full max-w-md mx-auto h-full flex flex-col border-x border-slate-800/80 bg-[#0B0F17]">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#080D16]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-8 w-8 rounded-xl border border-amber-400/50 bg-amber-500/15 flex items-center justify-center text-amber-300 shrink-0">
              <Trophy className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="museum-modal-title"
                  className="text-sm font-extrabold text-white truncate"
                >
                  {t.museum.title}
                </h2>
                <span className="font-mono-num text-[10px] font-bold text-amber-300 bg-amber-950/60 border border-amber-500/35 rounded px-1.5 py-0.5 shrink-0">
                  {allPlayerChips.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 truncate">
                {t.museum.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="museum-close-btn"
            onClick={() => {
              playTick();
              onClose();
            }}
            aria-label={t.museum.closeBtn}
            className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#111827] flex items-center justify-center text-slate-300 hover:text-white active:scale-95 transition-all shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Trophy Case Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-4">
          {allPlayerChips.length === 0 ? (
            <div className="console-card rounded-2xl p-6 text-center space-y-2 mt-8">
              <Trophy className="h-9 w-9 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400 leading-relaxed">
                {t.museum.empty}
              </p>
            </div>
          ) : (
            <>
              {/* Hall of Fame Record Highlights */}
              {records && (
                <section
                  className="space-y-2"
                  data-testid="museum-hall-of-fame"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <Crown className="h-3.5 w-3.5" />
                    <span>{t.museum.hallOfFame}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {/* Most Profitable */}
                    <button
                      type="button"
                      onClick={() => {
                        playTick();
                        onInspect3D(records.mostProfitable);
                      }}
                      className="console-card !border-emerald-500/40 rounded-xl p-2 text-left hover:border-emerald-400 active:scale-[0.98] transition-all space-y-1 min-w-0"
                    >
                      <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                        <TrendingUp className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t.museum.mostProfitable}</span>
                      </div>
                      <div className="font-mono-num text-[11px] font-bold text-white truncate">
                        {records.mostProfitable.name}
                      </div>
                      <div className="font-mono-num text-[11px] font-extrabold text-emerald-400 truncate">
                        {formatMoney(records.mostProfitable.totalProfit, true)}
                      </div>
                    </button>

                    {/* Best Seller */}
                    <button
                      type="button"
                      onClick={() => {
                        playTick();
                        onInspect3D(records.bestSeller);
                      }}
                      className="console-card !border-cyan-500/40 rounded-xl p-2 text-left hover:border-cyan-400 active:scale-[0.98] transition-all space-y-1 min-w-0"
                    >
                      <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-cyan-300 truncate">
                        <Flame className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t.museum.bestSeller}</span>
                      </div>
                      <div className="font-mono-num text-[11px] font-bold text-white truncate">
                        {records.bestSeller.name}
                      </div>
                      <div className="font-mono-num text-[11px] font-extrabold text-cyan-300 truncate">
                        {formatUnits(records.bestSeller.totalUnits)}
                      </div>
                    </button>

                    {/* Highest Rated */}
                    <button
                      type="button"
                      onClick={() => {
                        playTick();
                        onInspect3D(records.highestScore);
                      }}
                      className="console-card !border-amber-500/40 rounded-xl p-2 text-left hover:border-amber-400 active:scale-[0.98] transition-all space-y-1 min-w-0"
                    >
                      <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-300 truncate">
                        <Award className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t.museum.highestScore}</span>
                      </div>
                      <div className="font-mono-num text-[11px] font-bold text-white truncate">
                        {records.highestScore.name}
                      </div>
                      <div className="font-mono-num text-[11px] font-extrabold text-amber-300 truncate">
                        {records.highestScore.reviewScore.toFixed(1)} / 10
                      </div>
                    </button>
                  </div>
                </section>
              )}

              {/* Class Filter Bar */}
              <div
                className="grid grid-cols-5 gap-1 rounded-xl bg-[#0D131F] p-1 border border-slate-800"
                role="tablist"
                aria-label="Museum hardware class filter"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={classFilter === 'all'}
                  onClick={() => {
                    playTick();
                    setClassFilter('all');
                  }}
                  className={`min-h-[34px] rounded-lg text-[11px] font-bold transition-all ${
                    classFilter === 'all'
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.museum.allFilter}
                </button>
                {HARDWARE_CLASSES.map((cls) => {
                  const active = classFilter === cls;
                  const meta = CLASS_LABELS[cls];
                  return (
                    <button
                      key={cls}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        playTick();
                        setClassFilter(cls);
                      }}
                      className={`min-h-[34px] rounded-lg text-[11px] font-mono-num font-bold transition-all ${
                        active ? 'border' : 'text-slate-400 hover:text-slate-200'
                      }`}
                      style={
                        active
                          ? {
                              borderColor: `${meta.color}99`,
                              backgroundColor: `${meta.color}22`,
                              color: meta.color,
                            }
                          : undefined
                      }
                    >
                      {lang === 'ru' ? meta.shortRu : meta.shortEn}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                <Box className="h-3 w-3 text-cyan-400" />
                <span>{t.museum.tap3dHint}</span>
              </div>

              {/* 2-Column Illuminated Display Case Grid */}
              <div
                className="grid grid-cols-2 gap-2.5 pb-4"
                data-testid="museum-grid"
              >
                {filteredChips.map((cpu) => {
                  const hw = cpu.hardwareClass ?? 'cpu';
                  const clsMeta = CLASS_LABELS[hw];
                  const topo = TOPOLOGY_INFO[cpu.topology ?? 'monolithic'];
                  const launchYear =
                    cpu.releaseYear ??
                    STARTING_YEAR + Math.floor((cpu.releaseWeek * 7) / 365);
                  const tier =
                    cpu.awardTier ?? getAwardTierFromScore(cpu.reviewScore);
                  const seal = awardChipStyle(tier);

                  return (
                    <button
                      key={cpu.id}
                      type="button"
                      data-testid={`museum-chip-${cpu.id}`}
                      onClick={() => {
                        playTick();
                        onInspect3D(cpu);
                      }}
                      className="console-card rounded-xl p-2.5 text-left hover:border-cyan-400/60 active:scale-[0.98] transition-all flex flex-col justify-between gap-2 relative overflow-hidden"
                    >
                      {/* Top Metadata Row */}
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span className="font-mono-num text-[10px] font-bold text-slate-400">
                          {launchYear}
                        </span>
                        <div className="flex items-center gap-1">
                          {cpu.isBinned && (
                            <span className="rounded px-1 py-0.2 text-[8px] font-mono-num font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                              {t.museum.binnedTag}
                            </span>
                          )}
                          {cpu.isOemContractChip && (
                            <span className="rounded px-1 py-0.2 text-[8px] font-mono-num font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                              {t.museum.oemTag}
                            </span>
                          )}
                          <span
                            className="rounded px-1 py-0.2 text-[9px] font-mono-num font-bold"
                            style={{
                              backgroundColor: `${clsMeta.color}22`,
                              color: clsMeta.color,
                            }}
                          >
                            {lang === 'ru' ? clsMeta.shortRu : clsMeta.shortEn}
                          </span>
                        </div>
                      </div>

                      {/* Illuminated Display Plinth */}
                      <div
                        className="recessed-well rounded-lg py-2.5 flex flex-col items-center justify-center relative"
                        style={{
                          background:
                            'radial-gradient(circle at 50% 35%, rgba(34,211,238,0.14) 0%, rgba(10,15,28,0.95) 75%)',
                        }}
                      >
                        <ChipVisual
                          name={cpu.name}
                          nodeNm={cpu.nodeNm}
                          cores={cpu.cores}
                          hardwareClass={hw}
                          topology={cpu.topology ?? 'monolithic'}
                          substrateColorway={cpu.substrateColorway}
                          vramGb={cpu.vramGb}
                          hbmStacks={cpu.hbmStacks}
                          isBinned={cpu.isBinned}
                          isRevision={cpu.isRevision}
                          revisionBadge={cpu.revisionBadge}
                          ownerId="player"
                          reviewScore={cpu.reviewScore}
                          size="sm"
                        />
                        {seal && (
                          <span
                            className={`mt-1.5 rounded px-1.5 py-0.5 text-[8px] font-mono-num font-extrabold border ${seal.cls}`}
                          >
                            {lang === 'ru' ? seal.labelRu : seal.labelEn}
                          </span>
                        )}
                      </div>

                      {/* Chip Identity & Lifetime Metrics */}
                      <div className="space-y-1 w-full">
                        <div className="font-mono-num text-xs font-extrabold text-white truncate">
                          {cpu.name}
                        </div>
                        <div className="font-mono-num text-[10px] text-slate-400 truncate">
                          {formatNodeSize(cpu.nodeNm)} · {lang === 'ru' ? topo.nameRu : topo.nameEn}
                        </div>

                        <div className="pt-1 border-t border-slate-800/80 space-y-0.5 font-mono-num text-[10px]">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">
                              {cpu.active ? t.museum.activeTag : t.museum.archivedTag}
                            </span>
                            <span className="font-bold text-cyan-300">
                              {cpu.reviewScore.toFixed(1)}/10
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">{t.museum.unitsLabel}</span>
                            <span className="font-semibold text-slate-200">
                              {formatUnits(cpu.totalUnits)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">{t.museum.profitLabel}</span>
                            <span
                              className={`font-bold ${
                                cpu.totalProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {formatMoney(cpu.totalProfit, true)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
