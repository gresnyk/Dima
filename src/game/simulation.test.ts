import test from 'node:test';
import assert from 'node:assert/strict';
import {
  abandonContract,
  acceptContract,
  acceptEmergencyCredit,
  adjustCpuMarketing,
  adjustCpuPrice,
  buyCompetitorStake,
  calculateBinnedPreview,
  calculateCpuSpecs,
  calculateRevisionPreview,
  createBinnedSku,
  createInitialState,
  declineEmergencyCredit,
  discontinueCpu,
  dismissAcquisitionBanner,
  dismissEventBanner,
  generatePressReview,
  getCurrentYear,
  getDefaultCpuDesign,
  isCpuRevisionEligible,
  launchIpo,
  markContractsRead,
  migrateGameState,
  repayLoan,
  resolveErrata,
  REVISION_MIN_AGE_DAYS,
  setDifficulty,
  setGamePace,
  setSmartAutoPause,
  startChipRevision,
  startCpuDevelopment,
  startResearch,
  takeLoan,
  tickDay,
  tickWeek,
  toggleLeaseSpareCapacity,
  upgradeFoundry,
} from './simulation';
import {
  calculateErrataRisk,
  computePlayerValuation,
  createErrataAlertForCpu,
  getTechEffectiveResearch,
  IPO_MIN_VALUATION,
} from './balance';
import { formatNodeSize, getCalendarFromDay } from './calendar';
import { CAREER_MILESTONES, getMilestoneRdSpeedMult } from './milestones';
import { formatGameDate } from './i18n';
import { MICROTECH_LIST, NODES_LIST, TECH_BY_ID } from './techData';
import { aggregateEventModifiers } from './events';
import { computeFoundryUtilization, getEffectiveWaferCostMult, getFoundrySpec } from './foundry';
import { evaluateDesignForContract } from './contracts';
import { buildVisualWaferLayout, countDiesOnWafer, getWaferDiameterMm } from './wafer';
import { formatMoney, formatNumber } from './formatters';
import { computeBenchmarkDuel } from './benchmark';
import type { CpuDesignInput } from './types';

test('initial state starts in Jan 1978 with 8 total rivals (4 active in 1978), wafer maturity, and events', () => {
  const state = createInitialState('Test Corp', 'ru');
  assert.equal(state.totalWeek, 0);
  assert.equal(state.cash, 250_000);
  assert.equal(state.competitors.length, 8);
  assert.equal(state.cpus.length, 4); // Intellix, AMCore, Cyrixon, MotoLogic active in 1978
  assert.equal(state.language, 'ru');
  assert.ok(state.nodeMaturity.node_3000 > 0);
  assert.deepEqual(state.playerSegmentShares, {
    budget: 0,
    mainstream: 0,
    enthusiast: 0,
  });
  assert.deepEqual(state.activeEvents, []);
});

test('wafer packing scales with diameter (100mm -> 200mm -> 300mm) and maps exact defect statuses', () => {
  assert.equal(getWaferDiameterMm(3000), 100);
  assert.equal(getWaferDiameterMm(130), 200);
  assert.equal(getWaferDiameterMm(7), 300);

  const dies100 = countDiesOnWafer(60, 100);
  const dies200 = countDiesOnWafer(60, 200);
  const dies300 = countDiesOnWafer(60, 300);
  assert.ok(dies200 > dies100 * 3);
  assert.ok(dies300 > dies200 * 2);

  const layout = buildVisualWaferLayout(60, 100, 60, 25, 42);
  assert.ok(layout.length > 40);
  const perfectCount = layout.filter((d) => d.status === 'perfect').length;
  const binCount = layout.filter((d) => d.status === 'binnable').length;
  const scrapCount = layout.filter((d) => d.status === 'scrap').length;
  assert.equal(perfectCount + binCount + scrapCount, layout.length);
  assert.ok(perfectCount > binCount && binCount > 0 && scrapCount > 0);
});

test('6 die topologies have real mechanical effects (Chiplet yield boost, Hybrid -25% TDP, Mesh +12% MC)', () => {
  const baseCpu: CpuDesignInput = {
    hardwareClass: 'cpu',
    topology: 'monolithic',
    series: 'SE',
    model: '900',
    nodeId: 'node_14',
    archId: 'arch_chiplet',
    cores: 16,
    clockMhz: 4200,
    cacheKb: 32768,
    socketId: 'sock_lga1151',
    isaIds: ['isa_x64'],
    retailPrice: 499,
    launchMarketing: 50_000,
  };

  const mono = calculateCpuSpecs(baseCpu, 2016, 40);
  const mesh = calculateCpuSpecs({ ...baseCpu, topology: 'mesh' }, 2016, 40);
  const hybrid = calculateCpuSpecs({ ...baseCpu, topology: 'hybrid' }, 2016, 40);
  const chiplet = calculateCpuSpecs({ ...baseCpu, topology: 'chiplet' }, 2016, 40);

  assert.ok(mesh.multiCoreScore > mono.multiCoreScore * 1.09, 'Mesh should boost multi-core ~12%');
  assert.ok(hybrid.tdpWatts <= Math.round(mono.tdpWatts * 0.77), 'Hybrid big.LITTLE should cut TDP ~25%');
  assert.ok(
    chiplet.effectiveWaferDieMm2 < mono.dieSizeMm2 * 0.4,
    'Chiplet effective wafer die area must be much smaller'
  );
  assert.ok(
    chiplet.perfectYieldPercent > mono.perfectYieldPercent + 5,
    'Chiplets must significantly improve wafer yield on huge dies'
  );
});

test('4 hardware classes (GPU, Mobile SoC, AI NPU) compute class-specific envelopes & margins', () => {
  const gpuSpecs = calculateCpuSpecs(
    {
      hardwareClass: 'gpu',
      topology: 'simd_array',
      series: 'GX',
      model: '500',
      nodeId: 'node_130',
      archId: 'arch_super32',
      cores: 1,
      clockMhz: 1400,
      cacheKb: 512,
      socketId: 'sock_s7',
      isaIds: [],
      retailPrice: 399,
      launchMarketing: 20_000,
      shaderUnits: 32,
      vramGb: 4,
      vramBusBits: 256,
    },
    2000,
    60
  );
  assert.ok(gpuSpecs.dieSizeMm2 >= 68);
  assert.ok(gpuSpecs.multiCoreScore > gpuSpecs.singleCoreScore * 10);

  // Mobile SoC strict 3W-18W envelope
  const coolSoc = calculateCpuSpecs(
    {
      hardwareClass: 'soc',
      topology: 'hybrid',
      series: 'MX',
      model: '10',
      nodeId: 'node_28',
      archId: 'arch_ooo64',
      cores: 4,
      clockMhz: 2200,
      cacheKb: 4096,
      socketId: 'sock_lga1151',
      isaIds: [],
      retailPrice: 85,
      launchMarketing: 10_000,
      socEfficiencyRatio: 60,
      socGpuTier: 2,
      socHasModem: true,
    },
    2011,
    70
  );
  assert.ok(coolSoc.tdpWatts <= 18, `Cool SoC should stay <= 18W, got ${coolSoc.tdpWatts}W`);

  const hotSoc = calculateCpuSpecs(
    {
      hardwareClass: 'soc',
      topology: 'monolithic',
      series: 'MX',
      model: '99',
      nodeId: 'node_65',
      archId: 'arch_ooo64',
      cores: 8,
      clockMhz: 3800,
      cacheKb: 4096,
      socketId: 'sock_lga1151',
      isaIds: [],
      retailPrice: 120,
      launchMarketing: 10_000,
      socEfficiencyRatio: 25,
      socGpuTier: 4,
      socHasModem: true,
    },
    2008,
    60
  );
  assert.equal(hotSoc.thermalStatus, 'critical', 'Over-18W Mobile SoC must be critical');

  // AI NPU huge die, HBM cost, massive corporate margins
  const aiSpecs = calculateCpuSpecs(
    {
      hardwareClass: 'ai',
      topology: 'tensor_hbm',
      series: 'NX',
      model: '100',
      nodeId: 'node_7',
      archId: 'arch_neural',
      cores: 16,
      clockMhz: 4200,
      cacheKb: 32768,
      socketId: 'sock_am5',
      isaIds: ['isa_ai'],
      retailPrice: 14_000,
      launchMarketing: 100_000,
      tensorCores: 256,
      hbmStacks: 6,
    },
    2023,
    70
  );
  assert.ok(aiSpecs.dieSizeMm2 >= 240);
  assert.ok(aiSpecs.unitCost >= 1_000);
  assert.ok(aiSpecs.expectedPrice >= 4_500);
});

