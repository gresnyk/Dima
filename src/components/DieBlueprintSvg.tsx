import type {
  CalculatedCpuSpecs,
  CpuDesignInput,
  DieTopology,
  HardwareClass,
  Language,
  SubstrateColorway,
} from '../game/types';
import { COLORWAY_BY_ID, TECH_BY_ID, TOPOLOGY_INFO } from '../game/techData';
import {
  CLASS_LABELS,
  formatCache,
  formatClock,
  formatNodeSize,
  THERMAL_LABELS,
} from '../game/i18n';

interface DieBlueprintSvgProps {
  design: CpuDesignInput;
  specs: CalculatedCpuSpecs;
  lang: Language;
  compact?: boolean;
}

export function DieBlueprintSvg({
  design,
  specs,
  lang,
  compact = false,
}: DieBlueprintSvgProps) {
  const hwClass: HardwareClass = design.hardwareClass ?? 'cpu';
  const topology: DieTopology = design.topology ?? 'monolithic';
  const colorway: SubstrateColorway = design.substrateColorway ?? 'emerald';
  const colorSpec = COLORWAY_BY_ID[colorway] ?? COLORWAY_BY_ID.emerald;

  const node = TECH_BY_ID[design.nodeId];
  const socket = TECH_BY_ID[design.socketId];
  const nodeNm = node?.nm ?? 3000;
  const socketPins = socket?.socketPins ?? 40;

  const getGrid = (count: number): { cols: number; rows: number } => {
    if (count <= 1) return { cols: 1, rows: 1 };
    if (count === 2) return { cols: 2, rows: 1 };
    if (count <= 4) return { cols: 2, rows: 2 };
    if (count <= 8) return { cols: 4, rows: 2 };
    if (count <= 16) return { cols: 4, rows: 4 };
    return { cols: 8, rows: 4 };
  };

  // Visual die proportions scale slightly with physical die size (18 - 820 mm²)
  const sizeNorm = Math.min(1, Math.max(0.22, Math.sqrt(specs.dieSizeMm2) / 24));
  const dieW = Math.round(
    (hwClass === 'ai' ? 204 : hwClass === 'gpu' ? 194 : 178) + sizeNorm * 56
  );
  const dieH = Math.round(
    (hwClass === 'ai' ? 138 : 130) + sizeNorm * 34
  );
  const dieX = (360 - dieW) / 2;
  const dieY = (210 - dieH) / 2;

  const thermalTheme = {
    cool: {
      glow: '#22D3EE',
      coreStroke: '#22D3EE',
      coreFill: 'rgba(8, 145, 178, 0.24)',
      ringStroke: 'rgba(34, 211, 238, 0.48)',
      pulse: false,
    },
    warm: {
      glow: '#10B981',
      coreStroke: '#34D399',
      coreFill: 'rgba(16, 185, 129, 0.24)',
      ringStroke: 'rgba(52, 211, 153, 0.48)',
      pulse: false,
    },
    hot: {
      glow: '#F59E0B',
      coreStroke: '#FBBF24',
      coreFill: 'rgba(245, 158, 11, 0.28)',
      ringStroke: 'rgba(251, 191, 36, 0.55)',
      pulse: false,
    },
    critical: {
      glow: '#EF4444',
      coreStroke: '#F87171',
      coreFill: 'rgba(239, 68, 68, 0.34)',
      ringStroke: 'rgba(248, 113, 113, 0.72)',
      pulse: true,
    },
  }[specs.thermalStatus];

  const padsPerHorizontal =
    hwClass === 'ai' ? 20 : hwClass === 'gpu' ? 18 : socketPins >= 1000 ? 18 : socketPins >= 300 ? 14 : 10;
  const padsPerVertical =
    hwClass === 'ai' ? 13 : hwClass === 'gpu' ? 12 : socketPins >= 1000 ? 12 : socketPins >= 300 ? 9 : 7;

  const ringPad = 14;
  const innerX = dieX + ringPad;
  const innerY = dieY + ringPad;
  const innerW = dieW - ringPad * 2;
  const innerH = dieH - ringPad * 2;

  const thermalInfo = THERMAL_LABELS[specs.thermalStatus];
  const fullName = `${design.series || 'SE'}-${design.model || '100'}`;
  const dieSideMm = Math.sqrt(specs.dieSizeMm2).toFixed(1);
  const topoInfo = TOPOLOGY_INFO[topology];
  const classInfo = CLASS_LABELS[hwClass];

  // Helper to render the interior schematic for each of the 6 distinct topologies
  const renderTopologyInterior = () => {
    // 1. CHIPLET (MCM): 2-4 physically separate CCD silicon chiplets linked by glowing trace bridges to central I/O Die
    if (topology === 'chiplet') {
      const ccdCount =
        hwClass === 'gpu'
          ? (design.shaderUnits ?? 16) >= 64
            ? 4
            : (design.shaderUnits ?? 16) >= 32
            ? 3
            : 2
          : hwClass === 'ai'
          ? (design.tensorCores ?? 128) >= 256
            ? 4
            : (design.tensorCores ?? 128) >= 128
            ? 3
            : 2
          : design.cores >= 16
          ? 4
          : design.cores >= 6
          ? 3
          : 2;

      const ioW = Math.round(innerW * 0.28);
      const ioH = Math.round(innerH * 0.88);
      const ioX = innerX + (innerW - ioW) / 2;
      const ioY = innerY + (innerH - ioH) / 2;

      const leftCount = Math.ceil(ccdCount / 2);
      const rightCount = ccdCount - leftCount;
      const ccdW = Math.round((innerW - ioW - 24) / 2);

      const renderSideChiplets = (side: 'left' | 'right', count: number) => {
        const cx = side === 'left' ? innerX + 2 : ioX + ioW + 10;
        const slotGap = 6;
        const ccdH = (innerH - slotGap * (count - 1) - 4) / count;
        return Array.from({ length: count }).map((_, i) => {
          const cy = innerY + 2 + i * (ccdH + slotGap);
          const midY = cy + ccdH / 2;
          const bridgeX1 = side === 'left' ? cx + ccdW : ioX + ioW;
          const bridgeX2 = side === 'left' ? ioX : cx;
          return (
            <g key={`${side}-${i}`}>
              {/* High-speed infinity trace bridges */}
              {[-4, 0, 4].map((dy) => (
                <line
                  key={dy}
                  x1={bridgeX1}
                  y1={midY + dy}
                  x2={bridgeX2}
                  y2={midY + dy}
                  stroke="#38BDF8"
                  strokeWidth="1.2"
                  strokeDasharray="2 1"
                />
              ))}
              {/* Separate CCD silicon chiplet die */}
              <rect
                x={cx}
                y={cy}
                width={ccdW}
                height={ccdH}
                rx="2.5"
                fill="#0D1726"
                stroke={thermalTheme.coreStroke}
                strokeWidth="1.2"
              />
              {/* Mini sub-core grid inside each CCD */}
              {Array.from({ length: 4 }).map((__, sub) => {
                const sc = sub % 2;
                const sr = Math.floor(sub / 2);
                const sw = (ccdW - 10) / 2;
                const sh = (ccdH - 12) / 2;
                return (
                  <rect
                    key={sub}
                    x={cx + 4 + sc * (sw + 2)}
                    y={cy + 4 + sr * (sh + 2)}
                    width={sw}
                    height={Math.max(4, sh)}
                    rx="1"
                    fill={thermalTheme.coreFill}
                    stroke={thermalTheme.coreStroke}
                    strokeWidth="0.6"
                    opacity="0.9"
                  />
                );
              })}
              <text
                x={cx + ccdW / 2}
                y={cy + ccdH - 2.5}
                textAnchor="middle"
                fill="#BAE6FD"
                fontSize="5.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                CCD{side === 'left' ? i : leftCount + i}
              </text>
            </g>
          );
        });
      };

      return (
        <g>
          {/* Organic MCM package substrate grid */}
          <rect
            x={innerX}
            y={innerY}
            width={innerW}
            height={innerH}
            rx="2"
            fill={colorSpec.base}
            opacity="0.55"
          />
          {renderSideChiplets('left', leftCount)}
          {renderSideChiplets('right', rightCount)}
          {/* Central I/O & Memory Controller Die */}
          <rect
            x={ioX}
            y={ioY}
            width={ioW}
            height={ioH}
            rx="2.5"
            fill="rgba(16, 185, 129, 0.2)"
            stroke="#34D399"
            strokeWidth="1.2"
          />
          <text
            x={ioX + ioW / 2}
            y={ioY + ioH / 2 - 2}
            textAnchor="middle"
            fill="#A7F3D0"
            fontSize="7"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            I/O DIE
          </text>
          <text
            x={ioX + ioW / 2}
            y={ioY + ioH / 2 + 8}
            textAnchor="middle"
            fill="#6EE7B7"
            fontSize="5.6"
            fontFamily="JetBrains Mono, monospace"
          >
            {ccdCount}×{specs.effectiveWaferDieMm2}mm²
          </text>
        </g>
      );
    }

    // 2. MESH / RING INTERCONNECT: Glowing cyan/emerald data bus rings & cross-mesh routing lines
    if (topology === 'mesh') {
      const { cols, rows } = getGrid(Math.max(2, design.cores));
      const pad = 7;
      const mx = innerX + pad;
      const my = innerY + pad;
      const mw = innerW - pad * 2;
      const mh = innerH - pad * 2 - 14;
      const gap = 6;
      const tileW = (mw - gap * (cols - 1)) / cols;
      const tileH = (mh - gap * (rows - 1)) / rows;

      return (
        <g>
          {/* Outer glowing Ring Bus highway */}
          <rect
            x={innerX + 2}
            y={innerY + 2}
            width={innerW - 4}
            height={innerH - 16}
            rx="4"
            fill="none"
            stroke="#22D3EE"
            strokeWidth="1.6"
            opacity="0.65"
          />
          {/* Cross-mesh vertical & horizontal interconnect rails */}
          {Array.from({ length: cols }).map((_, c) => {
            const lx = mx + c * (tileW + gap) + tileW / 2;
            return (
              <line
                key={`mv-${c}`}
                x1={lx}
                y1={innerY + 2}
                x2={lx}
                y2={innerY + innerH - 14}
                stroke="#34D399"
                strokeWidth="1.1"
                opacity="0.55"
              />
            );
          })}
          {Array.from({ length: rows }).map((_, r) => {
            const ly = my + r * (tileH + gap) + tileH / 2;
            return (
              <line
                key={`mh-${r}`}
                x1={innerX + 2}
                y1={ly}
                x2={innerX + innerW - 2}
                y2={ly}
                stroke="#22D3EE"
                strokeWidth="1.1"
                opacity="0.55"
              />
            );
          })}

          {/* Core + L3 Ring Stop tiles */}
          {Array.from({ length: cols * rows }).map((_, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const x = mx + c * (tileW + gap);
            const y = my + r * (tileH + gap);
            return (
              <g key={`mt-${idx}`}>
                <rect
                  x={x}
                  y={y}
                  width={tileW}
                  height={tileH}
                  rx="2"
                  fill={thermalTheme.coreFill}
                  stroke={thermalTheme.coreStroke}
                  strokeWidth="1"
                />
                {/* Mesh router node dot at corner */}
                <circle cx={x + tileW - 3} cy={y + 3} r="1.8" fill="#34D399" />
                {cols * rows <= 8 && (
                  <text
                    x={x + tileW / 2}
                    y={y + tileH / 2 + 2.5}
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="6.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    M{idx}
                  </text>
                )}
              </g>
            );
          })}

          {/* Bottom Mesh Memory Controller & L3 Bar */}
          <rect
            x={innerX + 2}
            y={innerY + innerH - 11}
            width={innerW - 4}
            height={11}
            rx="1.5"
            fill="rgba(16, 185, 129, 0.22)"
            stroke="#34D399"
            strokeWidth="0.8"
          />
          <text
            x={innerX + innerW / 2}
            y={innerY + innerH - 3.5}
            textAnchor="middle"
            fill="#A7F3D0"
            fontSize="6.4"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            RING / MESH FABRIC · {formatCache(design.cacheKb, lang)}
          </text>
        </g>
      );
    }

    // 3. HYBRID (big.LITTLE): Large glowing P-Core blocks on left/top + dense compact E-Core clusters (+ SoC GPU/Modem blocks)
    if (topology === 'hybrid') {
      const pCols = 2;
      const pRows = design.cores >= 8 ? 2 : 1;
      const pAreaW = Math.round(innerW * 0.54);
      const eAreaX = innerX + pAreaW + 5;
      const eAreaW = innerW - pAreaW - 5;
      const bottomBarH = hwClass === 'soc' ? 20 : 14;
      const topH = innerH - bottomBarH - 5;

      const pGap = 4;
      const pW = (pAreaW - pGap * (pCols - 1)) / pCols;
      const pH = (topH - pGap * (pRows - 1)) / pRows;

      const eCols = 2;
      const eRows = design.cores >= 8 ? 4 : 2;
      const eGap = 3;
      const eW = (eAreaW - eGap * (eCols - 1)) / eCols;
      const eH = (topH - eGap * (eRows - 1)) / eRows;

      return (
        <g>
          {/* Large glowing Performance P-Cores */}
          {Array.from({ length: pCols * pRows }).map((_, idx) => {
            const c = idx % pCols;
            const r = Math.floor(idx / pCols);
            const x = innerX + c * (pW + pGap);
            const y = innerY + r * (pH + pGap);
            return (
              <g key={`pcore-${idx}`}>
                <rect
                  x={x}
                  y={y}
                  width={pW}
                  height={pH}
                  rx="2.5"
                  fill={thermalTheme.coreFill}
                  stroke={thermalTheme.coreStroke}
                  strokeWidth="1.2"
                />
                <text
                  x={x + pW / 2}
                  y={y + pH / 2 + 2.5}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize="7.2"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  P{idx}
                </text>
              </g>
            );
          })}

          {/* Dense Compact Efficiency E-Core Cluster */}
          {Array.from({ length: eCols * eRows }).map((_, idx) => {
            const c = idx % eCols;
            const r = Math.floor(idx / eCols);
            const x = eAreaX + c * (eW + eGap);
            const y = innerY + r * (eH + eGap);
            return (
              <g key={`ecore-${idx}`}>
                <rect
                  x={x}
                  y={y}
                  width={eW}
                  height={eH}
                  rx="1.8"
                  fill="rgba(16, 185, 129, 0.24)"
                  stroke="#34D399"
                  strokeWidth="0.9"
                />
                <text
                  x={x + eW / 2}
                  y={y + eH / 2 + 2.2}
                  textAnchor="middle"
                  fill="#A7F3D0"
                  fontSize="5.8"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  E{idx}
                </text>
              </g>
            );
          })}

          {/* Bottom Strip: SoC iGPU + Modem OR Shared L3 */}
          {hwClass === 'soc' ? (
            <g>
              <rect
                x={innerX}
                y={innerY + topH + 5}
                width={innerW * (design.socHasModem ? 0.62 : 1)}
                height={bottomBarH}
                rx="2"
                fill="rgba(167, 139, 250, 0.22)"
                stroke="#A78BFA"
                strokeWidth="0.9"
              />
              <text
                x={innerX + (innerW * (design.socHasModem ? 0.62 : 1)) / 2}
                y={innerY + topH + 17.5}
                textAnchor="middle"
                fill="#DDD6FE"
                fontSize="6.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                iGPU TIER {design.socGpuTier ?? 2}
              </text>
              {design.socHasModem && (
                <>
                  <rect
                    x={innerX + innerW * 0.65}
                    y={innerY + topH + 5}
                    width={innerW * 0.35}
                    height={bottomBarH}
                    rx="2"
                    fill="rgba(34, 211, 238, 0.2)"
                    stroke="#22D3EE"
                    strokeWidth="0.9"
                  />
                  <text
                    x={innerX + innerW * 0.825}
                    y={innerY + topH + 17.5}
                    textAnchor="middle"
                    fill="#BAE6FD"
                    fontSize="6.4"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    5G MODEM
                  </text>
                </>
              )}
            </g>
          ) : (
            <g>
              <rect
                x={innerX}
                y={innerY + topH + 5}
                width={innerW}
                height={bottomBarH}
                rx="2"
                fill="rgba(16, 185, 129, 0.16)"
                stroke="#34D399"
                strokeWidth="0.8"
              />
              <text
                x={innerX + innerW / 2}
                y={innerY + topH + 14.5}
                textAnchor="middle"
                fill="#A7F3D0"
                fontSize="6.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                HYBRID L3 · {formatCache(design.cacheKb, lang)}
              </text>
            </g>
          )}
        </g>
      );
    }

    // 4. SIMD PARALLEL ARRAY (GPU): Dense parallel rows of Shader/SM blocks + ROP/TMU strips + perimeter VRAM controllers
    if (topology === 'simd_array') {
      const smCount = design.shaderUnits ?? 24;
      const smCols = smCount >= 64 ? 8 : smCount >= 32 ? 6 : 4;
      const smRows = smCount >= 48 ? 4 : 3;
      const mcW = 12;
      const coreX = innerX + mcW + 4;
      const coreWTotal = innerW - (mcW + 4) * 2;
      const ropH = 12;
      const smAreaY = innerY + ropH + 4;
      const smAreaH = innerH - (ropH + 4) * 2;
      const gap = 2.5;
      const tileW = (coreWTotal - gap * (smCols - 1)) / smCols;
      const tileH = (smAreaH - gap * (smRows - 1)) / smRows;

      return (
        <g>
          {/* Left & Right Perimeter VRAM Memory Controllers */}
          {[0, 1, 2].map((i) => {
            const mh = (innerH - 8) / 3;
            const my = innerY + i * (mh + 4);
            return (
              <g key={`mc-${i}`}>
                <rect
                  x={innerX}
                  y={my}
                  width={mcW}
                  height={mh}
                  rx="1.5"
                  fill="rgba(245, 158, 11, 0.24)"
                  stroke="#F59E0B"
                  strokeWidth="0.8"
                />
                <rect
                  x={innerX + innerW - mcW}
                  y={my}
                  width={mcW}
                  height={mh}
                  rx="1.5"
                  fill="rgba(245, 158, 11, 0.24)"
                  stroke="#F59E0B"
                  strokeWidth="0.8"
                />
              </g>
            );
          })}

          {/* Top & Bottom ROP / TMU Texture & Raster Strips */}
          <rect
            x={coreX}
            y={innerY}
            width={coreWTotal}
            height={ropH}
            rx="1.5"
            fill="rgba(16, 185, 129, 0.22)"
            stroke="#34D399"
            strokeWidth="0.8"
          />
          <text
            x={coreX + coreWTotal / 2}
            y={innerY + 8.5}
            textAnchor="middle"
            fill="#A7F3D0"
            fontSize="6"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            ROP / TMU PIPELINE · {design.vramBusBits ?? 192}-BIT BUS
          </text>

          <rect
            x={coreX}
            y={innerY + innerH - ropH}
            width={coreWTotal}
            height={ropH}
            rx="1.5"
            fill="rgba(16, 185, 129, 0.22)"
            stroke="#34D399"
            strokeWidth="0.8"
          />
          <text
            x={coreX + coreWTotal / 2}
            y={innerY + innerH - 3.5}
            textAnchor="middle"
            fill="#A7F3D0"
            fontSize="6"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {smCount} SM SHADERS · {design.vramGb ?? 4} GB VRAM
          </text>

          {/* Dense Parallel SIMD Shader Matrix */}
          {Array.from({ length: smCols * smRows }).map((_, idx) => {
            const c = idx % smCols;
            const r = Math.floor(idx / smCols);
            const x = coreX + c * (tileW + gap);
            const y = smAreaY + r * (tileH + gap);
            return (
              <rect
                key={`sm-${idx}`}
                x={x}
                y={y}
                width={tileW}
                height={tileH}
                rx="1.2"
                fill="rgba(132, 204, 22, 0.24)"
                stroke={specs.thermalStatus === 'critical' ? '#F87171' : '#84CC16'}
                strokeWidth="0.85"
              />
            );
          })}
        </g>
      );
    }

    // 5. TENSOR + HBM INTERPOSER (AI NPU): Massive glowing systolic matrix grid flanked by 2-6 dark stacked HBM modules + fine gold interposer traces
    if (topology === 'tensor_hbm') {
      const stacks = Math.min(6, Math.max(2, design.hbmStacks ?? 4));
      const leftStacks = Math.ceil(stacks / 2);
      const rightStacks = stacks - leftStacks;
      const hbmW = 24;
      const traceGap = 11;
      const matX = innerX + hbmW + traceGap;
      const matW = innerW - (hbmW + traceGap) * 2;
      const matCols = 6;
      const matRows = 5;
      const mGap = 2.5;
      const cellW = (matW - 8 - mGap * (matCols - 1)) / matCols;
      const cellH = (innerH - 22 - mGap * (matRows - 1)) / matRows;

      const renderHbmSide = (side: 'left' | 'right', count: number) => {
        const hx = side === 'left' ? innerX : innerX + innerW - hbmW;
        const hGap = 5;
        const hh = (innerH - hGap * (count - 1)) / count;
        return Array.from({ length: count }).map((_, i) => {
          const hy = innerY + i * (hh + hGap);
          const tx1 = side === 'left' ? hx + hbmW : matX + matW;
          const tx2 = side === 'left' ? matX : hx;
          return (
            <g key={`hbm-${side}-${i}`}>
              {/* Dense fine gold silicon interposer traces */}
              {[0.25, 0.42, 0.58, 0.75].map((frac, li) => (
                <line
                  key={li}
                  x1={tx1}
                  y1={hy + hh * frac}
                  x2={tx2}
                  y2={hy + hh * frac}
                  stroke="#F59E0B"
                  strokeWidth="0.85"
                  opacity="0.85"
                />
              ))}
              {/* Stacked HBM Memory Module */}
              <rect
                x={hx}
                y={hy}
                width={hbmW}
                height={hh}
                rx="2"
                fill="#0D131F"
                stroke="#F59E0B"
                strokeWidth="1"
              />
              <line
                x1={hx + 3}
                y1={hy + hh * 0.33}
                x2={hx + hbmW - 3}
                y2={hy + hh * 0.33}
                stroke="#B45309"
                strokeWidth="0.7"
              />
              <line
                x1={hx + 3}
                y1={hy + hh * 0.66}
                x2={hx + hbmW - 3}
                y2={hy + hh * 0.66}
                stroke="#B45309"
                strokeWidth="0.7"
              />
              <text
                x={hx + hbmW / 2}
                y={hy + hh / 2 + 2.5}
                textAnchor="middle"
                fill="#FDE68A"
                fontSize="5.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                HBM
              </text>
            </g>
          );
        });
      };

      return (
        <g>
          {/* Silicon interposer bed */}
          <rect
            x={innerX - 2}
            y={innerY - 2}
            width={innerW + 4}
            height={innerH + 4}
            rx="3"
            fill="rgba(245, 158, 11, 0.06)"
            stroke="rgba(245, 158, 11, 0.35)"
            strokeWidth="0.9"
          />
          {renderHbmSide('left', leftStacks)}
          {renderHbmSide('right', rightStacks)}

          {/* Central Systolic Tensor Matrix Core */}
          <rect
            x={matX}
            y={innerY}
            width={matW}
            height={innerH}
            rx="2.5"
            fill="rgba(245, 158, 11, 0.12)"
            stroke={specs.thermalStatus === 'critical' ? '#F87171' : '#F59E0B'}
            strokeWidth="1.2"
          />
          {Array.from({ length: matCols * matRows }).map((_, idx) => {
            const c = idx % matCols;
            const r = Math.floor(idx / matCols);
            return (
              <rect
                key={`tc-${idx}`}
                x={matX + 4 + c * (cellW + mGap)}
                y={innerY + 4 + r * (cellH + mGap)}
                width={cellW}
                height={cellH}
                rx="1"
                fill="rgba(251, 191, 36, 0.32)"
                stroke="#FDE047"
                strokeWidth="0.6"
              />
            );
          })}
          <text
            x={matX + matW / 2}
            y={innerY + innerH - 4}
            textAnchor="middle"
            fill="#FEF08A"
            fontSize="6.4"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {design.tensorCores ?? 160} TENSOR · {design.hbmStacks ?? 4}× HBM
          </text>
        </g>
      );
    }

    // 5B. QUANTUM-HYBRID (2038+): Cryo-qubit resonator rings flanking high-density classical compute core array
    if (topology === 'quantum_hybrid') {
      const qCx = innerX + innerW / 2;
      const qCy = innerY + (innerH - 14) / 2;
      const ringR = Math.min(innerW, innerH) * 0.24;
      const sideW = Math.round(innerW * 0.27);
      const sideH = innerH - 18;
      return (
        <g>
          <rect
            x={innerX}
            y={innerY}
            width={innerW}
            height={innerH}
            rx="3"
            fill="rgba(56, 189, 248, 0.06)"
            stroke="rgba(167, 139, 250, 0.45)"
            strokeWidth="0.9"
          />
          {/* Left & Right Classical Compute Tiles */}
          {[innerX + 2, innerX + innerW - sideW - 2].map((sx, sIdx) => (
            <g key={`qside-${sIdx}`}>
              {Array.from({ length: 4 }).map((_, r) => {
                const tileH = (sideH - 9) / 4;
                const ty = innerY + 2 + r * (tileH + 3);
                return (
                  <rect
                    key={r}
                    x={sx}
                    y={ty}
                    width={sideW}
                    height={tileH}
                    rx="1.5"
                    fill={thermalTheme.coreFill}
                    stroke="#38BDF8"
                    strokeWidth="0.8"
                  />
                );
              })}
            </g>
          ))}
          {/* Central Cryogenic Qubit Resonator Array */}
          <circle
            cx={qCx}
            cy={qCy}
            r={ringR}
            fill="rgba(139, 92, 246, 0.16)"
            stroke="#C084FC"
            strokeWidth="1.2"
          />
          <circle
            cx={qCx}
            cy={qCy}
            r={ringR * 0.62}
            fill="none"
            stroke="#22D3EE"
            strokeWidth="1"
            strokeDasharray="3 2"
          />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const px = qCx + Math.cos(rad) * (ringR * 0.8);
            const py = qCy + Math.sin(rad) * (ringR * 0.8);
            return <circle key={deg} cx={px} cy={py} r="2.1" fill="#E879F9" />;
          })}
          <circle cx={qCx} cy={qCy} r="3.5" fill="#67E8F9" />
          {/* Bottom Cryo-Bus Bar */}
          <rect
            x={innerX + 2}
            y={innerY + innerH - 12}
            width={innerW - 4}
            height={11}
            rx="1.5"
            fill="rgba(139, 92, 246, 0.24)"
            stroke="#C084FC"
            strokeWidth="0.8"
          />
          <text
            x={qCx}
            y={innerY + innerH - 4}
            textAnchor="middle"
            fill="#F5D0FE"
            fontSize="6.2"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            CRYO-QUBIT CO-FABRIC · {design.cores}C
          </text>
        </g>
      );
    }

    // 5C. PHOTONIC INTERCONNECT (2043+): Glowing laser optical waveguide rails + photonic modulator nodes
    if (topology === 'photonic') {
      const rows = 3;
      const cols = 4;
      const gap = 5;
      const busH = 12;
      const areaH = innerH - busH - 5;
      const tileW = (innerW - gap * (cols - 1)) / cols;
      const tileH = (areaH - gap * (rows - 1)) / rows;
      return (
        <g>
          {/* Glowing Cyan & Magenta Optical Waveguide Buses */}
          {Array.from({ length: rows }).map((_, r) => {
            const ly = innerY + r * (tileH + gap) + tileH / 2;
            return (
              <g key={`opt-h-${r}`}>
                <line
                  x1={innerX}
                  y1={ly - 1.5}
                  x2={innerX + innerW}
                  y2={ly - 1.5}
                  stroke="#22D3EE"
                  strokeWidth="1.2"
                  opacity="0.85"
                />
                <line
                  x1={innerX}
                  y1={ly + 1.5}
                  x2={innerX + innerW}
                  y2={ly + 1.5}
                  stroke="#F472B6"
                  strokeWidth="1"
                  opacity="0.7"
                />
              </g>
            );
          })}
          {Array.from({ length: cols }).map((_, c) => {
            const lx = innerX + c * (tileW + gap) + tileW / 2;
            return (
              <line
                key={`opt-v-${c}`}
                x1={lx}
                y1={innerY}
                x2={lx}
                y2={innerY + areaH}
                stroke="#67E8F9"
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity="0.7"
              />
            );
          })}
          {/* Photonic Compute Nodes */}
          {Array.from({ length: rows * cols }).map((_, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const x = innerX + c * (tileW + gap);
            const y = innerY + r * (tileH + gap);
            return (
              <g key={`pnode-${idx}`}>
                <rect
                  x={x}
                  y={y}
                  width={tileW}
                  height={tileH}
                  rx="2.5"
                  fill="rgba(14, 165, 233, 0.22)"
                  stroke="#38BDF8"
                  strokeWidth="0.95"
                />
                <circle
                  cx={x + tileW / 2}
                  cy={y + tileH / 2}
                  r="2.2"
                  fill="#F472B6"
                />
              </g>
            );
          })}
          {/* Bottom Laser Coupler Strip */}
          <rect
            x={innerX}
            y={innerY + innerH - busH}
            width={innerW}
            height={busH}
            rx="1.5"
            fill="rgba(34, 211, 238, 0.18)"
            stroke="#22D3EE"
            strokeWidth="0.85"
          />
          <text
            x={innerX + innerW / 2}
            y={innerY + innerH - 3.5}
            textAnchor="middle"
            fill="#CFFAFE"
            fontSize="6.2"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            PHOTONIC WAVEGUIDE · -35% TDP · {formatCache(design.cacheKb, lang)}
          </text>
        </g>
      );
    }

    // 6. MONOLITHIC CLASSIC (Default): Uniform core grid + shared SRAM cache strip + ISA strip
    const { cols, rows } = getGrid(design.cores);
    const cacheTier = Math.log2(Math.max(4, design.cacheKb));
    const cacheFraction = Math.min(0.36, 0.14 + (cacheTier - 2) * 0.014);
    const cacheH = Math.round(innerH * cacheFraction);
    const isaBarH = design.isaIds.length > 0 ? 12 : 0;
    const gapY = 5;
    const coresAreaH = innerH - cacheH - isaBarH - (isaBarH > 0 ? gapY * 2 : gapY);
    const cellGap = cols >= 8 ? 2.5 : 4;
    const coreW = (innerW - cellGap * (cols - 1)) / cols;
    const coreH = (coresAreaH - cellGap * (rows - 1)) / rows;

    return (
      <g>
        {Array.from({ length: design.cores }).map((_, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const x = innerX + col * (coreW + cellGap);
          const y = innerY + row * (coreH + cellGap);
          return (
            <g key={`core-${idx}`}>
              <rect
                x={x}
                y={y}
                width={coreW}
                height={coreH}
                rx="2"
                fill={thermalTheme.coreFill}
                stroke={thermalTheme.coreStroke}
                strokeWidth="1"
              />
              {coreW > 20 && coreH > 16 && (
                <>
                  <rect
                    x={x + 3}
                    y={y + 3}
                    width={coreW * 0.42}
                    height={Math.max(4, coreH * 0.38)}
                    rx="1"
                    fill="rgba(226, 232, 240, 0.08)"
                  />
                  <line
                    x1={x + 3}
                    y1={y + coreH - 4}
                    x2={x + coreW - 3}
                    y2={y + coreH - 4}
                    stroke={thermalTheme.coreStroke}
                    strokeOpacity="0.45"
                    strokeWidth="0.8"
                  />
                </>
              )}
              {design.cores <= 8 && (
                <text
                  x={x + coreW / 2}
                  y={y + coreH / 2 + 3}
                  textAnchor="middle"
                  fill="#E2E8F0"
                  fontSize={design.cores <= 2 ? '9' : '7.5'}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  C{idx}
                </text>
              )}
            </g>
          );
        })}

        {/* Shared SRAM Cache Strip */}
        <rect
          x={innerX}
          y={innerY + coresAreaH + gapY}
          width={innerW}
          height={cacheH}
          rx="2"
          fill="rgba(16, 185, 129, 0.16)"
          stroke="rgba(52, 211, 153, 0.65)"
          strokeWidth="0.9"
        />
        {Array.from({ length: Math.min(12, Math.max(4, Math.round(cacheTier / 1.4))) }).map(
          (_, i, arr) => {
            const bx = innerX + ((i + 1) * innerW) / (arr.length + 1);
            return (
              <line
                key={`sram-${i}`}
                x1={bx}
                y1={innerY + coresAreaH + gapY + 1}
                x2={bx}
                y2={innerY + coresAreaH + gapY + cacheH - 1}
                stroke="rgba(52, 211, 153, 0.28)"
                strokeWidth="0.7"
              />
            );
          }
        )}
        <text
          x={innerX + innerW / 2}
          y={innerY + coresAreaH + gapY + cacheH / 2 + 3}
          textAnchor="middle"
          fill="#A7F3D0"
          fontSize="7.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          SRAM · {formatCache(design.cacheKb, lang)}
        </text>

        {isaBarH > 0 && (
          <g>
            {design.isaIds.map((isaId, idx) => {
              const segW =
                (innerW - (design.isaIds.length - 1) * 3) / design.isaIds.length;
              const sx = innerX + idx * (segW + 3);
              const sy = innerY + coresAreaH + gapY + cacheH + gapY;
              const shortLabel = isaId.replace('isa_', '').toUpperCase();
              return (
                <g key={isaId}>
                  <rect
                    x={sx}
                    y={sy}
                    width={segW}
                    height={isaBarH}
                    rx="1.5"
                    fill="rgba(56, 189, 248, 0.2)"
                    stroke="rgba(56, 189, 248, 0.6)"
                    strokeWidth="0.7"
                  />
                  <text
                    x={sx + segW / 2}
                    y={sy + 8.5}
                    textAnchor="middle"
                    fill="#BAE6FD"
                    fontSize="6.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </g>
    );
  };

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-slate-800/90 bg-[#080C14]"
      data-testid="die-blueprint"
      data-thermal={specs.thermalStatus}
      data-topology={topology}
      data-class={hwClass}
    >
      {!compact && (
        <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-1.5 truncate text-slate-300 font-medium">
            <span
              className="rounded px-1 py-0.5 text-[9px] font-mono-num font-bold"
              style={{
                backgroundColor: `${classInfo.color}22`,
                color: classInfo.color,
              }}
            >
              {lang === 'ru' ? classInfo.shortRu : classInfo.shortEn}
            </span>
            <span className="font-mono-num text-cyan-300 font-semibold truncate">
              {fullName}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono-num text-slate-400">{formatNodeSize(nodeNm)}</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono-num text-slate-400">
              {formatClock(design.clockMhz, lang)}
            </span>
          </div>
          <div className={`font-mono-num font-semibold shrink-0 ${thermalInfo.colorClass}`}>
            {lang === 'ru' ? thermalInfo.ru : thermalInfo.en} · {specs.tdpWatts}W
          </div>
        </div>
      )}

      <svg
        viewBox="0 0 360 224"
        className="block w-full h-auto select-none"
        role="img"
        aria-label={`${fullName} ${hwClass.toUpperCase()} ${topology} ${formatNodeSize(nodeNm)} silicon die blueprint`}
      >
        <defs>
          <pattern
            id="bpGridSmall"
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 12 0 L 0 0 0 12"
              fill="none"
              stroke="rgba(34,211,238,0.06)"
              strokeWidth="0.6"
            />
          </pattern>
          <radialGradient id="thermalGlowGrad" cx="50%" cy="48%" r="54%">
            <stop offset="0%" stopColor={thermalTheme.glow} stopOpacity="0.46" />
            <stop offset="55%" stopColor={thermalTheme.glow} stopOpacity="0.14" />
            <stop offset="100%" stopColor={thermalTheme.glow} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="substrateGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colorSpec.base} />
            <stop offset="100%" stopColor="#090E18" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="360" height="224" fill="#080C14" />
        <rect x="0" y="0" width="360" height="224" fill="url(#bpGridSmall)" />

        {/* Subtle outer crosshair registration marks */}
        <g stroke="rgba(148,163,184,0.22)" strokeWidth="0.8">
          <path d="M 12 18 L 12 10 L 20 10" fill="none" />
          <path d="M 348 18 L 348 10 L 340 10" fill="none" />
          <path d="M 12 206 L 12 214 L 20 214" fill="none" />
          <path d="M 348 206 L 348 214 L 340 214" fill="none" />
        </g>

        {/* Live Thermal Glow Aura */}
        <ellipse
          cx="180"
          cy="105"
          rx={dieW * 0.68}
          ry={dieH * 0.68}
          fill="url(#thermalGlowGrad)"
          className={thermalTheme.pulse ? 'animate-thermal-pulse' : ''}
        />

        {/* Silicon Die Outer Substrate */}
        <rect
          x={dieX}
          y={dieY}
          width={dieW}
          height={dieH}
          rx="4"
          fill="url(#substrateGrad)"
          stroke={thermalTheme.ringStroke}
          strokeWidth="1.4"
        />

        {/* Orientation Notch (Pin 1 Corner) */}
        <polygon
          points={`${dieX + 2},${dieY + 2} ${dieX + 12},${dieY + 2} ${dieX + 2},${dieY + 12}`}
          fill="#F59E0B"
          opacity="0.82"
        />

        {/* Perimeter I/O Ring & Gold Bond Pads */}
        <g>
          {Array.from({ length: padsPerHorizontal }).map((_, i) => {
            const px =
              dieX + 12 + ((dieW - 24) / Math.max(1, padsPerHorizontal - 1)) * i;
            return (
              <g key={`hpad-${i}`}>
                <rect
                  x={px - 1.8}
                  y={dieY + 2.5}
                  width="3.6"
                  height="5"
                  rx="0.6"
                  fill="#D97706"
                  opacity="0.78"
                />
                <rect
                  x={px - 1.8}
                  y={dieY + dieH - 7.5}
                  width="3.6"
                  height="5"
                  rx="0.6"
                  fill="#D97706"
                  opacity="0.78"
                />
              </g>
            );
          })}
          {Array.from({ length: padsPerVertical }).map((_, i) => {
            const py =
              dieY + 12 + ((dieH - 24) / Math.max(1, padsPerVertical - 1)) * i;
            return (
              <g key={`vpad-${i}`}>
                <rect
                  x={dieX + 2.5}
                  y={py - 1.8}
                  width="5"
                  height="3.6"
                  rx="0.6"
                  fill="#D97706"
                  opacity="0.78"
                />
                <rect
                  x={dieX + dieW - 7.5}
                  y={py - 1.8}
                  width="5"
                  height="3.6"
                  rx="0.6"
                  fill="#D97706"
                  opacity="0.78"
                />
              </g>
            );
          })}
        </g>

        {/* Inner I/O Ring Frame */}
        <rect
          x={innerX - 3}
          y={innerY - 3}
          width={innerW + 6}
          height={innerH + 6}
          rx="2"
          fill="none"
          stroke={colorSpec.accent}
          strokeOpacity="0.28"
          strokeWidth="0.9"
          strokeDasharray="3 2"
        />

        {/* Topology-Specific Die Interior */}
        {renderTopologyInterior()}

        {/* Dimension & Topology Callout Line */}
        <g stroke="rgba(148,163,184,0.38)" strokeWidth="0.7">
          <line x1={dieX} y1={dieY + dieH + 9} x2={dieX + dieW} y2={dieY + dieH + 9} />
          <line x1={dieX} y1={dieY + dieH + 5} x2={dieX} y2={dieY + dieH + 12} />
          <line x1={dieX + dieW} y1={dieY + dieH + 5} x2={dieX + dieW} y2={dieY + dieH + 12} />
        </g>
        <text
          x="180"
          y={Math.min(216, dieY + dieH + 20)}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="7.4"
          fontFamily="JetBrains Mono, monospace"
        >
          {dieSideMm}×{dieSideMm}mm ({specs.dieSizeMm2} mm²) ·{' '}
          {lang === 'ru' ? topoInfo.nameRu : topoInfo.nameEn}
        </text>
      </svg>
    </div>
  );
}
