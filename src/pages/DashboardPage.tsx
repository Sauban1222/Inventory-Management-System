import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Database,
  DollarSign,
  FolderTree,
  Package,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { seedSampleWorkspaceData } from '../services/seedService';
import {
  computeStockStatus,
  Product,
  Purchase,
  Sale,
  StockMovement,
} from '../types/domain';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader, StatCard } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { StatusIndicator } from '../components/ui/StatusIndicator';

type RangeKey = '7d' | '30d' | '90d' | 'all';

const CHART_COLORS = ['#14213D', '#2563EB', '#475569', '#0EA5E9', '#16A34A', '#D97706'];

interface DashboardData {
  products: Product[];
  totalCategories: number;
  totalSuppliers: number;
  totalCustomers: number;
  sales: Sale[];
  purchases: Purchase[];
  recentMovements: StockMovement[];
}

async function fetchDashboardData(options: {
  canViewSuppliers: boolean;
  canViewPurchases: boolean;
}): Promise<DashboardData> {
  const [
    catCountSnap,
    supCountSnap,
    custCountSnap,
    productsSnap,
    salesSnap,
    purchasesSnap,
    movementsSnap,
  ] = await Promise.all([
    getCountFromServer(collection(db, 'categories')),
    options.canViewSuppliers
      ? getCountFromServer(collection(db, 'suppliers'))
      : Promise.resolve(null),
    getCountFromServer(collection(db, 'customers')),
    getDocs(query(collection(db, 'products'), limit(250))),
    getDocs(
      query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(200))
    ),
    options.canViewPurchases
      ? getDocs(
          query(
            collection(db, 'purchases'),
            orderBy('createdAt', 'desc'),
            limit(200)
          )
        )
      : Promise.resolve(null),
    getDocs(
      query(
        collection(db, 'stockMovements'),
        orderBy('createdAt', 'desc'),
        limit(8)
      )
    ),
  ]);

  const products: Product[] = productsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Product, 'id'>),
  }));

  const sales: Sale[] = salesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      ...(raw as Omit<Sale, 'id'>),
      createdAt: raw.createdAt?.toDate
        ? raw.createdAt.toDate().toISOString()
        : undefined,
    };
  });

  const purchases: Purchase[] = purchasesSnap
    ? purchasesSnap.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          ...(raw as Omit<Purchase, 'id'>),
          createdAt: raw.createdAt?.toDate
            ? raw.createdAt.toDate().toISOString()
            : undefined,
        };
      })
    : [];

  const recentMovements: StockMovement[] = movementsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      ...(raw as Omit<StockMovement, 'id'>),
      createdAt: raw.createdAt?.toDate
        ? raw.createdAt.toDate().toISOString()
        : undefined,
    };
  });

  return {
    products,
    totalCategories: catCountSnap.data().count,
    totalSuppliers: supCountSnap ? supCountSnap.data().count : 0,
    totalCustomers: custCountSnap.data().count,
    sales,
    purchases,
    recentMovements,
  };
}

