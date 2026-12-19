import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './config/theme';
import { AuthProvider } from './features/auth/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage from './features/landing/LandingPage';
import LoginPage from './features/auth/LoginPage';
import SignupPage from './features/auth/SignupPage';
import DashboardPage from './features/dashboard/DashboardPage';
import JobsPage from './features/jobs/JobsPage';
import ApplicationsPage from './features/applications/ApplicationsPage';
import ProfilePage from './features/profile/ProfilePage';
import AtsStudioPage from './features/ats/AtsStudioPage';
import AtsReportPage from './features/ats/AtsReportPage';
import AdminRoute from './features/admin/AdminRoute';
import AdminLoginPage from './features/admin/AdminLoginPage';
import AdminConsolePage from './features/admin/AdminConsolePage';
import {
  ContactPage,
  ExtensionGuidePage,
  PrivacyPage,
  TermsPage,
} from './features/info/InfoPages';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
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
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
