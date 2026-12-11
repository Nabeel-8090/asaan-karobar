import type {
  ConfigInfo,
  DeliveryStatus,
  EcommerceTestResult,
  Shipment,
  ShipmentsResponse,
  UpdateStatusResponse,
  WebhookResult,
} from './types';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed with HTTP ${response.status}`);
  }
  return payload as T;
}

export const tcsApi = {
  getShipments: (params?: { q?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.q?.trim()) query.set('q', params.q.trim());
    if (params?.status && params.status !== 'All') query.set('status', params.status);
    const qs = query.toString();
    return request<ShipmentsResponse>(`/api/shipments${qs ? `?${qs}` : ''}`);
  },
  getShipment: (trackingId: string) =>
    request<{ shipment: Shipment }>(`/api/shipments/${encodeURIComponent(trackingId)}`),
  trackShipment: (query: string) =>
    request<{ shipment: Shipment }>(`/api/track/${encodeURIComponent(query)}`),
  updateStatus: (trackingId: string, status: DeliveryStatus, note?: string) =>
    request<UpdateStatusResponse>(`/api/shipments/${encodeURIComponent(trackingId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }),
  retryWebhook: (trackingId: string) =>
    request<{ shipment: Shipment; webhook: WebhookResult }>(
      `/api/shipments/${encodeURIComponent(trackingId)}/retry-webhook`,
      { method: 'POST' },
    ),
  getConfig: () => request<ConfigInfo>('/api/config'),
  testEcommerce: () =>
    request<EcommerceTestResult>('/api/config/test-ecommerce', { method: 'POST' }),
};

export function getNextStatus(current: DeliveryStatus): DeliveryStatus | null {
  switch (current) {
    case 'Pending':
      return 'Dispatched';
    case 'Dispatched':
      return 'In Transit';
    case 'In Transit':
      return 'Delivered';
    case 'Return Requested':
      return 'Returned';
    case 'Delivered':
    case 'Cancelled':
    case 'Returned':
      return null;
  }
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCurrency(amount: number, currency = 'PKR'): string {
  const num = Number(amount || 0);
  if (!currency || currency === 'PKR') {
    return `Rs. ${num.toLocaleString('en-US', {
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    })}`;
  }
  return `${currency} ${num.toLocaleString('en-US', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  })}`;
}