test('historical industry events trigger in 1983 and later rivals debut on schedule', () => {
  let state = createInitialState('Vektor', 'ru');
  // Jump to end of 1982 in real 365-day calendar (year 1983 starts at totalDay = 5 * 365 = 1825)
  const dayEnd1982 = (1983 - 1978) * 365 - 1;
  state = {
    ...state,
    phase: 'playing',
    totalDay: dayEnd1982,
    totalWeek: Math.floor(dayEnd1982 / 7),
    cash: 5_000_000,
  };
  state = tickWeek(state);
  assert.equal(getCurrentYear(state), 1983);
  assert.ok(
    state.activeEvents.some((e) => e.id === 'hist_1983_pc_boom'),
    '1983 Home PC Boom should trigger automatically'
  );
  assert.ok(state.latestEventBanner !== null);
  const mods = aggregateEventModifiers(state.activeEvents);
  assert.equal(mods.cpuDemandMult, 1.45);

  state = dismissEventBanner(state);
  assert.equal(state.latestEventBanner, null);

  // Jump to 1996 so 3DForge (1994) and Nvidium (1996) debut their GPUs
  const dayEnd1995 = (1996 - 1978) * 365 - 1;
  state = {
    ...state,
    totalDay: dayEnd1995,
    totalWeek: Math.floor(dayEnd1995 / 7),
  };
  state = tickWeek(state);
  assert.ok(
    state.cpus.some((c) => c.ownerId === '3dforge' && c.hardwareClass === 'gpu'),
    '3DForge should debut a GPU'
  );
  assert.ok(
    state.cpus.some((c) => c.ownerId === 'nvidium' && c.hardwareClass === 'gpu'),
    'Nvidium should debut a GPU in 1996'
  );
});

test('higher node maturity improves perfect yield and reduces red/amber defects', () => {
  const design: CpuDesignInput = {
    series: 'SE',
    model: '100',
    nodeId: 'node_1500',
    archId: 'arch_cisc8',
    cores: 1,
    clockMhz: 22,
    cacheKb: 4,
    socketId: 'sock_dip40',
    isaIds: [],
    retailPrice: 130,
    launchMarketing: 10_000,
  };
  const immature = calculateCpuSpecs(design, 1981, 15);
  const mature = calculateCpuSpecs(design, 1981, 95);

  assert.ok(mature.perfectYieldPercent > immature.perfectYieldPercent + 15);
  assert.ok(mature.scrapPercent < immature.scrapPercent);
  assert.ok(mature.unitCost < immature.unitCost);
});

test('overclocking increases TDP and shifts thermal status toward critical while reducing yield', () => {
  const baseDesign: CpuDesignInput = {
    series: 'SE',
    model: '100',
    nodeId: 'node_3000',
    archId: 'arch_cisc8',
    cores: 1,
    clockMhz: 6,
    cacheKb: 4,
    socketId: 'sock_dip40',
    isaIds: [],
    retailPrice: 110,
    launchMarketing: 10_000,
  };

  const coolSpecs = calculateCpuSpecs(baseDesign, 1978, 52);
  const ocSpecs = calculateCpuSpecs({ ...baseDesign, clockMhz: 13 }, 1978, 52);

  assert.ok(ocSpecs.tdpWatts > coolSpecs.tdpWatts);
  assert.ok(ocSpecs.perfectYieldPercent < coolSpecs.perfectYieldPercent);
  assert.equal(ocSpecs.thermalStatus, 'critical');
});

test('binning creates instant Lite SKU nested under parent, respects supply cap, and discontinues with parent', () => {
  let state = createInitialState('Vektor', 'ru');
  state = { ...state, phase: 'playing' };
  const design = getDefaultCpuDesign(state);

  state = startCpuDevelopment(state, design);
  const weeksNeeded = state.developingCpu!.weeksTotal;
  for (let i = 0; i < weeksNeeded; i++) {
    state = tickWeek(state);
  }
  state = { ...state, pendingReview: null };
  const matBefore = state.nodeMaturity.node_3000;
  state = tickWeek(state);
  state = tickWeek(state);
  assert.ok(state.nodeMaturity.node_3000 > matBefore, 'Manufacturing should increase node maturity');

  const parent = state.cpus.find((c) => c.ownerId === 'player' && c.active)!;
  assert.ok((parent.binnablePercent ?? 0) > 5, 'Parent should have >5% binnable amber dies');

  const preview = calculateBinnedPreview(parent, 1978);
  assert.ok(preview.clockMhz < parent.clockMhz);
  assert.ok(preview.tdpWatts < parent.tdpWatts);
  assert.ok(preview.unitCost < parent.unitCost * 0.5);

  state = createBinnedSku(state, parent.id, 'SE-100 Lite', preview.expectedPrice);
  const binned = state.cpus.find((c) => c.isBinned && c.parentCpuId === parent.id)!;
  assert.ok(binned, 'Binned SKU should launch instantly');
  assert.equal(binned.active, true);

  state = tickWeek(state);
  const updatedBinned = state.cpus.find((c) => c.id === binned.id)!;
  assert.ok(updatedBinned.weeklyUnits > 0, 'Binned SKU should sell units');
  assert.ok(
    updatedBinned.weeklyUnits <= (updatedBinned.weeklySupplyCap ?? Infinity),
    'Binned SKU sales must not exceed amber die supply cap'
  );
  assert.ok(
    state.playerSegmentShares.budget > 0 ||
      state.playerSegmentShares.mainstream > 0 ||
      state.playerSegmentShares.enthusiast > 0
  );

  state = discontinueCpu(state, parent.id);
  assert.equal(state.cpus.find((c) => c.id === parent.id)!.active, false);
  assert.equal(state.cpus.find((c) => c.id === binned.id)!.active, false);
});

test('live price & marketing adjustments work and AI rivals cut prices when outsold', () => {
  let state = createInitialState('Vektor', 'ru');
  state = { ...state, phase: 'playing' };
  const design: CpuDesignInput = {
    ...getDefaultCpuDesign(state),
    clockMhz: 10,
    retailPrice: 70,
    launchMarketing: 30_000,
  };
  state = startCpuDevelopment(state, design);
  const weeks = state.developingCpu!.weeksTotal;
  for (let i = 0; i < weeks; i++) state = tickWeek(state);
  state = { ...state, pendingReview: null };

  const playerChip = state.cpus.find((c) => c.ownerId === 'player' && c.active)!;
  state = adjustCpuPrice(state, playerChip.id, 65);
  state = adjustCpuMarketing(state, playerChip.id, 1500);
  const updated = state.cpus.find((c) => c.id === playerChip.id)!;
  assert.equal(updated.retailPrice, 65);
  assert.equal(updated.weeklyMarketing, 1500);

  for (let i = 0; i < 20; i++) {
    state = tickWeek(state);
  }
  const anyRivalCut = state.cpus.some(
    (c) => c.ownerId !== 'player' && (c.priceCutCount ?? 0) > 0
  );
  assert.equal(anyRivalCut, true, 'AI rivals should dynamically cut price when outsold');
});

