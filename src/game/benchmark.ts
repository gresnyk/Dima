import {
  getClassBenchmarkScore,
  getClassEraBasePrice,
  getClassTdpTolerance,
} from './simulation';
import { NODES_LIST, TECH_BY_ID } from './techData';
import type {
  ActiveCpu,
  CalculatedCpuSpecs,
  CpuDesignInput,
  DieTopology,
  HardwareClass,
  SubstrateColorway,
} from './types';

export type BenchmarkVerdict = 'hit' | 'overheat' | 'solid' | 'overpriced';

export type DuelMetricId = 'primary' | 'throughput' | 'efficiency' | 'value';

export interface DuelOpponent {
  isEraReference: boolean;
  name: string;
  ownerName: string;
  hardwareClass: HardwareClass;
  topology: DieTopology;
  substrateColorway: SubstrateColorway;
  nodeNm: number;
  cores: number;
  clockMhz: number;
  tdpWatts: number;
  retailPrice: number;
  singleCoreScore: number;
  multiCoreScore: number;
  shaderUnits?: number;
  tensorCores?: number;
  hbmStacks?: number;
}

export interface BurnInSample {
  /** Normalized progress 0..1 */
  progress: number;
  /** Temperature in Celsius (starts at 35°C) */
  tempC: number;
  /** Effective sustained clock / stability percentage (0..100%) */
  clockPct: number;
  /** True once thermal throttling engages */
  throttled: boolean;
}

export interface DuelMetricComparison {
  id: DuelMetricId;
  playerValue: number;
  rivalValue: number;
  /** Positive means player beats rival by +X%, negative means behind by -X% */
  diffPct: number;
  /** Normalized 0..100 visual bar length */
  playerBarPct: number;
  rivalBarPct: number;
}

export interface BenchmarkReport {
  playerName: string;
  hardwareClass: HardwareClass;
  topology: DieTopology;
  substrateColorway: SubstrateColorway;
  nodeNm: number;
  cores: number;
  clockMhz: number;
  tdpWatts: number;
  retailPrice: number;
  shaderUnits?: number;
  tensorCores?: number;
  hbmStacks?: number;
  opponent: DuelOpponent;
  willThrottle: boolean;
  throttleAtProgress: number;
  peakTempC: number;
  minClockPct: number;
  samples: BurnInSample[];
  metrics: DuelMetricComparison[];
  verdict: BenchmarkVerdict;
  winsCount: number;
}

/**
 * Automatically picks the strongest active AI competitor chip in the same Hardware Class
 * & closest retail price bracket. Falls back to an Era Reference chip if none exist yet.
 */
export function pickDuelOpponent(
  design: CpuDesignInput,
  allCpus: ActiveCpu[],
  currentYear: number
): DuelOpponent {
  const hwClass: HardwareClass = design.hardwareClass ?? 'cpu';
  const rivalCandidates = allCpus.filter(
    (c) =>
      c.ownerId !== 'player' &&
      c.active &&
      (c.hardwareClass ?? 'cpu') === hwClass
  );

  if (rivalCandidates.length > 0) {
    const targetPrice = Math.max(10, design.retailPrice);
    // Prioritize closest price bracket while favoring stronger flagship rivals
    const ranked = [...rivalCandidates].sort((a, b) => {
      const priceDistA = Math.abs(Math.log(Math.max(10, a.retailPrice) / targetPrice));
      const priceDistB = Math.abs(Math.log(Math.max(10, b.retailPrice) / targetPrice));
      // Combine price proximity (primary) with performance clout (secondary)
      const scoreA = priceDistA * 1.4 - Math.log10(Math.max(10, a.multiCoreScore)) * 0.25;
      const scoreB = priceDistB * 1.4 - Math.log10(Math.max(10, b.multiCoreScore)) * 0.25;
      return scoreA - scoreB;
    });
    const best = ranked[0];
    return {
      isEraReference: false,
      name: best.name,
      ownerName: best.ownerName,
      hardwareClass: best.hardwareClass ?? hwClass,
      topology: best.topology ?? 'monolithic',
      substrateColorway: best.substrateColorway ?? 'cobalt',
      nodeNm: best.nodeNm,
      cores: best.cores,
      clockMhz: best.clockMhz,
      tdpWatts: best.tdpWatts,
      retailPrice: best.retailPrice,
      singleCoreScore: best.singleCoreScore,
      multiCoreScore: best.multiCoreScore,
      shaderUnits: best.shaderUnits,
      tensorCores: best.tensorCores,
      hbmStacks: best.hbmStacks,
    };
  }

  // Fallback: Era Reference Silicon for the selected class
  const bench = getClassBenchmarkScore(hwClass, currentYear);
  const eraPrice = getClassEraBasePrice(hwClass, currentYear);
  const tdpRef = Math.round(getClassTdpTolerance(hwClass, currentYear) * 0.72);
  const eraNode =
    [...NODES_LIST].reverse().find((n) => n.year <= currentYear) ?? NODES_LIST[0];

  const refSingle = Math.max(12, Math.round(bench * (hwClass === 'ai' ? 0.22 : 0.48)));
  return {
    isEraReference: true,
    name: `${hwClass.toUpperCase()} Ref-${currentYear}`,
    ownerName: 'IEEE Lab',
    hardwareClass: hwClass,
    topology:
      hwClass === 'gpu'
        ? 'simd_array'
        : hwClass === 'ai'
        ? 'tensor_hbm'
        : hwClass === 'soc'
        ? 'hybrid'
        : 'monolithic',
    substrateColorway: 'cobalt',
    nodeNm: eraNode.nm ?? 3000,
    cores: hwClass === 'soc' ? 4 : 2,
    clockMhz: Math.round((eraNode.maxClockMhz ?? 10) * 0.88),
    tdpWatts: Math.max(4, tdpRef),
    retailPrice: eraPrice,
    singleCoreScore: refSingle,
    multiCoreScore: Math.max(refSingle, bench),
    shaderUnits: hwClass === 'gpu' ? 24 : undefined,
    tensorCores: hwClass === 'ai' ? 128 : undefined,
    hbmStacks: hwClass === 'ai' ? 4 : undefined,
  };
}

