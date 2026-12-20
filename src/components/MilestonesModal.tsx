import React from 'react';
import { CheckCircle2, Circle, Sparkles, Trophy, X } from 'lucide-react';
import type { GameState, Language } from '../game/types';
import {
  CAREER_MILESTONES,
  MILESTONE_RD_BOOST_PER_GOAL,
} from '../game/milestones';
import { UI_STRINGS } from '../game/i18n';
import { playTick } from '../game/soundEngine';

interface MilestonesModalProps {
  state: GameState;
  lang: Language;
  onClose: () => void;
}

export const MilestonesModal: React.FC<MilestonesModalProps> = ({
  state,
  lang,
  onClose,
}) => {
  const t = UI_STRINGS[lang];
  const completedSet = new Set(state.completedMilestoneIds ?? []);
  const completedCount = completedSet.size;
  const totalCount = CAREER_MILESTONES.length;
  const rdBonusPct = Math.round(completedCount * MILESTONE_RD_BOOST_PER_GOAL * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl border border-amber-500/40 bg-[#0D131F] shadow-2xl shadow-amber-950/40 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0D131F]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-100 truncate">
                {t.milestones.modalTitle}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {completedCount} / {totalCount} · +{rdBonusPct}% R&D
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              playTick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Banner */}
        <div className="px-4 py-3 border-b border-slate-800/80 bg-slate-900/60 space-y-2">
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {t.milestones.modalSubtitle}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
              <div className="text-[10px] text-slate-400">
                {t.milestones.completedCount}
              </div>
              <div className="font-mono text-sm font-bold text-amber-300">
                {completedCount} / {totalCount}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2">
              <div className="text-[10px] text-emerald-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>{t.milestones.activeBonus}</span>
              </div>
              <div className="font-mono text-sm font-bold text-emerald-300">
                +{rdBonusPct}% R&D
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable 15 Milestones List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {CAREER_MILESTONES.map((ms) => {
            const done = completedSet.has(ms.id);
            const prog = ms.evaluate(state);
            const pct = done ? 100 : Math.min(100, Math.round(prog.progress * 100));

            return (
              <div
                key={ms.id}
                className={`rounded-xl border p-3 transition ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-900/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-100">
                          {lang === 'ru' ? ms.titleRu : ms.titleEn}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[9px] text-slate-300">
                          {ms.eraLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {lang === 'ru' ? ms.descRu : ms.descEn}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {done ? (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-300">
                        +2% R&D
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-cyan-300 font-semibold">
                        {prog.progressText}
                      </span>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      done
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                        : 'bg-gradient-to-r from-cyan-500 to-amber-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-800 bg-[#0D131F]">
          <button
            type="button"
            onClick={() => {
              playTick();
              onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100"
          >
            {t.milestones.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
