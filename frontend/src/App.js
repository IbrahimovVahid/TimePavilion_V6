import React, { lazy, Suspense } from 'react';
import './App.css';
import './mobile-responsive.css';
import './dark-mode.css';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SidebarProvider } from './context/SidebarContext';
import { Toaster } from './components/ui/toaster';
import OfflineDetector from './components/OfflineDetector';

// Lazy load all pages for better performance
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Schedule = lazy(() => import('./pages/Schedule'));
const TimeTracking = lazy(() => import('./features/time-tracking/TimeTrackingRefactored'));
const Team = lazy(() => import('./pages/Team'));
const Settings = lazy(() => import('./pages/Settings'));
const CityEditor = lazy(() => import('./pages/CityEditor'));
const AssetLibrary = lazy(() => import('./pages/AssetLibrary'));
const TaskV2 = lazy(() => import('./pages/TaskV2'));
const ScenarioEditor = lazy(() => import('./pages/ScenarioEditor'));

// Loading fallback component
const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
      <p className="text-gray-600 dark:text-gray-400">Loading...</p>
    </div>
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <Navigate to="/login" />;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  // Allow access to login page when not authenticated
  // If already authenticated, redirect to dashboard
  return !isAuthenticated ? children : <Navigate to="/dashboard" replace />;
};

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        } />
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        } />
        <Route path="/schedule" element={
          <ProtectedRoute>
            <Schedule />
          </ProtectedRoute>
        } />
        <Route path="/time-tracking" element={
          <ProtectedRoute>
            <TimeTracking />
          </ProtectedRoute>
        } />
        <Route path="/tasks" element={
          <ProtectedRoute>
            <Navigate to="/task-v2" replace />
          </ProtectedRoute>
        } />
        <Route path="/team" element={
          <ProtectedRoute>
            <Team />
          </ProtectedRoute>
        } />
        <Route path="/city-editor" element={
          <ProtectedRoute>
            <CityEditor />
          </ProtectedRoute>
        } />
        <Route path="/asset-library" element={
          <ProtectedRoute>
            <AssetLibrary />
          </ProtectedRoute>
        } />
        <Route path="/task-v2" element={
          <ProtectedRoute>
            <TaskV2 />
          </ProtectedRoute>
        } />
        <Route path="/scenario" element={
          <ProtectedRoute>
            <ScenarioEditor />
          </ProtectedRoute>
        } />
        <Route path="/settings" element={
          <ProtectedRoute>
            <Settings />
          </ProtectedRoute>
        } />
        <Route path="/" element={<Navigate to="/login" />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <div className="App min-h-screen bg-white dark:bg-gray-900 transition-colors duration-200">
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <SidebarProvider>
              {/* Offline Detection - Shows overlay when no internet */}
              <OfflineDetector />

              <AppRoutes />
              <Toaster />
            </SidebarProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
