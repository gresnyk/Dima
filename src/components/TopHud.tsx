import {
  AlertTriangle,
  Pause,
  Play,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { GameSpeed, GameState } from '../game/types';
import { formatGameDate, formatMoney, UI_STRINGS } from '../game/i18n';
import { AnimatedNumber } from './AnimatedNumber';

interface TopHudProps {
  state: GameState;
  soundMuted: boolean;
  onToggleSound: () => void;
  onSetSpeed: (speed: GameSpeed) => void;
  onToggleLang: () => void;
  onOpenMuseum: () => void;
  onOpenSettings: () => void;
}

export function TopHud({
  state,
  soundMuted,
  onToggleSound,
  onSetSpeed,
  onToggleLang,
  onOpenMuseum,
  onOpenSettings,
}: TopHudProps) {
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const speeds: GameSpeed[] = [0, 1, 2, 3];
  const activeEvents = state.activeEvents ?? [];

  return (
    <header className="shrink-0 z-30 border-b border-slate-700/80 bg-[#080D16] px-3 py-1.5 shadow-[0_4px_14px_rgba(0,0,0,0.52)]">
      {/* Row 1: Company, Animated Cash, Market Share, Museum, Sound, Lang & Settings */}
      <div className="flex items-center justify-between gap-1">
        <div className="min-w-0 flex items-center gap-1">
          <span className="text-xs font-bold text-slate-100 truncate max-w-[78px]">
            {state.companyName}
          </span>
          <span className="text-slate-700" aria-hidden="true">
            ·
          </span>
          <span
            className={`font-mono-num text-xs font-bold whitespace-nowrap ${
              state.cash < 0 ? 'text-red-400' : 'text-emerald-400'
            }`}
            data-testid="hud-cash"
          >
            <AnimatedNumber
              value={state.cash}
              formatter={(v) =>
                formatMoney(Math.round(v), Math.abs(v) >= 10_000)
              }
            />
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            className="font-mono-num text-[10.5px] text-cyan-300 font-semibold whitespace-nowrap mr-0.5"
            data-testid="hud-share"
          >
            {state.playerMarketShare.toFixed(1)}%
          </span>
          <button
            type="button"
            onClick={onOpenMuseum}
            aria-label={t.hud.museum}
            title={t.hud.museum}
            data-testid="hud-museum-btn"
            className="h-7 w-7 rounded-md border border-amber-500/45 bg-amber-950/35 flex items-center justify-center text-amber-300 hover:border-amber-400 active:scale-95 transition-all"
          >
            <Trophy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundMuted ? t.hud.soundOff : t.hud.soundOn}
            title={soundMuted ? t.hud.soundOff : t.hud.soundOn}
            aria-pressed={!soundMuted}
            data-testid="hud-sound-toggle"
            className={`h-7 w-7 rounded-md border flex items-center justify-center active:scale-95 transition-all ${
              soundMuted
                ? 'border-slate-700/80 bg-[#0F1624] text-slate-500 hover:text-slate-300'
                : 'border-cyan-500/45 bg-cyan-950/35 text-cyan-300 hover:border-cyan-400'
            }`}
          >
            {soundMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}
            className="h-7 min-w-[28px] px-1 rounded-md border border-slate-700/80 border-t-slate-600/60 bg-[#111827] text-[10px] font-mono-num font-bold text-slate-200 hover:border-cyan-400 active:scale-95 transition-all"
          >
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t.hud.settings}
            title={t.hud.settings}
            data-testid="hud-settings-btn"
            className="h-7 w-7 rounded-md border border-slate-700/80 border-t-slate-600/60 bg-[#111827] flex items-center justify-center text-slate-300 hover:text-cyan-300 hover:border-cyan-400/60 active:scale-95 transition-all"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Date & Time Speed Controls */}
      <div className="mt-1 flex items-center justify-between gap-2">
        <div
          className="font-mono-num text-[11px] font-medium text-slate-300 whitespace-nowrap"
          data-testid="hud-date"
        >
          {formatGameDate(state.totalDay ?? state.totalWeek * 7, lang)}
        </div>

        <div
          className="recessed-well flex items-center gap-0.5 rounded-lg p-0.5"
          role="group"
          aria-label="Simulation speed"
        >
          {speeds.map((spd) => {
            const active = state.speed === spd;
            const label = spd === 0 ? t.hud.pause : `${spd}x`;
            return (
              <button
                key={spd}
                type="button"
                onClick={() => onSetSpeed(spd)}
                aria-label={label}
                aria-pressed={active}
                className={`h-6 min-w-[34px] px-2 rounded-md text-[11px] font-mono-num font-bold flex items-center justify-center active:scale-95 transition-all ${
                  active
                    ? spd === 0
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/50'
                      : 'bg-cyan-500 text-slate-950 shadow-[0_0_8px_rgba(34,211,238,0.35)]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd === 0 ? (
                  <Pause className="h-3 w-3" />
                ) : spd === 1 ? (
                  <span className="flex items-center gap-0.5">
                    <Play className="h-2.5 w-2.5 fill-current" />
                    1x
                  </span>
                ) : (
                  `${spd}x`
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Compact Active Industry Event Modifier Strip */}
      {activeEvents.length > 0 && (
        <div
          className="mt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-800/70"
          data-testid="hud-active-events"
        >
          {activeEvents.map((ev) => {
            const isCrisis = ev.tone === 'crisis';
            return (
              <span
                key={ev.id}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono-num font-bold whitespace-nowrap shrink-0 border ${
                  isCrisis
                    ? 'border-amber-500/45 bg-amber-950/50 text-amber-300'
                    : 'border-emerald-500/45 bg-emerald-950/45 text-emerald-300'
                }`}
              >
                {isCrisis ? (
                  <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                ) : (
                  <Zap className="h-2.5 w-2.5 shrink-0" />
                )}
                <span>{lang === 'ru' ? ev.shortTagRu : ev.shortTagEn}</span>
                <span className="opacity-70">
                  · {ev.weeksRemaining}
                  {t.overview.weeksLeft}
                </span>
              </span>
            );
          })}
        </div>
      )}
    </header>
  );
}
