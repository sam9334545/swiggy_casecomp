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
import { getCategoryImage, getRestaurantImage } from '@/lib/foodImages';
import { formatInr } from '@shared/money';
import { addDaysToDateKey, formatDateShort, formatDateTimeInTz, getDateKeyInTimezone } from '@shared/dates';
import type { DeliverySlot, Hostel, MenuItem, Order, Restaurant } from '@shared/types';
import {
  ErrorCallout,
  LoadingState,
  OrderStatusBadge,
  ProvenanceBadge,
  RatingBadge,
  VegIndicator,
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
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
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
      setIdempotencyKey(createIdempotencyKey('slot'));
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
    },
  });

  const dateChoices = [0, 1, 2, 3].map((offset) => addDaysToDateKey(todayKey, offset));

  if (confirmed) {
    const isFailed = confirmed.order.status === 'provider_failed';
    return (
      <div className="mx-auto max-w-2xl py-6">
        <div className="sw-card-shadow rounded-[24px] border border-[#E9E9EB] bg-white p-8 text-center">
          <div
            className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
              isFailed ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#E8F7F0] text-[#1BA672]'
            }`}
          >
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <ProvenanceBadge
            kind={isFailed ? 'unavailable' : 'simulated'}
            label={isFailed ? 'Provider timeout exception' : 'Demo booking • Simulated release'}
          />
          <h1 className="mt-3 font-display text-[26px] font-extrabold text-[#02060C]">
            {isFailed ? 'Booking Saved — Action Needed' : 'Order Placed Successfully!'}
          </h1>
          <p className="mt-1 text-[14px] text-[#686B78]">{confirmed.providerMessage}</p>

          <div className="mt-6 rounded-2xl bg-[#F2F2F3] p-5 text-left text-[13px]">
            <div className="flex items-center justify-between border-b border-[#D4D5D9] pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase text-[#686B78]">Booking Reference</div>
                <div className="text-[20px] font-black text-[#02060C] tabular-nums">
                  {confirmed.order.bookingRef}
                </div>
              </div>
              <OrderStatusBadge status={confirmed.order.status} />
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div>
                <span className="text-[#686B78]">Restaurant:</span>{' '}
                <strong className="text-[#02060C]">{confirmed.order.restaurantName}</strong>
              </div>
              <div>
                <span className="text-[#686B78]">Hostel:</span>{' '}
                <strong className="text-[#02060C]">{confirmed.order.hostelName}</strong>
              </div>
              <div>
                <span className="text-[#686B78]">Window:</span>{' '}
                <strong className="text-[#02060C]">
                  {confirmed.order.slotServiceDate} • {confirmed.order.slotLabel}
                </strong>
              </div>
              <div>
                <span className="text-[#686B78]">Paid (Demo):</span>{' '}
                <strong className="text-[#02060C] tabular-nums">
                  {formatInr(confirmed.order.totalMinor)}
                </strong>
              </div>
            </div>
            <div className="mt-3 border-t border-[#D4D5D9] pt-3 text-[#3D4152]">
              {confirmed.order.items.map((it) => (
                <div key={it.id} className="flex justify-between py-0.5 font-medium">
                  <span>
                    {it.quantity}× {it.itemNameSnapshot}
                  </span>
                  <span className="tabular-nums">{formatInr(it.itemTotalMinor)}</span>
                </div>
              ))}
            </div>
            {confirmed.order.releaseAt && (
              <p className="mt-3 rounded-lg bg-white px-3 py-2 text-[11px] text-[#3D4152]">
                Scheduled release target:{' '}
                <strong>{formatDateTimeInTz(confirmed.order.releaseAt, tz)} IST</strong> (simulated).
                Visible right now in Restaurant Partner &amp; Operations dashboards.
              </p>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/student/orders"
              data-guide="slot-track-btn"
              className="rounded-xl bg-[#FF5200] px-6 py-3 text-[14px] font-extrabold text-white hover:bg-[#E04800]"
            >
              Track Order
            </Link>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="rounded-xl border border-[#D4D5D9] bg-white px-6 py-3 text-[14px] font-bold text-[#02060C] hover:bg-[#F2F2F3]"
            >
              Order More
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Search & Restaurant Tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[#686B78]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for restaurants and food..."
            className="w-full rounded-xl border border-[#D4D5D9] bg-white py-2.5 pr-4 pl-10 text-[14px] font-medium outline-none focus:border-[#02060C]"
          />
        </div>
        <ProvenanceBadge kind="demo" label="Demo menus & slot counts" />
      </div>

      {/* Horizontal Kitchen Picker */}
      <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
        {(restaurantsQuery.data?.restaurants ?? []).map((r) => {
          const active = selectedRestaurantId === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRestaurantId(r.id)}
              className={`flex shrink-0 items-center gap-3 rounded-2xl border p-2 pr-4 text-left transition ${
                active
                  ? 'border-[#02060C] bg-[#02060C] text-white'
                  : 'border-[#E9E9EB] bg-white text-[#02060C] hover:border-[#02060C]/40'
              }`}
            >
              <img
                src={getRestaurantImage(r.id)}
                alt={r.name}
                className="h-10 w-10 rounded-xl object-cover"
              />
              <div>
                <div className="text-[13px] font-bold whitespace-nowrap">{r.name}</div>
                <div className={`text-[11px] ${active ? 'text-white/75' : 'text-[#686B78]'}`}>
                  {r.prepTimeMinutes} min prep
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Swiggy-style Restaurant Menu */}
        <div className="space-y-6 lg:col-span-7">
          {menuQuery.isLoading ? (
            <LoadingState label="Loading menu..." />
          ) : menuQuery.data ? (
            <>
              {/* Restaurant Info Header Card */}
              <div className="sw-card-shadow rounded-[22px] border border-[#E9E9EB] bg-white p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h1 className="font-display text-[24px] font-extrabold text-[#02060C]">
                      {menuQuery.data.restaurant.name}
                    </h1>
                    <p className="mt-0.5 text-[13px] font-medium text-[#686B78]">
                      {menuQuery.data.restaurant.cuisine}
                    </p>
                  </div>
                  <div className="flex flex-col items-end">
                    <RatingBadge rating={menuQuery.data.restaurant.rating} />
                    <span className="mt-1 text-[10px] font-bold uppercase text-[#686B78]">Demo rating</span>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[#E9E9EB] pt-3 text-[12px] font-semibold text-[#3D4152]">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#FF5200]" />
                    {menuQuery.data.restaurant.pickupLocation}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#1BA672]" />
                    {menuQuery.data.restaurant.prepTimeMinutes}–{menuQuery.data.restaurant.prepTimeMinutes + 8} mins prep
                  </span>
                </div>
              </div>

              {/* Menu Item List with Right-aligned Photo + Floating ADD button */}
              <div className="divide-y divide-[#E9E9EB]">
                {menuQuery.data.items.map((item, idx) => {
                  const isVeg = !item.dietaryTags.includes('non-veg');
                  const inCartQty =
                    cart.restaurantId === selectedRestaurantId
                      ? cart.items.find((i) => i.menuItemId === item.id)?.quantity ?? 0
                      : 0;
                  return (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-5 py-6 first:pt-2"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <VegIndicator isVeg={isVeg} />
                          {item.isPassEligible && (
                            <span className="rounded bg-[#E8F7F0] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1BA672] uppercase">
                              Pass Eligible
                            </span>
                          )}
                          {!item.isAvailable && (
                            <span className="rounded bg-[#F2F2F3] px-1.5 py-0.5 text-[10px] font-bold text-[#686B78] uppercase">
                              Sold Out
                            </span>
                          )}
                        </div>
                        <h3 className="text-[17px] font-bold text-[#02060C]">{item.name}</h3>
                        <div className="text-[15px] font-bold text-[#02060C] tabular-nums">
                          {formatInr(item.priceMinor)}
                        </div>
                        <p className="pt-1 text-[13px] leading-relaxed text-[#686B78]">
                          {item.description}
                        </p>
                      </div>

                      {/* Swiggy signature dish image + overlapping ADD button */}
                      <div className="relative h-[126px] w-[140px] shrink-0">
                        <img
                          src={getCategoryImage(item.category)}
                          alt={item.name}
                          className={`h-[114px] w-full rounded-[14px] object-cover ${
                            !item.isAvailable ? 'grayscale opacity-60' : ''
                          }`}
                        />
                        <div className="absolute inset-x-0 bottom-0 flex justify-center">
                          {!item.isAvailable ? (
                            <button
                              type="button"
                              disabled
                              className="sw-btn-add w-[108px] rounded-[10px] border border-[#D4D5D9] bg-[#F2F2F3] py-2 text-[12px] font-extrabold uppercase text-[#686B78]"
                            >
                              Next Window
                            </button>
                          ) : inCartQty > 0 ? (
                            <div className="sw-btn-add flex w-[108px] items-center justify-between rounded-[10px] border border-[#D4D5D9] bg-white px-2.5 py-1.5 text-[#1BA672]">
                              <button
                                type="button"
                                aria-label={`Decrease quantity of ${item.name}`}
                                onClick={() => cart.updateQty(item.id, inCartQty - 1)}
                                className="p-0.5 hover:bg-[#E8F7F0] rounded"
                              >
                                <Minus className="h-4 w-4" strokeWidth={2.8} />
                              </button>
                              <span className="text-[14px] font-extrabold tabular-nums">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity of ${item.name}`}
                                onClick={() => cart.updateQty(item.id, inCartQty + 1)}
                                className="p-0.5 hover:bg-[#E8F7F0] rounded"
                              >
                                <Plus className="h-4 w-4" strokeWidth={2.8} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-guide={idx === 0 ? 'slot-add-first' : undefined}
                              onClick={() => cart.addItem(menuQuery.data!.restaurant, item)}
                              className="sw-btn-add w-[108px] rounded-[10px] border border-[#D4D5D9] bg-white py-2 text-[14px] font-extrabold uppercase text-[#1BA672] transition hover:bg-[#F3FCF7]"
                            >
                              ADD
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>

        {/* Right: Clean Sticky Cart & CampusSlot Selector */}
        <div className="lg:col-span-5">
          <div className="sw-card-shadow sticky top-[88px] space-y-4 rounded-[22px] border border-[#E9E9EB] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E9E9EB] pb-3">
              <h2 className="flex items-center gap-2 text-[16px] font-extrabold text-[#02060C]">
                <ShoppingBag className="h-4 w-4 text-[#FF5200]" />
                CampusSlot Cart
              </h2>
              {cart.items.length > 0 && (
                <button
                  type="button"
                  onClick={cart.clearCart}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#686B78] hover:text-[#E43B4F]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </button>
              )}
            </div>

            {/* Hostel & Window Picker */}
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#686B78]" htmlFor="slot-hostel">
                  Delivery Hostel
                </label>
                <select
                  id="slot-hostel"
                  value={selectedHostelId}
                  onChange={(e) => setSelectedHostelId(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#02060C]"
                >
                  {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {dateChoices.map((dk) => (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => setSelectedDate(dk)}
                    className={`rounded-xl border py-2 text-[11px] font-bold transition ${
                      selectedDate === dk
                        ? 'border-[#02060C] bg-[#02060C] text-white'
                        : 'border-[#E9E9EB] bg-white text-[#3D4152] hover:border-[#02060C]/40'
                    }`}
                  >
                    {dk === todayKey ? 'Today' : dk === tomorrowKey ? 'Tmrw' : formatDateShort(dk).split(',')[0]}
                    <div className="text-[10px] font-normal opacity-75">{dk.slice(5)}</div>
                  </button>
                ))}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#686B78]">
                    Select Delivery Window
                  </span>
                  <span className="text-[10px] font-bold uppercase text-[#FF5200]">Demo count</span>
                </div>
                <div data-guide="slot-window-grid" className="grid grid-cols-2 gap-2">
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
                            ? 'cursor-not-allowed border-[#E9E9EB] bg-[#F2F2F3] text-[#93959F]'
                            : active
                            ? 'border-[#FF5200] bg-[#FFF3EC] text-[#02060C]'
                            : 'border-[#E9E9EB] bg-white text-[#02060C] hover:border-[#FF5200]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase">
                          <span>{slot.mealPeriod}</span>
                          <span className={isFull ? 'text-[#E43B4F]' : 'text-[#1BA672]'}>
                            {isFull ? 'FULL' : `${slot.remainingCapacity} open`}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[12px] font-extrabold tabular-nums">
                          {slot.label}
                        </div>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#E9E9EB]">
                          <div
                            className={`h-full rounded-full ${isFull ? 'bg-[#E43B4F]' : 'bg-[#1BA672]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[10px] font-medium text-[#686B78] tabular-nums">
                          {slot.reservedCount}/{slot.capacity} booked (demo)
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {cart.items.length === 0 ? (
              <div className="rounded-xl bg-[#F2F2F3] py-6 text-center text-[13px] font-medium text-[#686B78]">
                Click <strong>ADD</strong> on any dish to build your CampusSlot order.
              </div>
            ) : cart.restaurantId !== selectedRestaurantId ? (
              <div className="rounded-xl border border-[#FFD3BD] bg-[#FFF3EC] p-3 text-[12px] text-[#7A2700]">
                Your cart has items from <strong>{cart.restaurantName}</strong>. Adding from{' '}
                {menuQuery.data?.restaurant.name} starts a fresh single-restaurant cart.
              </div>
            ) : (
              <>
                <div className="space-y-2 border-t border-[#E9E9EB] pt-3 text-[13px]">
                  {cart.items.map((it) => (
                    <div key={it.menuItemId} className="flex items-center justify-between font-medium">
                      <span className="text-[#02060C]">
                        {it.quantity}× {it.name}
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatInr(it.unitPriceMinor * it.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {quoteQuery.data && (
                  <div className="space-y-1.5 border-t border-[#E9E9EB] pt-3 text-[12px] text-[#686B78]">
                    <div className="flex justify-between">
                      <span>Item Total</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.subtotalMinor)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery Fee (Demo)</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.deliveryFeeMinor)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST ({quoteQuery.data.gstRatePercent}%)</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.taxesMinor)}</span>
                    </div>
                    <div className="flex justify-between border-t border-dashed border-[#D4D5D9] pt-2.5 text-[15px] font-extrabold text-[#02060C]">
                      <span>TO PAY (Demo)</span>
                      <span className="tabular-nums">{formatInr(quoteQuery.data.totalMinor)}</span>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Any cooking / drop instructions? (optional)"
                  aria-label="Special instructions"
                  className="w-full rounded-xl bg-[#F2F2F3] px-3.5 py-2.5 text-[12px] outline-none focus:ring-1 focus:ring-[#02060C]"
                />

                <details className="rounded-xl border border-dashed border-[#D4D5D9] px-3 py-2 text-[11px] text-[#686B78]">
                  <summary className="cursor-pointer font-bold text-[#3D4152]">
                    QA demo exception toggles
                  </summary>
                  <div className="mt-2 space-y-1">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={simulatePayFail}
                        onChange={(e) => setSimulatePayFail(e.target.checked)}
                      />
                      Simulate payment failure
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={simulateTimeout}
                        onChange={(e) => setSimulateTimeout(e.target.checked)}
                      />
                      Simulate provider timeout
                    </label>
                  </div>
                </details>

                {bookingError && (
                  <ErrorCallout message={bookingError.message} nextStep={bookingError.nextStep} />
                )}

                <button
                  type="button"
                  data-guide="slot-confirm-btn"
                  disabled={bookMutation.isPending || !quoteQuery.data}
                  onClick={() => bookMutation.mutate()}
                  className="w-full rounded-xl bg-[#1BA672] py-3.5 text-[14px] font-extrabold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#158C60] disabled:opacity-50"
                >
                  {bookMutation.isPending
                    ? 'Confirming slot...'
                    : `Pay ${quoteQuery.data ? formatInr(quoteQuery.data.totalMinor) : ''} • Confirm Slot (Demo)`}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Swiggy-style floating green cart bar on mobile when items are added */}
      {cart.totalCount > 0 && cart.restaurantId === selectedRestaurantId && (
        <div className="fixed inset-x-3 bottom-[68px] z-30 flex items-center justify-between rounded-2xl bg-[#1BA672] px-4 py-3 text-white shadow-lg md:hidden">
          <div className="text-[13px] font-extrabold tabular-nums">
            {cart.totalCount} item{cart.totalCount > 1 ? 's' : ''} | {formatInr(cart.subtotalMinor)}
          </div>
          <button
            type="button"
            disabled={bookMutation.isPending || !quoteQuery.data}
            onClick={() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })}
            className="text-[12px] font-black uppercase tracking-wide"
          >
            Review Slot →
          </button>
        </div>
      )}
    </div>
  );
}