test('migrateGameState safely upgrades legacy 3-rival v1 saves to 8 rivals, 4 classes & events', () => {
  const legacySave = {
    phase: 'playing',
    language: 'ru',
    companyName: 'Old Fab Co',
    cash: 185000,
    totalWeek: 24,
    speed: 1,
    brandHype: 35,
    weeklyMarketingBudget: 1500,
    unlockedTechIds: ['node_3000', 'node_1500', 'arch_cisc8', 'cores_1', 'cache_4', 'sock_dip40'],
    activeResearch: null,
    developingCpu: null,
    cpus: [
      {
        id: 'cpu_old_1',
        ownerId: 'player',
        ownerName: 'Old Fab Co',
        name: 'OLD-100',
        nodeNm: 3000,
        archNameRu: '8-бит CISC',
        archNameEn: '8-bit CISC',
        cores: 1,
        clockMhz: 8,
        cacheKb: 4,
        socketName: 'DIP-40',
        dieSizeMm2: 59,
        tdpWatts: 8,
        yieldPercent: 78,
        singleCoreScore: 15,
        multiCoreScore: 15,
        unitCost: 22,
        retailPrice: 99,
        launchMarketing: 5000,
        releaseWeek: 10,
        releaseYear: 1978,
        reviewScore: 7.2,
        weeklyUnits: 200,
        totalUnits: 2000,
        weeklyRevenue: 19800,
        weeklyProfit: 15400,
        totalProfit: 154000,
        active: true,
      },
    ],
    competitors: createInitialState().competitors.slice(0, 3),
    loans: [],
    lastWeekFinance: {
      revenue: 19800,
      cogs: 4400,
      overhead: 2700,
      marketing: 1500,
      interest: 0,
      rdSpend: 0,
      netProfit: 11200,
    },
    totalRevenueAllTime: 198000,
    totalProfitAllTime: 112000,
    history: createInitialState().history,
    news: [],
    pendingReview: null,
    playerMarketShare: 12.5,
    nextCpuCounter: 12,
  };

  const migrated = migrateGameState(legacySave);
  assert.ok(migrated !== null);
  assert.equal(migrated!.companyName, 'Old Fab Co');
  assert.equal(migrated!.competitors.length, 8, 'Legacy 3-rival save should expand cleanly to 8 rivals');
  assert.ok(migrated!.unlockedTechIds.includes('class_cpu'));
  assert.ok(migrated!.unlockedTechIds.includes('topo_monolithic'));
  assert.ok(migrated!.unlockedTechIds.includes('topo_mesh'));
  assert.equal(migrated!.cpus[0].hardwareClass, 'cpu');
  assert.equal(migrated!.cpus[0].topology, 'monolithic');
  assert.deepEqual(migrated!.activeEvents, []);

  const next = tickWeek(migrated!);
  assert.equal(next.totalWeek, 25);
});

test('R&D research unlocks new node at 15% maturity, auto-unlocks GPU SIMD topology, and loans work cleanly', () => {
  let state = createInitialState('Vektor', 'en');
  state = {
    ...state,
    phase: 'playing',
    totalDay: 16 * 365,
    totalWeek: Math.floor((16 * 365) / 7),
    cash: 6_000_000,
    unlockedTechIds: [...state.unlockedTechIds, 'node_350'],
  };
  state = startResearch(state, 'class_gpu');
  const gpuWeeks = state.activeResearch!.weeksTotal;
  for (let i = 0; i < gpuWeeks + 1; i++) state = tickWeek(state);
  assert.ok(state.unlockedTechIds.includes('class_gpu'));
  assert.ok(state.unlockedTechIds.includes('topo_simd'), 'Unlocking GPU should auto-unlock SIMD Matrix topology');

  state = startResearch(state, 'node_1500');
  const weeks = state.activeResearch!.weeksTotal;
  for (let i = 0; i < weeks + 1; i++) state = tickWeek(state);

  assert.ok(state.unlockedTechIds.includes('node_1500'));
  assert.equal(state.nodeMaturity.node_1500, 15);

  const cashBefore = state.cash;
  state = takeLoan(state, 'loan_seed');
  assert.equal(state.cash, cashBefore + 150_000);
  state = repayLoan(state, state.loans[0].id);
  assert.equal(state.cash, cashBefore);
});

test('press review flags overheating and overpriced chips with clear tags', () => {
  const state = createInitialState('Vektor', 'ru');
  const badDesign: CpuDesignInput = {
    series: 'HOT',
    model: '99',
    nodeId: 'node_3000',
    archId: 'arch_cisc8',
    cores: 1,
    clockMhz: 13,
    cacheKb: 4,
    socketId: 'sock_dip40',
    isaIds: [],
    retailPrice: 450,
    launchMarketing: 0,
  };
  const specs = calculateCpuSpecs(badDesign, 1978, 52);
  const mockCpu = {
    ...state.cpus[0],
    id: 'test_hot',
    ownerId: 'player' as const,
    name: 'HOT-99',
    tdpWatts: specs.tdpWatts,
    multiCoreScore: specs.multiCoreScore,
    retailPrice: badDesign.retailPrice,
    launchMarketing: 0,
  };
  const review = generatePressReview(mockCpu, specs, state.cpus, 1978);
  assert.ok(review.tags.includes('overheating'));
  assert.ok(review.tags.includes('overpriced'));
  assert.ok(review.tags.includes('low_marketing'));
});

test('facility tier evolves across 4 tiers, detects overheating, and maps chip package eras', async () => {
  const {
    getChipPackageEra,
    getCpuHealthStatus,
    getFacilityTier,
    hasOverheatingCpu,
  } = await import('./labTier');

  const starter = createInitialState('Vektor', 'ru');
  assert.equal(getFacilityTier(starter), 1);
  assert.equal(hasOverheatingCpu(starter), false);

  const tier2 = {
    ...starter,
    unlockedTechIds: [...starter.unlockedTechIds, 'node_800'],
  };
  assert.equal(getFacilityTier(tier2), 2);

  const tier3 = {
    ...starter,
    unlockedTechIds: [...starter.unlockedTechIds, 'node_130'],
  };
  assert.equal(getFacilityTier(tier3), 3);

  const tier4 = {
    ...starter,
    unlockedTechIds: [...starter.unlockedTechIds, 'node_7'],
  };
  assert.equal(getFacilityTier(tier4), 4);

  assert.equal(getChipPackageEra(3000), 'classic');
  assert.equal(getChipPackageEra(1000), 'classic');
  assert.equal(getChipPackageEra(600), 'golden');
  assert.equal(getChipPackageEra(180), 'golden');
  assert.equal(getChipPackageEra(130), 'modern');
  assert.equal(getChipPackageEra(3), 'modern');

  const hotCpu = {
    ...starter.cpus[0],
    id: 'p_hot',
    ownerId: 'player' as const,
    active: true,
    tdpWatts: 65,
    weeklyProfit: 1200,
    weeklyUnits: 120,
    releaseWeek: 0,
    reviewScore: 7.5,
  };
  const hotState = { ...starter, cpus: [...starter.cpus, hotCpu] };
  assert.equal(hasOverheatingCpu(hotState), true);
  assert.equal(getCpuHealthStatus(hotCpu, 2, 1978), 'warning');

  const losingCpu = { ...hotCpu, tdpWatts: 10, weeklyProfit: -500 };
  assert.equal(getCpuHealthStatus(losingCpu, 4, 1978), 'loss');

  const healthyCpu = { ...hotCpu, tdpWatts: 10, weeklyProfit: 5000 };
  assert.equal(getCpuHealthStatus(healthyCpu, 4, 1978), 'strong');
});

