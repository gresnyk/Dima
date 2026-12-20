import { useEffect, useRef } from 'react';
import { BarChart3, Cpu, Flame, FlaskConical } from 'lucide-react';
import type { FoundryTier, HardwareClass, Language, TabId } from '../game/types';
import type { FacilityTier } from '../game/labTier';
import { formatMoney, UI_STRINGS } from '../game/i18n';

const CLASS_DIORAMA_ACCENT: Record<
  HardwareClass,
  { hex: string; rgba: string; light: string; textClass: string; barClass: string }
> = {
  cpu: {
    hex: '#22D3EE',
    rgba: 'rgba(34, 211, 238, 0.85)',
    light: '#67E8F9',
    textClass: 'text-cyan-300',
    barClass: 'bg-cyan-400',
  },
  gpu: {
    hex: '#84CC16',
    rgba: 'rgba(132, 204, 22, 0.86)',
    light: '#BEF264',
    textClass: 'text-lime-300',
    barClass: 'bg-lime-400',
  },
  soc: {
    hex: '#A78BFA',
    rgba: 'rgba(167, 139, 250, 0.86)',
    light: '#DDD6FE',
    textClass: 'text-violet-300',
    barClass: 'bg-violet-400',
  },
  ai: {
    hex: '#F59E0B',
    rgba: 'rgba(245, 158, 11, 0.88)',
    light: '#FDE047',
    textClass: 'text-amber-300',
    barClass: 'bg-amber-400',
  },
};

