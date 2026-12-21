import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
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
  Building2,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  PackageCheck,
  Sparkles,
  Ticket,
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

function parseWindowMinutes(label: string): number {
  const m = label.match(/(\d{1,2}):(\d{2})/);
  if (!m) return 9999;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const isPm = /pm/i.test(label);
  const isAm = /am/i.test(label);
  if (isPm && hh < 12) hh += 12;
  if (isAm && hh === 12) hh = 0;
  return hh * 60 + mm;
}

interface ChartTooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

function OpsChartTooltip({
  active,
  payload,
  label,
  suffix = '',
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
  suffix?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const numericTotal = payload.reduce((acc, p) => acc + (typeof p.value === 'number' ? p.value : 0), 0);
  return (
    <div className="rounded-2xl border border-[#FFD2B8] bg-white/95 px-4 py-3 text-[12px] shadow-[0_14px_34px_-12px_rgba(255,82,0,0.28)] backdrop-blur-md">
      <div className="mb-2 border-b border-[#FFF0E6] pb-1.5 text-[12px] font-extrabold text-[#02060C]">
        {label}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-5">
            <span className="flex items-center gap-2 font-medium text-[#543E32]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: entry.color || '#FF5200' }}
              />
              {entry.name}
            </span>
            <span className="font-extrabold text-[#02060C] tabular-nums">
              {entry.value}
              {suffix}
            </span>
          </div>
        ))}
      </div>
      {payload.length > 1 && !suffix && (
        <div className="mt-2 flex items-center justify-between border-t border-[#FFF0E6] pt-1.5 text-[11px] font-bold text-[#E04800]">
          <span>Combined Total</span>
          <span className="tabular-nums">{numericTotal}</span>
        </div>
      )}
    </div>
  );
}

