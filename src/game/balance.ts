import type {
  ActiveCpu,
  ActiveErrataAlert,
  AwardTier,
  CompetitorId,
  CompetitorState,
  DifficultyMode,
  ErrataBugType,
  GameState,
  HardwareClass,
  TechItem,
  ThermalStatus,
} from './types';
import { NODES_LIST, STARTING_YEAR } from './techData';

export interface DifficultyConfig {
  id: DifficultyMode;
  startingCash: number;
  aiSpeedMult: number;
  opexMult: number;
  errataRiskMult: number;
  demandMult: number;
  rdCostMult: number;
}

export const DIFFICULTY_PRESETS: Record<DifficultyMode, DifficultyConfig> = {
  casual: {
    id: 'casual',
    startingCash: 360_000,
    aiSpeedMult: 0.82,
    opexMult: 0.75,
    errataRiskMult: 0.55,
    demandMult: 1.12,
    rdCostMult: 0.85,
  },
  balanced: {
    id: 'balanced',
    startingCash: 250_000,
    aiSpeedMult: 1.0,
    opexMult: 1.0,
    errataRiskMult: 1.0,
    demandMult: 1.0,
    rdCostMult: 1.0,
  },
  tycoon: {
    id: 'tycoon',
    startingCash: 180_000,
    aiSpeedMult: 1.22,
    opexMult: 1.28,
    errataRiskMult: 1.45,
    demandMult: 0.93,
    rdCostMult: 1.15,
  },
};

export function getDifficultyConfig(
  mode?: DifficultyMode
): DifficultyConfig {
  return DIFFICULTY_PRESETS[mode ?? 'balanced'] ?? DIFFICULTY_PRESETS.balanced;
}

/**
 * Extreme "Ahead-of-Era" R&D Cost & Time Wall ("Marathon Edition").
 * Prevents ahead-of-era tech rushing across EVERY R&D category (Nodes, Classes,
 * Topologies, Micro-Tech, Arch, Cores, Cache, ISA, Sockets) by making early
 * breakthroughs brutally expensive (4x -> 10x -> 20x -> 35x -> 50x+).
 */
export interface AheadOfTimePenaltyInfo {
  targetYear: number;
  yearsAhead: number;
  isAhead: boolean;
  multiplier: number; // Cost multiplier (1, 4, 10, 20, 35, 50...)
  timeMultiplier: number; // Time multiplier (1.0, 1.5, 2.0, 2.5, 3.0..4.0)
  baseCost: number;
  effectiveCost: number;
  baseDays: number;
  effectiveDays: number;
  effectiveWeeks: number;
}

export function getTechEffectiveResearch(
  item: TechItem,
  currentYear: number,
  difficulty?: DifficultyMode
): AheadOfTimePenaltyInfo {
  const diff = getDifficultyConfig(difficulty);
  const targetYear = item.year;
  const yearsAhead = Math.max(0, targetYear - currentYear);

  let multiplier = 1;
  let timeMultiplier = 1.0;

  if (yearsAhead === 1) {
    multiplier = 4;
    timeMultiplier = 1.5;
  } else if (yearsAhead === 2) {
    multiplier = 10;
    timeMultiplier = 2.0;
  } else if (yearsAhead === 3) {
    multiplier = 20;
    timeMultiplier = 2.5;
  } else if (yearsAhead >= 4) {
    multiplier = 20 + (yearsAhead - 3) * 15;
    timeMultiplier = Math.min(4.0, Number((2.5 + (yearsAhead - 3) * 0.5).toFixed(2)));
  }

  const baseCost =
    item.cost <= 0 ? 0 : Math.round((item.cost * diff.rdCostMult) / 500) * 500;
  const effectiveCost =
    baseCost <= 0 ? 0 : Math.round((baseCost * multiplier) / 500) * 500;

  const baseDays = item.weeks <= 0 ? 0 : Math.max(14, Math.round(item.weeks * 7));
  const effectiveDays =
    baseDays <= 0 ? 0 : Math.max(14, Math.round(baseDays * timeMultiplier));
  const effectiveWeeks =
    effectiveDays <= 0 ? 0 : Math.max(1, Math.ceil(effectiveDays / 7));

  return {
    targetYear,
    yearsAhead,
    isAhead: yearsAhead > 0,
    multiplier,
    timeMultiplier,
    baseCost,
    effectiveCost,
    baseDays,
    effectiveDays,
    effectiveWeeks,
  };
}

