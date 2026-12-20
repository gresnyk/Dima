import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Disc, Layers, RefreshCw, Trash2 } from 'lucide-react';
import type {
  ActiveCpu,
  GameState,
  HardwareClass,
  MarketSegment,
} from '../game/types';
import { HARDWARE_CLASSES } from '../game/techData';
import { getCurrentYear, isCpuRevisionEligible } from '../game/simulation';
import { getCpuHealthStatus } from '../game/labTier';
import {
  CLASS_LABELS,
  formatCache,
  formatClock,
  formatMoney,
  formatNodeSize,
  formatUnits,
  SEGMENT_LABELS,
  UI_STRINGS,
} from '../game/i18n';
import { ChipVisual } from './ChipVisual';
import { SegmentBar } from './SegmentBar';
import { LivePriceControls } from './LivePriceControls';

interface MarketTabProps {
  state: GameState;
  onDiscontinueCpu: (cpuId: string) => void;
  onAdjustPrice: (cpuId: string, nextPrice: number) => void;
  onAdjustMarketing: (cpuId: string, nextMarketing: number) => void;
  onOpenBinning: (parentCpu: ActiveCpu) => void;
  onOpenRevision: (cpu: ActiveCpu) => void;
  onInspectWafer: (cpu: ActiveCpu) => void;
  onInspect3D: (cpu: ActiveCpu) => void;
}

type OwnerFilter = 'all' | 'player' | 'rivals';
type SortMode = 'score' | 'perf' | 'value' | 'sales';

