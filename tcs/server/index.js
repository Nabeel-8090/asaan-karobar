import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = process.env.DATA_DIRECTORY || path.join(here, 'data');
const shipmentsFile = path.join(dataDirectory, 'shipments.json');

const port = Number(process.env.PORT) || 4001;
const DEFAULT_DEV_SECRET = 'neon-tcs-shared-secret-2026';
const sharedSecret = process.env.TCS_SHARED_SECRET || DEFAULT_DEV_SECRET;
const defaultWebhookUrl = process.env.ECOMMERCE_WEBHOOK_URL || 'http://localhost:3001/api/webhooks/tcs';

const ALLOWED_STATUSES = ['Pending', 'Dispatched', 'In Transit', 'Delivered'];
const EXCEPTION_STATUSES = ['Cancelled', 'Return Requested', 'Returned'];
const DEFAULT_STATUS_NOTES = {
  Pending: 'Shipment booked from NEON E-Commerce order.',
  Dispatched: 'Package dispatched from origin fulfillment center.',
  'In Transit': 'Package in transit to local destination hub.',
  Delivered: 'Package delivered to recipient address.',
  Cancelled: 'Shipment cancelled before dispatch per customer request.',
  'Return Requested': 'Return pickup scheduled after customer return request.',
  Returned: 'Returned parcel received at TCS hub; refund authorized.',
};

function deriveHealthUrl(webhookUrl) {
  try {
    const parsed = new URL(webhookUrl);
    return `${parsed.origin}/api/health`;
  } catch {
    return 'http://localhost:3001/api/health';
  }
}

const ecommerceHealthUrl = deriveHealthUrl(defaultWebhookUrl);

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function ensureDataFile() {
  if (!fs.existsSync(dataDirectory)) {
    fs.mkdirSync(dataDirectory, { recursive: true });
  }
  if (!fs.existsSync(shipmentsFile)) {
    fs.writeFileSync(shipmentsFile, '[]\n', 'utf8');
  }
}

function readShipments() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(shipmentsFile, 'utf8'));
}

function writeShipments(shipments) {
  ensureDataFile();
  const temporaryPath = `${shipmentsFile}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(shipments, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, shipmentsFile);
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

function optionalText(value, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Optional text fields must be strings.');
  }
  return value.trim().slice(0, maxLength);
}

function validateCallbackUrl(url) {
  if (url === undefined || url === null || url === '') {
    return defaultWebhookUrl;
  }
  if (typeof url !== 'string') {
    throw new ApiError(400, 'callbackUrl must be a valid HTTP/HTTPS URL.');
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return defaultWebhookUrl;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Unsupported protocol');
    }
    return parsed.toString();
  } catch {
    throw new ApiError(400, 'callbackUrl must be a valid HTTP/HTTPS URL.');
  }
}

function timingSafeMatch(expected, supplied) {
  if (typeof expected !== 'string' || typeof supplied !== 'string') return false;
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function requireApiKey(req, res, next) {
  const supplied = req.get('x-api-key') || '';
  if (!timingSafeMatch(sharedSecret, supplied)) {
    return res.status(401).json({ error: 'Unauthorized: valid x-api-key header is required.' });
  }
  return next();
}

function generateTrackingId(existingShipments) {
  const year = new Date().getUTCFullYear();
  const existingIds = new Set(existingShipments.map((s) => s.trackingId));
  let candidate;
  do {
    candidate = `TCS-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  } while (existingIds.has(candidate));
  return candidate;
}

