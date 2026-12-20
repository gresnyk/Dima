/**
 * Unified compact currency & number formatting across HUD, cards, charts, and modals.
 * Ensures late-game budgets ($M, $B, $T) never overflow or wrap awkwardly on 9:16 mobile screens.
 */

function trimTrailingZero(numStr: string): string {
  return numStr.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function formatMoney(amount: number, compact = false): string {
  if (!Number.isFinite(amount)) return '$0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);

  if (abs >= 1_000_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000_000).toFixed(2)}T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (compact && abs >= 1_000) {
    const val = abs / 1_000;
    const formatted = val >= 100 ? val.toFixed(0) : val.toFixed(1);
    return `${sign}$${trimTrailingZero(formatted)}K`;
  }
  if (!compact && abs >= 100_000) {
    const val = abs / 1_000;
    return `${sign}$${val >= 100 ? val.toFixed(0) : val.toFixed(1)}K`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatNumber(value: number, compact = true): string {
  if (!Number.isFinite(value)) return '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs >= 1_000_000_000_000) {
    return `${sign}${(abs / 1_000_000_000_000).toFixed(2)}T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (compact && abs >= 1_000) {
    const val = abs / 1_000;
    const formatted = val >= 100 ? val.toFixed(0) : val.toFixed(1);
    return `${sign}${trimTrailingZero(formatted)}K`;
  }
  return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatUnits(units: number): string {
  return formatNumber(units, true);
}
