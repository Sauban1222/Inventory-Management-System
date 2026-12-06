import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { listProducts, listSuppliers } from '../services/catalogService';
import { listStockMovements } from '../services/inventoryService';
import {
  listCustomers,
  listPurchases,
  listSales,
} from '../services/operationsService';
import { downloadReportExcel, downloadReportPdf } from '../utils/exports';
import { formatCurrency, formatDate } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select } from '../components/ui/Input';
import { PageHeader, StatCard } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';

type ReportType =
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'stock_movements'
  | 'product_performance'
  | 'suppliers'
  | 'customers'
  | 'financial_summary';

const REPORT_TITLES: Record<ReportType, string> = {
  sales: 'Sales Report',
  purchases: 'Purchase Report',
  inventory: 'Inventory Valuation Report',
  stock_movements: 'Stock Movement Report',
  product_performance: 'Product Performance Report',
  suppliers: 'Supplier Report',
  customers: 'Customer Report',
  financial_summary: 'Financial Summary',
};

interface GenericRow {
  id: string;
  cells: Array<string | number>;
}

export function ReportsPage() {
  const { profile, businessSettings } = useAuth();
  const currency = businessSettings?.currency || 'USD';

  const [reportType, setReportType] = useState<ReportType>('sales');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;
  const [exportingExcel, setExportingExcel] = useState(false);

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
    enabled: Boolean(profile),
  });
  const salesQuery = useQuery({
    queryKey: ['sales'],
    queryFn: listSales,
    enabled: Boolean(profile),
  });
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
  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: listCustomers,
    enabled: Boolean(profile),
  });
  const movementsQuery = useQuery({
    queryKey: ['stockMovements'],
    queryFn: () => listStockMovements(250),
    enabled: Boolean(profile),
  });

  const isLoading =
    productsQuery.isLoading ||
    salesQuery.isLoading ||
    purchasesQuery.isLoading ||
    suppliersQuery.isLoading ||
    customersQuery.isLoading ||
    movementsQuery.isLoading;

  const inDateRange = (iso?: string) => {
    if (!fromDate && !toDate) return true;
    if (!iso) return false;
    const d = iso.slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const reportPayload = useMemo(() => {
    const products = productsQuery.data || [];
    const productCostMap = new Map(
      products.map((p) => [p.id, p.purchasePrice])
    );

    const sales = (salesQuery.data || []).filter((s) => inDateRange(s.createdAt));
    const purchases = (purchasesQuery.data || []).filter((p) =>
      inDateRange(p.createdAt)
    );
    const movements = (movementsQuery.data || []).filter((m) =>
      inDateRange(m.createdAt)
    );
    const suppliers = suppliersQuery.data || [];
    const customers = customersQuery.data || [];

    const activeSales = sales.filter((s) => s.status !== 'cancelled');
    const activePurchases = purchases.filter((p) => p.status !== 'cancelled');

    const totalRevenue = activeSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalPurchaseCost = activePurchases.reduce(
      (sum, p) => sum + p.totalAmount,
      0
    );
    const estimatedCogs = activeSales.reduce((sum, s) => {
      const orderCost = s.items.reduce(
        (cSum, item) =>
          cSum + (productCostMap.get(item.productId) ?? 0) * item.quantity,
        0
      );
      return sum + orderCost;
    }, 0);
    const estimatedGrossProfit = totalRevenue - estimatedCogs;
    const inventoryCostValue = products.reduce(
      (sum, p) => sum + p.currentStock * p.purchasePrice,
      0
    );

    let columns: string[] = [];
    let rows: GenericRow[] = [];

    if (reportType === 'sales') {
      columns = ['Invoice #', 'Date', 'Customer', 'Method', 'Status', 'Total'];
      rows = sales.map((s) => ({
        id: s.id,
        cells: [
          s.invoiceNumber,
          formatDate(s.createdAt),
          s.customerName,
          s.paymentMethod.replace('_', ' '),
          s.status === 'cancelled' ? 'Cancelled' : s.paymentStatus,
          formatCurrency(s.totalAmount, currency),
        ],
      }));
    } else if (reportType === 'purchases') {
      columns = ['PO #', 'Date', 'Supplier', 'Order Status', 'Payment', 'Total'];
      rows = purchases.map((p) => ({
        id: p.id,
        cells: [
          p.purchaseNumber,
          formatDate(p.createdAt),
          p.supplierName,
          p.status,
          p.paymentStatus,
          formatCurrency(p.totalAmount, currency),
        ],
      }));
    } else if (reportType === 'inventory') {
      columns = ['SKU', 'Product', 'Category', 'On Hand', 'Unit Cost', 'Asset Value'];
      rows = products.map((p) => ({
        id: p.id,
        cells: [
          p.sku,
          p.name,
          p.categoryName || 'Uncategorized',
          `${p.currentStock} ${p.unit}`,
          formatCurrency(p.purchasePrice, currency),
          formatCurrency(p.currentStock * p.purchasePrice, currency),
        ],
      }));
    } else if (reportType === 'stock_movements') {
      columns = ['Date', 'SKU', 'Product', 'Type', 'Delta', 'Reference'];
      rows = movements.map((m) => ({
        id: m.id,
        cells: [
          formatDate(m.createdAt),
          m.sku,
          m.productName,
          m.movementType.replace('_', ' '),
          m.quantityDelta >= 0 ? `+${m.quantityDelta}` : String(m.quantityDelta),
          m.reference,
        ],
      }));
    } else if (reportType === 'product_performance') {
      const perf = new Map<
        string,
        { name: string; sku: string; units: number; revenue: number; estCost: number }
      >();
      for (const s of activeSales) {
        for (const item of s.items) {
          const cur = perf.get(item.productId) || {
            name: item.productName,
            sku: item.sku,
            units: 0,
            revenue: 0,
            estCost: 0,
          };
          cur.units += item.quantity;
          cur.revenue += item.lineTotal;
          cur.estCost +=
            (productCostMap.get(item.productId) ?? 0) * item.quantity;
          perf.set(item.productId, cur);
        }
      }
      columns = ['SKU', 'Product', 'Units Sold', 'Gross Revenue', 'Est. COGS', 'Est. Gross Profit'];
      rows = Array.from(perf.entries())
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .map(([id, p]) => ({
          id,
          cells: [
            p.sku,
            p.name,
            p.units,
            formatCurrency(p.revenue, currency),
            formatCurrency(p.estCost, currency),
            formatCurrency(p.revenue - p.estCost, currency),
          ],
        }));
    } else if (reportType === 'suppliers') {
      columns = ['Company', 'Contact', 'Email', 'Orders', 'Total Spend'];
      rows = suppliers.map((sup) => {
        const supOrders = activePurchases.filter((p) => p.supplierId === sup.id);
        const spend = supOrders.reduce((sum, p) => sum + p.totalAmount, 0);
        return {
          id: sup.id,
          cells: [
            sup.companyName,
            sup.name,
            sup.email,
            supOrders.length,
            formatCurrency(spend, currency),
          ],
        };
      });
    } else if (reportType === 'customers') {
      columns = ['Customer', 'Type', 'Email', 'Orders', 'Total Revenue'];
      rows = customers.map((cust) => {
        const custOrders = activeSales.filter((s) => s.customerId === cust.id);
        const rev = custOrders.reduce((sum, s) => sum + s.totalAmount, 0);
        return {
          id: cust.id,
          cells: [
            cust.name,
            cust.customerType,
            cust.email || '—',
            custOrders.length,
            formatCurrency(rev, currency),
          ],
        };
      });
    } else {
      columns = ['Financial Metric', 'Basis', 'Amount'];
      rows = [
        {
          id: 'rev',
          cells: [
            'Gross Sales Revenue',
            `${activeSales.length} completed sale(s)`,
            formatCurrency(totalRevenue, currency),
          ],
        },
        {
          id: 'pur',
          cells: [
            'Total Purchase Expenditure',
            `${activePurchases.length} active purchase order(s)`,
            formatCurrency(totalPurchaseCost, currency),
          ],
        },
        {
          id: 'cogs',
          cells: [
            'Estimated Cost of Goods Sold (COGS)',
            'Sold units × current catalog cost',
            formatCurrency(estimatedCogs, currency),
          ],
        },
        {
          id: 'gp',
          cells: [
            'Estimated Gross Profit',
            'Gross Revenue − Estimated COGS',
            formatCurrency(estimatedGrossProfit, currency),
          ],
        },
        {
          id: 'inv',
          cells: [
            'Current Inventory Asset Value',
            `${products.length} catalog SKU(s) at cost`,
            formatCurrency(inventoryCostValue, currency),
          ],
        },
      ];
    }

    return {
      columns,
      rows,
      metrics: {
        totalRevenue,
        totalPurchaseCost,
        inventoryCostValue,
        estimatedGrossProfit,
      },
    };
  }, [
    productsQuery.data,
    salesQuery.data,
    purchasesQuery.data,
    movementsQuery.data,
    suppliersQuery.data,
    customersQuery.data,
    reportType,
    fromDate,
    toDate,
    currency,
  ]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reportPayload.rows;
    return reportPayload.rows.filter((r) =>
      r.cells.some((c) => String(c).toLowerCase().includes(q))
    );
  }, [reportPayload.rows, search]);

  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const tableColumns: ColumnDef<GenericRow>[] = reportPayload.columns.map(
    (colTitle, idx) => ({
      key: `col_${idx}`,
      header: colTitle,
      align:
        idx === reportPayload.columns.length - 1 &&
        reportPayload.columns.length >= 3
          ? 'right'
          : 'left',
      render: (r) => <span>{r.cells[idx]}</span>,
    })
  );

  const handleExportPdf = () => {
    downloadReportPdf({
      title: REPORT_TITLES[reportType],
      subtitle: `Generated ${new Date().toLocaleDateString()} · Filter: ${
        fromDate || 'Start'
      } to ${toDate || 'Present'}`,
      columns: reportPayload.columns,
      rows: filteredRows.map((r) => r.cells),
      summaryLines: [
        {
          label: 'Gross Revenue',
          value: formatCurrency(reportPayload.metrics.totalRevenue, currency),
        },
        {
          label: 'Purchase Cost',
          value: formatCurrency(
            reportPayload.metrics.totalPurchaseCost,
            currency
          ),
        },
        {
          label: 'Est. Gross Profit',
          value: formatCurrency(
            reportPayload.metrics.estimatedGrossProfit,
            currency
          ),
        },
      ],
      businessName: businessSettings?.businessName,
    });
    toast.success('PDF report exported');
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await downloadReportExcel({
        filename: `nexstock_${reportType}`,
        sheetName: REPORT_TITLES[reportType],
        columns: reportPayload.columns,
        rows: filteredRows.map((r) => r.cells),
      });
      toast.success('Excel workbook exported');
    } catch {
      toast.error('Failed to generate Excel export.');
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Financial Analytics"
        description="Auditable sales, procurement, inventory valuation, and gross profit exports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.print()}
              icon={<Printer className="w-4 h-4" />}
            >
              Print
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportExcel}
              loading={exportingExcel}
              icon={<FileSpreadsheet className="w-4 h-4" />}
            >
              Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleExportPdf}
              icon={<Download className="w-4 h-4" />}
            >
              PDF Report
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Gross Sales Revenue"
          value={formatCurrency(reportPayload.metrics.totalRevenue, currency)}
          subtext="Completed sales in range"
          icon={<BarChart3 className="w-4 h-4" />}
          tone="accent"
        />
        <StatCard
          label="Purchase Cost"
          value={formatCurrency(
            reportPayload.metrics.totalPurchaseCost,
            currency
          )}
          subtext="Procurement spend in range"
          icon={<BarChart3 className="w-4 h-4" />}
          tone="neutral"
        />
        <StatCard
          label="Inventory Asset Value"
          value={formatCurrency(
            reportPayload.metrics.inventoryCostValue,
            currency
          )}
          subtext="Current on-hand stock cost"
          icon={<BarChart3 className="w-4 h-4" />}
          tone="neutral"
        />
        <StatCard
          label="Estimated Gross Profit"
          value={formatCurrency(
            reportPayload.metrics.estimatedGrossProfit,
            currency
          )}
          subtext="Revenue minus estimated COGS"
          icon={<BarChart3 className="w-4 h-4" />}
          tone={
            reportPayload.metrics.estimatedGrossProfit >= 0
              ? 'success'
              : 'danger'
          }
        />
      </div>

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <Select
              label="Report Type"
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value as ReportType);
                setPage(1);
              }}
            >
              {Object.entries(REPORT_TITLES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Input
              label="From Date"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="md:col-span-2">
            <Input
              label="To Date"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="md:col-span-4">
            <Input
              label="Search Rows"
              placeholder="Filter report records..."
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
          {isLoading ? (
            <TableSkeleton rows={6} columns={5} />
          ) : (
            <DataTable
              columns={tableColumns}
              data={paginatedRows}
              keyExtractor={(r) => r.id}
              page={page}
              pageSize={pageSize}
              totalItems={filteredRows.length}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  icon={<BarChart3 className="w-5 h-5" />}
                  title="No records for this report"
                  description="Adjust the date range or record business transactions to populate this report."
                />
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