function normalizeCustomer(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    throw new ApiError(400, 'Customer details are required.');
  }
  return {
    name: cleanText(customer.name, 'Customer name', 100),
    phone: cleanText(customer.phone, 'Customer phone', 40),
    email: optionalText(customer.email, 254).toLowerCase(),
    address: cleanText(customer.address, 'Delivery address', 300),
  };
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    throw new ApiError(400, 'Shipment must contain between 1 and 100 ordered items.');
  }
  return items.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ApiError(400, `Item at index ${idx} must be an object.`);
    }
    const name = cleanText(item.name, `Item[${idx}] name`, 200);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      throw new ApiError(400, `Item[${idx}] quantity must be a whole number between 1 and 999.`);
    }
    const unitPrice = item.unitPrice !== undefined ? Number(item.unitPrice) : 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new ApiError(400, `Item[${idx}] unitPrice must be a non-negative number.`);
    }
    const lineTotal = item.lineTotal !== undefined
      ? Number(item.lineTotal)
      : Number((unitPrice * quantity).toFixed(2));
    if (!Number.isFinite(lineTotal) || lineTotal < 0) {
      throw new ApiError(400, `Item[${idx}] lineTotal must be a non-negative number.`);
    }
    return {
      productId: optionalText(item.productId, 100),
      name,
      quantity,
      unitPrice: Number(unitPrice.toFixed(2)),
      lineTotal: Number(lineTotal.toFixed(2)),
    };
  });
}

function findShipmentIndex(shipments, identifier) {
  const normalized = String(identifier || '').trim().toLowerCase();
  if (!normalized) return -1;
  return shipments.findIndex(
    (s) => s.trackingId.toLowerCase() === normalized || s.orderId.toLowerCase() === normalized,
  );
}

function buildSummary(shipments) {
  const summary = {
    total: shipments.length,
    Pending: 0,
    Dispatched: 0,
    'In Transit': 0,
    Delivered: 0,
    Cancelled: 0,
    'Return Requested': 0,
    Returned: 0,
  };
  for (const shipment of shipments) {
    if (Object.hasOwn(summary, shipment.status)) {
      summary[shipment.status] += 1;
    }
  }
  return summary;
}

function buildRecentActivity(shipments) {
  const activities = [];
  for (const shipment of shipments) {
    for (const event of shipment.timeline || []) {
      activities.push({
        id: event.eventId,
        trackingId: shipment.trackingId,
        orderId: shipment.orderId,
        customerName: shipment.customer.name,
        type: 'status',
        status: event.status,
        message: event.note || `Status updated to ${event.status}`,
        timestamp: event.timestamp,
      });
    }
    for (const log of shipment.webhookLogs || []) {
      activities.push({
        id: log.id,
        trackingId: shipment.trackingId,
        orderId: shipment.orderId,
        customerName: shipment.customer.name,
        type: 'webhook',
        status: log.status,
        message: log.delivered
          ? `Webhook delivered (${log.statusCode}) for ${log.status}`
          : `Webhook failed: ${log.error || 'Unknown error'}`,
        timestamp: log.attemptedAt,
        delivered: log.delivered,
      });
    }
  }
  activities.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return activities.slice(0, 20);
}

async function sendWebhookCallback(shipment, eventEntry, previousStatus) {
  const targetUrl = shipment.callbackUrl || defaultWebhookUrl;
  const attemptedAt = new Date().toISOString();
  const payload = {
    eventId: eventEntry.eventId,
    orderId: shipment.orderId,
    trackingId: shipment.trackingId,
    status: eventEntry.status,
    previousStatus,
    note: eventEntry.note,
    updatedAt: eventEntry.timestamp,
    timeline: shipment.timeline,
  };

  let result;
  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': sharedSecret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok) {
      result = {
        delivered: true,
        statusCode: response.status,
        duplicate: Boolean(body.duplicate),
        attemptedAt,
      };
    } else {
      result = {
        delivered: false,
        statusCode: response.status,
        error: body.error || `E-commerce webhook returned HTTP ${response.status}`,
        attemptedAt,
      };
    }
  } catch (error) {
    result = {
      delivered: false,
      statusCode: null,
      error: error instanceof Error ? error.message : 'Unable to reach e-commerce webhook.',
      attemptedAt,
    };
  }

  const freshShipments = readShipments();
  const idx = freshShipments.findIndex((s) => s.trackingId === shipment.trackingId);
  if (idx !== -1) {
    const current = freshShipments[idx];
    const logs = Array.isArray(current.webhookLogs) ? current.webhookLogs : [];
    logs.push({
      id: `wh-${crypto.randomUUID()}`,
      eventId: eventEntry.eventId,
      status: eventEntry.status,
      targetUrl,
      delivered: result.delivered,
      statusCode: result.statusCode,
      duplicate: Boolean(result.duplicate),
      error: result.error || null,
      attemptedAt,
    });
    freshShipments[idx] = {
      ...current,
      webhookStatus: result.delivered ? 'synced' : 'failed',
      lastWebhookAttemptAt: attemptedAt,
      lastWebhookError: result.delivered ? null : result.error,
      webhookLogs: logs.slice(-20),
    };
    writeShipments(freshShipments);
  }

  return result;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'tcs-courier', port });
});

