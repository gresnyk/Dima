import type { Language, MarketSegment, SegmentShares } from '../game/types';
import { SEGMENT_LABELS, UI_STRINGS } from '../game/i18n';

interface SegmentBarProps {
  shares: SegmentShares;
  lang: Language;
  selectedSegment?: MarketSegment | 'all';
  onSelectSegment?: (seg: MarketSegment | 'all') => void;
}

const ORDER: MarketSegment[] = ['budget', 'mainstream', 'enthusiast'];

export function SegmentBar({
  shares,
  lang,
  selectedSegment,
  onSelectSegment,
}: SegmentBarProps) {
  const t = UI_STRINGS[lang];
  const interactive = typeof onSelectSegment === 'function';

  return (
    <div className="console-card rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          {t.segments.title}
        </span>
        {interactive && selectedSegment && selectedSegment !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectSegment('all')}
            className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 active:scale-95 transition-all"
          >
            {t.segments.allSegments}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {ORDER.map((seg) => {
          const info = SEGMENT_LABELS[seg];
          const pct = shares[seg] ?? 0;
          const isSelected = interactive && selectedSegment === seg;

          const inner = (
            <>
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="font-semibold text-slate-200 truncate">
                  {lang === 'ru' ? info.ru : info.en}
                </span>
              </div>
              <div
                className="font-mono-num text-sm font-bold mt-0.5"
                style={{ color: info.color }}
              >
                {pct.toFixed(1)}%
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(2, pct))}%`,
                    backgroundColor: info.color,
                  }}
                />
              </div>
            </>
          );

          if (interactive) {
            return (
              <button
                key={seg}
                type="button"
                onClick={() =>
                  onSelectSegment(selectedSegment === seg ? 'all' : seg)
                }
                aria-pressed={isSelected}
                className={`text-left rounded-lg border p-2 min-h-[64px] active:scale-95 transition-all ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                    : 'recessed-well hover:border-slate-700'
                }`}
              >
                {inner}
              </button>
            );
          }

          return (
            <div
              key={seg}
              className="recessed-well rounded-lg p-2"
            >
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}
