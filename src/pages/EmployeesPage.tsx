import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Eye,
  Pencil,
  Plus,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  EmployeeDirectoryEntry,
  inviteEmployee,
  listEmployeesAndInvites,
  toggleEmployeeStatus,
  updateEmployeeRecord,
} from '../services/adminService';
import { ROLE_LABELS, UserRole } from '../types/rbac';
import { formatDate } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select } from '../components/ui/Input';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const employeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().email('Enter a valid email address.'),
  phone: z.string().trim().max(40).optional(),
  employeeCode: z.string().trim().max(32).optional(),
  department: z.string().trim().max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  role: z.enum(['super_admin', 'manager', 'staff']),
  joiningDate: z.string().trim().max(32).optional(),
});

type EmployeeFormValues = z.infer<typeof employeeSchema>;

export function EmployeesPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('employees:manage');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] =
    useState<EmployeeDirectoryEntry | null>(null);
  const [viewingEntry, setViewingEntry] =
    useState<EmployeeDirectoryEntry | null>(null);
  const [statusTarget, setStatusTarget] =
    useState<EmployeeDirectoryEntry | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: listEmployeesAndInvites,
    enabled: Boolean(profile),
  });

  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      employeeCode: '',
      department: 'Operations',
      jobTitle: 'Operations Associate',
      role: 'staff',
      joiningDate: new Date().toISOString().slice(0, 10),
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (employeesQuery.data || []).filter((e) => {
      if (roleFilter !== 'all' && e.role !== roleFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q) ||
        (e.employeeCode || '').toLowerCase().includes(q)
      );
    });
  }, [employeesQuery.data, search, roleFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const openInvite = () => {
    setEditingEntry(null);
    form.reset({
      fullName: '',
      email: '',
      phone: '',
      employeeCode: '',
      department: 'Operations',
      jobTitle: 'Operations Associate',
      role: 'staff',
      joiningDate: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const openEdit = (entry: EmployeeDirectoryEntry) => {
    setEditingEntry(entry);
    form.reset({
      fullName: entry.fullName,
      email: entry.email,
      phone: entry.phone || '',
      employeeCode: entry.employeeCode || '',
      department: entry.department || '',
      jobTitle: entry.jobTitle || '',
      role: entry.role,
      joiningDate: entry.joiningDate || '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: EmployeeFormValues) => {
    if (!profile) return;
    try {
      if (editingEntry) {
        await updateEmployeeRecord(editingEntry, {
          ...values,
          accountStatus: editingEntry.accountStatus,
        });
        toast.success('Employee profile updated');
      } else {
        await inviteEmployee({
          adminUid: profile.uid,
          ...values,
        });
        toast.success(
          `Employee provisioned. When ${values.email} signs in with Google, their ${ROLE_LABELS[values.role]} access activates automatically.`
        );
      }
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save employee.');
    }
  };

  const confirmToggleStatus = async () => {
    if (!statusTarget) return;
    setStatusLoading(true);
    const nextStatus =
      statusTarget.accountStatus === 'active' ? 'inactive' : 'active';
    try {
      await toggleEmployeeStatus(statusTarget, nextStatus);
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast.success(
        `Account ${nextStatus === 'active' ? 'activated' : 'deactivated'}`
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setStatusLoading(false);
    }
  };

  const columns: ColumnDef<EmployeeDirectoryEntry>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (e) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {e.fullName}
          </p>
          <p className="text-xs text-slate-500">
            {e.email} ·{' '}
            <span className="font-mono">{e.employeeCode || 'Pending'}</span>
          </p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Department & Title',
      render: (e) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {e.department || '—'}
          </p>
          <p className="text-slate-500">{e.jobTitle || '—'}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (e) => (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
          {ROLE_LABELS[e.role]}
          {e.source === 'invited' && ' · Invited'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => (
        <StatusIndicator
          tone={e.accountStatus === 'active' ? 'success' : 'danger'}
          label={e.accountStatus === 'active' ? 'Active' : 'Inactive'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (e) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingEntry(e)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            View
          </Button>
          {canManage && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit(e)}
                icon={<Pencil className="w-3.5 h-3.5" />}
              >
                Edit
              </Button>
              {e.uid !== profile?.uid && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStatusTarget(e)}
                  className={
                    e.accountStatus === 'active'
                      ? 'text-red-600 hover:text-red-700'
                      : 'text-[#16A34A] hover:text-emerald-700'
                  }
                  icon={
                    e.accountStatus === 'active' ? (
                      <UserMinus className="w-3.5 h-3.5" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {e.accountStatus === 'active' ? 'Deactivate' : 'Activate'}
                </Button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees"
        description="Provision employee accounts, assign RBAC roles, and manage access status."
        actions={
          canManage && (
            <Button
              variant="primary"
              onClick={openInvite}
              icon={<Plus className="w-4 h-4" />}
            >
              Add Employee
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Search name, email, employee ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'all' | UserRole);
                setPage(1);
              }}
            >
              <option value="all">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="manager">Manager</option>
              <option value="staff">Staff</option>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {employeesQuery.isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : (
            <DataTable
              columns={columns}
              data={paginated}
              keyExtractor={(e) => e.id}
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  icon={<UserCheck className="w-5 h-5" />}
                  title="No employees found"
                  description="Provision team members to grant role-scoped access to NexStock."
                />
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEntry ? 'Edit Employee' : 'Provision Employee Account'}
        description={
          editingEntry
            ? `Updating access profile for ${editingEntry.email}`
            : 'Pre-assign role and department. The user signs in securely via Google with this email.'
        }
        maxWidth="lg"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              required
              error={form.formState.errors.fullName?.message}
              {...form.register('fullName')}
            />
            <Input
              label="Work Email"
              type="email"
              required
              disabled={Boolean(editingEntry)}
              error={form.formState.errors.email?.message}
              {...form.register('email')}
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Input
              label="Employee ID"
              placeholder="e.g., NX-1042"
              error={form.formState.errors.employeeCode?.message}
              {...form.register('employeeCode')}
            />
            <Input
              label="Phone"
              error={form.formState.errors.phone?.message}
              {...form.register('phone')}
            />
            <Input
              label="Joining Date"
              type="date"
              error={form.formState.errors.joiningDate?.message}
              {...form.register('joiningDate')}
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Input
              label="Department"
              error={form.formState.errors.department?.message}
              {...form.register('department')}
            />
            <Input
              label="Job Title"
              error={form.formState.errors.jobTitle?.message}
              {...form.register('jobTitle')}
            />
            <Select
              label="Assigned Role"
              required
              error={form.formState.errors.role?.message}
              {...form.register('role')}
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
              <option value="super_admin">Super Admin</option>
            </Select>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={form.formState.isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={form.formState.isSubmitting}
            >
              {editingEntry ? 'Save Changes' : 'Provision Employee'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewingEntry)}
        onClose={() => setViewingEntry(null)}
        title={viewingEntry?.fullName || 'Employee Profile'}
        description={viewingEntry?.email}
        maxWidth="md"
      >
        {viewingEntry && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Role</span>
              <p className="mt-0.5 font-semibold">
                {ROLE_LABELS[viewingEntry.role]}
              </p>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Employee ID</span>
              <p className="mt-0.5 font-semibold font-mono">
                {viewingEntry.employeeCode || '—'}
              </p>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Department</span>
              <p className="mt-0.5 font-semibold">
                {viewingEntry.department || '—'}
              </p>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Joining Date</span>
              <p className="mt-0.5 font-semibold tabular-nums">
                {viewingEntry.joiningDate || formatDate(viewingEntry.createdAt)}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={confirmToggleStatus}
        title={
          statusTarget?.accountStatus === 'active'
            ? 'Deactivate Employee'
            : 'Activate Employee'
        }
        message={
          statusTarget?.accountStatus === 'active'
            ? `Deactivate ${statusTarget?.fullName}? They will immediately lose access to NexStock.`
            : `Re-activate ${statusTarget?.fullName}'s account?`
        }
        confirmLabel={
          statusTarget?.accountStatus === 'active' ? 'Deactivate' : 'Activate'
        }
        variant={statusTarget?.accountStatus === 'active' ? 'danger' : 'primary'}
        loading={statusLoading}
      />
    </div>
  );
}
