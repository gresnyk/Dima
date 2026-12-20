import { useId } from 'react';
import { formatNodeSize } from '../game/calendar';
import { getChipPackageEra } from '../game/labTier';
import { COLORWAY_BY_ID } from '../game/techData';
import type {
  DieTopology,
  HardwareClass,
  OwnerId,
  SubstrateColorway,
} from '../game/types';

interface ChipVisualProps {
  name: string;
  nodeNm: number;
  cores: number;
  hardwareClass?: HardwareClass;
  topology?: DieTopology;
  substrateColorway?: SubstrateColorway;
  vramGb?: number;
  hbmStacks?: number;
  isBinned?: boolean;
  isRevision?: boolean;
  revisionBadge?: string;
  ownerId?: OwnerId;
  reviewScore?: number;
  shimmer?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  onInspect3D?: () => void;
}

const SIZE_MAP = {
  sm: 56,
  md: 72,
  lg: 88,
} as const;

function shortenChipName(name: string, maxLen: number): string {
  const clean = name.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function getDefaultColorwayForOwner(ownerId: OwnerId): SubstrateColorway {
  if (ownerId === 'intellix' || ownerId === 'motologic' || ownerId === 'qualtech') {
    return 'cobalt';
  }
  if (ownerId === 'amcore' || ownerId === '3dforge') {
    return 'crimson';
  }
  if (ownerId === 'nvidium' || ownerId === 'fruitsilicon') {
    return 'obsidian';
  }
  return 'emerald';
}

/**
 * Radiating copper PCB micro-traces & gold micro-pad dots rendered under the die/IHS
 * to give every package tactile hardware depth.
 */
function PcbMicroTraces({
  inset = 12,
  width = 72,
  height = 72,
  stroke = '#D97706',
}: {
  inset?: number;
  width?: number;
  height?: number;
  stroke?: string;
}) {
  const cx = 48;
  const cy = 48;
  const x0 = inset;
  const y0 = inset;
  const x1 = inset + width;
  const y1 = inset + height;

  const traceOffsets = [-22, -13, -5, 5, 13, 22];

  return (
    <g stroke={stroke} strokeWidth="0.45" opacity="0.42" fill="none">
      {traceOffsets.map((d, idx) => (
        <g key={idx}>
          {/* Top & bottom radiating copper traces */}
          <path d={`M ${cx + d * 0.6} ${cy - 18} L ${cx + d} ${y0 + 3}`} />
          <path d={`M ${cx + d * 0.6} ${cy + 18} L ${cx + d} ${y1 - 3}`} />
          {/* Left & right radiating copper traces */}
          <path d={`M ${cx - 18} ${cy + d * 0.6} L ${x0 + 3} ${cy + d}`} />
          <path d={`M ${cx + 18} ${cy + d * 0.6} L ${x1 - 3} ${cy + d}`} />
          {/* Tiny gold micro-via pad dots at trace ends */}
          <circle cx={cx + d} cy={y0 + 3} r="0.7" fill="#FDE047" stroke="none" opacity="0.85" />
          <circle cx={cx + d} cy={y1 - 3} r="0.7" fill="#FDE047" stroke="none" opacity="0.85" />
          <circle cx={x0 + 3} cy={cy + d} r="0.7" fill="#FDE047" stroke="none" opacity="0.85" />
          <circle cx={x1 - 3} cy={cy + d} r="0.7" fill="#FDE047" stroke="none" opacity="0.85" />
        </g>
      ))}
    </g>
  );
}

export function ChipVisual({
  name,
  nodeNm,
  cores,
  hardwareClass = 'cpu',
  topology = 'monolithic',
  substrateColorway,
  vramGb = 4,
  hbmStacks = 4,
  isBinned = false,
  isRevision = false,
  revisionBadge,
  ownerId = 'player',
  reviewScore,
  shimmer,
  size = 'md',
  className = '',
  onInspect3D,
}: ChipVisualProps) {
  const uid = useId().replace(/:/g, '');
  const px = SIZE_MAP[size];
  const era = getChipPackageEra(nodeNm);
  const label = shortenChipName(name, hardwareClass === 'cpu' && era === 'classic' ? 8 : 9);
  const nodeLabel = formatNodeSize(nodeNm);
  const revLabel = (revisionBadge || 'REV 2').toUpperCase().slice(0, 5);

  const chosenColorway = substrateColorway ?? getDefaultColorwayForOwner(ownerId);
  const pcbColors = COLORWAY_BY_ID[chosenColorway] ?? COLORWAY_BY_ID.emerald;
  const isFlagshipShimmer =
    shimmer === true || isRevision || (reviewScore !== undefined && reviewScore >= 8.0);

  const svgNode = (
    <svg
      viewBox="0 0 96 96"
      width={px}
      height={px}
      className={`shrink-0 select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.68)] ${onInspect3D ? '' : className}`}
      role="img"
      aria-label={`${name} ${hardwareClass.toUpperCase()} ${nodeLabel}`}
      data-chip-class={hardwareClass}
      data-chip-era={era}
      data-chip-topology={topology}
      data-binned={isBinned ? 'true' : 'false'}
      data-revision={isRevision ? 'true' : 'false'}
      data-flagship={isFlagshipShimmer ? 'true' : 'false'}
    >
      <defs>
        <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="28%" stopColor="#94A3B8" />
          <stop offset="56%" stopColor="#E2E8F0" />
          <stop offset="82%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>

        {/* Multi-layered brushed aluminum/nickel IHS metallic specular sheen */}
        <linearGradient id={`${uid}-ihs`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="20%" stopColor="#94A3B8" />
          <stop offset="44%" stopColor="#F8FAFC" />
          <stop offset="64%" stopColor="#64748B" />
          <stop offset="84%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>

        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="26%" stopColor="#F59E0B" />
          <stop offset="52%" stopColor="#FEF08A" />
          <stop offset="78%" stopColor="#B45309" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>

        <linearGradient id={`${uid}-ceramic`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2A3140" />
          <stop offset="48%" stopColor="#191E29" />
          <stop offset="100%" stopColor="#0E121A" />
        </linearGradient>

        <linearGradient id={`${uid}-pga`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#42263F" />
          <stop offset="52%" stopColor="#2B182C" />
          <stop offset="100%" stopColor="#1B0F1E" />
        </linearGradient>

        {/* Iridescent mirror-glossy bare silicon die gradient for GPUs & AI NPUs */}
        <linearGradient id={`${uid}-silicon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="26%" stopColor="#38BDF8" stopOpacity="0.78" />
          <stop offset="48%" stopColor="#0F172A" />
          <stop offset="72%" stopColor="#818CF8" stopOpacity="0.68" />
          <stop offset="88%" stopColor="#22D3EE" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>

        {/* Multi-layered diagonal specular lighting sheen */}
        <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.14" />
          <stop offset="68%" stopColor="#000000" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
        </linearGradient>

        {/* Animated diagonal flagship gloss sweep */}
        <linearGradient id={`${uid}-shimmer`} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#E0F2FE" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        {/* Metallic Revision v2 / SUPER corner badge gradient */}
        <linearGradient id={`${uid}-rev`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="52%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>

        <clipPath id={`${uid}-clip-classic`}>
          <rect x="20" y="10" width="56" height="76" rx="4" />
        </clipPath>
        <clipPath id={`${uid}-clip-square`}>
          <rect x="10" y="10" width="76" height="76" rx="6" />
        </clipPath>
        <clipPath id={`${uid}-clip-soc`}>
          <rect x="14" y="14" width="68" height="68" rx="7" />
        </clipPath>
        <clipPath id={`${uid}-clip-gpu`}>
          <rect x="6" y="10" width="84" height="76" rx="5" />
        </clipPath>
        <clipPath id={`${uid}-clip-rect`}>
          <rect x="6" y="14" width="84" height="68" rx="5" />
        </clipPath>
      </defs>

      {/* ==================== 1. GPU PACKAGE: Dark BGA + radiating copper traces + metallic shim + mirror bare die + VRAM ==================== */}
      {hardwareClass === 'gpu' && (
        <g>
          <rect
            x="6"
            y="10"
            width="84"
            height="76"
            rx="5"
            fill={pcbColors.base}
            stroke={pcbColors.edge}
            strokeWidth="1.5"
          />
          <PcbMicroTraces inset={10} width={76} height={68} stroke="#C27834" />
          <rect
            x="9"
            y="13"
            width="78"
            height="70"
            rx="3.5"
            fill="none"
            stroke={pcbColors.accent}
            strokeWidth="0.6"
            opacity="0.38"
          />

          {/* Perimeter VRAM packages with specular top highlight */}
          {[22, 41, 60].map((vx) => (
            <g key={`vtop-${vx}`}>
              <rect x={vx} y="14" width="14" height="7" rx="1" fill="#090D16" stroke="#475569" strokeWidth="0.7" />
              <line x1={vx + 2} y1="15.3" x2={vx + 12} y2="15.3" stroke="#94A3B8" strokeWidth="0.45" opacity="0.5" />
              <rect x={vx} y="75" width="14" height="7" rx="1" fill="#090D16" stroke="#475569" strokeWidth="0.7" />
              <line x1={vx + 2} y1="76.3" x2={vx + 12} y2="76.3" stroke="#94A3B8" strokeWidth="0.45" opacity="0.5" />
            </g>
          ))}
          {[32, 50].map((vy) => (
            <g key={`vside-${vy}`}>
              <rect x="10" y={vy} width="7" height="14" rx="1" fill="#090D16" stroke="#475569" strokeWidth="0.7" />
              <rect x="79" y={vy} width="7" height="14" rx="1" fill="#090D16" stroke="#475569" strokeWidth="0.7" />
            </g>
          ))}

          {/* Protective metallic shim frame */}
          <rect
            x="23"
            y="25"
            width="50"
            height="46"
            rx="3"
            fill="none"
            stroke={`url(#${uid}-metal)`}
            strokeWidth="2.5"
          />

          {/* Mirror-gradient bare silicon die */}
          <rect
            x="27"
            y="29"
            width="42"
            height="38"
            rx="2"
            fill={`url(#${uid}-silicon)`}
            stroke="#67E8F9"
            strokeWidth="0.9"
          />
          {/* Crisp diagonal specular glass reflection */}
          <polygon points="27,29 54,29 27,56" fill="#FFFFFF" opacity="0.22" />
          <polygon points="56,29 63,29 27,65 27,59" fill="#FFFFFF" opacity="0.1" />

          {/* Gold micro-SMD decoupling capacitors around die */}
          {[31, 37, 43, 49, 55, 61].map((cx) => (
            <g key={`gsmd-${cx}`}>
              <rect x={cx} y="22.3" width="2.2" height="1.5" rx="0.3" fill="#FBBF24" />
              <rect x={cx} y="72.2" width="2.2" height="1.5" rx="0.3" fill="#FBBF24" />
            </g>
          ))}

          <text
            x="48"
            y="46"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="7.6"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {label}
          </text>
          <text
            x="48"
            y="56"
            textAnchor="middle"
            fill="#BEF264"
            fontSize="6.4"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            GPU · {vramGb}GB
          </text>
          <text
            x="48"
            y="63.5"
            textAnchor="middle"
            fill="#94A3B8"
            fontSize="5.4"
            fontFamily="JetBrains Mono, monospace"
          >
            {nodeLabel}
          </text>

          <rect x="6" y="10" width="84" height="76" rx="5" fill={`url(#${uid}-sheen)`} />

          {isFlagshipShimmer && (
            <g clipPath={`url(#${uid}-clip-gpu)`}>
              <polygon
                points="-18,10 14,10 -6,86 -38,86"
                fill={`url(#${uid}-shimmer)`}
                className="animate-chip-shimmer"
              />
            </g>
          )}

          {isBinned ? (
            <g clipPath={`url(#${uid}-clip-gpu)`}>
              <polygon points="58,10 90,10 90,40" fill="#F59E0B" opacity="0.95" />
              <text
                x="76"
                y="23"
                textAnchor="middle"
                transform="rotate(42 76 23)"
                fill="#0B0F17"
                fontSize="6.2"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                LITE
              </text>
            </g>
          ) : isRevision ? (
            <g clipPath={`url(#${uid}-clip-gpu)`}>
              <polygon points="56,10 90,10 90,42" fill={`url(#${uid}-rev)`} opacity="0.96" />
              <text
                x="76"
                y="23"
                textAnchor="middle"
                transform="rotate(42 76 23)"
                fill="#090D16"
                fontSize="5.4"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
              >
                {revLabel}
              </text>
            </g>
          ) : null}
        </g>
      )}

      {/* ==================== 2. MOBILE SoC PACKAGE: Matte-black PoP + gold micro-balls + minimalist emblem ==================== */}
      {hardwareClass === 'soc' && (
        <g>
          {/* Subtle gold BGA solder ball halo peeking under edge */}
          {[22, 30, 38, 46, 54, 62, 70].map((p) => (
            <g key={`bga-${p}`} fill="#D97706" opacity="0.72">
              <circle cx={p} cy="12.6" r="1.1" />
              <circle cx={p} cy="83.4" r="1.1" />
              <circle cx="12.6" cy={p} r="1.1" />
              <circle cx="83.4" cy={p} r="1.1" />
            </g>
          ))}

          <rect
            x="14"
            y="14"
            width="68"
            height="68"
            rx="7"
            fill="#0C1018"
            stroke="#475569"
            strokeWidth="1.4"
          />
          <rect
            x="17"
            y="17"
            width="62"
            height="62"
            rx="5"
            fill="#111826"
            stroke={pcbColors.accent}
            strokeOpacity="0.5"
            strokeWidth="0.9"
          />

          {/* Fine interior copper trace accent frame */}
          <rect
            x="20"
            y="20"
            width="56"
            height="56"
            rx="3.5"
            fill="none"
            stroke="#A78BFA"
            strokeOpacity="0.18"
            strokeWidth="0.6"
            strokeDasharray="3 2"
          />

          {/* Gold Pin-1 index dot */}
          <circle cx="23" cy="73" r="2.2" fill="#FBBF24" />
          <circle cx="23" cy="73" r="0.9" fill="#FEF9C3" />

          {/* Minimalist geometric silicon emblem */}
          <g transform="translate(48, 34)">
            <polygon
              points="0,-9.5 9.5,0 0,9.5 -9.5,0"
              fill="none"
              stroke="#C4B5FD"
              strokeWidth="1.25"
            />
            <rect
              x="-3.6"
              y="-3.6"
              width="7.2"
              height="7.2"
              rx="1"
              fill="#A78BFA"
              opacity="0.82"
            />
          </g>

          <text
            x="48"
            y="55"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="8.2"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {label}
          </text>
          <text
            x="48"
            y="65"
            textAnchor="middle"
            fill="#C4B5FD"
            fontSize="6.6"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            SoC · {nodeLabel}
          </text>
          <text
            x="48"
            y="73.5"
            textAnchor="middle"
            fill="#64748B"
            fontSize="5.2"
            fontFamily="JetBrains Mono, monospace"
          >
            PoP ULTRA-LOW TDP
          </text>

          <rect x="14" y="14" width="68" height="68" rx="7" fill={`url(#${uid}-sheen)`} />

          {isFlagshipShimmer && (
            <g clipPath={`url(#${uid}-clip-soc)`}>
              <polygon
                points="-14,14 16,14 -4,82 -34,82"
                fill={`url(#${uid}-shimmer)`}
                className="animate-chip-shimmer"
              />
            </g>
          )}

          {isBinned ? (
            <g clipPath={`url(#${uid}-clip-soc)`}>
              <polygon points="56,14 82,14 82,40" fill="#F59E0B" opacity="0.95" />
              <text
                x="72"
                y="25"
                textAnchor="middle"
                transform="rotate(45 72 25)"
                fill="#0B0F17"
                fontSize="6"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                SE
              </text>
            </g>
          ) : isRevision ? (
            <g clipPath={`url(#${uid}-clip-soc)`}>
              <polygon points="52,14 82,14 82,44" fill={`url(#${uid}-rev)`} opacity="0.96" />
              <text
                x="70"
                y="26"
                textAnchor="middle"
                transform="rotate(45 70 26)"
                fill="#090D16"
                fontSize="5.2"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
              >
                {revLabel}
              </text>
            </g>
          ) : null}
        </g>
      )}

      {/* ==================== 3. AI NPU PACKAGE: Server SXM interposer + copper traces + dual mirror dies + HBM ==================== */}
      {hardwareClass === 'ai' && (
        <g>
          {[
            [4, 12],
            [82, 12],
            [4, 74],
            [82, 74],
          ].map(([bx, by], i) => (
            <g key={`brk-${i}`}>
              <rect x={bx} y={by} width="10" height="10" rx="2" fill={`url(#${uid}-metal)`} />
              <circle cx={bx + 5} cy={by + 5} r="2" fill="#0F172A" />
            </g>
          ))}

          <rect
            x="6"
            y="14"
            width="84"
            height="68"
            rx="5"
            fill={pcbColors.base}
            stroke="#F59E0B"
            strokeWidth="1.4"
          />
          <PcbMicroTraces inset={10} width={76} height={60} stroke="#F59E0B" />

          <rect
            x="11"
            y="19"
            width="74"
            height="58"
            rx="3"
            fill="#0D1422"
            stroke="#64748B"
            strokeWidth="1"
          />

          {/* HBM stacks with gold micro-bridges */}
          {Array.from({ length: Math.min(3, Math.ceil(hbmStacks / 2)) }).map((_, i, arr) => {
            const h = (50 - (arr.length - 1) * 3) / arr.length;
            const y = 23 + i * (h + 3);
            return (
              <g key={`hbm-${i}`}>
                <rect x="14" y={y} width="11" height={h} rx="1" fill="#070B12" stroke="#F59E0B" strokeWidth="0.85" />
                <rect x="71" y={y} width="11" height={h} rx="1" fill="#070B12" stroke="#F59E0B" strokeWidth="0.85" />
                <line x1="25" y1={y + h / 2} x2="29" y2={y + h / 2} stroke="#FDE047" strokeWidth="1.1" />
                <line x1="67" y1={y + h / 2} x2="71" y2={y + h / 2} stroke="#FDE047" strokeWidth="1.1" />
              </g>
            );
          })}

          {/* Dual mirror-glossy Tensor silicon dies */}
          <rect
            x="29"
            y="23"
            width="38"
            height="23"
            rx="1.8"
            fill={`url(#${uid}-silicon)`}
            stroke="#FBBF24"
            strokeWidth="0.95"
          />
          <polygon points="29,23 50,23 29,40" fill="#FFFFFF" opacity="0.18" />
          <rect
            x="29"
            y="50"
            width="38"
            height="23"
            rx="1.8"
            fill={`url(#${uid}-silicon)`}
            stroke="#FBBF24"
            strokeWidth="0.95"
          />
          <polygon points="29,50 48,50 29,67" fill="#FFFFFF" opacity="0.16" />

          <line x1="35" y1="48" x2="61" y2="48" stroke="#FDE047" strokeWidth="1.6" strokeDasharray="3 2" />

          <text
            x="48"
            y="37.5"
            textAnchor="middle"
            fill="#FEF08A"
            fontSize="7.4"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {label}
          </text>
          <text
            x="48"
            y="63"
            textAnchor="middle"
            fill="#FDE68A"
            fontSize="6.4"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            AI · {hbmStacks}×HBM
          </text>

          <rect x="6" y="14" width="84" height="68" rx="5" fill={`url(#${uid}-sheen)`} />

          {isFlagshipShimmer && (
            <g clipPath={`url(#${uid}-clip-rect)`}>
              <polygon
                points="-18,14 14,14 -6,82 -38,82"
                fill={`url(#${uid}-shimmer)`}
                className="animate-chip-shimmer"
              />
            </g>
          )}

          {isBinned ? (
            <g clipPath={`url(#${uid}-clip-rect)`}>
              <polygon points="62,14 90,14 90,42" fill="#F59E0B" opacity="0.95" />
              <text
                x="78"
                y="26"
                textAnchor="middle"
                transform="rotate(45 78 26)"
                fill="#0B0F17"
                fontSize="6"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                SE
              </text>
            </g>
          ) : isRevision ? (
            <g clipPath={`url(#${uid}-clip-rect)`}>
              <polygon points="58,14 90,14 90,46" fill={`url(#${uid}-rev)`} opacity="0.96" />
              <text
                x="77"
                y="27"
                textAnchor="middle"
                transform="rotate(45 77 27)"
                fill="#090D16"
                fontSize="5.4"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
              >
                {revLabel}
              </text>
            </g>
          ) : null}
        </g>
      )}

      {/* ==================== 4. CPU PACKAGES (Classic DIP / Golden PGA / Modern IHS + Chiplet) ==================== */}
      {hardwareClass === 'cpu' && era === 'classic' && (
        <g>
          {Array.from({ length: 8 }, (_, idx) => {
            const y = 16 + idx * 9;
            return (
              <g key={idx}>
                <rect x="11" y={y} width="9" height="4.2" rx="0.8" fill={`url(#${uid}-metal)`} />
                <rect x="76" y={y} width="9" height="4.2" rx="0.8" fill={`url(#${uid}-metal)`} />
                <rect x="13" y={y + 0.6} width="5" height="1" fill="#F8FAFC" opacity="0.72" />
                <rect x="78" y={y + 0.6} width="5" height="1" fill="#F8FAFC" opacity="0.72" />
                <circle cx="12.5" cy={y + 2.1} r="0.65" fill="#FBBF24" opacity="0.7" />
                <circle cx="83.5" cy={y + 2.1} r="0.65" fill="#FBBF24" opacity="0.7" />
              </g>
            );
          })}

          <rect
            x="20"
            y="10"
            width="56"
            height="76"
            rx="4"
            fill={`url(#${uid}-ceramic)`}
            stroke="#475569"
            strokeWidth="1.25"
          />
          <rect
            x="24"
            y="14"
            width="48"
            height="68"
            rx="2.5"
            fill="none"
            stroke="#334155"
            strokeWidth="0.9"
          />
          <path d="M 41 10 A 7 7 0 0 0 55 10 Z" fill="#070B12" stroke="#475569" strokeWidth="0.9" />
          <circle cx="28" cy="20" r="2.2" fill="#FBBF24" opacity="0.85" />
          <rect x="29" y="28" width="38" height="40" rx="2" fill="#131924" stroke="#334155" strokeWidth="0.85" />
          {/* Subtle gold lead-frame ticks inside DIP lid */}
          <line x1="33" y1="31" x2="63" y2="31" stroke="#D97706" strokeWidth="0.5" opacity="0.45" />
          <line x1="33" y1="65" x2="63" y2="65" stroke="#D97706" strokeWidth="0.5" opacity="0.45" />

          <text
            x="48"
            y="45"
            textAnchor="middle"
            fill="#F1F5F9"
            fontSize="8.8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {label}
          </text>
          <text
            x="48"
            y="56"
            textAnchor="middle"
            fill="#94A3B8"
            fontSize="7"
            fontFamily="JetBrains Mono, monospace"
          >
            {nodeNm >= 1000 ? `${(nodeNm / 1000).toFixed(1).replace(/\.0$/, '')}µm` : `${nodeNm}nm`}
          </text>
          <text
            x="48"
            y="64"
            textAnchor="middle"
            fill="#64748B"
            fontSize="6"
            fontFamily="JetBrains Mono, monospace"
          >
            {cores}C DIP
          </text>
          <rect x="20" y="10" width="56" height="76" rx="4" fill={`url(#${uid}-sheen)`} />

          {isFlagshipShimmer && (
            <g clipPath={`url(#${uid}-clip-classic)`}>
              <polygon
                points="-8,10 18,10 -2,86 -28,86"
                fill={`url(#${uid}-shimmer)`}
                className="animate-chip-shimmer"
              />
            </g>
          )}

          {isBinned ? (
            <g clipPath={`url(#${uid}-clip-classic)`}>
              <polygon points="48,10 76,10 76,38" fill="#F59E0B" opacity="0.92" />
              <text
                x="65"
                y="23"
                textAnchor="middle"
                transform="rotate(45 65 23)"
                fill="#0B0F17"
                fontSize="6.5"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                LITE
              </text>
            </g>
          ) : isRevision ? (
            <g clipPath={`url(#${uid}-clip-classic)`}>
              <polygon points="45,10 76,10 76,41" fill={`url(#${uid}-rev)`} opacity="0.96" />
              <text
                x="64"
                y="23"
                textAnchor="middle"
                transform="rotate(45 64 23)"
                fill="#090D16"
                fontSize="5.2"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
              >
                {revLabel}
              </text>
            </g>
          ) : null}
        </g>
      )}

      {hardwareClass === 'cpu' && era === 'golden' && (
        <g>
          <rect
            x="8"
            y="8"
            width="80"
            height="80"
            rx="7"
            fill="#140D16"
            stroke="#92400E"
            strokeWidth="0.95"
            strokeDasharray="2.5 2.5"
          />
          <rect
            x="10"
            y="10"
            width="76"
            height="76"
            rx="6"
            fill={`url(#${uid}-pga)`}
            stroke="#8B5A7A"
            strokeWidth="1.25"
          />
          <PcbMicroTraces inset={11} width={74} height={74} stroke="#F59E0B" />
          <polygon points="14,82 14,72 24,82" fill="#FBBF24" />
          <rect
            x="23"
            y="23"
            width="50"
            height="50"
            rx="4"
            fill={`url(#${uid}-gold)`}
            stroke="#FEF08A"
            strokeWidth="1.05"
          />
          <rect
            x="26"
            y="26"
            width="44"
            height="44"
            rx="2.5"
            fill="none"
            stroke="#92400E"
            strokeWidth="0.8"
            opacity="0.65"
          />
          <polygon points="24,24 46,24 24,46" fill="#FFFFFF" opacity="0.22" />
          <text
            x="48"
            y="45"
            textAnchor="middle"
            fill="#271203"
            fontSize="8.8"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {label}
          </text>
          <text
            x="48"
            y="56"
            textAnchor="middle"
            fill="#451A03"
            fontSize="7.2"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {nodeNm}nm · {cores}C
          </text>
          <text
            x="48"
            y="65"
            textAnchor="middle"
            fill="#78350F"
            fontSize="5.8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            PGA CERAMIC
          </text>
          <rect x="10" y="10" width="76" height="76" rx="6" fill={`url(#${uid}-sheen)`} />

          {isFlagshipShimmer && (
            <g clipPath={`url(#${uid}-clip-square)`}>
              <polygon
                points="-14,10 16,10 -4,86 -34,86"
                fill={`url(#${uid}-shimmer)`}
                className="animate-chip-shimmer"
              />
            </g>
          )}

          {isBinned ? (
            <g clipPath={`url(#${uid}-clip-square)`}>
              <polygon points="54,10 86,10 86,42" fill="#22D3EE" opacity="0.92" />
              <text
                x="73"
                y="24"
                textAnchor="middle"
                transform="rotate(45 73 24)"
                fill="#0B0F17"
                fontSize="6.8"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                SE
              </text>
            </g>
          ) : isRevision ? (
            <g clipPath={`url(#${uid}-clip-square)`}>
              <polygon points="52,10 86,10 86,44" fill={`url(#${uid}-rev)`} opacity="0.96" />
              <text
                x="72"
                y="24"
                textAnchor="middle"
                transform="rotate(45 72 24)"
                fill="#090D16"
                fontSize="5.4"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
              >
                {revLabel}
              </text>
            </g>
          ) : null}
        </g>
      )}

      {hardwareClass === 'cpu' && era === 'modern' && (
        <g>
          <rect
            x="10"
            y="10"
            width="76"
            height="76"
            rx="6"
            fill={pcbColors.base}
            stroke={pcbColors.edge}
            strokeWidth="1.5"
          />
          {/* Radiating copper PCB micro-traces & gold micro-vias */}
          <PcbMicroTraces inset={11} width={74} height={74} stroke="#D97706" />
          <rect
            x="13.5"
            y="13.5"
            width="69"
            height="69"
            rx="4"
            fill="none"
            stroke={pcbColors.accent}
            strokeWidth="0.6"
            opacity="0.4"
          />

          {/* Micro-printed gold SMD contact pads around IHS */}
          {[22, 32, 42, 54, 64, 74].map((pos) => (
            <g key={pos}>
              <rect x={pos - 1.5} y="12.6" width="3" height="2.1" rx="0.4" fill="#FBBF24" />
              <rect x={pos - 1.5} y="81.3" width="3" height="2.1" rx="0.4" fill="#FBBF24" />
              <rect x="12.6" y={pos - 1.5} width="2.1" height="3" rx="0.4" fill="#FBBF24" />
              <rect x="81.3" y={pos - 1.5} width="2.1" height="3" rx="0.4" fill="#FBBF24" />
            </g>
          ))}

          <polygon points="13,83 13,75 21,83" fill="#F59E0B" />

          {/* Distinct Notched Stepped IHS for Chiplet MCM vs beveled IHS for Monolithic/Mesh/Hybrid */}
          {topology === 'chiplet' ? (
            <path
              d="M 27 19 L 41 19 L 44 23 L 52 23 L 55 19 L 69 19 L 77 27 L 77 41 L 73 44 L 73 52 L 77 55 L 77 69 L 69 77 L 55 77 L 52 73 L 44 73 L 41 77 L 27 77 L 19 69 L 19 55 L 23 52 L 23 44 L 19 41 L 19 27 Z"
              fill={`url(#${uid}-ihs)`}
              stroke="#F1F5F9"
              strokeWidth="1.05"
            />
          ) : (
            <path
              d="M 25 20 L 71 20 Q 76 20 76 25 L 76 71 Q 76 76 71 76 L 25 76 Q 20 76 20 71 L 20 25 Q 20 20 25 20 Z"
              fill={`url(#${uid}-ihs)`}
              stroke="#F1F5F9"
              strokeWidth="1.05"
            />
          )}

          <rect
            x="25"
            y="25"
            width="46"
            height="46"
            rx="3.5"
            fill="none"
            stroke="#475569"
            strokeWidth="0.9"
            opacity="0.7"
          />

          {/* Layered specular highlight slashes */}
          <polygon points="25,25 48,25 25,48" fill="#FFFFFF" opacity="0.28" />
          <polygon points="50,25 57,25 25,57 25,50" fill="#FFFFFF" opacity="0.12" />
          <polygon points="52,71 71,71 71,52" fill="#0F172A" opacity="0.18" />

          <text
            x="48"
            y="43"
            textAnchor="middle"
            fill="#0F172A"
            fontSize="8.8"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {label}
          </text>
          <text
            x="48"
            y="55"
            textAnchor="middle"
            fill="#1E293B"
            fontSize="8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {cores}C · {nodeLabel}
          </text>
          <line x1="31" y1="61" x2="65" y2="61" stroke="#334155" strokeWidth="0.8" opacity="0.5" />
          <text
            x="48"
            y="68"
            textAnchor="middle"
            fill="#334155"
            fontSize="5.6"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {topology === 'chiplet'
              ? 'MCM CHIPLET'
              : topology === 'quantum_hybrid'
              ? 'QUANTUM HYBRID'
              : topology === 'photonic'
              ? 'PHOTONIC BUS'
              : 'SILICON IHS'}
          </text>

          {isFlagshipShimmer && (
            <g clipPath={`url(#${uid}-clip-square)`}>
              <polygon
                points="-14,10 16,10 -4,86 -34,86"
                fill={`url(#${uid}-shimmer)`}
                className="animate-chip-shimmer"
              />
            </g>
          )}

          {isBinned ? (
            <g clipPath={`url(#${uid}-clip-square)`}>
              <polygon points="52,10 86,10 86,44" fill="#F59E0B" opacity="0.95" />
              <text
                x="72"
                y="24"
                textAnchor="middle"
                transform="rotate(45 72 24)"
                fill="#0B0F17"
                fontSize="6.6"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                LITE
              </text>
            </g>
          ) : isRevision ? (
            <g clipPath={`url(#${uid}-clip-square)`}>
              <polygon points="50,10 86,10 86,46" fill={`url(#${uid}-rev)`} opacity="0.96" />
              <text
                x="71"
                y="24"
                textAnchor="middle"
                transform="rotate(45 71 24)"
                fill="#090D16"
                fontSize="5.4"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
              >
                {revLabel}
              </text>
            </g>
          ) : null}
        </g>
      )}
    </svg>
  );

  if (!onInspect3D) {
    return svgNode;
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onInspect3D();
      }}
      aria-label={`Inspect ${name} in 3D`}
      data-testid="chip-inspect-3d-btn"
      className={`relative inline-flex items-center justify-center shrink-0 rounded-lg group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 active:scale-95 transition-transform ${className}`}
    >
      {svgNode}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-0.5 -right-0.5 rounded px-1 py-[1px] text-[8px] font-mono-num font-extrabold leading-none tracking-tight bg-[#080E1A]/95 text-cyan-300 border border-cyan-400/60 shadow-[0_2px_6px_rgba(0,0,0,0.75)] group-hover:bg-cyan-400 group-hover:text-slate-950 transition-colors"
      >
        3D
      </span>
    </button>
  );
}