test('in-house Foundry provides wafer discounts, shortage immunity, +50% faster node maturity, and spare capacity leasing', () => {
  let state = createInitialState('FabCorp', 'ru');
  state = { ...state, phase: 'playing', cash: 5_000_000 };
  assert.equal(state.foundry.tier, 0);

  // Fabless gets hit by Chip Shortage surcharge (1.35x)
  assert.equal(getEffectiveWaferCostMult(state.foundry, 1.35), 1.35);

  // Upgrade to Tier 1 Pilot Fab ($650k, 22% off -> 0.78)
  state = upgradeFoundry(state);
  assert.equal(state.foundry.tier, 1);
  assert.equal(state.cash, 5_000_000 - 650_000);

  // Tier 1 gets 22% wafer discount AND immunity to shortage surcharge (1.35 -> capped at 1.0 -> 0.78)
  assert.equal(getEffectiveWaferCostMult(state.foundry, 1.0), 0.78);
  assert.equal(getEffectiveWaferCostMult(state.foundry, 1.35), 0.78);

  // Upgrade to Tier 2 Mass Fab ($3.2M, 34% off -> 0.66)
  state = upgradeFoundry(state);
  assert.equal(state.foundry.tier, 2);
  assert.equal(getEffectiveWaferCostMult(state.foundry, 1.4), 0.66);

  // Spare capacity leasing defaults ON when owning a fab; verify toggling off -> 0 income and back on -> positive income
  assert.equal(state.foundry.leaseSpareCapacity, true);
  state = toggleLeaseSpareCapacity(state);
  assert.equal(state.foundry.leaseSpareCapacity, false);
  state = tickWeek(state);
  assert.equal(state.lastWeekFinance.fabLeaseIncome ?? 0, 0, 'Disabled leasing should yield $0 lease income');
  state = toggleLeaseSpareCapacity(state);
  assert.equal(state.foundry.leaseSpareCapacity, true);
  state = tickWeek(state);
  assert.ok((state.lastWeekFinance.fabLeaseIncome ?? 0) > 0, 'Leasing spare capacity must generate weekly passive income');
  assert.ok((state.lastWeekFinance.fabUpkeep ?? 0) > 0, 'In-house fab should charge weekly upkeep');
  assert.ok(state.foundry.utilizationPct >= 0 && state.foundry.utilizationPct <= 100);

  // Verify +50% faster node maturity growth compared to Fabless
  let fablessState = createInitialState('FablessCo', 'en');
  fablessState = { ...fablessState, phase: 'playing', cash: 5_000_000 };
  let ownedState = upgradeFoundry({ ...fablessState });

  const design = getDefaultCpuDesign(fablessState);
  fablessState = startCpuDevelopment(fablessState, design);
  ownedState = startCpuDevelopment(ownedState, design);
  const w = fablessState.developingCpu!.weeksTotal;
  for (let i = 0; i < w; i++) {
    fablessState = tickWeek(fablessState);
    ownedState = tickWeek(ownedState);
  }
  fablessState = { ...fablessState, pendingReview: null };
  ownedState = { ...ownedState, pendingReview: null };

  const matFablessBefore = fablessState.nodeMaturity.node_3000;
  const matOwnedBefore = ownedState.nodeMaturity.node_3000;
  for (let i = 0; i < 4; i++) {
    fablessState = tickWeek(fablessState);
    ownedState = tickWeek(ownedState);
  }
  const deltaFabless = fablessState.nodeMaturity.node_3000 - matFablessBefore;
  const deltaOwned = ownedState.nodeMaturity.node_3000 - matOwnedBefore;
  assert.ok(deltaOwned > deltaFabless * 1.3, `Own Fab maturity gain (${deltaOwned}) should outpace fabless (${deltaFabless})`);
});

test('OEM contracts can be accepted, evaluated live, fulfilled on Tape-Out with milestone + royalties, or abandoned', () => {
  let state = createInitialState('OemCorp', 'ru');
  state = { ...state, phase: 'playing', cash: 1_000_000 };
  assert.ok(state.availableContracts.length >= 1, 'Initial state should seed era-appropriate OEM contract offers');
  assert.equal(state.unreadContractOffers, true);

  state = markContractsRead(state);
  assert.equal(state.unreadContractOffers, false);

  const firstOffer = state.availableContracts[0];
  state = acceptContract(state, firstOffer.id);
  assert.ok(state.activeContract !== null);
  assert.equal(state.activeContract!.id, firstOffer.id);
  assert.equal(state.activeContract!.status, 'active');

  // Construct a compliant design matching the active contract
  const base = getDefaultCpuDesign(state);
  const compliantDesign: CpuDesignInput = {
    ...base,
    clockMhz: Math.min(12, Math.max(base.clockMhz, 9)),
    retailPrice: 120,
    launchMarketing: 10_000,
  };
  const specs = calculateCpuSpecs(compliantDesign, 1978, state.nodeMaturity[compliantDesign.nodeId] ?? 52);
  const evalResult = evaluateDesignForContract(state.activeContract!, compliantDesign, specs);
  assert.equal(evalResult.classMatch, true);

  // Guarantee contract thresholds match so Tape-Out fulfills cleanly
  const tunedContract = {
    ...state.activeContract!,
    minPerfScore: Math.max(1, Math.floor(specs.multiCoreScore * 0.8)),
    maxTdpWatts: specs.tdpWatts + 10,
    maxUnitCost: specs.unitCost + 20,
  };
  state = {
    ...state,
    activeContract: tunedContract,
  };

  const hypeBefore = state.brandHype;
  state = startCpuDevelopment(state, compliantDesign);
  const cashBeforeTapeOut = state.cash;
  const weeks = state.developingCpu!.weeksTotal;
  for (let i = 0; i < weeks; i++) {
    state = tickWeek(state);
  }

  assert.ok(state.pendingReview !== null, 'Tape-Out should create a press review');
  assert.ok(state.pendingReview!.fulfilledContract, 'Press review should include fulfilled OEM contract summary');
  assert.equal(state.pendingReview!.fulfilledContract!.clientName, tunedContract.clientName);
  assert.ok(state.brandHype > hypeBefore, 'Fulfilling OEM contract should boost brand hype');
  assert.ok(
    state.cash > cashBeforeTapeOut + tunedContract.milestoneBonus * 0.5,
    'Milestone bonus should be credited upon fulfillment'
  );
  assert.equal(state.activeContract, null);
  assert.ok(state.completedContracts.some((c) => c.id === tunedContract.id && c.status === 'completed'));

  // Ongoing weekly royalties should pay out on subsequent ticks
  state = { ...state, pendingReview: null };
  state = tickWeek(state);
  assert.ok((state.lastWeekFinance.royaltyIncome ?? 0) >= tunedContract.weeklyRoyalty);

  // Test abandonContract on another available offer (if any, or create one)
  if (state.availableContracts.length > 0) {
    const secondOffer = state.availableContracts[0];
    state = acceptContract(state, secondOffer.id);
    assert.equal(state.activeContract?.id, secondOffer.id);
    state = abandonContract(state);
    assert.equal(state.activeContract, null);
  }
});

