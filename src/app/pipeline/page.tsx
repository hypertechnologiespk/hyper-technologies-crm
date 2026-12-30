'use client';

import * as React from 'react';
import {
  Calendar,
  Edit2,
  GripVertical,
  History,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import { CRM_BRAND } from '@/config/navigation';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate, formatDateTime, toInputDate } from '@/lib/format';

interface StageColumn {
  id: string;
  key: string;
  name: string;
  order: number;
  defaultProbability: number;
  color: string;
  isWon: boolean;
  isLost: boolean;
  totalValue: number;
  dealCount: number;
  deals: DealCard[];
}

interface DealCard {
  id: string;
  dealCode: string;
  title: string;
  customerId?: string | null;
  stageId: string;
  assignedEmployeeId?: string | null;
  expectedRevenue: number;
  currency: string;
  probability: number;
  closingDate?: string | null;
  status: string;
  notes?: string | null;
  customer?: { id: string; fullName: string; companyName?: string | null } | null;
  assignedEmployee?: { id: string; fullName: string } | null;
  stage: { id: string; name: string; color: string };
}

interface DealHistoryItem {
  id: string;
  note?: string | null;
  createdAt: string;
  fromStage?: { name: string } | null;
  toStage: { name: string };
  changedBy?: { fullName: string } | null;
}

