import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { listProducts } from '../services/catalogService';
import {
  cancelSaleOrder,
  createSaleOrder,
  listCustomers,
  listSales,
} from '../services/operationsService';
import { OrderLineItem, PaymentStatus, Sale } from '../types/domain';
import { formatCurrency, formatDateTime } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select, Textarea } from '../components/ui/Input';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

interface DraftSaleRow {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export function SalesPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canCreate = hasPermission('sales:create');
  const canManage = hasPermission('sales:manage');
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [createOpen, setCreateOpen] = useState(false);
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);
  const [cancellingSale, setCancellingSale] = useState<Sale | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Order builder state
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<Sale['paymentMethod']>('card');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [paidAmount, setPaidAmount] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(businessSettings?.defaultTaxRate ?? 0);
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<DraftSaleRow[]>([
    { productId: '', quantity: 1, unitPrice: 0 },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const salesQuery = useQuery({
    queryKey: ['sales'],
    queryFn: listSales,
    enabled: Boolean(profile),
  });

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: listCustomers,
    enabled: Boolean(profile),
  });

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
    enabled: Boolean(profile),
  });

  const availableProducts = useMemo(
    () => (productsQuery.data || []).filter((p) => p.currentStock > 0),
    [productsQuery.data]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (salesQuery.data || []).filter((s) => {
      if (paymentFilter !== 'all' && s.paymentStatus !== paymentFilter)
        return false;
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q)
      );
    });
  }, [salesQuery.data, search, paymentFilter]);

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
    setCustomerId(customersQuery.data?.[0]?.id || '');
    setPaymentMethod('card');
    setPaymentStatus('paid');
    setPaidAmount(0);
    setDiscount(0);
    setTaxRate(businessSettings?.defaultTaxRate ?? 0);
    setNotes('');
    const firstProd = availableProducts[0];
    setRows([
      {
        productId: firstProd?.id || '',
        quantity: 1,
        unitPrice: firstProd?.sellingPrice ?? 0,
      },
    ]);
    setCreateOpen(true);
  };

  const handleRowProductChange = (idx: number, prodId: string) => {
    const prod = productsQuery.data?.find((p) => p.id === prodId);
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? { ...r, productId: prodId, unitPrice: prod?.sellingPrice ?? 0 }
          : r
      )
    );
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const customer = customersQuery.data?.find((c) => c.id === customerId);
    if (!customer) {
      toast.error('Please select a customer.');
      return;
    }

    const lineItems: OrderLineItem[] = [];
    const aggregateQty = new Map<string, number>();
    for (const row of rows) {
      const prod = productsQuery.data?.find((p) => p.id === row.productId);
      if (!prod) continue;
      if (row.quantity <= 0) {
        toast.error(`Quantity for ${prod.name} must be positive.`);
        return;
      }
      const nextAgg = (aggregateQty.get(prod.id) || 0) + Number(row.quantity);
      if (nextAgg > prod.currentStock) {
        toast.error(
          `Requested quantity (${nextAgg}) exceeds available stock (${prod.currentStock}) for ${prod.name}.`
        );
        return;
      }
      aggregateQty.set(prod.id, nextAgg);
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
      toast.error('Select at least one in-stock product.');
      return;
    }

    if (discount > draftSubtotal) {
      toast.error('Discount cannot exceed order subtotal.');
      return;
    }

    setSubmitting(true);
    try {
      const { invoiceNumber } = await createSaleOrder({
        customerId: customer.id,
        customerName: customer.name,
        paymentMethod,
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
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['stockMovements'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-snapshot'] }),
      ]);
      toast.success(`Sale completed — Invoice ${invoiceNumber} generated`);
      setCreateOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to process sale.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancelSale = async () => {
    if (!profile || !cancellingSale) return;
    setActionLoading(true);
    try {
      await cancelSaleOrder(
        cancellingSale.id,
        profile.uid,
        profile.fullName
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['stockMovements'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-snapshot'] }),
      ]);
      toast.success(
        `Sale ${cancellingSale.invoiceNumber} cancelled and stock restored`
      );
      setCancellingSale(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel sale.');
    } finally {
      setActionLoading(false);
    }
  };

  const columns: ColumnDef<Sale>[] = [
    {
      key: 'invoice',
      header: 'Invoice #',
      render: (s) => (
        <div>
          <p className="font-mono font-medium text-slate-900 dark:text-slate-100">
            {s.invoiceNumber}
          </p>
          <p className="text-xs text-slate-500">{formatDateTime(s.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (s) => (
        <span className="font-medium text-slate-800 dark:text-slate-200">
          {s.customerName}
        </span>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      render: (s) => (
        <span className="text-xs text-slate-600 dark:text-slate-300 capitalize">
          {s.paymentMethod.replace('_', ' ')}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (s) => (
        <span className="font-mono font-semibold">
          {formatCurrency(s.totalAmount, currency)}
        </span>
      ),
    },
    {
      key: 'paymentStatus',
      header: 'Payment',
      render: (s) => (
        <StatusIndicator
          tone={
            s.status === 'cancelled'
              ? 'danger'
              : s.paymentStatus === 'paid'
                ? 'success'
                : s.paymentStatus === 'partial'
                  ? 'warning'
                  : 'danger'
          }
          label={
            s.status === 'cancelled'
              ? 'Cancelled'
              : s.paymentStatus.charAt(0).toUpperCase() +
                s.paymentStatus.slice(1)
          }
        />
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
            onClick={() => setViewingSale(s)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            Details
          </Button>
          {canManage && s.status !== 'cancelled' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCancellingSale(s)}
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
        title="Sales"
        description="Process customer orders with real-time stock verification, atomic deductions, and invoice generation."
        actions={
          canCreate && (
            <Button
              variant="primary"
              onClick={openCreateModal}
              icon={<Plus className="w-4 h-4" />}
            >
              New Sale
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Search invoice # or customer..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Filter by payment status"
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
          {salesQuery.isLoading ? (
            <TableSkeleton rows={5} columns={6} />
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
                  icon={<ShoppingCart className="w-5 h-5" />}
                  title="No sales recorded yet"
                  description="Process your first customer sale to generate an invoice and update stock."
                  action={
                    canCreate ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={openCreateModal}
                        icon={<Plus className="w-4 h-4" />}
                      >
                        Create Sale
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          )}
        </CardContent>
      </Card>

      {/* New Sale Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Sales Order"
        description="Available inventory is validated atomically before confirming the sale."
        maxWidth="xl"
      >
        <form onSubmit={handleCreateSale} className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-4">
            <Select
              label="Customer"
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Select customer...</option>
              {(customersQuery.data || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as Sale['paymentMethod'])
              }
            >
              <option value="card">Card</option>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="credit">Credit Account</option>
            </Select>

            <Select
              label="Payment Status"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
            >
              <option value="paid">Paid in Full</option>
              <option value="partial">Partial Payment</option>
              <option value="unpaid">Unpaid (On Account)</option>
            </Select>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Sale Items
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={availableProducts.length === 0}
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    {
                      productId: availableProducts[0]?.id || '',
                      quantity: 1,
                      unitPrice: availableProducts[0]?.sellingPrice ?? 0,
                    },
                  ])
                }
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Item
              </Button>
            </div>

            {availableProducts.length === 0 ? (
              <p className="text-xs text-amber-600 p-3 border border-amber-200 rounded-md bg-amber-50">
                No in-stock products are available to sell. Receive stock via Purchases or Inventory first.
              </p>
            ) : (
              <div className="space-y-2">
                {rows.map((row, idx) => {
                  const selectedProd = productsQuery.data?.find(
                    (p) => p.id === row.productId
                  );
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2.5 items-end p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30"
                    >
                      <div className="col-span-12 sm:col-span-5">
                        <Select
                          label={idx === 0 ? 'Product (In Stock)' : undefined}
                          value={row.productId}
                          onChange={(e) =>
                            handleRowProductChange(idx, e.target.value)
                          }
                        >
                          <option value="">Select product...</option>
                          {availableProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} · Avail: {p.currentStock} {p.unit}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="col-span-5 sm:col-span-2">
                        <Input
                          label={idx === 0 ? 'Qty' : undefined}
                          type="number"
                          min="1"
                          max={selectedProd?.currentStock ?? undefined}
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
                          label={idx === 0 ? 'Unit Price' : undefined}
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
                          aria-label="Remove line item"
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Input
              label="Discount"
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
                label="Amount Collected"
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(Number(e.target.value) || 0)}
              />
            )}
          </div>

          <Textarea
            label="Order Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery or billing remarks..."
          />

          <div className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-x-4 text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Subtotal: {formatCurrency(draftSubtotal, currency)}</span>
              <span>Discount: -{formatCurrency(discount, currency)}</span>
              <span>Tax: {formatCurrency(draftTax, currency)}</span>
            </div>
            <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Grand Total: {formatCurrency(draftTotal, currency)}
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
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={availableProducts.length === 0}
            >
              Complete Sale
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Sale Modal */}
      <Modal
        open={Boolean(viewingSale)}
        onClose={() => setViewingSale(null)}
        title={viewingSale?.invoiceNumber || 'Sale Details'}
        description={
          viewingSale
            ? `${viewingSale.customerName} · ${formatDateTime(viewingSale.createdAt)}`
            : undefined
        }
        maxWidth="lg"
      >
        {viewingSale && (
          <div className="space-y-4 text-xs">
            <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-3">Product</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Price</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {viewingSale.items.map((item, i) => (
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
            <div className="flex justify-between items-center text-sm font-semibold">
              <span>Total ({viewingSale.paymentStatus})</span>
              <span className="tabular-nums">
                {formatCurrency(viewingSale.totalAmount, currency)}
              </span>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancellingSale)}
        onClose={() => setCancellingSale(null)}
        onConfirm={confirmCancelSale}
        title="Cancel Sale & Restore Stock"
        message={`Cancel invoice ${cancellingSale?.invoiceNumber}? All deducted product quantities will be atomically returned to inventory.`}
        confirmLabel="Cancel Sale & Return Stock"
        loading={actionLoading}
      />
    </div>
  );
}
