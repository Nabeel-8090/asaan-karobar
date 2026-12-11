import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rawBaseUrl = process.argv[2];
if (!rawBaseUrl) {
  console.error('Usage: npm run images:use-s3 -- https://YOUR_BUCKET.s3.YOUR_REGION.amazonaws.com/products');
  process.exit(1);
}

let parsedBase;
try {
  parsedBase = new URL(rawBaseUrl);
  if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') {
    throw new Error('Invalid protocol');
  }
} catch {
  console.error('Error: Provide a valid http:// or https:// S3/CloudFront base URL.');
  process.exit(1);
}

const baseUrl = rawBaseUrl.replace(/\/+$/, '');
const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..');
const productsPath = path.join(rootDir, 'server', 'data', 'products.json');
const backupPath = path.join(rootDir, 'server', 'data', 'products.backup.json');
const manifestPath = path.join(rootDir, 's3-assets', 'manifest.json');

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const products = JSON.parse(fs.readFileSync(productsPath, 'utf8'));
const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : {};

fs.writeFileSync(backupPath, `${JSON.stringify(products, null, 2)}\n`, 'utf8');

const updated = products.map((product) => {
  const entry = manifest[product.id];
  let key;
  if (entry?.key) {
    key = entry.key;
  } else {
    const extMatch = String(product.images?.[0] || '').match(/\.(webp|png|jpe?g)(?:\?|$)/i);
    const ext = extMatch
      ? (extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase())
      : 'jpg';
    key = `${slugify(product.category)}/${product.slug}.${ext}`;
  }
  return {
    ...product,
    images: [`${baseUrl}/${key}`],
  };
});

const temporaryPath = `${productsPath}.tmp`;
fs.writeFileSync(temporaryPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
fs.renameSync(temporaryPath, productsPath);

console.log(`Updated ${updated.length} product image URLs to prefix: ${baseUrl}/`);
console.log(`Original catalog backed up to: ${backupPath}`);
