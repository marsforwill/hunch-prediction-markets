export function centsLabel(price: number): string {
  if (!Number.isFinite(price)) return "—";
  const cents = Math.min(99.9, Math.max(0, price * 100));
  return `${cents.toFixed(1)}¢`;
}

export function money(amount: number, digits = 2): string {
  if (!Number.isFinite(amount)) return "—";
  return amount.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function tokens(amount: number): string {
  if (!Number.isFinite(amount)) return "—";
  if (amount >= 100) return money(amount, 1);
  if (amount >= 1) return money(amount, 2);
  return money(amount, 4);
}

export function shortKey(value: string): string {
  if (value.length < 10) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

export function timeLeft(endTs: number, now = Date.now()): string {
  const ms = endTs * 1000 - now;
  if (ms <= 0) return "Ended";
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(mins, 1)}m`;
}

export function formatWhen(endTs: number): string {
  return new Date(endTs * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function isOpen(market: { resolved: boolean; endTs: number }, now = Date.now()): boolean {
  return !market.resolved && market.endTs * 1000 > now;
}

export function outcomeLabel(winningSide: number): string {
  if (winningSide === 1) return "YES";
  if (winningSide === 2) return "NO";
  return "Unresolved";
}

export function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}
