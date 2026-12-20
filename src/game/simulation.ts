import {
  ARCHS_LIST,
  BANKRUPTCY_THRESHOLD,
  CACHES_LIST,
  CORES_LIST,
  HARDWARE_CLASSES,
  INITIAL_COMPETITORS,
  INITIAL_UNLOCKED_TECH_IDS,
  LOAN_OFFERS,
  MAX_ACTIVE_PLAYER_CPUS,
  NODES_LIST,
  SOCKETS_LIST,
  STARTING_YEAR,
  TECH_BY_ID,
} from './techData';
import {
  aggregateEventModifiers,
  pickHistoricalEventForYear,
  rollDynamicMicroEvent,
} from './events';
import {
  computeFoundryUtilization,
  getEffectiveWaferCostMult,
  getFoundrySpec,
  getNextFoundrySpec,
} from './foundry';
import {
  evaluateCpuForContract,
  generateContractOffers,
} from './contracts';
import {
  calculateErrataRisk,
  computeCompetitorValuation,
  computePlayerValuation,
  createErrataAlertForCpu,
  getAwardTierFromScore,
  getCompetitorLegacyPrefix,
  getCompetitorTransferableTechIds,
  getDifficultyConfig,
  getFullBuyoutCost,
  getStake25Cost,
  getTechEffectiveResearch,
  IPO_MIN_VALUATION,
} from './balance';
import { calculateWaferStats, getWaferDiameterMm } from './wafer';
import {
  formatNodeSize,
  getCalendarFromDay,
  legacyWeekToTotalDay,
} from './calendar';
import {
  evaluateNewMilestones,
  getMilestoneRdSpeedMult,
  MILESTONE_BY_ID,
} from './milestones';
import type {
  AcquisitionBanner,
  ActiveCpu,
  ActiveErrataAlert,
  ActiveIndustryEvent,
  ActiveRevision,
  AwardTier,
  BinnedSkuPreview,
  CalculatedCpuSpecs,
  CompetitorId,
  CompetitorState,
  ContractFulfillmentSummary,
  CpuDesignInput,
  DieTopology,
  DifficultyMode,
  EmergencyCreditOffer,
  ErrataResolutionChoice,
  FoundryState,
  GamePace,
  GameSpeed,
  GameState,
  HardwareClass,
  Language,
  LoanRecord,
  MarketSegment,
  MilestoneToast,
  NewsItem,
  OemContract,
  PendingCoverupLeak,
  PressReview,
  ReviewTagKey,
  RevisionPreview,
  SegmentShares,
  StockMarketState,
  SubstrateColorway,
  ThermalStatus,
  ValueRating,
} from './types';

export function getYearFromWeek(totalWeek: number): number {
  return getCalendarFromDay(Math.max(0, Math.floor(totalWeek)) * 7).year;
}

export function getMonthFromWeek(totalWeek: number): number {
  return getCalendarFromDay(Math.max(0, Math.floor(totalWeek)) * 7).month;
}

export function getCurrentYear(state: Pick<GameState, 'totalDay' | 'totalWeek'>): number {
  const day = typeof state.totalDay === 'number' ? state.totalDay : state.totalWeek * 7;
  return getCalendarFromDay(day).year;
}

export function getCurrentMonth(state: Pick<GameState, 'totalDay' | 'totalWeek'>): number {
  const day = typeof state.totalDay === 'number' ? state.totalDay : state.totalWeek * 7;
  return getCalendarFromDay(day).month;
}

/**
 * Smooth macro-economic scale from 1978 through 2050+.
 * Early years (1978–1992) grow gently so new players never hit an unfair bankruptcy wall,
 * while GPU / Mobile SoC / AI / Angstrom eras scale cleanly through 2050+.
 */
export function getEraScale(year: number): number {
  const y = Math.max(0, year - STARTING_YEAR);
  if (y <= 14) {
    return Math.pow(1.062, y);
  }
  const base1992 = Math.pow(1.062, 14);
  if (y <= 57) {
    return base1992 * Math.pow(1.088, y - 14);
  }
  const base2035 = base1992 * Math.pow(1.088, 43);
  return base2035 * Math.pow(1.068, y - 57);
}

export function getMarketBenchmarkScore(year: number): number {
  const yearsSince1978 = Math.max(0, year - STARTING_YEAR);
  const clamped = Math.min(yearsSince1978, 48);
  const post2026 = Math.max(0, yearsSince1978 - 48);
  return Math.round(16 * Math.pow(1.17, clamped) * Math.pow(1.12, post2026));
}

export function getClassBenchmarkScore(
  hardwareClass: HardwareClass,
  year: number
): number {
  const cpuBench = getMarketBenchmarkScore(year);
  switch (hardwareClass) {
    case 'gpu':
      return Math.round(cpuBench * 1.45);
    case 'soc':
      return Math.round(cpuBench * 0.72);
    case 'ai':
      return Math.round(cpuBench * 2.6);
    default:
      return cpuBench;
  }
}

export function getEraBasePrice(year: number): number {
  const yearsSince1978 = Math.max(0, year - STARTING_YEAR);
  const early = Math.min(yearsSince1978, 16) * 6.5;
  const modern = Math.max(0, yearsSince1978 - 16) * 9.5;
  return Math.round(120 + early + modern);
}

export function getClassEraBasePrice(
  hardwareClass: HardwareClass,
  year: number
): number {
  const cpuPrice = getEraBasePrice(year);
  switch (hardwareClass) {
    case 'gpu':
      return Math.round(cpuPrice * 1.62);
    case 'soc':
      return Math.max(52, Math.round(cpuPrice * 0.36));
    case 'ai':
      return Math.max(5_200, Math.round(cpuPrice * 26));
    default:
      return cpuPrice;
  }
}

export function getClassTdpTolerance(
  hardwareClass: HardwareClass,
  year: number
): number {
  switch (hardwareClass) {
    case 'soc':
      return 18; // Strict 3W-18W mobile thermal envelope
    case 'gpu':
      return Math.min(380, 125 + Math.max(0, year - 1994) * 8);
    case 'ai':
      return Math.min(620, 320 + Math.max(0, year - 2017) * 20);
    default:
      return Math.min(240, 28 + Math.max(0, year - STARTING_YEAR) * 3.8);
  }
}

export function getGlobalWeeklyMarketUnits(year: number): number {
  const yearsSince1978 = Math.max(0, year - STARTING_YEAR);
  // Generous starter demand in 1978-1992, expanding smoothly through 2035+
  const base = 3_400 * Math.pow(1.092, Math.min(yearsSince1978, 42));
  const late =
    yearsSince1978 > 42
      ? Math.pow(1.065, Math.min(yearsSince1978 - 42, 22))
      : 1;
  return Math.round(base * late);
}

export function getNodeMaturity(
  nodeMaturityMap: Record<string, number> | undefined,
  nodeId: string
): number {
  if (!nodeMaturityMap) return nodeId === 'node_3000' ? 52 : 18;
  const val = nodeMaturityMap[nodeId];
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.min(100, val));
  }
  return nodeId === 'node_3000' ? 52 : 18;
}

export function getDefaultTopologyForClass(
  hardwareClass: HardwareClass,
  unlockedTechIds: string[]
): DieTopology {
  const has = (id: string) => unlockedTechIds.includes(id);
  if (has('topo_photonic')) return 'photonic';
  if (has('topo_quantum')) return 'quantum_hybrid';
  if (hardwareClass === 'gpu' && has('topo_simd')) return 'simd_array';
  if (hardwareClass === 'ai' && has('topo_tensor_hbm')) return 'tensor_hbm';
  if (hardwareClass === 'soc' && has('topo_hybrid')) return 'hybrid';
  if (has('topo_monolithic')) return 'monolithic';
  return 'monolithic';
}

export interface MicroTechBonusSummary {
  ipcPct: number;
  mcPct: number;
  tdpPct: number;
  clockPct: number;
  gpuPct: number;
  aiPct: number;
}

export function getUnlockedMicroTechBonuses(
  unlockedTechIds: string[] = []
): MicroTechBonusSummary {
  let ipcPct = 0;
  let mcPct = 0;
  let tdpPct = 0;
  let clockPct = 0;
  let gpuPct = 0;
  let aiPct = 0;
  for (const tid of unlockedTechIds) {
    const item = TECH_BY_ID[tid];
    if (!item || item.category !== 'microtech') continue;
    if (item.passiveIpcPct) ipcPct += item.passiveIpcPct;
    if (item.passiveMcPct) mcPct += item.passiveMcPct;
    if (item.passiveTdpPct) tdpPct += item.passiveTdpPct;
    if (item.passiveClockPct) clockPct += item.passiveClockPct;
    if (item.passiveGpuPct) gpuPct += item.passiveGpuPct;
    if (item.passiveAiPct) aiPct += item.passiveAiPct;
  }
  return { ipcPct, mcPct, tdpPct, clockPct, gpuPct, aiPct };
}

/**
 * Pure deterministic calculation of physical, wafer, yield & economic specs
 * across all 4 hardware classes (CPU, GPU, Mobile SoC, AI NPU), 8 die topologies,
 * and passive Micro-Tech breakthroughs.
 */
export function calculateCpuSpecs(
  design: CpuDesignInput,
  currentYear: number,
  nodeMaturity = 52,
  waferCostMult = 1,
  difficulty?: DifficultyMode,
  unlockedTechIds: string[] = []
): CalculatedCpuSpecs {
  const hardwareClass: HardwareClass = design.hardwareClass ?? 'cpu';
  const topology: DieTopology =
    design.topology ??
    (hardwareClass === 'gpu'
      ? 'simd_array'
      : hardwareClass === 'ai'
      ? 'tensor_hbm'
      : 'monolithic');

  const node = TECH_BY_ID[design.nodeId] ?? NODES_LIST[0];
  const arch = TECH_BY_ID[design.archId] ?? ARCHS_LIST[0];
  const socket = TECH_BY_ID[design.socketId] ?? SOCKETS_LIST[0];
  const mt = getUnlockedMicroTechBonuses(unlockedTechIds);

  const density = node.densityFactor ?? 1;
  const powerFactor = node.powerFactor ?? 1;
  const maxSafeClockMhz = Math.round(
    (node.maxClockMhz ?? 10) * (1 + mt.clockPct / 100)
  );
  const maxAllowedClockMhz = Math.round(maxSafeClockMhz * 1.35);
  const ipc = (arch.ipcMultiplier ?? 1) * (1 + mt.ipcPct / 100);
  const socketMaxTdp = socket.socketMaxTdp ?? 15;
  const clampedMaturity = Math.max(0, Math.min(100, nodeMaturity));

  let isaBonusPct = 0;
  for (const isaId of design.isaIds) {
    const isa = TECH_BY_ID[isaId];
    if (isa?.isaBonus) isaBonusPct += isa.isaBonus;
  }
  const isaMult = 1 + isaBonusPct / 100;

  const archAreaFactor = 0.8 + (arch.ipcMultiplier ?? 1) * 0.52;
  const clockRatio = Math.max(0.2, design.clockMhz / maxSafeClockMhz);
  // Non-linear (quadratic) TDP surge in the top 20% of the node's safe envelope (0.80 -> 1.00+)
  // eliminating the "max all sliders" exploit and rewarding thermal engineering discipline.
  const top20QuadraticSurge =
    clockRatio > 0.8
      ? Math.pow((Math.min(clockRatio, 1.0) - 0.8) / 0.2, 2) * 0.42
      : 0;
  const overclockPenalty =
    clockRatio > 1
      ? Math.pow(clockRatio, 2.95) * 1.24 + top20QuadraticSurge
      : Math.pow(clockRatio, 1.32) + top20QuadraticSurge;

  const shaderUnits = Math.max(4, Math.min(128, design.shaderUnits ?? 16));
  const vramGb = Math.max(0.25, Math.min(48, design.vramGb ?? 2));
  const vramBusBits = design.vramBusBits ?? 128;
  const socEffRatio = Math.max(25, Math.min(75, design.socEfficiencyRatio ?? 50));
  const socGpuTier = Math.max(1, Math.min(4, design.socGpuTier ?? 2));
  const socHasModem = design.socHasModem ?? true;
  const tensorCores = Math.max(32, Math.min(512, design.tensorCores ?? 128));
  const hbmStacks = Math.max(2, Math.min(8, design.hbmStacks ?? 4));

  // ---------- 1. Die Area (mm2) ----------
  let rawDieSize = 40;
  if (hardwareClass === 'cpu') {
    const coreTransistorUnits = design.cores * 22 * archAreaFactor;
    const cacheTransistorUnits = Math.pow(Math.max(4, design.cacheKb), 0.72) * 3.8;
    const isaAreaUnits = design.isaIds.length * 9;
    const ioBaseMm2 = 14 + Math.sqrt(socket.socketPins ?? 40) * 0.9;
    rawDieSize =
      ioBaseMm2 +
      (coreTransistorUnits + cacheTransistorUnits + isaAreaUnits) /
        Math.pow(density, 0.72);
  } else if (hardwareClass === 'gpu') {
    const smArea = shaderUnits * 34 * (0.75 + ipc * 0.3);
    const cacheArea = Math.pow(Math.max(64, design.cacheKb), 0.62) * 4.2;
    const busIo = 36 + (vramBusBits / 64) * 18;
    rawDieSize = busIo + (smArea + cacheArea) / Math.pow(density, 0.58);
  } else if (hardwareClass === 'soc') {
    const pShare = 1 - socEffRatio / 100;
    const eShare = socEffRatio / 100;
    const coreArea = design.cores * (pShare * 24 + eShare * 9.5) * archAreaFactor;
    const igpuArea = socGpuTier * 48;
    const modemArea = socHasModem ? 42 : 0;
    const cacheArea = Math.pow(Math.max(4, design.cacheKb), 0.66) * 2.8;
    rawDieSize =
      24 + (coreArea + igpuArea + modemArea + cacheArea) / Math.pow(density, 0.66);
  } else {
    // AI NPU: huge tensor array + interposer links
    const tensorArea = tensorCores * 68 * (0.7 + ipc * 0.22);
    const hbmPhyArea = hbmStacks * 26;
    const sramArea = Math.pow(Math.max(512, design.cacheKb), 0.62) * 5.2;
    rawDieSize = 145 + hbmPhyArea + (tensorArea + sramArea) / Math.pow(density, 0.5);
  }

  // Topology area adjustments
  if (topology === 'mesh') rawDieSize *= 1.05;
  else if (topology === 'hybrid') rawDieSize *= 0.95;
  else if (topology === 'chiplet') rawDieSize *= 1.08; // total silicon across chiplets + I/O die
  else if (topology === 'quantum_hybrid') rawDieSize *= 1.06;
  else if (topology === 'photonic') rawDieSize *= 1.04;

  const minDie = hardwareClass === 'ai' ? 180 : hardwareClass === 'gpu' ? 68 : 18;
  const dieSizeMm2 = Math.round(Math.max(minDie, Math.min(820, rawDieSize)));

  // Chiplet (MCM) splits large monolithic silicon into 2-4 smaller CCD chiplets for huge wafer yield gains!
  let chipletCount = 1;
  if (topology === 'chiplet') {
    if (hardwareClass === 'gpu') {
      chipletCount = shaderUnits >= 64 ? 4 : shaderUnits >= 32 ? 3 : 2;
    } else if (hardwareClass === 'ai') {
      chipletCount = tensorCores >= 256 ? 4 : tensorCores >= 128 ? 3 : 2;
    } else {
      chipletCount = design.cores >= 16 ? 4 : design.cores >= 6 ? 3 : 2;
    }
  }
  const effectiveWaferDieMm2 =
    topology === 'chiplet'
      ? Math.max(24, Math.round((dieSizeMm2 * 0.72) / chipletCount))
      : dieSizeMm2;

  // ---------- 2. TDP & Thermal Envelope ----------
  let rawTdp = 10;
  if (hardwareClass === 'cpu') {
    const baseCoreWatts =
      (4.2 + design.cores * 3.6 * Math.pow(ipc, 0.45)) *
      Math.pow(powerFactor, 0.35) *
      overclockPenalty;
    const cacheWatts = Math.log2(Math.max(4, design.cacheKb)) * 0.42 * powerFactor;
    rawTdp = baseCoreWatts + cacheWatts + design.isaIds.length * 1.2;
  } else if (hardwareClass === 'gpu') {
    const smWatts =
      (16 + shaderUnits * 3.2 * Math.pow(ipc, 0.32)) *
      Math.pow(powerFactor, 0.36) *
      overclockPenalty;
    const vramWatts = vramGb * 1.6 + (vramBusBits / 64) * 4.5;
    rawTdp = smWatts + vramWatts;
  } else if (hardwareClass === 'soc') {
    // Ultra-low voltage mobile curve targeting 3W - 18W envelope
    const eReduction = 1 - (socEffRatio / 100) * 0.44;
    const coreWatts =
      (1.4 + design.cores * 1.25 * eReduction * Math.pow(ipc, 0.25)) *
      Math.pow(powerFactor, 0.28) *
      Math.pow(clockRatio, clockRatio > 1 ? 2.4 : 1.25);
    const gpuWatts = socGpuTier * 1.35;
    const modemWatts = socHasModem ? 1.5 : 0;
    rawTdp = coreWatts + gpuWatts + modemWatts;
  } else {
    // AI NPU datacenter module
    const tensorWatts =
      (85 + tensorCores * 0.95 * Math.pow(ipc, 0.28)) *
      Math.pow(powerFactor, 0.3) *
      overclockPenalty;
    const hbmWatts = hbmStacks * 14;
    rawTdp = tensorWatts + hbmWatts;
  }

  // Topology & passive Micro-Tech thermal modifiers
  if (topology === 'hybrid') rawTdp *= 0.75; // -25% TDP efficiency boost!
  else if (topology === 'mesh') rawTdp *= 1.04;
  else if (topology === 'chiplet') rawTdp *= 1.03;
  else if (topology === 'quantum_hybrid') rawTdp *= 0.9; // -10% cryo-stabilized efficiency
  else if (topology === 'photonic') rawTdp *= 0.7; // -30% optical waveguide thermal drop

  if (mt.tdpPct < 0) {
    rawTdp *= Math.max(0.55, 1 + mt.tdpPct / 100);
  } else if (mt.tdpPct > 0) {
    rawTdp *= Math.max(0.55, 1 - mt.tdpPct / 100);
  }

  const tdpWatts = Math.max(hardwareClass === 'soc' ? 3 : 2, Math.round(rawTdp));

  let thermalStatus: ThermalStatus = 'cool';
  if (hardwareClass === 'soc') {
    // Strict 3W-18W mobile thermal envelope
    if (tdpWatts > 18 || clockRatio > 1.24) thermalStatus = 'critical';
    else if (tdpWatts > 14 || clockRatio > 1.08) thermalStatus = 'hot';
    else if (tdpWatts > 9) thermalStatus = 'warm';
    else thermalStatus = 'cool';
  } else if (hardwareClass === 'gpu') {
    const gpuMax = getClassTdpTolerance('gpu', currentYear);
    const ratio = tdpWatts / gpuMax;
    if (ratio > 1.22 || clockRatio > 1.24) thermalStatus = 'critical';
    else if (ratio > 0.94 || clockRatio > 1.08) thermalStatus = 'hot';
    else if (ratio > 0.62) thermalStatus = 'warm';
  } else if (hardwareClass === 'ai') {
    const aiMax = getClassTdpTolerance('ai', currentYear);
    const ratio = tdpWatts / aiMax;
    if (ratio > 1.2 || clockRatio > 1.24) thermalStatus = 'critical';
    else if (ratio > 0.92 || clockRatio > 1.08) thermalStatus = 'hot';
    else if (ratio > 0.62) thermalStatus = 'warm';
  } else {
    const tdpRatio = tdpWatts / socketMaxTdp;
    if (tdpRatio > 1.18 || clockRatio > 1.24) thermalStatus = 'critical';
    else if (tdpRatio > 0.88 || clockRatio > 1.08) thermalStatus = 'hot';
    else if (tdpRatio > 0.56) thermalStatus = 'warm';
  }

  // ---------- 3. Wafer Yield & Node Maturity ----------
  const maturityNorm = clampedMaturity / 100;
  const rawBaseYield = (node.baseYield ?? 0.85) * (0.68 + maturityNorm * 0.36);
  const defectDensity =
    0.0021 - maturityNorm * 0.0011 + (node.nm && node.nm <= 14 ? 0.00045 : 0);
  // Uses effectiveWaferDieMm2 so Chiplet (MCM) dramatically improves wafer yield!
  const areaYieldFactor = Math.exp(-effectiveWaferDieMm2 * defectDensity);

  // Sharp Monolithic Die Size penalty above era norms -> gives Chiplets (MCM) & smart cache sizing real purpose
  const eraNormMonolithDie =
    hardwareClass === 'ai'
      ? 360
      : hardwareClass === 'gpu'
      ? 230
      : hardwareClass === 'soc'
      ? 115
      : 140;
  let monolithYieldFactor = 1.0;
  if (topology !== 'chiplet' && dieSizeMm2 > eraNormMonolithDie) {
    const excessRatio = (dieSizeMm2 - eraNormMonolithDie) / eraNormMonolithDie;
    monolithYieldFactor = Math.max(0.45, Math.exp(-excessRatio * 0.52));
  }
  const monolithYieldPenaltyPct = Math.round((1 - monolithYieldFactor) * 100);

  // Top-20% aggressive clock push trims yield slightly; full overclocking cuts yield sharply
  const topClockYieldTrim =
    clockRatio > 0.85 && clockRatio <= 1 ? 1 - (clockRatio - 0.85) * 0.38 : 1;
  const ocYieldPenalty =
    clockRatio > 1 ? 1 - (clockRatio - 1) * 0.72 - 0.05 : topClockYieldTrim;

  const perfectYieldPercent = Math.round(
    Math.max(
      14,
      Math.min(
        95,
        rawBaseYield *
          areaYieldFactor *
          monolithYieldFactor *
          ocYieldPenalty *
          100
      )
    )
  );

  const errataRisk = calculateErrataRisk(
    clockRatio,
    thermalStatus,
    clampedMaturity,
    difficulty
  );

  const nonPerfect = Math.max(0, 100 - perfectYieldPercent);
  const multiUnitBonus =
    design.cores >= 2 || hardwareClass === 'gpu' || hardwareClass === 'ai' ? 0.14 : 0;
  const binnableShareOfDefects = Math.min(
    0.72,
    0.46 + multiUnitBonus + (clockRatio > 1 ? 0.12 : 0)
  );
  const binnablePercent = Math.max(
    0,
    Math.min(nonPerfect, Math.round(nonPerfect * binnableShareOfDefects))
  );
  const scrapPercent = Math.max(0, 100 - perfectYieldPercent - binnablePercent);
  const yieldPercent = perfectYieldPercent;

  const waferCostFactor = (node.waferCost ?? 0.14) * waferCostMult;
  const waferStats = calculateWaferStats(
    effectiveWaferDieMm2,
    node.nm ?? 3000,
    perfectYieldPercent,
    binnablePercent,
    waferCostFactor
  );

  // ---------- 4. Performance Scoring ----------
  const cacheBonus = 1 + Math.log2(Math.max(4, design.cacheKb)) * 0.048;
  const thermalThrottleFactor =
    thermalStatus === 'critical' ? 0.8 : thermalStatus === 'hot' ? 0.94 : 1.0;

  let singleCoreScore = 10;
  let multiCoreScore = 10;

  const mcMtMult = 1 + mt.mcPct / 100;
  const gpuMtMult = 1 + mt.gpuPct / 100;
  const aiMtMult = 1 + mt.aiPct / 100;
  const topoScMult = topology === 'photonic' ? 1.25 : topology === 'quantum_hybrid' ? 1.12 : 1.0;

  if (hardwareClass === 'cpu') {
    const singleCoreRaw =
      Math.pow(design.clockMhz, 0.86) *
      ipc *
      cacheBonus *
      isaMult *
      thermalThrottleFactor *
      topoScMult *
      2.2;
    singleCoreScore = Math.max(5, Math.round(singleCoreRaw));

    let multiScale = design.cores === 1 ? 1 : 1 + (design.cores - 1) * 0.84;
    if (topology === 'mesh') multiScale *= 1.12; // +12% multi-core scaling
    else if (topology === 'hybrid') multiScale *= 1.06;
    else if (topology === 'chiplet') multiScale *= 1.05;
    else if (topology === 'quantum_hybrid') multiScale *= 1.35;
    else if (topology === 'photonic') multiScale *= 1.42;

    multiCoreScore = Math.max(
      singleCoreScore,
      Math.round(singleCoreScore * multiScale * mcMtMult)
    );
  } else if (hardwareClass === 'gpu') {
    const simdBonus =
      topology === 'photonic'
        ? 1.42
        : topology === 'quantum_hybrid'
        ? 1.35
        : topology === 'simd_array'
        ? 1.22
        : topology === 'chiplet'
        ? 1.12
        : 1.0;
    const bwFactor = 0.78 + (vramBusBits / 256) * 0.32 + Math.log2(vramGb + 1) * 0.08;
    const singleRaw =
      Math.pow(design.clockMhz, 0.82) *
      ipc *
      bwFactor *
      thermalThrottleFactor *
      simdBonus *
      gpuMtMult *
      2.1;
    singleCoreScore = Math.max(12, Math.round(singleRaw));
    const shaderScale = 1 + Math.pow(shaderUnits, 0.86) * 0.72;
    multiCoreScore = Math.max(
      singleCoreScore,
      Math.round(singleCoreScore * shaderScale * mcMtMult)
    );
  } else if (hardwareClass === 'soc') {
    const effPenalty = 1 - (socEffRatio / 100) * 0.14;
    const hybridBonus =
      topology === 'photonic'
        ? 1.36
        : topology === 'quantum_hybrid'
        ? 1.28
        : topology === 'hybrid'
        ? 1.1
        : topology === 'mesh'
        ? 1.06
        : 1.0;
    const gpuBoost = 1 + socGpuTier * 0.11;
    const modemBoost = socHasModem ? 1.08 : 1.0;
    const singleRaw =
      Math.pow(design.clockMhz, 0.84) *
      ipc *
      effPenalty *
      cacheBonus *
      thermalThrottleFactor *
      hybridBonus *
      1.7;
    singleCoreScore = Math.max(10, Math.round(singleRaw));
    const multiScale =
      (design.cores === 1 ? 1 : 1 + (design.cores - 1) * 0.82) *
      gpuBoost *
      modemBoost *
      mcMtMult;
    multiCoreScore = Math.max(
      singleCoreScore,
      Math.round(singleCoreScore * multiScale)
    );
  } else {
    // AI NPU
    const tensorTopoBonus =
      topology === 'photonic'
        ? 1.48
        : topology === 'quantum_hybrid'
        ? 1.42
        : topology === 'tensor_hbm'
        ? 1.28
        : topology === 'chiplet'
        ? 1.16
        : 1.0;
    const hbmBonus = 0.75 + hbmStacks * 0.14;
    const singleRaw =
      Math.pow(design.clockMhz, 0.8) *
      ipc *
      hbmBonus *
      tensorTopoBonus *
      thermalThrottleFactor *
      aiMtMult *
      2.6;
    singleCoreScore = Math.max(40, Math.round(singleRaw));
    const matrixScale = 2.4 + Math.pow(tensorCores, 0.84) * 0.58;
    multiCoreScore = Math.max(
      singleCoreScore,
      Math.round(singleCoreScore * matrixScale * mcMtMult)
    );
  }

  // ---------- 5. Unit Production Cost & Dev Cost ----------
  let packageCost = 6 + Math.sqrt(socket.socketPins ?? 40) * 0.75;
  if (topology === 'chiplet') {
    packageCost += 16 + chipletCount * 6;
  } else if (topology === 'mesh') {
    packageCost += 3;
  }

  if (hardwareClass === 'gpu') {
    packageCost += 22 + vramGb * 6.5 + (vramBusBits / 64) * 6;
  } else if (hardwareClass === 'soc') {
    packageCost = 7 + socGpuTier * 2.5 + (socHasModem ? 5 : 0);
  } else if (hardwareClass === 'ai') {
    packageCost += 180 + hbmStacks * 165;
  }

  // Silicon cost uses dieSizeMm2 total silicon area divided by improved chiplet yield
  const siliconCost =
    (dieSizeMm2 * waferCostFactor * 1.15) / (perfectYieldPercent / 100);
  const unitCost = Math.max(8, Math.round(siliconCost + packageCost));

  const eraScale = getEraScale(currentYear);
  let complexity =
    1 +
    design.cores * 0.12 +
    Math.log2(Math.max(4, design.cacheKb)) * 0.06 +
    design.isaIds.length * 0.14 +
    (node.cost > 0 ? Math.log10(node.cost / 10_000) * 0.35 : 0);

  if (hardwareClass === 'gpu') {
    complexity += 0.55 + shaderUnits * 0.025 + (vramBusBits / 128) * 0.15;
  } else if (hardwareClass === 'soc') {
    complexity += 0.45 + socGpuTier * 0.16 + (socHasModem ? 0.25 : 0);
  } else if (hardwareClass === 'ai') {
    complexity += 1.65 + tensorCores * 0.012 + hbmStacks * 0.28;
  }
  if (topology === 'chiplet') complexity += 0.45;
  else if (topology === 'hybrid') complexity += 0.25;
  else if (topology === 'quantum_hybrid') complexity += 0.9;
  else if (topology === 'photonic') complexity += 1.05;

  const devCost = Math.round((20_000 * eraScale * complexity) / 500) * 500;
  // Marathon multi-month engineering cycle: 90 to 270 days (3 to 9 in-game months)
  const devDays = Math.max(90, Math.min(270, Math.round(84 + complexity * 26)));
  const devWeeks = Math.ceil(devDays / 7);

  // ---------- 6. Market Value & Expected Price ----------
  const benchmark = getClassBenchmarkScore(hardwareClass, currentYear);
  const perfRatio = multiCoreScore / Math.max(10, benchmark);
  const classBasePrice = getClassEraBasePrice(hardwareClass, currentYear);
  const marginFloor = hardwareClass === 'ai' ? 2.1 : hardwareClass === 'soc' ? 1.4 : 1.35;

  const expectedPrice = Math.max(
    Math.round(unitCost * marginFloor),
    Math.round(classBasePrice * Math.pow(Math.max(0.25, perfRatio), 0.72))
  );

  const priceRatio = design.retailPrice / Math.max(1, expectedPrice);
  let valueRating: ValueRating = 'fair';
  if (priceRatio <= 0.78) valueRating = 'excellent';
  else if (priceRatio <= 0.96) valueRating = 'good';
  else if (priceRatio <= 1.18) valueRating = 'fair';
  else if (priceRatio <= 1.45) valueRating = 'overpriced';
  else valueRating = 'ripoff';

  const profitPerUnit = design.retailPrice - unitCost;

  return {
    dieSizeMm2,
    effectiveWaferDieMm2,
    tdpWatts,
    yieldPercent,
    perfectYieldPercent,
    binnablePercent,
    scrapPercent,
    nodeMaturity: Math.round(clampedMaturity),
    waferStats,
    singleCoreScore,
    multiCoreScore,
    unitCost,
    devCost,
    devWeeks,
    devDays,
    thermalStatus,
    valueRating,
    expectedPrice,
    profitPerUnit,
    maxSafeClockMhz,
    maxAllowedClockMhz,
    errataRisk,
    monolithYieldPenaltyPct,
  };
}