export function DashboardPage() {
  const { profile, businessSettings, hasPermission, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';
  const [range, setRange] = useState<RangeKey>('30d');
  const [seeding, setSeeding] = useState(false);
  const canViewSuppliers = hasPermission('suppliers:view');
  const canViewPurchases = hasPermission('purchases:view');
  const canSeedData = hasPermission('products:manage');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [
      'dashboard-snapshot',
      profile?.uid,
      canViewSuppliers,
      canViewPurchases,
    ],
    queryFn: () =>
      fetchDashboardData({ canViewSuppliers, canViewPurchases }),
    enabled: Boolean(profile),
  });

  const handleLoadSampleData = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const result = await seedSampleWorkspaceData({
        uid: profile.uid,
        performerName: profile.fullName,
        userRole: profile.role,
        userEmail: profile.email,
      });
      await Promise.all([
        queryClient.invalidateQueries(),
        refreshProfile(),
      ]);
      if (result.alreadyPopulated) {
        toast.info('Workspace already contains catalog records.');
      } else {
        toast.success(
          `Loaded ${result.products} products, ${result.categories} categories, ${result.purchases} purchase orders, and ${result.sales} invoices.`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to load sample data.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const analytics = useMemo(() => {
    const now = Date.now();
    const cutoffMs =
      range === '7d'
        ? 7 * 86400000
        : range === '30d'
          ? 30 * 86400000
          : range === '90d'
            ? 90 * 86400000
            : Infinity;

    const inRange = (iso?: string) => {
      if (cutoffMs === Infinity || !iso) return true;
      const ms = new Date(iso).getTime();
      return !Number.isNaN(ms) && now - ms <= cutoffMs;
    };

    const products = data?.products || [];
    const sales = (data?.sales || []).filter(
      (s) => s.status !== 'cancelled' && inRange(s.createdAt)
    );
    const purchases = (data?.purchases || []).filter(
      (p) => p.status !== 'cancelled' && inRange(p.createdAt)
    );

    const inventoryValue = products.reduce(
      (sum, p) =>
        sum + (Number(p.purchasePrice) || 0) * (Number(p.currentStock) || 0),
      0
    );

    const lowStockProducts = products.filter(
      (p) =>
        computeStockStatus(
          Number(p.currentStock) || 0,
          Number(p.minimumStockLevel) || 0
        ) !== 'in_stock'
    );

    const totalSalesAmount = sales.reduce(
      (sum, s) => sum + (Number(s.totalAmount) || 0),
      0
    );
    const totalPurchasesAmount = purchases.reduce(
      (sum, p) => sum + (Number(p.totalAmount) || 0),
      0
    );

    // Group by month YYYY-MM for chart
    const monthlyMap = new Map<
      string,
      { month: string; sales: number; purchases: number; orders: number }
    >();

    for (const s of sales) {
      const key = s.createdAt ? s.createdAt.slice(0, 7) : 'Current';
      const entry = monthlyMap.get(key) || {
        month: key,
        sales: 0,
        purchases: 0,
        orders: 0,
      };
      entry.sales += Number(s.totalAmount) || 0;
      entry.orders += 1;
      monthlyMap.set(key, entry);
    }

    for (const p of purchases) {
      const key = p.createdAt ? p.createdAt.slice(0, 7) : 'Current';
      const entry = monthlyMap.get(key) || {
        month: key,
        sales: 0,
        purchases: 0,
        orders: 0,
      };
      entry.purchases += Number(p.totalAmount) || 0;
      monthlyMap.set(key, entry);
    }

    const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    const revenueTrendSeries =
      monthlySeries.length > 1
        ? monthlySeries.map((m) => ({ label: m.month, sales: m.sales }))
        : [...sales]
            .reverse()
            .map((s) => ({
              label: s.invoiceNumber,
              sales: Number(s.totalAmount) || 0,
            }));

    // Inventory distribution by category
    const catDistMap = new Map<string, number>();
    for (const prod of products) {
      const cat = prod.categoryName || 'Uncategorized';
      const val =
        (Number(prod.purchasePrice) || 0) * (Number(prod.currentStock) || 0);
      catDistMap.set(cat, (catDistMap.get(cat) || 0) + val);
    }
    const categoryDistribution = Array.from(catDistMap.entries())
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    // Top-selling products
    const topProdMap = new Map<string, { name: string; revenue: number; qty: number }>();
    for (const s of sales) {
      for (const item of s.items) {
        const cur = topProdMap.get(item.productId) || {
          name: item.productName,
          revenue: 0,
          qty: 0,
        };
        cur.revenue += Number(item.lineTotal) || 0;
        cur.qty += Number(item.quantity) || 0;
        topProdMap.set(item.productId, cur);
      }
    }
    const topSelling = Array.from(topProdMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      totalProducts: products.length,
      inventoryValue,
      lowStockProducts,
      totalSalesAmount,
      totalPurchasesAmount,
      monthlySeries,
      revenueTrendSeries,
      categoryDistribution,
      topSelling,
      recentSales: sales.slice(0, 5),
      recentPurchases: purchases.slice(0, 5),
    };
  }, [data, range]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        description={`Welcome back, ${profile?.fullName || 'Team Member'}. Real-time business analytics and inventory status.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
              {(
                [
                  ['7d', '7D'],
                  ['30d', '30D'],
                  ['90d', '90D'],
                  ['all', 'All'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRange(k)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    range === k
                      ? 'bg-[#14213D] text-white dark:bg-[#2563EB]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {hasPermission('sales:create') && (
              <Link to="/sales">
                <Button
                  variant="primary"
                  size="md"
                  icon={<ShoppingCart className="w-4 h-4" />}
                >
                  New Sale
                </Button>
              </Link>
            )}
            {hasPermission('products:manage') && (
              <Link to="/products">
                <Button
                  variant="secondary"
                  size="md"
                  icon={<Package className="w-4 h-4" />}
                >
                  Products
                </Button>
              </Link>
            )}
          </div>
        }
      />

      {canSeedData && !isLoading && (data?.products.length ?? 0) === 0 && (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex items-center justify-center text-[#2563EB] shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Populate Sample Business Data
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Load realistic categories, suppliers, 8 catalog products, customers, purchase orders, invoices, and stock movements into Firestore.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              loading={seeding}
              onClick={handleLoadSampleData}
              icon={<Database className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              Load Sample Data
            </Button>
          </CardContent>
        </Card>
      )}

      {hasPermission('settings:business') &&
        businessSettings &&
        !businessSettings.setupCompleted && (
          <Card className="bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900">
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complete your organization profile
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Set your business name, reporting currency, and default tax rate for invoices and reports.
                </p>
              </div>
              <Link to="/setup" className="shrink-0">
                <Button variant="accent" size="sm">
                  Configure Workspace
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

      {isError && (
        <Card className="border-red-200 dark:border-red-900">
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <p className="text-sm text-red-600 dark:text-red-400">
              Unable to load live dashboard metrics.
            </p>
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 8 Real KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-2.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-3 w-32" />
            </Card>
          ))
        ) : (
          <>
            <StatCard
              label="Total Products"
              value={formatNumber(analytics.totalProducts)}
              subtext="Active catalog SKUs"
              icon={<Package className="w-4 h-4" />}
              tone="accent"
            />
            <StatCard
              label="Total Categories"
              value={formatNumber(data?.totalCategories ?? 0)}
              subtext="Product classifications"
              icon={<FolderTree className="w-4 h-4" />}
              tone="neutral"
            />
            {canViewSuppliers && (
              <StatCard
                label="Total Suppliers"
                value={formatNumber(data?.totalSuppliers ?? 0)}
                subtext="Registered vendors"
                icon={<Truck className="w-4 h-4" />}
                tone="neutral"
              />
            )}
            <StatCard
              label="Total Customers"
              value={formatNumber(data?.totalCustomers ?? 0)}
              subtext="Active buyer accounts"
              icon={<Users className="w-4 h-4" />}
              tone="neutral"
            />
            <StatCard
              label="Inventory Valuation"
              value={formatCurrency(analytics.inventoryValue, currency)}
              subtext="On-hand stock at cost"
              icon={<Boxes className="w-4 h-4" />}
              tone="accent"
            />
            <StatCard
              label="Total Sales"
              value={formatCurrency(analytics.totalSalesAmount, currency)}
              subtext={`Period: ${range.toUpperCase()}`}
              icon={<DollarSign className="w-4 h-4" />}
              tone="success"
            />
            {canViewPurchases && (
              <StatCard
                label="Total Purchases"
                value={formatCurrency(analytics.totalPurchasesAmount, currency)}
                subtext={`Period: ${range.toUpperCase()}`}
                icon={<ShoppingBag className="w-4 h-4" />}
                tone="neutral"
              />
            )}
            <StatCard
              label="Low Stock Products"
              value={formatNumber(analytics.lowStockProducts.length)}
              subtext="At or below threshold"
              icon={<AlertTriangle className="w-4 h-4" />}
              tone={
                analytics.lowStockProducts.length > 0 ? 'warning' : 'success'
              }
            />
          </>
        )}
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader
            title={
              canViewPurchases
                ? 'Sales vs Purchases Trend'
                : 'Sales Revenue Trend'
            }
            description={
              canViewPurchases
                ? 'Monthly comparison of gross sales revenue and procurement expenditure.'
                : 'Monthly comparison of gross customer sales revenue.'
            }
          />
          <CardContent>
            {analytics.monthlySeries.length === 0 ? (
              <EmptyState
                icon={<ShoppingCart className="w-5 h-5" />}
                title="No transaction series yet"
                description="Transaction trends will plot automatically once orders are recorded."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="sales"
                      name="Sales Revenue"
                      fill="#2563EB"
                      radius={[4, 4, 0, 0]}
                    />
                    {canViewPurchases && (
                      <Bar
                        dataKey="purchases"
                        name="Purchases"
                        fill="#14213D"
                        radius={[4, 4, 0, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="Inventory Value Distribution"
            description="Cost valuation across active product categories."
          />
          <CardContent>
            {analytics.categoryDistribution.length === 0 ? (
              <EmptyState
                icon={<Boxes className="w-5 h-5" />}
                title="No inventory valuation yet"
                description="Add products with stock quantities to inspect category distribution."
              />
            ) : (
              <div className="space-y-3">
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.categoryDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={46}
                        outerRadius={74}
                        paddingAngle={2}
                      >
                        {analytics.categoryDistribution.map((_entry, idx) => (
                          <Cell
                            key={idx}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  {analytics.categoryDistribution.map((cat, idx) => (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between gap-2 min-w-0"
                    >
                      <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                        {formatCurrency(cat.value, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Revenue Velocity & Top-Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Revenue Velocity Overview"
            description="Order revenue progression across the selected reporting window."
          />
          <CardContent>
            {analytics.revenueTrendSeries.length === 0 ? (
              <EmptyState
                icon={<DollarSign className="w-5 h-5" />}
                title="No revenue data in period"
                description="Completed sales orders will appear here."
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.revenueTrendSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      name="Revenue"
                      stroke="#2563EB"
                      fill="#2563EB"
                      fillOpacity={0.14}
                      strokeWidth={2}
                      dot={{ r: 3.5, fill: '#2563EB' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="Top-Selling Products"
            description="Ranked by gross sales revenue."
            action={
              <Link
                to="/reports"
                className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
              >
                <span>Reports</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
          <CardContent className="p-0">
            {analytics.topSelling.length === 0 ? (
              <EmptyState
                icon={<Package className="w-5 h-5" />}
                title="No product sales yet"
                description="Top performing SKUs will rank here after sales are recorded."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {analytics.topSelling.map((item, idx) => (
                  <div
                    key={idx}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {item.qty} units sold
                      </p>
                    </div>
                    <span className="text-sm font-mono font-semibold tabular-nums">
                      {formatCurrency(item.revenue, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational Feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-4">
          <CardHeader
            title="Recent Sales"
            action={
              <Link
                to="/sales"
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                View All
              </Link>
            }
          />
          <CardContent className="p-0">
            {analytics.recentSales.length === 0 ? (
              <EmptyState
                icon={<ShoppingCart className="w-5 h-5" />}
                title="No sales yet"
                description="Recent customer orders appear here."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {analytics.recentSales.map((s) => (
                  <div
                    key={s.id}
                    className="px-5 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-medium text-slate-900 dark:text-slate-100">
                        {s.invoiceNumber}
                      </p>
                      <p className="text-slate-500 truncate">{s.customerName}</p>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(s.totalAmount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader
            title="Low Stock Alerts"
            action={
              <Link
                to="/inventory"
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Inventory
              </Link>
            }
          />
          <CardContent className="p-0">
            {analytics.lowStockProducts.length === 0 ? (
              <EmptyState
                icon={<Boxes className="w-5 h-5" />}
                title="Stock healthy"
                description="All active SKUs are above minimum levels."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {analytics.lowStockProducts.slice(0, 5).map((p) => {
                  const st = computeStockStatus(
                    p.currentStock,
                    p.minimumStockLevel
                  );
                  return (
                    <div
                      key={p.id}
                      className="px-5 py-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </p>
                        <p className="font-mono text-slate-500">
                          {p.currentStock} / {p.minimumStockLevel} {p.unit}
                        </p>
                      </div>
                      <StatusIndicator
                        tone={st === 'out_of_stock' ? 'danger' : 'warning'}
                        label={st === 'out_of_stock' ? 'Out' : 'Low'}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader
            title="Recent Stock Movements"
            action={
              <Link
                to="/stock-movements"
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Ledger
              </Link>
            }
          />
          <CardContent className="p-0">
            {(data?.recentMovements.length ?? 0) === 0 ? (
              <EmptyState
                icon={<ShoppingBag className="w-5 h-5" />}
                title="No movements logged"
                description="Inventory ledger entries appear here."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data?.recentMovements.slice(0, 5).map((mv) => (
                  <div
                    key={mv.id}
                    className="px-5 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {mv.productName}
                      </p>
                      <p className="text-slate-500 truncate">
                        {mv.reference} · {formatDateTime(mv.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        mv.quantityDelta >= 0
                          ? 'text-[#16A34A]'
                          : 'text-[#DC2626]'
                      }`}
                    >
                      {mv.quantityDelta >= 0
                        ? `+${mv.quantityDelta}`
                        : mv.quantityDelta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
