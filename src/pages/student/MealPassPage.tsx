import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Check, Info, ShieldCheck, Ticket } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiClientError, createIdempotencyKey } from '@/lib/api';
import { formatInr } from '@shared/money';
import { addDaysToDateKey, getDateKeyInTimezone } from '@shared/dates';
import { DELIVERY_WINDOWS } from '@shared/policies';
import type { Hostel, MealPass, MealPassPlan, MealSelection, MenuItem, Restaurant } from '@shared/types';
import { ErrorCallout, LoadingState, ProvenanceBadge } from '@/components/ui/Badges';

export default function MealPassPage() {
  const { studentProfile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const tz = studentProfile?.campusTimezone ?? 'Asia/Kolkata';
  const defaultStart = addDaysToDateKey(getDateKeyInTimezone(new Date(), tz), 1);

  const [planDays, setPlanDays] = useState<5 | 7>(7);
  const [mealSelection, setMealSelection] = useState<MealSelection>('both');
  const [restaurantId, setRestaurantId] = useState('rest-campus-spice');
  const [hostelId, setHostelId] = useState(studentProfile?.hostelId || 'hostel-b');
  const [startDate, setStartDate] = useState(defaultStart);
  const [lunchWindow, setLunchWindow] = useState<string>(DELIVERY_WINDOWS.lunch[0].code);
  const [dinnerWindow, setDinnerWindow] = useState<string>(DELIVERY_WINDOWS.dinner[0].code);
  const [lunchMenuItemId, setLunchMenuItemId] = useState<string>('');
  const [dinnerMenuItemId, setDinnerMenuItemId] = useState<string>('');
  const [simulatePayFail, setSimulatePayFail] = useState(false);
  const [error, setError] = useState<{ message: string; nextStep?: string } | null>(null);
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey('pass'));

  const plansQuery = useQuery({
    queryKey: ['meal-pass-plans'],
    queryFn: () => apiRequest<{ plans: MealPassPlan[] }>('/api/meal-passes/plans'),
  });

  const restaurantsQuery = useQuery({
    queryKey: ['restaurants'],
    queryFn: () => apiRequest<{ restaurants: Restaurant[] }>('/api/restaurants'),
  });

  const hostelsQuery = useQuery({
    queryKey: ['hostels', studentProfile?.campusId],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>(
        `/api/campuses/${studentProfile?.campusId || 'campus-nitjsr'}/delivery-points`
      ),
  });

  const menuQuery = useQuery({
    queryKey: ['menu', restaurantId],
    queryFn: () => apiRequest<{ items: MenuItem[] }>(`/api/restaurants/${restaurantId}/menu`),
    enabled: Boolean(restaurantId),
  });

  const quoteQuery = useQuery({
    queryKey: ['pass-quote', planDays, mealSelection, restaurantId, hostelId, startDate],
    queryFn: () =>
      apiRequest<{
        plan: MealPassPlan;
        startDate: string;
        endDate: string;
        cutoffPolicyText: string;
        refundPolicyText: string;
      }>('/api/meal-passes/quote', {
        method: 'POST',
        body: JSON.stringify({ planDays, mealSelection, restaurantId, hostelId, startDate }),
      }),
    retry: false,
  });

  const existingPassesQuery = useQuery({
    queryKey: ['my-meal-passes'],
    queryFn: () => apiRequest<{ mealPasses: MealPass[] }>('/api/me/meal-passes'),
  });

  const availableItems = (menuQuery.data?.items ?? []).filter((m) => m.isAvailable);
  const wantsLunch = mealSelection === 'lunch' || mealSelection === 'both';
  const wantsDinner = mealSelection === 'dinner' || mealSelection === 'both';

  const purchaseMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ mealPass: MealPass }>('/api/meal-passes', {
        method: 'POST',
        idempotencyKey: idemKey,
        body: JSON.stringify({
          planDays,
          mealSelection,
          restaurantId,
          hostelId,
          startDate,
          lunchMenuItemId: wantsLunch && lunchMenuItemId ? lunchMenuItemId : null,
          dinnerMenuItemId: wantsDinner && dinnerMenuItemId ? dinnerMenuItemId : null,
          preferredLunchWindow: wantsLunch ? lunchWindow : null,
          preferredDinnerWindow: wantsDinner ? dinnerWindow : null,
          simulatePaymentFailure: simulatePayFail,
        }),
      }),
    onSuccess: (data) => {
      setError(null);
      setIdemKey(createIdempotencyKey('pass'));
      void queryClient.invalidateQueries({ queryKey: ['my-meal-passes'] });
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
      navigate(`/student/calendar?pass=${data.mealPass.id}`);
    },
    onError: (err) => {
      const e = err as ApiClientError;
      setError({ message: e.message, nextStep: e.nextStep });
      setIdemKey(createIdempotencyKey('pass'));
    },
  });

  if (plansQuery.isLoading) return <LoadingState label="Loading Exam Week Meal Pass plans..." />;

  const quote = quoteQuery.data;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5200]">
            <Ticket className="h-4 w-4" />
            Proposed CampusBite Subscription Feature
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060C] sm:text-3xl">
            Exam Week Meal Pass
          </h1>
          <p className="text-sm text-[#686B78]">
            Prepay 5 or 7 days of campus meals, lock your delivery windows, and manage skips before
            the 2-hour IST cutoff.
          </p>
        </div>
        <ProvenanceBadge kind="simulated" label="Demo payment mode" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Configuration */}
        <div className="space-y-5 lg:col-span-7">
          {/* Step 1: Duration */}
          <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
            <h2 className="mb-3 text-sm font-bold text-[#02060C]">1. Choose Pass Duration</h2>
            <div className="grid grid-cols-2 gap-3">
              {([5, 7] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPlanDays(days)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    planDays === days
                      ? 'border-[#FF5200] bg-[#FFF3EC] ring-1 ring-[#FF5200]'
                      : 'border-[#E9E9EB] bg-white hover:border-[#D4D5D9]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-extrabold text-[#02060C]">{days}-Day Pass</span>
                    {days === 7 && (
                      <span className="rounded-full bg-[#FF5200] px-2 py-0.5 text-[10px] font-bold text-white">
                        BEST VALUE
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#686B78]">
                    {days === 7 ? 'Full exam week incl. weekend' : 'Weekday sprint coverage'}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Meal Selection */}
          <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
            <h2 className="mb-3 text-sm font-bold text-[#02060C]">2. Select Meal Coverage</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'lunch', title: 'Lunch Only', sub: `${planDays} meals` },
                  { id: 'dinner', title: 'Dinner Only', sub: `${planDays} meals` },
                  { id: 'both', title: 'Lunch & Dinner', sub: `${planDays * 2} meals` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMealSelection(opt.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    mealSelection === opt.id
                      ? 'border-zinc-900 bg-[#02060C] text-white'
                      : 'border-[#E9E9EB] bg-white text-zinc-800 hover:border-[#D4D5D9]'
                  }`}
                >
                  <div className="text-sm font-bold">{opt.title}</div>
                  <div className={`text-xs ${mealSelection === opt.id ? 'text-zinc-300' : 'text-[#686B78]'}`}>
                    {opt.sub}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Restaurant, Meals & Hostel */}
          <div className="space-y-4 rounded-2xl border border-[#E9E9EB] bg-white p-5">
            <h2 className="text-sm font-bold text-[#02060C]">
              3. Restaurant, Meals &amp; Preferred Windows
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-rest">
                  Partner Restaurant (Demo)
                </label>
                <select
                  id="mp-rest"
                  value={restaurantId}
                  onChange={(e) => {
                    setRestaurantId(e.target.value);
                    setLunchMenuItemId('');
                    setDinnerMenuItemId('');
                  }}
                  className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
                >
                  {(restaurantsQuery.data?.restaurants ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-hostel">
                  Hostel Delivery Point
                </label>
                <select
                  id="mp-hostel"
                  value={hostelId}
                  onChange={(e) => setHostelId(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
                >
                  {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-start">
                Start Date (campus timezone IST)
              </label>
              <input
                id="mp-start"
                type="date"
                value={startDate}
                min={getDateKeyInTimezone(new Date(), tz)}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full max-w-xs rounded-xl border border-[#D4D5D9] px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
              />
            </div>

            {wantsLunch && (
              <div className="grid gap-3 rounded-xl bg-[#F2F2F3] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-lunch-item">
                    Preferred Lunch Meal
                  </label>
                  <select
                    id="mp-lunch-item"
                    value={lunchMenuItemId}
                    onChange={(e) => setLunchMenuItemId(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D5D9] bg-white px-3 py-2 text-xs outline-none focus:border-[#FF5200]"
                  >
                    <option value="">Restaurant default pass meal</option>
                    {availableItems.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-lunch-win">
                    Preferred Lunch Window
                  </label>
                  <select
                    id="mp-lunch-win"
                    value={lunchWindow}
                    onChange={(e) => setLunchWindow(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D5D9] bg-white px-3 py-2 text-xs outline-none focus:border-[#FF5200]"
                  >
                    {DELIVERY_WINDOWS.lunch.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {wantsDinner && (
              <div className="grid gap-3 rounded-xl bg-[#F2F2F3] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-dinner-item">
                    Preferred Dinner Meal
                  </label>
                  <select
                    id="mp-dinner-item"
                    value={dinnerMenuItemId}
                    onChange={(e) => setDinnerMenuItemId(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D5D9] bg-white px-3 py-2 text-xs outline-none focus:border-[#FF5200]"
                  >
                    <option value="">Restaurant default pass meal</option>
                    {availableItems.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="mp-dinner-win">
                    Preferred Dinner Window
                  </label>
                  <select
                    id="mp-dinner-win"
                    value={dinnerWindow}
                    onChange={(e) => setDinnerWindow(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D5D9] bg-white px-3 py-2 text-xs outline-none focus:border-[#FF5200]"
                  >
                    {DELIVERY_WINDOWS.dinner.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Quote, Policies & Demo Checkout */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 space-y-4 rounded-3xl border border-[#E9E9EB] bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-semibold text-[#E04800] uppercase">Pass Summary</div>
                <h2 className="text-xl font-extrabold text-[#02060C]">
                  {quote?.plan.name ?? `${planDays}-Day Pass`}
                </h2>
              </div>
              <ProvenanceBadge kind="demo" label="Illustrative pricing" />
            </div>

            {quote && (
              <>
                <div className="rounded-2xl bg-[#F2F2F3] p-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-extrabold text-[#02060C] tabular-nums">
                      {formatInr(quote.plan.priceMinor)}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 tabular-nums">
                      {formatInr(quote.plan.perMealMinor)} / meal
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#686B78]">
                    Illustrative estimate vs regular à la carte ({formatInr(quote.plan.regularEstimateMinor)}) — demo calculation only.
                  </p>
                  <div className="mt-3 space-y-1.5 border-t border-[#E9E9EB] pt-3 text-xs text-zinc-700">
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        <strong>{quote.plan.includedMeals} scheduled meals</strong> auto-created in calendar
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        Valid <strong>{quote.startDate}</strong> to <strong>{quote.endDate}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>₹0 campus delivery fee on demo pass redemptions</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Info className="h-3.5 w-3.5 text-amber-700" /> Terms, Cutoffs &amp; Refund Assumptions
                  </div>
                  <p>{quote.cutoffPolicyText}</p>
                  <p className="text-amber-900/90">{quote.refundPolicyText}</p>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-dashed border-[#D4D5D9] px-3 py-2 text-[11px] text-[#686B78]">
                  <input
                    type="checkbox"
                    checked={simulatePayFail}
                    onChange={(e) => setSimulatePayFail(e.target.checked)}
                  />
                  QA toggle: simulate demo payment failure
                </label>

                {error && <ErrorCallout message={error.message} nextStep={error.nextStep} />}

                <button
                  type="button"
                  data-guide="mealpass-activate-btn"
                  disabled={purchaseMutation.isPending}
                  onClick={() => purchaseMutation.mutate()}
                  className="w-full rounded-xl bg-[#FF5200] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#E04800] disabled:opacity-60"
                >
                  {purchaseMutation.isPending
                    ? 'Activating pass & generating calendar...'
                    : `Activate Pass • ${formatInr(quote.plan.priceMinor)} (Demo Payment)`}
                </button>
                <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#686B78]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Demo transaction only — no real money charged.
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Subscription History */}
      {(existingPassesQuery.data?.mealPasses ?? []).length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[#02060C]">Your Meal Pass History</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {(existingPassesQuery.data?.mealPasses ?? []).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-[#E9E9EB] bg-white p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#02060C] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                      {p.passCode}
                    </span>
                    <span className="text-sm font-bold text-[#02060C]">
                      {p.planDays}-Day {p.mealSelection.toUpperCase()}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase">
                      {p.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#686B78]">
                    {p.restaurantName} • {p.startDate} to {p.endDate} •{' '}
                    <span className="tabular-nums font-medium text-zinc-800">
                      {p.remainingEntitlements}/{p.totalEntitlements} remaining
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/student/calendar?pass=${p.id}`)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E9E9EB] bg-[#F2F2F3] px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#FF5200]"
                >
                  <CalendarDays className="h-3.5 w-3.5 text-[#FF5200]" />
                  Calendar
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
