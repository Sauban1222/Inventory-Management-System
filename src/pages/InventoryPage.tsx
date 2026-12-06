import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  ArrowUpDown,
  Boxes,
  DollarSign,
  PackageX,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { listProducts } from '../services/catalogService';
import { adjustProductStock } from '../services/inventoryService';
import { computeStockStatus, Product, StockStatus } from '../types/domain';
import { formatCurrency, formatNumber } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader, StatCard } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const adjustmentSchema = z.object({
  movementType: z.enum([
    'manual_addition',
    'manual_reduction',
    'return',
    'adjustment',
  ]),
  quantity: z.number().int().min(0, 'Quantity must be non-negative.'),
  reference: z.string().trim().min(2, 'Reference reason is required.').max(120),
  notes: z.string().trim().max(500).optional(),
});

type AdjustmentFormValues = z.infer<typeof adjustmentSchema>;

export function InventoryPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canAdjust = hasPermission('inventory:adjust');
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StockStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
    enabled: Boolean(profile),
  });

  const metrics = useMemo(() => {
    const items = productsQuery.data || [];
    let totalUnits = 0;
    let costValue = 0;
    let retailValue = 0;
    let lowCount = 0;
    let outCount = 0;

    for (const p of items) {
      const stock = Number(p.currentStock) || 0;
      totalUnits += stock;
      costValue += stock * (Number(p.purchasePrice) || 0);
      retailValue += stock * (Number(p.sellingPrice) || 0);
      const st = computeStockStatus(stock, Number(p.minimumStockLevel) || 0);
      if (st === 'low_stock') lowCount++;
      if (st === 'out_of_stock') outCount++;
    }
    return { totalUnits, costValue, retailValue, lowCount, outCount };
  }, [productsQuery.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (productsQuery.data || []).filter((p) => {
      const st = computeStockStatus(p.currentStock, p.minimumStockLevel);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q)
      );
    });
  }, [productsQuery.data, search, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      movementType: 'manual_addition',
      quantity: 1,
      reference: '',
      notes: '',
    },
  });

  const openAdjustModal = (p: Product) => {
    setAdjustingProduct(p);
    form.reset({
      movementType: 'manual_addition',
      quantity: 1,
      reference: '',
      notes: '',
    });
  };

  const onAdjustSubmit = async (values: AdjustmentFormValues) => {
    if (!profile || !adjustingProduct) return;
    const direction =
      values.movementType === 'manual_reduction'
        ? 'subtract'
        : values.movementType === 'adjustment'
          ? 'set'
          : 'add';

    try {
      await adjustProductStock({
        productId: adjustingProduct.id,
        movementType: values.movementType,
        quantity: values.quantity,
        direction,
        reference: values.reference,
        notes: values.notes,
        performedBy: profile.uid,
        performedByName: profile.fullName,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['stockMovements'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-snapshot'] }),
      ]);
      toast.success('Inventory updated and movement logged');
      setAdjustingProduct(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stock adjustment failed.');
    }
  };

  const columns: ColumnDef<Product>[] = [
    {
      key: 'name',
      header: 'Product',
      render: (p) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {p.name}
          </p>
          <p className="text-xs text-slate-500 font-mono">
            {p.sku} · {p.categoryName || 'Uncategorized'}
          </p>
        </div>
      ),
    },
    {
      key: 'currentStock',
      header: 'On Hand',
      align: 'right',
      render: (p) => (
        <span className="font-mono font-semibold">
          {p.currentStock} {p.unit}
        </span>
      ),
    },
    {
      key: 'minimumStockLevel',
      header: 'Min Level',
      align: 'right',
      render: (p) => (
        <span className="font-mono text-xs text-slate-500">
          {p.minimumStockLevel} {p.unit}
        </span>
      ),
    },
    {
      key: 'valuation',
      header: 'Stock Cost Value',
      align: 'right',
      render: (p) =>
        formatCurrency(p.currentStock * p.purchasePrice, currency),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => {
        const status = computeStockStatus(p.currentStock, p.minimumStockLevel);
        return (
          <StatusIndicator
            tone={
              status === 'out_of_stock'
                ? 'danger'
                : status === 'low_stock'
                  ? 'warning'
                  : 'success'
            }
            label={
              status === 'out_of_stock'
                ? 'Out of Stock'
                : status === 'low_stock'
                  ? 'Low Stock'
                  : 'Nominal'
            }
          />
        );
      },
    },
    ...(canAdjust
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (p: Product) => (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openAdjustModal(p)}
                icon={<ArrowUpDown className="w-3.5 h-3.5" />}
              >
                Adjust Stock
              </Button>
            ),
          },
        ]
      : []),
  ];

  const selectedMovementType = form.watch('movementType');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Control"
        description="Real-time stock valuation, threshold monitoring, and atomic stock adjustments."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Units on Hand"
          value={formatNumber(metrics.totalUnits)}
          subtext="Across all catalog SKUs"
          icon={<Boxes className="w-4 h-4" />}
          tone="accent"
        />
        <StatCard
          label="Cost Valuation"
          value={formatCurrency(metrics.costValue, currency)}
          subtext={`Retail value: ${formatCurrency(metrics.retailValue, currency)}`}
          icon={<DollarSign className="w-4 h-4" />}
          tone="success"
        />
        <StatCard
          label="Low Stock SKUs"
          value={formatNumber(metrics.lowCount)}
          subtext="At or below minimum level"
          icon={<AlertTriangle className="w-4 h-4" />}
          tone={metrics.lowCount > 0 ? 'warning' : 'neutral'}
        />
        <StatCard
          label="Out-of-Stock SKUs"
          value={formatNumber(metrics.outCount)}
          subtext="Zero units available"
          icon={<PackageX className="w-4 h-4" />}
          tone={metrics.outCount > 0 ? 'danger' : 'neutral'}
        />
      </div>

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
            {(
              [
                ['all', 'All SKUs'],
                ['in_stock', 'In Stock'],
                ['low_stock', 'Low Stock'],
                ['out_of_stock', 'Out of Stock'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setStatusFilter(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-64">
            <Input
              placeholder="Search SKU or product..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
        </div>

        <CardContent className="p-0">
          {productsQuery.isLoading ? (
            <TableSkeleton rows={6} columns={6} />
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
                  icon={<Boxes className="w-5 h-5" />}
                  title="No inventory records match"
                  description="Add products or adjust your stock status filter."
                />
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(adjustingProduct)}
        onClose={() => setAdjustingProduct(null)}
        title="Adjust Stock Level"
        description={
          adjustingProduct
            ? `${adjustingProduct.name} (${adjustingProduct.sku}) · Current: ${adjustingProduct.currentStock} ${adjustingProduct.unit}`
            : undefined
        }
        maxWidth="md"
      >
        <form onSubmit={form.handleSubmit(onAdjustSubmit)} className="space-y-4">
          <Select
            label="Movement Type"
            required
            error={form.formState.errors.movementType?.message}
            {...form.register('movementType')}
          >
            <option value="manual_addition">Manual Addition (+ Stock In)</option>
            <option value="manual_reduction">Manual Reduction (- Stock Out)</option>
            <option value="return">Customer Return (+ Stock In)</option>
            <option value="adjustment">Physical Audit Count (Set Exact Stock)</option>
          </Select>

          <Input
            label={
              selectedMovementType === 'adjustment'
                ? 'New Exact Stock Quantity'
                : 'Quantity Change'
            }
            type="number"
            min="0"
            required
            error={form.formState.errors.quantity?.message}
            {...form.register('quantity', { valueAsNumber: true })}
          />

          <Input
            label="Reference / Reason"
            required
            placeholder="e.g., Cycle Count #14, Damaged Goods Write-off"
            error={form.formState.errors.reference?.message}
            {...form.register('reference')}
          />

          <Textarea
            label="Notes"
            rows={2}
            placeholder="Optional audit remarks..."
            error={form.formState.errors.notes?.message}
            {...form.register('notes')}
          />

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setAdjustingProduct(null)}
              disabled={form.formState.isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={form.formState.isSubmitting}
            >
              Apply Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