interface LabDioramaCanvasProps {
  tier: FacilityTier;
  fabTier?: FoundryTier;
  hasBoomEvent?: boolean;
  hasCrisisEvent?: boolean;
  lang: Language;
  isDeveloping: boolean;
  devClass?: HardwareClass;
  devName?: string;
  devProgress?: number; // 0..1
  devWeeksText?: string;
  isResearching: boolean;
  rdName?: string;
  lastWeeklyProfit: number;
  totalWeek: number;
  playerShare: number;
  isOverheating: boolean;
  onNavigateTab: (tab: TabId) => void;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingCash {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
}

interface DataPacket {
  t: number;
  speed: number;
  lane: number;
}

interface DustMote {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function drawContactShadow(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.56
) {
  c.save();
  c.translate(cx, cy);
  c.scale(1, ry / Math.max(1, rx));
  const g = c.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
  g.addColorStop(0, `rgba(2, 5, 10, ${alpha})`);
  g.addColorStop(0.65, `rgba(2, 5, 10, ${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(2, 5, 10, 0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, rx, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawFloorReflectionGlow(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rgbaInner: string
) {
  c.save();
  const g = c.createRadialGradient(cx, cy, 2, cx, cy, Math.max(w, h));
  g.addColorStop(0, rgbaInner);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function LabDioramaCanvas({
  tier,
  fabTier = 0,
  hasBoomEvent = false,
  hasCrisisEvent = false,
  lang,
  isDeveloping,
  devClass = 'cpu',
  devName,
  devProgress = 0,
  devWeeksText,
  isResearching,
  rdName,
  lastWeeklyProfit,
  totalWeek,
  playerShare,
  isOverheating,
  onNavigateTab,
}: LabDioramaCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const t = UI_STRINGS[lang];
  const tierLabel = t.lab.tiers[tier];
  const devTheme = CLASS_DIORAMA_ACCENT[devClass] ?? CLASS_DIORAMA_ACCENT.cpu;

  const liveRef = useRef({
    tier,
    fabTier,
    hasBoomEvent,
    hasCrisisEvent,
    isDeveloping,
    devClass,
    devProgress,
    isResearching,
    lastWeeklyProfit,
    totalWeek,
    playerShare,
    isOverheating,
  });

  liveRef.current = {
    tier,
    fabTier,
    hasBoomEvent,
    hasCrisisEvent,
    isDeveloping,
    devClass,
    devProgress,
    isResearching,
    lastWeeklyProfit,
    totalWeek,
    playerShare,
    isOverheating,
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = container.clientWidth || 380;
    let height = container.clientHeight || 248;
    let dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        width = rect.width;
        height = rect.height;
        dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Zero-GC pooled particle arrays
    const sparks: Spark[] = [];
    const cashFloats: FloatingCash[] = [];
    const packets: DataPacket[] = [
      { t: 0.05, speed: 0.42, lane: 0 },
      { t: 0.38, speed: 0.42, lane: 0 },
      { t: 0.71, speed: 0.42, lane: 0 },
      { t: 0.2, speed: 0.36, lane: 1 },
      { t: 0.62, speed: 0.36, lane: 1 },
    ];
    const dustMotes: DustMote[] = Array.from({ length: 22 }, (_, i) => ({
      x: ((i * 37) % 100) / 100,
      y: ((i * 53) % 78) / 100 + 0.08,
      vx: (((i % 5) - 2) * 0.0045) + 0.002,
      vy: -0.005 - (i % 4) * 0.0025,
      size: 0.9 + (i % 3) * 0.45,
      phase: i * 1.13,
    }));

    let elapsed = 0;
    let lastTime = performance.now();
    let sparkTimer = 0;
    let lastSeenWeek = liveRef.current.totalWeek;
    let lastCashSpawnTime = -10;
    let rafId = 0;

    const spawnSparks = (
      cx: number,
      cy: number,
      currentTier: FacilityTier,
      devClassKey: HardwareClass
    ) => {
      const clsTheme = CLASS_DIORAMA_ACCENT[devClassKey] ?? CLASS_DIORAMA_ACCENT.cpu;
      for (let i = 0; i < 3; i++) {
        if (sparks.length >= 28) break;
        const angle = -Math.PI * (0.15 + Math.random() * 0.7);
        const speed = 26 + Math.random() * 52;
        sparks.push({
          x: cx + (Math.random() - 0.5) * 22,
          y: cy + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.35,
          color:
            Math.random() > 0.35
              ? clsTheme.hex
              : currentTier >= 3
              ? clsTheme.light
              : '#FBBF24',
        });
      }
    };

    /**
     * Background Automated Cleanroom Fab Bay visible through panoramic observation glass
     * whenever the player owns an In-House Foundry (fabTier 1..4). Strictly zero humans.
     */
    const drawOwnedFabWindow = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      fabTierVal: FoundryTier,
      time: number
    ) => {
      if (fabTierVal <= 0) return;

      const wx = w * 0.31;
      const wy = h * 0.14;
      const ww = w * 0.34;
      const wh = h * 0.28;

      c.save();
      // Deep cleanroom chamber behind reinforced glass
      const bg = c.createLinearGradient(wx, wy, wx, wy + wh);
      if (fabTierVal >= 3) {
        bg.addColorStop(0, '#091829');
        bg.addColorStop(0.55, '#0F233A');
        bg.addColorStop(1, '#08121E');
      } else {
        bg.addColorStop(0, '#1C160A');
        bg.addColorStop(0.55, '#191C26');
        bg.addColorStop(1, '#0E131D');
      }
      c.fillStyle = bg;
      c.beginPath();
      c.roundRect(wx, wy, ww, wh, 4);
      c.fill();

      c.beginPath();
      c.roundRect(wx + 1, wy + 1, ww - 2, wh - 2, 3);
      c.clip();

      // Overhead cleanroom amber/cyan light strip
      const bayLightColor = fabTierVal >= 3 ? '#38BDF8' : '#FBBF24';
      c.fillStyle = bayLightColor;
      c.globalAlpha = 0.72;
      c.fillRect(wx + 10, wy + 3, ww - 20, 2);
      c.globalAlpha = 1;

      const bayCone = c.createRadialGradient(
        wx + ww * 0.5,
        wy + 5,
        2,
        wx + ww * 0.5,
        wy + wh * 0.65,
        ww * 0.55
      );
      bayCone.addColorStop(
        0,
        fabTierVal >= 3 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(251, 191, 36, 0.22)'
      );
      bayCone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = bayCone;
      c.fillRect(wx, wy, ww, wh);

      // Perspective bay floor
      const bayFloorY = wy + wh * 0.76;
      c.fillStyle = 'rgba(15, 23, 42, 0.85)';
      c.fillRect(wx, bayFloorY, ww, wh * 0.24);

      // Automated lithography/wafer bays scaling in count with Fab Tier (1..4)
      const stations = Math.min(4, fabTierVal + 1);
      const spacing = (ww - 20) / stations;
      for (let i = 0; i < stations; i++) {
        const sx = wx + 12 + i * spacing;
        const sw = Math.max(12, spacing - 6);
        const sh = wh * 0.44;
        const sy = bayFloorY - sh + 2;

        c.fillStyle = '#151F30';
        c.strokeStyle = fabTierVal >= 3 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.45)';
        c.lineWidth = 0.9;
        c.fillRect(sx, sy, sw, sh);
        c.strokeRect(sx, sy, sw, sh);

        // Pulsing lithography exposure slit inside each fab tool
        const pulse = 0.45 + 0.5 * Math.sin(time * (3.1 + i * 0.8) + i * 1.4);
        c.fillStyle = fabTierVal >= 3 ? `rgba(103, 232, 249, ${pulse})` : `rgba(251, 191, 36, ${pulse})`;
        c.fillRect(sx + 2.5, sy + 5, sw - 5, 3);

        // Tiny robot gantry dot moving horizontally across tool
        const gx = sx + 3 + (sw - 6) * easeInOutSine((Math.sin(time * 2.2 + i * 2) + 1) / 2);
        c.fillStyle = '#34D399';
        c.fillRect(gx - 1, sy + sh * 0.55, 2, 2);
      }

      // Overhead automated wafer rail inside fab window
      const podPhase = (time * 0.28) % 1;
      const podEase = easeInOutSine(podPhase < 0.5 ? podPhase * 2 : (1 - podPhase) * 2);
      const podX = wx + 12 + (ww - 24) * podEase;
      c.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(wx + 4, wy + 10);
      c.lineTo(wx + ww - 4, wy + 10);
      c.stroke();
      c.fillStyle = bayLightColor;
      c.fillRect(podX - 4, wy + 10, 8, 4.5);

      // Diagonal glass window glare
      c.fillStyle = 'rgba(255, 255, 255, 0.05)';
      c.beginPath();
      c.moveTo(wx, wy);
      c.lineTo(wx + ww * 0.48, wy);
      c.lineTo(wx + ww * 0.18, wy + wh);
      c.lineTo(wx, wy + wh);
      c.closePath();
      c.fill();
      c.restore();

      // Observation window metallic frame + subtle FAB tier tag
      c.save();
      c.strokeStyle = fabTierVal >= 3 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(245, 158, 11, 0.55)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.roundRect(wx, wy, ww, wh, 4);
      c.stroke();

      c.fillStyle = 'rgba(7, 11, 18, 0.88)';
      c.fillRect(wx + ww - 36, wy + 3, 33, 10);
      c.font = '700 7.5px "JetBrains Mono", monospace';
      c.fillStyle = bayLightColor;
      c.textAlign = 'center';
      c.fillText(`FAB T${fabTierVal}`, wx + ww - 19.5, wy + 10.5);
      c.restore();
    };

    const drawRoomBase = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      currentTier: FacilityTier,
      time: number,
      boom: boolean,
      crisis: boolean
    ) => {
      const floorY = h * 0.67;
      const leftWallX = w * 0.08;
      const rightWallX = w * 0.92;

      // Back wall fill gradient per tier
      const wallGrad = c.createLinearGradient(0, 0, 0, floorY);
      if (currentTier === 1) {
        wallGrad.addColorStop(0, '#0C1018');
        wallGrad.addColorStop(1, '#161C28');
      } else if (currentTier === 2) {
        wallGrad.addColorStop(0, '#09111E');
        wallGrad.addColorStop(1, '#111E33');
      } else if (currentTier === 3) {
        wallGrad.addColorStop(0, '#1B160C');
        wallGrad.addColorStop(0.55, '#171923');
        wallGrad.addColorStop(1, '#111926');
      } else {
        wallGrad.addColorStop(0, '#04070F');
        wallGrad.addColorStop(0.6, '#081020');
        wallGrad.addColorStop(1, '#0B172A');
      }
      c.fillStyle = wallGrad;
      c.fillRect(0, 0, w, floorY);

      // Angled 2.5D architectural side walls
      c.fillStyle =
        currentTier === 3
          ? 'rgba(26, 20, 11, 0.78)'
          : currentTier === 4
          ? 'rgba(4, 10, 20, 0.88)'
          : 'rgba(7, 11, 19, 0.72)';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(leftWallX, h * 0.08);
      c.lineTo(leftWallX, floorY);
      c.lineTo(0, h);
      c.closePath();
      c.fill();

      c.beginPath();
      c.moveTo(w, 0);
      c.lineTo(rightWallX, h * 0.08);
      c.lineTo(rightWallX, floorY);
      c.lineTo(w, h);
      c.closePath();
      c.fill();

      // Glossy dark epoxy / obsidian floor gradient
      const floorGrad = c.createLinearGradient(0, floorY, 0, h);
      if (currentTier === 1) {
        floorGrad.addColorStop(0, '#131823');
        floorGrad.addColorStop(0.5, '#0C1019');
        floorGrad.addColorStop(1, '#060910');
      } else if (currentTier === 2) {
        floorGrad.addColorStop(0, '#101B2D');
        floorGrad.addColorStop(0.5, '#0A1220');
        floorGrad.addColorStop(1, '#050911');
      } else if (currentTier === 3) {
        floorGrad.addColorStop(0, '#182230');
        floorGrad.addColorStop(0.5, '#101722');
        floorGrad.addColorStop(1, '#080C14');
      } else {
        floorGrad.addColorStop(0, '#0A1628');
        floorGrad.addColorStop(0.5, '#050C17');
        floorGrad.addColorStop(1, '#02050B');
      }
      c.fillStyle = floorGrad;
      c.beginPath();
      c.moveTo(leftWallX, floorY);
      c.lineTo(rightWallX, floorY);
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.closePath();
      c.fill();

      // Subtle glossy floor reflection sheen strip along back seam
      const sheenGrad = c.createLinearGradient(0, floorY, 0, floorY + 26);
      sheenGrad.addColorStop(
        0,
        currentTier === 3
          ? 'rgba(251, 191, 36, 0.09)'
          : currentTier === 4
          ? 'rgba(34, 211, 238, 0.14)'
          : 'rgba(148, 163, 184, 0.07)'
      );
      sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = sheenGrad;
      c.fillRect(leftWallX, floorY, rightWallX - leftWallX, 26);

      // Wall/floor seams
      c.strokeStyle =
        currentTier === 3
          ? 'rgba(245, 158, 11, 0.25)'
          : currentTier === 4
          ? 'rgba(34, 211, 238, 0.3)'
          : 'rgba(148, 163, 184, 0.18)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(leftWallX, h * 0.08);
      c.lineTo(leftWallX, floorY);
      c.lineTo(rightWallX, floorY);
      c.lineTo(rightWallX, h * 0.08);
      c.stroke();

      // Perspective floor grid lines
      c.strokeStyle =
        currentTier === 1
          ? 'rgba(148, 163, 184, 0.065)'
          : currentTier === 3
          ? 'rgba(251, 191, 36, 0.095)'
          : 'rgba(34, 211, 238, 0.12)';
      c.lineWidth = 0.8;
      for (let i = 1; i <= 4; i++) {
        const py = floorY + ((h - floorY) * i) / 4.5;
        c.beginPath();
        c.moveTo(0, py);
        c.lineTo(w, py);
        c.stroke();
      }
      for (let i = 0; i <= 8; i++) {
        const topX = leftWallX + ((rightWallX - leftWallX) * i) / 8;
        const botX = (w * (i - 0.5)) / 7;
        c.beginPath();
        c.moveTo(topX, floorY);
        c.lineTo(botX, h);
        c.stroke();
      }

      // Volumetric ceiling lighting per tier
      if (currentTier === 2) {
        c.fillStyle = 'rgba(56, 189, 248, 0.65)';
        c.fillRect(w * 0.2, h * 0.04, w * 0.22, 3);
        c.fillRect(w * 0.58, h * 0.04, w * 0.22, 3);
        const glow = c.createRadialGradient(w * 0.5, h * 0.05, 6, w * 0.5, h * 0.42, w * 0.5);
        glow.addColorStop(0, 'rgba(34, 211, 238, 0.16)');
        glow.addColorStop(0.6, 'rgba(34, 211, 238, 0.05)');
        glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
        c.fillStyle = glow;
        c.fillRect(0, 0, w, h);
      } else if (currentTier === 3) {
        for (let i = 0; i < 3; i++) {
          const lx = w * (0.19 + i * 0.24);
          c.fillStyle = 'rgba(251, 191, 36, 0.85)';
          c.fillRect(lx, h * 0.035, w * 0.14, 4);
          const cone = c.createRadialGradient(
            lx + w * 0.07,
            h * 0.06,
            4,
            lx + w * 0.07,
            h * 0.36,
            w * 0.24
          );
          cone.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
          cone.addColorStop(0.65, 'rgba(245, 158, 11, 0.06)');
          cone.addColorStop(1, 'rgba(251, 191, 36, 0)');
          c.fillStyle = cone;
          c.fillRect(0, 0, w, floorY + 12);
        }
      } else if (currentTier === 4) {
        const pulse = 0.55 + 0.35 * Math.sin(time * 2.4);
        c.save();
        c.strokeStyle = `rgba(34, 211, 238, ${0.42 * pulse})`;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(w * 0.2, floorY + 12);
        c.lineTo(w * 0.36, floorY + 12);
        c.lineTo(w * 0.44, floorY + 26);
        c.lineTo(w * 0.56, floorY + 26);
        c.lineTo(w * 0.66, floorY + 12);
        c.lineTo(w * 0.84, floorY + 12);
        c.stroke();

        const holoFloor = c.createRadialGradient(
          w * 0.52,
          floorY + 22,
          4,
          w * 0.52,
          floorY + 22,
          w * 0.3
        );
        holoFloor.addColorStop(0, 'rgba(34, 211, 238, 0.3)');
        holoFloor.addColorStop(0.5, 'rgba(34, 211, 238, 0.09)');
        holoFloor.addColorStop(1, 'rgba(34, 211, 238, 0)');
        c.fillStyle = holoFloor;
        c.fillRect(0, floorY - 12, w, h - floorY + 12);
        c.restore();
      }

      // Market Boom Event: warm golden volumetric ambiance
      if (boom) {
        const boomGlow = c.createRadialGradient(w * 0.5, h * 0.02, 8, w * 0.5, h * 0.32, w * 0.65);
        boomGlow.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
        boomGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.07)');
        boomGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        c.fillStyle = boomGlow;
        c.fillRect(0, 0, w, h);
      }

      // Crisis / Shortage Event: pulsing amber side-pillar warning beacons
      if (crisis) {
        const flash = 0.42 + 0.58 * Math.abs(Math.sin(time * 4.4));
        [w * 0.06, w * 0.94].forEach((bx) => {
          const by = h * 0.32;
          const cg = c.createRadialGradient(bx, by, 1, bx, by, 30);
          cg.addColorStop(0, `rgba(245, 158, 11, ${0.72 * flash})`);
          cg.addColorStop(0.5, `rgba(245, 158, 11, ${0.22 * flash})`);
          cg.addColorStop(1, 'rgba(245, 158, 11, 0)');
          c.fillStyle = cg;
          c.beginPath();
          c.arc(bx, by, 30, 0, Math.PI * 2);
          c.fill();

          c.fillStyle = '#1E293B';
          c.fillRect(bx - 3, by - 4, 6, 8);
          c.fillStyle = flash > 0.55 ? '#FBBF24' : '#92400E';
          c.beginPath();
          c.arc(bx, by, 2.8, 0, Math.PI * 2);
          c.fill();
        });
      }
    };

    const drawMarketWallScreen = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      currentTier: FacilityTier,
      time: number,
      share: number
    ) => {
      const sx = w * 0.69;
      const sy = h * 0.16;
      const sw = w * 0.21;
      const sh = h * 0.26;

      c.save();
      // Wall drop shadow behind screen bezel
      c.fillStyle = 'rgba(0, 0, 0, 0.48)';
      c.beginPath();
      c.roundRect(sx + 2, sy + 3, sw, sh, 4);
      c.fill();

      c.fillStyle = currentTier === 4 ? 'rgba(8, 22, 38, 0.86)' : '#0A0F19';
      c.strokeStyle =
        currentTier === 1
          ? '#475569'
          : currentTier === 3
          ? 'rgba(245, 158, 11, 0.62)'
          : 'rgba(34, 211, 238, 0.6)';
      c.lineWidth = currentTier === 4 ? 1.5 : 2;
      c.beginPath();
      c.roundRect(sx, sy, sw, sh, 4);
      c.fill();
      c.stroke();

      const accent = currentTier === 1 ? '#34D399' : '#22D3EE';
      c.fillStyle = currentTier === 1 ? '#061A13' : '#051523';
      c.fillRect(sx + 3, sy + 3, sw - 6, sh - 6);

      const bars = 5;
      const barW = (sw - 18) / bars;
      for (let i = 0; i < bars; i++) {
        const wave = 0.45 + 0.35 * Math.sin(time * 2.1 + i * 1.15);
        const shareBoost = i === bars - 1 ? Math.min(0.95, 0.25 + share / 100) : wave;
        const bh = Math.max(4, (sh - 20) * shareBoost);
        c.fillStyle = i === bars - 1 ? '#10B981' : accent;
        c.globalAlpha = i === bars - 1 ? 0.95 : 0.58;
        c.fillRect(sx + 6 + i * (barW + 1.5), sy + sh - 7 - bh, barW - 1, bh);
      }
      c.globalAlpha = 1;

      c.strokeStyle = accent;
      c.lineWidth = 1.2;
      c.beginPath();
      for (let x = 0; x <= sw - 10; x += 4) {
        const py =
          sy + 11 + Math.sin(time * 3 + x * 0.18) * 2.5 + Math.cos(x * 0.09) * 1.5;
        if (x === 0) c.moveTo(sx + 5 + x, py);
        else c.lineTo(sx + 5 + x, py);
      }
      c.stroke();

      // Glossy diagonal reflection on screen
      c.fillStyle = 'rgba(255,255,255,0.07)';
      c.beginPath();
      c.moveTo(sx + 3, sy + 3);
      c.lineTo(sx + sw * 0.65, sy + 3);
      c.lineTo(sx + sw * 0.35, sy + sh - 3);
      c.lineTo(sx + 3, sy + sh - 3);
      c.closePath();
      c.fill();
      c.restore();

      // Subtle glossy floor bounce beneath wall monitor
      drawFloorReflectionGlow(
        c,
        sx + sw * 0.5,
        h * 0.72,
        sw * 0.6,
        10,
        currentTier === 1 ? 'rgba(52, 211, 153, 0.11)' : 'rgba(34, 211, 238, 0.12)'
      );
    };

    const drawTier1Garage = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      time: number,
      developing: boolean,
      hasFab: boolean
    ) => {
      const floorY = h * 0.67;

      // Exposed conduit pipe
      c.strokeStyle = 'rgba(100, 116, 139, 0.28)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w * 0.1, h * 0.11);
      c.lineTo(w * 0.65, h * 0.11);
      c.stroke();

      // Pegboard panel only when no Fab observation glass occupies the rear wall
      if (!hasFab) {
        c.fillStyle = '#141923';
        c.strokeStyle = '#283244';
        c.lineWidth = 1;
        c.fillRect(w * 0.35, h * 0.22, w * 0.28, h * 0.22);
        c.strokeRect(w * 0.35, h * 0.22, w * 0.28, h * 0.22);
        c.fillStyle = 'rgba(148, 163, 184, 0.22)';
        for (let px = 0; px < 7; px++) {
          for (let py = 0; py < 4; py++) {
            c.fillRect(w * 0.37 + px * (w * 0.036), h * 0.25 + py * (h * 0.045), 1.5, 1.5);
          }
        }
      }

      // LEFT: Vintage Mainframe Tape Drive Cabinet
      const mx = w * 0.12;
      const my = h * 0.28;
      const mw = w * 0.17;
      const mh = floorY - my + 12;

      // Ambient occlusion contact shadow beneath mainframe
      drawContactShadow(c, mx + mw * 0.5, my + mh + 2, mw * 0.68, 7, 0.68);
      drawFloorReflectionGlow(c, mx + mw * 0.5, my + mh + 10, mw * 0.5, 8, 'rgba(52, 211, 153, 0.1)');

      c.fillStyle = '#1C2331';
      c.strokeStyle = '#334155';
      c.lineWidth = 1.4;
      c.beginPath();
      c.roundRect(mx, my, mw, mh, 3);
      c.fill();
      c.stroke();

      // Top bezel specular highlight
      c.fillStyle = 'rgba(255, 255, 255, 0.06)';
      c.fillRect(mx + 2, my + 1, mw - 4, 2);

      // Spinning tape reels
      c.fillStyle = '#090E17';
      c.fillRect(mx + 5, my + 7, mw - 10, mh * 0.36);
      const reelR = Math.min(mw * 0.18, 11);
      const reelY = my + 7 + mh * 0.18;
      [mx + mw * 0.32, mx + mw * 0.68].forEach((rx, idx) => {
        c.strokeStyle = '#94A3B8';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(rx, reelY, reelR, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = '#334155';
        c.beginPath();
        c.arc(rx, reelY, reelR * 0.45, 0, Math.PI * 2);
        c.fill();
        const rot = time * (idx === 0 ? 1.8 : -1.8);
        c.strokeStyle = '#E2E8F0';
        c.lineWidth = 1.1;
        for (let s = 0; s < 3; s++) {
          const a = rot + (s * Math.PI * 2) / 3;
          c.beginPath();
          c.moveTo(rx, reelY);
          c.lineTo(rx + Math.cos(a) * reelR * 0.85, reelY + Math.sin(a) * reelR * 0.85);
          c.stroke();
        }
      });

      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 5; col++) {
          const on = Math.sin(time * (3.2 + col) + row * 2.1) > -0.1;
          c.fillStyle =
            col === 0
              ? on
                ? '#F59E0B'
                : '#451A03'
              : on
              ? '#34D399'
              : '#064E3B';
          c.fillRect(mx + 8 + col * ((mw - 18) / 5), my + mh * 0.52 + row * 8, 4, 3);
        }
      }
      c.fillStyle = '#0F172A';
      for (let v = 0; v < 4; v++) {
        c.fillRect(mx + 7, my + mh * 0.72 + v * 5, mw - 14, 2);
      }

      // CENTER: Dark Wooden Workbench
      const bx = w * 0.34;
      const by = h * 0.57;
      const bw = w * 0.38;

      // Ambient occlusion shadow under workbench
      drawContactShadow(c, bx + bw * 0.5, by + h * 0.25, bw * 0.58, 9, 0.72);

      // Volumetric warm desk lamp cone
      const lampX = bx + bw * 0.22;
      const lampTopY = by - 40;
      c.save();
      const coneGrad = c.createRadialGradient(
        lampX + 10,
        lampTopY + 8,
        3,
        lampX + 18,
        by + 8,
        bw * 0.48
      );
      coneGrad.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
      coneGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.13)');
      coneGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      c.fillStyle = coneGrad;
      c.beginPath();
      c.moveTo(lampX + 4, lampTopY + 6);
      c.lineTo(lampX + bw * 0.54, by + 18);
      c.lineTo(lampX - bw * 0.22, by + 18);
      c.closePath();
      c.fill();
      c.restore();

      c.fillStyle = '#1E293B';
      c.fillRect(bx + 8, by + 10, 6, h * 0.24);
      c.fillRect(bx + bw - 14, by + 10, 6, h * 0.24);
      c.fillStyle = '#141B26';
      c.fillRect(bx + 12, by + h * 0.16, bw - 24, 5);

      c.fillStyle = '#4E3322';
      c.strokeStyle = '#7C5036';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(bx + 6, by - 5);
      c.lineTo(bx + bw - 6, by - 5);
      c.lineTo(bx + bw, by + 8);
      c.lineTo(bx, by + 8);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = '#311E13';
      c.fillRect(bx, by + 8, bw, 6);

      c.fillStyle = '#0F2922';
      c.strokeStyle = '#10B981';
      c.lineWidth = 0.7;
      c.fillRect(bx + bw * 0.22, by - 2, bw * 0.32, 8);
      c.strokeRect(bx + bw * 0.22, by - 2, bw * 0.32, 8);

      c.fillStyle = '#1E293B';
      c.fillRect(bx + bw * 0.33, by - 1, 16, 5);

      // Articulated desk lamp
      c.strokeStyle = '#64748B';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(bx + 16, by);
      c.lineTo(bx + 10, by - 26);
      c.lineTo(lampX + 6, lampTopY);
      c.stroke();
      c.fillStyle = '#334155';
      c.beginPath();
      c.moveTo(lampX - 2, lampTopY + 8);
      c.lineTo(lampX + 16, lampTopY + 8);
      c.lineTo(lampX + 11, lampTopY - 2);
      c.lineTo(lampX + 3, lampTopY - 2);
      c.closePath();
      c.fill();
      c.fillStyle = '#FEF08A';
      c.fillRect(lampX + 2, lampTopY + 7, 10, 2);

      // Soldering iron station + pulsing amber LED
      const soldX = bx + 22;
      c.fillStyle = '#1E293B';
      c.fillRect(soldX, by - 9, 14, 8);
      const ledBright = 0.6 + 0.4 * Math.sin(time * 4.5);
      c.fillStyle = `rgba(249, 115, 22, ${ledBright})`;
      c.beginPath();
      c.arc(soldX + 4, by - 5, 2, 0, Math.PI * 2);
      c.fill();

      // Retro Green CRT Oscilloscope
      const ox = bx + bw * 0.62;
      const oy = by - 28;
      const ow = bw * 0.33;
      const oh = 26;
      c.fillStyle = '#252E3D';
      c.strokeStyle = '#475569';
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(ox, oy, ow, oh, 3);
      c.fill();
      c.stroke();

      const scrW = ow * 0.66;
      const scrH = oh - 6;
      c.fillStyle = '#041C11';
      c.fillRect(ox + 3, oy + 3, scrW, scrH);

      c.strokeStyle = '#34D399';
      c.lineWidth = 1.3;
      c.beginPath();
      const freq = developing ? 0.42 : 0.25;
      const amp = developing ? scrH * 0.34 : scrH * 0.24;
      for (let x = 0; x <= scrW - 2; x += 2) {
        const wy = oy + 3 + scrH / 2 + Math.sin(x * freq - time * 6.5) * amp;
        if (x === 0) c.moveTo(ox + 4 + x, wy);
        else c.lineTo(ox + 4 + x, wy);
      }
      c.stroke();

      c.fillStyle = '#94A3B8';
      c.beginPath();
      c.arc(ox + scrW + 8, oy + 9, 2.2, 0, Math.PI * 2);
      c.arc(ox + scrW + 8, oy + 17, 2.2, 0, Math.PI * 2);
      c.fill();
    };

    const drawTier2Studio = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      time: number
    ) => {
      const floorY = h * 0.67;

      // LEFT: Tall Server Rack + AO shadow + cyan reflection
      const rx = w * 0.12;
      const ry = h * 0.21;
      const rw = w * 0.16;
      const rh = floorY - ry + 14;

      drawContactShadow(c, rx + rw * 0.5, ry + rh + 2, rw * 0.72, 7.5, 0.7);
      drawFloorReflectionGlow(c, rx + rw * 0.5, ry + rh + 11, rw * 0.65, 9, 'rgba(34, 211, 238, 0.15)');

      c.fillStyle = '#0C1422';
      c.strokeStyle = '#334155';
      c.lineWidth = 1.4;
      c.beginPath();
      c.roundRect(rx, ry, rw, rh, 3);
      c.fill();
      c.stroke();

      for (let blade = 0; blade < 6; blade++) {
        const by = ry + 8 + blade * ((rh - 16) / 6);
        c.fillStyle = '#142033';
        c.fillRect(rx + 4, by, rw - 8, 12);
        for (let led = 0; led < 5; led++) {
          const active = Math.sin(time * (4 + blade * 0.7) + led * 1.9) > -0.2;
          c.fillStyle =
            led === 4
              ? active
                ? '#10B981'
                : '#064E3B'
              : active
              ? '#22D3EE'
              : '#164E63';
          c.fillRect(rx + 7 + led * ((rw - 18) / 5), by + 4, 3.5, 3.5);
        }
      }

      // CENTER: Dual CAD Monitors + Wafer Table + Multi-Jointed Eased Robotic Probe Arm
      const tx = w * 0.34;
      const ty = h * 0.58;
      const tw = w * 0.38;

      drawContactShadow(c, tx + tw * 0.5, ty + h * 0.23, tw * 0.58, 9, 0.72);
      drawFloorReflectionGlow(c, tx + tw * 0.5, ty + h * 0.24, tw * 0.45, 9, 'rgba(34, 211, 238, 0.14)');

      [0, 1].forEach((m) => {
        const mx = tx + 6 + m * (tw * 0.48);
        const my = ty - 42;
        const mw = tw * 0.44;
        const mh = 28;
        c.fillStyle = '#081523';
        c.strokeStyle = '#22D3EE';
        c.lineWidth = 1.2;
        c.beginPath();
        c.roundRect(mx, my, mw, mh, 3);
        c.fill();
        c.stroke();

        c.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        c.lineWidth = 0.7;
        c.strokeRect(mx + 6, my + 5, mw - 12, mh - 10);
        c.fillStyle = 'rgba(34, 211, 238, 0.24)';
        const pulseW = (mw - 18) * (0.4 + 0.16 * Math.sin(time * 2 + m));
        c.fillRect(mx + 9, my + 8, pulseW, mh - 16);

        c.fillStyle = '#334155';
        c.fillRect(mx + mw / 2 - 2, my + mh, 4, 10);
      });

      c.fillStyle = '#1E293B';
      c.fillRect(tx + 8, ty + 10, 6, h * 0.22);
      c.fillRect(tx + tw - 14, ty + 10, 6, h * 0.22);

      c.fillStyle = '#1E2D42';
      c.strokeStyle = '#38BDF8';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(tx + 6, ty - 6);
      c.lineTo(tx + tw - 6, ty - 6);
      c.lineTo(tx + tw, ty + 8);
      c.lineTo(tx, ty + 8);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#0F172A';
      c.fillRect(tx, ty + 8, tw, 5);

      // Silicon Wafer on chuck
      const wx = tx + tw * 0.5;
      const wy = ty + 1;
      c.fillStyle = '#0E7490';
      c.strokeStyle = '#67E8F9';
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(wx, wy, 20, 6.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      // Smoothly eased multi-jointed robotic probe arm (shoulder -> elbow -> wrist -> laser tip)
      const baseX = tx + tw * 0.18;
      const baseY = ty - 2;
      const cyc = (time * 0.42) % 1;
      const easedScan = easeInOutSine(cyc < 0.5 ? cyc * 2 : (1 - cyc) * 2) * 2 - 1;
      const scanX = wx + easedScan * 14;
      const scanY = wy - 2 + Math.cos(time * 3.2) * 1.4;
      const elbowX = (baseX + scanX) * 0.46 - 7;
      const elbowY = ty - 29 + Math.sin(time * 1.8) * 1.8;
      const wristX = scanX - 3;
      const wristY = scanY - 10;

      c.strokeStyle = '#94A3B8';
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(baseX, baseY);
      c.lineTo(elbowX, elbowY);
      c.lineTo(wristX, wristY);
      c.stroke();

      c.fillStyle = '#22D3EE';
      [
        [baseX, baseY],
        [elbowX, elbowY],
        [wristX, wristY],
      ].forEach(([jx, jy]) => {
        c.beginPath();
        c.arc(jx, jy, 2.7, 0, Math.PI * 2);
        c.fill();
      });

      c.strokeStyle = '#E2E8F0';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(wristX, wristY);
      c.lineTo(scanX, scanY);
      c.stroke();

      // Probe tip laser glow
      const tipGlow = c.createRadialGradient(scanX, scanY, 0.5, scanX, scanY, 7);
      tipGlow.addColorStop(0, '#E0F2FE');
      tipGlow.addColorStop(0.45, 'rgba(34, 211, 238, 0.75)');
      tipGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      c.fillStyle = tipGlow;
      c.beginPath();
      c.arc(scanX, scanY, 7, 0, Math.PI * 2);
      c.fill();
    };

    const drawTier3Cleanroom = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      time: number,
      developing: boolean
    ) => {
      const floorY = h * 0.67;

      // Overhead automated ceiling rail + smoothly eased FOUP wafer-carrier pods
      const railY = h * 0.115;
      c.strokeStyle = '#64748B';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(w * 0.08, railY);
      c.lineTo(w * 0.92, railY);
      c.stroke();

      [0, 1].forEach((idx) => {
        const phase = (time * 0.16 + idx * 0.5) % 1;
        const pingPong = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
        const eased = easeInOutSine(pingPong);
        const px = w * (0.14 + eased * 0.7);
        c.fillStyle = '#1E293B';
        c.strokeStyle = idx === 0 ? '#F59E0B' : '#22D3EE';
        c.lineWidth = 1.1;
        c.beginPath();
        c.roundRect(px - 11, railY + 2, 22, 13, 3);
        c.fill();
        c.stroke();
        c.fillStyle = idx === 0 ? '#FBBF24' : '#34D399';
        c.fillRect(px - 5, railY + 6, 10, 3);
      });

      // LEFT: Cleanroom Telemetry Cabinet + AO shadow
      const rx = w * 0.11;
      const ry = h * 0.26;
      const rw = w * 0.17;
      const rh = floorY - ry + 14;
      drawContactShadow(c, rx + rw * 0.5, ry + rh + 2, rw * 0.7, 7.5, 0.68);

      c.fillStyle = '#161D29';
      c.strokeStyle = 'rgba(251, 191, 36, 0.52)';
      c.lineWidth = 1.3;
      c.beginPath();
      c.roundRect(rx, ry, rw, rh, 4);
      c.fill();
      c.stroke();

      for (let i = 0; i < 4; i++) {
        const gy = ry + 12 + i * 20;
        c.fillStyle = '#0A1018';
        c.fillRect(rx + 6, gy, rw - 12, 12);
        const barFrac = 0.4 + 0.45 * Math.abs(Math.sin(time * 1.4 + i * 1.3));
        c.fillStyle = i % 2 === 0 ? '#F59E0B' : '#22D3EE';
        c.fillRect(rx + 8, gy + 3, (rw - 16) * barFrac, 6);
      }

      // CENTER: EUV/UV Photolithography Scanner Machine + AO shadow + glossy reflection
      const cx = w * 0.51;
      const baseY = floorY + 14;
      const mw = w * 0.32;
      const mh = h * 0.44;
      const leftX = cx - mw / 2;
      const topY = baseY - mh;

      drawContactShadow(c, cx, baseY + 3, mw * 0.64, 9.5, 0.74);
      drawFloorReflectionGlow(c, cx, baseY + 12, mw * 0.52, 10, 'rgba(34, 211, 238, 0.18)');

      c.fillStyle = '#182130';
      c.strokeStyle = '#64748B';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(leftX, topY, mw, mh, 6);
      c.fill();
      c.stroke();

      c.fillStyle = '#F59E0B';
      c.fillRect(leftX + 6, topY + 3, mw - 12, 3);

      const winX = leftX + 10;
      const winY = topY + 14;
      const winW = mw - 20;
      const winH = mh * 0.58;
      c.fillStyle = '#070D17';
      c.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      c.lineWidth = 1;
      c.fillRect(winX, winY, winW, winH);
      c.strokeRect(winX, winY, winW, winH);

      c.fillStyle = '#334155';
      c.fillRect(cx - 16, winY + 2, 32, 11);
      c.fillStyle = '#22D3EE';
      c.fillRect(cx - 10, winY + 13, 20, 3);

      const waferY = winY + winH - 12;
      c.save();
      c.fillStyle = '#0F4C5C';
      c.strokeStyle = '#67E8F9';
      c.lineWidth = 1.1;
      c.beginPath();
      c.ellipse(cx, waferY, 24, 6.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      const glintX = cx + Math.cos(time * 2.2) * 14;
      c.fillStyle = 'rgba(255, 255, 255, 0.5)';
      c.fillRect(glintX - 4, waferY - 2, 8, 3);
      c.restore();

      // Volumetric laser cone & pulsing EUV beam
      const laserX = cx + Math.sin(time * (developing ? 5.2 : 2.6)) * 16;
      const laserAlpha = (developing ? 0.9 : 0.55) + 0.15 * Math.sin(time * 12);
      c.save();
      const beamGrad = c.createLinearGradient(cx, winY + 16, laserX, waferY);
      beamGrad.addColorStop(0, `rgba(186, 230, 253, ${laserAlpha})`);
      beamGrad.addColorStop(1, `rgba(34, 211, 238, ${laserAlpha * 0.9})`);
      c.strokeStyle = beamGrad;
      c.lineWidth = developing ? 3.2 : 2.1;
      c.beginPath();
      c.moveTo(cx, winY + 16);
      c.lineTo(laserX, waferY);
      c.stroke();

      const impact = c.createRadialGradient(laserX, waferY, 1, laserX, waferY, 14);
      impact.addColorStop(0, 'rgba(224, 242, 254, 0.98)');
      impact.addColorStop(0.5, 'rgba(34, 211, 238, 0.45)');
      impact.addColorStop(1, 'rgba(34, 211, 238, 0)');
      c.fillStyle = impact;
      c.beginPath();
      c.arc(laserX, waferY, 14, 0, Math.PI * 2);
      c.fill();
      c.restore();

      c.fillStyle = '#0F172A';
      c.fillRect(leftX + 10, winY + winH + 7, mw - 20, mh * 0.18);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i < 4 ? '#10B981' : '#F59E0B';
        c.fillRect(leftX + 16 + i * 11, winY + winH + 12, 5, 4);
      }
    };

    const drawTier4Megacampus = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      time: number,
      developing: boolean
    ) => {
      const floorY = h * 0.67;

      // LEFT: Twin Liquid-Cooled Obsidian Server Towers + AO shadows + cyan floor bounce
      [0, 1].forEach((idx) => {
        const tx = w * (0.1 + idx * 0.1);
        const ty = h * (0.18 + idx * 0.04);
        const tw = w * 0.085;
        const th = floorY - ty + 14;

        drawContactShadow(c, tx + tw * 0.5, ty + th + 2, tw * 0.78, 6, 0.75);
        drawFloorReflectionGlow(c, tx + tw * 0.5, ty + th + 9, tw * 0.8, 7, 'rgba(34, 211, 238, 0.18)');

        c.fillStyle = '#070D19';
        c.strokeStyle = 'rgba(34, 211, 238, 0.5)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.roundRect(tx, ty, tw, th, 3);
        c.fill();
        c.stroke();

        const tubeX = tx + tw * 0.3;
        c.fillStyle = 'rgba(34, 211, 238, 0.2)';
        c.fillRect(tubeX, ty + 8, 5, th - 16);
        const bubbleY = ty + th - 12 - ((time * 32 + idx * 35) % (th - 24));
        c.fillStyle = '#67E8F9';
        c.beginPath();
        c.arc(tubeX + 2.5, bubbleY, 2.2, 0, Math.PI * 2);
        c.fill();

        for (let r = 0; r < 8; r++) {
          const lit = Math.sin(time * 5 + r * 0.9 + idx * 2) > -0.1;
          c.fillStyle = lit ? '#22D3EE' : '#0E2A3B';
          c.fillRect(tx + tw * 0.62, ty + 10 + r * ((th - 22) / 8), 5, 2.5);
        }
      });

      // CENTER: Quantum Pedestal + True Perspective-Projected 3D Wireframe Holographic Processor Cube/Die
      const cx = w * 0.52;
      const pedY = floorY + 12;

      drawContactShadow(c, cx, pedY + 5, 48, 12, 0.75);

      c.fillStyle = '#0B1626';
      c.strokeStyle = '#22D3EE';
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(cx, pedY, 39, 11.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = 'rgba(34, 211, 238, 0.45)';
      c.beginPath();
      c.ellipse(cx, pedY - 1, 22, 6, 0, 0, Math.PI * 2);
      c.fill();

      // Volumetric holographic beam cone
      const cone = c.createRadialGradient(cx, pedY - 2, 6, cx, h * 0.4, 72);
      cone.addColorStop(0, 'rgba(34, 211, 238, 0.36)');
      cone.addColorStop(0.55, 'rgba(56, 189, 248, 0.13)');
      cone.addColorStop(1, 'rgba(34, 211, 238, 0)');
      c.fillStyle = cone;
      c.beginPath();
      c.moveTo(cx - 22, pedY - 2);
      c.lineTo(cx + 22, pedY - 2);
      c.lineTo(cx + 56, h * 0.18);
      c.lineTo(cx - 56, h * 0.18);
      c.closePath();
      c.fill();

      // True mathematical 3D perspective projection for rotating processor cube & inner silicon die
      const holoY = h * 0.41 + Math.sin(time * 2.1) * 4.5;
      const rotY = time * (developing ? 1.55 : 0.82);
      const rotX = 0.52 + Math.sin(time * 0.7) * 0.14;
      const focal = 160;

      const project3D = (vx: number, vy: number, vz: number) => {
        // Rotate around Y axis
        const x1 = vx * Math.cos(rotY) - vz * Math.sin(rotY);
        const z1 = vx * Math.sin(rotY) + vz * Math.cos(rotY);
        // Rotate around X axis
        const y2 = vy * Math.cos(rotX) - z1 * Math.sin(rotX);
        const z2 = vy * Math.sin(rotX) + z1 * Math.cos(rotX);
        // Perspective divide
        const scale = focal / (focal + z2 + 30);
        return { x: cx + x1 * scale, y: holoY + y2 * scale, z: z2 };
      };

      const cubeHalf = 22;
      const cubeVerts = [
        project3D(-cubeHalf, -cubeHalf * 0.62, -cubeHalf),
        project3D(cubeHalf, -cubeHalf * 0.62, -cubeHalf),
        project3D(cubeHalf, -cubeHalf * 0.62, cubeHalf),
        project3D(-cubeHalf, -cubeHalf * 0.62, cubeHalf),
        project3D(-cubeHalf, cubeHalf * 0.62, -cubeHalf),
        project3D(cubeHalf, cubeHalf * 0.62, -cubeHalf),
        project3D(cubeHalf, cubeHalf * 0.62, cubeHalf),
        project3D(-cubeHalf, cubeHalf * 0.62, cubeHalf),
      ];

      const cubeEdges: [number, number][] = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7],
      ];

      c.save();
      // Subtle translucent top face of holographic cube
      c.fillStyle = 'rgba(34, 211, 238, 0.12)';
      c.beginPath();
      [0, 1, 2, 3].forEach((vi, i) => {
        const p = cubeVerts[vi];
        if (i === 0) c.moveTo(p.x, p.y);
        else c.lineTo(p.x, p.y);
      });
      c.closePath();
      c.fill();

      // Depth-shaded wireframe edges
      for (const [a, b] of cubeEdges) {
        const pa = cubeVerts[a];
        const pb = cubeVerts[b];
        const avgZ = (pa.z + pb.z) * 0.5;
        const alpha = Math.max(0.28, Math.min(0.95, 0.72 - avgZ / 60));
        c.strokeStyle = `rgba(103, 232, 249, ${alpha})`;
        c.lineWidth = avgZ < 0 ? 1.5 : 0.95;
        c.beginPath();
        c.moveTo(pa.x, pa.y);
        c.lineTo(pb.x, pb.y);
        c.stroke();
      }

      // Glowing wireframe vertex nodes
      for (const p of cubeVerts) {
        c.fillStyle = p.z < 0 ? '#E0F2FE' : 'rgba(56, 189, 248, 0.6)';
        c.beginPath();
        c.arc(p.x, p.y, p.z < 0 ? 1.8 : 1.2, 0, Math.PI * 2);
        c.fill();
      }

      // Inner pulsing 3D holographic processor die core
      const coreScale = 0.5 + 0.06 * Math.sin(time * 4.2);
      const ch = cubeHalf * coreScale;
      const coreTop = [
        project3D(-ch, -3.5, -ch),
        project3D(ch, -3.5, -ch),
        project3D(ch, -3.5, ch),
        project3D(-ch, -3.5, ch),
      ];
      const holoAccent = developing
        ? (CLASS_DIORAMA_ACCENT[liveRef.current.devClass] ?? CLASS_DIORAMA_ACCENT.cpu)
        : null;
      const coreGlow = c.createRadialGradient(cx, holoY, 1, cx, holoY, 20);
      coreGlow.addColorStop(0, holoAccent ? `${holoAccent.hex}99` : 'rgba(52, 211, 153, 0.72)');
      coreGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = coreGlow;
      c.beginPath();
      c.arc(cx, holoY, 20, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = holoAccent ? `${holoAccent.hex}66` : 'rgba(16, 185, 129, 0.38)';
      c.strokeStyle = holoAccent ? holoAccent.light : '#34D399';
      c.lineWidth = 1.25;
      c.beginPath();
      coreTop.forEach((p, i) => (i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
      c.closePath();
      c.fill();
      c.stroke();

      // Orbiting quantum data motes
      for (let m = 0; m < 4; m++) {
        const a = time * 2.1 + (m * Math.PI) / 2;
        const mx = cx + Math.cos(a) * 44;
        const my = holoY + Math.sin(a) * 14;
        c.fillStyle = m % 2 === 0 ? '#67E8F9' : '#34D399';
        c.beginPath();
        c.arc(mx, my, 2, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    const drawDustMotes = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      dt: number,
      time: number,
      currentTier: FacilityTier,
      boom: boolean
    ) => {
      c.save();
      const warmTint = boom || currentTier === 1 || currentTier === 3;
      for (const m of dustMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < 0.05) m.x = 0.95;
        if (m.x > 0.95) m.x = 0.05;
        if (m.y < 0.06) m.y = 0.86;
        const alpha = (0.14 + 0.22 * (0.5 + 0.5 * Math.sin(time * 1.9 + m.phase))) * (boom ? 1.45 : 1);
        c.fillStyle = warmTint
          ? `rgba(253, 224, 71, ${Math.min(0.65, alpha)})`
          : `rgba(125, 211, 252, ${Math.min(0.6, alpha)})`;
        c.beginPath();
        c.arc(m.x * w, m.y * h, m.size, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    const drawReactiveOverlays = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      dt: number,
      time: number
    ) => {
      const state = liveRef.current;
      const floorY = h * 0.67;

      if (state.isResearching) {
        c.save();
        c.strokeStyle = 'rgba(34, 211, 238, 0.38)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(w * 0.82, floorY + 24);
        c.lineTo(w * 0.48, floorY + 24);
        c.lineTo(w * 0.22, floorY + 14);
        c.stroke();

        for (const p of packets) {
          p.t = (p.t + dt * p.speed) % 1;
          const startX = p.lane === 0 ? w * 0.82 : w * 0.56;
          const endX = w * 0.2;
          const px = startX + (endX - startX) * p.t;
          const py =
            p.t < 0.6
              ? floorY + 24 + p.lane * 8
              : floorY + 24 + p.lane * 8 - ((p.t - 0.6) / 0.4) * (10 + p.lane * 8);

          const glow = c.createRadialGradient(px, py, 0.5, px, py, 7.5);
          glow.addColorStop(0, '#E0F2FE');
          glow.addColorStop(0.4, '#22D3EE');
          glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
          c.fillStyle = glow;
          c.beginPath();
          c.arc(px, py, 7.5, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      if (state.isDeveloping) {
        const clsAccent = CLASS_DIORAMA_ACCENT[state.devClass] ?? CLASS_DIORAMA_ACCENT.cpu;
        const cx = w * 0.52;
        const targetY =
          state.tier === 4 ? h * 0.43 : state.tier === 3 ? h * 0.52 : h * 0.57;

        const scanOffset = Math.sin(time * 4.2) * 24;
        c.save();
        c.strokeStyle = clsAccent.rgba;
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(cx + scanOffset, targetY - 34);
        c.lineTo(cx + scanOffset, targetY + 4);
        c.stroke();

        const barGrad = c.createLinearGradient(cx - 28, targetY, cx + 28, targetY);
        barGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        barGrad.addColorStop(0.5, clsAccent.light);
        barGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.strokeStyle = barGrad;
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(cx - 28, targetY);
        c.lineTo(cx + 28, targetY);
        c.stroke();
        c.restore();

        sparkTimer += dt;
        if (sparkTimer >= 0.14) {
          sparkTimer = 0;
          spawnSparks(cx + scanOffset * 0.5, targetY, state.tier, state.devClass);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 120 * dt;
        const alpha = 1 - sp.life / sp.maxLife;
        c.fillStyle = sp.color;
        c.globalAlpha = alpha;
        c.fillRect(sp.x, sp.y, 2.2, 2.2);
      }
      c.globalAlpha = 1;

      if (state.isOverheating) {
        const bx = w * 0.65;
        const by = h * 0.14;
        const flash = 0.5 + 0.5 * Math.sin(time * 7.5);
        c.save();
        const warnGlow = c.createRadialGradient(bx, by, 1, bx, by, 26);
        warnGlow.addColorStop(0, `rgba(239, 68, 68, ${0.88 * flash})`);
        warnGlow.addColorStop(0.5, `rgba(245, 158, 11, ${0.35 * flash})`);
        warnGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        c.fillStyle = warnGlow;
        c.beginPath();
        c.arc(bx, by, 26, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = '#1E293B';
        c.fillRect(bx - 5, by + 3, 10, 4);
        c.fillStyle = flash > 0.45 ? '#EF4444' : '#991B1B';
        c.beginPath();
        c.arc(bx, by + 2, 4.2, Math.PI, 0);
        c.fill();
        c.restore();
      }

      if (state.totalWeek !== lastSeenWeek) {
        lastSeenWeek = state.totalWeek;
        if (
          state.lastWeeklyProfit > 0 &&
          time - lastCashSpawnTime >= 0.45 &&
          cashFloats.length < 4
        ) {
          lastCashSpawnTime = time;
          cashFloats.push({
            x: w * (0.76 + (Math.random() - 0.5) * 0.08),
            y: h * 0.56,
            vy: -24,
            life: 0,
            maxLife: 1.45,
            text: `+${formatMoney(state.lastWeeklyProfit, true)}`,
          });
        }
      }

      for (let i = cashFloats.length - 1; i >= 0; i--) {
        const cf = cashFloats[i];
        cf.life += dt;
        if (cf.life >= cf.maxLife) {
          cashFloats.splice(i, 1);
          continue;
        }
        cf.y += cf.vy * dt;
        const alpha =
          cf.life < 0.2
            ? cf.life / 0.2
            : Math.max(0, 1 - (cf.life - 0.55) / (cf.maxLife - 0.55));
        c.save();
        c.globalAlpha = alpha;
        c.font = '700 11px "JetBrains Mono", monospace';
        c.textAlign = 'center';
        c.fillStyle = '#04120B';
        c.fillText(cf.text, cf.x + 1, cf.y + 1);
        c.fillStyle = '#34D399';
        c.fillText(cf.text, cf.x, cf.y);
        c.restore();
      }
    };

    const renderFrame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = prefersReducedMotion ? 0 : Math.min(Math.max(rawDt, 0), 0.05);
      elapsed += dt;

      const state = liveRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      drawRoomBase(
        ctx,
        width,
        height,
        state.tier,
        elapsed,
        state.hasBoomEvent,
        state.hasCrisisEvent
      );
      drawOwnedFabWindow(ctx, width, height, state.fabTier, elapsed);
      drawMarketWallScreen(
        ctx,
        width,
        height,
        state.tier,
        elapsed,
        state.playerShare
      );

      if (state.tier === 1) {
        drawTier1Garage(ctx, width, height, elapsed, state.isDeveloping, state.fabTier > 0);
      } else if (state.tier === 2) {
        drawTier2Studio(ctx, width, height, elapsed);
      } else if (state.tier === 3) {
        drawTier3Cleanroom(ctx, width, height, elapsed, state.isDeveloping);
      } else {
        drawTier4Megacampus(ctx, width, height, elapsed, state.isDeveloping);
      }

      drawDustMotes(ctx, width, height, dt, elapsed, state.tier, state.hasBoomEvent);
      drawReactiveOverlays(ctx, width, height, dt, elapsed);

      // Subtle dark vignette framing
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.24,
        width * 0.5,
        height * 0.5,
        width * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,5,10,0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      // Diagonal top glass sheen
      const glass = ctx.createLinearGradient(0, 0, width * 0.42, height * 0.42);
      glass.addColorStop(0, 'rgba(255,255,255,0.06)');
      glass.addColorStop(0.45, 'rgba(255,255,255,0.012)');
      glass.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glass;
      ctx.fillRect(0, 0, width, height);

      // Subtle metallic camera-feed viewfinder corner ticks
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.2;
      const m = 6;
      const tick = 9;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(m, m + tick); ctx.lineTo(m, m); ctx.lineTo(m + tick, m);
      // Top-right
      ctx.moveTo(width - m - tick, m); ctx.lineTo(width - m, m); ctx.lineTo(width - m, m + tick);
      // Bottom-left
      ctx.moveTo(m, height - m - tick); ctx.lineTo(m, height - m); ctx.lineTo(m + tick, height - m);
      // Bottom-right
      ctx.moveTo(width - m - tick, height - m); ctx.lineTo(width - m, height - m); ctx.lineTo(width - m, height - m - tick);
      ctx.stroke();

      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <section
      ref={containerRef}
      data-testid="lab-diorama-viewport"
      data-tier={tier}
      data-fab-tier={fabTier}
      aria-label={tierLabel}
      className="relative w-full h-[248px] rounded-xl border border-slate-700/85 border-t-slate-400/50 bg-[#060911] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_12px_30px_rgba(0,0,0,0.72)] select-none"
    >
      {/* Live 60fps High-DPI 2D Diorama Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="lab-diorama-canvas"
        className="block w-full h-full"
      />

      {/* Ultra-subtle glass scanlines overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.4) 0px, rgba(255,255,255,0.4) 1px, transparent 1px, transparent 3px)',
        }}
        aria-hidden="true"
      />

      {/* Top-left Facility Tier Badge */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5 max-w-[72%]">
        <span
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-600/65 bg-[#060A12]/92 px-2 py-1 text-[10px] font-mono-num font-bold tracking-wide text-slate-100 shadow-md"
          data-testid="lab-tier-badge"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              tier === 4
                ? 'bg-cyan-400 shadow-[0_0_6px_#22D3EE]'
                : tier === 3
                ? 'bg-amber-400 shadow-[0_0_6px_#F59E0B]'
                : tier === 2
                ? 'bg-emerald-400 shadow-[0_0_6px_#10B981]'
                : 'bg-emerald-300 shadow-[0_0_5px_#6EE7B7]'
            }`}
            aria-hidden="true"
          />
          <span>{tierLabel}</span>
        </span>

        {fabTier > 0 && (
          <span
            data-testid="lab-fab-badge"
            className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-950/85 px-1.5 py-1 text-[9.5px] font-mono-num font-bold text-amber-200 shadow-md"
          >
            FAB T{fabTier}
          </span>
        )}

        {isOverheating && (
          <span className="inline-flex items-center gap-1 rounded-md border border-red-500/60 bg-red-950/90 px-1.5 py-1 text-[10px] font-mono-num font-bold text-red-300 animate-thermal-pulse">
            <Flame className="h-3 w-3 text-red-400" />
            <span>{t.lab.thermalAlert}</span>
          </span>
        )}
      </div>

      {/* Interactive Hotspot 1: Mainframe / Server Rack -> R&D Tab */}
      <button
        type="button"
        onClick={() => onNavigateTab('rd')}
        aria-label={t.lab.hotspots.rd}
        data-testid="hotspot-rd"
        className="group absolute left-[12%] bottom-[22%] flex flex-col items-center gap-0.5 active:scale-95 transition-transform focus:outline-none"
      >
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg border shadow-lg transition-colors ${
            isResearching
              ? 'border-emerald-400 bg-emerald-950/90 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
              : 'border-cyan-400/55 bg-[#0A1322]/90 text-cyan-300 group-hover:border-cyan-300'
          }`}
        >
          <FlaskConical className="h-4 w-4" />
        </span>
        <span className="rounded bg-[#070B12]/90 px-1.5 py-0.5 text-[9px] font-mono-num font-semibold text-slate-200 border border-slate-700/70 whitespace-nowrap">
          {t.tabs.rd}
        </span>
      </button>

      {/* Interactive Hotspot 2: Workbench / Lithography / Holo Core -> Chip Designer Tab */}
      <button
        type="button"
        onClick={() => onNavigateTab('designer')}
        aria-label={t.lab.hotspots.designer}
        data-testid="hotspot-designer"
        className="group absolute left-[52%] -translate-x-1/2 bottom-[20%] flex flex-col items-center gap-0.5 active:scale-95 transition-transform focus:outline-none"
      >
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-lg border shadow-lg transition-colors ${
            isDeveloping
              ? 'border-amber-400 bg-amber-950/90 text-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.45)]'
              : 'border-cyan-400/65 bg-[#0A1322]/90 text-cyan-300 group-hover:border-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.28)]'
          }`}
        >
          <Cpu className="h-4 w-4" />
        </span>
        <span className="rounded bg-[#070B12]/90 px-1.5 py-0.5 text-[9px] font-mono-num font-semibold text-slate-100 border border-slate-700/70 whitespace-nowrap">
          {t.tabs.designer}
        </span>
      </button>

