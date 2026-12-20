import type {
  ActiveIndustryEvent,
  CompetitorId,
  CompetitorState,
  IndustryEventModifier,
} from './types';

export interface HistoricalEventTemplate {
  id: string;
  year: number;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  shortTagRu: string;
  shortTagEn: string;
  tone: 'boom' | 'crisis' | 'surge';
  durationWeeks: number;
  modifiers: IndustryEventModifier;
}

export const HISTORICAL_EVENTS: HistoricalEventTemplate[] = [
  {
    id: 'hist_1983_pc_boom',
    year: 1983,
    titleRu: 'Бум домашних ПК',
    titleEn: 'Home PC Boom',
    descRu:
      'Миллионы семей и офисов массово скупают персональные компьютеры. Спрос на CPU вырос на +45% на 18 месяцев!',
    descEn:
      'Personal computers flood homes and offices worldwide. CPU demand surges +45% for 18 months!',
    shortTagRu: '+45% CPU',
    shortTagEn: '+45% CPU',
    tone: 'boom',
    durationWeeks: 72,
    modifiers: { cpuDemandMult: 1.45 },
  },
  {
    id: 'hist_1995_3d_boom',
    year: 1995,
    titleRu: 'Революция 3D-графики',
    titleEn: '3D Gaming Revolution',
    descRu:
      'Выход культовых 3D-шутеров запускает гонку видеоускорителей. Спрос на GPU подскочил на +80%!',
    descEn:
      'Breakthrough 3D games ignite an accelerator gold rush. GPU demand skyrockets +80%!',
    shortTagRu: '+80% GPU',
    shortTagEn: '+80% GPU',
    tone: 'boom',
    durationWeeks: 72,
    modifiers: { gpuDemandMult: 1.8 },
  },
  {
    id: 'hist_2001_dotcom',
    year: 2001,
    titleRu: 'Крах доткомов',
    titleEn: 'Dot-Com Bust',
    descRu:
      'Обвал технобирж замораживает бюджеты энтузиастов и серверов. Спрос в сегменте Энтузиастов упал на -25% на 12 месяцев.',
    descEn:
      'Tech market crash slashes IT budgets. Enthusiast demand drops -25% for 12 months.',
    shortTagRu: '-25% Энтуз.',
    shortTagEn: '-25% Enthus.',
    tone: 'crisis',
    durationWeeks: 48,
    modifiers: { enthusiastDemandMult: 0.75 },
  },
  {
    id: 'hist_2008_smartphones',
    year: 2008,
    titleRu: 'Эра смартфонов',
    titleEn: 'Smartphone Explosion',
    descRu:
      'Сенсорные смартфоны завоевывают планету! Спрос на энергоэффективные Mobile SoC взлетает на +90%.',
    descEn:
      'Touchscreen smartphones sweep the globe! Mobile SoC demand surges +90%.',
    shortTagRu: '+90% SoC',
    shortTagEn: '+90% SoC',
    tone: 'boom',
    durationWeeks: 72,
    modifiers: { socDemandMult: 1.9 },
  },
  {
    id: 'hist_2017_crypto',
    year: 2017,
    titleRu: 'Криптобум',
    titleEn: 'Crypto Mining Surge',
    descRu:
      'Майнинг-фермы сметают видеокарты с полок! Спрос на GPU +120%, покупатели готовы платить гораздо выше рынка.',
    descEn:
      'Mining farms sweep GPUs off shelves! GPU demand +120% with massive price tolerance.',
    shortTagRu: '+120% GPU',
    shortTagEn: '+120% GPU',
    tone: 'surge',
    durationWeeks: 48,
    modifiers: { gpuDemandMult: 2.2, priceToleranceMult: 1.35 },
  },
  {
    id: 'hist_2020_shortage',
    year: 2020,
    titleRu: 'Дефицит кремния',
    titleEn: 'Global Chip Shortage',
    descRu:
      'Нарушение логистики подняло цены на кремниевые пластины на +35%, но острый дефицит повысил готовность рынка переплачивать на +30%.',
    descEn:
      'Global fab bottlenecks lift wafer costs +35%, while severe scarcity lifts buyer price tolerance +30%.',
    shortTagRu: '+35% Пл. / +30% Цена',
    shortTagEn: '+35% Wafer / +30% Price',
    tone: 'crisis',
    durationWeeks: 64,
    modifiers: { waferCostMult: 1.35, priceToleranceMult: 1.3 },
  },
  {
    id: 'hist_2021_crypto2',
    year: 2021,
    titleRu: 'Криптобум 2.0',
    titleEn: 'Crypto Surge 2.0',
    descRu:
      'Новая волна майнинга разгоняет рынок графических процессоров до предела: +120% к спросу GPU и повышенная наценка!',
    descEn:
      'A second mining wave sends GPU demand soaring +120% with sky-high retail margins!',
    shortTagRu: '+120% GPU',
    shortTagEn: '+120% GPU',
    tone: 'surge',
    durationWeeks: 48,
    modifiers: { gpuDemandMult: 2.2, priceToleranceMult: 1.4 },
  },
  {
    id: 'hist_2023_ai_boom',
    year: 2023,
    titleRu: 'ИИ-революция',
    titleEn: 'Generative AI Boom',
    descRu:
      'Облачные гиганты скупают любые тензорные ускорители! Спрос на AI NPU взлетает на +150% с колоссальными корпоративными бюджетами.',
    descEn:
      'Hyperscalers race to buy tensor accelerators! AI NPU demand explodes +150% with massive budgets.',
    shortTagRu: '+150% AI NPU',
    shortTagEn: '+150% AI NPU',
    tone: 'surge',
    durationWeeks: 96,
    modifiers: { aiDemandMult: 2.5, priceToleranceMult: 1.45 },
  },
];

