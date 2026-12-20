import { describe, expect, it } from "vitest";
import { isChristmasSeason } from "@/ui/season";

describe("Période du bonnet de Noël", () => {
  it.each([
    ["2026-11-30", false],
    ["2026-12-01", true],
    ["2026-12-25", true],
    ["2027-01-06", true],
    ["2027-01-07", false],
    ["2027-06-15", false],
  ])("%s → %s", (iso, expected) => {
    const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
    expect(isChristmasSeason(new Date(y, m - 1, d, 12))).toBe(expected);
  });
});
