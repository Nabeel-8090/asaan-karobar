import {
  Ban,
  CheckCircle2,
  Clock,
  Package,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, formatPrice } from '../api.js';

const money = formatPrice;
const STAGES = [
  { key: 'Pending', label: 'Pending', desc: 'Shipment booked with TCS Courier', icon: Clock },
  { key: 'Dispatched', label: 'Dispatched', desc: 'Handed over to courier fleet', icon: Send },
  { key: 'In Transit', label: 'In Transit', desc: 'Moving to destination delivery hub', icon: Truck },
  { key: 'Delivered', label: 'Delivered', desc: 'Delivered to your shipping address', icon: CheckCircle2 },
];

const CANCEL_REASONS = [
  'Ordered by mistake',
  'Found a better price or changed mind',
  'Need to update delivery address or items',
  'Delivery taking longer than expected',
];

const RETURN_REASONS = [
  'Item damaged or defective on arrival',
  'Wrong item or variant delivered',
  'Item does not match product description',
  'No longer needed (30-day return)',
];

function formatTimestamp(iso) {
  if (!iso) return '';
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

export default function TrackOrderPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [order, setOrder] = useState(null);
  const [recentOrderIds, setRecentOrderIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [returnNotes, setReturnNotes] = useState('');
  const [error, setError] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const prevStatusRef = useRef(null);

  const applyOrderUpdate = useCallback((nextOrder) => {
    if (!nextOrder) return;
    const nextState = nextOrder.orderStatus || nextOrder.shipmentStatus || null;
    if (prevStatusRef.current && nextState && nextState !== prevStatusRef.current) {
      setLiveNotice(`Live update: Order status is now ${nextState}`);
    }
    prevStatusRef.current = nextState;
    setOrder(nextOrder);
  }, []);

  const lookupOrder = useCallback(async (targetQuery, silent = false) => {
    const clean = targetQuery.trim();
    if (!clean) return;
    if (!silent) {
      setLoading(true);
      setError('');
      setLiveNotice('');
      prevStatusRef.current = null;
    }
    try {
      const response = await api.trackOrder(clean);
      applyOrderUpdate(response.order);
    } catch (err) {
      if (!silent) {
        setOrder(null);
        setError(err.message);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [applyOrderUpdate]);

  useEffect(() => {
    let stored = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('neon_recent_orders') || '[]');
      if (Array.isArray(parsed)) stored = parsed;
    } catch {
      stored = [];
    }
    setRecentOrderIds(stored);

    if (!initialQuery && stored.length > 0) {
      setQuery(stored[0]);
      setSearchParams({ q: stored[0] }, { replace: true });
      void lookupOrder(stored[0]);
    }
  }, [initialQuery, lookupOrder, setSearchParams]);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      void lookupOrder(initialQuery);
    }
  }, [initialQuery, lookupOrder]);

  const activeOrderId = order?.id || '';
  const isTerminal =
    order?.orderStatus === 'Cancelled' || order?.orderStatus === 'Refunded';

  useEffect(() => {
    if (!activeOrderId || isTerminal) return undefined;

    let stream;
    if (typeof EventSource !== 'undefined') {
      stream = new EventSource(`/api/orders/${encodeURIComponent(activeOrderId)}/stream`);
      stream.addEventListener('order-update', (event) => {
        try {
          const updatedOrder = JSON.parse(event.data);
          applyOrderUpdate(updatedOrder);
        } catch {
          // ignore malformed SSE payload
        }
      });
    }

    const pollTimer = window.setInterval(() => {
      void api
        .getOrder(activeOrderId)
        .then((res) => applyOrderUpdate(res.order))
        .catch(() => {});
    }, 5000);

    return () => {
      if (stream) stream.close();
      window.clearInterval(pollTimer);
    };
  }, [activeOrderId, isTerminal, applyOrderUpdate]);

  function handleSearch(event) {
    event.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    setSearchParams({ q: clean });
    void lookupOrder(clean);
  }

  async function handleRetryShipment() {
    if (!order) return;
    setRetrying(true);
    setError('');
    try {
      const response = await api.retryOrderShipment(order.id);
      applyOrderUpdate(response.order);
      if (response.order.shipmentSyncStatus === 'failed') {
        setError(response.order.shipmentSyncError || 'Unable to sync with TCS right now.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRetrying(false);
    }
  }

  async function handleCancelOrder() {
    if (!order) return;
    setActionBusy(true);
    setError('');
    try {
      const response = await api.cancelOrder(order.id, { reason: cancelReason });
      applyOrderUpdate(response.order);
      setLiveNotice('Order cancelled and full simulated refund processed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRequestReturn(event) {
    event.preventDefault();
    if (!order) return;
    setActionBusy(true);
    setError('');
    try {
      const response = await api.requestReturn(order.id, {
        reason: returnReason,
        notes: returnNotes.trim(),
      });
      applyOrderUpdate(response.order);
      setReturnNotes('');
      setLiveNotice('Return pickup requested with TCS Courier. Refund will complete upon return verification.');
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCompleteRefund() {
    if (!order) return;
    setActionBusy(true);
    setError('');
    try {
      const response = await api.processRefund(order.id);
      applyOrderUpdate(response.order);
      setLiveNotice('Return verified and full refund issued.');
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  const displayStatus = order
    ? (order.orderStatus === 'Cancelled' || order.orderStatus === 'Refunded' || order.orderStatus === 'Return Requested'
      ? order.orderStatus
      : order.shipmentStatus && order.shipmentStatus !== 'Not Created'
        ? order.shipmentStatus
        : order.orderStatus)
    : '';

  const isException =
    order?.orderStatus === 'Cancelled'
    || order?.orderStatus === 'Return Requested'
    || order?.orderStatus === 'Refunded';

  const activeStageIndex = order
    ? (isException
      ? (order.orderStatus === 'Cancelled' ? 0 : 3)
      : STAGES.findIndex((s) => s.key === order.shipmentStatus))
    : -1;

  const canCancel =
    order && (order.orderStatus === 'received' || order.orderStatus === 'Pending');
  const inTransitNoCancel =
    order && (order.shipmentStatus === 'Dispatched' || order.shipmentStatus === 'In Transit');
  const canRequestReturn =
    order
    && (order.shipmentStatus === 'Delivered' || order.orderStatus === 'Delivered')
    && order.orderStatus !== 'Return Requested'
    && order.orderStatus !== 'Refunded';
  const canProcessRefund = order?.orderStatus === 'Return Requested';

  return (
    <section className="section track-page">
      <div className="track-hero">
        <p className="eyebrow">TCS COURIER &amp; RETURNS</p>
        <h1>Track or manage your order</h1>
        <p>Enter your NEON Order ID or TCS Tracking ID to follow live delivery, cancel before dispatch, or request a return &amp; refund.</p>

        <form className="track-search-form" onSubmit={handleSearch}>
          <div className="track-input-wrap">
            <Search size={18} aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Enter Order ID or TCS Tracking ID"
              aria-label="Order ID or Tracking ID"
              required
            />
          </div>
          <button type="submit" className="button button-primary" disabled={loading || !query.trim()}>
            {loading ? 'Checking…' : 'Track order'}
          </button>
        </form>

        {recentOrderIds.length > 0 && (
          <div className="recent-orders-bar">
            <span>Recent orders:</span>
            {recentOrderIds.map((id) => (
              <button
                key={id}
                type="button"
                className="recent-order-chip"
                onClick={() => {
                  setQuery(id);
                  setSearchParams({ q: id });
                  void lookupOrder(id);
                }}
              >
                {id}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <p className="notice notice-error track-error">{error}</p>}

      {order && (
        <div className="track-result-grid">
          <div className="track-card">
            <div className="track-card-header">
              <div>
                <p className="eyebrow">SHIPMENT &amp; ORDER STATUS</p>
                <h2>{order.id}</h2>
                <p className="track-subcopy">
                  TCS Tracking ID:{' '}
                  <strong>{order.trackingId || 'Pending courier dispatch'}</strong>
                </p>
              </div>
              <div className="track-header-actions">
                {!isTerminal ? (
                  <span className="live-indicator">
                    <span className="live-dot" aria-hidden="true" />
                    Live updates active
                  </span>
                ) : (
                  <span className="live-indicator is-complete">{order.orderStatus}</span>
                )}
                <span className={`status-pill status-${String(displayStatus).toLowerCase().replace(/\s+/g, '-')}`}>
                  {displayStatus}
                </span>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => void lookupOrder(order.trackingId || order.id, true)}
                  disabled={loading}
                >
                  <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
                  Refresh Status
                </button>
              </div>
            </div>

            {liveNotice && <p className="live-update-banner">{liveNotice}</p>}

            {order.shipmentSyncStatus === 'failed' && order.orderStatus !== 'Cancelled' && (
              <div className="sync-warning-box">
                <p>
                  This order was saved, but TCS shipment creation failed
                  {order.shipmentSyncError ? `: ${order.shipmentSyncError}` : '.'}
                </p>
                <button
                  type="button"
                  className="button button-outline retry-sync-button"
                  onClick={handleRetryShipment}
                  disabled={retrying}
                >
                  {retrying ? 'Retrying…' : 'Retry Courier Sync'}
                </button>
              </div>
            )}

            <div className="track-timeline">
              {STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                const historyEvent = [...(order.trackingHistory || [])]
                  .reverse()
                  .find((entry) => entry.status === stage.key);
                const isDone = Boolean(historyEvent) || (!isException && idx <= activeStageIndex);
                const isCurrent = !isException && idx === activeStageIndex;

                return (
                  <div
                    key={stage.key}
                    className={`track-stage${isDone ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`}
                  >
                    <div className="track-stage-icon">
                      <Icon size={18} />
                    </div>
                    <div className="track-stage-copy">
                      <div className="track-stage-title">
                        <strong>{stage.label}</strong>
                        {historyEvent?.timestamp && (
                          <time>{formatTimestamp(historyEvent.timestamp)}</time>
                        )}
                      </div>
                      <p>{historyEvent?.note || stage.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {order.refund && (
              <div className="refund-receipt-card">
                <div className="refund-receipt-header">
                  <span className="refund-receipt-title">
                    <ReceiptText size={16} />
                    Refund &amp; Return Summary
                  </span>
                  <span className={`status-pill status-${order.refund.status === 'Refunded' ? 'refunded' : 'return-requested'}`}>
                    {order.refund.status}
                  </span>
                </div>
                <div className="refund-receipt-grid">
                  <div><span>Refund ID</span><strong>{order.refund.id}</strong></div>
                  {order.returnRequest?.id && (
                    <div><span>Return ID</span><strong>{order.returnRequest.id}</strong></div>
                  )}
                  <div><span>Refund Amount</span><strong>{money(order.refund.amount)}</strong></div>
                  <div><span>Method</span><strong>{order.refund.method}</strong></div>
                  <div><span>Reason</span><strong>{order.refund.reason}</strong></div>
                  <div>
                    <span>{order.refund.processedAt ? 'Processed at' : 'Requested at'}</span>
                    <strong>{formatTimestamp(order.refund.processedAt || order.refund.requestedAt)}</strong>
                  </div>
                </div>
              </div>
            )}

            {canCancel && (
              <div className="order-action-panel">
                <div className="order-action-head">
                  <Ban size={18} />
                  <div>
                    <h3>Cancel order &amp; get instant refund</h3>
                    <p>Because your parcel has not left the fulfillment center yet, you can cancel immediately and restore your payment.</p>
                  </div>
                </div>
                <div className="order-action-controls">
                  <select
                    aria-label="Cancellation reason"
                    value={cancelReason}
                    onChange={(event) => setCancelReason(event.target.value)}
                  >
                    {CANCEL_REASONS.map((reason) => (
                      <option key={reason} value={reason}>{reason}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="button button-danger"
                    disabled={actionBusy}
                    onClick={handleCancelOrder}
                  >
                    {actionBusy ? 'Cancelling…' : 'Cancel Order & Refund'}
                  </button>
                </div>
              </div>
            )}

            {inTransitNoCancel && (
              <div className="policy-strip">
                <Truck size={16} />
                <span>
                  This order has already been <strong>{order.shipmentStatus}</strong> by TCS Courier, so direct cancellation is closed. Once delivered, you can request a 30-day return &amp; refund here.
                </span>
              </div>
            )}

            {canRequestReturn && (
              <form className="order-action-panel" onSubmit={handleRequestReturn}>
                <div className="order-action-head">
                  <RotateCcw size={18} />
                  <div>
                    <h3>Request return &amp; refund</h3>
                    <p>Eligible within 30 days of delivery. TCS Courier will schedule a return pickup and authorize your refund.</p>
                  </div>
                </div>
                <div className="order-action-stack">
                  <label>
                    Return reason
                    <select
                      value={returnReason}
                      onChange={(event) => setReturnReason(event.target.value)}
                    >
                      {RETURN_REASONS.map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Additional details (optional)
                    <textarea
                      rows="2"
                      maxLength="400"
                      value={returnNotes}
                      onChange={(event) => setReturnNotes(event.target.value)}
                      placeholder="Describe condition or pickup instructions…"
                    />
                  </label>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={actionBusy}
                  >
                    {actionBusy ? 'Submitting return…' : 'Request Return & Refund'}
                  </button>
                </div>
              </form>
            )}

            {canProcessRefund && (
              <div className="order-action-panel">
                <div className="order-action-head">
                  <RotateCcw size={18} />
                  <div>
                    <h3>Return pickup scheduled with TCS</h3>
                    <p>You can mark the parcel as returned from the TCS Console, or simulate return verification right here to complete your refund.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={actionBusy}
                  onClick={handleCompleteRefund}
                >
                  {actionBusy ? 'Processing refund…' : 'Complete Return Pickup & Process Refund'}
                </button>
              </div>
            )}
          </div>

          <aside className="order-summary track-summary">
            <h2><Package size={18} /> Order summary</h2>
            <div className="track-meta-block">
              <div><span>Customer</span><strong>{order.customer.name}</strong></div>
              <div><span>Phone</span><strong>{order.customer.phone}</strong></div>
              <div><span>Delivery address</span><strong>{order.customer.address}</strong></div>
              <div><span>Payment</span><strong>{order.paymentMethod || 'Simulated Card'} ({order.paymentStatus})</strong></div>
            </div>

            <div className="track-items-list">
              {order.items.map((item) => (
                <div className="track-item-row" key={item.productId}>
                  {item.image && (
                    <img className="track-item-thumb" src={item.image} alt="" />
                  )}
                  <div className="track-item-info">
                    <strong>{item.name}</strong>
                    <small>Qty × {item.quantity}</small>
                  </div>
                  <span className="track-item-price">{money(item.lineTotal)}</span>
                </div>
              ))}
            </div>
            <div className="summary-total"><span>Total</span><strong>{money(order.total)}</strong></div>
            <Link to="/shop" className="button button-outline checkout-button">Back to shop</Link>
          </aside>
        </div>
      )}
    </section>
  );
}
