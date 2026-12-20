import { useId } from 'react';
import { Landmark } from 'lucide-react';
import type { GameState } from '../game/types';
import { LOAN_OFFERS } from '../game/techData';
import { formatMoney, UI_STRINGS } from '../game/i18n';
import { playSliderTick } from '../game/soundEngine';
import { AnimatedNumber } from './AnimatedNumber';

interface FinancesTabProps {
  state: GameState;
  embedded?: boolean;
  onSetMarketingBudget: (amount: number) => void;
  onTakeLoan: (offerId: string) => void;
  onRepayLoan: (loanId: string) => void;
}

export function FinancesTab({
  state,
  embedded = false,
  onSetMarketingBudget,
  onTakeLoan,
  onRepayLoan,
}: FinancesTabProps) {
  const uid = useId().replace(/:/g, '');
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const fin = state.lastWeekFinance;

  const totalDebt = state.loans.reduce((sum, l) => sum + l.remaining, 0);

  // Glowing area-filled cash sparkline SVG
  const history = state.history;
  const chartW = 320;
  const chartH = 88;
  const padX = 6;
  const padY = 10;
  const minCash = Math.min(...history.map((h) => h.cash), 0);
  const maxCash = Math.max(...history.map((h) => h.cash), 300_000);
  const span = Math.max(1, maxCash - minCash);

  const coords =
    history.length < 2
      ? [
          { x: padX, y: chartH / 2 },
          { x: chartW - padX, y: chartH / 2 },
        ]
      : history.map((pt, i) => ({
          x: padX + (i / (history.length - 1)) * (chartW - padX * 2),
          y:
            chartH -
            padY -
            ((pt.cash - minCash) / span) * (chartH - padY * 2),
        }));

  const cashPath = coords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const lastPt = coords[coords.length - 1];
  const firstPt = coords[0];
  const cashAreaPath = `${cashPath} L ${lastPt.x.toFixed(1)} ${(chartH - padY + 4).toFixed(1)} L ${firstPt.x.toFixed(1)} ${(chartH - padY + 4).toFixed(1)} Z`;

  const maxWeeklyMarketing = Math.max(
    20_000,
    Math.min(
      500_000,
      Math.round((Math.max(state.cash, 100_000) * 0.08) / 500) * 500
    )
  );
  const mktStep = maxWeeklyMarketing >= 100_000 ? 2_500 : 500;

  return (
    <div className="space-y-4 pb-6">
      {!embedded && (
        <h2 className="text-base font-bold text-white">{t.finances.title}</h2>
      )}

      {/* All-Time Profit & Debt Summary */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="console-card rounded-xl p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {t.finances.allTimeProfit}
          </div>
          <div className="recessed-well mt-1.5 rounded-lg px-2.5 py-1.5">
            <div
              className={`font-mono-num text-sm font-bold ${
                state.totalProfitAllTime >= 0
                  ? 'text-emerald-400'
                  : 'text-red-400'
              }`}
            >
              <AnimatedNumber
                value={state.totalProfitAllTime}
                formatter={(v) => formatMoney(Math.round(v), true)}
              />
            </div>
          </div>
        </div>
        <div className="console-card rounded-xl p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {t.finances.debtTotal}
          </div>
          <div className="recessed-well mt-1.5 rounded-lg px-2.5 py-1.5">
            <div
              className={`font-mono-num text-sm font-bold ${
                totalDebt > 0 ? 'text-amber-400' : 'text-slate-200'
              }`}
            >
              <AnimatedNumber
                value={totalDebt}
                formatter={(v) => formatMoney(Math.round(v), true)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Weekly P&L Breakdown */}
      <section className="console-card rounded-xl p-3.5 space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
          {t.finances.weeklySummary}
        </h3>
        <FinanceRow
          label={t.finances.revenue}
          amount={fin.revenue}
          positive
        />
        {(fin.fabLeaseIncome ?? 0) > 0 && (
          <FinanceRow
            label={t.finances.fabLeaseIncome}
            amount={fin.fabLeaseIncome ?? 0}
            positive
          />
        )}
        {(fin.royaltyIncome ?? 0) > 0 && (
          <FinanceRow
            label={t.finances.royaltyIncome}
            amount={fin.royaltyIncome ?? 0}
            positive
          />
        )}
        <FinanceRow label={t.finances.cogs} amount={-fin.cogs} />
        <FinanceRow label={t.finances.overhead} amount={-fin.overhead} />
        {(fin.fabUpkeep ?? 0) > 0 && (
          <FinanceRow
            label={t.finances.fabUpkeep}
            amount={-(fin.fabUpkeep ?? 0)}
          />
        )}
        <FinanceRow label={t.finances.marketing} amount={-fin.marketing} />
        <FinanceRow label={t.finances.interest} amount={-fin.interest} />
        {(fin.dividends ?? 0) > 0 && (
          <FinanceRow
            label={t.finances.dividends}
            amount={-(fin.dividends ?? 0)}
          />
        )}

        <div className="border-t border-slate-800 pt-2 mt-2 flex items-center justify-between text-sm font-bold">
          <span className="text-slate-200">{t.finances.netProfit}</span>
          <span
            className={`font-mono-num ${
              fin.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {fin.netProfit >= 0 ? '+' : ''}
            {formatMoney(fin.netProfit)}
          </span>
        </div>
      </section>

      {/* Cash Trajectory Area Chart */}
      <section className="console-card rounded-xl p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            {t.finances.cashHistory}
          </h3>
          <span className="font-mono-num text-emerald-400 font-semibold">
            <AnimatedNumber
              value={state.cash}
              formatter={(v) => formatMoney(Math.round(v), true)}
            />
          </span>
        </div>
        <div className="recessed-well rounded-lg p-2">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-22 block"
            role="img"
            aria-label="Capital history chart"
          >
            <defs>
              <linearGradient id={`${uid}-cash-area`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.01" />
              </linearGradient>
              <filter id={`${uid}-cash-glow`} x="-10%" y="-20%" width="120%" height="140%">
                <feGaussianBlur stdDeviation="2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <line
              x1={padX}
              y1={chartH * 0.5}
              x2={chartW - padX}
              y2={chartH * 0.5}
              stroke="rgba(148,163,184,0.1)"
              strokeDasharray="3 3"
              strokeWidth="0.8"
            />
            <path d={cashAreaPath} fill={`url(#${uid}-cash-area)`} />
            <path
              d={cashPath}
              fill="none"
              stroke="#22D3EE"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#${uid}-cash-glow)`}
            />
            <circle cx={lastPt.x} cy={lastPt.y} r="3" fill="#67E8F9" />
          </svg>
        </div>
      </section>

      {/* Weekly Brand Marketing Budget */}
      <section className="console-card rounded-xl p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label
            htmlFor="brand-marketing-slider"
            className="font-semibold text-slate-200"
          >
            {t.finances.brandBudgetTitle}
          </label>
          <span className="font-mono-num font-bold text-cyan-300">
            {formatMoney(state.weeklyMarketingBudget)} / {t.overview.weeksLeft}
          </span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          {t.finances.brandBudgetDesc}
        </p>
        <input
          id="brand-marketing-slider"
          type="range"
          min={0}
          max={maxWeeklyMarketing}
          step={mktStep}
          value={Math.min(maxWeeklyMarketing, state.weeklyMarketingBudget)}
          onChange={(e) => {
            playSliderTick();
            onSetMarketingBudget(Number(e.target.value));
          }}
          className="silicon-slider"
        />
      </section>

      {/* Bank Loans */}
      <section className="console-card rounded-xl p-3.5 space-y-3">
        <div className="flex items-center gap-2">
          <Landmark className="h-4 w-4 text-cyan-400" />
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
            {t.finances.loansTitle}
          </h3>
        </div>

        {/* Active Loans */}
        {state.loans.length === 0 ? (
          <p className="text-xs text-slate-500">{t.finances.noLoans}</p>
        ) : (
          <div className="space-y-2">
            <div className="text-[11px] text-slate-400 font-medium">
              {t.finances.activeLoans}
            </div>
            {state.loans.map((loan) => {
              const canRepay = state.cash >= loan.remaining;
              return (
                <div
                  key={loan.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-200 truncate">
                      {lang === 'ru' ? loan.labelRu : loan.labelEn}
                    </div>
                    <div className="font-mono-num text-[11px] text-amber-300/80">
                      {formatMoney(loan.remaining)} ·{' '}
                      {(loan.weeklyRate * 100).toFixed(2)}% {t.finances.rateWeekly}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canRepay}
                    onClick={() => onRepayLoan(loan.id)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                      canRepay
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 active:scale-95'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {t.finances.repay}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Loan Offers */}
        <div className="space-y-2 pt-1 border-t border-slate-800/80">
          {LOAN_OFFERS.map((offer) => {
            const disabled = state.loans.length >= 4;
            return (
              <div
                key={offer.id}
                className="recessed-well flex items-center justify-between gap-2 rounded-lg px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {lang === 'ru' ? offer.labelRu : offer.labelEn}
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    +{formatMoney(offer.amount, true)} ·{' '}
                    {(offer.weeklyRate * 100).toFixed(2)}% {t.finances.rateWeekly}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onTakeLoan(offer.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                    disabled
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'border border-cyan-500/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 active:scale-95'
                  }`}
                >
                  {t.finances.takeLoan}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function FinanceRow({
  label,
  amount,
  positive = false,
}: {
  label: string;
  amount: number;
  positive?: boolean;
}) {
  const color =
    amount === 0
      ? 'text-slate-500'
      : positive || amount > 0
      ? 'text-emerald-400'
      : 'text-slate-300';

  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-400">{label}</span>
      <span className={`font-mono-num font-medium ${color}`}>
        {amount > 0 ? '+' : ''}
        {formatMoney(amount)}
      </span>
    </div>
  );
}
