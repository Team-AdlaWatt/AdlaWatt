import { renderedSharedHours } from "@/utils/renderedSharedHours";

const base = {
  solarW: 0,
  usableWh: 604.8,
  online: true,
  cutoff: false,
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

  test("rendered-only total uses rendered watts with no inverter allowance", () => {
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 54 }],
      }),
    ).toBe("11h 12m");
  });

  test("removing one rendered item recalculates from remaining rendered items", () => {
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }, { watts: 65 }],
      }),
    ).toBe("4h 19m");
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 75 }],
      }),
    ).toBe("8h 4m");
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
    ).toBe("Charging!");
    expect(
      renderedSharedHours({
        ...base,
        renderedElectronics: [{ watts: 1 }],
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
