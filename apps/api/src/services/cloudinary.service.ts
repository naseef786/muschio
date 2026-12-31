import crypto from "node:crypto";
import { ApiError } from "../middleware/error-handler";
import { applicationEnvironment } from "../config/runtime-env";

export interface CloudinaryUploadOptions {
  file: string; // Base64 data URI, HTTP/HTTPS URL, or local file buffer as data URI
  folder?: string;
  publicId?: string;
  fileName?: string;
  tags?: string[];
  overwrite?: boolean;
}

export interface CloudinaryUploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  createdAt: string;
  originalFilename?: string;
}

export interface CloudinaryAsset {
  publicId: string;
  secureUrl: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  createdAt: string;
  originalFilename?: string;
}

const ARABIC_TRANSLIT: Record<string, string> = {
  "\u0621": "", "\u0622": "a", "\u0623": "a", "\u0624": "w", "\u0625": "i", "\u0626": "y",
  "\u0627": "a", "\u0628": "b", "\u0629": "h", "\u062a": "t", "\u062b": "th", "\u062c": "j",
  "\u062d": "h", "\u062e": "kh", "\u062f": "d", "\u0630": "dh", "\u0631": "r", "\u0632": "z",
  "\u0633": "s", "\u0634": "sh", "\u0635": "s", "\u0636": "d", "\u0637": "t", "\u0638": "z",
  "\u0639": "a", "\u063a": "gh", "\u0641": "f", "\u0642": "q", "\u0643": "k", "\u0644": "l",
  "\u0645": "m", "\u0646": "n", "\u0647": "h", "\u0648": "w", "\u0649": "a", "\u064a": "y",
  "\u0660": "0", "\u0661": "1", "\u0662": "2", "\u0663": "3", "\u0664": "4",
  "\u0665": "5", "\u0666": "6", "\u0667": "7", "\u0668": "8", "\u0669": "9",
};

export class CloudinaryService {
  private static uploadLocks = new Map<string, Promise<unknown>>();

