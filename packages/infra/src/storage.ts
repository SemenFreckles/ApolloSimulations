import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  CreateBucketCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  ListPartsCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  PutBucketCorsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Readable } from "node:stream";
import { env } from "@apollo/config";

function makeClient(endpoint: string) {
  const e = env();
  return new S3Client({
    endpoint,
    region: e.S3_REGION,
    forcePathStyle: e.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY },
    // Presigned part URLs are used by browsers, which don't send SDK checksum headers.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

let internal: S3Client | undefined;
let external: S3Client | undefined;
const s3 = () => (internal ??= makeClient(env().S3_ENDPOINT));
/** Client that signs URLs against the endpoint browsers can reach. */
const s3Public = () => (external ??= makeClient(env().S3_PUBLIC_ENDPOINT || env().S3_ENDPOINT));
const Bucket = () => env().S3_BUCKET;

export async function ensureBucket() {
  try {
    await s3().send(new HeadBucketCommand({ Bucket: Bucket() }));
  } catch {
    await s3().send(new CreateBucketCommand({ Bucket: Bucket() }));
  }
  // Browsers PUT upload parts straight to the bucket from the app origin.
  try {
    await s3().send(
      new PutBucketCorsCommand({
        Bucket: Bucket(),
        CORSConfiguration: {
          CORSRules: [{ AllowedOrigins: [env().APP_URL], AllowedMethods: ["PUT"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }],
        },
      }),
    );
  } catch (err) {
    // MinIO configures CORS server-wide (allow-all by default) and rejects per-bucket rules.
    console.warn(`[storage] bucket CORS not applied (${(err as Error).name}); relying on the server default`);
  }
}

export async function putObject(key: string, body: Buffer | Uint8Array | string, contentType: string, extra: { contentEncoding?: string; cacheControl?: string } = {}) {
  await s3().send(
    new PutObjectCommand({ Bucket: Bucket(), Key: key, Body: body, ContentType: contentType, ContentEncoding: extra.contentEncoding, CacheControl: extra.cacheControl }),
  );
}

export interface StoredObject {
  body: Readable;
  contentLength?: number;
  contentType?: string;
  contentRange?: string;
}

/** Returns null when the object does not exist. */
export async function getObject(key: string, range?: string): Promise<StoredObject | null> {
  try {
    const res = await s3().send(new GetObjectCommand({ Bucket: Bucket(), Key: key, Range: range }));
    return { body: res.Body as Readable, contentLength: res.ContentLength, contentType: res.ContentType, contentRange: res.ContentRange };
  } catch (err) {
    const name = (err as { name?: string }).name;
    if (name === "NoSuchKey" || name === "NotFound") return null;
    throw err;
  }
}

export async function getObjectBuffer(key: string): Promise<Buffer | null> {
  const obj = await getObject(key);
  if (!obj) return null;
  const chunks: Buffer[] = [];
  for await (const c of obj.body) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

export async function createMultipartUpload(key: string, contentType: string): Promise<string> {
  const res = await s3().send(new CreateMultipartUploadCommand({ Bucket: Bucket(), Key: key, ContentType: contentType }));
  return res.UploadId!;
}

/** Presigned URL the browser PUTs one part to. The file never passes through the app server. */
export function presignPart(key: string, uploadId: string, partNumber: number): Promise<string> {
  return getSignedUrl(s3Public(), new UploadPartCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId, PartNumber: partNumber }), { expiresIn: 6 * 3600 });
}

/**
 * Completes a multipart upload and returns the object's size. The part list comes from the
 * bucket itself (ListParts), so a client can't claim parts it never sent. `clientParts` (the
 * ETags the browser saw) is only a fallback for S3 emulators that don't implement ListParts.
 */
export async function completeMultipartUpload(key: string, uploadId: string, clientParts: { PartNumber: number; ETag: string }[] = []): Promise<number> {
  let parts: { PartNumber: number; ETag: string }[] = [];
  try {
    let marker: string | undefined;
    do {
      const page = await s3().send(new ListPartsCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId, PartNumberMarker: marker }));
      for (const p of page.Parts ?? []) parts.push({ PartNumber: p.PartNumber!, ETag: p.ETag! });
      marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
    } while (marker);
  } catch (err) {
    const name = (err as { name?: string }).name;
    if (name !== "MethodNotAllowed" && name !== "NotImplemented") throw err;
    parts = clientParts;
  }
  if (parts.length === 0) throw new Error("No parts were uploaded");
  parts.sort((a, b) => a.PartNumber - b.PartNumber);
  await s3().send(new CompleteMultipartUploadCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts } }));
  const head = await s3().send(new HeadObjectCommand({ Bucket: Bucket(), Key: key }));
  return head.ContentLength ?? 0;
}

export async function abortMultipartUpload(key: string, uploadId: string) {
  await s3().send(new AbortMultipartUploadCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId })).catch(() => {});
}

export async function deletePrefix(prefix: string) {
  let token: string | undefined;
  do {
    const page = await s3().send(new ListObjectsV2Command({ Bucket: Bucket(), Prefix: prefix, ContinuationToken: token }));
    const keys = (page.Contents ?? []).map((o) => ({ Key: o.Key! }));
    if (keys.length) await s3().send(new DeleteObjectsCommand({ Bucket: Bucket(), Delete: { Objects: keys } }));
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}

/** Every key under a prefix. */
export async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await s3().send(new ListObjectsV2Command({ Bucket: Bucket(), Prefix: prefix, ContinuationToken: token }));
    for (const o of page.Contents ?? []) if (o.Key) keys.push(o.Key);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

/** Streams a local file into the bucket without buffering it in memory. */
export async function putFile(key: string, path: string, size: number, contentType: string) {
  const { createReadStream } = await import("node:fs");
  await s3().send(new PutObjectCommand({ Bucket: Bucket(), Key: key, Body: createReadStream(path), ContentLength: size, ContentType: contentType }));
}

export async function downloadToFile(key: string, path: string): Promise<boolean> {
  const obj = await getObject(key);
  if (!obj) return false;
  const { createWriteStream } = await import("node:fs");
  const { pipeline } = await import("node:stream/promises");
  await pipeline(obj.body, createWriteStream(path));
  return true;
}
