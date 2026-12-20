import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  formatter: (v: number) => string;
  durationMs?: number;
  className?: string;
}

/**
 * Smoothly interpolates numeric KPI values (cash, weekly units, revenue)
 * with tabular monospace digits and automatic prefers-reduced-motion support.
 */
export function AnimatedNumber({
  value,
  formatter,
  durationMs = 280,
  className = '',
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = currentRef.current;
    const delta = value - startVal;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || Math.abs(delta) < 0.01) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + delta * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setDisplayValue(value);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [value, durationMs]);

  return <span className={`font-mono-num ${className}`}>{formatter(displayValue)}</span>;
}
