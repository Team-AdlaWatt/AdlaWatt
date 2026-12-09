import { renderedSharedHours } from "@/utils/renderedSharedHours";

const base = {
  solarW: 0,
  usableWh: 604.8,
  online: true,
  cutoff: false,
  inverterW: 6,
};

describe("renderedSharedHours", () => {
  test("recalculates shared runtime when rendered electronics are removed", () => {
    const laptop = { watts: 65 };
    const fan = { watts: 75 };

    const both = renderedSharedHours({
      ...base,
      renderedElectronics: [laptop, fan],
    });
    const laptopOnly = renderedSharedHours({
      ...base,
      renderedElectronics: [laptop],
    });
    const fanOnly = renderedSharedHours({
      ...base,
      renderedElectronics: [fan],
    });
    const none = renderedSharedHours({
      ...base,
      renderedElectronics: [],
    });

    expect(both).not.toBe(laptopOnly);
    expect(laptopOnly).not.toBe(fanOnly);
    expect(laptopOnly).not.toBe(none);
    expect(none).toBe("No load");
  });

  test("rendered-only total includes rendered watts and inverter idle", () => {
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 54 }],
      }),
    ).toBe("10h 5m");
  });

  test("removing one rendered item recalculates from remaining rendered items", () => {
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }, { watts: 65 }],
      }),
    ).toBe("4h 9m");
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }],
      }),
    ).toBe("7h 28m");
  });

  test("handles solar, cutoff, offline, invalid watts, and 12h+", () => {
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }],
        solarW: 1000,
      }),
    ).toBe("Charging!");
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: NaN }],
      }),
    ).toBe("12h+"); // inverter idle still contributes
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 1 }],
        inverterW: 0,
      }),
    ).toBe("12h+");
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }],
        cutoff: true,
      }),
    ).toBe("—");
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }],
        online: false,
      }),
    ).toBe("—");
  });
});
