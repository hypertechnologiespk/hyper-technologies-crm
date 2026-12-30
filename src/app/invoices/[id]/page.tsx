'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  Banknote,
  Download,
  Printer,
  Receipt,
} from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { CRM_BRAND, PAYMENT_METHODS } from '@/config/navigation';
import { formatCurrency, formatDate, toInputDate } from '@/lib/format';
import { downloadInvoicePdf } from '@/lib/pdf';

interface InvoiceDetail {
  id: string;
  invoiceNumber: string;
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
    product?: { id: string; sku: string; name: string } | null;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    paymentDate: string;
    method: string;
    reference: string | null;
    notes: string | null;
    recordedBy?: { id: string; fullName: string } | null;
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
}

export default function InvoiceDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');
  const { toast } = useToast();

  const [invoice, setInvoice] = React.useState<InvoiceDetail | null>(null);
  const [company, setCompany] = React.useState<CompanyInfo>({ name: CRM_BRAND.companyName });
  const [employees, setEmployees] = React.useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Payment modal
  const [payOpen, setPayOpen] = React.useState(false);
  const [payAmount, setPayAmount] = React.useState('');
  const [payDate, setPayDate] = React.useState(() => toInputDate(new Date()));
  const [payMethod, setPayMethod] = React.useState('BANK_TRANSFER');
  const [payRef, setPayRef] = React.useState('');
  const [payRecorder, setPayRecorder] = React.useState('');
  const [payNotes, setPayNotes] = React.useState('');
  const [savingPay, setSavingPay] = React.useState(false);
  const [payError, setPayError] = React.useState<string | null>(null);

  // Cancel confirmation
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);

  const fetchInvoice = React.useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/invoices/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load invoice');
      setInvoice(data.invoice);
      if (data.company) setCompany(data.company);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoice');
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    fetchInvoice();
    fetch('/api/employees')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.employees) setEmployees(d.employees);
      })
      .catch(() => {});
  }, [fetchInvoice]);

  const openPayModal = () => {
    if (!invoice) return;
    setPayAmount(String(invoice.balanceDue));
    setPayDate(toInputDate(new Date()));
    setPayMethod('BANK_TRANSFER');
    setPayRef('');
    setPayRecorder('');
    setPayNotes('');
    setPayError(null);
    setPayOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;
    setSavingPay(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(payAmount),
          paymentDate: new Date(`${payDate}T12:00:00`).toISOString(),
          method: payMethod,
          reference: payRef.trim() || null,
          recordedById: payRecorder || null,
          notes: payNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not record payment');
      toast({
        title: 'Payment recorded',
        description: `Balance updated for ${invoice.invoiceNumber}.`,
        type: 'success',
      });
      setPayOpen(false);
      fetchInvoice();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSavingPay(false);
    }
  };

  const handleCancelInvoice = async () => {
    if (!invoice) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus: 'CANCELLED' }),
      });
      if (!res.ok) throw new Error('Failed to cancel invoice');
      toast({
        title: 'Invoice cancelled',
        description: `${invoice.invoiceNumber} has been marked as cancelled.`,
        type: 'info',
      });
      setCancelOpen(false);
      fetchInvoice();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to cancel invoice',
        type: 'error',
      });
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[520px] w-full" />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="space-y-4">
        <Link href="/invoices">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Back to Invoices
          </Button>
        </Link>
        <ErrorBanner message={error || 'Invoice not found'} onRetry={fetchInvoice} />
      </div>
    );
  }

  const canPay = invoice.balanceDue > 0.01 && invoice.paymentStatus !== 'CANCELLED';
  const canCancel = invoice.paymentStatus !== 'CANCELLED' && invoice.paymentStatus !== 'PAID';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Top Toolbar (Hidden on Print) */}
      <div className="no-print flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Link href="/invoices">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All Invoices
            </Button>
          </Link>
          <StatusBadge status={invoice.paymentStatus} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPay && (
            <Button variant="primary" size="sm" onClick={openPayModal}>
              <Banknote className="h-4 w-4" aria-hidden="true" />
              Record Payment
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await downloadInvoicePdf({ ...invoice, company });
              toast({
                title: 'PDF ready',
                description: `${invoice.invoiceNumber}.pdf downloaded.`,
                type: 'success',
              });
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </Button>
          {canCancel && (
            <Button variant="ghost" size="sm" onClick={() => setCancelOpen(true)}>
              <Ban className="h-4 w-4 text-red-600" aria-hidden="true" />
              Cancel
            </Button>
          )}
        </div>
      </div>

      {/* Printable Invoice Document */}
      <Card className="overflow-hidden border-line print:border-0 print:shadow-none">
        {/* Deep Navy Banner */}
        <div className="flex flex-col justify-between gap-4 bg-navy px-6 py-7 text-white sm:flex-row sm:items-center sm:px-8">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{company.name}</h1>
            <p className="mt-1 text-xs text-slate-300">
              {[company.address, company.city, company.country].filter(Boolean).join(', ')}
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              {[company.phone, company.email, company.website].filter(Boolean).join(' • ')}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-2xl font-bold tracking-wider">INVOICE</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-blue-300">
              {invoice.invoiceNumber}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-slate-300">
              Status: {invoice.paymentStatus.replace(/_/g, ' ')}
            </p>
          </div>
        </div>

        <CardContent className="space-y-6 p-6 sm:p-8">
          {/* Bill To + Invoice Metadata */}
          <div className="grid grid-cols-1 gap-6 border-b border-line pb-6 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                Bill To
              </p>
              <Link
                href={`/customers/${invoice.customer.id}`}
                className="mt-1.5 block text-base font-bold text-ink hover:text-brand"
              >
                {invoice.customer.companyName || invoice.customer.fullName}
              </Link>
              {invoice.customer.companyName && (
                <p className="text-sm text-ink-secondary">Attn: {invoice.customer.fullName}</p>
              )}
              {invoice.customer.address && (
                <p className="mt-1 text-xs text-ink-secondary">{invoice.customer.address}</p>
              )}
              <p className="text-xs text-ink-secondary">
                {[invoice.customer.city, invoice.customer.country].filter(Boolean).join(', ')}
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                {[invoice.customer.email, invoice.customer.phone].filter(Boolean).join(' • ')}
              </p>
            </div>

            <div className="space-y-2 sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                Invoice Summary
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-xs sm:ml-auto sm:max-w-[260px]">
                <span className="text-ink-secondary sm:text-left">Invoice Date:</span>
                <span className="font-semibold tabular-nums text-ink">
                  {formatDate(invoice.invoiceDate)}
                </span>
                <span className="text-ink-secondary sm:text-left">Due Date:</span>
                <span className="font-semibold tabular-nums text-ink">
                  {formatDate(invoice.dueDate)}
                </span>
                <span className="text-ink-secondary sm:text-left">Currency:</span>
                <span className="font-semibold text-ink">{invoice.currency}</span>
                {invoice.deal && (
                  <>
                    <span className="text-ink-secondary sm:text-left">Linked Deal:</span>
                    <span className="font-semibold text-ink">{invoice.deal.dealCode}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-slate-50 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Tax %</th>
                  <th className="px-4 py-3 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{item.description}</p>
                      {item.product && (
                        <p className="font-mono text-[11px] text-ink-secondary">
                          SKU: {item.product.sku}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">{item.quantity}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {formatCurrency(item.unitPrice, invoice.currency)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-secondary">
                      {item.taxPercent}%
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {formatCurrency(item.lineTotal, invoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Notes & Totals */}
          <div className="grid grid-cols-1 gap-6 border-t border-line pt-6 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                Notes & Terms
              </p>
              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
                {invoice.notes || 'Thank you for doing business with Hyper Technologies PK.'}
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-slate-50/80 p-4 text-xs sm:col-span-5">
              <div className="flex justify-between text-ink-secondary">
                <span>Subtotal</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatCurrency(invoice.subtotal, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>Discount</span>
                <span className="font-medium tabular-nums text-ink">
                  - {formatCurrency(invoice.discountAmount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>Tax</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatCurrency(invoice.taxAmount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-sm font-bold text-ink">
                <span>Total Amount</span>
                <span className="tabular-nums">
                  {formatCurrency(invoice.totalAmount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Amount Paid</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrency(invoice.paidAmount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-sm font-bold text-brand">
                <span>Balance Due</span>
                <span className="tabular-nums">
                  {formatCurrency(invoice.balanceDue, invoice.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Attribution */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[11px] text-ink-secondary">
            <span>
              {company.name} CRM • <strong>{CRM_BRAND.credit}</strong>
            </span>
            <span>Invoice {invoice.invoiceNumber}</span>
          </div>
        </CardContent>
      </Card>

      {/* Payment History Card */}
      <Card className="no-print">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-brand" aria-hidden="true" />
            <CardTitle>Payment History ({invoice.payments.length})</CardTitle>
          </div>
          {canPay && (
            <Button size="sm" variant="outline" onClick={openPayModal}>
              Record Payment
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {invoice.payments.length === 0 ? (
            <p className="text-xs text-ink-secondary">
              No payments have been recorded for this invoice yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-ink-secondary">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">Reference</th>
                    <th className="py-2 pr-4">Recorded By</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {invoice.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 tabular-nums text-ink">
                        {formatDate(p.paymentDate)}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-ink">
                        {p.method.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-ink-secondary">
                        {p.reference || '—'}
                      </td>
                      <td className="py-2.5 pr-4 text-ink-secondary">
                        {p.recordedBy?.fullName || 'Operations Team'}
                      </td>
                      <td className="py-2.5 text-right font-bold tabular-nums text-emerald-700">
                        {formatCurrency(p.amount, p.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Record Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Record Payment — ${invoice.invoiceNumber}`}
        description={`Remaining balance: ${formatCurrency(invoice.balanceDue, invoice.currency)}`}
        size="md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {payError && <ErrorBanner message={payError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={`Amount (${invoice.currency})`} required>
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
            <Field label="Reference #">
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Transaction ID / Cheque #"
              />
            </Field>
          </div>
          <Field label="Recorded By">
            <Select value={payRecorder} onChange={(e) => setPayRecorder(e.target.value)}>
              <option value="">Operations Team</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Notes">
            <Textarea
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              rows={2}
              placeholder="Optional payment notes..."
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingPay}>
              Save Payment
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancelInvoice}
        loading={cancelling}
        title="Cancel Invoice"
        description={`Mark ${invoice.invoiceNumber} as CANCELLED? Outstanding balance will be zeroed out.`}
        confirmLabel="Cancel Invoice"
      />
    </div>
  );
}
