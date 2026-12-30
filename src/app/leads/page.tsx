'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRightCircle,
  CheckSquare,
  Edit2,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { LEAD_SOURCES, LEAD_STATUSES, PRIORITIES } from '@/config/navigation';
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
import { formatCurrency, formatDate, toInputDate } from '@/lib/format';

interface LeadRow {
  id: string;
  leadCode: string;
  fullName: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  source: string;
  interestedService?: string | null;
  estimatedBudget: number;
  ownerId?: string | null;
  priority: string;
  status: string;
  notes?: string | null;
  nextFollowUpDate?: string | null;
  convertedCustomerId?: string | null;
  createdAt: string;
  owner?: { id: string; fullName: string } | null;
  convertedCustomer?: { id: string; customerCode: string; fullName: string } | null;
}

const EMPTY_FORM = {
  fullName: '',
  company: '',
  email: '',
  phone: '',
  source: 'Website',
  interestedService: '',
  estimatedBudget: '0',
  ownerId: '',
  priority: 'MEDIUM',
  status: 'NEW',
  nextFollowUpDate: '',
  notes: '',
};

export default function LeadsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [leads, setLeads] = React.useState<LeadRow[]>([]);
  const [employees, setEmployees] = React.useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [sourceFilter, setSourceFilter] = React.useState('ALL');
  const [ownerFilter, setOwnerFilter] = React.useState('ALL');

  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [bulkOwnerId, setBulkOwnerId] = React.useState('');
  const [bulkStatus, setBulkStatus] = React.useState('CONTACTED');

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LeadRow | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [duplicateWarning, setDuplicateWarning] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [convertTarget, setConvertTarget] = React.useState<LeadRow | null>(null);
  const [createDealOnConvert, setCreateDealOnConvert] = React.useState(true);
  const [converting, setConverting] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<LeadRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchLeads = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (sourceFilter !== 'ALL') params.set('source', sourceFilter);
      if (ownerFilter !== 'ALL') params.set('ownerId', ownerFilter);

      const res = await fetch(`/api/leads?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load leads');
      const json = await res.json();
      setLeads(json.leads ?? []);
      setSelectedIds([]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sourceFilter, ownerFilter]);

  React.useEffect(() => {
    fetch('/api/employees?status=ACTIVE', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setEmployees(d.employees ?? []))
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => void fetchLeads(), 150);
    return () => clearTimeout(t);
  }, [fetchLeads]);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('new=1')) {
      setEditing(null);
      setForm(EMPTY_FORM);
      setDuplicateWarning(null);
      setModalOpen(true);
    }
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDuplicateWarning(null);
    setModalOpen(true);
  };

  const openEdit = (l: LeadRow) => {
    setEditing(l);
    setDuplicateWarning(null);
    setForm({
      fullName: l.fullName,
      company: l.company || '',
      email: l.email || '',
      phone: l.phone || '',
      source: l.source,
      interestedService: l.interestedService || '',
      estimatedBudget: String(l.estimatedBudget),
      ownerId: l.ownerId || '',
      priority: l.priority,
      status: l.status,
      nextFollowUpDate: toInputDate(l.nextFollowUpDate),
      notes: l.notes || '',
    });
    setModalOpen(true);
  };

  const submitLead = async (allowDuplicate = false) => {
    setSaving(true);
    try {
      const url = editing ? `/api/leads/${editing.id}` : '/api/leads';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          estimatedBudget: Number(form.estimatedBudget) || 0,
          ownerId: form.ownerId || null,
          nextFollowUpDate: form.nextFollowUpDate || null,
          allowDuplicate,
        }),
      });
      const json = await res.json();
      if (res.status === 409 && json.duplicate) {
        setDuplicateWarning(json.error);
        return;
      }
      if (!res.ok) {
        toast({ title: 'Could not save lead', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: editing ? 'Lead updated' : 'Lead captured',
        description: `${form.fullName} saved.`,
        type: 'success',
      });
      setModalOpen(false);
      setDuplicateWarning(null);
      await fetchLeads();
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAction = async (action: 'assign' | 'status') => {
    if (selectedIds.length === 0) return;
    const res = await fetch('/api/leads/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leadIds: selectedIds,
        action,
        ownerId: action === 'assign' ? bulkOwnerId || null : undefined,
        status: action === 'status' ? bulkStatus : undefined,
      }),
    });
    if (res.ok) {
      toast({
        title: 'Bulk update complete',
        description: `Updated ${selectedIds.length} lead(s).`,
        type: 'success',
      });
      await fetchLeads();
    }
  };

  const handleConvert = async () => {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/leads/${convertTarget.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ createDeal: createDealOnConvert }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Conversion failed', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: 'Lead converted to customer',
        description: `Created ${json.customer.customerCode}${json.deal ? ` & ${json.deal.dealCode}` : ''}.`,
        type: 'success',
      });
      setConvertTarget(null);
      await fetchLeads();
      router.push(`/customers/${json.customer.id}`);
    } finally {
      setConverting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/leads/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: 'Lead archived', description: deleteTarget.fullName, type: 'success' });
        setDeleteTarget(null);
        await fetchLeads();
      }
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === leads.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(leads.map((l) => l.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const totalBudget = leads.reduce((s, l) => s + l.estimatedBudget, 0);
  const convertedCount = leads.filter((l) => l.status === 'CONVERTED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads & Prospects"
        description="Capture inbound and outbound prospects, prevent duplicate entries, bulk-assign sales reps, schedule follow-ups, and convert leads into customers."
        badge={<Badge tone="blue">{leads.length} Leads</Badge>}
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Lead
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Total Leads</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
              {leads.length}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Active filter view</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Converted to Customers</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {convertedCount}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">
              {leads.length > 0 ? Math.round((convertedCount / leads.length) * 100) : 0}% conversion
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Estimated Lead Value</div>
            <div className="mt-1 font-mono text-2xl font-bold text-brand tabular-nums">
              {formatCurrency(totalBudget)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Combined prospect budgets</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">High / Urgent Priority</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {leads.filter((l) => l.priority === 'HIGH' || l.priority === 'URGENT').length}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Immediate sales focus</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, code, email, phone..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="ALL">All Sources</option>
              {LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
              <option value="ALL">All Owners</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
            <CheckSquare className="h-4 w-4 text-brand" />
            <span>{selectedIds.length} lead(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              className="h-8 w-44 text-xs"
              value={bulkOwnerId}
              onChange={(e) => setBulkOwnerId(e.target.value)}
            >
              <option value="">Assign Owner...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </Select>
            <Button size="sm" variant="outline" onClick={() => void handleBulkAction('assign')}>
              Bulk Assign
            </Button>

            <Select
              className="h-8 w-40 text-xs"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
            >
              {LEAD_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Button size="sm" onClick={() => void handleBulkAction('status')}>
              Update Status
            </Button>
          </div>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={fetchLeads} />}

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton />
        ) : leads.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={UserPlus}
              title="No leads found"
              description="Capture incoming business leads and assign them to sales representatives."
              action={
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add First Lead
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === leads.length && leads.length > 0}
                      onChange={toggleSelectAll}
                      aria-label="Select all leads"
                      className="h-4 w-4 rounded border-slate-300 accent-brand"
                    />
                  </th>
                  <th className="px-4 py-3">Lead &amp; Company</th>
                  <th className="px-4 py-3">Source &amp; Service</th>
                  <th className="px-4 py-3 text-right">Est. Budget</th>
                  <th className="px-4 py-3">Status &amp; Priority</th>
                  <th className="px-4 py-3">Owner &amp; Follow-up</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {leads.map((l) => (
                  <tr key={l.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(l.id)}
                        onChange={() => toggleSelect(l.id)}
                        aria-label={`Select ${l.fullName}`}
                        className="h-4 w-4 rounded border-slate-300 accent-brand"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-ink">{l.fullName}</div>
                      <div className="mt-0.5 text-xs text-ink-secondary">
                        <span className="font-mono text-[11px] text-brand">{l.leadCode}</span>
                        {l.company && ` • ${l.company}`}
                      </div>
                      <div className="text-[11px] text-ink-secondary">
                        {[l.email, l.phone].filter(Boolean).join(' • ')}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <Badge tone="neutral">{l.source}</Badge>
                      <div className="mt-1 text-ink-secondary">{l.interestedService || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink tabular-nums">
                      {formatCurrency(l.estimatedBudget)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={l.status} />
                        <StatusBadge status={l.priority} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-medium text-ink">{l.owner?.fullName || 'Unassigned'}</div>
                      <div className="font-mono text-[11px] text-ink-secondary">
                        Follow-up: {formatDate(l.nextFollowUpDate)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {l.convertedCustomer ? (
                          <Link
                            href={`/customers/${l.convertedCustomer.id}`}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[10px] font-semibold text-emerald-700 hover:underline"
                          >
                            {l.convertedCustomer.customerCode}
                          </Link>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setConvertTarget(l);
                              setCreateDealOnConvert(true);
                            }}
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5 text-emerald-600" />
                            Convert
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${l.fullName}`}
                          onClick={() => openEdit(l)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${l.fullName}`}
                          onClick={() => setDeleteTarget(l)}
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

      {/* Add / Edit Lead Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editing ? `Edit Lead — ${editing.leadCode}` : 'Capture New Lead'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitLead(false);
          }}
          className="space-y-4"
        >
          {duplicateWarning && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="flex-1 space-y-2">
                  <p className="font-semibold">{duplicateWarning}</p>
                  <p>
                    Duplicate protection prevented an accidental entry. Review the email/phone or
                    explicitly confirm if this is a separate inquiry.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="navy"
                    onClick={() => void submitLead(true)}
                  >
                    Create Anyway
                  </Button>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </Field>
            <Field label="Company">
              <Input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label="Lead Source">
              <Select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Interested Service">
              <Input
                value={form.interestedService}
                onChange={(e) => setForm({ ...form, interestedService: e.target.value })}
                placeholder="Enterprise Cloud ERP License"
              />
            </Field>
            <Field label="Estimated Budget (PKR)">
              <Input
                type="number"
                min="0"
                step="any"
                value={form.estimatedBudget}
                onChange={(e) => setForm({ ...form, estimatedBudget: e.target.value })}
              />
            </Field>
            <Field label="Lead Owner">
              <Select
                value={form.ownerId}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority">
              <Select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Next Follow-Up Date" className="sm:col-span-2">
              <Input
                type="date"
                value={form.nextFollowUpDate}
                onChange={(e) => setForm({ ...form, nextFollowUpDate: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Lead' : 'Save Lead'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Convert Lead Modal */}
      <Modal
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        size="sm"
        title={`Convert Lead — ${convertTarget?.leadCode}`}
        description="Creates an active Customer Profile linked to this lead and updates status to Converted."
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-line bg-canvas p-3.5 text-xs">
            <div className="font-bold text-ink">{convertTarget?.fullName}</div>
            <div className="mt-0.5 text-ink-secondary">
              {convertTarget?.company || 'Individual'} • Est.{' '}
              {formatCurrency(convertTarget?.estimatedBudget ?? 0)}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line p-3 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={createDealOnConvert}
              onChange={(e) => setCreateDealOnConvert(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-brand"
            />
            <span>Also open a Qualified Deal in the Sales Pipeline</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConvertTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleConvert} loading={converting}>
              Convert to Customer
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Lead"
        description={`Archive lead "${deleteTarget?.fullName}" (${deleteTarget?.leadCode})?`}
      />
    </div>
  );
}