/**
 * Generates deterministic 100%-load thermal burn-in and effective clock stability curves.
 */
export function sampleBurnInCurves(
  design: CpuDesignInput,
  specs: CalculatedCpuSpecs,
  currentYear: number,
  steps = 40
): {
  samples: BurnInSample[];
  willThrottle: boolean;
  throttleAtProgress: number;
  peakTempC: number;
  minClockPct: number;
} {
  const hwClass: HardwareClass = design.hardwareClass ?? 'cpu';
  const tdpTolerance = Math.max(6, getClassTdpTolerance(hwClass, currentYear));
  const tdpPressure = specs.tdpWatts / tdpTolerance;
  const clockPressure = design.clockMhz / Math.max(1, specs.maxSafeClockMhz);

  // Target equilibrium temperature at 100% synthetic burn-in load
  let targetTempC = 54 + tdpPressure * 24 + Math.max(0, clockPressure - 0.85) * 42;
  if (specs.thermalStatus === 'cool') {
    targetTempC = Math.min(68, Math.max(52, targetTempC));
  } else if (specs.thermalStatus === 'warm') {
    targetTempC = Math.min(81, Math.max(67, targetTempC));
  } else if (specs.thermalStatus === 'hot') {
    targetTempC = Math.min(96, Math.max(85, targetTempC));
  } else {
    targetTempC = Math.min(109, Math.max(97, targetTempC));
  }

  const willThrottle =
    specs.thermalStatus === 'critical' ||
    (specs.thermalStatus === 'hot' && targetTempC >= 90);
  const throttleThresholdC = hwClass === 'soc' ? 84 : 90;
  const throttleDropPct =
    specs.thermalStatus === 'critical'
      ? Math.min(28, 16 + Math.round((targetTempC - 95) * 0.9))
      : willThrottle
      ? Math.min(14, 7 + Math.round((targetTempC - 88) * 0.7))
      : 0;

  const samples: BurnInSample[] = [];
  let throttleAtProgress = 1;
  let peakTempC = 35;
  let minClockPct = 100;

  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    // Fast initial thermal rise (1 - e^-4.2p) + subtle silicon load ripple
    const thermalCurve = 1 - Math.exp(-4.2 * p);
    const ripple = Math.sin(p * Math.PI * 6) * 0.75 * p;
    let tempC = 35 + (targetTempC - 35) * thermalCurve + ripple;

    let clockPct = 100 - Math.max(0, (clockPressure - 1.02) * 10) * p;
    let throttled = false;

    if (willThrottle && tempC >= throttleThresholdC) {
      throttled = true;
      if (throttleAtProgress === 1) {
        throttleAtProgress = p;
      }
      const overProgress = Math.min(1, (p - throttleAtProgress) / Math.max(0.12, 1 - throttleAtProgress));
      // Smooth sawtooth thermal protection drop
      const dip = throttleDropPct * (1 - Math.exp(-3.6 * overProgress));
      clockPct = Math.max(68, 100 - dip + Math.sin(overProgress * Math.PI * 5) * 1.4);
      // Slight temp clamp after throttling pulls back clocks
      tempC = Math.min(targetTempC, throttleThresholdC + (targetTempC - throttleThresholdC) * (0.45 + 0.55 * (1 - overProgress * 0.35)));
    }

    tempC = Number(tempC.toFixed(1));
    clockPct = Number(Math.max(64, Math.min(100, clockPct)).toFixed(1));
    if (tempC > peakTempC) peakTempC = tempC;
    if (clockPct < minClockPct) minClockPct = clockPct;

    samples.push({
      progress: p,
      tempC,
      clockPct,
      throttled,
    });
  }

  return {
    samples,
    willThrottle,
    throttleAtProgress,
    peakTempC: Math.round(peakTempC),
    minClockPct: Math.round(minClockPct),
  };
}

