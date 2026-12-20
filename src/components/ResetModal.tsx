import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { GameState } from '../game/types';
import { formatMoney, UI_STRINGS } from '../game/i18n';
import { getYearFromWeek } from '../game/simulation';
import { STARTING_YEAR } from '../game/techData';

interface ResetModalProps {
  lang: GameState['language'];
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetModal({ lang, onCancel, onConfirm }: ResetModalProps) {
  const t = UI_STRINGS[lang];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-dialog-title"
    >
      <div className="w-full max-w-xs rounded-2xl border border-slate-700/90 bg-[#0E1420] p-5 shadow-2xl space-y-4">
        <div className="flex items-center gap-2 text-amber-400">
          <RotateCcw className="h-5 w-5" />
          <h2 id="reset-dialog-title" className="text-base font-bold text-white">
            {t.resetConfirmTitle}
          </h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          {t.resetConfirmBody}
        </p>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-xl border border-slate-700 bg-[#111827] text-xs font-semibold text-slate-200 hover:border-slate-500"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-11 rounded-xl bg-red-500 text-white text-xs font-bold hover:bg-red-400"
          >
            {t.confirmReset}
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  state: GameState;
  onRestart: () => void;
}

export function GameOverModal({ state, onRestart }: GameOverModalProps) {
  const t = UI_STRINGS[state.language];
  const years = Math.max(1, getYearFromWeek(state.totalWeek) - STARTING_YEAR + 1);
  const playerChipsCount = state.cpus.filter(
    (c) => c.ownerId === 'player'
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="w-full max-w-xs rounded-2xl border border-red-500/45 bg-[#0E1420] p-5 shadow-2xl space-y-4">
        <div className="flex items-center gap-2 text-red-400">
          <AlertTriangle className="h-5 w-5" />
          <h2 id="gameover-title" className="text-lg font-extrabold text-white">
            {t.gameover.title}
          </h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          {t.gameover.desc}
        </p>
        <div className="grid grid-cols-3 gap-2 border-y border-slate-800 py-3 text-center">
          <div>
            <div className="text-[10px] text-slate-400">
              {t.gameover.yearsSurvived}
            </div>
            <div className="font-mono-num text-sm font-bold text-white mt-0.5">
              {years}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">
              {t.gameover.chipsReleased}
            </div>
            <div className="font-mono-num text-sm font-bold text-cyan-300 mt-0.5">
              {playerChipsCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">
              {t.gameover.peakRevenue}
            </div>
            <div className="font-mono-num text-sm font-bold text-emerald-400 mt-0.5">
              {formatMoney(state.totalRevenueAllTime, true)}
            </div>
          </div>
        </div>
        <button
          type="button"
          data-start="true"
          onClick={onRestart}
          className="w-full h-12 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm hover:bg-cyan-400"
        >
          {t.gameover.restart}
        </button>
      </div>
    </div>
  );
}

interface EmergencyCreditModalProps {
  state: GameState;
  onAccept: () => void;
  onDecline: () => void;
}

export function EmergencyCreditModal({
  state,
  onAccept,
  onDecline,
}: EmergencyCreditModalProps) {
  const offer = state.emergencyCreditOffer;
  if (!offer) return null;
  const t = UI_STRINGS[state.language];
  const rescuesLeft = Math.max(0, 3 - (state.emergencyRescuesUsed ?? 0));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-credit-title"
      data-testid="emergency-credit-modal"
    >
      <div className="w-full max-w-xs rounded-2xl border border-amber-500/55 bg-[#0E1420] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-3.5">
        <div className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 border border-amber-500/45 px-2 py-0.5 text-[10px] font-mono-num font-bold text-amber-300">
          <AlertTriangle className="h-3 w-3" />
          {t.emergencyCredit.badge}
        </div>

        <h2
          id="emergency-credit-title"
          className="text-base font-extrabold text-white leading-tight"
        >
          {t.emergencyCredit.title}
        </h2>

        <p className="text-xs text-slate-300 leading-relaxed">
          {t.emergencyCredit.desc}
        </p>

        <div className="recessed-well rounded-xl p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t.emergencyCredit.amountLabel}</span>
            <span className="font-mono-num font-bold text-emerald-400">
              +{formatMoney(offer.amount, offer.amount >= 10_000)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t.emergencyCredit.weeklyInterestLabel}</span>
            <span className="font-mono-num font-bold text-amber-300">
              {formatMoney(offer.weeklyInterest, offer.weeklyInterest >= 10_000)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t.emergencyCredit.rateLabel}</span>
            <span className="font-mono-num font-semibold text-slate-200">
              {(offer.weeklyRate * 100).toFixed(1)}% {t.finances.rateWeekly}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-slate-800">
            <span className="text-[11px] text-slate-500">{t.emergencyCredit.rescueLeft}</span>
            <span className="font-mono-num text-[11px] font-bold text-cyan-300">
              {rescuesLeft} / 3
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onAccept}
            data-testid="emergency-credit-accept"
            className="w-full h-11 rounded-xl bg-gradient-to-b from-emerald-400 to-cyan-500 text-slate-950 font-extrabold text-xs shadow-[0_4px_14px_rgba(52,211,153,0.3)] hover:brightness-110 active:scale-[0.98] transition-all"
          >
            {t.emergencyCredit.acceptBtn}
          </button>
          <button
            type="button"
            onClick={onDecline}
            data-testid="emergency-credit-decline"
            className="w-full h-9 rounded-xl border border-red-500/40 bg-red-950/30 text-red-300 font-semibold text-[11px] hover:bg-red-950/50 active:scale-[0.98] transition-all"
          >
            {t.emergencyCredit.declineBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

