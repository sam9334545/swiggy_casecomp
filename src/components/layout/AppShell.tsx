import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ChefHat,
  ChevronDown,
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
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth, type DemoAccountKey } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { ProvenanceBadge, PrototypeNotice } from '@/components/ui/Badges';
import { InteractiveOpsBackground } from '@/components/operations/InteractiveOpsBackground';

export function BrandLogo({ inverted = false, guideId }: { inverted?: boolean; guideId?: string }) {
  return (
    <Link to="/" data-guide={guideId} className="flex items-center gap-2 shrink-0 group">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-[12px] transition group-hover:scale-105 ${
          inverted ? 'bg-white text-[#FF5200]' : 'bg-[#FF5200] text-white'
        }`}
      >
        {/* Simple geometric pin + clock mark (original CampusBite mark, not Swiggy trademark) */}
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11Z" />
          <path d="M12 7v3.2l2.1 1.4" />
        </svg>
      </div>
      <div className="leading-none">
        <span
          className={`font-display text-[20px] font-extrabold tracking-tight ${
            inverted ? 'text-white' : 'text-[#02060C]'
          }`}
        >
          CampusBite
        </span>
      </div>
    </Link>
  );
}

function RoleMenu() {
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
        data-guide="nav-role-switcher"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[14px] font-semibold text-[#3D4152] transition hover:text-[#FF5200]"
      >
        <User className="h-[18px] w-[18px]" strokeWidth={2} />
        <span className="hidden max-w-[100px] truncate lg:inline">
          {user?.fullName.split(' ')[0] ?? 'Account'}
        </span>
        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-3 w-72 rounded-2xl border border-[#E9E9EB] bg-white p-2 shadow-[0_12px_36px_rgba(2,6,12,0.14)]">
            <div className="border-b border-[#F2F2F3] px-3 py-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF5200]">
                Switch Demo Portal
              </p>
              <p className="mt-0.5 text-[11px] text-[#686B78]">
                Same shared database • Real backend RBAC
              </p>
            </div>
            <div className="py-1 text-[13px]">
              <button
                type="button"
                data-guide="role-student"
                onClick={() => switchTo('student', '/student')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-[#F2F2F3]"
              >
                <div>
                  <div className="font-bold text-[#02060C]">Student App (Aarav)</div>
                  <div className="text-[11px] text-[#686B78]">Hostel B • NIT Jamshedpur</div>
                </div>
                <User className="h-4 w-4 text-[#FF5200]" />
              </button>
              <button
                type="button"
                data-guide="role-restaurant"
                onClick={() => switchTo('restaurant', '/restaurant/orders')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-[#F2F2F3]"
              >
                <div>
                  <div className="font-bold text-[#02060C]">Restaurant Partner</div>
                  <div className="text-[11px] text-[#686B78]">CampusSpice Kitchen</div>
                </div>
                <Store className="h-4 w-4 text-[#1BA672]" />
              </button>
              <button
                type="button"
                data-guide="role-tiffin"
                onClick={() => switchTo('tiffin', '/tiffin-uncle')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-[#F2F2F3]"
              >
                <div>
                  <div className="font-bold text-[#02060C]">Tiffin Uncle Portal</div>
                  <div className="text-[11px] text-[#686B78]">Maa Annapurna Tiffin Service</div>
                </div>
                <UtensilsCrossed className="h-4 w-4 text-[#FF5200]" />
              </button>
              <button
                type="button"
                data-guide="role-operations"
                onClick={() => switchTo('operations', '/operations/batch-planner')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-[#F2F2F3]"
              >
                <div>
                  <div className="font-bold text-[#02060C]">Operations Admin</div>
                  <div className="text-[11px] text-[#686B78]">Simulated batching &amp; riders</div>
                </div>
                <Truck className="h-4 w-4 text-[#0284C7]" />
              </button>
            </div>
            <div className="border-t border-[#F2F2F3] pt-1">
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await logout();
                  navigate('/login');
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                <LogOut className="h-4 w-4" />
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

  const navLinks = [
    { to: '/student/tiffin', label: 'Tiffin Wala', icon: UtensilsCrossed },
    { to: '/student/campusslot', label: 'CampusSlot', icon: Clock },
    { to: '/student/meal-pass', label: 'Meal Pass', icon: Ticket },
    { to: '/student/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/student/orders', label: 'Orders', icon: PackageCheck },
  ];

  const mobileTabs = [
    { to: '/student', label: 'Home', icon: Home },
    { to: '/student/tiffin', label: 'Tiffin', icon: UtensilsCrossed },
    { to: '/student/campusslot', label: 'Slots', icon: Clock },
    { to: '/student/meal-pass', label: 'Pass', icon: Ticket },
    { to: '/student/orders', label: 'Orders', icon: PackageCheck },
  ];

  const isActive = (to: string) =>
    to === '/student' ? location.pathname === '/student' : location.pathname.startsWith(to);

  return (
    <div className="min-h-screen bg-white pb-20 md:pb-0">
      {/* Authentic Swiggy-inspired crisp white 76px sticky header */}
      <header className="sw-header-shadow sticky top-0 z-20 h-[72px] bg-white">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-6 min-w-0">
            <BrandLogo guideId="nav-student-home" />

            {/* Underlined Hostel Location Selector */}
            <Link
              to="/student/profile"
              className="hidden items-center gap-1.5 text-[13px] transition hover:opacity-80 sm:flex min-w-0"
            >
              <span className="border-b-2 border-[#02060C] pb-0.5 font-extrabold text-[#02060C] whitespace-nowrap">
                {studentProfile?.hostelName.split('—')[0].trim() ?? 'Hostel B'}
              </span>
              <span className="max-w-[130px] truncate text-[#686B78] hidden xl:inline">
                {studentProfile?.hostelName.split('—')[1]?.trim() ?? 'Central Block'}, NIT Jamshedpur
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[#FF5200]" strokeWidth={2.5} />
            </Link>
          </div>

          <nav className="flex items-center gap-1 md:gap-5" aria-label="Primary navigation">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  data-guide={`nav-${item.to}`}
                  className={`hidden shrink-0 whitespace-nowrap items-center gap-1.5 text-[14px] font-semibold transition md:flex ${
                    active ? 'text-[#FF5200]' : 'text-[#3D4152] hover:text-[#FF5200]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <RoleMenu />

            <Link
              to="/student/campusslot"
              className="flex items-center gap-1.5 text-[14px] font-semibold text-[#3D4152] transition hover:text-[#FF5200]"
              aria-label="Open Cart"
            >
              <span className="relative flex h-6 w-6 items-center justify-center">
                <ShoppingBag className="h-[19px] w-[19px]" strokeWidth={2} />
                {totalCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#1BA672] px-1 text-[10px] font-extrabold text-white tabular-nums">
                    {totalCount}
                  </span>
                )}
              </span>
              <span className="hidden md:inline">Cart</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-6">{children}</main>

      {/* Clean Dark Swiggy-style Footer */}
      <footer className="mt-16 hidden border-t border-[#E9E9EB] bg-[#F0F0F5] md:block">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-xs text-[#686B78]">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <span>•</span>
            <span>Your campus. Your schedule. Your meals.</span>
          </div>
          <p>
            Independent prototype • Synthetic demo data (`NIT Jamshedpur`) • Not officially affiliated with or endorsed by Swiggy.
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-[#E9E9EB] bg-white px-2 py-2 md:hidden"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-bold ${
                active ? 'text-[#FF5200]' : 'text-[#686B78]'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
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
  portal: 'restaurant' | 'tiffin_uncle' | 'operations';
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
      : portal === 'tiffin_uncle'
      ? [
          { to: '/tiffin-uncle', label: 'Overview & Prep', icon: LayoutDashboard },
          { to: '/tiffin-uncle/menu', label: 'Weekly Menu', icon: CalendarDays },
          { to: '/tiffin-uncle/containers', label: 'TiffinLoop', icon: UtensilsCrossed },
          { to: '/tiffin-uncle/performance', label: 'Score & Capacity', icon: BarChart3 },
        ]
      : [
          { to: '/operations', label: 'Overview', icon: LayoutDashboard },
          { to: '/operations/demand', label: 'Campus Demand', icon: MapPin },
          { to: '/operations/batch-planner', label: 'Batch Planner', icon: Layers },
          { to: '/operations/batches', label: 'Active Batches', icon: Truck },
          { to: '/operations/analytics', label: 'Impact Analytics', icon: Sparkles },
          { to: '/operations/tiffin', label: 'Tiffin Wala Ops', icon: UtensilsCrossed },
        ];

  const isActive = (to: string) =>
    to === '/restaurant' || to === '/operations' || to === '/tiffin-uncle'
      ? location.pathname === to
      : location.pathname.startsWith(to);

  const isOps = portal === 'operations';

  return (
    <div className={`relative min-h-screen ${isOps ? 'bg-[#FFF8F3]' : 'bg-[#F2F2F3]'}`}>
      {isOps && <InteractiveOpsBackground />}
      <div className="relative z-10">
        <PrototypeNotice />
      </div>
      <div className="relative z-10 flex min-h-[calc(100vh-30px)] flex-col md:flex-row">
        <aside
          className={`flex w-full flex-col border-b md:w-64 md:shrink-0 md:border-r md:border-b-0 ${
            isOps
              ? 'border-[#FFE4D4] bg-white/95 backdrop-blur-md'
              : 'border-[#E9E9EB] bg-white'
          }`}
        >
          <div className="flex items-center justify-between px-5 py-4 md:block">
            <BrandLogo />
            <div className="md:mt-3">
              <span
                className={`inline-flex items-center rounded-[7px] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  isOps
                    ? 'border border-[#FFD0B5] bg-[#FFF2EA] text-[#E04800]'
                    : 'bg-[#FFF3EC] text-[#FF5200]'
                }`}
              >
                {portal === 'restaurant'
                  ? 'Partner Portal'
                  : portal === 'tiffin_uncle'
                  ? 'Tiffin Uncle Portal'
                  : 'Operations Prototype'}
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
                  data-guide={`side-${item.to}`}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${
                    active
                      ? isOps
                        ? 'bg-gradient-to-r from-[#FF5200] to-[#FF7B39] text-white shadow-[0_8px_20px_-8px_rgba(255,82,0,0.65)]'
                        : 'bg-[#FFF3EC] text-[#FF5200]'
                      : isOps
                      ? 'text-[#3D4152] hover:bg-[#FFF2EA] hover:text-[#FF5200]'
                      : 'text-[#3D4152] hover:bg-[#F2F2F3] hover:text-[#02060C]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.3 : 1.9} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div
            className={`hidden border-t p-4 pb-20 text-[11px] md:block ${
              isOps ? 'border-[#FFE8DA] text-[#6E5649]' : 'border-[#E9E9EB] text-[#686B78]'
            }`}
          >
            <div className="font-bold text-[#02060C]">Shared Canonical DB</div>
            <p className="mt-0.5">Live synced across Student, Partner &amp; Ops views.</p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className={`sticky top-0 z-20 flex h-[64px] items-center justify-between gap-3 px-4 md:px-6 ${
              isOps
                ? 'border-b border-[#FFE4D4] bg-white/80 backdrop-blur-md shadow-[0_8px_24px_-18px_rgba(255,82,0,0.3)]'
                : 'sw-header-shadow bg-white'
            }`}
          >
            <ProvenanceBadge
              kind={portal === 'operations' ? 'simulated' : 'demo'}
              label={portal === 'operations' ? 'Simulated dispatch' : 'Demo partner data'}
            />
            <RoleMenu />
          </header>

          <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 md:px-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
