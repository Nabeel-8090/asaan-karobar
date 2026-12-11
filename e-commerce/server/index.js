import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createMarketingScheduler } from './marketingScheduler.js';
import {
  getPresignedImageUrl,
  hydrateProductImages,
  hydrateProductsImages,
  isS3Configured,
} from './s3.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = process.env.DATA_DIRECTORY || path.join(here, 'data');
const files = {
  products: path.join(dataDirectory, 'products.json'),
  reviews: path.join(dataDirectory, 'reviews.json'),
  orders: path.join(dataDirectory, 'orders.json'),
};
const app = express();
const port = Number(process.env.PORT) || 3001;
const tcsApiUrl = (process.env.TCS_API_URL || 'http://localhost:4001').replace(/\/+$/, '');
const DEFAULT_TCS_DEV_SECRET = 'neon-tcs-shared-secret-2026';
const tcsSharedSecret = process.env.TCS_SHARED_SECRET || DEFAULT_TCS_DEV_SECRET;
const ecommerceWebhookUrl =
  process.env.ECOMMERCE_WEBHOOK_URL || `http://localhost:${port}/api/webhooks/tcs`;
const marketingScheduler = createMarketingScheduler({ dataDirectory, readData });
const ALLOWED_DELIVERY_STATUSES = [
  'Pending',
  'Dispatched',
  'In Transit',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Returned',
];
const orderStreamClients = new Map();

function restoreOrderStockOnce(order) {
  if (!order || order.stockRestored) return false;
  const products = readData('products');
  let changed = false;
  for (const item of order.items || []) {
    const product = products.find((entry) => entry.id === item.productId);
    if (product) {
      product.stock += Number(item.quantity) || 0;
      changed = true;
    }
  }
  if (changed) writeData('products', products);
  return true;
}

async function notifyTcsOrderAction(trackingId, actionPath, payload) {
  if (!trackingId) return { notified: false, error: 'No tracking ID assigned.' };
  try {
    const response = await fetch(
      `${tcsApiUrl}/api/shipments/${encodeURIComponent(trackingId)}/${actionPath}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': tcsSharedSecret,
        },
        body: JSON.stringify(payload || {}),
        signal: AbortSignal.timeout(35000),
      },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { notified: false, error: data.error || `TCS API HTTP ${response.status}` };
    }
    return { notified: true, shipment: data.shipment };
  } catch (error) {
    return {
      notified: false,
      error: error instanceof Error ? error.message : 'Unable to notify TCS Courier.',
    };
  }
}

function broadcastOrderUpdate(order) {
  if (!order || !order.id) return;
  const key = order.id.toLowerCase();
  const subscribers = orderStreamClients.get(key);
  if (!subscribers || subscribers.size === 0) return;

  const payload = `event: order-update\ndata: ${JSON.stringify(sanitizeOrderForClient(order))}\n\n`;
  for (const clientRes of subscribers) {
    try {
      clientRes.write(payload);
    } catch {
      // client disconnect will be cleaned up on close
    }
  }
}

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use('/api/local-images', express.static(path.resolve(here, '..', 's3-assets')));

function readData(name) {
  return JSON.parse(fs.readFileSync(files[name], 'utf8'));
}

function writeData(name, data) {
  const temporaryPath = `${files[name]}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, files[name]);
}

function cleanText(value, label, maxLength) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `${label} is required.`);
  }
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) {
    throw new ApiError(400, `${label} must be between 1 and ${maxLength} characters.`);
  }
  return cleaned;
}

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function normalizeCustomer(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    throw new ApiError(400, 'Customer details are required.');
  }
  const name = cleanText(customer.name, 'Customer name', 100);
  const email = cleanText(customer.email, 'Email', 254).toLowerCase();
  const phone = cleanText(customer.phone, 'Phone', 32);
  const address = cleanText(customer.address, 'Delivery address', 300);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  return { name, email, phone, address };
}

