import { useMemo } from 'react';
import type { Language, WaferStats } from '../game/types';
import { buildVisualWaferLayout } from '../game/wafer';
import { formatMoney, UI_STRINGS } from '../game/i18n';

interface WaferMapSvgProps {
  title: string;
  nodeNm: number;
  dieSizeMm2: number;
  waferStats: WaferStats;
  nodeMaturity: number;
  lang: Language;
  seed?: number;
}

export function WaferMapSvg({
  title,
  nodeNm,
  dieSizeMm2,
  waferStats,
  nodeMaturity,
  lang,
  seed = 7,
}: WaferMapSvgProps) {
  const t = UI_STRINGS[lang];

  const dies = useMemo(
    () =>
      buildVisualWaferLayout(
        dieSizeMm2,
        waferStats.waferDiameterMm,
        waferStats.perfectPct,
        waferStats.binnablePct,
        seed
      ),
    [
      dieSizeMm2,
      waferStats.waferDiameterMm,
      waferStats.perfectPct,
      waferStats.binnablePct,
      seed,
    ]
  );

  const cx = 180;
  const cy = 104;
  const waferR = 86;

  return (
    <div
      className="w-full overflow-hidden rounded-xl border border-slate-800/90 bg-[#080C14]"
      data-testid="silicon-wafer-map"
    >
      {/* Top schematic bar */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-2 truncate text-slate-300 font-medium">
          <span className="font-mono-num text-cyan-300 font-semibold truncate">
            {title}
          </span>
          <span className="text-slate-600">·</span>
          <span className="font-mono-num text-slate-400">{nodeNm} nm</span>
        </div>
        <div className="font-mono-num font-semibold text-slate-300 shrink-0">
          Ø {waferStats.waferDiameterMm} mm
        </div>
      </div>

      {/* Circular Silicon Wafer SVG */}
      <svg
        viewBox="0 0 360 210"
        className="block w-full h-auto select-none"
        role="img"
        aria-label={`${title} ${waferStats.waferDiameterMm}mm silicon wafer map: ${waferStats.perfectPct}% perfect, ${waferStats.binnablePct}% binnable, ${waferStats.scrapPct}% scrap`}
      >
        <defs>
          <pattern
            id="waferGridSmall"
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 12 0 L 0 0 0 12"
              fill="none"
              stroke="rgba(34,211,238,0.05)"
              strokeWidth="0.6"
            />
          </pattern>
          <radialGradient id="siliconSheen" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="65%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#070B12" />
          </radialGradient>
          <clipPath id="waferClipCircle">
            <circle cx={cx} cy={cy} r={waferR - 1.5} />
          </clipPath>
        </defs>

        <rect x="0" y="0" width="360" height="210" fill="#080C14" />
        <rect x="0" y="0" width="360" height="210" fill="url(#waferGridSmall)" />

        {/* Subtle alignment crosshairs */}
        <g stroke="rgba(148,163,184,0.16)" strokeWidth="0.7">
          <line x1={cx - waferR - 18} y1={cy} x2={cx - waferR - 4} y2={cy} />
          <line x1={cx + waferR + 4} y1={cy} x2={cx + waferR + 18} y2={cy} />
          <line x1={cx} y1={cy - waferR - 12} x2={cx} y2={cy - waferR - 3} />
          <line x1={cx} y1={cy + waferR + 3} x2={cx} y2={cy + waferR + 12} />
        </g>

        {/* Wafer Substrate Disc */}
        <circle
          cx={cx}
          cy={cy}
          r={waferR}
          fill="url(#siliconSheen)"
          stroke="rgba(34,211,238,0.45)"
          strokeWidth="1.4"
        />

        {/* Inner exclusion zone hairline */}
        <circle
          cx={cx}
          cy={cy}
          r={waferR - 3.5}
          fill="none"
          stroke="rgba(148,163,184,0.16)"
          strokeWidth="0.7"
          strokeDasharray="3 3"
        />

        {/* Packed Rectangular Silicon Dies */}
        <g clipPath="url(#waferClipCircle)">
          {dies.map((d, idx) => {
            const x = cx + d.x * waferR;
            const y = cy + d.y * waferR;
            const w = Math.max(1.5, d.w * waferR);
            const h = Math.max(1.5, d.h * waferR);
            const fill =
              d.status === 'perfect'
                ? '#10B981'
                : d.status === 'binnable'
                ? '#F59E0B'
                : '#7F1D1D';
            const stroke =
              d.status === 'perfect'
                ? '#67E8F9'
                : d.status === 'binnable'
                ? '#FDE68A'
                : '#DC2626';
            const fillOpacity =
              d.status === 'perfect'
                ? 0.78
                : d.status === 'binnable'
                ? 0.8
                : 0.75;

            return (
              <rect
                key={idx}
                x={x}
                y={y}
                width={w}
                height={h}
                rx={w > 6 ? 1 : 0.4}
                fill={fill}
                fillOpacity={fillOpacity}
                stroke={stroke}
                strokeOpacity={0.65}
                strokeWidth={w > 8 ? 0.65 : 0.4}
              />
            );
          })}
        </g>

        {/* Bottom crystallographic orientation notch */}
        <path
          d={`M ${cx - 4} ${cy + waferR} L ${cx} ${cy + waferR - 4.5} L ${cx + 4} ${cy + waferR} Z`}
          fill="#080C14"
          stroke="rgba(34,211,238,0.55)"
          strokeWidth="0.8"
        />

        {/* Left / Right wafer telemetry legends */}
        <g fontFamily="JetBrains Mono, monospace" fontSize="7.5">
          <text x="14" y="30" fill="#94A3B8">
            {t.wafer.diameter}
          </text>
          <text x="14" y="42" fill="#E2E8F0" fontWeight="700" fontSize="9">
            {waferStats.waferDiameterMm}mm
          </text>

          <text x="14" y="180" fill="#94A3B8">
            {dieSizeMm2} mm²
          </text>
          <text x="14" y="192" fill="#67E8F9" fontWeight="700">
            {waferStats.totalDies} dies
          </text>

          <text x="346" y="30" textAnchor="end" fill="#34D399" fontWeight="700">
            {waferStats.perfectPct}% OK
          </text>
          <text x="346" y="43" textAnchor="end" fill="#FBBF24" fontWeight="700">
            {waferStats.binnablePct}% BIN
          </text>
          <text x="346" y="56" textAnchor="end" fill="#F87171" fontWeight="700">
            {waferStats.scrapPct}% ERR
          </text>
        </g>
      </svg>

      {/* Crisp Wafer Telemetry Readouts */}
      <div className="border-t border-slate-800/80 px-3 py-2.5 space-y-2.5 bg-[#0B101A]">
        <div className="grid grid-cols-5 gap-1.5 text-center">
          <div>
            <div className="text-[9px] text-slate-400 truncate">
              {t.wafer.totalDies}
            </div>
            <div className="font-mono-num text-xs font-bold text-slate-100 mt-0.5">
              {waferStats.totalDies}
            </div>
          </div>
          <div>
            <div className="text-[9px] text-emerald-400/90 truncate">
              {t.wafer.perfect}
            </div>
            <div className="font-mono-num text-xs font-bold text-emerald-400 mt-0.5">
              {waferStats.perfectPct}%
            </div>
          </div>
          <div>
            <div className="text-[9px] text-amber-400/90 truncate">
              {t.wafer.binnable}
            </div>
            <div className="font-mono-num text-xs font-bold text-amber-400 mt-0.5">
              {waferStats.binnablePct}%
            </div>
          </div>
          <div>
            <div className="text-[9px] text-red-400/90 truncate">
              {t.wafer.scrap}
            </div>
            <div className="font-mono-num text-xs font-bold text-red-400 mt-0.5">
              {waferStats.scrapPct}%
            </div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400 truncate">
              {t.wafer.costPerDie}
            </div>
            <div className="font-mono-num text-xs font-bold text-cyan-300 mt-0.5">
              {formatMoney(waferStats.effectiveCostPerWorkingDie)}
            </div>
          </div>
        </div>

        {/* Node Maturity Progress Bar (0% -> 100%) */}
        <div className="pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-slate-300 font-medium">
              {t.wafer.nodeMaturity} ({nodeNm} nm)
            </span>
            <span className="font-mono-num font-bold text-cyan-300">
              {Math.round(nodeMaturity)}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                nodeMaturity >= 75
                  ? 'bg-emerald-400'
                  : nodeMaturity >= 40
                  ? 'bg-cyan-400'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${Math.max(3, Math.min(100, nodeMaturity))}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            {t.wafer.maturityHint}
          </p>
        </div>
      </div>
    </div>
  );
}