test('press review awards Platinum/Gold/Silver tiers and legacy migration safely defaults foundry & contracts', () => {
  const state = createInitialState('AwardCo', 'en');
  const design = getDefaultCpuDesign(state);
  const specs = calculateCpuSpecs({ ...design, clockMhz: 10 }, 1978, 85);
  const monsterCpu = {
    ...state.cpus[0],
    id: 'cpu_legend',
    ownerId: 'player' as const,
    name: 'LEGEND-1',
    tdpWatts: 6,
    multiCoreScore: 500,
    singleCoreScore: 500,
    retailPrice: 40,
    launchMarketing: 50_000,
  };
  const review = generatePressReview(monsterCpu, { ...specs, thermalStatus: 'cool' }, state.cpus, 1978);
  assert.ok(review.overallScore >= 9.0, `Expected flagship legend score >= 9.0, got ${review.overallScore}`);
  assert.equal(review.awardTier, 'platinum');

  // Verify migrateGameState safely defaults missing foundry & contracts fields
  const rawLegacy: Record<string, unknown> = {
    ...createInitialState('LegacyCorp', 'ru'),
    foundry: undefined,
    availableContracts: undefined,
    activeContract: undefined,
    completedContracts: undefined,
    unreadContractOffers: undefined,
  };
  const migrated = migrateGameState(rawLegacy);
  assert.ok(migrated !== null);
  assert.equal(migrated!.foundry.tier, 0);
  assert.equal(typeof migrated!.foundry.leaseSpareCapacity, 'boolean');
  assert.ok(Array.isArray(migrated!.availableContracts) && migrated!.availableContracts.length > 0);
});

test('compact currency & number formatting covers $950, $K, $M, $B, and $T cleanly', () => {
  assert.equal(formatMoney(950, true), '$950');
  assert.equal(formatMoney(14_200, true), '$14.2K');
  assert.equal(formatMoney(3_850_000, true), '$3.85M');
  assert.equal(formatMoney(1_420_000_000, true), '$1.42B');
  assert.equal(formatMoney(2_100_000_000_000, true), '$2.10T');
  assert.equal(formatMoney(-42_500, true), '-$42.5K');
  assert.equal(formatNumber(950), '950');
  assert.equal(formatNumber(24_600), '24.6K');
  assert.equal(formatNumber(1_850_000_000), '1.85B');
});

test('foundry spare capacity leasing is strictly capped vs upkeep (never an infinite-money exploit)', () => {
  for (const tier of [1, 2, 3, 4] as const) {
    const spec = getFoundrySpec(tier);
    const metrics = computeFoundryUtilization(
      {
        tier,
        leaseSpareCapacity: true,
        utilizationPct: 0,
        lastWeekLeaseIncome: 0,
        lastWeekUpkeep: 0,
        totalWaferSavings: 0,
      },
      0
    );
    assert.ok(
      metrics.weeklyLeaseIncome <= Math.round(spec.weeklyUpkeep * 1.18),
      `Tier ${tier} lease (${metrics.weeklyLeaseIncome}) must not exceed 1.18x upkeep (${spec.weeklyUpkeep})`
    );
  }
});

test('emergency credit rescue triggers after 4 consecutive deeply negative weeks and avoids abrupt soft-lock', () => {
  let state = createInitialState('CrisisCo', 'ru');
  state = {
    ...state,
    phase: 'playing',
    cash: -60_000,
    weeklyMarketingBudget: 5_000,
  };

  for (let i = 0; i < 4; i++) {
    state = tickWeek(state);
  }

  assert.equal(state.phase, 'playing', 'Should offer rescue credit instead of immediate game over');
  assert.equal(state.speed, 0, 'Simulation must pause while emergency rescue modal is active');
  assert.ok(state.emergencyCreditOffer !== null, 'Emergency credit offer must be generated');
  assert.ok(state.emergencyCreditOffer!.amount > 60_000);

  // Accepting rescue injects cash, adds structured loan, resets negative counter, and resumes speed
  const rescued = acceptEmergencyCredit(state);
  assert.ok(rescued.cash > 50_000, 'Accepted rescue should restore positive operating cash');
  assert.equal(rescued.emergencyCreditOffer, null);
  assert.equal(rescued.negativeCashWeeks, 0);
  assert.equal(rescued.emergencyRescuesUsed, 1);
  assert.equal(rescued.loans.length, 1);
  assert.equal(rescued.speed, 1);

  // Declining rescue cleanly transitions to gameover
  const bankrupt = declineEmergencyCredit(state);
  assert.equal(bankrupt.phase, 'gameover');
  assert.equal(bankrupt.speed, 0);
});

test('AI competitors scale cleanly through 2035+, retire obsolete chips, and never cut below production cost', () => {
  let state = createInitialState('FutureCorp', 'en');
  // Jump to year 2033 in real 365-day calendar
  const day2033 = (2033 - 1978) * 365;
  state = {
    ...state,
    phase: 'playing',
    totalDay: day2033,
    totalWeek: Math.floor(day2033 / 7),
    cash: 500_000_000,
  };
  for (let i = 0; i < 6; i++) {
    state = tickWeek(state);
  }
  const activeRivals2033 = state.cpus.filter((c) => c.ownerId !== 'player' && c.active);
  assert.ok(activeRivals2033.length >= 6, 'Rivals across classes should be active in 2033');
  assert.ok(
    activeRivals2033.some((c) => c.nodeNm <= 5),
    'Rivals should scale down to cutting-edge 3nm-10Å nodes by 2033'
  );
  for (const r of activeRivals2033) {
    assert.ok(
      r.retailPrice >= Math.round(r.unitCost * 1.1),
      `Rival ${r.name} price ($${r.retailPrice}) must stay above production cost ($${r.unitCost})`
    );
  }
});

test('stress-test & benchmark duel detects thermal throttling on OC chips and compares 4 metrics against closest rival', () => {
  const state = createInitialState('BenchCo', 'ru');
  const baseDesign = getDefaultCpuDesign(state);
  const coolSpecs = calculateCpuSpecs({ ...baseDesign, clockMhz: 7, retailPrice: 115 }, 1978, 52);
  const coolReport = computeBenchmarkDuel(
    { ...baseDesign, clockMhz: 7, retailPrice: 115 },
    coolSpecs,
    state.cpus,
    1978
  );
  assert.equal(coolReport.willThrottle, false);
  assert.equal(coolReport.metrics.length, 4);
  assert.equal(coolReport.opponent.isEraReference, false, 'Should match an active 1978 rival CPU');
  assert.equal(coolReport.samples[0].tempC, 35, 'Burn-in curve starts at 35°C idle baseline');

  // Extreme overclock should trigger thermal throttling & overheat verdict
  const ocDesign = { ...baseDesign, clockMhz: 13, retailPrice: 120 };
  const ocSpecs = calculateCpuSpecs(ocDesign, 1978, 52);
  const ocReport = computeBenchmarkDuel(ocDesign, ocSpecs, state.cpus, 1978);
  assert.equal(ocReport.willThrottle, true);
  assert.equal(ocReport.verdict, 'overheat');
  assert.ok(ocReport.minClockPct < 92, 'Throttled chip should dip effective clock %');
  assert.ok(ocReport.peakTempC >= 95, 'Throttled chip peak temp should climb >= 95°C');
});

