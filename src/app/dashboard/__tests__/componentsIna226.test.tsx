import { componentImages } from "../components";

const INA226_IMAGE = require("@/assets/images/components/INA226.png");

describe("Components INA226 rendering", () => {
  it("maps INA226 Solar + INA226 Load to bundled INA226.png", () => {
    expect(componentImages["INA226 Solar"]).toBe(
      INA226_IMAGE,
    );
    expect(componentImages["INA226 Load"]).toBe(
      INA226_IMAGE,
    );
    expect(componentImages["INA226 Solar"]).toBe(
      componentImages["INA226 Load"],
    );
  });
});