/**
 * Calculates pre-launch Silicon Errata Risk (0% - 40%).
 * Conservative clocks + mature nodes = near-0% risk.
 * Rushed bleeding-edge low-maturity nodes pushed into OC / thermal danger = 25% - 35%+ risk.
 */
export function calculateErrataRisk(
  clockRatio: number,
  thermalStatus: ThermalStatus,
  nodeMaturity: number,
  difficulty?: DifficultyMode
): number {
  const diff = getDifficultyConfig(difficulty);
  let risk = 0;

  // Pushing into top 20% of clock envelope (0.80 -> 1.35) adds non-linear errata risk
  if (clockRatio > 0.82) {
    const push = clockRatio - 0.82;
    risk += Math.pow(push / 0.35, 1.55) * 14.5;
  }

  // Low process node maturity (< 60%) increases silicon lithography fault probability
  if (nodeMaturity < 65) {
    const immaturity = (65 - nodeMaturity) / 50; // 0..1 at maturity 15%
    risk += immaturity * 11.5;
  }

  // Thermal envelope strain
  if (thermalStatus === 'hot') risk += 5.5;
  else if (thermalStatus === 'critical') risk += 12.5;
  else if (thermalStatus === 'warm' && clockRatio > 0.92) risk += 1.5;

  // Conservative engineering reward: cool & under 85% safe clock & mature node -> 0%
  if (thermalStatus === 'cool' && clockRatio <= 0.85 && nodeMaturity >= 55) {
    risk = 0;
  }

  const scaled = Math.round(risk * diff.errataRiskMult);
  return Math.max(0, Math.min(42, scaled));
}

export function getAwardTierFromScore(score: number): AwardTier {
  if (score >= 9.0) return 'platinum';
  if (score >= 8.0) return 'gold';
  if (score >= 7.0) return 'silver';
  if (score >= 6.0) return 'bronze';
  return 'none';
}

interface ErrataScenarioTemplate {
  bugType: ErrataBugType;
  classes: HardwareClass[];
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
}

const ERRATA_SCENARIOS: ErrataScenarioTemplate[] = [
  {
    bugType: 'fpu_precision',
    classes: ['cpu'],
    titleRu: 'Ошибка вычислений с плавающей точкой',
    titleEn: 'Floating-Point Division Errata',
    descRu:
      'Инженеры выявили дефект таблицы деления FPU — при редких научных расчётах чип выдаёт неверный 5-й знак после запятой.',
    descEn:
      'Researchers discovered a lookup-table flaw in the FPU divider causing subtle precision errors in scientific workloads.',
  },
  {
    bugType: 'l3_degradation',
    classes: ['cpu', 'soc'],
    titleRu: 'Деградация L3-кэша под нагрузкой',
    titleEn: 'L3 Cache Coherence Degradation',
    descRu:
      'Под длительной многопоточной нагрузкой ячейки SRAM теряют когерентность, вызывая внезапные зависания систем.',
    descEn:
      'Sustained multi-threaded bursts trigger SRAM coherence faults in the shared cache, causing sporadic system freezes.',
  },
  {
    bugType: 'imc_overheat',
    classes: ['cpu', 'gpu', 'soc'],
    titleRu: 'Перегрев контроллера памяти',
    titleEn: 'Memory Controller Thermal Runaway',
    descRu:
      'Утечка тока в блоке I/O приводит к локальному перегреву шин памяти и ошибкам передачи данных на высоких частотах.',
    descEn:
      'Current leakage inside the memory controller creates localized hotspots and bus corruption at peak boost clocks.',
  },
  {
    bugType: 'branch_predictor',
    classes: ['cpu', 'soc'],
    titleRu: 'Уязвимость предсказателя переходов',
    titleEn: 'Speculative Branch Predictor Flaw',
    descRu:
      'Спекулятивное выполнение инструкций позволяет сторонним программам считывать защищённые области кэша.',
    descEn:
      'Speculative execution pipelines leak protected cache lines across privilege boundaries under adversarial code.',
  },
  {
    bugType: 'shader_hang',
    classes: ['gpu'],
    titleRu: 'Зависание шейдерного конвейера',
    titleEn: 'Shader Pipeline Deadlock',
    descRu:
      'В сложных 3D-сценах блоки планировщика SIMD впадают в клинч, вызывая артефакты и сброс видеодрайвера.',
    descEn:
      'Heavy 3D geometry loads trigger a scheduler deadlock across SIMD arrays, causing visual artifacts and driver resets.',
  },
  {
    bugType: 'tensor_overflow',
    classes: ['ai'],
    titleRu: 'Сбой тензорного аккумулятора FP16',
    titleEn: 'FP16 Tensor Accumulator Overflow',
    descRu:
      'При обучении крупных моделей в дата-центрах часть матричных блоков искажает градиенты из-за сбоя синхронизации HBM.',
    descEn:
      'Large-scale datacenter training runs suffer silent gradient corruption caused by HBM-to-matrix clock skew.',
  },
];