async function createOrder(payload, channel) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(400, 'Order details are required.');
  }
  const customer = normalizeCustomer(payload.customer);
  if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 50) {
    throw new ApiError(400, 'An order must contain between 1 and 50 distinct items.');
  }

  const products = readData('products');
  const requested = new Map();
  for (const item of payload.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ApiError(400, 'Each order item must include a product ID and quantity.');
    }
    const productId = cleanText(item.productId, 'Product ID', 100);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new ApiError(400, 'Each item quantity must be a whole number between 1 and 99.');
    }
    requested.set(productId, (requested.get(productId) || 0) + quantity);
  }

  const items = [];
  for (const [productId, quantity] of requested) {
    const product = products.find((entry) => entry.id === productId);
    if (!product) {
      throw new ApiError(404, `Product "${productId}" was not found.`);
    }
    if (product.stock < quantity) {
      throw new ApiError(409, `Only ${product.stock} of "${product.name}" are currently in stock.`);
    }
    const hydratedProduct = await hydrateProductImages(product);
    const itemImage = hydratedProduct?.images?.[0] || '';
    items.push({
      productId: product.id,
      name: product.title,
      image: itemImage,
      unitPrice: product.price,
      quantity,
      lineTotal: Number((product.price * quantity).toFixed(2)),
    });
  }

  const paymentMethod =
    typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
      ? payload.paymentMethod.trim().slice(0, 60)
      : channel === 'whatsapp-assistant'
        ? 'Simulated Assistant Payment'
        : 'Simulated Card';
  const now = new Date().toISOString();
  const total = Number(items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
  const order = {
    id: `NEON-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    customer,
    items,
    total,
    currency: 'PKR',
    paymentMethod,
    paymentStatus: 'simulated_success',
    orderStatus: 'received',
    courier: 'TCS',
    trackingId: null,
    shipmentStatus: 'Not Created',
    shipmentSyncStatus: 'pending_sync',
    shipmentSyncError: null,
    trackingHistory: [],
    processedWebhookEvents: [],
    channel,
    createdAt: now,
    updatedAt: now,
    customerNote: typeof payload.customerNote === 'string'
      ? payload.customerNote.trim().slice(0, 500)
      : '',
  };

  for (const item of items) {
    const product = products.find((entry) => entry.id === item.productId);
    product.stock -= item.quantity;
  }
  const orders = readData('orders');
  orders.push(order);
  writeData('products', products);
  writeData('orders', orders);
  return order;
}

function sanitizeOrderForClient(order) {
  if (!order || typeof order !== 'object') return order;
  const { processedWebhookEvents: _ignored, ...publicOrder } = order;
  return publicOrder;
}

function timingSafeMatch(expected, supplied) {
  if (typeof expected !== 'string' || typeof supplied !== 'string') return false;
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
}

async function syncOrderToTcs(order) {
  const payload = {
    orderId: order.id,
    customer: {
      name: order.customer.name,
      phone: order.customer.phone,
      email: order.customer.email,
      address: order.customer.address,
    },
    items: order.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
    totalAmount: order.total,
    currency: order.currency,
    paymentMethod: order.paymentMethod || 'Simulated Card',
    paymentStatus: order.paymentStatus,
    callbackUrl: ecommerceWebhookUrl,
  };

  let syncResult;
  try {
    const response = await fetch(`${tcsApiUrl}/api/shipments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': tcsSharedSecret,
        'Idempotency-Key': order.id,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(35000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.shipment?.trackingId) {
      throw new Error(data.error || `TCS API returned HTTP ${response.status}`);
    }
    syncResult = { ok: true, shipment: data.shipment };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach TCS Courier API.';
    console.warn(`[TCS Sync] Order ${order.id} saved locally, TCS shipment failed: ${message}`);
    syncResult = { ok: false, error: message };
  }

  const freshOrders = readData('orders');
  const idx = freshOrders.findIndex((entry) => entry.id === order.id);
  if (idx === -1) return order;

  const now = new Date().toISOString();
  if (syncResult.ok) {
    const { shipment } = syncResult;
    freshOrders[idx] = {
      ...freshOrders[idx],
      courier: 'TCS',
      trackingId: shipment.trackingId,
      orderStatus: shipment.status || 'Pending',
      shipmentStatus: shipment.status || 'Pending',
      shipmentSyncStatus: 'synced',
      shipmentSyncError: null,
      trackingHistory: Array.isArray(shipment.timeline) ? shipment.timeline : [],
      updatedAt: now,
    };
  } else {
    freshOrders[idx] = {
      ...freshOrders[idx],
      courier: 'TCS',
      shipmentSyncStatus: 'failed',
      shipmentSyncError: syncResult.error,
      updatedAt: now,
    };
  }
  writeData('orders', freshOrders);
  broadcastOrderUpdate(freshOrders[idx]);
  return freshOrders[idx];
}

