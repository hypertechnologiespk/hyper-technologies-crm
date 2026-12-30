'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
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
import { CRM_BRAND, INVOICE_STATUSES, PAYMENT_METHODS } from '@/config/navigation';
import { calculateInvoiceTotals } from '@/lib/calculations';
import { formatCurrency, formatDate, toInputDate } from '@/lib/format';
import { downloadInvoicePdf } from '@/lib/pdf';

interface InvoiceItemRow {
  id?: string;
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxPercent: number;
  lineTotal?: number;
}

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  customerId: string;
  dealId: string | null;
  currency: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: string;
  notes: string | null;
  customer: {
    id: string;
    customerCode: string;
    fullName: string;
    companyName: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    country: string | null;
  };
  deal: { id: string; dealCode: string; title: string } | null;
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    taxPercent: number;
    lineTotal: number;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    paymentDate: string;
    method: string;
    reference: string | null;
  }>;
}

interface CompanyInfo {
  name: string;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  currency?: string;
}

interface ProductOption {
  id: string;
  sku: string;
  name: string;
  price: number;
  taxPercent: number;
  status: string;
}

interface CustomerOption {
  id: string;
  fullName: string;
  companyName: string | null;
}

interface DealOption {
  id: string;
  dealCode: string;
  title: string;
  customerId: string | null;
}

interface EmployeeOption {
  id: string;
  fullName: string;
}

function defaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return toInputDate(d);
}

