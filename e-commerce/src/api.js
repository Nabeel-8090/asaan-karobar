export const formatPrice = (amount) => {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString('en-US', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  })}`;
};

function accentForCategory(category = '') {
  const lower = String(category).toLowerCase();
  if (lower.includes('electron') || lower.includes('audio')) return 'electronics';
  if (lower.includes('kitchen')) return 'kitchen';
  if (lower.includes('decor') || lower.includes('room')) return 'decor';
  if (lower.includes('stationery')) return 'stationery';
  return 'neutral';
}

let cachedS3Map = null;
let pendingS3MapPromise = null;

export async function loadS3ImageMap(fetcher = fetch) {
  if (cachedS3Map) return cachedS3Map;
  if (pendingS3MapPromise) return pendingS3MapPromise;

  pendingS3MapPromise = (async () => {
    try {
      const options = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? { signal: AbortSignal.timeout(12000) }
        : {};
      const res = await fetcher('/api/s3-catalog', options);
      if (!res || !res.ok) return new Map();
      const data = await res.json().catch(() => ({}));
      const map = new Map();
      for (const item of data.products || []) {
        const url = item?.images?.[0] || '';
        if (item?.slug && url.includes('.amazonaws.com/')) {
          map.set(item.slug, url);
        }
      }
      if (map.size > 0) cachedS3Map = map;
      return map;
    } catch {
      return new Map();
    } finally {
      pendingS3MapPromise = null;
    }
  })();

  return pendingS3MapPromise;
}

export function normalizeProduct(product, s3ImageMap = null) {
  if (!product || typeof product !== 'object') return product;
  const s3Url = s3ImageMap && product.slug ? s3ImageMap.get(product.slug) : '';
  const images = s3Url
    ? [s3Url]
    : Array.isArray(product.images) && product.images.length > 0
      ? product.images.filter(Boolean)
      : product.image_url
        ? [product.image_url]
        : [];
  return {
    ...product,
    name: product.name || product.title || 'Product',
    title: product.title || product.name || 'Product',
    description: product.description || product.tagline || '',
    price: Number(product.price ?? product.price_pkr ?? 0),
    stock: Number(product.stock ?? 0),
    rating: Number(product.rating ?? 0),
    reviewCount: Number(product.reviewCount ?? product.review_count ?? 0),
    images,
    accent: product.accent || accentForCategory(product.category),
    featured: Boolean(product.featured),
  };
}

export function normalizeReview(review) {
  if (!review || typeof review !== 'object') return review;
  return {
    ...review,
    customerName: review.customerName || review.customer_name || 'Verified Customer',
    title: review.title || `${Number(review.rating || 5)}★ Customer Review`,
    body: review.body || review.comment || '',
    createdAt: review.createdAt || review.created_at || new Date().toISOString(),
  };
}

function mapOrderStage(rawStatus) {
  const value = String(rawStatus || 'Pending');
  if (value === 'Booked') return 'Pending';
  return value;
}

export function normalizeOrder(order, shipment = null) {
  if (!order || typeof order !== 'object') return order;

  const rawItems = Array.isArray(order.items)
    ? order.items
    : Array.isArray(order.items_json)
      ? order.items_json
      : [];
  const items = rawItems.map((item) => {
    const qty = Number(item.quantity ?? item.qty ?? 1);
    const unitPrice = Number(item.unitPrice ?? item.price_pkr ?? 0);
    return {
      productId: item.productId ?? item.product_id ?? item.name,
      name: item.name || 'Item',
      image: item.image || item.image_url || '',
      unitPrice,
      quantity: qty,
      lineTotal: Number(item.lineTotal ?? unitPrice * qty),
    };
  });

  const stage = mapOrderStage(shipment?.status || order.orderStatus || order.shipmentStatus || order.status);
  const trackingId = order.trackingId || order.tcs_tracking_id || shipment?.trackingId || shipment?.tracking_id || null;
  const timeline = Array.isArray(order.trackingHistory) && order.trackingHistory.length > 0
    ? order.trackingHistory
    : Array.isArray(shipment?.timeline)
      ? shipment.timeline
      : trackingId
        ? [
            {
              status: stage,
              location: order.city || shipment?.currentLocation || 'TCS Origin Hub',
              message: `Shipment ${trackingId} is ${stage}.`,
              timestamp: order.updated_at || order.created_at || new Date().toISOString(),
            },
          ]
        : [];

  return {
    ...order,
    id: order.id || order.order_number,
    customer: order.customer || {
      name: order.customer_name || 'Customer',
      phone: order.customer_phone || '',
      email: order.customer_email || '',
      address: [order.address, order.city].filter(Boolean).join(', '),
    },
    items,
    total: Number(order.total ?? order.total_pkr ?? order.subtotal_pkr ?? 0),
    currency: order.currency || 'PKR',
    paymentMethod: order.paymentMethod || 'Simulated Card',
    paymentStatus: order.paymentStatus || 'simulated_success',
    orderStatus: stage,
    shipmentStatus: mapOrderStage(shipment?.status || order.shipmentStatus || stage),
    courier: order.courier || 'TCS',
    trackingId,
    shipmentSyncStatus: order.shipmentSyncStatus || (trackingId ? 'synced' : 'pending_sync'),
    shipmentSyncError: order.shipmentSyncError || null,
    trackingHistory: timeline,
    createdAt: order.createdAt || order.created_at || new Date().toISOString(),
    updatedAt: order.updatedAt || order.updated_at || order.created_at || new Date().toISOString(),
  };
}

async function request(path, options = {}) {
  const { headers = {}, ...fetchOptions } = options;
  const response = await fetch(path, {
    ...fetchOptions,
    headers: {
      ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || result.detail || 'Something went wrong. Please try again.');
  }
  return result;
}

export const api = {
  products: async (params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== '' && value != null),
    );
    const serialized = query.toString();
    const [data, s3Map] = await Promise.all([
      request(`/api/products${serialized ? `?${serialized}` : ''}`),
      loadS3ImageMap(),
    ]);
    let list = (data.products || []).map((item) => normalizeProduct(item, s3Map));

    // If backend returns the full unpaginated catalog, apply search/category/sort/pagination cleanly
    if (data.totalPages === undefined) {
      const search = String(params.q || '').trim().toLowerCase();
      const selectedCategory = String(params.category || '').trim().toLowerCase();
      list = list.filter((product) => {
        const matchesSearch = !search
          || `${product.name} ${product.title} ${product.description} ${product.category}`
            .toLowerCase()
            .includes(search);
        const matchesCategory = !selectedCategory
          || String(product.category || '').toLowerCase() === selectedCategory;
        return matchesSearch && matchesCategory;
      });

      const sorters = {
        featured: (a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title),
        'price-asc': (a, b) => a.price - b.price,
        'price-desc': (a, b) => b.price - a.price,
        rating: (a, b) => b.rating - a.rating,
        name: (a, b) => a.title.localeCompare(b.title),
      };
      list.sort(sorters[String(params.sort || 'featured')] || sorters.featured);

      const total = list.length;
      if (params.page !== undefined || params.limit !== undefined) {
        const limit = Math.min(100, Math.max(1, Number.parseInt(String(params.limit || '12'), 10) || 12));
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const requestedPage = Math.max(1, Number.parseInt(String(params.page || '1'), 10) || 1);
        const page = Math.min(requestedPage, totalPages);
        const paginated = list.slice((page - 1) * limit, page * limit);
        return { products: paginated, total, page, limit, totalPages };
      }
      return { products: list, total, page: 1, limit: total, totalPages: 1 };
    }

    return { ...data, products: list };
  },
  product: async (slug) => {
    const [data, s3Map] = await Promise.all([
      request(`/api/products/${encodeURIComponent(slug)}`),
      loadS3ImageMap(),
    ]);
    return { ...data, product: normalizeProduct(data.product, s3Map) };
  },
  reviews: async (productId) => {
    const data = await request(`/api/products/${encodeURIComponent(productId)}/reviews`);
    return { ...data, reviews: (data.reviews || []).map(normalizeReview) };
  },
  addReview: async (productId, review) => {
    const data = await request(`/api/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(review),
    });
    return {
      ...data,
      review: normalizeReview(data.review),
      product: data.product ? normalizeProduct(data.product) : undefined,
    };
  },
  createOrder: async (order) => {
    const customer = order?.customer || {};
    const addressText = String(customer.address || '');
    const inferredCity = customer.city
      || (addressText.includes(',') ? addressText.split(',').pop().trim() : '')
      || 'Lahore';
    const payload = {
      ...order,
      customerName: customer.name || order.customerName || '',
      customerPhone: customer.phone || order.customerPhone || '',
      city: inferredCity,
      address: addressText || order.address || '',
      source: 'Website',
      items: (order?.items || []).map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity ?? item.qty ?? 1),
        qty: Number(item.quantity ?? item.qty ?? 1),
      })),
    };
    const data = await request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
  getOrder: async (orderId) => {
    const data = await request(`/api/orders/${encodeURIComponent(orderId)}`);
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
  trackOrder: async (query) => {
    const data = await request(`/api/orders/track/${encodeURIComponent(query)}`);
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
  retryOrderShipment: async (orderId) => {
    const data = await request(`/api/orders/${encodeURIComponent(orderId)}/retry-shipment`, {
      method: 'POST',
    });
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
  cancelOrder: async (orderId, body = {}) => {
    const data = await request(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
  requestReturn: async (orderId, body) => {
    const data = await request(`/api/orders/${encodeURIComponent(orderId)}/return`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
  processRefund: async (orderId) => {
    const data = await request(`/api/orders/${encodeURIComponent(orderId)}/refund`, {
      method: 'POST',
    });
    return { ...data, order: normalizeOrder(data.order, data.shipment) };
  },
};