test('difficulty presets scale starting cash, R&D costs, errata risk, and allow mid-game switching', () => {
  const casual = createInitialState('EasyCo', 'ru', 'casual');
  const balanced = createInitialState('StdCo', 'ru', 'balanced');
  const tycoon = createInitialState('HardCo', 'ru', 'tycoon');

  assert.equal(casual.cash, 360_000);
  assert.equal(balanced.cash, 250_000);
  assert.equal(tycoon.cash, 180_000);

  const nodeTech = TECH_BY_ID['node_1500'];
  const effCasual = getTechEffectiveResearch(nodeTech, 1982, 'casual');
  const effTycoon = getTechEffectiveResearch(nodeTech, 1982, 'tycoon');
  assert.ok(effCasual.effectiveCost < effTycoon.effectiveCost);

  const riskCasual = calculateErrataRisk(1.15, 'hot', 25, 'casual');
  const riskTycoon = calculateErrataRisk(1.15, 'hot', 25, 'tycoon');
  assert.ok(riskTycoon > riskCasual);

  const switched = setDifficulty(balanced, 'tycoon');
  assert.equal(switched.difficulty, 'tycoon');
});

test('Marathon Ahead-of-Era R&D Penalty Wall enforces 1x/4x/10x/20x/35x+ cost and 1.0x-4.0x duration scaling', () => {
  const node1500 = TECH_BY_ID['node_1500']; // historical year 1981
  const inEra = getTechEffectiveResearch(node1500, 1981, 'balanced');
  const early1 = getTechEffectiveResearch(node1500, 1980, 'balanced');
  const early2 = getTechEffectiveResearch(node1500, 1979, 'balanced');
  const early3 = getTechEffectiveResearch(node1500, 1978, 'balanced');
  const early4 = getTechEffectiveResearch(node1500, 1977, 'balanced');

  assert.equal(inEra.isAhead, false);
  assert.equal(inEra.multiplier, 1);
  assert.equal(inEra.effectiveCost, node1500.cost);

  assert.equal(early1.isAhead, true);
  assert.equal(early1.multiplier, 4);
  assert.equal(early1.timeMultiplier, 1.5);

  assert.equal(early2.multiplier, 10);
  assert.equal(early2.timeMultiplier, 2.0);

  assert.equal(early3.multiplier, 20);
  assert.equal(early3.timeMultiplier, 2.5);

  assert.equal(early4.multiplier, 35);
  assert.equal(early4.timeMultiplier, 3.0);

  const node3nm = TECH_BY_ID['node_3']; // historical target 2022
  const wayEarly = getTechEffectiveResearch(node3nm, 1995, 'balanced');
  assert.equal(wayEarly.isAhead, true);
  assert.ok(wayEarly.multiplier >= 300, '27 years early must trigger massive punitive wall');
  assert.equal(wayEarly.timeMultiplier, 4.0, 'Time multiplier caps at 4.0x');

  // Verify startResearch charges effective ahead-of-era cost & days
  let state = createInitialState('EarlyCo', 'en', 'balanced');
  state = {
    ...state,
    phase: 'playing',
    totalDay: 0,
    totalWeek: 0,
    cash: 25_000_000,
    unlockedTechIds: [...state.unlockedTechIds, 'node_1500'],
  };
  const node800 = TECH_BY_ID['node_800']; // target 1986 -> 8 yrs early in 1978
  const eff800 = getTechEffectiveResearch(node800, 1978, 'balanced');
  assert.equal(eff800.isAhead, true);
  assert.equal(eff800.multiplier, 20 + (8 - 3) * 15);
  const cashBefore = state.cash;
  state = startResearch(state, 'node_800');
  assert.equal(state.cash, cashBefore - eff800.effectiveCost);
  assert.equal(state.activeResearch?.daysTotal, eff800.effectiveDays);
});

test('engineering trade-offs enforce monolithic die yield penalty vs Chiplets and Errata risk scaling', () => {
  const hugeMono: CpuDesignInput = {
    hardwareClass: 'cpu',
    topology: 'monolithic',
    series: 'SE',
    model: '9000',
    nodeId: 'node_14',
    archId: 'arch_chiplet',
    cores: 32,
    clockMhz: 4800,
    cacheKb: 65536,
    socketId: 'sock_am5',
    isaIds: ['isa_x64'],
    retailPrice: 799,
    launchMarketing: 50_000,
  };
  const monoSpecs = calculateCpuSpecs(hugeMono, 2016, 40, 1.0, 'balanced');
  const chipletSpecs = calculateCpuSpecs(
    { ...hugeMono, topology: 'chiplet' },
    2016,
    40,
    1.0,
    'balanced'
  );

  assert.ok(
    monoSpecs.monolithYieldPenaltyPct > 0,
    'Huge monolithic die must incur an explicit yield penalty'
  );
  assert.equal(
    chipletSpecs.monolithYieldPenaltyPct,
    0,
    'Chiplet MCM must eliminate monolithic die yield penalty'
  );
  assert.ok(
    chipletSpecs.perfectYieldPercent > monoSpecs.perfectYieldPercent + 10,
    'Chiplet MCM should decisively outperform huge monolithic die yield'
  );

  // Conservative mature chip has 0% errata risk; OC immature chip has steep risk
  const safeSpecs = calculateCpuSpecs(
    { ...hugeMono, cores: 4, clockMhz: 2600, cacheKb: 4096 },
    2018,
    90,
    1.0,
    'balanced'
  );
  const riskySpecs = calculateCpuSpecs(
    { ...hugeMono, clockMhz: 5600 },
    2016,
    18,
    1.0,
    'balanced'
  );
  assert.equal(safeSpecs.errataRisk, 0);
  assert.ok(riskySpecs.errataRisk >= 20, `Expected high errataRisk >= 20%, got ${riskySpecs.errataRisk}%`);
});

test('Silicon Errata crisis supports Patch (-12% perf), Recall (cash + 2w pause + hype), and Cover-Up scandal leak', () => {
  let base = createInitialState('ErrataCo', 'ru', 'balanced');
  base = { ...base, phase: 'playing', cash: 1_500_000, brandHype: 50 };
  const design = getDefaultCpuDesign(base);
  base = startCpuDevelopment(base, design);
  const w = base.developingCpu!.weeksTotal;
  for (let i = 0; i < w; i++) base = tickWeek(base);
  base = { ...base, pendingReview: null };
  base = tickWeek(base);

  const playerCpu = base.cpus.find((c) => c.ownerId === 'player' && c.active)!;
  const alert = createErrataAlertForCpu(playerCpu, base.totalWeek, 1978);
  const crisisState = { ...base, pendingErrata: alert, speed: 0 as const };

  // 1. Microcode Patch: free, -12% perf, -0.6 score
  const patched = resolveErrata(crisisState, 'patch');
  assert.equal(patched.pendingErrata, null);
  assert.equal(patched.cash, crisisState.cash);
  const patchedCpu = patched.cpus.find((c) => c.id === playerCpu.id)!;
  assert.equal(patchedCpu.errataResolved, 'patched');
  assert.ok(patchedCpu.multiCoreScore < playerCpu.multiCoreScore);
  assert.ok(patchedCpu.reviewScore < playerCpu.reviewScore);

  // 2. Full Hardware Recall: costs recallCost, pauses sales 2w, +8% brandHype
  const recalled = resolveErrata(crisisState, 'recall');
  assert.equal(recalled.pendingErrata, null);
  assert.equal(recalled.cash, crisisState.cash - alert.recallCost);
  assert.equal(recalled.brandHype, crisisState.brandHype + 8);
  const recalledCpu = recalled.cpus.find((c) => c.id === playerCpu.id)!;
  assert.equal(recalledCpu.recallPauseWeeks, 2);
  const after1w = tickWeek(recalled);
  const pausedCpu = after1w.cpus.find((c) => c.id === playerCpu.id)!;
  assert.equal(pausedCpu.weeklyUnits, 0, 'Recalled chip must halt sales during 2-week recall');

  // 3. Cover-Up: $0 upfront, deterministic leak triggers scandal fine, -25 hype, exposed flag
  const covered = resolveErrata(crisisState, 'coverup');
  assert.equal(covered.cash, crisisState.cash);
  assert.equal(covered.pendingCoverupLeaks?.length, 1);
  // Force leak to trigger next week
  const leakingState = {
    ...covered,
    pendingCoverupLeaks: [
      {
        ...covered.pendingCoverupLeaks![0],
        willLeak: true,
        leakWeek: covered.totalWeek + 1,
      },
    ],
  };
  const afterLeak = tickWeek(leakingState);
  assert.ok(afterLeak.brandHype <= covered.brandHype - 20, 'Exposed cover-up must crash brand hype');
  assert.ok(afterLeak.cash < covered.cash, 'Exposed cover-up must levy regulatory fine');
  const exposedCpu = afterLeak.cpus.find((c) => c.id === playerCpu.id)!;
  assert.equal(exposedCpu.errataResolved, 'exposed');
});

