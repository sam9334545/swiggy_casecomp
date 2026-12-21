import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, Globe2, Recycle, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { notifyGuideDone } from '@/lib/guide';
import { formatInr } from '@shared/money';
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type TiffinContainer,
  type TiffinContainerStatus,
  type TiffinMarketConfig,
  type TiffinMealStatus,
  type TiffinMealType,
  type TiffinProvider,
} from '@shared/tiffin';
import { ErrorCallout, LoadingState, ProvenanceBadge } from '@/components/ui/Badges';

interface ProviderDashData {
  provider: TiffinProvider;
  metrics: {
    activeSubscribers: number;
    totalSubscriptions: number;
    mealsQueued: number;
    mealsDelivered: number;
    trialOrders: number;
    revenueMinor: number;
    containersPendingReturn: number;
  };
  meals: Array<{
    id: string;
    subscriptionCode: string;
    studentName: string;
    hostelName: string;
    serviceDate: string;
    mealType: TiffinMealType;
    deliveryWindow: string;
    dishName: string;
    status: TiffinMealStatus;
    skipReason: string | null;
  }>;
  containers: TiffinContainer[];
}

export function TiffinUncleOverviewPage() {
  const queryClient = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['tiffin-provider-dash'],
    queryFn: () => apiRequest<ProviderDashData>('/api/tiffin/provider/dashboard'),
  });

  const mealMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TiffinMealStatus }) =>
      apiRequest(`/api/tiffin/provider/meals/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setErr(null);
      notifyGuideDone('tiffin-meal-updated');
      void queryClient.invalidateQueries({ queryKey: ['tiffin-provider-dash'] });
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  if (query.isLoading) return <LoadingState label="Loading Tiffin Uncle kitchen..." />;
  if (query.error) return <ErrorCallout message={(query.error as ApiClientError).message} />;

  const { provider, metrics, meals } = query.data!;
  const nextStep: Partial<Record<TiffinMealStatus, TiffinMealStatus>> = {
    scheduled: 'preparing',
    rescheduled: 'preparing',
    preparing: 'packed',
    packed: 'ready',
    ready: 'dispatched',
    dispatched: 'delivered',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-[26px] font-extrabold text-[#02060C]">{provider.name}</h1>
          <p className="text-[13px] text-[#686B78]">
            {provider.kitchenName} • Tiffin Score: <strong>{provider.score.overallScore ?? 'New'}/100</strong>
          </p>
        </div>
        <ProvenanceBadge kind="demo" label="Tiffin Uncle Portal • Demo" />
      </div>

      {err && <ErrorCallout message={err} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Active Subscribers" value={metrics.activeSubscribers} />
        <Kpi label="Meals Queued" value={metrics.mealsQueued} accent="text-[#FF5200]" />
        <Kpi label="Subscription Revenue" value={formatInr(metrics.revenueMinor)} accent="text-[#1BA672]" />
        <Kpi label="Containers Out" value={metrics.containersPendingReturn} />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E9E9EB] bg-white">
        <table className="w-full text-left text-[12px]">
          <thead className="border-b border-[#E9E9EB] bg-[#F2F2F3] uppercase text-[#686B78]">
            <tr>
              <th className="px-4 py-3">Date &amp; Slot</th>
              <th className="px-4 py-3">Student / Hostel</th>
              <th className="px-4 py-3">Dish</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EB]">
            {meals.map((m) => {
              const next = nextStep[m.status];
              const firstActionableId = meals.find((x) => Boolean(nextStep[x.status]))?.id;
              return (
                <tr key={m.id} className={m.status === 'skipped' ? 'bg-[#F2F2F3]/60 text-[#686B78]' : ''}>
                  <td className="px-4 py-3 tabular-nums">
                    <div className="font-bold text-[#02060C]">{m.serviceDate}</div>
                    <div className="text-[11px] uppercase">{m.mealType} • {m.deliveryWindow}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#02060C]">{m.studentName}</div>
                    <div className="text-[11px]">{m.hostelName}</div>
                  </td>
                  <td className="px-4 py-3 font-medium">{m.dishName}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-[#F2F2F3] px-2 py-0.5 text-[10px] font-bold uppercase">{m.status}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {next && (
                      <button
                        type="button"
                        data-guide={m.id === firstActionableId ? 'tiffin-prep-first' : undefined}
                        disabled={mealMut.isPending}
                        onClick={() => mealMut.mutate({ id: m.id, status: next })}
                        className="rounded-lg bg-[#FF5200] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#E04800]"
                      >
                        Mark {next}
                      </button>
                    )}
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

export function TiffinUncleMenuPage() {
  const queryClient = useQueryClient();
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>('monday');
  const [mealType, setMealType] = useState<TiffinMealType>('lunch');
  const [dishName, setDishName] = useState('');
  const [description, setDescription] = useState('');
  const [saved, setSaved] = useState(false);

  const saveMut = useMutation({
    mutationFn: () =>
      apiRequest('/api/tiffin/provider/menu', {
        method: 'PUT',
        body: JSON.stringify({ dayOfWeek, mealType, dishName, description, isVeg: true }),
      }),
    onSuccess: () => {
      setSaved(true);
      setDishName('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['tiffin-provider'] });
      setTimeout(() => setSaved(false), 3000);
    },
  });

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="font-display text-[24px] font-extrabold text-[#02060C]">Update Weekly Rotating Menu</h1>
      <p className="text-[13px] text-[#686B78]">
        Updates future menu slots cleanly — past delivered meal snapshots are never overwritten.
      </p>
      {saved && <div className="rounded-xl bg-[#E8F7F0] px-4 py-2.5 text-[12px] font-bold text-[#1BA672]">Weekly menu updated!</div>}
      <div className="space-y-3 rounded-2xl border border-[#E9E9EB] bg-white p-5">
        <div className="grid grid-cols-2 gap-3">
          <select aria-label="Day of week" value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value as DayOfWeek)} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[13px] font-semibold capitalize">
            {DAYS_OF_WEEK.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select aria-label="Meal type" value={mealType} onChange={(e) => setMealType(e.target.value as TiffinMealType)} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[13px] font-semibold capitalize">
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
          </select>
        </div>
        <input value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="Dish name (e.g. Dal Makhani, 4 Roti & Jeera Rice)" className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2.5 text-[13px]" />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Short home-style description..." className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-[13px]" />
        <button type="button" disabled={!dishName.trim() || saveMut.isPending} onClick={() => saveMut.mutate()} className="rounded-xl bg-[#FF5200] px-5 py-2.5 text-[13px] font-bold text-white disabled:opacity-50">
          Publish Menu Slot
        </button>
      </div>
    </div>
  );
}

export function TiffinUncleContainersPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['tiffin-provider-dash'],
    queryFn: () => apiRequest<ProviderDashData>('/api/tiffin/provider/dashboard'),
  });
  const mut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TiffinContainerStatus }) =>
      apiRequest(`/api/tiffin/provider/containers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tiffin-provider-dash'] }),
  });

  if (query.isLoading) return <LoadingState label="Loading TiffinLoop containers..." />;
  const nextStep: Partial<Record<TiffinContainerStatus, TiffinContainerStatus>> = {
    assigned: 'prepared',
    prepared: 'dispatched',
    dispatched: 'delivered',
    return_requested: 'collected',
    collected: 'returned_to_provider',
    returned_to_provider: 'cleaning',
    cleaning: 'ready_for_reuse',
  };

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 font-display text-[24px] font-extrabold text-[#02060C]">
        <Recycle className="h-5 w-5 text-[#1BA672]" /> TiffinLoop Container Lifecycle
      </h1>
      <div className="space-y-3">
        {(query.data?.containers ?? []).map((c) => {
          const next = nextStep[c.status];
          return (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E9E9EB] bg-white p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#02060C] px-2 py-0.5 text-[11px] font-bold text-white">{c.containerCode}</span>
                  <span className="rounded-full bg-[#E8F7F0] px-2.5 py-0.5 text-[11px] font-bold text-[#1BA672] uppercase">{c.status.replaceAll('_', ' ')}</span>
                </div>
                <div className="mt-1 text-[12px] text-[#686B78]">
                  Deposit: {formatInr(c.depositMinor)} ({c.depositStatus}) • Reused {c.reuseCount}×
                </div>
              </div>
              {next && (
                <button type="button" onClick={() => mut.mutate({ id: c.id, status: next })} className="rounded-xl bg-[#1BA672] px-3.5 py-2 text-[12px] font-bold text-white">
                  Move to {next.replaceAll('_', ' ')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TiffinUnclePerformancePage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['tiffin-provider-dash'],
    queryFn: () => apiRequest<ProviderDashData>('/api/tiffin/provider/dashboard'),
  });
  const [dailyCap, setDailyCap] = useState(120);
  const capMut = useMutation({
    mutationFn: () =>
      apiRequest('/api/tiffin/provider/capacity', {
        method: 'PUT',
        body: JSON.stringify({ dailyCapacity: dailyCap, breakfastCapacity: 40, lunchCapacity: 60, dinnerCapacity: 60 }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tiffin-provider-dash'] }),
  });

  if (query.isLoading) return <LoadingState label="Loading score..." />;
  const s = query.data!.provider.score;

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-extrabold text-[#02060C]">
          <Award className="h-5 w-5 text-[#1BA672]" /> Tiffin Score: {s.overallScore ?? 'New'}/100
        </h2>
        <p className="mt-1 text-[12px] text-[#686B78]">
          Read-only — providers cannot self-edit score or hygiene verification.
        </p>
        <div className="mt-4 space-y-2 text-[13px]">
          <div className="flex justify-between"><span>Food Quality (30%)</span><strong>{s.foodQualityScore ?? 'N/A'}</strong></div>
          <div className="flex justify-between"><span>Hygiene Verified (25%)</span><strong>{s.hygieneScore ?? 'Pending'}</strong></div>
          <div className="flex justify-between"><span>Delivery Consistency (20%)</span><strong>{s.deliveryConsistencyScore ?? 'N/A'}</strong></div>
          <div className="flex justify-between"><span>Meal Accuracy (15%)</span><strong>{s.mealConsistencyScore ?? 'N/A'}</strong></div>
          <div className="flex justify-between"><span>Container Return (10%)</span><strong>{s.containerReturnScore ?? 'N/A'}</strong></div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5 space-y-3">
        <h2 className="text-[18px] font-extrabold text-[#02060C]">Daily Capacity Control</h2>
        <p className="text-[12px] text-[#686B78]">Current limit: {query.data!.provider.dailyCapacity} meals/day</p>
        <input type="number" min={10} max={500} value={dailyCap} onChange={(e) => setDailyCap(Number(e.target.value))} className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-[14px] font-bold" />
        <button type="button" onClick={() => capMut.mutate()} className="rounded-xl bg-[#02060C] px-4 py-2 text-[12px] font-bold text-white">
          Save Capacity
        </button>
      </div>
    </div>
  );
}

// =============================
// OPERATIONS: TIFFIN WALA ADMIN (/operations/tiffin)
// =============================
export function OperationsTiffinPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['ops-tiffin-overview'],
    queryFn: () =>
      apiRequest<{
        headline: string;
        metrics: {
          activeProviders: number;
          pendingApprovals: number;
          activeSubscriptions: number;
          totalCommittedMeals: number;
          avgMealsPerSubscriber: number;
          subscriptionRevenueMinor: number;
          trialOrders: number;
          trialConversionRatePct: number;
          groupTiffins: number;
          containersTotal: number;
          containersPendingReturn: number;
          containerReturnRatePct: number;
        };
        providers: TiffinProvider[];
        containers: TiffinContainer[];
        markets: TiffinMarketConfig[];
      }>('/api/tiffin/operations/overview'),
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['ops-tiffin-overview'] });

  const approveMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'suspend' }) =>
      apiRequest(`/api/tiffin/operations/providers/${id}/${action}`, { method: 'POST', body: '{}' }),
    onSuccess: (_data, vars) => {
      if (vars.action === 'approve') notifyGuideDone('ops-provider-approved');
      refresh();
    },
  });

  const hygieneMut = useMutation({
    mutationFn: ({ id, verified }: { id: string; verified: boolean }) =>
      apiRequest(`/api/tiffin/operations/providers/${id}/hygiene`, {
        method: 'POST',
        body: JSON.stringify({ verified, notes: 'Verified via Operations prototype audit' }),
      }),
    onSuccess: refresh,
  });

  const marketMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'pilot_waitlist' | 'inactive' }) =>
      apiRequest(`/api/tiffin/operations/markets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: refresh,
  });

  if (query.isLoading) return <LoadingState label="Loading Tiffin Wala operations..." />;
  const data = query.data!;
  const m = data.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-[26px] font-extrabold text-[#02060C]">
            Tiffin Wala Operations &amp; BI
          </h1>
          <p className="text-[13px] font-semibold text-[#FF5200]">{data.headline}</p>
        </div>
        <ProvenanceBadge kind="simulated" label="Demo analytics & simulated ops" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Active / Pending Uncles" value={`${m.activeProviders} / ${m.pendingApprovals}`} accent="text-[#FF5200]" />
        <Kpi label="Active Subscriptions" value={m.activeSubscriptions} accent="text-[#1BA672]" />
        <Kpi label="Committed Meals" value={m.totalCommittedMeals} />
        <Kpi label="Container Return Rate" value={`${m.containerReturnRatePct}%`} accent="text-[#1BA672]" />
      </div>

      {/* Provider Approvals */}
      <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-[16px] font-extrabold text-[#02060C]">
          <ShieldCheck className="h-4 w-4 text-[#1BA672]" /> Provider Approvals &amp; Hygiene Verification
        </h2>
        <div className="space-y-2.5">
          {data.providers.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F2F2F3] p-3.5 text-[12px]">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-[#02060C] text-[14px]">{p.name}</strong>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${p.approvalStatus === 'approved' ? 'bg-[#E8F7F0] text-[#1BA672]' : 'bg-[#FFF3EC] text-[#FF5200]'}`}>
                    {p.approvalStatus}
                  </span>
                  {p.hygieneVerified && <span className="text-[#1BA672] font-bold">✓ Hygiene Verified</span>}
                </div>
                <div className="text-[#686B78]">Score: {p.score.overallScore ?? 'New'} • {p.locality}</div>
              </div>
              <div className="flex gap-2">
                {p.approvalStatus !== 'approved' ? (
                  <button type="button" data-guide="ops-approve-provider" onClick={() => approveMut.mutate({ id: p.id, action: 'approve' })} className="rounded-lg bg-[#1BA672] px-3 py-1.5 font-bold text-white">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" /> Approve
                  </button>
                ) : (
                  <button type="button" onClick={() => approveMut.mutate({ id: p.id, action: 'suspend' })} className="rounded-lg border border-[#FCA5A5] bg-white px-3 py-1.5 font-bold text-[#DC2626]">
                    Suspend
                  </button>
                )}
                <button type="button" onClick={() => hygieneMut.mutate({ id: p.id, verified: !p.hygieneVerified })} className="rounded-lg border border-[#D4D5D9] bg-white px-3 py-1.5 font-bold text-[#02060C]">
                  {p.hygieneVerified ? 'Revoke Hygiene' : 'Verify Hygiene'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* City Expansion Markets */}
      <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-[16px] font-extrabold text-[#02060C]">
          <Globe2 className="h-4 w-4 text-[#FF5200]" /> City &amp; Campus Launch Markets (Proposed)
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.markets.map((mk) => (
            <div key={mk.id} className="rounded-xl border border-[#E9E9EB] p-4 text-[12px]">
              <div className="flex items-center justify-between">
                <strong className="text-[15px] text-[#02060C]">{mk.city}</strong>
                <span className="rounded bg-[#F2F2F3] px-2 py-0.5 text-[10px] font-bold uppercase">{mk.status.replace('_', ' ')}</span>
              </div>
              <p className="mt-1 text-[#686B78]">{mk.campusName}</p>
              <p className="mt-1 text-[#3D4152]">Waitlist: <strong>{mk.waitlistCount}</strong> (illustrative)</p>
              <select
                aria-label={`Set status for ${mk.city}`}
                value={mk.status}
                onChange={(e) => marketMut.mutate({ id: mk.id, status: e.target.value as 'active' | 'pilot_waitlist' | 'inactive' })}
                className="mt-2.5 w-full rounded-lg border border-[#D4D5D9] bg-white px-2.5 py-1.5 text-[11px] font-bold"
              >
                <option value="active">Active</option>
                <option value="pilot_waitlist">Pilot Waitlist</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, accent = 'text-[#02060C]' }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="rounded-2xl border border-[#E9E9EB] bg-white p-4">
      <div className="text-[11px] font-bold uppercase text-[#686B78]">{label}</div>
      <div className={`mt-1 text-[24px] font-black tabular-nums ${accent}`}>{value}</div>
    </div>
  );
}
