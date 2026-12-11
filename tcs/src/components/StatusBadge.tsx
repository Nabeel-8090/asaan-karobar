import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  PackageCheck,
  RotateCcw,
  Send,
  Truck,
} from 'lucide-react';
import type { DeliveryStatus, Shipment } from '../types';

const STATUS_STYLES: Record<
  DeliveryStatus,
  { badge: string; dot: string; icon: typeof Clock }
> = {
  Pending: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'bg-amber-500',
    icon: Clock,
  },
  Dispatched: {
    badge: 'border-red-200 bg-red-50 text-[#B3151B]',
    dot: 'bg-[#D91F26]',
    icon: Send,
  },
  'In Transit': {
    badge: 'border-sky-200 bg-sky-50 text-sky-800',
    dot: 'bg-sky-500',
    icon: Truck,
  },
  Delivered: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dot: 'bg-emerald-500',
    icon: PackageCheck,
  },
  Cancelled: {
    badge: 'border-rose-200 bg-rose-50 text-rose-800',
    dot: 'bg-rose-500',
    icon: Ban,
  },
  'Return Requested': {
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    dot: 'bg-orange-500',
    icon: RotateCcw,
  },
  Returned: {
    badge: 'border-slate-300 bg-slate-100 text-slate-700',
    dot: 'bg-slate-500',
    icon: RotateCcw,
  },
};

export function StatusBadge({
  status,
}: {
  status: DeliveryStatus;
  lightSurface?: boolean;
}) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.Pending;
  const Icon = style.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${style.badge}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {status}
    </span>
  );
}

export function WebhookBadge({ status }: { status: Shipment['webhookStatus'] }) {
  if (status === 'synced') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Store Synced
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        Webhook Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
      <Clock className="h-3.5 w-3.5" />
      Awaiting Update
    </span>
  );
}
