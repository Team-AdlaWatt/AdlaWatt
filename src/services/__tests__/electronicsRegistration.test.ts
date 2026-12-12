import type { MandatoryRegisterPayload } from "@/components/forms/MandatoryRegisterPanel";
import { registerElectronics } from "@/services/electronicsRegistration";

const mockEqFinal = jest.fn().mockResolvedValue({ error: null });
const mockEqFirst = jest.fn().mockReturnValue({ eq: mockEqFinal });
const mockUpdate = jest.fn().mockReturnValue({ eq: mockEqFirst });
const mockUpsert = jest.fn().mockResolvedValue({ error: null });
const mockInsert = jest.fn().mockResolvedValue({ error: null });
const mockFrom = jest.fn().mockReturnValue({ update: mockUpdate, upsert: mockUpsert, insert: mockInsert });

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn().mockResolvedValue({ id: "user1" }),
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

jest.mock("@/services/electronicsPhotoService", () => ({
  uploadElectronicsPhoto: jest.fn(),
}));

const baseDetection = {
  id: "detect1",
  deltaWatts: 10,
  prevTotal: 10,
  newTotal: 20,
};

const recentPayload = (overrides: Partial<MandatoryRegisterPayload>): MandatoryRegisterPayload => ({
  name: "LED Light Bulb",
  watts: 10,
  area: "Kitchen",
  imageUri: null,
  imageMimeType: null,
  useDefaultImage: true,
  detection: baseDetection,
  source: "recent",
  ...overrides,
});

describe("registerElectronics recent re-add image safety", () => {
  beforeEach(() => { jest.clearAllMocks(); });

  test("recent catalog re-add only re-selects; never writes image_url=null", async () => {
    await registerElectronics(recentPayload({
      recentType: "given",
      recentId: "app1",
      catalogKey: "catalog:general:led-light-bulb",
    }));

    expect(mockFrom).toHaveBeenCalledWith("electronics");
    expect(mockUpdate).toHaveBeenCalledWith({ selection: true, archive: false });
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty("image_url");
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockEqFirst).toHaveBeenCalledWith("user_id", "user1");
    expect(mockEqFinal).toHaveBeenCalledWith("app_id", "app1");
  });

  test("recent custom re-add preserves saved image_url", async () => {
    await registerElectronics(recentPayload({
      recentType: "custom",
      recentId: "app2",
      catalogKey: null,
    }));

    expect(mockUpdate).toHaveBeenCalledWith({ selection: true, archive: false });
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty("image_url");
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockEqFinal).toHaveBeenCalledWith("app_id", "app2");
  });
});
