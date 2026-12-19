import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ChefHat,
  Clock,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { useAuth, type DemoAccountKey } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { ProvenanceBadge, PrototypeNotice } from '@/components/ui/Badges';

function BrandMark() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EA580C] text-white shadow-sm">
        <Clock className="h-5 w-5" strokeWidth={2.25} />
      </div>
      <div className="leading-tight">
        <div className="font-display text-base font-extrabold tracking-tight text-zinc-900">
          Campus<span className="text-[#EA580C]">Bite</span>
        </div>
        <div className="hidden text-[10px] font-medium tracking-wide text-zinc-500 uppercase sm:block">
          Scheduled Campus Dining
        </div>
      </div>
    </Link>
  );
}

function RoleSwitcherButton() {
  const { user, demoLogin, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const switchTo = async (key: DemoAccountKey, dest: string) => {
    setOpen(false);
    await demoLogin(key);
    navigate(dest);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full border border-[#EAE4DC] bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-xs transition hover:border-[#D6CEC3] hover:bg-[#FAF8F5]"
      >
        <Users className="h-3.5 w-3.5 text-[#EA580C]" />
        <span className="hidden max-w-[120px] truncate sm:inline">{user?.fullName ?? 'Role'}</span>
        <span className="rounded bg-[#FFF4ED] px-1.5 py-0.5 text-[10px] font-semibold text-[#C2410C] uppercase">
          {user?.role === 'student'
            ? 'Student'
            : user?.role === 'restaurant_partner'
            ? 'Partner'
            : 'Ops'}
        </span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-[#EAE4DC] bg-white p-2 shadow-xl">
            <div className="border-b border-[#F1ECE4] px-3 py-2">
              <p className="text-xs font-semibold text-zinc-900">Switch Demo Role</p>
              <p className="text-[11px] text-zinc-500">
                Authenticates through backend RBAC using the same shared database.
              </p>
            </div>
            <div className="py-1 text-xs">
              <button
                type="button"
                onClick={() => switchTo('student', '/student')}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#FAF8F5]"
              >
                <div>
                  <div className="font-semibold text-zinc-900">Aarav Sharma (Student)</div>
                  <div className="text-[11px] text-zinc-500">Hostel B • NIT Jamshedpur (Demo)</div>
                </div>
                <User className="h-4 w-4 text-zinc-400" />
              </button>
              <button
                type="button"
                onClick={() => switchTo('restaurant', '/restaurant')}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#FAF8F5]"
              >
                <div>
                  <div className="font-semibold text-zinc-900">CampusSpice Kitchen (Partner)</div>
                  <div className="text-[11px] text-zinc-500">Orders • Prep • Demand forecast</div>
                </div>
                <Store className="h-4 w-4 text-zinc-400" />
              </button>
              <button
                type="button"
                onClick={() => switchTo('operations', '/operations')}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-[#FAF8F5]"
              >
                <div>
                  <div className="font-semibold text-zinc-900">Operations Admin (Simulated)</div>
                  <div className="text-[11px] text-zinc-500">Batching • Riders • Analytics</div>
                </div>
                <Truck className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <div className="border-t border-[#F1ECE4] pt-1">
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await logout();
                  navigate('/login');
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function StudentLayout({ children }: { children: ReactNode }) {
  const { studentProfile } = useAuth();
  const { totalCount } = useCart();
  const location = useLocation();

  const navItems = [
    { to: '/student', label: 'Home', icon: Home },
    { to: '/student/campusslot', label: 'CampusSlot', icon: Clock },
    { to: '/student/meal-pass', label: 'Meal Pass', icon: Ticket },
    { to: '/student/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/student/orders', label: 'Orders', icon: PackageCheck },
    { to: '/student/profile', label: 'Profile', icon: User },
  ];

  const isActive = (to: string) =>
    to === '/student' ? location.pathname === '/student' : location.pathname.startsWith(to);

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-20 md:pb-8">
      <PrototypeNotice />
      <header className="sticky top-0 z-20 border-b border-[#EAE4DC] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-4">
            <BrandMark />
            <Link
              to="/student/profile"
              className="hidden items-center gap-1.5 rounded-full border border-[#EAE4DC] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-[#EA580C]/40 lg:flex"
            >
              <MapPin className="h-3.5 w-3.5 text-[#EA580C]" />
              <span className="max-w-[180px] truncate">
                {studentProfile?.hostelName ?? 'Select hostel'}
              </span>
            </Link>
          </div>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Student navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  isActive(item.to)
                    ? 'bg-[#FFF4ED] text-[#C2410C]'
                    : 'text-zinc-600 hover:bg-[#FAF8F5] hover:text-zinc-900'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <ProvenanceBadge kind="demo" label="Demo restaurant data" />
            </div>
            <Link
              to="/student/campusslot"
              className="relative flex items-center gap-1.5 rounded-full bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#C2410C]"
              aria-label="Open CampusSlot cart"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="tabular-nums">{totalCount}</span>
            </Link>
            <RoleSwitcherButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-[#EAE4DC] bg-white px-2 py-2 md:hidden"
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium ${
                active ? 'text-[#EA580C]' : 'text-zinc-500'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function DashboardLayout({
  portal,
  children,
}: {
  portal: 'restaurant' | 'operations';
  children: ReactNode;
}) {
  const location = useLocation();
  const nav =
    portal === 'restaurant'
      ? [
          { to: '/restaurant', label: 'Overview', icon: LayoutDashboard },
          { to: '/restaurant/orders', label: 'Orders Queue', icon: ChefHat },
          { to: '/restaurant/demand', label: 'Demand & Prep', icon: BarChart3 },
          { to: '/restaurant/meal-passes', label: 'Meal Pass Demand', icon: Ticket },
        ]
      : [
          { to: '/operations', label: 'Overview', icon: LayoutDashboard },
          { to: '/operations/demand', label: 'Campus Demand', icon: MapPin },
          { to: '/operations/batch-planner', label: 'Batch Planner', icon: Layers },
          { to: '/operations/batches', label: 'Active Batches', icon: Truck },
          { to: '/operations/analytics', label: 'Impact Analytics', icon: Sparkles },
        ];

  const isActive = (to: string) =>
    to === `/${portal}` ? location.pathname === to : location.pathname.startsWith(to);

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      <PrototypeNotice />
      <div className="flex min-h-[calc(100vh-33px)] flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside className="flex w-full flex-col border-b border-[#EAE4DC] bg-white md:w-64 md:shrink-0 md:border-r md:border-b-0">
          <div className="flex items-center justify-between px-4 py-4 md:block">
            <BrandMark />
            <div className="md:mt-3 md:flex md:items-center md:justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700 uppercase">
                {portal === 'restaurant' ? 'Restaurant Partner' : 'Operations Prototype'}
              </span>
            </div>
          </div>

          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:py-2">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-[#FFF4ED] text-[#C2410C]'
                      : 'text-zinc-600 hover:bg-[#FAF8F5] hover:text-zinc-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="hidden border-t border-[#EAE4DC] p-4 text-xs text-zinc-500 md:block">
            <p className="font-medium text-zinc-700">Shared Data Layer</p>
            <p className="mt-0.5">
              Connected directly to CampusBite canonical SQLite database. Changes reflect across all three portals.
            </p>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[#EAE4DC] bg-white/95 px-4 py-3 backdrop-blur md:px-6">
            <div className="flex items-center gap-2">
              <ProvenanceBadge
                kind={portal === 'operations' ? 'simulated' : 'demo'}
                label={portal === 'operations' ? 'Simulated dispatch' : 'Demo partner data'}
              />
            </div>
            <RoleSwitcherButton />
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
