'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  Plus,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorBanner,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { AiSummaryPanel } from '@/components/ai/ai-summary-panel';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';

interface CustomerProfilePayload {
  customer: {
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
    source: string;
    notes?: string | null;
    createdAt: string;
    assignedEmployee?: { id: string; fullName: string; position: string } | null;
    customerNotes: Array<{
      id: string;
      content: string;
      createdAt: string;
      authorEmployee?: { fullName: string } | null;
    }>;
    deals: Array<{
      id: string;
      dealCode: string;
      title: string;
      expectedRevenue: number;
      currency: string;
      probability: number;
      status: string;
      closingDate?: string | null;
      stage: { name: string; color: string };
    }>;
    invoices: Array<{
      id: string;
      invoiceNumber: string;
      currency: string;
      invoiceDate: string;
      dueDate: string;
      totalAmount: number;
      paidAmount: number;
      balanceDue: number;
      paymentStatus: string;
    }>;
    tasks: Array<{
      id: string;
      title: string;
      priority: string;
      status: string;
      dueDate: string;
      assignedEmployee?: { fullName: string } | null;
    }>;
  };
  activities: Array<{
    id: string;
    action: string;
    details?: string | null;
    createdAt: string;
    actor?: { fullName: string } | null;
  }>;
  attachments: Array<{
    id: string;
    fileName: string;
    fileSize: number;
    storagePath: string;
    createdAt: string;
  }>;
}

