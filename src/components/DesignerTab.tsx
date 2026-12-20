import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Cpu,
  Crown,
  Disc,
  Flame,
  Handshake,
  Lock,
  Play,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  Chip3DTarget,
  CpuDesignInput,
  DieTopology,
  GameState,
  HardwareClass,
  TabId,
} from '../game/types';
import {
  ARCHS_LIST,
  CACHES_LIST,
  CORES_LIST,
  HARDWARE_CLASSES,
  ISAS_LIST,
  MAX_ACTIVE_PLAYER_CPUS,
  NODES_LIST,
  SOCKETS_LIST,
  SUBSTRATE_COLORWAYS,
  TECH_BY_ID,
  TOPOLOGY_INFO,
} from '../game/techData';
import {
  calculateCpuSpecs,
  getCurrentYear,
  getNodeMaturity,
} from '../game/simulation';
import { aggregateEventModifiers } from '../game/events';
import { getEffectiveWaferCostMult } from '../game/foundry';
import { evaluateDesignForContract } from '../game/contracts';
import { getCompetitorLegacyPrefix } from '../game/balance';
import { playSliderTick } from '../game/soundEngine';
import {
  CLASS_LABELS,
  formatCache,
  formatClock,
  formatMoney,
  formatNodeSize,
  THERMAL_LABELS,
  UI_STRINGS,
  VALUE_LABELS,
} from '../game/i18n';
import { DieBlueprintSvg } from './DieBlueprintSvg';
import { WaferMapSvg } from './WaferMapSvg';
import { ChipVisual } from './ChipVisual';

interface DesignerTabProps {
  state: GameState;
  design: CpuDesignInput;
  onChangeDesign: (next: CpuDesignInput) => void;
  onSelectClass: (hwClass: HardwareClass) => void;
  onStartDevelopment: () => void;
  onRunBenchmark: () => void;
  onInspect3D: (target: Chip3DTarget) => void;
  onNavigateTab: (tab: TabId) => void;
}

const ALL_TOPOLOGIES: DieTopology[] = [
  'monolithic',
  'mesh',
  'hybrid',
  'chiplet',
  'simd_array',
  'tensor_hbm',
  'quantum_hybrid',
  'photonic',
];

const VRAM_OPTIONS = [0.5, 1, 2, 4, 8, 12, 16, 24];
const BUS_OPTIONS = [64, 128, 192, 256, 384];
const HBM_OPTIONS = [2, 4, 6, 8];

