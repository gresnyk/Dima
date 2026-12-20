import type { WaferStats } from './types';

export type DieOutcome = 'perfect' | 'binnable' | 'scrap';

export interface VisualWaferDie {
  x: number; // normalized -1..1 wafer coordinates (left)
  y: number; // normalized -1..1 wafer coordinates (top)
  w: number;
  h: number;
  status: DieOutcome;
}

/**
 * Wafer diameter scales historically as smaller lithography nodes unlock:
 * 3000nm - 800nm: 100mm (4-inch)
 * 350nm - 65nm:   200mm (8-inch)
 * 28nm - 3nm:     300mm (12-inch)
 */
export function getWaferDiameterMm(nodeNm: number): number {
  if (nodeNm >= 800) return 100;
  if (nodeNm >= 65) return 200;
  return 300;
}

/**
 * Exact mathematical count of rectangular dies packed inside a circular wafer
 * with edge exclusion and scribe-line kerf.
 */
export function countDiesOnWafer(
  dieSizeMm2: number,
  waferDiameterMm: number
): number {
  const safeDieArea = Math.max(12, dieSizeMm2);
  // Slight rectangular 1.15:1 aspect ratio realistic for CPUs
  const dieH = Math.sqrt(safeDieArea / 1.15);
  const dieW = dieH * 1.15;
  const kerf = 0.35;
  const stepX = dieW + kerf;
  const stepY = dieH + kerf;

  const usableR = waferDiameterMm / 2 - 3.0;
  const usableR2 = usableR * usableR;

  const maxCols = Math.ceil(waferDiameterMm / stepX) + 1;
  const maxRows = Math.ceil(waferDiameterMm / stepY) + 1;

  let count = 0;
  for (let row = -maxRows; row <= maxRows; row++) {
    const cy = row * stepY;
    for (let col = -maxCols; col <= maxCols; col++) {
      const cx = col * stepX;
      // Check all 4 corners fit inside usable wafer radius
      const hw = dieW / 2;
      const hh = dieH / 2;
      const c1 = (cx - hw) * (cx - hw) + (cy - hh) * (cy - hh) <= usableR2;
      const c2 = (cx + hw) * (cx + hw) + (cy - hh) * (cy - hh) <= usableR2;
      const c3 = (cx - hw) * (cx - hw) + (cy + hh) * (cy + hh) <= usableR2;
      const c4 = (cx + hw) * (cx + hw) + (cy + hh) * (cy + hh) <= usableR2;
      if (c1 && c2 && c3 && c4) {
        count++;
      }
    }
  }

  return Math.max(4, count);
}

/**
 * Computes full wafer economics & yield split (perfect / binnable / scrap).
 */
export function calculateWaferStats(
  dieSizeMm2: number,
  nodeNm: number,
  perfectPct: number,
  binnablePct: number,
  waferCostFactor: number
): WaferStats {
  const waferDiameterMm = getWaferDiameterMm(nodeNm);
  const totalDies = countDiesOnWafer(dieSizeMm2, waferDiameterMm);

  const clampedPerfect = Math.max(5, Math.min(96, Math.round(perfectPct)));
  const clampedBinnable = Math.max(
    0,
    Math.min(95 - clampedPerfect, Math.round(binnablePct))
  );
  const scrapPct = Math.max(0, 100 - clampedPerfect - clampedBinnable);

  const perfectDies = Math.max(1, Math.round((totalDies * clampedPerfect) / 100));
  const binnableDies = Math.min(
    totalDies - perfectDies,
    Math.round((totalDies * clampedBinnable) / 100)
  );
  const scrapDies = Math.max(0, totalDies - perfectDies - binnableDies);

  // Total wafer fabrication cost scales with wafer area and process node cost
  const waferAreaMm2 = Math.PI * (waferDiameterMm / 2) * (waferDiameterMm / 2);
  const totalWaferFabCost = waferAreaMm2 * waferCostFactor * 0.92;
  const workingDies = Math.max(1, perfectDies + binnableDies * 0.55);
  const effectiveCostPerWorkingDie = Math.max(
    4,
    Math.round(totalWaferFabCost / workingDies)
  );

  return {
    waferDiameterMm,
    totalDies,
    perfectDies,
    binnableDies,
    scrapDies,
    perfectPct: clampedPerfect,
    binnablePct: clampedBinnable,
    scrapPct,
    effectiveCostPerWorkingDie,
  };
}

