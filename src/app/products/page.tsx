'use client';

import * as React from 'react';
import { Edit2, Package, Plus, Search, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/format';

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  category: string;
  price: number;
  taxPercent: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

const DEFAULT_CATEGORIES = [
  'SaaS Subscriptions',
  'Software Development',
  'Mobile Engineering',
  'Cloud & Infrastructure',
  'Advisory & Consulting',
  'Support & Maintenance',
];

const EMPTY_FORM = {
  sku: '',
  name: '',
  description: '',
  category: 'SaaS Subscriptions',
  price: '0',
  taxPercent: '13',
  status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
};

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = React.useState<ProductRow[]>([]);
  const [categories, setCategories] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductRow | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<ProductRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchProducts = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await fetch(`/api/products?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load products & services');
      const json = await res.json();
      setProducts(json.products ?? []);
      setCategories(
        Array.from(new Set([...DEFAULT_CATEGORIES, ...(json.categories ?? [])])).sort()
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter]);

  React.useEffect(() => {
    const t = setTimeout(() => void fetchProducts(), 150);
    return () => clearTimeout(t);
  }, [fetchProducts]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sku: `HT-PRD-${String(products.length + 1).padStart(3, '0')}`,
    });
    setModalOpen(true);
  };

  const openEdit = (p: ProductRow) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      description: p.description || '',
      category: p.category,
      price: String(p.price),
      taxPercent: String(p.taxPercent),
      status: p.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/products/${editing.id}` : '/api/products';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          taxPercent: Number(form.taxPercent),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Could not save product', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: editing ? 'Product updated' : 'Product added',
        description: `${form.name} is ready for quoting and invoicing.`,
        type: 'success',
      });
      setModalOpen(false);
      await fetchProducts();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: 'Product archived', description: deleteTarget.name, type: 'success' });
        setDeleteTarget(null);
        await fetchProducts();
      }
    } finally {
      setDeleting(false);
    }
  };

  const activeProducts = products.filter((p) => p.status === 'ACTIVE');
  const avgPrice =
    products.length > 0
      ? products.reduce((s, p) => s + p.price, 0) / products.length
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products & Services Catalog"
        description="Manage commercial offerings, SKU codes, unit pricing, and tax rates automatically used in invoice generation."
        badge={<Badge tone="blue">{products.length} Offerings</Badge>}
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product / Service
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Total Catalog Items</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
              {products.length}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">{activeProducts.length} active</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Average Offering Price</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
              {formatCurrency(avgPrice)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Default PKR pricing</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Service Categories</div>
            <div className="mt-1 font-mono text-2xl font-bold text-brand tabular-nums">
              {new Set(products.map((p) => p.category)).size}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Active catalog lines</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, offering name, or description..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchProducts} />}

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton />
        ) : products.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Package}
              title="No products or services found"
              description="Add your company's software licenses, retainers, or professional services to streamline quoting and billing."
              action={
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add First Product
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product / Service</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Tax %</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-brand">
                      {p.sku}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-ink">{p.name}</div>
                      {p.description && (
                        <div className="mt-0.5 max-w-md truncate text-xs text-ink-secondary">
                          {p.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone="neutral">{p.category}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink tabular-nums">
                      {formatCurrency(p.price)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-ink-secondary tabular-nums">
                      {p.taxPercent}%
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-ink-secondary">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => openEdit(p)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => setDeleteTarget(p)}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Offering — ${editing.sku}` : 'Add Product or Service'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="SKU Code" required>
              <Input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                placeholder="HT-ERP-001"
              />
            </Field>
            <Field label="Category" required>
              <Input
                required
                list="product-categories"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="SaaS Subscriptions"
              />
              <datalist id="product-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>

          <Field label="Product / Service Name" required>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Enterprise Cloud ERP License"
            />
          </Field>

          <Field label="Description">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Scope of delivery, billing cycle, or SLA details..."
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Unit Price (PKR)" required>
              <Input
                required
                type="number"
                min="0"
                step="any"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </Field>
            <Field label="Tax %" required>
              <Input
                required
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={form.taxPercent}
                onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            </Field>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create Offering'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Archive Product / Service"
        description={`Archive "${deleteTarget?.name}" (${deleteTarget?.sku})? Existing invoices referencing this item remain intact.`}
      />
    </div>
  );
}
