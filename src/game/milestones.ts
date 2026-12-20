import type { GameState } from './types';
import { getCalendarFromDay } from './calendar';

export interface CareerMilestoneDef {
  id: string;
  eraLabel: string;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  /** Returns progress ratio 0..1 and short progress text */
  evaluate: (state: GameState) => { completed: boolean; progress: number; progressText: string };
}

export const MILESTONE_RD_BOOST_PER_GOAL = 0.02; // +2% permanent R&D speed per milestone (up to +30%)

export function getMilestoneRdSpeedMult(completedIds?: string[]): number {
  const count = Array.isArray(completedIds) ? completedIds.length : 0;
  return Number((1 + Math.min(15, count) * MILESTONE_RD_BOOST_PER_GOAL).toFixed(2));
}

function getClassMarketShare(state: GameState, hwClass: 'cpu' | 'soc'): number {
  const active = state.cpus.filter(
    (c) => c.active && (c.hardwareClass ?? 'cpu') === hwClass
  );
  const totalUnits = active.reduce((sum, c) => sum + c.weeklyUnits, 0);
  if (totalUnits <= 0) return 0;
  const playerUnits = active
    .filter((c) => c.ownerId === 'player')
    .reduce((sum, c) => sum + c.weeklyUnits, 0);
  return (playerUnits / totalUnits) * 100;
}

