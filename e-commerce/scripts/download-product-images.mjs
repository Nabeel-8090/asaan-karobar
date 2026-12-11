import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..');
const productsPath = path.join(rootDir, 'server', 'data', 'products.json');
const outDir = path.join(rootDir, 's3-assets');
const manifestPath = path.join(outDir, 'manifest.json');

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveExtension(url, contentType) {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('png')) return 'png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const match = String(url).match(/\.(webp|png|jpe?g)(?:\?|$)/i);
  if (match) {
    return match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  }
  return 'jpg';
}

async function downloadWithRetry(product) {
  const sourceUrl = product.images?.[0];
  if (!sourceUrl) throw new Error(`Product ${product.id} has no image URL`);
  const categorySlug = slugify(product.category || 'general');
  const categoryDir = path.join(outDir, categorySlug);
  fs.mkdirSync(categoryDir, { recursive: true });

  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(sourceUrl, {
        headers: { 'User-Agent': 'NEON-S3-Downloader/1.0' },
        signal: AbortSignal.timeout(10000),
      });
      if (response.status === 429) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${sourceUrl}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      const ext = resolveExtension(sourceUrl, response.headers.get('content-type'));
      const filename = `${product.slug}.${ext}`;
      const filePath = path.join(categoryDir, filename);
      fs.writeFileSync(filePath, buffer);
      return {
        productId: product.id,
        slug: product.slug,
        category: product.category,
        categorySlug,
        key: `${categorySlug}/${filename}`,
        filename,
        sourceUrl,
        bytes: buffer.length,
      };
    } catch (error) {
      lastErr = error;
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
  throw lastErr;
}

const products = JSON.parse(fs.readFileSync(productsPath, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

console.log(`Downloading ${products.length} product images into ${outDir}...`);
const manifest = {};
const failures = [];
const concurrency = 3;

for (let i = 0; i < products.length; i += concurrency) {
  const batch = products.slice(i, i + concurrency);
  const results = await Promise.allSettled(batch.map((product) => downloadWithRetry(product)));
  for (const [idx, result] of results.entries()) {
    const product = batch[idx];
    if (result.status === 'fulfilled') {
      manifest[product.id] = result.value;
    } else {
      failures.push({ id: product.id, error: result.reason?.message || 'Download failed' });
    }
  }
  process.stdout.write(`\rProgress: ${Math.min(i + batch.length, products.length)}/${products.length}`);
}

console.log('');
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

if (failures.length > 0) {
  console.error(`Completed with ${failures.length} failures:`, failures.slice(0, 5));
  process.exit(1);
}

console.log(`All ${Object.keys(manifest).length} images downloaded successfully.`);
console.log(`Manifest saved to ${manifestPath}`);
console.log('Next step: aws s3 sync ./s3-assets s3://YOUR_BUCKET_NAME/products --exclude "manifest.json"');
