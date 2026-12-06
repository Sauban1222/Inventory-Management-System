import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Permission } from '../../types/rbac';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';

export function ProtectedRoute({
  children,
  requiredPermission,
}: {
  children: React.ReactNode;
  requiredPermission?: Permission;
}) {
  const { firebaseUser, profile, loading, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 max-w-lg mx-auto mt-10 text-center">
        <div className="w-11 h-11 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center justify-center text-red-600 mx-auto mb-3">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Restricted Access
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Your current role does not include permission to access this module.
          Contact a Super Admin if you require operational access.
        </p>
        <div className="mt-5">
          <Button variant="secondary" onClick={() => window.history.back()}>
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
