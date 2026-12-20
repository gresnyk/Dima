import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FastForward,
  Flame,
  Play,
  Sliders,
  X,
} from 'lucide-react';
import type { BenchmarkReport, DuelMetricId } from '../game/benchmark';
import { formatMoney, formatNumber, UI_STRINGS } from '../game/i18n';
import {
  playAlertBeep,
  playAwardChime,
  playSliderTick,
  playSuccessChime,
  playTick,
} from '../game/soundEngine';
import type { Language } from '../game/types';
import { ChipVisual } from './ChipVisual';

interface BenchmarkModalProps {
  report: BenchmarkReport | null;
  lang: Language;
  canStartDev: boolean;
  upfrontCost: number;
  onTweak: () => void;
  onLaunchDev: () => void;
}

const DURATION_MS = 3500;

export function BenchmarkModal({
  report,
  lang,
  canStartDev,
  upfrontCost,
  onTweak,
  onLaunchDev,
}: BenchmarkModalProps) {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const throttleBeepedRef = useRef(false);
  const lastTickStepRef = useRef(-1);
  const finishedSoundRef = useRef(false);

  // Reset and run 3.5-second burn-in simulation whenever report changes
  useEffect(() => {
    if (!report) return;
    setProgress(0);
    setDone(false);
    startTimeRef.current = performance.now();
    throttleBeepedRef.current = false;
    lastTickStepRef.current = -1;
    finishedSoundRef.current = false;

    const animate = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const nextP = Math.min(1, elapsed / DURATION_MS);
      setProgress(nextP);

      // Subtle procedural audio ticks during burn-in
      const tickStep = Math.floor(nextP * 14);
      if (tickStep > lastTickStepRef.current && nextP < 0.98) {
        lastTickStepRef.current = tickStep;
        playSliderTick();
      }

      if (
        report.willThrottle &&
        !throttleBeepedRef.current &&
        nextP >= report.throttleAtProgress
      ) {
        throttleBeepedRef.current = true;
        playAlertBeep();
      }

      if (nextP >= 1) {
        setDone(true);
        if (!finishedSoundRef.current) {
          finishedSoundRef.current = true;
          if (report.verdict === 'hit') playAwardChime();
          else if (report.verdict === 'overheat') playAlertBeep();
          else playSuccessChime();
        }
        return;
      }

      rafRef.current = window.requestAnimationFrame(animate);
    };

    rafRef.current = window.requestAnimationFrame(animate);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [report]);

  // Draw crisp high-DPI 60fps burn-in telemetry graph
  useEffect(() => {
    if (!report || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 340;
    const height = canvas.clientHeight || 118;

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const padL = 28;
    const padR = 10;
    const padT = 12;
    const padB = 18;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // Subtle oscilloscope grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const x = padL + (plotW * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, height - padB);
      ctx.stroke();
    }

    // Danger thermal threshold line (90°C)
    const tempToY = (c: number) => {
      const norm = Math.max(0, Math.min(1, (c - 30) / 85));
      return padT + plotH * (1 - norm);
    };
    const clockToY = (pct: number) => {
      const norm = Math.max(0, Math.min(1, (pct - 55) / 50));
      return padT + plotH * (1 - norm);
    };

    const threshY = tempToY(90);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(248,113,113,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, threshY);
    ctx.lineTo(width - padR, threshY);
    ctx.stroke();
    ctx.restore();

    // Axis labels
    ctx.fillStyle = '#64748B';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('110°', padL - 4, padT + 4);
    ctx.fillText('70°', padL - 4, padT + plotH * 0.5 + 3);
    ctx.fillText('30°', padL - 4, height - padB + 2);

    const samples = report.samples;
    const maxIdx = Math.max(1, Math.floor(progress * (samples.length - 1)));
    const visible = samples.slice(0, maxIdx + 1);

    // 1. Effective Clock Stability curve (Cyan / Emerald)
    ctx.beginPath();
    visible.forEach((pt, idx) => {
      const x = padL + pt.progress * plotW;
      const y = clockToY(pt.clockPct);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(52,211,153,0.45)';
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 2. Temperature curve (Glowing Cyan -> Amber -> Red)
    const tempGrad = ctx.createLinearGradient(0, height - padB, 0, padT);
    tempGrad.addColorStop(0, '#22D3EE');
    tempGrad.addColorStop(0.55, '#F59E0B');
    tempGrad.addColorStop(1, '#EF4444');

    ctx.beginPath();
    visible.forEach((pt, idx) => {
      const x = padL + pt.progress * plotW;
      const y = tempToY(pt.tempC);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = tempGrad;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = report.willThrottle
      ? 'rgba(239,68,68,0.55)'
      : 'rgba(245,158,11,0.45)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Area fill under temperature curve
    if (visible.length > 1) {
      const last = visible[visible.length - 1];
      ctx.lineTo(padL + last.progress * plotW, height - padB);
      ctx.lineTo(padL, height - padB);
      ctx.closePath();
      const fillGrad = ctx.createLinearGradient(0, padT, 0, height - padB);
      fillGrad.addColorStop(
        0,
        report.willThrottle ? 'rgba(239,68,68,0.22)' : 'rgba(245,158,11,0.18)'
      );
      fillGrad.addColorStop(1, 'rgba(15,23,42,0.0)');
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Active glowing probe dot on temperature line
      const dotX = padL + last.progress * plotW;
      const dotY = tempToY(last.tempC);
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = last.tempC >= 90 ? '#F87171' : last.tempC >= 75 ? '#FBBF24' : '#38BDF8';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }, [report, progress]);

  if (!report) return null;

  const t = UI_STRINGS[lang];
  const sampleIdx = Math.min(
    report.samples.length - 1,
    Math.floor(progress * (report.samples.length - 1))
  );
  const currentSample = report.samples[sampleIdx] ?? report.samples[0];
  const throttlingActive =
    report.willThrottle && progress >= report.throttleAtProgress;

  const handleSkip = () => {
    playTick();
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    setProgress(1);
    setDone(true);
    if (!finishedSoundRef.current) {
      finishedSoundRef.current = true;
      if (report.verdict === 'hit') playAwardChime();
      else if (report.verdict === 'overheat') playAlertBeep();
      else playSuccessChime();
    }
  };

  const verdictStyle: Record<
    BenchmarkReport['verdict'],
    { border: string; bg: string; text: string }
  > = {
    hit: {
      border: 'border-emerald-400/60',
      bg: 'bg-emerald-950/50',
      text: 'text-emerald-300',
    },
    overheat: {
      border: 'border-red-500/60',
      bg: 'bg-red-950/50',
      text: 'text-red-300',
    },
    solid: {
      border: 'border-cyan-400/50',
      bg: 'bg-cyan-950/45',
      text: 'text-cyan-200',
    },
    overpriced: {
      border: 'border-amber-500/60',
      bg: 'bg-amber-950/50',
      text: 'text-amber-300',
    },
  };
  const vStyle = verdictStyle[report.verdict];

  const metricLabel = (id: DuelMetricId) => t.benchmark.metrics[id];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md p-2.5"
      role="dialog"
      aria-modal="true"
      aria-label={t.benchmark.title}
      data-testid="benchmark-duel-modal"
    >
      <div className="w-full max-w-[420px] max-h-[92dvh] flex flex-col rounded-2xl border border-cyan-500/40 bg-[#0A101D] shadow-[0_24px_64px_rgba(0,0,0,0.88)] overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/90 bg-[#070C16]">
          <div className="min-w-0 flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg flex items-center justify-center border border-amber-500/45 bg-amber-950/50 text-amber-300 shrink-0">
              <Activity className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-100 truncate">
                {t.benchmark.title}
              </h2>
              <p className="text-[10px] text-slate-400 truncate">
                {t.benchmark.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!done && (
              <button
                type="button"
                onClick={handleSkip}
                data-testid="benchmark-skip-btn"
                className="h-7 px-2 rounded-md border border-cyan-500/45 bg-cyan-950/40 text-[10px] font-mono-num font-bold text-cyan-200 hover:bg-cyan-500/20 active:scale-95 flex items-center gap-1"
              >
                <FastForward className="h-3 w-3" />
                {t.benchmark.skipBtn}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playTick();
                onTweak();
              }}
              aria-label="Close"
              className="h-7 w-7 rounded-md border border-slate-700/80 bg-[#11192B] flex items-center justify-center text-slate-300 hover:text-white active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Lab Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {/* TOP: LIVE 100% LOAD THERMAL & CLOCK BURN-IN GRAPH */}
          <section className="panel-tactile rounded-xl p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                {t.benchmark.burnInTitle}
              </span>

              {throttlingActive ? (
                <span
                  data-testid="benchmark-throttle-badge"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono-num font-extrabold bg-red-500/20 text-red-300 border border-red-500/60 animate-pulse"
                >
                  <AlertTriangle className="h-3 w-3" />
                  {t.benchmark.throttlingBadge}
                </span>
              ) : done ? (
                <span
                  data-testid="benchmark-stable-badge"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono-num font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/50"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {t.benchmark.stableBadge}
                </span>
              ) : (
                <span className="font-mono-num text-[10px] text-cyan-300">
                  {Math.round(progress * 100)}%
                </span>
              )}
            </div>

            <div className="recessed-well rounded-lg overflow-hidden p-1">
              <canvas
                ref={canvasRef}
                className="w-full h-[112px] block"
                data-testid="benchmark-burnin-canvas"
              />
            </div>

            {/* Live Readout Strip */}
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                <span className="text-slate-400">{t.benchmark.tempLabel}:</span>
                <span
                  className={`font-bold ${
                    currentSample.tempC >= 90
                      ? 'text-red-400'
                      : currentSample.tempC >= 75
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                  }`}
                >
                  {Math.round(currentSample.tempC)}°C
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-slate-400">{t.benchmark.clockLabel}:</span>
                <span
                  className={`font-bold ${
                    currentSample.clockPct < 92 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {Math.round(currentSample.clockPct)}%
                </span>
              </div>
            </div>
          </section>

          {/* BOTTOM: HEAD-TO-HEAD BENCHMARK DUEL */}
          <section className="panel-tactile rounded-xl p-2.5">
            <div className="text-[11px] font-bold text-slate-200 mb-2">
              {t.benchmark.duelTitle}
            </div>

            {/* VS Matchup Header */}
            <div className="recessed-well rounded-xl p-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 mb-2.5">
              {/* Player Chip */}
              <div className="flex items-center gap-2 min-w-0">
                <ChipVisual
                  name={report.playerName}
                  nodeNm={report.nodeNm}
                  cores={report.cores}
                  hardwareClass={report.hardwareClass}
                  topology={report.topology}
                  substrateColorway={report.substrateColorway}
                  hbmStacks={report.hbmStacks}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-[9px] uppercase tracking-wider text-cyan-400 font-bold truncate">
                    {t.benchmark.yourPrototype}
                  </div>
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {report.playerName}
                  </div>
                  <div className="font-mono-num text-[10px] text-emerald-400 font-semibold">
                    {formatMoney(report.retailPrice, report.retailPrice >= 10_000)} · {report.tdpWatts}W
                  </div>
                </div>
              </div>

              {/* VS Badge */}
              <div className="h-7 w-7 rounded-full border border-cyan-500/50 bg-cyan-950/60 flex items-center justify-center font-mono-num text-[10px] font-extrabold text-cyan-300 shrink-0 shadow-[0_0_12px_rgba(34,211,238,0.25)]">
                VS
              </div>

              {/* Rival Chip */}
              <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                <div className="min-w-0">
                  <div className="text-[9px] uppercase tracking-wider text-amber-400 font-bold truncate">
                    {report.opponent.isEraReference
                      ? t.benchmark.eraRef
                      : report.opponent.ownerName}
                  </div>
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {report.opponent.name}
                  </div>
                  <div className="font-mono-num text-[10px] text-slate-300 font-semibold">
                    {formatMoney(
                      report.opponent.retailPrice,
                      report.opponent.retailPrice >= 10_000
                    )}{' '}
                    · {report.opponent.tdpWatts}W
                  </div>
                </div>
                <ChipVisual
                  name={report.opponent.name}
                  nodeNm={report.opponent.nodeNm}
                  cores={report.opponent.cores}
                  hardwareClass={report.opponent.hardwareClass}
                  topology={report.opponent.topology}
                  substrateColorway={report.opponent.substrateColorway}
                  hbmStacks={report.opponent.hbmStacks}
                  size="sm"
                />
              </div>
            </div>

            {/* 4 Racing Comparison Bars */}
            <div className="space-y-2" data-testid="benchmark-duel-bars">
              {report.metrics.map((metric) => {
                const eased = 1 - Math.pow(1 - progress, 2.2);
                const playerW = Math.max(4, Math.round(metric.playerBarPct * eased));
                const rivalW = Math.max(4, Math.round(metric.rivalBarPct * eased));
                const isWin = metric.diffPct >= 0;

                return (
                  <div key={metric.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-slate-300">
                        {metricLabel(metric.id)}
                      </span>
                      <div className="flex items-center gap-2 font-mono-num">
                        <span className="text-cyan-300 font-bold">
                          {metric.id === 'primary' || metric.id === 'throughput'
                            ? formatNumber(Math.round(metric.playerValue))
                            : metric.playerValue.toFixed(1)}
                        </span>
                        <span className="text-slate-500">vs</span>
                        <span className="text-slate-400">
                          {metric.id === 'primary' || metric.id === 'throughput'
                            ? formatNumber(Math.round(metric.rivalValue))
                            : metric.rivalValue.toFixed(1)}
                        </span>
                        <span
                          className={`rounded px-1 py-[1px] text-[9px] font-extrabold ${
                            isWin
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-red-500/20 text-red-300 border border-red-500/40'
                          }`}
                        >
                          {isWin ? `+${metric.diffPct}%` : `${metric.diffPct}%`}
                        </span>
                      </div>
                    </div>

                    {/* Dual Bar Track */}
                    <div className="space-y-0.5">
                      <div className="h-2 w-full rounded-full bg-slate-900/90 overflow-hidden border border-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            isWin
                              ? 'bg-gradient-to-r from-cyan-500 to-emerald-400'
                              : 'bg-gradient-to-r from-cyan-600 to-amber-400'
                          }`}
                          style={{ width: `${playerW}%` }}
                        />
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-900/70 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-slate-500/80"
                          style={{ width: `${rivalW}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Engineering Verdict Banner */}
          <div
            data-testid="benchmark-verdict"
            className={`rounded-xl border px-3 py-2 text-xs font-bold text-center transition-opacity duration-300 ${vStyle.border} ${vStyle.bg} ${vStyle.text} ${
              progress > 0.65 ? 'opacity-100' : 'opacity-45'
            }`}
          >
            {t.benchmark.verdicts[report.verdict]}
          </div>
        </div>

        {/* Action Footer */}
        <div className="shrink-0 p-3 border-t border-slate-800/90 bg-[#070C16] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              playTick();
              onTweak();
            }}
            data-testid="benchmark-tweak-btn"
            className="h-10 rounded-xl border border-slate-700/85 bg-[#121A2B] text-xs font-bold text-slate-200 hover:border-cyan-400/60 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
          >
            <Sliders className="h-3.5 w-3.5 text-cyan-400" />
            {t.benchmark.tweakBtn}
          </button>

          <button
            type="button"
            disabled={!canStartDev}
            onClick={() => {
              playTick();
              onLaunchDev();
            }}
            data-testid="benchmark-launch-btn"
            className={`h-10 rounded-xl text-xs font-extrabold active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 ${
              canStartDev
                ? 'bg-gradient-to-b from-cyan-400 to-emerald-500 text-slate-950 shadow-[0_4px_14px_rgba(34,211,238,0.3)] hover:brightness-110'
                : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
            }`}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>
              {t.benchmark.launchBtn} ({formatMoney(upfrontCost, upfrontCost >= 10_000)})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
