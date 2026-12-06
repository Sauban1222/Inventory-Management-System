import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreditCard,
  Download,
  Eye,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  listCustomers,
  listSales,
  updateSalePayment,
} from '../services/operationsService';
import { PaymentStatus, Sale } from '../types/domain';
import { downloadInvoicePdf } from '../utils/exports';
import { formatCurrency, formatDate } from '../utils/format';
import { NexStockLogo } from '../components/brand/NexStockLogo';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

export function InvoicesPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('invoices:manage');
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [previewSale, setPreviewSale] = useState<Sale | null>(null);
  const [paymentSale, setPaymentSale] = useState<Sale | null>(null);
  const [nextPayStatus, setNextPayStatus] = useState<PaymentStatus>('paid');
  const [nextPaidAmount, setNextPaidAmount] = useState(0);
  const [savingPayment, setSavingPayment] = useState(false);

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

  const customerMap = useMemo(() => {
    const map = new Map(
      (customersQuery.data || []).map((c) => [c.id, c])
    );
    return map;
  }, [customersQuery.data]);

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

  const openPaymentModal = (sale: Sale) => {
    setPaymentSale(sale);
    setNextPayStatus('paid');
    setNextPaidAmount(sale.totalAmount);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentSale) return;
    setSavingPayment(true);
    try {
      const amount =
        nextPayStatus === 'paid'
          ? paymentSale.totalAmount
          : nextPayStatus === 'unpaid'
            ? 0
            : nextPaidAmount;
      await updateSalePayment(
        paymentSale.id,
        paymentSale.invoiceNumber,
        nextPayStatus,
        amount
      );
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      toast.success(`Invoice ${paymentSale.invoiceNumber} payment updated`);
      setPaymentSale(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingPayment(false);
    }
  };

  const columns: ColumnDef<Sale>[] = [
    {
      key: 'invoiceNumber',
      header: 'Invoice #',
      render: (s) => (
        <div>
          <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {s.invoiceNumber}
          </p>
          <p className="text-xs text-slate-500">{formatDate(s.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (s) => s.customerName,
    },
    {
      key: 'total',
      header: 'Grand Total',
      align: 'right',
      render: (s) => (
        <span className="font-mono font-semibold">
          {formatCurrency(s.totalAmount, currency)}
        </span>
      ),
    },
    {
      key: 'paid',
      header: 'Paid',
      align: 'right',
      render: (s) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
          {formatCurrency(s.paidAmount, currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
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
              ? 'Void / Cancelled'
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
            onClick={() => setPreviewSale(s)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            Preview
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadInvoicePdf(
                s,
                customerMap.get(s.customerId),
                businessSettings
              )
            }
            icon={<Download className="w-3.5 h-3.5" />}
          >
            PDF
          </Button>
          {canManage && s.status !== 'cancelled' && s.paymentStatus !== 'paid' && (
            <Button
              variant="accent"
              size="sm"
              onClick={() => openPaymentModal(s)}
              icon={<CreditCard className="w-3.5 h-3.5" />}
            >
              Record Payment
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description="Preview, print, and download NexStock-branded PDF invoices or record customer payments."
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
              <option value="all">All Invoices</option>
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
                  icon={<FileText className="w-5 h-5" />}
                  title="No invoices generated yet"
                  description="Invoices are created automatically whenever a sale order is completed."
                />
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Invoice Preview & Print Modal */}
      <Modal
        open={Boolean(previewSale)}
        onClose={() => setPreviewSale(null)}
        title={`Invoice Preview — ${previewSale?.invoiceNumber || ''}`}
        maxWidth="lg"
        footer={
          previewSale && (
            <>
              <Button
                variant="secondary"
                onClick={() => window.print()}
                icon={<Printer className="w-4 h-4" />}
              >
                Print
              </Button>
              <Button
                variant="primary"
                onClick={() =>
                  downloadInvoicePdf(
                    previewSale,
                    customerMap.get(previewSale.customerId),
                    businessSettings
                  )
                }
                icon={<Download className="w-4 h-4" />}
              >
                Download PDF
              </Button>
            </>
          )
        }
      >
        {previewSale && (
          <div className="space-y-6 text-xs bg-white text-slate-900 p-4 rounded border border-slate-200">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <NexStockLogo />
                <p className="mt-2 font-semibold text-slate-900">
                  {businessSettings?.businessName || 'NexStock Enterprise'}
                </p>
                {businessSettings?.businessEmail && (
                  <p className="text-slate-500">{businessSettings.businessEmail}</p>
                )}
                {businessSettings?.address && (
                  <p className="text-slate-500">{businessSettings.address}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-base font-bold text-[#14213D]">INVOICE</p>
                <p className="font-mono font-semibold text-slate-800">
                  {previewSale.invoiceNumber}
                </p>
                <p className="text-slate-500 mt-1">
                  Issued: {formatDate(previewSale.createdAt)}
                </p>
                <p className="text-slate-500 capitalize">
                  Status: {previewSale.paymentStatus}
                </p>
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Bill To
              </p>
              <p className="mt-1 font-semibold text-sm text-slate-900">
                {previewSale.customerName}
              </p>
              {customerMap.get(previewSale.customerId)?.email && (
                <p className="text-slate-500">
                  {customerMap.get(previewSale.customerId)?.email}
                </p>
              )}
            </div>

            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th className="py-2">Item</th>
                  <th className="py-2">SKU</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {previewSale.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2 font-medium">{item.productName}</td>
                    <td className="py-2 font-mono text-slate-500">{item.sku}</td>
                    <td className="py-2 text-right tabular-nums">{item.quantity}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatCurrency(item.unitPrice, currency)}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {formatCurrency(item.lineTotal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-60 space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(previewSale.subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>-{formatCurrency(previewSale.discount, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax</span>
                  <span>{formatCurrency(previewSale.taxAmount, currency)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#14213D] border-t border-slate-300 pt-1.5">
                  <span>Grand Total</span>
                  <span>{formatCurrency(previewSale.totalAmount, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Amount Paid</span>
                  <span>{formatCurrency(previewSale.paidAmount, currency)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentSale)}
        onClose={() => setPaymentSale(null)}
        title="Record Invoice Payment"
        description={
          paymentSale
            ? `${paymentSale.invoiceNumber} · Grand Total: ${formatCurrency(
                paymentSale.totalAmount,
                currency
              )}`
            : undefined
        }
        maxWidth="sm"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          <Select
            label="Payment Status"
            value={nextPayStatus}
            onChange={(e) => setNextPayStatus(e.target.value as PaymentStatus)}
          >
            <option value="paid">Paid in Full</option>
            <option value="partial">Partial Payment</option>
            <option value="unpaid">Unpaid</option>
          </Select>

          {nextPayStatus === 'partial' && (
            <Input
              label="Total Paid Amount"
              type="number"
              step="0.01"
              min="0"
              max={paymentSale?.totalAmount}
              value={nextPaidAmount}
              onChange={(e) => setNextPaidAmount(Number(e.target.value) || 0)}
            />
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setPaymentSale(null)}
              disabled={savingPayment}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingPayment}>
              Update Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
