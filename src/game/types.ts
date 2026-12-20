export type Language = 'ru' | 'en';

export type TabId = 'overview' | 'designer' | 'rd' | 'market' | 'finances';

export type GamePhase = 'title' | 'playing' | 'gameover';

export type GameSpeed = 0 | 1 | 2 | 3;

export type GamePace = 'marathon' | 'quick';

export type DifficultyMode = 'casual' | 'balanced' | 'tycoon';

export type MarketSegment = 'budget' | 'mainstream' | 'enthusiast';

export type HardwareClass = 'cpu' | 'gpu' | 'soc' | 'ai';

export type DieTopology =
  | 'monolithic'
  | 'mesh'
  | 'hybrid'
  | 'chiplet'
  | 'simd_array'
  | 'tensor_hbm'
  | 'quantum_hybrid'
  | 'photonic';

export type SubstrateColorway = 'emerald' | 'obsidian' | 'cobalt' | 'crimson';

export type CompetitorId =
  | 'intellix'
  | 'amcore'
  | 'cyrixon'
  | 'motologic'
  | '3dforge'
  | 'nvidium'
  | 'qualtech'
  | 'fruitsilicon';

export type OwnerId = 'player' | CompetitorId;

export interface SegmentShares {
  budget: number;
  mainstream: number;
  enthusiast: number;
}

export type TechCategory =
  | 'node'
  | 'class'
  | 'topology'
  | 'microtech'
  | 'arch'
  | 'cores'
  | 'cache'
  | 'isa'
  | 'socket';

export interface ProcessNodeSpec {
  id: string;
  nm: number;
  label: string;
  year: number;
  cost: number;
  weeks: number;
  maxClockMhz: number;
  densityFactor: number;
  powerFactor: number;
  baseYield: number;
  waferCost: number;
  prereq?: string;
}

export interface TechItem {
  id: string;
  category: TechCategory;
  nameRu: string;
  nameEn: string;
  descRu: string;
  descEn: string;
  year: number;
  cost: number;
  weeks: number;
  prereq?: string;
  nm?: number;
  maxClockMhz?: number;
  densityFactor?: number;
  powerFactor?: number;
  baseYield?: number;
  waferCost?: number;
  ipcMultiplier?: number;
  coreCount?: number;
  cacheKb?: number;
  isaBonus?: number;
  socketPins?: number;
  socketMaxTdp?: number;
  hardwareClass?: HardwareClass;
  topology?: DieTopology;
  // Passive micro-tech bonuses
  passiveIpcPct?: number;
  passiveMcPct?: number;
  passiveTdpPct?: number; // negative = reduction
  passiveClockPct?: number;
  passiveGpuPct?: number;
  passiveAiPct?: number;
}

export type ThermalStatus = 'cool' | 'warm' | 'hot' | 'critical';

export type ValueRating =
  | 'excellent'
  | 'good'
  | 'fair'
  | 'overpriced'
  | 'ripoff';

export interface WaferStats {
  waferDiameterMm: number;
  totalDies: number;
  perfectDies: number;
  binnableDies: number;
  scrapDies: number;
  perfectPct: number;
  binnablePct: number;
  scrapPct: number;
  effectiveCostPerWorkingDie: number;
}

export interface CpuDesignInput {
  hardwareClass?: HardwareClass;
  topology?: DieTopology;
  substrateColorway?: SubstrateColorway;
  series: string;
  model: string;
  nodeId: string;
  archId: string;
  cores: number;
  clockMhz: number;
  cacheKb: number;
  socketId: string;
  isaIds: string[];
  retailPrice: number;
  launchMarketing: number;
  // GPU-specific parameters
  shaderUnits?: number;
  vramGb?: number;
  vramBusBits?: number;
  // Mobile SoC-specific parameters
  socEfficiencyRatio?: number; // % of E-cores (25..75)
  socGpuTier?: number; // 1..4 integrated GPU block
  socHasModem?: boolean;
  // AI NPU-specific parameters
  tensorCores?: number;
  hbmStacks?: number; // 2, 4, 6, 8
}

