import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FolderTree, Package, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  listCategories,
  listProducts,
  removeCategory,
  saveCategory,
  uploadImageFile,
} from '../services/catalogService';
import { Category, computeStockStatus } from '../types/domain';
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

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(100),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().max(500).optional(),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

export function CategoriesPage() {
  const { profile, businessSettings, hasPermission } = useAuth();
  const canManage = hasPermission('categories:manage');
  const queryClient = useQueryClient();
  const currency = businessSettings?.currency || 'USD';

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = businessSettings?.defaultPageSize || 20;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [viewingCategory, setViewingCategory] = useState<Category | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
    enabled: Boolean(profile),
  });

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
    enabled: Boolean(profile),
  });

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of productsQuery.data || []) {
      map.set(p.categoryId, (map.get(p.categoryId) || 0) + 1);
    }
    return map;
  }, [productsQuery.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = categoriesQuery.data || [];
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
    );
  }, [categoriesQuery.data, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '', imageUrl: '' },
  });

  const openCreate = () => {
    setEditingCategory(null);
    form.reset({ name: '', description: '', imageUrl: '' });
    setModalOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditingCategory(category);
    form.reset({
      name: category.name,
      description: category.description || '',
      imageUrl: category.imageUrl || '',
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
      toast.success('Category image uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const onSubmit = async (values: CategoryFormValues) => {
    if (!profile) return;
    try {
      await saveCategory(profile.uid, {
        id: editingCategory?.id,
        name: values.name,
        description: values.description,
        imageUrl: values.imageUrl,
      });
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success(
        editingCategory ? 'Category updated' : 'Category created'
      );
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save category.');
    }
  };

  const confirmDelete = async () => {
    if (!deletingCategory) return;
    setDeleteLoading(true);
    try {
      await removeCategory(deletingCategory.id);
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Category deleted');
      setDeletingCategory(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete category.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const categoryProducts = useMemo(() => {
    if (!viewingCategory) return [];
    return (productsQuery.data || []).filter(
      (p) => p.categoryId === viewingCategory.id
    );
  }, [productsQuery.data, viewingCategory]);

  const columns: ColumnDef<Category>[] = [
    {
      key: 'name',
      header: 'Category Name',
      render: (cat) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 shrink-0 overflow-hidden">
            {cat.imageUrl ? (
              <img
                src={cat.imageUrl}
                alt={cat.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <FolderTree className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
              {cat.name}
            </p>
            {cat.description && (
              <p className="text-xs text-slate-500 truncate max-w-md">
                {cat.description}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'productsCount',
      header: 'Assigned Products',
      align: 'right',
      render: (cat) => (
        <button
          type="button"
          onClick={() => setViewingCategory(cat)}
          className="text-sm font-medium text-[#2563EB] hover:underline tabular-nums"
        >
          {productCountByCategory.get(cat.id) || 0} products
        </button>
      ),
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (cat) => (
        <span className="text-xs text-slate-500 tabular-nums">
          {formatDate(cat.createdAt)}
        </span>
      ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (cat: Category) => (
              <div className="inline-flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  icon={<Pencil className="w-3.5 h-3.5" />}
                >
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeletingCategory(cat)}
                  aria-label={`Delete ${cat.name}`}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  Delete
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Organize products into structured classifications with deletion safeguards."
        actions={
          canManage && (
            <Button
              variant="primary"
              onClick={openCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              Add Category
            </Button>
          )
        }
      />

      <Card>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="w-full max-w-sm">
            <Input
              placeholder="Search categories..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filtered.length} total
          </span>
        </div>

        <CardContent className="p-0">
          {categoriesQuery.isLoading ? (
            <TableSkeleton rows={5} columns={4} />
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
                  icon={<FolderTree className="w-5 h-5" />}
                  title="No categories found"
                  description={
                    search
                      ? 'No categories matched your search filter.'
                      : 'Create your first category before adding products to your catalog.'
                  }
                  action={
                    canManage && !search ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={openCreate}
                        icon={<Plus className="w-4 h-4" />}
                      >
                        Create Category
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCategory ? 'Edit Category' : 'Add Category'}
        description="Categories organize product reporting and inventory distribution."
        maxWidth="md"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Category Name"
            required
            placeholder="e.g., Networking Hardware"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <Textarea
            label="Description"
            rows={3}
            placeholder="Optional description of products in this group..."
            error={form.formState.errors.description?.message}
            {...form.register('description')}
          />
          <div className="grid sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-8">
              <Input
                label="Category Image URL (Optional)"
                placeholder="https://... or /uploads/..."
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
              {editingCategory ? 'Save Changes' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Products by Category Modal */}
      <Modal
        open={Boolean(viewingCategory)}
        onClose={() => setViewingCategory(null)}
        title={
          viewingCategory
            ? `Products in ${viewingCategory.name}`
            : 'Category Products'
        }
        maxWidth="lg"
      >
        {categoryProducts.length === 0 ? (
          <EmptyState
            icon={<Package className="w-5 h-5" />}
            title="No products assigned"
            description="No catalog SKUs are currently linked to this category."
          />
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {categoryProducts.map((p) => {
              const status = computeStockStatus(
                p.currentStock,
                p.minimumStockLevel
              );
              return (
                <div
                  key={p.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {p.sku} · {formatCurrency(p.sellingPrice, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-mono tabular-nums">
                      {p.currentStock} {p.unit}
                    </span>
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
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        onConfirm={confirmDelete}
        title="Delete Category"
        message={`Are you sure you want to delete "${deletingCategory?.name}"? Categories with assigned products cannot be deleted until products are reassigned.`}
        confirmLabel="Delete Category"
        loading={deleteLoading}
      />
    </div>
  );
}