export function calculateRecallCost(cpu: ActiveCpu, currentYear: number): number {
  const eraMin = Math.round(35_000 * Math.pow(1.07, Math.max(0, currentYear - STARTING_YEAR)));
  const unitLiability = Math.round(Math.max(100, cpu.totalUnits) * Math.max(14, cpu.unitCost * 0.42));
  return Math.max(eraMin, Math.round(unitLiability / 1_000) * 1_000);
}

export function createErrataAlertForCpu(
  cpu: ActiveCpu,
  currentWeek: number,
  currentYear: number
): ActiveErrataAlert {
  const hwClass: HardwareClass = cpu.hardwareClass ?? 'cpu';
  const eligible = ERRATA_SCENARIOS.filter((s) => s.classes.includes(hwClass));
  const pool = eligible.length > 0 ? eligible : ERRATA_SCENARIOS;
  const seed = Math.abs(currentWeek * 17 + cpu.name.length * 13 + cpu.clockMhz);
  const template = pool[seed % pool.length];

  return {
    id: `errata_${cpu.id}_${currentWeek}`,
    cpuId: cpu.id,
    cpuName: cpu.name,
    hardwareClass: hwClass,
    bugType: template.bugType,
    titleRu: template.titleRu,
    titleEn: template.titleEn,
    descRu: template.descRu,
    descEn: template.descEn,
    recallCost: calculateRecallCost(cpu, currentYear),
    triggeredWeek: currentWeek,
  };
}

/**
 * Corporate Market Capitalization (Valuation) for the Player & all 8 AI Corporations.
 * Based on annualized revenue, cash reserves (or estimated AI warchest), market share & tech tier.
 */
export const IPO_MIN_VALUATION = 5_000_000;

export function getCompetitorLegacyPrefix(compId: CompetitorId): string {
  switch (compId) {
    case 'intellix':
      return 'IX';
    case 'amcore':
      return 'AMZ';
    case 'cyrixon':
      return 'CYX';
    case 'motologic':
      return 'MLP';
    case '3dforge':
      return 'VFX';
    case 'nvidium':
      return 'NVT';
    case 'qualtech':
      return 'QTS';
    case 'fruitsilicon':
      return 'FSM';
  }
}

export function computePlayerValuation(state: GameState): number {
  const annualizedRev =
    ((state.lastWeekFinance?.revenue ?? 0) +
      (state.lastWeekFinance?.royaltyIncome ?? 0) +
      (state.lastWeekFinance?.fabLeaseIncome ?? 0)) *
    48;
  const techFactor = 1 + state.unlockedTechIds.length * 0.065;
  const fabBonus = (state.foundry?.tier ?? 0) * 1_800_000;
  const hypeMult = 0.85 + (state.brandHype / 100) * 0.55;
  const sharePremium = state.playerMarketShare * 85_000 * Math.pow(1.07, Math.max(0, Math.floor(state.totalWeek / 48)));
  const netCash = Math.max(0, state.cash) - state.loans.reduce((s, l) => s + l.remaining, 0) * 0.45;

  const raw =
    netCash +
    annualizedRev * 2.2 * hypeMult +
    sharePremium * techFactor +
    fabBonus +
    state.unlockedTechIds.length * 45_000;

  return Math.max(150_000, Math.round(raw / 5_000) * 5_000);
}