function requireTcsWebhookSecret(req, res, next) {
  const supplied = req.get('x-webhook-secret') || '';
  if (!timingSafeMatch(tcsSharedSecret, supplied)) {
    return res.status(401).json({ error: 'Unauthorized: valid x-webhook-secret is required.' });
  }
  return next();
}

function requireAssistantKey(req, res, next) {
  const expected = process.env.AI_ASSISTANT_API_KEY;
  if (!expected) {
    return res.status(503).json({ error: 'AI assistant order intake is not configured.' });
  }
  const supplied = req.get('x-api-key') || '';
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length
      || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return res.status(401).json({ error: 'A valid x-api-key is required.' });
  }
  next();
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/products', async (req, res, next) => {
  try {
    const { q = '', category = '', sort = 'featured' } = req.query;
    const search = String(q).trim().toLowerCase();
    const selectedCategory = String(category).trim().toLowerCase();
    const products = readData('products').filter((product) => {
      const matchesSearch = !search
        || `${product.name} ${product.title} ${product.description} ${product.category}`
          .toLowerCase().includes(search);
      const matchesCategory = !selectedCategory
        || product.category.toLowerCase() === selectedCategory;
      return matchesSearch && matchesCategory;
    });

    const sorters = {
      featured: (a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title),
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating,
      name: (a, b) => a.title.localeCompare(b.title),
    };
    products.sort(sorters[String(sort)] || sorters.featured);

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const total = products.length;
    if (!hasPagination) {
      const hydrated = await hydrateProductsImages(products);
      return res.json({
        products: hydrated,
        total,
        page: 1,
        limit: total,
        totalPages: 1,
      });
    }

    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '12'), 10) || 12));
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const requestedPage = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const page = Math.min(requestedPage, totalPages);
    const paginated = products.slice((page - 1) * limit, page * limit);
    const hydratedPage = await hydrateProductsImages(paginated);
    return res.json({
      products: hydratedPage,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/products/:slug', async (req, res, next) => {
  try {
    const product = readData('products').find((entry) => entry.slug === req.params.slug);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    const hydrated = await hydrateProductImages(product);
    return res.json({ product: hydrated });
  } catch (error) {
    next(error);
  }
});

app.get('/api/products/:id/reviews', (req, res) => {
  const reviews = readData('reviews')
    .filter((review) => review.productId === req.params.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ reviews });
});

app.post('/api/products/:id/reviews', async (req, res, next) => {
  try {
    const product = readData('products').find((entry) => entry.id === req.params.id);
    if (!product) {
      throw new ApiError(404, 'Product not found.');
    }
    const customerName = cleanText(req.body.customerName, 'Name', 80);
    const title = cleanText(req.body.title, 'Review title', 120);
    const body = cleanText(req.body.body, 'Review', 1200);
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ApiError(400, 'Rating must be a whole number from 1 to 5.');
    }
    const reviews = readData('reviews');
    const review = {
      id: `review-${crypto.randomUUID()}`,
      productId: product.id,
      customerName,
      rating,
      title,
      body,
      createdAt: new Date().toISOString(),
      verified: false,
    };
    reviews.push(review);
    product.rating = Number(((product.rating * product.reviewCount + rating)
      / (product.reviewCount + 1)).toFixed(1));
    product.reviewCount += 1;
    writeData('reviews', reviews);
    const products = readData('products');
    const productIndex = products.findIndex((entry) => entry.id === product.id);
    products[productIndex] = product;
    writeData('products', products);
    const hydratedProduct = await hydrateProductImages(product);
    res.status(201).json({ review, product: hydratedProduct });
  } catch (error) {
    next(error);
  }
});

