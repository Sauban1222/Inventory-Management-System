import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { listStockMovements } from '../services/inventoryService';
import { StockMovement, StockMovementType } from '../types/domain';
import { formatDateTime } from '../utils/format';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select } from '../components/ui/Input';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  purchase_received: 'Purchase Received',
  sales_deduction: 'Sales Deduction',
  manual_addition: 'Manual Addition',
  manual_reduction: 'Manual Reduction',
  return: 'Return',
  adjustment: 'Adjustment',
};

export function StockMovementsPage() {
  const { profile, businessSettings } = useAuth();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | StockMovementType>('all');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const movementsQuery = useQuery({
    queryKey: ['stockMovements'],
    queryFn: () => listStockMovements(250),
    enabled: Boolean(profile),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (movementsQuery.data || []).filter((mv) => {
      if (typeFilter !== 'all' && mv.movementType !== typeFilter) return false;
      if (!q) return true;
      return (
        mv.productName.toLowerCase().includes(q) ||
        mv.sku.toLowerCase().includes(q) ||
        mv.reference.toLowerCase().includes(q) ||
        mv.performedByName.toLowerCase().includes(q)
      );
    });
  }, [movementsQuery.data, search, typeFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const columns: ColumnDef<StockMovement>[] = [
    {
      key: 'product',
      header: 'Product & SKU',
      render: (mv) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {mv.productName}
          </p>
          <p className="text-xs text-slate-500 font-mono">{mv.sku}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Movement Type',
      render: (mv) => (
        <StatusIndicator
          tone={mv.quantityDelta >= 0 ? 'success' : 'warning'}
          label={MOVEMENT_LABELS[mv.movementType] || mv.movementType}
        />
      ),
    },
    {
      key: 'delta',
      header: 'Change',
      align: 'right',
      render: (mv) => (
        <span
          className={`font-mono font-semibold ${
            mv.quantityDelta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
          }`}
        >
          {mv.quantityDelta >= 0 ? `+${mv.quantityDelta}` : mv.quantityDelta}
        </span>
      ),
    },
    {
      key: 'levels',
      header: 'Prev -> New',
      align: 'right',
      render: (mv) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
          {mv.previousStock} {'->'} {mv.newStock}
        </span>
      ),
    },
    {
      key: 'reference',
      header: 'Reference',
      render: (mv) => (
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
            {mv.reference}
          </p>
          {mv.notes && (
            <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
              {mv.notes}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Performed By',
      render: (mv) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {mv.performedByName}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (mv) => (
        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
          {formatDateTime(mv.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movements"
        description="Immutable ledger of all stock additions, sales deductions, returns, and adjustments."
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Search product, SKU, reference..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="w-full sm:w-56">
            <Select
              aria-label="Filter by movement type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'all' | StockMovementType);
                setPage(1);
              }}
            >
              <option value="all">All Movement Types</option>
              <option value="purchase_received">Purchase Received</option>
              <option value="sales_deduction">Sales Deduction</option>
              <option value="manual_addition">Manual Addition</option>
              <option value="manual_reduction">Manual Reduction</option>
              <option value="return">Return</option>
              <option value="adjustment">Adjustment</option>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {movementsQuery.isLoading ? (
            <TableSkeleton rows={6} columns={7} />
          ) : (
            <DataTable
              columns={columns}
              data={paginated}
              keyExtractor={(m) => m.id}
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  icon={<ArrowLeftRight className="w-5 h-5" />}
                  title="No stock movements found"
                  description="Stock ledger records are created automatically whenever inventory changes."
                />
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
