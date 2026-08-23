// ============================================================
// App — Root Component & Route Definitions
// ============================================================
// This component sets up the provider hierarchy and routing:
//   ErrorBoundary → AuthProvider → ToastProvider → Router → Routes
//
// Route structure:
//   /login, /register       — Public (no auth required)
//   / (and nested routes)   — Private (redirects to /login if not authenticated)
//   *                        — Catch-all redirects to /
// ============================================================

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import POS from './pages/POS';
import Sales from './pages/Sales';
import Customers from './pages/Customers';
import Employees from './pages/Employees';
import Profile from './pages/Profile';
import AuditLogs from './pages/AuditLogs';
import Deliveries from './pages/Deliveries';
import Reports from './pages/Reports';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import RecoverLogin from './pages/RecoverLogin';
import RequiredPasswordChange from './pages/RequiredPasswordChange';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingScreen from './components/LoadingScreen';
import { ToastProvider } from './components/ToastContext';

/**
 * PrivateRoute — Guard component that checks authentication.
 * Shows a loading screen while auth state is being determined,
 * redirects to /login if no user is authenticated.
 */
const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" />;
  if (user.forcePasswordChange && location.pathname !== '/change-password-required') {
    return <Navigate to="/change-password-required" replace />;
  }
  if (!user.forcePasswordChange && location.pathname === '/change-password-required') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <Router>
            <Routes>
              {/* Public routes — no authentication required */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/recover-login" element={<RecoverLogin />} />
              <Route path="/change-password-required" element={<PrivateRoute><RequiredPasswordChange /></PrivateRoute>} />

              {/* Protected routes — wrapped in Layout (sidebar + header) */}
              <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
                <Route index element={<Dashboard />} />           {/* Home: stats overview */}
                <Route path="inventory" element={<Inventory />} /> {/* Medicine inventory CRUD */}
                <Route path="pos" element={<POS />} />           {/* Point of Sale checkout */}
                <Route path="sales" element={<Sales />} />       {/* Sales history */}
                <Route path="customers" element={<Customers />} /> {/* Customer directory */}
                <Route path="employees" element={<Employees />} /> {/* Staff management (admin) */}
                <Route path="audit-logs" element={<AuditLogs />} /> {/* Activity log (admin) */}
                <Route path="deliveries" element={<Deliveries />} /> {/* Delivery scheduling */}
                <Route path="reports" element={<Reports />} /> {/* Business reports */}
                <Route path="profile" element={<Profile />} />   {/* Personal profile */}
              </Route>

              {/* Catch-all: redirect unknown paths to home */}
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </Router>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
};

export default App;
