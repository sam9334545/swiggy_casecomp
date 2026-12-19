import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { apiRequest, ApiClientError, createIdempotencyKey } from '@/lib/api';
import { formatInr } from '@shared/money';
import { addDaysToDateKey, formatDateShort, formatDateTimeInTz, getDateKeyInTimezone } from '@shared/dates';
import type { DeliverySlot, Hostel, MenuItem, Order, Restaurant } from '@shared/types';
import {
  ErrorCallout,
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
} from '@/components/ui/Badges';

interface QuoteResponse {
  restaurant: { id: string; name: string; pickupLocation: string };
  hostel: { id: string; name: string };
  slot: { id: string; label: string; serviceDate: string; capacity: number; reservedCount: number; remainingCapacity: number; provenance: string };
  items: Array<{ menuItemId: string; name: string; unitPriceMinor: number; quantity: number; itemTotalMinor: number }>;
  subtotalMinor: number;
  taxesMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  totalMinor: number;
  gstRatePercent: number;
  releaseAt: string;
}

export default function CampusSlotPage() {
  const { studentProfile } = useAuth();
  const cart = useCart();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const tz = studentProfile?.campusTimezone ?? 'Asia/Kolkata';

  const todayKey = getDateKeyInTimezone(new Date(), tz);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    searchParams.get('restaurant') || cart.restaurantId || 'rest-campus-spice'
  );
  const [selectedHostelId, setSelectedHostelId] = useState<string>(
    studentProfile?.hostelId || 'hostel-b'
  );
  const [selectedDate, setSelectedDate] = useState<string>(tomorrowKey);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [instructions, setInstructions] = useState('');
  const [simulatePayFail, setSimulatePayFail] = useState(false);
  const [simulateTimeout, setSimulateTimeout] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('slot'));
  const [bookingError, setBookingError] = useState<{ message: string; nextStep?: string } | null>(null);
  const [confirmed, setConfirmed] = useState<{ order: Order; providerMessage: string } | null>(null);

  useEffect(() => {
    if (studentProfile?.hostelId) {
      setSelectedHostelId((prev) => prev || studentProfile.hostelId);
    }
  }, [studentProfile?.hostelId]);

  const restaurantsQuery = useQuery({
    queryKey: ['restaurants', searchQuery],
    queryFn: () =>
      apiRequest<{ restaurants: Restaurant[] }>(
        `/api/restaurants${searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ''}`
      ),
  });

  const menuQuery = useQuery({
    queryKey: ['menu', selectedRestaurantId],
    queryFn: () =>
      apiRequest<{ restaurant: Restaurant; items: MenuItem[] }>(
        `/api/restaurants/${selectedRestaurantId}/menu`
      ),
    enabled: Boolean(selectedRestaurantId),
  });

  const hostelsQuery = useQuery({
    queryKey: ['hostels', studentProfile?.campusId],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>(
        `/api/campuses/${studentProfile?.campusId || 'campus-nitjsr'}/delivery-points`
      ),
  });

  const slotsQuery = useQuery({
    queryKey: ['slots', selectedHostelId, selectedDate],
    queryFn: () =>
      apiRequest<{ slots: DeliverySlot[] }>(
        `/api/delivery-slots?hostelId=${selectedHostelId}&date=${selectedDate}`
      ),
    enabled: Boolean(selectedHostelId && selectedDate),
  });

  const slots = useMemo(() => slotsQuery.data?.slots ?? [], [slotsQuery.data?.slots]);
  useEffect(() => {
    if (!slots.length) return;
    const stillValid = slots.some((s) => s.id === selectedSlotId && s.status === 'open');
    if (!stillValid) {
      const firstOpen = slots.find((s) => s.status === 'open');
      if (firstOpen) setSelectedSlotId(firstOpen.id);
    }
  }, [slots, selectedSlotId]);

  const cartReadyForQuote =
    cart.restaurantId === selectedRestaurantId && cart.items.length > 0 && Boolean(selectedSlotId);

  const quoteQuery = useQuery({
    queryKey: ['slot-quote', cart.restaurantId, selectedHostelId, selectedSlotId, cart.items],
    queryFn: () =>
      apiRequest<QuoteResponse>('/api/campus-slots/quote', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: cart.restaurantId,
          hostelId: selectedHostelId,
          deliverySlotId: selectedSlotId,
          items: cart.items.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity })),
        }),
      }),
    enabled: cartReadyForQuote,
    retry: false,
  });

  const bookMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ order: Order; providerMessage: string; replayed: boolean }>(
        '/api/campus-slots/bookings',
        {
          method: 'POST',
          idempotencyKey,
          body: JSON.stringify({
            restaurantId: cart.restaurantId,
            hostelId: selectedHostelId,
            deliverySlotId: selectedSlotId,
            items: cart.items.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity })),
            specialInstructions: instructions.trim() || undefined,
            simulatePaymentFailure: simulatePayFail,
            simulateProviderTimeout: simulateTimeout,
          }),
        }
      ),
    onSuccess: (data) => {
      setBookingError(null);
      setConfirmed({ order: data.order, providerMessage: data.providerMessage });
      cart.clearCart();
      setIdempotencyKey(createIdempotencyKey('slot'));
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
      void queryClient.invalidateQueries({ queryKey: ['home-slots'] });
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (err) => {
      const e = err as ApiClientError;
      setBookingError({ message: e.message, nextStep: e.nextStep });
      // Rotate idempotency key after explicit failure so user can safely retry
      setIdempotencyKey(createIdempotencyKey('slot'));
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
    },
  });

  const dateChoices = [0, 1, 2, 3].map((offset) => addDaysToDateKey(todayKey, offset));

  if (confirmed) {
    const isFailed = confirmed.order.status === 'provider_failed';
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-3xl border border-[#EAE4DC] bg-white p-7 text-center shadow-sm">
          <div
            className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
              isFailed ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <ProvenanceBadge
            kind={isFailed ? 'unavailable' : 'simulated'}
            label={isFailed ? 'Provider timeout exception' : 'Demo booking • Simulated release'}
          />
          <h1 className="mt-3 font-display text-2xl font-extrabold text-zinc-900">
            {isFailed ? 'Booking Saved — Action Needed' : 'CampusSlot Confirmed!'}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">{confirmed.providerMessage}</p>

          <div className="mt-6 rounded-2xl border border-[#EAE4DC] bg-[#FAF8F5] p-5 text-left text-sm">
            <div className="flex items-center justify-between border-b border-[#EAE4DC] pb-3">
              <div>
                <div className="text-xs text-zinc-500">Booking Reference</div>
                <div className="text-lg font-extrabold text-zinc-900 tabular-nums">
                  {confirmed.order.bookingRef}
                </div>
              </div>
              <OrderStatusBadge status={confirmed.order.status} />
            </div>
            <div className="mt-3 grid gap-2 text-xs text-zinc-700 sm:grid-cols-2">
              <div>
                <span className="text-zinc-500">Restaurant:</span>{' '}
                <strong className="text-zinc-900">{confirmed.order.restaurantName}</strong>
              </div>
              <div>
                <span className="text-zinc-500">Delivery Point:</span>{' '}
                <strong className="text-zinc-900">{confirmed.order.hostelName}</strong>
              </div>
              <div>
                <span className="text-zinc-500">Window:</span>{' '}
                <strong className="text-zinc-900">
                  {confirmed.order.slotServiceDate} • {confirmed.order.slotLabel}
                </strong>
              </div>
              <div>
                <span className="text-zinc-500">Total (Demo Payment):</span>{' '}
                <strong className="text-zinc-900 tabular-nums">
                  {formatInr(confirmed.order.totalMinor)}
                </strong>
              </div>
            </div>
            <div className="mt-3 border-t border-[#EAE4DC] pt-3 text-xs text-zinc-600">
              {confirmed.order.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.quantity}× {it.itemNameSnapshot}
                  </span>
                  <span className="tabular-nums">{formatInr(it.itemTotalMinor)}</span>
                </div>
              ))}
            </div>
            {confirmed.order.releaseAt && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                Simulated scheduled release target:{' '}
                <strong>{formatDateTimeInTz(confirmed.order.releaseAt, tz)} IST</strong>. This same
                order is now visible in Restaurant Partner &amp; Operations dashboards.
              </p>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/student/orders"
              className="rounded-xl bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C]"
            >
              Track Order
            </Link>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="rounded-xl border border-[#DDD5CA] bg-white px-5 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-[#FAF8F5]"
            >
              Book Another Slot
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-zinc-900 sm:text-3xl">
            Book a CampusSlot
          </h1>
          <p className="text-sm text-zinc-600">
            Choose a restaurant, build your cart, and lock in a future hostel delivery window.
          </p>
        </div>
        <ProvenanceBadge kind="demo" label="Demo menus & slot counts" />
      </div>

      {/* Restaurant Selector + Search */}
      <div className="space-y-3">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search campus restaurants or cuisines..."
            className="w-full rounded-xl border border-[#EAE4DC] bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#EA580C]"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(restaurantsQuery.data?.restaurants ?? []).map((r) => {
            const active = selectedRestaurantId === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRestaurantId(r.id)}
                className={`shrink-0 rounded-2xl border px-4 py-2.5 text-left transition ${
                  active
                    ? 'border-[#EA580C] bg-[#FFF4ED] text-[#9A3412]'
                    : 'border-[#EAE4DC] bg-white text-zinc-700 hover:border-[#D6CEC3]'
                }`}
              >
                <div className="text-sm font-bold">{r.name}</div>
                <div className="text-[11px] opacity-80">{r.cuisine}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Menu */}
        <div className="space-y-4 lg:col-span-7">
          {menuQuery.isLoading ? (
            <LoadingState label="Loading restaurant menu..." />
          ) : (
            <div className="rounded-2xl border border-[#EAE4DC] bg-white p-5">
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#F1ECE4] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900">
                    {menuQuery.data?.restaurant.name}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Pickup: {menuQuery.data?.restaurant.pickupLocation} • Prep ~
                    {menuQuery.data?.restaurant.prepTimeMinutes} min
                  </p>
                </div>
                <ProvenanceBadge kind="demo" label="Demo menu" />
              </div>

              <div className="divide-y divide-[#F1ECE4]">
                {(menuQuery.data?.items ?? []).map((item) => {
                  const inCartQty =
                    cart.restaurantId === selectedRestaurantId
                      ? cart.items.find((i) => i.menuItemId === item.id)?.quantity ?? 0
                      : 0;
                  return (
                    <div key={item.id} className="flex items-start justify-between gap-4 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-zinc-900">{item.name}</span>
                          {item.dietaryTags.includes('veg') && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              VEG
                            </span>
                          )}
                          {item.dietaryTags.includes('non-veg') && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                              NON-VEG
                            </span>
                          )}
                          {!item.isAvailable && (
                            <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700">
                              UNAVAILABLE
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">{item.description}</p>
                        <div className="mt-1.5 text-sm font-bold text-zinc-900 tabular-nums">
                          {formatInr(item.priceMinor)}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {!item.isAvailable ? (
                          <button
                            type="button"
                            disabled
                            className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-400"
                          >
                            Sold out
                          </button>
                        ) : inCartQty > 0 ? (
                          <div className="flex items-center gap-2 rounded-lg border border-[#EA580C] bg-[#FFF4ED] px-2 py-1">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.name}`}
                              onClick={() => cart.updateQty(item.id, inCartQty - 1)}
                              className="text-[#C2410C]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[16px] text-center text-xs font-bold text-[#9A3412] tabular-nums">
                              {inCartQty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.name}`}
                              onClick={() => cart.updateQty(item.id, inCartQty + 1)}
                              className="text-[#C2410C]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => cart.addItem(menuQuery.data!.restaurant, item)}
                            className="rounded-lg border border-[#EA580C] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#C2410C] transition hover:bg-[#EA580C] hover:text-white"
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Slot Selection & Checkout Summary */}
        <div className="space-y-4 lg:col-span-5">
          <div className="sticky top-20 space-y-4 rounded-2xl border border-[#EAE4DC] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
                <ShoppingBag className="h-4 w-4 text-[#EA580C]" />
                Slot &amp; Order Review
              </h2>
              {cart.items.length > 0 && (
                <button
                  type="button"
                  onClick={cart.clearCart}
                  className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            {/* Hostel & Date */}
            <div className="space-y-3 rounded-xl bg-[#FAF8F5] p-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-zinc-700" htmlFor="slot-hostel">
                  <MapPin className="h-3.5 w-3.5 text-[#EA580C]" /> Hostel Delivery Point
                </label>
                <select
                  id="slot-hostel"
                  value={selectedHostelId}
                  onChange={(e) => setSelectedHostelId(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD5CA] bg-white px-3 py-2 text-xs font-medium outline-none focus:border-[#EA580C]"
                >
                  {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1 text-xs font-semibold text-zinc-700">Delivery Date</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {dateChoices.map((dk) => (
                    <button
                      key={dk}
                      type="button"
                      onClick={() => setSelectedDate(dk)}
                      className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition ${
                        selectedDate === dk
                          ? 'border-[#EA580C] bg-[#EA580C] text-white'
                          : 'border-[#EAE4DC] bg-white text-zinc-700 hover:border-[#D6CEC3]'
                      }`}
                    >
                      {dk === todayKey ? 'Today' : dk === tomorrowKey ? 'Tomorrow' : formatDateShort(dk).split(',')[0]}
                      <div className="text-[10px] font-normal opacity-80">{dk.slice(5)}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-zinc-700">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#EA580C]" /> Choose Delivery Window
                  </span>
                  <span className="text-[10px] font-medium text-amber-800">Demo count</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {slots.map((slot) => {
                    const isFull = slot.status !== 'open' || slot.remainingCapacity <= 0;
                    const active = selectedSlotId === slot.id;
                    const pct = Math.min(100, Math.round((slot.reservedCount / slot.capacity) * 100));
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={isFull}
                        onClick={() => setSelectedSlotId(slot.id)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          isFull
                            ? 'cursor-not-allowed border-zinc-200 bg-zinc-100 text-zinc-400'
                            : active
                            ? 'border-[#EA580C] bg-[#FFF4ED] text-zinc-900 ring-1 ring-[#EA580C]'
                            : 'border-[#EAE4DC] bg-white text-zinc-800 hover:border-[#EA580C]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase">
                          <span>{slot.mealPeriod}</span>
                          <span className={isFull ? 'text-rose-600' : 'text-emerald-700'}>
                            {isFull ? 'FULL' : `${slot.remainingCapacity} open`}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-bold tabular-nums">{slot.label}</div>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-200">
                          <div
                            className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-[#EA580C]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[10px] text-zinc-500 tabular-nums">
                          {slot.reservedCount}/{slot.capacity} booked (demo)
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Cart Items & Totals */}
            {cart.items.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-500">
                Add at least one item from the menu to calculate your server-verified quote.
              </p>
            ) : cart.restaurantId !== selectedRestaurantId ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Your cart currently holds items from <strong>{cart.restaurantName}</strong>. Adding
                an item from {menuQuery.data?.restaurant.name} will start a fresh cart (single
                restaurant per CampusSlot).
              </div>
            ) : (
              <>
                <div className="space-y-1.5 text-xs">
                  {cart.items.map((it) => (
                    <div key={it.menuItemId} className="flex items-center justify-between">
                      <span className="text-zinc-700">
                        {it.quantity}× {it.name}
                      </span>
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {formatInr(it.unitPriceMinor * it.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {quoteQuery.data && (
                  <div className="space-y-1 border-t border-[#F1ECE4] pt-3 text-xs text-zinc-600">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.subtotalMinor)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST ({quoteQuery.data.gstRatePercent}%)</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.taxesMinor)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Campus Delivery Fee (Demo)</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.deliveryFeeMinor)}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#F1ECE4] pt-2 text-sm font-extrabold text-zinc-900">
                      <span>Total Payable (Demo)</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.totalMinor)}</span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="slot-notes">
                    Special Instructions (optional)
                  </label>
                  <input
                    id="slot-notes"
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g., Call on arrival, less spicy"
                    className="w-full rounded-lg border border-[#DDD5CA] px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                  />
                </div>

                {/* Transparent Demo Failure Controls for Edge-Case Verification */}
                <details className="rounded-xl border border-dashed border-[#D6CEC3] bg-[#FAF8F5] px-3 py-2 text-[11px] text-zinc-600">
                  <summary className="cursor-pointer font-semibold text-zinc-700">
                    QA / Demo exception toggles
                  </summary>
                  <div className="mt-2 space-y-1.5">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={simulatePayFail}
                        onChange={(e) => setSimulatePayFail(e.target.checked)}
                      />
                      Simulate demo payment failure
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={simulateTimeout}
                        onChange={(e) => setSimulateTimeout(e.target.checked)}
                      />
                      Simulate provider timeout after booking
                    </label>
                  </div>
                </details>

                {bookingError && (
                  <ErrorCallout message={bookingError.message} nextStep={bookingError.nextStep} />
                )}
                {quoteQuery.error && (
                  <ErrorCallout message={(quoteQuery.error as ApiClientError).message} />
                )}

                <button
                  type="button"
                  disabled={bookMutation.isPending || !quoteQuery.data}
                  onClick={() => bookMutation.mutate()}
                  className="w-full rounded-xl bg-[#EA580C] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#C2410C] disabled:opacity-50"
                >
                  {bookMutation.isPending
                    ? 'Confirming slot atomically...'
                    : `Confirm CampusSlot • ${quoteQuery.data ? formatInr(quoteQuery.data.totalMinor) : ''} (Demo Pay)`}
                </button>
                <p className="text-center text-[11px] text-zinc-500">
                  Protected by transactional slot capacity check &amp; idempotency key.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
