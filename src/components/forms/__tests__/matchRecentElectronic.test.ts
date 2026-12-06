import { matchRecentElectronic, recentMatchTolerance } from "@/components/forms/MandatoryRegisterPanel";

describe("recent electronics matching", () => {
  it("tolerance = max(2W, 10%)", () => {
    expect(recentMatchTolerance(50)).toBe(5);
    expect(recentMatchTolerance(10)).toBe(2);
    expect(recentMatchTolerance(600)).toBe(60);
  });

  it("matches a little higher or lower when recent watts stay inside current load", () => {
    const m = matchRecentElectronic(50, 51, 80);
    expect(m.match).toBe(true);
    expect(m.tolerance).toBe(5);
    expect(m.lower).toBe(45);
    expect(m.upper).toBe(55);
    expect(m.insideCurrentLoad).toBe(true);
  });

  it("blocks when watts do not match", () => {
    expect(matchRecentElectronic(50, 75, 80).match).toBe(false);
  });

  it("blocks when recent watts are not inside current load detected", () => {
    const m = matchRecentElectronic(50, 51, 49);
    expect(m.insideCurrentLoad).toBe(false);
    expect(m.match).toBe(false);
  });

  it("blocks invalid watts", () => {
    expect(matchRecentElectronic(NaN, 50, 50).match).toBe(false);
    expect(matchRecentElectronic(50, NaN, 50).match).toBe(false);
  });
});
