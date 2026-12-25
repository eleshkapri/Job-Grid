import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import RouteLoader from './components/RouteLoader';
import AdminRoute from './features/Admin/components/AdminRoute';

// Route-level code splitting keeps Three.js, Admin Console, and ATS Studio out of initial chunk
const LandingPage = lazy(() => import('./features/Landing/pages/LandingPage'));
const LoginPage = lazy(() => import('./features/Auth/pages/LoginPage'));
const SignupPage = lazy(() => import('./features/Auth/pages/SignupPage'));
const DashboardPage = lazy(() => import('./features/Dashboard/pages/DashboardPage'));
const JobsPage = lazy(() => import('./features/Jobs/pages/JobsPage'));
const ApplicationsPage = lazy(() => import('./features/Applications/pages/ApplicationsPage'));
const ProfilePage = lazy(() => import('./features/Profile/pages/ProfilePage'));
const AtsStudioPage = lazy(() => import('./features/Ats/pages/AtsStudioPage'));
const AtsReportPage = lazy(() => import('./features/Ats/pages/AtsReportPage'));
const AdminLoginPage = lazy(() => import('./features/Admin/pages/AdminLoginPage'));
const AdminConsolePage = lazy(() => import('./features/Admin/pages/AdminConsolePage'));
const ContactPage = lazy(() =>
  import('./features/Info/pages/InfoPages').then((m) => ({ default: m.ContactPage }))
);
const ExtensionGuidePage = lazy(() =>
  import('./features/Info/pages/InfoPages').then((m) => ({ default: m.ExtensionGuidePage }))
);
const PrivacyPage = lazy(() =>
  import('./features/Info/pages/InfoPages').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./features/Info/pages/InfoPages').then((m) => ({ default: m.TermsPage }))
);

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/jobs" element={<JobsPage />} />
        <Route path="/extension" element={<ExtensionGuidePage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />

        {/* Private operator console (not linked from public UI) */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <AdminConsolePage />
            </AdminRoute>
          }
        />

        {/* Protected candidate workspace routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/applications"
          element={
            <ProtectedRoute>
              <ApplicationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ats"
          element={
            <ProtectedRoute>
              <AtsStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ats/:reportId"
          element={
            <ProtectedRoute>
              <AtsReportPage />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </Suspense>
  );
}
