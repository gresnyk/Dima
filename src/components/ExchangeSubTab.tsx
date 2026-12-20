import { useMemo } from 'react';
import {
  Building2,
  CheckCircle2,
  Crown,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { CompetitorId, GameState } from '../game/types';
import {
  computeCompetitorValuation,
  computePlayerValuation,
  getCompetitorLegacyPrefix,
  getFullBuyoutCost,
  getStake25Cost,
  IPO_MIN_VALUATION,
} from '../game/balance';
import { getYearFromWeek } from '../game/simulation';
import { formatMoney, UI_STRINGS } from '../game/i18n';
import { playTick } from '../game/soundEngine';

interface ExchangeSubTabProps {
  state: GameState;
  onLaunchIpo: () => void;
  onBuyStake: (competitorId: CompetitorId, fullBuyout: boolean) => void;
  onDismissAcquisitionBanner: () => void;
}

function MiniSparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  const pts =
    values.length >= 2 ? values : [values[0] ?? 1, values[0] ?? 1];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const w = 68;
  const h = 22;
  const pad = 2;

  const d = pts
    .map((v, i) => {
      const x = pad + (i / Math.max(1, pts.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-[68px] h-[22px] shrink-0"
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ExchangeSubTab({
  state,
  onLaunchIpo,
  onBuyStake,
  onDismissAcquisitionBanner,
}: ExchangeSubTabProps) {
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const currentYear = getYearFromWeek(state.totalWeek);

  const playerValuation =
    state.stockMarket?.playerValuation ?? computePlayerValuation(state);
  const playerHistory = state.stockMarket?.valuationHistory ?? [playerValuation];
  const ipoDone = Boolean(state.stockMarket?.ipoCompleted);
  const canIpo = !ipoDone && playerValuation >= IPO_MIN_VALUATION;
  const ipoProgressPct = Math.min(
    100,
    Math.round((playerValuation / IPO_MIN_VALUATION) * 100)
  );
  const ipoCashRaise = Math.round(playerValuation * 0.25);

  const playerTrendUp =
    playerHistory.length < 2 ||
    playerHistory[playerHistory.length - 1] >=
      playerHistory[playerHistory.length - 2];

  const rankedCorps = useMemo(() => {
    const rivalRows = state.competitors.map((comp) => {
      const valuation =
        comp.valuation ??
        computeCompetitorValuation(comp, state.cpus, currentYear);
      const history = comp.valuationHistory ?? [valuation];
      const trendUp =
        history.length < 2 ||
        history[history.length - 1] >= history[history.length - 2];
      const entered = currentYear >= comp.entryYear || comp.marketShare > 0;
      return {
        kind: 'rival' as const,
        id: comp.id,
        name: comp.name,
        color: comp.color,
        valuation,
        history,
        trendUp,
        entered,
        entryYear: comp.entryYear,
        focusClasses: comp.focusClasses,
        ownershipPct: comp.playerOwnershipPct ?? 0,
        acquired: Boolean(comp.acquired),
        prefix: getCompetitorLegacyPrefix(comp.id),
      };
    });

    const playerRow = {
      kind: 'player' as const,
      id: 'player' as const,
      name: state.companyName,
      color: '#10B981',
      valuation: playerValuation,
      history: playerHistory,
      trendUp: playerTrendUp,
      entered: true,
      entryYear: 1978,
      focusClasses: [],
      ownershipPct: 100,
      acquired: false,
      prefix: '',
    };

    return [playerRow, ...rivalRows].sort((a, b) => {
      if (a.acquired !== b.acquired) return a.acquired ? 1 : -1;
      if (a.entered !== b.entered) return a.entered ? -1 : 1;
      return b.valuation - a.valuation;
    });
  }, [
    state.competitors,
    state.cpus,
    state.companyName,
    currentYear,
    playerValuation,
    playerHistory,
    playerTrendUp,
  ]);

  const banner = state.latestAcquisitionBanner;

  return (
    <div className="space-y-4 pb-6" data-testid="exchange-subtab">
      {/* Celebratory M&A Acquisition Banner */}
      {banner && (
        <section
          data-testid="ma-acquisition-banner"
          className="rounded-2xl border border-emerald-400/70 bg-gradient-to-br from-emerald-950/90 via-cyan-950/75 to-slate-950 p-3.5 shadow-[0_0_24px_rgba(16,185,129,0.28)] space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              <Crown className="h-4 w-4 text-amber-300 shrink-0" />
              <span>{t.exchange.bannerTitle}</span>
            </div>
            <span
              className="rounded px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold border"
              style={{
                borderColor: `${banner.competitorColor}99`,
                backgroundColor: `${banner.competitorColor}26`,
                color: banner.competitorColor,
              }}
            >
              {banner.brandPrefix}
            </span>
          </div>

          <div className="text-sm font-extrabold text-white">
            {banner.competitorName} → {t.exchange.acquiredTag}
          </div>

          <div className="text-[11px] font-semibold text-emerald-200">
            {t.exchange.bannerBoost} · {t.exchange.bannerPrefix}:{' '}
            <strong className="font-mono-num text-amber-300">
              {banner.brandPrefix}
            </strong>
          </div>

          <div className="recessed-well rounded-lg p-2 text-[11px] space-y-1">
            <div className="font-semibold text-slate-300">
              {t.exchange.bannerTechs}:
            </div>
            {(lang === 'ru'
              ? banner.unlockedTechNamesRu
              : banner.unlockedTechNamesEn
            ).length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {(lang === 'ru'
                  ? banner.unlockedTechNamesRu
                  : banner.unlockedTechNamesEn
                ).map((techName) => (
                  <span
                    key={techName}
                    className="rounded bg-cyan-500/15 border border-cyan-400/35 px-1.5 py-0.5 font-mono-num text-[10px] text-cyan-200"
                  >
                    {techName}
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-slate-400">{t.exchange.bannerNoNewTech}</div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playTick();
              onDismissAcquisitionBanner();
            }}
            className="w-full h-9 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 active:scale-95 transition-all"
          >
            {t.exchange.dismissBanner}
          </button>
        </section>
      )}

      {/* Player Corporate Valuation & IPO Card */}
      <section
        className="console-card rounded-xl p-3.5 space-y-3"
        data-testid="exchange-ipo-card"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {t.exchange.yourValuation}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className="font-mono-num text-xl font-extrabold text-white"
                data-testid="exchange-player-valuation"
              >
                {formatMoney(playerValuation, true)}
              </span>
              {playerTrendUp ? (
                <TrendingUp className="h-4 w-4 text-emerald-400" />
              ) : (
                <TrendingDown className="h-4 w-4 text-red-400" />
              )}
            </div>
          </div>

          <div className="recessed-well rounded-lg px-2 py-1.5">
            <MiniSparkline values={playerHistory} color="#10B981" />
          </div>
        </div>

        {ipoDone ? (
          <div
            className="rounded-xl border border-emerald-500/45 bg-emerald-950/30 p-2.5 space-y-1"
            data-testid="exchange-ipo-completed"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono-num text-[11px] font-extrabold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t.exchange.ipoPublicBadge}
              </span>
              {(state.stockMarket?.lastDividendPaid ?? 0) > 0 && (
                <span className="font-mono-num text-[10px] text-amber-300">
                  -{formatMoney(state.stockMarket?.lastDividendPaid ?? 0, true)}/
                  {t.overview.weeksLeft}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {t.exchange.ipoPublicDesc}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {!canIpo && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    {t.exchange.ipoLocked} {formatMoney(IPO_MIN_VALUATION, true)}
                  </span>
                  <span className="font-mono-num font-bold text-cyan-300">
                    {ipoProgressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.max(4, ipoProgressPct)}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!canIpo}
              data-testid="exchange-ipo-btn"
              onClick={onLaunchIpo}
              className={`w-full min-h-[42px] rounded-xl px-3 text-xs font-extrabold flex items-center justify-between transition-all ${
                canIpo
                  ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_4px_16px_rgba(16,185,129,0.3)] hover:brightness-105 active:scale-[0.98]'
                  : 'bg-slate-800/90 text-slate-500 cursor-not-allowed'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{t.exchange.ipoBtn}</span>
              </span>
              <span className="font-mono-num">
                +{formatMoney(ipoCashRaise, true)}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Market Cap Leaderboard & Competitor M&A */}
      <section className="space-y-2.5" data-testid="exchange-rivals-list">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
          <Building2 className="h-3.5 w-3.5 text-cyan-400" />
          <span>{t.exchange.rivalsTitle}</span>
        </div>

        <div className="space-y-2.5">
          {rankedCorps.map((corp, idx) => {
            const isPlayer = corp.kind === 'player';
            const stakeCost = isPlayer ? 0 : getStake25Cost(corp.valuation);
            const buyoutCost = isPlayer
              ? 0
              : getFullBuyoutCost(corp.valuation, corp.ownershipPct);
            const canBuyStake =
              !isPlayer &&
              corp.entered &&
              !corp.acquired &&
              state.cash >= stakeCost;
            const canBuyout =
              !isPlayer &&
              corp.entered &&
              !corp.acquired &&
              state.cash >= buyoutCost;

            return (
              <div
                key={corp.id}
                data-testid={`exchange-corp-${corp.id}`}
                className={`console-card rounded-xl p-3 space-y-2.5 ${
                  isPlayer
                    ? '!border-emerald-500/50'
                    : corp.acquired
                    ? '!border-amber-400/45 bg-amber-950/10'
                    : ''
                }`}
              >
                {/* Header Row: Rank, Name, Sparkline, Valuation */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num text-[10px] text-slate-500 w-4 shrink-0">
                      #{idx + 1}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: corp.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-bold truncate ${
                            isPlayer
                              ? 'text-emerald-300'
                              : corp.acquired
                              ? 'text-amber-200'
                              : corp.entered
                              ? 'text-white'
                              : 'text-slate-500'
                          }`}
                        >
                          {corp.name}
                        </span>
                        {isPlayer && (
                          <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] font-mono-num font-bold text-emerald-300 shrink-0">
                            {t.exchange.youTag}
                          </span>
                        )}
                      </div>
                      {!isPlayer && (
                        <div className="flex items-center gap-1 mt-0.5">
                          {corp.focusClasses.map((fc) => (
                            <span
                              key={fc}
                              className="rounded bg-slate-800/90 px-1 py-0.2 text-[9px] font-mono-num text-slate-400"
                            >
                              {fc.toUpperCase()}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {corp.entered && !corp.acquired && (
                      <MiniSparkline values={corp.history} color={corp.color} />
                    )}
                    <div className="text-right">
                      <div className="font-mono-num text-xs font-extrabold text-white flex items-center justify-end gap-1">
                        <span>{formatMoney(corp.valuation, true)}</span>
                        {corp.entered && !corp.acquired && (
                          corp.trendUp ? (
                            <TrendingUp className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <TrendingDown className="h-3 w-3 text-red-400" />
                          )
                        )}
                      </div>
                      {!isPlayer && !corp.entered && (
                        <div className="font-mono-num text-[10px] text-slate-500">
                          {t.exchange.notEnteredYet} {corp.entryYear}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Acquired Subsidiary State */}
                {!isPlayer && corp.acquired && (
                  <div className="flex items-center justify-between rounded-lg border border-amber-400/35 bg-amber-950/30 px-2.5 py-1.5 text-[11px]">
                    <span className="font-semibold text-amber-200 flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      {t.exchange.acquiredTag}
                    </span>
                    <span className="font-mono-num font-bold text-cyan-300">
                      {corp.prefix}
                    </span>
                  </div>
                )}

                {/* Active Rival M&A Equity Controls */}
                {!isPlayer && corp.entered && !corp.acquired && (
                  <div className="space-y-2 pt-1.5 border-t border-slate-800/80">
                    {/* 4-segment ownership bar */}
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                      <span className="text-slate-400">
                        {t.exchange.stakeLabel}:{' '}
                        <strong className="text-cyan-300">
                          {corp.ownershipPct}%
                        </strong>
                      </span>
                      <div className="grid grid-cols-4 gap-1 w-28">
                        {[25, 50, 75, 100].map((mark) => (
                          <span
                            key={mark}
                            className={`h-1.5 rounded-xs ${
                              corp.ownershipPct >= mark
                                ? 'bg-emerald-400'
                                : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!canBuyStake}
                        data-testid={`ma-stake-${corp.id}`}
                        onClick={() => onBuyStake(corp.id, false)}
                        className={`min-h-[38px] rounded-lg px-2 text-[11px] font-bold transition-all flex flex-col items-center justify-center leading-tight ${
                          canBuyStake
                            ? 'border border-cyan-500/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 active:scale-95'
                            : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <span>{t.exchange.buyStakeBtn}</span>
                        <span className="font-mono-num text-[10px] opacity-90">
                          {formatMoney(stakeCost, true)}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!canBuyout}
                        data-testid={`ma-buyout-${corp.id}`}
                        onClick={() => onBuyStake(corp.id, true)}
                        className={`min-h-[38px] rounded-lg px-2 text-[11px] font-bold transition-all flex flex-col items-center justify-center leading-tight ${
                          canBuyout
                            ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95 shadow-[0_2px_10px_rgba(245,158,11,0.28)]'
                            : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <span>{t.exchange.buyoutBtn}</span>
                        <span className="font-mono-num text-[10px] opacity-90">
                          {formatMoney(buyoutCost, true)}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
