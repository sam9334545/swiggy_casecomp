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
import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  Sparkles,
  Truck,
  UserCheck,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { notifyGuideDone } from '@/lib/guide';
import { formatInr } from '@shared/money';
import type {
  Batch,
  BatchCandidateGroup,
  BatchStatus,
  DeliveryPartner,
  Hostel,
  Order,
  Restaurant,
} from '@shared/types';
import {
  BatchStatusBadge,
  EmptyState,
  ErrorCallout,
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
  PrototypeNotice,
} from '@/components/ui/Badges';

interface OpsOverviewData {
  disclaimer: string;
  overview: {
    totalOrders: number;
    campusSlotBookings: number;
    activeMealPasses: number;
    scheduledMealsUpcoming: number;
    skippedMeals: number;
    hostelsCovered: number;
    batchesCreated: number;
    ordersGroupedIntoBatches: number;
    avgOrdersPerBatch: number;
  };
  demandByHostel: Array<{
    hostelId: string;
    hostelName: string;
    confirmedOrders: number;
    scheduledPassMeals: number;
  }>;
  demandByWindow: Array<{
    label: string;
    confirmedOrders: number;
    scheduledPassMeals: number;
  }>;
  impactSimulation: {
    provenance: 'simulated';
    disclaimer: string;
    conventionalTrips: number;
    simulatedTotalTrips: number;
    tripsPotentiallyConsolidated: number;
    costPerOrderConventionalMinor: number;
    costPerOrderSimulatedMinor: number;
    estimatedPrepMinutesSaved: number;
    assumptions: string[];
  };
}

