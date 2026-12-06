import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { listProducts, listSuppliers } from '../services/catalogService';
import {
  createPurchaseOrder,
  listPurchases,
  receivePurchaseOrder,
  updatePurchaseOrderStatus,
} from '../services/operationsService';
import {
  OrderLineItem,
  PaymentStatus,
  Purchase,
  PurchaseStatus,
} from '../types/domain';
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

interface DraftRow {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export function PurchasesPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('purchases:manage');
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [createOpen, setCreateOpen] = useState(false);
  const [viewingPurchase, setViewingPurchase] = useState<Purchase | null>(null);
  const [receivingPurchase, setReceivingPurchase] = useState<Purchase | null>(null);
  const [cancellingPurchase, setCancellingPurchase] = useState<Purchase | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Create form state
  const [supplierId, setSupplierId] = useState('');
  const [orderStatus, setOrderStatus] = useState<PurchaseStatus>('pending');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [paidAmount, setPaidAmount] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(businessSettings?.defaultTaxRate ?? 0);
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([
    { productId: '', quantity: 1, unitPrice: 0 },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const purchasesQuery = useQuery({
    queryKey: ['purchases'],
    queryFn: listPurchases,
    enabled: Boolean(profile),
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: listSuppliers,
    enabled: Boolean(profile),
  });

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
    enabled: Boolean(profile),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (purchasesQuery.data || []).filter((po) => {
      if (statusFilter !== 'all' && po.status !== statusFilter) return false;
      if (paymentFilter !== 'all' && po.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        po.purchaseNumber.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q)
      );
    });
  }, [purchasesQuery.data, search, statusFilter, paymentFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const draftSubtotal = useMemo(
    () => rows.reduce((s, r) => s + r.quantity * r.unitPrice, 0),
    [rows]
  );
  const draftTax = Math.max(0, (draftSubtotal - discount) * (taxRate / 100));
  const draftTotal = Math.max(0, draftSubtotal - discount + draftTax);

  const openCreateModal = () => {
    setSupplierId(suppliersQuery.data?.[0]?.id || '');
    setOrderStatus('pending');
    setPaymentStatus('unpaid');
    setPaidAmount(0);
    setDiscount(0);
    setTaxRate(businessSettings?.defaultTaxRate ?? 0);
    setNotes('');
    const firstProd = productsQuery.data?.[0];
    setRows([
      {
        productId: firstProd?.id || '',
        quantity: 1,
        unitPrice: firstProd?.purchasePrice ?? 0,
      },
    ]);
    setCreateOpen(true);
  };

  const handleRowProductChange = (idx: number, prodId: string) => {
    const prod = productsQuery.data?.find((p) => p.id === prodId);
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? { ...r, productId: prodId, unitPrice: prod?.purchasePrice ?? 0 }
          : r
      )
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const supplier = suppliersQuery.data?.find((s) => s.id === supplierId);
    if (!supplier) {
      toast.error('Please select a supplier.');
      return;
    }

    const lineItems: OrderLineItem[] = [];
    for (const row of rows) {
      const prod = productsQuery.data?.find((p) => p.id === row.productId);
      if (!prod) continue;
      if (row.quantity <= 0) {
        toast.error(`Quantity for ${prod.name} must be positive.`);
        return;
      }
      lineItems.push({
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        quantity: Number(row.quantity),
        unitPrice: Number(row.unitPrice),
        lineTotal: Number((row.quantity * row.unitPrice).toFixed(2)),
      });
    }

    if (lineItems.length === 0) {
      toast.error('Select at least one valid product.');
      return;
    }

    setSubmitting(true);
    try {
      await createPurchaseOrder({
        supplierId: supplier.id,
        supplierName: supplier.companyName,
        status: orderStatus,
        paymentStatus,
        items: lineItems,
        discount,
        taxRate,
        paidAmount,
        notes,
        uid: profile.uid,
        performerName: profile.fullName,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['purchases'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['stockMovements'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-snapshot'] }),
      ]);
      toast.success(
        orderStatus === 'received'
          ? 'Purchase order created and stock received'
          : 'Purchase order saved'
      );
      setCreateOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create purchase.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmReceive = async () => {
    if (!profile || !receivingPurchase) return;
    setActionLoading(true);
    try {
      await receivePurchaseOrder(
        receivingPurchase.id,
        profile.uid,
        profile.fullName
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['purchases'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['stockMovements'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-snapshot'] }),
      ]);
      toast.success(
        `Stock received for ${receivingPurchase.purchaseNumber}`
      );
      setReceivingPurchase(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to receive stock.');
    } finally {
      setActionLoading(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancellingPurchase) return;
    setActionLoading(true);
    try {
      await updatePurchaseOrderStatus(cancellingPurchase.id, {
        status: 'cancelled',
      });
      await queryClient.invalidateQueries({ queryKey: ['purchases'] });
      toast.success('Purchase order cancelled');
      setCancellingPurchase(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel purchase.');
    } finally {
      setActionLoading(false);
    }
  };

  const markPaid = async (po: Purchase) => {
    try {
      await updatePurchaseOrderStatus(po.id, {
        paymentStatus: 'paid',
        paidAmount: po.totalAmount,
      });
      await queryClient.invalidateQueries({ queryKey: ['purchases'] });
      toast.success(`${po.purchaseNumber} marked as paid`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment update failed.');
    }
  };

  const columns: ColumnDef<Purchase>[] = [
    {
      key: 'poNumber',
      header: 'Purchase #',
      render: (po) => (
        <div>
          <p className="font-mono font-medium text-slate-900 dark:text-slate-100">
            {po.purchaseNumber}
          </p>
          <p className="text-xs text-slate-500">{formatDate(po.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier',
      render: (po) => (
        <span className="font-medium text-slate-800 dark:text-slate-200">
          {po.supplierName}
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      align: 'right',
      render: (po) => `${po.items.length} SKU(s)`,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (po) => (
        <span className="font-mono font-semibold">
          {formatCurrency(po.totalAmount, currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Order Status',
      render: (po) => (
        <StatusIndicator
          tone={
            po.status === 'received'
              ? 'success'
              : po.status === 'cancelled'
                ? 'danger'
                : po.status === 'pending'
                  ? 'warning'
                  : 'neutral'
          }
          label={po.status.charAt(0).toUpperCase() + po.status.slice(1)}
        />
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (po) => (
        <StatusIndicator
          tone={
            po.paymentStatus === 'paid'
              ? 'success'
              : po.paymentStatus === 'partial'
                ? 'warning'
                : 'danger'
          }
          label={
            po.paymentStatus.charAt(0).toUpperCase() + po.paymentStatus.slice(1)
          }
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (po) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingPurchase(po)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            View
          </Button>
          {canManage && !po.stockApplied && po.status !== 'cancelled' && (
            <Button
              variant="accent"
              size="sm"
              onClick={() => setReceivingPurchase(po)}
              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
            >
              Receive
            </Button>
          )}
          {canManage &&
            po.paymentStatus !== 'paid' &&
            po.status !== 'cancelled' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => markPaid(po)}
              >
                Mark Paid
              </Button>
            )}
          {canManage &&
            !po.stockApplied &&
            po.status !== 'cancelled' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCancellingPurchase(po)}
                className="text-red-600 hover:text-red-700"
                icon={<XCircle className="w-3.5 h-3.5" />}
              >
                Cancel
              </Button>
            )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        description="Manage supplier purchase orders, payment tracking, and atomic stock receipts."
        actions={
          canManage && (
            <Button
              variant="primary"
              onClick={openCreateModal}
              icon={<Plus className="w-4 h-4" />}
            >
              New Purchase Order
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <Input
              placeholder="Search PO # or supplier..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter order status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | PurchaseStatus);
                setPage(1);
              }}
            >
              <option value="all">All Order Statuses</option>
              <option value="draft">Draft</option>
              <option value="pending">Pending</option>
              <option value="received">Received</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter payment status"
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value as 'all' | PaymentStatus);
                setPage(1);
              }}
            >
              <option value="all">All Payment Statuses</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {purchasesQuery.isLoading ? (
            <TableSkeleton rows={5} columns={7} />
          ) : (
            <DataTable
              columns={columns}
              data={paginated}
              keyExtractor={(p) => p.id}
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  icon={<ShoppingBag className="w-5 h-5" />}
                  title="No purchase orders recorded"
                  description="Create a purchase order to replenish inventory from registered suppliers."
                  action={
                    canManage ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={openCreateModal}
                        icon={<Plus className="w-4 h-4" />}
                      >
                        Create Purchase Order
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Create Purchase Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Purchase Order"
        description="Marking status as Received will atomically increment inventory and log stock movements."
        maxWidth="xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-4">
            <Select
              label="Supplier"
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              <option value="">Select supplier...</option>
              {(suppliersQuery.data || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.companyName}
                </option>
              ))}
            </Select>

            <Select
              label="Initial Order Status"
              value={orderStatus}
              onChange={(e) => setOrderStatus(e.target.value as PurchaseStatus)}
            >
              <option value="draft">Draft</option>
              <option value="pending">Pending Delivery</option>
              <option value="received">Received (Apply Stock Now)</option>
            </Select>

            <Select
              label="Payment Status"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
            >
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
            </Select>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Order Line Items
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    {
                      productId: productsQuery.data?.[0]?.id || '',
                      quantity: 1,
                      unitPrice: productsQuery.data?.[0]?.purchasePrice ?? 0,
                    },
                  ])
                }
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Item
              </Button>
            </div>

            <div className="space-y-2">
              {rows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2.5 items-end p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <Select
                      label={idx === 0 ? 'Product' : undefined}
                      value={row.productId}
                      onChange={(e) =>
                        handleRowProductChange(idx, e.target.value)
                      }
                    >
                      <option value="">Select product...</option>
                      {(productsQuery.data || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-5 sm:col-span-2">
                    <Input
                      label={idx === 0 ? 'Qty' : undefined}
                      type="number"
                      min="1"
                      value={row.quantity}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, quantity: Number(e.target.value) || 0 }
                              : r
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <Input
                      label={idx === 0 ? 'Unit Cost' : undefined}
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.unitPrice}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, unitPrice: Number(e.target.value) || 0 }
                              : r
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={rows.length === 1}
                      onClick={() =>
                        setRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Input
              label="Order Discount"
              type="number"
              step="0.01"
              min="0"
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value) || 0)}
            />
            <Input
              label="Tax Rate (%)"
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
            />
            {paymentStatus === 'partial' && (
              <Input
                label="Paid Amount"
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(Number(e.target.value) || 0)}
              />
            )}
          </div>

          <Textarea
            label="Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery instructions or supplier reference..."
          />

          <div className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-x-4 text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Subtotal: {formatCurrency(draftSubtotal, currency)}</span>
              <span>Discount: -{formatCurrency(discount, currency)}</span>
              <span>Tax: {formatCurrency(draftTax, currency)}</span>
            </div>
            <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Total: {formatCurrency(draftTotal, currency)}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Purchase Order
            </Button>
          </div>
        </form>
      </Modal>

      {/* Purchase Detail Modal */}
      <Modal
        open={Boolean(viewingPurchase)}
        onClose={() => setViewingPurchase(null)}
        title={viewingPurchase?.purchaseNumber || 'Purchase Details'}
        description={
          viewingPurchase
            ? `${viewingPurchase.supplierName} · ${formatDate(viewingPurchase.createdAt)}`
            : undefined
        }
        maxWidth="lg"
      >
        {viewingPurchase && (
          <div className="space-y-4 text-xs">
            <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-3">Product</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Unit Cost</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {viewingPurchase.items.map((item, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3">
                        <p className="font-medium">{item.productName}</p>
                        <p className="text-slate-500 font-mono">{item.sku}</p>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatCurrency(item.unitPrice, currency)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">
                        {formatCurrency(item.lineTotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center pt-2 font-semibold text-sm">
              <span>Grand Total</span>
              <span className="tabular-nums">
                {formatCurrency(viewingPurchase.totalAmount, currency)}
              </span>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(receivingPurchase)}
        onClose={() => setReceivingPurchase(null)}
        onConfirm={confirmReceive}
        title="Receive Purchase Stock"
        message={`Mark ${receivingPurchase?.purchaseNumber} as Received? This will atomically increment stock for ${receivingPurchase?.items.length} line item(s) and create immutable stock movement records.`}
        confirmLabel="Confirm Stock Receipt"
        variant="primary"
        loading={actionLoading}
      />

      <ConfirmDialog
        open={Boolean(cancellingPurchase)}
        onClose={() => setCancellingPurchase(null)}
        onConfirm={confirmCancel}
        title="Cancel Purchase Order"
        message={`Cancel purchase order ${cancellingPurchase?.purchaseNumber}?`}
        confirmLabel="Cancel Order"
        loading={actionLoading}
      />
    </div>
  );
}
