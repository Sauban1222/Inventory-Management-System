import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Database,
  Eye,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  listCategories,
  listProducts,
  listSuppliers,
  removeProduct,
  saveProduct,
  uploadImageFile,
} from '../services/catalogService';
import { seedSampleWorkspaceData } from '../services/seedService';
import { computeStockStatus, Product, StockStatus } from '../types/domain';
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

const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required.').max(160),
  sku: z.string().trim().min(2, 'SKU is required.').max(64),
  barcode: z.string().trim().max(64).optional(),
  description: z.string().trim().max(1000).optional(),
  imageUrl: z.string().trim().max(500).optional(),
  categoryId: z.string().min(1, 'Select a category.'),
  supplierId: z.string().optional(),
  purchasePrice: z.number().min(0, 'Purchase price must be >= 0.'),
  sellingPrice: z.number().min(0, 'Selling price must be >= 0.'),
  currentStock: z.number().min(0, 'Stock cannot be negative.'),
  minimumStockLevel: z.number().min(0, 'Minimum threshold cannot be negative.'),
  unit: z.string().trim().min(1, 'Unit is required.').max(32),
});

type ProductFormValues = z.infer<typeof productSchema>;

export function ProductsPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('products:manage');
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StockStatus>('all');
  const [sortBy, setSortBy] = useState<'name' | 'stock_asc' | 'stock_desc' | 'price_desc'>('name');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [searchParams]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
    enabled: Boolean(profile),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
    enabled: Boolean(profile),
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: listSuppliers,
    enabled: Boolean(profile) && canManage,
  });

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '',
      sku: '',
      barcode: '',
      description: '',
      imageUrl: '',
      categoryId: '',
      supplierId: '',
      purchasePrice: 0,
      sellingPrice: 0,
      currentStock: 0,
      minimumStockLevel: 5,
      unit: 'pcs',
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (productsQuery.data || []).filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'all') {
        const st = computeStockStatus(p.currentStock, p.minimumStockLevel);
        if (st !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'stock_asc') return a.currentStock - b.currentStock;
      if (sortBy === 'stock_desc') return b.currentStock - a.currentStock;
      if (sortBy === 'price_desc') return b.sellingPrice - a.sellingPrice;
      return a.name.localeCompare(b.name);
    });
  }, [productsQuery.data, search, categoryFilter, statusFilter, sortBy]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const openCreate = () => {
    setEditingProduct(null);
    const firstCatId = categoriesQuery.data?.[0]?.id || '';
    form.reset({
      name: '',
      sku: '',
      barcode: '',
      description: '',
      imageUrl: '',
      categoryId: firstCatId,
      supplierId: '',
      purchasePrice: 0,
      sellingPrice: 0,
      currentStock: 0,
      minimumStockLevel: 5,
      unit: 'pcs',
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    form.reset({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || '',
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      categoryId: p.categoryId,
      supplierId: p.supplierId || '',
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      currentStock: p.currentStock,
      minimumStockLevel: p.minimumStockLevel,
      unit: p.unit,
    });
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await uploadImageFile(file);
      form.setValue('imageUrl', url, { shouldDirty: true });
      toast.success('Product image uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    if (!profile) return;
    const categoryName =
      categoriesQuery.data?.find((c) => c.id === values.categoryId)?.name || '';
    const supplierName =
      suppliersQuery.data?.find((s) => s.id === values.supplierId)
        ?.companyName || '';

    try {
      await saveProduct(profile.uid, profile.fullName, {
        id: editingProduct?.id,
        ...values,
        categoryName,
        supplierName,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['stockMovements'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-snapshot'] }),
      ]);
      toast.success(editingProduct ? 'Product updated' : 'Product added');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save product.');
    }
  };

  const confirmDelete = async () => {
    if (!deletingProduct) return;
    setDeleteLoading(true);
    try {
      await removeProduct(deletingProduct.id);
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Product removed');
      setDeletingProduct(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete product.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const imageUrlPreview = form.watch('imageUrl');

  const columns: ColumnDef<Product>[] = [
    {
      key: 'product',
      header: 'Product',
      render: (p) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0 overflow-hidden">
            {p.imageUrl ? (
              <img
                src={p.imageUrl}
                alt={p.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Package className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[220px]">
              {p.name}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {p.categoryName || 'Uncategorized'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'sku',
      header: 'SKU',
      render: (p) => (
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
          {p.sku}
        </span>
      ),
    },
    {
      key: 'purchasePrice',
      header: 'Cost Price',
      align: 'right',
      render: (p) => formatCurrency(p.purchasePrice, currency),
    },
    {
      key: 'sellingPrice',
      header: 'Selling Price',
      align: 'right',
      render: (p) => (
        <span className="font-medium text-slate-900 dark:text-slate-100">
          {formatCurrency(p.sellingPrice, currency)}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (p) => (
        <span className="font-mono font-medium">
          {p.currentStock} {p.unit}
        </span>
      ),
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
                  : 'In Stock'
            }
          />
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingProduct(p)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            View
          </Button>
          {canManage && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit(p)}
                icon={<Pencil className="w-3.5 h-3.5" />}
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeletingProduct(p)}
                className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
                icon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Delete
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Manage catalog SKUs, unit costs, selling prices, and threshold monitoring."
        actions={
          canManage && (
            <Button
              variant="primary"
              onClick={openCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              Add Product
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5">
            <Input
              placeholder="Search name, SKU, barcode..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Categories</option>
              {(categoriesQuery.data || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Filter by stock status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | StockStatus);
                setPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            >
              <option value="name">Sort: Name</option>
              <option value="stock_asc">Stock: Low–High</option>
              <option value="stock_desc">Stock: High–Low</option>
              <option value="price_desc">Price: High–Low</option>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {productsQuery.isLoading ? (
            <TableSkeleton rows={6} columns={7} />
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
                  icon={<Package className="w-5 h-5" />}
                  title="No products found"
                  description={
                    search || categoryFilter !== 'all' || statusFilter !== 'all'
                      ? 'Adjust your filters to view matching products.'
                      : 'Add your first product SKU to begin tracking inventory and orders.'
                  }
                  action={
                    canManage && !search && categoryFilter === 'all' && statusFilter === 'all' ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={seeding}
                          onClick={async () => {
                            if (!profile) return;
                            setSeeding(true);
                            try {
                              const res = await seedSampleWorkspaceData({
                                uid: profile.uid,
                                performerName: profile.fullName,
                                userRole: profile.role,
                                userEmail: profile.email,
                              });
                              await queryClient.invalidateQueries();
                              if (res.alreadyPopulated) {
                                toast.info('Workspace already contains catalog records.');
                              } else {
                                toast.success(
                                  `Loaded ${res.products} products, ${res.categories} categories, and ${res.sales} invoices.`
                                );
                              }
                            } catch (err) {
                              toast.error(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to load sample data.'
                              );
                            } finally {
                              setSeeding(false);
                            }
                          }}
                          icon={<Database className="w-4 h-4" />}
                        >
                          Load Sample Data
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={openCreate}
                          icon={<Plus className="w-4 h-4" />}
                        >
                          Add Product
                        </Button>
                      </div>
                    ) : undefined
                  }
                />
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? 'Edit Product' : 'Add New Product'}
        description="SKU codes must be unique across your catalog."
        maxWidth="lg"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Product Name"
              required
              placeholder="e.g., Dell UltraSharp 27 Monitor"
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
            <Input
              label="SKU"
              required
              placeholder="e.g., MON-DELL-27"
              error={form.formState.errors.sku?.message}
              {...form.register('sku')}
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Select
              label="Category"
              required
              error={form.formState.errors.categoryId?.message}
              {...form.register('categoryId')}
            >
              <option value="">Select category...</option>
              {(categoriesQuery.data || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Primary Supplier"
              error={form.formState.errors.supplierId?.message}
              {...form.register('supplierId')}
            >
              <option value="">None assigned</option>
              {(suppliersQuery.data || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.companyName}
                </option>
              ))}
            </Select>
            <Input
              label="Barcode"
              placeholder="UPC / EAN"
              error={form.formState.errors.barcode?.message}
              {...form.register('barcode')}
            />
          </div>

          <div className="grid sm:grid-cols-5 gap-4">
            <Input
              label="Purchase Price"
              type="number"
              step="0.01"
              min="0"
              required
              error={form.formState.errors.purchasePrice?.message}
              {...form.register('purchasePrice', { valueAsNumber: true })}
            />
            <Input
              label="Selling Price"
              type="number"
              step="0.01"
              min="0"
              required
              error={form.formState.errors.sellingPrice?.message}
              {...form.register('sellingPrice', { valueAsNumber: true })}
            />
            <Input
              label="Current Stock"
              type="number"
              min="0"
              required
              error={form.formState.errors.currentStock?.message}
              {...form.register('currentStock', { valueAsNumber: true })}
            />
            <Input
              label="Min Threshold"
              type="number"
              min="0"
              required
              error={form.formState.errors.minimumStockLevel?.message}
              {...form.register('minimumStockLevel', { valueAsNumber: true })}
            />
            <Input
              label="Unit"
              required
              placeholder="pcs / box / kg"
              error={form.formState.errors.unit?.message}
              {...form.register('unit')}
            />
          </div>

          <div className="grid sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-8">
              <Input
                label="Product Image URL"
                placeholder="Upload an image or paste a URL"
                error={form.formState.errors.imageUrl?.message}
                {...form.register('imageUrl')}
              />
            </div>
            <div className="sm:col-span-4">
              <label className="inline-flex w-full h-10 items-center justify-center gap-2 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {imageUrlPreview && (
            <div className="flex items-center gap-3 p-2.5 border border-slate-200 dark:border-slate-800 rounded-md">
              <img
                src={imageUrlPreview}
                alt="Product preview"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded object-cover bg-slate-100"
              />
              <span className="text-xs text-slate-500 truncate">
                {imageUrlPreview}
              </span>
            </div>
          )}

          <Textarea
            label="Description"
            rows={2}
            placeholder="Technical specifications or handling notes..."
            error={form.formState.errors.description?.message}
            {...form.register('description')}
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
              {editingProduct ? 'Save Product' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product Details Modal */}
      <Modal
        open={Boolean(viewingProduct)}
        onClose={() => setViewingProduct(null)}
        title={viewingProduct?.name || 'Product Details'}
        description={viewingProduct ? `SKU: ${viewingProduct.sku}` : undefined}
        maxWidth="md"
      >
        {viewingProduct && (
          <div className="space-y-4 text-sm">
            {viewingProduct.imageUrl && (
              <img
                src={viewingProduct.imageUrl}
                alt={viewingProduct.name}
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover rounded-md border border-slate-200 dark:border-slate-800"
              />
            )}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Category</span>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {viewingProduct.categoryName || 'Uncategorized'}
                </p>
              </div>
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Supplier</span>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {viewingProduct.supplierName || 'Not assigned'}
                </p>
              </div>
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Cost / Selling Price</span>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(viewingProduct.purchasePrice, currency)} /{' '}
                  {formatCurrency(viewingProduct.sellingPrice, currency)}
                </p>
              </div>
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Stock / Threshold</span>
                <p className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {viewingProduct.currentStock} / {viewingProduct.minimumStockLevel}{' '}
                  {viewingProduct.unit}
                </p>
              </div>
            </div>
            {viewingProduct.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {viewingProduct.description}
              </p>
            )}
            <p className="text-[11px] text-slate-400">
              Updated {formatDateTime(viewingProduct.updatedAt)}
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        onClose={() => setDeletingProduct(null)}
        onConfirm={confirmDelete}
        title="Delete Product"
        message={`Delete "${deletingProduct?.name}" (${deletingProduct?.sku}) from the active catalog?`}
        confirmLabel="Delete Product"
        loading={deleteLoading}
      />
    </div>
  );
}
