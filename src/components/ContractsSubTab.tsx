import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Handshake,
  Lock,
  XCircle,
} from 'lucide-react';
import type { GameState, HardwareClass, OemContract, TabId } from '../game/types';
import { CLASS_LABELS, formatMoney, UI_STRINGS } from '../game/i18n';

interface ContractsSubTabProps {
  state: GameState;
  onAcceptContract: (contractId: string) => void;
  onAbandonContract: () => void;
  onNavigateTab: (tab: TabId) => void;
  onSelectClassForContract: (hwClass: HardwareClass) => void;
}

export function ContractsSubTab({
  state,
  onAcceptContract,
  onAbandonContract,
  onNavigateTab,
  onSelectClassForContract,
}: ContractsSubTabProps) {
  const lang = state.language;
  const t = UI_STRINGS[lang];
  const unlocked = new Set(state.unlockedTechIds);
  const active = state.activeContract;
  const offers = state.availableContracts;
  const completed = state.completedContracts;

  const renderClientBadge = (c: OemContract) => (
    <div
      className="flex h-10 w-10 items-center justify-center rounded-xl border font-mono-num text-xs font-extrabold shrink-0 shadow-md"
      style={{
        backgroundColor: `${c.clientColor}1F`,
        borderColor: `${c.clientColor}80`,
        color: c.clientColor,
      }}
    >
      {c.clientBadge}
    </div>
  );

  return (
    <div className="space-y-4 pb-6" data-testid="contracts-subtab">
      {/* Active Accepted Contract */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            {t.contracts.activeSection}
          </h3>
          {active && (
            <span className="font-mono-num text-[11px] font-bold text-amber-300 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {active.weeksRemaining} {t.contracts.weeks}
            </span>
          )}
        </div>

        {active ? (
          <div
            data-testid="active-oem-contract-card"
            className="console-card rounded-xl p-3.5 space-y-3 border-cyan-400/55 shadow-[0_0_18px_rgba(34,211,238,0.14)]"
          >
            <div className="flex items-start gap-3">
              {renderClientBadge(active)}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-mono-num font-bold text-slate-300">
                    {active.clientName}
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-mono-num font-bold"
                    style={{
                      backgroundColor: `${CLASS_LABELS[active.requiredClass].color}22`,
                      color: CLASS_LABELS[active.requiredClass].color,
                    }}
                  >
                    {lang === 'ru'
                      ? CLASS_LABELS[active.requiredClass].shortRu
                      : CLASS_LABELS[active.requiredClass].shortEn}
                  </span>
                </div>
                <h4 className="text-sm font-extrabold text-white mt-0.5 leading-snug">
                  {lang === 'ru' ? active.titleRu : active.titleEn}
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  {lang === 'ru' ? active.descRu : active.descEn}
                </p>
              </div>
            </div>

            {/* Spec Requirements */}
            <div className="grid grid-cols-3 gap-1.5 font-mono-num text-[11px]">
              <div className="recessed-well rounded-lg px-2 py-1.5 text-center">
                <div className="text-[9px] text-slate-400">{t.contracts.reqPerf}</div>
                <div className="font-bold text-cyan-300">{active.minPerfScore}</div>
              </div>
              <div className="recessed-well rounded-lg px-2 py-1.5 text-center">
                <div className="text-[9px] text-slate-400">{t.contracts.reqTdp}</div>
                <div className="font-bold text-amber-300">{active.maxTdpWatts}W</div>
              </div>
              <div className="recessed-well rounded-lg px-2 py-1.5 text-center">
                <div className="text-[9px] text-slate-400">{t.contracts.reqCost}</div>
                <div className="font-bold text-emerald-300">
                  {formatMoney(active.maxUnitCost)}
                </div>
              </div>
            </div>

            {/* Payout Summary */}
            <div className="recessed-well rounded-lg px-3 py-2 flex items-center justify-between text-xs font-mono-num">
              <div>
                <div className="text-[9px] text-slate-400">{t.contracts.milestone}</div>
                <div className="font-bold text-emerald-400">
                  +{formatMoney(active.milestoneBonus, true)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[9px] text-slate-400">{t.contracts.royalty}</div>
                <div className="font-bold text-cyan-300">
                  +{formatMoney(active.weeklyRoyalty, true)}/{t.overview.weeksLeft} ×{' '}
                  {active.royaltyWeeksTotal}
                  {t.overview.weeksLeft}
                </div>
              </div>
            </div>

            {/* Actions: Jump straight to Designer or Abandon */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (unlocked.has(`class_${active.requiredClass}`)) {
                    onSelectClassForContract(active.requiredClass);
                  }
                  onNavigateTab('designer');
                }}
                className="flex-1 min-h-[40px] rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 hover:bg-cyan-400 active:scale-95 transition-all"
              >
                <span>{t.contracts.goDesignBtn}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onAbandonContract}
                data-testid="abandon-contract-btn"
                className="min-h-[40px] px-3 rounded-lg border border-red-500/40 bg-red-950/30 text-xs font-bold text-red-300 hover:bg-red-950/50 active:scale-95 transition-all flex items-center gap-1"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>{t.contracts.abandonBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="console-card rounded-xl p-3 text-xs text-slate-400 leading-relaxed flex items-center gap-2.5">
            <Handshake className="h-4 w-4 text-slate-500 shrink-0" />
            <span>{t.contracts.noActive}</span>
          </div>
        )}
      </section>

      {/* Available Era OEM Offers */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            {t.contracts.offersSection}
          </h3>
          <span className="font-mono-num text-[10px] text-slate-500">
            {offers.length}
          </span>
        </div>

        {offers.length === 0 ? (
          <div className="console-card rounded-xl p-3 text-xs text-slate-400">
            {t.contracts.noOffers}
          </div>
        ) : (
          <div className="space-y-2.5">
            {offers.map((offer) => {
              const clsUnlocked = unlocked.has(`class_${offer.requiredClass}`);
              const clsMeta = CLASS_LABELS[offer.requiredClass];
              const canAccept = !active && clsUnlocked;

              return (
                <div
                  key={offer.id}
                  data-testid={`oem-offer-${offer.templateId}`}
                  className="console-card rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    {renderClientBadge(offer)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[11px] font-mono-num font-bold text-slate-200 truncate">
                            {offer.clientName}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-mono-num font-bold shrink-0"
                            style={{
                              backgroundColor: `${clsMeta.color}22`,
                              color: clsMeta.color,
                            }}
                          >
                            {lang === 'ru' ? clsMeta.shortRu : clsMeta.shortEn}
                          </span>
                        </div>
                        <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                          {offer.deadlineWeeks} {t.overview.weeksLeft}
                        </span>
                      </div>
                      <h4 className="text-xs font-extrabold text-white mt-0.5">
                        {lang === 'ru' ? offer.titleRu : offer.titleEn}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {lang === 'ru' ? offer.descRu : offer.descEn}
                      </p>
                    </div>
                  </div>

                  {/* Requirement Chips */}
                  <div className="grid grid-cols-3 gap-1.5 font-mono-num text-[10.5px]">
                    <div className="recessed-well rounded-md px-2 py-1 text-center">
                      <span className="text-slate-500 block text-[9px]">{t.contracts.reqPerf}</span>
                      <span className="text-cyan-300 font-bold">{offer.minPerfScore}</span>
                    </div>
                    <div className="recessed-well rounded-md px-2 py-1 text-center">
                      <span className="text-slate-500 block text-[9px]">{t.contracts.reqTdp}</span>
                      <span className="text-amber-300 font-bold">{offer.maxTdpWatts}W</span>
                    </div>
                    <div className="recessed-well rounded-md px-2 py-1 text-center">
                      <span className="text-slate-500 block text-[9px]">{t.contracts.reqCost}</span>
                      <span className="text-emerald-300 font-bold">
                        {formatMoney(offer.maxUnitCost)}
                      </span>
                    </div>
                  </div>

                  {/* Payout & Accept Action */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                    <div className="font-mono-num text-[11px] leading-tight">
                      <div className="font-bold text-emerald-400">
                        +{formatMoney(offer.milestoneBonus, true)}
                      </div>
                      <div className="text-[10px] text-cyan-300/90">
                        +{formatMoney(offer.weeklyRoyalty, true)}/{t.overview.weeksLeft} ×{' '}
                        {offer.royaltyWeeksTotal}
                        {t.overview.weeksLeft}
                      </div>
                    </div>

                    {!clsUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('rd')}
                        className="min-h-[38px] px-3 rounded-lg border border-amber-500/45 bg-amber-950/35 text-[11px] font-bold text-amber-200 flex items-center gap-1 active:scale-95"
                      >
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>{t.contracts.lockedClassHint}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAccept}
                        onClick={() => onAcceptContract(offer.id)}
                        data-testid={`accept-contract-${offer.templateId}`}
                        className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                          canAccept
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 active:scale-95 shadow-[0_3px_10px_rgba(16,185,129,0.28)]'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {t.contracts.acceptBtn}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Completed Contracts & Active Royalty Streams */}
      {completed.length > 0 && (
        <section className="console-card rounded-xl p-3.5 space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{t.contracts.royaltiesSection}</span>
          </h3>
          <div className="space-y-1.5">
            {completed.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="recessed-well rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-100 truncate">
                    {c.clientName} · {c.fulfilledCpuName ?? (lang === 'ru' ? c.titleRu : c.titleEn)}
                  </div>
                  <div className="font-mono-num text-[10px] text-slate-400">
                    {c.royaltyWeeksRemaining > 0
                      ? `${t.contracts.royalty}: ${c.royaltyWeeksRemaining} ${t.contracts.weeks}`
                      : '✓'}
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-emerald-400 shrink-0">
                  {c.royaltyWeeksRemaining > 0
                    ? `+${formatMoney(c.weeklyRoyalty, true)}/${t.overview.weeksLeft}`
                    : `+${formatMoney(c.milestoneBonus, true)}`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