app.post('/api/orders', async (req, res, next) => {
  try {
    const order = await createOrder(req.body, 'web');
    const syncedOrder = await syncOrderToTcs(order);
    res.status(201).json({ order: sanitizeOrderForClient(syncedOrder) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/integrations/orders', requireAssistantKey, async (req, res, next) => {
  try {
    const order = await createOrder(req.body, 'whatsapp-assistant');
    const syncedOrder = await syncOrderToTcs(order);
    res.status(201).json({ order: sanitizeOrderForClient(syncedOrder) });
  } catch (error) {
    next(error);
  }
});

app.get('/api/orders/track/:query', (req, res) => {
  const query = String(req.params.query || '').trim().toLowerCase();
  const order = readData('orders').find(
    (entry) =>
      entry.id.toLowerCase() === query
      || (entry.trackingId && entry.trackingId.toLowerCase() === query),
  );
  if (!order) {
    return res.status(404).json({ error: 'No order found matching that Order ID or Tracking ID.' });
  }
  return res.json({ order: sanitizeOrderForClient(order) });
});

app.get('/api/orders/:id/stream', (req, res) => {
  const query = String(req.params.id || '').trim().toLowerCase();
  const order = readData('orders').find(
    (entry) =>
      entry.id.toLowerCase() === query
      || (entry.trackingId && entry.trackingId.toLowerCase() === query),
  );
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: order-update\ndata: ${JSON.stringify(sanitizeOrderForClient(order))}\n\n`);

  const key = order.id.toLowerCase();
  if (!orderStreamClients.has(key)) {
    orderStreamClients.set(key, new Set());
  }
  const clients = orderStreamClients.get(key);
  clients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      // closed connection handled below
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
    if (clients.size === 0) {
      orderStreamClients.delete(key);
    }
  });
  return undefined;
});

app.get('/api/orders/:id', (req, res) => {
  const orderId = String(req.params.id || '').trim().toLowerCase();
  const order = readData('orders').find((entry) => entry.id.toLowerCase() === orderId);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  return res.json({ order: sanitizeOrderForClient(order) });
});

app.post('/api/orders/:id/retry-shipment', async (req, res, next) => {
  try {
    const orderId = String(req.params.id || '').trim().toLowerCase();
    const order = readData('orders').find((entry) => entry.id.toLowerCase() === orderId);
    if (!order) {
      throw new ApiError(404, 'Order not found.');
    }
    if (order.shipmentSyncStatus === 'synced' && order.trackingId) {
      return res.json({ order: sanitizeOrderForClient(order), retried: false });
    }
    const updated = await syncOrderToTcs(order);
    return res.json({ order: sanitizeOrderForClient(updated), retried: true });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/orders/:id/cancel', async (req, res, next) => {
  try {
    const orderId = String(req.params.id || '').trim().toLowerCase();
    const orders = readData('orders');
    const idx = orders.findIndex((entry) => entry.id.toLowerCase() === orderId);
    if (idx === -1) {
      throw new ApiError(404, 'Order not found.');
    }

    const order = orders[idx];
    if (order.orderStatus === 'Cancelled') {
      return res.json({ order: sanitizeOrderForClient(order), tcsNotified: true });
    }

    if (order.orderStatus !== 'received' && order.orderStatus !== 'Pending') {
      throw new ApiError(
        409,
        `Order cannot be cancelled once it is "${order.shipmentStatus || order.orderStatus}". Request a return after delivery instead.`,
      );
    }

    const reasonInput = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reasonInput.length > 300) {
      throw new ApiError(400, 'Cancellation reason must be 300 characters or fewer.');
    }
    const reason = reasonInput || 'Cancelled by customer before dispatch';
    const now = new Date().toISOString();

    const restoredNow = restoreOrderStockOnce(order);
    const tcsResult = await notifyTcsOrderAction(order.trackingId, 'cancel', { reason });

    const freshOrders = readData('orders');
    const freshIdx = freshOrders.findIndex((entry) => entry.id === order.id);
    if (freshIdx === -1) throw new ApiError(404, 'Order not found.');
    const current = freshOrders[freshIdx];

    const history = Array.isArray(current.trackingHistory) ? current.trackingHistory : [];
    const updatedOrder = {
      ...current,
      orderStatus: 'Cancelled',
      shipmentStatus: 'Cancelled',
      paymentStatus: 'refunded',
      stockRestored: current.stockRestored || restoredNow,
      cancellation: {
        cancelledAt: now,
        reason,
        initiatedBy: 'customer',
      },
      refund: current.refund || {
        id: `REF-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'Refunded',
        amount: current.total,
        currency: current.currency || 'PKR',
        method: current.paymentMethod || 'Simulated Card',
        reason,
        requestedAt: now,
        processedAt: now,
      },
      trackingHistory: [
        ...history,
        {
          eventId: `evt-${crypto.randomUUID()}`,
          status: 'Cancelled',
          timestamp: now,
          note: `Order cancelled (${reason}). Full refund issued.`,
        },
      ],
      updatedAt: now,
    };

    freshOrders[freshIdx] = updatedOrder;
    writeData('orders', freshOrders);
    broadcastOrderUpdate(updatedOrder);

    return res.json({
      order: sanitizeOrderForClient(updatedOrder),
      tcsNotified: tcsResult.notified,
      tcsError: tcsResult.notified ? null : tcsResult.error,
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/orders/:id/return', async (req, res, next) => {
  try {
    const orderId = String(req.params.id || '').trim().toLowerCase();
    const orders = readData('orders');
    const idx = orders.findIndex((entry) => entry.id.toLowerCase() === orderId);
    if (idx === -1) {
      throw new ApiError(404, 'Order not found.');
    }

    const order = orders[idx];
    if (order.orderStatus === 'Return Requested') {
      return res.json({ order: sanitizeOrderForClient(order), tcsNotified: true });
    }
    if (order.shipmentStatus !== 'Delivered' && order.orderStatus !== 'Delivered') {
      throw new ApiError(
        409,
        `Return requests are only available for delivered orders (current status: "${order.shipmentStatus || order.orderStatus}").`,
      );
    }

    const reason = cleanText(req.body?.reason, 'Return reason', 200);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
    const now = new Date().toISOString();

    const tcsResult = await notifyTcsOrderAction(order.trackingId, 'return', { reason, notes });

    const freshOrders = readData('orders');
    const freshIdx = freshOrders.findIndex((entry) => entry.id === order.id);
    if (freshIdx === -1) throw new ApiError(404, 'Order not found.');
    const current = freshOrders[freshIdx];

    const history = Array.isArray(current.trackingHistory) ? current.trackingHistory : [];
    const updatedOrder = {
      ...current,
      orderStatus: 'Return Requested',
      shipmentStatus: 'Return Requested',
      returnRequest: {
        id: `RET-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'Return Requested',
        reason,
        notes,
        requestedAt: now,
        completedAt: null,
      },
      refund: {
        id: `REF-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'Pending Return Pickup',
        amount: current.total,
        currency: current.currency || 'PKR',
        method: current.paymentMethod || 'Simulated Card',
        reason,
        requestedAt: now,
        processedAt: null,
      },
      trackingHistory: [
        ...history,
        {
          eventId: `evt-${crypto.randomUUID()}`,
          status: 'Return Requested',
          timestamp: now,
          note: `Return requested: ${reason}${notes ? ` (${notes})` : ''}`,
        },
      ],
      updatedAt: now,
    };

    freshOrders[freshIdx] = updatedOrder;
    writeData('orders', freshOrders);
    broadcastOrderUpdate(updatedOrder);

    return res.json({
      order: sanitizeOrderForClient(updatedOrder),
      tcsNotified: tcsResult.notified,
      tcsError: tcsResult.notified ? null : tcsResult.error,
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/orders/:id/refund', (req, res, next) => {
  try {
    const orderId = String(req.params.id || '').trim().toLowerCase();
    const orders = readData('orders');
    const idx = orders.findIndex((entry) => entry.id.toLowerCase() === orderId);
    if (idx === -1) {
      throw new ApiError(404, 'Order not found.');
    }

    const order = orders[idx];
    if (order.orderStatus === 'Refunded') {
      return res.json({ order: sanitizeOrderForClient(order) });
    }
    if (order.orderStatus !== 'Return Requested') {
      throw new ApiError(
        409,
        `Refund can only be processed after a return is requested (current status: "${order.orderStatus}").`,
      );
    }

    const now = new Date().toISOString();
    const restoredNow = restoreOrderStockOnce(order);
    const history = Array.isArray(order.trackingHistory) ? order.trackingHistory : [];

    const updatedOrder = {
      ...order,
      orderStatus: 'Refunded',
      shipmentStatus: 'Returned',
      paymentStatus: 'refunded',
      stockRestored: order.stockRestored || restoredNow,
      returnRequest: {
        ...(order.returnRequest || {}),
        status: 'Completed',
        completedAt: now,
      },
      refund: {
        ...(order.refund || {
          id: `REF-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          amount: order.total,
          currency: order.currency || 'PKR',
          method: order.paymentMethod || 'Simulated Card',
          reason: order.returnRequest?.reason || 'Returned by customer',
          requestedAt: now,
        }),
        status: 'Refunded',
        processedAt: now,
      },
      trackingHistory: [
        ...history,
        {
          eventId: `evt-${crypto.randomUUID()}`,
          status: 'Returned',
          timestamp: now,
          note: 'Returned item verified; full refund issued.',
        },
      ],
      updatedAt: now,
    };

    orders[idx] = updatedOrder;
    writeData('orders', orders);
    broadcastOrderUpdate(updatedOrder);
    return res.json({ order: sanitizeOrderForClient(updatedOrder) });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/webhooks/tcs', requireTcsWebhookSecret, (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ApiError(400, 'Webhook payload object is required.');
    }
    const eventId = cleanText(body.eventId, 'eventId', 120);
    const orderId = cleanText(body.orderId, 'orderId', 100);
    const trackingId = cleanText(body.trackingId, 'trackingId', 100);
    const status = cleanText(body.status, 'status', 40);

    if (!ALLOWED_DELIVERY_STATUSES.includes(status)) {
      throw new ApiError(
        400,
        `Invalid delivery status "${status}". Allowed values: ${ALLOWED_DELIVERY_STATUSES.join(', ')}.`,
      );
    }

    const orders = readData('orders');
    const idx = orders.findIndex((entry) => entry.id.toLowerCase() === orderId.toLowerCase());
    if (idx === -1) {
      throw new ApiError(404, `Order "${orderId}" was not found.`);
    }

    const order = orders[idx];
    if (order.trackingId && order.trackingId.toLowerCase() !== trackingId.toLowerCase()) {
      throw new ApiError(
        409,
        `Order "${orderId}" is already associated with tracking ID "${order.trackingId}".`,
      );
    }

    const processedEvents = Array.isArray(order.processedWebhookEvents)
      ? order.processedWebhookEvents
      : [];
    if (processedEvents.includes(eventId)) {
      return res.status(200).json({
        received: true,
        duplicate: true,
        order: sanitizeOrderForClient(order),
      });
    }

    const updatedAt = typeof body.updatedAt === 'string' && body.updatedAt.trim()
      ? body.updatedAt.trim()
      : new Date().toISOString();
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';

    let trackingHistory;
    if (Array.isArray(body.timeline) && body.timeline.length > 0) {
      trackingHistory = body.timeline
        .filter((item) => item && typeof item === 'object' && typeof item.status === 'string')
        .map((item) => ({
          eventId: typeof item.eventId === 'string' ? item.eventId : `evt-${crypto.randomUUID()}`,
          status: item.status,
          timestamp: typeof item.timestamp === 'string' ? item.timestamp : updatedAt,
          note: typeof item.note === 'string' ? item.note : '',
        }));
    } else {
      const existingHistory = Array.isArray(order.trackingHistory) ? order.trackingHistory : [];
      trackingHistory = [
        ...existingHistory,
        { eventId, status, timestamp: updatedAt, note },
      ];
    }

    let nextOrderStatus = status;
    let nextPaymentStatus = order.paymentStatus;
    let nextStockRestored = Boolean(order.stockRestored);
    let nextReturnRequest = order.returnRequest;
    let nextRefund = order.refund;

    if (status === 'Returned') {
      nextOrderStatus = 'Refunded';
      nextPaymentStatus = 'refunded';
      if (restoreOrderStockOnce(order)) nextStockRestored = true;
      nextReturnRequest = {
        ...(order.returnRequest || {}),
        status: 'Completed',
        completedAt: updatedAt,
      };
      nextRefund = {
        ...(order.refund || {
          id: `REF-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          amount: order.total,
          currency: order.currency || 'PKR',
          method: order.paymentMethod || 'Simulated Card',
          reason: order.returnRequest?.reason || 'Returned via TCS Courier',
          requestedAt: updatedAt,
        }),
        status: 'Refunded',
        processedAt: updatedAt,
      };
    } else if (status === 'Cancelled') {
      nextPaymentStatus = 'refunded';
      if (restoreOrderStockOnce(order)) nextStockRestored = true;
      nextRefund = order.refund || {
        id: `REF-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'Refunded',
        amount: order.total,
        currency: order.currency || 'PKR',
        method: order.paymentMethod || 'Simulated Card',
        reason: note || 'Shipment cancelled',
        requestedAt: updatedAt,
        processedAt: updatedAt,
      };
    }

    const updatedOrder = {
      ...order,
      courier: 'TCS',
      trackingId,
      orderStatus: nextOrderStatus,
      shipmentStatus: status,
      paymentStatus: nextPaymentStatus,
      stockRestored: nextStockRestored,
      ...(nextReturnRequest ? { returnRequest: nextReturnRequest } : {}),
      ...(nextRefund ? { refund: nextRefund } : {}),
      shipmentSyncStatus: 'synced',
      shipmentSyncError: null,
      trackingHistory,
      processedWebhookEvents: [...processedEvents, eventId].slice(-50),
      updatedAt,
    };

    orders[idx] = updatedOrder;
    writeData('orders', orders);
    broadcastOrderUpdate(updatedOrder);
    return res.status(200).json({
      received: true,
      duplicate: false,
      order: sanitizeOrderForClient(updatedOrder),
    });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/marketing/top-products', (_req, res) => {
  res.json(marketingScheduler.getStatus());
});

app.post('/api/marketing/run-now', async (req, res) => {
  const supplied = req.get('x-api-key') || '';
  if (!timingSafeMatch(marketingScheduler.karobarApiKey, supplied)) {
    return res.status(401).json({ error: 'Unauthorized: valid x-api-key header is required.' });
  }
  const force = Boolean(req.body?.force);
  const result = await marketingScheduler.runMarketingCycle({ triggerSource: 'manual', force });
  if (result.status === 'failed') {
    return res.status(result.statusCode || 502).json(result);
  }
  return res.json(result);
});

const frontendDirectory = path.resolve(here, '..', 'dist');
if (fs.existsSync(frontendDirectory)) {
  app.use(express.static(frontendDirectory));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(frontendDirectory, 'index.html'));
  });
}

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  if (error instanceof ApiError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error(error);
  return res.status(500).json({ error: 'An unexpected server error occurred.' });
});

app.listen(port, () => {
  if (!process.env.TCS_SHARED_SECRET) {
    console.warn('[Store] Warning: TCS_SHARED_SECRET is not set; using default development shared secret.');
  }
  marketingScheduler.start();
  console.log(`Store API listening on http://localhost:${port}`);
});