test('Stock Market IPO raises 25% equity cash at >=$5M valuation, pays 10% dividend, and M&A acquires AI rivals', () => {
  let state = createInitialState('TitanSilicon', 'en', 'balanced');
  state = { ...state, phase: 'playing', cash: 400_000 };

  // Below $5M valuation -> IPO blocked
  assert.ok(computePlayerValuation(state) < IPO_MIN_VALUATION);
  const blockedIpo = launchIpo(state);
  assert.equal(blockedIpo.stockMarket?.ipoCompleted, false);

  // Boost valuation past $5M -> IPO succeeds and injects 25% equity cash
  state = {
    ...state,
    cash: 12_000_000,
    brandHype: 75,
    playerMarketShare: 30,
  };
  const valBefore = computePlayerValuation(state);
  assert.ok(valBefore >= IPO_MIN_VALUATION);
  state = {
    ...state,
    stockMarket: {
      ipoCompleted: false,
      equitySoldPct: 0,
      playerValuation: valBefore,
      valuationHistory: [valBefore],
      lastDividendPaid: 0,
    },
  };
  const afterIpo = launchIpo(state);
  assert.equal(afterIpo.stockMarket?.ipoCompleted, true);
  assert.equal(afterIpo.stockMarket?.equitySoldPct, 25);
  assert.ok(
    afterIpo.cash >= state.cash + Math.round(valBefore * 0.25) - 5_000,
    'IPO should inject 25% valuation cash'
  );

  // M&A: Buy 25% stake then full buyout of Intellix (give Intellix a node the player lacks)
  let maState = {
    ...afterIpo,
    cash: 150_000_000,
    competitors: afterIpo.competitors.map((c) =>
      c.id === 'intellix' ? { ...c, nodeIndex: 2 } : c
    ),
  };
  maState = buyCompetitorStake(maState, 'intellix', false);
  const after25 = maState.competitors.find((c) => c.id === 'intellix')!;
  assert.equal(after25.playerOwnershipPct, 25);
  assert.equal(Boolean(after25.acquired), false);

  maState = buyCompetitorStake(maState, 'intellix', true);
  const acquired = maState.competitors.find((c) => c.id === 'intellix')!;
  assert.equal(acquired.acquired, true);
  assert.equal(acquired.playerOwnershipPct, 100);
  assert.equal(acquired.marketShare, 0);
  assert.ok(
    maState.unlockedTechIds.includes('node_1500'),
    'Acquiring Intellix should transfer unresearched nodes'
  );
  assert.equal(
    maState.cpus.some((c) => c.ownerId === 'intellix' && c.active),
    false,
    'Acquired rival active chips should retire as hostile competitors'
  );
  assert.ok(maState.latestAcquisitionBanner?.competitorId === 'intellix');
  assert.equal(maState.latestAcquisitionBanner?.brandPrefix, 'IX');

  maState = dismissAcquisitionBanner(maState);
  assert.equal(maState.latestAcquisitionBanner, null);
});

test('migrateGameState safely defaults difficulty, stockMarket, errata fields, and museum awardTier', () => {
  const raw: Record<string, unknown> = {
    ...createInitialState('OldSaveCo', 'ru'),
    difficulty: undefined,
    stockMarket: undefined,
    pendingErrata: undefined,
    pendingCoverupLeaks: undefined,
    latestAcquisitionBanner: undefined,
  };
  const migrated = migrateGameState(raw);
  assert.ok(migrated !== null);
  assert.equal(migrated!.difficulty, 'balanced');
  assert.ok(migrated!.stockMarket && migrated!.stockMarket.playerValuation >= 150_000);
  assert.equal(migrated!.pendingErrata, null);
  assert.deepEqual(migrated!.pendingCoverupLeaks, []);
  assert.ok(migrated!.competitors.every((c) => typeof c.valuation === 'number'));
});

test('Daily Calendar advances day-by-day and settles weekly economy strictly once every 7 days (zero 7x inflation)', () => {
  assert.deepEqual(getCalendarFromDay(0), { year: 1978, month: 0, day: 1 });
  assert.equal(formatGameDate(0, 'ru'), '01 Янв 1978');
  assert.equal(formatGameDate(0, 'en'), '01 Jan 1978');
  assert.deepEqual(getCalendarFromDay(365), { year: 1979, month: 0, day: 1 });

  let state = createInitialState('ClockCo', 'ru');
  state = { ...state, phase: 'playing' };
  const initialCash = state.cash;
  const initialHistoryLen = state.history.length;

  // First 6 daily ticks advance totalDay 1..6 without firing weekly economic settlement
  for (let d = 1; d <= 6; d++) {
    state = tickDay(state);
    assert.equal(state.totalDay, d);
    assert.equal(state.totalWeek, 0);
    assert.equal(state.cash, initialCash, `Day ${d} must not double-charge weekly cash`);
    assert.equal(state.history.length, initialHistoryLen);
  }

  // 7th daily tick fires exactly ONE weekly settlement
  state = tickDay(state);
  assert.equal(state.totalDay, 7);
  assert.equal(state.totalWeek, 1);
  assert.equal(state.history.length, initialHistoryLen + 1);
  assert.notEqual(state.cash, initialCash, '7th day must trigger weekly settlement');
});

