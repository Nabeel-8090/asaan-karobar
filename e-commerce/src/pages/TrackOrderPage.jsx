import { CheckCircle2, Clock, Package, RefreshCw, Search, Send, Truck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';

const money = (amount) => `$${Number(amount || 0).toFixed(2)}`;
const STAGES = [
  { key: 'Pending', label: 'Pending', desc: 'Shipment booked with TCS Courier', icon: Clock },
  { key: 'Dispatched', label: 'Dispatched', desc: 'Handed over to courier fleet', icon: Send },
  { key: 'In Transit', label: 'In Transit', desc: 'Moving to destination delivery hub', icon: Truck },
  { key: 'Delivered', label: 'Delivered', desc: 'Delivered to your shipping address', icon: CheckCircle2 },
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
  const [error, setError] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const prevStatusRef = useRef(null);

  const applyOrderUpdate = useCallback((nextOrder) => {
    if (!nextOrder) return;
    if (
      prevStatusRef.current
      && nextOrder.shipmentStatus
      && nextOrder.shipmentStatus !== prevStatusRef.current
    ) {
      setLiveNotice(`Live TCS update: Status changed to ${nextOrder.shipmentStatus}`);
    }
    prevStatusRef.current = nextOrder.shipmentStatus || nextOrder.orderStatus || null;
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
  const isDelivered = order?.shipmentStatus === 'Delivered';

  useEffect(() => {
    if (!activeOrderId || isDelivered) return undefined;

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
  }, [activeOrderId, isDelivered, applyOrderUpdate]);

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

  const activeStageIndex = order ? STAGES.findIndex((s) => s.key === order.shipmentStatus) : -1;
  const displayStatus = order
    ? (order.shipmentStatus && order.shipmentStatus !== 'Not Created'
      ? order.shipmentStatus
      : order.orderStatus)
    : '';

  return (
    <section className="section track-page">
      <div className="track-hero">
        <p className="eyebrow">TCS COURIER INTEGRATION</p>
        <h1>Track your order</h1>
        <p>Enter your NEON Order ID (e.g. NEON-2026-…) or TCS Tracking ID (TCS-2026-…) to view live shipment updates.</p>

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
                <p className="eyebrow">SHIPMENT STATUS</p>
                <h2>{order.id}</h2>
                <p className="track-subcopy">
                  TCS Tracking ID:{' '}
                  <strong>{order.trackingId || 'Pending courier dispatch'}</strong>
                </p>
              </div>
              <div className="track-header-actions">
                {!isDelivered ? (
                  <span className="live-indicator">
                    <span className="live-dot" aria-hidden="true" />
                    Live updates active
                  </span>
                ) : (
                  <span className="live-indicator is-complete">Completed</span>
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

            {order.shipmentSyncStatus === 'failed' && (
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
                const isDone = idx <= activeStageIndex;
                const isCurrent = idx === activeStageIndex;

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