export default function CustomerProfilePage() {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  const [data, setData] = React.useState<CustomerProfilePayload | null>(null);
  const [employees, setEmployees] = React.useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<'notes' | 'deals' | 'invoices' | 'tasks' | 'files' | 'activity'>('notes');

  const [noteContent, setNoteContent] = React.useState('');
  const [noteAuthorId, setNoteAuthorId] = React.useState('');
  const [addingNote, setAddingNote] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  const loadProfile = React.useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/customers/${params.id}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Customer record not found.');
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  React.useEffect(() => {
    void loadProfile();
    fetch('/api/employees?status=ACTIVE', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setEmployees(d.employees ?? []))
      .catch(() => undefined);
  }, [loadProfile]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim() || !params?.id) return;
    setAddingNote(true);
    try {
      const res = await fetch(`/api/customers/${params.id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: noteContent.trim(),
          authorEmployeeId: noteAuthorId || null,
        }),
      });
      if (res.ok) {
        setNoteContent('');
        toast({ title: 'Note added', type: 'success' });
        await loadProfile();
      }
    } finally {
      setAddingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    await fetch(`/api/customers/${params.id}/notes?noteId=${noteId}`, { method: 'DELETE' });
    toast({ title: 'Note removed', type: 'info' });
    await loadProfile();
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || !params?.id) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('entityType', 'CUSTOMER');
      fd.append('entityId', params.id);
      const res = await fetch('/api/uploads', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Upload failed', description: json.error, type: 'error' });
        return;
      }
      toast({ title: 'Attachment uploaded', description: file.name, type: 'success' });
      await loadProfile();
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <TableSkeleton rows={6} />
      </Card>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link href="/customers" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
        </Link>
        <ErrorBanner message={error || 'Customer not found'} onRetry={loadProfile} />
      </div>
    );
  }

  const { customer, activities, attachments } = data;
  const totalDealsValue = customer.deals.reduce((s, d) => s + d.expectedRevenue, 0);
  const totalInvoiced = customer.invoices.reduce((s, i) => s + i.totalAmount, 0);
  const outstandingBalance = customer.invoices.reduce((s, i) => s + i.balanceDue, 0);

  return (
    <div className="space-y-6">
      <Link
        href="/customers"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-brand"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers Directory
      </Link>

      <PageHeader
        title={customer.fullName}
        description={`${customer.companyName || customer.category} • Customer since ${formatDate(customer.createdAt)}`}
        badge={
          <div className="flex items-center gap-1.5">
            <Badge tone="blue" className="font-mono">
              {customer.customerCode}
            </Badge>
            <StatusBadge status={customer.status} />
          </div>
        }
        actions={
          <>
            <Link
              href={`/invoices?new=1&customerId=${customer.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> New Invoice
            </Link>
            <Link
              href={`/pipeline?new=1`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-3.5 w-3.5" /> New Deal
            </Link>
          </>
        }
      />

      {/* Profile KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Total Deals Value</div>
            <div className="mt-1 font-mono text-xl font-bold text-ink tabular-nums">
              {formatCurrency(totalDealsValue)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">{customer.deals.length} opportunities</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Total Invoiced</div>
            <div className="mt-1 font-mono text-xl font-bold text-ink tabular-nums">
              {formatCurrency(totalInvoiced)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">{customer.invoices.length} invoices</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Outstanding Balance</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
              {formatCurrency(outstandingBalance)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Open receivables</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-ink-secondary">Related Tasks</div>
            <div className="mt-1 font-mono text-xl font-bold text-brand tabular-nums">
              {customer.tasks.length}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">
              {customer.tasks.filter((t) => t.status !== 'COMPLETED').length} open follow-ups
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Customer-Specific Glassy AI Account Conclusion */}
      <AiSummaryPanel scope="customer" customerId={customer.id} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Details Card */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Account Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5 text-xs">
            <div className="flex items-start gap-2.5">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="text-ink-secondary">Company &amp; Category</div>
                <div className="font-semibold text-ink">
                  {customer.companyName || '—'} ({customer.category})
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="text-ink-secondary">Email</div>
                <div className="font-medium text-ink">{customer.email || '—'}</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="text-ink-secondary">Phone</div>
                <div className="font-medium text-ink">
                  {customer.phone || '—'}
                  {customer.altPhone ? ` / ${customer.altPhone}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="text-ink-secondary">Location</div>
                <div className="font-medium text-ink">
                  {[customer.address, customer.city, customer.country].filter(Boolean).join(', ') || '—'}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="text-ink-secondary">Account Owner &amp; Source</div>
                <div className="font-medium text-ink">
                  {customer.assignedEmployee?.fullName || 'Unassigned'} • {customer.source}
                </div>
              </div>
            </div>
            {customer.notes && (
              <div className="rounded-lg border border-line bg-canvas p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Summary Notes
                </div>
                <p className="mt-1 leading-relaxed text-ink">{customer.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Tabs Panel */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-line bg-surface p-1.5 shadow-card">
            {[
              { id: 'notes' as const, label: `Notes (${customer.customerNotes.length})` },
              { id: 'deals' as const, label: `Deals (${customer.deals.length})` },
              { id: 'invoices' as const, label: `Invoices (${customer.invoices.length})` },
              { id: 'tasks' as const, label: `Tasks (${customer.tasks.length})` },
              { id: 'files' as const, label: `Files (${attachments.length})` },
              { id: 'activity' as const, label: `Activity (${activities.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? 'bg-navy text-white'
                    : 'text-ink-secondary hover:bg-slate-100 hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'notes' && (
            <Card>
              <CardHeader>
                <CardTitle>Internal Notes &amp; Interaction Log</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleAddNote} className="space-y-3 rounded-xl border border-line bg-canvas p-4">
                  <Textarea
                    required
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Record call summary, meeting outcome, or internal account note..."
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Select
                      className="w-56"
                      value={noteAuthorId}
                      onChange={(e) => setNoteAuthorId(e.target.value)}
                    >
                      <option value="">Author: CRM Workspace</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          Author: {emp.fullName}
                        </option>
                      ))}
                    </Select>
                    <Button type="submit" size="sm" loading={addingNote}>
                      Add Note
                    </Button>
                  </div>
                </form>

                {customer.customerNotes.length === 0 ? (
                  <p className="py-4 text-center text-xs text-ink-secondary">
                    No internal notes logged yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {customer.customerNotes.map((n) => (
                      <div key={n.id} className="rounded-xl border border-line p-4">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink">
                            {n.authorEmployee?.fullName || 'CRM Workspace'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-ink-secondary">
                              {formatDateTime(n.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteNote(n.id)}
                              className="text-slate-400 hover:text-red-600"
                              aria-label="Delete note"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink">
                          {n.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'deals' && (
            <Card>
              <CardHeader>
                <CardTitle>Related Sales Deals</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {customer.deals.length === 0 ? (
                  <p className="p-6 text-center text-xs text-ink-secondary">No linked deals yet.</p>
                ) : (
                  <div className="divide-y divide-line">
                    {customer.deals.map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                        <div>
                          <div className="text-xs font-bold text-ink">
                            <span className="font-mono text-brand">{d.dealCode}</span> — {d.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-ink-secondary">
                            Stage: {d.stage.name} ({d.probability}%) • Close: {formatDate(d.closingDate)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-bold text-ink tabular-nums">
                            {formatCurrency(d.expectedRevenue, d.currency)}
                          </div>
                          <StatusBadge status={d.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'invoices' && (
            <Card>
              <CardHeader>
                <CardTitle>Customer Invoices</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {customer.invoices.length === 0 ? (
                  <p className="p-6 text-center text-xs text-ink-secondary">No invoices issued yet.</p>
                ) : (
                  <div className="divide-y divide-line">
                    {customer.invoices.map((inv) => (
                      <Link
                        key={inv.id}
                        href={`/invoices/${inv.id}`}
                        className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                      >
                        <div>
                          <div className="font-mono text-xs font-bold text-brand">
                            {inv.invoiceNumber}
                          </div>
                          <div className="mt-0.5 text-[11px] text-ink-secondary">
                            Issued {formatDate(inv.invoiceDate)} • Due {formatDate(inv.dueDate)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-bold text-ink tabular-nums">
                            {formatCurrency(inv.totalAmount, inv.currency)}
                          </div>
                          <StatusBadge status={inv.paymentStatus} />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'tasks' && (
            <Card>
              <CardHeader>
                <CardTitle>Assigned Tasks &amp; Follow-ups</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {customer.tasks.length === 0 ? (
                  <p className="p-6 text-center text-xs text-ink-secondary">No tasks linked.</p>
                ) : (
                  <div className="divide-y divide-line">
                    {customer.tasks.map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                        <div>
                          <div className="text-xs font-semibold text-ink">{t.title}</div>
                          <div className="mt-0.5 text-[11px] text-ink-secondary">
                            Owner: {t.assignedEmployee?.fullName || 'Unassigned'} • Due {formatDate(t.dueDate)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={t.priority} />
                          <StatusBadge status={t.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'files' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Documents &amp; Attachments</CardTitle>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                  />
                </label>
              </CardHeader>
              <CardContent className="p-0">
                {attachments.length === 0 ? (
                  <p className="p-6 text-center text-xs text-ink-secondary">
                    No files uploaded yet (PDF, CSV, DOCX, XLSX, PNG/JPG up to 5MB).
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {attachments.map((f) => (
                      <a
                        key={f.id}
                        href={f.storagePath}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between px-5 py-3 text-xs hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2 font-medium text-ink">
                          <Paperclip className="h-3.5 w-3.5 text-brand" />
                          {f.fileName}
                        </span>
                        <span className="font-mono text-[11px] text-ink-secondary">
                          {Math.max(1, Math.round(f.fileSize / 1024))} KB • {formatDate(f.createdAt)}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'activity' && (
            <Card>
              <CardHeader>
                <CardTitle>Customer Activity History</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {activities.length === 0 ? (
                  <p className="p-6 text-center text-xs text-ink-secondary">No activity logged yet.</p>
                ) : (
                  <div className="divide-y divide-line">
                    {activities.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                        <div>
                          <div className="font-semibold text-ink">{a.action.replace(/_/g, ' ')}</div>
                          {a.details && <div className="mt-0.5 text-ink-secondary">{a.details}</div>}
                        </div>
                        <div className="shrink-0 text-right font-mono text-[11px] text-ink-secondary">
                          <div>{a.actor?.fullName || 'Workspace'}</div>
                          <div>{formatDateTime(a.createdAt)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