export function MarketTab({
  state,
  onDiscontinueCpu,
  onAdjustPrice,
  onAdjustMarketing,
  onOpenBinning,
  onOpenRevision,
  onInspectWafer,
  onInspect3D,
}: MarketTabProps) {
  const [filter, setFilter] = useState<OwnerFilter>('all');
  const [classFilter, setClassFilter] = useState<HardwareClass | 'all'>('all');
  const [segmentFilter, setSegmentFilter] = useState<MarketSegment | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortMode>('sales');
  const [showAllRivals, setShowAllRivals] = useState(false);
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const currentYear = getCurrentYear(state);

  const activeCpus = useMemo(
    () => state.cpus.filter((c) => c.active),
    [state.cpus]
  );

  const binnedParentIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of activeCpus) {
      if (c.isBinned && c.parentCpuId) s.add(c.parentCpuId);
    }
    return s;
  }, [activeCpus]);

  const maxPerf = useMemo(
    () => activeCpus.reduce((m, c) => Math.max(m, c.multiCoreScore), 1),
    [activeCpus]
  );

  const filteredCpus = useMemo(() => {
    const list = activeCpus.filter((c) => {
      if (filter === 'player' && c.ownerId !== 'player') return false;
      if (filter === 'rivals' && c.ownerId === 'player') return false;
      if (classFilter !== 'all' && (c.hardwareClass ?? 'cpu') !== classFilter) {
        return false;
      }
      if (segmentFilter !== 'all' && c.dominantSegment !== segmentFilter) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'score') return b.reviewScore - a.reviewScore;
      if (sortBy === 'perf') return b.multiCoreScore - a.multiCoreScore;
      if (sortBy === 'value') {
        const va = a.multiCoreScore / Math.max(1, a.retailPrice);
        const vb = b.multiCoreScore / Math.max(1, b.retailPrice);
        return vb - va;
      }
      return b.weeklyUnits - a.weeklyUnits;
    });
  }, [activeCpus, filter, classFilter, segmentFilter, sortBy]);

  const competitorColorMap = useMemo(() => {
    const m = new Map<string, string>();
    m.set('player', '#10B981');
    for (const c of state.competitors) {
      m.set(c.id, c.color);
    }
    return m;
  }, [state.competitors]);

  const leaderboard = useMemo(() => {
    const playerClasses: HardwareClass[] = ['cpu'];
    if (state.unlockedTechIds.includes('class_gpu')) playerClasses.push('gpu');
    if (state.unlockedTechIds.includes('class_soc')) playerClasses.push('soc');
    if (state.unlockedTechIds.includes('class_ai')) playerClasses.push('ai');

    const rows = [
      {
        id: 'player',
        name: state.companyName,
        color: '#10B981',
        share: state.playerMarketShare,
        entered: true,
        entryYear: 1978,
        focusClasses: playerClasses,
        acquired: false,
      },
      ...state.competitors.map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        share: c.marketShare,
        entered: currentYear >= c.entryYear || c.marketShare > 0,
        entryYear: c.entryYear,
        focusClasses: c.focusClasses,
        acquired: Boolean(c.acquired),
      })),
    ];
    return rows.sort((a, b) => {
      if (a.acquired !== b.acquired) return a.acquired ? 1 : -1;
      if (a.entered !== b.entered) return a.entered ? -1 : 1;
      return b.share - a.share;
    });
  }, [
    state.companyName,
    state.playerMarketShare,
    state.competitors,
    state.unlockedTechIds,
    currentYear,
  ]);

  const visibleLeaderboard = showAllRivals ? leaderboard : leaderboard.slice(0, 5);

  const formatSpecsLine = (cpu: ActiveCpu) => {
    const hw = cpu.hardwareClass ?? 'cpu';
    const nodeText = formatNodeSize(cpu.nodeNm);
    if (hw === 'gpu') {
      return `${nodeText} · ${cpu.shaderUnits ?? 16} SM · ${cpu.vramGb ?? 2}GB (${cpu.vramBusBits ?? 128}-bit) · ${cpu.tdpWatts}W`;
    }
    if (hw === 'ai') {
      return `${nodeText} · ${cpu.tensorCores ?? 128} TC · ${cpu.hbmStacks ?? 4}×HBM · ${cpu.tdpWatts}W`;
    }
    return `${nodeText} · ${cpu.cores}C · ${formatClock(cpu.clockMhz, lang)} · ${formatCache(cpu.cacheKb, lang)} · ${cpu.tdpWatts}W`;
  };

  return (
    <div className="space-y-3.5 pb-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-white">{t.market.title}</h2>
        <span className="font-mono-num text-xs text-slate-400">
          {t.market.activeCount}: {activeCpus.length}
        </span>
      </div>

      {/* Horizontal Hardware Class Filter Pills (All, CPU, GPU, SoC, AI) */}
      <div
        className="grid grid-cols-5 gap-1 rounded-xl bg-[#0D131F] p-1 border border-slate-800 border-t-slate-700/60"
        role="tablist"
        aria-label="Filter by hardware class"
        data-testid="market-class-filter"
      >
        <button
          type="button"
          role="tab"
          aria-selected={classFilter === 'all'}
          onClick={() => setClassFilter('all')}
          className={`min-h-[36px] rounded-lg text-[11px] font-bold active:scale-95 transition-all ${
            classFilter === 'all'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t.market.all}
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
              onClick={() => setClassFilter(cls)}
              data-testid={`market-filter-${cls}`}
              className={`min-h-[36px] rounded-lg text-[11px] font-mono-num font-bold active:scale-95 transition-all ${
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

      {/* Compact 8-Corporation Leaderboard */}
      <section
        className="console-card rounded-xl p-3 space-y-2"
        data-testid="market-leaderboard"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            {t.market.leaderboardTitle} ({state.competitors.length + 1})
          </h3>
          <button
            type="button"
            onClick={() => setShowAllRivals((v) => !v)}
            className="flex items-center gap-0.5 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300"
          >
            <span>{showAllRivals ? '−' : `+${leaderboard.length - 5}`}</span>
            {showAllRivals ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="divide-y divide-slate-800/70">
          {visibleLeaderboard.map((corp, idx) => (
            <div
              key={corp.id}
              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono-num text-[10px] text-slate-500 w-3.5 shrink-0">
                  {idx + 1}.
                </span>
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: corp.color }}
                />
                <span
                  className={`font-semibold truncate ${
                    corp.id === 'player'
                      ? 'text-emerald-300'
                      : corp.entered
                      ? 'text-slate-100'
                      : 'text-slate-500'
                  }`}
                >
                  {corp.name}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  {corp.focusClasses.slice(0, 2).map((fc) => (
                    <span
                      key={fc}
                      className="rounded bg-slate-800/90 px-1 py-0.2 text-[9px] font-mono-num text-slate-400"
                    >
                      {fc.toUpperCase()}
                    </span>
                  ))}
                  {corp.focusClasses.length > 2 && (
                    <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-mono-num text-emerald-300">
                      +{corp.focusClasses.length - 2}
                    </span>
                  )}
                </div>
              </div>

              {corp.acquired ? (
                <span className="rounded border border-amber-400/45 bg-amber-950/45 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200 shrink-0 whitespace-nowrap">
                  {t.market.acquiredBadge}
                </span>
              ) : corp.entered ? (
                <span className="font-mono-num font-bold text-slate-100 shrink-0">
                  {corp.share.toFixed(1)}%
                </span>
              ) : (
                <span className="font-mono-num text-[10px] text-slate-500 shrink-0">
                  {t.market.entersIn} {corp.entryYear}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Interactive 3-Segment Breakdown & Filter */}
      <SegmentBar
        shares={state.playerSegmentShares}
        lang={lang}
        selectedSegment={segmentFilter}
        onSelectSegment={setSegmentFilter}
      />

      {/* Owner Filter & Sort Controls */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#0D131F] p-1 border border-slate-800 border-t-slate-700/60">
          {(
            [
              { id: 'all', label: t.market.all },
              { id: 'player', label: t.market.yours },
              { id: 'rivals', label: t.market.rivals },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] rounded-lg text-xs font-semibold active:scale-95 transition-all ${
                filter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'sales', label: t.market.sortSales },
              { id: 'score', label: t.market.sortScore },
              { id: 'perf', label: t.market.sortPerf },
              { id: 'value', label: t.market.sortValue },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSortBy(s.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border whitespace-nowrap active:scale-95 transition-all ${
                sortBy === s.id
                  ? 'border-slate-500 bg-slate-800 text-white'
                  : 'border-slate-800/80 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tactile Visual Product Showcase Cards */}
      {filteredCpus.length === 0 ? (
        <div className="console-card rounded-xl p-6 text-center text-xs text-slate-400">
          {t.market.noProducts}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCpus.map((cpu) => {
            const perfRatio = Math.max(0.08, Math.min(1, cpu.multiCoreScore / maxPerf));
            const litSegments = Math.max(1, Math.round(perfRatio * 10));
            const perfPerDollar = (
              cpu.multiCoreScore / Math.max(1, cpu.retailPrice)
            ).toFixed(2);
            const ageWeeks = Math.max(0, state.totalWeek - cpu.releaseWeek);
            const isPlayer = cpu.ownerId === 'player';
            const segInfo = cpu.dominantSegment
              ? SEGMENT_LABELS[cpu.dominantSegment]
              : null;
            const clsInfo = CLASS_LABELS[cpu.hardwareClass ?? 'cpu'];
            const canBin =
              isPlayer &&
              !cpu.isBinned &&
              (cpu.binnablePercent ?? 0) > 5 &&
              !binnedParentIds.has(cpu.id);
            const canRevise = isPlayer && isCpuRevisionEligible(cpu, state);
            const health = getCpuHealthStatus(cpu, state.totalWeek, currentYear);
            const ledClass =
              health === 'strong'
                ? 'led-strong'
                : health === 'warning'
                ? 'led-warning'
                : 'led-loss';
            const accentColor = competitorColorMap.get(cpu.ownerId) ?? '#94A3B8';

            return (
              <div
                key={cpu.id}
                className={`console-card rounded-xl p-3 space-y-2.5 ${
                  isPlayer
                    ? cpu.isBinned
                      ? '!border-amber-500/45'
                      : '!border-emerald-500/45'
                    : ''
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="recessed-well rounded-lg p-1 shrink-0">
                    <ChipVisual
                      name={cpu.name}
                      nodeNm={cpu.nodeNm}
                      cores={cpu.cores}
                      hardwareClass={cpu.hardwareClass ?? 'cpu'}
                      topology={cpu.topology ?? 'monolithic'}
                      substrateColorway={cpu.substrateColorway}
                      vramGb={cpu.vramGb}
                      hbmStacks={cpu.hbmStacks}
                      isBinned={cpu.isBinned}
                      isRevision={cpu.isRevision}
                      revisionBadge={cpu.revisionBadge}
                      ownerId={cpu.ownerId}
                      reviewScore={cpu.reviewScore}
                      size="sm"
                      onInspect3D={() => onInspect3D(cpu)}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-400">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${ledClass}`}
                          title={t.lab.status[health]}
                          aria-label={t.lab.status[health]}
                        />
                        <span
                          className="rounded px-1 py-0.2 text-[9px] font-mono-num font-bold shrink-0"
                          style={{
                            backgroundColor: `${clsInfo.color}22`,
                            color: clsInfo.color,
                          }}
                        >
                          {lang === 'ru' ? clsInfo.shortRu : clsInfo.shortEn}
                        </span>
                        <span
                          className="font-semibold truncate"
                          style={{ color: accentColor }}
                        >
                          {cpu.ownerName}
                        </span>
                        {segInfo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              style={{ color: segInfo.color }}
                              className="font-semibold truncate"
                            >
                              {lang === 'ru' ? segInfo.ru : segInfo.en}
                            </span>
                          </>
                        )}
                      </div>

                      <span className="font-mono-num text-sm font-extrabold text-white shrink-0">
                        {formatMoney(cpu.retailPrice)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-baseline justify-between gap-2">
                      <div className="font-mono-num text-sm font-bold text-white truncate">
                        {cpu.name}
                      </div>
                      <div className="font-mono-num text-[11px] font-semibold text-cyan-400 shrink-0">
                        {cpu.reviewScore.toFixed(1)}/10 · {ageWeeks}
                        {t.overview.weeksLeft}
                      </div>
                    </div>

                    <div className="mt-0.5 text-[10px] font-mono-num text-slate-400 truncate">
                      {formatSpecsLine(cpu)}
                    </div>
                  </div>
                </div>

                {/* Recessed Hardware Segmented Performance Gauge */}
                <div className="recessed-well rounded-lg px-2.5 py-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-num">
                    <span className="text-slate-200 font-semibold">
                      SC {cpu.singleCoreScore} / MC {cpu.multiCoreScore}
                    </span>
                    <span className="text-slate-400">
                      {t.market.pricePerf}:{' '}
                      <strong className="text-cyan-300">{perfPerDollar}</strong>
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-10 gap-1"
                    role="meter"
                    aria-label="Relative multi-core performance"
                    aria-valuenow={Math.round(perfRatio * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    {Array.from({ length: 10 }, (_, idx) => (
                      <span
                        key={idx}
                        className="h-1.5 rounded-[2px] transition-opacity"
                        style={{
                          backgroundColor:
                            idx < litSegments ? accentColor : '#1E293B',
                          opacity: idx < litSegments ? 0.95 : 0.65,
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Live Price & Promo Controls for Player Chips */}
                {isPlayer && (
                  <div className="pt-1 border-t border-slate-800/80 space-y-2">
                    <LivePriceControls
                      cpu={cpu}
                      lang={lang}
                      onAdjustPrice={onAdjustPrice}
                      onAdjustMarketing={onAdjustMarketing}
                    />

                    {canRevise && (
                      <button
                        type="button"
                        onClick={() => onOpenRevision(cpu)}
                        className="w-full min-h-[38px] rounded-lg border border-cyan-400/50 bg-cyan-500/12 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 active:scale-95 transition-all flex items-center justify-between"
                      >
                        <span className="flex items-center gap-1.5">
                          <RefreshCw className="h-3.5 w-3.5 text-cyan-300" />
                          <span>{t.revision.actionBtn}</span>
                        </span>
                        <span className="font-mono-num text-[10px] font-bold text-emerald-300">
                          +10–15%
                        </span>
                      </button>
                    )}

                    {canBin && (
                      <button
                        type="button"
                        onClick={() => onOpenBinning(cpu)}
                        className="w-full min-h-[38px] rounded-lg border border-amber-500/45 bg-amber-500/12 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 active:scale-95 transition-all flex items-center justify-between"
                      >
                        <span className="flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-amber-400" />
                          <span>{t.binning.actionBtn}</span>
                        </span>
                        <span className="font-mono-num text-amber-300">
                          {cpu.binnablePercent}% BIN
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* Sales footer & Wafer/Discontinue controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-xs">
                  <span className="font-mono-num text-slate-300 whitespace-nowrap">
                    {t.market.weeklySales}:{' '}
                    <strong className="text-white">
                      {formatUnits(cpu.weeklyUnits)}
                    </strong>
                  </span>

                  {isPlayer && (
                    <div className="flex items-center gap-1.5 ml-auto">
                      {!cpu.isBinned && (
                        <button
                          type="button"
                          onClick={() => onInspectWafer(cpu)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-700/80 bg-[#080D16] text-[11px] font-medium text-emerald-300 hover:border-emerald-400/60 active:scale-95 transition-all flex items-center gap-1 whitespace-nowrap"
                        >
                          <Disc className="h-3.5 w-3.5" />
                          <span>{t.wafer.inspectWafer}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDiscontinueCpu(cpu.id)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-red-500/35 bg-red-950/25 text-[11px] font-semibold text-red-300 hover:bg-red-950/50 active:scale-95 transition-all flex items-center gap-1 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.market.discontinue}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