test('Future Era (2025-2050+) adds Angstrom nodes (10Å/7Å/5Å), 12 passive Micro-Techs, and Quantum/Photonic topologies', () => {
  assert.equal(formatNodeSize(3), '3nm');
  assert.equal(formatNodeSize(1.4), '1.4nm');
  assert.equal(formatNodeSize(1.0), '10Å');
  assert.equal(formatNodeSize(0.7), '7Å');
  assert.equal(formatNodeSize(0.5), '5Å');

  assert.ok(NODES_LIST.some((n) => n.id === 'node_2'));
  assert.ok(NODES_LIST.some((n) => n.id === 'node_1_4'));
  assert.ok(NODES_LIST.some((n) => n.id === 'node_10a' && n.nm === 1.0));
  assert.ok(NODES_LIST.some((n) => n.id === 'node_7a' && n.nm === 0.7));
  assert.ok(NODES_LIST.some((n) => n.id === 'node_5a' && n.nm === 0.5));
  assert.equal(MICROTECH_LIST.length, 12, 'Should include 12 passive micro-tech breakthroughs');

  const futureDesign: CpuDesignInput = {
    hardwareClass: 'cpu',
    topology: 'monolithic',
    series: 'QX',
    model: '9000',
    nodeId: 'node_5a',
    archId: 'arch_photonic',
    cores: 64,
    clockMhz: 7600,
    cacheKb: 262144,
    socketId: 'sock_cryo8192',
    isaIds: ['isa_qisa', 'isa_pisa'],
    retailPrice: 1299,
    launchMarketing: 100_000,
  };

  const baseSpecs = calculateCpuSpecs(futureDesign, 2045, 75, 1.0, 'balanced', []);
  const withMicroTechs = calculateCpuSpecs(
    futureDesign,
    2045,
    75,
    1.0,
    'balanced',
    ['mt_pipelining', 'mt_superscalar', 'mt_smt', 'mt_finfet', 'mt_3dvcache', 'mt_gaa']
  );
  assert.ok(
    withMicroTechs.singleCoreScore > baseSpecs.singleCoreScore * 1.15,
    'Passive Micro-Techs must boost single-core IPC'
  );
  assert.ok(
    withMicroTechs.tdpWatts < baseSpecs.tdpWatts,
    'Passive Micro-Techs (FinFET/BSPDN/Optical) must cut TDP'
  );

  const photonicSpecs = calculateCpuSpecs(
    { ...futureDesign, topology: 'photonic' },
    2045,
    75,
    1.0,
    'balanced',
    []
  );
  assert.ok(
    photonicSpecs.tdpWatts < baseSpecs.tdpWatts * 0.72,
    'Photonic topology should slash TDP ~35%'
  );
  assert.ok(
    photonicSpecs.multiCoreScore > baseSpecs.multiCoreScore * 1.15,
    'Photonic topology should substantially boost multi-core throughput'
  );
});

test('Mid-Cycle Chip Revisions enforce 120-day age gate, cost 20%, run 45-60d, and upgrade perf/TDP/freshness once', () => {
  let state = createInitialState('RevCo', 'ru');
  state = { ...state, phase: 'playing', cash: 2_000_000 };
  const design = getDefaultCpuDesign(state);
  state = startCpuDevelopment(state, design);

  // Advance day-by-day until chip finishes development
  const devDays = state.developingCpu!.daysTotal!;
  for (let d = 0; d < devDays; d++) {
    state = tickDay(state);
  }
  state = { ...state, pendingReview: null };
  const launched = state.cpus.find((c) => c.ownerId === 'player' && c.active)!;
  assert.ok(launched, 'Chip should be launched');

  // Newly launched chip (< 120 days old) must NOT be revision-eligible yet
  assert.equal(isCpuRevisionEligible(launched, state), false);

  // Age chip by REVISION_MIN_AGE_DAYS (120 days)
  state = {
    ...state,
    totalDay: (launched.releaseDay ?? launched.releaseWeek * 7) + REVISION_MIN_AGE_DAYS,
    totalWeek: Math.floor(
      ((launched.releaseDay ?? launched.releaseWeek * 7) + REVISION_MIN_AGE_DAYS) / 7
    ),
  };
  assert.equal(isCpuRevisionEligible(launched, state), true);

  const preview = calculateRevisionPreview(launched, getCurrentYear(state), 60);
  assert.ok(preview.perfBoostPct >= 10 && preview.perfBoostPct <= 15);
  assert.equal(preview.tdpReductionPct, 10);
  assert.ok(preview.durationDays >= 45 && preview.durationDays <= 60);

  const cashBefore = state.cash;
  state = startChipRevision(state, launched.id, `${launched.name} Super`, launched.retailPrice + 15);
  assert.equal(state.cash, cashBefore - preview.revisionCost);
  assert.ok(state.activeRevision !== null);

  // Tick through revision duration
  const revDays = state.activeRevision!.daysTotal;
  for (let d = 0; d < revDays; d++) {
    state = tickDay(state);
  }

  assert.equal(state.activeRevision, null);
  const revised = state.cpus.find((c) => c.id === launched.id)!;
  assert.equal(revised.name, `${launched.name} Super`);
  assert.equal(revised.isRevision, true);
  assert.equal(revised.hasBeenRevised, true);
  assert.equal(revised.revisionBadge, 'SUPER');
  assert.ok(revised.multiCoreScore > launched.multiCoreScore);
  assert.ok(revised.tdpWatts < launched.tdpWatts);
  // Cannot revise the same flagship a second time
  assert.equal(isCpuRevisionEligible(revised, state), false);
});

test('Career Milestones track all 15 goals, unlock permanently with +2% R&D speed boost and +2 Brand Hype', () => {
  assert.equal(CAREER_MILESTONES.length, 15);
  assert.equal(getMilestoneRdSpeedMult([]), 1);
  assert.equal(getMilestoneRdSpeedMult(['m1', 'm2', 'm3', 'm4', 'm5']), 1.1);

  let state = createInitialState('GoalCo', 'ru');
  state = { ...state, phase: 'playing', cash: 5_000_000, brandHype: 30 };
  const design = getDefaultCpuDesign(state);
  state = startCpuDevelopment(state, design);
  const devDays = state.developingCpu!.daysTotal!;
  for (let d = 0; d < devDays; d++) {
    state = tickDay(state);
  }
  state = { ...state, pendingReview: null };

  assert.ok(
    state.completedMilestoneIds.includes('m_first_1m'),
    'Accumulating $5M cash should complete m_first_1m milestone'
  );
  assert.ok(state.latestMilestoneToast !== null);
  assert.ok(state.brandHype >= 32, 'Completing milestone should boost Brand Hype by +2');
});

test('AI competitors stay strictly era-gated and migrateGameState safely upgrades speed=4 & Marathon fields', () => {
  let state = createInitialState('EraCheckCo', 'en');
  state = { ...state, phase: 'playing', totalDay: 0, totalWeek: 0 };
  for (let i = 0; i < 6; i++) {
    state = tickWeek(state);
  }
  // In 1978, rivals must NOT jump to future nodes (node_1500 is 1982 -> > 1978 + 1)
  const active1978Rivals = state.cpus.filter((c) => c.ownerId !== 'player' && c.active);
  for (const r of active1978Rivals) {
    assert.ok(r.nodeNm >= 3000, `1978 rival ${r.name} must stay era-gated at 3000nm, got ${r.nodeNm}nm`);
  }

  // Legacy speed=4 and missing Marathon fields migrate cleanly
  const legacySave: Record<string, unknown> = {
    ...createInitialState('PaceCo', 'ru'),
    speed: 4,
    totalDay: undefined,
    gamePace: undefined,
    smartAutoPause: undefined,
    completedMilestoneIds: undefined,
    activeRevision: undefined,
  };
  const migrated = migrateGameState(legacySave);
  assert.ok(migrated !== null);
  assert.equal(migrated!.speed, 3, 'Legacy speed 4 must clamp cleanly to 3');
  assert.equal(migrated!.gamePace, 'marathon');
  assert.equal(migrated!.smartAutoPause, true);
  assert.deepEqual(migrated!.completedMilestoneIds, []);
  assert.equal(migrated!.activeRevision, null);

  const toggledPace = setGamePace(migrated!, 'quick');
  assert.equal(toggledPace.gamePace, 'quick');
  const toggledPause = setSmartAutoPause(toggledPace, false);
  assert.equal(toggledPause.smartAutoPause, false);
});




