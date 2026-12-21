import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, ChefHat, ClipboardList, Search, Ticket, XCircle } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { notifyGuideDone } from '@/lib/guide';
import { formatInr } from '@shared/money';
import type { Hostel, Order } from '@shared/types';
import {
  EmptyState,
  ErrorCallout,
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
} from '@/components/ui/Badges';

interface RestaurantOverviewData {
  restaurant: { id: string; name: string; cuisine: string; pickupLocation: string };
  metrics: {
    ordersToday: number;
    totalActiveOrders: number;
    pendingActions: number;
    preparingCount: number;
    readyCount: number;
    activeMealPasses: number;
    upcomingPassMeals: number;
    skippedPassMeals: number;
  };
  demandBySlotAndHostel: Array<{
    serviceDate: string;
    slotLabel: string;
    hostelName: string;
    confirmedOrders: number;
    passCommitments: number;
    forecastAdditional: number;
  }>;
  menuItemQuantities: Array<{ name: string; confirmedQty: number; passQty: number }>;
  forecastMethodology: string;
}

interface MealPassDemandData {
  subscribers: Array<{
    id: string;
    passCode: string;
    studentName: string;
    hostelName: string;
    planDays: number;
    mealSelection: string;
    startDate: string;
    endDate: string;
    status: string;
    remainingEntitlements: number;
    totalEntitlements: number;
  }>;
  scheduledMeals: Array<{
    id: string;
    passCode: string;
    studentName: string;
    hostelName: string;
    serviceDate: string;
    mealPeriod: string;
    slotLabel: string;
    mealName: string;
    status: string;
    skipReason: string | null;
    rescheduledFromDate: string | null;
  }>;
}

