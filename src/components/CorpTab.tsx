import { useEffect, useState } from 'react';
import { Factory, Handshake, TrendingUp, Wallet } from 'lucide-react';
import type {
  CompetitorId,
  GameState,
  HardwareClass,
  TabId,
} from '../game/types';
import { IPO_MIN_VALUATION } from '../game/balance';
import { UI_STRINGS } from '../game/i18n';
import { playTick } from '../game/soundEngine';
import { FinancesTab } from './FinancesTab';
import { FoundrySubTab } from './FoundrySubTab';
import { ContractsSubTab } from './ContractsSubTab';
import { ExchangeSubTab } from './ExchangeSubTab';

export type CorpSubTab = 'finances' | 'foundry' | 'contracts' | 'exchange';

interface CorpTabProps {
  state: GameState;
  onSetMarketingBudget: (amount: number) => void;
  onTakeLoan: (offerId: string) => void;
  onRepayLoan: (loanId: string) => void;
  onUpgradeFoundry: () => void;
  onToggleLeaseSpare: () => void;
  onAcceptContract: (contractId: string) => void;
  onAbandonContract: () => void;
  onMarkContractsRead: () => void;
  onNavigateTab: (tab: TabId) => void;
  onSelectClassForContract: (hwClass: HardwareClass) => void;
  onLaunchIpo: () => void;
  onBuyStake: (competitorId: CompetitorId, fullBuyout: boolean) => void;
  onDismissAcquisitionBanner: () => void;
}

export function CorpTab({
  state,
  onSetMarketingBudget,
  onTakeLoan,
  onRepayLoan,
  onUpgradeFoundry,
  onToggleLeaseSpare,
  onAcceptContract,
  onAbandonContract,
  onMarkContractsRead,
  onNavigateTab,
  onSelectClassForContract,
  onLaunchIpo,
  onBuyStake,
  onDismissAcquisitionBanner,
}: CorpTabProps) {
  const [subTab, setSubTab] = useState<CorpSubTab>('finances');
  const lang = state.language;
  const t = UI_STRINGS[lang];

  useEffect(() => {
    if (subTab === 'contracts' && state.unreadContractOffers) {
      onMarkContractsRead();
    }
  }, [subTab, state.unreadContractOffers, onMarkContractsRead]);

  const ipoReadyBadge =
    !state.stockMarket?.ipoCompleted &&
    (state.stockMarket?.playerValuation ?? 0) >= IPO_MIN_VALUATION;

  const tabs: {
    id: CorpSubTab;
    label: string;
    Icon: typeof Wallet;
    badge?: boolean;
    badgeTone?: 'emerald' | 'amber';
  }[] = [
    { id: 'finances', label: t.corp.subTabs.finances, Icon: Wallet },
    { id: 'foundry', label: t.corp.subTabs.foundry, Icon: Factory },
    {
      id: 'contracts',
      label: t.corp.subTabs.contracts,
      Icon: Handshake,
      badge: state.unreadContractOffers || state.activeContract !== null,
      badgeTone: state.activeContract ? 'emerald' : 'amber',
    },
    {
      id: 'exchange',
      label: t.corp.subTabs.exchange,
      Icon: TrendingUp,
      badge: ipoReadyBadge || Boolean(state.latestAcquisitionBanner),
      badgeTone: 'emerald',
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* Compact Single-Row 4-Pill Sub-Tab Header (fits 360px/390px cleanly) */}
      <div
        className="grid grid-cols-4 gap-1 rounded-xl bg-[#0D131F] p-1 border border-slate-800 border-t-slate-700/60"
        role="tablist"
        aria-label={t.tabs.finances}
        data-testid="corp-subtabs"
      >
        {tabs.map(({ id, label, Icon, badge, badgeTone }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`corp-subtab-${id}`}
              onClick={() => {
                playTick();
                setSubTab(id);
              }}
              className={`relative min-h-[38px] rounded-lg px-1 text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all min-w-0 ${
                active
                  ? 'border border-cyan-400/55 bg-cyan-500/20 text-cyan-200 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{label}</span>
              {badge && !active && (
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    badgeTone === 'emerald'
                      ? 'bg-emerald-400 shadow-[0_0_6px_#34D399]'
                      : 'bg-amber-400 shadow-[0_0_6px_#F59E0B]'
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {subTab === 'finances' && (
        <FinancesTab
          state={state}
          embedded
          onSetMarketingBudget={onSetMarketingBudget}
          onTakeLoan={onTakeLoan}
          onRepayLoan={onRepayLoan}
        />
      )}

      {subTab === 'foundry' && (
        <FoundrySubTab
          state={state}
          onUpgradeFoundry={onUpgradeFoundry}
          onToggleLeaseSpare={onToggleLeaseSpare}
        />
      )}

      {subTab === 'contracts' && (
        <ContractsSubTab
          state={state}
          onAcceptContract={onAcceptContract}
          onAbandonContract={onAbandonContract}
          onNavigateTab={onNavigateTab}
          onSelectClassForContract={onSelectClassForContract}
        />
      )}

      {subTab === 'exchange' && (
        <ExchangeSubTab
          state={state}
          onLaunchIpo={onLaunchIpo}
          onBuyStake={onBuyStake}
          onDismissAcquisitionBanner={onDismissAcquisitionBanner}
        />
      )}
    </div>
  );
}
