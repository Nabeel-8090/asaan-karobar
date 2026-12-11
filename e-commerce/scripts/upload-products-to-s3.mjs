import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBucketName, isS3Configured, uploadToS3 } from '../server/s3.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..');
const productsPath = path.join(rootDir, 'server', 'data', 'products.json');
const backupPath = path.join(rootDir, 'server', 'data', 'products.backup.json');
const assetsDir = path.join(rootDir, 's3-assets');
const manifestPath = path.join(assetsDir, 'manifest.json');

function contentTypeFor(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function formatAwsError(err) {
  const code = err?.Code || err?.name || err?.$metadata?.httpStatusCode || 'S3Error';
  const message = err?.message || String(err);
  return `${code}: ${message}`;
}

async function uploadSingleProduct(product, manifest) {
  const entry = manifest[product.id];
  if (!entry || !entry.key || !entry.filename) {
    throw new Error(`Missing manifest entry for product ${product.id}`);
  }
  const localPath = path.join(assetsDir, entry.key);
  if (!fs.existsSync(localPath)) {
    throw new Error(`Missing local asset file: ${localPath}`);
  }
  const fileBuffer = fs.readFileSync(localPath);
  const s3Key = `Products/${entry.filename}`;
  const contentType = contentTypeFor(entry.filename);
  const presignedUrl = await uploadToS3(fileBuffer, s3Key, contentType);
  return { productId: product.id, s3Key, presignedUrl };
}

async function main() {
  if (!isS3Configured()) {
    console.error('Error: AWS S3 environment variables are missing in e-commerce/.env.');
    process.exit(1);
  }
  if (!fs.existsSync(manifestPath)) {
    console.error(`Error: Manifest not found at ${manifestPath}. Run "npm run images:download" first.`);
    process.exit(1);
  }

  const products = JSON.parse(fs.readFileSync(productsPath, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const bucket = getBucketName();

  console.log(`Uploading ${products.length} product images to s3://${bucket}/Products/ ...`);

  // Fail-fast probe on item #1 before uploading the remaining 199 files
  const uploadedById = new Map();
  try {
    const firstResult = await uploadSingleProduct(products[0], manifest);
    uploadedById.set(firstResult.productId, firstResult);
    console.log(`Probe #1 succeeded: ${firstResult.s3Key}`);
  } catch (error) {
    console.error(`Fail-fast probe failed on "${products[0]?.id}": ${formatAwsError(error)}`);
    process.exit(1);
  }

  const failures = [];
  const rest = products.slice(1);
  const concurrency = 6;

  for (let i = 0; i < rest.length; i += concurrency) {
    const batch = rest.slice(i, i + concurrency);
    const results = await Promise.allSettled(
      batch.map((product) => uploadSingleProduct(product, manifest)),
    );
    for (const [idx, result] of results.entries()) {
      const product = batch[idx];
      if (result.status === 'fulfilled') {
        uploadedById.set(result.value.productId, result.value);
      } else {
        failures.push({
          productId: product.id,
          error: formatAwsError(result.reason),
        });
      }
    }
    process.stdout.write(`\rUploaded: ${uploadedById.size}/${products.length}`);
  }

  console.log('');
  if (failures.length > 0) {
    console.error(`Aborted with ${failures.length} upload failure(s):`, failures.slice(0, 5));
    process.exit(1);
  }

  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, `${JSON.stringify(products, null, 2)}\n`, 'utf8');
  }

  const updatedProducts = products.map((product) => {
    const uploaded = uploadedById.get(product.id);
    if (!uploaded) return product;
    return {
      ...product,
      s3Key: uploaded.s3Key,
      images: [uploaded.presignedUrl],
    };
  });

  const tmpPath = `${productsPath}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(updatedProducts, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, productsPath);

  console.log(`Successfully uploaded all ${uploadedById.size} images to s3://${bucket}/Products/ and updated products.json.`);
}

main();