export interface AggregatedModifiers {
  cpuDemandMult: number;
  gpuDemandMult: number;
  socDemandMult: number;
  aiDemandMult: number;
  enthusiastDemandMult: number;
  waferCostMult: number;
  priceToleranceMult: number;
  playerDemandBoost: number;
  disruptedRivals: Set<CompetitorId>;
}

export function aggregateEventModifiers(
  events: ActiveIndustryEvent[] | undefined
): AggregatedModifiers {
  const result: AggregatedModifiers = {
    cpuDemandMult: 1,
    gpuDemandMult: 1,
    socDemandMult: 1,
    aiDemandMult: 1,
    enthusiastDemandMult: 1,
    waferCostMult: 1,
    priceToleranceMult: 1,
    playerDemandBoost: 1,
    disruptedRivals: new Set<CompetitorId>(),
  };

  if (!events || events.length === 0) return result;

  for (const ev of events) {
    const m = ev.modifiers;
    if (m.cpuDemandMult) result.cpuDemandMult *= m.cpuDemandMult;
    if (m.gpuDemandMult) result.gpuDemandMult *= m.gpuDemandMult;
    if (m.socDemandMult) result.socDemandMult *= m.socDemandMult;
    if (m.aiDemandMult) result.aiDemandMult *= m.aiDemandMult;
    if (m.enthusiastDemandMult)
      result.enthusiastDemandMult *= m.enthusiastDemandMult;
    if (m.waferCostMult) result.waferCostMult *= m.waferCostMult;
    if (m.priceToleranceMult)
      result.priceToleranceMult *= m.priceToleranceMult;
    if (m.playerDemandBoost)
      result.playerDemandBoost *= m.playerDemandBoost;
    if (m.rivalDisruptedId) {
      result.disruptedRivals.add(m.rivalDisruptedId);
    }
  }

  return result;
}

/**
 * Deterministically checks whether a historical event triggers on the given week/year.
 */
