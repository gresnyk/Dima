import type { FoundryState, FoundryTier } from './types';

export interface FoundryTierSpec {
  tier: FoundryTier;
  nameRu: string;
  nameEn: string;
  subtitleRu: string;
  subtitleEn: string;
  upgradeCost: number;
  waferCostDiscountPct: number; // 0, 25, 38, 48, 55
  maturitySpeedMult: number; // 1.0 when fabless, 1.5 when owning any fab
  shortageImmune: boolean;
  weeklyCapacityUnits: number; // Nominal weekly chip output capacity before spare leasing drops to 0
  weeklyUpkeep: number; // Fixed facility operating cost per week
  maxWeeklyLeaseIncome: number; // Passive income when 100% spare capacity is leased out
  minYearHint: number;
}

export const FOUNDRY_TIERS: FoundryTierSpec[] = [
  {
    tier: 0,
    nameRu: 'Без фабрики (Fabless)',
    nameEn: 'Fabless (FoundryCo)',
    subtitleRu: 'Заказ пластин у внешнего подрядчика FoundryCo со стандартной наценкой.',
    subtitleEn: 'Order wafers from external FoundryCo with standard markup and shortage risk.',
    upgradeCost: 0,
    waferCostDiscountPct: 0,
    maturitySpeedMult: 1.0,
    shortageImmune: false,
    weeklyCapacityUnits: 0,
    weeklyUpkeep: 0,
    maxWeeklyLeaseIncome: 0,
    minYearHint: 1978,
  },
  {
    tier: 1,
    nameRu: 'Ур. 1: Пилотная фабрика',
    nameEn: 'Tier 1: Pilot Fab',
    subtitleRu: 'Собственная линия литографии. Снижает цену пластин и защищает от дефицита.',
    subtitleEn: 'In-house pilot lithography line. Cuts wafer costs and shields from shortages.',
    upgradeCost: 650_000,
    waferCostDiscountPct: 22,
    maturitySpeedMult: 1.5,
    shortageImmune: true,
    weeklyCapacityUnits: 6_500,
    weeklyUpkeep: 5_200,
    maxWeeklyLeaseIncome: 6_000,
    minYearHint: 1982,
  },
  {
    tier: 2,
    nameRu: 'Ур. 2: Серийная фабрика',
    nameEn: 'Tier 2: Mass Fab',
    subtitleRu: 'Крупносерийное производство на 200мм пластинах с глубокой экономией.',
    subtitleEn: 'High-volume 200mm wafer fabrication with deep unit cost reductions.',
    upgradeCost: 3_200_000,
    waferCostDiscountPct: 34,
    maturitySpeedMult: 1.5,
    shortageImmune: true,
    weeklyCapacityUnits: 26_000,
    weeklyUpkeep: 18_500,
    maxWeeklyLeaseIncome: 21_500,
    minYearHint: 1994,
  },
  {
    tier: 3,
    nameRu: 'Ур. 3: Мегафабрика EUV',
    nameEn: 'Tier 3: EUV Megafab',
    subtitleRu: 'Ультрафиолетовая литография 300мм для флагманских CPU, GPU и SoC.',
    subtitleEn: 'Extreme ultraviolet 300mm cleanroom lines for flagship CPUs, GPUs & SoCs.',
    upgradeCost: 14_500_000,
    waferCostDiscountPct: 44,
    maturitySpeedMult: 1.5,
    shortageImmune: true,
    weeklyCapacityUnits: 85_000,
    weeklyUpkeep: 56_000,
    maxWeeklyLeaseIncome: 65_000,
    minYearHint: 2008,
  },
  {
    tier: 4,
    nameRu: 'Ур. 4: Квантовая Гигафабрика',
    nameEn: 'Tier 4: Quantum-Ready GigaFab',
    subtitleRu: 'Автономный гигакомплекс мирового класса с минимальной себестоимостью кремния.',
    subtitleEn: 'Autonomous global-scale silicon megacomplex with unmatched wafer economics.',
    upgradeCost: 58_000_000,
    waferCostDiscountPct: 52,
    maturitySpeedMult: 1.5,
    shortageImmune: true,
    weeklyCapacityUnits: 260_000,
    weeklyUpkeep: 165_000,
    maxWeeklyLeaseIncome: 192_000,
    minYearHint: 2018,
  },
];

export function getFoundrySpec(tier: FoundryTier | undefined): FoundryTierSpec {
  const safeTier = (tier ?? 0) as FoundryTier;
  return FOUNDRY_TIERS[safeTier] ?? FOUNDRY_TIERS[0];
}

export function getNextFoundrySpec(
  tier: FoundryTier | undefined
): FoundryTierSpec | null {
  const safeTier = tier ?? 0;
  if (safeTier >= 4) return null;
  return FOUNDRY_TIERS[safeTier + 1] ?? null;
}

/**
 * Computes effective wafer cost multiplier after applying in-house Foundry discount
 * and Global Chip Shortage immunity (if foundry tier >= 1, surcharge > 1.0 is ignored,
 * while favorable wafer price drops < 1.0 still benefit the player!).
 */
export function getEffectiveWaferCostMult(
  foundry: FoundryState | undefined,
  eventWaferCostMult: number
): number {
  const spec = getFoundrySpec(foundry?.tier);
  const eventMult = spec.shortageImmune
    ? Math.min(1.0, eventWaferCostMult)
    : eventWaferCostMult;
  const discountMult = 1 - spec.waferCostDiscountPct / 100;
  return Number(Math.max(0.35, eventMult * discountMult).toFixed(3));
}

export function computeFoundryUtilization(
  foundry: FoundryState | undefined,
  playerWeeklyUnits: number
): {
  utilizationPct: number;
  sparePct: number;
  weeklyLeaseIncome: number;
  weeklyUpkeep: number;
} {
  const spec = getFoundrySpec(foundry?.tier);
  if (spec.tier === 0 || spec.weeklyCapacityUnits <= 0) {
    return {
      utilizationPct: 0,
      sparePct: 0,
      weeklyLeaseIncome: 0,
      weeklyUpkeep: 0,
    };
  }

  const rawUtil = (playerWeeklyUnits / spec.weeklyCapacityUnits) * 100;
  const utilizationPct = Math.round(Math.max(0, Math.min(100, rawUtil)));
  const sparePct = Math.max(0, 100 - utilizationPct);

  // Lease spare lines realistically capped at upkeep + modest ~16% margin
  const leaseCap = Math.min(
    spec.maxWeeklyLeaseIncome,
    Math.round(spec.weeklyUpkeep * 1.18)
  );
  const weeklyLeaseIncome =
    foundry?.leaseSpareCapacity && sparePct > 0
      ? Math.round(leaseCap * (sparePct / 100))
      : 0;

  return {
    utilizationPct,
    sparePct,
    weeklyLeaseIncome,
    weeklyUpkeep: spec.weeklyUpkeep,
  };
}
