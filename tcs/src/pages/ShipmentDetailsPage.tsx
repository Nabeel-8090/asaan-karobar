import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  User,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { formatCurrency, formatDateTime, getNextStatus, tcsApi } from '../api';
import DeliveryTimeline from '../components/DeliveryTimeline';
import { StatusBadge, WebhookBadge } from '../components/StatusBadge';
import { DELIVERY_STATUSES, type DeliveryStatus, type Shipment } from '../types';

export default function ShipmentDetailsPage() {
  const { trackingId = '' } = useParams();
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<DeliveryStatus>('Pending');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadShipment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await tcsApi.getShipment(trackingId);
      setShipment(response.shipment);
      const next = getNextStatus(response.shipment.status);
      setSelectedStatus(next || response.shipment.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shipment details.');
    } finally {
      setLoading(false);
    }
  }, [trackingId]);

  useEffect(() => {
    void loadShipment();
  }, [loadShipment]);

  async function applyStatusUpdate(targetStatus: DeliveryStatus) {
    if (!shipment) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await tcsApi.updateStatus(
        shipment.trackingId,
        targetStatus,
        note.trim() || undefined,
      );
      setShipment(result.shipment);
      setNote('');
      const next = getNextStatus(result.shipment.status);
      setSelectedStatus(next || result.shipment.status);

      if (result.unchanged) {
        setFeedback({ type: 'ok', text: `Shipment is already marked as ${targetStatus}.` });
      } else if (result.webhook?.delivered) {
        setFeedback({
          type: 'ok',
          text: `Status updated to ${targetStatus}. E-commerce order ${result.shipment.orderId} updated via webhook (HTTP ${result.webhook.statusCode}).`,
        });
      } else {
        setFeedback({
          type: 'err',
          text: `Status updated to ${targetStatus} locally, but webhook callback failed: ${result.webhook?.error || 'E-commerce unreachable'}.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update status.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryWebhook() {
    if (!shipment) return;
    setRetrying(true);
    setFeedback(null);
    try {
      const result = await tcsApi.retryWebhook(shipment.trackingId);
      setShipment(result.shipment);
      setFeedback({
        type: result.webhook.delivered ? 'ok' : 'err',
        text: result.webhook.delivered
          ? `Webhook retry succeeded (HTTP ${result.webhook.statusCode}).`
          : `Webhook retry failed: ${result.webhook.error || 'Unknown error'}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Webhook retry failed.',
      });
    } finally {
      setRetrying(false);
    }
  }

  if (loading) {
    return (
      <div className="surface-card p-12 text-center text-sm text-gray-500">
        Loading shipment record…
      </div>
    );
  }

  if (error || !shipment) {
    return (
      <div className="surface-card p-12 text-center">
        <h1 className="text-2xl font-bold text-[#111827]">Shipment not found</h1>
        <p className="mt-2 text-sm text-gray-500">{error || 'Invalid tracking ID.'}</p>
        <Link
          to="/shipments"
          className="btn-tcs-pill mt-6 inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Shipments
        </Link>
      </div>
    );
  }

  const nextStatus = getNextStatus(shipment.status);
  const currentIdx = (DELIVERY_STATUSES as readonly DeliveryStatus[]).indexOf(shipment.status);
  const isTerminalOrException =
    shipment.status === 'Cancelled'
    || shipment.status === 'Return Requested'
    || shipment.status === 'Returned'
    || shipment.status === 'Delivered';

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/shipments"
          className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:border-[#D91F26]/50 hover:text-[#D91F26]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Shipments
        </Link>
        <button
          type="button"
          onClick={() => void loadShipment()}
          className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:border-[#D91F26]/50 hover:text-[#D91F26]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-card p-7 sm:p-9"
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#D91F26]">
              Waybill &amp; Order Reference
            </p>
            <h1 className="heading-gradient mt-2 text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
              {shipment.trackingId}
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Related Order ID:{' '}
              <span className="font-mono font-semibold text-[#111827]">{shipment.orderId}</span> ·
              Booked {formatDateTime(shipment.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={shipment.status} />
            <WebhookBadge status={shipment.webhookStatus} />
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-6 rounded-[20px] border px-5 py-3.5 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-8 rounded-[24px] border border-gray-200 bg-[#F8F9FA] p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="text-lg font-bold uppercase tracking-wide text-[#111827]">
                Simulate Delivery Transition
              </h2>
              <p className="text-xs font-light text-gray-500">
                Advancing status immediately saves to shipments.json and pushes a webhook to NEON E-Commerce.
              </p>
            </div>

            {shipment.webhookStatus === 'failed' && (
              <button
                type="button"
                disabled={retrying}
                onClick={() => void handleRetryWebhook()}
                className="inline-flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
                {retrying ? 'Retrying Webhook…' : 'Retry Webhook Callback'}
              </button>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-500">
                Target Status
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as DeliveryStatus)}
                disabled={isTerminalOrException}
                className="w-full rounded-full border border-gray-300 bg-white px-4 py-2.5 text-sm text-[#111827] focus:border-[#D91F26] focus:outline-none disabled:opacity-50"
              >
                {DELIVERY_STATUSES.map((statusOption, idx) => (
                  <option
                    key={statusOption}
                    value={statusOption}
                    disabled={idx < currentIdx}
                  >
                    {statusOption} {idx < currentIdx ? '(Completed)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-500">
                Dispatch Note (optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={shipment.status === 'Cancelled' || shipment.status === 'Returned' || shipment.status === 'Delivered'}
                placeholder="e.g., Loaded onto Karachi–Lahore express fleet"
                className="w-full rounded-full border border-gray-300 bg-white px-4 py-2.5 text-sm text-[#111827] placeholder-gray-400 focus:border-[#D91F26] focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {shipment.status === 'Cancelled' ? (
              <p className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800">
                Shipment cancelled before dispatch{shipment.cancellationReason ? ` — ${shipment.cancellationReason}` : ''}.
              </p>
            ) : shipment.status === 'Returned' ? (
              <p className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700">
                <CheckCircle2 className="h-4 w-4" />
                Return completed — parcel received at TCS hub and refund authorized.
              </p>
            ) : nextStatus ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void applyStatusUpdate(nextStatus)}
                  className="btn-tcs-pill inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting
                    ? 'Syncing Status…'
                    : nextStatus === 'Returned'
                      ? 'Mark Returned (Authorize Refund)'
                      : `Advance to ${nextStatus}`}
                </button>
                {shipment.status !== 'Return Requested'
                  && selectedStatus !== nextStatus
                  && selectedStatus !== shipment.status && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void applyStatusUpdate(selectedStatus)}
                      className="rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-[#111827] hover:border-[#D91F26]/50 hover:text-[#D91F26]"
                    >
                      Set to {selectedStatus}
                    </button>
                  )}
              </>
            ) : (
              <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                Delivery completed — final stage reached.
              </p>
            )}
          </div>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <div className="surface-red p-7">
            <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.2em] text-red-100">
              <User className="h-4 w-4 text-white" />
              Customer &amp; Destination
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div>
                <p className="text-xs text-red-100/80">Recipient</p>
                <p className="text-base font-bold text-white">{shipment.customer.name}</p>
              </div>
              <div>
                <p className="text-xs text-red-100/80">Phone</p>
                <p className="font-medium text-white">{shipment.customer.phone}</p>
              </div>
              {shipment.customer.email && (
                <div>
                  <p className="text-xs text-red-100/80">Email</p>
                  <p className="font-medium text-white">{shipment.customer.email}</p>
                </div>
              )}
              <div className="border-t border-white/20 pt-3">
                <p className="flex items-center gap-1.5 text-xs text-red-100/80">
                  <MapPin className="h-3.5 w-3.5" />
                  Delivery Address
                </p>
                <p className="mt-1 font-medium leading-relaxed text-white">
                  {shipment.customer.address}
                </p>
              </div>
            </div>
          </div>

          <div className="surface-card p-7">
            <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[#D91F26]">
              <CreditCard className="h-4 w-4" />
              Payment &amp; Value
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Method</span>
                <span className="font-medium text-[#111827]">{shipment.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Status</span>
                <span className="font-semibold text-emerald-700">{shipment.paymentStatus}</span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-3 text-base">
                <span className="text-gray-700">Total Amount</span>
                <span className="font-bold text-[#111827]">
                  {formatCurrency(shipment.totalAmount, shipment.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <div className="surface-card p-7">
            <h2 className="mb-5 text-xl font-bold uppercase tracking-wide text-[#111827]">
              Shipment Timeline
            </h2>
            <DeliveryTimeline
              currentStatus={shipment.status}
              timeline={shipment.timeline}
            />
          </div>

          <div className="surface-card p-7">
            <div className="mb-4 flex items-center gap-2.5">
              <Package className="h-5 w-5 text-[#D91F26]" />
              <h2 className="text-xl font-bold uppercase tracking-wide text-[#111827]">
                Ordered Products ({shipment.items.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-100 text-sm">
              {shipment.items.map((item, idx) => (
                <div
                  key={`${item.productId || item.name}-${idx}`}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div>
                    <p className="font-medium text-[#111827]">{item.name}</p>
                    <p className="text-xs text-gray-500">
                      Qty: {item.quantity} · Unit: {formatCurrency(item.unitPrice, shipment.currency)}
                    </p>
                  </div>
                  <span className="font-semibold text-[#111827]">
                    {formatCurrency(item.lineTotal, shipment.currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card p-7">
            <h2 className="mb-4 text-lg font-bold uppercase tracking-wide text-[#111827]">
              Webhook Callback Log
            </h2>
            {shipment.webhookLogs.length === 0 ? (
              <p className="text-sm font-light text-gray-500">
                No webhook callbacks sent yet. Advance status above to notify NEON E-Commerce.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {[...shipment.webhookLogs].reverse().map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-gray-200 bg-[#F8F9FA] px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <span
                        className={`font-semibold ${
                          log.delivered ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {log.delivered
                          ? `DELIVERED (HTTP ${log.statusCode})`
                          : `FAILED (${log.error || 'Error'})`}
                      </span>
                      <p className="mt-0.5 text-gray-500">
                        Status: {log.status} · Target: {log.targetUrl}
                      </p>
                    </div>
                    <span className="text-gray-600">{formatDateTime(log.attemptedAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
