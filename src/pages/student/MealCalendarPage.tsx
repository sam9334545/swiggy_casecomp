import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Clock, Pause, Play, RefreshCw, SkipForward, Ticket } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiClientError, createIdempotencyKey } from '@/lib/api';
import { notifyGuideDone } from '@/lib/guide';
import { formatDateShort, formatDateTimeInTz, formatTimezoneAbbr } from '@shared/dates';
import type { DeliverySlot, MealPass, ScheduledMeal } from '@shared/types';
import {
  EmptyState,
  ErrorCallout,
  LoadingState,
  ProvenanceBadge,
} from '@/components/ui/Badges';

export default function MealCalendarPage() {
  const { studentProfile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const tz = studentProfile?.campusTimezone ?? 'Asia/Kolkata';

  const passesQuery = useQuery({
    queryKey: ['my-meal-passes'],
    queryFn: () => apiRequest<{ mealPasses: MealPass[] }>('/api/me/meal-passes'),
  });

  const passes = useMemo(() => passesQuery.data?.mealPasses ?? [], [passesQuery.data?.mealPasses]);
  const selectedPassId = searchParams.get('pass') || passes[0]?.id || '';

  useEffect(() => {
    if (!searchParams.get('pass') && passes[0]?.id) {
      setSearchParams({ pass: passes[0].id }, { replace: true });
    }
  }, [passes, searchParams, setSearchParams]);

  const calendarQuery = useQuery({
    queryKey: ['meal-calendar', selectedPassId],
    queryFn: () =>
      apiRequest<{ mealPass: MealPass; scheduledMeals: ScheduledMeal[] }>(
        `/api/meal-passes/${selectedPassId}/calendar`
      ),
    enabled: Boolean(selectedPassId),
  });

  const [skipModalMeal, setSkipModalMeal] = useState<ScheduledMeal | null>(null);
  const [skipReason, setSkipReason] = useState('Schedule clash with class/exam prep');
  const [rescheduleMeal, setRescheduleMeal] = useState<ScheduledMeal | null>(null);
  const [targetSlotId, setTargetSlotId] = useState('');
  const [actionError, setActionError] = useState<{ message: string; nextStep?: string } | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const openSlotsQuery = useQuery({
    queryKey: ['reschedule-slots', rescheduleMeal?.hostelId],
    queryFn: () =>
      apiRequest<{ slots: DeliverySlot[] }>(
        `/api/delivery-slots?hostelId=${rescheduleMeal?.hostelId}`
      ),
    enabled: Boolean(rescheduleMeal),
  });

  const skipMutation = useMutation({
    mutationFn: (meal: ScheduledMeal) =>
      apiRequest<{ scheduledMeal: ScheduledMeal; mealPass: MealPass }>(
        `/api/scheduled-meals/${meal.id}/skip`,
        {
          method: 'POST',
          idempotencyKey: createIdempotencyKey(`skip-${meal.id}`),
          body: JSON.stringify({ reason: skipReason }),
        }
      ),
    onSuccess: (data) => {
      setSkipModalMeal(null);
      setActionError(null);
      setActionSuccess(
        `Skipped ${data.scheduledMeal.serviceDate} ${data.scheduledMeal.mealPeriod}. Remaining scheduled meals: ${data.mealPass.remainingEntitlements}. Historical record preserved.`
      );
      notifyGuideDone('mealcal-skipped');
      void queryClient.invalidateQueries({ queryKey: ['meal-calendar', selectedPassId] });
      void queryClient.invalidateQueries({ queryKey: ['my-meal-passes'] });
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: (err) => {
      const e = err as ApiClientError;
      setActionError({ message: e.message, nextStep: e.nextStep });
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ scheduledMeal: ScheduledMeal; mealPass: MealPass }>(
        `/api/scheduled-meals/${rescheduleMeal!.id}/reschedule`,
        {
          method: 'POST',
          body: JSON.stringify({ targetSlotId }),
        }
      ),
    onSuccess: (data) => {
      setRescheduleMeal(null);
      setTargetSlotId('');
      setActionError(null);
      setActionSuccess(
        `Rescheduled to ${data.scheduledMeal.serviceDate} (${data.scheduledMeal.slotLabel}).`
      );
      void queryClient.invalidateQueries({ queryKey: ['meal-calendar', selectedPassId] });
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: (err) => {
      const e = err as ApiClientError;
      setActionError({ message: e.message, nextStep: e.nextStep });
    },
  });

  const pauseMutation = useMutation({
    mutationFn: (action: 'pause' | 'resume') =>
      apiRequest<{ mealPass: MealPass }>(`/api/meal-passes/${selectedPassId}/pause`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['meal-calendar', selectedPassId] });
      void queryClient.invalidateQueries({ queryKey: ['my-meal-passes'] });
    },
  });

  if (passesQuery.isLoading) return <LoadingState label="Loading meal passes..." />;

  if (passes.length === 0) {
    return (
      <EmptyState
        icon={<Ticket className="h-5 w-5" />}
        title="No Exam Week Meal Passes yet"
        description="Purchase a 5-day or 7-day meal pass to auto-generate your recurring campus calendar."
        action={
          <Link
            to="/student/meal-pass"
            className="rounded-xl bg-[#FF5200] px-4 py-2 text-sm font-semibold text-white"
          >
            Explore Meal Passes
          </Link>
        }
      />
    );
  }

  const activePass = calendarQuery.data?.mealPass;
  const meals = calendarQuery.data?.scheduledMeals ?? [];

  // Group by serviceDate
  const byDate = new Map<string, ScheduledMeal[]>();
  for (const m of meals) {
    const arr = byDate.get(m.serviceDate) ?? [];
    arr.push(m);
    byDate.set(m.serviceDate, arr);
  }

  const mealStatusStyle: Record<string, string> = {
    scheduled: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    rescheduled: 'bg-sky-50 text-sky-800 border-sky-200',
    skipped: 'bg-zinc-100 text-[#686B78] border-zinc-200 line-through',
    delivered: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060C] sm:text-3xl">
            Meal Calendar
          </h1>
          <p className="text-sm text-[#686B78]">
            Manage scheduled meals, view cutoff deadlines ({formatTimezoneAbbr(tz)}), skip or
            reschedule eligible deliveries.
          </p>
        </div>
        <select
          aria-label="Select meal pass"
          value={selectedPassId}
          onChange={(e) => setSearchParams({ pass: e.target.value })}
          className="rounded-xl border border-[#D4D5D9] bg-white px-3.5 py-2 text-sm font-semibold outline-none focus:border-[#FF5200]"
        >
          {passes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.passCode} — {p.planDays}d {p.mealSelection} ({p.remainingEntitlements} left)
            </option>
          ))}
        </select>
      </div>

      {actionSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {actionSuccess}
        </div>
      )}
      {actionError && (
        <ErrorCallout message={actionError.message} nextStep={actionError.nextStep} />
      )}

      {activePass && (
        <div className="grid gap-4 rounded-3xl border border-[#E9E9EB] bg-white p-5 sm:grid-cols-4 sm:items-center">
          <div className="sm:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#02060C] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                {activePass.passCode}
              </span>
              <span className="text-base font-extrabold text-[#02060C]">
                {activePass.planDays}-Day {activePass.mealSelection.toUpperCase()}
              </span>
              <ProvenanceBadge kind="simulated" label="Demo pass" />
            </div>
            <p className="mt-1 text-xs text-[#686B78]">
              {activePass.restaurantName} • {activePass.hostelName} • Valid {activePass.startDate} to{' '}
              {activePass.endDate}
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div>
              <div className="text-2xl font-extrabold text-[#FF5200] tabular-nums">
                {activePass.remainingEntitlements}
              </div>
              <div className="text-[11px] font-medium text-[#686B78]">remaining</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-zinc-700 tabular-nums">
                {activePass.skippedCount}
              </div>
              <div className="text-[11px] font-medium text-[#686B78]">skipped</div>
            </div>
          </div>
          <div className="flex justify-start sm:justify-end">
            <button
              type="button"
              disabled={pauseMutation.isPending}
              onClick={() => pauseMutation.mutate(activePass.status === 'active' ? 'pause' : 'resume')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4D5D9] bg-[#F2F2F3] px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:border-[#FF5200]"
            >
              {activePass.status === 'active' ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> Pause Pass
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> Resume Pass
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {calendarQuery.isLoading ? (
        <LoadingState label="Loading scheduled meals..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(() => {
            const firstEditableId = Array.from(byDate.values())
              .flat()
              .find((x) => activePass?.status === 'active' && ['scheduled', 'rescheduled'].includes(x.status))?.id;
            return Array.from(byDate.entries()).map(([dateKey, dayMeals]) => (
            <div key={dateKey} className="rounded-2xl border border-[#E9E9EB] bg-white p-4">
              <div className="mb-3 flex items-center gap-2 border-b border-[#E9E9EB] pb-2">
                <CalendarDays className="h-4 w-4 text-[#FF5200]" />
                <span className="text-sm font-bold text-[#02060C]">{formatDateShort(dateKey)}</span>
                <span className="ml-auto text-[11px] text-zinc-400 tabular-nums">{dateKey}</span>
              </div>
              <div className="space-y-3">
                {dayMeals.map((m) => {
                  const canModify =
                    activePass?.status === 'active' && ['scheduled', 'rescheduled'].includes(m.status);
                  const cutoffPassed = Date.now() >= new Date(m.cutoffAt).getTime();
                  const isGuideSkip = m.id === firstEditableId;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3 ${
                        m.status === 'skipped' ? 'border-zinc-200 bg-zinc-50' : 'border-[#E9E9EB] bg-[#F2F2F3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#E04800] uppercase">
                          {m.mealPeriod} • {m.slotLabel}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            mealStatusStyle[m.status] ?? 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#02060C]">{m.mealNameSnapshot}</div>
                      <div className="mt-1 flex items-center gap-1 text-[11px] text-[#686B78]">
                        <Clock className="h-3 w-3" />
                        Cutoff: {formatDateTimeInTz(m.cutoffAt, tz)} {formatTimezoneAbbr(tz)}
                      </div>
                      {m.skipReason && (
                        <p className="mt-1.5 text-[11px] italic text-[#686B78]">
                          Skip reason: {m.skipReason}
                        </p>
                      )}
                      {m.rescheduledFromDate && (
                        <p className="mt-1 text-[11px] text-sky-700">
                          Moved from {m.rescheduledFromDate}
                        </p>
                      )}
                      {canModify && (
                        <div className="mt-2.5 flex gap-2">
                          <button
                            type="button"
                            data-guide={isGuideSkip ? 'mealcal-skip-first' : undefined}
                            onClick={() => {
                              setActionError(null);
                              setActionSuccess(null);
                              setSkipModalMeal(m);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#D4D5D9] bg-white px-2 py-1.5 text-[11px] font-semibold text-zinc-700 hover:border-rose-400 hover:text-rose-700"
                          >
                            <SkipForward className="h-3 w-3" />
                            {cutoffPassed ? 'Skip (Closed)' : 'Skip'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setActionSuccess(null);
                              setRescheduleMeal(m);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#D4D5D9] bg-white px-2 py-1.5 text-[11px] font-semibold text-zinc-700 hover:border-sky-400 hover:text-sky-700"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Reschedule
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            ));
          })()}
        </div>
      )}

      {/* Skip Dialog */}
      {skipModalMeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#02060C]">Skip Scheduled Meal?</h3>
            <p className="mt-1 text-xs text-[#686B78]">
              {skipModalMeal.serviceDate} • {skipModalMeal.mealPeriod.toUpperCase()} —{' '}
              <strong>{skipModalMeal.mealNameSnapshot}</strong>. The historical record is preserved
              and your remaining balance updates exactly once.
            </p>
            <label className="mt-4 block text-xs font-semibold text-zinc-700" htmlFor="skip-reason">
              Reason (optional)
            </label>
            <input
              id="skip-reason"
              type="text"
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSkipModalMeal(null)}
                className="rounded-xl border border-[#D4D5D9] px-4 py-2 text-xs font-semibold text-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                data-guide="mealcal-confirm-skip"
                disabled={skipMutation.isPending}
                onClick={() => skipMutation.mutate(skipModalMeal)}
                className="rounded-xl bg-[#FF5200] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#E04800] disabled:opacity-60"
              >
                {skipMutation.isPending ? 'Skipping...' : 'Confirm Skip'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Dialog */}
      {rescheduleMeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#02060C]">Reschedule Meal</h3>
            <p className="mt-1 text-xs text-[#686B78]">
              Move <strong>{rescheduleMeal.mealNameSnapshot}</strong> ({rescheduleMeal.serviceDate})
              to another open delivery window at {rescheduleMeal.hostelName}.
            </p>
            <label className="mt-4 block text-xs font-semibold text-zinc-700" htmlFor="resched-slot">
              Target Delivery Window
            </label>
            <select
              id="resched-slot"
              value={targetSlotId}
              onChange={(e) => setTargetSlotId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-xs outline-none focus:border-[#FF5200]"
            >
              <option value="">Select an open window...</option>
              {(openSlotsQuery.data?.slots ?? [])
                .filter((s) => s.id !== rescheduleMeal.deliverySlotId && s.status === 'open')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.serviceDate} • {s.label} ({s.remainingCapacity} open)
                  </option>
                ))}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleMeal(null)}
                className="rounded-xl border border-[#D4D5D9] px-4 py-2 text-xs font-semibold text-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!targetSlotId || rescheduleMutation.isPending}
                onClick={() => rescheduleMutation.mutate()}
                className="rounded-xl bg-[#FF5200] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E04800] disabled:opacity-50"
              >
                {rescheduleMutation.isPending ? 'Moving...' : 'Confirm Reschedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