export interface CalculatedCpuSpecs {
  dieSizeMm2: number;
  effectiveWaferDieMm2: number;
  tdpWatts: number;
  yieldPercent: number;
  perfectYieldPercent: number;
  binnablePercent: number;
  scrapPercent: number;
  nodeMaturity: number;
  waferStats: WaferStats;
  singleCoreScore: number;
  multiCoreScore: number;
  unitCost: number;
  devCost: number;
  devWeeks: number;
  devDays: number;
  thermalStatus: ThermalStatus;
  valueRating: ValueRating;
  expectedPrice: number;
  profitPerUnit: number;
  maxSafeClockMhz: number;
  maxAllowedClockMhz: number;
  errataRisk: number;
  monolithYieldPenaltyPct: number;
}

export type ReviewTagKey =
  | 'great_value'
  | 'overpriced'
  | 'overheating'
  | 'cool_efficient'
  | 'low_marketing'
  | 'strong_hype'
  | 'tech_breakthrough'
  | 'outdated_node'
  | 'perf_king'
  | 'multicore_beast'
  | 'low_yield_warning'
  | 'solid_allrounder';

export interface CriticScore {
  outlet: string;
  score: number;
  focusRu: string;
  focusEn: string;
}

export type AwardTier = 'platinum' | 'gold' | 'silver' | 'bronze' | 'none';

export interface ContractFulfillmentSummary {
  contractId: string;
  clientName: string;
  titleRu: string;
  titleEn: string;
  milestoneBonus: number;
  weeklyRoyalty: number;
  royaltyWeeks: number;
}

export interface PressReview {
  cpuId: string;
  cpuName: string;
  hardwareClass?: HardwareClass;
  overallScore: number;
  awardTier?: AwardTier;
  critics: CriticScore[];
  tags: ReviewTagKey[];
  summaryRu: string;
  summaryEn: string;
  fulfilledContract?: ContractFulfillmentSummary | null;
}

export interface ActiveCpu {
  id: string;
  ownerId: OwnerId;
  ownerName: string;
  name: string;
  hardwareClass?: HardwareClass;
  topology?: DieTopology;
  substrateColorway?: SubstrateColorway;
  nodeId?: string;
  nodeNm: number;
  archNameRu: string;
  archNameEn: string;
  cores: number;
  clockMhz: number;
  cacheKb: number;
  socketName: string;
  shaderUnits?: number;
  vramGb?: number;
  vramBusBits?: number;
  socEfficiencyRatio?: number;
  socGpuTier?: number;
  socHasModem?: boolean;
  tensorCores?: number;
  hbmStacks?: number;
  dieSizeMm2: number;
  tdpWatts: number;
  yieldPercent: number;
  perfectYieldPercent?: number;
  binnablePercent?: number;
  scrapPercent?: number;
  waferDiameterMm?: number;
  singleCoreScore: number;
  multiCoreScore: number;
  unitCost: number;
  retailPrice: number;
  launchMarketing: number;
  weeklyMarketing?: number;
  releaseWeek: number;
  releaseYear: number;
  reviewScore: number;
  weeklyUnits: number;
  totalUnits: number;
  weeklyRevenue: number;
  weeklyProfit: number;
  totalProfit: number;
  active: boolean;
  // Binning metadata
  isBinned?: boolean;
  parentCpuId?: string;
  weeklySupplyCap?: number;
  // AI dynamic pricing metadata
  priceCutCount?: number;
  lastPriceCutWeek?: number;
  // Segment analytics
  segmentUnits?: SegmentShares;
  dominantSegment?: MarketSegment;
  // Silicon Errata & Museum metadata
  errataRisk?: number;
  errataChecked?: boolean;
  errataResolved?: 'patched' | 'recalled' | 'covered' | 'exposed';
  recallPauseWeeks?: number;
  awardTier?: AwardTier;
  isOemContractChip?: boolean;
  // Mid-Cycle Chip Revision metadata ("REV 2" / "SUPER")
  releaseDay?: number;
  isRevision?: boolean;
  hasBeenRevised?: boolean;
  revisionBadge?: string; // 'SUPER' | 'TI' | 'REV 2'
}

export interface BinnedSkuPreview {
  parentCpuId: string;
  suggestedName: string;
  cores: number;
  clockMhz: number;
  tdpWatts: number;
  singleCoreScore: number;
  multiCoreScore: number;
  unitCost: number;
  expectedPrice: number;
  estimatedWeeklySupply: number;
}

export interface RevisionPreview {
  targetCpuId: string;
  suggestedNames: string[];
  perfBoostPct: number;
  tdpReductionPct: number;
  newSingleCore: number;
  newMultiCore: number;
  newTdpWatts: number;
  revisionCost: number;
  durationDays: number;
  suggestedPrice: number;
}

