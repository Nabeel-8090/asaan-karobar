export const formatPrice = (amount) => {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString('en-US', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  })}`;
};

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
    throw new Error(result.error || 'Something went wrong. Please try again.');
  }
  return result;
}

export const api = {
  products: (params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== '' && value != null),
    );
    const serialized = query.toString();
    return request(`/api/products${serialized ? `?${serialized}` : ''}`);
  },
  product: (slug) => request(`/api/products/${encodeURIComponent(slug)}`),
  reviews: (productId) => request(`/api/products/${encodeURIComponent(productId)}/reviews`),
  addReview: (productId, review) => request(`/api/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    body: JSON.stringify(review),
  }),
  createOrder: (order) => request('/api/orders', {
    method: 'POST',
    body: JSON.stringify(order),
  }),
  getOrder: (orderId) => request(`/api/orders/${encodeURIComponent(orderId)}`),
  trackOrder: (query) => request(`/api/orders/track/${encodeURIComponent(query)}`),
  retryOrderShipment: (orderId) => request(`/api/orders/${encodeURIComponent(orderId)}/retry-shipment`, {
    method: 'POST',
  }),
  cancelOrder: (orderId, body = {}) => request(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  requestReturn: (orderId, body) => request(`/api/orders/${encodeURIComponent(orderId)}/return`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  processRefund: (orderId) => request(`/api/orders/${encodeURIComponent(orderId)}/refund`, {
    method: 'POST',
  }),
};