  /** Normalize operator-provided folder names into safe Cloudinary path segments. */
  static normalizeFolder(rawFolder = "muschio/general"): string {
    const normalized = rawFolder
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/&/g, " and ")
      .split(/[\\/]+/)
      .map((segment) => segment
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, ""))
      .filter(Boolean)
      .join("/");
    return normalized || "muschio/general";
  }

  private static assertWritesAllowed() {
    if (applicationEnvironment() !== "production" && process.env.CLOUDINARY_WRITES_ENABLED !== "true") {
      throw new ApiError(403, "MEDIA_WRITES_DISABLED", "Media writes are disabled outside production");
    }
  }

  private static getCredentials() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      throw new Error(
        "[SECURITY ERROR] Cloudinary credentials are not fully configured.",
      );
    }

    return { cloudName, apiKey, apiSecret };
  }

  /**
   * Uploads an image to Cloudinary (from a URL or base64 data URI)
   */
  private static sanitizePublicId(rawName: string): string {
    const withoutExt = rawName.replace(/\.[^.]+$/, "").trim();
    const transliterated = Array.from(withoutExt.normalize("NFKD"))
      .map((ch) => ARABIC_TRANSLIT[ch] ?? ch)
      .join("")
      .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "");
    const cleaned = transliterated
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "");
    const bounded = cleaned.slice(0, 100).replace(/-+$/g, "");
    if (bounded) return bounded;
    const hash = crypto.createHash("sha1").update(rawName || "image").digest("hex").slice(0, 8);
    return `image-${hash}`;
  }

  private static sanitizeOriginalFilename(rawName: string): string {
    return rawName
      .normalize("NFC")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/[\\/]/g, "-")
      .trim()
      .slice(0, 255);
  }

  private static withUploadLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.uploadLocks.get(key) || Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    const cleanup = current.then(
      () => {
        if (this.uploadLocks.get(key) === cleanup) {
          this.uploadLocks.delete(key);
        }
      },
      () => {
        if (this.uploadLocks.get(key) === cleanup) {
          this.uploadLocks.delete(key);
        }
      },
    );
    this.uploadLocks.set(key, cleanup);
    return current;
  }

  static async uploadImage(options: CloudinaryUploadOptions): Promise<CloudinaryUploadResult> {
    this.assertWritesAllowed();
    const folder = this.normalizeFolder(options.folder || "muschio/general");
    const derivedPublicId =
      options.publicId || (options.fileName ? this.sanitizePublicId(options.fileName) : undefined);
    const shouldSerialize = Boolean(derivedPublicId && !options.publicId && options.overwrite !== true);

    if (shouldSerialize) {
      return this.withUploadLock(`${folder}/${derivedPublicId}`, () =>
        this.performUpload(options, folder, derivedPublicId),
      );
    }

    return this.performUpload(options, folder, derivedPublicId);
  }

  private static async performUpload(
    options: CloudinaryUploadOptions,
    folder: string,
    derivedPublicId?: string,
  ): Promise<CloudinaryUploadResult> {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");

    const buildBody = (publicId?: string, overwriteOverride?: boolean): Record<string, any> => {
      const b: Record<string, any> = {
        file: options.file,
        folder,
        overwrite: overwriteOverride ?? options.overwrite ?? (options.publicId ? true : false),
      };
      if (publicId) {
        b.public_id = publicId;
        b.unique_filename = false;
      }
      if (options.fileName) {
        const originalFilename = this.sanitizeOriginalFilename(options.fileName);
        if (originalFilename) b.filename_override = originalFilename;
      }
      if (options.tags && options.tags.length > 0) {
        b.tags = options.tags.join(",");
      }
      return b;
    };

    const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
    const postUpload = async (body: Record<string, any>) => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      return { response, data };
    };

    let { response, data } = await postUpload(buildBody(derivedPublicId));

    // Retry with a readable collision suffix whenever Cloudinary rejects as existing OR returns existing: true
    if (derivedPublicId && !options.publicId && options.overwrite !== true) {
      const collisionCandidates = [
        `${derivedPublicId}-2`,
        `${derivedPublicId}-3`,
        `${derivedPublicId}-${crypto.randomBytes(2).toString("hex")}`,
        `${derivedPublicId}-${crypto.randomBytes(3).toString("hex")}`,
      ];
      for (const candidateId of collisionCandidates) {
        const isAlreadyExistsError =
          (!response.ok || data.error) &&
          /already exists/i.test(String(data.error?.message || ""));
        const returnedExistingAsset = response.ok && !data.error && data.existing === true;
        if (!isAlreadyExistsError && !returnedExistingAsset) {
          break;
        }
        ({ response, data } = await postUpload(buildBody(candidateId, false)));
      }
    }

    if (!response.ok || data.error) {
      throw new ApiError(
        response.status || 500,
        "CLOUDINARY_UPLOAD_ERROR",
        data.error?.message || "Failed to upload image to Cloudinary",
      );
    }

    return {
      url: data.url,
      secureUrl: data.secure_url,
      publicId: data.public_id,
      width: data.width,
      height: data.height,
      format: data.format,
      bytes: data.bytes,
      createdAt: data.created_at,
      originalFilename: data.original_filename || options.fileName,
    };
  }

  /**
   * Deletes an image from Cloudinary by its public ID
   */
  static async deleteImage(publicId: string): Promise<{ result: string }> {
    this.assertWritesAllowed();
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");

    const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ public_id: publicId }),
    });

    const data = await response.json();

    if (!response.ok || data.error) {
      throw new ApiError(
        response.status || 500,
        "CLOUDINARY_DELETE_ERROR",
        data.error?.message || "Failed to delete image from Cloudinary",
      );
    }

    return { result: data.result || "ok" };
  }

  /** Lists uploaded image assets for the authenticated admin media picker. */
  static async listImages(options: { prefix?: string; maxResults?: number; nextCursor?: string } = {}) {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const params = new URLSearchParams({
      type: "upload",
      max_results: String(Math.min(Math.max(options.maxResults || 40, 1), 100)),
    });
    if (options.prefix) params.set("prefix", this.normalizeFolder(options.prefix));
    if (options.nextCursor) params.set("next_cursor", options.nextCursor);

    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");
    const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload?${params.toString()}`;
    const response = await fetch(endpoint, { headers: { Authorization: `Basic ${auth}` } });
    const data = await response.json();
    if (!response.ok || data.error) {
      throw new ApiError(response.status || 500, "CLOUDINARY_LIBRARY_ERROR", data.error?.message || "Failed to load the Cloudinary media library");
    }

    return {
      assets: (data.resources || []).map((asset: any): CloudinaryAsset => ({
        publicId: asset.public_id,
        secureUrl: asset.secure_url,
        width: asset.width,
        height: asset.height,
        format: asset.format,
        bytes: asset.bytes,
        createdAt: asset.created_at,
        originalFilename: asset.original_filename,
      })),
      nextCursor: data.next_cursor,
    };
  }

  /**
   * Generates a signed payload for client-side direct uploads to Cloudinary
   */
  static generateSignature(folder = "muschio/uploads") {
    this.assertWritesAllowed();
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    folder = this.normalizeFolder(folder);
    const timestamp = Math.round(Date.now() / 1000);

    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

    return {
      signature,
      timestamp,
      apiKey,
      cloudName,
      folder,
    };
  }

  /**
   * Formats a CDN URL with automatic WebP/AVIF format and responsive sizing
   */
  static getOptimizedUrl(
    publicIdOrUrl: string,
    options?: { width?: number; height?: number; crop?: string; quality?: string },
  ): string {
    const { cloudName } = this.getCredentials();

    if (publicIdOrUrl.startsWith("http://") || publicIdOrUrl.startsWith("https://")) {
      if (publicIdOrUrl.includes("res.cloudinary.com")) {
        // Already a Cloudinary URL, inject transformations if requested
        const parts = publicIdOrUrl.split("/image/upload/");
        if (parts.length === 2 && options) {
          const transforms = [
            options.width ? `w_${options.width}` : null,
            options.height ? `h_${options.height}` : null,
            options.crop ? `c_${options.crop}` : "c_limit",
            options.quality || "q_auto",
            "f_auto",
          ]
            .filter(Boolean)
            .join(",");
          return `${parts[0]}/image/upload/${transforms}/${parts[1]}`;
        }
      }
      return publicIdOrUrl;
    }

    // Public ID provided
    const transforms = [
      options?.width ? `w_${options.width}` : null,
      options?.height ? `h_${options.height}` : null,
      options?.crop ? `c_${options.crop}` : "c_limit",
      options?.quality || "q_auto",
      "f_auto",
    ]
      .filter(Boolean)
      .join(",");

    return `https://res.cloudinary.com/${cloudName}/image/upload/${transforms}/${publicIdOrUrl}`;
  }
}
