export type DeliveryStatus =
  | 'Pending'
  | 'Dispatched'
  | 'In Transit'
  | 'Delivered'
  | 'Cancelled'
  | 'Return Requested'
  | 'Returned';

export const DELIVERY_STATUSES: Array<
  'Pending' | 'Dispatched' | 'In Transit' | 'Delivered'
> = [
  'Pending',
  'Dispatched',
  'In Transit',
  'Delivered',
];

export const ALL_SHIPMENT_STATUSES: DeliveryStatus[] = [
  'Pending',
  'Dispatched',
  'In Transit',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Returned',
];

export interface ShipmentCustomer {
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface ShipmentItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface TimelineEvent {
  eventId: string;
  status: DeliveryStatus;
  timestamp: string;
  note: string;
}

export interface WebhookLog {
  id: string;
  eventId: string;
  status: DeliveryStatus;
  targetUrl: string;
  delivered: boolean;
  statusCode: number | null;
  duplicate: boolean;
  error: string | null;
  attemptedAt: string;
}

export interface Shipment {
  trackingId: string;
  orderId: string;
  idempotencyKey: string;
  customer: ShipmentCustomer;
  items: ShipmentItem[];
  totalAmount: number;
  currency: string;
  paymentMethod: string;
  paymentStatus: string;
  status: DeliveryStatus;
  createdAt: string;
  updatedAt: string;
  callbackUrl: string;
  timeline: TimelineEvent[];
  webhookStatus: 'not_sent' | 'synced' | 'failed';
  lastWebhookAttemptAt: string | null;
  lastWebhookError: string | null;
  webhookLogs: WebhookLog[];
  cancellationReason?: string;
  returnRequest?: {
    reason: string;
    notes: string;
    requestedAt: string;
  };
}

export interface ShipmentSummary {
  total: number;
  Pending: number;
  Dispatched: number;
  'In Transit': number;
  Delivered: number;
  Cancelled?: number;
  'Return Requested'?: number;
  Returned?: number;
}

export interface ActivityItem {
  id: string;
  trackingId: string;
  orderId: string;
  customerName: string;
  type: 'status' | 'webhook';
  status: DeliveryStatus;
  message: string;
  timestamp: string;
  delivered?: boolean;
}

export interface ShipmentsResponse {
  shipments: Shipment[];
  summary: ShipmentSummary;
  recentActivity: ActivityItem[];
}

export interface WebhookResult {
  delivered: boolean;
  statusCode: number | null;
  duplicate?: boolean;
  error?: string;
  attemptedAt: string;
}

export interface UpdateStatusResponse {
  shipment: Shipment;
  unchanged: boolean;
  webhook?: WebhookResult;
}

export interface ConfigInfo {
  port: number;
  webhookUrl: string;
  ecommerceHealthUrl: string;
  authMode: 'env' | 'default-dev';
  allowedStatuses: DeliveryStatus[];
}

export interface EcommerceTestResult {
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number;
  url: string;
  error?: string;
}
