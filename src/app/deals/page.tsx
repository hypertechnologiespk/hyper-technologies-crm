'use client';

import * as React from 'react';
import Link from 'next/link';
import { Briefcase, Kanban, Plus, Search, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/format';

interface DealRow {
  id: string;
  dealCode: string;
  title: string;
  expectedRevenue: number;
  currency: string;
  probability: number;
  closingDate?: string | null;
  status: string;
  stage: { id: string; name: string; color: string };
  customer?: { id: string; fullName: string; companyName?: string | null } | null;
  assignedEmployee?: { id: string; fullName: string } | null;
}

interface StageOption {
  id: string;
  name: string;
}

export default function DealsPage() {
  const { toast } = useToast();
  const [deals, setDeals] = React.useState<DealRow[]>([]);
  const [stages, setStages] = React.useState<StageOption[]>([]);
  const [employees, setEmployees] = React.useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [stageFilter, setStageFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [repFilter, setRepFilter] = React.useState('ALL');
  const [deleteTarget, setDeleteTarget] = React.useState<DealRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchDeals = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (stageFilter !== 'ALL') params.set('stageId', stageFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (repFilter !== 'ALL') params.set('assignedEmployeeId', repFilter);

      const res = await fetch(`/api/deals?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load deals');
      const json = await res.json();
      setDeals(json.deals ?? []);
      setStages(json.stages ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, stageFilter, statusFilter, repFilter]);

  React.useEffect(() => {
    fetch('/api/employees?status=ACTIVE', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setEmployees(d.employees ?? []))
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => void fetchDeals(), 150);
    return () => clearTimeout(t);
  }, [fetchDeals]);

  const handleStageChange = async (deal: DealRow, nextStageId: string) => {
    const res = await fetch(`/api/deals/${deal.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stageId: nextStageId }),
    });
    if (res.ok) {
      toast({ title: 'Deal stage updated', description: deal.title, type: 'success' });
      await fetchDeals();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/deals/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: 'Deal archived', description: deleteTarget.title, type: 'success' });
        setDeleteTarget(null);
        await fetchDeals();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deals & Opportunities"
        description="Structured tabular register of all active, won, and lost opportunities with inline stage updates and probability-weighted revenue."
        badge={<Badge tone="blue">{deals.length} Deals</Badge>}
        actions={
          <>
            <Link
              href="/pipeline"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-slate-50"
            >
              <Kanban className="h-3.5 w-3.5 text-brand" />
              Kanban Board
            </Link>
            <Link
              href="/pipeline?new=1"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              New Deal
            </Link>
          </>
        }
      />

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deal title, code, or customer..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
              <option value="ALL">All Stages</option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="WON">Won</option>
              <option value="LOST">Lost</option>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={repFilter} onChange={(e) => setRepFilter(e.target.value)}>
              <option value="ALL">All Sales Reps</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchDeals} />}

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton />
        ) : deals.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Briefcase}
              title="No deals found"
              description="Create opportunities in the Sales Pipeline or convert a qualified lead."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Deal</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Expected Revenue</th>
                  <th className="px-4 py-3 text-right">Weighted Value</th>
                  <th className="px-4 py-3">Owner &amp; Close</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {deals.map((d) => (
                  <tr key={d.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-ink">{d.title}</div>
                      <div className="font-mono text-[11px] text-brand">{d.dealCode}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {d.customer ? (
                        <Link
                          href={`/customers/${d.customer.id}`}
                          className="font-medium text-ink hover:text-brand hover:underline"
                        >
                          {d.customer.companyName || d.customer.fullName}
                        </Link>
                      ) : (
                        <span className="text-ink-secondary">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Change stage for ${d.title}`}
                        value={d.stage.id}
                        onChange={(e) => void handleStageChange(d, e.target.value)}
                        className="h-8 rounded-lg border border-line bg-surface px-2 text-xs font-medium text-ink"
                      >
                        {stages.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink tabular-nums">
                      {formatCurrency(d.expectedRevenue, d.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-ink-secondary tabular-nums">
                      {formatCurrency(d.expectedRevenue * (d.probability / 100), d.currency)} (
                      {d.probability}%)
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-medium text-ink">
                        {d.assignedEmployee?.fullName || 'Unassigned'}
                      </div>
                      <div className="font-mono text-[11px] text-ink-secondary">
                        Close: {formatDate(d.closingDate)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${d.title}`}
                        onClick={() => setDeleteTarget(d)}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Archive Deal"
        description={`Archive "${deleteTarget?.title}" (${deleteTarget?.dealCode})?`}
      />
    </div>
  );
}
