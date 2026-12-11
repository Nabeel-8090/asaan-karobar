import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cron from 'node-cron';
import { hydrateProductImages } from './s3.js';

const DEFAULT_CRON_SCHEDULE = '*/5 * * * *'; // Testing: every 5 minutes. Weekly production: '0 9 * * 1'
const DEFAULT_KAROBAR_KEY = 'neon-karobar-studio-key-2026';

export function rankAndSelectTopProducts({ products, orders, reviews, topN = 10 }) {
  const salesByProduct = new Map();

  for (const order of orders || []) {
    const status = String(order.orderStatus || '');
    if (status === 'Cancelled' || status === 'Refunded') continue;
    const seenInOrder = new Set();
    for (const item of order.items || []) {
      const pid = item.productId;
      if (!pid) continue;
      const entry = salesByProduct.get(pid) || { unitsSold: 0, totalSales: 0, orderCount: 0 };
      const qty = Number(item.quantity) || 0;
      const revenue = Number(item.lineTotal) || (Number(item.unitPrice) || 0) * qty;
      entry.unitsSold += qty;
      entry.totalSales = Number((entry.totalSales + revenue).toFixed(2));
      if (!seenInOrder.has(pid)) {
        entry.orderCount += 1;
        seenInOrder.add(pid);
      }
      salesByProduct.set(pid, entry);
    }
  }

  const reviewsByProduct = new Map();
  for (const rev of reviews || []) {
    if (!rev?.productId) continue;
    if (!reviewsByProduct.has(rev.productId)) reviewsByProduct.set(rev.productId, []);
    reviewsByProduct.get(rev.productId).push(rev);
  }

  const eligible = (products || [])
    .filter((product) => product && product.active !== false && Number(product.stock) > 0)
    .map((product) => {
      const sales = salesByProduct.get(product.id) || { unitsSold: 0, totalSales: 0, orderCount: 0 };
      const productReviews = [...(reviewsByProduct.get(product.id) || [])]
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      const averageRating = Number(product.rating) || 0;
      const reviewCount = Math.max(Number(product.reviewCount) || 0, productReviews.length);

      let positiveReviewPct;
      if (productReviews.length > 0) {
        const positive = productReviews.filter((r) => Number(r.rating) >= 4).length;
        positiveReviewPct = Number(((positive / productReviews.length) * 100).toFixed(1));
      } else {
        positiveReviewPct = Number(Math.min(100, (averageRating / 5) * 100).toFixed(1));
      }

      return {
        product,
        unitsSold: sales.unitsSold,
        totalSales: sales.totalSales,
        orderCount: sales.orderCount,
        averageRating,
        reviewCount,
        positiveReviewPct,
        attachedReviews: productReviews.slice(0, 5).map((r) => ({
          customer_name: String(r.customerName || 'Verified Customer'),
          rating: Number(r.rating) || 5,
          title: String(r.title || ''),
          body: String(r.body || ''),
        })),
      };
    });

  if (eligible.length === 0) {
    return { topProducts: [], cycleHash: '', evaluatedCount: 0 };
  }

  const maxUnits = Math.max(1, ...eligible.map((e) => e.unitsSold));
  const maxSales = Math.max(1, ...eligible.map((e) => e.totalSales));
  const maxOrders = Math.max(1, ...eligible.map((e) => e.orderCount));
  const maxLogReviews = Math.max(1, ...eligible.map((e) => Math.log10(e.reviewCount + 1)));

  const scored = eligible.map((entry) => {
    const unitsScore = (entry.unitsSold / maxUnits) * 30;
    const salesScore = (entry.totalSales / maxSales) * 20;
    const ordersScore = (entry.orderCount / maxOrders) * 15;
    const ratingScore = (Math.min(5, Math.max(0, entry.averageRating)) / 5) * 15;
    const reviewVolScore = (Math.log10(entry.reviewCount + 1) / maxLogReviews) * 10;
    const positiveScore = (entry.positiveReviewPct / 100) * 10;
    const performanceScore = Number(
      (unitsScore + salesScore + ordersScore + ratingScore + reviewVolScore + positiveScore).toFixed(2),
    );

    return {
      product_id: entry.product.id,
      product_name: entry.product.title || entry.product.name,
      description: entry.product.description,
      category: entry.product.category || '',
      price: Number(entry.product.price),
      currency: 'PKR',
      image_url: entry.product.images?.[0] || '',
      total_sales: entry.totalSales,
      units_sold: entry.unitsSold,
      order_count: entry.orderCount,
      average_rating: entry.averageRating,
      review_count: entry.reviewCount,
      positive_review_pct: entry.positiveReviewPct,
      performance_score: performanceScore,
      reviews: entry.attachedReviews,
    };
  });

  scored.sort(
    (a, b) =>
      b.performance_score - a.performance_score
      || b.units_sold - a.units_sold
      || b.average_rating - a.average_rating
      || b.review_count - a.review_count
      || a.product_name.localeCompare(b.product_name),
  );

  const topProducts = scored.slice(0, Math.max(1, topN));
  const cycleHash = hashSelectedProducts(topProducts);

  return { topProducts, cycleHash, evaluatedCount: eligible.length };
}