export function pickHistoricalEventForYear(
  year: number,
  week: number,
  triggeredIds: string[]
): ActiveIndustryEvent | null {
  for (const tmpl of HISTORICAL_EVENTS) {
    if (year >= tmpl.year && !triggeredIds.includes(tmpl.id)) {
      return {
        id: tmpl.id,
        kind: 'historical',
        year,
        titleRu: tmpl.titleRu,
        titleEn: tmpl.titleEn,
        descRu: tmpl.descRu,
        descEn: tmpl.descEn,
        shortTagRu: tmpl.shortTagRu,
        shortTagEn: tmpl.shortTagEn,
        tone: tmpl.tone,
        startWeek: week,
        durationWeeks: tmpl.durationWeeks,
        weeksRemaining: tmpl.durationWeeks,
        modifiers: { ...tmpl.modifiers },
      };
    }
  }
  return null;
}

/**
 * Generates an occasional deterministic dynamic micro-event so each run feels lively.
 */
export function rollDynamicMicroEvent(
  week: number,
  year: number,
  lastDynamicEventWeek: number,
  activeEvents: ActiveIndustryEvent[],
  competitors: CompetitorState[],
  hasActivePlayerChip: boolean
): ActiveIndustryEvent | null {
  // Minimum 32-week cooldown and max 2 concurrent dynamic events
  if (week < 24 || week - lastDynamicEventWeek < 32) return null;
  if (activeEvents.filter((e) => e.kind === 'dynamic').length >= 1) return null;

  // Deterministic pseudo-random trigger (~every 34-48 weeks)
  const hash = ((week * 2654435761) >>> 0) % 100;
  if (hash >= 14) return null;

  const activeRivals = competitors.filter((c) => year >= c.entryYear);
  const kindPick = ((week * 31 + year * 17) >>> 0) % 3;

  if (kindPick === 0 && activeRivals.length > 0) {
    const rival = activeRivals[week % activeRivals.length];
    return {
      id: `dyn_fire_${week}`,
      kind: 'dynamic',
      year,
      titleRu: `Пожар на заводе ${rival.name}`,
      titleEn: `${rival.name} Fab Fire`,
      descRu: `Авария на чистой линии ${rival.name} сократила их отгрузки на 55% на 16 недель. Шанс забрать долю рынка!`,
      descEn: `A cleanroom fire at ${rival.name} slashed their shipments by 55% for 16 weeks. Seize market share!`,
      shortTagRu: `${rival.name} -55%`,
      shortTagEn: `${rival.name} -55%`,
      tone: 'surge',
      startWeek: week,
      durationWeeks: 16,
      weeksRemaining: 16,
      modifiers: { rivalDisruptedId: rival.id },
    };
  }

  if (kindPick === 1 && hasActivePlayerChip) {
    return {
      id: `dyn_viral_${week}`,
      kind: 'dynamic',
      year,
      titleRu: 'Вирусный тест в бенчмарках',
      titleEn: 'Viral Benchmark Leak',
      descRu:
        'Независимые обозреватели в восторге от ваших кристаллов! Спрос на вашу продукцию вырос на +25% на 14 недель.',
      descEn:
        'Independent reviewers rave over your silicon! Demand for your chips climbs +25% for 14 weeks.',
      shortTagRu: '+25% Спрос',
      shortTagEn: '+25% Viral',
      tone: 'boom',
      startWeek: week,
      durationWeeks: 14,
      weeksRemaining: 14,
      modifiers: { playerDemandBoost: 1.25 },
    };
  }

  return {
    id: `dyn_wafer_drop_${week}`,
    kind: 'dynamic',
    year,
    titleRu: 'Снижение цен на кремний',
    titleEn: 'Silicon Wafer Price Drop',
    descRu:
      'Перепроизводство монокристаллического кремния снизило стоимость пластин на -22% на 20 недель.',
    descEn:
      'Oversupply of raw silicon ingots slashes wafer costs by -22% for 20 weeks.',
    shortTagRu: '-22% Пластины',
    shortTagEn: '-22% Wafers',
    tone: 'boom',
    startWeek: week,
    durationWeeks: 20,
    weeksRemaining: 20,
    modifiers: { waferCostMult: 0.78 },
  };
}
