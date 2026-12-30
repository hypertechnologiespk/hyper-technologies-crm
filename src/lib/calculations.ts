export interface LineItemInput {
  quantity: number;
  unitPrice: number;
  taxPercent: number;
}

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  lineTotals: number[];
}

export function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function calculateInvoiceTotals(
  items: LineItemInput[],
  discountAmount = 0
): InvoiceTotals {
  let subtotal = 0;
  let grossTax = 0;
  const lineTotals: number[] = [];

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const taxPct = Math.max(0, Math.min(100, Number(item.taxPercent) || 0));
    const lineBase = roundMoney(qty * price);
    const lineTax = roundMoney(lineBase * (taxPct / 100));
    subtotal = roundMoney(subtotal + lineBase);
    grossTax = roundMoney(grossTax + lineTax);
    lineTotals.push(roundMoney(lineBase + lineTax));
  }

  const safeDiscount = Math.max(0, Math.min(subtotal, roundMoney(discountAmount)));
  // Apply discount proportionally to taxable base when discount is present
  const discountRatio = subtotal > 0 ? (subtotal - safeDiscount) / subtotal : 1;
  const taxAmount = roundMoney(grossTax * discountRatio);
  const totalAmount = roundMoney(Math.max(0, subtotal - safeDiscount + taxAmount));

  return {
    subtotal,
    discountAmount: safeDiscount,
    taxAmount,
    totalAmount,
    lineTotals,
  };
}

export function deriveInvoicePaymentStatus(params: {
  totalAmount: number;
  paidAmount: number;
  dueDate: Date | string;
  currentStatus?: string;
  now?: Date;
}): 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED' {
  if (params.currentStatus === 'CANCELLED') return 'CANCELLED';

  const total = roundMoney(params.totalAmount);
  const paid = roundMoney(params.paidAmount);
  const balance = roundMoney(Math.max(0, total - paid));

  if (total > 0 && balance <= 0.01) return 'PAID';
  if (paid > 0 && balance > 0.01) {
    const due = typeof params.dueDate === 'string' ? new Date(params.dueDate) : params.dueDate;
    const now = params.now ?? new Date();
    return due.getTime() < now.getTime() ? 'OVERDUE' : 'PARTIALLY_PAID';
  }

  const due = typeof params.dueDate === 'string' ? new Date(params.dueDate) : params.dueDate;
  const now = params.now ?? new Date();
  if (due.getTime() < now.getTime()) return 'OVERDUE';
  return 'UNPAID';
}

export function deriveEffectiveTaskStatus(
  status: string,
  dueDate: Date | string,
  now: Date = new Date()
): 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' {
  if (status === 'COMPLETED') return 'COMPLETED';
  const due = typeof dueDate === 'string' ? new Date(dueDate) : dueDate;
  if (!Number.isNaN(due.getTime()) && due.getTime() < now.getTime()) {
    return 'OVERDUE';
  }
  if (status === 'IN_PROGRESS') return 'IN_PROGRESS';
  return 'PENDING';
}

export type DateRangePreset =
  | 'today'
  | 'week'
  | 'month'
  | 'last30'
  | 'year'
  | 'all'
  | 'custom';

export function resolveDateRange(
  preset: string | null | undefined,
  customFrom?: string | null,
  customTo?: string | null,
  nowInput: Date = new Date()
): { from: Date | null; to: Date; preset: DateRangePreset } {
  const now = new Date(nowInput);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const normalized = (preset || 'all') as DateRangePreset;

  if (normalized === 'custom') {
    const from = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
    const to = customTo ? new Date(`${customTo}T23:59:59.999`) : endOfToday;
    return {
      from: from && !Number.isNaN(from.getTime()) ? from : null,
      to: !Number.isNaN(to.getTime()) ? to : endOfToday,
      preset: 'custom',
    };
  }

  if (normalized === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { from: start, to: endOfToday, preset: 'today' };
  }

  if (normalized === 'week') {
    const start = new Date(now);
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1; // Monday start
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    return { from: start, to: endOfToday, preset: 'week' };
  }

  if (normalized === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { from: start, to: endOfToday, preset: 'month' };
  }

  if (normalized === 'last30') {
    const start = new Date(now);
    start.setDate(start.getDate() - 30);
    start.setHours(0, 0, 0, 0);
    return { from: start, to: endOfToday, preset: 'last30' };
  }

  if (normalized === 'year') {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    return { from: start, to: endOfToday, preset: 'year' };
  }

  return { from: null, to: endOfToday, preset: 'all' };
}

export function calculateConversionRate(converted: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((converted / total) * 1000) / 10;
}

export function calculatePipelineTotals(
  deals: Array<{ expectedRevenue: number; probability: number; status: string }>
): { totalValue: number; weightedValue: number; openCount: number } {
  let totalValue = 0;
  let weightedValue = 0;
  let openCount = 0;

  for (const deal of deals) {
    if (deal.status === 'OPEN') {
      openCount += 1;
      totalValue += deal.expectedRevenue;
      weightedValue += deal.expectedRevenue * (Math.max(0, Math.min(100, deal.probability)) / 100);
    }
  }

  return {
    totalValue: roundMoney(totalValue),
    weightedValue: roundMoney(weightedValue),
    openCount,
  };
}
