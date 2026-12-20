import { AlertOctagon, EyeOff, RotateCcw, Wrench } from 'lucide-react';
import type {
  ActiveCpu,
  ActiveErrataAlert,
  ErrataResolutionChoice,
  Language,
} from '../game/types';
import {
  CLASS_LABELS,
  formatMoney,
  formatUnits,
  UI_STRINGS,
} from '../game/i18n';
import { playTick } from '../game/soundEngine';
import { ChipVisual } from './ChipVisual';

interface ErrataModalProps {
  alert: ActiveErrataAlert;
  cpu?: ActiveCpu | null;
  lang: Language;
  onResolve: (choice: ErrataResolutionChoice) => void;
}

export function ErrataModal({
  alert,
  cpu,
  lang,
  onResolve,
}: ErrataModalProps) {
  const t = UI_STRINGS[lang];
  const clsMeta = CLASS_LABELS[alert.hardwareClass];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs p-3.5 overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="errata-modal-title"
      data-testid="errata-modal"
    >
      <div className="console-card !border-red-500/75 w-full max-w-sm rounded-2xl p-4 shadow-[0_0_40px_rgba(239,68,68,0.28)] space-y-3.5 my-auto">
        {/* Urgent Red/Amber Banner */}
        <div className="flex items-center gap-2 rounded-xl border border-red-500/50 bg-red-950/60 px-3 py-2 text-red-200">
          <AlertOctagon className="h-5 w-5 text-red-400 shrink-0 animate-pulse" />
          <div className="min-w-0">
            <div className="font-mono-num text-[11px] font-extrabold uppercase tracking-wider text-red-300">
              {t.errata.badge}
            </div>
            <h2
              id="errata-modal-title"
              className="text-sm font-extrabold text-white leading-tight mt-0.5"
            >
              {lang === 'ru' ? alert.titleRu : alert.titleEn}
            </h2>
          </div>
        </div>

        {/* Affected Silicon Hardware Showcase */}
        <div className="recessed-well rounded-xl p-2.5 flex items-center gap-3">
          {cpu && (
            <div className="shrink-0">
              <ChipVisual
                name={cpu.name}
                nodeNm={cpu.nodeNm}
                cores={cpu.cores}
                hardwareClass={cpu.hardwareClass ?? 'cpu'}
                topology={cpu.topology ?? 'monolithic'}
                substrateColorway={cpu.substrateColorway}
                vramGb={cpu.vramGb}
                hbmStacks={cpu.hbmStacks}
                isBinned={cpu.isBinned}
                ownerId="player"
                size="sm"
              />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t.errata.affectedChip}
            </div>
            <div className="font-mono-num text-sm font-extrabold text-white truncate">
              {alert.cpuName}
            </div>
            <div className="font-mono-num text-[11px] text-slate-300">
              {lang === 'ru' ? clsMeta.shortRu : clsMeta.shortEn} ·{' '}
              {cpu ? `${cpu.nodeNm}nm · ` : ''}
              {t.errata.unitsInField}:{' '}
              <strong className="text-amber-300">
                {formatUnits(cpu?.totalUnits ?? 0)}
              </strong>
            </div>
          </div>
        </div>

        {/* Technical Incident Description */}
        <p className="text-xs text-slate-300 leading-relaxed">
          {lang === 'ru' ? alert.descRu : alert.descEn}
        </p>

        {/* Executive Decision Options */}
        <div className="space-y-2 pt-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {t.errata.chooseResponse}
          </div>

          {/* 1. Microcode Patch */}
          <button
            type="button"
            data-testid="errata-btn-patch"
            onClick={() => {
              playTick();
              onResolve('patch');
            }}
            className="w-full rounded-xl border border-cyan-500/45 bg-cyan-950/25 p-3 text-left hover:bg-cyan-950/45 active:scale-[0.98] transition-all space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                <Wrench className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span>{t.errata.patchTitle}</span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-cyan-300 shrink-0">
                {t.errata.patchTag}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              {t.errata.patchDesc}
            </p>
          </button>

          {/* 2. Full Hardware Recall */}
          <button
            type="button"
            data-testid="errata-btn-recall"
            onClick={() => {
              playTick();
              onResolve('recall');
            }}
            className="w-full rounded-xl border border-emerald-500/45 bg-emerald-950/25 p-3 text-left hover:bg-emerald-950/45 active:scale-[0.98] transition-all space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                <RotateCcw className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>{t.errata.recallTitle}</span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                -{formatMoney(alert.recallCost, true)} · {t.errata.recallTag}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              {t.errata.recallDesc}
            </p>
          </button>

          {/* 3. Cover Up */}
          <button
            type="button"
            data-testid="errata-btn-coverup"
            onClick={() => {
              playTick();
              onResolve('coverup');
            }}
            className="w-full rounded-xl border border-amber-500/45 bg-amber-950/25 p-3 text-left hover:bg-amber-950/45 active:scale-[0.98] transition-all space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <EyeOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>{t.errata.coverupTitle}</span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-red-300 shrink-0">
                {t.errata.coverupTag}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              {t.errata.coverupDesc}
            </p>
          </button>
        </div>
      </div>
    </div>
  );
}