export interface ActiveRevision {
  targetCpuId: string;
  originalName: string;
  newName: string;
  newRetailPrice: number;
  perfBoostPct: number;
  tdpReductionPct: number;
  newSingleCore: number;
  newMultiCore: number;
  newTdpWatts: number;
  cost: number;
  daysDone: number;
  daysTotal: number;
}

export interface MilestoneToast {
  id: string;
  milestoneId: string;
  titleRu: string;
  titleEn: string;
}

export interface DevelopingCpu {
  design: CpuDesignInput;
  specs: CalculatedCpuSpecs;
  weeksDone: number;
  weeksTotal: number;
  daysDone?: number;
  daysTotal?: number;
}

export interface ActiveResearch {
  techId: string;
  weeksDone: number;
  weeksTotal: number;
  daysDone?: number;
  daysTotal?: number;
}

export type CompetitorPersonality =
  | 'premium'
  | 'disruptor'
  | 'budget'
  | 'risc'
  | 'gpu_pioneer'
  | 'gpu_ai_giant'
  | 'mobile_volume'
  | 'mobile_premium';

export interface CompetitorState {
  id: CompetitorId;
  name: string;
  color: string;
  entryYear: number;
  focusClasses: HardwareClass[];
  personality: CompetitorPersonality;
  specialtyRu: string;
  specialtyEn: string;
  nodeIndex: number;
  archIndex: number;
  coresIndex: number;
  cacheIndex: number;
  brandHype: number;
  lastLaunchWeek: number;
  marketShare: number;
  // Stock Market & M&A metadata
  valuation?: number;
  valuationHistory?: number[];
  playerOwnershipPct?: number; // 0, 25, 50, 75, 100
  acquired?: boolean;
  acquiredWeek?: number;
}

export interface LoanRecord {
  id: string;
  labelRu: string;
  labelEn: string;
  principal: number;
  remaining: number;
  weeklyRate: number;
  takenWeek: number;
}

export type FoundryTier = 0 | 1 | 2 | 3 | 4;

export interface FoundryState {
  tier: FoundryTier;
  leaseSpareCapacity: boolean;
  utilizationPct: number;
  lastWeekLeaseIncome: number;
  lastWeekUpkeep: number;
  totalWaferSavings: number;
}

export type OemContractStatus = 'available' | 'active' | 'completed' | 'expired';

export interface OemContract {
  id: string;
  templateId: string;
  clientName: string;
  clientBadge: string;
  clientColor: string;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  requiredClass: HardwareClass;
  minPerfScore: number;
  maxTdpWatts: number;
  maxUnitCost: number;
  deadlineWeeks: number;
  weeksRemaining: number;
  milestoneBonus: number;
  weeklyRoyalty: number;
  royaltyWeeksTotal: number;
  royaltyWeeksRemaining: number;
  status: OemContractStatus;
  offeredWeek: number;
  acceptedWeek?: number;
  fulfilledCpuName?: string;
}

export interface WeeklyFinancials {
  revenue: number;
  cogs: number;
  overhead: number;
  marketing: number;
  interest: number;
  rdSpend: number;
  fabLeaseIncome?: number;
  fabUpkeep?: number;
  royaltyIncome?: number;
  dividends?: number;
  netProfit: number;
}

export interface HistoryPoint {
  week: number;
  year: number;
  cash: number;
  playerShare: number;
  intellixShare: number;
  amcoreShare: number;
  cyrixonShare: number;
  otherRivalsShare?: number;
  netProfit: number;
}

export interface NewsItem {
  id: string;
  week: number;
  year: number;
  month: number;
  textRu: string;
  textEn: string;
  tone: 'info' | 'positive' | 'warning';
}

export interface IndustryEventModifier {
  cpuDemandMult?: number;
  gpuDemandMult?: number;
  socDemandMult?: number;
  aiDemandMult?: number;
  enthusiastDemandMult?: number;
  waferCostMult?: number;
  priceToleranceMult?: number;
  rivalDisruptedId?: CompetitorId;
  playerDemandBoost?: number;
}

export interface ActiveIndustryEvent {
  id: string;
  kind: 'historical' | 'dynamic';
  year: number;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  shortTagRu: string;
  shortTagEn: string;
  tone: 'boom' | 'crisis' | 'surge';
  startWeek: number;
  durationWeeks: number;
  weeksRemaining: number;
  modifiers: IndustryEventModifier;
}

