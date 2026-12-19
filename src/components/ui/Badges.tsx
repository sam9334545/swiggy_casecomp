import type { ReactNode } from 'react';
import { AlertCircle, Info, Loader2, ShieldAlert } from 'lucide-react';
import { BATCH_STATUS_LABELS, ORDER_STATUS_LABELS } from '@shared/stateMachines';
import type { BatchStatus, DataProvenance, OrderStatus } from '@shared/types';

export function ProvenanceBadge({
  kind,
  label,
}: {
  kind: DataProvenance | 'unavailable';
  label?: string;
}) {
  const styles: Record<string, string> = {
    live: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    demo: 'bg-amber-50 text-amber-800 border-amber-200',
    simulated: 'bg-violet-50 text-violet-800 border-violet-200',
    forecast: 'bg-sky-50 text-sky-800 border-sky-200',
    illustrative: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    unavailable: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  const defaults: Record<string, string> = {
    live: 'Live data',
    confirmed: 'Confirmed',
    demo: 'Demo data',
    simulated: 'Simulated',
    forecast: 'Forecast',
    illustrative: 'Illustrative',
    unavailable: 'Unavailable',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${styles[kind] ?? styles.demo}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {label ?? defaults[kind] ?? kind}
    </span>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const colorMap: Record<OrderStatus, string> = {
    draft: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    booked: 'bg-blue-50 text-blue-700 border-blue-200',
    awaiting_restaurant: 'bg-amber-50 text-amber-800 border-amber-200',
    accepted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    preparing: 'bg-orange-50 text-orange-800 border-orange-200',
    ready_for_pickup: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    picked_up: 'bg-sky-50 text-sky-800 border-sky-200',
    delivered: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    rejected: 'bg-rose-50 text-rose-700 border-rose-200',
    cancelled: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    provider_failed: 'bg-rose-100 text-rose-800 border-rose-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${colorMap[status]}`}
    >
      {ORDER_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const colorMap: Record<BatchStatus, string> = {
    created: 'bg-zinc-100 text-zinc-800 border-zinc-200',
    pickup_pending: 'bg-amber-50 text-amber-800 border-amber-200',
    picked_up: 'bg-sky-50 text-sky-800 border-sky-200',
    in_transit: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    delivered: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${colorMap[status]}`}
    >
      {BATCH_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function PrototypeNotice({
  variant = 'subtle',
  children,
}: {
  variant?: 'subtle' | 'ops';
  children?: ReactNode;
}) {
  if (variant === 'ops') {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-semibold">
            CampusBite prototype operations view — simulated dispatch; not connected to Swiggy internal systems.
          </span>{' '}
          <span className="text-amber-900/80">
            {children ?? 'Rider assignments, trip costs, and batch tracking are simulated for demonstration.'}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 border-b border-[#EAE4DC] bg-[#F5F0E8] px-4 py-1.5 text-xs text-zinc-700">
      <Info className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      <p className="truncate sm:whitespace-normal">
        {children ?? (
          <>
            <strong className="font-semibold text-zinc-900">Independent Prototype:</strong> Using{' '}
            <span className="font-medium">Demo restaurant data</span>, simulated payments &amp; simulated dispatch. Not officially affiliated with or endorsed by Swiggy.
          </>
        )}
      </p>
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-zinc-500">
      <Loader2 className="h-6 w-6 animate-spin text-[#EA580C]" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorCallout({
  title = 'Unable to complete action',
  message,
  nextStep,
  onRetry,
}: {
  title?: string;
  message: string;
  nextStep?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <div>
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-rose-800">{message}</p>
          {nextStep && <p className="mt-1 text-xs text-rose-700">Next step: {nextStep}</p>}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DDD5CA] bg-white/70 px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF4ED] text-[#EA580C]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-zinc-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-zinc-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