export function OpsOverviewSection() {
  const [hostelMode, setHostelMode] = useState<'grouped' | 'stacked'>('grouped');
  const [windowMode, setWindowMode] = useState<'area' | 'bar'>('area');

  const opsQuery = useQuery({
    queryKey: ['ops-overview'],
    queryFn: () => apiRequest<OpsOverviewData>('/api/operations/overview'),
  });

  const sortedWindows = useMemo(() => {
    const raw = opsQuery.data?.demandByWindow ?? [];
    return [...raw]
      .sort((a, b) => parseWindowMinutes(a.label) - parseWindowMinutes(b.label))
      .map((w) => ({
        ...w,
        total: w.confirmedOrders + w.scheduledPassMeals,
      }));
  }, [opsQuery.data?.demandByWindow]);

  const hostelSummary = useMemo(() => {
    const rows = opsQuery.data?.demandByHostel ?? [];
    const totals = rows.map((h) => ({
      ...h,
      shortName: h.hostelName.split('—')[0].trim(),
      total: h.confirmedOrders + h.scheduledPassMeals,
    }));
    const grand = totals.reduce((acc, r) => acc + r.total, 0);
    return { rows: totals, grand };
  }, [opsQuery.data?.demandByHostel]);

  const peakWindow = useMemo(() => {
    if (sortedWindows.length === 0) return null;
    return sortedWindows.reduce((best, cur) => (cur.total > best.total ? cur : best));
  }, [sortedWindows]);

  if (opsQuery.isLoading) return <LoadingState label="Loading campus operations overview..." />;
  if (opsQuery.error) return <ErrorCallout message={(opsQuery.error as ApiClientError).message} />;

  const data = opsQuery.data!;
  const ov = data.overview;
  const totalPlannedMeals = ov.totalOrders + ov.scheduledMealsUpcoming;

  return (
    <div className="space-y-6">
      <PrototypeNotice variant="ops" />

      {/* Warm Swiggy-Orange Command Hero */}
      <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#FF5200] via-[#FF6A24] to-[#FF9152] p-6 text-white shadow-[0_20px_50px_-20px_rgba(255,82,0,0.5)] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-white/15 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-[#FFE3D1]/20 blur-2xl"
        />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              Live Shared DB • Simulated Dispatch
            </div>
            <h1 className="font-display text-[26px] font-extrabold leading-tight tracking-tight sm:text-[32px]">
              Campus Operations &amp; Demand Hub
            </h1>
            <p className="mt-1.5 max-w-xl text-[13px] font-medium text-white/90 sm:text-[14px]">
              Real-time hostel demand, recurring meal-pass schedules, and deterministic batching readiness in one warm view.
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-white/25 bg-white/15 px-4 py-3 backdrop-blur-sm">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80">
                <Flame className="h-3.5 w-3.5" /> Peak Window
              </div>
              <div className="mt-1 text-[15px] font-black leading-tight tabular-nums">
                {peakWindow ? peakWindow.label.replace('–', '-') : '—'}
              </div>
              <div className="text-[11px] text-white/80 tabular-nums">
                {peakWindow ? `${peakWindow.total} meals` : 'No data'}
              </div>
            </div>

            <div className="rounded-2xl border border-white/25 bg-white/15 px-4 py-3 backdrop-blur-sm">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80">
                <PackageCheck className="h-3.5 w-3.5" /> Planned
              </div>
              <div className="mt-1 text-[22px] font-black leading-tight tabular-nums">
                {totalPlannedMeals}
              </div>
              <div className="text-[11px] text-white/80">orders + pass</div>
            </div>

            <div className="rounded-2xl border border-white/25 bg-white/15 px-4 py-3 backdrop-blur-sm">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80">
                <Layers className="h-3.5 w-3.5" /> Batched
              </div>
              <div className="mt-1 text-[22px] font-black leading-tight tabular-nums">
                {ov.batchesCreated}
              </div>
              <div className="text-[11px] text-white/80 tabular-nums">
                avg {ov.avgOrdersPerBatch}/batch
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Unified Orange-Cream KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpi
          icon={<PackageCheck className="h-5 w-5" />}
          label="Total Orders"
          value={ov.totalOrders}
          sub={`${ov.campusSlotBookings} CampusSlot bookings`}
          featured
        />
        <OpsKpi
          icon={<Ticket className="h-5 w-5" />}
          label="Active Meal Passes"
          value={ov.activeMealPasses}
          sub={`${ov.scheduledMealsUpcoming} upcoming • ${ov.skippedMeals} skipped`}
        />
        <OpsKpi
          icon={<Layers className="h-5 w-5" />}
          label="Orders Batched"
          value={ov.ordersGroupedIntoBatches}
          sub={`${ov.batchesCreated} batch(es) • avg ${ov.avgOrdersPerBatch}/batch`}
        />
        <OpsKpi
          icon={<Building2 className="h-5 w-5" />}
          label="Hostels Covered"
          value={ov.hostelsCovered}
          sub="Illustrative NIT Jamshedpur campus"
        />
      </div>

      {/* Upgraded Interactive Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Demand by Hostel */}
        <div className="ops-card p-6 transition">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[18px] font-extrabold text-[#02060C]">
                Demand by Hostel
              </h2>
              <p className="text-[12px] font-medium text-[#7A6154]">
                CampusSlot orders vs recurring Exam Pass meals
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#FFE0CC] bg-[#FFF4EC] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setHostelMode('grouped')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    hostelMode === 'grouped'
                      ? 'bg-[#FF5200] text-white shadow-xs'
                      : 'text-[#6E5649] hover:text-[#FF5200]'
                  }`}
                >
                  Grouped
                </button>
                <button
                  type="button"
                  onClick={() => setHostelMode('stacked')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    hostelMode === 'stacked'
                      ? 'bg-[#FF5200] text-white shadow-xs'
                      : 'text-[#6E5649] hover:text-[#FF5200]'
                  }`}
                >
                  Stacked
                </button>
              </div>
              <ProvenanceBadge kind="demo" label="Shared DB" />
            </div>
          </div>

          <div className="h-[268px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={hostelSummary.rows}
                barGap={hostelMode === 'grouped' ? 6 : 0}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="opsGradOrange" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF5200" stopOpacity={1} />
                    <stop offset="100%" stopColor="#FF8E52" stopOpacity={0.92} />
                  </linearGradient>
                  <linearGradient id="opsGradInk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#282C3F" stopOpacity={1} />
                    <stop offset="100%" stopColor="#5D6278" stopOpacity={0.9} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#FFE6D6" />
                <XAxis
                  dataKey="shortName"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fontWeight: 700, fill: '#3D4152' }}
                  dy={8}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fontWeight: 600, fill: '#8A7164' }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 82, 0, 0.06)', radius: 10 }}
                  content={<OpsChartTooltip />}
                />
                <Legend
                  iconType="circle"
                  iconSize={9}
                  wrapperStyle={{ fontSize: 12, fontWeight: 600, paddingTop: 12 }}
                />
                <Bar
                  dataKey="confirmedOrders"
                  name="CampusSlot Orders"
                  stackId={hostelMode === 'stacked' ? 'hostel' : undefined}
                  fill="url(#opsGradOrange)"
                  radius={hostelMode === 'stacked' ? [0, 0, 4, 4] : [10, 10, 3, 3]}
                  maxBarSize={hostelMode === 'stacked' ? 46 : 30}
                />
                <Bar
                  dataKey="scheduledPassMeals"
                  name="Scheduled Pass Meals"
                  stackId={hostelMode === 'stacked' ? 'hostel' : undefined}
                  fill="url(#opsGradInk)"
                  radius={[10, 10, 3, 3]}
                  maxBarSize={hostelMode === 'stacked' ? 46 : 30}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Hostel Share Mini-Breakdown */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#FFF0E6] pt-4 sm:grid-cols-4">
            {hostelSummary.rows.map((h) => {
              const pct = hostelSummary.grand > 0 ? Math.round((h.total / hostelSummary.grand) * 100) : 0;
              return (
                <div key={h.hostelId} className="rounded-xl bg-[#FFF7F2] px-3 py-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#3D4152]">
                    <span className="truncate">{h.shortName}</span>
                    <span className="text-[#FF5200] tabular-nums">{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#FFE4D4]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF5200] to-[#FF9259] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[10px] font-semibold text-[#7A6154] tabular-nums">
                    {h.total} meal{h.total === 1 ? '' : 's'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chart 2: Demand by Delivery Window (chronologically sorted!) */}
        <div className="ops-card p-6 transition">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[18px] font-extrabold text-[#02060C]">
                Demand by Delivery Window
              </h2>
              <p className="text-[12px] font-medium text-[#7A6154]">
                Sorted chronologically to highlight peak slot clusters
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#FFE0CC] bg-[#FFF4EC] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setWindowMode('area')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    windowMode === 'area'
                      ? 'bg-[#FF5200] text-white shadow-xs'
                      : 'text-[#6E5649] hover:text-[#FF5200]'
                  }`}
                >
                  Curve
                </button>
                <button
                  type="button"
                  onClick={() => setWindowMode('bar')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    windowMode === 'bar'
                      ? 'bg-[#FF5200] text-white shadow-xs'
                      : 'text-[#6E5649] hover:text-[#FF5200]'
                  }`}
                >
                  Bars
                </button>
              </div>
              <ProvenanceBadge kind="demo" label="Shared DB" />
            </div>
          </div>

          <div className="h-[268px]">
            <ResponsiveContainer width="100%" height="100%">
              {windowMode === 'area' ? (
                <AreaChart data={sortedWindows} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="opsAreaOrange" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF5200" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#FF5200" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="opsAreaPeach" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#282C3F" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#282C3F" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#FFE6D6" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fontWeight: 700, fill: '#3D4152' }}
                    dy={8}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fontWeight: 600, fill: '#8A7164' }}
                  />
                  <Tooltip content={<OpsChartTooltip />} />
                  <Legend
                    iconType="circle"
                    iconSize={9}
                    wrapperStyle={{ fontSize: 12, fontWeight: 600, paddingTop: 12 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="scheduledPassMeals"
                    name="Scheduled Pass Meals"
                    stroke="#282C3F"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#opsAreaPeach)"
                    activeDot={{ r: 6, fill: '#282C3F', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="confirmedOrders"
                    name="CampusSlot Orders"
                    stroke="#FF5200"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#opsAreaOrange)"
                    activeDot={{ r: 6, fill: '#FF5200', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <BarChart data={sortedWindows} barGap={6} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="opsWinOrange" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF5200" stopOpacity={1} />
                      <stop offset="100%" stopColor="#FF965E" stopOpacity={0.92} />
                    </linearGradient>
                    <linearGradient id="opsWinInk" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#282C3F" stopOpacity={1} />
                      <stop offset="100%" stopColor="#5D6278" stopOpacity={0.9} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#FFE6D6" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fontWeight: 700, fill: '#3D4152' }}
                    dy={8}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fontWeight: 600, fill: '#8A7164' }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255, 82, 0, 0.06)', radius: 10 }}
                    content={<OpsChartTooltip />}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={9}
                    wrapperStyle={{ fontSize: 12, fontWeight: 600, paddingTop: 12 }}
                  />
                  <Bar
                    dataKey="confirmedOrders"
                    name="CampusSlot Orders"
                    fill="url(#opsWinOrange)"
                    radius={[10, 10, 3, 3]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="scheduledPassMeals"
                    name="Scheduled Pass Meals"
                    fill="url(#opsWinInk)"
                    radius={[10, 10, 3, 3]}
                    maxBarSize={28}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Peak Window Insight Pill */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFE4D4] bg-[#FFF7F2] px-4 py-3 text-[12px]">
            <div className="flex items-center gap-2 font-bold text-[#02060C]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF5200] text-white">
                <Clock className="h-4 w-4" />
              </span>
              <span>
                Peak Slot:{' '}
                <span className="text-[#FF5200]">{peakWindow?.label ?? 'No open windows'}</span>
              </span>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#3D4152] shadow-xs tabular-nums">
              {peakWindow
                ? `${peakWindow.confirmedOrders} slot + ${peakWindow.scheduledPassMeals} pass = ${peakWindow.total} meals`
                : 'Waiting for demand'}
            </span>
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
      <div className="rounded-[20px] border border-[#FFD2B8] bg-[#FFF5EE] p-5 text-[12px] text-[#6B2D0F]">
        <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#FF5200]">
          <Sparkles className="h-4 w-4" />
          Simulation / Hypothesis Only
        </div>
        <p className="mt-1 leading-relaxed text-[#6B2D0F]/90">{sim.disclaimer}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpi
          icon={<Truck className="h-5 w-5" />}
          label="Conventional Trips (Hyp.)"
          value={sim.conventionalTrips}
          sub="1 order per rider trip"
        />
        <OpsKpi
          icon={<Layers className="h-5 w-5" />}
          label="Batched Trips (Sim.)"
          value={sim.simulatedTotalTrips}
          sub={`${sim.tripsPotentiallyConsolidated} consolidated`}
          featured
        />
        <OpsKpi
          icon={<PackageCheck className="h-5 w-5" />}
          label="Cost/Order Conventional"
          value={formatInr(sim.costPerOrderConventionalMinor)}
          sub="Illustrative assumption"
        />
        <OpsKpi
          icon={<Sparkles className="h-5 w-5" />}
          label="Cost/Order Batched (Sim.)"
          value={formatInr(sim.costPerOrderSimulatedMinor)}
          sub={`~${sim.estimatedPrepMinutesSaved} min prep hint`}
        />
      </div>

      <div className="ops-card p-6 transition">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[18px] font-extrabold text-[#02060C]">
              Simulated Trip &amp; Delivery-Cost Comparison
            </h2>
            <p className="text-[12px] font-medium text-[#7A6154]">
              Prototype hypothesis comparing 1-order trips vs deterministic hostel batching
            </p>
          </div>
          <ProvenanceBadge kind="simulated" label="Hypothesis" />
        </div>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData} barGap={12} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="opsSimInk" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#282C3F" stopOpacity={1} />
                  <stop offset="100%" stopColor="#5D6278" stopOpacity={0.9} />
                </linearGradient>
                <linearGradient id="opsSimOrange" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF5200" stopOpacity={1} />
                  <stop offset="100%" stopColor="#FF9152" stopOpacity={0.92} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#FFE6D6" />
              <XAxis
                dataKey="model"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fontWeight: 700, fill: '#3D4152' }}
                dy={8}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fontWeight: 600, fill: '#8A7164' }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255, 82, 0, 0.06)', radius: 10 }}
                content={<OpsChartTooltip />}
              />
              <Legend
                iconType="circle"
                iconSize={9}
                wrapperStyle={{ fontSize: 12, fontWeight: 600, paddingTop: 12 }}
              />
              <Bar dataKey="Trips" fill="url(#opsSimInk)" radius={[10, 10, 3, 3]} maxBarSize={44} />
              <Bar
                dataKey="Cost/Order (₹)"
                fill="url(#opsSimOrange)"
                radius={[10, 10, 3, 3]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-5 rounded-2xl border border-[#FFE4D4] bg-[#FFF7F2] p-4 text-[12px] text-[#6E5649]">
          <div className="mb-1.5 font-extrabold text-[#02060C]">Transparent Model Assumptions</div>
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
  icon,
  featured = false,
}: {
  label: string;
  value: string | number;
  sub: string;
  icon?: ReactNode;
  featured?: boolean;
}) {
  return (
    <div
      className={`ops-card group relative overflow-hidden p-5 transition hover:-translate-y-0.5 ${
        featured ? 'ring-1 ring-[#FF5200]/25' : ''
      }`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 ${
          featured
            ? 'bg-gradient-to-r from-[#FF5200] to-[#FF9457]'
            : 'bg-gradient-to-r from-[#FFD5BC] to-[#FFF0E6] group-hover:from-[#FF5200] group-hover:to-[#FF9457]'
        } transition-all`}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="text-[12px] font-bold text-[#7A6154]">{label}</div>
        {icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
              featured
                ? 'bg-[#FF5200] text-white shadow-[0_6px_14px_-4px_rgba(255,82,0,0.45)]'
                : 'bg-[#FFF1E7] text-[#FF5200] group-hover:bg-[#FF5200] group-hover:text-white'
            }`}
          >
            {icon}
          </div>
        )}
      </div>
      <div
        className={`mt-2 text-[30px] font-black leading-none tabular-nums ${
          featured ? 'text-[#FF5200]' : 'text-[#02060C]'
        }`}
      >
        {value}
      </div>
      <div className="mt-2 text-[11px] font-semibold text-[#8A7164]">{sub}</div>
    </div>
  );
}
