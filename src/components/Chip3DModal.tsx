import { useEffect, useId, useRef, useState } from 'react';
import { Box, Cpu, RotateCw, Sparkles, X } from 'lucide-react';
import {
  CLASS_LABELS,
  formatClock,
  formatMoney,
  formatNodeSize,
  formatNumber,
  UI_STRINGS,
} from '../game/i18n';
import { getChipPackageEra } from '../game/labTier';
import { playTick } from '../game/soundEngine';
import { COLORWAY_BY_ID, TOPOLOGY_INFO } from '../game/techData';
import type { Chip3DTarget, Language } from '../game/types';

interface Chip3DModalProps {
  target: Chip3DTarget | null;
  lang: Language;
  onClose: () => void;
}

type ContactStyle = 'pga' | 'lga' | 'bga';

function getContactStyle(target: Chip3DTarget): ContactStyle {
  if (target.hardwareClass === 'gpu' || target.hardwareClass === 'soc') {
    return 'bga';
  }
  if (target.hardwareClass === 'cpu' && target.nodeNm >= 180) {
    return 'pga';
  }
  return 'lga';
}

function getDimensions(target: Chip3DTarget): {
  w: number;
  h: number;
  depth: number;
} {
  if (target.hardwareClass === 'ai') {
    return { w: 224, h: 184, depth: 16 };
  }
  if (target.hardwareClass === 'gpu') {
    return { w: 214, h: 194, depth: 14 };
  }
  if (target.hardwareClass === 'soc') {
    return { w: 178, h: 178, depth: 12 };
  }
  const era = getChipPackageEra(target.nodeNm);
  if (era === 'classic') {
    return { w: 154, h: 192, depth: 16 };
  }
  return { w: 188, h: 188, depth: 14 };
}