/**
 * Generates a realistic 3-critic Tech Press Review with clear diagnostic tags.
 */
export function generatePressReview(
  cpu: ActiveCpu,
  specs: CalculatedCpuSpecs,
  allActiveCpus: ActiveCpu[],
  currentYear: number
): PressReview {
  const hardwareClass: HardwareClass = cpu.hardwareClass ?? 'cpu';
  const benchmark = getClassBenchmarkScore(hardwareClass, currentYear);
  const perfRatio = cpu.multiCoreScore / Math.max(10, benchmark);
  const sameClassCpus = allActiveCpus.filter(
    (item) => item.active && (item.hardwareClass ?? 'cpu') === hardwareClass
  );
  const topMarketScore = sameClassCpus.reduce(
    (max, item) => Math.max(max, item.multiCoreScore),
    benchmark
  );

  let perfScore = 5.4 + Math.log2(Math.max(0.2, perfRatio)) * 2.1;
  if (cpu.multiCoreScore >= topMarketScore * 0.98) perfScore += 1.2;
  if (cpu.cores >= 4 || hardwareClass === 'gpu' || hardwareClass === 'ai') {
    perfScore += 0.35;
  }
  perfScore = clampScore(perfScore);

  let effScore = 7.2;
  if (specs.thermalStatus === 'cool') effScore += 1.6;
  else if (specs.thermalStatus === 'warm') effScore += 0.6;
  else if (specs.thermalStatus === 'hot') effScore -= 1.6;
  else if (specs.thermalStatus === 'critical') effScore -= 3.6;

  if (specs.perfectYieldPercent < 48) effScore -= 0.8;
  else if (specs.perfectYieldPercent >= 80) effScore += 0.5;

  const nodeTech = NODES_LIST.find((n) => n.nm === cpu.nodeNm);
  const isBreakthroughNode = nodeTech
    ? nodeTech.year >= currentYear - 1 && (nodeTech.nm ?? 3000) < 3000
    : false;
  const isOutdatedNode = nodeTech ? currentYear - nodeTech.year >= 8 : false;
  if (isBreakthroughNode) effScore += 0.9;
  if (isOutdatedNode) effScore -= 1.4;
  effScore = clampScore(effScore);

  let valScore = 6.5;
  if (specs.valueRating === 'excellent') valScore += 2.6;
  else if (specs.valueRating === 'good') valScore += 1.4;
  else if (specs.valueRating === 'overpriced') valScore -= 1.7;
  else if (specs.valueRating === 'ripoff') valScore -= 3.4;

  const expectedMarketing = Math.max(8_000, specs.devCost * 0.2);
  const mktRatio = cpu.launchMarketing / expectedMarketing;
  if (mktRatio >= 1.2) valScore += 0.7;
  else if (mktRatio < 0.25) valScore -= 0.7;
  valScore = clampScore(valScore);

  const overallScore = Number(
    (perfScore * 0.4 + effScore * 0.3 + valScore * 0.3).toFixed(1)
  );

  const tags: ReviewTagKey[] = [];
  if (cpu.multiCoreScore >= topMarketScore * 0.98) tags.push('perf_king');
  if (isBreakthroughNode) tags.push('tech_breakthrough');
  if (isOutdatedNode) tags.push('outdated_node');

  if (specs.valueRating === 'excellent' || specs.valueRating === 'good') {
    tags.push('great_value');
  } else if (specs.valueRating === 'overpriced' || specs.valueRating === 'ripoff') {
    tags.push('overpriced');
  }

  if (specs.thermalStatus === 'critical' || specs.thermalStatus === 'hot') {
    tags.push('overheating');
  } else if (specs.thermalStatus === 'cool') {
    tags.push('cool_efficient');
  }

  if (mktRatio < 0.25) tags.push('low_marketing');
  else if (mktRatio >= 1.35) tags.push('strong_hype');

  if (specs.perfectYieldPercent < 48) tags.push('low_yield_warning');
  if (cpu.cores >= 4 && tags.length < 4) tags.push('multicore_beast');
  if (tags.length === 0) tags.push('solid_allrounder');

  const summaryRu =
    overallScore >= 8.2
      ? 'Триумфальный запуск! Пресса в восторге, ожидается высокий спрос.'
      : overallScore >= 6.5
      ? 'Уверенный коммерческий продукт с хорошими шансами на рынке.'
      : overallScore >= 4.8
      ? 'Сдержанные отзывы. Стоит обратить внимание на нагрев или цену.'
      : 'Провальный старт. Покупатели предпочтут решения конкурентов.';

  const summaryEn =
    overallScore >= 8.2
      ? 'Triumphant launch! Critics rave and strong retail demand is expected.'
      : overallScore >= 6.5
      ? 'Solid commercial chip with healthy market traction ahead.'
      : overallScore >= 4.8
      ? 'Mixed reception. Watch thermals, pricing, or launch awareness.'
      : 'Rough launch. Buyers are likely to stick with rival silicon.';

  const awardTier: AwardTier = getAwardTierFromScore(overallScore);

  return {
    cpuId: cpu.id,
    cpuName: cpu.name,
    hardwareClass,
    overallScore,
    awardTier,
    critics: [
      {
        outlet: 'ByteBench',
        score: perfScore,
        focusRu: 'Производительность',
        focusEn: 'Performance',
      },
      {
        outlet: 'SiliconLab',
        score: effScore,
        focusRu: 'Нагрев и техпроцесс',
        focusEn: 'Thermals & Node',
      },
      {
        outlet: 'PriceWatch',
        score: valScore,
        focusRu: 'Цена / качество',
        focusEn: 'Market Value',
      },
    ],
    tags: tags.slice(0, 4),
    summaryRu,
    summaryEn,
  };
}

function clampScore(value: number): number {
  return Number(Math.max(1.0, Math.min(10.0, value)).toFixed(1));
}

/**
 * Calculates preview specs for salvaging amber (partially defective) dies from a parent chip.
 */
export function calculateBinnedPreview(
  parentCpu: ActiveCpu,
  currentYear: number
): BinnedSkuPreview {
  const hardwareClass: HardwareClass = parentCpu.hardwareClass ?? 'cpu';
  const trimCores = (cores: number): number => {
    if (cores >= 32) return 24;
    if (cores >= 16) return 12;
    if (cores >= 8) return 6;
    if (cores >= 4) return 2;
    if (cores >= 2) return 1;
    return 1;
  };

  const binnedCores = trimCores(parentCpu.cores);
  const coreWasTrimmed = binnedCores < parentCpu.cores;
  const clockFactor = coreWasTrimmed ? 0.85 : 0.78;
  const binnedClockMhz = Math.max(2, Math.round(parentCpu.clockMhz * clockFactor));

  const tdpFactor = coreWasTrimmed ? 0.74 : 0.76;
  const binnedTdp = Math.max(2, Math.round(parentCpu.tdpWatts * tdpFactor));

  const scRatio = Math.pow(clockFactor, 0.86);
  const singleCoreScore = Math.max(4, Math.round(parentCpu.singleCoreScore * scRatio));
  const multiScale =
    hardwareClass === 'gpu' || hardwareClass === 'ai'
      ? Math.max(1, (parentCpu.multiCoreScore / Math.max(1, parentCpu.singleCoreScore)) * 0.78)
      : binnedCores === 1
      ? 1
      : 1 + (binnedCores - 1) * 0.84;
  const multiCoreScore = Math.max(
    singleCoreScore,
    Math.round(singleCoreScore * multiScale)
  );

  // Near-zero wafer cost: only packaging, binning test & substrate
  const unitCost = Math.max(5, Math.round(parentCpu.unitCost * 0.28));

  const benchmark = getClassBenchmarkScore(hardwareClass, currentYear);
  const perfRatio = multiCoreScore / Math.max(10, benchmark);
  const eraPrice = getClassEraBasePrice(hardwareClass, currentYear);
  const expectedPrice = Math.max(
    unitCost + 12,
    Math.min(
      Math.round(parentCpu.retailPrice * 0.72),
      Math.round(eraPrice * Math.pow(Math.max(0.2, perfRatio), 0.72) * 0.82)
    )
  );

  const perfectPct = Math.max(10, parentCpu.perfectYieldPercent ?? parentCpu.yieldPercent);
  const binnablePct = Math.max(0, parentCpu.binnablePercent ?? 0);
  // Strictly reflects parent's real weekly amber die output (never invents phantom supply)
  const estimatedWeeklySupply = Math.floor(
    Math.max(0, parentCpu.weeklyUnits) * (binnablePct / perfectPct)
  );

  return {
    parentCpuId: parentCpu.id,
    suggestedName: `${parentCpu.name} Lite`,
    cores: binnedCores,
    clockMhz: binnedClockMhz,
    tdpWatts: binnedTdp,
    singleCoreScore,
    multiCoreScore,
    unitCost,
    expectedPrice,
    estimatedWeeklySupply,
  };
}

/**
 * Instantly creates and launches a binned salvage SKU nested under a parent chip.
 */
