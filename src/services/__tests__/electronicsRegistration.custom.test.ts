import type { MandatoryRegisterPayload } from "@/components/forms/MandatoryRegisterPanel";
import { resolveRow, type ElectronicsRow } from "@/constants/electronicsCatalog";
import { registerElectronics } from "@/services/electronicsRegistration";
import { uploadElectronicsPhoto } from "@/services/electronicsPhotoService";

const mockSingle = jest.fn();
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockEqFirst = jest.fn();
const mockEqSecond = jest.fn();
const mockEqFinal = jest.fn();
const mockFrom = jest.fn();
const mockDelete = jest.fn();
const mockGetAuthenticatedUserSafe = jest.fn();

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: (...args: unknown[]) => mockGetAuthenticatedUserSafe(...args),
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@/services/electronicsPhotoService", () => ({
  uploadElectronicsPhoto: jest.fn(),
}));

const mockUploadElectronicsPhoto = jest.mocked(uploadElectronicsPhoto);

const detection = {
  id: "detection1",
  deltaWatts: 20,
  prevTotal: 6,
  newTotal: 26,
  suggestedName: "",
  currentLoadW: 26,
};

function customPayload(overrides: Partial<MandatoryRegisterPayload> = {}): MandatoryRegisterPayload {
  return {
    name: " Kitchen Light ",
    watts: 20,
    area: " Kitchen ",
    imageUri: null,
    imageMimeType: null,
    useDefaultImage: true,
    detection,
    source: "detected",
    catalogKey: null,
    appId: null,
    ...overrides,
  };
}

describe("custom electronics table insertion", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuthenticatedUserSafe.mockResolvedValue({ id: "user1" });
    mockFrom.mockReturnValue({
      insert: mockInsert,
      update: mockUpdate,
      delete: mockDelete,
    });
    mockInsert.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ single: mockSingle });
    mockSingle.mockResolvedValue({
      data: { app_id: "app-custom1" },
      error: null,
    });
    mockUpdate.mockReturnValue({ eq: mockEqFirst });
    mockEqFirst.mockReturnValue({ eq: mockEqSecond });
    mockEqSecond.mockReturnValue({ eq: mockEqFinal });
    mockEqFinal.mockResolvedValue({ error: null });
  });

  test("MandatoryRegisterPanel source=detected inserts custom electronics with rendered fields + no duplicate app_id", async () => {
    await registerElectronics(customPayload());

    expect(mockFrom).toHaveBeenCalledWith("electronics");
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockInsert).toHaveBeenCalledWith({
      user_id: "user1",
      electronics_name: "Kitchen Light",
      type: "custom",
      watts: 20,
      area: "Kitchen",
      image_url: null,
      selection: true,
      archive: false,
      catalog_key: null,
    });

    const inserted = mockInsert.mock.calls[0][0] as Record<string, unknown>;
    expect(inserted).not.toHaveProperty("app_id"); // DB gen_random_uuid
    expect(inserted.type).toBe("custom");
    expect(inserted.type).not.toBe("detected");
    expect(inserted.type).not.toBe("custom ");
    expect(inserted.catalog_key).toBeNull();
    expect(inserted.archive).toBe(false);
    expect(inserted.selection).toBe(true);
    expect(inserted.image_url).toBeNull();
    expect(mockSelect).toHaveBeenCalledWith("app_id");
    expect(mockSingle).toHaveBeenCalledTimes(1);
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockUploadElectronicsPhoto).not.toHaveBeenCalled();
  });

  test("optional custom image is inserted first + attached to image_url after upload, without blocking INSERT", async () => {
    type UploadResult = Awaited<ReturnType<typeof uploadElectronicsPhoto>>;
    let resolveUpload!: (value: UploadResult) => void;
    const pendingUpload = new Promise<UploadResult>((resolve) => {
      resolveUpload = resolve;
    });
    mockUploadElectronicsPhoto.mockReturnValueOnce(pendingUpload);

    await registerElectronics(customPayload({
      name: "Desk Lamp",
      imageUri: "file:///photo.jpg",
      imageMimeType: "image/jpeg",
      useDefaultImage: false,
    }));

    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({
      type: "custom",
      image_url: null,
      electronics_name: "Desk Lamp",
    }));
    expect(mockSingle).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled(); // optional image can't block custom INSERT

    resolveUpload({
      success: true,
      url: "https://example.test/user1/photo.jpg",
    });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(mockUploadElectronicsPhoto).toHaveBeenCalledWith(
      "user1",
      "file:///photo.jpg",
      "image/jpeg",
    );
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({
      image_url: "https://example.test/user1/photo.jpg",
    });
    expect(mockUpdate.mock.calls[0][0]).toEqual({
      image_url: "https://example.test/user1/photo.jpg",
    });
    expect(mockEqFirst).toHaveBeenCalledWith("user_id", "user1");
    expect(mockEqSecond).toHaveBeenCalledWith("app_id", "app-custom1");
    expect(mockEqFinal).toHaveBeenCalledWith("type", "custom");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  test("failed optional image does not fail custom electronics insertion", async () => {
    mockUploadElectronicsPhoto.mockResolvedValueOnce({
      success: false,
      error: "Unable to upload that photo. Please try again.",
    });

    await expect(registerElectronics(customPayload({
      imageUri: "file:///bad.jpg",
      useDefaultImage: false,
    }))).resolves.toBeUndefined();

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test("Supabase INSERT error checked; failed custom insertion throws + no background image", async () => {
    mockSingle.mockResolvedValueOnce({ data: null, error: { message: "denied" } });

    await expect(registerElectronics(customPayload({
      imageUri: "file:///photo.jpg",
      useDefaultImage: false,
    }))).rejects.toThrow("denied");

    expect(mockUploadElectronicsPhoto).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });
});

describe("rendered custom electronics", () => {
  test("rendered custom uses app_id + rendered appId + rendered key + type source + name/watts/area/image + saved area", () => {
    const rendered = resolveRow({
      app_id: "app-custom1",
      user_id: "user1",
      electronics_name: "Kitchen Light",
      selection: true,
      type: "custom",
      catalog_key: null,
      archive: false,
      image_url: "https://example.test/photo.jpg",
      watts: 20,
      area: "Kitchen",
    } satisfies ElectronicsRow);

    expect(rendered).toMatchObject({
      id: "app-custom1",
      appId: "app-custom1",
      source: "custom",
      name: "Kitchen Light",
      watts: 20,
      area: "Kitchen",
      imageUrl: "https://example.test/photo.jpg",
      selected: true,
    });
    expect(rendered?.id).toBe("app-custom1");
  });
});
