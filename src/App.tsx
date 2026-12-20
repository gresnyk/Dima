import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, Trophy, X } from 'lucide-react';
import type {
  ActiveCpu,
  Chip3DTarget,
  CompetitorId,
  CpuDesignInput,
  DifficultyMode,
  ErrataResolutionChoice,
  GamePace,
  GameSpeed,
  GameState,
  HardwareClass,
  TabId,
} from './game/types';
import {
  abandonContract,
  acceptContract,
  acceptEmergencyCredit,
  adjustCpuMarketing,
  adjustCpuPrice,
  buyCompetitorStake,
  calculateCpuSpecs,
  createBinnedSku,
  createInitialState,
  declineEmergencyCredit,
  discontinueCpu,
  dismissAcquisitionBanner,
  dismissEventBanner,
  dismissMilestoneToast,
  getCurrentYear,
  getDefaultCpuDesign,
  getNodeMaturity,
  launchIpo,
  markContractsRead,
  migrateGameState,
  repayLoan,
  resolveErrata,
  setDifficulty,
  setGamePace,
  setSmartAutoPause,
  startChipRevision,
  startCpuDevelopment,
  startResearch,
  takeLoan,
  tickDay,
  toggleLeaseSpareCapacity,
  upgradeFoundry,
} from './game/simulation';
import { computeBenchmarkDuel, type BenchmarkReport } from './game/benchmark';
import { aggregateEventModifiers } from './game/events';
import { getEffectiveWaferCostMult } from './game/foundry';
import { MAX_ACTIVE_PLAYER_CPUS } from './game/techData';
import { hasOverheatingCpu } from './game/labTier';
import {
  isSoundMuted,
  playAcquisitionFanfare,
  playAlertBeep,
  playAwardChime,
  playErrataAlarm,
  playMilestoneChime,
  playRdComplete,
  playTick,
  toggleSoundMuted,
  unlockAudioContext,
} from './game/soundEngine';
import { UI_STRINGS } from './game/i18n';
import { TitleScreen } from './components/TitleScreen';
import { TopHud } from './components/TopHud';
import { BottomNav } from './components/BottomNav';
import { OverviewTab } from './components/OverviewTab';
import { DesignerTab } from './components/DesignerTab';
import { RdTab } from './components/RdTab';
import { MarketTab } from './components/MarketTab';
import { CorpTab } from './components/CorpTab';
import { PressReviewModal } from './components/PressReviewModal';
import { BinningModal } from './components/BinningModal';
import { RevisionModal } from './components/RevisionModal';
import { MilestonesModal } from './components/MilestonesModal';
import { WaferInspectorModal } from './components/WaferInspectorModal';
import { Chip3DModal } from './components/Chip3DModal';
import { BenchmarkModal } from './components/BenchmarkModal';
import { SettingsModal } from './components/SettingsModal';
import { ErrataModal } from './components/ErrataModal';
import { MuseumModal } from './components/MuseumModal';
import {
  EmergencyCreditModal,
  GameOverModal,
  ResetModal,
} from './components/ResetModal';

const STORAGE_KEY = 'silicon_empire_save_v1';

function cpuTo3DTarget(cpu: ActiveCpu): Chip3DTarget {
  return {
    name: cpu.name,
    ownerName: cpu.ownerName,
    ownerId: cpu.ownerId,
    hardwareClass: cpu.hardwareClass ?? 'cpu',
    topology: cpu.topology ?? 'monolithic',
    substrateColorway: cpu.substrateColorway ?? 'emerald',
    nodeNm: cpu.nodeNm,
    cores: cpu.cores,
    clockMhz: cpu.clockMhz,
    dieSizeMm2: cpu.dieSizeMm2,
    tdpWatts: cpu.tdpWatts,
    singleCoreScore: cpu.singleCoreScore,
    multiCoreScore: cpu.multiCoreScore,
    retailPrice: cpu.retailPrice,
    totalUnits: cpu.totalUnits,
    reviewScore: cpu.reviewScore,
    isBinned: cpu.isBinned,
    isRevision: cpu.isRevision,
    revisionBadge: cpu.revisionBadge,
    vramGb: cpu.vramGb,
    shaderUnits: cpu.shaderUnits,
    tensorCores: cpu.tensorCores,
    hbmStacks: cpu.hbmStacks,
  };
}

