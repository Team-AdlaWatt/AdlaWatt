import {
  clearSelectedElectronics,
  fetchSelectedElectronics,
} from "@/services/electronicsService";

const mockGetAuthenticatedUserSafe = jest.fn();
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockFrom = jest.fn();
const mockUpdate = jest.fn();
const mockUpdateEqUser = jest.fn();
const mockUpdateEqSelection = jest.fn();

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: (...args: unknown[]) =>
    mockGetAuthenticatedUserSafe(...args),
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

describe("fetchSelectedElectronics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuthenticatedUserSafe.mockResolvedValue({ id: "user1" });
    mockFrom.mockReturnValue({ select: mockSelect, update: mockUpdate });
    mockSelect.mockReturnValue({ eq: mockEq });
  });

  test("returns only rows with selection=true (catalog and custom)", async () => {
    mockEq.mockResolvedValue({
      data: [
        {
          app_id: "app_catalog_on",
          electronics_name: "LED Light Bulb",
          type: "given",
          catalog_key: "catalog:general:led-light-bulb",
          watts: 18,
          selection: true,
          archive: false,
          user_id: "user1",
          image_url: null,
          area: "General",
        },
        {
          app_id: "app_catalog_off",
          electronics_name: "Stand Fan",
          type: "given",
          catalog_key: "catalog:general:stand-fan",
          watts: 75,
          selection: false, // unplugged catalog item must not be rendered
          archive: false,
          user_id: "user1",
          image_url: null,
          area: "General",
        },
        {
          app_id: "app_custom_on",
          electronics_name: "My Speaker",
          type: "custom",
          catalog_key: null,
          watts: 20,
          selection: true,
          archive: false,
          user_id: "user1",
          image_url: null,
          area: "Bedroom",
        },
        {
          app_id: "app_custom_off",
          electronics_name: "Old TV",
          type: "custom",
          catalog_key: null,
          watts: 100,
          selection: false,
          archive: false,
          user_id: "user1",
          image_url: null,
          area: "Living Area",
        },
      ],
      error: null,
    });

    const items = await fetchSelectedElectronics();

    expect(mockFrom).toHaveBeenCalledWith("electronics");
    expect(mockSelect).toHaveBeenCalledWith(
      "app_id, electronics_name, type, catalog_key, watts, selection, archive, user_id, image_url, area",
    );
    expect(mockEq).toHaveBeenCalledWith("user_id", "user1");
    expect(items.map((i) => i.appId)).toEqual(["app_catalog_on", "app_custom_on"]);
    expect(items.find((i) => i.appId === "app_catalog_off")).toBeUndefined();
    expect(items.find((i) => i.appId === "app_custom_off")).toBeUndefined();
  });
});

describe("clearSelectedElectronics (zero-load auto-clear)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuthenticatedUserSafe.mockResolvedValue({ id: "user1" });
    mockFrom.mockReturnValue({ update: mockUpdate });
    mockUpdate.mockReturnValue({ eq: mockUpdateEqUser });
    mockUpdateEqUser.mockReturnValue({ eq: mockUpdateEqSelection });
  });

  test("unsets selection for every plugged row of the signed-in user", async () => {
    mockUpdateEqSelection.mockResolvedValue({ error: null });

    const cleared = await clearSelectedElectronics();

    expect(cleared).toBe(true);
    expect(mockFrom).toHaveBeenCalledWith("electronics");
    expect(mockUpdate).toHaveBeenCalledWith({ selection: false });
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty("archive");
    expect(mockUpdateEqUser).toHaveBeenCalledWith("user_id", "user1");
    expect(mockUpdateEqSelection).toHaveBeenCalledWith("selection", true);
  });

  test("does nothing when no user is signed in", async () => {
    mockGetAuthenticatedUserSafe.mockResolvedValue(null);

    const cleared = await clearSelectedElectronics();

    expect(cleared).toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  test("reports failure when Supabase rejects the update", async () => {
    mockUpdateEqSelection.mockResolvedValue({ error: { message: "denied" } });

    const cleared = await clearSelectedElectronics();

    expect(cleared).toBe(false);
  });
});
