import "server-only";
import path from "node:path";
import { promises as fs } from "node:fs";
import { v2 as cloudinary } from "cloudinary";
import { env } from "@/lib/env";
import { randomToken } from "@/lib/auth/password";
import { AppError } from "@/lib/errors";

/**
 * Media storage drivers. Every key is namespaced by store id:
 *   cloudinary: commerceos/<storeId>/<folder>/<random>
 *   local:      <storeId>/<random>.<ext>   (development only)
 */
export type StoredFile = { key: string; url: string; bytes: number; width?: number; height?: number; format: string };

export interface MediaDriver {
  name: "cloudinary" | "local";
  put(storeId: string, folder: string, data: Buffer, ext: string, mime: string): Promise<StoredFile>;
  remove(key: string): Promise<void>;
}

export const LOCAL_MEDIA_ROOT = path.join(process.cwd(), ".data", "uploads");

const local: MediaDriver = {
  name: "local",
  async put(storeId, _folder, data, ext) {
    const name = `${randomToken(12)}.${ext}`;
    const dir = path.join(LOCAL_MEDIA_ROOT, storeId);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), data);
    return { key: `${storeId}/${name}`, url: `/api/media/file/${storeId}/${name}`, bytes: data.length, format: ext };
  },
  async remove(key) {
    const target = path.join(LOCAL_MEDIA_ROOT, key);
    if (!target.startsWith(LOCAL_MEDIA_ROOT)) return;
    await fs.rm(target, { force: true });
  },
};

let cloudConfigured = false;
const cloud: MediaDriver = {
  name: "cloudinary",
  async put(storeId, folder, data) {
    if (!cloudConfigured) {
      cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });
      cloudConfigured = true;
    }
    const res = await new Promise<{ public_id: string; secure_url: string; bytes: number; width: number; height: number; format: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `commerceos/${storeId}/${folder}`, resource_type: "image", allowed_formats: ["jpg", "png", "webp", "gif", "avif"], overwrite: false, unique_filename: true },
        (err, result) => (err || !result ? reject(err ?? new Error("Upload failed")) : resolve(result as never)),
      );
      stream.end(data);
    });
    return { key: res.public_id, url: res.secure_url, bytes: res.bytes, width: res.width, height: res.height, format: res.format };
  },
  async remove(key) {
    await cloudinary.uploader.destroy(key, { resource_type: "image", invalidate: true });
  },
};

export function mediaDriver(): MediaDriver {
  if (env.mediaDriver === "cloudinary") {
    if (!env.cloudinaryConfigured) throw new AppError("INTERNAL", "Media storage is not configured");
    return cloud;
  }
  if (env.isProd && env.ALLOW_LOCAL_MEDIA_IN_PRODUCTION !== "true") {
    throw new AppError("INTERNAL", "Media storage is not configured. Set Cloudinary credentials.");
  }
  return local;
}

export function driverByName(name: "cloudinary" | "local"): MediaDriver {
  return name === "cloudinary" ? cloud : local;
}
