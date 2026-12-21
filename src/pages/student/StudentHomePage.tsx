import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, ChevronRight, Clock, Ticket } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { getRestaurantImage } from '@/lib/foodImages';
import { formatInr } from '@shared/money';
import { addDaysToDateKey, formatDateShort, getDateKeyInTimezone } from '@shared/dates';
import type { DeliverySlot, MealPass, Order, Restaurant } from '@shared/types';
import {
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
  RatingBadge,
} from '@/components/ui/Badges';

const MIND_CATEGORIES = [
  { label: 'Thalis', query: 'Thalis', image: '/images/rest-campus-spice.jpg' },
  { label: 'Rice Bowls', query: 'Bowls', image: '/images/rest-bowl-republic.jpg' },
  { label: 'Dosas', query: 'South Indian', image: '/images/rest-dakshin-express.jpg' },
  { label: 'Kathi Rolls', query: 'Rolls', image: '/images/rest-wrap-stack.jpg' },
  { label: 'North Indian', query: 'North Indian', image: '/images/rest-campus-spice.jpg' },
  { label: 'Asian Bowls', query: 'Asian', image: '/images/rest-bowl-republic.jpg' },
];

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
    return <LoadingState label="Finding campus restaurants..." />;
  }

  return (
    <div className="space-y-9">
      {/* Three Flagship Services: CampusSlot, Exam Meal Pass, and TIFFIN WALA */}
      <section className="grid gap-4 md:grid-cols-2" aria-label="Core CampusBite services">
        <Link
          to="/student/campusslot"
          data-guide="hero-campusslot"
          className="sw-card-shadow group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[22px] border border-[#E9E9EB] bg-white p-6 transition hover:-translate-y-0.5 hover:border-[#FF5200]/40"
        >
          <div className="relative z-10 max-w-[64%]">
            <h2 className="font-display text-[26px] font-extrabold leading-tight tracking-tight text-[#02060C]">
              CAMPUSSLOT
            </h2>
            <p className="mt-0.5 text-[14px] font-semibold text-[#686B78]">
              Book a future hostel delivery window
            </p>
            <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#FFF3EC] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#FF5200]">
              ₹15 DROP • LIVE DEMO COUNTS
            </div>
          </div>
          <div className="relative z-10 mt-5 flex items-center gap-2 text-[13px] font-extrabold text-[#FF5200]">
            <span>Book a slot now</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF5200] text-white transition group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <img
            src="/images/hero-campusslot.jpg"
            alt="CampusSlot meal box"
            className="pointer-events-none absolute -right-5 -bottom-5 h-36 w-36 rounded-full object-cover shadow-sm sm:h-40 sm:w-40"
          />
        </Link>

        <Link
          to="/student/meal-pass"
          data-guide="hero-mealpass"
          className="sw-card-shadow group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[22px] border border-[#E9E9EB] bg-white p-6 transition hover:-translate-y-0.5 hover:border-[#1BA672]/40"
        >
          <div className="relative z-10 max-w-[64%]">
            <h2 className="font-display text-[26px] font-extrabold leading-tight tracking-tight text-[#02060C]">
              EXAM MEAL PASS
            </h2>
            <p className="mt-0.5 text-[14px] font-semibold text-[#686B78]">
              5 or 7-day lunch &amp; dinner calendar
            </p>
            <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#E8F7F0] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#1BA672]">
              FROM {formatInr(54900)} • 2H SKIP CUTOFF
            </div>
          </div>
          <div className="relative z-10 mt-5 flex items-center gap-2 text-[13px] font-extrabold text-[#FF5200]">
            <span>Choose a plan</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF5200] text-white transition group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <img
            src="/images/hero-mealpass.jpg"
            alt="Exam Week Meal Pass"
            className="pointer-events-none absolute -right-5 -bottom-5 h-36 w-36 rounded-full object-cover shadow-sm sm:h-40 sm:w-40"
          />
        </Link>
      </section>

      {/* Featured Third Offering: TIFFIN WALA — Your Everyday Ghar Ka Khana */}
      <section data-guide="hero-tiffin" className="overflow-hidden rounded-[24px] bg-[#FF5200] text-white shadow-sm">
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider backdrop-blur">
              NEW PROPOSED SERVICE • VERIFIED TIFFIN UNCLES
            </div>
            <h2 className="font-display text-[28px] leading-tight font-extrabold sm:text-[36px]">
              Your Everyday Ghar Ka Khana
            </h2>
            <p className="mt-2 max-w-xl text-[14px] font-medium text-white/90 sm:text-[15px]">
              Discover trusted local tiffin providers, subscribe to daily, weekly, or monthly
              homemade meals, track reusable steel dabbas with TiffinLoop, and save with Group
              Tiffin.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[12px] font-bold">
              <span className="rounded-lg bg-white/15 px-3 py-1.5">From ₹45/meal (demo)</span>
              <span className="rounded-lg bg-white/15 px-3 py-1.5">Tiffin Score / 100</span>
              <span className="rounded-lg bg-white/15 px-3 py-1.5">TiffinLoop Steel Dabba</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
        <Link
          to="/student/tiffin/explore"
          data-guide="tiffin-explore-cta"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-3 text-[13px] font-extrabold text-[#FF5200] shadow-xs transition hover:bg-orange-50"
        >
                Explore Tiffin Providers <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/student/tiffin/trial"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#02060C] px-5 py-3 text-[13px] font-extrabold text-white transition hover:bg-black/85"
              >
                Try Your First Tiffin
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-[20px] shadow-lg">
              <img
                src="/images/tiffin-hero.jpg"
                alt="Homemade stainless-steel Indian tiffin box"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="absolute right-3 bottom-3 rounded-xl bg-white/95 px-3 py-2 text-[#02060C] shadow">
                <div className="text-[10px] font-bold uppercase text-[#686B78]">Demo Campus Pilot</div>
                <div className="text-[13px] font-extrabold text-[#1BA672]">4 Verified Tiffin Uncles</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* "What's on your mind?" circular food strip */}
      <section className="border-b border-[#E9E9EB] pb-8">
        <h2 className="mb-5 font-display text-[22px] font-extrabold text-[#02060C]">
          What&apos;s on your mind?
        </h2>
        <div className="no-scrollbar flex gap-6 overflow-x-auto pb-1">
          {MIND_CATEGORIES.map((cat) => (
            <Link
              key={cat.label}
              to={`/student/campusslot?q=${encodeURIComponent(cat.query)}`}
              className="group flex shrink-0 flex-col items-center gap-2.5"
            >
              <div className="h-[104px] w-[104px] overflow-hidden rounded-full bg-[#F2F2F3] shadow-xs transition group-hover:scale-105">
                <img
                  src={cat.image}
                  alt={cat.label}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="text-[14px] font-bold text-[#3D4152] group-hover:text-[#FF5200]">
                {cat.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Tomorrow Delivery Slots Row */}
      <section className="border-b border-[#E9E9EB] pb-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[22px] font-extrabold text-[#02060C]">
              Open CampusSlots for {studentProfile?.hostelName.split('—')[0].trim()}
            </h2>
            <p className="text-[13px] font-medium text-[#686B78]">
              {formatDateShort(tomorrowKey)} • Real-time counts from shared bookings (demo data)
            </p>
          </div>
          <ProvenanceBadge kind="demo" label="Demo slot counts" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(slotsQuery.data?.slots ?? []).map((slot) => {
            const pct = Math.min(100, Math.round((slot.reservedCount / slot.capacity) * 100));
            const isFull = slot.status === 'full';
            return (
              <Link
                key={slot.id}
                to="/student/campusslot"
                className="group rounded-2xl border border-[#E9E9EB] bg-white p-4 transition hover:border-[#FF5200]"
              >
                <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide">
                  <span className="flex items-center gap-1 text-[#FF5200]">
                    <Clock className="h-3.5 w-3.5" /> {slot.mealPeriod}
                  </span>
                  <span className={isFull ? 'text-[#E43B4F]' : 'text-[#1BA672]'}>
                    {isFull ? 'FULL' : `${slot.remainingCapacity} LEFT`}
                  </span>
                </div>
                <div className="mt-1.5 text-[16px] font-extrabold text-[#02060C] tabular-nums">
                  {slot.label}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#F2F2F3]">
                  <div
                    className={`h-full rounded-full ${isFull ? 'bg-[#E43B4F]' : 'bg-[#1BA672]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] font-semibold text-[#686B78] tabular-nums">
                  {slot.reservedCount} / {slot.capacity} booked (demo)
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Swiggy-style Restaurant Grid with full-bleed food photos */}
      <section className="border-b border-[#E9E9EB] pb-9">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[22px] font-extrabold text-[#02060C]">
            Top campus kitchens near {studentProfile?.hostelName.split('—')[0].trim()}
          </h2>
          <ProvenanceBadge kind="demo" label="Demo restaurant data" />
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {(restaurantsQuery.data?.restaurants ?? []).map((r, idx) => (
            <Link
              key={r.id}
              to={`/student/campusslot?restaurant=${r.id}`}
              className="group block transition duration-150 hover:scale-[0.98]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[16px] bg-[#F2F2F3]">
                <img
                  src={getRestaurantImage(r.id)}
                  alt={r.name}
                  className="h-full w-full object-cover"
                />
                <div className="sw-photo-overlay absolute inset-0" />
                <div className="absolute right-3 bottom-2.5 left-3 flex items-end justify-between">
                  <span className="font-display text-[17px] font-black uppercase tracking-tight text-white drop-shadow">
                    {idx % 2 === 0 ? 'SLOTS OPEN' : 'PASS ELIGIBLE'}
                  </span>
                </div>
              </div>
              <div className="mt-3 space-y-0.5 px-1">
                <h3 className="truncate text-[17px] font-bold text-[#02060C] group-hover:text-[#FF5200]">
                  {r.name}
                </h3>
                <div className="flex items-center gap-1.5 text-[14px] font-bold text-[#02060C]">
                  <RatingBadge rating={r.rating} />
                  <span>•</span>
                  <span className="tabular-nums">{r.prepTimeMinutes}–{r.prepTimeMinutes + 8} mins</span>
                </div>
                <p className="truncate text-[13px] font-medium text-[#686B78]">{r.cuisine}</p>
                <p className="truncate text-[13px] text-[#686B78]">{r.pickupLocation}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Compact Upcoming Order + Active Meal Pass Strip */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold text-[#02060C]">Your Upcoming Orders</h3>
            <Link
              to="/student/orders"
              className="inline-flex items-center text-[13px] font-bold text-[#FF5200] hover:underline"
            >
              See all <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          {upcomingOrders.length === 0 ? (
            <p className="py-3 text-[13px] text-[#686B78]">
              No active bookings right now. Pick a kitchen above to reserve a slot.
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcomingOrders.slice(0, 2).map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#F2F2F3] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-extrabold text-[#02060C] tabular-nums">
                        {order.bookingRef}
                      </span>
                      <span className="truncate text-[14px] font-bold text-[#02060C]">
                        {order.restaurantName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-[#686B78]">
                      {order.slotServiceDate} • {order.slotLabel} • {order.hostelName}
                    </p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold text-[#02060C]">Active Meal Pass</h3>
            <Link
              to="/student/calendar"
              className="inline-flex items-center text-[13px] font-bold text-[#FF5200] hover:underline"
            >
              Calendar <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          {activePass ? (
            <div className="flex items-center justify-between gap-4 rounded-xl bg-[#F2F2F3] p-4">
              <div>
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-[#FF5200]" />
                  <span className="text-[13px] font-extrabold text-[#02060C] tabular-nums">
                    {activePass.passCode}
                  </span>
                  <span className="rounded bg-[#E8F7F0] px-2 py-0.5 text-[10px] font-extrabold text-[#1BA672] uppercase">
                    Active
                  </span>
                </div>
                <div className="mt-1 text-[14px] font-bold text-[#02060C]">
                  {activePass.planDays}-Day {activePass.mealSelection.toUpperCase()} • {activePass.restaurantName}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#686B78]">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {activePass.startDate} to {activePass.endDate} • {activePass.skippedCount} skipped
                </div>
              </div>
              <div className="text-right">
                <div className="text-[28px] font-black leading-none text-[#1BA672] tabular-nums">
                  {activePass.remainingEntitlements}
                </div>
                <div className="mt-1 text-[10px] font-bold uppercase text-[#686B78]">left</div>
              </div>
            </div>
          ) : (
            <p className="py-3 text-[13px] text-[#686B78]">
              No active pass yet. Save exam-week effort with a 5-day or 7-day meal schedule.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
