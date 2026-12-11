import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatCurrency, formatDateTime, tcsApi } from '../api';
import DeliveryTimeline from '../components/DeliveryTimeline';
import { StatusBadge } from '../components/StatusBadge';
import type { Shipment } from '../types';

export default function TrackingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('id') || '';
  const [query, setQuery] = useState(initialQuery);
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = useCallback(async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setShipment(null);
    try {
      const response = await tcsApi.trackShipment(clean);
      setShipment(response.shipment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Shipment not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void tcsApi
      .getShipments()
      .then((res) => {
        setRecentIds(res.shipments.slice(0, 5).map((s) => s.trackingId));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      void lookup(initialQuery);
    }
  }, [initialQuery, lookup]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchParams({ id: trimmed });
    void lookup(trimmed);
  }

  return (
    <div className="space-y-10">
      <section className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D91F26]">
          Live Parcel Radar
        </p>
        <h1 className="heading-gradient mt-2 text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
          Track Shipment
        </h1>
        <p className="mt-3 text-base font-light text-gray-600">
          Enter a TCS Tracking ID (e.g. TCS-2026-…) or NEON Order ID to inspect real-time delivery stages.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Tracking ID or Order ID…"
              className="w-full rounded-full border border-gray-300 bg-white py-4 pl-14 pr-5 text-base text-[#111827] placeholder-gray-400 shadow-sm focus:border-[#D91F26] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="btn-tcs-pill px-8 py-4 text-sm font-semibold uppercase tracking-wider"
          >
            {loading ? 'Searching…' : 'Track Parcel'}
          </button>
        </form>

        {recentIds.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="text-gray-500">Recent:</span>
            {recentIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setQuery(id);
                  setSearchParams({ id });
                  void lookup(id);
                }}
                className="rounded-full border border-gray-200 bg-white px-3 py-1 font-medium text-gray-700 hover:border-[#D91F26] hover:text-[#D91F26]"
              >
                {id}
              </button>
            ))}
          </div>
        )}
      </section>

      {error && (
        <div className="mx-auto max-w-3xl rounded-[24px] border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
          {error}
        </div>
      )}

      {shipment && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto max-w-4xl space-y-6"
        >
          <div className="surface-card border-t-4 border-t-[#D91F26] p-7 sm:p-9">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D91F26]">
                  Tracking Number
                </span>
                <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#111827]">
                  {shipment.trackingId}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Order {shipment.orderId} · Updated {formatDateTime(shipment.updatedAt)}
                </p>
              </div>
              <StatusBadge status={shipment.status} />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-gray-200 pt-6 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-gray-500">Customer</p>
                <p className="font-semibold text-[#111827]">{shipment.customer.name}</p>
                <p className="text-xs text-gray-500">{shipment.customer.phone}</p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-xs text-gray-500">
                  <MapPin className="h-3.5 w-3.5" />
                  Destination
                </p>
                <p className="font-medium text-[#111827]">{shipment.customer.address}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-gray-500">Shipment Total</p>
                <p className="text-lg font-bold text-[#111827]">
                  {formatCurrency(shipment.totalAmount, shipment.currency)}
                </p>
                <Link
                  to={`/shipments/${encodeURIComponent(shipment.trackingId)}`}
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#D91F26] hover:underline"
                >
                  Open Dispatch Controls <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          <div className="surface-card p-7 sm:p-9">
            <h3 className="mb-5 text-xl font-bold uppercase tracking-wide text-[#111827]">
              Delivery Progress
            </h3>
            <DeliveryTimeline
              currentStatus={shipment.status}
              timeline={shipment.timeline}
            />
          </div>
        </motion.section>
      )}
    </div>
  );
}