function shortLabel(name: string, maxLen = 13): string {
  const clean = name.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

/**
 * Pure CSS 3D Interactive Touch Chip Inspector (perspective + preserve-3d + layered SVG).
 * Supports silky 60fps single-finger 360° drag with inertia, real PCB thickness walls,
 * raised class/topology front geometry, authentic PGA/LGA/BGA underside contacts,
 * and angle-reactive specular sheen.
 */
export function Chip3DModal({ target, lang, onClose }: Chip3DModalProps) {
  const uid = useId().replace(/:/g, '');
  const [autoRotate, setAutoRotate] = useState(true);
  const [activePreset, setActivePreset] = useState<'front' | 'back' | 'custom'>('front');

  const cubeRef = useRef<HTMLDivElement | null>(null);
  const frontSheenRef = useRef<HTMLDivElement | null>(null);
  const backSheenRef = useRef<HTMLDivElement | null>(null);

  // Mutable physics state stored in ref for zero-re-render 60fps animation
  const physRef = useRef({
    rotX: -18,
    rotY: 22,
    velX: 0,
    velY: 0,
    targetX: null as number | null,
    targetY: null as number | null,
    dragging: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    auto: true,
  });

  useEffect(() => {
    physRef.current.auto = autoRotate;
  }, [autoRotate]);

  // Reset orientation when a new chip target opens
  useEffect(() => {
    if (!target) return;
    physRef.current = {
      rotX: -18,
      rotY: 22,
      velX: 0,
      velY: 0,
      targetX: null,
      targetY: null,
      dragging: false,
      pointerId: -1,
      lastX: 0,
      lastY: 0,
      auto: true,
    };
    setAutoRotate(true);
    setActivePreset('front');
  }, [target]);

  // 60fps transform + dynamic specular lighting loop
  useEffect(() => {
    if (!target) return;
    let rafId = 0;

    const tick = () => {
      const p = physRef.current;

      if (!p.dragging) {
        if (p.targetX !== null && p.targetY !== null) {
          const dx = p.targetX - p.rotX;
          const dy = p.targetY - p.rotY;
          p.rotX += dx * 0.14;
          p.rotY += dy * 0.14;
          p.velX = 0;
          p.velY = 0;
          if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
            p.rotX = p.targetX;
            p.rotY = p.targetY;
            p.targetX = null;
            p.targetY = null;
          }
        } else {
          p.rotX += p.velX;
          p.rotY += p.velY;
          p.velX *= 0.93;
          p.velY *= 0.93;
          if (Math.abs(p.velX) < 0.01) p.velX = 0;
          if (Math.abs(p.velY) < 0.01) p.velY = 0;

          if (p.auto) {
            p.rotY += 0.42;
            // Subtle breathing tilt on X while spinning
            const targetBreathX = -16 + Math.sin((p.rotY * Math.PI) / 180) * 5;
            p.rotX += (targetBreathX - p.rotX) * 0.03;
          }
        }
      }

      // Clamp X tilt to avoid awkward gimbal inversion while allowing full 360° Y spin
      p.rotX = Math.max(-78, Math.min(78, p.rotX));

      if (cubeRef.current) {
        cubeRef.current.style.transform = `rotateX(${p.rotX.toFixed(2)}deg) rotateY(${p.rotY.toFixed(2)}deg)`;
      }

      // Compute dynamic specular sheen gradient position from current 3D angles
      const radY = (p.rotY * Math.PI) / 180;
      const radX = (p.rotX * Math.PI) / 180;
      const gx = 50 + Math.sin(radY) * 44;
      const gy = 50 - Math.sin(radX) * 44;
      const frontIntensity = Math.max(0.08, Math.min(0.42, 0.18 + Math.cos(radY) * 0.18));
      const backIntensity = Math.max(0.08, Math.min(0.42, 0.18 - Math.cos(radY) * 0.18));

      if (frontSheenRef.current) {
        frontSheenRef.current.style.background = `radial-gradient(circle at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(255,255,255,${frontIntensity.toFixed(2)}) 0%, rgba(186,230,253,${(frontIntensity * 0.35).toFixed(2)}) 26%, rgba(255,255,255,0) 64%)`;
      }
      if (backSheenRef.current) {
        const bgx = 100 - gx;
        backSheenRef.current.style.background = `radial-gradient(circle at ${bgx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(254,240,138,${backIntensity.toFixed(2)}) 0%, rgba(251,191,36,${(backIntensity * 0.35).toFixed(2)}) 26%, rgba(255,255,255,0) 64%)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target]);

  if (!target) return null;

  const t = UI_STRINGS[lang];
  const clsMeta = CLASS_LABELS[target.hardwareClass];
  const topoMeta = TOPOLOGY_INFO[target.topology] ?? TOPOLOGY_INFO.monolithic;
  const pcb = COLORWAY_BY_ID[target.substrateColorway ?? 'emerald'] ?? COLORWAY_BY_ID.emerald;
  const era = getChipPackageEra(target.nodeNm);
  const contactStyle = getContactStyle(target);
  const { w, h, depth } = getDimensions(target);
  const halfD = depth / 2;
  const label = shortLabel(target.name, 13);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = physRef.current;
    p.dragging = true;
    p.pointerId = e.pointerId;
    p.lastX = e.clientX;
    p.lastY = e.clientY;
    p.velX = 0;
    p.velY = 0;
    p.targetX = null;
    p.targetY = null;
    if (p.auto) {
      p.auto = false;
      setAutoRotate(false);
    }
    setActivePreset('custom');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;
    const dx = e.clientX - p.lastX;
    const dy = e.clientY - p.lastY;
    p.lastX = e.clientX;
    p.lastY = e.clientY;
    const deltaY = dx * 0.62;
    const deltaX = -dy * 0.55;
    p.rotY += deltaY;
    p.rotX = Math.max(-78, Math.min(78, p.rotX + deltaX));
    p.velY = deltaY * 0.55;
    p.velX = deltaX * 0.55;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (p.pointerId !== e.pointerId) return;
    p.dragging = false;
    p.pointerId = -1;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const snapToFront = () => {
    playTick();
    const p = physRef.current;
    // Normalize current Y to nearest multiple of 360 + 18 deg so spin is shortest path
    const turns = Math.round(p.rotY / 360);
    p.targetX = -18;
    p.targetY = turns * 360 + 20;
    p.auto = false;
    setAutoRotate(false);
    setActivePreset('front');
  };

  const snapToContacts = () => {
    playTick();
    const p = physRef.current;
    const turns = Math.round((p.rotY - 180) / 360);
    p.targetX = -14;
    p.targetY = turns * 360 + 198;
    p.auto = false;
    setAutoRotate(false);
    setActivePreset('back');
  };

  const toggleAuto = () => {
    playTick();
    setAutoRotate((prev) => {
      const next = !prev;
      physRef.current.auto = next;
      physRef.current.targetX = null;
      physRef.current.targetY = null;
      return next;
    });
  };

  const pcbSideStyle = {
    background: `repeating-linear-gradient(180deg, ${pcb.edge} 0px, ${pcb.base} 3px, #D97706 4px, #F59E0B 5px, ${pcb.base} 6px, ${pcb.edge} 10px, #B45309 11px, ${pcb.base} 14px)`,
    boxShadow: 'inset 0 0 6px rgba(0,0,0,0.75)',
  };

  const pcbSideVerticalStyle = {
    background: `repeating-linear-gradient(90deg, ${pcb.edge} 0px, ${pcb.base} 3px, #D97706 4px, #F59E0B 5px, ${pcb.base} 6px, ${pcb.edge} 10px, #B45309 11px, ${pcb.base} 14px)`,
    boxShadow: 'inset 0 0 6px rgba(0,0,0,0.75)',
  };

  const serialLot = `SE-${target.nodeNm}N-${String(target.cores).padStart(2, '0')}C-${target.hardwareClass.toUpperCase()}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 backdrop-blur-md p-3"
      role="dialog"
      aria-modal="true"
      aria-label={t.chip3d.title}
      data-testid="chip-3d-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[412px] rounded-2xl border border-cyan-500/40 bg-[#0A101D] shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/90 bg-[#070C16]">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className="h-7 w-7 rounded-lg flex items-center justify-center border border-cyan-500/40 bg-cyan-950/50 text-cyan-300 shrink-0"
              aria-hidden="true"
            >
              <Box className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-slate-100 truncate">
                  {target.name}
                </h2>
                {target.isBinned && (
                  <span className="rounded px-1 py-0.5 text-[9px] font-mono-num font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    LITE
                  </span>
                )}
                {target.isRevision && !target.isBinned && (
                  <span className="rounded px-1.5 py-0.5 text-[9px] font-mono-num font-extrabold bg-gradient-to-r from-cyan-500/25 to-amber-500/25 text-cyan-200 border border-cyan-400/50">
                    {target.revisionBadge || 'REV 2'}
                  </span>
                )}
              </div>
              <p className="text-[10px] font-mono-num text-slate-400 truncate">
                {target.ownerName} · {lang === 'ru' ? clsMeta.shortRu : clsMeta.shortEn} ·{' '}
                {target.nodeNm >= 1000
                  ? `${(target.nodeNm / 1000).toFixed(1).replace(/\.0$/, '')}µm`
                  : formatNodeSize(target.nodeNm)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTick();
              onClose();
            }}
            aria-label="Close 3D Inspector"
            data-testid="chip-3d-close"
            className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#11192B] flex items-center justify-center text-slate-300 hover:text-white hover:border-cyan-400 active:scale-95 transition-all shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pure CSS 3D Interactive Inspection Stage */}
        <div
          className="relative h-[296px] pt-7 w-full flex items-center justify-center select-none overflow-hidden cursor-grab active:cursor-grabbing"
          style={{
            touchAction: 'none',
            perspective: '1100px',
            background:
              'radial-gradient(circle at 50% 44%, rgba(34,211,238,0.14) 0%, rgba(15,23,42,0.92) 55%, rgba(6,10,18,1) 100%)',
          }}
          data-testid="chip-3d-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Subtle Blueprint Grid Floor Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(rgba(56,189,248,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.18) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
              maskImage: 'radial-gradient(circle at 50% 50%, black 25%, transparent 78%)',
            }}
          />

          {/* Top-left hint pill & Top-right contact type */}
          <div className="pointer-events-none absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2 z-10">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/75 border border-slate-700/70 px-2 py-0.5 text-[10px] text-slate-300 font-medium">
              <Sparkles className="h-3 w-3 text-cyan-400" />
              {t.chip3d.dragHint}
            </span>
            <span className="rounded-md bg-slate-950/75 border border-slate-700/70 px-2 py-0.5 text-[9px] font-mono-num text-amber-300">
              {t.chip3d.contactTypes[contactStyle]}
            </span>
          </div>

          {/* Ground Contact Shadow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-5 w-48 h-8 rounded-full blur-xl opacity-70"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0) 72%)',
            }}
          />

          {/* 3D Solid Chip Assembly */}
          <div
            ref={cubeRef}
            data-testid="chip-3d-cube"
            style={{
              width: `${w}px`,
              height: `${h}px`,
              position: 'relative',
              transformStyle: 'preserve-3d',
              transform: 'rotateX(-18deg) rotateY(22deg)',
              willChange: 'transform',
            }}
          >
            {/* ==================== FRONT PCB SUBSTRATE FACE ==================== */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                transform: `translateZ(${halfD}px)`,
                transformStyle: 'preserve-3d',
                backfaceVisibility: 'hidden',
                borderRadius: target.hardwareClass === 'soc' ? '14px' : '10px',
                background:
                  target.hardwareClass === 'soc'
                    ? 'linear-gradient(145deg, #161E2E 0%, #0A0F18 100%)'
                    : target.hardwareClass === 'cpu' && era === 'classic'
                    ? 'linear-gradient(145deg, #272E3D 0%, #121722 100%)'
                    : target.hardwareClass === 'cpu' && era === 'golden'
                    ? 'linear-gradient(145deg, #472844 0%, #241226 100%)'
                    : `linear-gradient(145deg, ${pcb.base} 0%, #09101C 100%)`,
                border: `2px solid ${
                  target.hardwareClass === 'ai'
                    ? '#F59E0B'
                    : target.hardwareClass === 'soc'
                    ? '#475569'
                    : target.hardwareClass === 'cpu' && era === 'golden'
                    ? '#A855F7'
                    : pcb.edge
                }`,
                boxShadow: 'inset 0 0 18px rgba(0,0,0,0.65)',
              }}
            >
              {/* Front Base SVG (Copper traces, SMD caps, mounting holes, Pin-1 index) */}
              <svg
                viewBox={`0 0 ${w} ${h}`}
                className="w-full h-full block"
                style={{ borderRadius: 'inherit' }}
              >
                <defs>
                  <linearGradient id={`${uid}-cu`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="#B45309" stopOpacity="0.25" />
                  </linearGradient>
                </defs>

                {/* Radiating PCB copper micro-traces */}
                {target.hardwareClass !== 'soc' &&
                  [-52, -34, -18, 0, 18, 34, 52].map((d, i) => (
                    <g key={i} stroke={`url(#${uid}-cu)`} strokeWidth="1" fill="none">
                      <line x1={w / 2 + d * 0.5} y1={h / 2 - 28} x2={w / 2 + d} y2={8} />
                      <line x1={w / 2 + d * 0.5} y1={h / 2 + 28} x2={w / 2 + d} y2={h - 8} />
                      <line x1={w / 2 - 28} y1={h / 2 + d * 0.5} x2={8} y2={h / 2 + d} />
                      <line x1={w / 2 + 28} y1={h / 2 + d * 0.5} x2={w - 8} y2={h / 2 + d} />
                      <circle cx={w / 2 + d} cy={8} r="1.4" fill="#FDE047" stroke="none" opacity="0.7" />
                      <circle cx={w / 2 + d} cy={h - 8} r="1.4" fill="#FDE047" stroke="none" opacity="0.7" />
                    </g>
                  ))}

                {/* Perimeter gold SMD decoupling capacitors */}
                {target.hardwareClass !== 'soc' &&
                  [-48, -28, -8, 12, 32, 52].map((d, i) => (
                    <g key={`smd-${i}`}>
                      <rect x={w / 2 + d - 3} y="12" width="6" height="3.5" rx="0.8" fill="#FBBF24" />
                      <rect x={w / 2 + d - 3} y={h - 15.5} width="6" height="3.5" rx="0.8" fill="#FBBF24" />
                      <rect x="12" y={h / 2 + d - 3} width="3.5" height="6" rx="0.8" fill="#FBBF24" />
                      <rect x={w - 15.5} y={h / 2 + d - 3} width="3.5" height="6" rx="0.8" fill="#FBBF24" />
                    </g>
                  ))}

                {/* Classic DIP perimeter metallic legs */}
                {target.hardwareClass === 'cpu' &&
                  era === 'classic' &&
                  Array.from({ length: 10 }, (_, idx) => {
                    const y = 22 + idx * 18;
                    return (
                      <g key={`dip-${idx}`}>
                        <rect x="0" y={y} width="12" height="7" rx="1" fill="#CBD5E1" />
                        <rect x={w - 12} y={y} width="12" height="7" rx="1" fill="#CBD5E1" />
                      </g>
                    );
                  })}

                {/* Pin-1 Gold Triangle Marker */}
                <polygon points={`10,${h - 10} 10,${h - 24} 24,${h - 10}`} fill="#FBBF24" />

                {/* Corner Screw Brackets for AI SXM Module */}
                {target.hardwareClass === 'ai' &&
                  [
                    [6, 6],
                    [w - 22, 6],
                    [6, h - 22],
                    [w - 22, h - 22],
                  ].map(([bx, by], idx) => (
                    <g key={`ai-brk-${idx}`}>
                      <rect x={bx} y={by} width="16" height="16" rx="3" fill="#CBD5E1" stroke="#475569" />
                      <circle cx={bx + 8} cy={by + 8} r="3.5" fill="#0F172A" />
                    </g>
                  ))}
              </svg>

              {/* ==================== RAISED 3D FRONT HARDWARE LAYERS (translateZ) ==================== */}
              {/* 1. CPU RAISED IHS / CERAMIC LID */}
              {target.hardwareClass === 'cpu' && (
                <div
                  style={{
                    position: 'absolute',
                    left: era === 'classic' ? '26px' : '24px',
                    right: era === 'classic' ? '26px' : '24px',
                    top: era === 'classic' ? '24px' : '24px',
                    bottom: era === 'classic' ? '24px' : '24px',
                    transform: 'translateZ(9px)',
                    borderRadius: target.topology === 'chiplet' ? '14px' : '10px',
                    background:
                      era === 'classic'
                        ? 'linear-gradient(145deg, #2D3546 0%, #161C29 60%, #0E131D 100%)'
                        : era === 'golden'
                        ? 'linear-gradient(135deg, #FEF08A 0%, #F59E0B 45%, #B45309 100%)'
                        : 'linear-gradient(135deg, #F1F5F9 0%, #94A3B8 38%, #E2E8F0 62%, #64748B 100%)',
                    border:
                      era === 'classic'
                        ? '1.5px solid #475569'
                        : era === 'golden'
                        ? '1.5px solid #FEF9C3'
                        : '1.5px solid #F8FAFC',
                    boxShadow:
                      '0 8px 16px rgba(0,0,0,0.62), inset 0 1px 2px rgba(255,255,255,0.65)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '10px',
                    textAlign: 'center',
                  }}
                >
                  {target.topology === 'chiplet' && era === 'modern' && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-2 rounded-lg border border-slate-500/45 pointer-events-none"
                    />
                  )}
                  <span
                    className={`font-mono-num text-[13px] font-extrabold tracking-tight leading-tight ${
                      era === 'classic'
                        ? 'text-slate-100'
                        : era === 'golden'
                        ? 'text-amber-950'
                        : 'text-slate-900'
                    }`}
                  >
                    {label}
                  </span>
                  <span
                    className={`mt-1 font-mono-num text-[11px] font-bold ${
                      era === 'classic'
                        ? 'text-cyan-300'
                        : era === 'golden'
                        ? 'text-amber-900'
                        : 'text-slate-800'
                    }`}
                  >
                    {target.cores}C · {formatClock(target.clockMhz, lang)}
                  </span>
                  <div
                    className={`my-1.5 h-[1px] w-20 ${
                      era === 'classic' ? 'bg-slate-600' : 'bg-slate-700/45'
                    }`}
                  />
                  <span
                    className={`font-mono-num text-[9px] font-bold uppercase tracking-wider ${
                      era === 'classic'
                        ? 'text-slate-400'
                        : era === 'golden'
                        ? 'text-amber-950/80'
                        : 'text-slate-700'
                    }`}
                  >
                    {formatNodeSize(target.nodeNm)} · {lang === 'ru' ? topoMeta.nameRu : topoMeta.nameEn}
                  </span>
                </div>
              )}

              {/* 2. GPU RAISED VRAM PACKAGES + METALLIC SHIM + MIRROR BARE SILICON DIE */}
              {target.hardwareClass === 'gpu' && (
                <>
                  {/* Raised Top & Bottom VRAM Chips */}
                  {[36, 86, 136].map((vx) => (
                    <div key={`v3d-${vx}`}>
                      <div
                        style={{
                          position: 'absolute',
                          left: `${vx}px`,
                          top: '14px',
                          width: '38px',
                          height: '16px',
                          transform: 'translateZ(6px)',
                          borderRadius: '3px',
                          background: 'linear-gradient(145deg, #1E293B, #090D16)',
                          border: '1px solid #475569',
                          boxShadow: '0 4px 8px rgba(0,0,0,0.65)',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          left: `${vx}px`,
                          bottom: '14px',
                          width: '38px',
                          height: '16px',
                          transform: 'translateZ(6px)',
                          borderRadius: '3px',
                          background: 'linear-gradient(145deg, #1E293B, #090D16)',
                          border: '1px solid #475569',
                          boxShadow: '0 4px 8px rgba(0,0,0,0.65)',
                        }}
                      />
                    </div>
                  ))}
                  {/* Raised Metallic Protective Shim */}
                  <div
                    style={{
                      position: 'absolute',
                      left: '36px',
                      right: '36px',
                      top: '40px',
                      bottom: '40px',
                      transform: 'translateZ(7px)',
                      borderRadius: '8px',
                      border: '4px solid #CBD5E1',
                      boxShadow: '0 6px 12px rgba(0,0,0,0.55)',
                    }}
                  />
                  {/* Elevated Mirror-Gloss Bare Silicon GPU Die */}
                  <div
                    style={{
                      position: 'absolute',
                      left: '46px',
                      right: '46px',
                      top: '50px',
                      bottom: '50px',
                      transform: 'translateZ(11px)',
                      borderRadius: '5px',
                      background:
                        'linear-gradient(135deg, #0F172A 0%, #38BDF8 28%, #1E293B 50%, #818CF8 74%, #090D16 100%)',
                      border: '1.5px solid #67E8F9',
                      boxShadow:
                        '0 10px 18px rgba(0,0,0,0.72), inset 0 0 12px rgba(103,232,249,0.35)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '6px',
                      textAlign: 'center',
                    }}
                  >
                    <span className="font-mono-num text-[12px] font-extrabold text-white drop-shadow">
                      {label}
                    </span>
                    <span className="mt-0.5 font-mono-num text-[10px] font-bold text-lime-300">
                      GPU · {target.vramGb ?? 8}GB VRAM
                    </span>
                    <span className="font-mono-num text-[9px] text-cyan-200/90">
                      {target.shaderUnits ?? 24} SM · {formatNodeSize(target.nodeNm)}
                    </span>
                  </div>
                </>
              )}

              {/* 3. MOBILE SoC RAISED MATTE-BLACK PoP CAP */}
              {target.hardwareClass === 'soc' && (
                <div
                  style={{
                    position: 'absolute',
                    inset: '16px',
                    transform: 'translateZ(7px)',
                    borderRadius: '11px',
                    background: 'linear-gradient(145deg, #1E2536 0%, #0C101A 100%)',
                    border: '1.5px solid rgba(167,139,250,0.5)',
                    boxShadow: '0 8px 16px rgba(0,0,0,0.72)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: '10px',
                  }}
                >
                  <div className="h-9 w-9 rounded-lg border border-violet-400/60 bg-violet-500/15 rotate-45 flex items-center justify-center mb-3">
                    <div className="h-3.5 w-3.5 rounded-sm bg-violet-400/80" />
                  </div>
                  <span className="font-mono-num text-[13px] font-extrabold text-slate-100">
                    {label}
                  </span>
                  <span className="mt-0.5 font-mono-num text-[10px] font-bold text-violet-300">
                    SoC · {target.cores}C · {formatNodeSize(target.nodeNm)}
                  </span>
                  <span className="mt-1 font-mono-num text-[8.5px] text-slate-400 uppercase tracking-wider">
                    PoP ULTRA-LOW {target.tdpWatts}W
                  </span>
                </div>
              )}

              {/* 4. AI NPU ELEVATED HBM STACKS + DUAL MIRROR TENSOR DIES */}
              {target.hardwareClass === 'ai' && (
                <>
                  {/* Raised Flanking HBM Stacks */}
                  {[26, 76, 126].map((hy, idx) => (
                    <div key={`hbm3d-${idx}`}>
                      <div
                        style={{
                          position: 'absolute',
                          left: '20px',
                          top: `${hy}px`,
                          width: '26px',
                          height: '32px',
                          transform: 'translateZ(8px)',
                          borderRadius: '3px',
                          background: 'linear-gradient(145deg, #1E293B, #090D16)',
                          border: '1.5px solid #F59E0B',
                          boxShadow: '0 5px 10px rgba(0,0,0,0.72)',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          right: '20px',
                          top: `${hy}px`,
                          width: '26px',
                          height: '32px',
                          transform: 'translateZ(8px)',
                          borderRadius: '3px',
                          background: 'linear-gradient(145deg, #1E293B, #090D16)',
                          border: '1.5px solid #F59E0B',
                          boxShadow: '0 5px 10px rgba(0,0,0,0.72)',
                        }}
                      />
                    </div>
                  ))}
                  {/* Raised Dual Mirror Tensor Dies */}
                  {[28, 98].map((dy, i) => (
                    <div
                      key={`tdie-${i}`}
                      style={{
                        position: 'absolute',
                        left: '58px',
                        right: '58px',
                        top: `${dy}px`,
                        height: '58px',
                        transform: 'translateZ(11px)',
                        borderRadius: '5px',
                        background:
                          'linear-gradient(135deg, #0F172A 0%, #38BDF8 26%, #1E293B 52%, #F59E0B 82%, #090D16 100%)',
                        border: '1.5px solid #FBBF24',
                        boxShadow: '0 10px 16px rgba(0,0,0,0.74)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {i === 0 ? (
                        <span className="font-mono-num text-[12px] font-extrabold text-amber-100 drop-shadow">
                          {label}
                        </span>
                      ) : (
                        <>
                          <span className="font-mono-num text-[10px] font-bold text-amber-200">
                            AI · {target.hbmStacks ?? 4}×HBM
                          </span>
                          <span className="font-mono-num text-[8.5px] text-amber-100/80">
                            {target.tensorCores ?? 128} TENSOR · {formatNodeSize(target.nodeNm)}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </>
              )}

              {/* Dynamic Angle-Driven Specular Light Reflection Overlay (Front) */}
              <div
                ref={frontSheenRef}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 'inherit',
                  transform: 'translateZ(12px)',
                  pointerEvents: 'none',
                  mixBlendMode: 'screen',
                }}
              />
            </div>

            {/* ==================== BACK FACE (AUTHENTIC UNDERSIDE CONTACTS) ==================== */}
            <div
              data-testid="chip-3d-back-face"
              style={{
                position: 'absolute',
                inset: 0,
                transform: `rotateY(180deg) translateZ(${halfD}px)`,
                backfaceVisibility: 'hidden',
                borderRadius: target.hardwareClass === 'soc' ? '14px' : '10px',
                background:
                  contactStyle === 'pga'
                    ? 'linear-gradient(145deg, #2C192E 0%, #150C18 100%)'
                    : contactStyle === 'bga'
                    ? 'linear-gradient(145deg, #101A1F 0%, #090F14 100%)'
                    : `linear-gradient(145deg, ${pcb.base} 0%, #0A131E 100%)`,
                border: `2px solid ${
                  contactStyle === 'pga' ? '#D97706' : pcb.edge
                }`,
                overflow: 'hidden',
                boxShadow: 'inset 0 0 18px rgba(0,0,0,0.72)',
              }}
            >
              <svg
                viewBox={`0 0 ${w} ${h}`}
                className="w-full h-full block"
                aria-label={`${target.name} underside ${contactStyle.toUpperCase()} contacts`}
              >
                <defs>
                  <radialGradient id={`${uid}-gold-pin`} cx="35%" cy="35%" r="65%">
                    <stop offset="0%" stopColor="#FEF9C3" />
                    <stop offset="55%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#92400E" />
                  </radialGradient>
                  <radialGradient id={`${uid}-solder`} cx="32%" cy="32%" r="68%">
                    <stop offset="0%" stopColor="#F8FAFC" />
                    <stop offset="52%" stopColor="#94A3B8" />
                    <stop offset="100%" stopColor="#334155" />
                  </radialGradient>
                </defs>

                {/* 1. CLASSIC PGA / DIP UNDERSIDE: Gold Pin Grid Array + Central Ceramic Seal */}
                {contactStyle === 'pga' && (
                  <g>
                    {Array.from({ length: 11 }).map((_, r) =>
                      Array.from({ length: 9 }).map((__, c) => {
                        const px = 18 + (c * (w - 36)) / 8;
                        const py = 18 + (r * (h - 36)) / 10;
                        const inCenter =
                          px > w * 0.28 &&
                          px < w * 0.72 &&
                          py > h * 0.28 &&
                          py < h * 0.72;
                        if (inCenter) return null;
                        return (
                          <circle
                            key={`pga-${r}-${c}`}
                            cx={px}
                            cy={py}
                            r="3.4"
                            fill={`url(#${uid}-gold-pin)`}
                            stroke="#78350F"
                            strokeWidth="0.6"
                          />
                        );
                      })
                    )}
                    {/* Central gold braze-sealed die cavity plate */}
                    <rect
                      x={w * 0.29}
                      y={h * 0.29}
                      width={w * 0.42}
                      height={h * 0.42}
                      rx="5"
                      fill="#B45309"
                      stroke="#FEF08A"
                      strokeWidth="1.4"
                    />
                    <rect
                      x={w * 0.33}
                      y={h * 0.33}
                      width={w * 0.34}
                      height={h * 0.34}
                      rx="3"
                      fill="#1E1420"
                      stroke="#F59E0B"
                      strokeWidth="0.8"
                    />
                    <text
                      x={w / 2}
                      y={h / 2 - 2}
                      textAnchor="middle"
                      fill="#FEF08A"
                      fontSize="8.5"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      PGA GOLD
                    </text>
                    <text
                      x={w / 2}
                      y={h / 2 + 10}
                      textAnchor="middle"
                      fill="#FDBA74"
                      fontSize="6.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {serialLot}
                    </text>
                  </g>
                )}

                {/* 2. MODERN CPU & AI NPU UNDERSIDE: Dense Gold LGA Pad Matrix + Central SMD Capacitor Island */}
                {contactStyle === 'lga' && (
                  <g>
                    {Array.from({ length: 13 }).map((_, r) =>
                      Array.from({ length: 13 }).map((__, c) => {
                        const px = 12 + (c * (w - 24)) / 12;
                        const py = 12 + (r * (h - 24)) / 12;
                        const inCenter =
                          px > w * 0.32 &&
                          px < w * 0.68 &&
                          py > h * 0.32 &&
                          py < h * 0.68;
                        if (inCenter) return null;
                        return (
                          <rect
                            key={`lga-${r}-${c}`}
                            x={px - 3.6}
                            y={py - 3.6}
                            width="7.2"
                            height="7.2"
                            rx="1.2"
                            fill="#F59E0B"
                            stroke="#FEF08A"
                            strokeWidth="0.45"
                            opacity={(r + c) % 3 === 0 ? 0.95 : 0.8}
                          />
                        );
                      })
                    )}
                    {/* Central SMD Ceramic Capacitor Island */}
                    <rect
                      x={w * 0.31}
                      y={h * 0.31}
                      width={w * 0.38}
                      height={h * 0.38}
                      rx="6"
                      fill="#0B1320"
                      stroke="#64748B"
                      strokeWidth="1"
                    />
                    {Array.from({ length: 4 }).map((_, r) =>
                      Array.from({ length: 4 }).map((__, c) => {
                        const cx = w * 0.35 + c * ((w * 0.3) / 3.4);
                        const cy = h * 0.36 + r * ((h * 0.24) / 3.2);
                        return (
                          <g key={`cap-${r}-${c}`}>
                            <rect x={cx} y={cy} width="8" height="4.2" rx="0.8" fill="#D97706" />
                            <rect x={cx} y={cy} width="1.8" height="4.2" fill="#E2E8F0" />
                            <rect x={cx + 6.2} y={cy} width="1.8" height="4.2" fill="#E2E8F0" />
                          </g>
                        );
                      })
                    )}
                    <text
                      x={w / 2}
                      y={h * 0.66}
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="6.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {serialLot}
                    </text>
                  </g>
                )}

                {/* 3. GPU & MOBILE SoC UNDERSIDE: Geometric BGA Solder Ball Array + Laser Serial */}
                {contactStyle === 'bga' && (
                  <g>
                    {Array.from({ length: 12 }).map((_, r) =>
                      Array.from({ length: 12 }).map((__, c) => {
                        const px = 14 + (c * (w - 28)) / 11;
                        const py = 14 + (r * (h - 28)) / 11;
                        const inCenter =
                          px > w * 0.36 &&
                          px < w * 0.64 &&
                          py > h * 0.42 &&
                          py < h * 0.58;
                        if (inCenter) return null;
                        return (
                          <circle
                            key={`bga-${r}-${c}`}
                            cx={px}
                            cy={py}
                            r="3.2"
                            fill={`url(#${uid}-solder)`}
                          />
                        );
                      })
                    )}
                    <rect
                      x={w * 0.31}
                      y={h * 0.42}
                      width={w * 0.38}
                      height={h * 0.16}
                      rx="4"
                      fill="#070B12"
                      stroke="#475569"
                      strokeWidth="0.9"
                    />
                    <text
                      x={w / 2}
                      y={h * 0.515}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="7"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {serialLot}
                    </text>
                  </g>
                )}

                {/* Pin-1 Back Reference Triangle */}
                <polygon points={`${w - 10},${h - 10} ${w - 10},${h - 24} ${w - 24},${h - 10}`} fill="#FBBF24" />
              </svg>

              {/* Dynamic Specular Sheen Overlay (Back) */}
              <div
                ref={backSheenRef}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  mixBlendMode: 'screen',
                }}
              />
            </div>

            {/* ==================== 4 EXTRUDED PCB THICKNESS SIDE WALLS ==================== */}
            {/* Top Wall */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '6px',
                width: `${w - 12}px`,
                height: `${depth}px`,
                top: `${-halfD}px`,
                transform: 'rotateX(90deg)',
                ...pcbSideStyle,
              }}
            />
            {/* Bottom Wall */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '6px',
                width: `${w - 12}px`,
                height: `${depth}px`,
                top: `${h - halfD}px`,
                transform: 'rotateX(-90deg)',
                ...pcbSideStyle,
              }}
            />
            {/* Left Wall */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '6px',
                width: `${depth}px`,
                height: `${h - 12}px`,
                left: `${-halfD}px`,
                transform: 'rotateY(-90deg)',
                ...pcbSideVerticalStyle,
              }}
            />
            {/* Right Wall */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '6px',
                width: `${depth}px`,
                height: `${h - 12}px`,
                left: `${w - halfD}px`,
                transform: 'rotateY(90deg)',
                ...pcbSideVerticalStyle,
              }}
            />
          </div>
        </div>

        {/* 3 Bottom Quick-Control Buttons: Front | Contacts | Auto */}
        <div className="px-3.5 py-2.5 bg-[#070C16] border-t border-b border-slate-800/90 flex items-center gap-2">
          <button
            type="button"
            onClick={snapToFront}
            data-testid="chip-3d-front-btn"
            className={`flex-1 h-9 rounded-lg text-xs font-semibold border transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
              activePreset === 'front' && !autoRotate
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700/80 bg-[#101827] text-slate-300 hover:border-slate-500'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            {t.chip3d.frontBtn}
          </button>

          <button
            type="button"
            onClick={snapToContacts}
            data-testid="chip-3d-contacts-btn"
            className={`flex-1 h-9 rounded-lg text-xs font-semibold border transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
              activePreset === 'back' && !autoRotate
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700/80 bg-[#101827] text-slate-300 hover:border-slate-500'
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 inline-block" />
            {t.chip3d.contactsBtn}
          </button>

          <button
            type="button"
            onClick={toggleAuto}
            aria-pressed={autoRotate}
            data-testid="chip-3d-auto-btn"
            className={`flex-1 h-9 rounded-lg text-xs font-semibold border transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
              autoRotate
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700/80 bg-[#101827] text-slate-300 hover:border-slate-500'
            }`}
          >
            <RotateCw className={`h-3.5 w-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
            {t.chip3d.autoBtn}
          </button>
        </div>

        {/* Clean Recessed Spec Readout Bar */}
        <div className="p-3 bg-[#090F1B]">
          <div className="recessed-well rounded-xl p-2.5 grid grid-cols-3 gap-2">
            <div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {t.chip3d.perf}
              </div>
              <div className="font-mono-num text-xs font-bold text-cyan-300">
                {formatNumber(target.multiCoreScore)}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {t.chip3d.tdp}
              </div>
              <div className="font-mono-num text-xs font-bold text-amber-300">
                {target.tdpWatts}W
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {t.chip3d.dieSize}
              </div>
              <div className="font-mono-num text-xs font-bold text-slate-200">
                {target.dieSizeMm2} mm²
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {t.designer.topology}
              </div>
              <div className="font-mono-num text-[11px] font-semibold text-slate-200 truncate">
                {lang === 'ru' ? topoMeta.nameRu : topoMeta.nameEn}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {t.chip3d.price}
              </div>
              <div className="font-mono-num text-xs font-bold text-emerald-400">
                {formatMoney(target.retailPrice, target.retailPrice >= 10_000)}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {t.chip3d.sold}
              </div>
              <div className="font-mono-num text-xs font-bold text-slate-200">
                {target.totalUnits !== undefined && target.totalUnits > 0
                  ? formatNumber(target.totalUnits)
                  : t.chip3d.prototype}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
