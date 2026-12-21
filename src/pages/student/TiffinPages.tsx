import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  CalendarDays,
  CheckCircle2,
  Leaf,
  Pause,
  Play,
  Recycle,
  RefreshCw,
  Search,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiClientError, createIdempotencyKey } from '@/lib/api';
import { notifyGuideDone } from '@/lib/guide';
import { formatInr } from '@shared/money';
import { addDaysToDateKey, getDateKeyInTimezone } from '@shared/dates';
import {
  DAYS_OF_WEEK,
  type TiffinContainer,
  type TiffinDietPref,
  type TiffinGroup,
  type TiffinMealCombo,
  type TiffinPlanDuration,
  type TiffinProvider,
  type TiffinSubscription,
  type TiffinSubscriptionMeal,
  type TiffinTrialOrder,
  type TiffinWeeklyMenuItem,
} from '@shared/tiffin';
import type { Hostel } from '@shared/types';
import {
  EmptyState,
  ErrorCallout,
  LoadingState,
  ProvenanceBadge,
  VegIndicator,
} from '@/components/ui/Badges';

function TiffinSubNav({ active }: { active: string }) {
  const tabs = [
    { key: 'hub', to: '/student/tiffin', label: 'My Tiffin' },
    { key: 'explore', to: '/student/tiffin/explore', label: 'Tiffin Uncles' },
    { key: 'calendar', to: '/student/tiffin/calendar', label: 'Calendar' },
    { key: 'trial', to: '/student/tiffin/trial', label: 'First Bite' },
    { key: 'containers', to: '/student/tiffin/containers', label: 'TiffinLoop' },
    { key: 'groups', to: '/student/tiffin/groups', label: 'Group Tiffin' },
  ];
  return (
    <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto border-b border-[#E9E9EB] pb-3">
      {tabs.map((t) => (
        <Link
          key={t.key}
          to={t.to}
          data-guide={`tiffin-tab-${t.key}`}
          className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-bold transition ${
            active === t.key
              ? 'bg-[#FF5200] text-white'
              : 'bg-[#F2F2F3] text-[#3D4152] hover:bg-[#E9E9EB]'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

function TiffinScoreBadge({ provider }: { provider: TiffinProvider }) {
  if (provider.score.overallScore === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-[#F2F2F3] px-2.5 py-1 text-[11px] font-bold text-[#686B78]">
        New • Insufficient data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1BA672] px-2.5 py-1 text-[12px] font-extrabold text-white tabular-nums">
      <Award className="h-3.5 w-3.5" />
      {provider.score.overallScore}/100
    </span>
  );
}

// =============================
// 1. MY TIFFIN HUB (/student/tiffin)
// =============================
export function TiffinHubPage() {
  const subsQuery = useQuery({
    queryKey: ['tiffin-my-subs'],
    queryFn: () => apiRequest<{ subscriptions: TiffinSubscription[] }>('/api/tiffin/me/subscriptions'),
  });
  const providersQuery = useQuery({
    queryKey: ['tiffin-providers'],
    queryFn: () => apiRequest<{ providers: TiffinProvider[] }>('/api/tiffin/providers'),
  });
  const containersQuery = useQuery({
    queryKey: ['tiffin-my-containers'],
    queryFn: () =>
      apiRequest<{
        containers: TiffinContainer[];
        greenPoints: number;
        returnStreak: number;
      }>('/api/tiffin/me/containers'),
  });

  if (subsQuery.isLoading) return <LoadingState label="Loading Tiffin Wala..." />;

  const activeSub = (subsQuery.data?.subscriptions ?? []).find((s) =>
    ['active', 'paused'].includes(s.status)
  );
  const topProviders = (providersQuery.data?.providers ?? []).slice(0, 3);

  return (
    <div className="space-y-6">
      <TiffinSubNav active="hub" />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-extrabold text-[#02060C]">
            Tiffin Wala
          </h1>
          <p className="text-[14px] text-[#686B78]">
            Your everyday ghar-ka-khana, delivered on your schedule.
          </p>
        </div>
        <ProvenanceBadge kind="demo" label="Proposed Swiggy service • Demo data" />
      </div>

      {activeSub ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="sw-card-shadow rounded-[22px] border border-[#E9E9EB] bg-white p-6 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#02060C] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {activeSub.subscriptionCode}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      activeSub.status === 'active'
                        ? 'bg-[#E8F7F0] text-[#1BA672]'
                        : 'bg-[#FFF3EC] text-[#FF5200]'
                    }`}
                  >
                    {activeSub.status}
                  </span>
                </div>
                <h2 className="mt-2 text-[22px] font-extrabold text-[#02060C]">
                  {activeSub.providerName}
                </h2>
                <p className="text-[13px] text-[#686B78]">
                  {activeSub.duration.toUpperCase()} • {activeSub.mealCombo.replace('_', ' + ')} •{' '}
                  {activeSub.hostelName} ({activeSub.roomOrBlock})
                </p>
              </div>
              <Link
                to="/student/tiffin/calendar"
                className="rounded-xl bg-[#FF5200] px-4 py-2 text-[12px] font-extrabold text-white hover:bg-[#E04800]"
              >
                Manage Meals
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label="Total Meals" value={activeSub.totalMeals} />
              <StatTile label="Consumed" value={activeSub.consumedMeals} color="text-[#1BA672]" />
              <StatTile label="Skipped" value={activeSub.skippedMeals} color="text-[#686B78]" />
              <StatTile label="Remaining" value={activeSub.remainingMeals} color="text-[#FF5200]" />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E9E9EB] pt-3 text-[12px] text-[#686B78]">
              <span>
                Valid {activeSub.startDate} to {activeSub.endDate} •{' '}
                <strong className="text-[#02060C] tabular-nums">
                  {formatInr(activeSub.pricePerMealMinor)}/meal
                </strong>
              </span>
              <span>
                Total paid (demo):{' '}
                <strong className="text-[#02060C] tabular-nums">
                  {formatInr(activeSub.totalPaidMinor)}
                </strong>{' '}
                incl. {formatInr(activeSub.depositMinor)} deposit
              </span>
            </div>
          </div>

          <div className="sw-card-shadow flex flex-col justify-between rounded-[22px] border border-[#E9E9EB] bg-[#02060C] p-6 text-white lg:col-span-4">
            <div>
              <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-[#1BA672]">
                <Recycle className="h-4 w-4" /> TiffinLoop Rewards
              </div>
              <div className="mt-3 text-[34px] font-black tabular-nums leading-none">
                {containersQuery.data?.greenPoints ?? 0}
              </div>
              <div className="mt-1 text-[12px] text-white/70">Green Points earned (demo)</div>
              <p className="mt-3 text-[12px] text-white/80">
                Return streak: <strong>{containersQuery.data?.returnStreak ?? 0}</strong> timely
                steel dabba returns.
              </p>
            </div>
            <Link
              to="/student/tiffin/containers"
              className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-[12px] font-extrabold text-[#02060C] hover:bg-[#F2F2F3]"
            >
              Track Steel Tiffin <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="Start your everyday ghar-ka-khana habit"
          description="Explore verified local Tiffin Uncles or try a single First Bite trial meal before subscribing."
          action={
            <Link
              to="/student/tiffin/explore"
              className="rounded-xl bg-[#FF5200] px-5 py-2.5 text-sm font-bold text-white"
            >
              Explore Tiffin Uncles
            </Link>
          }
        />
      )}

      {/* Top Verified Tiffin Uncles */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-[20px] font-extrabold text-[#02060C]">
            Top Verified Tiffin Uncles
          </h2>
          <Link to="/student/tiffin/explore" className="text-[13px] font-bold text-[#FF5200] hover:underline">
            View all →
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {topProviders.map((p, idx) => (
            <ProviderCard key={p.id} provider={p} isFirst={idx === 0} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ProviderCard({ provider: p, isFirst = false }: { provider: TiffinProvider; isFirst?: boolean }) {
  const minPrice = Math.min(p.lunchPriceMinor, p.dinnerPriceMinor);
  return (
        <Link
          to={`/student/tiffin/provider/${p.id}`}
          data-guide={isFirst ? 'tiffin-provider-first' : undefined}
          className="sw-card-shadow group flex flex-col overflow-hidden rounded-[20px] border border-[#E9E9EB] bg-white transition hover:-translate-y-0.5 hover:border-[#FF5200]/50"
        >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F2F2F3]">
        <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
        <div className="sw-photo-overlay absolute inset-0" />
        <div className="absolute top-3 left-3 flex gap-1.5">
          {p.hygieneVerified && (
            <span className="inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-extrabold text-[#1BA672] shadow-xs">
              <ShieldCheck className="h-3 w-3" /> HYGIENE VERIFIED
            </span>
          )}
        </div>
        <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between">
          <span className="font-display text-[16px] font-black text-white">
            FROM {formatInr(minPrice)}/MEAL
          </span>
          <TiffinScoreBadge provider={p} />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-extrabold text-[#02060C] group-hover:text-[#FF5200]">
              {p.name}
            </h3>
            <p className="text-[12px] font-medium text-[#686B78]">
              {p.kitchenName} • {p.yearsExperience} yrs exp
            </p>
          </div>
          <VegIndicator isVeg={!p.dietTypes.includes('non_veg')} />
        </div>
        <p className="mt-2 line-clamp-2 flex-1 text-[12px] text-[#686B78]">{p.tagline}</p>
        <div className="mt-3 flex items-center justify-between border-t border-[#E9E9EB] pt-2.5 text-[11px] font-semibold text-[#3D4152]">
          <span>{p.serviceHostels.length} hostels served</span>
          <span className="font-extrabold text-[#FF5200]">View Menu &amp; Plan →</span>
        </div>
      </div>
    </Link>
  );
}

// =============================
// 2. EXPLORE PROVIDERS (/student/tiffin/explore)
// =============================
export function TiffinExplorePage() {
  const { studentProfile } = useAuth();
  const [q, setQ] = useState('');
  const [diet, setDiet] = useState('');
  const [mealType, setMealType] = useState('');
  const [sortBy, setSortBy] = useState<'score' | 'price_asc' | 'experience'>('score');
  const [hostelId, setHostelId] = useState('');

  const hostelsQuery = useQuery({
    queryKey: ['hostels', studentProfile?.campusId],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>(
        `/api/campuses/${studentProfile?.campusId || 'campus-nitjsr'}/delivery-points`
      ),
  });

  const providersQuery = useQuery({
    queryKey: ['tiffin-providers', q, diet, mealType, sortBy, hostelId],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (diet) qs.set('diet', diet);
      if (mealType) qs.set('mealType', mealType);
      if (hostelId) qs.set('hostelId', hostelId);
      qs.set('sortBy', sortBy);
      return apiRequest<{ providers: TiffinProvider[] }>(`/api/tiffin/providers?${qs.toString()}`);
    },
  });

  return (
    <div className="space-y-5">
      <TiffinSubNav active="explore" />

      <div>
        <h1 className="font-display text-[26px] font-extrabold text-[#02060C]">
          Verified Tiffin Uncles
        </h1>
        <p className="text-[13px] text-[#686B78]">
          Only operations-approved home kitchens appear here — ranked transparently by Tiffin Score.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5 rounded-2xl border border-[#E9E9EB] bg-white p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#686B78]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Tiffin Uncle, kitchen, locality..."
            className="w-full rounded-xl border border-[#D4D5D9] py-2 pr-3 pl-9 text-[13px] outline-none focus:border-[#02060C]"
          />
        </div>
        <select aria-label="Filter by hostel" value={hostelId} onChange={(e) => setHostelId(e.target.value)} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[12px] font-semibold">
          <option value="">All Hostels</option>
          {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
        <select aria-label="Filter by diet" value={diet} onChange={(e) => setDiet(e.target.value)} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[12px] font-semibold">
          <option value="">All Diets</option>
          <option value="veg">Vegetarian</option>
          <option value="non_veg">Non-Veg Available</option>
        </select>
        <select aria-label="Filter by meal type" value={mealType} onChange={(e) => setMealType(e.target.value)} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[12px] font-semibold">
          <option value="">All Meals</option>
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
        </select>
        <select aria-label="Sort providers" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'score' | 'price_asc' | 'experience')} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[12px] font-semibold">
          <option value="score">Sort: Tiffin Score</option>
          <option value="price_asc">Sort: Price (Low–High)</option>
          <option value="experience">Sort: Experience</option>
        </select>
      </div>

      {providersQuery.isLoading ? (
        <LoadingState label="Finding verified Tiffin Uncles..." />
      ) : (providersQuery.data?.providers ?? []).length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching Tiffin Uncles"
          description="Try clearing your filters to view approved home kitchens near campus."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(providersQuery.data?.providers ?? []).map((p, idx) => (
            <ProviderCard key={p.id} provider={p} isFirst={idx === 0} />
          ))}
        </div>
      )}
    </div>
  );
}

// =============================
// 3. PROVIDER DETAIL + SCORE + MENU + SUBSCRIBE
// =============================
export function TiffinProviderDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { studentProfile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const tz = studentProfile?.campusTimezone ?? 'Asia/Kolkata';

  const defaultStart = addDaysToDateKey(getDateKeyInTimezone(new Date(), tz), 1);
  const fromTrialId = searchParams.get('fromTrial');
  const groupId = searchParams.get('groupId');

  const [duration, setDuration] = useState<TiffinPlanDuration>('monthly');
  const [mealCombo, setMealCombo] = useState<TiffinMealCombo>('lunch_dinner');
  const [dietPref, setDietPref] = useState<TiffinDietPref>('veg');
  const [hostelId, setHostelId] = useState(studentProfile?.hostelId || 'hostel-b');
  const [roomOrBlock, setRoomOrBlock] = useState('Block 2, Room 214');
  const [startDate, setStartDate] = useState(defaultStart);
  const [includeContainer, setIncludeContainer] = useState(true);
  const [simulatePayFail, setSimulatePayFail] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey('twsub'));

  const detailQuery = useQuery({
    queryKey: ['tiffin-provider', id],
    queryFn: () =>
      apiRequest<{
        provider: TiffinProvider;
        weeklyMenu: TiffinWeeklyMenuItem[];
        reviews: Array<{ id: string; studentName: string; rating: number; comment: string; verifiedSourceType: string }>;
      }>(`/api/tiffin/providers/${id}`),
    enabled: Boolean(id),
  });

  const hostelsQuery = useQuery({
    queryKey: ['hostels', studentProfile?.campusId],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>(
        `/api/campuses/${studentProfile?.campusId || 'campus-nitjsr'}/delivery-points`
      ),
  });

  const quoteQuery = useQuery({
    queryKey: ['tiffin-quote', id, duration, mealCombo, dietPref, hostelId, startDate, includeContainer, fromTrialId, groupId],
    queryFn: () =>
      apiRequest<{
        totalMeals: number;
        pricePerMealMinor: number;
        subtotalMinor: number;
        discountPercent: number;
        discountMinor: number;
        depositMinor: number;
        totalPayableMinor: number;
        regularComparisonMinor: number;
        startDate: string;
        endDate: string;
        skipPolicy: string;
        depositPolicy: string;
      }>('/api/tiffin/subscriptions/quote', {
        method: 'POST',
        body: JSON.stringify({
          providerId: id,
          duration,
          mealCombo,
          dietPref,
          hostelId,
          startDate,
          includeReusableContainer: includeContainer,
          fromTrialId,
          groupId,
        }),
      }),
    enabled: Boolean(id && detailQuery.data),
    retry: false,
  });

  const subMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ subscription: TiffinSubscription }>('/api/tiffin/subscriptions', {
        method: 'POST',
        idempotencyKey: idemKey,
        body: JSON.stringify({
          providerId: id,
          duration,
          mealCombo,
          dietPref,
          hostelId,
          roomOrBlock,
          startDate,
          includeReusableContainer: includeContainer,
          fromTrialId,
          groupId,
          simulatePaymentFailure: simulatePayFail,
        }),
      }),
    onSuccess: () => {
      setErr(null);
      setIdemKey(createIdempotencyKey('twsub'));
      void queryClient.invalidateQueries({ queryKey: ['tiffin-my-subs'] });
      void queryClient.invalidateQueries({ queryKey: ['tiffin-my-containers'] });
      void queryClient.invalidateQueries({ queryKey: ['tiffin-my-trials'] });
      navigate('/student/tiffin/calendar');
    },
    onError: (e) => {
      setErr((e as ApiClientError).message);
      setIdemKey(createIdempotencyKey('twsub'));
    },
  });

  const trialMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ trial: TiffinTrialOrder }>('/api/tiffin/trials', {
        method: 'POST',
        body: JSON.stringify({
          providerId: id,
          mealType: 'lunch',
          serviceDate: defaultStart,
          hostelId,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tiffin-my-trials'] });
      navigate('/student/tiffin/trial');
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  if (detailQuery.isLoading) return <LoadingState label="Loading Tiffin Uncle profile..." />;
  if (detailQuery.error || !detailQuery.data) {
    return <ErrorCallout message={(detailQuery.error as ApiClientError)?.message || 'Provider not found.'} />;
  }

  const { provider, weeklyMenu, reviews } = detailQuery.data;
  const s = provider.score;
  const scoreBars = [
    { label: 'Food quality & feedback (30%)', val: s.foodQualityScore },
    { label: 'Hygiene & verification (25%)', val: s.hygieneScore },
    { label: 'Delivery consistency (20%)', val: s.deliveryConsistencyScore },
    { label: 'Meal accuracy (15%)', val: s.mealConsistencyScore },
    { label: 'Container return rate (10%)', val: s.containerReturnScore },
  ];

  const menuByDay = new Map<string, TiffinWeeklyMenuItem[]>();
  for (const m of weeklyMenu) {
    const arr = menuByDay.get(m.dayOfWeek) ?? [];
    arr.push(m);
    menuByDay.set(m.dayOfWeek, arr);
  }

  return (
    <div className="space-y-6">
      <TiffinSubNav active="explore" />

      {/* Hero Header */}
      <div className="sw-card-shadow overflow-hidden rounded-[24px] border border-[#E9E9EB] bg-white">
        <div className="grid gap-0 lg:grid-cols-12">
          <img
            src={provider.imageUrl}
            alt={provider.name}
            className="h-56 w-full object-cover lg:col-span-5 lg:h-full"
          />
          <div className="p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <TiffinScoreBadge provider={provider} />
              {provider.hygieneVerified ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#E8F7F0] px-2 py-0.5 text-[11px] font-bold text-[#1BA672]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Hygiene Verified
                </span>
              ) : (
                <span className="rounded-md bg-[#F2F2F3] px-2 py-0.5 text-[11px] font-bold text-[#686B78]">
                  Hygiene inspection pending
                </span>
              )}
              <ProvenanceBadge kind="demo" />
            </div>
            <h1 className="mt-2 font-display text-[28px] font-extrabold text-[#02060C]">
              {provider.name}
            </h1>
            <p className="text-[13px] font-semibold text-[#686B78]">
              {provider.kitchenName} • {provider.locality} • {provider.yearsExperience} yrs experience
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-[#3D4152]">{provider.story}</p>

            {/* First Bite Trial CTA */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-guide="tiffin-trial-btn"
                disabled={trialMutation.isPending}
                onClick={() => trialMutation.mutate()}
                className="rounded-xl border-2 border-[#02060C] bg-white px-4 py-2 text-[12px] font-extrabold text-[#02060C] hover:bg-[#F2F2F3]"
              >
                First Bite Trial • {formatInr(provider.trialPriceMinor)} (Demo)
              </button>
              <span className="text-[11px] text-[#686B78]">
                Try 1 meal before subscribing — unlock 10% off after feedback!
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Score + Menu + Reviews */}
        <div className="space-y-6 lg:col-span-7">
          {/* Tiffin Score Breakdown */}
          <div className="rounded-[22px] border border-[#E9E9EB] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[#02060C]">
                Tiffin Score Intelligence
              </h2>
              <span className="text-[12px] font-semibold text-[#686B78]">
                {s.verifiedReviewCount} verified reviews • {s.verifiedOrderCount} verified meals
              </span>
            </div>
            <div className="space-y-3">
              {scoreBars.map((b) => (
                <div key={b.label}>
                  <div className="mb-1 flex justify-between text-[12px] font-semibold text-[#3D4152]">
                    <span>{b.label}</span>
                    <span className="tabular-nums">{b.val !== null ? `${b.val}/100` : 'No data yet'}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F2F2F3]">
                    <div
                      className={`h-full rounded-full ${b.val === null ? 'bg-[#D4D5D9]' : b.val >= 90 ? 'bg-[#1BA672]' : 'bg-[#FF5200]'}`}
                      style={{ width: `${b.val ?? 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-[#686B78]">
              Calculated server-side from verified completed orders only. Missing metrics are
              excluded rather than penalized as zero.
            </p>
          </div>

          {/* Weekly Rotating Menu */}
          <div className="rounded-[22px] border border-[#E9E9EB] bg-white p-5">
            <h2 className="mb-4 text-[17px] font-extrabold text-[#02060C]">
              Weekly Rotating Menu (Mon–Sun)
            </h2>
            <div className="space-y-3">
              {DAYS_OF_WEEK.map((day) => {
                const items = menuByDay.get(day) ?? [];
                if (!items.length) return null;
                return (
                  <div key={day} className="rounded-xl bg-[#F2F2F3] p-3.5">
                    <div className="mb-2 text-[12px] font-extrabold uppercase tracking-wider text-[#FF5200]">
                      {day}
                    </div>
                    <div className="space-y-1.5">
                      {items.map((m) => (
                        <div key={m.id} className="flex items-start justify-between gap-2 text-[12px]">
                          <div className="flex items-center gap-2">
                            <VegIndicator isVeg={m.isVeg} />
                            <div>
                              <span className="font-bold uppercase text-[#686B78] mr-1.5">{m.mealType}:</span>
                              <span className="font-semibold text-[#02060C]">{m.dishName}</span>
                            </div>
                          </div>
                          {m.caloriesKcal && (
                            <span className="shrink-0 text-[11px] text-[#686B78] tabular-nums">
                              {m.caloriesKcal} kcal
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Verified Reviews */}
          <div className="rounded-[22px] border border-[#E9E9EB] bg-white p-5">
            <h2 className="mb-3 text-[17px] font-extrabold text-[#02060C]">
              Verified Student Reviews
            </h2>
            {reviews.length === 0 ? (
              <p className="text-[13px] text-[#686B78]">No verified reviews submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {reviews.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#E9E9EB] p-3.5 text-[12px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#02060C]">{r.studentName}</span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#1BA672]">
                        <Star className="h-3.5 w-3.5 fill-[#1BA672]" /> {r.rating}/5
                      </span>
                    </div>
                    <p className="mt-1 text-[#3D4152]">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Subscription Configurator & Checkout */}
        <div className="lg:col-span-5">
          <div className="sw-card-shadow sticky top-[88px] space-y-4 rounded-[22px] border border-[#E9E9EB] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E9E9EB] pb-3">
              <h2 className="text-[17px] font-extrabold text-[#02060C]">Configure Tiffin Pass</h2>
              {fromTrialId && (
                <span className="rounded-full bg-[#E8F7F0] px-2.5 py-0.5 text-[10px] font-extrabold text-[#1BA672]">
                  10% TRIAL OFFER
                </span>
              )}
              {groupId && (
                <span className="rounded-full bg-[#FFF3EC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF5200]">
                  GROUP DISCOUNT
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['daily', 'weekly', 'monthly'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={`rounded-xl border py-2 text-[12px] font-bold capitalize transition ${
                    duration === d
                      ? 'border-[#02060C] bg-[#02060C] text-white'
                      : 'border-[#E9E9EB] text-[#3D4152]'
                  }`}
                >
                  {d === 'daily' ? '1 Day' : d === 'weekly' ? '7 Days' : '30 Days'}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#686B78]" htmlFor="tw-combo">
                Meal Combination
              </label>
              <select id="tw-combo" value={mealCombo} onChange={(e) => setMealCombo(e.target.value as TiffinMealCombo)} className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[13px] font-semibold">
                <option value="lunch">Lunch Only</option>
                <option value="dinner">Dinner Only</option>
                <option value="lunch_dinner">Lunch &amp; Dinner</option>
                {provider.mealTypes.includes('breakfast') && (
                  <>
                    <option value="breakfast">Breakfast Only</option>
                    <option value="breakfast_lunch">Breakfast &amp; Lunch</option>
                    <option value="all_three">All Three Meals</option>
                  </>
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#686B78]" htmlFor="tw-diet">
                  Preference
                </label>
                <select id="tw-diet" value={dietPref} onChange={(e) => setDietPref(e.target.value as TiffinDietPref)} className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[13px] font-semibold">
                  <option value="veg">Pure Veg</option>
                  {provider.dietTypes.includes('non_veg') && (
                    <>
                      <option value="non_veg">Non-Veg</option>
                      <option value="mixed">Mixed</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#686B78]" htmlFor="tw-start">
                  Start Date
                </label>
                <input id="tw-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-[13px]" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select aria-label="Hostel" value={hostelId} onChange={(e) => setHostelId(e.target.value)} className="rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-[12px] font-semibold">
                {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={roomOrBlock}
                onChange={(e) => setRoomOrBlock(e.target.value)}
                placeholder="Room / Block"
                aria-label="Room or Block"
                className="rounded-xl border border-[#D4D5D9] px-3 py-2 text-[12px]"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl bg-[#F2F2F3] p-3 text-[12px]">
              <input
                type="checkbox"
                checked={includeContainer}
                onChange={(e) => setIncludeContainer(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-[#02060C]">
                  TiffinLoop Reusable Steel Dabba (+₹150 refundable)
                </div>
                <div className="text-[11px] text-[#686B78]">
                  Earn 25 Green Points per return. Refund strictly linked to return confirmation.
                </div>
              </div>
            </label>

            {quoteQuery.data && (
              <div className="space-y-1.5 border-t border-[#E9E9EB] pt-3 text-[12px] text-[#3D4152]">
                <div className="flex justify-between">
                  <span>{quoteQuery.data.totalMeals} scheduled meals</span>
                  <span className="tabular-nums font-semibold">{formatInr(quoteQuery.data.subtotalMinor)}</span>
                </div>
                {quoteQuery.data.discountMinor > 0 && (
                  <div className="flex justify-between text-[#1BA672] font-bold">
                    <span>Plan / Offer Discount ({quoteQuery.data.discountPercent}%)</span>
                    <span className="tabular-nums">−{formatInr(quoteQuery.data.discountMinor)}</span>
                  </div>
                )}
                {quoteQuery.data.depositMinor > 0 && (
                  <div className="flex justify-between">
                    <span>Refundable Steel Tiffin Deposit</span>
                    <span className="tabular-nums">{formatInr(quoteQuery.data.depositMinor)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-dashed border-[#D4D5D9] pt-2 text-[15px] font-extrabold text-[#02060C]">
                  <span>Total (Demo Pay)</span>
                  <span className="tabular-nums">{formatInr(quoteQuery.data.totalPayableMinor)}</span>
                </div>
                <div className="text-[11px] text-[#686B78]">
                  Effective {formatInr(quoteQuery.data.pricePerMealMinor)}/meal vs ₹145 illustrative single-order baseline.
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-[11px] text-[#686B78]">
              <input type="checkbox" checked={simulatePayFail} onChange={(e) => setSimulatePayFail(e.target.checked)} />
              QA toggle: simulate demo payment failure
            </label>

            {err && <ErrorCallout message={err} />}
            {quoteQuery.error && <ErrorCallout message={(quoteQuery.error as ApiClientError).message} />}

            <button
              type="button"
              data-guide="tiffin-subscribe-btn"
              disabled={subMutation.isPending || !quoteQuery.data}
              onClick={() => subMutation.mutate()}
              className="w-full rounded-xl bg-[#FF5200] py-3.5 text-[14px] font-extrabold uppercase tracking-wide text-white transition hover:bg-[#E04800] disabled:opacity-50"
            >
              {subMutation.isPending ? 'Activating subscription...' : 'Subscribe (Demo Payment)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================
// 4. CALENDAR + SKIP / PAUSE / RESUME / RESCHEDULE
// =============================
export function TiffinCalendarPage() {
  const queryClient = useQueryClient();
  const [pauseStart, setPauseStart] = useState(addDaysToDateKey(getDateKeyInTimezone(new Date(), 'Asia/Kolkata'), 2));
  const [pauseEnd, setPauseEnd] = useState(addDaysToDateKey(getDateKeyInTimezone(new Date(), 'Asia/Kolkata'), 3));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const subsQuery = useQuery({
    queryKey: ['tiffin-my-subs'],
    queryFn: () => apiRequest<{ subscriptions: TiffinSubscription[] }>('/api/tiffin/me/subscriptions'),
  });
  const firstId = subsQuery.data?.subscriptions?.[0]?.id ?? '';

  const detailQuery = useQuery({
    queryKey: ['tiffin-sub-detail', firstId],
    queryFn: () =>
      apiRequest<{ subscription: TiffinSubscription; meals: TiffinSubscriptionMeal[] }>(
        `/api/tiffin/me/subscriptions/${firstId}`
      ),
    enabled: Boolean(firstId),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['tiffin-sub-detail', firstId] });
    void queryClient.invalidateQueries({ queryKey: ['tiffin-my-subs'] });
  };

  const skipMut = useMutation({
    mutationFn: (mealId: string) =>
      apiRequest(`/api/tiffin/subscriptions/${firstId}/skip`, {
        method: 'POST',
        body: JSON.stringify({ mealId, reason: 'Skipped from Tiffin calendar' }),
      }),
    onSuccess: () => {
      setErr(null);
      setMsg('Meal skipped before cutoff. Remaining balance updated.');
      notifyGuideDone('tiffin-skipped');
      refresh();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const pauseMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/tiffin/subscriptions/${firstId}/pause`, {
        method: 'POST',
        body: JSON.stringify({ startDate: pauseStart, endDate: pauseEnd }),
      }),
    onSuccess: () => {
      setErr(null);
      setMsg('Subscription paused for selected dates.');
      refresh();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const resumeMut = useMutation({
    mutationFn: () => apiRequest(`/api/tiffin/subscriptions/${firstId}/resume`, { method: 'POST' }),
    onSuccess: () => {
      setErr(null);
      setMsg('Subscription resumed.');
      refresh();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const reschedMut = useMutation({
    mutationFn: ({ mealId, targetDate }: { mealId: string; targetDate: string }) =>
      apiRequest(`/api/tiffin/subscriptions/${firstId}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ mealId, targetDate }),
      }),
    onSuccess: () => {
      setErr(null);
      setMsg('Meal rescheduled to next day.');
      refresh();
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const sub = detailQuery.data?.subscription;
  const meals = detailQuery.data?.meals ?? [];

  return (
    <div className="space-y-5">
      <TiffinSubNav active="calendar" />
      {msg && <div className="rounded-xl bg-[#E8F7F0] px-4 py-3 text-[13px] font-semibold text-[#117A52]">{msg}</div>}
      {err && <ErrorCallout message={err} />}

      {!sub ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="No active Tiffin subscription"
          description="Subscribe to a verified Tiffin Uncle to view and manage your calendar."
          action={<Link to="/student/tiffin/explore" className="rounded-xl bg-[#FF5200] px-4 py-2 text-sm font-bold text-white">Explore Providers</Link>}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E9E9EB] bg-white p-5">
            <div>
              <h1 className="text-[20px] font-extrabold text-[#02060C]">
                {sub.subscriptionCode} • {sub.providerName}
              </h1>
              <p className="text-[12px] text-[#686B78]">
                Remaining: <strong>{sub.remainingMeals}</strong> • Consumed: <strong>{sub.consumedMeals}</strong> • Skipped: <strong>{sub.skippedMeals}</strong>
              </p>
            </div>
            {sub.status === 'active' ? (
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <input type="date" aria-label="Pause start" value={pauseStart} onChange={(e) => setPauseStart(e.target.value)} className="rounded-lg border border-[#D4D5D9] px-2 py-1.5" />
                <span>to</span>
                <input type="date" aria-label="Pause end" value={pauseEnd} onChange={(e) => setPauseEnd(e.target.value)} className="rounded-lg border border-[#D4D5D9] px-2 py-1.5" />
                <button type="button" onClick={() => pauseMut.mutate()} className="inline-flex items-center gap-1 rounded-xl bg-[#02060C] px-3.5 py-2 font-bold text-white">
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => resumeMut.mutate()} className="inline-flex items-center gap-1 rounded-xl bg-[#1BA672] px-4 py-2 text-[12px] font-bold text-white">
                <Play className="h-3.5 w-3.5" /> Resume Pass
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {meals.map((m) => {
              const canEdit = ['scheduled', 'rescheduled'].includes(m.status);
              const firstEditableId = meals.find((x) => ['scheduled', 'rescheduled'].includes(x.status))?.id;
              return (
                <div key={m.id} className={`rounded-2xl border p-4 ${m.status === 'skipped' ? 'border-[#E9E9EB] bg-[#F2F2F3] opacity-75' : 'border-[#E9E9EB] bg-white'}`}>
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase">
                    <span className="text-[#FF5200]">{m.serviceDate} • {m.mealType}</span>
                    <span className="rounded bg-[#F2F2F3] px-2 py-0.5 text-[#3D4152]">{m.status}</span>
                  </div>
                  <div className="mt-1.5 text-[14px] font-bold text-[#02060C]">{m.dishNameSnapshot}</div>
                  <div className="mt-0.5 text-[11px] text-[#686B78]">{m.deliveryWindow}</div>
                  {m.skipReason && <div className="mt-1 text-[11px] italic text-[#686B78]">{m.skipReason}</div>}
                  {m.rescheduledFromDate && <div className="mt-1 text-[11px] font-semibold text-[#0284C7]">Moved from {m.rescheduledFromDate}</div>}
                  {canEdit && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" data-guide={m.id === firstEditableId ? 'tiffin-skip-first' : undefined} onClick={() => skipMut.mutate(m.id)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#D4D5D9] py-1.5 text-[11px] font-bold text-[#3D4152] hover:border-[#E43B4F] hover:text-[#E43B4F]">
                        <SkipForward className="h-3 w-3" /> Skip
                      </button>
                      <button type="button" onClick={() => reschedMut.mutate({ mealId: m.id, targetDate: addDaysToDateKey(m.serviceDate, 1) })} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#D4D5D9] py-1.5 text-[11px] font-bold text-[#3D4152] hover:border-[#0284C7] hover:text-[#0284C7]">
                        <RefreshCw className="h-3 w-3" /> +1 Day
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// =============================
// 5. FIRST BITE TRIALS (/student/tiffin/trial)
// =============================
export function TiffinTrialPage() {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('Fresh, homestyle and right on time!');
  const [err, setErr] = useState<string | null>(null);

  const trialsQuery = useQuery({
    queryKey: ['tiffin-my-trials'],
    queryFn: () => apiRequest<{ trials: TiffinTrialOrder[] }>('/api/tiffin/me/trials'),
  });

  const feedbackMut = useMutation({
    mutationFn: (trialId: string) =>
      apiRequest(`/api/tiffin/trials/${trialId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      }),
    onSuccess: () => {
      setErr(null);
      void queryClient.invalidateQueries({ queryKey: ['tiffin-my-trials'] });
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const trials = trialsQuery.data?.trials ?? [];

  return (
    <div className="space-y-5">
      <TiffinSubNav active="trial" />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-[26px] font-extrabold text-[#02060C]">First Bite Trials</h1>
          <p className="text-[13px] text-[#686B78]">
            Try one homemade meal before committing — unlock a 10% subscription offer after feedback.
          </p>
        </div>
        <Link to="/student/tiffin/explore" className="rounded-xl bg-[#FF5200] px-4 py-2 text-[12px] font-bold text-white">
          Pick a Trial Meal
        </Link>
      </div>
      {err && <ErrorCallout message={err} />}

      {trials.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="No trial orders yet"
          description="Open any Tiffin Uncle profile and click First Bite Trial to taste before subscribing."
          action={<Link to="/student/tiffin/explore" className="rounded-xl bg-[#FF5200] px-4 py-2 text-sm font-bold text-white">Explore Providers</Link>}
        />
      ) : (
        <div className="space-y-4">
          {trials.map((t) => (
            <div key={t.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#02060C] px-2 py-0.5 text-[11px] font-bold text-white">{t.trialCode}</span>
                    <span className="text-[15px] font-extrabold text-[#02060C]">{t.providerName}</span>
                    <span className="rounded-full bg-[#F2F2F3] px-2 py-0.5 text-[10px] font-bold uppercase">{t.status}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-[#3D4152]">{t.dishNameSnapshot} • {t.serviceDate} • {formatInr(t.priceMinor)}</p>
                </div>
                {t.conversionOfferActive && (
                  <Link
                    to={`/student/tiffin/provider/${t.providerId}?fromTrial=${t.id}`}
                    className="rounded-xl bg-[#1BA672] px-4 py-2 text-[12px] font-extrabold text-white"
                  >
                    Liked your First Bite? Subscribe ({t.discountPercent}% OFF) →
                  </Link>
                )}
              </div>
              {!t.feedbackRating && t.status !== 'converted' && (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-[#F2F2F3] p-3 text-[12px]">
                  <select aria-label="Rating" value={rating} onChange={(e) => setRating(Number(e.target.value))} className="rounded-lg border border-[#D4D5D9] bg-white px-2 py-1.5 font-bold">
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                  </select>
                  <input value={comment} onChange={(e) => setComment(e.target.value)} className="flex-1 min-w-[200px] rounded-lg border border-[#D4D5D9] bg-white px-3 py-1.5" />
                  <button type="button" onClick={() => feedbackMut.mutate(t.id)} className="rounded-lg bg-[#02060C] px-3.5 py-1.5 font-bold text-white">
                    Submit Verified Feedback
                  </button>
                </div>
              )}
              {t.feedbackComment && (
                <p className="mt-2 text-[12px] text-[#686B78]">
                  Your verified review: <strong>{t.feedbackRating}/5</strong> — “{t.feedbackComment}”
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =============================
// 6. TIFFINLOOP CONTAINERS (/student/tiffin/containers)
// =============================
export function TiffinLoopPage() {
  const queryClient = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const dataQuery = useQuery({
    queryKey: ['tiffin-my-containers'],
    queryFn: () =>
      apiRequest<{
        containers: TiffinContainer[];
        greenPoints: number;
        returnStreak: number;
        sustainabilityImpact: {
          singleUseBoxesAvoided: number;
          estimatedPlasticGramsAvoided: number;
          assumptionNote: string;
        };
      }>('/api/tiffin/me/containers'),
  });

  const returnMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/tiffin/containers/${id}/return-request`, { method: 'POST', body: '{}' }),
    onSuccess: () => {
      setErr(null);
      notifyGuideDone('tiffin-return-requested');
      void queryClient.invalidateQueries({ queryKey: ['tiffin-my-containers'] });
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  if (dataQuery.isLoading) return <LoadingState label="Loading TiffinLoop..." />;
  const data = dataQuery.data!;

  return (
    <div className="space-y-6">
      <TiffinSubNav active="containers" />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="overflow-hidden rounded-[22px] border border-[#E9E9EB] bg-white lg:col-span-5">
          <img src="/images/tiffin-loop.jpg" alt="Reusable stainless steel tiffins" className="h-44 w-full object-cover" />
          <div className="p-5">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#1BA672]">
              <Leaf className="h-3.5 w-3.5" /> TiffinLoop Circular System
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <StatTile label="Green Points" value={data.greenPoints} color="text-[#1BA672]" />
              <StatTile label="Return Streak" value={data.returnStreak} color="text-[#FF5200]" />
            </div>
            <p className="mt-3 text-[11px] text-[#686B78]">
              ~{data.sustainabilityImpact.estimatedPlasticGramsAvoided}g plastic avoided (
              {data.sustainabilityImpact.assumptionNote})
            </p>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-7">
          {err && <ErrorCallout message={err} />}
          {data.containers.map((c) => {
            const firstDeliveredId = data.containers.find((x) => x.status === 'delivered')?.id;
            return (
            <div key={c.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#02060C] px-2.5 py-0.5 text-[12px] font-bold text-white tabular-nums">
                      {c.containerCode}
                    </span>
                    <span className="rounded-full bg-[#E8F7F0] px-2.5 py-0.5 text-[11px] font-bold text-[#1BA672] uppercase">
                      {c.status.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[13px] font-semibold text-[#02060C]">{c.providerName}</div>
                  <div className="text-[12px] text-[#686B78]">
                    Deposit: <strong>{formatInr(c.depositMinor)}</strong> ({c.depositStatus.replace('_', ' ')}) •
                    Reused {c.reuseCount}×
                  </div>
                </div>
                {c.status === 'delivered' && (
                  <button
                    type="button"
                    data-guide={c.id === firstDeliveredId ? 'tiffin-return-first' : undefined}
                    disabled={returnMut.isPending}
                    onClick={() => returnMut.mutate(c.id)}
                    className="rounded-xl bg-[#FF5200] px-4 py-2 text-[12px] font-extrabold text-white hover:bg-[#E04800]"
                  >
                    Request Container Pickup
                  </button>
                )}
              </div>
              <p className="mt-2 text-[11px] text-[#686B78]">
                Deposit refund is processed only after the Tiffin Uncle confirms collection &amp; sanitization (demo rule).
              </p>
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// =============================
// 7. GROUP TIFFIN (/student/tiffin/groups)
// =============================
export function TiffinGroupsPage() {
  const { studentProfile } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('Hostel B Floor 3 Crew');
  const [joinCode, setJoinCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const groupsQuery = useQuery({
    queryKey: ['tiffin-groups'],
    queryFn: () => apiRequest<{ groups: TiffinGroup[] }>('/api/tiffin/groups'),
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiRequest<{ group: TiffinGroup }>('/api/tiffin/groups', {
        method: 'POST',
        body: JSON.stringify({
          name,
          providerId: 'tp-annapurna',
          hostelId: studentProfile?.hostelId || 'hostel-b',
          duration: 'monthly',
          mealCombo: 'lunch',
        }),
      }),
    onSuccess: (d) => {
      setMsg(`Created group ${d.group.groupCode}! Share this code with hostel roommates.`);
      setErr(null);
      void queryClient.invalidateQueries({ queryKey: ['tiffin-groups'] });
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const joinMut = useMutation({
    mutationFn: () =>
      apiRequest<{ group: TiffinGroup }>('/api/tiffin/groups/join', {
        method: 'POST',
        body: JSON.stringify({ groupCode: joinCode }),
      }),
    onSuccess: (d) => {
      setMsg(`Joined ${d.group.name}! Each student pays and tracks credits individually.`);
      setErr(null);
      setJoinCode('');
      void queryClient.invalidateQueries({ queryKey: ['tiffin-groups'] });
    },
    onError: (e) => setErr((e as ApiClientError).message),
  });

  const groups = useMemo(() => groupsQuery.data?.groups ?? [], [groupsQuery.data?.groups]);

  return (
    <div className="space-y-6">
      <TiffinSubNav active="groups" />
      {msg && <div className="rounded-xl bg-[#E8F7F0] px-4 py-3 text-[13px] font-semibold text-[#117A52]">{msg}</div>}
      {err && <ErrorCallout message={err} />}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-[16px] font-extrabold text-[#02060C]">
            <Users className="h-4 w-4 text-[#FF5200]" /> Start a Hostel Group Tiffin
          </h2>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-[13px]" />
          <button type="button" onClick={() => createMut.mutate()} className="rounded-xl bg-[#FF5200] px-4 py-2 text-[12px] font-extrabold text-white">
            Create Group (12% off at 3+ members)
          </button>
        </div>

        <div className="rounded-2xl border border-[#E9E9EB] bg-white p-5 space-y-3">
          <h2 className="text-[16px] font-extrabold text-[#02060C]">Join with Invite Code</h2>
          <div className="flex gap-2">
            <input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="e.g. GRP-HB01" className="flex-1 rounded-xl border border-[#D4D5D9] px-3 py-2 text-[13px]" />
            <button type="button" disabled={!joinCode.trim()} onClick={() => joinMut.mutate()} className="rounded-xl bg-[#02060C] px-4 py-2 text-[12px] font-extrabold text-white disabled:opacity-50">
              Join
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <div key={g.id} className="rounded-2xl border border-[#E9E9EB] bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="rounded bg-[#02060C] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">{g.groupCode}</span>
              <span className="rounded-full bg-[#FFF3EC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF5200] uppercase">
                {g.status} • {g.discountPercent}% OFF
              </span>
            </div>
            <h3 className="mt-2 text-[16px] font-extrabold text-[#02060C]">{g.name}</h3>
            <p className="text-[12px] text-[#686B78]">
              {g.providerName} • {g.hostelName} • {g.members.length}/{g.minMembers} members
            </p>
            <div className="mt-3 space-y-1.5 border-t border-[#E9E9EB] pt-3 text-[12px]">
              {g.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between">
                  <span className="font-semibold text-[#02060C]">{m.studentName}</span>
                  <span className={m.paymentStatus === 'paid' ? 'font-bold text-[#1BA672]' : 'text-[#686B78]'}>
                    {m.paymentStatus.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
            <Link
              to={`/student/tiffin/provider/${g.providerId}?groupId=${g.id}`}
              className="mt-4 inline-flex items-center gap-1 text-[12px] font-extrabold text-[#FF5200] hover:underline"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Subscribe individually with group discount →
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatTile({ label, value, color = 'text-[#02060C]' }: { label: string; value: number; color?: string }) {
  return (
    <div className="rounded-xl bg-[#F2F2F3] p-3">
      <div className="text-[11px] font-bold uppercase text-[#686B78]">{label}</div>
      <div className={`mt-1 text-[22px] font-black tabular-nums ${color}`}>{value}</div>
    </div>
  );
}