export function computeCompetitorValuation(
  comp: CompetitorState,
  cpus: ActiveCpu[],
  currentYear: number
): number {
  const years = Math.max(0, currentYear - STARTING_YEAR);
  const eraBase = Math.pow(1.085, years);
  const rivalActive = cpus.filter((c) => c.ownerId === comp.id && c.active);
  const weeklyRev = rivalActive.reduce((sum, c) => sum + c.weeklyRevenue, 0);
  const annualizedRev = weeklyRev * 48;

  const nodeTechTier = Math.max(1, comp.nodeIndex + 1);
  const techValue =
    (nodeTechTier * 180_000 + (comp.archIndex + 1) * 120_000) * eraBase;
  const shareValue = comp.marketShare * 95_000 * eraBase;
  const hypeMult = 0.85 + (comp.brandHype / 100) * 0.5;

  // Floor valuation scales cleanly with era so early rivals are acquirable mid-game (~$4M-$18M)
  // while late-game titans (Nvidium, FruitSilicon) command massive strategic buyouts
  const specialtyMult =
    comp.id === 'nvidium' || comp.id === 'fruitsilicon'
      ? 1.35
      : comp.id === 'intellix'
      ? 1.2
      : comp.id === 'cyrixon'
      ? 0.72
      : 0.95;

  const raw =
    (annualizedRev * 1.85 * hypeMult + shareValue + techValue) * specialtyMult;

  const minFloor = Math.round(950_000 * eraBase * specialtyMult);
  return Math.max(minFloor, Math.round(raw / 10_000) * 10_000);
}

/**
 * Cost to buy a 25% equity stake in an active competitor (includes 15% M&A control premium).
 */
export function getStake25Cost(valuation: number): number {
  return Math.max(250_000, Math.round((valuation * 0.25 * 1.15) / 5_000) * 5_000);
}

/**
 * Cost to buy out all remaining unowned equity and immediately acquire the competitor.
 */
export function getFullBuyoutCost(
  valuation: number,
  currentOwnershipPct: number
): number {
  const remainingFraction = Math.max(0, (100 - currentOwnershipPct) / 100);
  if (remainingFraction <= 0) return 0;
  return Math.max(
    250_000,
    Math.round((valuation * remainingFraction * 1.2) / 5_000) * 5_000
  );
}

/**
 * Returns tech IDs that a competitor currently possesses (based on node/arch/cores/cache/focus)
 * which the player has not unlocked yet—awarded instantly upon M&A acquisition!
 */
export function getCompetitorTransferableTechIds(
  comp: CompetitorState,
  playerUnlocked: string[]
): string[] {
  const owned = new Set(playerUnlocked);
  const gained: string[] = [];

  const grant = (id: string | undefined) => {
    if (id && !owned.has(id) && !gained.includes(id)) {
      gained.push(id);
    }
  };

  // All process nodes up to competitor's current nodeIndex
  for (let i = 0; i <= Math.min(comp.nodeIndex, NODES_LIST.length - 1); i++) {
    grant(NODES_LIST[i]?.id);
  }

  // Specialty classes & signature topologies
  if (comp.focusClasses.includes('gpu')) {
    grant('class_gpu');
    grant('topo_simd');
  }
  if (comp.focusClasses.includes('soc')) {
    grant('class_soc');
    grant('topo_hybrid');
  }
  if (comp.focusClasses.includes('ai')) {
    grant('class_ai');
    grant('topo_tensor_hbm');
  }
  if (comp.id === 'amcore' && comp.nodeIndex >= 6) {
    grant('topo_chiplet');
  }

  return gained;
}
