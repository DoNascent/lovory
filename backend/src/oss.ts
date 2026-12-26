import OSS from 'ali-oss';
import crypto from 'node:crypto';
import { config, hasAliyunCredentials } from './config.js';

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

let cachedClient: OSS | null = null;

// Deterministic in-memory cache for signed GET URLs so repeated API calls return the EXACT
// same OSS URL within a time window -> 100% browser HTTP disk cache hits instead of cache-busting!
const MAX_SIGNED_URL_CACHE = 5000;
const signedGetCache = new Map<string, { url: string; validUntil: number }>();

function invalidateSignedUrlCache(objectKey: string): void {
  const prefix = `${objectKey}:`;
  for (const k of signedGetCache.keys()) {
    if (k.startsWith(prefix)) signedGetCache.delete(k);
  }
}

function getClient(): OSS {
  if (!hasAliyunCredentials()) {
    throw new Error('OSS credentials are not configured');
  }
  if (!cachedClient) {
    const ossRegion = config.oss.region.startsWith('oss-')
      ? config.oss.region
      : `oss-${config.oss.region}`;
    cachedClient = new OSS({
      region: ossRegion,
      bucket: config.oss.bucket,
      accessKeyId: config.aliyun.accessKeyId,
      accessKeySecret: config.aliyun.accessKeySecret,
      secure: true,
      authorizationV4: true,
    } as OSS.Options);
  }
  return cachedClient;
}

export function isValidObjectKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  if (key.startsWith('/') || key.includes('..') || key.includes('\\')) return false;
  return (
    key.startsWith('uploads/') ||
    key.startsWith('avatars/') ||
    key.startsWith('assets/') ||
    key.startsWith('healthcheck/')
  );
}

/** Strictly restricts user-submitted media keys so clients can NEVER reference or delete platform `assets/`! */
export function isValidUserUploadKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  if (key.startsWith('/') || key.includes('..') || key.includes('\\')) return false;
  return key.startsWith('uploads/') || key.startsWith('avatars/');
}

export function validateUploadRequest(
  purpose: string,
  contentType: string,
  sizeBytes: number,
): { ext: string; prefix: string } {
  const normalizedMime = contentType.split(';')[0].trim().toLowerCase();
  const ext = ALLOWED_MIME_EXT[normalizedMime];
  if (!ext) {
    throw new Error(`不支持的文件类型: ${contentType}`);
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    throw new Error('文件大小超出限制（单文件最大 10MB）');
  }
  const prefix =
    purpose === 'avatar' ? 'avatars' : purpose === 'cover' ? 'uploads/covers' : 'uploads';
  return { ext, prefix };
}

export function generateObjectKey(prefix: string, ext: string): string {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = crypto.randomUUID().replace(/-/g, '');
  return `${prefix}/${yyyy}/${mm}/${id}.${ext}`;
}

export async function signPutUrl(
  objectKey: string,
  contentType: string,
  expiresSeconds = config.oss.uploadTtlSeconds,
): Promise<string> {
  if (!isValidObjectKey(objectKey)) {
    throw new Error('非法对象路径');
  }
  const client = getClient() as unknown as {
    signatureUrlV4?: (
      method: string,
      expires: number,
      request?: { headers?: Record<string, string> },
      objectName?: string,
    ) => Promise<string>;
    signatureUrl: (name: string, options?: Record<string, unknown>) => string;
  };

  if (typeof client.signatureUrlV4 === 'function') {
    return await client.signatureUrlV4(
      'PUT',
      expiresSeconds,
      {
        headers: {
          'Content-Type': contentType,
        },
      },
      objectKey,
    );
  }

  return client.signatureUrl(objectKey, {
    method: 'PUT',
    expires: expiresSeconds,
    'Content-Type': contentType,
  });
}

export async function signGetUrl(
  objectKey: string,
  expiresSeconds = config.oss.downloadTtlSeconds,
): Promise<string> {
  if (!isValidObjectKey(objectKey)) {
    throw new Error('非法对象路径');
  }

  const cacheKey = `${objectKey}:${expiresSeconds}`;
  const now = Date.now();
  const cached = signedGetCache.get(cacheKey);
  if (cached && cached.validUntil > now) {
    // True LRU promotion so hot showcase/model URLs are never evicted first
    signedGetCache.delete(cacheKey);
    signedGetCache.set(cacheKey, cached);
    return cached.url;
  }

  const client = getClient() as unknown as {
    signatureUrlV4?: (
      method: string,
      expires: number,
      request?: Record<string, unknown>,
      objectName?: string,
    ) => Promise<string>;
    signatureUrl: (name: string, options?: Record<string, unknown>) => string;
  };

  let signedUrl: string;
  if (typeof client.signatureUrlV4 === 'function') {
    signedUrl = await client.signatureUrlV4('GET', expiresSeconds, {}, objectKey);
  } else {
    signedUrl = client.signatureUrl(objectKey, {
      method: 'GET',
      expires: expiresSeconds,
    });
  }

  // Reuse the same signed URL for strictly 50% of its TTL (never exceeds remaining validity!)
  const reuseMs = Math.floor(Math.max(0, expiresSeconds) * 500);
  if (reuseMs > 0) {
    if (signedGetCache.size >= MAX_SIGNED_URL_CACHE) {
      const oldestKey = signedGetCache.keys().next().value;
      if (oldestKey) signedGetCache.delete(oldestKey);
    }
    signedGetCache.set(cacheKey, { url: signedUrl, validUntil: now + reuseMs });
  }
  return signedUrl;
}

export async function objectExists(objectKey: string): Promise<boolean> {
  if (!isValidObjectKey(objectKey)) return false;
  try {
    const client = getClient();
    await client.head(objectKey);
    return true;
  } catch {
    return false;
  }
}

export async function putAssetBuffer(
  objectKey: string,
  buffer: Buffer,
  contentType: string,
  options?: { contentEncoding?: string; cacheControl?: string },
): Promise<void> {
  if (!isValidObjectKey(objectKey)) {
    throw new Error(`非法对象路径: ${objectKey}`);
  }
  const client = getClient();
  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': options?.cacheControl || 'public, max-age=604800, immutable',
  };
  if (options?.contentEncoding) {
    headers['Content-Encoding'] = options.contentEncoding;
  }
  await client.put(objectKey, buffer, { headers });
  invalidateSignedUrlCache(objectKey);
}

export async function deleteObjectBestEffort(objectKey: string): Promise<void> {
  // Hard safety guard: NEVER allow runtime user deletion paths to delete shared platform `assets/`!
  if (!isValidUserUploadKey(objectKey) || !hasAliyunCredentials()) return;
  invalidateSignedUrlCache(objectKey);
  try {
    const client = getClient();
    await client.delete(objectKey);
  } catch (err) {
    console.warn('[Lovory OSS] Delete failed (best-effort):', (err as Error).message);
  }
}
