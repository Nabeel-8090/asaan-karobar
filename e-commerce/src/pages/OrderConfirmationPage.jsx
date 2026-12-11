import { Check, Package, RefreshCw, Truck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';

const money = (amount) => `$${Number(amount || 0).toFixed(2)}`;
const STAGES = ['Pending', 'Dispatched', 'In Transit', 'Delivered'];

function formatShortTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export default function OrderConfirmationPage() {
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const orderIdParam = searchParams.get('orderId') || state?.order?.id || '';

  const [order, setOrder] = useState(state?.order || null);
  const [loading, setLoading] = useState(!state?.order && Boolean(orderIdParam));
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const prevStatusRef = useRef(state?.order?.shipmentStatus || null);

  const applyOrderUpdate = useCallback((nextOrder) => {
    if (!nextOrder) return;
    if (
      prevStatusRef.current
      && nextOrder.shipmentStatus
      && nextOrder.shipmentStatus !== prevStatusRef.current
    ) {
      setLiveNotice(`Live TCS update: Your order is now ${nextOrder.shipmentStatus}.`);
    }
    prevStatusRef.current = nextOrder.shipmentStatus || nextOrder.orderStatus || null;
    setOrder(nextOrder);
  }, []);

  const fetchLatestOrder = useCallback(async (silent = false) => {
    if (!orderIdParam) return;
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const response = await api.getOrder(orderIdParam);
      applyOrderUpdate(response.order);
      setSyncError('');
    } catch (err) {
      if (!prevStatusRef.current) setSyncError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderIdParam, applyOrderUpdate]);

  useEffect(() => {
    if (orderIdParam) {
      void fetchLatestOrder(Boolean(state?.order));
    }
  }, [orderIdParam, fetchLatestOrder, state?.order]);

  const isDelivered = order?.shipmentStatus === 'Delivered';

  useEffect(() => {
    if (!orderIdParam || isDelivered) return undefined;

    let stream;
    if (typeof EventSource !== 'undefined') {
      stream = new EventSource(`/api/orders/${encodeURIComponent(orderIdParam)}/stream`);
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
      void fetchLatestOrder(true);
    }, 5000);

    return () => {
      if (stream) stream.close();
      window.clearInterval(pollTimer);
    };
  }, [orderIdParam, isDelivered, applyOrderUpdate, fetchLatestOrder]);

  async function handleRetrySync() {
    if (!order) return;
    setRetrying(true);
    setSyncError('');
    try {
      const response = await api.retryOrderShipment(order.id);
      applyOrderUpdate(response.order);
      if (response.order.shipmentSyncStatus === 'failed') {
        setSyncError(response.order.shipmentSyncError || 'TCS Courier is still unreachable.');
      }
    } catch (err) {
      setSyncError(err.message);
    } finally {
      setRetrying(false);
    }
  }

  if (!orderIdParam && !order) {
    return <Navigate to="/shop" replace />;
  }

  if (loading && !order) {
    return (
      <section className="page-message">
        <div className="loading-spinner" aria-hidden="true" />
        <p>Loading your order confirmation…</p>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="page-message">
        <h1>Order not found</h1>
        <p>{syncError || 'We could not locate that order record.'}</p>
        <Link to="/track-order" className="button button-primary">Track an order</Link>
      </section>
    );
  }

  const displayStatus = order.shipmentStatus && order.shipmentStatus !== 'Not Created'
    ? order.shipmentStatus
    : order.orderStatus === 'received'
      ? 'Order Received'
      : order.orderStatus;
  const activeStageIndex = STAGES.indexOf(order.shipmentStatus);
  const trackTarget = order.trackingId || order.id;

  return (
    <section className="confirmation-page">
      <div className="confirmation-icon"><Check size={31} /></div>
      <p className="eyebrow">ORDER RECEIVED</p>
      <h1>Thanks, {order.customer.name.split(' ')[0]}.</h1>
      <p className="confirmation-copy">Your order is on its way to becoming a little part of your everyday.</p>
      <div className="confirmation-card">
        <div className="confirmation-order-number">
          <span>Order number</span>
          <strong>{order.id}</strong>
        </div>

        <div className="confirmation-tracking-box">
          <div className="confirmation-tracking-row">
            <span>Courier &amp; Tracking ID</span>
            {order.trackingId ? (
              <strong className="tracking-code-pill">
                <Truck size={14} /> {order.trackingId}
              </strong>
            ) : (
              <span className="pending-dispatch-pill">Pending courier dispatch</span>
            )}
          </div>
          <div className="confirmation-tracking-row">
            <span>Delivery Status</span>
            <div className="track-header-actions">
              {!isDelivered ? (
                <span className="live-indicator">
                  <span className="live-dot" aria-hidden="true" />
                  Live TCS tracking
                </span>
              ) : (
                <span className="live-indicator is-complete">Delivered</span>
              )}
              <span className={`status-pill status-${String(displayStatus).toLowerCase().replace(/\s+/g, '-')}`}>
                {displayStatus}
              </span>
            </div>
          </div>

          {liveNotice && <p className="live-update-banner">{liveNotice}</p>}

          <div className="mini-progress-track" aria-label="Delivery progress">
            {STAGES.map((stage, idx) => {
              const stageEvent = [...(order.trackingHistory || [])]
                .reverse()
                .find((entry) => entry.status === stage);
              return (
                <div
                  key={stage}
                  className={`mini-progress-step${idx <= activeStageIndex ? ' is-complete' : ''}`}
                >
                  <span className="mini-step-dot" />
                  <span className="mini-step-label">{stage}</span>
                  {stageEvent?.timestamp && (
                    <span className="mini-step-time">{formatShortTime(stageEvent.timestamp)}</span>
                  )}
                </div>
              );
            })}
          </div>

          {order.shipmentSyncStatus === 'failed' && (
            <div className="sync-warning-box">
              <p>
                Your order is safely confirmed. TCS Courier booking is pending retry
                {order.shipmentSyncError ? ` (${order.shipmentSyncError})` : ''}.
              </p>
              <button
                type="button"
                className="button button-outline retry-sync-button"
                onClick={handleRetrySync}
                disabled={retrying}
              >
                {retrying ? 'Retrying TCS sync…' : 'Retry TCS sync'}
              </button>
            </div>
          )}
          {syncError && <p className="notice notice-error">{syncError}</p>}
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

        <div className="confirmation-line">
          <span>Payment ({order.paymentMethod || 'Simulated Card'})</span>
          <span className="free-label">Simulated · successful</span>
        </div>
        <div className="confirmation-total"><span>Total</span><strong>{money(order.total)}</strong></div>
        <p className="confirmation-email">A confirmation has been prepared for <strong>{order.customer.email}</strong>.</p>
      </div>

      <div className="confirmation-actions">
        <button
          type="button"
          className="button button-outline"
          onClick={() => void fetchLatestOrder(true)}
          disabled={refreshing}
        >
          <RefreshCw size={15} className={refreshing ? 'spin-icon' : ''} />
          {refreshing ? 'Refreshing…' : 'Refresh status'}
        </button>
        <Link to={`/track-order?q=${encodeURIComponent(trackTarget)}`} className="button button-primary">
          <Package size={15} />
          Track order
        </Link>
        <Link to="/shop" className="text-link">Continue exploring</Link>
      </div>
    </section>
  );
}
