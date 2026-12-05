import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * File storage (PLAN.md §10): Cloudflare R2, private bucket, short-lived
 * signed download links. Without R2 settings (local development only) files
 * go to ./.exports and are streamed by the download route.
 */

/** How long a download link works. */
export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

export interface Storage {
  readonly kind: "r2" | "local";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** A link the browser can download from (R2), or null to stream via `get` (local). */
  downloadUrl(key: string, filename: string): Promise<string | null>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

/** Keys are app-generated, but never let one escape its folder. */
export function assertSafeKey(key: string): string {
  if (!/^[a-z0-9][a-z0-9/_.-]*$/i.test(key) || key.includes("..") || key.includes("//")) {
    throw new Error(`Unsafe storage key: ${key}`);
  }
  return key;
}

/** RFC 6266 attachment header with an ASCII fallback and a UTF-8 name. */
export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function r2FromEnv(env: Record<string, string | undefined>): Storage | null {
  const account = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = env.R2_BUCKET?.trim();
  if (!account || !accessKeyId || !secretAccessKey || !bucket) return null;

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return {
    kind: "r2",
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: assertSafeKey(key), Body: body, ContentType: contentType }));
    },
    async downloadUrl(key, filename) {
      return getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: bucket, Key: assertSafeKey(key), ResponseContentDisposition: contentDisposition(filename) }),
        { expiresIn: DOWNLOAD_URL_TTL_SECONDS },
      );
    },
    async get(key) {
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: assertSafeKey(key) }));
      return Buffer.from(await res.Body!.transformToByteArray());
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: assertSafeKey(key) }));
    },
  };
}

function localStorage(root: string): Storage {
  const file = (key: string) => path.join(root, assertSafeKey(key));
  return {
    kind: "local",
    async put(key, body) {
      await mkdir(path.dirname(file(key)), { recursive: true });
      await writeFile(file(key), body);
    },
    async downloadUrl() {
      return null;
    },
    async get(key) {
      return readFile(file(key));
    },
    async delete(key) {
      await rm(file(key), { force: true });
    },
  };
}

let cached: Storage | undefined;

export function getStorage(env: Record<string, string | undefined> = process.env): Storage {
  if (cached && env === process.env) return cached;
  const r2 = r2FromEnv(env);
  let storage: Storage;
  if (r2) storage = r2;
  else if (env.NODE_ENV === "production") {
    throw new Error("File storage isn't configured: set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.");
  } else storage = localStorage(path.join(process.cwd(), ".exports"));
  if (env === process.env) cached = storage;
  return storage;
}