app.get('/api/config', (_req, res) => {
  res.json({
    port,
    webhookUrl: defaultWebhookUrl,
    ecommerceHealthUrl,
    authMode: process.env.TCS_SHARED_SECRET ? 'env' : 'default-dev',
    allowedStatuses: ALLOWED_STATUSES,
  });
});

app.post('/api/config/test-ecommerce', async (_req, res) => {
  const started = Date.now();
  try {
    const response = await fetch(ecommerceHealthUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(3000),
    });
    const latencyMs = Date.now() - started;
    if (response.ok) {
      return res.json({
        reachable: true,
        statusCode: response.status,
        latencyMs,
        url: ecommerceHealthUrl,
      });
    }
    return res.json({
      reachable: false,
      statusCode: response.status,
      latencyMs,
      url: ecommerceHealthUrl,
      error: `Health check returned HTTP ${response.status}`,
    });
  } catch (error) {
    return res.json({
      reachable: false,
      statusCode: null,
      latencyMs: Date.now() - started,
      url: ecommerceHealthUrl,
      error: error instanceof Error ? error.message : 'E-commerce service unreachable.',
    });
  }
});

app.post('/api/shipments', requireApiKey, (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ApiError(400, 'Shipment payload object is required.');
    }

    const orderId = cleanText(body.orderId, 'Order ID', 100);
    const headerIdem = (req.get('idempotency-key') || '').trim();
    const idempotencyKey = headerIdem || orderId;
    const customer = normalizeCustomer(body.customer);
    const items = normalizeItems(body.items);

    const totalAmount = Number(body.totalAmount);
    if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      throw new ApiError(400, 'totalAmount must be a non-negative number.');
    }

    const currency = body.currency !== undefined
      ? cleanText(body.currency, 'Currency', 10).toUpperCase()
      : 'PKR';
    const paymentMethod = cleanText(body.paymentMethod, 'Payment method', 80);
    const paymentStatus = cleanText(body.paymentStatus, 'Payment status', 60);
    const callbackUrl = validateCallbackUrl(body.callbackUrl);

    const shipments = readShipments();
    const existing = shipments.find(
      (s) => s.orderId.toLowerCase() === orderId.toLowerCase()
        || (s.idempotencyKey && s.idempotencyKey === idempotencyKey),
    );
    if (existing) {
      return res.status(200).json({ duplicate: true, shipment: existing });
    }

    const now = new Date().toISOString();
    const trackingId = generateTrackingId(shipments);
    const shipment = {
      trackingId,
      orderId,
      idempotencyKey,
      customer,
      items,
      totalAmount: Number(totalAmount.toFixed(2)),
      currency,
      paymentMethod,
      paymentStatus,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
      callbackUrl,
      timeline: [
        {
          eventId: `evt-${crypto.randomUUID()}`,
          status: 'Pending',
          timestamp: now,
          note: DEFAULT_STATUS_NOTES.Pending,
        },
      ],
      webhookStatus: 'not_sent',
      lastWebhookAttemptAt: null,
      lastWebhookError: null,
      webhookLogs: [],
    };

    shipments.push(shipment);
    writeShipments(shipments);
    return res.status(201).json({ duplicate: false, shipment });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/shipments', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim();
  const allShipments = readShipments();
  const summary = buildSummary(allShipments);
  const recentActivity = buildRecentActivity(allShipments);

  const filtered = allShipments
    .filter((shipment) => {
      const matchesStatus = !statusFilter || statusFilter.toLowerCase() === 'all'
        || shipment.status === statusFilter;
      const matchesQuery = !q || [
        shipment.trackingId,
        shipment.orderId,
        shipment.customer?.name,
        shipment.customer?.phone,
        shipment.customer?.address,
      ].some((field) => String(field || '').toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({ shipments: filtered, summary, recentActivity });
});

app.get('/api/shipments/:trackingId', (req, res) => {
  const shipments = readShipments();
  const idx = findShipmentIndex(shipments, req.params.trackingId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Shipment not found.' });
  }
  return res.json({ shipment: shipments[idx] });
});

app.get('/api/track/:query', (req, res) => {
  const shipments = readShipments();
  const idx = findShipmentIndex(shipments, req.params.query);
  if (idx === -1) {
    return res.status(404).json({ error: 'No shipment found for that Tracking ID or Order ID.' });
  }
  return res.json({ shipment: shipments[idx] });
});

app.patch('/api/shipments/:trackingId/status', async (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ApiError(400, 'Status update payload is required.');
    }
    const nextStatus = cleanText(body.status, 'Delivery status', 40);
    const patchableStatuses = [...ALLOWED_STATUSES, 'Returned'];
    if (!patchableStatuses.includes(nextStatus)) {
      throw new ApiError(
        400,
        `Invalid status "${nextStatus}". Allowed statuses: ${patchableStatuses.join(', ')}.`,
      );
    }

    const shipments = readShipments();
    const idx = findShipmentIndex(shipments, req.params.trackingId);
    if (idx === -1) {
      throw new ApiError(404, 'Shipment not found.');
    }

    const shipment = shipments[idx];
    if (shipment.status === 'Cancelled') {
      throw new ApiError(409, 'Cannot change status of a cancelled shipment.');
    }
    if (shipment.status === nextStatus) {
      return res.status(200).json({ shipment, unchanged: true });
    }
    if (shipment.status === 'Returned') {
      throw new ApiError(409, 'Shipment has already been returned.');
    }
    if (shipment.status === 'Return Requested') {
      if (nextStatus !== 'Returned') {
        throw new ApiError(409, 'A Return Requested shipment can only move to Returned.');
      }
    } else {
      if (nextStatus === 'Returned') {
        throw new ApiError(409, 'Shipment must be in Return Requested status before marking Returned.');
      }
      const currentIndex = ALLOWED_STATUSES.indexOf(shipment.status);
      const nextIndex = ALLOWED_STATUSES.indexOf(nextStatus);
      if (nextIndex < currentIndex) {
        throw new ApiError(
          409,
          `Cannot move shipment backwards from "${shipment.status}" to "${nextStatus}".`,
        );
      }
    }

    const previousStatus = shipment.status;
    const now = new Date().toISOString();
    const noteInput = optionalText(body.note, 300);
    const eventEntry = {
      eventId: `evt-${crypto.randomUUID()}`,
      status: nextStatus,
      timestamp: now,
      note: noteInput || DEFAULT_STATUS_NOTES[nextStatus],
    };

    shipment.status = nextStatus;
    shipment.updatedAt = now;
    shipment.timeline = [...(shipment.timeline || []), eventEntry];
    shipments[idx] = shipment;
    writeShipments(shipments);

    const webhook = await sendWebhookCallback(shipment, eventEntry, previousStatus);
    const latestShipments = readShipments();
    const latest = latestShipments.find((s) => s.trackingId === shipment.trackingId) || shipment;

    return res.status(200).json({ shipment: latest, unchanged: false, webhook });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/shipments/:trackingId/cancel', requireApiKey, (req, res, next) => {
  try {
    const shipments = readShipments();
    const idx = findShipmentIndex(shipments, req.params.trackingId);
    if (idx === -1) {
      throw new ApiError(404, 'Shipment not found.');
    }
    const shipment = shipments[idx];
    if (shipment.status === 'Cancelled') {
      return res.status(200).json({ shipment, duplicate: true });
    }
    if (shipment.status !== 'Pending') {
      throw new ApiError(
        409,
        `Cannot cancel shipment in "${shipment.status}" status. Only Pending shipments can be cancelled.`,
      );
    }

    const reason = optionalText(req.body?.reason, 300) || DEFAULT_STATUS_NOTES.Cancelled;
    const now = new Date().toISOString();
    const eventEntry = {
      eventId: `evt-${crypto.randomUUID()}`,
      status: 'Cancelled',
      timestamp: now,
      note: reason,
    };

    shipment.status = 'Cancelled';
    shipment.cancellationReason = reason;
    shipment.updatedAt = now;
    shipment.timeline = [...(shipment.timeline || []), eventEntry];
    shipments[idx] = shipment;
    writeShipments(shipments);

    return res.status(200).json({ shipment, duplicate: false });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/shipments/:trackingId/return', requireApiKey, (req, res, next) => {
  try {
    const shipments = readShipments();
    const idx = findShipmentIndex(shipments, req.params.trackingId);
    if (idx === -1) {
      throw new ApiError(404, 'Shipment not found.');
    }
    const shipment = shipments[idx];
    if (shipment.status === 'Return Requested' || shipment.status === 'Returned') {
      return res.status(200).json({ shipment, duplicate: true });
    }
    if (shipment.status !== 'Delivered') {
      throw new ApiError(
        409,
        `Return requests are only accepted after delivery. Current status is "${shipment.status}".`,
      );
    }

    const reason = optionalText(req.body?.reason, 200) || 'Customer requested return';
    const notes = optionalText(req.body?.notes, 400);
    const now = new Date().toISOString();
    const eventEntry = {
      eventId: `evt-${crypto.randomUUID()}`,
      status: 'Return Requested',
      timestamp: now,
      note: `${reason}${notes ? ` — ${notes}` : ''}`,
    };

    shipment.status = 'Return Requested';
    shipment.returnRequest = { reason, notes, requestedAt: now };
    shipment.updatedAt = now;
    shipment.timeline = [...(shipment.timeline || []), eventEntry];
    shipments[idx] = shipment;
    writeShipments(shipments);

    return res.status(200).json({ shipment, duplicate: false });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/shipments/:trackingId/retry-webhook', async (req, res, next) => {
  try {
    const shipments = readShipments();
    const idx = findShipmentIndex(shipments, req.params.trackingId);
    if (idx === -1) {
      throw new ApiError(404, 'Shipment not found.');
    }
    const shipment = shipments[idx];
    const timeline = shipment.timeline || [];
    if (timeline.length === 0) {
      throw new ApiError(400, 'Shipment has no timeline events to sync.');
    }
    const latestEvent = timeline[timeline.length - 1];
    const previousStatus = timeline.length > 1
      ? timeline[timeline.length - 2].status
      : shipment.status;

    const webhook = await sendWebhookCallback(shipment, latestEvent, previousStatus);
    const latestShipments = readShipments();
    const latest = latestShipments.find((s) => s.trackingId === shipment.trackingId) || shipment;
    return res.status(200).json({ shipment: latest, webhook });
  } catch (error) {
    return next(error);
  }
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
  return res.status(500).json({ error: 'An unexpected TCS server error occurred.' });
});

app.listen(port, () => {
  if (!process.env.TCS_SHARED_SECRET) {
    console.warn('[TCS] Warning: TCS_SHARED_SECRET is not set; using default development shared secret.');
  }
  console.log(`TCS Courier API listening on http://localhost:${port}`);
});
