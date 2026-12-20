import { STARTING_YEAR } from './techData';
import type {
  ActiveCpu,
  CalculatedCpuSpecs,
  CpuDesignInput,
  HardwareClass,
  OemContract,
} from './types';

function localClassBenchmark(hardwareClass: HardwareClass, year: number): number {
  const yearsSince = Math.max(0, year - STARTING_YEAR);
  const cpuBench = Math.round(16 * Math.pow(1.175, yearsSince));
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

function localClassEraBasePrice(hardwareClass: HardwareClass, year: number): number {
  const yearsSince = Math.max(0, year - STARTING_YEAR);
  const cpuPrice = Math.round(115 + yearsSince * 7.5);
  switch (hardwareClass) {
    case 'gpu':
      return Math.round(cpuPrice * 1.55);
    case 'soc':
      return Math.max(48, Math.round(cpuPrice * 0.34));
    case 'ai':
      return Math.max(4_500, Math.round(cpuPrice * 24));
    default:
      return cpuPrice;
  }
}

function localClassTdpTolerance(hardwareClass: HardwareClass, year: number): number {
  switch (hardwareClass) {
    case 'soc':
      return 18;
    case 'gpu':
      return Math.min(360, 125 + Math.max(0, year - 1994) * 8);
    case 'ai':
      return Math.min(520, 320 + Math.max(0, year - 2017) * 18);
    default:
      return 25 + Math.max(0, year - STARTING_YEAR) * 3.8;
  }
}

interface OemContractTemplate {
  templateId: string;
  clientName: string;
  clientBadge: string; // 2-3 char emblem
  clientColor: string;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  requiredClass: HardwareClass;
  minYear: number;
  maxYear: number;
  perfMultiplier: number; // relative to class era benchmark
  tdpFactor: number; // relative to class TDP tolerance
  maxCostFactor: number; // relative to era base price
  deadlineWeeks: number;
  milestoneBonusMult: number;
  weeklyRoyaltyMult: number;
  royaltyWeeks: number;
}

export const OEM_CONTRACT_TEMPLATES: OemContractTemplate[] = [
  {
    templateId: 'oem_arcbox_cpu',
    clientName: 'ArcBox',
    clientBadge: 'AB',
    clientColor: '#22D3EE',
    titleRu: 'Портативный CPU ArcBox',
    titleEn: 'ArcBox Handheld CPU',
    descRu: 'Компактный и экономичный процессор для линейки карманных компьютеров и игровых терминалов.',
    descEn: 'Compact, cool-running processor for a next-gen portable computer and handheld line.',
    requiredClass: 'cpu',
    minYear: 1978,
    maxYear: 2002,
    perfMultiplier: 0.92,
    tdpFactor: 0.9,
    maxCostFactor: 0.72,
    deadlineWeeks: 36,
    milestoneBonusMult: 1.0,
    weeklyRoyaltyMult: 1.0,
    royaltyWeeks: 52,
  },
  {
    templateId: 'oem_novapc_cpu',
    clientName: 'NovaPC',
    clientBadge: 'NP',
    clientColor: '#38BDF8',
    titleRu: 'Офисный CPU NovaPC',
    titleEn: 'NovaPC Enterprise CPU',
    descRu: 'Надёжный настольный чип с высокой производительностью для корпоративных рабочих станций.',
    descEn: 'Reliable desktop silicon with strong compute for enterprise workstations.',
    requiredClass: 'cpu',
    minYear: 1982,
    maxYear: 2030,
    perfMultiplier: 1.12,
    tdpFactor: 1.05,
    maxCostFactor: 0.8,
    deadlineWeeks: 40,
    milestoneBonusMult: 1.35,
    weeklyRoyaltyMult: 1.25,
    royaltyWeeks: 56,
  },
  {
    templateId: 'oem_gamestation_apu',
    clientName: 'GameStation',
    clientBadge: 'GS',
    clientColor: '#818CF8',
    titleRu: 'Консольный чип GameStation',
    titleEn: 'GameStation Console APU',
    descRu: 'Заказной кристалл для домашней игровой консоли нового поколения с жёстким контролем себестоимости.',
    descEn: 'Custom silicon for a flagship living-room game console with strict unit-cost targets.',
    requiredClass: 'cpu',
    minYear: 1990,
    maxYear: 2030,
    perfMultiplier: 1.18,
    tdpFactor: 1.1,
    maxCostFactor: 0.75,
    deadlineWeeks: 44,
    milestoneBonusMult: 1.6,
    weeklyRoyaltyMult: 1.45,
    royaltyWeeks: 64,
  },
  {
    templateId: 'oem_vortex3d_gpu',
    clientName: 'GameStation',
    clientBadge: 'GS',
    clientColor: '#84CC16',
    titleRu: 'Графический чип GameStation Pro',
    titleEn: 'GameStation Pro Console GPU',
    descRu: 'Мощный видеоускоритель для 4K-консоли с высоким запасом шейдерных блоков.',
    descEn: 'High-throughput graphics processor powering a next-gen gaming console.',
    requiredClass: 'gpu',
    minYear: 1994,
    maxYear: 2030,
    perfMultiplier: 1.08,
    tdpFactor: 1.0,
    maxCostFactor: 0.78,
    deadlineWeeks: 42,
    milestoneBonusMult: 1.85,
    weeklyRoyaltyMult: 1.65,
    royaltyWeeks: 60,
  },
  {
    templateId: 'oem_hyperviz_gpu',
    clientName: 'CineRender',
    clientBadge: 'CR',
    clientColor: '#A3E635',
    titleRu: 'Студийный GPU CineRender',
    titleEn: 'CineRender Workstation GPU',
    descRu: 'Профессиональный видеочип для рендер-ферм и студий 3D-анимации.',
    descEn: 'Professional graphics accelerator built for 3D studios and render farms.',
    requiredClass: 'gpu',
    minYear: 2000,
    maxYear: 2030,
    perfMultiplier: 1.24,
    tdpFactor: 1.15,
    maxCostFactor: 0.9,
    deadlineWeeks: 44,
    milestoneBonusMult: 2.1,
    weeklyRoyaltyMult: 1.8,
    royaltyWeeks: 56,
  },
  {
    templateId: 'oem_pulsephone_soc',
    clientName: 'PulsePhone',
    clientBadge: 'PP',
    clientColor: '#A78BFA',
    titleRu: 'Флагманский SoC PulsePhone',
    titleEn: 'PulsePhone Flagship SoC',
    descRu: 'Сверхэкономичный мобильный чип для мирового бестселлера среди смартфонов (строгий TDP).',
    descEn: 'Ultra-efficient mobile SoC for a global flagship smartphone (strict thermal envelope).',
    requiredClass: 'soc',
    minYear: 2006,
    maxYear: 2030,
    perfMultiplier: 1.05,
    tdpFactor: 0.88,
    maxCostFactor: 0.92,
    deadlineWeeks: 40,
    milestoneBonusMult: 2.0,
    weeklyRoyaltyMult: 2.15,
    royaltyWeeks: 64,
  },
  {
    templateId: 'oem_aerotab_soc',
    clientName: 'AeroTab',
    clientBadge: 'AT',
    clientColor: '#C084FC',
    titleRu: 'Планшетный SoC AeroTab',
    titleEn: 'AeroTab Ultra-Thin SoC',
    descRu: 'Баланс высокой графической мощности и низкого нагрева для ультратонких планшетов.',
    descEn: 'Balanced mobile compute and integrated graphics for ultra-thin tablets.',
    requiredClass: 'soc',
    minYear: 2010,
    maxYear: 2030,
    perfMultiplier: 1.15,
    tdpFactor: 0.95,
    maxCostFactor: 0.96,
    deadlineWeeks: 42,
    milestoneBonusMult: 2.25,
    weeklyRoyaltyMult: 2.2,
    royaltyWeeks: 60,
  },
  {
    templateId: 'oem_titancloud_ai',
    clientName: 'TitanCloud',
    clientBadge: 'TC',
    clientColor: '#F59E0B',
    titleRu: 'ИИ-ускоритель TitanCloud',
    titleEn: 'TitanCloud AI Accelerator',
    descRu: 'Крупный гиперскейлер заказывает тензорный ускоритель с HBM-памятью для кластеров обучения ИИ.',
    descEn: 'Hyperscaler cloud giant seeks a tensor accelerator with HBM for AI training clusters.',
    requiredClass: 'ai',
    minYear: 2017,
    maxYear: 2030,
    perfMultiplier: 1.05,
    tdpFactor: 1.02,
    maxCostFactor: 0.65,
    deadlineWeeks: 48,
    milestoneBonusMult: 3.4,
    weeklyRoyaltyMult: 3.1,
    royaltyWeeks: 68,
  },
];

export interface ContractComplianceResult {
  classMatch: boolean;
  perfMatch: boolean;
  tdpMatch: boolean;
  costMatch: boolean;
  allMet: boolean;
  actualPerf: number;
  actualTdp: number;
  actualCost: number;
}

/**
 * Checks whether a blueprint design + calculated specs meets every OEM contract clause.
 */
export function evaluateDesignForContract(
  contract: OemContract,
  design: CpuDesignInput,
  specs: CalculatedCpuSpecs
): ContractComplianceResult {
  const hwClass = design.hardwareClass ?? 'cpu';
  const classMatch = hwClass === contract.requiredClass;
  const actualPerf = specs.multiCoreScore;
  const actualTdp = specs.tdpWatts;
  const actualCost = specs.unitCost;

  const perfMatch = actualPerf >= contract.minPerfScore;
  const tdpMatch = actualTdp <= contract.maxTdpWatts;
  const costMatch = actualCost <= contract.maxUnitCost;

  return {
    classMatch,
    perfMatch,
    tdpMatch,
    costMatch,
    allMet: classMatch && perfMatch && tdpMatch && costMatch,
    actualPerf,
    actualTdp,
    actualCost,
  };
}

/**
 * Checks whether a newly shipped ActiveCpu satisfies an accepted OEM contract.
 */
export function evaluateCpuForContract(
  contract: OemContract,
  cpu: ActiveCpu
): boolean {
  const hwClass = cpu.hardwareClass ?? 'cpu';
  return (
    hwClass === contract.requiredClass &&
    cpu.multiCoreScore >= contract.minPerfScore &&
    cpu.tdpWatts <= contract.maxTdpWatts &&
    cpu.unitCost <= contract.maxUnitCost
  );
}

/**
 * Deterministically builds 2-3 era-appropriate OEM contract offers based on current year
 * and unlocked hardware classes.
 */
export function generateContractOffers(
  year: number,
  totalWeek: number,
  unlockedTechIds: string[],
  excludeTemplateIds: string[] = []
): OemContract[] {
  const unlockedClasses = new Set<HardwareClass>(['cpu']);
  if (unlockedTechIds.includes('class_gpu')) unlockedClasses.add('gpu');
  if (unlockedTechIds.includes('class_soc')) unlockedClasses.add('soc');
  if (unlockedTechIds.includes('class_ai')) unlockedClasses.add('ai');

  const eligible = OEM_CONTRACT_TEMPLATES.filter(
    (t) =>
      year >= t.minYear &&
      year <= t.maxYear &&
      !excludeTemplateIds.includes(t.templateId) &&
      // Show unlocked classes or classes whose era has arrived so player sees incentive to unlock in R&D
      (unlockedClasses.has(t.requiredClass) || year >= t.minYear + 2)
  );

  // Prefer unlocked classes first, then rotate deterministically by week
  const sorted = [...eligible].sort((a, b) => {
    const aUnlocked = unlockedClasses.has(a.requiredClass) ? 0 : 1;
    const bUnlocked = unlockedClasses.has(b.requiredClass) ? 0 : 1;
    if (aUnlocked !== bUnlocked) return aUnlocked - bUnlocked;
    const hashA = ((totalWeek + a.templateId.length * 17) * 31) % 97;
    const hashB = ((totalWeek + b.templateId.length * 17) * 31) % 97;
    return hashA - hashB;
  });

  const picked = sorted.slice(0, 3);
  const eraScale = Math.pow(1.08, Math.max(0, year - 1978));

  return picked.map((tmpl, idx) => {
    const benchmark = localClassBenchmark(tmpl.requiredClass, year);
    const eraPrice = localClassEraBasePrice(tmpl.requiredClass, year);
    const tdpTol = localClassTdpTolerance(tmpl.requiredClass, year);

    const minPerfScore = Math.max(12, Math.round(benchmark * tmpl.perfMultiplier));
    const maxTdpWatts =
      tmpl.requiredClass === 'soc'
        ? Math.max(8, Math.min(18, Math.round(18 * tmpl.tdpFactor)))
        : Math.max(12, Math.round(tdpTol * tmpl.tdpFactor));
    const maxUnitCost = Math.max(
      18,
      Math.round(eraPrice * tmpl.maxCostFactor)
    );

    const milestoneBonus = Math.round(
      (120_000 * eraScale * tmpl.milestoneBonusMult) / 1000
    ) * 1000;
    const weeklyRoyalty = Math.round(
      (7_500 * eraScale * tmpl.weeklyRoyaltyMult) / 100
    ) * 100;

    return {
      id: `${tmpl.templateId}_${totalWeek}_${idx}`,
      templateId: tmpl.templateId,
      clientName: tmpl.clientName,
      clientBadge: tmpl.clientBadge,
      clientColor: tmpl.clientColor,
      titleRu: tmpl.titleRu,
      titleEn: tmpl.titleEn,
      descRu: tmpl.descRu,
      descEn: tmpl.descEn,
      requiredClass: tmpl.requiredClass,
      minPerfScore,
      maxTdpWatts,
      maxUnitCost,
      deadlineWeeks: tmpl.deadlineWeeks,
      weeksRemaining: tmpl.deadlineWeeks,
      milestoneBonus,
      weeklyRoyalty,
      royaltyWeeksTotal: tmpl.royaltyWeeks,
      royaltyWeeksRemaining: tmpl.royaltyWeeks,
      status: 'available',
      offeredWeek: totalWeek,
    };
  });
}