function hashSelectedProducts(products) {
  const canonical = products.map((p) => ({
    product_id: p.product_id,
    product_name: p.product_name,
    description: p.description,
    price: p.price,
    total_sales: p.total_sales,
    units_sold: p.units_sold,
    average_rating: p.average_rating,
    review_count: p.review_count,
    reviews: p.reviews,
  }));
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex');
}

export function selectBatchFromPool(pool, startIndex = 0, batchSize = 2) {
  if (!Array.isArray(pool) || pool.length === 0) {
    return { selectedProducts: [], cycleHash: '', startIndex: 0 };
  }
  const count = Math.min(Math.max(1, batchSize), pool.length);
  const normalizedStart = ((startIndex % pool.length) + pool.length) % pool.length;
  const selectedProducts = [];
  for (let i = 0; i < count; i += 1) {
    selectedProducts.push(pool[(normalizedStart + i) % pool.length]);
  }
  return {
    selectedProducts,
    cycleHash: hashSelectedProducts(selectedProducts),
    startIndex: normalizedStart,
  };
}

export function createMarketingScheduler({ dataDirectory, readData }) {
  const historyPath = path.join(dataDirectory, 'marketing-history.json');
  const karobarStudioUrl = (process.env.KAROBAR_STUDIO_URL || 'http://localhost:8000').replace(/\/+$/, '');
  const karobarApiKey = (process.env.KAROBAR_API_KEY || DEFAULT_KAROBAR_KEY).trim() || DEFAULT_KAROBAR_KEY;
  const cronSchedule = (process.env.MARKETING_CRON_SCHEDULE || DEFAULT_CRON_SCHEDULE).trim();
  const topPoolSize = Math.max(2, Number.parseInt(process.env.MARKETING_TOP_N || '10', 10) || 10);
  const batchSize = Math.max(1, Number.parseInt(process.env.MARKETING_BATCH_SIZE || '2', 10) || 2);

  let isRunning = false;
  let scheduledTask = null;

  function readHistory() {
    try {
      if (fs.existsSync(historyPath)) {
        const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            lastSyncedHash: parsed.lastSyncedHash || null,
            currentRotationIndex: Number.isInteger(parsed.currentRotationIndex)
              ? parsed.currentRotationIndex
              : 0,
            runs: Array.isArray(parsed.runs) ? parsed.runs : [],
          };
        }
      }
    } catch {
      // fall through to clean default
    }
    return { lastSyncedHash: null, currentRotationIndex: 0, runs: [] };
  }

  function writeHistory(state) {
    fs.mkdirSync(dataDirectory, { recursive: true });
    const tmp = `${historyPath}.tmp`;
    const capped = {
      lastSyncedHash: state.lastSyncedHash || null,
      currentRotationIndex: Number.isInteger(state.currentRotationIndex)
        ? state.currentRotationIndex
        : 0,
      runs: (state.runs || []).slice(0, 50),
    };
    fs.writeFileSync(tmp, `${JSON.stringify(capped, null, 2)}\n`, 'utf8');
    fs.renameSync(tmp, historyPath);
  }

  function getSelectionPreview() {
    const products = readData('products');
    const orders = readData('orders');
    const reviews = readData('reviews');
    return rankAndSelectTopProducts({ products, orders, reviews, topN: topPoolSize });
  }

  async function postWithRetry(payload) {
    let lastError;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const response = await fetch(`${karobarStudioUrl}/api/marketing/generate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': karobarApiKey,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(120000),
        });
        const body = await response.json().catch(() => ({}));
        if (response.ok) {
          return { ok: true, status: response.status, body };
        }
        const detail = body.detail || body.error || `Karobar Studio returned HTTP ${response.status}`;
        if (response.status >= 500 && response.status !== 503 && attempt < 2) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        return { ok: false, status: response.status, error: detail };
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'Unable to reach Karobar Studio';
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
      }
    }
    return { ok: false, status: 502, error: lastError || 'Karobar Studio unreachable' };
  }

  async function runMarketingCycle({ triggerSource = 'cron', force = false } = {}) {
    if (isRunning) {
      console.log('[Karobar Marketing] Previous cycle still running; skipping overlapping trigger.');
      return { skipped: true, reason: 'already_running' };
    }

    isRunning = true;
    const timestamp = new Date().toISOString();
    try {
      const { topProducts: topPool, evaluatedCount } = getSelectionPreview();
      if (topPool.length === 0) {
        return { skipped: true, reason: 'no_eligible_products' };
      }

      const history = readHistory();
      const prevIndex = history.currentRotationIndex ?? 0;
      const targetIndex =
        force && history.lastSyncedHash ? (prevIndex + batchSize) % topPool.length : prevIndex % topPool.length;
      const { selectedProducts, cycleHash, startIndex } = selectBatchFromPool(
        topPool,
        targetIndex,
        batchSize,
      );
      const batchStart = startIndex + 1;
      const batchEnd = Math.min(startIndex + selectedProducts.length, topPool.length);

      if (!force && history.lastSyncedHash && history.lastSyncedHash === cycleHash) {
        console.log(`[Karobar Marketing] (${triggerSource}) No meaningful product changes detected; skipping duplicate generation.`);
        history.runs.unshift({
          timestamp,
          triggerSource,
          status: 'skipped_duplicate',
          cycleHash,
          productIds: selectedProducts.map((p) => p.product_id),
          postsCreated: 0,
        });
        writeHistory(history);
        return {
          status: 'skipped_duplicate',
          duplicate: true,
          cycleHash,
          evaluatedCount,
          poolSize: topPool.length,
          batchStart,
          batchEnd,
          selectedProducts,
          postsCreated: 0,
        };
      }

      console.log(
        `[Karobar Marketing] (${triggerSource}) Sending batch #${batchStart}-#${batchEnd} of Top ${topPool.length} to Karobar Studio: ${selectedProducts.map((p) => p.product_id).join(', ')}`,
      );

      const productsById = new Map(
        (readData('products') || [])
          .filter((item) => item && item.id)
          .map((item) => [item.id, item]),
      );
      const publicBase =
        (process.env.ECOMMERCE_PUBLIC_URL || '').trim().replace(/\/+$/, '')
        || `http://localhost:${process.env.PORT || 3001}`;
      const outboundProducts = await Promise.all(
        selectedProducts.map(async (item) => {
          const rawProduct = productsById.get(item.product_id);
          if (!rawProduct) return item;
          const hydrated = await hydrateProductImages(rawProduct, { absoluteBaseUrl: publicBase });
          return { ...item, image_url: hydrated?.images?.[0] || '' };
        }),
      );

      const result = await postWithRetry({
        trigger_source: triggerSource,
        cycle_hash: cycleHash,
        force,
        products: outboundProducts,
      });

      const latestHistory = readHistory();
      if (result.ok) {
        latestHistory.lastSyncedHash = cycleHash;
        latestHistory.currentRotationIndex = startIndex;
        const status = result.body?.duplicate ? 'skipped_duplicate' : 'completed';
        latestHistory.runs.unshift({
          timestamp,
          triggerSource,
          status,
          cycleHash,
          cycleId: result.body?.cycle_id || null,
          productIds: selectedProducts.map((p) => p.product_id),
          postsCreated: Number(result.body?.posts_created || 0),
        });
        writeHistory(latestHistory);
        console.log(
          `[Karobar Marketing] Cycle ${status} (postsCreated=${result.body?.posts_created ?? 0}).`,
        );
        return {
          status,
          duplicate: Boolean(result.body?.duplicate),
          cycleHash,
          evaluatedCount,
          poolSize: topPool.length,
          batchStart,
          batchEnd,
          selectedProducts,
          postsCreated: Number(result.body?.posts_created || 0),
          karobarResponse: result.body,
        };
      }

      latestHistory.runs.unshift({
        timestamp,
        triggerSource,
        status: 'failed',
        cycleHash,
        productIds: selectedProducts.map((p) => p.product_id),
        postsCreated: 0,
        statusCode: result.status,
        error: result.error,
      });
      writeHistory(latestHistory);
      console.warn(`[Karobar Marketing] Cycle failed (${result.status}): ${result.error}`);
      return {
        status: 'failed',
        statusCode: result.status,
        error: result.error,
        cycleHash,
        evaluatedCount,
        poolSize: topPool.length,
        batchStart,
        batchEnd,
        selectedProducts,
      };
    } finally {
      isRunning = false;
    }
  }

  function start() {
    if (process.env.MARKETING_CRON_ENABLED === 'false') {
      console.log('[Karobar Marketing] Cron scheduler disabled (MARKETING_CRON_ENABLED=false).');
      return;
    }
    if (!cron.validate(cronSchedule)) {
      console.error(`[Karobar Marketing] Invalid cron expression "${cronSchedule}"; scheduler not started.`);
      return;
    }
    scheduledTask = cron.schedule(cronSchedule, () => {
      void runMarketingCycle({ triggerSource: 'cron', force: false });
    });
    console.log(`[Karobar Marketing] Scheduler active (${cronSchedule}) -> ${karobarStudioUrl}`);
  }

  function stop() {
    if (scheduledTask) {
      scheduledTask.stop();
      scheduledTask = null;
    }
  }

  function getStatus() {
    const { topProducts, cycleHash, evaluatedCount } = getSelectionPreview();
    const history = readHistory();
    return {
      cronSchedule,
      cronEnabled: process.env.MARKETING_CRON_ENABLED !== 'false',
      karobarStudioUrl,
      topN: topPoolSize,
      batchSize,
      currentRotationIndex: history.currentRotationIndex ?? 0,
      evaluatedCount,
      cycleHash,
      lastSyncedHash: history.lastSyncedHash,
      selectedProducts: topProducts,
      recentRuns: history.runs.slice(0, 15),
    };
  }

  return {
    start,
    stop,
    runMarketingCycle,
    getStatus,
    karobarApiKey,
  };
}
