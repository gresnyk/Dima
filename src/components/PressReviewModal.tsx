import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Handshake,
  MinusCircle,
  Sparkles,
} from 'lucide-react';
import type { ActiveCpu, AwardTier, Language, PressReview } from '../game/types';
import {
  formatClock,
  formatMoney,
  formatNodeSize,
  REVIEW_TAG_LABELS,
  UI_STRINGS,
} from '../game/i18n';
import { playAwardChime, playTapeOutSweep, playTick } from '../game/soundEngine';
import { ChipVisual } from './ChipVisual';

interface PressReviewModalProps {
  review: PressReview;
  cpu?: ActiveCpu | null;
  lang: Language;
  onInspect3D?: (cpu: ActiveCpu) => void;
  onClose: () => void;
}

function AwardSealBadge({ tier, lang }: { tier: AwardTier; lang: Language }) {
  if (tier === 'none') return null;
  const t = UI_STRINGS[lang];
  const label =
    tier === 'platinum'
      ? t.review.awards.platinum
      : tier === 'gold'
      ? t.review.awards.gold
      : tier === 'silver'
      ? t.review.awards.silver
      : t.review.awards.bronze;

  const styles =
    tier === 'platinum'
      ? {
          wrap: 'border-cyan-300/70 bg-gradient-to-r from-cyan-950/90 via-sky-900/80 to-indigo-950/90 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.32)]',
          rim: '#67E8F9',
          fill: '#083344',
          star: '#E0F2FE',
        }
      : tier === 'gold'
      ? {
          wrap: 'border-amber-400/75 bg-gradient-to-r from-amber-950/90 via-yellow-900/70 to-amber-950/90 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.3)]',
          rim: '#FDE047',
          fill: '#451A03',
          star: '#FEF08A',
        }
      : tier === 'silver'
      ? {
          wrap: 'border-slate-300/60 bg-gradient-to-r from-slate-800/95 via-slate-700/85 to-slate-800/95 text-slate-100 shadow-[0_0_12px_rgba(148,163,184,0.25)]',
          rim: '#E2E8F0',
          fill: '#1E293B',
          star: '#F8FAFC',
        }
      : {
          wrap: 'border-orange-400/60 bg-gradient-to-r from-orange-950/90 via-amber-950/80 to-orange-950/90 text-orange-100 shadow-[0_0_10px_rgba(251,146,60,0.22)]',
          rim: '#FDBA74',
          fill: '#431407',
          star: '#FED7AA',
        };

  return (
    <div
      data-testid="award-seal-badge"
      data-award-tier={tier}
      className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 ${styles.wrap}`}
    >
      <svg viewBox="0 0 28 28" className="h-6 w-6 shrink-0" aria-hidden="true">
        <polygon
          points="14,1.5 24.5,7.5 24.5,20.5 14,26.5 3.5,20.5 3.5,7.5"
          fill={styles.fill}
          stroke={styles.rim}
          strokeWidth="1.6"
        />
        <polygon
          points="14,5.5 16.4,10.6 22,11.3 17.8,15.2 18.9,20.7 14,18 9.1,20.7 10.2,15.2 6,11.3 11.6,10.6"
          fill={styles.star}
        />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="text-[9px] font-mono-num uppercase tracking-wider opacity-75">
          {tier.toUpperCase()} SEAL
        </div>
        <div className="text-xs font-extrabold tracking-tight truncate">{label}</div>
      </div>
      <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-80" />
    </div>
  );
}

export function PressReviewModal({
  review,
  cpu,
  lang,
  onInspect3D,
  onClose,
}: PressReviewModalProps) {
  const t = UI_STRINGS[lang];
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [phase, setPhase] = useState<'tapeout' | 'review'>(
    prefersReduced ? 'review' : 'tapeout'
  );
  const [revealProgress, setRevealProgress] = useState(prefersReduced ? 100 : 0);
  const [barsAnimated, setBarsAnimated] = useState(prefersReduced);

  const awardTier: AwardTier =
    review.awardTier ??
    (review.overallScore >= 9.0
      ? 'platinum'
      : review.overallScore >= 8.0
      ? 'gold'
      : review.overallScore >= 7.0
      ? 'silver'
      : 'none');

  // Phase 1: Snappy ~1.75s laser Tape-Out scan sequence (skippable)
  useEffect(() => {
    if (phase !== 'tapeout') return;
    playTapeOutSweep();

    const start = performance.now();
    const duration = 1720;
    let raf = 0;

    const tick = (now: number) => {
      const pct = Math.min(100, ((now - start) / duration) * 100);
      setRevealProgress(pct);
      if (pct < 100) {
        raf = window.requestAnimationFrame(tick);
      } else {
        setPhase('review');
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [phase]);

  // Phase 2: Play award/contract chime & smoothly animate critic bars
  useEffect(() => {
    if (phase !== 'review') return;
    if (awardTier !== 'none' || review.fulfilledContract) {
      const soundTier =
        awardTier === 'platinum' || awardTier === 'gold' || awardTier === 'silver'
          ? awardTier
          : review.fulfilledContract
          ? 'gold'
          : 'silver';
      playAwardChime(soundTier);
    }
    const timer = window.setTimeout(() => setBarsAnimated(true), 60);
    return () => window.clearTimeout(timer);
  }, [phase, awardTier, review.fulfilledContract]);

  const handleSkipTapeOut = () => {
    playTick();
    setRevealProgress(100);
    setPhase('review');
  };

  const scoreColor =
    review.overallScore >= 8
      ? 'text-emerald-400'
      : review.overallScore >= 6
      ? 'text-cyan-400'
      : review.overallScore >= 4.5
      ? 'text-amber-400'
      : 'text-red-400';

  if (phase === 'tapeout') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        role="dialog"
        aria-modal="true"
        aria-label={t.review.tapeOutTitle}
        data-testid="tapeout-sequence-modal"
      >
        <div
          onClick={handleSkipTapeOut}
          className="console-card w-full max-w-sm rounded-2xl p-5 shadow-2xl space-y-4 cursor-pointer select-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-widest text-cyan-300">
              {t.review.tapeOutTitle}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSkipTapeOut();
              }}
              data-testid="skip-tapeout-btn"
              className="rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[10px] font-mono-num font-bold text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
            >
              {t.review.skipBtn}
            </button>
          </div>

          {/* Laser Lithography Chamber: Morphs Blueprint Grid into Finished ChipVisual */}
          <div className="recessed-well relative mx-auto flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-cyan-500/35">
            {/* Subtle blueprint grid layer (fades out as laser passes) */}
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                clipPath: `inset(${revealProgress}% 0 0 0)`,
              }}
            >
              <svg viewBox="0 0 110 110" className="h-28 w-28 opacity-90" aria-hidden="true">
                <rect
                  x="10"
                  y="10"
                  width="90"
                  height="90"
                  rx="6"
                  fill="#061423"
                  stroke="#22D3EE"
                  strokeWidth="1.4"
                  strokeDasharray="4 2"
                />
                <rect x="22" y="22" width="28" height="28" fill="rgba(34,211,238,0.16)" stroke="#38BDF8" strokeWidth="1" />
                <rect x="60" y="22" width="28" height="28" fill="rgba(34,211,238,0.16)" stroke="#38BDF8" strokeWidth="1" />
                <rect x="22" y="60" width="28" height="28" fill="rgba(34,211,238,0.16)" stroke="#38BDF8" strokeWidth="1" />
                <rect x="60" y="60" width="28" height="28" fill="rgba(34,211,238,0.16)" stroke="#38BDF8" strokeWidth="1" />
                <rect x="44" y="44" width="22" height="22" fill="rgba(16,185,129,0.22)" stroke="#34D399" strokeWidth="1" />
              </svg>
            </div>

            {/* Revealed Shiny Finished Processor Package */}
            <div
              className="relative flex items-center justify-center"
              style={{
                clipPath: `inset(0 0 ${Math.max(0, 100 - revealProgress)}% 0)`,
              }}
            >
              <ChipVisual
                name={review.cpuName}
                nodeNm={cpu?.nodeNm ?? 3000}
                cores={cpu?.cores ?? 1}
                hardwareClass={cpu?.hardwareClass ?? review.hardwareClass ?? 'cpu'}
                topology={cpu?.topology ?? 'monolithic'}
                substrateColorway={cpu?.substrateColorway}
                vramGb={cpu?.vramGb}
                hbmStacks={cpu?.hbmStacks}
                isBinned={cpu?.isBinned ?? false}
                isRevision={cpu?.isRevision ?? false}
                revisionBadge={cpu?.revisionBadge}
                ownerId="player"
                shimmer
                size="lg"
                className="scale-110"
              />
            </div>

            {/* Sweeping Lithography Laser Beam */}
            <div
              className="pointer-events-none absolute inset-x-3 h-[2px] bg-cyan-300 shadow-[0_0_14px_3px_rgba(34,211,238,0.9)]"
              style={{ top: `${Math.min(96, Math.max(4, revealProgress))}%` }}
            />
          </div>

          <div className="space-y-1.5 text-center">
            <div className="font-mono-num text-sm font-extrabold text-white">
              {review.cpuName}
            </div>
            <div className="text-[11px] font-mono-num text-cyan-300/90">
              {t.review.tapeOutSubtitle} · {Math.round(revealProgress)}%
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                style={{ width: `${revealProgress}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="press-review-title"
      data-testid="press-review-modal"
    >
      <div className="console-card w-full max-w-sm rounded-2xl p-4 shadow-2xl space-y-3.5 my-auto">
        {/* Top Label Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
            <Award className="h-4 w-4 shrink-0" />
            <span>{t.review.title}</span>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {t.review.overall}
          </span>
        </div>

        {/* Physical Processor Showcase + Chip Name & Score */}
        <div className="flex items-center gap-3">
          <div className="recessed-well rounded-xl p-1 shrink-0">
            <ChipVisual
              name={review.cpuName}
              nodeNm={cpu?.nodeNm ?? 3000}
              cores={cpu?.cores ?? 1}
              hardwareClass={cpu?.hardwareClass ?? review.hardwareClass ?? 'cpu'}
              topology={cpu?.topology ?? 'monolithic'}
              substrateColorway={cpu?.substrateColorway}
              vramGb={cpu?.vramGb}
              hbmStacks={cpu?.hbmStacks}
              isBinned={cpu?.isBinned ?? false}
              isRevision={cpu?.isRevision ?? false}
              revisionBadge={cpu?.revisionBadge}
              ownerId="player"
              reviewScore={review.overallScore}
              size="md"
              onInspect3D={cpu && onInspect3D ? () => onInspect3D(cpu) : undefined}
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id="press-review-title"
              className="font-mono-num text-lg font-extrabold text-white truncate"
            >
              {review.cpuName}
            </h2>
            {cpu && (
              <div className="mt-0.5 font-mono-num text-[11px] text-slate-300 leading-snug">
                {formatNodeSize(cpu.nodeNm)} · {cpu.cores}C · {formatClock(cpu.clockMhz, lang)}
                <div className="text-slate-400">
                  {formatMoney(cpu.retailPrice)} · {cpu.tdpWatts}W
                </div>
              </div>
            )}
          </div>

          <div className="recessed-well rounded-lg px-2.5 py-2 text-center shrink-0">
            <div className={`font-mono-num text-2xl font-extrabold leading-none ${scoreColor}`}>
              {review.overallScore.toFixed(1)}
            </div>
            <div className="mt-0.5 font-mono-num text-[10px] text-slate-500 font-semibold">
              / 10
            </div>
          </div>
        </div>

        {/* Official Metallic Award Seal (Platinum >= 9.0, Gold >= 8.0, Silver >= 7.0) */}
        <AwardSealBadge tier={awardTier} lang={lang} />

        {/* OEM Contract Fulfillment Celebration Banner */}
        {review.fulfilledContract && (
          <div
            data-testid="review-contract-celebration"
            className="rounded-xl border border-emerald-400/60 bg-gradient-to-r from-emerald-950/90 via-teal-950/75 to-emerald-950/90 p-3 space-y-1 shadow-[0_0_16px_rgba(16,185,129,0.22)]"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Handshake className="h-3.5 w-3.5 shrink-0" />
              <span>{t.contracts.fulfilledBanner}</span>
            </div>
            <div className="text-xs font-bold text-white">
              {review.fulfilledContract.clientName} ·{' '}
              {lang === 'ru'
                ? review.fulfilledContract.titleRu
                : review.fulfilledContract.titleEn}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono-num text-[11px]">
              <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 font-bold text-emerald-200">
                +{formatMoney(review.fulfilledContract.milestoneBonus, true)}
              </span>
              <span className="rounded bg-cyan-500/15 border border-cyan-400/35 px-1.5 py-0.5 font-semibold text-cyan-200">
                +{formatMoney(review.fulfilledContract.weeklyRoyalty, true)}/{t.overview.weeksLeft} ×{' '}
                {review.fulfilledContract.royaltyWeeks}
                {t.overview.weeksLeft}
              </span>
            </div>
          </div>
        )}

        <p className="text-xs text-slate-300 leading-relaxed">
          {lang === 'ru' ? review.summaryRu : review.summaryEn}
        </p>

        {/* 3 Animated Critic Scores */}
        <div className="recessed-well rounded-xl p-3 space-y-2.5">
          {review.critics.map((critic, idx) => (
            <div key={critic.outlet} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-100">{critic.outlet}</span>
                  <span className="text-slate-500 ml-1.5 text-[11px]">
                    · {lang === 'ru' ? critic.focusRu : critic.focusEn}
                  </span>
                </div>
                <span className="font-mono-num font-bold text-white">
                  {critic.score.toFixed(1)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                    critic.score >= 8
                      ? 'bg-emerald-400'
                      : critic.score >= 6
                      ? 'bg-cyan-400'
                      : critic.score >= 4.5
                      ? 'bg-amber-400'
                      : 'bg-red-400'
                  }`}
                  style={{
                    width: barsAnimated ? `${Math.round(critic.score * 10)}%` : '0%',
                    transitionDelay: `${idx * 90}ms`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Diagnostic Feedback Factors */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-400">
            {t.review.verdict}
          </div>
          <ul className="space-y-1.5">
            {review.tags.map((tagKey) => {
              const tag = REVIEW_TAG_LABELS[tagKey];
              if (!tag) return null;
              return (
                <li
                  key={tagKey}
                  className={`flex items-center gap-2 text-xs font-medium ${
                    tag.tone === 'positive'
                      ? 'text-emerald-300'
                      : tag.tone === 'warning'
                      ? 'text-amber-300'
                      : 'text-slate-300'
                  }`}
                >
                  {tag.tone === 'positive' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : tag.tone === 'warning' ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <MinusCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                  <span>{lang === 'ru' ? tag.ru : tag.en}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => {
            playTick();
            onClose();
          }}
          className="w-full h-12 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm hover:bg-cyan-400 active:scale-95 transition-all shadow-[0_4px_14px_rgba(34,211,238,0.28)]"
        >
          {t.review.continueBtn}
        </button>
      </div>
    </div>
  );
}
