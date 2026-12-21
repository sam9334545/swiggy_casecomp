import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, MapPin, Store, Truck, User } from 'lucide-react';
import { useAuth, type DemoAccountKey } from '@/context/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/api';
import { BrandLogo } from '@/components/layout/AppShell';
import { ErrorCallout, PrototypeNotice } from '@/components/ui/Badges';
import type { Campus, Hostel } from '@shared/types';

export default function LoginPage() {
  const { demoLogin, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'demo' | 'signin' | 'register'>('demo');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [campusId, setCampusId] = useState('campus-nitjsr');
  const [hostelId, setHostelId] = useState('hostel-b');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; nextStep?: string } | null>(null);

  const campusesQuery = useQuery({
    queryKey: ['campuses'],
    queryFn: () => apiRequest<{ campuses: Campus[] }>('/api/campuses'),
  });

  const hostelsQuery = useQuery({
    queryKey: ['hostels', campusId],
    queryFn: () => apiRequest<{ deliveryPoints: Hostel[] }>(`/api/campuses/${campusId}/delivery-points`),
    enabled: Boolean(campusId),
  });

  const routeForRole = (role: string) =>
    role === 'restaurant_partner'
      ? '/restaurant'
      : role === 'tiffin_provider'
      ? '/tiffin-uncle'
      : role === 'operations_admin' || role === 'platform_admin'
      ? '/operations'
      : '/student';

  const handleDemo = async (key: DemoAccountKey) => {
    setError(null);
    setBusy(true);
    try {
      const user = await demoLogin(key);
      navigate(routeForRole(user.role));
    } catch (err) {
      const e = err as ApiClientError;
      setError({ message: e.message, nextStep: e.nextStep });
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user = await login(email, password);
      navigate(routeForRole(user.role));
    } catch (err) {
      const ex = err as ApiClientError;
      setError({ message: ex.message, nextStep: ex.nextStep });
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user = await register({
        fullName,
        email,
        password,
        phone,
        campusId,
        hostelId,
        dietaryPreferences: ['veg'],
      });
      navigate(routeForRole(user.role));
    } catch (err) {
      const ex = err as ApiClientError;
      setError({ message: ex.message, nextStep: ex.nextStep });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <PrototypeNotice />

      {/* Iconic Swiggy-inspired bold #FF5200 Hero */}
      <div className="bg-[#FF5200] text-white">
        <div className="mx-auto max-w-[1200px] px-4 pt-6 pb-14">
          <div className="flex items-center justify-between">
            <BrandLogo inverted />
            <div className="hidden items-center gap-3 sm:flex">
              <button
                type="button"
                onClick={() => handleDemo('restaurant')}
                className="rounded-xl border border-white/40 px-4 py-2 text-[13px] font-bold text-white transition hover:bg-white/10"
              >
                Partner Dashboard
              </button>
              <button
                type="button"
                onClick={() => handleDemo('operations')}
                className="rounded-xl bg-[#02060C] px-4 py-2 text-[13px] font-bold text-white transition hover:bg-black/80"
              >
                Ops View
              </button>
            </div>
          </div>

          <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <h1 className="font-display text-[34px] leading-[1.12] font-extrabold tracking-tight sm:text-[46px]">
                Order &amp; schedule campus meals. Discover the best spots.
              </h1>
              <p className="mt-3 max-w-xl text-[15px] font-medium text-white/90">
                Book future hostel delivery windows with CampusSlot or lock in a 5/7-day Exam Week
                Meal Pass — shared live with kitchens and operations.
              </p>

              {/* Fake-disabled Swiggy-style location pill & quick actions */}
              <div className="mt-6 flex flex-wrap gap-2.5">
                <div className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-[13px] font-bold text-[#02060C] shadow-sm">
                  <MapPin className="h-4 w-4 text-[#FF5200]" />
                  <span>NIT Jamshedpur • Hostel B</span>
                  <span className="rounded bg-[#FFF3EC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#FF5200] uppercase">
                    Demo
                  </span>
                </div>
                <button
                  type="button"
                  data-guide="login-explore-student"
                  disabled={busy}
                  onClick={() => handleDemo('student')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#02060C] px-5 py-3 text-[14px] font-bold text-white shadow-sm transition hover:bg-black/85 disabled:opacity-60"
                >
                  Explore Student App <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Iconic Swiggy-style white service preview cards */}
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleDemo('student')}
                  className="group relative flex h-[156px] flex-col justify-between overflow-hidden rounded-[22px] bg-white p-5 text-left text-[#02060C] shadow-md transition hover:-translate-y-0.5"
                >
                  <div className="relative z-10 max-w-[65%]">
                    <div className="text-[20px] font-extrabold leading-tight tracking-tight">
                      CAMPUSSLOT
                    </div>
                    <div className="mt-0.5 text-[12px] font-semibold uppercase tracking-wide text-[#686B78]">
                      SCHEDULED WINDOWS
                    </div>
                    <span className="mt-3 inline-block rounded-full bg-[#FFF3EC] px-2.5 py-0.5 text-[11px] font-extrabold text-[#FF5200]">
                      ₹15 DROP • LIVE COUNT
                    </span>
                  </div>
                  <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#FF5200] text-white transition group-hover:translate-x-0.5">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                  <img
                    src="/images/hero-campusslot.jpg"
                    alt="CampusSlot meal box"
                    className="pointer-events-none absolute -right-4 -bottom-4 h-32 w-32 object-cover rounded-full"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => handleDemo('student')}
                  className="group relative flex h-[156px] flex-col justify-between overflow-hidden rounded-[22px] bg-white p-5 text-left text-[#02060C] shadow-md transition hover:-translate-y-0.5"
                >
                  <div className="relative z-10 max-w-[65%]">
                    <div className="text-[20px] font-extrabold leading-tight tracking-tight">
                      MEAL PASS
                    </div>
                    <div className="mt-0.5 text-[12px] font-semibold uppercase tracking-wide text-[#686B78]">
                      5 OR 7-DAY EXAM PLAN
                    </div>
                    <span className="mt-3 inline-block rounded-full bg-[#E8F7F0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#1BA672]">
                      FROM ₹549 • SKIP ANYTIME
                    </span>
                  </div>
                  <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#FF5200] text-white transition group-hover:translate-x-0.5">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                  <img
                    src="/images/hero-mealpass.jpg"
                    alt="Exam Week Meal Pass"
                    className="pointer-events-none absolute -right-4 -bottom-4 h-32 w-32 object-cover rounded-full"
                  />
                </button>
              </div>
            </div>

            {/* Right Login Card */}
            <div className="lg:col-span-5">
              <div className="rounded-[24px] bg-white p-6 text-[#02060C] shadow-[0_20px_50px_rgba(0,0,0,0.2)]">
                <div className="mb-5 flex gap-1 rounded-xl bg-[#F2F2F3] p-1 text-[12px] font-bold">
                  {(['demo', 'signin', 'register'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setMode(tab);
                        setError(null);
                      }}
                      className={`flex-1 rounded-lg py-2 transition ${
                        mode === tab
                          ? 'bg-white text-[#02060C] shadow-xs'
                          : 'text-[#686B78] hover:text-[#02060C]'
                      }`}
                    >
                      {tab === 'demo' ? 'Demo Login' : tab === 'signin' ? 'Sign In' : 'Sign Up'}
                    </button>
                  ))}
                </div>

                {error && (
                  <div className="mb-4">
                    <ErrorCallout message={error.message} nextStep={error.nextStep} />
                  </div>
                )}

                {mode === 'demo' && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      data-guide="login-demo-student"
                      disabled={busy}
                      onClick={() => handleDemo('student')}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#E9E9EB] p-3.5 text-left transition hover:border-[#FF5200] hover:bg-[#FFF8F4] disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF5200] text-white">
                          <User className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-[14px] font-bold">Aarav Sharma (Student)</div>
                          <div className="text-[12px] text-[#686B78]">Hostel B • NIT Jamshedpur</div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#FF5200]" />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDemo('restaurant')}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#E9E9EB] p-3.5 text-left transition hover:border-[#1BA672] hover:bg-[#F3FCF7] disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1BA672] text-white">
                          <Store className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-[14px] font-bold">CampusSpice Kitchen</div>
                          <div className="text-[12px] text-[#686B78]">Restaurant Partner Dashboard</div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#1BA672]" />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDemo('operations')}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#E9E9EB] p-3.5 text-left transition hover:border-[#02060C] hover:bg-[#F2F2F3] disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#02060C] text-white">
                          <Truck className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-[14px] font-bold">Operations Admin</div>
                          <div className="text-[12px] text-[#686B78]">Simulated batching &amp; dispatch</div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#02060C]" />
                    </button>

                    <p className="pt-2 text-center text-[11px] text-[#686B78]">
                      Also try:{' '}
                      <button
                        type="button"
                        onClick={() => handleDemo('student2')}
                        className="font-bold text-[#FF5200] hover:underline"
                      >
                        Priya (Hostel A)
                      </button>{' '}
                      ·{' '}
                      <button
                        type="button"
                        onClick={() => handleDemo('restaurant2')}
                        className="font-bold text-[#FF5200] hover:underline"
                      >
                        Bowl Republic
                      </button>{' '}
                      ·{' '}
                      <button
                        type="button"
                        onClick={() => handleDemo('tiffin')}
                        className="font-bold text-[#1BA672] hover:underline"
                      >
                        Tiffin Uncle
                      </button>
                    </p>
                  </div>
                )}

                {mode === 'signin' && (
                  <form onSubmit={handleSignIn} className="space-y-3.5">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      aria-label="Email address"
                      className="w-full rounded-xl border border-[#D4D5D9] px-4 py-3 text-[14px] font-medium outline-none focus:border-[#FF5200]"
                    />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-label="Password"
                      className="w-full rounded-xl border border-[#D4D5D9] px-4 py-3 text-[14px] font-medium outline-none focus:border-[#FF5200]"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-[#FF5200] py-3 text-[14px] font-extrabold uppercase tracking-wide text-white transition hover:bg-[#E04800] disabled:opacity-60"
                    >
                      {busy ? 'Signing in...' : 'Login'}
                    </button>
                  </form>
                )}

                {mode === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full name"
                      aria-label="Full name"
                      className="w-full rounded-xl border border-[#D4D5D9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#FF5200]"
                    />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      aria-label="Email"
                      className="w-full rounded-xl border border-[#D4D5D9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#FF5200]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="password"
                        minLength={6}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        aria-label="Password"
                        className="w-full rounded-xl border border-[#D4D5D9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#FF5200]"
                      />
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone"
                        aria-label="Phone"
                        className="w-full rounded-xl border border-[#D4D5D9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#FF5200]"
                      />
                    </div>
                    <select
                      aria-label="Campus"
                      value={campusId}
                      onChange={(e) => setCampusId(e.target.value)}
                      className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3.5 py-2.5 text-[13px] outline-none focus:border-[#FF5200]"
                    >
                      {(campusesQuery.data?.campuses ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Hostel"
                      value={hostelId}
                      onChange={(e) => setHostelId(e.target.value)}
                      className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3.5 py-2.5 text-[13px] outline-none focus:border-[#FF5200]"
                    >
                      {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-[#FF5200] py-3 text-[14px] font-extrabold uppercase tracking-wide text-white transition hover:bg-[#E04800]"
                    >
                      {busy ? 'Creating...' : 'Create Account'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean White Below-the-Fold Strip */}
      <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-12 sm:grid-cols-3">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF5200]">
            01 • Student Experience
          </div>
          <h3 className="mt-1 text-[18px] font-extrabold text-[#02060C]">
            Schedule ahead, skip repeat ordering
          </h3>
          <p className="mt-1 text-[13px] text-[#686B78]">
            Choose your hostel drop point, book a guaranteed window, or subscribe to a 5/7-day meal
            calendar with 2-hour IST skip cutoffs.
          </p>
        </div>
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1BA672]">
            02 • Restaurant Visibility
          </div>
          <h3 className="mt-1 text-[18px] font-extrabold text-[#02060C]">
            Cook ahead with slot-wise demand
          </h3>
          <p className="mt-1 text-[13px] text-[#686B78]">
            Partners see confirmed CampusSlot orders, upcoming Meal Pass commitments, and heuristic
            forecasts separated cleanly.
          </p>
        </div>
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#02060C]">
            03 • Operations Batching
          </div>
          <h3 className="mt-1 text-[18px] font-extrabold text-[#02060C]">
            Compatible runs, zero fake AI
          </h3>
          <p className="mt-1 text-[13px] text-[#686B78]">
            Deterministic rules group only same-restaurant, same-hostel, same-window orders and
            explain every excluded order.
          </p>
        </div>
      </div>
    </div>
  );
}
