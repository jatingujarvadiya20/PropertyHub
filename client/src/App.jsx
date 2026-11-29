import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useSiteSettings } from './context/SiteSettingsContext';
import PublicLayout from './components/layout/PublicLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import FloatingAssistant from './components/assistant/FloatingAssistant';
import MaintenanceGate from './components/system/MaintenanceGate';
import ErrorBoundary from './components/system/ErrorBoundary';
import { LoadingScreen, Button } from './components/ui/Primitives';

const HomePage = lazy(() => import('./pages/public/HomePage'));
const Properties = lazy(() => import('./pages/public/PropertiesPage'));
const Pg = lazy(() => import('./pages/public/PgPage'));
const PropertyDetail = lazy(() => import('./pages/public/PropertyDetailPage'));
const Compare = lazy(() => import('./pages/public/ComparePage'));
const About = lazy(() => import('./pages/public/AboutPage'));
const Contact = lazy(() => import('./pages/public/ContactPage'));
const Login = lazy(() => import('./pages/auth/LoginPage'));
const Register = lazy(() => import('./pages/auth/RegisterPage'));
const Forgot = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const Reset = lazy(() => import('./pages/auth/ResetPasswordPage'));
const Verify = lazy(() => import('./pages/auth/VerifyEmailPage'));

const DashboardHome = lazy(() => import('./pages/dashboard/DashboardHome'));
const PropertiesAdmin = lazy(() => import('./pages/dashboard/PropertiesPage'));
const PropertyForm = lazy(() => import('./pages/dashboard/PropertyFormPage'));
const Approvals = lazy(() => import('./pages/dashboard/ApprovalsPage'));
const UsersPage = lazy(() => import('./pages/dashboard/UsersPage'));
const RentalsPage = lazy(() => import('./pages/dashboard/RentalsPage'));
const RentalDetail = lazy(() => import('./pages/dashboard/RentalDetailPage'));
const AgreementsPage = lazy(() => import('./pages/dashboard/AgreementsPage'));
const ApplicationsPage = lazy(() => import('./pages/dashboard/ApplicationsPage'));
const PaymentsPage = lazy(() => import('./pages/dashboard/PaymentsPage'));
const MaintenancePage = lazy(() => import('./pages/dashboard/MaintenancePage'));
const InquiriesPage = lazy(() => import('./pages/dashboard/InquiriesPage'));
const AppointmentsPage = lazy(() => import('./pages/dashboard/AppointmentsPage'));
const FavoritesPage = lazy(() => import('./pages/dashboard/FavoritesPage'));
const MessagesPage = lazy(() => import('./pages/dashboard/MessagesPage'));
const NotificationsPage = lazy(() => import('./pages/dashboard/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/dashboard/ProfilePage'));
const ReportsPage = lazy(() => import('./pages/dashboard/ReportsPage'));
const AuditLogsPage = lazy(() => import('./pages/dashboard/AuditLogsPage'));
const SettingsPage = lazy(() => import('./pages/dashboard/SettingsPage'));
const ReviewsPage = lazy(() => import('./pages/dashboard/ReviewsPage'));
const AssistantPage = lazy(() => import('./pages/dashboard/AssistantPage'));
const GoogleImportPage = lazy(() => import('./pages/dashboard/GoogleImportPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/dashboard')) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen label="Checking your session…" />;
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="max-w-md text-center">
          <p className="font-display text-6xl font-extrabold text-brand-600">403</p>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-navy-900">You don't have access to this area</h1>
          <p className="mt-2 text-sm text-navy-500">Your account role ({user.role}) cannot open this page. Head back to your own dashboard.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button to="/dashboard" icon={Home}>My dashboard</Button>
            <Button to="/properties" variant="outline">Browse properties</Button>
          </div>
        </div>
      </div>
    );
  }
  return children;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen label="Loading…" />;
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}

function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6">
      <div className="text-center">
        <p className="font-display text-[90px] font-extrabold leading-none text-navy-100">404</p>
        <h1 className="-mt-4 font-display text-2xl font-extrabold text-navy-900">This page has moved out</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-navy-500">The link may be broken, or the listing may no longer be available.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button to="/" icon={ArrowLeft}>Back to home</Button>
          <Button to="/properties" variant="outline">Browse properties</Button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const { user } = useAuth();
  const { maintenance } = useSiteSettings();
  const location = useLocation();
  const isHomePage = location.pathname === '/';
  const assistantAllowed = isHomePage && (!maintenance.active || user?.role === 'superadmin');

  return (
    <ErrorBoundary>
      <MaintenanceGate>
        <ScrollToTop />
      {assistantAllowed && <FloatingAssistant />}
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="properties" element={<Properties />} />
            <Route path="pg" element={<Pg />} />
            <Route path="pg/:idOrSlug" element={<PropertyDetail />} />
            <Route path="properties/:idOrSlug" element={<PropertyDetail />} />
            <Route path="compare" element={<Compare />} />
            <Route path="about" element={<About />} />
            <Route path="contact" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="/forgot-password" element={<GuestOnly><Forgot /></GuestOnly>} />
          <Route path="/reset-password" element={<GuestOnly><Reset /></GuestOnly>} />
          <Route path="/verify-email" element={<Verify />} />

          <Route
            path="/dashboard"
            element={
              <Protected>
                <DashboardLayout />
              </Protected>
            }
          >
            <Route index element={<DashboardHome />} />
            <Route path="properties" element={<PropertiesAdmin />} />
            <Route path="properties/new" element={<Protected roles={['owner', 'agent', 'superadmin']}><PropertyForm /></Protected>} />
            <Route path="properties/:id/edit" element={<Protected roles={['owner', 'agent', 'superadmin']}><PropertyForm /></Protected>} />
            <Route path="approvals" element={<Protected roles={['superadmin']}><Approvals /></Protected>} />
            <Route path="users" element={<Protected roles={['superadmin']}><UsersPage /></Protected>} />
            <Route path="rentals" element={<RentalsPage />} />
            <Route path="rentals/:id" element={<RentalDetail />} />
            <Route path="agreements" element={<AgreementsPage />} />
            <Route path="applications" element={<ApplicationsPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="maintenance" element={<MaintenancePage />} />
            <Route path="inquiries" element={<InquiriesPage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="favorites" element={<FavoritesPage />} />
            <Route path="messages" element={<MessagesPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="reports" element={<Protected roles={['owner', 'agent', 'superadmin']}><ReportsPage /></Protected>} />
            <Route path="audit-logs" element={<Protected roles={['superadmin']}><AuditLogsPage /></Protected>} />
            <Route path="settings" element={<Protected roles={['superadmin']}><SettingsPage /></Protected>} />
            <Route path="reviews" element={<Protected roles={['superadmin']}><ReviewsPage /></Protected>} />
            <Route path="assistant" element={<AssistantPage />} />
            <Route path="google-import" element={<Protected roles={['superadmin']}><GoogleImportPage /></Protected>} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </MaintenanceGate>
    </ErrorBoundary>
  );
}