export default function SalesPipelinePage() {
  const { toast } = useToast();
  const [columns, setColumns] = React.useState<StageColumn[]>([]);
  const [summary, setSummary] = React.useState({
    totalValue: 0,
    weightedValue: 0,
    wonValue: 0,
    openCount: 0,
    totalDeals: 0,
  });
  const [customers, setCustomers] = React.useState<
    Array<{ id: string; fullName: string; companyName?: string | null }>
  >([]);
  const [employees, setEmployees] = React.useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [repFilter, setRepFilter] = React.useState('ALL');
  const [draggedDealId, setDraggedDealId] = React.useState<string | null>(null);
  const [dropStageId, setDropStageId] = React.useState<string | null>(null);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<DealCard | null>(null);
  const [form, setForm] = React.useState({
    title: '',
    customerId: '',
    stageId: '',
    assignedEmployeeId: '',
    expectedRevenue: '0',
    currency: 'PKR',
    probability: '25',
    closingDate: toInputDate(new Date(Date.now() + 30 * 86400000)),
    notes: '',
  });
  const [saving, setSaving] = React.useState(false);

  const [historyDeal, setHistoryDeal] = React.useState<DealCard | null>(null);
  const [historyRows, setHistoryRows] = React.useState<DealHistoryItem[]>([]);
  const [deleteTarget, setDeleteTarget] = React.useState<DealCard | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchPipeline = React.useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (repFilter !== 'ALL') params.set('assignedEmployeeId', repFilter);

      const res = await fetch(`/api/pipeline?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load sales pipeline');
      const json = await res.json();
      setColumns(json.columns ?? []);
      if (json.summary) setSummary(json.summary);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, repFilter]);

  React.useEffect(() => {
    Promise.all([
      fetch('/api/customers', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/employees?status=ACTIVE', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([c, e]) => {
        setCustomers(c.customers ?? []);
        setEmployees(e.employees ?? []);
      })
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => void fetchPipeline(), 150);
    return () => clearTimeout(t);
  }, [fetchPipeline]);

  React.useEffect(() => {
    if (
      columns.length > 0 &&
      typeof window !== 'undefined' &&
      window.location.search.includes('new=1') &&
      !modalOpen
    ) {
      openCreate(columns[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns.length]);

  const openCreate = (stageId?: string) => {
    const targetStage = columns.find((c) => c.id === stageId) ?? columns[0];
    setEditing(null);
    setForm({
      title: '',
      customerId: '',
      stageId: targetStage?.id || '',
      assignedEmployeeId: '',
      expectedRevenue: '0',
      currency: 'PKR',
      probability: String(targetStage?.defaultProbability ?? 10),
      closingDate: toInputDate(new Date(Date.now() + 30 * 86400000)),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d: DealCard) => {
    setEditing(d);
    setForm({
      title: d.title,
      customerId: d.customerId || '',
      stageId: d.stageId,
      assignedEmployeeId: d.assignedEmployeeId || '',
      expectedRevenue: String(d.expectedRevenue),
      currency: d.currency || 'PKR',
      probability: String(d.probability),
      closingDate: toInputDate(d.closingDate),
      notes: d.notes || '',
    });
    setModalOpen(true);
  };

  const openHistory = async (d: DealCard) => {
    setHistoryDeal(d);
    setHistoryRows([]);
    const res = await fetch(`/api/deals/${d.id}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      setHistoryRows(json.deal?.stageHistory ?? []);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/deals/${editing.id}` : '/api/deals';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          customerId: form.customerId || null,
          assignedEmployeeId: form.assignedEmployeeId || null,
          expectedRevenue: Number(form.expectedRevenue) || 0,
          probability: Number(form.probability) || 0,
          closingDate: form.closingDate || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Could not save deal', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: editing ? 'Deal updated' : 'Deal created',
        description: form.title,
        type: 'success',
      });
      setModalOpen(false);
      await fetchPipeline();
    } finally {
      setSaving(false);
    }
  };

  const moveDealToStage = async (dealId: string, targetStageId: string) => {
    const currentCol = columns.find((col) => col.deals.some((d) => d.id === dealId));
    if (!currentCol || currentCol.id === targetStageId) return;

    const deal = currentCol.deals.find((d) => d.id === dealId);
    const targetCol = columns.find((c) => c.id === targetStageId);
    if (!deal || !targetCol) return;

    // Optimistic board transition
    setColumns((prev) =>
      prev.map((col) => {
        if (col.id === currentCol.id) {
          const nextDeals = col.deals.filter((d) => d.id !== dealId);
          return {
            ...col,
            deals: nextDeals,
            dealCount: nextDeals.length,
            totalValue: nextDeals.reduce((s, d) => s + d.expectedRevenue, 0),
          };
        }
        if (col.id === targetStageId) {
          const moved: DealCard = {
            ...deal,
            stageId: targetStageId,
            probability: targetCol.defaultProbability,
            stage: { id: targetCol.id, name: targetCol.name, color: targetCol.color },
          };
          const nextDeals = [moved, ...col.deals];
          return {
            ...col,
            deals: nextDeals,
            dealCount: nextDeals.length,
            totalValue: nextDeals.reduce((s, d) => s + d.expectedRevenue, 0),
          };
        }
        return col;
      })
    );

    const res = await fetch(`/api/deals/${dealId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stageId: targetStageId }),
    });
    if (!res.ok) {
      toast({ title: 'Stage update failed', type: 'error' });
      await fetchPipeline();
      return;
    }

    toast({
      title: `Moved to ${targetCol.name}`,
      description: `${deal.dealCode} — ${deal.title}`,
      type: targetCol.isWon ? 'success' : 'info',
    });
    await fetchPipeline();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/deals/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: 'Deal archived', description: deleteTarget.title, type: 'success' });
        setDeleteTarget(null);
        await fetchPipeline();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Pipeline"
        description="Interactive 7-stage Kanban board. Drag and drop opportunities across stages to persist deal progress and recalculate forecast revenue in real time."
        badge={<Badge tone="blue">{summary.totalDeals} Opportunities</Badge>}
        actions={
          <Button onClick={() => openCreate()}>
            <Plus className="h-4 w-4" />
            New Deal
          </Button>
        }
      />

      {/* Pipeline Value Bar */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Open Pipeline Value</div>
            <div className="mt-1 font-mono text-xl font-bold text-ink tabular-nums">
              {formatCurrency(summary.totalValue)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">{summary.openCount} active deals</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Weighted Revenue Forecast</div>
            <div className="mt-1 font-mono text-xl font-bold text-brand tabular-nums">
              {formatCurrency(summary.weightedValue)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Probability-adjusted value</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Closed Won Revenue</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
              {formatCurrency(summary.wonValue)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Won pipeline opportunities</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col justify-center gap-2 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter board..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Select
              className="h-8 text-xs"
              value={repFilter}
              onChange={(e) => setRepFilter(e.target.value)}
            >
              <option value="ALL">All Sales Reps</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </Select>
          </CardContent>
        </Card>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchPipeline} />}

      {/* Horizontal 7-Stage Kanban Board */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-80 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((col) => {
            const isTarget = dropStageId === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropStageId(col.id);
                }}
                onDragLeave={() => {
                  if (dropStageId === col.id) setDropStageId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const dealId = e.dataTransfer.getData('text/plain') || draggedDealId;
                  setDropStageId(null);
                  setDraggedDealId(null);
                  if (dealId) void moveDealToStage(dealId, col.id);
                }}
                className={`flex w-[290px] shrink-0 flex-col rounded-xl border transition-colors ${
                  isTarget
                    ? 'border-brand bg-blue-50/50 ring-2 ring-brand/20'
                    : 'border-line bg-slate-100/70'
                }`}
              >
                {/* Stage Column Header */}
                <div className="border-b border-line bg-surface p-3.5 rounded-t-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: col.color }}
                        aria-hidden="true"
                      />
                      <h3 className="truncate text-xs font-bold text-ink">{col.name}</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink">
                        {col.dealCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreate(col.id)}
                        aria-label={`Add deal to ${col.name}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-brand"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-ink-secondary tabular-nums">
                    <span>{formatCurrency(col.totalValue)}</span>
                    <span>{col.defaultProbability}% prob</span>
                  </div>
                </div>

                {/* Stage Deal Cards */}
                <div className="flex-1 space-y-2.5 p-2.5 min-h-[260px]">
                  {col.deals.length === 0 ? (
                    <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 text-[11px] text-slate-400">
                      Drop deal here
                    </div>
                  ) : (
                    col.deals.map((deal) => (
                      <div
                        key={deal.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedDealId(deal.id);
                          e.dataTransfer.setData('text/plain', deal.id);
                        }}
                        onDragEnd={() => {
                          setDraggedDealId(null);
                          setDropStageId(null);
                        }}
                        className="group cursor-grab rounded-xl border border-line bg-surface p-3.5 shadow-card transition-all hover:border-brand/50 hover:shadow-card-hover active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold text-brand">
                            {deal.dealCode}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void openHistory(deal)}
                              aria-label="Deal history"
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-ink"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(deal)}
                              aria-label="Edit deal"
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-ink"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(deal)}
                              aria-label="Delete deal"
                              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <GripVertical className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                          </div>
                        </div>

                        <h4 className="mt-1 text-xs font-bold leading-snug text-ink">
                          {deal.title}
                        </h4>
                        {deal.customer && (
                          <div className="mt-1 truncate text-[11px] text-ink-secondary">
                            {deal.customer.companyName || deal.customer.fullName}
                          </div>
                        )}

                        <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                          <span className="font-mono text-xs font-bold text-ink tabular-nums">
                            {formatCurrency(deal.expectedRevenue, deal.currency)}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                            {deal.probability}%
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-ink-secondary">
                          <span className="inline-flex items-center gap-1 truncate">
                            <User className="h-3 w-3 shrink-0" />
                            {deal.assignedEmployee?.fullName || 'Unassigned'}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 font-mono">
                            <Calendar className="h-3 w-3" />
                            {formatDate(deal.closingDate, 'TBD')}
                          </span>
                        </div>

                        {/* Accessible stage selector for keyboard/mobile */}
                        <div className="mt-2.5">
                          <select
                            aria-label={`Move ${deal.title} to stage`}
                            value={deal.stageId}
                            onChange={(e) => void moveDealToStage(deal.id, e.target.value)}
                            className="h-7 w-full rounded-md border border-line bg-canvas px-2 text-[11px] text-ink-secondary focus:border-brand focus:outline-none"
                          >
                            {columns.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                Stage: {opt.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Deal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editing ? `Edit Deal — ${editing.dealCode}` : 'Create New Sales Deal'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Deal Title" required>
            <Input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Annual Cloud ERP Implementation"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer">
              <Select
                value={form.customerId}
                onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              >
                <option value="">No customer linked yet</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName ? `${c.companyName} (${c.fullName})` : c.fullName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pipeline Stage" required>
              <Select
                required
                value={form.stageId}
                onChange={(e) => {
                  const st = columns.find((c) => c.id === e.target.value);
                  setForm({
                    ...form,
                    stageId: e.target.value,
                    probability: st ? String(st.defaultProbability) : form.probability,
                  });
                }}
              >
                {columns.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.defaultProbability}%)
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Expected Revenue" required>
              <Input
                required
                type="number"
                min="0"
                step="any"
                value={form.expectedRevenue}
                onChange={(e) => setForm({ ...form, expectedRevenue: e.target.value })}
              />
            </Field>
            <Field label="Currency">
              <Select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              >
                {CRM_BRAND.supportedCurrencies.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Win Probability (%)">
              <Input
                type="number"
                min="0"
                max="100"
                value={form.probability}
                onChange={(e) => setForm({ ...form, probability: e.target.value })}
              />
            </Field>
            <Field label="Expected Closing Date">
              <Input
                type="date"
                value={form.closingDate}
                onChange={(e) => setForm({ ...form, closingDate: e.target.value })}
              />
            </Field>
            <Field label="Assigned Sales Rep" className="sm:col-span-2">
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
          </div>

          <Field label="Deal Notes">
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
              {editing ? 'Update Deal' : 'Create Deal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Deal Stage History Modal */}
      <Modal
        open={Boolean(historyDeal)}
        onClose={() => setHistoryDeal(null)}
        title={historyDeal ? `Deal History — ${historyDeal.dealCode}` : 'Deal History'}
        description={historyDeal?.title}
      >
        {historyRows.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-secondary">
            No stage transitions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {historyRows.map((h) => (
              <div key={h.id} className="py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {h.fromStage ? `${h.fromStage.name} → ` : ''}
                    {h.toStage.name}
                  </span>
                  <span className="font-mono text-[11px] text-ink-secondary">
                    {formatDateTime(h.createdAt)}
                  </span>
                </div>
                {h.note && <p className="mt-1 text-ink-secondary">{h.note}</p>}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Archive Deal"
        description={`Archive opportunity "${deleteTarget?.title}" (${deleteTarget?.dealCode})?`}
      />
    </div>
  );
}
