import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CreditCard,
  PackageX,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  removeNotification,
} from '../services/adminService';
import { AppNotification } from '../types/domain';
import { formatDateTime } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';

function getNotificationIcon(type: AppNotification['type']) {
  switch (type) {
    case 'low_stock':
      return <AlertTriangle className="w-4 h-4 text-[#D97706]" />;
    case 'out_of_stock':
      return <PackageX className="w-4 h-4 text-[#DC2626]" />;
    case 'new_sale':
      return <ShoppingCart className="w-4 h-4 text-[#16A34A]" />;
    case 'new_purchase':
      return <ShoppingBag className="w-4 h-4 text-[#2563EB]" />;
    case 'payment_received':
      return <CreditCard className="w-4 h-4 text-[#16A34A]" />;
    case 'employee_activity':
      return <UserCheck className="w-4 h-4 text-slate-600" />;
    default:
      return <Bell className="w-4 h-4 text-slate-500" />;
  }
}

export function NotificationsPage() {
  const { profile, hasPermission } = useAuth();
  const canDelete =
    profile?.role === 'super_admin' || profile?.role === 'manager';
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', profile?.role],
    queryFn: () => listNotifications(profile!.role),
    enabled: Boolean(profile) && hasPermission('notifications:view'),
  });

  const unreadIds = useMemo(
    () =>
      (notificationsQuery.data || [])
        .filter((n) => !n.isRead)
        .map((n) => n.id),
    [notificationsQuery.data]
  );

  const displayed = useMemo(() => {
    const list = notificationsQuery.data || [];
    if (filter === 'unread') return list.filter((n) => !n.isRead);
    return list;
  }, [notificationsQuery.data, filter]);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch {
      toast.error('Failed to mark notification as read.');
    }
  };

  const handleMarkAll = async () => {
    if (unreadIds.length === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(unreadIds);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Unable to update notifications.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await removeNotification(id);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Notification dismissed');
    } catch {
      toast.error('Failed to delete notification.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Operational alerts generated from live inventory levels, sales, purchases, and payments."
        actions={
          unreadIds.length > 0 && (
            <Button
              variant="secondary"
              onClick={handleMarkAll}
              loading={markingAll}
              icon={<CheckCheck className="w-4 h-4" />}
            >
              Mark All Read ({unreadIds.length})
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All ({notificationsQuery.data?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filter === 'unread'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Unread ({unreadIds.length})
            </button>
          </div>
        </div>

        <CardContent className="p-0">
          {notificationsQuery.isLoading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : displayed.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-5 h-5" />}
              title={
                filter === 'unread'
                  ? 'No unread notifications'
                  : 'No notifications yet'
              }
              description="System alerts for low stock, completed sales, and purchase receipts will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {displayed.map((n) => (
                <div
                  key={n.id}
                  className={`px-5 py-4 flex items-start justify-between gap-4 transition-colors ${
                    !n.isRead
                      ? 'bg-blue-50/30 dark:bg-blue-950/15'
                      : 'bg-transparent'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      {getNotificationIcon(n.type)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {n.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {n.message}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(n.createdAt)}
                        {!n.isRead && ' · Unread'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!n.isRead && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleMarkRead(n.id)}
                      >
                        Mark Read
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(n.id)}
                        aria-label="Delete notification"
                      >
                        <Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
