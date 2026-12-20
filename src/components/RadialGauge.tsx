interface RadialGaugeProps {
  progress: number; // 0..1
  size?: number;
  strokeWidth?: number;
  accentColor?: string;
  trackColor?: string;
  label?: string;
  className?: string;
}

/**
 * Compact circular SVG radial gauge for R&D progress, chip Tape-Out development,
 * and Foundry capacity utilization.
 */
export function RadialGauge({
  progress,
  size = 42,
  strokeWidth = 3.5,
  accentColor = '#22D3EE',
  trackColor = 'rgba(30, 41, 59, 0.9)',
  label,
  className = '',
}: RadialGaugeProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);
  const pct = Math.round(clamped * 100);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: 'stroke-dashoffset 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            filter: `drop-shadow(0 0 3px ${accentColor}88)`,
          }}
        />
      </svg>
      <span className="absolute font-mono-num text-[9px] font-bold text-slate-100 leading-none">
        {label ?? `${pct}%`}
      </span>
    </div>
  );
}
