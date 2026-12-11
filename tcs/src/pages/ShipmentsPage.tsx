import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, RefreshCw, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDateTime, getNextStatus, tcsApi } from '../api';
import { StatusBadge, WebhookBadge } from '../components/StatusBadge';
import { ALL_SHIPMENT_STATUSES, type DeliveryStatus, type Shipment } from '../types';

const FILTERS: Array<'All' | DeliveryStatus> = ['All', ...ALL_SHIPMENT_STATUSES];

export default function ShipmentsPage() {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | DeliveryStatus>('All');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const response = await tcsApi.getShipments({ q: search, status: statusFilter });
      setShipments(response.shipments);
    } catch (error) {
      setBanner({
        type: 'err',
        text: error instanceof Error ? error.message : 'Unable to load shipments.',
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadShipments();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadShipments]);

  async function advanceShipment(shipment: Shipment) {
    const next = getNextStatus(shipment.status);
    if (!next) return;
    setUpdatingId(shipment.trackingId);
    setBanner(null);
    try {
      const res = await tcsApi.updateStatus(shipment.trackingId, next);
      await loadShipments();
      setBanner({
        type: res.webhook?.delivered === false ? 'err' : 'ok',
        text:
          res.webhook?.delivered === false
            ? `${shipment.trackingId} updated to ${next}, webhook failed: ${res.webhook.error}`
            : `${shipment.trackingId} updated to ${next} and synced to NEON E-Commerce.`,
      });
    } catch (error) {
      setBanner({
        type: 'err',
        text: error instanceof Error ? error.message : 'Status update failed.',
      });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D91F26]">
            Courier Manifest
          </p>
          <h1 className="heading-gradient mt-2 text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
            All Shipments
          </h1>
          <p className="mt-3 text-base font-light text-gray-600">
            Search by Tracking ID, Order ID, customer name, or destination and advance simulated delivery stages.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadShipments()}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-[#111827] hover:border-[#D91F26]/50 hover:text-[#D91F26]"
        >
          <RefreshCw className="h-4 w-4" />
          Reload
        </button>
      </div>

      <div className="surface-card flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Tracking ID, Order ID, customer, or address…"
            className="w-full rounded-full border border-gray-200 bg-gray-50 py-2.5 pl-11 pr-4 text-sm text-[#111827] placeholder-gray-400 focus:border-[#D91F26] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setStatusFilter(filter)}
              className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                statusFilter === filter
                  ? 'bg-[#D91F26] text-white shadow-sm'
                  : 'border border-gray-200 bg-white text-gray-700 hover:border-[#D91F26]/40 hover:text-[#D91F26]'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-[24px] border px-5 py-3.5 text-sm ${
            banner.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-card overflow-hidden p-6"
      >
        {loading ? (
          <p className="py-12 text-center text-sm text-gray-500">Loading shipment records…</p>
        ) : shipments.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-lg font-semibold text-[#111827]">No matching shipments found</p>
            <p className="mt-1 text-sm font-light text-gray-500">
              Adjust your search filter or place a new order on the e-commerce storefront.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
                  <th className="pb-3.5 pr-4 font-semibold">Tracking ID</th>
                  <th className="pb-3.5 pr-4 font-semibold">Order ID</th>
                  <th className="pb-3.5 pr-4 font-semibold">Customer Name</th>
                  <th className="pb-3.5 pr-4 font-semibold">Destination</th>
                  <th className="pb-3.5 pr-4 font-semibold">Shipment Date</th>
                  <th className="pb-3.5 pr-4 font-semibold">Delivery Status</th>
                  <th className="pb-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shipments.map((shipment) => {
                  const next = getNextStatus(shipment.status);
                  return (
                    <tr key={shipment.trackingId} className="transition hover:bg-red-50/40">
                      <td className="py-4 pr-4 font-semibold text-[#111827]">
                        <Link
                          to={`/shipments/${encodeURIComponent(shipment.trackingId)}`}
                          className="hover:text-[#D91F26]"
                        >
                          {shipment.trackingId}
                        </Link>
                      </td>
                      <td className="py-4 pr-4 font-mono text-xs text-gray-600">
                        {shipment.orderId}
                      </td>
                      <td className="py-4 pr-4">
                        <div className="font-medium text-[#111827]">{shipment.customer.name}</div>
                        <div className="text-xs text-gray-500">{shipment.customer.phone}</div>
                      </td>
                      <td className="max-w-[230px] truncate py-4 pr-4 text-xs text-gray-600">
                        {shipment.customer.address}
                      </td>
                      <td className="py-4 pr-4 text-xs text-gray-500">
                        {formatDateTime(shipment.createdAt)}
                      </td>
                      <td className="py-4 pr-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <StatusBadge status={shipment.status} />
                          <WebhookBadge status={shipment.webhookStatus} />
                        </div>
                      </td>
                      <td className="py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {next && (
                            <button
                              type="button"
                              disabled={updatingId === shipment.trackingId}
                              onClick={() => void advanceShipment(shipment)}
                              className="btn-tcs-pill px-3.5 py-1.5 text-xs font-semibold"
                            >
                              {updatingId === shipment.trackingId ? 'Updating…' : `To ${next}`}
                            </button>
                          )}
                          <Link
                            to={`/shipments/${encodeURIComponent(shipment.trackingId)}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-700 hover:border-[#D91F26]/40 hover:text-[#D91F26]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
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
      </motion.div>
    </div>
  );
}
