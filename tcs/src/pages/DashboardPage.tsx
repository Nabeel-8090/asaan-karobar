import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Clock,
  Package,
  PackageCheck,
  RefreshCw,
  Send,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCurrency, formatDateTime, getNextStatus, tcsApi } from '../api';
import { StatusBadge, WebhookBadge } from '../components/StatusBadge';
import { DELIVERY_STATUSES, type ShipmentsResponse } from '../types';

export default function DashboardPage() {
  const [data, setData] = useState<ShipmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const response = await tcsApi.getShipments();
      setData(response);
    } catch (error) {
      setNotice({
        type: 'err',
        text: error instanceof Error ? error.message : 'Unable to load shipments.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
    const timer = window.setInterval(() => {
      void loadData(true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  async function handleQuickAdvance(
    trackingId: string,
    currentStatus: ShipmentsResponse['shipments'][number]['status'],
  ) {
    const nextStatus = getNextStatus(currentStatus);
    if (!nextStatus) return;
    setUpdatingId(trackingId);
    setNotice(null);
    try {
      const result = await tcsApi.updateStatus(trackingId, nextStatus);
      await loadData(true);
      if (result.webhook?.delivered) {
        setNotice({
          type: 'ok',
          text: `${trackingId} moved to ${nextStatus}. E-commerce order updated via webhook.`,
        });
      } else if (result.webhook) {
        setNotice({
          type: 'err',
          text: `${trackingId} moved to ${nextStatus}, but webhook callback failed: ${result.webhook.error || 'Unreachable'}`,
        });
      }
    } catch (error) {
      setNotice({
        type: 'err',
        text: error instanceof Error ? error.message : 'Failed to update status.',
      });
    } finally {
      setUpdatingId(null);
    }
  }

  const summary = data?.summary || {
    total: 0,
    Pending: 0,
    Dispatched: 0,
    'In Transit': 0,
    Delivered: 0,
  };
  const recentShipments = (data?.shipments || []).slice(0, 6);
  const recentActivity = data?.recentActivity || [];

  return (
    <div className="space-y-10">
      <section className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D91F26]">
            TCS Courier Network
          </p>
          <h1 className="heading-gradient mt-2 text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
            Operations Overview
          </h1>
          <p className="mt-3 max-w-2xl text-base font-light text-gray-600">
            Real-time shipment booking, dispatch simulation, and automated webhook sync with NEON E-Commerce.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-[#111827] transition hover:border-[#D91F26]/50 hover:text-[#D91F26]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/shipments"
            className="btn-tcs-pill inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold"
          >
            Manage Shipments
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {notice && (
        <div
          className={`rounded-[24px] border px-5 py-3.5 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-red flex flex-col justify-between p-6"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-red-100">
              Total Shipments
            </span>
            <Package className="h-5 w-5 text-white" />
          </div>
          <p className="mt-5 text-4xl font-extrabold tracking-tight text-white">
            {loading ? '—' : summary.total}
          </p>
        </motion.div>

        {[
          { label: 'Pending', value: summary.Pending, icon: Clock, accent: 'text-amber-500' },
          { label: 'Dispatched', value: summary.Dispatched, icon: Send, accent: 'text-[#D91F26]' },
          { label: 'In Transit', value: summary['In Transit'], icon: Truck, accent: 'text-sky-600' },
          { label: 'Delivered', value: summary.Delivered, icon: PackageCheck, accent: 'text-emerald-600' },
        ].map(({ label, value, icon: Icon, accent }, idx) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * (idx + 1) }}
            className="surface-card flex flex-col justify-between p-6 transition hover:border-[#D91F26]/35"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
                {label}
              </span>
              <Icon className={`h-5 w-5 ${accent}`} />
            </div>
            <p className="mt-5 text-4xl font-bold tracking-tight text-[#111827]">
              {loading ? '—' : value}
            </p>
          </motion.div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="surface-card p-7 lg:col-span-2">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold uppercase tracking-wide text-[#111827]">
                Recent Shipments
              </h2>
              <p className="text-sm font-light text-gray-500">
                Simulate dispatch stages directly or inspect full shipment details.
              </p>
            </div>
            <Link
              to="/shipments"
              className="text-sm font-semibold text-[#D91F26] hover:text-[#B3151B]"
            >
              View all →
            </Link>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-gray-500">Loading shipments…</p>
          ) : recentShipments.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-gray-300 bg-gray-50/60 p-10 text-center">
              <p className="text-base font-semibold text-[#111827]">No shipments booked yet</p>
              <p className="mt-1 text-sm font-light text-gray-500">
                Place an order on NEON E-Commerce and it will appear here automatically with status Pending.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
                    <th className="pb-3 pr-4 font-semibold">Tracking ID</th>
                    <th className="pb-3 pr-4 font-semibold">Customer</th>
                    <th className="pb-3 pr-4 font-semibold">Amount</th>
                    <th className="pb-3 pr-4 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {recentShipments.map((shipment) => {
                    const nextStatus = getNextStatus(shipment.status);
                    return (
                      <tr key={shipment.trackingId} className="transition hover:bg-red-50/40">
                        <td className="py-4 pr-4">
                          <Link
                            to={`/shipments/${encodeURIComponent(shipment.trackingId)}`}
                            className="font-semibold text-[#111827] hover:text-[#D91F26]"
                          >
                            {shipment.trackingId}
                          </Link>
                          <div className="text-xs text-gray-500">{shipment.orderId}</div>
                        </td>
                        <td className="py-4 pr-4">
                          <div className="font-medium text-[#111827]">{shipment.customer.name}</div>
                          <div className="max-w-[200px] truncate text-xs text-gray-500">
                            {shipment.customer.address}
                          </div>
                        </td>
                        <td className="py-4 pr-4 font-semibold text-[#111827]">
                          {formatCurrency(shipment.totalAmount, shipment.currency)}
                        </td>
                        <td className="py-4 pr-4">
                          <div className="flex flex-col items-start gap-1.5">
                            <StatusBadge status={shipment.status} />
                            <WebhookBadge status={shipment.webhookStatus} />
                          </div>
                        </td>
                        <td className="py-4 text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            {nextStatus && (
                              <button
                                type="button"
                                disabled={updatingId === shipment.trackingId}
                                onClick={() =>
                                  void handleQuickAdvance(shipment.trackingId, shipment.status)
                                }
                                className="btn-tcs-pill px-3.5 py-1.5 text-xs font-semibold"
                              >
                                {updatingId === shipment.trackingId
                                  ? 'Syncing…'
                                  : `Mark ${nextStatus}`}
                              </button>
                            )}
                            <Link
                              to={`/shipments/${encodeURIComponent(shipment.trackingId)}`}
                              className="rounded-full border border-gray-300 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-700 hover:border-[#D91F26]/40 hover:text-[#D91F26]"
                            >
                              Details
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="surface-card p-7">
            <h2 className="text-xl font-bold uppercase tracking-wide text-[#111827]">
              Status Overview
            </h2>
            <p className="mt-1 text-sm font-light text-gray-500">
              Distribution across simulated courier stages.
            </p>
            <div className="mt-6 space-y-4">
              {DELIVERY_STATUSES.map((status) => {
                const count = summary[status];
                const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
                const barColor =
                  status === 'Pending'
                    ? 'bg-amber-500'
                    : status === 'Dispatched'
                      ? 'bg-[#D91F26]'
                      : status === 'In Transit'
                        ? 'bg-sky-500'
                        : 'bg-emerald-500';

                return (
                  <div key={status}>
                    <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
                      <span className="text-[#111827]">{status}</span>
                      <span className="text-gray-500">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="surface-card p-7">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold uppercase tracking-wide text-[#111827]">
                Recent Activity
              </h2>
              <Activity className="h-4 w-4 text-[#D91F26]" />
            </div>
            {recentActivity.length === 0 ? (
              <p className="mt-5 text-sm font-light text-gray-500">
                No shipment events or webhook callbacks logged yet.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {recentActivity.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="border-l-2 border-[#D91F26]/30 pl-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/shipments/${encodeURIComponent(item.trackingId)}`}
                        className="font-semibold text-[#111827] hover:text-[#D91F26]"
                      >
                        {item.trackingId}
                      </Link>
                      <span className="text-[11px] text-gray-500">
                        {formatDateTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 font-light text-gray-600">{item.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
