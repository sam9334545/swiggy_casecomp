import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Clock, PackageCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/api';
import { formatInr } from '@shared/money';
import { formatDateTimeInTz } from '@shared/dates';
import type { Order } from '@shared/types';
import {
  EmptyState,
  ErrorCallout,
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
} from '@/components/ui/Badges';

const TRACK_STEPS = ['booked', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'delivered'];

export default function StudentOrdersPage() {
  const { notifications, studentProfile } = useAuth();
  const queryClient = useQueryClient();
  const tz = studentProfile?.campusTimezone ?? 'Asia/Kolkata';
  const [tab, setTab] = useState<'upcoming' | 'past' | 'reminders'>('upcoming');
  const [err, setErr] = useState<string | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => apiRequest<{ bookings: Order[] }>('/api/me/bookings'),
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/api/bookings/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by student from Orders view' }),
      }),
    onSuccess: () => {
      setErr(null);
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  if (bookingsQuery.isLoading) return <LoadingState label="Loading your orders..." />;

  const allOrders = bookingsQuery.data?.bookings ?? [];
  const upcoming = allOrders.filter((o) => !['delivered', 'rejected', 'cancelled'].includes(o.status));
  const past = allOrders.filter((o) => ['delivered', 'rejected', 'cancelled'].includes(o.status));
  const shown = tab === 'upcoming' ? upcoming : past;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060C] sm:text-3xl">
            Orders &amp; Tracking
          </h1>
          <p className="text-sm text-[#686B78]">
            Live state synchronized with Restaurant Partner &amp; Operations dashboards.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-white p-1 border border-[#E9E9EB] text-xs font-semibold">
          {(['upcoming', 'past', 'reminders'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-3.5 py-1.5 capitalize transition ${
                tab === t ? 'bg-[#FF5200] text-white' : 'text-[#686B78] hover:bg-[#F2F2F3]'
              }`}
            >
              {t === 'upcoming'
                ? `Upcoming (${upcoming.length})`
                : t === 'past'
                ? `History (${past.length})`
                : `Reminders (${notifications.length})`}
            </button>
          ))}
        </div>
      </div>

      {err && <ErrorCallout message={err} />}

      {tab === 'reminders' ? (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-5 w-5" />}
              title="No reminders yet"
              description="Simulated reminders before scheduled meals and order status changes will appear here."
            />
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#02060C]">{n.title}</span>
                  <ProvenanceBadge kind="simulated" label="Simulated notification" />
                </div>
                <p className="mt-1 text-xs text-[#686B78]">{n.message}</p>
                <div className="mt-2 text-[11px] text-zinc-400">
                  {formatDateTimeInTz(n.createdAt, tz)} IST
                </div>
              </div>
            ))
          )}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<PackageCheck className="h-5 w-5" />}
          title={tab === 'upcoming' ? 'No upcoming orders' : 'No past orders'}
          description="Book a CampusSlot delivery window to see shared live tracking across all dashboards."
          action={
            <Link
              to="/student/campusslot"
              className="rounded-xl bg-[#FF5200] px-4 py-2 text-sm font-semibold text-white"
            >
              Book a CampusSlot
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {shown.map((o) => {
            const stepIdx = TRACK_STEPS.indexOf(
              o.status === 'awaiting_restaurant' ? 'booked' : o.status
            );
            const canCancel = ['booked', 'awaiting_restaurant', 'accepted', 'provider_failed'].includes(o.status);
            return (
              <div key={o.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#02060C] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                        {o.bookingRef}
                      </span>
                      <span className="text-base font-bold text-[#02060C]">{o.restaurantName}</span>
                      <ProvenanceBadge kind="simulated" label="Demo order" />
                      {o.batchCode && (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                          Batch {o.batchCode}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[#686B78]">
                      <Clock className="h-3.5 w-3.5 text-[#FF5200]" />
                      {o.slotServiceDate} • {o.slotLabel} • {o.hostelName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <OrderStatusBadge status={o.status} />
                    <span className="text-sm font-extrabold text-[#02060C] tabular-nums">
                      {formatInr(o.totalMinor)}
                    </span>
                  </div>
                </div>

                {/* Progress Stepper */}
                {stepIdx >= 0 && (
                  <div className="mt-4 grid grid-cols-6 gap-1.5">
                    {TRACK_STEPS.map((st, i) => (
                      <div key={st} className="text-center">
                        <div
                          className={`h-1.5 rounded-full ${
                            i <= stepIdx ? 'bg-[#FF5200]' : 'bg-[#E9E9EB]'
                          }`}
                        />
                        <div className="mt-1 text-[10px] font-medium text-[#686B78] capitalize">
                          {st.replaceAll('_', ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {o.rejectionReason && (
                  <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <strong>Rejection reason:</strong> {o.rejectionReason}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-[#E9E9EB] pt-3">
                  <div className="text-xs text-[#686B78]">
                    {o.items.map((it) => `${it.quantity}× ${it.itemNameSnapshot}`).join(', ')}
                    {o.specialInstructions && (
                      <span className="ml-2 italic text-[#686B78]">
                        (“{o.specialInstructions}”)
                      </span>
                    )}
                  </div>
                  {canCancel && (
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(o.id)}
                      className="rounded-lg border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Cancel Booking
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