export function createBinnedSku(
  state: GameState,
  parentCpuId: string,
  skuName: string,
  retailPrice: number
): GameState {
  const parent = state.cpus.find(
    (c) => c.id === parentCpuId && c.ownerId === 'player' && c.active && !c.isBinned
  );
  if (!parent) return state;
  if ((parent.binnablePercent ?? 0) <= 5) return state;

  const alreadyHasChild = state.cpus.some(
    (c) => c.parentCpuId === parent.id && c.active
  );
  if (alreadyHasChild) return state;

  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);
  const preview = calculateBinnedPreview(parent, year);
  const cleanName = skuName.trim() || preview.suggestedName;
  const safePrice = Math.max(5, Math.round(retailPrice));

  const valueScoreBoost = safePrice <= preview.expectedPrice ? 0.6 : -0.5;
  const reviewScore = clampScore(parent.reviewScore - 0.3 + valueScoreBoost);

  const binnedCpu: ActiveCpu = {
    id: `cpu_bin_${state.totalWeek}_${state.nextCpuCounter}`,
    ownerId: 'player',
    ownerName: state.companyName,
    name: cleanName,
    hardwareClass: parent.hardwareClass ?? 'cpu',
    topology: parent.topology ?? 'monolithic',
    substrateColorway: parent.substrateColorway ?? 'emerald',
    nodeId: parent.nodeId,
    nodeNm: parent.nodeNm,
    archNameRu: parent.archNameRu,
    archNameEn: parent.archNameEn,
    cores: preview.cores,
    clockMhz: preview.clockMhz,
    cacheKb: parent.cacheKb,
    socketName: parent.socketName,
    shaderUnits: parent.shaderUnits ? Math.max(4, Math.round(parent.shaderUnits * 0.75)) : undefined,
    vramGb: parent.vramGb,
    vramBusBits: parent.vramBusBits,
    socEfficiencyRatio: parent.socEfficiencyRatio,
    socGpuTier: parent.socGpuTier,
    socHasModem: parent.socHasModem,
    tensorCores: parent.tensorCores ? Math.max(32, Math.round(parent.tensorCores * 0.75)) : undefined,
    hbmStacks: parent.hbmStacks,
    dieSizeMm2: parent.dieSizeMm2,
    tdpWatts: preview.tdpWatts,
    yieldPercent: 100,
    perfectYieldPercent: 100,
    binnablePercent: 0,
    scrapPercent: 0,
    waferDiameterMm: parent.waferDiameterMm ?? getWaferDiameterMm(parent.nodeNm),
    singleCoreScore: preview.singleCoreScore,
    multiCoreScore: preview.multiCoreScore,
    unitCost: preview.unitCost,
    retailPrice: safePrice,
    launchMarketing: 0,
    weeklyMarketing: 0,
    releaseWeek: state.totalWeek,
    releaseYear: year,
    reviewScore,
    weeklyUnits: 0,
    totalUnits: 0,
    weeklyRevenue: 0,
    weeklyProfit: 0,
    totalProfit: 0,
    active: true,
    isBinned: true,
    parentCpuId: parent.id,
    weeklySupplyCap: preview.estimatedWeeklySupply,
    dominantSegment: 'budget',
    awardTier: getAwardTierFromScore(reviewScore),
    errataRisk: 0,
    errataChecked: true,
  };

  const newsItem: NewsItem = {
    id: `bin_${binnedCpu.id}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `${state.companyName} запустила биннинг-версию ${cleanName} ($${safePrice}) на базе ${parent.name}.`,
    textEn: `${state.companyName} launched binned SKU ${cleanName} ($${safePrice}) salvaged from ${parent.name}.`,
    tone: 'positive',
  };

  return {
    ...state,
    cpus: [...state.cpus, binnedCpu],
    nextCpuCounter: state.nextCpuCounter + 1,
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

/**
 * Live retail price adjustment for any active player chip.
 */
export function adjustCpuPrice(
  state: GameState,
  cpuId: string,
  newPrice: number
): GameState {
  const safePrice = Math.max(5, Math.round(newPrice));
  return {
    ...state,
    cpus: state.cpus.map((cpu) =>
      cpu.id === cpuId && cpu.ownerId === 'player' && cpu.active
        ? { ...cpu, retailPrice: safePrice }
        : cpu
    ),
  };
}

/**
 * Live weekly per-chip marketing spend adjustment for any active player chip.
 */
export function adjustCpuMarketing(
  state: GameState,
  cpuId: string,
  weeklyMarketing: number
): GameState {
  const safeMarketing = Math.max(0, Math.round(weeklyMarketing));
  return {
    ...state,
    cpus: state.cpus.map((cpu) =>
      cpu.id === cpuId && cpu.ownerId === 'player' && cpu.active
        ? { ...cpu, weeklyMarketing: safeMarketing }
        : cpu
    ),
  };
}

export function dismissEventBanner(state: GameState): GameState {
  if (!state.latestEventBanner) return state;
  return {
    ...state,
    latestEventBanner: null,
  };
}

export function dismissMilestoneToast(state: GameState): GameState {
  if (!state.latestMilestoneToast) return state;
  return {
    ...state,
    latestMilestoneToast: null,
  };
}

export const REVISION_MIN_AGE_DAYS = 120; // >= 4 in-game months

export function getRevisionAgeRemainingDays(
  cpu: ActiveCpu,
  state: Pick<GameState, 'totalDay' | 'totalWeek'>
): number {
  const curDay = typeof state.totalDay === 'number' ? state.totalDay : state.totalWeek * 7;
  const relDay = typeof cpu.releaseDay === 'number' ? cpu.releaseDay : cpu.releaseWeek * 7;
  return Math.max(0, REVISION_MIN_AGE_DAYS - Math.max(0, curDay - relDay));
}

export function isCpuRevisionEligible(cpu: ActiveCpu, state: GameState): boolean {
  if (cpu.ownerId !== 'player' || !cpu.active) return false;
  if (cpu.isBinned || cpu.hasBeenRevised || cpu.isRevision) return false;
  if (state.activeRevision) return false;
  return getRevisionAgeRemainingDays(cpu, state) === 0;
}

export function detectRevisionBadge(newName: string): string {
  const lower = newName.trim().toLowerCase();
  if (lower.includes('super')) return 'SUPER';
  if (/\bti\b/.test(lower) || lower.endsWith(' ti')) return 'TI';
  return 'REV 2';
}

export function calculateRevisionPreview(
  cpu: ActiveCpu,
  currentYear: number,
  nodeMaturity: number
): RevisionPreview {
  const maturityNorm = Math.max(0, Math.min(100, nodeMaturity)) / 100;
  // +10% to +15% performance boost scaling with node maturity
  const perfBoostPct = Math.round(10 + maturityNorm * 5);
  const tdpReductionPct = 10;

  const newSingleCore = Math.max(
    cpu.singleCoreScore + 1,
    Math.round(cpu.singleCoreScore * (1 + perfBoostPct / 100))
  );
  const newMultiCore = Math.max(
    cpu.multiCoreScore + 1,
    Math.round(cpu.multiCoreScore * (1 + perfBoostPct / 100))
  );
  const newTdpWatts = Math.max(
    cpu.hardwareClass === 'soc' ? 3 : 2,
    Math.round(cpu.tdpWatts * (1 - tdpReductionPct / 100))
  );

  // ~20% of an era-scaled flagship dev cost
  const eraScale = getEraScale(currentYear);
  const classComplexity =
    cpu.hardwareClass === 'ai'
      ? 3.2
      : cpu.hardwareClass === 'gpu'
      ? 2.1
      : cpu.hardwareClass === 'soc'
      ? 1.7
      : 1.35 + cpu.cores * 0.08;
  const estFullDevCost = 20_000 * eraScale * classComplexity;
  const revisionCost = Math.max(
    3_500,
    Math.round((estFullDevCost * 0.2) / 500) * 500
  );

  // 45 to 60 days depending on node maturity
  const durationDays = Math.round(45 + (1 - maturityNorm) * 15);
  const baseName = cpu.name.trim();

  return {
    targetCpuId: cpu.id,
    suggestedNames: [`${baseName} Super`, `${baseName} Ti`, `${baseName} v2`],
    perfBoostPct,
    tdpReductionPct,
    newSingleCore,
    newMultiCore,
    newTdpWatts,
    revisionCost,
    durationDays,
    suggestedPrice: Math.max(cpu.unitCost + 10, Math.round(cpu.retailPrice * 1.04)),
  };
}

export function startChipRevision(
  state: GameState,
  targetCpuId: string,
  newName: string,
  newRetailPrice: number
): GameState {
  if (state.activeRevision) return state;
  const target = state.cpus.find((c) => c.id === targetCpuId);
  if (!target || !isCpuRevisionEligible(target, state)) return state;

  const year = getCurrentYear(state);
  const nId =
    target.nodeId ??
    NODES_LIST.find((n) => n.nm === target.nodeNm)?.id ??
    'node_3000';
  const maturity = getNodeMaturity(state.nodeMaturity, nId);
  const preview = calculateRevisionPreview(target, year, maturity);
  if (state.cash < preview.revisionCost) return state;

  const cleanName = newName.trim() || preview.suggestedNames[0];
  const safePrice = Math.max(5, Math.round(newRetailPrice));

  const revision: ActiveRevision = {
    targetCpuId: target.id,
    originalName: target.name,
    newName: cleanName,
    newRetailPrice: safePrice,
    perfBoostPct: preview.perfBoostPct,
    tdpReductionPct: preview.tdpReductionPct,
    newSingleCore: preview.newSingleCore,
    newMultiCore: preview.newMultiCore,
    newTdpWatts: preview.newTdpWatts,
    cost: preview.revisionCost,
    daysDone: 0,
    daysTotal: preview.durationDays,
  };

  return {
    ...state,
    cash: Math.round(state.cash - preview.revisionCost),
    activeRevision: revision,
    lastWeekFinance: {
      ...state.lastWeekFinance,
      rdSpend: state.lastWeekFinance.rdSpend + preview.revisionCost,
    },
  };
}

function chooseCompetitorClass(
  comp: CompetitorState,
  year: number,
  counter: number
): HardwareClass {
  if (comp.id === 'amcore') {
    return year >= 1998 && counter % 2 === 1 ? 'gpu' : 'cpu';
  }
  if (comp.id === 'motologic') {
    return year >= 2006 ? 'soc' : 'cpu';
  }
  if (comp.id === '3dforge') return 'gpu';
  if (comp.id === 'nvidium') {
    return year >= 2017 && counter % 2 === 0 ? 'ai' : 'gpu';
  }
  if (comp.id === 'qualtech') return 'soc';
  if (comp.id === 'fruitsilicon') {
    return year >= 2020 && counter % 2 === 1 ? 'cpu' : 'soc';
  }
  return 'cpu';
}

function getCompetitorColorway(compId: CompetitorId): SubstrateColorway {
  switch (compId) {
    case 'intellix':
      return 'cobalt';
    case 'amcore':
      return 'crimson';
    case 'cyrixon':
      return 'emerald';
    case 'motologic':
      return 'cobalt';
    case '3dforge':
      return 'crimson';
    case 'nvidium':
      return 'obsidian';
    case 'qualtech':
      return 'cobalt';
    case 'fruitsilicon':
      return 'obsidian';
  }
}

function buildCompetitorCpu(
  comp: CompetitorState,
  totalWeek: number,
  counter: number,
  forcedClass?: HardwareClass
): ActiveCpu {
  const year = getYearFromWeek(totalWeek);
  const hwClass = forcedClass ?? chooseCompetitorClass(comp, year, counter);
  const node = NODES_LIST[Math.min(comp.nodeIndex, NODES_LIST.length - 1)];
  const arch = ARCHS_LIST[Math.min(comp.archIndex, ARCHS_LIST.length - 1)];
  const coreItem = CORES_LIST[Math.min(comp.coresIndex, CORES_LIST.length - 1)];
  const cacheItem = CACHES_LIST[Math.min(comp.cacheIndex, CACHES_LIST.length - 1)];
  const socketIndex = Math.min(
    SOCKETS_LIST.length - 1,
    Math.floor(comp.nodeIndex / 2)
  );
  const socket = SOCKETS_LIST[socketIndex];

  let clockFactor = 0.92;
  let priceFactor = 1.0;
  let topology: DieTopology = 'monolithic';
  let dominantSegment: MarketSegment = 'mainstream';

  if (comp.id === 'intellix') {
    clockFactor = 1.04;
    priceFactor = 1.24;
    topology = year >= 2008 ? 'mesh' : 'monolithic';
    dominantSegment = 'enthusiast';
  } else if (comp.id === 'amcore') {
    clockFactor = 0.91;
    priceFactor = 0.87;
    topology =
      hwClass === 'gpu'
        ? 'simd_array'
        : year >= 2015
        ? 'chiplet'
        : 'mesh';
    dominantSegment = 'mainstream';
  } else if (comp.id === 'cyrixon') {
    clockFactor = 0.74;
    priceFactor = 0.68;
    topology = 'monolithic';
    dominantSegment = 'budget';
  } else if (comp.id === 'motologic') {
    clockFactor = 0.88;
    priceFactor = 0.96;
    topology = hwClass === 'soc' && year >= 2010 ? 'hybrid' : 'mesh';
    dominantSegment = 'mainstream';
  } else if (comp.id === '3dforge') {
    clockFactor = 0.95;
    priceFactor = 0.94;
    topology = 'simd_array';
    dominantSegment = 'mainstream';
  } else if (comp.id === 'nvidium') {
    clockFactor = 1.02;
    priceFactor = hwClass === 'ai' ? 1.28 : 1.18;
    topology = hwClass === 'ai' ? 'tensor_hbm' : 'simd_array';
    dominantSegment = 'enthusiast';
  } else if (comp.id === 'qualtech') {
    clockFactor = 0.84;
    priceFactor = 0.86;
    topology = year >= 2010 ? 'hybrid' : 'monolithic';
    dominantSegment = 'mainstream';
  } else if (comp.id === 'fruitsilicon') {
    clockFactor = 0.96;
    priceFactor = 1.32;
    topology = 'hybrid';
    dominantSegment = 'enthusiast';
  }

  if (year >= 2043 && (comp.id === 'nvidium' || comp.id === 'fruitsilicon' || comp.id === 'intellix')) {
    topology = 'photonic';
  } else if (year >= 2038 && (comp.id === 'nvidium' || comp.id === 'amcore' || comp.id === 'intellix')) {
    topology = 'quantum_hybrid';
  }

  const cores =
    comp.id === 'amcore' && comp.coresIndex < CORES_LIST.length - 1 && year >= 1995
      ? (CORES_LIST[comp.coresIndex + 1].coreCount ?? 1)
      : comp.id === 'cyrixon' && (coreItem.coreCount ?? 1) > 4
      ? Math.max(2, Math.round((coreItem.coreCount ?? 2) / 2))
      : hwClass === 'soc'
      ? Math.min(8, Math.max(2, coreItem.coreCount ?? 4))
      : (coreItem.coreCount ?? 1);

  const maxClock = node.maxClockMhz ?? 10;
  // Post-2025 architectural & frequency refinement so AI stays competitive through 2035+
  const post2025Years = Math.max(0, year - 2025);
  const post2025ClockMult = 1 + Math.min(0.45, post2025Years * 0.042);
  const clockMhz = Math.max(4, Math.round(maxClock * clockFactor * post2025ClockMult));

  const yearsSinceGpu = Math.max(0, year - 1994);
  const shaderUnits =
    hwClass === 'gpu'
      ? Math.min(128, Math.max(8, Math.round(8 + yearsSinceGpu * 3.1)))
      : undefined;
  const vramGb =
    hwClass === 'gpu'
      ? year >= 2028
        ? 32
        : year >= 2022
        ? 24
        : year >= 2018
        ? 16
        : year >= 2014
        ? 8
        : year >= 2006
        ? 2
        : 0.5
      : undefined;
  const vramBusBits =
    hwClass === 'gpu'
      ? year >= 2026
        ? 384
        : year >= 2012
        ? 256
        : 128
      : undefined;

  const yearsSinceAi = Math.max(0, year - 2017);
  const tensorCores =
    hwClass === 'ai'
      ? Math.min(512, Math.max(96, Math.round(96 + yearsSinceAi * 30)))
      : undefined;
  const hbmStacks =
    hwClass === 'ai' ? (year >= 2027 ? 8 : year >= 2022 ? 6 : 4) : undefined;

  const tempDesign: CpuDesignInput = {
    hardwareClass: hwClass,
    topology,
    substrateColorway: getCompetitorColorway(comp.id),
    series: comp.name.slice(0, 3).toUpperCase(),
    model: `${(comp.nodeIndex + 1) * 100 + (counter % 90)}`,
    nodeId: node.id,
    archId: arch.id,
    cores,
    clockMhz,
    cacheKb:
      comp.id === 'cyrixon'
        ? Math.max(4, Math.round((cacheItem.cacheKb ?? 4) / 2))
        : (cacheItem.cacheKb ?? 4),
    socketId: socket.id,
    isaIds: [],
    retailPrice: 120,
    launchMarketing: 25_000,
    shaderUnits,
    vramGb,
    vramBusBits,
    socEfficiencyRatio: hwClass === 'soc' ? 55 : undefined,
    socGpuTier: hwClass === 'soc' ? (comp.id === 'fruitsilicon' ? 4 : 3) : undefined,
    socHasModem: hwClass === 'soc' ? true : undefined,
    tensorCores,
    hbmStacks,
  };

  const rivalMaturity = 74;
  const preSpecs = calculateCpuSpecs(tempDesign, year, rivalMaturity);
  const retailPrice = Math.max(
    Math.round(
      preSpecs.unitCost * (comp.id === 'cyrixon' ? 1.28 : hwClass === 'ai' ? 2.4 : 1.45)
    ),
    Math.round(preSpecs.expectedPrice * priceFactor)
  );
  tempDesign.retailPrice = retailPrice;
  const specs = calculateCpuSpecs(tempDesign, year, rivalMaturity);

  const prefixMap: Record<CompetitorId, string> = {
    intellix: 'Intellix Core',
    amcore: hwClass === 'gpu' ? 'AMCore Radeox' : 'AMCore Zenon',
    cyrixon: 'Cyrixon Eco',
    motologic: hwClass === 'soc' ? 'MotoLogic Pulse' : 'MotoLogic Power',
    '3dforge': '3DForge Voodex',
    nvidium: hwClass === 'ai' ? 'Nvidium Tensor H' : 'Nvidium GeForcex',
    qualtech: 'QualTech SnapCore',
    fruitsilicon: hwClass === 'cpu' ? 'FruitSilicon M' : 'FruitSilicon A',
  };
  const genNum =
    (comp.nodeIndex + 1) * 100 +
    ((year - STARTING_YEAR) * 3 + (counter % 9)) * 10;
  const name = `${prefixMap[comp.id]} ${genNum}`;

  const hypeReviewBonus =
    comp.id === 'fruitsilicon'
      ? 1.1
      : comp.id === 'nvidium'
      ? 1.0
      : comp.id === 'intellix'
      ? 0.8
      : comp.id === 'amcore'
      ? 0.7
      : 0.5;

  return {
    id: `cpu_${comp.id}_${hwClass}_${totalWeek}_${counter}`,
    ownerId: comp.id,
    ownerName: comp.name,
    name,
    hardwareClass: hwClass,
    topology,
    substrateColorway: getCompetitorColorway(comp.id),
    nodeId: node.id,
    nodeNm: node.nm ?? 3000,
    archNameRu: arch.nameRu,
    archNameEn: arch.nameEn,
    cores,
    clockMhz,
    cacheKb: tempDesign.cacheKb,
    socketName:
      hwClass === 'gpu'
        ? 'BGA-GPU'
        : hwClass === 'soc'
        ? 'PoP-SoC'
        : hwClass === 'ai'
        ? 'SXM-AI'
        : socket.nameEn,
    shaderUnits,
    vramGb,
    vramBusBits,
    socEfficiencyRatio: tempDesign.socEfficiencyRatio,
    socGpuTier: tempDesign.socGpuTier,
    socHasModem: tempDesign.socHasModem,
    tensorCores,
    hbmStacks,
    dieSizeMm2: specs.dieSizeMm2,
    tdpWatts: specs.tdpWatts,
    yieldPercent: specs.perfectYieldPercent,
    perfectYieldPercent: specs.perfectYieldPercent,
    binnablePercent: specs.binnablePercent,
    scrapPercent: specs.scrapPercent,
    waferDiameterMm: specs.waferStats.waferDiameterMm,
    singleCoreScore: Math.round(
      specs.singleCoreScore * (1 + Math.min(0.65, post2025Years * 0.06))
    ),
    multiCoreScore: Math.round(
      specs.multiCoreScore * (1 + Math.min(0.75, post2025Years * 0.07))
    ),
    unitCost: specs.unitCost,
    retailPrice,
    launchMarketing: Math.round(
      specs.devCost *
        (comp.id === 'fruitsilicon' || comp.id === 'nvidium'
          ? 0.78
          : comp.id === 'intellix'
          ? 0.7
          : comp.id === 'amcore'
          ? 0.45
          : 0.25)
    ),
    weeklyMarketing: 0,
    releaseWeek: totalWeek,
    releaseDay: totalWeek * 7,
    releaseYear: year,
    reviewScore: Number(Math.min(9.4, 6.5 + hypeReviewBonus).toFixed(1)),
    weeklyUnits: 0,
    totalUnits: 0,
    weeklyRevenue: 0,
    weeklyProfit: 0,
    totalProfit: 0,
    active: true,
    priceCutCount: 0,
    lastPriceCutWeek: totalWeek,
    dominantSegment,
  };
}

export function createInitialState(
  companyName = 'Vektor Silicon',
  language: Language = 'ru',
  difficulty: DifficultyMode = 'balanced',
  gamePace: GamePace = 'marathon'
): GameState {
  const diffCfg = getDifficultyConfig(difficulty);
  const competitors: CompetitorState[] = INITIAL_COMPETITORS.map((c) => ({
    ...c,
    focusClasses: [...c.focusClasses],
    valuation: 1_200_000,
    valuationHistory: [1_200_000],
    playerOwnershipPct: 0,
    acquired: false,
  }));

  // 4 founding corporations are active in 1978: Intellix, AMCore, Cyrixon, MotoLogic
  const active1978 = competitors.filter((c) => c.entryYear <= STARTING_YEAR);
  const initialCpus: ActiveCpu[] = active1978.map((comp, idx) =>
    buildCompetitorCpu(comp, 0, idx + 1, 'cpu')
  );

  const initialGlobalUnits = getGlobalWeeklyMarketUnits(STARTING_YEAR);
  if (initialCpus[0]) initialCpus[0].weeklyUnits = Math.round(initialGlobalUnits * 0.36);
  if (initialCpus[1]) initialCpus[1].weeklyUnits = Math.round(initialGlobalUnits * 0.26);
  if (initialCpus[2]) initialCpus[2].weeklyUnits = Math.round(initialGlobalUnits * 0.18);
  if (initialCpus[3]) initialCpus[3].weeklyUnits = Math.round(initialGlobalUnits * 0.2);

  for (const cpu of initialCpus) {
    cpu.weeklyRevenue = cpu.weeklyUnits * cpu.retailPrice;
  }
  for (const comp of competitors) {
    const val = computeCompetitorValuation(comp, initialCpus, STARTING_YEAR);
    comp.valuation = val;
    comp.valuationHistory = [val];
  }

  const welcomeNews: NewsItem = {
    id: 'news_init',
    week: 0,
    year: STARTING_YEAR,
    month: 0,
    textRu: `Основана компания ${companyName}. Рынок кремния 1978 года открыт — впереди эры CPU, GPU, SoC, AI и 5Å!`,
    textEn: `${companyName} founded. The 1978 silicon market awaits — from 3000nm CPUs to GPUs, SoCs, AI & 5Å!`,
    tone: 'positive',
  };

  const startCash = diffCfg.startingCash;
  const initValuation = Math.max(350_000, Math.round(startCash * 2.2));

  return {
    phase: 'title',
    language,
    companyName,
    difficulty,
    gamePace,
    smartAutoPause: true,
    cash: startCash,
    totalWeek: 0,
    totalDay: 0,
    speed: 1,
    brandHype: 26,
    weeklyMarketingBudget: 1_500,
    unlockedTechIds: [...INITIAL_UNLOCKED_TECH_IDS],
    nodeMaturity: {
      node_3000: 52,
    },
    activeResearch: null,
    developingCpu: null,
    cpus: initialCpus,
    competitors,
    loans: [],
    lastWeekFinance: {
      revenue: 0,
      cogs: 0,
      overhead: 0,
      marketing: 0,
      interest: 0,
      rdSpend: 0,
      fabLeaseIncome: 0,
      fabUpkeep: 0,
      royaltyIncome: 0,
      dividends: 0,
      netProfit: 0,
    },
    totalRevenueAllTime: 0,
    totalProfitAllTime: 0,
    history: [
      {
        week: 0,
        year: STARTING_YEAR,
        cash: startCash,
        playerShare: 0,
        intellixShare: 36,
        amcoreShare: 26,
        cyrixonShare: 18,
        otherRivalsShare: 20,
        netProfit: 0,
      },
    ],
    news: [welcomeNews],
    pendingReview: null,
    playerMarketShare: 0,
    playerSegmentShares: {
      budget: 0,
      mainstream: 0,
      enthusiast: 0,
    },
    nextCpuCounter: 10,
    activeEvents: [],
    triggeredHistoricalEventIds: [],
    latestEventBanner: null,
    lastDynamicEventWeek: 0,
    foundry: {
      tier: 0,
      leaseSpareCapacity: true,
      utilizationPct: 0,
      lastWeekLeaseIncome: 0,
      lastWeekUpkeep: 0,
      totalWaferSavings: 0,
    },
    availableContracts: generateContractOffers(
      STARTING_YEAR,
      0,
      [...INITIAL_UNLOCKED_TECH_IDS]
    ),
    activeContract: null,
    completedContracts: [],
    unreadContractOffers: true,
    lastContractRefreshWeek: 0,
    negativeCashWeeks: 0,
    emergencyCreditOffer: null,
    emergencyRescuesUsed: 0,
    pendingErrata: null,
    pendingCoverupLeaks: [],
    stockMarket: {
      ipoCompleted: false,
      equitySoldPct: 0,
      playerValuation: initValuation,
      valuationHistory: [initValuation],
      lastDividendPaid: 0,
    },
    latestAcquisitionBanner: null,
    activeRevision: null,
    completedMilestoneIds: [],
    latestMilestoneToast: null,
  };
}

/**
 * Backward-compatible save loader & hydrator.
 * Safely merges older v1/v2 saves (3 rivals, CPU-only) into the 8-rival, 4-class, event-driven schema.
 */
export function migrateGameState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<GameState>;
  if (
    typeof parsed.cash !== 'number' ||
    !Array.isArray(parsed.unlockedTechIds) ||
    !Array.isArray(parsed.cpus)
  ) {
    return null;
  }

  const base = createInitialState(
    typeof parsed.companyName === 'string' && parsed.companyName.trim()
      ? parsed.companyName
      : 'Vektor Silicon',
    parsed.language === 'en' ? 'en' : 'ru'
  );

  // Backfill newly required baseline tech unlocks
  const unlockedSet = new Set(parsed.unlockedTechIds);
  unlockedSet.add('class_cpu');
  unlockedSet.add('topo_monolithic');
  unlockedSet.add('topo_mesh');
  if (unlockedSet.has('class_gpu')) unlockedSet.add('topo_simd');
  if (unlockedSet.has('class_ai')) unlockedSet.add('topo_tensor_hbm');
  const unlockedTechIds = Array.from(unlockedSet);

  const mergedMaturity: Record<string, number> = {
    node_3000: 52,
    ...(parsed.nodeMaturity && typeof parsed.nodeMaturity === 'object'
      ? parsed.nodeMaturity
      : {}),
  };
  for (const techId of unlockedTechIds) {
    if (techId.startsWith('node_') && typeof mergedMaturity[techId] !== 'number') {
      mergedMaturity[techId] = techId === 'node_3000' ? 52 : 25;
    }
  }

  // Merge existing competitor progress into the full 8-corporation roster
  const savedCompById = new Map<string, Partial<CompetitorState>>();
  if (Array.isArray(parsed.competitors)) {
    for (const c of parsed.competitors) {
      if (c && typeof c.id === 'string') {
        savedCompById.set(c.id, c);
      }
    }
  }
  const mergedCompetitors: CompetitorState[] = INITIAL_COMPETITORS.map((tmpl) => {
    const saved = savedCompById.get(tmpl.id);
    if (!saved) {
      return {
        ...tmpl,
        focusClasses: [...tmpl.focusClasses],
        valuation: 1_200_000,
        valuationHistory: [1_200_000],
        playerOwnershipPct: 0,
        acquired: false,
      };
    }
    const val = typeof saved.valuation === 'number' && saved.valuation > 0 ? saved.valuation : 1_200_000;
    return {
      ...tmpl,
      ...saved,
      color: tmpl.color,
      entryYear: tmpl.entryYear,
      focusClasses: [...tmpl.focusClasses],
      personality: tmpl.personality,
      specialtyRu: tmpl.specialtyRu,
      specialtyEn: tmpl.specialtyEn,
      valuation: val,
      valuationHistory:
        Array.isArray(saved.valuationHistory) && saved.valuationHistory.length > 0
          ? saved.valuationHistory
          : [val],
      playerOwnershipPct:
        typeof saved.playerOwnershipPct === 'number' ? saved.playerOwnershipPct : 0,
      acquired: Boolean(saved.acquired),
    };
  });

  // Hydrate chips with missing class/topology/colorway/wafer defaults
  const hydratedCpus: ActiveCpu[] = parsed.cpus.map((cpu) => {
    const matchingNode = NODES_LIST.find((n) => n.nm === cpu.nodeNm);
    const perfect =
      typeof cpu.perfectYieldPercent === 'number'
        ? cpu.perfectYieldPercent
        : Math.max(20, Math.min(92, cpu.yieldPercent ?? 70));
    const nonPerf = Math.max(0, 100 - perfect);
    const binnable =
      typeof cpu.binnablePercent === 'number'
        ? cpu.binnablePercent
        : cpu.isBinned
        ? 0
        : Math.round(nonPerf * 0.55);
    const scrap =
      typeof cpu.scrapPercent === 'number'
        ? cpu.scrapPercent
        : Math.max(0, 100 - perfect - binnable);

    return {
      ...cpu,
      hardwareClass: cpu.hardwareClass ?? 'cpu',
      topology: cpu.topology ?? 'monolithic',
      substrateColorway: cpu.substrateColorway ?? 'emerald',
      nodeId: cpu.nodeId ?? matchingNode?.id ?? 'node_3000',
      perfectYieldPercent: perfect,
      binnablePercent: binnable,
      scrapPercent: scrap,
      waferDiameterMm:
        cpu.waferDiameterMm ?? getWaferDiameterMm(cpu.nodeNm ?? 3000),
      weeklyMarketing: cpu.weeklyMarketing ?? 0,
      priceCutCount: cpu.priceCutCount ?? 0,
      lastPriceCutWeek: cpu.lastPriceCutWeek ?? cpu.releaseWeek ?? 0,
      isBinned: Boolean(cpu.isBinned),
      releaseDay:
        typeof cpu.releaseDay === 'number'
          ? cpu.releaseDay
          : legacyWeekToTotalDay(cpu.releaseWeek ?? 0),
      isRevision: Boolean(cpu.isRevision),
      hasBeenRevised: Boolean(cpu.hasBeenRevised),
      revisionBadge: cpu.revisionBadge,
      awardTier: cpu.awardTier ?? getAwardTierFromScore(cpu.reviewScore ?? 6.5),
      errataRisk: typeof cpu.errataRisk === 'number' ? cpu.errataRisk : 0,
      errataChecked:
        typeof cpu.errataChecked === 'boolean' ? cpu.errataChecked : true,
      recallPauseWeeks:
        typeof cpu.recallPauseWeeks === 'number' ? cpu.recallPauseWeeks : 0,
    };
  });

  const mergedSegmentShares: SegmentShares = {
    budget: parsed.playerSegmentShares?.budget ?? 0,
    mainstream: parsed.playerSegmentShares?.mainstream ?? 0,
    enthusiast: parsed.playerSegmentShares?.enthusiast ?? 0,
  };

  const safeTotalWeek = typeof parsed.totalWeek === 'number' ? parsed.totalWeek : 0;
  const safeTotalDay =
    typeof parsed.totalDay === 'number' && Number.isFinite(parsed.totalDay)
      ? Math.max(0, Math.floor(parsed.totalDay))
      : legacyWeekToTotalDay(safeTotalWeek);
  const currentYear = getCalendarFromDay(safeTotalDay).year;

  const rawSpeed = Number(parsed.speed ?? 1);
  const safeSpeed: GameSpeed =
    rawSpeed === 0 ? 0 : rawSpeed === 2 ? 2 : rawSpeed >= 3 ? 3 : 1;

  const hydratedActiveResearch = parsed.activeResearch
    ? {
        ...parsed.activeResearch,
        daysDone:
          typeof parsed.activeResearch.daysDone === 'number'
            ? parsed.activeResearch.daysDone
            : (parsed.activeResearch.weeksDone ?? 0) * 7,
        daysTotal:
          typeof parsed.activeResearch.daysTotal === 'number'
            ? parsed.activeResearch.daysTotal
            : Math.max(7, (parsed.activeResearch.weeksTotal ?? 1) * 7),
      }
    : null;

  const hydratedDevelopingCpu = parsed.developingCpu
    ? {
        ...parsed.developingCpu,
        specs: {
          ...parsed.developingCpu.specs,
          devDays:
            typeof parsed.developingCpu.specs?.devDays === 'number'
              ? parsed.developingCpu.specs.devDays
              : Math.max(7, (parsed.developingCpu.weeksTotal ?? 12) * 7),
        },
        daysDone:
          typeof parsed.developingCpu.daysDone === 'number'
            ? parsed.developingCpu.daysDone
            : (parsed.developingCpu.weeksDone ?? 0) * 7,
        daysTotal:
          typeof parsed.developingCpu.daysTotal === 'number'
            ? parsed.developingCpu.daysTotal
            : Math.max(7, (parsed.developingCpu.weeksTotal ?? 12) * 7),
      }
    : null;
  const hydratedFoundry: FoundryState = {
    tier:
      parsed.foundry &&
      typeof parsed.foundry.tier === 'number' &&
      parsed.foundry.tier >= 0 &&
      parsed.foundry.tier <= 4
        ? parsed.foundry.tier
        : 0,
    leaseSpareCapacity:
      typeof parsed.foundry?.leaseSpareCapacity === 'boolean'
        ? parsed.foundry.leaseSpareCapacity
        : true,
    utilizationPct:
      typeof parsed.foundry?.utilizationPct === 'number'
        ? parsed.foundry.utilizationPct
        : 0,
    lastWeekLeaseIncome:
      typeof parsed.foundry?.lastWeekLeaseIncome === 'number'
        ? parsed.foundry.lastWeekLeaseIncome
        : 0,
    lastWeekUpkeep:
      typeof parsed.foundry?.lastWeekUpkeep === 'number'
        ? parsed.foundry.lastWeekUpkeep
        : 0,
    totalWaferSavings:
      typeof parsed.foundry?.totalWaferSavings === 'number'
        ? parsed.foundry.totalWaferSavings
        : 0,
  };

  const hydratedAvailableContracts: OemContract[] =
    Array.isArray(parsed.availableContracts) && parsed.availableContracts.length > 0
      ? parsed.availableContracts
      : generateContractOffers(
          currentYear,
          typeof parsed.totalWeek === 'number' ? parsed.totalWeek : 0,
          unlockedTechIds
        );

  return {
    ...base,
    ...parsed,
    unlockedTechIds,
    nodeMaturity: mergedMaturity,
    cpus: hydratedCpus,
    competitors: mergedCompetitors,
    playerSegmentShares: mergedSegmentShares,
    loans: Array.isArray(parsed.loans) ? parsed.loans : [],
    lastWeekFinance: {
      ...base.lastWeekFinance,
      ...(parsed.lastWeekFinance ?? {}),
      fabLeaseIncome: parsed.lastWeekFinance?.fabLeaseIncome ?? 0,
      fabUpkeep: parsed.lastWeekFinance?.fabUpkeep ?? 0,
      royaltyIncome: parsed.lastWeekFinance?.royaltyIncome ?? 0,
    },
    history:
      Array.isArray(parsed.history) && parsed.history.length > 0
        ? parsed.history
        : base.history,
    news: Array.isArray(parsed.news) ? parsed.news : base.news,
    activeEvents: Array.isArray(parsed.activeEvents) ? parsed.activeEvents : [],
    triggeredHistoricalEventIds: Array.isArray(parsed.triggeredHistoricalEventIds)
      ? parsed.triggeredHistoricalEventIds
      : [],
    latestEventBanner: parsed.latestEventBanner ?? null,
    lastDynamicEventWeek:
      typeof parsed.lastDynamicEventWeek === 'number'
        ? parsed.lastDynamicEventWeek
        : 0,
    foundry: hydratedFoundry,
    availableContracts: hydratedAvailableContracts,
    activeContract: parsed.activeContract ?? null,
    completedContracts: Array.isArray(parsed.completedContracts)
      ? parsed.completedContracts
      : [],
    unreadContractOffers:
      typeof parsed.unreadContractOffers === 'boolean'
        ? parsed.unreadContractOffers
        : !parsed.availableContracts,
    lastContractRefreshWeek:
      typeof parsed.lastContractRefreshWeek === 'number'
        ? parsed.lastContractRefreshWeek
        : typeof parsed.totalWeek === 'number'
        ? parsed.totalWeek
        : 0,
    negativeCashWeeks:
      typeof parsed.negativeCashWeeks === 'number' ? parsed.negativeCashWeeks : 0,
    emergencyCreditOffer: parsed.emergencyCreditOffer ?? null,
    emergencyRescuesUsed:
      typeof parsed.emergencyRescuesUsed === 'number'
        ? parsed.emergencyRescuesUsed
        : 0,
    difficulty:
      parsed.difficulty === 'casual' ||
      parsed.difficulty === 'balanced' ||
      parsed.difficulty === 'tycoon'
        ? parsed.difficulty
        : 'balanced',
    pendingErrata: parsed.pendingErrata ?? null,
    pendingCoverupLeaks: Array.isArray(parsed.pendingCoverupLeaks)
      ? parsed.pendingCoverupLeaks
      : [],
    stockMarket:
      parsed.stockMarket && typeof parsed.stockMarket === 'object'
        ? {
            ipoCompleted: Boolean(parsed.stockMarket.ipoCompleted),
            ipoWeek: parsed.stockMarket.ipoWeek,
            equitySoldPct:
              typeof parsed.stockMarket.equitySoldPct === 'number'
                ? parsed.stockMarket.equitySoldPct
                : parsed.stockMarket.ipoCompleted
                ? 25
                : 0,
            playerValuation:
              typeof parsed.stockMarket.playerValuation === 'number'
                ? parsed.stockMarket.playerValuation
                : base.stockMarket!.playerValuation,
            valuationHistory:
              Array.isArray(parsed.stockMarket.valuationHistory) &&
              parsed.stockMarket.valuationHistory.length > 0
                ? parsed.stockMarket.valuationHistory
                : [base.stockMarket!.playerValuation],
            lastDividendPaid:
              typeof parsed.stockMarket.lastDividendPaid === 'number'
                ? parsed.stockMarket.lastDividendPaid
                : 0,
          }
        : base.stockMarket,
    latestAcquisitionBanner: parsed.latestAcquisitionBanner ?? null,
    totalWeek: safeTotalWeek,
    totalDay: safeTotalDay,
    speed: safeSpeed,
    gamePace: parsed.gamePace === 'quick' ? 'quick' : 'marathon',
    smartAutoPause:
      typeof parsed.smartAutoPause === 'boolean' ? parsed.smartAutoPause : true,
    activeResearch: hydratedActiveResearch,
    developingCpu: hydratedDevelopingCpu,
    activeRevision: parsed.activeRevision ?? null,
    completedMilestoneIds: Array.isArray(parsed.completedMilestoneIds)
      ? parsed.completedMilestoneIds
      : [],
    latestMilestoneToast: null,
  };
}

export function setDifficulty(
  state: GameState,
  difficulty: DifficultyMode
): GameState {
  return {
    ...state,
    difficulty,
  };
}

export function setGamePace(state: GameState, gamePace: GamePace): GameState {
  return {
    ...state,
    gamePace,
  };
}

export function setSmartAutoPause(
  state: GameState,
  smartAutoPause: boolean
): GameState {
  return {
    ...state,
    smartAutoPause,
  };
}

export function startResearch(state: GameState, techId: string): GameState {
  if (state.activeResearch) return state;
  if (state.unlockedTechIds.includes(techId)) return state;
  const item = TECH_BY_ID[techId];
  if (!item) return state;
  if (item.prereq && !state.unlockedTechIds.includes(item.prereq)) return state;

  const year = getCurrentYear(state);
  const researchInfo = getTechEffectiveResearch(item, year, state.difficulty);
  if (state.cash < researchInfo.effectiveCost) return state;

  return {
    ...state,
    cash: state.cash - researchInfo.effectiveCost,
    activeResearch: {
      techId: item.id,
      weeksDone: 0,
      weeksTotal: Math.max(1, researchInfo.effectiveWeeks),
      daysDone: 0,
      daysTotal: Math.max(7, researchInfo.effectiveDays),
    },
    lastWeekFinance: {
      ...state.lastWeekFinance,
      rdSpend: state.lastWeekFinance.rdSpend + researchInfo.effectiveCost,
    },
  };
}

export function startCpuDevelopment(
  state: GameState,
  design: CpuDesignInput
): GameState {
  if (state.developingCpu) return state;
  // Binned SKUs do NOT consume the 6 main product slots
  const activeMainPlayerCpus = state.cpus.filter(
    (c) => c.ownerId === 'player' && c.active && !c.isBinned
  );
  if (activeMainPlayerCpus.length >= MAX_ACTIVE_PLAYER_CPUS) return state;

  const year = getCurrentYear(state);
  const maturity = getNodeMaturity(state.nodeMaturity, design.nodeId);
  const mods = aggregateEventModifiers(state.activeEvents);
  const effectiveWaferMult = getEffectiveWaferCostMult(
    state.foundry,
    mods.waferCostMult
  );
  const specs = calculateCpuSpecs(
    design,
    year,
    maturity,
    effectiveWaferMult,
    state.difficulty,
    state.unlockedTechIds
  );
  const upfrontTotal = specs.devCost + design.launchMarketing;
  if (state.cash < upfrontTotal) return state;

  return {
    ...state,
    cash: state.cash - upfrontTotal,
    developingCpu: {
      design: {
        ...design,
        hardwareClass: design.hardwareClass ?? 'cpu',
        topology: design.topology ?? 'monolithic',
        substrateColorway: design.substrateColorway ?? 'emerald',
        isaIds: [...design.isaIds],
      },
      specs,
      weeksDone: 0,
      weeksTotal: specs.devWeeks,
      daysDone: 0,
      daysTotal: specs.devDays,
    },
  };
}

/**
 * Discontinues a player chip. If it is a parent chip, also discontinues any linked binned SKU.
 */
export function discontinueCpu(state: GameState, cpuId: string): GameState {
  return {
    ...state,
    cpus: state.cpus.map((cpu) =>
      cpu.ownerId === 'player' &&
      (cpu.id === cpuId || cpu.parentCpuId === cpuId)
        ? {
            ...cpu,
            active: false,
            weeklyUnits: 0,
            weeklyRevenue: 0,
            weeklyProfit: 0,
            weeklyMarketing: 0,
          }
        : cpu
    ),
  };
}

export function takeLoan(state: GameState, offerId: string): GameState {
  const offer = LOAN_OFFERS.find((l) => l.id === offerId);
  if (!offer) return state;
  if (state.loans.length >= 4) return state;

  const loan: LoanRecord = {
    id: `loan_${state.totalWeek}_${Math.random().toString(36).slice(2, 7)}`,
    labelRu: offer.labelRu,
    labelEn: offer.labelEn,
    principal: offer.amount,
    remaining: offer.amount,
    weeklyRate: offer.weeklyRate,
    takenWeek: state.totalWeek,
  };

  return {
    ...state,
    cash: state.cash + offer.amount,
    loans: [...state.loans, loan],
  };
}

export function repayLoan(state: GameState, loanId: string): GameState {
  const loan = state.loans.find((l) => l.id === loanId);
  if (!loan || state.cash < loan.remaining) return state;

  return {
    ...state,
    cash: state.cash - loan.remaining,
    loans: state.loans.filter((l) => l.id !== loanId),
  };
}

export function upgradeFoundry(state: GameState): GameState {
  const nextSpec = getNextFoundrySpec(state.foundry?.tier);
  if (!nextSpec) return state;
  if (state.cash < nextSpec.upgradeCost) return state;

  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);

  const newsItem: NewsItem = {
    id: `fab_tier_${nextSpec.tier}_${state.totalWeek}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `${state.companyName} запустила «${nextSpec.nameRu}» (-${nextSpec.waferCostDiscountPct}% к цене пластин, защита от дефицита)!`,
    textEn: `${state.companyName} commissioned "${nextSpec.nameEn}" (-${nextSpec.waferCostDiscountPct}% wafer cost, shortage immunity)!`,
    tone: 'positive',
  };

  return {
    ...state,
    cash: state.cash - nextSpec.upgradeCost,
    brandHype: Math.min(100, state.brandHype + 3),
    foundry: {
      ...(state.foundry ?? {
        tier: 0,
        leaseSpareCapacity: true,
        utilizationPct: 0,
        lastWeekLeaseIncome: 0,
        lastWeekUpkeep: 0,
        totalWaferSavings: 0,
      }),
      tier: nextSpec.tier,
    },
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

export function toggleLeaseSpareCapacity(state: GameState): GameState {
  return {
    ...state,
    foundry: {
      ...state.foundry,
      leaseSpareCapacity: !state.foundry.leaseSpareCapacity,
    },
  };
}

export function acceptContract(state: GameState, contractId: string): GameState {
  if (state.activeContract) return state;
  const offer = state.availableContracts.find((c) => c.id === contractId);
  if (!offer) return state;

  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);
  const accepted: OemContract = {
    ...offer,
    status: 'active',
    acceptedWeek: state.totalWeek,
  };

  const newsItem: NewsItem = {
    id: `oem_accept_${offer.id}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `Подписан OEM-контракт с ${offer.clientName}: «${offer.titleRu}» (${offer.deadlineWeeks} нед.).`,
    textEn: `Signed OEM contract with ${offer.clientName}: "${offer.titleEn}" (${offer.deadlineWeeks} wk deadline).`,
    tone: 'info',
  };

  return {
    ...state,
    activeContract: accepted,
    availableContracts: state.availableContracts.filter((c) => c.id !== contractId),
    unreadContractOffers: false,
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

export function abandonContract(state: GameState): GameState {
  if (!state.activeContract) return state;
  const abandoned = state.activeContract;
  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);

  const newsItem: NewsItem = {
    id: `oem_drop_${abandoned.id}_${state.totalWeek}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `OEM-контракт с ${abandoned.clientName} расторгнут (-3 репутации).`,
    textEn: `OEM contract with ${abandoned.clientName} cancelled (-3 brand hype).`,
    tone: 'warning',
  };

  return {
    ...state,
    activeContract: null,
    brandHype: Math.max(10, state.brandHype - 3),
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

export function markContractsRead(state: GameState): GameState {
  if (!state.unreadContractOffers) return state;
  return {
    ...state,
    unreadContractOffers: false,
  };
}

/**
 * Accepts the emergency restructuring credit line, pulling the company out of debt
 * with a structured weekly interest loan so the player avoids an abrupt soft-lock.
 */
export function acceptEmergencyCredit(state: GameState): GameState {
  const offer = state.emergencyCreditOffer;
  if (!offer) return state;

  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);
  const loan: LoanRecord = {
    id: `rescue_${state.totalWeek}_${(state.emergencyRescuesUsed ?? 0) + 1}`,
    labelRu: offer.labelRu,
    labelEn: offer.labelEn,
    principal: offer.amount,
    remaining: offer.amount,
    weeklyRate: offer.weeklyRate,
    takenWeek: state.totalWeek,
  };

  const newsItem: NewsItem = {
    id: `rescue_news_${state.totalWeek}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `${state.companyName} получила антикризисный кредит на $${offer.amount.toLocaleString('en-US')}.`,
    textEn: `${state.companyName} secured a $${offer.amount.toLocaleString('en-US')} emergency credit line.`,
    tone: 'warning',
  };

  return {
    ...state,
    cash: Math.round(state.cash + offer.amount),
    speed: 1,
    loans: [...state.loans, loan],
    negativeCashWeeks: 0,
    emergencyCreditOffer: null,
    emergencyRescuesUsed: (state.emergencyRescuesUsed ?? 0) + 1,
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

/**
 * Declines the emergency restructuring offer and triggers orderly bankruptcy.
 */
export function declineEmergencyCredit(state: GameState): GameState {
  if (!state.emergencyCreditOffer) return state;
  return {
    ...state,
    phase: 'gameover',
    speed: 0,
    emergencyCreditOffer: null,
  };
}

/**
 * Resolves an active Silicon Errata hardware bug crisis with one of 3 tactical choices:
 * - patch: Free & instant microcode fix; permanently cuts performance by 12% and slightly dips review/hype.
 * - recall: Immediate cash penalty proportional to units sold, 2-week sales pause, +8% Brand Hype boost.
 * - coverup: $0 upfront; 55% chance a tech journalist exposes the scandal 4-10 weeks later.
 */
export function resolveErrata(
  state: GameState,
  choice: ErrataResolutionChoice,
  deterministicRoll?: number
): GameState {
  const alert = state.pendingErrata;
  if (!alert) return state;

  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);

  if (choice === 'patch') {
    const cpus = state.cpus.map((c) => {
      if (c.id !== alert.cpuId) return c;
      return {
        ...c,
        singleCoreScore: Math.max(4, Math.round(c.singleCoreScore * 0.88)),
        multiCoreScore: Math.max(4, Math.round(c.multiCoreScore * 0.88)),
        reviewScore: clampScore(c.reviewScore - 0.6),
        errataResolved: 'patched' as const,
      };
    });
    const newsItem: NewsItem = {
      id: `err_patch_${alert.id}`,
      week: state.totalWeek,
      year,
      month,
      textRu: `${state.companyName} выпустила патч микрокода для ${alert.cpuName} (-12% произв., баг устранён).`,
      textEn: `${state.companyName} issued a microcode patch for ${alert.cpuName} (-12% perf, bug fixed).`,
      tone: 'warning',
    };
    return {
      ...state,
      speed: 1,
      brandHype: Math.max(10, Number((state.brandHype - 2).toFixed(1))),
      cpus,
      pendingErrata: null,
      news: [newsItem, ...state.news].slice(0, 28),
    };
  }

  if (choice === 'recall') {
    const cpus = state.cpus.map((c) => {
      if (c.id !== alert.cpuId) return c;
      return {
        ...c,
        recallPauseWeeks: 2,
        errataResolved: 'recalled' as const,
      };
    });
    const newsItem: NewsItem = {
      id: `err_recall_${alert.id}`,
      week: state.totalWeek,
      year,
      month,
      textRu: `${state.companyName} провела честный отзыв ${alert.cpuName} (-$${alert.recallCost.toLocaleString('en-US')}, пауза 2 нед., +8% репутации).`,
      textEn: `${state.companyName} executed a transparent recall of ${alert.cpuName} (-$${alert.recallCost.toLocaleString('en-US')}, 2wk pause, +8% hype).`,
      tone: 'positive',
    };
    return {
      ...state,
      cash: Math.round(state.cash - alert.recallCost),
      speed: 1,
      brandHype: Math.min(100, Number((state.brandHype + 8).toFixed(1))),
      cpus,
      pendingErrata: null,
      news: [newsItem, ...state.news].slice(0, 28),
    };
  }

  // Cover Up: $0 immediate, 55% chance of tech press scandal leak 4-10 weeks later
  const roll =
    typeof deterministicRoll === 'number'
      ? deterministicRoll
      : Math.random();
  const willLeak = roll < 0.55;
  const leakDelay = 4 + (Math.abs(state.totalWeek + alert.cpuName.length) % 7); // 4..10 weeks
  const pendingLeak: PendingCoverupLeak = {
    cpuId: alert.cpuId,
    cpuName: alert.cpuName,
    bugTitleRu: alert.titleRu,
    bugTitleEn: alert.titleEn,
    leakWeek: state.totalWeek + leakDelay,
    willLeak,
  };

  const cpus = state.cpus.map((c) =>
    c.id === alert.cpuId ? { ...c, errataResolved: 'covered' as const } : c
  );

  const newsItem: NewsItem = {
    id: `err_cover_${alert.id}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `Руководство ${state.companyName} засекретило отчёт об ошибке в ${alert.cpuName}.`,
    textEn: `${state.companyName} leadership quietly shelved the ${alert.cpuName} errata report.`,
    tone: 'info',
  };

  return {
    ...state,
    speed: 1,
    cpus,
    pendingErrata: null,
    pendingCoverupLeaks: [...(state.pendingCoverupLeaks ?? []), pendingLeak],
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

/**
 * Launches a one-time Public IPO once Player Valuation >= $5M.
 * Sells 25% equity for a major capital injection in exchange for modest ongoing dividend expectations.
 */
export function launchIpo(state: GameState): GameState {
  const sm = state.stockMarket ?? {
    ipoCompleted: false,
    equitySoldPct: 0,
    playerValuation: computePlayerValuation(state),
    valuationHistory: [computePlayerValuation(state)],
    lastDividendPaid: 0,
  };
  if (sm.ipoCompleted) return state;

  const valuation = computePlayerValuation(state);
  if (valuation < IPO_MIN_VALUATION) return state;

  const ipoProceeds = Math.round((valuation * 0.25) / 5_000) * 5_000;
  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);

  const newsItem: NewsItem = {
    id: `ipo_${state.totalWeek}`,
    week: state.totalWeek,
    year,
    month,
    textRu: `${state.companyName} вышла на IPO! Привлечено +$${ipoProceeds.toLocaleString('en-US')} за 25% акций (оценка $${valuation.toLocaleString('en-US')}).`,
    textEn: `${state.companyName} went public via IPO! Raised +$${ipoProceeds.toLocaleString('en-US')} for 25% equity (Valuation $${valuation.toLocaleString('en-US')}).`,
    tone: 'positive',
  };

  const nextSm: StockMarketState = {
    ...sm,
    ipoCompleted: true,
    ipoWeek: state.totalWeek,
    equitySoldPct: 25,
    playerValuation: valuation + Math.round(ipoProceeds * 0.4),
  };

  return {
    ...state,
    cash: Math.round(state.cash + ipoProceeds),
    brandHype: Math.min(100, Number((state.brandHype + 10).toFixed(1))),
    stockMarket: nextSm,
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

/**
 * Buys a 25% equity stake in an active AI competitor, or executes a full buyout to acquire them.
 * Reaching 100% ownership acquires the corporation, retires them as a hostile rival, unlocks their
 * unresearched nodes/classes/topologies, and grants a permanent Brand Hype & specialty class bonus!
 */
export function buyCompetitorStake(
  state: GameState,
  competitorId: CompetitorId,
  fullBuyout = false
): GameState {
  const comp = state.competitors.find((c) => c.id === competitorId);
  if (!comp || comp.acquired) return state;

  const year = getYearFromWeek(state.totalWeek);
  const month = getMonthFromWeek(state.totalWeek);
  if (year < comp.entryYear && comp.marketShare <= 0) return state;

  const valuation =
    comp.valuation && comp.valuation > 0
      ? comp.valuation
      : computeCompetitorValuation(comp, state.cpus, year);
  const curOwn = comp.playerOwnershipPct ?? 0;

  const cost = fullBuyout
    ? getFullBuyoutCost(valuation, curOwn)
    : getStake25Cost(valuation);

  if (state.cash < cost) return state;

  const nextOwn = fullBuyout ? 100 : Math.min(100, curOwn + 25);
  const isAcquiredNow = nextOwn >= 100;

  let unlockedTechIds = [...state.unlockedTechIds];
  const nodeMaturity = { ...state.nodeMaturity };
  const unlockedNamesRu: string[] = [];
  const unlockedNamesEn: string[] = [];

  if (isAcquiredNow) {
    const gainedTechIds = getCompetitorTransferableTechIds(comp, unlockedTechIds);
    for (const tid of gainedTechIds) {
      unlockedTechIds.push(tid);
      const tItem = TECH_BY_ID[tid];
      if (tItem) {
        unlockedNamesRu.push(tItem.nameRu);
        unlockedNamesEn.push(tItem.nameEn);
        if (tItem.category === 'node' && typeof nodeMaturity[tid] !== 'number') {
          nodeMaturity[tid] = 45; // Acquired fab IP comes semi-matured!
        }
      }
    }
  }

  const competitors = state.competitors.map((c) =>
    c.id === competitorId
      ? {
          ...c,
          playerOwnershipPct: nextOwn,
          acquired: isAcquiredNow,
          acquiredWeek: isAcquiredNow ? state.totalWeek : c.acquiredWeek,
          marketShare: isAcquiredNow ? 0 : c.marketShare,
        }
      : c
  );

  // Retire acquired rival's active chips so they stop competing against the player
  const cpus = isAcquiredNow
    ? state.cpus.map((cpu) =>
        cpu.ownerId === competitorId && cpu.active
          ? {
              ...cpu,
              active: false,
              weeklyUnits: 0,
              weeklyRevenue: 0,
              weeklyProfit: 0,
            }
          : cpu
      )
    : state.cpus;

  let latestAcquisitionBanner: AcquisitionBanner | null =
    state.latestAcquisitionBanner ?? null;

  const newsItem: NewsItem = isAcquiredNow
    ? {
        id: `ma_acq_${comp.id}_${state.totalWeek}`,
        week: state.totalWeek,
        year,
        month,
        textRu: `СДЕЛКА ВЕКА! ${state.companyName} поглотила корпорацию ${comp.name} (патенты, R&D и бренд теперь ваши)!`,
        textEn: `LANDMARK M&A! ${state.companyName} acquired ${comp.name} (patents, R&D & brand absorbed)!`,
        tone: 'positive',
      }
    : {
        id: `ma_stake_${comp.id}_${nextOwn}_${state.totalWeek}`,
        week: state.totalWeek,
        year,
        month,
        textRu: `${state.companyName} выкупила долю в ${comp.name} (владение: ${nextOwn}%).`,
        textEn: `${state.companyName} acquired a 25% stake in ${comp.name} (now ${nextOwn}% owned).`,
        tone: 'info',
      };

  if (isAcquiredNow) {
    latestAcquisitionBanner = {
      competitorId: comp.id,
      competitorName: comp.name,
      competitorColor: comp.color,
      unlockedTechNamesRu: unlockedNamesRu,
      unlockedTechNamesEn: unlockedNamesEn,
      bonusClasses: [...comp.focusClasses],
      brandPrefix: getCompetitorLegacyPrefix(comp.id),
    };
  }

  return {
    ...state,
    cash: Math.round(state.cash - cost),
    brandHype: isAcquiredNow
      ? Math.min(100, Number((state.brandHype + 12).toFixed(1)))
      : state.brandHype,
    unlockedTechIds,
    nodeMaturity,
    competitors,
    cpus,
    latestAcquisitionBanner,
    news: [newsItem, ...state.news].slice(0, 28),
  };
}

export function dismissAcquisitionBanner(state: GameState): GameState {
  if (!state.latestAcquisitionBanner) return state;
  return {
    ...state,
    latestAcquisitionBanner: null,
  };
}

/**
 * Computes demand appeal of a chip within its hardware class & buyer segment.
 * Includes a realistic Product Lifecycle Curve (launch hype -> peak plateau -> smooth decay)
 * plus an Obsolescence Penalty when newer nodes or rivals surpass perf/$.
 */
function computeSegmentAppeal(
  cpu: ActiveCpu,
  segment: MarketSegment,
  benchmark: number,
  effectiveEraBasePrice: number,
  eraTdpTolerance: number,
  ownerHype: number,
  currentWeek: number,
  year: number,
  bestClassPerfPerDollar: number,
  newestClassNodeNm: number
): number {
  const hwClass: HardwareClass = cpu.hardwareClass ?? 'cpu';
  const perfRatio = cpu.multiCoreScore / Math.max(10, benchmark);
  const scRatio = cpu.singleCoreScore / Math.max(8, benchmark * 0.72);
  const priceRatio = cpu.retailPrice / Math.max(15, effectiveEraBasePrice);
  const ageWeeks = Math.max(0, currentWeek - cpu.releaseWeek);

  // Realistic Product Lifecycle Curve:
  // 0–14w: Launch hype surge | 14–44w: Peak relevance plateau | >44w: Smooth decay
  const decayTau = segment === 'budget' ? 105 : segment === 'mainstream' ? 72 : 48;
  let lifecycleFactor = 1.0;
  if (ageWeeks < 14) {
    lifecycleFactor = 1.0 + ((14 - ageWeeks) / 14) * 0.24;
  } else if (ageWeeks <= 44) {
    lifecycleFactor = 1.0 - ((ageWeeks - 14) / 30) * 0.08;
  } else {
    lifecycleFactor = Math.max(0.05, 0.92 * Math.exp(-(ageWeeks - 44) / decayTau));
  }

  // Obsolescence decay when rivals surpass this chip's perf/$ or leapfrog process node
  const ownValue = cpu.multiCoreScore / Math.max(10, cpu.retailPrice);
  const valueLag = bestClassPerfPerDollar > 0 ? ownValue / bestClassPerfPerDollar : 1;
  const valueObsolescence =
    valueLag < 0.55 ? Math.max(0.35, 0.35 + (valueLag / 0.55) * 0.65) : 1.0;
  const nodeLagRatio =
    newestClassNodeNm > 0 ? (cpu.nodeNm || newestClassNodeNm) / newestClassNodeNm : 1;
  const nodeObsolescence =
    nodeLagRatio > 2.4 && ageWeeks > 32
      ? Math.max(0.42, 1 - Math.min(0.58, Math.log2(nodeLagRatio / 2.0) * 0.22))
      : 1.0;
  const obsolescenceFactor = valueObsolescence * nodeObsolescence;

  const eraScale = getEraScale(year);
  const launchBoost =
    ageWeeks < 36
      ? 1 +
        Math.min(
          0.6,
          (cpu.launchMarketing / (42_000 * eraScale)) * (1 - ageWeeks / 36)
        )
      : 1;
  const livePromoBoost =
    1 + Math.min(0.55, ((cpu.weeklyMarketing ?? 0) / (4_000 * eraScale)) * 0.45);
  const reviewMult = Math.pow(Math.max(2, cpu.reviewScore) / 6.5, 1.35);

  // Recall pause halts sales completely for 2 weeks; exposed Errata scandal crashes demand by 50%
  if ((cpu.recallPauseWeeks ?? 0) > 0) {
    return 0;
  }
  const scandalPenalty = cpu.errataResolved === 'exposed' ? 0.5 : 1.0;

  // Strict Mobile SoC thermal envelope penalty (> 18W gets heavily punished by phone OEMs)
  const socOverheatPenalty = hwClass === 'soc' && cpu.tdpWatts > 18 ? 0.28 : 1.0;

  // Clean Price Elasticity: pricing wildly above era norms collapses demand smoothly to near-zero
  const extremeOverpriceCollapse =
    segment === 'budget' && priceRatio > 1.75
      ? Math.pow(1.75 / priceRatio, 4.4)
      : segment === 'mainstream' && priceRatio > 2.25
      ? Math.pow(2.25 / priceRatio, 4.2)
      : segment === 'enthusiast' && priceRatio > 3.2
      ? Math.pow(3.2 / priceRatio, 4.0)
      : 1.0;

  if (segment === 'budget') {
    const priceScore =
      priceRatio <= 0.78
        ? Math.pow(0.85 / Math.max(0.25, priceRatio), 1.75)
        : Math.pow(0.78 / priceRatio, 3.3);
    const tdpScore =
      cpu.tdpWatts <= eraTdpTolerance * 0.65
        ? 1.25
        : cpu.tdpWatts <= eraTdpTolerance
        ? 0.95
        : 0.42;
    const perfScore = Math.pow(Math.max(0.22, perfRatio), 0.45);
    // Binned SKUs shine in Budget without cannibalizing flagship Enthusiast margins
    const binnedBonus = cpu.isBinned ? 1.28 : 1.0;
    return (
      Math.max(
        0.001,
        priceScore *
          tdpScore *
          perfScore *
          binnedBonus *
          socOverheatPenalty *
          extremeOverpriceCollapse *
          scandalPenalty
      ) *
      lifecycleFactor *
      obsolescenceFactor *
      (0.7 + ownerHype / 130) *
      launchBoost *
      livePromoBoost *
      reviewMult
    );
  }

  if (segment === 'mainstream') {
    const pricePerPerf = cpu.multiCoreScore / Math.max(15, cpu.retailPrice);
    const benchmarkRatio = benchmark / Math.max(15, effectiveEraBasePrice);
    const valueScore = Math.pow(
      Math.max(0.18, pricePerPerf / Math.max(0.05, benchmarkRatio)),
      1.65
    );
    const tdpScore =
      cpu.tdpWatts > eraTdpTolerance * 1.35
        ? 0.5
        : cpu.tdpWatts > eraTdpTolerance
        ? 0.8
        : 1.05;
    const perfFloor = Math.pow(Math.max(0.2, perfRatio), 0.85);
    const binnedFactor = cpu.isBinned ? 0.68 : 1.0;
    return (
      Math.max(
        0.001,
        valueScore *
          perfFloor *
          tdpScore *
          binnedFactor *
          socOverheatPenalty *
          extremeOverpriceCollapse *
          scandalPenalty
      ) *
      lifecycleFactor *
      obsolescenceFactor *
      (0.58 + ownerHype / 90) *
      launchBoost *
      livePromoBoost *
      reviewMult
    );
  }

  // Enthusiast / Datacenter
  const peakPerf = Math.pow(Math.max(0.2, perfRatio * 0.6 + scRatio * 0.4), 2.25);
  const priceTolerance =
    priceRatio <= 2.3 ? 1.0 : Math.pow(2.3 / priceRatio, 2.2);
  const tdpTolerance = cpu.tdpWatts > eraTdpTolerance * 2.0 ? 0.65 : 1.0;
  const hypeFactor = 0.45 + Math.pow(ownerHype / 65, 1.25);
  // Binned SKUs almost never cannibalize Enthusiast flagship margins
  const binnedPenalty = cpu.isBinned ? 0.12 : 1.0;

  return (
    Math.max(
      0.001,
      peakPerf *
        priceTolerance *
        tdpTolerance *
        binnedPenalty *
        socOverheatPenalty *
        extremeOverpriceCollapse *
        scandalPenalty
    ) *
    lifecycleFactor *
    obsolescenceFactor *
    hypeFactor *
    launchBoost *
    livePromoBoost *
    reviewMult
  );
}

/**
 * Internal helper: runs the weekly economic settlement (sales, COGS, OpEx,
 * royalties, fab leasing, dividends, node maturity, AI updates, events, errata,
 * valuations, history). Strictly invoked once every 7 in-game days so weekly
 * economy is NEVER inflated 7x by daily calendar ticks.
 */
function settleWeek(state: GameState, currentDay: number): GameState {
  if (state.phase !== 'playing') return state;

  const nextWeek = state.totalWeek + 1;
  const cal = getCalendarFromDay(currentDay);
  const year = cal.year;
  const month = cal.month;

  let cash = state.cash;
  let brandHype = state.brandHype;
  const unlockedTechIds = state.unlockedTechIds;
  const nodeMaturity: Record<string, number> = { ...state.nodeMaturity };
  const activeResearch = state.activeResearch;
  const developingCpu = state.developingCpu;
  const pendingReview = state.pendingReview;
  let nextCpuCounter = state.nextCpuCounter;
  const newNews: NewsItem[] = [];
  let cpus = state.cpus.map((c) => ({ ...c }));
  const competitors = state.competitors.map((c) => ({
    ...c,
    focusClasses: [...c.focusClasses],
  }));

  // 0. Historical & Dynamic Industry Events
  let activeEvents: ActiveIndustryEvent[] = (state.activeEvents ?? [])
    .map((ev) => ({ ...ev, weeksRemaining: ev.weeksRemaining - 1 }))
    .filter((ev) => ev.weeksRemaining > 0);
  let triggeredHistoricalEventIds = [...(state.triggeredHistoricalEventIds ?? [])];
  let latestEventBanner = state.latestEventBanner;
  let lastDynamicEventWeek = state.lastDynamicEventWeek ?? 0;

  // Clear banner if its event expired
  if (
    latestEventBanner &&
    !activeEvents.some((ev) => ev.id === latestEventBanner!.id)
  ) {
    latestEventBanner = null;
  }

  const triggeredHist = pickHistoricalEventForYear(
    year,
    nextWeek,
    triggeredHistoricalEventIds
  );
  if (triggeredHist) {
    activeEvents = [...activeEvents, triggeredHist];
    triggeredHistoricalEventIds.push(triggeredHist.id);
    latestEventBanner = triggeredHist;
    newNews.push({
      id: `ev_${triggeredHist.id}_${nextWeek}`,
      week: nextWeek,
      year,
      month,
      textRu: `СРОЧНО: ${triggeredHist.titleRu} (${triggeredHist.shortTagRu})!`,
      textEn: `BREAKING: ${triggeredHist.titleEn} (${triggeredHist.shortTagEn})!`,
      tone: triggeredHist.tone === 'crisis' ? 'warning' : 'positive',
    });
  } else {
    const hasPlayerChip = cpus.some((c) => c.ownerId === 'player' && c.active);
    const dynEv = rollDynamicMicroEvent(
      nextWeek,
      year,
      lastDynamicEventWeek,
      activeEvents,
      competitors,
      hasPlayerChip
    );
    if (dynEv) {
      activeEvents = [...activeEvents, dynEv];
      lastDynamicEventWeek = nextWeek;
      latestEventBanner = dynEv;
      newNews.push({
        id: `ev_${dynEv.id}`,
        week: nextWeek,
        year,
        month,
        textRu: `СРОЧНО: ${dynEv.titleRu} (${dynEv.shortTagRu})!`,
        textEn: `BREAKING: ${dynEv.titleEn} (${dynEv.shortTagEn})!`,
        tone: dynEv.tone === 'crisis' ? 'warning' : 'positive',
      });
    }
  }

  const eventMods = aggregateEventModifiers(activeEvents);
  const foundry: FoundryState = {
    ...(state.foundry ?? {
      tier: 0,
      leaseSpareCapacity: true,
      utilizationPct: 0,
      lastWeekLeaseIncome: 0,
      lastWeekUpkeep: 0,
      totalWaferSavings: 0,
    }),
  };
  const foundrySpec = getFoundrySpec(foundry.tier);
  const effectivePlayerWaferMult = getEffectiveWaferCostMult(
    foundry,
    eventMods.waferCostMult
  );

  let availableContracts: OemContract[] = [...(state.availableContracts ?? [])];
  let activeContract: OemContract | null = state.activeContract
    ? { ...state.activeContract }
    : null;
  let completedContracts: OemContract[] = (state.completedContracts ?? []).map(
    (c) => ({ ...c })
  );
  let unreadContractOffers = Boolean(state.unreadContractOffers);
  let lastContractRefreshWeek = state.lastContractRefreshWeek ?? 0;

  // (Daily R&D, Chip Development & Chip Revision progression run cleanly inside tickDay)

  // 3. 8 AI Competitors R&D (strictly era-gated <= currentYear + 1), Market Entry & Launches
  const diffCfg = getDifficultyConfig(state.difficulty);
  for (const comp of competitors) {
    if (comp.acquired) {
      comp.marketShare = 0;
      continue;
    }
    if (year < comp.entryYear) {
      comp.marketShare = 0;
      continue;
    }

    const diffYearShift =
      state.difficulty === 'tycoon' ? -1 : state.difficulty === 'casual' ? 1 : 0;
    const nodeOffset =
      (comp.id === 'intellix' || comp.id === 'fruitsilicon' || comp.id === 'nvidium'
        ? 0
        : comp.id === 'amcore' || comp.id === 'qualtech'
        ? 1
        : 2) + diffYearShift;

    // Strict Era-Gating: rivals can NEVER unlock nodes or tech more than 1 year ahead of currentYear
    while (
      NODES_LIST[comp.nodeIndex + 1] &&
      NODES_LIST[comp.nodeIndex + 1].year <= year + 1 &&
      year >= NODES_LIST[comp.nodeIndex + 1].year + nodeOffset
    ) {
      comp.nodeIndex += 1;
    }

    while (
      ARCHS_LIST[comp.archIndex + 1] &&
      ARCHS_LIST[comp.archIndex + 1].year <= year + 1 &&
      year >= ARCHS_LIST[comp.archIndex + 1].year + nodeOffset
    ) {
      comp.archIndex += 1;
    }

    const coreOffset =
      (comp.id === 'amcore' ? -1 : comp.id === 'intellix' ? 1 : 2) + diffYearShift;
    while (
      CORES_LIST[comp.coresIndex + 1] &&
      CORES_LIST[comp.coresIndex + 1].year <= year + 1 &&
      year >= CORES_LIST[comp.coresIndex + 1].year + coreOffset
    ) {
      comp.coresIndex += 1;
    }

    while (
      CACHES_LIST[comp.cacheIndex + 1] &&
      CACHES_LIST[comp.cacheIndex + 1].year <= year + 1 &&
      year >= CACHES_LIST[comp.cacheIndex + 1].year + nodeOffset
    ) {
      comp.cacheIndex += 1;
    }

    // Marathon-synced 18–30 in-game month flagship cadence (74–132 weeks)
    const isDebutEntry = comp.lastLaunchWeek <= -50;
    const baseCadence =
      comp.id === 'intellix' || comp.id === 'nvidium' || comp.id === 'fruitsilicon'
        ? 82
        : comp.id === 'amcore' || comp.id === 'qualtech'
        ? 98
        : 118;
    const launchCadence = Math.max(
      74,
      Math.min(132, Math.round(baseCadence / diffCfg.aiSpeedMult))
    );

    if (isDebutEntry || nextWeek - comp.lastLaunchWeek >= launchCadence) {
      comp.lastLaunchWeek = nextWeek;
      const newRivalCpu = buildCompetitorCpu(comp, nextWeek, nextCpuCounter);
      newRivalCpu.releaseDay = currentDay;
      nextCpuCounter += 1;
      cpus.push(newRivalCpu);

      // Keep max 2 active per class for this rival
      const rivalSameClass = cpus
        .filter(
          (c) =>
            c.ownerId === comp.id &&
            c.active &&
            (c.hardwareClass ?? 'cpu') === (newRivalCpu.hardwareClass ?? 'cpu')
        )
        .sort((a, b) => a.releaseWeek - b.releaseWeek);

      if (rivalSameClass.length > 2) {
        const oldestId = rivalSameClass[0].id;
        cpus = cpus.map((c) =>
          c.id === oldestId
            ? { ...c, active: false, weeklyUnits: 0, weeklyRevenue: 0, weeklyProfit: 0 }
            : c
        );
      }

      const clsTag = (newRivalCpu.hardwareClass ?? 'cpu').toUpperCase();
      const nodeLabel = formatNodeSize(newRivalCpu.nodeNm);
      newNews.push({
        id: `rival_${newRivalCpu.id}`,
        week: nextWeek,
        year,
        month,
        textRu: isDebutEntry
          ? `Новый игрок на рынке! ${comp.name} дебютировала с ${newRivalCpu.name} (${clsTag}, ${nodeLabel}).`
          : `${comp.name} представила ${newRivalCpu.name} (${clsTag}, ${nodeLabel}).`,
        textEn: isDebutEntry
          ? `New rival enters! ${comp.name} debuted ${newRivalCpu.name} (${clsTag}, ${nodeLabel}).`
          : `${comp.name} unveiled ${newRivalCpu.name} (${clsTag}, ${nodeLabel}).`,
        tone: isDebutEntry ? 'warning' : 'info',
      });
    }

    // Automatically retire obsolete rival chips (> 3.5 years old or >= 2 node gens behind)
    // while keeping at least 1 active chip per class the rival competes in.
    const currentNodeNm =
      NODES_LIST[Math.min(comp.nodeIndex, NODES_LIST.length - 1)]?.nm ?? 3000;
    for (const hwCls of HARDWARE_CLASSES) {
      const activeOfClass = cpus
        .filter(
          (c) =>
            c.ownerId === comp.id &&
            c.active &&
            (c.hardwareClass ?? 'cpu') === hwCls
        )
        .sort((a, b) => b.releaseWeek - a.releaseWeek);
      if (activeOfClass.length <= 1) continue;
      for (let i = 1; i < activeOfClass.length; i++) {
        const oldChip = activeOfClass[i];
        const chipAge = nextWeek - oldChip.releaseWeek;
        const farBehindNode = oldChip.nodeNm > currentNodeNm * 2.5;
        if (chipAge >= 168 || farBehindNode) {
          cpus = cpus.map((c) =>
            c.id === oldChip.id
              ? { ...c, active: false, weeklyUnits: 0, weeklyRevenue: 0, weeklyProfit: 0 }
              : c
          );
        }
      }
    }
  }

  // 4. Multi-Class, Three-Segment Market Demand & Weekly Sales Simulation
  const activeCpus = cpus.filter((c) => c.active);
  const globalWeeklyUnits = getGlobalWeeklyMarketUnits(year);
  const segments: MarketSegment[] = ['budget', 'mainstream', 'enthusiast'];
  const rawSegmentSales = new Map<string, SegmentShares>();

  for (const hwClass of HARDWARE_CLASSES) {
    const classCpus = activeCpus.filter(
      (c) => (c.hardwareClass ?? 'cpu') === hwClass
    );
    if (classCpus.length === 0) continue;

    let classWeeklyPool = globalWeeklyUnits;
    if (hwClass === 'cpu') {
      classWeeklyPool = Math.round(globalWeeklyUnits * 1.0 * eventMods.cpuDemandMult);
    } else if (hwClass === 'gpu') {
      classWeeklyPool = Math.round(globalWeeklyUnits * 0.65 * eventMods.gpuDemandMult);
    } else if (hwClass === 'soc') {
      classWeeklyPool = Math.round(globalWeeklyUnits * 2.4 * eventMods.socDemandMult);
    } else {
      // AI NPU: high-value datacenter volume
      classWeeklyPool = Math.max(
        45,
        Math.round(globalWeeklyUnits * 0.045 * eventMods.aiDemandMult)
      );
    }

    const segmentPools: Record<MarketSegment, number> = {
      budget: Math.round(classWeeklyPool * (hwClass === 'ai' ? 0.15 : 0.45)),
      mainstream: Math.round(classWeeklyPool * (hwClass === 'ai' ? 0.3 : 0.38)),
      enthusiast: Math.round(
        classWeeklyPool *
          (hwClass === 'ai' ? 0.55 : 0.17) *
          eventMods.enthusiastDemandMult
      ),
    };

    const classBenchmark = getClassBenchmarkScore(hwClass, year);
    const effectiveBasePrice =
      getClassEraBasePrice(hwClass, year) * eventMods.priceToleranceMult;
    const classTdpTolerance = getClassTdpTolerance(hwClass, year);

    const appealsBySegment: Record<MarketSegment, Map<string, number>> = {
      budget: new Map(),
      mainstream: new Map(),
      enthusiast: new Map(),
    };
    const totalsBySegment: Record<MarketSegment, number> = {
      budget: 0,
      mainstream: 0,
      enthusiast: 0,
    };

    const bestClassPerfPerDollar = classCpus.reduce(
      (best, item) =>
        Math.max(best, item.multiCoreScore / Math.max(10, item.retailPrice)),
      0.01
    );
    const newestClassNodeNm = classCpus.reduce(
      (minNm, item) => Math.min(minNm, item.nodeNm || 3000),
      3000
    );

    for (const cpu of classCpus) {
      const ownerHype =
        cpu.ownerId === 'player'
          ? brandHype
          : (competitors.find((c) => c.id === cpu.ownerId)?.brandHype ?? 40);

      let eventAppealMult = 1.0;
      if (cpu.ownerId === 'player') {
        // Acquired subsidiary specialty dominance bonus (+15% per acquired rival specializing in this class)
        const acquiredSubsidiaryCount = competitors.filter(
          (c) => c.acquired && c.focusClasses.includes(hwClass)
        ).length;
        const maClassBoost = 1 + acquiredSubsidiaryCount * 0.15;
        eventAppealMult *=
          eventMods.playerDemandBoost * diffCfg.demandMult * maClassBoost;
      } else if (eventMods.disruptedRivals.has(cpu.ownerId)) {
        eventAppealMult *= 0.45; // Rival fab fire disruption!
      }

      for (const seg of segments) {
        const a =
          computeSegmentAppeal(
            cpu,
            seg,
            classBenchmark,
            effectiveBasePrice,
            classTdpTolerance,
            ownerHype,
            nextWeek,
            year,
            bestClassPerfPerDollar,
            newestClassNodeNm
          ) * eventAppealMult;
        appealsBySegment[seg].set(cpu.id, a);
        totalsBySegment[seg] += a;
      }
    }

    for (const cpu of classCpus) {
      rawSegmentSales.set(cpu.id, {
        budget:
          totalsBySegment.budget > 0
            ? Math.round(
                segmentPools.budget *
                  ((appealsBySegment.budget.get(cpu.id) ?? 0) /
                    totalsBySegment.budget)
              )
            : 0,
        mainstream:
          totalsBySegment.mainstream > 0
            ? Math.round(
                segmentPools.mainstream *
                  ((appealsBySegment.mainstream.get(cpu.id) ?? 0) /
                    totalsBySegment.mainstream)
              )
            : 0,
        enthusiast:
          totalsBySegment.enthusiast > 0
            ? Math.round(
                segmentPools.enthusiast *
                  ((appealsBySegment.enthusiast.get(cpu.id) ?? 0) /
                    totalsBySegment.enthusiast)
              )
            : 0,
      });
    }
  }

  // Strictly cap binned SKUs to parent's actual weekly amber die output (0 if parent sells 0)
  const supplyCaps = new Map<string, number>();
  for (const cpu of activeCpus) {
    if (cpu.isBinned && cpu.parentCpuId) {
      const parent = activeCpus.find((p) => p.id === cpu.parentCpuId);
      if (parent) {
        const parentSales = rawSegmentSales.get(parent.id);
        const parentTotal = parentSales
          ? parentSales.budget + parentSales.mainstream + parentSales.enthusiast
          : 0;
        const pPerfect = Math.max(10, parent.perfectYieldPercent ?? parent.yieldPercent);
        const pBin = Math.max(0, parent.binnablePercent ?? 0);
        const cap = Math.floor(parentTotal * (pBin / pPerfect));
        supplyCaps.set(cpu.id, cap);

        const cur = rawSegmentSales.get(cpu.id);
        if (cur) {
          const curTotal = cur.budget + cur.mainstream + cur.enthusiast;
          if (cap <= 0) {
            rawSegmentSales.set(cpu.id, { budget: 0, mainstream: 0, enthusiast: 0 });
          } else if (curTotal > cap && curTotal > 0) {
            const ratio = cap / curTotal;
            rawSegmentSales.set(cpu.id, {
              budget: Math.floor(cur.budget * ratio),
              mainstream: Math.floor(cur.mainstream * ratio),
              enthusiast: Math.floor(cur.enthusiast * ratio),
            });
          }
        }
      } else {
        supplyCaps.set(cpu.id, 0);
        rawSegmentSales.set(cpu.id, { budget: 0, mainstream: 0, enthusiast: 0 });
      }
    }
  }

  let playerRevenue = 0;
  let playerCogs = 0;
  let playerChipMarketing = 0;
  const unitsByOwner: Record<string, number> = { player: 0 };
  for (const c of competitors) unitsByOwner[c.id] = 0;

  const segTotalsSold: SegmentShares = { budget: 0, mainstream: 0, enthusiast: 0 };
  const playerSegSold: SegmentShares = { budget: 0, mainstream: 0, enthusiast: 0 };

  const rivalCogsWaferScale = 0.35 + 0.65 * eventMods.waferCostMult;
  const playerEventWaferMult = foundrySpec.shortageImmune
    ? Math.min(1.0, eventMods.waferCostMult)
    : eventMods.waferCostMult;
  const playerCogsWaferScale = 0.35 + 0.65 * playerEventWaferMult;
  let weeklyWaferSavings = 0;

  cpus = cpus.map((cpu) => {
    if (!cpu.active) return cpu;
    const segSales = rawSegmentSales.get(cpu.id) ?? {
      budget: 0,
      mainstream: 0,
      enthusiast: 0,
    };
    const units = segSales.budget + segSales.mainstream + segSales.enthusiast;
    const revenue = units * cpu.retailPrice;
    const scale = cpu.ownerId === 'player' ? playerCogsWaferScale : rivalCogsWaferScale;
    const effectiveUnitCost = cpu.isBinned
      ? cpu.unitCost
      : Math.max(5, Math.round(cpu.unitCost * scale));
    const cogs = units * effectiveUnitCost;
    const chipPromo = cpu.ownerId === 'player' ? (cpu.weeklyMarketing ?? 0) : 0;
    const profit = revenue - cogs - chipPromo;

    if (cpu.ownerId === 'player' && !cpu.isBinned && foundry.tier >= 1 && units > 0) {
      // Track cumulative wafer cost savings vs fabless external FoundryCo pricing
      const fablessUnitEst = Math.round(
        (cpu.unitCost / Math.max(0.45, 1 - foundrySpec.waferCostDiscountPct / 100)) *
          rivalCogsWaferScale
      );
      weeklyWaferSavings += Math.max(0, fablessUnitEst - effectiveUnitCost) * units;
    }

    unitsByOwner[cpu.ownerId] = (unitsByOwner[cpu.ownerId] ?? 0) + units;
    segTotalsSold.budget += segSales.budget;
    segTotalsSold.mainstream += segSales.mainstream;
    segTotalsSold.enthusiast += segSales.enthusiast;

    if (cpu.ownerId === 'player') {
      playerRevenue += revenue;
      playerCogs += cogs;
      playerChipMarketing += chipPromo;
      playerSegSold.budget += segSales.budget;
      playerSegSold.mainstream += segSales.mainstream;
      playerSegSold.enthusiast += segSales.enthusiast;
    }

    let dominantSegment: MarketSegment = 'mainstream';
    if (
      segSales.budget >= segSales.mainstream &&
      segSales.budget >= segSales.enthusiast
    ) {
      dominantSegment = 'budget';
    } else if (
      segSales.enthusiast >= segSales.mainstream &&
      segSales.enthusiast >= segSales.budget
    ) {
      dominantSegment = 'enthusiast';
    }

    return {
      ...cpu,
      weeklyUnits: units,
      totalUnits: cpu.totalUnits + units,
      weeklyRevenue: revenue,
      weeklyProfit: profit,
      totalProfit: cpu.totalProfit + profit,
      segmentUnits: segSales,
      dominantSegment,
      weeklySupplyCap: cpu.isBinned ? supplyCaps.get(cpu.id) : undefined,
      recallPauseWeeks:
        (cpu.recallPauseWeeks ?? 0) > 0 ? (cpu.recallPauseWeeks ?? 1) - 1 : 0,
    };
  });

  // 5. Node Maturity Progression from Active Player Manufacturing (+50% faster with Own Foundry)
  const activePlayerMain = cpus.filter(
    (c) => c.ownerId === 'player' && c.active && !c.isBinned
  );
  const maturedNodes = new Set<string>();
  const maturitySpeedMult = foundrySpec.maturitySpeedMult;
  for (const cpu of activePlayerMain) {
    const nId = cpu.nodeId ?? NODES_LIST.find((n) => n.nm === cpu.nodeNm)?.id;
    if (!nId) continue;
    const curMat = getNodeMaturity(nodeMaturity, nId);
    if (curMat < 100 && cpu.weeklyUnits > 0) {
      const volumeBoost = Math.min(2.2, 0.55 + cpu.weeklyUnits / 650) * maturitySpeedMult;
      nodeMaturity[nId] = Number(Math.min(100, curMat + volumeBoost).toFixed(1));
      maturedNodes.add(nId);
    }
  }

  // Live yield improvement on active player main chips as their node matures
  if (maturedNodes.size > 0) {
    cpus = cpus.map((cpu) => {
      if (cpu.ownerId !== 'player' || !cpu.active || cpu.isBinned) return cpu;
      const nId = cpu.nodeId ?? NODES_LIST.find((n) => n.nm === cpu.nodeNm)?.id;
      if (!nId || !maturedNodes.has(nId)) return cpu;
      const node = TECH_BY_ID[nId];
      if (!node) return cpu;

      const matNorm = getNodeMaturity(nodeMaturity, nId) / 100;
      const rawBase = (node.baseYield ?? 0.85) * (0.68 + matNorm * 0.36);
      const defectDensity =
        0.0021 - matNorm * 0.0011 + (node.nm && node.nm <= 14 ? 0.00045 : 0);
      const effDie =
        cpu.topology === 'chiplet'
          ? Math.max(24, Math.round((cpu.dieSizeMm2 * 0.72) / (cpu.cores >= 16 ? 4 : cpu.cores >= 6 ? 3 : 2)))
          : cpu.dieSizeMm2;
      const areaFactor = Math.exp(-effDie * defectDensity);
      const safeClock = node.maxClockMhz ?? 10;
      const clockRatio = cpu.clockMhz / safeClock;
      const ocPen = clockRatio > 1 ? 1 - (clockRatio - 1) * 0.62 : 1;

      const nextPerfect = Math.round(
        Math.max(15, Math.min(95, rawBase * areaFactor * ocPen * 100))
      );
      const nonPerf = Math.max(0, 100 - nextPerfect);
      const binShare = Math.min(
        0.72,
        0.46 + (cpu.cores >= 2 ? 0.14 : 0) + (clockRatio > 1 ? 0.12 : 0)
      );
      const nextBinnable = Math.max(0, Math.min(nonPerf, Math.round(nonPerf * binShare)));
      const nextScrap = Math.max(0, 100 - nextPerfect - nextBinnable);

      const yieldRatio = Math.max(0.65, (cpu.perfectYieldPercent ?? 60) / nextPerfect);
      const nextUnitCost = Math.max(8, Math.round(cpu.unitCost * (0.35 + 0.65 * yieldRatio)));

      return {
        ...cpu,
        yieldPercent: nextPerfect,
        perfectYieldPercent: nextPerfect,
        binnablePercent: nextBinnable,
        scrapPercent: nextScrap,
        unitCost: Math.min(cpu.unitCost, nextUnitCost),
      };
    });
  }

  // 6. Reactive AI Competitor Price Cuts (within same hardware class)
  const activePlayerCpus = cpus.filter((c) => c.ownerId === 'player' && c.active);
  if (activePlayerCpus.length > 0 && nextWeek % 4 === 0) {
    cpus = cpus.map((cpu) => {
      if (cpu.ownerId === 'player' || !cpu.active) return cpu;
      const hwClass = cpu.hardwareClass ?? 'cpu';
      const playerSameClass = activePlayerCpus.filter(
        (p) => (p.hardwareClass ?? 'cpu') === hwClass
      );
      if (playerSameClass.length === 0) return cpu;

      const cuts = cpu.priceCutCount ?? 0;
      const lastCut = cpu.lastPriceCutWeek ?? cpu.releaseWeek;
      if (cuts >= 2 || nextWeek - lastCut < 12) return cpu;

      const bestPlayerUnits = Math.max(...playerSameClass.map((p) => p.weeklyUnits));
      const bestPlayerValue = Math.max(
        ...playerSameClass.map((p) => p.multiCoreScore / Math.max(10, p.retailPrice))
      );

      const rivalValue = cpu.multiCoreScore / Math.max(10, cpu.retailPrice);
      const losingToPlayer =
        bestPlayerUnits > cpu.weeklyUnits * 1.12 &&
        bestPlayerValue > rivalValue * 1.04;
      const minFloor = Math.round(cpu.unitCost * 1.12);

      if (losingToPlayer && cpu.retailPrice > minFloor + 6) {
        // Fair 10–20% dynamic counter-cuts, never dropping below production cost floor
        const cutPct =
          cpu.ownerId === 'cyrixon'
            ? 12
            : cpu.ownerId === 'intellix' ||
              cpu.ownerId === 'nvidium' ||
              cpu.ownerId === 'fruitsilicon'
            ? 18
            : 15;
        const discounted = Math.max(
          minFloor,
          Math.round(cpu.retailPrice * (1 - cutPct / 100))
        );
        if (discounted < cpu.retailPrice) {
          newNews.push({
            id: `cut_${cpu.id}_${nextWeek}`,
            week: nextWeek,
            year,
            month,
            textRu: `${cpu.ownerName} снижает цену на ${cpu.name} на ${cutPct}% (до $${discounted})!`,
            textEn: `${cpu.ownerName} cuts ${cpu.name} price by ${cutPct}% (now $${discounted})!`,
            tone: 'warning',
          });
          return {
            ...cpu,
            retailPrice: discounted,
            priceCutCount: cuts + 1,
            lastPriceCutWeek: nextWeek,
          };
        }
      }
      return cpu;
    });
  }

  // 7. Market Shares (Overall across Player + 8 Corporations + 3 Segments)
  let totalSold = unitsByOwner.player ?? 0;
  for (const comp of competitors) {
    totalSold += unitsByOwner[comp.id] ?? 0;
  }
  const safeTotalSold = Math.max(1, totalSold);

  const playerMarketShare = Number(
    (((unitsByOwner.player ?? 0) / safeTotalSold) * 100).toFixed(1)
  );
  for (const comp of competitors) {
    comp.marketShare = Number(
      (((unitsByOwner[comp.id] ?? 0) / safeTotalSold) * 100).toFixed(1)
    );
  }

  const playerSegmentShares: SegmentShares = {
    budget:
      segTotalsSold.budget > 0
        ? Number(((playerSegSold.budget / segTotalsSold.budget) * 100).toFixed(1))
        : 0,
    mainstream:
      segTotalsSold.mainstream > 0
        ? Number(
            ((playerSegSold.mainstream / segTotalsSold.mainstream) * 100).toFixed(1)
          )
        : 0,
    enthusiast:
      segTotalsSold.enthusiast > 0
        ? Number(
            ((playerSegSold.enthusiast / segTotalsSold.enthusiast) * 100).toFixed(1)
          )
        : 0,
  };

  // 8. OEM Contracts Countdown, Royalties & Offer Refresh + Own Foundry Financials
  if (activeContract) {
    activeContract.weeksRemaining -= 1;
    if (activeContract.weeksRemaining <= 0) {
      newNews.push({
        id: `oem_exp_${activeContract.id}_${nextWeek}`,
        week: nextWeek,
        year,
        month,
        textRu: `Срок OEM-контракта с ${activeContract.clientName} истёк без поставки (-4 репутации).`,
        textEn: `OEM contract with ${activeContract.clientName} expired undelivered (-4 brand hype).`,
        tone: 'warning',
      });
      brandHype = Math.max(10, brandHype - 4);
      activeContract = null;
    }
  }

  let royaltyIncome = 0;
  completedContracts = completedContracts.map((c) => {
    if (c.royaltyWeeksRemaining > 0) {
      royaltyIncome += c.weeklyRoyalty;
      return { ...c, royaltyWeeksRemaining: c.royaltyWeeksRemaining - 1 };
    }
    return c;
  });

  if (
    nextWeek - lastContractRefreshWeek >= 24 ||
    availableContracts.length < 2
  ) {
    const excludeIds = activeContract ? [activeContract.templateId] : [];
    const freshOffers = generateContractOffers(
      year,
      nextWeek,
      unlockedTechIds,
      excludeIds
    );
    if (freshOffers.length > 0) {
      availableContracts = freshOffers;
      lastContractRefreshWeek = nextWeek;
      unreadContractOffers = true;
    }
  }

  const fabMetrics = computeFoundryUtilization(
    foundry,
    unitsByOwner.player ?? 0
  );
  foundry.utilizationPct = fabMetrics.utilizationPct;
  foundry.lastWeekLeaseIncome = fabMetrics.weeklyLeaseIncome;
  foundry.lastWeekUpkeep = fabMetrics.weeklyUpkeep;
  foundry.totalWaferSavings = Math.round(
    foundry.totalWaferSavings + weeklyWaferSavings
  );

  // 8b. Silicon Errata Post-Launch Check (2-8 months = 8-32 weeks) & Cover-Up Leak Resolution
  let pendingErrata: ActiveErrataAlert | null = state.pendingErrata ?? null;
  let pendingCoverupLeaks: PendingCoverupLeak[] = [
    ...(state.pendingCoverupLeaks ?? []),
  ];
  let scandalFineTotal = 0;

  // Resolve any due journalist leaks from previous cover-ups
  if (pendingCoverupLeaks.length > 0) {
    const remainingLeaks: PendingCoverupLeak[] = [];
    for (const leak of pendingCoverupLeaks) {
      if (nextWeek >= leak.leakWeek) {
        if (leak.willLeak) {
          const targetCpu = cpus.find((c) => c.id === leak.cpuId);
          const fine = Math.max(
            45_000,
            Math.round((85_000 * getEraScale(year)) / 5_000) * 5_000
          );
          scandalFineTotal += fine;
          brandHype = Math.max(8, Number((brandHype - 25).toFixed(1)));
          if (targetCpu) {
            cpus = cpus.map((c) =>
              c.id === targetCpu.id
                ? {
                    ...c,
                    errataResolved: 'exposed' as const,
                    reviewScore: clampScore(c.reviewScore - 2.0),
                  }
                : c
            );
          }
          newNews.push({
            id: `scandal_${leak.cpuId}_${nextWeek}`,
            week: nextWeek,
            year,
            month,
            textRu: `СКАНДАЛ В ПРЕССЕ! Журналисты раскрыли сокрытие бага «${leak.bugTitleRu}» в ${leak.cpuName}! Штраф -$${fine.toLocaleString('en-US')}, -25% репутации, спрос упал вдвое!`,
            textEn: `PRESS SCANDAL! Journalists exposed the "${leak.bugTitleEn}" cover-up on ${leak.cpuName}! -$${fine.toLocaleString('en-US')} fine, -25% hype & -50% demand crash!`,
            tone: 'warning',
          });
        }
      } else {
        remainingLeaks.push(leak);
      }
    }
    pendingCoverupLeaks = remainingLeaks;
  }

  // Trigger at most one active Silicon Errata alert on risky chips aged 8..32 weeks
  if (!pendingErrata && !pendingReview) {
    for (let i = 0; i < cpus.length; i++) {
      const cpu = cpus[i];
      if (
        cpu.ownerId !== 'player' ||
        !cpu.active ||
        cpu.isBinned ||
        cpu.errataChecked ||
        (cpu.errataRisk ?? 0) <= 0
      ) {
        continue;
      }
      const age = nextWeek - cpu.releaseWeek;
      if (age >= 8 && age <= 32) {
        // Calibrate weekly hazard across the 24-week window so cumulative chance ≈ errataRisk%
        const riskProb = Math.min(0.45, (cpu.errataRisk ?? 0) / 100);
        const weeklyHazard = 1 - Math.pow(1 - riskProb, 1 / 24);
        if (Math.random() < weeklyHazard) {
          cpus[i] = { ...cpu, errataChecked: true };
          pendingErrata = createErrataAlertForCpu(cpu, nextWeek, year);
          break;
        }
      } else if (age > 32) {
        cpus[i] = { ...cpu, errataChecked: true };
      }
    }
  }

  // 9. Weekly Financials, Scaled Corporate OpEx, IPO Dividends & Anti-Softlock Emergency Credit Line
  const eraScale = getEraScale(year);
  const activePlayerMainCount = cpus.filter(
    (c) => c.ownerId === 'player' && c.active && !c.isBinned
  ).length;

  // Compute Lab Tier (1..4) inline to scale Corporate Overhead realistically with empire size
  let bestNm = 3000;
  for (const tid of unlockedTechIds) {
    const tObj = TECH_BY_ID[tid];
    if (tObj?.category === 'node' && typeof tObj.nm === 'number' && tObj.nm < bestNm) {
      bestNm = tObj.nm;
    }
  }
  const peakCashProxy = Math.max(cash, state.totalRevenueAllTime * 0.45);
  const labTier =
    bestNm <= 14 || peakCashProxy >= 10_000_000 || year >= 2014
      ? 4
      : bestNm <= 130 || peakCashProxy >= 1_500_000 || year >= 1998
      ? 3
      : bestNm <= 800 || peakCashProxy >= 400_000 || year >= 1984
      ? 2
      : 1;
  const rdTechScale = Math.max(0, unlockedTechIds.length - 8);
  const baseOverhead =
    1_350 +
    (labTier - 1) * 1_650 +
    activePlayerMainCount * 950 +
    rdTechScale * 260;
  const overhead = Math.round(baseOverhead * eraScale * diffCfg.opexMult);
  const totalMarketing = state.weeklyMarketingBudget + playerChipMarketing;

  const targetHype = Math.min(
    95,
    18 + (totalMarketing / (900 * eraScale)) * 22 + playerMarketShare * 0.45
  );
  brandHype = Number(
    Math.max(10, Math.min(100, brandHype + (targetHype - brandHype) * 0.04)).toFixed(1)
  );

  let interest = 0;
  for (const loan of state.loans) {
    interest += Math.round(loan.remaining * loan.weeklyRate);
  }

  const operatingProfitBeforeDiv =
    playerRevenue +
    fabMetrics.weeklyLeaseIncome +
    royaltyIncome -
    playerCogs -
    fabMetrics.weeklyUpkeep -
    overhead -
    totalMarketing -
    interest -
    scandalFineTotal;

  // Public IPO companies pay a modest 10% weekly shareholder dividend on positive operating profit
  const ipoCompleted = Boolean(state.stockMarket?.ipoCompleted);
  const dividends =
    ipoCompleted && operatingProfitBeforeDiv > 0
      ? Math.round(operatingProfitBeforeDiv * 0.1)
      : 0;

  const netProfit = operatingProfitBeforeDiv - dividends;
  cash = Math.round(cash + netProfit);

  // 10. Corporate Valuations & Stock Market Sparklines (Player + 8 AI Corporations)
  for (const comp of competitors) {
    if (comp.acquired) {
      comp.valuation = 0;
      continue;
    }
    const nextVal = computeCompetitorValuation(comp, cpus, year);
    comp.valuation = nextVal;
    const hist = [...(comp.valuationHistory ?? [nextVal])];
    if (nextWeek % 4 === 0 || hist.length < 2) {
      hist.push(nextVal);
      if (hist.length > 12) hist.shift();
    }
    comp.valuationHistory = hist;
  }

  const nextLastWeekFinance = {
    revenue: playerRevenue,
    cogs: playerCogs,
    overhead,
    marketing: totalMarketing,
    interest,
    rdSpend: 0,
    fabLeaseIncome: fabMetrics.weeklyLeaseIncome,
    fabUpkeep: fabMetrics.weeklyUpkeep,
    royaltyIncome,
    dividends,
    netProfit,
  };

  const nextPlayerValuation = computePlayerValuation({
    ...state,
    cash,
    totalWeek: nextWeek,
    brandHype,
    unlockedTechIds,
    foundry,
    playerMarketShare,
    lastWeekFinance: nextLastWeekFinance,
  });

  const prevValHist = state.stockMarket?.valuationHistory ?? [nextPlayerValuation];
  const nextValHist = [...prevValHist];
  if (nextWeek % 4 === 0 || nextValHist.length < 2) {
    nextValHist.push(nextPlayerValuation);
    if (nextValHist.length > 12) nextValHist.shift();
  }
  const stockMarket: StockMarketState = {
    ipoCompleted,
    ipoWeek: state.stockMarket?.ipoWeek,
    equitySoldPct: ipoCompleted ? 25 : 0,
    playerValuation: nextPlayerValuation,
    valuationHistory: nextValHist,
    lastDividendPaid: dividends,
  };

  const deepNegativeThreshold = -Math.round(25_000 * eraScale);
  const hardBankruptcyThreshold = Math.min(
    BANKRUPTCY_THRESHOLD,
    -Math.round(150_000 * eraScale)
  );
  const rescuesUsed = state.emergencyRescuesUsed ?? 0;
  let negativeCashWeeks =
    cash < deepNegativeThreshold ? (state.negativeCashWeeks ?? 0) + 1 : 0;
  let emergencyCreditOffer: EmergencyCreditOffer | null =
    state.emergencyCreditOffer ?? null;
  let isBankrupt = false;

  if (negativeCashWeeks >= 4 && !emergencyCreditOffer) {
    if (rescuesUsed < 3) {
      const rescueAmount =
        Math.ceil((Math.abs(cash) + 125_000 * eraScale) / 5_000) * 5_000;
      const weeklyRate = 0.018;
      emergencyCreditOffer = {
        amount: rescueAmount,
        weeklyRate,
        weeklyInterest: Math.round(rescueAmount * weeklyRate),
        labelRu: `Антикризисная линия #${rescuesUsed + 1}`,
        labelEn: `Emergency Rescue Line #${rescuesUsed + 1}`,
      };
    } else if (cash < hardBankruptcyThreshold) {
      isBankrupt = true;
    }
  } else if (cash < hardBankruptcyThreshold && rescuesUsed >= 3) {
    isBankrupt = true;
  }

  const intellixShare =
    competitors.find((c) => c.id === 'intellix')?.marketShare ?? 0;
  const amcoreShare =
    competitors.find((c) => c.id === 'amcore')?.marketShare ?? 0;
  const cyrixonShare =
    competitors.find((c) => c.id === 'cyrixon')?.marketShare ?? 0;
  const otherRivalsShare = Number(
    competitors
      .filter(
        (c) => c.id !== 'intellix' && c.id !== 'amcore' && c.id !== 'cyrixon'
      )
      .reduce((sum, c) => sum + c.marketShare, 0)
      .toFixed(1)
  );

  const history = [...state.history];
  if (nextWeek % 4 === 0 || history.length < 4) {
    history.push({
      week: nextWeek,
      year,
      cash,
      playerShare: playerMarketShare,
      intellixShare,
      amcoreShare,
      cyrixonShare,
      otherRivalsShare,
      netProfit,
    });
    if (history.length > 48) {
      history.shift();
    }
  }

  const combinedNews = [...newNews, ...state.news].slice(0, 28);

  const shouldPause =
    isBankrupt || Boolean(emergencyCreditOffer) || Boolean(pendingErrata);

  return {
    ...state,
    phase: isBankrupt ? 'gameover' : state.phase,
    speed: shouldPause ? 0 : state.speed,
    cash,
    totalWeek: nextWeek,
    brandHype,
    unlockedTechIds,
    nodeMaturity,
    activeResearch,
    developingCpu,
    cpus,
    competitors,
    lastWeekFinance: nextLastWeekFinance,
    totalRevenueAllTime:
      state.totalRevenueAllTime +
      playerRevenue +
      fabMetrics.weeklyLeaseIncome +
      royaltyIncome,
    totalProfitAllTime: state.totalProfitAllTime + netProfit,
    history,
    news: combinedNews,
    pendingReview,
    playerMarketShare,
    playerSegmentShares,
    nextCpuCounter,
    activeEvents,
    triggeredHistoricalEventIds,
    latestEventBanner,
    lastDynamicEventWeek,
    foundry,
    availableContracts,
    activeContract,
    completedContracts,
    unreadContractOffers,
    lastContractRefreshWeek,
    negativeCashWeeks,
    emergencyCreditOffer,
    emergencyRescuesUsed: rescuesUsed,
    pendingErrata,
    pendingCoverupLeaks,
    stockMarket,
  };
}

function applyMilestonesCheck(state: GameState, currentDay: number): GameState {
  const newlyUnlocked = evaluateNewMilestones(state);
  if (newlyUnlocked.length === 0) return state;

  const cal = getCalendarFromDay(currentDay);
  const completedMilestoneIds = [
    ...(state.completedMilestoneIds ?? []),
    ...newlyUnlocked,
  ];
  const milestoneNews: NewsItem[] = [];
  let latestToast: MilestoneToast | null = state.latestMilestoneToast ?? null;

  for (const mId of newlyUnlocked) {
    const def = MILESTONE_BY_ID[mId];
    if (!def) continue;
    latestToast = {
      id: `mtoast_${mId}_${currentDay}`,
      milestoneId: mId,
      titleRu: def.titleRu,
      titleEn: def.titleEn,
    };
    milestoneNews.push({
      id: `ms_${mId}_${currentDay}`,
      week: state.totalWeek,
      year: cal.year,
      month: cal.month,
      textRu: `Цель империи достигнута: «${def.titleRu}» (+2% к скорости R&D навсегда, +2 репутации)!`,
      textEn: `Empire Goal Unlocked: "${def.titleEn}" (+2% permanent R&D speed, +2 Brand Hype)!`,
      tone: 'positive',
    });
  }

  return {
    ...state,
    brandHype: Math.min(
      100,
      Number((state.brandHype + newlyUnlocked.length * 2).toFixed(1))
    ),
    completedMilestoneIds,
    latestMilestoneToast: latestToast,
    news: [...milestoneNews, ...state.news].slice(0, 28),
  };
}

/**
 * Advances the simulation by 1 calendar day (Marathon Daily Clock).
 * - Smoothly progresses R&D (boosted by career milestones), Chip Development, and Mid-Cycle Revisions every day.
 * - Executes weekly economic settlements cleanly every 7th in-game day (nextDay % 7 === 0) — ZERO 7x inflation!
 */
export function tickDay(state: GameState): GameState {
  if (state.phase !== 'playing') return state;

  const prevDay =
    typeof state.totalDay === 'number' ? state.totalDay : state.totalWeek * 7;
  const nextDay = prevDay + 1;
  const cal = getCalendarFromDay(nextDay);
  const year = cal.year;
  const month = cal.month;

  let cash = state.cash;
  let brandHype = state.brandHype;
  let unlockedTechIds = state.unlockedTechIds;
  const nodeMaturity: Record<string, number> = { ...state.nodeMaturity };
  let activeResearch = state.activeResearch;
  let developingCpu = state.developingCpu;
  let activeRevision = state.activeRevision ?? null;
  let pendingReview = state.pendingReview;
  let nextCpuCounter = state.nextCpuCounter;
  let activeContract = state.activeContract ? { ...state.activeContract } : null;
  let completedContracts = (state.completedContracts ?? []).map((c) => ({ ...c }));
  let cpus = state.cpus;
  const dailyNews: NewsItem[] = [];

  // 1. Daily R&D progress (accelerated by completed Career Milestones: +2% per goal)
  if (activeResearch) {
    const rdSpeedMult = getMilestoneRdSpeedMult(state.completedMilestoneIds);
    const prevDays =
      typeof activeResearch.daysDone === 'number'
        ? activeResearch.daysDone
        : activeResearch.weeksDone * 7;
    const totalDays =
      typeof activeResearch.daysTotal === 'number'
        ? activeResearch.daysTotal
        : Math.max(7, activeResearch.weeksTotal * 7);
    const nextDaysDone = Number((prevDays + rdSpeedMult).toFixed(3));

    if (nextDaysDone >= totalDays) {
      const completedTech = TECH_BY_ID[activeResearch.techId];
      const added = [activeResearch.techId];
      if (activeResearch.techId === 'class_gpu' && !unlockedTechIds.includes('topo_simd')) {
        added.push('topo_simd');
      }
      if (activeResearch.techId === 'class_ai' && !unlockedTechIds.includes('topo_tensor_hbm')) {
        added.push('topo_tensor_hbm');
      }
      unlockedTechIds = [...unlockedTechIds, ...added];
      activeResearch = null;
      brandHype = Math.min(100, Number((brandHype + 2.5).toFixed(1)));
      if (completedTech) {
        if (completedTech.category === 'node') {
          nodeMaturity[completedTech.id] = 15;
        }
        dailyNews.push({
          id: `rd_${nextDay}_${completedTech.id}`,
          week: state.totalWeek,
          year,
          month,
          textRu: `R&D завершено: открыта технология «${completedTech.nameRu}».`,
          textEn: `R&D Complete: unlocked "${completedTech.nameEn}".`,
          tone: 'positive',
        });
      }
    } else {
      activeResearch = {
        ...activeResearch,
        daysDone: nextDaysDone,
        daysTotal: totalDays,
        weeksDone: Math.floor(nextDaysDone / 7),
      };
    }
  }

  // 2. Daily Chip Development & exact-day Tape-Out launch
  if (developingCpu) {
    const prevDays =
      typeof developingCpu.daysDone === 'number'
        ? developingCpu.daysDone
        : developingCpu.weeksDone * 7;
    const totalDays =
      typeof developingCpu.daysTotal === 'number'
        ? developingCpu.daysTotal
        : Math.max(7, developingCpu.weeksTotal * 7);
    const nextDaysDone = prevDays + 1;

    if (nextDaysDone >= totalDays) {
      const d = developingCpu.design;
      const hwClass: HardwareClass = d.hardwareClass ?? 'cpu';
      const mat = getNodeMaturity(nodeMaturity, d.nodeId);
      const eventMods = aggregateEventModifiers(state.activeEvents ?? []);
      const effectivePlayerWaferMult = getEffectiveWaferCostMult(
        state.foundry,
        eventMods.waferCostMult
      );
      const specs = calculateCpuSpecs(
        d,
        year,
        mat,
        effectivePlayerWaferMult,
        state.difficulty,
        unlockedTechIds
      );
      const node = TECH_BY_ID[d.nodeId] ?? NODES_LIST[0];
      const arch = TECH_BY_ID[d.archId] ?? ARCHS_LIST[0];
      const socket = TECH_BY_ID[d.socketId] ?? SOCKETS_LIST[0];
      const cleanName = `${d.series.trim() || 'SE'}-${d.model.trim() || nextCpuCounter}`;

      const launchedCpu: ActiveCpu = {
        id: `cpu_player_${hwClass}_${state.totalWeek}_${nextCpuCounter}`,
        ownerId: 'player',
        ownerName: state.companyName,
        name: cleanName,
        hardwareClass: hwClass,
        topology: d.topology ?? 'monolithic',
        substrateColorway: d.substrateColorway ?? 'emerald',
        nodeId: node.id,
        nodeNm: node.nm ?? 3000,
        archNameRu: arch.nameRu,
        archNameEn: arch.nameEn,
        cores: d.cores,
        clockMhz: d.clockMhz,
        cacheKb: d.cacheKb,
        socketName:
          hwClass === 'gpu'
            ? 'BGA-GPU'
            : hwClass === 'soc'
            ? 'PoP-SoC'
            : hwClass === 'ai'
            ? 'SXM-AI'
            : socket.nameEn,
        shaderUnits: hwClass === 'gpu' ? (d.shaderUnits ?? 16) : undefined,
        vramGb: hwClass === 'gpu' ? (d.vramGb ?? 2) : undefined,
        vramBusBits: hwClass === 'gpu' ? (d.vramBusBits ?? 128) : undefined,
        socEfficiencyRatio: hwClass === 'soc' ? (d.socEfficiencyRatio ?? 50) : undefined,
        socGpuTier: hwClass === 'soc' ? (d.socGpuTier ?? 2) : undefined,
        socHasModem: hwClass === 'soc' ? (d.socHasModem ?? true) : undefined,
        tensorCores: hwClass === 'ai' ? (d.tensorCores ?? 128) : undefined,
        hbmStacks: hwClass === 'ai' ? (d.hbmStacks ?? 4) : undefined,
        dieSizeMm2: specs.dieSizeMm2,
        tdpWatts: specs.tdpWatts,
        yieldPercent: specs.perfectYieldPercent,
        perfectYieldPercent: specs.perfectYieldPercent,
        binnablePercent: specs.binnablePercent,
        scrapPercent: specs.scrapPercent,
        waferDiameterMm: specs.waferStats.waferDiameterMm,
        singleCoreScore: specs.singleCoreScore,
        multiCoreScore: specs.multiCoreScore,
        unitCost: specs.unitCost,
        retailPrice: d.retailPrice,
        launchMarketing: d.launchMarketing,
        weeklyMarketing: 0,
        releaseWeek: state.totalWeek,
        releaseDay: nextDay,
        releaseYear: year,
        reviewScore: 7.0,
        weeklyUnits: 0,
        totalUnits: 0,
        weeklyRevenue: 0,
        weeklyProfit: 0,
        totalProfit: 0,
        active: true,
        isBinned: false,
        errataRisk: specs.errataRisk,
        errataChecked: specs.errataRisk <= 0,
        recallPauseWeeks: 0,
      };

      const review = generatePressReview(launchedCpu, specs, cpus, year);
      launchedCpu.reviewScore = review.overallScore;
      launchedCpu.awardTier =
        review.awardTier ?? getAwardTierFromScore(review.overallScore);

      let fulfilledSummary: ContractFulfillmentSummary | null = null;
      if (activeContract && evaluateCpuForContract(activeContract, launchedCpu)) {
        launchedCpu.isOemContractChip = true;
        cash += activeContract.milestoneBonus;
        brandHype = Math.min(100, Number((brandHype + 8).toFixed(1)));
        const completed: OemContract = {
          ...activeContract,
          status: 'completed',
          fulfilledCpuName: launchedCpu.name,
          royaltyWeeksRemaining: activeContract.royaltyWeeksTotal,
        };
        completedContracts = [completed, ...completedContracts].slice(0, 12);
        fulfilledSummary = {
          contractId: completed.id,
          clientName: completed.clientName,
          titleRu: completed.titleRu,
          titleEn: completed.titleEn,
          milestoneBonus: completed.milestoneBonus,
          weeklyRoyalty: completed.weeklyRoyalty,
          royaltyWeeks: completed.royaltyWeeksTotal,
        };
        dailyNews.push({
          id: `oem_done_${completed.id}_${nextDay}`,
          week: state.totalWeek,
          year,
          month,
          textRu: `OEM-контракт ${completed.clientName} выполнен (${launchedCpu.name})! Бонус +$${completed.milestoneBonus.toLocaleString('en-US')} и роялти $${completed.weeklyRoyalty.toLocaleString('en-US')}/нед.`,
          textEn: `OEM contract for ${completed.clientName} delivered (${launchedCpu.name})! +$${completed.milestoneBonus.toLocaleString('en-US')} bonus & $${completed.weeklyRoyalty.toLocaleString('en-US')}/wk royalties.`,
          tone: 'positive',
        });
        activeContract = null;
      }

      cpus = [...cpus, launchedCpu];
      nextCpuCounter += 1;
      developingCpu = null;
      pendingReview = {
        ...review,
        fulfilledContract: fulfilledSummary,
      };

      const hypeDelta =
        (review.overallScore - 6.0) * 2.2 +
        Math.min(8, d.launchMarketing / Math.max(5_000, specs.devCost * 0.12));
      brandHype = Number(Math.max(10, Math.min(100, brandHype + hypeDelta)).toFixed(1));

      dailyNews.push({
        id: `launch_${launchedCpu.id}`,
        week: state.totalWeek,
        year,
        month,
        textRu: `${state.companyName} выпустила ${launchedCpu.name} (${hwClass.toUpperCase()}, пресса: ${review.overallScore}/10).`,
        textEn: `${state.companyName} launched ${launchedCpu.name} (${hwClass.toUpperCase()}, Press: ${review.overallScore}/10).`,
        tone: review.overallScore >= 6.8 ? 'positive' : 'warning',
      });
    } else {
      developingCpu = {
        ...developingCpu,
        daysDone: nextDaysDone,
        daysTotal: totalDays,
        weeksDone: Math.floor(nextDaysDone / 7),
      };
    }
  }

  // 3. Daily Mid-Cycle Chip Revision (v2 / Super / Ti)
  if (activeRevision) {
    const nextDaysDone = activeRevision.daysDone + 1;
    if (nextDaysDone >= activeRevision.daysTotal) {
      const badge = detectRevisionBadge(activeRevision.newName);
      const revTargetId = activeRevision.targetCpuId;
      cpus = cpus.map((cpu) => {
        if (cpu.id !== revTargetId) return cpu;
        return {
          ...cpu,
          name: activeRevision!.newName,
          retailPrice: activeRevision!.newRetailPrice,
          singleCoreScore: activeRevision!.newSingleCore,
          multiCoreScore: activeRevision!.newMultiCore,
          tdpWatts: activeRevision!.newTdpWatts,
          // Refresh lifecycle freshness to ~85% without resetting lifetime sales/profit
          releaseWeek: Math.max(0, state.totalWeek - 10),
          releaseDay: nextDay,
          releaseYear: year,
          reviewScore: clampScore(cpu.reviewScore + 0.4),
          isRevision: true,
          hasBeenRevised: true,
          revisionBadge: badge,
        };
      });
      brandHype = Math.min(100, Number((brandHype + 2.5).toFixed(1)));
      dailyNews.push({
        id: `rev_${revTargetId}_${nextDay}`,
        week: state.totalWeek,
        year,
        month,
        textRu: `Ревизия готова! ${state.companyName} выпустила ${activeRevision.newName} (+${activeRevision.perfBoostPct}% мощн., -${activeRevision.tdpReductionPct}% TDP).`,
        textEn: `Revision launched! ${state.companyName} unveiled ${activeRevision.newName} (+${activeRevision.perfBoostPct}% perf, -${activeRevision.tdpReductionPct}% TDP).`,
        tone: 'positive',
      });
      activeRevision = null;
    } else {
      activeRevision = {
        ...activeRevision,
        daysDone: nextDaysDone,
      };
    }
  }

  let nextState: GameState = {
    ...state,
    totalDay: nextDay,
    cash,
    brandHype,
    unlockedTechIds,
    nodeMaturity,
    activeResearch,
    developingCpu,
    activeRevision,
    pendingReview,
    nextCpuCounter,
    activeContract,
    completedContracts,
    cpus,
    news:
      dailyNews.length > 0
        ? [...dailyNews, ...state.news].slice(0, 28)
        : state.news,
  };

  // 4. Weekly Economic Settlement strictly on every 7th in-game day
  if (nextDay % 7 === 0) {
    nextState = settleWeek(nextState, nextDay);
  }

  // 5. Evaluate Career Milestones & Era Goals
  nextState = applyMilestonesCheck(nextState, nextDay);

  return nextState;
}

/**
 * Advances the simulation by 1 full week (7 daily calendar ticks, exactly 1 weekly economic settlement).
 * Preserves 100% backward compatibility with weekly simulation consumers & tests.
 */
export function tickWeek(state: GameState): GameState {
  if (state.phase !== 'playing') return state;
  // Sync totalDay if a caller/test manually jumped totalWeek without updating totalDay
  const baseDay =
    typeof state.totalDay === 'number' &&
    Math.abs(state.totalDay - state.totalWeek * 7) <= 14
      ? state.totalDay
      : state.totalWeek * 7;
  let cur: GameState = baseDay === state.totalDay ? state : { ...state, totalDay: baseDay };
  for (let d = 0; d < 7; d++) {
    if (cur.phase !== 'playing') break;
    cur = tickDay(cur);
  }
  return cur;
}

export function getDefaultCpuDesign(
  state: GameState,
  hardwareClass: HardwareClass = 'cpu'
): CpuDesignInput {
  const unlockedSet = new Set(state.unlockedTechIds);
  const bestNode =
    [...NODES_LIST].reverse().find((t) => unlockedSet.has(t.id)) ?? NODES_LIST[0];
  const bestArch =
    [...ARCHS_LIST].reverse().find((t) => unlockedSet.has(t.id)) ?? ARCHS_LIST[0];
  const bestCores =
    [...CORES_LIST].reverse().find((t) => unlockedSet.has(t.id)) ?? CORES_LIST[0];
  const bestCache =
    [...CACHES_LIST].reverse().find((t) => unlockedSet.has(t.id)) ?? CACHES_LIST[0];
  const bestSocket =
    [...SOCKETS_LIST].reverse().find((t) => unlockedSet.has(t.id)) ?? SOCKETS_LIST[0];

  const unlockedIsas = state.unlockedTechIds.filter((id) => id.startsWith('isa_'));
  const mt = getUnlockedMicroTechBonuses(state.unlockedTechIds);
  const effectiveMaxClock = Math.round(
    (bestNode.maxClockMhz ?? 10) * (1 + mt.clockPct / 100)
  );
  const clockFactor = hardwareClass === 'soc' ? 0.72 : 0.85;
  const clockMhz = Math.round(effectiveMaxClock * clockFactor);
  const year = getCurrentYear(state);
  const maturity = getNodeMaturity(state.nodeMaturity, bestNode.id);
  const topology = getDefaultTopologyForClass(hardwareClass, state.unlockedTechIds);
  const mods = aggregateEventModifiers(state.activeEvents);

  const seriesMap: Record<HardwareClass, string> = {
    cpu: 'SE',
    gpu: 'GX',
    soc: 'MX',
    ai: 'NX',
  };

  const colorwayMap: Record<HardwareClass, SubstrateColorway> = {
    cpu: 'emerald',
    gpu: 'obsidian',
    soc: 'cobalt',
    ai: 'crimson',
  };

  const draft: CpuDesignInput = {
    hardwareClass,
    topology,
    substrateColorway: colorwayMap[hardwareClass],
    series: seriesMap[hardwareClass],
    model: `${state.nextCpuCounter * 10}`,
    nodeId: bestNode.id,
    archId: bestArch.id,
    cores:
      hardwareClass === 'soc'
        ? Math.min(8, Math.max(2, bestCores.coreCount ?? 4))
        : (bestCores.coreCount ?? 1),
    clockMhz: Math.max(4, clockMhz),
    cacheKb: bestCache.cacheKb ?? 4,
    socketId: bestSocket.id,
    isaIds: unlockedIsas,
    retailPrice: 120,
    launchMarketing: 10_000,
    shaderUnits: hardwareClass === 'gpu' ? 24 : undefined,
    vramGb: hardwareClass === 'gpu' ? 4 : undefined,
    vramBusBits: hardwareClass === 'gpu' ? 192 : undefined,
    socEfficiencyRatio: hardwareClass === 'soc' ? 50 : undefined,
    socGpuTier: hardwareClass === 'soc' ? 2 : undefined,
    socHasModem: hardwareClass === 'soc' ? true : undefined,
    tensorCores: hardwareClass === 'ai' ? 160 : undefined,
    hbmStacks: hardwareClass === 'ai' ? 4 : undefined,
  };

  const effectiveWaferMult = getEffectiveWaferCostMult(
    state.foundry,
    mods.waferCostMult
  );
  const specs = calculateCpuSpecs(
    draft,
    year,
    maturity,
    effectiveWaferMult,
    state.difficulty,
    state.unlockedTechIds
  );
  draft.retailPrice = Math.max(
    Math.round(specs.unitCost * (hardwareClass === 'ai' ? 2.6 : 1.6)),
    Math.round(specs.expectedPrice * 0.92)
  );
  draft.launchMarketing = Math.min(
    Math.round(state.cash * 0.15),
    Math.max(5_000, Math.round(specs.devCost * 0.25))
  );
  return draft;
}
