'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowUpDown,
  Download,
  Edit2,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  CUSTOMER_CATEGORIES,
  CUSTOMER_STATUSES,
  LEAD_SOURCES,
} from '@/config/navigation';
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
import { serializeCsv, triggerCsvDownload } from '@/lib/csv';
import { formatDate } from '@/lib/format';

interface EmployeeOption {
  id: string;
  fullName: string;
}

interface CustomerRow {
  id: string;
  customerCode: string;
  fullName: string;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  altPhone?: string | null;
  address?: string | null;
  city?: string | null;
  country: string;
  category: string;
  status: string;
  assignedEmployeeId?: string | null;
  source: string;
  notes?: string | null;
  createdAt: string;
  assignedEmployee?: { id: string; fullName: string } | null;
  _count?: { deals: number; invoices: number; tasks: number };
}

const EMPTY_FORM = {
  fullName: '',
  companyName: '',
  email: '',
  phone: '',
  altPhone: '',
  address: '',
  city: 'Karachi',
  country: 'Pakistan',
  category: 'Enterprise',
  status: 'ACTIVE',
  assignedEmployeeId: '',
  source: 'Direct',
  notes: '',
};

export default function CustomersPage() {
  const { toast } = useToast();
  const [customers, setCustomers] = React.useState<CustomerRow[]>([]);
  const [employees, setEmployees] = React.useState<EmployeeOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [categoryFilter, setCategoryFilter] = React.useState('ALL');
  const [employeeFilter, setEmployeeFilter] = React.useState('ALL');
  const [sortBy, setSortBy] = React.useState('createdAt');
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('desc');

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CustomerRow | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<CustomerRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [importOpen, setImportOpen] = React.useState(false);
  const [csvText, setCsvText] = React.useState('');
  const [importing, setImporting] = React.useState(false);

  const fetchCustomers = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ sortBy, sortDir });
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (employeeFilter !== 'ALL') params.set('assignedEmployeeId', employeeFilter);

      const res = await fetch(`/api/customers?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load customers');
      const json = await res.json();
      setCustomers(json.customers ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter, employeeFilter, sortBy, sortDir]);

  React.useEffect(() => {
    fetch('/api/employees?status=ACTIVE', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setEmployees(d.employees ?? []))
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => void fetchCustomers(), 150);
    return () => clearTimeout(t);
  }, [fetchCustomers]);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('new=1')) {
      setEditing(null);
      setForm(EMPTY_FORM);
      setModalOpen(true);
    }
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      companyName: c.companyName || '',
      email: c.email || '',
      phone: c.phone || '',
      altPhone: c.altPhone || '',
      address: c.address || '',
      city: c.city || '',
      country: c.country || 'Pakistan',
      category: c.category,
      status: c.status,
      assignedEmployeeId: c.assignedEmployeeId || '',
      source: c.source,
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/customers/${editing.id}` : '/api/customers';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          assignedEmployeeId: form.assignedEmployeeId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Could not save customer', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: editing ? 'Customer updated' : 'Customer created',
        description: `${form.fullName} saved successfully.`,
        type: 'success',
      });
      setModalOpen(false);
      await fetchCustomers();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/customers/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: 'Customer archived', description: deleteTarget.fullName, type: 'success' });
        setDeleteTarget(null);
        await fetchCustomers();
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = serializeCsv(customers, [
      { header: 'Customer ID', accessor: (c) => c.customerCode },
      { header: 'Full Name', accessor: (c) => c.fullName },
      { header: 'Company Name', accessor: (c) => c.companyName },
      { header: 'Email', accessor: (c) => c.email },
      { header: 'Phone', accessor: (c) => c.phone },
      { header: 'Alternative Phone', accessor: (c) => c.altPhone },
      { header: 'City', accessor: (c) => c.city },
      { header: 'Country', accessor: (c) => c.country },
      { header: 'Category', accessor: (c) => c.category },
      { header: 'Status', accessor: (c) => c.status },
      { header: 'Assigned Employee', accessor: (c) => c.assignedEmployee?.fullName },
      { header: 'Source', accessor: (c) => c.source },
      { header: 'Created Date', accessor: (c) => formatDate(c.createdAt) },
    ]);
    triggerCsvDownload(`hyper-crm-customers-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    toast({ title: 'CSV exported', description: `Exported ${customers.length} customer records.`, type: 'success' });
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setImporting(true);
    try {
      const res = await fetch('/api/customers/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Import failed', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: 'CSV import completed',
        description: `Imported ${json.imported} customer(s), skipped ${json.skipped}.`,
        type: 'success',
      });
      setImportOpen(false);
      setCsvText('');
      await fetchCustomers();
    } finally {
      setImporting(false);
    }
  };

  const handleCsvFileSelect = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers & Accounts"
        description="Central directory of B2B and individual customer profiles, linked deals, invoices, internal notes, and CSV data exchange."
        badge={<Badge tone="blue">{customers.length} Records</Badge>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Customer
            </Button>
          </>
        }
      />

      {/* Search & Filter Toolbar */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, ID, email, phone, city..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              {CUSTOMER_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="ALL">All Categories</option>
              {CUSTOMER_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)}>
              <option value="ALL">All Owners</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => toggleSort(sortBy)}
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortDir === 'asc' ? 'Oldest / A-Z' : 'Newest / Z-A'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchCustomers} />}

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton />
        ) : customers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No customers match your filters"
              description="Add a new customer manually or import a CSV spreadsheet to populate your CRM directory."
              action={
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Customer
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('fullName')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      Customer &amp; Company
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Category &amp; Status</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3 text-right">Linked Records</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {customers.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/customers/${c.id}`}
                        className="font-semibold text-ink hover:text-brand hover:underline"
                      >
                        {c.fullName}
                      </Link>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                        <span className="font-mono text-[11px] text-brand">{c.customerCode}</span>
                        {c.companyName && <span>• {c.companyName}</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="text-ink">{c.email || '—'}</div>
                      <div className="text-ink-secondary">{c.phone || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">
                      <div className="font-medium text-ink">{c.city || '—'}</div>
                      <div>{c.country}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="neutral">{c.category}</Badge>
                        <StatusBadge status={c.status} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink">
                      {c.assignedEmployee?.fullName || 'Unassigned'}
                      <div className="text-[11px] text-ink-secondary">{c.source}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-ink-secondary tabular-nums">
                      <div>{c._count?.deals ?? 0} deals • {c._count?.invoices ?? 0} inv.</div>
                      <div>{c._count?.tasks ?? 0} tasks</div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/customers/${c.id}`}
                          aria-label={`View ${c.fullName} profile`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-slate-100 hover:text-brand"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${c.fullName}`}
                          onClick={() => openEdit(c)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${c.fullName}`}
                          onClick={() => setDeleteTarget(c)}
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

      {/* Add / Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editing ? `Edit Customer — ${editing.customerCode}` : 'Add New Customer'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Tariq Mahmood"
              />
            </Field>
            <Field label="Company Name">
              <Input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="Indus Structural & Civil Works"
              />
            </Field>
            <Field label="Email Address">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="client@company.pk"
              />
            </Field>
            <Field label="Phone Number">
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+92 300 0000000"
              />
            </Field>
            <Field label="Alternative Phone">
              <Input
                value={form.altPhone}
                onChange={(e) => setForm({ ...form, altPhone: e.target.value })}
              />
            </Field>
            <Field label="City">
              <Input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </Field>
            <Field label="Country">
              <Input
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
              />
            </Field>
            <Field label="Street Address">
              <Input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CUSTOMER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {CUSTOMER_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assigned Employee">
              <Select
                value={form.assignedEmployeeId}
                onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Acquisition Source">
              <Select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              >
                {LEAD_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Account Notes">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Contract nuances, executive preferences, renewal terms..."
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Customer' : 'Create Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Customers via CSV"
        description="Upload a .csv file or paste comma-separated rows with headers: Full Name, Company Name, Email, Phone, City, Country, Category, Source."
      >
        <form onSubmit={handleImportCsv} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand hover:underline">
              <Upload className="h-4 w-4" />
              <span>Choose CSV file from disk</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => void handleCsvFileSelect(e.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              onClick={() =>
                setCsvText(
                  'Full Name,Company Name,Email,Phone,City,Country,Category,Source\nImran Qadir,Qadir Engineering,imran@qadireng.pk,+92 300 9988112,Lahore,Pakistan,Mid-Market,Referral'
                )
              }
              className="text-xs font-medium text-ink-secondary hover:text-ink hover:underline"
            >
              Insert sample row
            </button>
          </div>
          <Field label="CSV Content" required>
            <Textarea
              rows={6}
              required
              className="font-mono text-xs"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Full Name,Company Name,Email,Phone,City,Country,Category,Source"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={importing}>
              Import Records
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Customer Account"
        description={`Archive customer "${deleteTarget?.fullName}" (${deleteTarget?.customerCode})? Linked invoices and audit history will remain preserved.`}
      />
    </div>
  );
}