export function RestaurantOverviewSection() {
  const overviewQuery = useQuery({
    queryKey: ['restaurant-dashboard'],
    queryFn: () => apiRequest<RestaurantOverviewData>('/api/restaurant/dashboard'),
  });

  if (overviewQuery.isLoading) return <LoadingState label="Loading restaurant overview..." />;
  if (overviewQuery.error) {
    return <ErrorCallout message={(overviewQuery.error as ApiClientError).message} />;
  }
  const data = overviewQuery.data!;
  const m = data.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060C] sm:text-3xl">
            {data.restaurant.name}
          </h1>
          <p className="text-sm text-[#686B78]">
            {data.restaurant.cuisine} • Pickup: {data.restaurant.pickupLocation}
          </p>
        </div>
        <ProvenanceBadge kind="demo" label="Shared DB • Demo partner data" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Orders Today" value={m.ordersToday} sub="Confirmed CampusSlot" accent="text-[#02060C]" />
        <KpiCard label="Awaiting Action" value={m.pendingActions} sub="Need accept / reject" accent="text-[#FF5200]" />
        <KpiCard label="Preparing / Ready" value={`${m.preparingCount} / ${m.readyCount}`} sub="Kitchen queue" accent="text-emerald-700" />
        <KpiCard label="Upcoming Pass Meals" value={m.upcomingPassMeals} sub={`${m.activeMealPasses} active passes • ${m.skippedPassMeals} skipped`} accent="text-sky-700" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#02060C]">Confirmed vs Forecast Demand by Slot</h2>
              <p className="text-xs text-[#686B78]">Confirmed bookings kept strictly separate from heuristic forecast</p>
            </div>
            <div className="flex gap-1.5">
              <ProvenanceBadge kind="confirmed" />
              <ProvenanceBadge kind="forecast" />
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.demandBySlotAndHostel.slice(0, 6).map((d) => ({
                  name: `${d.serviceDate.slice(5)} ${d.slotLabel.split('–')[0]} ${d.hostelName.split(' ')[1]}`,
                  Confirmed: d.confirmedOrders,
                  'Meal Pass': d.passCommitments,
                  'Forecast (+)': d.forecastAdditional,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E9EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Confirmed" stackId="a" fill="#FF5200" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Meal Pass" stackId="a" fill="#059669" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Forecast (+)" stackId="a" fill="#93C5FD" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[#686B78]">{data.forecastMethodology}</p>
        </div>

        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5 lg:col-span-5">
          <h2 className="mb-3 text-base font-bold text-[#02060C]">Prep Quantities by Menu Item</h2>
          <div className="space-y-2.5">
            {data.menuItemQuantities.slice(0, 6).map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between rounded-xl border border-[#E9E9EB] bg-[#F2F2F3] px-3 py-2.5 text-xs"
              >
                <span className="font-semibold text-[#02060C]">{item.name}</span>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="rounded bg-orange-100 px-1.5 py-0.5 font-semibold text-orange-800">
                    {item.confirmedQty} slot
                  </span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800">
                    {item.passQty} pass
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RestaurantOrdersSection() {
  const queryClient = useQueryClient();
  const [hostelFilter, setHostelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('Menu item temporarily unavailable');
  const [err, setErr] = useState<string | null>(null);

  const hostelsQuery = useQuery({
    queryKey: ['hostels', 'campus-nitjsr'],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>('/api/campuses/campus-nitjsr/delivery-points'),
  });

  const ordersQuery = useQuery({
    queryKey: ['restaurant-orders', hostelFilter, statusFilter, itemSearch],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (hostelFilter) qs.set('hostelId', hostelFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (itemSearch) qs.set('q', itemSearch);
      return apiRequest<{ orders: Order[] }>(`/api/restaurant/orders?${qs.toString()}`);
    },
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['restaurant-orders'] });
    void queryClient.invalidateQueries({ queryKey: ['restaurant-dashboard'] });
  };

  const acceptMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/restaurant/orders/${id}/accept`, { method: 'POST' }),
    onSuccess: () => {
      setErr(null);
      notifyGuideDone('rest-order-accepted');
      invalidateAll();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiRequest(`/api/restaurant/orders/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      setErr(null);
      setRejectTarget(null);
      invalidateAll();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'preparing' | 'ready_for_pickup' }) =>
      apiRequest(`/api/restaurant/orders/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setErr(null);
      invalidateAll();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const orders = ordersQuery.data?.orders ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#02060C]">Incoming &amp; Scheduled Orders</h1>
        <p className="text-sm text-[#686B78]">
          Grouped straight from the shared bookings table. State transitions are validated server-side.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2.5 rounded-2xl border border-[#E9E9EB] bg-white p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={itemSearch}
            onChange={(e) => setItemSearch(e.target.value)}
            placeholder="Filter by booking ref or item name..."
            className="w-full rounded-xl border border-[#D4D5D9] py-1.5 pr-3 pl-9 text-xs outline-none focus:border-[#FF5200]"
          />
        </div>
        <select
          aria-label="Filter by hostel"
          value={hostelFilter}
          onChange={(e) => setHostelFilter(e.target.value)}
          className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#FF5200]"
        >
          <option value="">All Hostels</option>
          {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#FF5200]"
        >
          <option value="">All Statuses</option>
          <option value="booked">Booked</option>
          <option value="awaiting_restaurant">Awaiting Restaurant</option>
          <option value="accepted">Accepted</option>
          <option value="preparing">Preparing</option>
          <option value="ready_for_pickup">Ready for Pickup</option>
          <option value="delivered">Delivered</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {err && <ErrorCallout message={err} />}

      {ordersQuery.isLoading ? (
        <LoadingState label="Loading orders queue..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" />}
          title="No matching orders"
          description="Try clearing filters or book a new CampusSlot from the Student App."
        />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const canAccept = ['booked', 'awaiting_restaurant'].includes(o.status);
            const canPrepare = o.status === 'accepted';
            const canReady = o.status === 'preparing';
            return (
              <div
                key={o.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#E9E9EB] bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#02060C] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                      {o.bookingRef}
                    </span>
                    <OrderStatusBadge status={o.status} />
                    <span className="text-xs font-semibold text-zinc-800">{o.hostelName}</span>
                    <span className="text-xs text-[#686B78]">
                      • {o.slotServiceDate} • {o.slotLabel}
                    </span>
                    <ProvenanceBadge kind="demo" label="Demo" />
                  </div>
                  <div className="text-sm font-medium text-[#02060C]">
                    {o.items.map((it) => `${it.quantity}× ${it.itemNameSnapshot}`).join(', ')}
                    <span className="ml-2 text-xs font-bold text-[#686B78] tabular-nums">
                      ({formatInr(o.totalMinor)})
                    </span>
                  </div>
                  <div className="text-xs text-[#686B78]">
                    Student: <strong className="text-zinc-700">{o.studentName}</strong>
                    {o.specialInstructions && (
                      <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-amber-900">
                        Note: {o.specialInstructions}
                      </span>
                    )}
                    {o.rejectionReason && (
                      <span className="ml-2 rounded bg-rose-50 px-2 py-0.5 text-rose-800">
                        Rejected: {o.rejectionReason}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {canAccept && (
                    <>
                      <button
                        type="button"
                        data-guide="rest-accept-first"
                        disabled={acceptMutation.isPending}
                        onClick={() => acceptMutation.mutate(o.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectTarget(o)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {canPrepare && (
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: o.id, status: 'preparing' })}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#FF5200] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E04800]"
                    >
                      <ChefHat className="h-3.5 w-3.5" /> Start Preparing
                    </button>
                  )}
                  {canReady && (
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: o.id, status: 'ready_for_pickup' })}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Ready for Pickup
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#02060C]">Reject Order {rejectTarget.bookingRef}</h3>
            <p className="mt-1 text-xs text-[#686B78]">
              A reason is required and will be shown to the student. Slot capacity will be safely released.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="mt-3 w-full rounded-xl border border-[#D4D5D9] p-3 text-sm outline-none focus:border-rose-500"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-[#D4D5D9] px-4 py-2 text-xs font-semibold text-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectMutation.isPending || rejectReason.trim().length < 3}
                onClick={() => rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason })}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function RestaurantDemandSection() {
  const demandQuery = useQuery({
    queryKey: ['restaurant-demand'],
    queryFn: () => apiRequest<RestaurantOverviewData>('/api/restaurant/demand'),
  });
  if (demandQuery.isLoading) return <LoadingState label="Loading demand breakdown..." />;
  const data = demandQuery.data!;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#02060C]">Demand &amp; Preparation Planning</h1>
        <p className="text-sm text-[#686B78]">{data.forecastMethodology}</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E9E9EB] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E9E9EB] bg-[#F2F2F3] text-[#686B78] uppercase">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Delivery Window</th>
              <th className="px-4 py-3">Hostel</th>
              <th className="px-4 py-3 text-right">Confirmed Orders</th>
              <th className="px-4 py-3 text-right">Meal Pass Meals</th>
              <th className="px-4 py-3 text-right">Forecast (+)</th>
              <th className="px-4 py-3 text-right">Staff/Prep Hint (Illustrative)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EB]">
            {data.demandBySlotAndHostel.map((row, idx) => {
              const committed = row.confirmedOrders + row.passCommitments;
              return (
                <tr key={idx} className="hover:bg-[#F2F2F3]/60">
                  <td className="px-4 py-3 font-medium text-zinc-800 tabular-nums">{row.serviceDate}</td>
                  <td className="px-4 py-3 font-semibold text-[#02060C] tabular-nums">{row.slotLabel}</td>
                  <td className="px-4 py-3 text-zinc-700">{row.hostelName}</td>
                  <td className="px-4 py-3 text-right font-bold text-[#E04800] tabular-nums">{row.confirmedOrders}</td>
                  <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">{row.passCommitments}</td>
                  <td className="px-4 py-3 text-right font-semibold text-sky-700 tabular-nums">+{row.forecastAdditional}</td>
                  <td className="px-4 py-3 text-right text-[#686B78]">
                    {committed >= 4 ? '2 prep cooks recommended' : '1 prep cook sufficient'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RestaurantMealPassSection() {
  const passQuery = useQuery({
    queryKey: ['restaurant-meal-pass-demand'],
    queryFn: () => apiRequest<MealPassDemandData>('/api/restaurant/meal-pass-demand'),
  });

  if (passQuery.isLoading) return <LoadingState label="Loading meal pass commitments..." />;
  const data = passQuery.data!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060C]">Meal Pass Commitments</h1>
          <p className="text-sm text-[#686B78]">
            Active exam-week subscribers, upcoming scheduled meals, and skipped/rescheduled changes.
          </p>
        </div>
        <ProvenanceBadge kind="confirmed" label="Shared DB records" />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {data.subscribers.map((s) => (
          <div key={s.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-[#FF5200]" />
                <span className="font-bold text-[#02060C]">{s.passCode}</span>
                <span className="text-xs font-medium text-[#686B78]">
                  {s.planDays}d • {s.mealSelection}
                </span>
              </div>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase">
                {s.status}
              </span>
            </div>
            <div className="mt-2 text-xs text-zinc-700">
              <strong>{s.studentName}</strong> • {s.hostelName}
            </div>
            <div className="mt-1 text-xs text-[#686B78] tabular-nums">
              {s.startDate} to {s.endDate} • {s.remainingEntitlements}/{s.totalEntitlements} remaining
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E9E9EB] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E9E9EB] bg-[#F2F2F3] text-[#686B78] uppercase">
            <tr>
              <th className="px-4 py-3">Date &amp; Slot</th>
              <th className="px-4 py-3">Pass / Student</th>
              <th className="px-4 py-3">Hostel</th>
              <th className="px-4 py-3">Meal</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EB]">
            {data.scheduledMeals.slice(0, 30).map((m) => (
              <tr key={m.id} className={m.status === 'skipped' ? 'bg-zinc-50 text-[#686B78]' : ''}>
                <td className="px-4 py-2.5 tabular-nums">
                  <div className="font-semibold text-[#02060C]">{m.serviceDate}</div>
                  <div className="text-[11px] uppercase">{m.mealPeriod} • {m.slotLabel}</div>
                </td>
                <td className="px-4 py-2.5">
                  <div className="font-medium text-[#02060C]">{m.studentName}</div>
                  <div className="text-[11px]">{m.passCode}</div>
                </td>
                <td className="px-4 py-2.5">{m.hostelName}</td>
                <td className="px-4 py-2.5 font-medium">{m.mealName}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      m.status === 'skipped'
                        ? 'bg-zinc-200 text-zinc-700'
                        : m.status === 'rescheduled'
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {m.status}
                  </span>
                  {m.skipReason && <div className="mt-0.5 text-[10px] italic">{m.skipReason}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string | number;
  sub: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E9E9EB] bg-white p-4">
      <div className="text-xs font-medium text-[#686B78]">{label}</div>
      <div className={`mt-1 text-2xl font-extrabold tabular-nums ${accent}`}>{value}</div>
      <div className="mt-1 text-[11px] text-[#686B78]">{sub}</div>
    </div>
  );
}
