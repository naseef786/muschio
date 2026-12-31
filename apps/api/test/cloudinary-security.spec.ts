import { afterEach, describe, expect, it, vi } from "vitest";
import { CloudinaryService } from "../src/services/cloudinary.service";

describe("Cloudinary credential security", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails closed when credentials are missing", () => {
    vi.stubEnv("CLOUDINARY_WRITES_ENABLED", "true");
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "");
    vi.stubEnv("CLOUDINARY_API_KEY", "");
    vi.stubEnv("CLOUDINARY_API_SECRET", "");

    expect(() => CloudinaryService.generateSignature()).toThrow(
      "Cloudinary credentials are not fully configured",
    );
  });

  it("generates signatures from environment credentials", () => {
    vi.stubEnv("CLOUDINARY_WRITES_ENABLED", "true");
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test-cloud");
    vi.stubEnv("CLOUDINARY_API_KEY", "test-api-key");
    vi.stubEnv("CLOUDINARY_API_SECRET", "test-api-secret");

    const result = CloudinaryService.generateSignature("test-folder");

    expect(result.cloudName).toBe("test-cloud");
    expect(result.apiKey).toBe("test-api-key");
    expect(result.folder).toBe("test-folder");
    expect(result.signature).toMatch(/^[a-f0-9]{40}$/);
  });

  it("normalizes special characters in operator-provided brand folders", () => {
    expect(CloudinaryService.normalizeFolder("combined images for muschio/D&G")).toBe(
      "combined-images-for-muschio/d-and-g",
    );
    expect(CloudinaryService.normalizeFolder("Goldfield & Banks")).toBe("goldfield-and-banks");
  });

  it("blocks media writes in local mode by default", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("CLOUDINARY_WRITES_ENABLED", "false");
    expect(() => CloudinaryService.generateSignature()).toThrow("Media writes are disabled");
    await expect(CloudinaryService.uploadImage({ file: "data:image/png;base64,AA==" })).rejects.toThrow("Media writes are disabled");
  });
});