      {/* Interactive Hotspot 3: Wall Market Ticker Screen -> Market Tab */}
      <button
        type="button"
        onClick={() => onNavigateTab('market')}
        aria-label={t.lab.hotspots.market}
        data-testid="hotspot-market"
        className="group absolute right-[8%] top-[16%] flex flex-col items-center gap-0.5 active:scale-95 transition-transform focus:outline-none"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/55 bg-[#0A151E]/90 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.28)] group-hover:border-emerald-300 transition-colors">
          <BarChart3 className="h-4 w-4" />
        </span>
        <span className="rounded bg-[#070B12]/90 px-1.5 py-0.5 text-[9px] font-mono-num font-semibold text-slate-200 border border-slate-700/70 whitespace-nowrap">
          {t.tabs.market}
        </span>
      </button>

      {/* Sleek Live Activity Progress Overlay */}
      {((isDeveloping && devName) || (isResearching && rdName)) && (
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2 rounded-md border border-slate-700/80 bg-[#060A12]/94 px-2.5 py-1.5">
          {isDeveloping && devName ? (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className={`text-[10px] font-mono-num font-bold truncate ${devTheme.textClass}`}>
                {t.lab.devActive}: {devName}
              </span>
              <div className="h-1.5 flex-1 min-w-[44px] rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${devTheme.barClass}`}
                  style={{ width: `${Math.max(4, Math.round(devProgress * 100))}%` }}
                />
              </div>
              {devWeeksText && (
                <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                  {devWeeksText}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34D399] shrink-0" />
              <span className="text-[10px] font-mono-num font-semibold text-emerald-300 truncate">
                {t.lab.rdActive}: {rdName}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
