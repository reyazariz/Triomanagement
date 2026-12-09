import { describe, expect, it } from "vitest";
import {
  allocateCentsByPercentages,
  calculateCostPerGuestCents,
  formatCurrency,
  fromCents,
  toCents,
} from "@/lib/currency";

describe("Integer-cent currency engine", () => {
  it("avoids IEEE-754 floating-point drift on decimal additions", () => {
    const a = toCents(0.1);
    const b = toCents(0.2);
    expect(a + b).toBe(30);
    expect(fromCents(a + b)).toBe(0.3);
  });

  it("allocates exact integer cents using largest-remainder without exceeding budget", () => {
    const totalCents = toCents(1000); // 100,000 cents
    const allocations = allocateCentsByPercentages(totalCents, [33.33, 33.33, 33.34]);
    const sum = allocations.reduce((acc, v) => acc + v, 0);

    expect(sum).toBe(totalCents);
    expect(allocations.every((v) => Number.isInteger(v) && v > 0)).toBe(true);
  });

  it("caps allocations cleanly if raw percentages exceed 100%", () => {
    const totalCents = toCents(500);
    const allocations = allocateCentsByPercentages(totalCents, [60, 60]);
    const sum = allocations.reduce((acc, v) => acc + v, 0);
    expect(sum).toBe(totalCents);
    expect(allocations).toEqual([25000, 25000]);
  });

  it("computes cost per guest accurately and guards invalid guest counts", () => {
    expect(calculateCostPerGuestCents(toCents(1500), 50)).toBe(3000);
    expect(calculateCostPerGuestCents(toCents(100), 3)).toBe(3333);
    expect(() => calculateCostPerGuestCents(10000, 0)).toThrow();
    expect(() => calculateCostPerGuestCents(10000, -5)).toThrow();
    expect(() => calculateCostPerGuestCents(10000, 2.5)).toThrow();
  });

  it("formats supported currencies cleanly", () => {
    expect(formatCurrency(125000, "USD")).toContain("1,250");
    expect(formatCurrency(12550, "USD")).toContain("125.50");
  });
});
