import { motion } from 'framer-motion';
import { Ban, Check, Clock, PackageCheck, RotateCcw, Send, Truck } from 'lucide-react';
import { formatDateTime } from '../api';
import { DELIVERY_STATUSES, type DeliveryStatus, type TimelineEvent } from '../types';

const STAGE_META: Record<
  'Pending' | 'Dispatched' | 'In Transit' | 'Delivered',
  { step: number; subtitle: string; icon: typeof Clock }
> = {
  Pending: {
    step: 1,
    subtitle: 'Order booked & awaiting courier pickup',
    icon: Clock,
  },
  Dispatched: {
    step: 2,
    subtitle: 'Left origin dispatch facility',
    icon: Send,
  },
  'In Transit': {
    step: 3,
    subtitle: 'En route to destination delivery hub',
    icon: Truck,
  },
  Delivered: {
    step: 4,
    subtitle: 'Handed over to recipient',
    icon: PackageCheck,
  },
};

export default function DeliveryTimeline({
  currentStatus,
  timeline,
}: {
  currentStatus: DeliveryStatus;
  timeline: TimelineEvent[];
}) {
  const isException =
    currentStatus === 'Cancelled'
    || currentStatus === 'Return Requested'
    || currentStatus === 'Returned';

  const latestExceptionEvent = isException
    ? [...timeline].reverse().find((item) => item.status === currentStatus)
    : null;

  const standardIndex = isException
    ? currentStatus === 'Cancelled'
      ? 0
      : 3
    : DELIVERY_STATUSES.indexOf(currentStatus);

  return (
    <div className="space-y-4">
      {isException && (
        <div
          className={`flex flex-col gap-3 rounded-[24px] border p-5 sm:flex-row sm:items-center sm:justify-between ${
            currentStatus === 'Cancelled'
              ? 'border-rose-300 bg-rose-50'
              : currentStatus === 'Return Requested'
                ? 'border-orange-300 bg-orange-50'
                : 'border-slate-300 bg-slate-100'
          }`}
        >
          <div className="flex items-start gap-4">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                currentStatus === 'Cancelled'
                  ? 'bg-rose-600 text-white'
                  : currentStatus === 'Return Requested'
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-700 text-white'
              }`}
            >
              {currentStatus === 'Cancelled' ? (
                <Ban className="h-5 w-5" />
              ) : (
                <RotateCcw className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#111827]">{currentStatus}</h3>
              <p className="text-sm text-gray-700">
                {latestExceptionEvent?.note || `Shipment marked as ${currentStatus}.`}
              </p>
            </div>
          </div>
          {latestExceptionEvent && (
            <p className="text-sm font-medium text-gray-700">
              {formatDateTime(latestExceptionEvent.timestamp)}
            </p>
          )}
        </div>
      )}

      {DELIVERY_STATUSES.map((stage, idx) => {
        const meta = STAGE_META[stage as keyof typeof STAGE_META];
        const Icon = meta.icon;
        const event = [...timeline].reverse().find((item) => item.status === stage);
        const isCompleted = Boolean(event) || (!isException && idx <= standardIndex);
        const isCurrent = !isException && idx === standardIndex;

        return (
          <motion.div
            key={stage}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: idx * 0.06 }}
            className={`relative flex flex-col gap-3 rounded-[24px] border p-5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
              isCurrent
                ? 'border-[#D91F26] bg-red-50/60 shadow-[0_8px_24px_rgba(217,31,38,0.10)]'
                : isCompleted
                  ? 'border-gray-200 bg-white'
                  : 'border-gray-200/80 bg-gray-50/70 opacity-70'
            }`}
          >
            <div className="flex items-start gap-4">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${
                  isCurrent
                    ? 'border-[#D91F26] bg-[#D91F26] text-white'
                    : isCompleted
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-gray-200 bg-gray-100 text-gray-400'
                }`}
              >
                {isCompleted && !isCurrent ? (
                  <Check className="h-5 w-5" />
                ) : (
                  <Icon className="h-5 w-5" />
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
                    0{meta.step}
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-[#111827]">
                    {stage}
                  </h3>
                  {isCurrent && (
                    <span className="rounded-full bg-[#D91F26] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                      Current
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm font-light text-gray-600">
                  {event?.note || meta.subtitle}
                </p>
              </div>
            </div>

            <div className="pl-[60px] text-left sm:pl-0 sm:text-right">
              <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
                {isCompleted ? 'Completed' : 'Awaiting'}
              </p>
              <p className="mt-0.5 text-sm font-medium text-[#111827]">
                {event ? formatDateTime(event.timestamp) : 'Pending stage'}
              </p>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
