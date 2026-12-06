import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, Pencil, Plus, Search, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  listSuppliers,
  removeSupplier,
  saveSupplier,
} from '../services/catalogService';
import { listPurchases } from '../services/operationsService';
import { Supplier } from '../types/domain';
import { formatCurrency, formatDate } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Textarea } from '../components/ui/Input';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Contact name is required.').max(120),
  companyName: z.string().trim().min(2, 'Company name is required.').max(140),
  email: z.string().email('Enter a valid email address.'),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  taxNumber: z.string().trim().max(64).optional(),
  notes: z.string().trim().max(1000).optional(),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

export function SuppliersPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('suppliers:manage');
  const canDelete = profile?.role === 'super_admin';
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [viewingSupplier, setViewingSupplier] = useState<Supplier | null>(null);
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: listSuppliers,
    enabled: Boolean(profile),
  });

  const purchasesQuery = useQuery({
    queryKey: ['purchases'],
    queryFn: listPurchases,
    enabled: Boolean(profile),
  });

  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: '',
      companyName: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      country: '',
      taxNumber: '',
      notes: '',
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = suppliersQuery.data || [];
    if (!q) return list;
    return list.filter(
      (s) =>
        s.companyName.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q)
    );
  }, [suppliersQuery.data, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const supplierHistory = useMemo(() => {
    if (!viewingSupplier) return [];
    return (purchasesQuery.data || []).filter(
      (po) => po.supplierId === viewingSupplier.id
    );
  }, [purchasesQuery.data, viewingSupplier]);

  const openCreate = () => {
    setEditingSupplier(null);
    form.reset({
      name: '',
      companyName: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      country: '',
      taxNumber: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditingSupplier(s);
    form.reset({
      name: s.name,
      companyName: s.companyName,
      email: s.email,
      phone: s.phone || '',
      address: s.address || '',
      city: s.city || '',
      country: s.country || '',
      taxNumber: s.taxNumber || '',
      notes: s.notes || '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: SupplierFormValues) => {
    if (!profile) return;
    try {
      await saveSupplier(profile.uid, {
        id: editingSupplier?.id,
        ...values,
      });
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success(editingSupplier ? 'Supplier updated' : 'Supplier added');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save supplier.');
    }
  };

  const confirmDelete = async () => {
    if (!deletingSupplier) return;
    setDeleteLoading(true);
    try {
      await removeSupplier(deletingSupplier.id);
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier deleted');
      setDeletingSupplier(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete supplier.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const columns: ColumnDef<Supplier>[] = [
    {
      key: 'company',
      header: 'Company & Contact',
      render: (s) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {s.companyName}
          </p>
          <p className="text-xs text-slate-500">{s.name}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Email / Phone',
      render: (s) => (
        <div className="text-xs">
          <p className="text-slate-800 dark:text-slate-200">{s.email}</p>
          {s.phone && <p className="text-slate-500">{s.phone}</p>}
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      render: (s) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {[s.city, s.country].filter(Boolean).join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'tax',
      header: 'Tax ID',
      render: (s) => (
        <span className="font-mono text-xs text-slate-500">
          {s.taxNumber || '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (s) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingSupplier(s)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            History
          </Button>
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEdit(s)}
              icon={<Pencil className="w-3.5 h-3.5" />}
            >
              Edit
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeletingSupplier(s)}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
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
        title="Suppliers"
        description="Manage vendor contacts, tax numbers, and procurement order history."
        actions={
          canManage && (
            <Button
              variant="primary"
              onClick={openCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              Add Supplier
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="w-full max-w-sm">
            <Input
              placeholder="Search company, contact, city..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {filtered.length} suppliers
          </span>
        </div>

        <CardContent className="p-0">
          {suppliersQuery.isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : (
            <DataTable
              columns={columns}
              data={paginated}
              keyExtractor={(s) => s.id}
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  icon={<Truck className="w-5 h-5" />}
                  title="No suppliers found"
                  description="Add your first vendor to start creating purchase orders."
                  action={
                    canManage && !search ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={openCreate}
                        icon={<Plus className="w-4 h-4" />}
                      >
                        Add Supplier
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
        title={editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
        maxWidth="lg"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Company Name"
              required
              error={form.formState.errors.companyName?.message}
              {...form.register('companyName')}
            />
            <Input
              label="Contact Person"
              required
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Email"
              type="email"
              required
              error={form.formState.errors.email?.message}
              {...form.register('email')}
            />
            <Input
              label="Phone"
              error={form.formState.errors.phone?.message}
              {...form.register('phone')}
            />
          </div>
          <Input
            label="Street Address"
            error={form.formState.errors.address?.message}
            {...form.register('address')}
          />
          <div className="grid sm:grid-cols-3 gap-4">
            <Input
              label="City"
              error={form.formState.errors.city?.message}
              {...form.register('city')}
            />
            <Input
              label="Country"
              error={form.formState.errors.country?.message}
              {...form.register('country')}
            />
            <Input
              label="Tax Number"
              error={form.formState.errors.taxNumber?.message}
              {...form.register('taxNumber')}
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
              {editingSupplier ? 'Save Supplier' : 'Create Supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewingSupplier)}
        onClose={() => setViewingSupplier(null)}
        title={viewingSupplier?.companyName || 'Supplier Profile'}
        description={
          viewingSupplier
            ? `${viewingSupplier.name} · ${viewingSupplier.email}`
            : undefined
        }
        maxWidth="lg"
      >
        {viewingSupplier && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Total Orders</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {supplierHistory.length}
                </p>
              </div>
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Total Spend</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatCurrency(
                    supplierHistory
                      .filter((p) => p.status !== 'cancelled')
                      .reduce((s, p) => s + p.totalAmount, 0),
                    currency
                  )}
                </p>
              </div>
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Tax Number</span>
                <p className="mt-0.5 font-semibold font-mono">
                  {viewingSupplier.taxNumber || '—'}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Purchase History
              </h4>
              {supplierHistory.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No purchase orders recorded with this supplier yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                  {supplierHistory.map((po) => (
                    <div
                      key={po.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {po.purchaseNumber}
                        </p>
                        <p className="text-slate-500">
                          {formatDate(po.createdAt)} · {po.items.length} line item(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusIndicator
                          tone={
                            po.status === 'received'
                              ? 'success'
                              : po.status === 'cancelled'
                                ? 'danger'
                                : 'warning'
                          }
                          label={po.status}
                        />
                        <span className="font-mono font-semibold tabular-nums">
                          {formatCurrency(po.totalAmount, currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingSupplier)}
        onClose={() => setDeletingSupplier(null)}
        onConfirm={confirmDelete}
        title="Delete Supplier"
        message={`Delete supplier "${deletingSupplier?.companyName}"?`}
        confirmLabel="Delete Supplier"
        loading={deleteLoading}
      />
    </div>
  );
}