function makeComparison(
  id: DuelMetricId,
  playerValue: number,
  rivalValue: number
): DuelMetricComparison {
  const safeRival = Math.max(0.0001, rivalValue);
  const diffPct = Math.round(((playerValue - safeRival) / safeRival) * 100);
  const maxVal = Math.max(playerValue, safeRival, 0.0001);
  return {
    id,
    playerValue: Number(playerValue.toFixed(2)),
    rivalValue: Number(safeRival.toFixed(2)),
    diffPct,
    playerBarPct: Math.max(8, Math.round((playerValue / maxVal) * 100)),
    rivalBarPct: Math.max(8, Math.round((safeRival / maxVal) * 100)),
  };
}

/**
 * Computes the complete Stress-Test & Head-to-Head Benchmark Duel report
 * before the player commits development funds.
 */
export function computeBenchmarkDuel(
  design: CpuDesignInput,
  specs: CalculatedCpuSpecs,
  allCpus: ActiveCpu[],
  currentYear: number
): BenchmarkReport {
  const hwClass: HardwareClass = design.hardwareClass ?? 'cpu';
  const node = TECH_BY_ID[design.nodeId] ?? NODES_LIST[0];
  const playerName = `${design.series.trim() || 'SE'}-${design.model.trim() || 'X'}`;
  const opponent = pickDuelOpponent(design, allCpus, currentYear);
  const burnIn = sampleBurnInCurves(design, specs, currentYear);

  const playerPrimary = specs.singleCoreScore;
  const rivalPrimary = opponent.singleCoreScore;

  const playerThroughput = specs.multiCoreScore;
  const rivalThroughput = opponent.multiCoreScore;

  const playerEff = specs.multiCoreScore / Math.max(2, specs.tdpWatts);
  const rivalEff = opponent.multiCoreScore / Math.max(2, opponent.tdpWatts);

  const playerVal = (specs.multiCoreScore / Math.max(10, design.retailPrice)) * 100;
  const rivalVal = (opponent.multiCoreScore / Math.max(10, opponent.retailPrice)) * 100;

  const metrics: DuelMetricComparison[] = [
    makeComparison('primary', playerPrimary, rivalPrimary),
    makeComparison('throughput', playerThroughput, rivalThroughput),
    makeComparison('efficiency', playerEff, rivalEff),
    makeComparison('value', playerVal, rivalVal),
  ];

  const winsCount = metrics.filter((m) => m.diffPct >= 0).length;
  const valueDiff = metrics[3].diffPct;
  const throughputDiff = metrics[1].diffPct;

  let verdict: BenchmarkVerdict = 'solid';
  if (burnIn.willThrottle || specs.thermalStatus === 'critical') {
    verdict = 'overheat';
  } else if (
    specs.valueRating === 'overpriced' ||
    specs.valueRating === 'ripoff' ||
    valueDiff < -22
  ) {
    verdict = 'overpriced';
  } else if (winsCount >= 3 && throughputDiff >= 5 && valueDiff >= -5) {
    verdict = 'hit';
  } else {
    verdict = 'solid';
  }

  return {
    playerName,
    hardwareClass: hwClass,
    topology: design.topology ?? 'monolithic',
    substrateColorway: design.substrateColorway ?? 'emerald',
    nodeNm: node.nm ?? 3000,
    cores: design.cores,
    clockMhz: design.clockMhz,
    tdpWatts: specs.tdpWatts,
    retailPrice: design.retailPrice,
    shaderUnits: design.shaderUnits,
    tensorCores: design.tensorCores,
    hbmStacks: design.hbmStacks,
    opponent,
    willThrottle: burnIn.willThrottle,
    throttleAtProgress: burnIn.throttleAtProgress,
    peakTempC: burnIn.peakTempC,
    minClockPct: burnIn.minClockPct,
    samples: burnIn.samples,
    metrics,
    verdict,
    winsCount,
  };
}
