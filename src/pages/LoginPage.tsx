import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, ShieldCheck, Store, Truck, User } from 'lucide-react';
import { useAuth, type DemoAccountKey } from '@/context/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/api';
import { ErrorCallout, ProvenanceBadge, PrototypeNotice } from '@/components/ui/Badges';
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
    <div className="min-h-screen bg-[#FAF8F5]">
      <PrototypeNotice />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-12 lg:items-center lg:py-16">
        {/* Left Hero */}
        <div className="lg:col-span-7">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#EAE4DC] bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-xs">
            <Clock className="h-3.5 w-3.5 text-[#EA580C]" />
            CampusBite Prototype • NIT Jamshedpur (Illustrative Demo Data)
          </div>

          <h1 className="font-display text-4xl font-extrabold tracking-tight text-zinc-900 sm:text-5xl">
            Your campus. <br />
            Your schedule. <span className="text-[#EA580C]">Your meals.</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600">
            CampusBite turns scattered student food orders into planned campus demand — helping
            students schedule meals with <strong>CampusSlot</strong> &amp;{' '}
            <strong>Exam Week Meal Pass</strong>, restaurants prepare ahead, and delivery
            operations coordinate feasible batches.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#EAE4DC] bg-white p-4">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF4ED] text-[#EA580C]">
                <User className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-zinc-900">1. Student App</div>
              <p className="mt-1 text-xs text-zinc-500">
                Book future slots, buy 5/7-day meal passes, skip or reschedule before cutoff.
              </p>
            </div>
            <div className="rounded-2xl border border-[#EAE4DC] bg-white p-4">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Store className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-zinc-900">2. Restaurant View</div>
              <p className="mt-1 text-xs text-zinc-500">
                Shared order queue, slot/hostel demand, confirmed vs forecast separation.
              </p>
            </div>
            <div className="rounded-2xl border border-[#EAE4DC] bg-white p-4">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Truck className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-zinc-900">3. Ops Batching</div>
              <p className="mt-1 text-xs text-zinc-500">
                Deterministic compatibility preview, simulated riders &amp; impact assumptions.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <ProvenanceBadge kind="demo" label="Demo food provider" />
            <ProvenanceBadge kind="simulated" label="Simulated payments & dispatch" />
            <ProvenanceBadge kind="unavailable" label="Swiggy MCP not connected" />
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-[#EAE4DC] bg-white p-6 shadow-sm sm:p-7">
            <div className="mb-5 flex gap-1 rounded-xl bg-[#FAF8F5] p-1 text-xs font-semibold">
              {(['demo', 'signin', 'register'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setError(null);
                  }}
                  className={`flex-1 rounded-lg py-2 transition ${
                    mode === tab ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  {tab === 'demo' ? 'Demo Login' : tab === 'signin' ? 'Sign In' : 'Register'}
                </button>
              ))}
            </div>

            {error && (
              <div className="mb-4">
                <ErrorCallout message={error.message} nextStep={error.nextStep} />
              </div>
            )}

            {mode === 'demo' && (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#FFF4ED]/70 p-3 text-xs text-[#9A3412]">
                  <strong>One-click demo prototype login.</strong> All accounts below use synthetic
                  seed data and authenticate through real backend RBAC.
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo('student')}
                  className="group flex w-full items-center justify-between rounded-2xl border border-[#EAE4DC] bg-white p-4 text-left transition hover:border-[#EA580C] hover:bg-[#FFF4ED]/40 disabled:opacity-60"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EA580C] text-white">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-zinc-900">Student App — Aarav Sharma</div>
                      <div className="text-xs text-zinc-500">Hostel B • NIT Jamshedpur (Demo)</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-[#EA580C]" />
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo('restaurant')}
                  className="group flex w-full items-center justify-between rounded-2xl border border-[#EAE4DC] bg-white p-4 text-left transition hover:border-emerald-600 hover:bg-emerald-50/40 disabled:opacity-60"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <Store className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-zinc-900">Restaurant Partner Dashboard</div>
                      <div className="text-xs text-zinc-500">CampusSpice Kitchen • Adityapur Hub</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo('operations')}
                  className="group flex w-full items-center justify-between rounded-2xl border border-[#EAE4DC] bg-white p-4 text-left transition hover:border-sky-600 hover:bg-sky-50/40 disabled:opacity-60"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-zinc-900">Operations Dashboard (Simulated)</div>
                      <div className="text-xs text-zinc-500">Batch planner • Rider demo • Analytics</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-sky-600" />
                </button>

                <div className="pt-2 text-center text-[11px] text-zinc-500">
                  <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-zinc-400" />
                  Alt demo student:{' '}
                  <button
                    type="button"
                    onClick={() => handleDemo('student2')}
                    className="font-semibold text-[#C2410C] underline-offset-2 hover:underline"
                  >
                    Priya (Hostel A)
                  </button>{' '}
                  · Alt partner:{' '}
                  <button
                    type="button"
                    onClick={() => handleDemo('restaurant2')}
                    className="font-semibold text-[#C2410C] underline-offset-2 hover:underline"
                  >
                    Bowl Republic
                  </button>
                </div>
              </div>
            )}

            {mode === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="login-email">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav.student@demo.campusbite.local"
                    className="w-full rounded-xl border border-[#DDD5CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="login-password">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#DDD5CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#EA580C] py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#C2410C] disabled:opacity-60"
                >
                  {busy ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="reg-name">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD5CA] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="reg-email">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD5CA] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="reg-pass">
                      Password
                    </label>
                    <input
                      id="reg-pass"
                      type="password"
                      minLength={6}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-[#DDD5CA] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="reg-phone">
                      Phone (optional)
                    </label>
                    <input
                      id="reg-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-[#DDD5CA] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="reg-campus">
                    Campus
                  </label>
                  <select
                    id="reg-campus"
                    value={campusId}
                    onChange={(e) => setCampusId(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD5CA] bg-white px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  >
                    {(campusesQuery.data?.campuses ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="reg-hostel">
                    Hostel / Delivery Point
                  </label>
                  <select
                    id="reg-hostel"
                    value={hostelId}
                    onChange={(e) => setHostelId(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD5CA] bg-white px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  >
                    {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#EA580C] py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#C2410C] disabled:opacity-60"
                >
                  {busy ? 'Creating account...' : 'Create Student Account'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
