import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { CategoriesPage } from './pages/CategoriesPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { InventoryPage } from './pages/InventoryPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProductsPage } from './pages/ProductsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SalesPage } from './pages/SalesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SetupWorkspacePage } from './pages/SetupWorkspacePage';
import { StockMovementsPage } from './pages/StockMovementsPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { Permission } from './types/rbac';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function ShellRoute({
  permission,
  children,
}: {
  permission?: Permission;
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute requiredPermission={permission}>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />

                <Route
                  path="/"
                  element={
                    <ShellRoute permission="dashboard:view">
                      <DashboardPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/setup"
                  element={
                    <ShellRoute permission="settings:business">
                      <SetupWorkspacePage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/inventory"
                  element={
                    <ShellRoute permission="inventory:view">
                      <InventoryPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/products"
                  element={
                    <ShellRoute permission="products:view">
                      <ProductsPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/categories"
                  element={
                    <ShellRoute permission="categories:view">
                      <CategoriesPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/stock-movements"
                  element={
                    <ShellRoute permission="inventory:view">
                      <StockMovementsPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/purchases"
                  element={
                    <ShellRoute permission="purchases:view">
                      <PurchasesPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/suppliers"
                  element={
                    <ShellRoute permission="suppliers:view">
                      <SuppliersPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/sales"
                  element={
                    <ShellRoute permission="sales:view">
                      <SalesPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/customers"
                  element={
                    <ShellRoute permission="customers:view">
                      <CustomersPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/invoices"
                  element={
                    <ShellRoute permission="invoices:view">
                      <InvoicesPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/employees"
                  element={
                    <ShellRoute permission="employees:view">
                      <EmployeesPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/reports"
                  element={
                    <ShellRoute permission="reports:view">
                      <ReportsPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/notifications"
                  element={
                    <ShellRoute permission="notifications:view">
                      <NotificationsPage />
                    </ShellRoute>
                  }
                />

                <Route
                  path="/settings"
                  element={
                    <ShellRoute permission="settings:profile">
                      <SettingsPage />
                    </ShellRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
            <Toaster position="top-right" richColors closeButton />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
