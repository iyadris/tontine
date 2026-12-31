import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { fr } from "@/i18n/fr";
import { money } from "@/i18n/format";

const plain = (s: string) => s.replace(/\u00a0/g, " ");

describe("Montants courts (R101)", () => {
  it.each([
    [0, "0 F"],
    [100, "100 F"],
    [999, "999 F"],
    [1_000, "1k F"],
    [7_000, "7k F"],
    [10_000, "10k F"],
    [12_345, "12,345k F"],
    [74_500, "74,5k F"],
    [346_250, "346,25k F"],
    [-15_500, "-15,5k F"],
    [1_000_000, "1M F"],
    [1_250_000, "1,25M F"],
    [1_234_500, "1 234,5k F"],
    [1_234_567, "1 234,567k F"],
  ])("%i s'affiche %s, sans jamais arrondir", (amount, expected) => {
    expect(plain(money({ ...fr, shortAmounts: true }, amount))).toBe(expected);
  });

  it("en entier par défaut ; en anglais, le point décimal", () => {
    expect(plain(money(fr, 74_500))).toBe("74 500 F");
    expect(money({ ...en, shortAmounts: true }, 74_500)).toContain("74.5k");
  });
});