export const CAREER_MILESTONES: CareerMilestoneDef[] = [
  {
    id: 'm_first_1m',
    eraLabel: '1978+',
    titleRu: 'Первый миллион',
    titleEn: 'First $1M Cash',
    descRu: 'Накопите $1,000,000 на счетах корпорации.',
    descEn: 'Accumulate $1,000,000 in corporate cash reserves.',
    evaluate: (s) => {
      const val = Math.max(0, s.cash);
      return {
        completed: val >= 1_000_000,
        progress: Math.min(1, val / 1_000_000),
        progressText: `${Math.min(100, Math.round((val / 1_000_000) * 100))}%`,
      };
    },
  },
  {
    id: 'm_first_gold',
    eraLabel: '1978+',
    titleRu: 'Выбор редакции (8.0+)',
    titleEn: 'First Gold Press Award',
    descRu: 'Выпустите чип с оценкой технопрессы 8.0/10 или выше.',
    descEn: 'Launch a chip rated 8.0/10 or higher by tech press.',
    evaluate: (s) => {
      const best = s.cpus
        .filter((c) => c.ownerId === 'player')
        .reduce((m, c) => Math.max(m, c.reviewScore), 0);
      return {
        completed: best >= 8.0,
        progress: Math.min(1, best / 8.0),
        progressText: `${best.toFixed(1)}/8.0`,
      };
    },
  },
  {
    id: 'm_survive_80s',
    eraLabel: '1990',
    titleRu: 'Ветеран 1980-х',
    titleEn: 'Survive the 1980s',
    descRu: 'Дойдите до 1990 года, удерживая >20% доли рынка CPU.',
    descEn: 'Reach 1990 while holding >20% CPU market share.',
    evaluate: (s) => {
      const { year } = getCalendarFromDay(s.totalDay ?? s.totalWeek * 7);
      const cpuShare = getClassMarketShare(s, 'cpu');
      const completed = year >= 1990 && cpuShare >= 20;
      const yrProg = Math.min(1, Math.max(0, (year - 1978) / 12));
      const shProg = Math.min(1, cpuShare / 20);
      return {
        completed,
        progress: completed ? 1 : Number(((yrProg * 0.5 + shProg * 0.5)).toFixed(2)),
        progressText: `${Math.min(year, 1990)} · ${cpuShare.toFixed(0)}%`,
      };
    },
  },
  {
    id: 'm_first_gpu',
    eraLabel: '1994+',
    titleRu: '3D-революция (GPU)',
    titleEn: 'Launch Your First GPU',
    descRu: 'Разработайте и выпустите свой первый графический процессор.',
    descEn: 'Architect and ship your first 3D Graphics GPU.',
    evaluate: (s) => {
      const hasGpu = s.cpus.some(
        (c) => c.ownerId === 'player' && c.hardwareClass === 'gpu'
      );
      return {
        completed: hasGpu,
        progress: hasGpu ? 1 : s.unlockedTechIds.includes('class_gpu') ? 0.5 : 0,
        progressText: hasGpu ? '1/1' : '0/1',
      };
    },
  },
  {
    id: 'm_binning_50k',
    eraLabel: '1985+',
    titleRu: 'Мастер биннинга',
    titleEn: 'Salvage 50,000 Binned Chips',
    descRu: 'Продайте 50,000+ чипов через биннинг (Lite-версии).',
    descEn: 'Sell 50,000+ total units across binned salvage SKUs.',
    evaluate: (s) => {
      const binnedUnits = s.cpus
        .filter((c) => c.ownerId === 'player' && c.isBinned)
        .reduce((sum, c) => sum + c.totalUnits, 0);
      return {
        completed: binnedUnits >= 50_000,
        progress: Math.min(1, binnedUnits / 50_000),
        progressText: `${Math.min(50, Math.floor(binnedUnits / 1000))}K/50K`,
      };
    },
  },
  {
    id: 'm_first_fab',
    eraLabel: '1990+',
    titleRu: 'Своя фабрика (IDM)',
    titleEn: 'Build an In-House Fab',
    descRu: 'Постройте собственную кремниевую фабрику (Уровень 1+).',
    descEn: 'Commission your first in-house semiconductor fab (Tier 1+).',
    evaluate: (s) => {
      const tier = s.foundry?.tier ?? 0;
      return {
        completed: tier >= 1,
        progress: tier >= 1 ? 1 : 0,
        progressText: `Tier ${tier}/1`,
      };
    },
  },
  {
    id: 'm_oem_3',
    eraLabel: '1985+',
    titleRu: 'Надёжный OEM-партнёр',
    titleEn: 'Complete 3 OEM Contracts',
    descRu: 'Выполните 3 спецзаказа OEM для консолей, телефонов или серверов.',
    descEn: 'Deliver 3 custom OEM silicon contracts on spec.',
    evaluate: (s) => {
      const done = s.completedContracts?.length ?? 0;
      return {
        completed: done >= 3,
        progress: Math.min(1, done / 3),
        progressText: `${Math.min(3, done)}/3`,
      };
    },
  },
  {
    id: 'm_ipo',
    eraLabel: '1995+',
    titleRu: 'Выход на биржу (IPO)',
    titleEn: 'Launch Public IPO',
    descRu: 'Проведите первичное размещение акций на фондовой бирже.',
    descEn: 'Take your corporation public on the stock exchange.',
    evaluate: (s) => {
      const done = Boolean(s.stockMarket?.ipoCompleted);
      const val = s.stockMarket?.playerValuation ?? 0;
      return {
        completed: done,
        progress: done ? 1 : Math.min(0.9, val / 5_000_000),
        progressText: done ? 'IPO' : `${Math.min(99, Math.round((val / 5_000_000) * 100))}%`,
      };
    },
  },
  {
    id: 'm_acquire_1',
    eraLabel: '2000+',
    titleRu: 'Первое поглощение (M&A)',
    titleEn: 'Acquire a Rival Corp',
    descRu: 'Выкупите 100% акций любой конкурирующей корпорации.',
    descEn: 'Acquire 100% ownership of any rival corporation.',
    evaluate: (s) => {
      const acq = s.competitors.filter((c) => c.acquired).length;
      return {
        completed: acq >= 1,
        progress: acq >= 1 ? 1 : 0,
        progressText: `${Math.min(1, acq)}/1`,
      };
    },
  },
  {
    id: 'm_val_1b',
    eraLabel: '2005+',
    titleRu: 'Единорог ($1B)',
    titleEn: 'Reach $1B Valuation',
    descRu: 'Достигните рыночной капитализации $1,000,000,000.',
    descEn: 'Grow your corporate market valuation to $1 Billion.',
    evaluate: (s) => {
      const val = s.stockMarket?.playerValuation ?? 0;
      return {
        completed: val >= 1_000_000_000,
        progress: Math.min(1, val / 1_000_000_000),
        progressText: `${Math.min(100, Math.round((val / 1_000_000_000) * 100))}%`,
      };
    },
  },
  {
    id: 'm_soc_domination',
    eraLabel: '2008+',
    titleRu: 'Король смартфонов (SoC)',
    titleEn: 'Dominate Mobile SoC',
    descRu: 'Захватите >40% мирового рынка мобильных SoC.',
    descEn: 'Capture over 40% share in the Mobile SoC segment.',
    evaluate: (s) => {
      const share = getClassMarketShare(s, 'soc');
      return {
        completed: share >= 40,
        progress: Math.min(1, share / 40),
        progressText: `${share.toFixed(0)}%/40%`,
      };
    },
  },
  {
    id: 'm_ai_hbm',
    eraLabel: '2017+',
    titleRu: 'Нейросетевой титан',
    titleEn: 'Launch AI NPU with HBM',
    descRu: 'Выпустите серверный AI NPU с памятью HBM.',
    descEn: 'Launch a datacenter AI NPU equipped with HBM stacks.',
    evaluate: (s) => {
      const done = s.cpus.some(
        (c) =>
          c.ownerId === 'player' &&
          c.hardwareClass === 'ai' &&
          (c.hbmStacks ?? 0) >= 2
      );
      return {
        completed: done,
        progress: done ? 1 : s.unlockedTechIds.includes('class_ai') ? 0.5 : 0,
        progressText: done ? '1/1' : '0/1',
      };
    },
  },
  {
    id: 'm_val_100b',
    eraLabel: '2025+',
    titleRu: 'Империя $100B',
    titleEn: 'Reach $100B Valuation',
    descRu: 'Достигните рыночной капитализации $100 Миллиардов.',
    descEn: 'Reach a $100 Billion global corporate valuation.',
    evaluate: (s) => {
      const val = s.stockMarket?.playerValuation ?? 0;
      return {
        completed: val >= 100_000_000_000,
        progress: Math.min(1, val / 100_000_000_000),
        progressText: `${Math.min(100, Math.round((val / 100_000_000_000) * 100))}%`,
      };
    },
  },
  {
    id: 'm_acquire_4',
    eraLabel: '2025+',
    titleRu: 'Монополист индустрии',
    titleEn: 'Acquire 4 Rivals',
    descRu: 'Поглотите 4 конкурирующие полупроводниковые корпорации.',
    descEn: 'Absorb 4 rival corporations through M&A buyouts.',
    evaluate: (s) => {
      const acq = s.competitors.filter((c) => c.acquired).length;
      return {
        completed: acq >= 4,
        progress: Math.min(1, acq / 4),
        progressText: `${Math.min(4, acq)}/4`,
      };
    },
  },
  {
    id: 'm_angstrom_chip',
    eraLabel: '2032+',
    titleRu: 'Эра Ангстрем (<1 нм)',
    titleEn: 'Sub-1nm Angstrom Chip',
    descRu: 'Выпустите чип будущего на техпроцессе 10Å (1.0 нм) или тоньше.',
    descEn: 'Launch a future-era chip on 10Å (1.0 nm) lithography or finer.',
    evaluate: (s) => {
      const done = s.cpus.some(
        (c) => c.ownerId === 'player' && c.nodeNm <= 1.0
      );
      return {
        completed: done,
        progress: done ? 1 : 0,
        progressText: done ? '≤10Å' : '0/1',
      };
    },
  },
];

export const MILESTONE_BY_ID: Record<string, CareerMilestoneDef> = Object.fromEntries(
  CAREER_MILESTONES.map((m) => [m.id, m])
);

/**
 * Evaluates all uncompleted career milestones and returns newly unlocked milestone IDs.
 */
export function evaluateNewMilestones(state: GameState): string[] {
  const already = new Set(state.completedMilestoneIds ?? []);
  const newlyCompleted: string[] = [];
  for (const m of CAREER_MILESTONES) {
    if (already.has(m.id)) continue;
    const res = m.evaluate(state);
    if (res.completed) {
      newlyCompleted.push(m.id);
    }
  }
  return newlyCompleted;
}
