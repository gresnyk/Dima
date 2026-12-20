import {
  AlertTriangle,
  ArrowUpRight,
  ChevronRight,
  CornerDownRight,
  Cpu,
  Disc,
  FlaskConical,
  Layers,
  RefreshCw,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { ActiveCpu, GameState, TabId } from '../game/types';
import { MAX_ACTIVE_PLAYER_CPUS, TECH_BY_ID } from '../game/techData';
import {
  getCurrentYear,
  getRevisionAgeRemainingDays,
  isCpuRevisionEligible,
} from '../game/simulation';
import {
  CAREER_MILESTONES,
  MILESTONE_RD_BOOST_PER_GOAL,
} from '../game/milestones';
import {
  getCpuHealthStatus,
  getFacilityTier,
  hasOverheatingCpu,
} from '../game/labTier';
import {
  CLASS_LABELS,
  formatClock,
  formatMoney,
  formatNodeSize,
  formatUnits,
  SEGMENT_LABELS,
  UI_STRINGS,
} from '../game/i18n';
import { useId } from 'react';
import { LabDioramaCanvas } from './LabDioramaCanvas';
import { ChipVisual } from './ChipVisual';
import { SegmentBar } from './SegmentBar';
import { LivePriceControls } from './LivePriceControls';
import { AnimatedNumber } from './AnimatedNumber';
import { RadialGauge } from './RadialGauge';

interface OverviewTabProps {
  state: GameState;
  onNavigateTab: (tab: TabId) => void;
  onDiscontinueCpu: (cpuId: string) => void;
  onAdjustPrice: (cpuId: string, nextPrice: number) => void;
  onAdjustMarketing: (cpuId: string, nextMarketing: number) => void;
  onOpenBinning: (parentCpu: ActiveCpu) => void;
  onOpenRevision: (cpu: ActiveCpu) => void;
  onOpenMilestones: () => void;
  onInspectWafer: (cpu: ActiveCpu) => void;
  onInspect3D: (cpu: ActiveCpu) => void;
  onDismissEventBanner: () => void;
}

export function OverviewTab({
  state,
  onNavigateTab,
  onDiscontinueCpu,
  onAdjustPrice,
  onAdjustMarketing,
  onOpenBinning,
  onOpenRevision,
  onOpenMilestones,
  onInspectWafer,
  onInspect3D,
  onDismissEventBanner,
}: OverviewTabProps) {
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const currentYear = getCurrentYear(state);
  const completedMilestonesCount = (state.completedMilestoneIds ?? []).length;
  const totalMilestonesCount = CAREER_MILESTONES.length;
  const milestoneRdBonusPct = Math.round(
    completedMilestonesCount * MILESTONE_RD_BOOST_PER_GOAL * 100
  );
  const nextMilestone =
    CAREER_MILESTONES.find(
      (m) => !(state.completedMilestoneIds ?? []).includes(m.id)
    ) ?? null;

  const activePlayerAll = state.cpus.filter(
    (c) => c.ownerId === 'player' && c.active
  );
  const mainPlayerCpus = activePlayerAll.filter((c) => !c.isBinned);
  const binnedByParent = new Map<string, ActiveCpu>();
  for (const c of activePlayerAll) {
    if (c.isBinned && c.parentCpuId) {
      binnedByParent.set(c.parentCpuId, c);
    }
  }

  const activeTech = state.activeResearch
    ? TECH_BY_ID[state.activeResearch.techId]
    : null;

  const uid = useId().replace(/:/g, '');
  const facilityTier = getFacilityTier(state);
  const isOverheating = hasOverheatingCpu(state);
  const hasBoomEvent = (state.activeEvents ?? []).some(
    (e) => e.tone === 'boom' || e.tone === 'surge'
  );
  const hasCrisisEvent = (state.activeEvents ?? []).some(
    (e) => e.tone === 'crisis'
  );

  // Market share entities: Player + all currently active rivals (entered on or before current year)
  const activeRivals = state.competitors
    .filter((c) => currentYear >= c.entryYear || c.marketShare > 0)
    .sort((a, b) => b.marketShare - a.marketShare);

  const marketEntities = [
    {
      id: 'player',
      name: state.companyName,
      share: state.playerMarketShare,
      color: '#10B981',
    },
    ...activeRivals.map((c) => ({
      id: c.id,
      name: c.name,
      share: c.marketShare,
      color: c.color,
    })),
  ];

  const history = state.history;
  const chartW = 320;
  const chartH = 92;
  const padX = 6;
  const padY = 8;

  const safePct = (val: number | undefined) =>
    Number.isFinite(val) ? Math.max(0, Math.min(100, val as number)) : 0;

  const makePath = (getter: (pt: (typeof history)[number]) => number) => {
    if (history.length < 2) {
      const first = history[0] ? safePct(getter(history[0])) : 0;
      const y = chartH - padY - (first / 100) * (chartH - padY * 2);
      return `M ${padX} ${y.toFixed(1)} L ${chartW - padX} ${y.toFixed(1)}`;
    }
    return history
      .map((pt, i) => {
        const x = padX + (i / (history.length - 1)) * (chartW - padX * 2);
        const y = chartH - padY - (safePct(getter(pt)) / 100) * (chartH - padY * 2);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const playerLinePath = makePath((p) => p.playerShare);
  const playerLastShare = safePct(
    history[history.length - 1]?.playerShare ?? state.playerMarketShare
  );
  const playerLastY = chartH - padY - (playerLastShare / 100) * (chartH - padY * 2);
  const playerAreaPath = `${playerLinePath} L ${(chartW - padX).toFixed(1)} ${(chartH - padY + 4).toFixed(1)} L ${padX} ${(chartH - padY + 4).toFixed(1)} Z`;

  const banner = state.latestEventBanner;

  const formatChipSpecsLine = (cpu: ActiveCpu) => {
    const hw = cpu.hardwareClass ?? 'cpu';
    const nodeText = formatNodeSize(cpu.nodeNm);
    if (hw === 'gpu') {
      return `${nodeText} · ${cpu.shaderUnits ?? 16} SM · ${cpu.vramGb ?? 2}GB · ${cpu.tdpWatts}W`;
    }
    if (hw === 'ai') {
      return `${nodeText} · ${cpu.tensorCores ?? 128} TC · ${cpu.hbmStacks ?? 4}×HBM · ${cpu.tdpWatts}W`;
    }
    return `${nodeText} · ${cpu.cores}C · ${formatClock(cpu.clockMhz, lang)} · ${cpu.tdpWatts}W`;
  };

  const devDaysDone = state.developingCpu
    ? state.developingCpu.daysDone ?? state.developingCpu.weeksDone * 7
    : 0;
  const devDaysTotal = state.developingCpu
    ? state.developingCpu.daysTotal ?? state.developingCpu.weeksTotal * 7
    : 1;
  const rdDaysDone = state.activeResearch
    ? state.activeResearch.daysDone ?? state.activeResearch.weeksDone * 7
    : 0;
  const rdDaysTotal = state.activeResearch
    ? state.activeResearch.daysTotal ?? state.activeResearch.weeksTotal * 7
    : 1;

  return (
    <div className="space-y-3.5 pb-6">
      {/* Live Animated 2D Lab & Cleanroom Diorama (HTML5 Canvas) */}
      <LabDioramaCanvas
        tier={facilityTier}
        fabTier={state.foundry.tier}
        hasBoomEvent={hasBoomEvent}
        hasCrisisEvent={hasCrisisEvent}
        lang={lang}
        isDeveloping={state.developingCpu !== null}
        devClass={state.developingCpu?.design.hardwareClass ?? 'cpu'}
        devName={
          state.developingCpu
            ? `${state.developingCpu.design.series}-${state.developingCpu.design.model}`
            : undefined
        }
        devProgress={
          state.developingCpu ? devDaysDone / Math.max(1, devDaysTotal) : 0
        }
        devWeeksText={
          state.developingCpu
            ? `${devDaysDone}/${devDaysTotal} ${t.overview.daysLeft}`
            : undefined
        }
        isResearching={state.activeResearch !== null}
        rdName={
          activeTech
            ? lang === 'ru'
              ? activeTech.nameRu
              : activeTech.nameEn
            : undefined
        }
        lastWeeklyProfit={state.lastWeekFinance.netProfit}
        totalWeek={state.totalWeek}
        playerShare={state.playerMarketShare}
        isOverheating={isOverheating}
        onNavigateTab={onNavigateTab}
      />

      {/* Compact Clickable Career Milestones Tracker ("ЦЕЛИ ИМПЕРИИ") */}
      <button
        type="button"
        onClick={onOpenMilestones}
        data-testid="milestones-tracker-btn"
        className="w-full console-card !border-amber-500/35 hover:!border-amber-400/65 rounded-xl px-3 py-2.5 text-left active:scale-[0.99] transition-all space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-6 w-6 rounded-md border border-amber-400/40 bg-amber-500/15 flex items-center justify-center text-amber-300 shrink-0">
              <Trophy className="h-3.5 w-3.5" />
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-200 truncate">
              {t.milestones.trackerLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 font-mono-num text-[11px]">
            <span className="font-bold text-white">
              {completedMilestonesCount}/{totalMilestonesCount}
            </span>
            <span className="rounded px-1.5 py-0.5 bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300">
              +{milestoneRdBonusPct}% R&D
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-400 truncate">
            {nextMilestone
              ? `${t.milestones.nextGoal}: ${
                  lang === 'ru' ? nextMilestone.titleRu : nextMilestone.titleEn
                }`
              : t.milestones.allCompleted}
          </span>
          {nextMilestone && (
            <span className="font-mono-num text-[10px] text-cyan-300 shrink-0">
              {nextMilestone.evaluate(state).progressText}
            </span>
          )}
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400 transition-all duration-300"
            style={{
              width: `${Math.round(
                (completedMilestonesCount / Math.max(1, totalMilestonesCount)) *
                  100
              )}%`,
            }}
          />
        </div>
      </button>

      {/* Stylized Breaking Tech News Industry Event Banner */}
      {banner && (
        <section
          data-testid="breaking-event-banner"
          className={`rounded-xl border p-3 space-y-1.5 shadow-lg ${
            banner.tone === 'crisis'
              ? 'border-amber-500/55 bg-gradient-to-br from-amber-950/60 to-[#0C121D]'
              : 'border-emerald-500/55 bg-gradient-to-br from-emerald-950/55 to-[#0C121D]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold tracking-wider uppercase">
                {banner.tone === 'crisis' ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                ) : (
                  <Zap className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                )}
                <span
                  className={
                    banner.tone === 'crisis' ? 'text-amber-300' : 'text-emerald-300'
                  }
                >
                  {t.events.breakingTitle} · {banner.year}
                </span>
              </div>
              <h3 className="mt-0.5 text-sm font-extrabold text-white leading-snug">
                {lang === 'ru' ? banner.titleRu : banner.titleEn}
              </h3>
            </div>
            <button
              type="button"
              onClick={onDismissEventBanner}
              aria-label={t.events.dismiss}
              className="h-7 w-7 rounded-md border border-slate-700/80 bg-[#080C14]/80 flex items-center justify-center text-slate-400 hover:text-white active:scale-95 transition-all shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            {lang === 'ru' ? banner.descRu : banner.descEn}
          </p>
          <div className="flex items-center justify-between pt-1">
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono-num font-bold border ${
                banner.tone === 'crisis'
                  ? 'border-amber-500/45 bg-amber-950/70 text-amber-200'
                  : 'border-emerald-500/45 bg-emerald-950/70 text-emerald-200'
              }`}
            >
              {lang === 'ru' ? banner.shortTagRu : banner.shortTagEn} ·{' '}
              {banner.weeksRemaining} {t.events.weeksRemaining}
            </span>
            <button
              type="button"
              onClick={onDismissEventBanner}
              className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 px-1.5 py-0.5"
            >
              {t.events.dismiss}
            </button>
          </div>
        </section>
      )}

      {/* Top 2-column executive KPI strip (recessed instrument readouts) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="console-card rounded-xl p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {t.overview.weeklyNet}
          </div>
          <div className="recessed-well mt-1.5 rounded-lg px-2.5 py-1.5">
            <div
              className={`font-mono-num text-base font-bold ${
                state.lastWeekFinance.netProfit >= 0
                  ? 'text-emerald-400'
                  : 'text-red-400'
              }`}
            >
              <AnimatedNumber
                value={state.lastWeekFinance.netProfit}
                formatter={(v) =>
                  `${v >= 0 ? '+' : ''}${formatMoney(Math.round(v), true)}`
                }
              />
            </div>
          </div>
        </div>

        <div className="console-card rounded-xl p-2.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <span>{t.overview.brandHype}</span>
            <span className="font-mono-num text-slate-500">
              {mainPlayerCpus.length}/{MAX_ACTIVE_PLAYER_CPUS}
            </span>
          </div>
          <div className="recessed-well mt-1.5 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="font-mono-num text-base font-bold text-cyan-300">
              {Math.round(state.brandHype)}
              <span className="text-[11px] text-slate-500 font-medium">/100</span>
            </span>
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {Array.from({ length: 5 }, (_, i) => {
                const filled = state.brandHype >= (i + 1) * 18;
                return (
                  <span
                    key={i}
                    className={`h-3 w-1.5 rounded-[2px] ${
                      filled ? 'bg-cyan-400 shadow-[0_0_4px_#22D3EE]' : 'bg-slate-800'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Three Market Segments Breakdown */}
      <SegmentBar shares={state.playerSegmentShares} lang={lang} />

      {/* Active Projects (Chip Development & R&D) */}
      <section className="console-card rounded-xl p-3.5 space-y-3">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          {t.overview.activeProjects}
        </h2>

        {state.developingCpu ? (
          <div className="recessed-well rounded-lg p-2.5 flex items-center gap-3">
            <RadialGauge
              progress={devDaysDone / Math.max(1, devDaysTotal)}
              size={42}
              strokeWidth={3.5}
              accentColor="#22D3EE"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="flex items-center gap-1.5 text-slate-100 font-semibold truncate">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">
                    {state.developingCpu.design.series}-{state.developingCpu.design.model}
                  </span>
                  <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                    ({(state.developingCpu.design.hardwareClass ?? 'cpu').toUpperCase()})
                  </span>
                </span>
                <span className="font-mono-num text-cyan-300 shrink-0">
                  {devDaysDone}/{devDaysTotal} {t.overview.daysLeft}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (devDaysDone / Math.max(1, devDaysTotal)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">
              {t.overview.noActiveDev}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('designer')}
              className="min-h-[38px] px-3 rounded-lg bg-cyan-500/15 border border-cyan-500/45 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 active:scale-95 transition-all flex items-center gap-1 whitespace-nowrap"
            >
              <span>{t.overview.designNewChip}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {state.activeRevision && (
          <>
            <div className="border-t border-slate-800/80" />
            <div
              data-testid="active-revision-card"
              className="recessed-well rounded-lg p-2.5 flex items-center gap-3 border border-amber-500/30"
            >
              <RadialGauge
                progress={
                  state.activeRevision.daysDone /
                  Math.max(1, state.activeRevision.daysTotal)
                }
                size={42}
                strokeWidth={3.5}
                accentColor="#F59E0B"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="flex items-center gap-1.5 text-amber-200 font-semibold truncate">
                    <RefreshCw className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">
                      {t.revision.inProgress}: {state.activeRevision.newName}
                    </span>
                  </span>
                  <span className="font-mono-num text-amber-300 shrink-0">
                    {state.activeRevision.daysDone}/{state.activeRevision.daysTotal}{' '}
                    {t.overview.daysLeft}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-cyan-400 transition-all duration-200"
                    style={{
                      width: `${Math.round(
                        (state.activeRevision.daysDone /
                          Math.max(1, state.activeRevision.daysTotal)) *
                          100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        <div className="border-t border-slate-800/80" />

        {state.activeResearch && activeTech ? (
          <div className="recessed-well rounded-lg p-2.5 flex items-center gap-3">
            <RadialGauge
              progress={rdDaysDone / Math.max(1, rdDaysTotal)}
              size={42}
              strokeWidth={3.5}
              accentColor="#10B981"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="flex items-center gap-1.5 text-slate-100 font-semibold truncate">
                  <FlaskConical className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {lang === 'ru' ? activeTech.nameRu : activeTech.nameEn}
                  </span>
                </span>
                <span className="font-mono-num text-emerald-300 shrink-0">
                  {rdDaysDone}/{rdDaysTotal} {t.overview.daysLeft}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (rdDaysDone / Math.max(1, rdDaysTotal)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">{t.overview.noActiveRd}</span>
            <button
              type="button"
              onClick={() => onNavigateTab('rd')}
              className="min-h-[38px] px-3 rounded-lg border border-slate-700/80 bg-[#0B0F17] text-xs font-semibold text-slate-200 hover:border-emerald-400/60 active:scale-95 transition-all flex items-center gap-1 whitespace-nowrap"
            >
              <span>{t.overview.openRd}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Player Active Chips — Tactile Visual Hardware Showcase Cards */}
      <section className="console-card rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            {t.overview.yourLineup}
          </h2>
          <span className="font-mono-num text-[11px] text-slate-400">
            {mainPlayerCpus.length} / {MAX_ACTIVE_PLAYER_CPUS}
          </span>
        </div>

        {mainPlayerCpus.length === 0 ? (
          <p className="text-xs text-slate-400 leading-relaxed">
            {t.overview.noActiveCpus}
          </p>
        ) : (
          <div className="space-y-3">
            {mainPlayerCpus.map((cpu) => {
              const binnedChild = binnedByParent.get(cpu.id);
              const binnablePct = cpu.binnablePercent ?? 0;
              const canBin = !binnedChild && binnablePct > 5;
              const revEligible = isCpuRevisionEligible(cpu, state);
              const revRemainingDays = getRevisionAgeRemainingDays(cpu, state);
              const isBeingRevised = state.activeRevision?.targetCpuId === cpu.id;
              const segInfo = cpu.dominantSegment
                ? SEGMENT_LABELS[cpu.dominantSegment]
                : null;
              const clsInfo = CLASS_LABELS[cpu.hardwareClass ?? 'cpu'];
              const health = getCpuHealthStatus(cpu, state.totalWeek, currentYear);
              const ledClass =
                health === 'strong'
                  ? 'led-strong'
                  : health === 'warning'
                  ? 'led-warning'
                  : 'led-loss';

              return (
                <div
                  key={cpu.id}
                  className="rounded-xl border border-slate-700/75 border-t-slate-600/50 bg-[#0C131F] p-3 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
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
                        isRevision={cpu.isRevision}
                        revisionBadge={cpu.revisionBadge}
                        ownerId="player"
                        reviewScore={cpu.reviewScore}
                        size="sm"
                        onInspect3D={() => onInspect3D(cpu)}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${ledClass}`}
                            title={t.lab.status[health]}
                            aria-label={t.lab.status[health]}
                          />
                          <span
                            className="rounded px-1 py-0.5 text-[9px] font-mono-num font-bold shrink-0"
                            style={{
                              backgroundColor: `${clsInfo.color}22`,
                              color: clsInfo.color,
                            }}
                          >
                            {lang === 'ru' ? clsInfo.shortRu : clsInfo.shortEn}
                          </span>
                          <span className="font-mono-num text-sm font-bold text-white truncate">
                            {cpu.name}
                          </span>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-cyan-400 shrink-0">
                          {cpu.reviewScore.toFixed(1)}/10
                        </span>
                      </div>

                      <div className="mt-0.5 text-[11px] text-slate-400 font-mono-num truncate">
                        {formatChipSpecsLine(cpu)}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-1.5">
                        {segInfo ? (
                          <span
                            style={{ color: segInfo.color }}
                            className="text-[10px] font-bold uppercase tracking-wide"
                          >
                            {lang === 'ru' ? segInfo.ru : segInfo.en}
                          </span>
                        ) : (
                          <span />
                        )}

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onInspectWafer(cpu)}
                            aria-label={`${t.wafer.inspectWafer} ${cpu.name}`}
                            title={t.wafer.waferTitle}
                            className="min-h-[32px] px-2 rounded-md border border-slate-700/80 bg-[#080D16] flex items-center gap-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-400/60 active:scale-95 transition-all"
                          >
                            <Disc className="h-3.5 w-3.5" />
                            <span className="font-mono-num">
                              {cpu.perfectYieldPercent ?? cpu.yieldPercent}%
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDiscontinueCpu(cpu.id)}
                            aria-label={`${t.overview.discontinue} ${cpu.name}`}
                            title={t.overview.discontinue}
                            className="min-h-[32px] min-w-[32px] rounded-md border border-slate-700/80 bg-[#080D16] flex items-center justify-center text-slate-400 hover:text-red-400 hover:border-red-500/50 active:scale-95 transition-all"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Recessed Sales & Profit Readout Strip */}
                  <div className="recessed-well rounded-lg px-2.5 py-1.5 flex items-center justify-between text-xs font-mono-num">
                    <span className="text-slate-200 font-semibold">
                      {formatUnits(cpu.weeklyUnits)}{' '}
                      <span className="text-slate-500 font-normal text-[10px]">
                        {t.overview.unitsPerWeek}
                      </span>
                    </span>
                    <span
                      className={`font-bold ${
                        cpu.weeklyProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {cpu.weeklyProfit >= 0 ? '+' : ''}
                      {formatMoney(cpu.weeklyProfit, true)}{' '}
                      <span className="text-slate-500 font-normal text-[10px]">
                        {t.overview.profitPerWeek}
                      </span>
                    </span>
                  </div>

                  {/* Live Retail Price (-5% / +5%) & Promo Controls */}
                  <LivePriceControls
                    cpu={cpu}
                    lang={lang}
                    onAdjustPrice={onAdjustPrice}
                    onAdjustMarketing={onAdjustMarketing}
                  />

                  {/* Mid-Cycle Chip Revision (v2 / Super) Action Button or Status */}
                  {revEligible ? (
                    <button
                      type="button"
                      onClick={() => onOpenRevision(cpu)}
                      data-testid={`revision-btn-${cpu.id}`}
                      className="w-full min-h-[40px] rounded-lg border border-cyan-400/50 bg-gradient-to-r from-cyan-500/15 to-emerald-500/15 px-3 text-xs font-semibold text-cyan-200 hover:from-cyan-500/25 hover:to-emerald-500/25 active:scale-95 transition-all flex items-center justify-between"
                    >
                      <span className="flex items-center gap-1.5">
                        <RefreshCw className="h-3.5 w-3.5 text-cyan-300" />
                        <span>{t.revision.actionBtn}</span>
                      </span>
                      <span className="font-mono-num text-[10px] font-bold text-emerald-300">
                        +10–15% / -10% TDP
                      </span>
                    </button>
                  ) : isBeingRevised ? (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-3 py-1.5 text-[11px] font-mono-num text-amber-200 flex items-center justify-between">
                      <span>{t.revision.inProgress}</span>
                      <span>
                        {state.activeRevision!.daysDone}/{state.activeRevision!.daysTotal}{' '}
                        {t.overview.daysLeft}
                      </span>
                    </div>
                  ) : cpu.isRevision || cpu.hasBeenRevised ? (
                    <div className="rounded-lg border border-slate-800 bg-[#080D16] px-2.5 py-1 text-[10px] font-mono-num text-cyan-300/80 flex items-center justify-between">
                      <span>{t.revision.alreadyRevised}</span>
                      {cpu.revisionBadge && (
                        <span className="rounded px-1.5 py-0.5 bg-cyan-500/15 border border-cyan-400/35 font-bold">
                          {cpu.revisionBadge}
                        </span>
                      )}
                    </div>
                  ) : revRemainingDays > 0 ? (
                    <div className="rounded-lg border border-slate-800/80 bg-[#080D16]/70 px-2.5 py-1 text-[10px] font-mono-num text-slate-500 flex items-center justify-between">
                      <span>{t.revision.actionBtn}</span>
                      <span>
                        {t.revision.availableIn.replace(
                          '{days}',
                          String(revRemainingDays)
                        )}
                      </span>
                    </div>
                  ) : null}

                  {/* Binning Action Button when Amber Binnable dies > 5% */}
                  {canBin && (
                    <button
                      type="button"
                      onClick={() => onOpenBinning(cpu)}
                      className="w-full min-h-[40px] rounded-lg border border-amber-500/45 bg-amber-500/12 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 active:scale-95 transition-all flex items-center justify-between"
                    >
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-amber-400" />
                        <span>{t.binning.actionBtn}</span>
                      </span>
                      <span className="font-mono-num text-amber-300">
                        {binnablePct}% BIN
                      </span>
                    </button>
                  )}

                  {/* Nested Binned Lite SKU */}
                  {binnedChild && (
                    <div
                      className="ml-2.5 rounded-lg border border-amber-500/35 bg-[#0A0F18] p-2.5 space-y-2"
                      data-testid={`nested-binned-${binnedChild.id}`}
                    >
                      <div className="flex items-center gap-2">
                        <ChipVisual
                          name={binnedChild.name}
                          nodeNm={binnedChild.nodeNm}
                          cores={binnedChild.cores}
                          hardwareClass={binnedChild.hardwareClass ?? 'cpu'}
                          topology={binnedChild.topology ?? 'monolithic'}
                          substrateColorway={binnedChild.substrateColorway}
                          vramGb={binnedChild.vramGb}
                          hbmStacks={binnedChild.hbmStacks}
                          isBinned
                          ownerId="player"
                          size="sm"
                          className="w-11 h-11"
                          onInspect3D={() => onInspect3D(binnedChild)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[10px] text-amber-300 font-semibold">
                            <CornerDownRight className="h-3 w-3 shrink-0" />
                            <span>{t.binning.nestedLabel}</span>
                            <span className="text-slate-600">·</span>
                            <span className="font-mono-num text-slate-400">
                              {t.binning.supplyText}: {formatUnits(binnedChild.weeklyUnits)}/
                              {formatUnits(binnedChild.weeklySupplyCap ?? binnedChild.weeklyUnits)}
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono-num text-xs font-bold text-white truncate">
                            {binnedChild.name}{' '}
                            <span className="text-slate-400 font-normal">
                              ({binnedChild.cores}C · {formatClock(binnedChild.clockMhz, lang)} ·{' '}
                              {binnedChild.tdpWatts}W)
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDiscontinueCpu(binnedChild.id)}
                          aria-label={`${t.overview.discontinue} ${binnedChild.name}`}
                          className="h-8 w-8 rounded-md border border-slate-700/80 bg-[#070B12] flex items-center justify-center text-slate-400 hover:text-red-400 active:scale-95 transition-all shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="recessed-well rounded-md px-2 py-1 flex items-center justify-between text-[11px] font-mono-num">
                        <span className="text-slate-300">
                          {formatUnits(binnedChild.weeklyUnits)} {t.overview.unitsPerWeek}
                        </span>
                        <span className="text-emerald-400 font-semibold">
                          +{formatMoney(binnedChild.weeklyProfit, true)}
                        </span>
                      </div>

                      <LivePriceControls
                        cpu={binnedChild}
                        lang={lang}
                        onAdjustPrice={onAdjustPrice}
                        onAdjustMarketing={onAdjustMarketing}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Market Share Chart vs Active AI Corporations */}
      <section className="console-card rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            {t.overview.marketShareTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('market')}
            className="text-[10px] font-semibold text-cyan-400 hover:text-cyan-300"
          >
            {activeRivals.length + 1} corp →
          </button>
        </div>

        <div
          className="h-3 w-full rounded-md overflow-hidden flex bg-slate-900 border border-slate-800"
          role="img"
          aria-label="Market share distribution bar"
        >
          {marketEntities.map((ent) =>
            ent.share > 0 ? (
              <div
                key={ent.id}
                style={{
                  width: `${ent.share}%`,
                  backgroundColor: ent.color,
                }}
                className="h-full transition-all duration-300"
              />
            ) : null
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          {marketEntities.slice(0, 6).map((ent) => (
            <div key={ent.id} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: ent.color }}
                  aria-hidden="true"
                />
                <span className="text-slate-300 truncate">{ent.name}</span>
              </div>
              <span className="font-mono-num font-semibold text-slate-100 shrink-0">
                {ent.share.toFixed(1)}%
              </span>
            </div>
          ))}
        </div>

        <div className="recessed-well rounded-lg p-2">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-24 block"
            role="img"
            aria-label="Historical market share chart"
          >
            <defs>
              <linearGradient id={`${uid}-share-area`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
              </linearGradient>
              <filter id={`${uid}-share-glow`} x="-10%" y="-20%" width="120%" height="140%">
                <feGaussianBlur stdDeviation="1.8" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {[25, 50, 75].map((pct) => {
              const y = chartH - padY - (pct / 100) * (chartH - padY * 2);
              return (
                <g key={pct}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    stroke="rgba(148,163,184,0.12)"
                    strokeWidth="0.8"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX + 2}
                    y={y - 2}
                    fill="rgba(148,163,184,0.45)"
                    fontSize="7"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}
            <path d={playerAreaPath} fill={`url(#${uid}-share-area)`} />
            <path
              d={makePath((p) => p.intellixShare)}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.4"
              strokeOpacity="0.8"
            />
            <path
              d={makePath((p) => p.amcoreShare)}
              fill="none"
              stroke="#F43F5E"
              strokeWidth="1.4"
              strokeOpacity="0.8"
            />
            <path
              d={makePath((p) => p.cyrixonShare)}
              fill="none"
              stroke="#14B8A6"
              strokeWidth="1.3"
              strokeOpacity="0.75"
            />
            <path
              d={makePath((p) => p.otherRivalsShare ?? 0)}
              fill="none"
              stroke="#818CF8"
              strokeWidth="1.3"
              strokeDasharray="3 2"
              strokeOpacity="0.75"
            />
            <path
              d={playerLinePath}
              fill="none"
              stroke="#10B981"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#${uid}-share-glow)`}
            />
            <circle cx={chartW - padX} cy={playerLastY} r="2.8" fill="#34D399" />
          </svg>
        </div>
      </section>

      {/* Industry News Feed */}
      <section className="console-card rounded-xl p-3.5 space-y-2.5">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          {t.overview.newsFeedTitle}
        </h2>
        <div className="divide-y divide-slate-800/80">
          {state.news.slice(0, 8).map((item) => (
            <div key={item.id} className="py-2 first:pt-0 last:pb-0 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <p
                  className={`leading-snug ${
                    item.tone === 'positive'
                      ? 'text-emerald-200'
                      : item.tone === 'warning'
                      ? 'text-amber-200'
                      : 'text-slate-300'
                  }`}
                >
                  {lang === 'ru' ? item.textRu : item.textEn}
                </p>
                <span className="font-mono-num text-[10px] text-slate-500 shrink-0">
                  {item.year}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