export function OpsOverviewSection() {
  const opsQuery = useQuery({
    queryKey: ['ops-overview'],
    queryFn: () => apiRequest<OpsOverviewData>('/api/operations/overview'),
  });

  if (opsQuery.isLoading) return <LoadingState label="Loading campus operations overview..." />;
  if (opsQuery.error) return <ErrorCallout message={(opsQuery.error as ApiClientError).message} />;

  const data = opsQuery.data!;
  const ov = data.overview;

  return (
    <div className="space-y-6">
      <PrototypeNotice variant="ops" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpi label="Total Orders" value={ov.totalOrders} sub={`${ov.campusSlotBookings} CampusSlot bookings`} />
        <OpsKpi label="Active Meal Passes" value={ov.activeMealPasses} sub={`${ov.scheduledMealsUpcoming} upcoming • ${ov.skippedMeals} skipped`} accent="text-emerald-700" />
        <OpsKpi label="Orders Batched" value={ov.ordersGroupedIntoBatches} sub={`${ov.batchesCreated} batch(es) • avg ${ov.avgOrdersPerBatch}/batch`} accent="text-[#FF5200]" />
        <OpsKpi label="Hostels Covered" value={ov.hostelsCovered} sub="Illustrative NIT Jamshedpur campus" accent="text-sky-700" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#02060C]">Demand by Hostel</h2>
            <ProvenanceBadge kind="confirmed" label="Shared DB" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.demandByHostel}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E9EB" />
                <XAxis dataKey="hostelName" tickFormatter={(v: string) => v.split('—')[0].trim()} tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="confirmedOrders" name="CampusSlot Orders" fill="#FF5200" radius={[4, 4, 0, 0]} />
                <Bar dataKey="scheduledPassMeals" name="Scheduled Pass Meals" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#02060C]">Demand by Delivery Window</h2>
            <ProvenanceBadge kind="confirmed" label="Shared DB" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.demandByWindow}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E9EB" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="confirmedOrders" name="CampusSlot Orders" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="scheduledPassMeals" name="Scheduled Pass Meals" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OpsDemandSection() {
  const [restaurantId, setRestaurantId] = useState('');
  const [hostelId, setHostelId] = useState('');
  const [status, setStatus] = useState('');

  const restaurantsQuery = useQuery({
    queryKey: ['restaurants'],
    queryFn: () => apiRequest<{ restaurants: Restaurant[] }>('/api/restaurants'),
  });
  const hostelsQuery = useQuery({
    queryKey: ['hostels', 'campus-nitjsr'],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>('/api/campuses/campus-nitjsr/delivery-points'),
  });

  const demandQuery = useQuery({
    queryKey: ['ops-demand', restaurantId, hostelId, status],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (restaurantId) qs.set('restaurantId', restaurantId);
      if (hostelId) qs.set('hostelId', hostelId);
      if (status) qs.set('status', status);
      return apiRequest<{ filteredOrders: Order[] }>(`/api/operations/demand?${qs.toString()}`);
    },
  });

  return (
    <div className="space-y-5">
      <PrototypeNotice variant="ops" />
      <div className="flex flex-wrap gap-2.5 rounded-2xl border border-[#E9E9EB] bg-white p-3.5">
        <select
          aria-label="Filter by restaurant"
          value={restaurantId}
          onChange={(e) => setRestaurantId(e.target.value)}
          className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs"
        >
          <option value="">All Restaurants</option>
          {(restaurantsQuery.data?.restaurants ?? []).map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by hostel"
          value={hostelId}
          onChange={(e) => setHostelId(e.target.value)}
          className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs"
        >
          <option value="">All Hostels</option>
          {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by order status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs"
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

      {demandQuery.isLoading ? (
        <LoadingState label="Loading campus orders..." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E9E9EB] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E9E9EB] bg-[#F2F2F3] text-[#686B78] uppercase">
              <tr>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Restaurant</th>
                <th className="px-4 py-3">Hostel</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E9EB]">
              {(demandQuery.data?.filteredOrders ?? []).map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-bold text-[#02060C] tabular-nums">{o.bookingRef}</td>
                  <td className="px-4 py-3">{o.restaurantName}</td>
                  <td className="px-4 py-3">{o.hostelName}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {o.slotServiceDate} • {o.slotLabel}
                  </td>
                  <td className="px-4 py-3"><OrderStatusBadge status={o.status} /></td>
                  <td className="px-4 py-3">
                    {o.batchCode ? (
                      <span className="rounded bg-sky-50 px-2 py-0.5 font-semibold text-sky-800">{o.batchCode}</span>
                    ) : (
                      <span className="text-zinc-400">Unbatched</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatInr(o.totalMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function OpsBatchPlannerSection() {
  const queryClient = useQueryClient();
  const [restaurantId, setRestaurantId] = useState('');
  const [hostelId, setHostelId] = useState('');
  const [err, setErr] = useState<{ message: string; nextStep?: string } | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const restaurantsQuery = useQuery({
    queryKey: ['restaurants'],
    queryFn: () => apiRequest<{ restaurants: Restaurant[] }>('/api/restaurants'),
  });
  const hostelsQuery = useQuery({
    queryKey: ['hostels', 'campus-nitjsr'],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>('/api/campuses/campus-nitjsr/delivery-points'),
  });

  const previewQuery = useQuery({
    queryKey: ['batch-preview', restaurantId, hostelId],
    queryFn: () =>
      apiRequest<{ groups: BatchCandidateGroup[]; allConsideredCount: number }>(
        '/api/operations/batches/preview',
        {
          method: 'POST',
          body: JSON.stringify({
            restaurantId: restaurantId || undefined,
            hostelId: hostelId || undefined,
          }),
        }
      ),
  });

  const createBatchMutation = useMutation({
    mutationFn: (g: BatchCandidateGroup) =>
      apiRequest<{ batch: Batch }>('/api/operations/batches', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: g.restaurantId,
          hostelId: g.hostelId,
          deliverySlotId: g.deliverySlotId,
          orderIds: g.eligibleOrders.map((o) => o.id),
        }),
      }),
    onSuccess: (data) => {
      setErr(null);
      setSuccessMsg(
        `Created batch ${data.batch.batchCode} with ${data.batch.plannedOrderCount} compatible order(s). Assign a simulated rider in Active Batches.`
      );
      notifyGuideDone('ops-batch-created');
      void queryClient.invalidateQueries({ queryKey: ['batch-preview'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-batches'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-overview'] });
    },
    onError: (e) => {
      const ex = e as ApiClientError;
      setErr({ message: ex.message, nextStep: ex.nextStep });
    },
  });

  const groups = previewQuery.data?.groups ?? [];

  return (
    <div className="space-y-5">
      <PrototypeNotice variant="ops" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060C]">
            Deterministic Batch Planner
          </h1>
          <p className="text-sm text-[#686B78]">
            Conservative rule-based preview: same restaurant, same hostel, same delivery window.
            Incompatible orders are explicitly excluded with reasons.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Filter candidate restaurant"
            value={restaurantId}
            onChange={(e) => setRestaurantId(e.target.value)}
            className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Restaurants</option>
            {(restaurantsQuery.data?.restaurants ?? []).map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter candidate hostel"
            value={hostelId}
            onChange={(e) => setHostelId(e.target.value)}
            className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Hostels</option>
            {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
        </div>
      </div>

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {successMsg}
        </div>
      )}
      {err && <ErrorCallout message={err.message} nextStep={err.nextStep} />}

      {previewQuery.isLoading ? (
        <LoadingState label="Evaluating batch compatibility..." />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="No unbatched candidate groups"
          description="All active matching orders are already assigned to batches, or adjust filters to inspect more windows."
        />
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.groupKey} className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E9E9EB] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-[#02060C]">{g.restaurantName}</span>
                    <span className="text-zinc-400">→</span>
                    <span className="text-lg font-extrabold text-[#E04800]">{g.hostelName}</span>
                    <ProvenanceBadge kind="simulated" label="Rule-based preview" />
                  </div>
                  <p className="mt-1 text-xs text-[#686B78]">
                    Pickup: <strong>{g.pickupLocation}</strong> • Window:{' '}
                    <strong className="tabular-nums">{g.slotServiceDate} • {g.slotLabel}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  data-guide="ops-create-batch-first"
                  disabled={createBatchMutation.isPending}
                  onClick={() => createBatchMutation.mutate(g)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5200] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#E04800] disabled:opacity-50"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Create Feasible Batch ({g.eligibleOrders.length})
                </button>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {/* Eligible Orders */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Eligible Orders ({g.eligibleOrders.length})
                  </div>
                  <div className="space-y-2">
                    {g.eligibleOrders.map((o) => (
                      <div key={o.id} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs border border-emerald-100">
                        <div>
                          <span className="font-bold text-[#02060C] tabular-nums">{o.bookingRef}</span>
                          <span className="ml-2 text-[#686B78]">{o.studentName}</span>
                        </div>
                        <OrderStatusBadge status={o.status} />
                      </div>
                    ))}
                  </div>
                  <ul className="mt-3 space-y-1 text-[11px] text-emerald-900/80">
                    {g.compatibilityCriteria.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                </div>

                {/* Excluded Orders */}
                <div className="rounded-xl border border-rose-200 bg-rose-50/30 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-rose-900">
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                    Excluded Incompatible Orders ({g.excludedOrders.length})
                  </div>
                  {g.excludedOrders.length === 0 ? (
                    <p className="text-xs text-[#686B78]">No nearby orders excluded for this window.</p>
                  ) : (
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {g.excludedOrders.map((ex) => (
                        <div key={ex.orderId} className="rounded-lg border border-rose-100 bg-white px-3 py-2 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#02060C] tabular-nums">
                              {ex.bookingRef} — {ex.restaurantName}
                            </span>
                            <span className="text-[#686B78]">{ex.hostelName.split('—')[0]}</span>
                          </div>
                          <div className="mt-0.5 text-rose-700">{ex.reasons.join(' • ')}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <p className="mt-3 text-[11px] text-[#686B78]">{g.assumptions.join(' ')}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OpsActiveBatchesSection() {
  const queryClient = useQueryClient();
  const [selectedRider, setSelectedRider] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);

  const batchesQuery = useQuery({
    queryKey: ['ops-batches'],
    queryFn: () => apiRequest<{ batches: Batch[] }>('/api/operations/batches'),
  });
  const partnersQuery = useQuery({
    queryKey: ['ops-partners'],
    queryFn: () => apiRequest<{ deliveryPartners: DeliveryPartner[] }>('/api/operations/delivery-partners'),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['ops-batches'] });
    void queryClient.invalidateQueries({ queryKey: ['ops-partners'] });
    void queryClient.invalidateQueries({ queryKey: ['ops-overview'] });
  };

  const assignMutation = useMutation({
    mutationFn: ({ batchId, deliveryPartnerId }: { batchId: string; deliveryPartnerId: string }) =>
      apiRequest(`/api/operations/batches/${batchId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ deliveryPartnerId }),
      }),
    onSuccess: () => {
      setErr(null);
      refresh();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ batchId, status }: { batchId: string; status: BatchStatus }) =>
      apiRequest(`/api/operations/batches/${batchId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setErr(null);
      refresh();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const nextActionFor = (status: BatchStatus): { next: BatchStatus; label: string } | null => {
    if (status === 'pickup_pending') return { next: 'picked_up', label: 'Mark Picked Up' };
    if (status === 'picked_up') return { next: 'in_transit', label: 'Mark In Transit' };
    if (status === 'in_transit') return { next: 'delivered', label: 'Mark Delivered' };
    return null;
  };

  const availableRiders = (partnersQuery.data?.deliveryPartners ?? []).filter(
    (p) => p.availabilityStatus === 'available'
  );

  return (
    <div className="space-y-5">
      <PrototypeNotice variant="ops" />
      {err && <ErrorCallout message={err} />}

      {batchesQuery.isLoading ? (
        <LoadingState label="Loading batches..." />
      ) : (batchesQuery.data?.batches ?? []).length === 0 ? (
        <EmptyState
          icon={<Truck className="h-5 w-5" />}
          title="No batches created yet"
          description="Use the Batch Planner to preview compatible orders and persist a feasible batch."
        />
      ) : (
        <div className="space-y-4">
          {(batchesQuery.data?.batches ?? []).map((b) => {
            const nextStep = nextActionFor(b.status);
            const riderChoice = selectedRider[b.id] || availableRiders[0]?.id || '';
            return (
              <div key={b.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#02060C] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                        {b.batchCode}
                      </span>
                      <BatchStatusBadge status={b.status} />
                      <ProvenanceBadge kind="simulated" label="Simulated batch" />
                    </div>
                    <h3 className="mt-2 text-base font-bold text-[#02060C]">
                      {b.restaurantName} → {b.hostelName}
                    </h3>
                    <p className="text-xs text-[#686B78]">
                      {b.slotServiceDate} • {b.slotLabel} • {b.plannedOrderCount} order(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!b.assignedDeliveryPartnerId && !['delivered', 'cancelled'].includes(b.status) && (
                      <>
                        <select
                          aria-label={`Select simulated rider for ${b.batchCode}`}
                          value={riderChoice}
                          onChange={(e) =>
                            setSelectedRider((prev) => ({ ...prev, [b.id]: e.target.value }))
                          }
                          className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-1.5 text-xs"
                        >
                          {availableRiders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.displayName} ({r.vehicleType})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!riderChoice || assignMutation.isPending}
                          onClick={() =>
                            assignMutation.mutate({ batchId: b.id, deliveryPartnerId: riderChoice })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Assign Simulated Rider
                        </button>
                      </>
                    )}
                    {nextStep && (
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ batchId: b.id, status: nextStep.next })}
                        className="rounded-xl bg-[#FF5200] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E04800]"
                      >
                        {nextStep.label}
                      </button>
                    )}
                  </div>
                </div>

                {b.assignedDeliveryPartnerName && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-3 py-1.5 text-xs text-sky-900">
                    <Truck className="h-3.5 w-3.5" />
                    Assigned: <strong>{b.assignedDeliveryPartnerName}</strong> (Simulated rider)
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E9E9EB] pt-3">
                  {b.orders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center gap-2 rounded-lg border border-[#E9E9EB] bg-[#F2F2F3] px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-bold text-[#02060C] tabular-nums">{o.bookingRef}</span>
                      <OrderStatusBadge status={o.status} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function OpsAnalyticsSection() {
  const query = useQuery({
    queryKey: ['ops-analytics'],
    queryFn: () => apiRequest<OpsOverviewData>('/api/operations/analytics'),
  });
  if (query.isLoading) return <LoadingState label="Computing simulated impact metrics..." />;
  const sim = query.data!.impactSimulation;

  const comparisonData = [
    {
      model: 'Conventional (1 order/trip)',
      Trips: sim.conventionalTrips,
      'Cost/Order (₹)': Math.round(sim.costPerOrderConventionalMinor / 100),
    },
    {
      model: 'CampusBite Batched (Simulated)',
      Trips: sim.simulatedTotalTrips,
      'Cost/Order (₹)': Math.round(sim.costPerOrderSimulatedMinor / 100),
    },
  ];

  return (
    <div className="space-y-6">
      <PrototypeNotice variant="ops" />
      <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 text-xs text-violet-950">
        <div className="flex items-center gap-1.5 font-bold">
          <Sparkles className="h-4 w-4 text-violet-700" />
          Simulation / Hypothesis Only
        </div>
        <p className="mt-1">{sim.disclaimer}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpi label="Conventional Trips (Hyp.)" value={sim.conventionalTrips} sub="1 order per rider trip" />
        <OpsKpi label="Batched Trips (Sim.)" value={sim.simulatedTotalTrips} sub={`${sim.tripsPotentiallyConsolidated} consolidated`} accent="text-emerald-700" />
        <OpsKpi label="Cost/Order Conventional" value={formatInr(sim.costPerOrderConventionalMinor)} sub="Illustrative assumption" />
        <OpsKpi label="Cost/Order Batched (Sim.)" value={formatInr(sim.costPerOrderSimulatedMinor)} sub={`~${sim.estimatedPrepMinutesSaved} min prep hint`} accent="text-[#FF5200]" />
      </div>

      <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
        <h2 className="mb-3 text-base font-bold text-[#02060C]">
          Simulated Trip &amp; Delivery-Cost Comparison (Prototype Hypothesis)
        </h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E9E9EB" />
              <XAxis dataKey="model" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Trips" fill="#2563EB" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Cost/Order (₹)" fill="#FF5200" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 rounded-xl bg-[#F2F2F3] p-3.5 text-xs text-[#686B78]">
          <div className="mb-1 font-semibold text-[#02060C]">Transparent Model Assumptions</div>
          <ul className="space-y-1">
            {sim.assumptions.map((a, idx) => (
              <li key={idx}>• {a}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function OpsKpi({
  label,
  value,
  sub,
  accent = 'text-[#02060C]',
}: {
  label: string;
  value: string | number;
  sub: string;
  accent?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E9E9EB] bg-white p-4">
      <div className="text-xs font-medium text-[#686B78]">{label}</div>
      <div className={`mt-1 text-2xl font-extrabold tabular-nums ${accent}`}>{value}</div>
      <div className="mt-1 text-[11px] text-[#686B78]">{sub}</div>
    </div>
  );
}
