export function formatCurrency(amount: number, currency: string = "INR"): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const symbol = currency === "USD" ? "$" : "₹";

  if (currency !== "USD") {
    if (abs >= 1e7) {
      return `${sign}${symbol}${(abs / 1e7).toFixed(2)} Cr`;
    }
    if (abs >= 1e5) {
      return `${sign}${symbol}${(abs / 1e5).toFixed(2)} L`;
    }
    return `${sign}${symbol}${abs.toLocaleString("en-IN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }

  if (abs >= 1e6) {
    return `${sign}${symbol}${(abs / 1e6).toFixed(2)}M`;
  }
  return `${sign}${symbol}${abs.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatExactCurrency(amount: number, currency: string = "INR"): string {
  const symbol = currency === "USD" ? "$" : "₹";
  const locale = currency === "USD" ? "en-US" : "en-IN";
  const sign = amount < 0 ? "-" : "";
  return `${sign}${symbol}${Math.abs(amount).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSignedPct(value: number, decimals: number = 2): string {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function cleanTicker(ticker: string): string {
  return ticker.replace(/\.NS$/i, "").replace(/\.BO$/i, "");
}

export function gradeSharpe(sharpe: number): { label: string; tone: "good" | "warn" | "bad" } {
  if (sharpe >= 1.2) return { label: "Institutional", tone: "good" };
  if (sharpe >= 0.6) return { label: "Solid", tone: "good" };
  if (sharpe >= 0.2) return { label: "Moderate", tone: "warn" };
  return { label: "Weak Risk-Adj", tone: "bad" };
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}