export function DesignerTab({
  state,
  design,
  onChangeDesign,
  onSelectClass,
  onStartDevelopment,
  onRunBenchmark,
  onInspect3D,
  onNavigateTab,
}: DesignerTabProps) {
  const [visualMode, setVisualMode] = useState<'die' | 'wafer'>('die');
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const year = getCurrentYear(state);
  const unlocked = useMemo(
    () => new Set(state.unlockedTechIds),
    [state.unlockedTechIds]
  );

  const hwClass: HardwareClass = design.hardwareClass ?? 'cpu';
  const topology: DieTopology = design.topology ?? 'monolithic';
  const colorway = design.substrateColorway ?? 'emerald';

  const unlockedNodes = NODES_LIST.filter((n) => unlocked.has(n.id));
  const unlockedArchs = ARCHS_LIST.filter((a) => unlocked.has(a.id));
  const unlockedCores = CORES_LIST.filter((c) => unlocked.has(c.id));
  const unlockedCaches = CACHES_LIST.filter((c) => unlocked.has(c.id));
  const unlockedSockets = SOCKETS_LIST.filter((s) => unlocked.has(s.id));
  const unlockedIsas = ISAS_LIST.filter((i) => unlocked.has(i.id));

  const nodeMaturity = getNodeMaturity(state.nodeMaturity, design.nodeId);
  const eventMods = useMemo(
    () => aggregateEventModifiers(state.activeEvents),
    [state.activeEvents]
  );

  const effectiveWaferMult = getEffectiveWaferCostMult(
    state.foundry,
    eventMods.waferCostMult
  );

  const specs = useMemo(
    () =>
      calculateCpuSpecs(
        design,
        year,
        nodeMaturity,
        effectiveWaferMult,
        state.difficulty,
        state.unlockedTechIds
      ),
    [
      design,
      year,
      nodeMaturity,
      effectiveWaferMult,
      state.difficulty,
      state.unlockedTechIds,
    ]
  );

  const acquiredPrefixes = useMemo(
    () =>
      state.competitors
        .filter((c) => c.acquired)
        .map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
          prefix: getCompetitorLegacyPrefix(c.id),
        })),
    [state.competitors]
  );

  const contractCheck = useMemo(
    () =>
      state.activeContract
        ? evaluateDesignForContract(state.activeContract, design, specs)
        : null,
    [state.activeContract, design, specs]
  );

  const activeMainPlayerCpus = state.cpus.filter(
    (c) => c.ownerId === 'player' && c.active && !c.isBinned
  ).length;
  const slotsFull = activeMainPlayerCpus >= MAX_ACTIVE_PLAYER_CPUS;
  const inDev = state.developingCpu !== null;
  const upfrontTotal = specs.devCost + design.launchMarketing;
  const canAfford = state.cash >= upfrontTotal;
  const canLaunch = !inDev && !slotsFull && canAfford;

  const minClockMhz = Math.max(2, Math.round(specs.maxSafeClockMhz * 0.35));
  const clockStep =
    specs.maxAllowedClockMhz >= 1000
      ? 50
      : specs.maxAllowedClockMhz >= 100
      ? 5
      : 1;

  const minPrice = Math.max(15, Math.round(specs.unitCost * 0.9));
  const maxPrice = Math.max(
    minPrice + 100,
    Math.round(specs.expectedPrice * 2.2)
  );
  const priceStep = maxPrice > 5000 ? 100 : maxPrice > 800 ? 10 : 5;

  const maxMarketing = Math.max(25_000, Math.round(specs.devCost * 1.2));
  const marketingStep = maxMarketing >= 500_000 ? 10_000 : 2_500;

  const valueInfo = VALUE_LABELS[specs.valueRating];
  const thermalInfo = THERMAL_LABELS[specs.thermalStatus];
  const currentNode = TECH_BY_ID[design.nodeId] ?? NODES_LIST[0];
  const fullName = `${design.series || 'SE'}-${design.model || '100'}`;

  const classTopologies = ALL_TOPOLOGIES.filter((tp) =>
    TOPOLOGY_INFO[tp].allowedClasses.includes(hwClass)
  );

  const handleClassClick = (cls: HardwareClass) => {
    const techId = `class_${cls}`;
    if (!unlocked.has(techId)) {
      const tech = TECH_BY_ID[techId];
      setLockedNotice(
        tech ? (lang === 'ru' ? tech.nameRu : tech.nameEn) : cls.toUpperCase()
      );
      return;
    }
    setLockedNotice(null);
    onSelectClass(cls);
  };

  const handleTopologyClick = (tp: DieTopology) => {
    const info = TOPOLOGY_INFO[tp];
    if (!unlocked.has(info.techId)) {
      setLockedNotice(lang === 'ru' ? info.nameRu : info.nameEn);
      return;
    }
    setLockedNotice(null);
    onChangeDesign({ ...design, topology: tp });
  };

  const handleNodeChange = (nodeId: string) => {
    const nextNode = TECH_BY_ID[nodeId];
    const safeClock = nextNode?.maxClockMhz ?? 10;
    const clampedClock = Math.max(
      2,
      Math.min(
        Math.round(safeClock * 1.35),
        Math.round(safeClock * (hwClass === 'soc' ? 0.72 : 0.88))
      )
    );
    onChangeDesign({
      ...design,
      nodeId,
      clockMhz: clampedClock,
    });
  };

  const toggleIsa = (isaId: string) => {
    const exists = design.isaIds.includes(isaId);
    onChangeDesign({
      ...design,
      isaIds: exists
        ? design.isaIds.filter((id) => id !== isaId)
        : [...design.isaIds, isaId],
    });
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Compact Horizontal 4-Class Pill Selector */}
      <div
        className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#0D131F] p-1 border border-slate-800 border-t-slate-700/60"
        role="tablist"
        aria-label={t.designer.hardwareClass}
        data-testid="class-selector"
      >
        {HARDWARE_CLASSES.map((cls) => {
          const isUnlocked = unlocked.has(`class_${cls}`);
          const active = hwClass === cls;
          const meta = CLASS_LABELS[cls];
          return (
            <button
              key={cls}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleClassClick(cls)}
              data-testid={`class-pill-${cls}`}
              className={`min-h-[38px] rounded-lg text-xs font-mono-num font-bold flex items-center justify-center gap-1 active:scale-95 transition-all ${
                active
                  ? 'border text-white shadow-sm'
                  : isUnlocked
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-500 opacity-75'
              }`}
              style={
                active
                  ? {
                      borderColor: `${meta.color}99`,
                      backgroundColor: `${meta.color}24`,
                      color: meta.color,
                    }
                  : undefined
              }
            >
              {!isUnlocked && <Lock className="h-3 w-3 shrink-0" />}
              <span>{lang === 'ru' ? meta.shortRu : meta.shortEn}</span>
            </button>
          );
        })}
      </div>

      {/* Inline R&D Unlock Callout when tapping a locked Class or Topology */}
      {lockedNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
          <span className="truncate">
            <Lock className="inline h-3.5 w-3.5 mr-1 text-amber-400" />
            {lockedNotice}
          </span>
          <button
            type="button"
            onClick={() => onNavigateTab('rd')}
            className="shrink-0 rounded-lg bg-amber-400/20 border border-amber-400/50 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30"
          >
            {t.designer.unlockInRd}
          </button>
        </div>
      )}

      {/* Live OEM Custom Contract Spec Checklist Banner */}
      {state.activeContract && contractCheck && (
        <section
          data-testid="designer-contract-banner"
          className={`rounded-xl border p-3 space-y-2 ${
            contractCheck.allMet
              ? 'border-emerald-400/65 bg-emerald-950/30 shadow-[0_0_14px_rgba(16,185,129,0.18)]'
              : 'border-cyan-500/45 bg-cyan-950/20'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <Handshake className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
              <span className="text-[11px] font-bold text-white">
                {t.contracts.bannerTitle}: {state.activeContract.clientName}
              </span>
            </div>
            <span
              className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold shrink-0 ${
                contractCheck.allMet
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                  : 'bg-slate-900/90 text-amber-300 border border-slate-700'
              }`}
            >
              {contractCheck.allMet
                ? t.contracts.allSpecsMet
                : `${state.activeContract.weeksRemaining} ${t.contracts.weeks}`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 font-mono-num text-[10.5px]">
            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 border ${
                contractCheck.classMatch
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              {contractCheck.classMatch ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="h-3 w-3 text-red-400 shrink-0" />
              )}
              <span className="truncate">
                {state.activeContract.requiredClass.toUpperCase()}
              </span>
            </div>

            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 border ${
                contractCheck.perfMatch
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              {contractCheck.perfMatch ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="h-3 w-3 text-red-400 shrink-0" />
              )}
              <span className="truncate">
                {contractCheck.actualPerf}/{state.activeContract.minPerfScore}
              </span>
            </div>

            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 border ${
                contractCheck.tdpMatch
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              {contractCheck.tdpMatch ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="h-3 w-3 text-red-400 shrink-0" />
              )}
              <span className="truncate">
                {contractCheck.actualTdp}W ≤ {state.activeContract.maxTdpWatts}W
              </span>
            </div>

            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 border ${
                contractCheck.costMatch
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              {contractCheck.costMatch ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="h-3 w-3 text-red-400 shrink-0" />
              )}
              <span className="truncate">
                {formatMoney(contractCheck.actualCost)} ≤ {formatMoney(state.activeContract.maxUnitCost)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Active development progress banner if busy */}
      {state.developingCpu && (() => {
        const dDone = state.developingCpu.daysDone ?? state.developingCpu.weeksDone * 7;
        const dTotal = state.developingCpu.daysTotal ?? state.developingCpu.weeksTotal * 7;
        return (
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/25 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-cyan-200">
              <span className="flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                {t.designer.inDevNotice}:{' '}
                <strong className="font-mono-num text-white">
                  {state.developingCpu.design.series}-{state.developingCpu.design.model}
                </strong>
              </span>
              <span className="font-mono-num text-cyan-300">
                {dDone}/{dTotal} {t.overview.daysLeft}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-cyan-400 transition-all duration-200"
                style={{
                  width: `${Math.round((dDone / Math.max(1, dTotal)) * 100)}%`,
                }}
              />
            </div>
          </div>
        );
      })()}

      {/* Segmented View Toggle: Die Blueprint vs Silicon Wafer Map */}
      <div
        className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0D131F] p-1 border border-slate-800 border-t-slate-700/60"
        role="tablist"
        aria-label="Schematic view mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={visualMode === 'die'}
          onClick={() => setVisualMode('die')}
          className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all ${
            visualMode === 'die'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Cpu className="h-3.5 w-3.5" />
          <span>{t.wafer.viewDie}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={visualMode === 'wafer'}
          onClick={() => setVisualMode('wafer')}
          className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all ${
            visualMode === 'wafer'
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Disc className="h-3.5 w-3.5" />
          <span>
            {t.wafer.viewWafer} · Ø{specs.waferStats.waferDiameterMm}mm
          </span>
        </button>
      </div>

      {/* Live Blueprint (6 Topologies) OR Circular Silicon Wafer Map (uses effectiveWaferDieMm2 for Chiplet MCM!) */}
      {visualMode === 'die' ? (
        <DieBlueprintSvg design={design} specs={specs} lang={lang} />
      ) : (
        <WaferMapSvg
          title={fullName}
          nodeNm={currentNode.nm ?? 3000}
          dieSizeMm2={specs.effectiveWaferDieMm2}
          waferStats={specs.waferStats}
          nodeMaturity={nodeMaturity}
          lang={lang}
          seed={
            (currentNode.nm ?? 3000) +
            design.cores * 17 +
            Math.round(design.clockMhz) +
            (topology === 'chiplet' ? 99 : 0)
          }
        />
      )}

      {/* Horizontal Scrollable Die Topology Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-400">{t.designer.topology}</span>
          <span className="font-mono-num text-cyan-300 font-semibold">
            {lang === 'ru'
              ? TOPOLOGY_INFO[topology].badgeRu
              : TOPOLOGY_INFO[topology].badgeEn}
          </span>
        </div>
        <div
          className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          data-testid="topology-selector"
        >
          {classTopologies.map((tp) => {
            const info = TOPOLOGY_INFO[tp];
            const isUnlocked = unlocked.has(info.techId);
            const active = topology === tp;
            return (
              <button
                key={tp}
                type="button"
                onClick={() => handleTopologyClick(tp)}
                data-testid={`topo-btn-${tp}`}
                className={`min-h-[40px] px-2.5 rounded-lg border text-left shrink-0 active:scale-95 transition-all ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : isUnlocked
                    ? 'border-slate-700/80 bg-[#0D131F] text-slate-300 hover:border-slate-500'
                    : 'border-slate-800/80 bg-[#090D16] text-slate-500'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold whitespace-nowrap">
                  {!isUnlocked && <Lock className="h-3 w-3 shrink-0" />}
                  <span>{lang === 'ru' ? info.nameRu : info.nameEn}</span>
                </div>
                <div className="text-[9px] font-mono-num text-emerald-300/90">
                  {lang === 'ru' ? info.badgeRu : info.badgeEn}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Physical Package Preview Strip + Substrate Colorway Swatches */}
      <div className="console-card rounded-xl p-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="recessed-well rounded-lg p-1 shrink-0">
            <ChipVisual
              name={fullName}
              nodeNm={currentNode.nm ?? 3000}
              cores={design.cores}
              hardwareClass={hwClass}
              topology={topology}
              substrateColorway={colorway}
              vramGb={design.vramGb}
              hbmStacks={design.hbmStacks}
              ownerId="player"
              size="sm"
              onInspect3D={() =>
                onInspect3D({
                  name: fullName,
                  ownerName: state.companyName,
                  ownerId: 'player',
                  hardwareClass: hwClass,
                  topology,
                  substrateColorway: colorway,
                  nodeNm: currentNode.nm ?? 3000,
                  cores: design.cores,
                  clockMhz: design.clockMhz,
                  dieSizeMm2: specs.dieSizeMm2,
                  tdpWatts: specs.tdpWatts,
                  singleCoreScore: specs.singleCoreScore,
                  multiCoreScore: specs.multiCoreScore,
                  retailPrice: design.retailPrice,
                  vramGb: design.vramGb,
                  shaderUnits: design.shaderUnits,
                  tensorCores: design.tensorCores,
                  hbmStacks: design.hbmStacks,
                })
              }
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-sm font-extrabold text-white truncate">
                {fullName}
              </span>
              <span className={`text-[11px] font-bold shrink-0 ${valueInfo.colorClass}`}>
                {lang === 'ru' ? valueInfo.ru : valueInfo.en}
              </span>
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] text-slate-400 truncate">
              {formatNodeSize(currentNode.nm ?? 3000)} ·{' '}
              {hwClass === 'gpu'
                ? `${design.shaderUnits ?? 24} SM · ${design.vramGb ?? 4}GB`
                : hwClass === 'ai'
                ? `${design.tensorCores ?? 160} TC · ${design.hbmStacks ?? 4}×HBM`
                : `${design.cores}C · ${formatClock(design.clockMhz, lang)}`}
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num">
              <span className="text-slate-400">
                {t.designer.unitCost}:{' '}
                <strong className="text-slate-200">{formatMoney(specs.unitCost)}</strong>
              </span>
              <span
                className={
                  specs.profitPerUnit > 0
                    ? 'text-emerald-400 font-semibold'
                    : 'text-red-400 font-semibold'
                }
              >
                {specs.profitPerUnit >= 0 ? '+' : ''}
                {formatMoney(specs.profitPerUnit)} / u
              </span>
            </div>
          </div>
        </div>

        {/* Substrate Colorway Swatch Bar */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
          <span className="text-[10px] font-semibold text-slate-400">
            {t.designer.substrateColorway}
          </span>
          <div className="flex items-center gap-1.5">
            {SUBSTRATE_COLORWAYS.map((cw) => {
              const active = colorway === cw.id;
              return (
                <button
                  key={cw.id}
                  type="button"
                  onClick={() =>
                    onChangeDesign({ ...design, substrateColorway: cw.id })
                  }
                  aria-label={lang === 'ru' ? cw.nameRu : cw.nameEn}
                  title={lang === 'ru' ? cw.nameRu : cw.nameEn}
                  data-testid={`colorway-${cw.id}`}
                  className={`h-6 px-2 rounded-md border text-[10px] font-medium flex items-center gap-1 transition-all ${
                    active
                      ? 'border-white bg-slate-800 text-white'
                      : 'border-slate-700/80 bg-[#080C14] text-slate-400'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cw.swatch }}
                  />
                  <span className="hidden sm:inline">
                    {lang === 'ru' ? cw.nameRu : cw.nameEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Thermal danger warning */}
      {specs.thermalStatus === 'critical' && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
          <Flame className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
          <span>{t.designer.thermalWarning}</span>
        </div>
      )}

      {/* Oversized monolithic die wafer yield penalty warning */}
      {specs.monolithYieldPenaltyPct > 0 && (
        <div
          data-testid="designer-monolith-warning"
          className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <span>
            {t.designer.monolithWarning.replace(
              '{pct}',
              String(specs.monolithYieldPenaltyPct)
            )}
          </span>
        </div>
      )}

      {/* Real-time Telemetry Grid */}
      <section aria-label={t.designer.specsTitle}>
        <div className="grid grid-cols-3 gap-2">
          <SpecCell
            label={t.designer.dieSize}
            value={`${specs.dieSizeMm2} mm²`}
            sub={
              topology === 'chiplet'
                ? `CCD ${specs.effectiveWaferDieMm2}mm²`
                : `${specs.waferStats.totalDies} / Ø${specs.waferStats.waferDiameterMm}`
            }
            tone="default"
          />
          <SpecCell
            label={t.designer.tdp}
            value={`${specs.tdpWatts} W`}
            sub={
              hwClass === 'soc'
                ? `3–18W · ${lang === 'ru' ? thermalInfo.ru : thermalInfo.en}`
                : lang === 'ru'
                ? thermalInfo.ru
                : thermalInfo.en
            }
            subClass={thermalInfo.colorClass}
            tone={
              specs.thermalStatus === 'critical'
                ? 'danger'
                : specs.thermalStatus === 'hot'
                ? 'warn'
                : 'default'
            }
          />
          <SpecCell
            label={t.designer.yield}
            value={`${specs.perfectYieldPercent}%`}
            sub={`${specs.binnablePercent}% BIN`}
            subClass="text-amber-400"
            tone={
              specs.perfectYieldPercent < 48
                ? 'danger'
                : specs.perfectYieldPercent < 68
                ? 'warn'
                : 'good'
            }
          />
          <SpecCell
            label={t.designer.singleCore}
            value={specs.singleCoreScore.toLocaleString('en-US')}
            tone="accent"
          />
          <SpecCell
            label={t.designer.multiCore}
            value={specs.multiCoreScore.toLocaleString('en-US')}
            tone="accent"
          />
          <SpecCell
            label={t.designer.unitCost}
            value={formatMoney(specs.unitCost)}
            tone="default"
          />
        </div>

        {/* Silicon Errata Risk Readout Bar */}
        <div
          data-testid="designer-errata-risk"
          className={`mt-2 rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
            specs.errataRisk >= 20
              ? 'border-red-500/45 bg-red-950/30 text-red-200'
              : specs.errataRisk >= 8
              ? 'border-amber-500/40 bg-amber-950/25 text-amber-200'
              : 'border-slate-800 bg-[#0B111D] text-slate-300'
          }`}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <Bug
              className={`h-3.5 w-3.5 shrink-0 ${
                specs.errataRisk >= 20
                  ? 'text-red-400'
                  : specs.errataRisk >= 8
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            />
            <span>{t.designer.errataRisk}</span>
          </span>
          <span className="font-mono-num font-bold">
            {specs.errataRisk}% ·{' '}
            {specs.errataRisk >= 20
              ? t.designer.errataHigh
              : specs.errataRisk >= 8
              ? t.designer.errataMed
              : t.designer.errataLow}
          </span>
        </div>
      </section>

      {/* Architecture & Silicon Controls */}
      <section className="console-card rounded-xl p-3.5 space-y-4">
        {/* Name & Series */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="cpu-series-input"
              className="block text-[11px] font-medium text-slate-400 mb-1"
            >
              {t.designer.series}
            </label>
            <input
              id="cpu-series-input"
              type="text"
              maxLength={10}
              value={design.series}
              onChange={(e) =>
                onChangeDesign({ ...design, series: e.target.value })
              }
              className="w-full h-11 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 text-sm font-mono-num text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="cpu-model-input"
              className="block text-[11px] font-medium text-slate-400 mb-1"
            >
              {t.designer.model}
            </label>
            <input
              id="cpu-model-input"
              type="text"
              maxLength={10}
              value={design.model}
              onChange={(e) =>
                onChangeDesign({ ...design, model: e.target.value })
              }
              className="w-full h-11 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 text-sm font-mono-num text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Acquired Subsidiary Brand Prefix Quick-Select */}
        {acquiredPrefixes.length > 0 && (
          <div className="space-y-1.5" data-testid="designer-acquired-prefixes">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-300">
              <Crown className="h-3 w-3" />
              <span>{t.designer.acquiredPrefixes}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {acquiredPrefixes.map((ap) => {
                const active = design.series === ap.prefix;
                return (
                  <button
                    key={ap.id}
                    type="button"
                    onClick={() =>
                      onChangeDesign({ ...design, series: ap.prefix })
                    }
                    className={`min-h-[32px] px-2.5 rounded-md border text-[11px] font-mono-num font-bold transition-all active:scale-95 ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-300 hover:border-amber-400/50'
                    }`}
                  >
                    {ap.prefix}
                    <span className="ml-1 text-[9px] text-slate-400 font-sans">
                      {ap.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Process Node selector with inline maturity percentage */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400 font-medium">{t.designer.node}</span>
            <span className="font-mono-num text-cyan-300">
              {formatNodeSize(currentNode.nm ?? 3000)} · {Math.round(nodeMaturity)}%
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unlockedNodes.map((node) => {
              const active = design.nodeId === node.id;
              const mat = Math.round(getNodeMaturity(state.nodeMaturity, node.id));
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => handleNodeChange(node.id)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-mono-num font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700/80 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {formatNodeSize(node.nm ?? 3000)}{' '}
                  <span className="text-[10px] opacity-70">{mat}%</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* CLASS-SPECIFIC CONTROLS */}
        {hwClass === 'gpu' && (
          <div className="space-y-3 rounded-lg border border-lime-500/30 bg-lime-950/15 p-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="shader-slider" className="text-lime-200 font-medium">
                  {t.designer.shaderUnits}
                </label>
                <span className="font-mono-num font-bold text-lime-300">
                  {design.shaderUnits ?? 24} SM
                </span>
              </div>
              <input
                id="shader-slider"
                type="range"
                min={8}
                max={128}
                step={4}
                value={design.shaderUnits ?? 24}
                onChange={(e) =>
                  onChangeDesign({
                    ...design,
                    shaderUnits: Number(e.target.value),
                  })
                }
                className="silicon-slider"
              />
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                {t.designer.vramConfig}
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {VRAM_OPTIONS.map((gb) => (
                  <button
                    key={gb}
                    type="button"
                    onClick={() => onChangeDesign({ ...design, vramGb: gb })}
                    className={`min-h-[34px] px-2.5 rounded-md text-xs font-mono-num font-semibold border ${
                      (design.vramGb ?? 4) === gb
                        ? 'border-lime-400 bg-lime-500/20 text-lime-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    {gb < 1 ? `${gb * 1024}MB` : `${gb}GB`}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BUS_OPTIONS.map((bits) => (
                  <button
                    key={bits}
                    type="button"
                    onClick={() =>
                      onChangeDesign({ ...design, vramBusBits: bits })
                    }
                    className={`min-h-[34px] px-2.5 rounded-md text-xs font-mono-num font-semibold border ${
                      (design.vramBusBits ?? 192) === bits
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    {bits}-bit
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {hwClass === 'soc' && (
          <div className="space-y-3 rounded-lg border border-violet-500/35 bg-violet-950/15 p-3">
            <div className="text-[11px] font-mono-num font-semibold text-violet-300">
              {t.designer.socTdpLimit}
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="soc-eff-slider" className="text-slate-300 font-medium">
                  {t.designer.socEfficiency}
                </label>
                <span className="font-mono-num font-bold text-violet-300">
                  {design.socEfficiencyRatio ?? 50}% E-Cores
                </span>
              </div>
              <input
                id="soc-eff-slider"
                type="range"
                min={25}
                max={75}
                step={5}
                value={design.socEfficiencyRatio ?? 50}
                onChange={(e) =>
                  onChangeDesign({
                    ...design,
                    socEfficiencyRatio: Number(e.target.value),
                  })
                }
                className="silicon-slider"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-medium">
                {t.designer.socGpuTier}
              </span>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() =>
                      onChangeDesign({ ...design, socGpuTier: tier })
                    }
                    className={`h-8 w-9 rounded-md text-xs font-mono-num font-bold border ${
                      (design.socGpuTier ?? 2) === tier
                        ? 'border-violet-400 bg-violet-500/25 text-violet-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    T{tier}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onChangeDesign({
                  ...design,
                  socHasModem: !(design.socHasModem ?? true),
                })
              }
              className={`w-full min-h-[38px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-between ${
                design.socHasModem ?? true
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700/80 bg-[#0B0F17] text-slate-400'
              }`}
            >
              <span>{t.designer.socModem}</span>
              <span className="font-mono-num">
                {design.socHasModem ?? true ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        )}

        {hwClass === 'ai' && (
          <div className="space-y-3 rounded-lg border border-amber-500/35 bg-amber-950/15 p-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="tensor-slider" className="text-amber-200 font-medium">
                  {t.designer.tensorArrays}
                </label>
                <span className="font-mono-num font-bold text-amber-300">
                  {design.tensorCores ?? 160} TC
                </span>
              </div>
              <input
                id="tensor-slider"
                type="range"
                min={32}
                max={512}
                step={32}
                value={design.tensorCores ?? 160}
                onChange={(e) =>
                  onChangeDesign({
                    ...design,
                    tensorCores: Number(e.target.value),
                  })
                }
                className="silicon-slider"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-medium">
                {t.designer.hbmStacks}
              </span>
              <div className="flex gap-1.5">
                {HBM_OPTIONS.map((stacks) => (
                  <button
                    key={stacks}
                    type="button"
                    onClick={() =>
                      onChangeDesign({ ...design, hbmStacks: stacks })
                    }
                    className={`h-8 px-2.5 rounded-md text-xs font-mono-num font-bold border ${
                      (design.hbmStacks ?? 4) === stacks
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    {stacks}× HBM
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Architecture & Socket dropdowns */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="cpu-arch-select"
              className="block text-[11px] font-medium text-slate-400 mb-1"
            >
              {t.designer.arch}
            </label>
            <select
              id="cpu-arch-select"
              value={design.archId}
              onChange={(e) =>
                onChangeDesign({ ...design, archId: e.target.value })
              }
              className="w-full h-11 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {unlockedArchs.map((arch) => (
                <option key={arch.id} value={arch.id}>
                  {lang === 'ru' ? arch.nameRu : arch.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="cpu-socket-select"
              className="block text-[11px] font-medium text-slate-400 mb-1"
            >
              {t.designer.socket}
            </label>
            <select
              id="cpu-socket-select"
              value={design.socketId}
              onChange={(e) =>
                onChangeDesign({ ...design, socketId: e.target.value })
              }
              className="w-full h-11 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-2.5 text-xs font-mono-num text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {unlockedSockets.map((sock) => (
                <option key={sock.id} value={sock.id}>
                  {sock.nameEn} ({sock.socketMaxTdp}W)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Core Count selector (shown for CPU & Mobile SoC) */}
        {(hwClass === 'cpu' || hwClass === 'soc') && (
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-400 font-medium">{t.designer.cores}</span>
              <span className="font-mono-num text-slate-200">{design.cores}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {unlockedCores.map((c) => {
                const val = c.coreCount ?? 1;
                const active = design.cores === val;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeDesign({ ...design, cores: val })}
                    className={`min-h-[40px] min-w-[46px] px-3 rounded-lg text-xs font-mono-num font-semibold border transition-colors ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {val}C
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Clock Speed Slider */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="clock-slider" className="text-slate-400 font-medium">
              {t.designer.clock}
            </label>
            <span
              className={`font-mono-num font-semibold ${
                design.clockMhz > specs.maxSafeClockMhz
                  ? 'text-amber-400'
                  : 'text-cyan-300'
              }`}
            >
              {formatClock(design.clockMhz, lang)}
              {design.clockMhz > specs.maxSafeClockMhz && ' (OC)'}
            </span>
          </div>
          <input
            id="clock-slider"
            type="range"
            min={minClockMhz}
            max={specs.maxAllowedClockMhz}
            step={clockStep}
            value={Math.min(
              specs.maxAllowedClockMhz,
              Math.max(minClockMhz, design.clockMhz)
            )}
            onChange={(e) => {
              playSliderTick();
              onChangeDesign({
                ...design,
                clockMhz: Number(e.target.value),
              });
            }}
            className="silicon-slider"
          />
          <div className="flex justify-between text-[10px] font-mono-num text-slate-500 -mt-1">
            <span>{formatClock(minClockMhz, lang)}</span>
            <span>Safe: {formatClock(specs.maxSafeClockMhz, lang)}</span>
            <span className="text-red-400/80">
              Max: {formatClock(specs.maxAllowedClockMhz, lang)}
            </span>
          </div>
        </div>

        {/* Cache Size Selector */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400 font-medium">{t.designer.cache}</span>
            <span className="font-mono-num text-emerald-300">
              {formatCache(design.cacheKb, lang)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unlockedCaches.map((c) => {
              const kb = c.cacheKb ?? 4;
              const active = design.cacheKb === kb;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChangeDesign({ ...design, cacheKb: kb })}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-mono-num font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700/80 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {formatCache(kb, lang)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Instruction Sets */}
        <div>
          <div className="text-xs text-slate-400 font-medium mb-1.5">
            {t.designer.isa}
          </div>
          {unlockedIsas.length === 0 ? (
            <p className="text-xs text-slate-500">{t.designer.noIsaUnlocked}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {unlockedIsas.map((isa) => {
                const active = design.isaIds.includes(isa.id);
                return (
                  <button
                    key={isa.id}
                    type="button"
                    onClick={() => toggleIsa(isa.id)}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-700/80 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lang === 'ru' ? isa.nameRu : isa.nameEn}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Pricing, Value Rating & Launch Marketing */}
      <section className="console-card rounded-xl p-3.5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">
            {t.designer.pricingTitle}
          </h3>
          <span className={`text-xs font-semibold ${valueInfo.colorClass}`}>
            {lang === 'ru' ? valueInfo.ru : valueInfo.en}
          </span>
        </div>

        {/* Retail Price Slider */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="price-slider" className="text-slate-400 font-medium">
              {t.designer.retailPrice}
            </label>
            <span className="font-mono-num text-base font-bold text-white">
              {formatMoney(design.retailPrice)}
            </span>
          </div>
          <input
            id="price-slider"
            type="range"
            min={minPrice}
            max={maxPrice}
            step={priceStep}
            value={Math.min(maxPrice, Math.max(minPrice, design.retailPrice))}
            onChange={(e) => {
              playSliderTick();
              onChangeDesign({
                ...design,
                retailPrice: Number(e.target.value),
              });
            }}
            className="silicon-slider"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400 -mt-1">
            <span>
              {t.designer.marketRec}:{' '}
              <strong className="font-mono-num text-slate-200">
                {formatMoney(specs.expectedPrice)}
              </strong>
            </span>
            <span>
              {t.designer.margin}:{' '}
              <strong
                className={`font-mono-num ${
                  specs.profitPerUnit > 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {specs.profitPerUnit >= 0 ? '+' : ''}
                {formatMoney(specs.profitPerUnit)}
              </strong>
            </span>
          </div>

          {specs.profitPerUnit <= 0 && (
            <div
              data-testid="designer-negative-margin"
              className="mt-2 flex items-start gap-2 rounded-lg border border-red-500/50 bg-red-950/40 px-2.5 py-2 text-[11px] font-medium text-red-200"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400 mt-0.5" />
              <span>{t.designer.negativeMargin}</span>
            </div>
          )}
        </div>

        {/* Launch Marketing Slider */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label
              htmlFor="marketing-slider"
              className="text-slate-400 font-medium"
            >
              {t.designer.marketingSpend}
            </label>
            <span className="font-mono-num font-semibold text-cyan-300">
              {formatMoney(design.launchMarketing)}
            </span>
          </div>
          <input
            id="marketing-slider"
            type="range"
            min={0}
            max={maxMarketing}
            step={marketingStep}
            value={Math.min(maxMarketing, design.launchMarketing)}
            onChange={(e) => {
              playSliderTick();
              onChangeDesign({
                ...design,
                launchMarketing: Number(e.target.value),
              });
            }}
            className="silicon-slider"
          />
        </div>

        {/* Cost Summary & Launch Button */}
        <div className="border-t border-slate-800 pt-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {t.designer.devCost} · {specs.devDays} {t.overview.daysLeft}
            </span>
            <span className="font-mono-num text-slate-200">
              {formatMoney(specs.devCost)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-300">{t.designer.totalUpfront}</span>
            <span
              className={`font-mono-num text-sm ${
                canAfford ? 'text-cyan-300' : 'text-red-400'
              }`}
            >
              {formatMoney(upfrontTotal)}
            </span>
          </div>

          {slotsFull && (
            <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>{t.designer.slotsFull}</span>
            </div>
          )}

          <div className="grid grid-cols-[0.92fr_1.08fr] gap-2">
            <button
              type="button"
              onClick={onRunBenchmark}
              data-testid="designer-benchmark-btn"
              className="min-h-[48px] px-2.5 rounded-xl border border-amber-400/60 bg-amber-500/15 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-500/25 active:scale-95 transition-all shadow-[0_2px_10px_rgba(245,158,11,0.16)]"
            >
              <Activity className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="truncate">{t.designer.testDuel}</span>
            </button>

            <button
              type="button"
              disabled={!canLaunch}
              onClick={onStartDevelopment}
              data-testid="designer-start-dev-btn"
              className={`min-h-[48px] px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                canLaunch
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 active:scale-95 shadow-[0_4px_14px_rgba(34,211,238,0.28)]'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {canLaunch ? (
                <>
                  <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                  <span className="truncate">{t.designer.startDev}</span>
                </>
              ) : !canAfford ? (
                <span className="truncate">{t.designer.notEnoughCash}</span>
              ) : inDev ? (
                <span className="truncate">{t.designer.inDevNotice}</span>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {MAX_ACTIVE_PLAYER_CPUS}/{MAX_ACTIVE_PLAYER_CPUS} Active
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function SpecCell({
  label,
  value,
  sub,
  subClass,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  subClass?: string;
  tone: 'default' | 'accent' | 'good' | 'warn' | 'danger';
}) {
  const valueColor = {
    default: 'text-slate-100',
    accent: 'text-cyan-300',
    good: 'text-emerald-400',
    warn: 'text-amber-400',
    danger: 'text-red-400',
  }[tone];

  return (
    <div className="recessed-well rounded-lg px-2.5 py-2">
      <div className="text-[10px] text-slate-400 truncate">{label}</div>
      <div className={`font-mono-num text-sm font-bold mt-0.5 ${valueColor}`}>
        {value}
      </div>
      {sub && (
        <div
          className={`text-[10px] font-mono-num font-medium truncate ${
            subClass ?? 'text-slate-400'
          }`}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