export interface EmergencyCreditOffer {
  amount: number;
  weeklyRate: number;
  weeklyInterest: number;
  labelRu: string;
  labelEn: string;
}

export type ErrataBugType =
  | 'fpu_precision'
  | 'l3_degradation'
  | 'imc_overheat'
  | 'branch_predictor'
  | 'shader_hang'
  | 'tensor_overflow';

export type ErrataResolutionChoice = 'patch' | 'recall' | 'coverup';

export interface ActiveErrataAlert {
  id: string;
  cpuId: string;
  cpuName: string;
  hardwareClass: HardwareClass;
  bugType: ErrataBugType;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  recallCost: number;
  triggeredWeek: number;
}

export interface PendingCoverupLeak {
  cpuId: string;
  cpuName: string;
  bugTitleRu: string;
  bugTitleEn: string;
  leakWeek: number;
  willLeak: boolean;
}

export interface StockMarketState {
  ipoCompleted: boolean;
  ipoWeek?: number;
  equitySoldPct: number; // 0 before IPO, 25 after IPO
  playerValuation: number;
  valuationHistory: number[];
  lastDividendPaid: number;
}

export interface AcquisitionBanner {
  competitorId: CompetitorId;
  competitorName: string;
  competitorColor: string;
  unlockedTechNamesRu: string[];
  unlockedTechNamesEn: string[];
  bonusClasses: HardwareClass[];
  brandPrefix: string;
}

export interface Chip3DTarget {
  name: string;
  ownerId: OwnerId;
  ownerName?: string;
  hardwareClass: HardwareClass;
  topology: DieTopology;
  substrateColorway?: SubstrateColorway;
  nodeNm: number;
  cores: number;
  clockMhz: number;
  tdpWatts: number;
  dieSizeMm2: number;
  singleCoreScore: number;
  multiCoreScore: number;
  retailPrice: number;
  totalUnits?: number;
  reviewScore?: number;
  shaderUnits?: number;
  tensorCores?: number;
  vramGb?: number;
  hbmStacks?: number;
  isBinned?: boolean;
  isRevision?: boolean;
  revisionBadge?: string;
}

export interface GameState {
  phase: GamePhase;
  language: Language;
  companyName: string;
  cash: number;
  totalWeek: number;
  totalDay: number;
  speed: GameSpeed;
  gamePace: GamePace;
  smartAutoPause: boolean;
  brandHype: number;
  weeklyMarketingBudget: number;
  unlockedTechIds: string[];
  nodeMaturity: Record<string, number>;
  activeResearch: ActiveResearch | null;
  developingCpu: DevelopingCpu | null;
  activeRevision: ActiveRevision | null;
  cpus: ActiveCpu[];
  competitors: CompetitorState[];
  loans: LoanRecord[];
  lastWeekFinance: WeeklyFinancials;
  totalRevenueAllTime: number;
  totalProfitAllTime: number;
  history: HistoryPoint[];
  news: NewsItem[];
  pendingReview: PressReview | null;
  playerMarketShare: number;
  playerSegmentShares: SegmentShares;
  nextCpuCounter: number;
  // Historical & Dynamic Industry Events
  activeEvents: ActiveIndustryEvent[];
  triggeredHistoricalEventIds: string[];
  latestEventBanner: ActiveIndustryEvent | null;
  lastDynamicEventWeek: number;
  // Own Foundry (Fabless vs 4-tier In-House Fab)
  foundry: FoundryState;
  // OEM Custom Contracts
  availableContracts: OemContract[];
  activeContract: OemContract | null;
  completedContracts: OemContract[];
  unreadContractOffers: boolean;
  lastContractRefreshWeek: number;
  // Anti-softlock Emergency Credit Line / Restructure tracking
  negativeCashWeeks?: number;
  emergencyCreditOffer?: EmergencyCreditOffer | null;
  emergencyRescuesUsed?: number;
  // Precision Economy, Difficulty, Errata & Stock Market / M&A
  difficulty?: DifficultyMode;
  pendingErrata?: ActiveErrataAlert | null;
  pendingCoverupLeaks?: PendingCoverupLeak[];
  stockMarket?: StockMarketState;
  latestAcquisitionBanner?: AcquisitionBanner | null;
  // Marathon Edition Career Milestones
  completedMilestoneIds: string[];
  latestMilestoneToast?: MilestoneToast | null;
}
