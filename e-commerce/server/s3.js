import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const DEFAULT_EXPIRES_SECONDS = 86400; // 24 hours
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // Refresh cached presigned URLs after 12 hours

const here = path.dirname(fileURLToPath(import.meta.url));
const assetsManifestPath = path.resolve(here, '..', 's3-assets', 'manifest.json');

let cachedClient = null;
let cachedConfigSignature = '';
let cachedLocalManifest = null;
const presignedUrlCache = new Map();

function readS3Config() {
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const region = (process.env.AWS_REGION || 'ap-southeast-2').trim();
  const bucket = (process.env.S3_BUCKET_NAME || '').trim();
  return { accessKeyId, secretAccessKey, region, bucket };
}

export function isLocalImagesEnabled() {
  return String(process.env.USE_LOCAL_IMAGES || '').trim().toLowerCase() === 'true';
}

export function isS3ImagesEnabled() {
  return String(process.env.USE_S3_IMAGES || '').trim().toLowerCase() === 'true';
}

export function isS3Configured() {
  const { accessKeyId, secretAccessKey, region, bucket } = readS3Config();
  return Boolean(accessKeyId && secretAccessKey && region && bucket);
}

export function getBucketName() {
  return readS3Config().bucket;
}

function getLocalAssetKey(productId) {
  if (!productId) return '';
  if (!cachedLocalManifest) {
    cachedLocalManifest = new Map();
    try {
      if (fs.existsSync(assetsManifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(assetsManifestPath, 'utf8'));
        for (const [id, entry] of Object.entries(parsed || {})) {
          if (entry && entry.key) {
            cachedLocalManifest.set(id, String(entry.key).replace(/^\/+/, ''));
          }
        }
      }
    } catch {
      cachedLocalManifest = new Map();
    }
  }
  return cachedLocalManifest.get(productId) || '';
}

function getS3Client() {
  const { accessKeyId, secretAccessKey, region, bucket } = readS3Config();
  if (!accessKeyId || !secretAccessKey || !region || !bucket) {
    throw new Error('AWS S3 is not configured. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, and S3_BUCKET_NAME in .env.');
  }
  const signature = `${region}:${bucket}:${accessKeyId}`;
  if (!cachedClient || cachedConfigSignature !== signature) {
    cachedClient = new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
    cachedConfigSignature = signature;
  }
  return { client: cachedClient, bucket };
}

export async function getPresignedImageUrl(s3Key, expiresIn = DEFAULT_EXPIRES_SECONDS) {
  const key = String(s3Key || '').trim();
  if (!key) return '';

  const now = Date.now();
  const cached = presignedUrlCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }

  const { client, bucket } = getS3Client();
  const url = await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn },
  );
  presignedUrlCache.set(key, { url, expiresAt: now + CACHE_TTL_MS });
  return url;
}

export async function uploadToS3(fileBuffer, s3Key, contentType = 'image/jpeg') {
  const { client, bucket } = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: s3Key,
      Body: fileBuffer,
      ContentType: contentType,
    }),
  );

  const url = await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: s3Key }),
    { expiresIn: DEFAULT_EXPIRES_SECONDS },
  );
  presignedUrlCache.set(s3Key, { url, expiresAt: Date.now() + CACHE_TTL_MS });
  return url;
}

export async function hydrateProductImages(product, { absoluteBaseUrl = '' } = {}) {
  if (!product) return product;

  if (isS3ImagesEnabled() && isS3Configured() && product.s3Key) {
    const url = await getPresignedImageUrl(product.s3Key);
    return {
      ...product,
      images: url ? [url] : [],
    };
  }

  if (isLocalImagesEnabled()) {
    const localKey = getLocalAssetKey(product.id);
    if (localKey) {
      const prefix = String(absoluteBaseUrl || '').replace(/\/+$/, '');
      return {
        ...product,
        images: [`${prefix}/api/local-images/${localKey}`],
      };
    }
    return { ...product, images: [] };
  }

  return {
    ...product,
    images: [],
  };
}

export async function hydrateProductsImages(products, options = {}) {
  if (!Array.isArray(products)) {
    return products;
  }
  return Promise.all(products.map((product) => hydrateProductImages(product, options)));
}
