import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  MapPin,
  Star,
  Ticket,
  Utensils,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatInr } from '@shared/money';
import { addDaysToDateKey, formatDateShort, getDateKeyInTimezone } from '@shared/dates';
import type { DeliverySlot, MealPass, Order, Restaurant } from '@shared/types';
import {
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
} from '@/components/ui/Badges';

export default function StudentHomePage() {
  const { studentProfile } = useAuth();
  const tz = studentProfile?.campusTimezone ?? 'Asia/Kolkata';
  const tomorrowKey = addDaysToDateKey(getDateKeyInTimezone(new Date(), tz), 1);

  const restaurantsQuery = useQuery({
    queryKey: ['restaurants'],
    queryFn: () =>
      apiRequest<{ dataSourceLabel: string; restaurants: Restaurant[] }>('/api/restaurants'),
  });

  const bookingsQuery = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => apiRequest<{ bookings: Order[] }>('/api/me/bookings'),
  });

  const passesQuery = useQuery({
    queryKey: ['my-meal-passes'],
    queryFn: () => apiRequest<{ mealPasses: MealPass[] }>('/api/me/meal-passes'),
  });

  const slotsQuery = useQuery({
    queryKey: ['home-slots', studentProfile?.hostelId, tomorrowKey],
    queryFn: () =>
      apiRequest<{ slots: DeliverySlot[] }>(
        `/api/delivery-slots?hostelId=${studentProfile?.hostelId}&date=${tomorrowKey}`
      ),
    enabled: Boolean(studentProfile?.hostelId),
  });

  const upcomingOrders = (bookingsQuery.data?.bookings ?? []).filter(
    (o) => !['delivered', 'rejected', 'cancelled'].includes(o.status)
  );
  const activePass = (passesQuery.data?.mealPasses ?? []).find((p) => p.status === 'active');

  if (restaurantsQuery.isLoading) {
    return <LoadingState label="Loading your campus dining home..." />;
  }

  return (
    <div className="space-y-8">
      {/* Greeting & Context */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-zinc-500">
            <MapPin className="h-3.5 w-3.5 text-[#EA580C]" />
            <span>{studentProfile?.campusName}</span>
            <span>•</span>
            <span className="font-semibold text-zinc-800">{studentProfile?.hostelName}</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-zinc-900 sm:text-3xl">
            Hey {studentProfile?.fullName.split(' ')[0] ?? 'there'}, plan your next campus meal
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <ProvenanceBadge kind="demo" label="Demo restaurant data" />
        </div>
      </section>

      {/* Two Flagship Product Cards */}
      <section className="grid gap-4 md:grid-cols-2" aria-label="Core CampusBite products">
        <Link
          to="/student/campusslot"
          className="group relative flex flex-col justify-between overflow-hidden rounded-3xl bg-[#EA580C] p-6 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-7"
        >
          <div className="relative z-10">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur">
              <Clock className="h-3.5 w-3.5" />
              Scheduled Single Order
            </div>
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
              Book a CampusSlot
            </h2>
            <p className="mt-2 max-w-md text-sm text-orange-50">
              Lock in lunch or dinner for a guaranteed campus delivery window. See live demo slot
              counts and coordinate directly with restaurant prep.
            </p>
          </div>
          <div className="relative z-10 mt-6 flex items-center justify-between">
            <span className="text-xs font-medium text-orange-100">
              Tomorrow: {formatDateShort(tomorrowKey)} • 4 windows open
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#C2410C] transition group-hover:bg-orange-50">
              Book Slot <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="pointer-events-none absolute -right-10 -bottom-10 h-44 w-44 rounded-full bg-white/10" />
        </Link>

        <Link
          to="/student/meal-pass"
          className="group relative flex flex-col justify-between overflow-hidden rounded-3xl bg-zinc-900 p-6 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-7"
        >
          <div className="relative z-10">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
              <Ticket className="h-3.5 w-3.5 text-amber-400" />
              5-Day or 7-Day Recurring Plan
            </div>
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
              Exam Week Meal Pass
            </h2>
            <p className="mt-2 max-w-md text-sm text-zinc-300">
              Prepay lunch, dinner, or both for exam week. Auto-generate your meal calendar and
              skip or reschedule eligible meals before the 2-hour cutoff.
            </p>
          </div>
          <div className="relative z-10 mt-6 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">
              Starting from <strong className="text-white tabular-nums">{formatInr(54900)}</strong> (Demo)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 transition group-hover:bg-amber-300">
              Choose Plan <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#EA580C]/20" />
        </Link>
      </section>

      {/* Upcoming Order + Active Meal Pass Snapshot */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#EAE4DC] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-zinc-900">Upcoming Scheduled Orders</h3>
            <Link to="/student/orders" className="text-xs font-semibold text-[#EA580C] hover:underline">
              View all
            </Link>
          </div>
          {upcomingOrders.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">
              No upcoming CampusSlot orders yet. Book your next delivery window above!
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcomingOrders.slice(0, 2).map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#F1ECE4] bg-[#FAF8F5] p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-zinc-900 tabular-nums">
                        {order.bookingRef}
                      </span>
                      <span className="truncate text-sm font-semibold text-zinc-800">
                        {order.restaurantName}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-500">
                      {order.slotServiceDate} • {order.slotLabel} • {order.hostelName}
                    </div>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#EAE4DC] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-zinc-900">Active Meal Pass</h3>
            <Link to="/student/calendar" className="text-xs font-semibold text-[#EA580C] hover:underline">
              Open calendar
            </Link>
          </div>
          {activePass ? (
            <div className="rounded-xl border border-[#F1ECE4] bg-[#FAF8F5] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                      {activePass.passCode}
                    </span>
                    <span className="text-sm font-bold text-zinc-900">
                      {activePass.planDays}-Day {activePass.mealSelection.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    {activePass.restaurantName} • {activePass.startDate} to {activePass.endDate}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold text-[#EA580C] tabular-nums">
                    {activePass.remainingEntitlements}
                  </div>
                  <div className="text-[11px] font-medium text-zinc-500">meals left</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#EAE4DC] pt-3 text-xs text-zinc-600">
                <span>Skipped: {activePass.skippedCount} (history kept)</span>
                <Link
                  to="/student/calendar"
                  className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline"
                >
                  <CalendarDays className="h-3.5 w-3.5" /> Manage schedule
                </Link>
              </div>
            </div>
          ) : (
            <p className="py-4 text-sm text-zinc-500">
              No active Exam Week Meal Pass. Choose a 5-day or 7-day plan to automate your meals.
            </p>
          )}
        </div>
      </section>

      {/* Tomorrow Delivery Window Availability */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">
              Tomorrow&apos;s Delivery Windows at {studentProfile?.hostelName}
            </h3>
            <p className="text-xs text-zinc-500">
              {formatDateShort(tomorrowKey)} • Counts include persisted CampusSlot &amp; Meal Pass reservations
            </p>
          </div>
          <ProvenanceBadge kind="demo" label="Demo slot counts" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(slotsQuery.data?.slots ?? []).map((slot) => {
            const pct = Math.min(100, Math.round((slot.reservedCount / slot.capacity) * 100));
            return (
              <Link
                key={slot.id}
                to="/student/campusslot"
                className="rounded-2xl border border-[#EAE4DC] bg-white p-4 transition hover:border-[#EA580C]/50"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#C2410C] uppercase">{slot.mealPeriod}</span>
                  <span className={slot.status === 'full' ? 'text-rose-600' : 'text-emerald-700'}>
                    {slot.status === 'full' ? 'Full' : `${slot.remainingCapacity} left`}
                  </span>
                </div>
                <div className="mt-1 text-base font-bold text-zinc-900 tabular-nums">
                  {slot.label}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#F1ECE4]">
                  <div
                    className={`h-full rounded-full ${slot.status === 'full' ? 'bg-rose-500' : 'bg-[#EA580C]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-zinc-500 tabular-nums">
                  {slot.reservedCount} / {slot.capacity} booked (demo count)
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Restaurant Discovery */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils className="h-4 w-4 text-[#EA580C]" />
            <h3 className="text-lg font-bold text-zinc-900">Campus Restaurants</h3>
          </div>
          <span className="text-xs text-zinc-500">Demo partner catalog — ready for future Swiggy MCP binding</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(restaurantsQuery.data?.restaurants ?? []).map((r) => (
            <Link
              key={r.id}
              to={`/student/campusslot?restaurant=${r.id}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#EAE4DC] bg-white transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div
                className="flex h-24 items-end justify-between p-4 text-white"
                style={{
                  background: `linear-gradient(135deg, ${r.imageAccent}, ${r.imageAccent}CC)`,
                }}
              >
                <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-semibold uppercase backdrop-blur">
                  Demo data
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-zinc-900 tabular-nums">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {r.rating.toFixed(1)}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h4 className="font-bold text-zinc-900 group-hover:text-[#EA580C]">{r.name}</h4>
                <p className="mt-0.5 text-xs font-medium text-zinc-500">{r.cuisine}</p>
                <p className="mt-2 line-clamp-2 flex-1 text-xs text-zinc-600">{r.description}</p>
                <div className="mt-3 flex items-center justify-between border-t border-[#F1ECE4] pt-2.5 text-[11px] text-zinc-500">
                  <span>Prep ~{r.prepTimeMinutes}m</span>
                  <span className="font-semibold text-[#C2410C]">Browse menu →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
