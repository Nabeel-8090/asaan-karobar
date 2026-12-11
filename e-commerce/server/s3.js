import 'dotenv/config';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const DEFAULT_EXPIRES_SECONDS = 86400; // 24 hours
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // Refresh cached presigned URLs after 12 hours

let cachedClient = null;
let cachedConfigSignature = '';
const presignedUrlCache = new Map();

function readS3Config() {
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const region = (process.env.AWS_REGION || 'ap-southeast-2').trim();
  const bucket = (process.env.S3_BUCKET_NAME || '').trim();
  return { accessKeyId, secretAccessKey, region, bucket };
}

export function isS3Configured() {
  const { accessKeyId, secretAccessKey, region, bucket } = readS3Config();
  return Boolean(accessKeyId && secretAccessKey && region && bucket);
}

export function getBucketName() {
  return readS3Config().bucket;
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

export async function hydrateProductImages(product) {
  if (!product || !isS3Configured() || !product.s3Key) {
    return product;
  }
  const url = await getPresignedImageUrl(product.s3Key);
  if (!url) return product;
  return {
    ...product,
    images: [url],
  };
}

export async function hydrateProductsImages(products) {
  if (!Array.isArray(products) || !isS3Configured()) {
    return products;
  }
  return Promise.all(products.map(hydrateProductImages));
}