function InvoicesPageInner() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [invoices, setInvoices] = React.useState<InvoiceRecord[]>([]);
  const [company, setCompany] = React.useState<CompanyInfo>({ name: CRM_BRAND.companyName });
  const [summary, setSummary] = React.useState({
    count: 0,
    totalInvoiced: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    overdueCount: 0,
    paidCount: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Lookups
  const [customers, setCustomers] = React.useState<CustomerOption[]>([]);
  const [products, setProducts] = React.useState<ProductOption[]>([]);
  const [deals, setDeals] = React.useState<DealOption[]>([]);
  const [employees, setEmployees] = React.useState<EmployeeOption[]>([]);

  // Filters
  const [q, setQ] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [currencyFilter, setCurrencyFilter] = React.useState('');

  // Create Invoice Modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [customerId, setCustomerId] = React.useState('');
  const [dealId, setDealId] = React.useState('');
  const [currency, setCurrency] = React.useState('PKR');
  const [invoiceDate, setInvoiceDate] = React.useState(() => toInputDate(new Date()));
  const [dueDate, setDueDate] = React.useState(defaultDueDate);
  const [discountAmount, setDiscountAmount] = React.useState('0');
  const [notes, setNotes] = React.useState('Payment due within 14 days via IBFT / Bank Transfer.');
  const [items, setItems] = React.useState<InvoiceItemRow[]>([
    { productId: '', description: '', quantity: 1, unitPrice: 0, taxPercent: 0 },
  ]);
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Record Payment Modal
  const [paymentTarget, setPaymentTarget] = React.useState<InvoiceRecord | null>(null);
  const [payAmount, setPayAmount] = React.useState('');
  const [payDate, setPayDate] = React.useState(() => toInputDate(new Date()));
  const [payMethod, setPayMethod] = React.useState('BANK_TRANSFER');
  const [payRef, setPayRef] = React.useState('');
  const [payRecorder, setPayRecorder] = React.useState('');
  const [payNotes, setPayNotes] = React.useState('');
  const [recordingPay, setRecordingPay] = React.useState(false);
  const [payError, setPayError] = React.useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = React.useState<InvoiceRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchLookups = React.useCallback(async () => {
    try {
      const [cRes, pRes, dRes, eRes] = await Promise.all([
        fetch('/api/customers'),
        fetch('/api/products'),
        fetch('/api/deals'),
        fetch('/api/employees'),
      ]);
      if (cRes.ok) {
        const d = await cRes.json();
        setCustomers(d.customers || []);
      }
      if (pRes.ok) {
        const d = await pRes.json();
        setProducts((d.products || []).filter((p: ProductOption) => p.status === 'ACTIVE'));
      }
      if (dRes.ok) {
        const d = await dRes.json();
        setDeals(d.deals || []);
      }
      if (eRes.ok) {
        const d = await eRes.json();
        setEmployees(d.employees || []);
      }
    } catch {
      // non-blocking
    }
  }, []);

  const fetchInvoices = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('paymentStatus', statusFilter);
      if (currencyFilter) params.set('currency', currencyFilter);

      const res = await fetch(`/api/invoices?${params.toString()}`);
      if (!res.ok) throw new Error('Could not load invoices');
      const data = await res.json();
      setInvoices(data.invoices || []);
      if (data.summary) setSummary(data.summary);
      if (data.company) setCompany(data.company);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, currencyFilter]);

  React.useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  React.useEffect(() => {
    const t = setTimeout(fetchInvoices, 180);
    return () => clearTimeout(t);
  }, [fetchInvoices]);

  const resetCreateForm = React.useCallback(() => {
    setCustomerId('');
    setDealId('');
    setCurrency(company.currency || 'PKR');
    setInvoiceDate(toInputDate(new Date()));
    setDueDate(defaultDueDate());
    setDiscountAmount('0');
    setNotes('Payment due within 14 days via IBFT / Bank Transfer.');
    setItems([{ productId: '', description: '', quantity: 1, unitPrice: 0, taxPercent: 0 }]);
    setCreateError(null);
  }, [company.currency]);

  React.useEffect(() => {
    if (searchParams.get('create') === '1' || searchParams.get('new') === '1') {
      resetCreateForm();
      setCreateOpen(true);
    }
  }, [searchParams, resetCreateForm]);

  const liveTotals = React.useMemo(
    () => calculateInvoiceTotals(items, Number(discountAmount) || 0),
    [items, discountAmount]
  );

  const handleProductSelect = (index: number, productId: string) => {
    const product = products.find((p) => p.id === productId);
    setItems((prev) =>
      prev.map((row, idx) =>
        idx !== index
          ? row
          : product
            ? {
                ...row,
                productId: product.id,
                description: product.name,
                unitPrice: product.price,
                taxPercent: product.taxPercent,
              }
            : { ...row, productId: '' }
      )
    );
  };

  const updateItem = (index: number, patch: Partial<InvoiceItemRow>) => {
    setItems((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const addLineItem = () => {
    setItems((prev) => [
      ...prev,
      { productId: '', description: '', quantity: 1, unitPrice: 0, taxPercent: 0 },
    ]);
  };

  const removeLineItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      setCreateError('Please select a customer');
      return;
    }
    const validItems = items.filter((item) => item.description.trim().length > 0);
    if (validItems.length === 0) {
      setCreateError('Add at least one line item with a description');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          dealId: dealId || null,
          currency,
          invoiceDate: new Date(`${invoiceDate}T09:00:00`).toISOString(),
          dueDate: new Date(`${dueDate}T17:00:00`).toISOString(),
          discountAmount: Number(discountAmount) || 0,
          notes: notes.trim() || null,
          items: validItems.map((it) => ({
            productId: it.productId || null,
            description: it.description.trim(),
            quantity: Number(it.quantity) || 1,
            unitPrice: Number(it.unitPrice) || 0,
            taxPercent: Number(it.taxPercent) || 0,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate invoice');

      toast({
        title: 'Invoice generated',
        description: `${data.invoice.invoiceNumber} created successfully.`,
        type: 'success',
      });
      setCreateOpen(false);
      fetchInvoices();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create invoice');
    } finally {
      setCreating(false);
    }
  };

  const openPaymentModal = (inv: InvoiceRecord) => {
    setPaymentTarget(inv);
    setPayAmount(String(inv.balanceDue > 0 ? inv.balanceDue : inv.totalAmount));
    setPayDate(toInputDate(new Date()));
    setPayMethod('BANK_TRANSFER');
    setPayRef('');
    setPayRecorder('');
    setPayNotes('');
    setPayError(null);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const numericAmount = Number(payAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPayError('Enter a valid payment amount greater than 0');
      return;
    }

    setRecordingPay(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/invoices/${paymentTarget.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: numericAmount,
          paymentDate: new Date(`${payDate}T12:00:00`).toISOString(),
          method: payMethod,
          reference: payRef.trim() || null,
          recordedById: payRecorder || null,
          notes: payNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record payment');

      toast({
        title: 'Payment recorded',
        description: `Recorded ${formatCurrency(numericAmount, paymentTarget.currency)} for ${paymentTarget.invoiceNumber}.`,
        type: 'success',
      });
      setPaymentTarget(null);
      fetchInvoices();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Could not record payment');
    } finally {
      setRecordingPay(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/invoices/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to archive invoice');
      toast({
        title: 'Invoice removed',
        description: `${deleteTarget.invoiceNumber} has been archived.`,
        type: 'info',
      });
      setDeleteTarget(null);
      fetchInvoices();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete invoice',
        type: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadPdf = async (inv: InvoiceRecord) => {
    try {
      await downloadInvoicePdf({
        ...inv,
        company,
      });
      toast({
        title: 'PDF downloaded',
        description: `${inv.invoiceNumber}.pdf generated.`,
        type: 'success',
      });
    } catch {
      toast({
        title: 'PDF generation failed',
        description: 'Could not download invoice PDF.',
        type: 'error',
      });
    }
  };

  const hasFilters = Boolean(q || statusFilter || currencyFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices & Payments"
        description="Generate itemized client invoices, track payments, monitor balances, and export branded PDFs."
        badge={<Badge tone="navy">Default: {company.currency || 'PKR'}</Badge>}
        actions={
          <Button
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Generate Invoice
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Total Invoiced</span>
            <FileText className="h-4 w-4 text-navy" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
            {formatCurrency(summary.totalInvoiced, 'PKR')}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">{summary.count} active invoices</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Total Collected</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {formatCurrency(summary.totalCollected, 'PKR')}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">{summary.paidCount} fully paid</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Outstanding Balance</span>
            <Receipt className="h-4 w-4 text-brand" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
            {formatCurrency(summary.totalOutstanding, 'PKR')}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">Awaiting client settlement</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Overdue Invoices</span>
            <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-red-600">
            {summary.overdueCount}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">Requires payment follow-up</p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search invoice #, customer, or company..."
              className="pl-9"
              aria-label="Search invoices"
            />
          </div>

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by payment status"
          >
            <option value="">All Payment Statuses</option>
            {INVOICE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>

          <Select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
            aria-label="Filter by currency"
          >
            <option value="">All Currencies</option>
            {CRM_BRAND.supportedCurrencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>

        {hasFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs">
            <span className="text-ink-secondary">
              Showing <strong className="text-ink">{invoices.length}</strong> invoice(s)
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQ('');
                setStatusFilter('');
                setCurrencyFilter('');
              }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchInvoices} />}

      {/* Invoices Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : invoices.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title={hasFilters ? 'No matching invoices' : 'No invoices created yet'}
              description={
                hasFilters
                  ? 'Try adjusting your search or status filter.'
                  : 'Create your first itemized invoice with automatic tax, discount, and PDF export.'
              }
              action={
                <Button
                  onClick={() => {
                    resetCreateForm();
                    setCreateOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Generate Invoice
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-line bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Issued / Due</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoices.map((inv) => {
                  const canPay = inv.balanceDue > 0.01 && inv.paymentStatus !== 'CANCELLED';
                  return (
                    <tr key={inv.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/invoices/${inv.id}`}
                          className="font-mono text-xs font-bold text-brand hover:underline"
                        >
                          {inv.invoiceNumber}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-ink-secondary">
                          {inv.items.length} line item(s) • {inv.currency}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/customers/${inv.customer.id}`}
                          className="font-semibold text-ink hover:text-brand"
                        >
                          {inv.customer.companyName || inv.customer.fullName}
                        </Link>
                        {inv.customer.companyName && (
                          <p className="text-xs text-ink-secondary">{inv.customer.fullName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums">
                        <div className="text-ink">{formatDate(inv.invoiceDate)}</div>
                        <div className="text-ink-secondary">Due: {formatDate(inv.dueDate)}</div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-ink">
                        {formatCurrency(inv.totalAmount, inv.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs font-medium tabular-nums text-emerald-700">
                        {formatCurrency(inv.paidAmount, inv.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums text-ink">
                        {formatCurrency(inv.balanceDue, inv.currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={inv.paymentStatus} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canPay && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openPaymentModal(inv)}
                            >
                              <Banknote className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Pay
                            </Button>
                          )}
                          <Link href={`/invoices/${inv.id}`}>
                            <Button size="icon" variant="ghost" aria-label="View and print invoice">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Download invoice PDF"
                            onClick={() => handleDownloadPdf(inv)}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Delete invoice"
                            onClick={() => setDeleteTarget(inv)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Generate Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate New Invoice"
        description="Build an itemized invoice with live tax, discount, and total calculations."
        size="xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-5">
          {createError && <ErrorBanner message={createError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Customer" required className="sm:col-span-2">
              <Select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName ? `${c.companyName} (${c.fullName})` : c.fullName}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Related Deal (Optional)">
              <Select value={dealId} onChange={(e) => setDealId(e.target.value)}>
                <option value="">None</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.dealCode} — {d.title}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Currency" required>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CRM_BRAND.supportedCurrencies.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Invoice Date" required>
              <Input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Due Date" required>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </Field>
            <Field label={`Discount (${currency})`}>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
              />
            </Field>
          </div>

          {/* Line Items Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
                Line Items (Products & Services)
              </h3>
              <Button type="button" size="sm" variant="outline" onClick={addLineItem}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Item Row
              </Button>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-canvas/60 p-3">
              {items.map((row, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-2.5 rounded-lg border border-line bg-surface p-3 lg:grid-cols-12 lg:items-end"
                >
                  <div className="lg:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                      Catalog Product
                    </label>
                    <Select
                      value={row.productId}
                      onChange={(e) => handleProductSelect(index, e.target.value)}
                    >
                      <option value="">Custom item...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatCurrency(p.price, currency)})
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                      Description *
                    </label>
                    <Input
                      value={row.description}
                      onChange={(e) => updateItem(index, { description: e.target.value })}
                      placeholder="Service or product description"
                      required
                    />
                  </div>

                  <div className="lg:col-span-1">
                    <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                      Qty
                    </label>
                    <Input
                      type="number"
                      min="0.01"
                      step="any"
                      value={row.quantity}
                      onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })}
                      required
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                      Unit Price
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.unitPrice}
                      onChange={(e) => updateItem(index, { unitPrice: Number(e.target.value) })}
                      required
                    />
                  </div>

                  <div className="lg:col-span-1">
                    <label className="mb-1 block text-[11px] font-semibold text-ink-secondary">
                      Tax %
                    </label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={row.taxPercent}
                      onChange={(e) => updateItem(index, { taxPercent: Number(e.target.value) })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 lg:col-span-2 lg:justify-end">
                    <div className="text-right">
                      <span className="block text-[10px] text-ink-secondary">Line Total</span>
                      <span className="text-xs font-bold tabular-nums text-ink">
                        {formatCurrency(liveTotals.lineTotals[index] ?? 0, currency)}
                      </span>
                    </div>
                    {items.length > 1 && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Remove line item"
                        onClick={() => removeLineItem(index)}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Notes + Live Totals */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Field label="Invoice Notes / Payment Instructions" className="lg:col-span-7">
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                placeholder="Bank transfer IBAN, payment terms, or remarks..."
              />
            </Field>

            <div className="space-y-2 rounded-xl border border-line bg-slate-50 p-4 text-sm lg:col-span-5">
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>Subtotal</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatCurrency(liveTotals.subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>Discount</span>
                <span className="font-medium tabular-nums text-ink">
                  - {formatCurrency(liveTotals.discountAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>Tax</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatCurrency(liveTotals.taxAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 text-base font-bold text-ink">
                <span>Total Amount</span>
                <span className="tabular-nums text-brand">
                  {formatCurrency(liveTotals.totalAmount, currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Generate Invoice
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title={`Record Payment — ${paymentTarget?.invoiceNumber || ''}`}
        description={
          paymentTarget
            ? `Outstanding balance: ${formatCurrency(paymentTarget.balanceDue, paymentTarget.currency)}`
            : undefined
        }
        size="md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {payError && <ErrorBanner message={payError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={`Amount (${paymentTarget?.currency || 'PKR'})`} required>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </Field>
            <Field label="Payment Date" required>
              <Input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Payment Method" required>
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reference / Receipt #">
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g., IBFT-884129"
              />
            </Field>
          </div>

          <Field label="Recorded By">
            <Select value={payRecorder} onChange={(e) => setPayRecorder(e.target.value)}>
              <option value="">Operations Team</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Notes">
            <Textarea
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              rows={2}
              placeholder="Optional settlement remarks..."
            />
          </Field>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setPaymentTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={recordingPay}>
              Confirm Payment
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Archive Invoice"
        description={`Archive invoice ${deleteTarget?.invoiceNumber} for ${deleteTarget?.customer.companyName || deleteTarget?.customer.fullName}?`}
        confirmLabel="Archive Invoice"
      />
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <React.Suspense fallback={<TableSkeleton rows={6} />}>
      <InvoicesPageInner />
    </React.Suspense>
  );
}
