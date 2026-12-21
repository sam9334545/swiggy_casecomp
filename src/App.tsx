import { Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import type { UserRole } from '@shared/types';
import { DashboardLayout, StudentLayout } from '@/components/layout/AppShell';
import { LoadingState } from '@/components/ui/Badges';
import LoginPage from '@/pages/LoginPage';
import StudentHomePage from '@/pages/student/StudentHomePage';
import CampusSlotPage from '@/pages/student/CampusSlotPage';
import MealPassPage from '@/pages/student/MealPassPage';
import MealCalendarPage from '@/pages/student/MealCalendarPage';
import StudentOrdersPage from '@/pages/student/StudentOrdersPage';
import StudentProfilePage from '@/pages/student/StudentProfilePage';
import {
  RestaurantDemandSection,
  RestaurantMealPassSection,
  RestaurantOrdersSection,
  RestaurantOverviewSection,
} from '@/pages/restaurant/RestaurantDashboardPage';
import {
  OpsActiveBatchesSection,
  OpsAnalyticsSection,
  OpsBatchPlannerSection,
  OpsDemandSection,
  OpsOverviewSection,
} from '@/pages/operations/OperationsDashboardPage';
import {
  TiffinCalendarPage,
  TiffinExplorePage,
  TiffinGroupsPage,
  TiffinHubPage,
  TiffinLoopPage,
  TiffinProviderDetailPage,
  TiffinTrialPage,
} from '@/pages/student/TiffinPages';
import {
  OperationsTiffinPage,
  TiffinUncleContainersPage,
  TiffinUncleMenuPage,
  TiffinUncleOverviewPage,
  TiffinUnclePerformancePage,
} from '@/pages/tiffin/TiffinPortals';
import { GuardianAgent } from '@/components/guardian/GuardianGuide';

function homePathForRole(role: UserRole): string {
  if (role === 'restaurant_partner') return '/restaurant';
  if (role === 'tiffin_provider') return '/tiffin-uncle';
  if (role === 'operations_admin' || role === 'platform_admin') return '/operations';
  return '/student';
}

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5]">
        <LoadingState label="Restoring CampusBite session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }
  return <>{children}</>;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5]">
        <LoadingState label="Loading CampusBite..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homePathForRole(user.role)} replace />;
}

export default function App() {
  return (
    <>
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      {/* Student Portal */}
      <Route
        path="/student/*"
        element={
          <ProtectedRoute allowedRoles={['student']}>
            <StudentLayout>
              <Routes>
                <Route index element={<StudentHomePage />} />
                <Route path="campusslot" element={<CampusSlotPage />} />
                <Route path="meal-pass" element={<MealPassPage />} />
                <Route path="calendar" element={<MealCalendarPage />} />
                <Route path="orders" element={<StudentOrdersPage />} />
                <Route path="profile" element={<StudentProfilePage />} />
                <Route path="tiffin" element={<TiffinHubPage />} />
                <Route path="tiffin/explore" element={<TiffinExplorePage />} />
                <Route path="tiffin/provider/:id" element={<TiffinProviderDetailPage />} />
                <Route path="tiffin/subscribe/:id" element={<TiffinProviderDetailPage />} />
                <Route path="tiffin/calendar" element={<TiffinCalendarPage />} />
                <Route path="tiffin/trial" element={<TiffinTrialPage />} />
                <Route path="tiffin/containers" element={<TiffinLoopPage />} />
                <Route path="tiffin/groups" element={<TiffinGroupsPage />} />
                <Route path="*" element={<Navigate to="/student" replace />} />
              </Routes>
            </StudentLayout>
          </ProtectedRoute>
        }
      />

      {/* Restaurant Partner Dashboard */}
      <Route
        path="/restaurant/*"
        element={
          <ProtectedRoute allowedRoles={['restaurant_partner', 'operations_admin', 'platform_admin']}>
            <DashboardLayout portal="restaurant">
              <Routes>
                <Route index element={<RestaurantOverviewSection />} />
                <Route path="orders" element={<RestaurantOrdersSection />} />
                <Route path="demand" element={<RestaurantDemandSection />} />
                <Route path="meal-passes" element={<RestaurantMealPassSection />} />
                <Route path="*" element={<Navigate to="/restaurant" replace />} />
              </Routes>
            </DashboardLayout>
          </ProtectedRoute>
        }
      />

      {/* Tiffin Uncle Provider Portal (separate from restaurant_partner!) */}
      <Route
        path="/tiffin-uncle/*"
        element={
          <ProtectedRoute allowedRoles={['tiffin_provider', 'operations_admin', 'platform_admin']}>
            <DashboardLayout portal="tiffin_uncle">
              <Routes>
                <Route index element={<TiffinUncleOverviewPage />} />
                <Route path="orders" element={<TiffinUncleOverviewPage />} />
                <Route path="menu" element={<TiffinUncleMenuPage />} />
                <Route path="containers" element={<TiffinUncleContainersPage />} />
                <Route path="performance" element={<TiffinUnclePerformancePage />} />
                <Route path="*" element={<Navigate to="/tiffin-uncle" replace />} />
              </Routes>
            </DashboardLayout>
          </ProtectedRoute>
        }
      />

      {/* Operations Dashboard (Prototype Simulated Dispatch) */}
      <Route
        path="/operations/*"
        element={
          <ProtectedRoute allowedRoles={['operations_admin', 'platform_admin']}>
            <DashboardLayout portal="operations">
              <Routes>
                <Route index element={<OpsOverviewSection />} />
                <Route path="demand" element={<OpsDemandSection />} />
                <Route path="batch-planner" element={<OpsBatchPlannerSection />} />
                <Route path="batches" element={<OpsActiveBatchesSection />} />
                <Route path="analytics" element={<OpsAnalyticsSection />} />
                <Route path="tiffin" element={<OperationsTiffinPage />} />
                <Route path="tiffin/*" element={<OperationsTiffinPage />} />
                <Route path="*" element={<Navigate to="/operations" replace />} />
              </Routes>
            </DashboardLayout>
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    <GuardianAgent />
    </>
  );
}
