import { describe, expect, it } from "vitest";
import {
  cleanTicker,
  compareSemver,
  formatCurrency,
  formatExactCurrency,
  formatSignedPct,
  gradeSharpe,
} from "../format";

describe("QuantLens financial formatting & risk helpers", () => {
  it("formats Indian rupees cleanly in Lakhs and Crores", () => {
    expect(formatCurrency(245000, "INR")).toBe("₹2.45 L");
    expect(formatCurrency(12500000, "INR")).toBe("₹1.25 Cr");
    expect(formatCurrency(-45000, "INR")).toBe("-₹45,000");
    expect(formatCurrency(1500000, "USD")).toBe("$1.50M");
  });

  it("formats exact currency and signed percentages accurately", () => {
    expect(formatExactCurrency(123456.7, "INR")).toBe("₹1,23,456.70");
    expect(formatSignedPct(14.234)).toBe("+14.23%");
    expect(formatSignedPct(-8.5)).toBe("-8.50%");
    expect(formatSignedPct(0)).toBe("0.00%");
  });

  it("strips NSE/BSE exchange suffixes and grades Sharpe ratios", () => {
    expect(cleanTicker("RELIANCE.NS")).toBe("RELIANCE");
    expect(cleanTicker("TCS.BO")).toBe("TCS");
    expect(gradeSharpe(1.45)).toEqual({ label: "Institutional", tone: "good" });
    expect(gradeSharpe(0.35)).toEqual({ label: "Moderate", tone: "warn" });
    expect(gradeSharpe(-0.1)).toEqual({ label: "Weak Risk-Adj", tone: "bad" });
  });

  it("compares semantic versions for GitHub auto-updater", () => {
    expect(compareSemver("v0.2.0", "0.1.0")).toBe(1);
    expect(compareSemver("v0.1.0", "0.1.0")).toBe(0);
    expect(compareSemver("0.1.0", "0.1.5")).toBe(-1);
  });
});
