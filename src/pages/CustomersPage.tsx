import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  listCustomers,
  listSales,
  removeCustomer,
  saveCustomer,
} from '../services/operationsService';
import { Customer } from '../types/domain';
import { formatCurrency, formatDate } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select, Textarea } from '../components/ui/Input';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const customerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name is required.').max(120),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  customerType: z.enum(['retail', 'wholesale', 'enterprise']),
  notes: z.string().trim().max(1000).optional(),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

export function CustomersPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('customers:manage');
  const canCreate = hasPermission('sales:create');
  const canDelete = profile?.role === 'super_admin';
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | Customer['customerType']>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: listCustomers,
    enabled: Boolean(profile),
  });

  const salesQuery = useQuery({
    queryKey: ['sales'],
    queryFn: listSales,
    enabled: Boolean(profile),
  });

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      customerType: 'retail',
      notes: '',
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (customersQuery.data || []).filter((c) => {
      if (typeFilter !== 'all' && c.customerType !== typeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q)
      );
    });
  }, [customersQuery.data, search, typeFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const customerOrders = useMemo(() => {
    if (!viewingCustomer) return [];
    return (salesQuery.data || []).filter(
      (s) => s.customerId === viewingCustomer.id
    );
  }, [salesQuery.data, viewingCustomer]);

  const openCreate = () => {
    setEditingCustomer(null);
    form.reset({
      name: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      customerType: 'retail',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    form.reset({
      name: c.name,
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      city: c.city || '',
      customerType: c.customerType,
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: CustomerFormValues) => {
    if (!profile) return;
    try {
      await saveCustomer(profile.uid, {
        id: editingCustomer?.id,
        ...values,
      });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success(editingCustomer ? 'Customer updated' : 'Customer added');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save customer.');
    }
  };

  const confirmDelete = async () => {
    if (!deletingCustomer) return;
    setDeleteLoading(true);
    try {
      await removeCustomer(deletingCustomer.id);
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer deleted');
      setDeletingCustomer(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete customer.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const columns: ColumnDef<Customer>[] = [
    {
      key: 'name',
      header: 'Customer',
      render: (c) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {c.name}
          </p>
          <p className="text-xs text-slate-500 capitalize">
            {c.customerType} account
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (c) => (
        <div className="text-xs">
          <p className="text-slate-800 dark:text-slate-200">{c.email || '—'}</p>
          {c.phone && <p className="text-slate-500">{c.phone}</p>}
        </div>
      ),
    },
    {
      key: 'city',
      header: 'City',
      render: (c) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {c.city || '—'}
        </span>
      ),
    },
    {
      key: 'created',
      header: 'Added',
      render: (c) => (
        <span className="text-xs text-slate-500 tabular-nums">
          {formatDate(c.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingCustomer(c)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            Profile
          </Button>
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEdit(c)}
              icon={<Pencil className="w-3.5 h-3.5" />}
            >
              Edit
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeletingCustomer(c)}
              className="text-red-600 hover:text-red-700"
              icon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Delete
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage retail, wholesale, and enterprise accounts with complete order histories."
        actions={
          canCreate && (
            <Button
              variant="primary"
              onClick={openCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              Add Customer
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Search customer name, email, city..."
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
              aria-label="Filter customer type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(
                  e.target.value as 'all' | Customer['customerType']
                );
                setPage(1);
              }}
            >
              <option value="all">All Customer Types</option>
              <option value="retail">Retail</option>
              <option value="wholesale">Wholesale</option>
              <option value="enterprise">Enterprise</option>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {customersQuery.isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : (
            <DataTable
              columns={columns}
              data={paginated}
              keyExtractor={(c) => c.id}
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  icon={<Users className="w-5 h-5" />}
                  title="No customers found"
                  description="Add customer profiles to track invoices and purchase patterns."
                  action={
                    canCreate ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={openCreate}
                        icon={<Plus className="w-4 h-4" />}
                      >
                        Add Customer
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
        maxWidth="lg"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Customer / Company Name"
              required
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
            <Select
              label="Customer Type"
              required
              error={form.formState.errors.customerType?.message}
              {...form.register('customerType')}
            >
              <option value="retail">Retail</option>
              <option value="wholesale">Wholesale</option>
              <option value="enterprise">Enterprise</option>
            </Select>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Email"
              type="email"
              error={form.formState.errors.email?.message}
              {...form.register('email')}
            />
            <Input
              label="Phone"
              error={form.formState.errors.phone?.message}
              {...form.register('phone')}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Address"
              error={form.formState.errors.address?.message}
              {...form.register('address')}
            />
            <Input
              label="City"
              error={form.formState.errors.city?.message}
              {...form.register('city')}
            />
          </div>
          <Textarea
            label="Notes"
            rows={2}
            error={form.formState.errors.notes?.message}
            {...form.register('notes')}
          />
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
              {editingCustomer ? 'Save Customer' : 'Create Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewingCustomer)}
        onClose={() => setViewingCustomer(null)}
        title={viewingCustomer?.name || 'Customer Profile'}
        description={
          viewingCustomer
            ? `${viewingCustomer.customerType.toUpperCase()} · ${
                viewingCustomer.email || viewingCustomer.phone || 'No contact info'
              }`
            : undefined
        }
        maxWidth="lg"
      >
        {viewingCustomer && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Total Orders</span>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {customerOrders.length}
                </p>
              </div>
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Lifetime Revenue</span>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {formatCurrency(
                    customerOrders
                      .filter((s) => s.status !== 'cancelled')
                      .reduce((sum, s) => sum + s.totalAmount, 0),
                    currency
                  )}
                </p>
              </div>
            </div>

            {customerOrders.length === 0 ? (
              <p className="text-slate-500 py-4">
                No sales orders recorded for this customer yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                {customerOrders.map((s) => (
                  <div
                    key={s.id}
                    className="px-4 py-2.5 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-mono font-medium">{s.invoiceNumber}</p>
                      <p className="text-slate-500">{formatDate(s.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusIndicator
                        tone={s.paymentStatus === 'paid' ? 'success' : 'warning'}
                        label={s.paymentStatus}
                      />
                      <span className="font-mono font-semibold tabular-nums">
                        {formatCurrency(s.totalAmount, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        onClose={() => setDeletingCustomer(null)}
        onConfirm={confirmDelete}
        title="Delete Customer"
        message={`Delete customer "${deletingCustomer?.name}"?`}
        confirmLabel="Delete Customer"
        loading={deleteLoading}
      />
    </div>
  );
}
