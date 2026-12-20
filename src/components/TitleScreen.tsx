import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { DifficultyMode, GamePace, Language } from '../game/types';
import { UI_STRINGS } from '../game/i18n';

interface TitleScreenProps {
  defaultName: string;
  lang: Language;
  hasSavedGame: boolean;
  onToggleLang: () => void;
  onStartNew: (
    companyName: string,
    difficulty: DifficultyMode,
    gamePace: GamePace
  ) => void;
  onContinue?: () => void;
}

const DIFF_MODES: DifficultyMode[] = ['casual', 'balanced', 'tycoon'];
const PACE_MODES: GamePace[] = ['marathon', 'quick'];

export function TitleScreen({
  defaultName,
  lang,
  hasSavedGame,
  onToggleLang,
  onStartNew,
  onContinue,
}: TitleScreenProps) {
  const [name, setName] = useState(defaultName);
  const [difficulty, setDifficulty] = useState<DifficultyMode>('balanced');
  const [gamePace, setGamePace] = useState<GamePace>('marathon');
  const t = UI_STRINGS[lang];

  const handleStart = () => {
    const clean = name.trim() || 'Vektor Silicon';
    if (hasSavedGame && onContinue) {
      onContinue();
    } else {
      onStartNew(clean, difficulty, gamePace);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        document.activeElement.tagName === 'INPUT'
      ) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleStart();
        }
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="min-h-dvh flex flex-col justify-between blueprint-grid-bg px-5 py-6">
      {/* Top Language Toggle */}
      <div className="flex items-center justify-between">
        <span className="font-mono-num text-[11px] text-slate-400">
          1978 — 2050+
        </span>
        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Switch language"
          className="min-h-[40px] min-w-[52px] rounded-lg border border-slate-700/80 bg-[#111827] px-3 text-xs font-mono-num font-semibold text-cyan-300 hover:border-cyan-400 transition-colors"
        >
          {lang.toUpperCase()}
        </button>
      </div>

      {/* Centerpiece SVG Silicon Wafer / Die Emblem & Title Lockup */}
      <div className="flex flex-col items-center text-center my-auto py-6">
        <div className="w-56 h-56 mb-6 relative">
          <svg
            viewBox="0 0 220 220"
            className="w-full h-full"
            role="img"
            aria-label="Silicon Empire processor die emblem"
          >
            <defs>
              <radialGradient id="titleGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.28" />
                <stop offset="65%" stopColor="#0891B2" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#0B0F17" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="110" cy="110" r="102" fill="url(#titleGlow)" />
            <circle
              cx="110"
              cy="110"
              r="92"
              fill="none"
              stroke="rgba(34,211,238,0.18)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            {/* Package Body */}
            <rect
              x="44"
              y="44"
              width="132"
              height="132"
              rx="10"
              fill="#0F172A"
              stroke="#22D3EE"
              strokeWidth="1.6"
            />
            {/* Gold Pin Leads */}
            {[60, 74, 88, 102, 116, 130, 144, 158].map((pos) => (
              <g key={pos} stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round">
                <line x1={pos} y1="30" x2={pos} y2="42" />
                <line x1={pos} y1="178" x2={pos} y2="190" />
                <line x1="30" y1={pos} x2="42" y2={pos} />
                <line x1="178" y1={pos} x2="190" y2={pos} />
              </g>
            ))}
            {/* Pin 1 Corner Mark */}
            <polygon points="50,50 62,50 50,62" fill="#F59E0B" />
            {/* 4 Symmetric Silicon Core Quadrants */}
            <rect x="62" y="62" width="44" height="36" rx="3" fill="rgba(34,211,238,0.22)" stroke="#22D3EE" strokeWidth="1.2" />
            <rect x="114" y="62" width="44" height="36" rx="3" fill="rgba(34,211,238,0.22)" stroke="#22D3EE" strokeWidth="1.2" />
            <rect x="62" y="106" width="44" height="36" rx="3" fill="rgba(34,211,238,0.22)" stroke="#22D3EE" strokeWidth="1.2" />
            <rect x="114" y="106" width="44" height="36" rx="3" fill="rgba(34,211,238,0.22)" stroke="#22D3EE" strokeWidth="1.2" />
            {/* Shared L3 SRAM Strip */}
            <rect x="62" y="148" width="96" height="14" rx="2" fill="rgba(16,185,129,0.24)" stroke="#34D399" strokeWidth="1.1" />
            <text
              x="110"
              y="158"
              textAnchor="middle"
              fill="#A7F3D0"
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              3000nm → 5Å
            </text>
          </svg>
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-white">
          {t.appTitle}
        </h1>
        <p className="mt-2 text-xs text-slate-400 max-w-xs">
          {t.titleSubtitle}
        </p>

        {/* Company Setup Form */}
        <div className="w-full mt-6 space-y-3 text-left">
          {!hasSavedGame && (
            <div>
              <label
                htmlFor="company-name-input"
                className="block text-xs font-medium text-slate-400 mb-1.5"
              >
                {t.companyNameLabel}
              </label>
              <input
                id="company-name-input"
                type="text"
                maxLength={22}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-700/90 bg-[#111827] px-4 text-sm font-semibold text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          {/* 3-Preset Difficulty Selector */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-400">{t.difficulty.title}</span>
              <span className="font-mono-num text-[10px] text-cyan-300">
                {difficulty === 'casual'
                  ? t.difficulty.casualDesc
                  : difficulty === 'balanced'
                  ? t.difficulty.balancedDesc
                  : t.difficulty.tycoonDesc}
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#0D131F] p-1 border border-slate-800"
              role="radiogroup"
              aria-label={t.difficulty.title}
            >
              {DIFF_MODES.map((mode) => {
                const active = difficulty === mode;
                const label =
                  mode === 'casual'
                    ? t.difficulty.casual
                    : mode === 'balanced'
                    ? t.difficulty.balanced
                    : t.difficulty.tycoon;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`title-diff-${mode}`}
                    onClick={() => setDifficulty(mode)}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-all active:scale-95 ${
                      active
                        ? mode === 'tycoon'
                          ? 'border border-amber-400/70 bg-amber-500/20 text-amber-200'
                          : mode === 'casual'
                          ? 'border border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                          : 'border border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-Option Game Pace Selector (Marathon vs Quick) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-400">{t.pace.label}</span>
              <span className="font-mono-num text-[10px] text-emerald-300">
                {gamePace === 'marathon' ? t.pace.marathonDesc : t.pace.quickDesc}
              </span>
            </div>
            <div
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0D131F] p-1 border border-slate-800"
              role="radiogroup"
              aria-label={t.pace.label}
            >
              {PACE_MODES.map((mode) => {
                const active = gamePace === mode;
                const label =
                  mode === 'marathon' ? t.pace.marathon : t.pace.quick;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`title-pace-${mode}`}
                    onClick={() => setGamePace(mode)}
                    className={`min-h-[34px] rounded-lg text-xs font-bold transition-all active:scale-95 ${
                      active
                        ? mode === 'marathon'
                          ? 'border border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                          : 'border border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={handleStart}
            className="w-full h-12 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-cyan-400 active:scale-[0.98] transition-all"
          >
            <span>{hasSavedGame ? t.continueGame : t.startGame}</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          {hasSavedGame && (
            <button
              type="button"
              onClick={() =>
                onStartNew(name.trim() || 'Vektor Silicon', difficulty, gamePace)
              }
              className="w-full h-11 rounded-xl border border-slate-700/90 bg-[#111827] text-slate-300 font-semibold text-xs hover:border-slate-500 transition-colors"
            >
              {t.newGame}
            </button>
          )}
        </div>
      </div>

      {/* Quiet bottom control hint */}
      <div className="text-center text-[11px] text-slate-500 font-mono-num">
        Intellix · AMCore · Cyrixon
      </div>
    </div>
  );
}
