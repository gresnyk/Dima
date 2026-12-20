import {
  BarChart3,
  Building2,
  Cpu,
  FlaskConical,
  LayoutDashboard,
} from 'lucide-react';
import type { Language, TabId } from '../game/types';
import { UI_STRINGS } from '../game/i18n';

interface BottomNavProps {
  activeTab: TabId;
  lang: Language;
  hasActiveDev: boolean;
  hasActiveRd: boolean;
  hasCorpBadge?: boolean;
  onSelectTab: (tab: TabId) => void;
}

export function BottomNav({
  activeTab,
  lang,
  hasActiveDev,
  hasActiveRd,
  hasCorpBadge = false,
  onSelectTab,
}: BottomNavProps) {
  const t = UI_STRINGS[lang];

  const items: {
    id: TabId;
    label: string;
    Icon: typeof LayoutDashboard;
    activeWork?: boolean;
    notifyDot?: boolean;
  }[] = [
    { id: 'overview', label: t.tabs.overview, Icon: LayoutDashboard },
    { id: 'designer', label: t.tabs.designer, Icon: Cpu, activeWork: hasActiveDev },
    { id: 'rd', label: t.tabs.rd, Icon: FlaskConical, activeWork: hasActiveRd },
    { id: 'market', label: t.tabs.market, Icon: BarChart3 },
    {
      id: 'finances',
      label: t.tabs.finances,
      Icon: Building2,
      notifyDot: hasCorpBadge,
    },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 z-30 border-t border-slate-700/80 bg-[#080D16] px-1 shadow-[0_-4px_16px_rgba(0,0,0,0.55)]"
    >
      <div className="grid grid-cols-5 h-[54px]">
        {items.map(({ id, label, Icon, activeWork, notifyDot }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              data-testid={`nav-tab-${id}`}
              className={`relative flex flex-col items-center justify-center min-h-[48px] active:scale-95 transition-all ${
                isActive
                  ? 'text-cyan-400'
                  : activeWork
                  ? 'text-amber-300 hover:text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 left-3 right-3 h-0.5 bg-cyan-400 rounded-b shadow-[0_0_8px_#22D3EE]"
                  aria-hidden="true"
                />
              )}
              <span className="relative">
                <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.3 : 1.8} />
                {notifyDot && !isActive && (
                  <span
                    data-testid="nav-corp-badge"
                    className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_6px_#F59E0B] ring-1 ring-[#080D16]"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="mt-1 text-[10px] font-semibold tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
