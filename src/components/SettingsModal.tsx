import {
  Clock,
  Globe,
  PauseCircle,
  RotateCcw,
  Settings,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { DifficultyMode, GamePace, Language } from '../game/types';
import { UI_STRINGS } from '../game/i18n';
import { playTick } from '../game/soundEngine';

interface SettingsModalProps {
  open: boolean;
  difficulty: DifficultyMode;
  gamePace: GamePace;
  smartAutoPause: boolean;
  lang: Language;
  soundMuted: boolean;
  onSetDifficulty: (mode: DifficultyMode) => void;
  onSetGamePace: (pace: GamePace) => void;
  onToggleSmartAutoPause: () => void;
  onToggleLang: () => void;
  onToggleSound: () => void;
  onRequestReset: () => void;
  onClose: () => void;
}

const DIFFICULTY_OPTIONS: {
  id: DifficultyMode;
  accent: string;
  activeBorder: string;
}[] = [
  {
    id: 'casual',
    accent: 'text-emerald-300',
    activeBorder: 'border-emerald-400/70 bg-emerald-500/15',
  },
  {
    id: 'balanced',
    accent: 'text-cyan-300',
    activeBorder: 'border-cyan-400/70 bg-cyan-500/15',
  },
  {
    id: 'tycoon',
    accent: 'text-amber-300',
    activeBorder: 'border-amber-400/70 bg-amber-500/15',
  },
];

export function SettingsModal({
  open,
  difficulty,
  gamePace,
  smartAutoPause,
  lang,
  soundMuted,
  onSetDifficulty,
  onSetGamePace,
  onToggleSmartAutoPause,
  onToggleLang,
  onToggleSound,
  onRequestReset,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;
  const t = UI_STRINGS[lang];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
      onClick={onClose}
    >
      <div
        className="console-card w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl p-4 shadow-2xl space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-cyan-400" />
            <h2
              id="settings-modal-title"
              className="text-sm font-bold text-white"
            >
              {t.settings.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              playTick();
              onClose();
            }}
            aria-label={t.settings.closeBtn}
            className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#0D1422] flex items-center justify-center text-slate-400 hover:text-white active:scale-95 transition-all"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Difficulty Selector */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Shield className="h-3.5 w-3.5 text-cyan-400" />
            <span>{t.settings.difficultyLabel}</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {t.settings.difficultyHint}
          </p>

          <div className="space-y-1.5" role="radiogroup" aria-label={t.settings.difficultyLabel}>
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = difficulty === opt.id;
              const label =
                opt.id === 'casual'
                  ? t.difficulty.casual
                  : opt.id === 'balanced'
                  ? t.difficulty.balanced
                  : t.difficulty.tycoon;
              const desc =
                opt.id === 'casual'
                  ? t.difficulty.casualDesc
                  : opt.id === 'balanced'
                  ? t.difficulty.balancedDesc
                  : t.difficulty.tycoonDesc;

              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`settings-diff-${opt.id}`}
                  onClick={() => {
                    playTick();
                    onSetDifficulty(opt.id);
                  }}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all active:scale-[0.99] ${
                    active
                      ? opt.activeBorder
                      : 'border-slate-800 bg-[#0B111E] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${active ? opt.accent : 'text-slate-200'}`}>
                      {label}
                    </span>
                    <span
                      className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center ${
                        active ? 'border-cyan-300 bg-cyan-400/20' : 'border-slate-600'
                      }`}
                    >
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono-num text-slate-400">
                    {desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Game Pace (Marathon vs Quick) */}
        <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
            <span>{t.settings.paceLabel}</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            {t.settings.paceHint}
          </p>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.settings.paceLabel}>
            {(['marathon', 'quick'] as const).map((pace) => {
              const active = gamePace === pace;
              return (
                <button
                  key={pace}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`settings-pace-${pace}`}
                  onClick={() => {
                    playTick();
                    onSetGamePace(pace);
                  }}
                  className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold transition-all active:scale-95 ${
                    active
                      ? pace === 'marathon'
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                        : 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-800 bg-[#0B111E] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pace === 'marathon' ? t.pace.marathon : t.pace.quick}
                </button>
              );
            })}
          </div>
        </div>

        {/* Smart Auto-Pause Toggle */}
        <div className="pt-2 border-t border-slate-800/80">
          <button
            type="button"
            role="switch"
            aria-checked={smartAutoPause}
            data-testid="settings-smart-autopause"
            onClick={() => {
              playTick();
              onToggleSmartAutoPause();
            }}
            className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B111E] px-3 py-2.5 text-left hover:border-slate-700 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <PauseCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>{t.settings.smartAutoPauseLabel}</span>
              </div>
              <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                {t.settings.smartAutoPauseDesc}
              </p>
            </div>
            <span
              className={`shrink-0 px-2 py-1 rounded-md text-[10px] font-mono-num font-bold border ${
                smartAutoPause
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-500'
              }`}
            >
              {smartAutoPause ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        {/* Language & Audio Toggles */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => {
              playTick();
              onToggleLang();
            }}
            className="min-h-[42px] rounded-xl border border-slate-700/80 bg-[#0D1422] px-3 text-xs font-semibold text-slate-200 hover:border-cyan-400/60 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            <span className="font-mono-num">{lang === 'ru' ? 'Русский' : 'English'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold active:scale-95 transition-all flex items-center justify-center gap-1.5 ${
              soundMuted
                ? 'border-slate-700/80 bg-[#0D1422] text-slate-400'
                : 'border-cyan-500/45 bg-cyan-950/35 text-cyan-200'
            }`}
          >
            {soundMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span>{soundMuted ? 'OFF' : 'ON'}</span>
          </button>
        </div>

        {/* Reset & Close */}
        <div className="space-y-2 pt-1 border-t border-slate-800/80">
          <button
            type="button"
            data-testid="settings-reset-btn"
            onClick={() => {
              playTick();
              onClose();
              onRequestReset();
            }}
            className="w-full h-10 rounded-xl border border-red-500/40 bg-red-950/25 text-red-300 font-semibold text-xs hover:bg-red-950/45 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.settings.resetBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTick();
              onClose();
            }}
            className="w-full h-11 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:bg-cyan-400 active:scale-95 transition-all"
          >
            {t.settings.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