/**
 * Deterministic hash in [0, 1) for stable wafer visual rendering.
 */
function deterministicHash(col: number, row: number, seed: number): number {
  let n = Math.imul(col + 37, 374761393) + Math.imul(row + 91, 668265263) + Math.imul(seed + 13, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return ((n >>> 0) % 10000) / 10000;
}

/**
 * Generates deterministic packed SVG die rectangles inside unit circle [-1, 1]
 * matching exact Perfect / Binnable / Scrap proportions with realistic radial edge-defect bias.
 */
export function buildVisualWaferLayout(
  dieSizeMm2: number,
  waferDiameterMm: number,
  perfectPct: number,
  binnablePct: number,
  seed = 1
): VisualWaferDie[] {
  const safeDieArea = Math.max(12, dieSizeMm2);
  let dieH = Math.sqrt(safeDieArea / 1.15);
  let dieW = dieH * 1.15;

  // Keep visual grid crisp & fast on mobile (cap rendered cells around ~240 dies for giant 300mm wafers with tiny dies)
  const rawCount = countDiesOnWafer(safeDieArea, waferDiameterMm);
  if (rawCount > 240) {
    const scaleUp = Math.sqrt(rawCount / 220);
    dieW *= scaleUp;
    dieH *= scaleUp;
  }

  const kerf = Math.max(0.35, dieH * 0.08);
  const stepX = dieW + kerf;
  const stepY = dieH + kerf;
  const radius = waferDiameterMm / 2;
  const usableR = radius - Math.max(2.5, radius * 0.04);
  const usableR2 = usableR * usableR;

  const maxCols = Math.ceil(waferDiameterMm / stepX) + 1;
  const maxRows = Math.ceil(waferDiameterMm / stepY) + 1;

  interface CandidateDie {
    x: number;
    y: number;
    w: number;
    h: number;
    defectScore: number; // higher = more likely to be scrap/amber
  }

  const candidates: CandidateDie[] = [];

  for (let row = -maxRows; row <= maxRows; row++) {
    const cy = row * stepY;
    for (let col = -maxCols; col <= maxCols; col++) {
      const cx = col * stepX;
      const hw = dieW / 2;
      const hh = dieH / 2;
      const c1 = (cx - hw) * (cx - hw) + (cy - hh) * (cy - hh) <= usableR2;
      const c2 = (cx + hw) * (cx + hw) + (cy - hh) * (cy - hh) <= usableR2;
      const c3 = (cx - hw) * (cx - hw) + (cy + hh) * (cy + hh) <= usableR2;
      const c4 = (cx + hw) * (cx + hw) + (cy + hh) * (cy + hh) <= usableR2;
      if (c1 && c2 && c3 && c4) {
        const distNorm = Math.sqrt(cx * cx + cy * cy) / radius; // 0 center .. 1 edge
        const rnd = deterministicHash(col, row, seed);
        // Real fabs have slightly more defects near wafer rim + random point defects
        const defectScore = rnd * 0.72 + distNorm * distNorm * 0.28;
        candidates.push({
          x: (cx - hw) / radius,
          y: (cy - hh) / radius,
          w: dieW / radius,
          h: dieH / radius,
          defectScore,
        });
      }
    }
  }

  // Sort by defectScore ascending: cleanest dies are perfect, middle are binnable, highest are scrap
  const sorted = [...candidates].sort((a, b) => a.defectScore - b.defectScore);
  const total = sorted.length;
  const perfectTarget = Math.round((total * Math.max(0, Math.min(100, perfectPct))) / 100);
  const binnableTarget = Math.round((total * Math.max(0, Math.min(100 - perfectPct, binnablePct))) / 100);

  return sorted.map((die, idx) => {
    let status: DieOutcome = 'scrap';
    if (idx < perfectTarget) {
      status = 'perfect';
    } else if (idx < perfectTarget + binnableTarget) {
      status = 'binnable';
    }
    return {
      x: die.x,
      y: die.y,
      w: die.w,
      h: die.h,
      status,
    };
  });
}
