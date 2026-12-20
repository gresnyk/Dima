import type { ActiveCpu, GameState } from './types';
import { STARTING_YEAR, TECH_BY_ID } from './techData';
import { getClassTdpTolerance, getYearFromWeek } from './simulation';

export type FacilityTier = 1 | 2 | 3 | 4;
export type ChipPackageEra = 'classic' | 'golden' | 'modern';
export type CpuHealthStatus = 'strong' | 'warning' | 'loss';

/**
 * Returns the smallest unlocked process node in nanometers (defaults to 3000nm).
 */
export function getBestUnlockedNodeNm(unlockedTechIds: string[]): number {
  let smallest = 3000;
  for (const id of unlockedTechIds) {
    const tech = TECH_BY_ID[id];
    if (tech && tech.category === 'node' && typeof tech.nm === 'number') {
      if (tech.nm < smallest) {
        smallest = tech.nm;
      }
    }
  }
  return smallest;
}

/**
 * Determines the visual facility tier (1..4) from unlocked node, cash reserves, and era year.
 * Tier 1: Starter Garage Lab (1978, 3000nm)
 * Tier 2: R&D Engineering Studio (<= 800nm OR >= $400k OR >= 1984)
 * Tier 3: Photolithography Cleanroom (<= 130nm OR >= $1.5M OR >= 1998)
 * Tier 4: Futuristic Silicon Campus (<= 14nm OR >= $10M OR >= 2014)
 */
export function getFacilityTier(state: GameState): FacilityTier {
  const bestNm = getBestUnlockedNodeNm(state.unlockedTechIds);
  const year = getYearFromWeek(state.totalWeek);
  const peakCash = Math.max(
    state.cash,
    state.totalRevenueAllTime * 0.45
  );

  if (bestNm <= 14 || peakCash >= 10_000_000 || year >= 2014) {
    return 4;
  }
  if (bestNm <= 130 || peakCash >= 1_500_000 || year >= 1998) {
    return 3;
  }
  if (bestNm <= 800 || peakCash >= 400_000 || year >= 1984) {
    return 2;
  }
  return 1;
}

/**
 * Era TDP tolerance mirrors simulation demand thermal threshold for CPUs.
 */
export function getEraTdpTolerance(year: number): number {
  return 25 + Math.max(0, year - STARTING_YEAR) * 3.8;
}

/**
 * Returns true if any active player chip exceeds safe thermal tolerance for its hardware class.
 */
export function hasOverheatingCpu(state: GameState): boolean {
  const year = getYearFromWeek(state.totalWeek);
  return state.cpus.some((cpu) => {
    if (cpu.ownerId !== 'player' || !cpu.active) return false;
    const tolerance = getClassTdpTolerance(cpu.hardwareClass ?? 'cpu', year);
    return cpu.tdpWatts > tolerance;
  });
}

/**
 * Computes live hardware micro-LED status for a chip card:
 * - 'loss': losing money or stalled sales after initial launch
 * - 'warning': overheating TDP or aging silicon (> 56 weeks)
 * - 'strong': healthy sales & profitable
 */
export function getCpuHealthStatus(
  cpu: ActiveCpu,
  currentWeek: number,
  currentYear: number
): CpuHealthStatus {
  const ageWeeks = Math.max(0, currentWeek - cpu.releaseWeek);
  if (cpu.weeklyProfit < 0) {
    return 'loss';
  }
  if (ageWeeks >= 2 && cpu.weeklyUnits <= 5) {
    return 'loss';
  }
  const tolerance = getClassTdpTolerance(cpu.hardwareClass ?? 'cpu', currentYear);
  if (cpu.tdpWatts > tolerance || ageWeeks > 56 || cpu.reviewScore < 5.0) {
    return 'warning';
  }
  return 'strong';
}

/**
 * Maps a CPU's process node (nm) to its physical hardware package era:
 * - classic: >= 1000nm (Ceramic DIP / PLCC with metallic leads)
 * - golden: 180nm - 999nm (Purple/brown ceramic PGA with gold cap)
 * - modern: < 180nm (PCB substrate with SMD caps + brushed metal IHS)
 */
export function getChipPackageEra(nodeNm: number): ChipPackageEra {
  if (nodeNm >= 1000) return 'classic';
  if (nodeNm >= 180) return 'golden';
  return 'modern';
}
