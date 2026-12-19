import type { ReactNode } from 'react';
import { AlertCircle, Info, Loader2, ShieldAlert, Star } from 'lucide-react';
import { BATCH_STATUS_LABELS, ORDER_STATUS_LABELS } from '@shared/stateMachines';
import type { BatchStatus, DataProvenance, OrderStatus } from '@shared/types';

/**
 * Authentic Indian food-delivery veg / non-veg square dot indicator.
 */
export function VegIndicator({ isVeg = true }: { isVeg?: boolean }) {
  const color = isVeg ? '#1BA672' : '#E43B4F';
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
      style={{ borderColor: color }}
    >
      {isVeg ? (
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      ) : (
        <span
          className="h-0 w-0 border-x-[3px] border-b-[5.5px] border-x-transparent"
          style={{ borderBottomColor: color }}
        />
      )}
    </span>
  );
}

/**
 * Green circular star rating badge matching Swiggy's signature style.
 */
export function RatingBadge({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-[14px] font-bold text-[#02060C] tabular-nums">
      <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#1BA672] text-white">
        <Star className="h-2.5 w-2.5 fill-white stroke-white" />
      </span>
      {rating.toFixed(1)}
    </span>
  );
}

export function ProvenanceBadge({
  kind,
  label,
}: {
  kind: DataProvenance | 'unavailable';
  label?: string;
}) {
  const styles: Record<string, string> = {
    live: 'bg-[#E8F7F0] text-[#117A52] border-[#BCE6D4]',
    confirmed: 'bg-[#E8F7F0] text-[#117A52] border-[#BCE6D4]',
    demo: 'bg-[#FFF3EC] text-[#CC4200] border-[#FFD3BD]',
    simulated: 'bg-[#F2F2F3] text-[#3D4152] border-[#D4D5D9]',
    forecast: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    illustrative: 'bg-[#F2F2F3] text-[#3D4152] border-[#D4D5D9]',
    unavailable: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  };
  const defaults: Record<string, string> = {
    live: 'Live',
    confirmed: 'Confirmed',
    demo: 'Demo data',
    simulated: 'Simulated',
    forecast: 'Forecast',
    illustrative: 'Illustrative',
    unavailable: 'Unavailable',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${styles[kind] ?? styles.demo}`}
    >
      {label ?? defaults[kind] ?? kind}
    </span>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const colorMap: Record<OrderStatus, string> = {
    draft: 'bg-[#F2F2F3] text-[#3D4152]',
    booked: 'bg-[#EFF6FF] text-[#1D4ED8]',
    awaiting_restaurant: 'bg-[#FFF3EC] text-[#CC4200]',
    accepted: 'bg-[#EEF2FF] text-[#4338CA]',
    preparing: 'bg-[#FF5200] text-white',
    ready_for_pickup: 'bg-[#1BA672] text-white',
    picked_up: 'bg-[#0284C7] text-white',
    delivered: 'bg-[#E8F7F0] text-[#117A52]',
    rejected: 'bg-[#FEF2F2] text-[#B91C1C]',
    cancelled: 'bg-[#F2F2F3] text-[#686B78]',
    provider_failed: 'bg-[#FEE2E2] text-[#991B1B]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${colorMap[status]}`}
    >
      {ORDER_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const colorMap: Record<BatchStatus, string> = {
    created: 'bg-[#F2F2F3] text-[#3D4152]',
    pickup_pending: 'bg-[#FFF3EC] text-[#CC4200]',
    picked_up: 'bg-[#0284C7] text-white',
    in_transit: 'bg-[#4338CA] text-white',
    delivered: 'bg-[#1BA672] text-white',
    cancelled: 'bg-[#FEF2F2] text-[#B91C1C]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${colorMap[status]}`}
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
      <div className="flex items-start gap-2.5 rounded-xl border border-[#FFD3BD] bg-[#FFF3EC] px-4 py-3 text-[13px] text-[#7A2700]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5200]" />
        <div>
          <span className="font-bold">
            CampusBite prototype operations view — simulated dispatch; not connected to Swiggy internal systems.
          </span>{' '}
          <span className="text-[#7A2700]/80">
            {children ?? 'Rider assignments, trip costs, and batch tracking are simulated.'}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="border-b border-[#E9E9EB] bg-[#02060C] px-4 py-1.5 text-[11px] font-medium text-white/85">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 truncate">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#FF5200]" />
          <span>
            <strong className="font-semibold text-white">CampusBite Prototype</strong> · Demo restaurant data, simulated payments &amp; dispatch · Not affiliated with or endorsed by Swiggy.
          </span>
        </p>
        <span className="hidden shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF8A50] sm:inline">
          Demo Mode
        </span>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-20 text-sm font-medium text-[#686B78]">
      <Loader2 className="h-6 w-6 animate-spin text-[#FF5200]" />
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
      className="flex flex-col gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#7F1D1D] sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
        <div>
          <p className="font-bold">{title}</p>
          <p className="mt-0.5 text-[13px] text-[#991B1B]">{message}</p>
          {nextStep && <p className="mt-1 text-xs text-[#B91C1C]">Next step: {nextStep}</p>}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-[#FCA5A5] bg-white px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FEE2E2]"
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E9E9EB] bg-white px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF3EC] text-[#FF5200]">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#02060C]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#686B78]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