function loadSavedState(): GameState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return migrateGameState(parsed);
  } catch {
    return null;
  }
}

export default function App() {
  const [hasSavedOnBoot] = useState<boolean>(() => loadSavedState() !== null);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isSoundMuted());

  const [state, setState] = useState<GameState>(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const saved = loadSavedState();
    if (saved) {
      return {
        ...saved,
        phase: autostart
          ? 'playing'
          : saved.phase === 'gameover'
          ? 'gameover'
          : 'playing',
      };
    }
    const fresh = createInitialState('Vektor Silicon', 'ru');
    if (autostart) {
      return { ...fresh, phase: 'playing' };
    }
    return fresh;
  });

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [showResetModal, setShowResetModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMuseumModal, setShowMuseumModal] = useState(false);
  const [showMilestonesModal, setShowMilestonesModal] = useState(false);
  const [binningTargetId, setBinningTargetId] = useState<string | null>(null);
  const [revisionTargetId, setRevisionTargetId] = useState<string | null>(null);
  const [waferInspectId, setWaferInspectId] = useState<string | null>(null);
  const [chip3DTarget, setChip3DTarget] = useState<Chip3DTarget | null>(null);
  const [benchmarkReport, setBenchmarkReport] = useState<BenchmarkReport | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const autoPausedPrevSpeedRef = useRef<GameSpeed | null>(null);
  const prevShouldSmartPauseRef = useRef<boolean>(false);
  const lastToastIdRef = useRef<string | null>(null);
  const [design, setDesign] = useState<CpuDesignInput>(() =>
    getDefaultCpuDesign(state)
  );

  // Unlock Web Audio API on first user gesture
  useEffect(() => {
    const unlock = () => {
      unlockAudioContext();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Sync game state to body attribute for testability
  useEffect(() => {
    document.body.dataset.state = state.phase;
    document.documentElement.lang = state.language;
  }, [state.phase, state.language]);

  // Persist automatically to localStorage when in playing/gameover state
  useEffect(() => {
    if (state.phase === 'title') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  // Pause automatically when browser tab is backgrounded or window loses focus
  useEffect(() => {
    const pauseOnBackground = () => {
      setState((prev) =>
        prev.phase === 'playing' && prev.speed > 0
          ? { ...prev, speed: 0 }
          : prev
      );
    };
    const handleVisibility = () => {
      if (document.hidden) pauseOnBackground();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', pauseOnBackground);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', pauseOnBackground);
    };
  }, []);

  // Smart Auto-Pause when designing chips or inspecting modals (never overrides manual pause)
  const shouldSmartPause =
    state.phase === 'playing' &&
    (state.smartAutoPause ?? true) &&
    (activeTab === 'designer' ||
      Boolean(
        state.pendingReview ||
          state.pendingErrata ||
          state.emergencyCreditOffer ||
          state.latestEventBanner ||
          state.latestAcquisitionBanner ||
          revisionTargetId ||
          benchmarkReport ||
          showSettingsModal ||
          showMuseumModal ||
          showMilestonesModal ||
          binningTargetId ||
          waferInspectId ||
          chip3DTarget
      ));

  useEffect(() => {
    const wasSmartPaused = prevShouldSmartPauseRef.current;
    prevShouldSmartPauseRef.current = shouldSmartPause;

    if (!wasSmartPaused && shouldSmartPause) {
      setState((prev) => {
        if (prev.phase === 'playing' && prev.speed > 0) {
          autoPausedPrevSpeedRef.current = prev.speed;
          return { ...prev, speed: 0 };
        }
        return prev;
      });
    } else if (wasSmartPaused && !shouldSmartPause) {
      const restoreSpeed = autoPausedPrevSpeedRef.current;
      autoPausedPrevSpeedRef.current = null;
      if (restoreSpeed && restoreSpeed > 0) {
        setState((prev) =>
          prev.phase === 'playing' && prev.speed === 0
            ? { ...prev, speed: restoreSpeed }
            : prev
        );
      }
    }
  }, [shouldSmartPause]);

  // Play milestone chime & auto-dismiss floating milestone toast after 4.5s
  useEffect(() => {
    const toast = state.latestMilestoneToast;
    if (!toast) return;
    if (lastToastIdRef.current !== toast.id) {
      lastToastIdRef.current = toast.id;
      playMilestoneChime();
    }
    const timer = window.setTimeout(() => {
      setState((prev) =>
        prev.latestMilestoneToast?.id === toast.id
          ? dismissMilestoneToast(prev)
          : prev
      );
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [state.latestMilestoneToast]);

  // Core simulation DAILY tick timer with Marathon / Quick pace scaling & audio cues
  useEffect(() => {
    if (
      state.phase !== 'playing' ||
      state.speed === 0 ||
      state.pendingReview ||
      state.pendingErrata ||
      state.emergencyCreditOffer ||
      benchmarkReport ||
      showSettingsModal ||
      showMuseumModal ||
      showMilestonesModal ||
      revisionTargetId
    ) {
      return;
    }

    const pace = state.gamePace ?? 'marathon';
    const intervalMs =
      pace === 'quick'
        ? state.speed === 3
          ? 80
          : state.speed === 2
          ? 160
          : 325
        : state.speed === 3
        ? 160
        : state.speed === 2
        ? 320
        : 650;

    const id = window.setInterval(() => {
      setState((prev) => {
        if (
          prev.phase !== 'playing' ||
          prev.speed === 0 ||
          prev.pendingReview ||
          prev.pendingErrata ||
          prev.emergencyCreditOffer
        ) {
          return prev;
        }
        const next = tickDay(prev);

        // Rising harmonic chord when R&D or Chip Revision finishes
        if (
          (prev.activeResearch && !next.activeResearch) ||
          (prev.activeRevision && !next.activeRevision)
        ) {
          playRdComplete();
        }

        // Urgent alarm when Silicon Errata triggers
        if (!prev.pendingErrata && next.pendingErrata) {
          playErrataAlarm();
        } else {
          // Alert double-beep when Breaking News, Emergency Credit, or Overheating triggers
          const newEvent =
            next.latestEventBanner &&
            next.latestEventBanner.id !== prev.latestEventBanner?.id;
          const newlyOverheating =
            !hasOverheatingCpu(prev) && hasOverheatingCpu(next);
          const newEmergency =
            !prev.emergencyCreditOffer && Boolean(next.emergencyCreditOffer);
          if (newEvent || newlyOverheating || newEmergency) {
            playAlertBeep();
          }
        }

        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [
    state.phase,
    state.speed,
    state.gamePace,
    state.pendingReview,
    state.pendingErrata,
    state.emergencyCreditOffer,
    benchmarkReport,
    showSettingsModal,
    showMuseumModal,
    showMilestonesModal,
    revisionTargetId,
  ]);

  const handleToggleSound = useCallback(() => {
    const nextMuted = toggleSoundMuted();
    setSoundMuted(nextMuted);
    if (!nextMuted) {
      unlockAudioContext();
      playTick();
    }
  }, []);

  const handleToggleLang = useCallback(() => {
    playTick();
    setState((prev) => ({
      ...prev,
      language: prev.language === 'ru' ? 'en' : 'ru',
    }));
  }, []);

  const handleStartNewGame = useCallback(
    (
      companyName: string,
      difficulty: DifficultyMode = 'balanced',
      gamePace: GamePace = 'marathon'
    ) => {
      unlockAudioContext();
      playRdComplete();
      const fresh = createInitialState(
        companyName,
        state.language,
        difficulty,
        gamePace
      );
      const playing: GameState = { ...fresh, phase: 'playing' };
      autoPausedPrevSpeedRef.current = null;
      setState(playing);
      setDesign(getDefaultCpuDesign(playing));
      setActiveTab('overview');
      setShowResetModal(false);
      setShowSettingsModal(false);
      setShowMuseumModal(false);
      setShowMilestonesModal(false);
      setBinningTargetId(null);
      setRevisionTargetId(null);
      setWaferInspectId(null);
      setChip3DTarget(null);
      setBenchmarkReport(null);
    },
    [state.language]
  );

  const handleContinueGame = useCallback(() => {
    unlockAudioContext();
    playTick();
    setState((prev) => ({ ...prev, phase: 'playing' }));
  }, []);

  const handleSetSpeed = useCallback((speed: GameSpeed) => {
    playTick();
    // Explicit manual speed selection clears any pending auto-pause restore
    autoPausedPrevSpeedRef.current = null;
    setState((prev) => ({ ...prev, speed }));
  }, []);

  const handleSelectTab = useCallback((tab: TabId) => {
    playTick();
    setActiveTab(tab);
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, []);

  const handleStartResearch = useCallback((techId: string) => {
    playTick();
    setState((prev) => startResearch(prev, techId));
  }, []);

  const handleStartCpuDev = useCallback(() => {
    playRdComplete();
    setState((prev) => {
      const next = startCpuDevelopment(prev, design);
      if (next.developingCpu) {
        const num = parseInt(design.model, 10);
        const nextModel = Number.isFinite(num)
          ? String(num + 100)
          : `${prev.nextCpuCounter * 10}`;
        setDesign((d) => ({ ...d, model: nextModel }));
      }
      return next;
    });
  }, [design]);

  const handleDiscontinueCpu = useCallback((cpuId: string) => {
    playTick();
    setState((prev) => discontinueCpu(prev, cpuId));
    setBinningTargetId((cur) => (cur === cpuId ? null : cur));
    setRevisionTargetId((cur) => (cur === cpuId ? null : cur));
    setWaferInspectId((cur) => (cur === cpuId ? null : cur));
  }, []);

  const handleAdjustPrice = useCallback((cpuId: string, nextPrice: number) => {
    playTick();
    setState((prev) => adjustCpuPrice(prev, cpuId, nextPrice));
  }, []);

  const handleAdjustMarketing = useCallback(
    (cpuId: string, nextMarketing: number) => {
      setState((prev) => adjustCpuMarketing(prev, cpuId, nextMarketing));
    },
    []
  );

  const handleOpenBinning = useCallback((cpu: ActiveCpu) => {
    playTick();
    setBinningTargetId(cpu.id);
  }, []);

  const handleLaunchBinned = useCallback(
    (parentCpuId: string, name: string, retailPrice: number) => {
      playAwardChime('silver');
      setState((prev) => createBinnedSku(prev, parentCpuId, name, retailPrice));
      setBinningTargetId(null);
    },
    []
  );

  const handleOpenRevision = useCallback((cpu: ActiveCpu) => {
    playTick();
    setRevisionTargetId(cpu.id);
  }, []);

  const handleStartRevision = useCallback(
    (targetCpuId: string, newName: string, newRetailPrice: number) => {
      playRdComplete();
      setState((prev) =>
        startChipRevision(prev, targetCpuId, newName, newRetailPrice)
      );
      setRevisionTargetId(null);
    },
    []
  );

  const handleInspectWafer = useCallback((cpu: ActiveCpu) => {
    playTick();
    setWaferInspectId(cpu.id);
  }, []);

  const handleInspectCpu3D = useCallback((cpu: ActiveCpu) => {
    playTick();
    setChip3DTarget(cpuTo3DTarget(cpu));
  }, []);

  const handleInspectCustom3D = useCallback((target: Chip3DTarget) => {
    playTick();
    setChip3DTarget(target);
  }, []);

  const handleRunBenchmark = useCallback(() => {
    playTick();
    const year = getCurrentYear(state);
    const mat = getNodeMaturity(state.nodeMaturity, design.nodeId);
    const mods = aggregateEventModifiers(state.activeEvents);
    const waferMult = getEffectiveWaferCostMult(state.foundry, mods.waferCostMult);
    const specs = calculateCpuSpecs(
      design,
      year,
      mat,
      waferMult,
      state.difficulty,
      state.unlockedTechIds
    );
    setBenchmarkReport(computeBenchmarkDuel(design, specs, state.cpus, year));
  }, [state, design]);

  const handleSetDifficulty = useCallback((mode: DifficultyMode) => {
    setState((prev) => setDifficulty(prev, mode));
  }, []);

  const handleSetGamePace = useCallback((pace: GamePace) => {
    setState((prev) => setGamePace(prev, pace));
  }, []);

  const handleToggleSmartAutoPause = useCallback(() => {
    setState((prev) => {
      const nextEnabled = !(prev.smartAutoPause ?? true);
      if (!nextEnabled) {
        autoPausedPrevSpeedRef.current = null;
      }
      return setSmartAutoPause(prev, nextEnabled);
    });
  }, []);

  const handleResolveErrata = useCallback((choice: ErrataResolutionChoice) => {
    if (choice === 'recall') {
      playAwardChime('silver');
    } else {
      playTick();
    }
    setState((prev) => resolveErrata(prev, choice));
  }, []);

  const handleLaunchIpo = useCallback(() => {
    playAcquisitionFanfare();
    setState((prev) => launchIpo(prev));
  }, []);

  const handleBuyStake = useCallback(
    (competitorId: CompetitorId, fullBuyout: boolean) => {
      setState((prev) => {
        const before = prev.competitors.find((c) => c.id === competitorId);
        const next = buyCompetitorStake(prev, competitorId, fullBuyout);
        const after = next.competitors.find((c) => c.id === competitorId);
        if (!before?.acquired && after?.acquired) {
          playAcquisitionFanfare();
        } else {
          playRdComplete();
        }
        return next;
      });
    },
    []
  );

  const handleDismissAcquisitionBanner = useCallback(() => {
    setState((prev) => dismissAcquisitionBanner(prev));
  }, []);

  const handleAcceptEmergencyCredit = useCallback(() => {
    playAwardChime('silver');
    setState((prev) => acceptEmergencyCredit(prev));
  }, []);

  const handleDeclineEmergencyCredit = useCallback(() => {
    playAlertBeep();
    setState((prev) => declineEmergencyCredit(prev));
  }, []);

  const handleSetMarketingBudget = useCallback((amount: number) => {
    setState((prev) => ({ ...prev, weeklyMarketingBudget: amount }));
  }, []);

  const handleTakeLoan = useCallback((offerId: string) => {
    playTick();
    setState((prev) => takeLoan(prev, offerId));
  }, []);

  const handleRepayLoan = useCallback((loanId: string) => {
    playRdComplete();
    setState((prev) => repayLoan(prev, loanId));
  }, []);

  const handleUpgradeFoundry = useCallback(() => {
    playAwardChime('gold');
    setState((prev) => upgradeFoundry(prev));
  }, []);

  const handleToggleLeaseSpare = useCallback(() => {
    playTick();
    setState((prev) => toggleLeaseSpareCapacity(prev));
  }, []);

  const handleAcceptContract = useCallback((contractId: string) => {
    playAwardChime('silver');
    setState((prev) => acceptContract(prev, contractId));
  }, []);

  const handleAbandonContract = useCallback(() => {
    playTick();
    setState((prev) => abandonContract(prev));
  }, []);

  const handleMarkContractsRead = useCallback(() => {
    setState((prev) =>
      prev.unreadContractOffers ? markContractsRead(prev) : prev
    );
  }, []);

  const handleCloseReview = useCallback(() => {
    playTick();
    setState((prev) => ({ ...prev, pendingReview: null }));
  }, []);

  const handleDismissEventBanner = useCallback(() => {
    playTick();
    setState((prev) => dismissEventBanner(prev));
  }, []);

  const handleSelectDesignClass = useCallback(
    (hwClass: HardwareClass) => {
      playTick();
      setDesign(getDefaultCpuDesign(state, hwClass));
    },
    [state]
  );

  const handleConfirmReset = useCallback(() => {
    playTick();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    const fresh = createInitialState('Vektor Silicon', state.language);
    autoPausedPrevSpeedRef.current = null;
    setState(fresh);
    setDesign(getDefaultCpuDesign(fresh));
    setActiveTab('overview');
    setShowResetModal(false);
    setShowMilestonesModal(false);
    setBinningTargetId(null);
    setRevisionTargetId(null);
    setWaferInspectId(null);
    setChip3DTarget(null);
    setBenchmarkReport(null);
  }, [state.language]);

  const binningParentCpu = binningTargetId
    ? state.cpus.find((c) => c.id === binningTargetId && c.active) ?? null
    : null;
  const revisionTargetCpu = revisionTargetId
    ? state.cpus.find((c) => c.id === revisionTargetId && c.active) ?? null
    : null;
  const waferInspectCpu = waferInspectId
    ? state.cpus.find((c) => c.id === waferInspectId && c.active) ?? null
    : null;

  // Compute live upfront & launch eligibility for BenchmarkModal launch CTA
  const designYear = getCurrentYear(state);
  const designMaturity = getNodeMaturity(state.nodeMaturity, design.nodeId);
  const designMods = aggregateEventModifiers(state.activeEvents);
  const designWaferMult = getEffectiveWaferCostMult(
    state.foundry,
    designMods.waferCostMult
  );
  const designSpecsForDuel = benchmarkReport
    ? calculateCpuSpecs(
        design,
        designYear,
        designMaturity,
        designWaferMult,
        state.difficulty,
        state.unlockedTechIds
      )
    : null;
  const benchmarkUpfrontCost = designSpecsForDuel
    ? designSpecsForDuel.devCost + design.launchMarketing
    : 0;
  const activeMainCount = state.cpus.filter(
    (c) => c.ownerId === 'player' && c.active && !c.isBinned
  ).length;
  const canLaunchFromBenchmark =
    state.developingCpu === null &&
    activeMainCount < MAX_ACTIVE_PLAYER_CPUS &&
    state.cash >= benchmarkUpfrontCost;

  return (
    <div className="h-dvh w-full outer-lab-bg flex justify-center overflow-hidden">
      {/* Strict Portrait Smartphone Container (max-w-md, centered, no horizontal overflow) */}
      <div className="relative w-full max-w-md h-dvh flex flex-col blueprint-grid-bg border-x border-slate-800/80 shadow-2xl shadow-black/70 overflow-hidden">
        {state.phase === 'title' ? (
          <div className="flex-1 overflow-y-auto">
            <TitleScreen
              defaultName={state.companyName}
              lang={state.language}
              hasSavedGame={hasSavedOnBoot && (state.totalDay > 0 || state.totalWeek > 0)}
              onToggleLang={handleToggleLang}
              onStartNew={handleStartNewGame}
              onContinue={handleContinueGame}
            />
          </div>
        ) : (
          <>
            <TopHud
              state={state}
              soundMuted={soundMuted}
              onToggleSound={handleToggleSound}
              onSetSpeed={handleSetSpeed}
              onToggleLang={handleToggleLang}
              onOpenMuseum={() => {
                playTick();
                setShowMuseumModal(true);
              }}
              onOpenSettings={() => {
                playTick();
                setShowSettingsModal(true);
              }}
            />

            {/* Non-intrusive Career Milestone Unlocked Floating Toast */}
            {state.latestMilestoneToast && (
              <div
                data-testid="milestone-toast"
                className="pointer-events-auto absolute top-[88px] left-3 right-3 z-30 rounded-xl border border-amber-400/65 bg-gradient-to-r from-[#131B2E]/95 via-[#0E182A]/95 to-emerald-950/90 px-3 py-2.5 shadow-xl shadow-black/70 backdrop-blur-md flex items-center gap-2.5"
              >
                <div className="h-8 w-8 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
                  <Trophy className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>{UI_STRINGS[state.language].milestones.toastTitle}</span>
                  </div>
                  <div className="text-xs font-extrabold text-white truncate">
                    {state.language === 'ru'
                      ? state.latestMilestoneToast.titleRu
                      : state.latestMilestoneToast.titleEn}
                  </div>
                  <div className="text-[10px] font-mono-num text-emerald-300 font-semibold">
                    {UI_STRINGS[state.language].milestones.toastBonus}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playTick();
                    setState((prev) => dismissMilestoneToast(prev));
                  }}
                  aria-label="Dismiss milestone notification"
                  className="h-7 w-7 rounded-md border border-slate-700/80 bg-slate-900/80 flex items-center justify-center text-slate-400 hover:text-white shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <main
              ref={mainRef}
              className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 pt-3.5"
            >
              {activeTab === 'overview' && (
                <OverviewTab
                  state={state}
                  onNavigateTab={handleSelectTab}
                  onDiscontinueCpu={handleDiscontinueCpu}
                  onAdjustPrice={handleAdjustPrice}
                  onAdjustMarketing={handleAdjustMarketing}
                  onOpenBinning={handleOpenBinning}
                  onOpenRevision={handleOpenRevision}
                  onOpenMilestones={() => {
                    playTick();
                    setShowMilestonesModal(true);
                  }}
                  onInspectWafer={handleInspectWafer}
                  onInspect3D={handleInspectCpu3D}
                  onDismissEventBanner={handleDismissEventBanner}
                />
              )}
              {activeTab === 'designer' && (
                <DesignerTab
                  state={state}
                  design={design}
                  onChangeDesign={setDesign}
                  onSelectClass={handleSelectDesignClass}
                  onStartDevelopment={handleStartCpuDev}
                  onRunBenchmark={handleRunBenchmark}
                  onInspect3D={handleInspectCustom3D}
                  onNavigateTab={handleSelectTab}
                />
              )}
              {activeTab === 'rd' && (
                <RdTab state={state} onStartResearch={handleStartResearch} />
              )}
              {activeTab === 'market' && (
                <MarketTab
                  state={state}
                  onDiscontinueCpu={handleDiscontinueCpu}
                  onAdjustPrice={handleAdjustPrice}
                  onAdjustMarketing={handleAdjustMarketing}
                  onOpenBinning={handleOpenBinning}
                  onOpenRevision={handleOpenRevision}
                  onInspectWafer={handleInspectWafer}
                  onInspect3D={handleInspectCpu3D}
                />
              )}
              {activeTab === 'finances' && (
                <CorpTab
                  state={state}
                  onSetMarketingBudget={handleSetMarketingBudget}
                  onTakeLoan={handleTakeLoan}
                  onRepayLoan={handleRepayLoan}
                  onUpgradeFoundry={handleUpgradeFoundry}
                  onToggleLeaseSpare={handleToggleLeaseSpare}
                  onAcceptContract={handleAcceptContract}
                  onAbandonContract={handleAbandonContract}
                  onMarkContractsRead={handleMarkContractsRead}
                  onNavigateTab={handleSelectTab}
                  onSelectClassForContract={handleSelectDesignClass}
                  onLaunchIpo={handleLaunchIpo}
                  onBuyStake={handleBuyStake}
                  onDismissAcquisitionBanner={handleDismissAcquisitionBanner}
                />
              )}
            </main>

            <BottomNav
              activeTab={activeTab}
              lang={state.language}
              hasActiveDev={state.developingCpu !== null || state.activeRevision !== null}
              hasActiveRd={state.activeResearch !== null}
              hasCorpBadge={state.unreadContractOffers}
              onSelectTab={handleSelectTab}
            />
          </>
        )}

        {/* Cinematic Tape-Out & Tech Press Review Modal */}
        {state.pendingReview && (
          <PressReviewModal
            review={state.pendingReview}
            cpu={
              state.cpus.find((c) => c.id === state.pendingReview?.cpuId) ?? null
            }
            lang={state.language}
            onInspect3D={handleInspectCpu3D}
            onClose={handleCloseReview}
          />
        )}

        {/* Silicon Die Binning Modal */}
        {binningParentCpu && (
          <BinningModal
            parentCpu={binningParentCpu}
            currentYear={getCurrentYear(state)}
            lang={state.language}
            onCancel={() => setBinningTargetId(null)}
            onLaunchBinned={handleLaunchBinned}
          />
        )}

        {/* Mid-Cycle Chip Revision (v2 / Super) Modal */}
        {revisionTargetCpu && (
          <RevisionModal
            cpu={revisionTargetCpu}
            currentYear={getCurrentYear(state)}
            nodeMaturity={getNodeMaturity(
              state.nodeMaturity,
              revisionTargetCpu.nodeId ?? 'node_3000'
            )}
            cash={state.cash}
            lang={state.language}
            onStart={handleStartRevision}
            onClose={() => setRevisionTargetId(null)}
          />
        )}

        {/* Career Milestones & Era Goals Modal */}
        {showMilestonesModal && (
          <MilestonesModal
            state={state}
            lang={state.language}
            onClose={() => setShowMilestonesModal(false)}
          />
        )}

        {/* Active Product Silicon Wafer Inspector Modal */}
        {waferInspectCpu && (
          <WaferInspectorModal
            cpu={waferInspectCpu}
            nodeMaturity={getNodeMaturity(
              state.nodeMaturity,
              waferInspectCpu.nodeId ?? 'node_3000'
            )}
            lang={state.language}
            onClose={() => setWaferInspectId(null)}
          />
        )}

        {/* Live Stress-Test & Head-to-Head Benchmark Duel Modal */}
        {benchmarkReport && (
          <BenchmarkModal
            report={benchmarkReport}
            lang={state.language}
            canStartDev={canLaunchFromBenchmark}
            upfrontCost={benchmarkUpfrontCost}
            onTweak={() => setBenchmarkReport(null)}
            onLaunchDev={() => {
              setBenchmarkReport(null);
              handleStartCpuDev();
            }}
          />
        )}

        {/* Company Museum & Hall of Fame (z-40; Chip3DModal layers above at z-[60]) */}
        <MuseumModal
          open={showMuseumModal}
          state={state}
          onInspect3D={handleInspectCpu3D}
          onClose={() => setShowMuseumModal(false)}
        />

        {/* Silicon Errata Hardware Crisis Modal */}
        {state.pendingErrata && state.phase === 'playing' && (
          <ErrataModal
            alert={state.pendingErrata}
            cpu={
              state.cpus.find((c) => c.id === state.pendingErrata?.cpuId) ?? null
            }
            lang={state.language}
            onResolve={handleResolveErrata}
          />
        )}

        {/* Simulation Settings, Game Pace & Smart Auto-Pause Modal */}
        <SettingsModal
          open={showSettingsModal}
          difficulty={state.difficulty ?? 'balanced'}
          gamePace={state.gamePace ?? 'marathon'}
          smartAutoPause={state.smartAutoPause ?? true}
          lang={state.language}
          soundMuted={soundMuted}
          onSetDifficulty={handleSetDifficulty}
          onSetGamePace={handleSetGamePace}
          onToggleSmartAutoPause={handleToggleSmartAutoPause}
          onToggleLang={handleToggleLang}
          onToggleSound={handleToggleSound}
          onRequestReset={() => setShowResetModal(true)}
          onClose={() => setShowSettingsModal(false)}
        />

        {/* Interactive Pure CSS 3D Touch Chip Inspector Modal (overlays Museum & PressReview) */}
        {chip3DTarget && (
          <Chip3DModal
            target={chip3DTarget}
            lang={state.language}
            onClose={() => setChip3DTarget(null)}
          />
        )}

        {/* Anti-Softlock Emergency Restructuring Credit Line Modal */}
        {state.emergencyCreditOffer && state.phase === 'playing' && (
          <EmergencyCreditModal
            state={state}
            onAccept={handleAcceptEmergencyCredit}
            onDecline={handleDeclineEmergencyCredit}
          />
        )}

        {/* New Game Confirmation Modal */}
        {showResetModal && (
          <ResetModal
            lang={state.language}
            onCancel={() => setShowResetModal(false)}
            onConfirm={handleConfirmReset}
          />
        )}

        {/* Bankruptcy Game Over Modal */}
        {state.phase === 'gameover' && (
          <GameOverModal
            state={state}
            onRestart={() =>
              handleStartNewGame(
                state.companyName,
                state.difficulty ?? 'balanced',
                state.gamePace ?? 'marathon'
              )
            }
          />
        )}
      </div>
    </div>
  );
}
