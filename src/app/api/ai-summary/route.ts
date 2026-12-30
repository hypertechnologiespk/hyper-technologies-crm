import { NextRequest, NextResponse } from 'next/server';
import {
  prisma,
  ensureCompanySettings,
  syncOverdueRecordsIfNeeded,
} from '@/lib/prisma';
import {
  calculateConversionRate,
  deriveEffectiveTaskStatus,
  resolveDateRange,
  roundMoney,
} from '@/lib/calculations';
import {
  synthesizeCustomerConclusion,
  synthesizeWorkspaceConclusion,
  type AiFocusMode,
} from '@/lib/ai-summary';

export const dynamic = 'force-dynamic';

const RANGE_LABELS: Record<string, string> = {
  all: 'All Time',
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  last30: 'Last 30 Days',
  year: 'This Year',
  custom: 'Custom Date Range',
};

function parseFocus(val: string | null | undefined): AiFocusMode {
  if (val === 'revenue' || val === 'pipeline' || val === 'actions') return val;
  return 'executive';
}

async function buildAiSummaryResponse(params: {
  scope: 'dashboard' | 'reports' | 'customer';
  focus: AiFocusMode;
  range?: string | null;
  from?: string | null;
  to?: string | null;
  customerId?: string | null;
  question?: string | null;
}) {
  const now = new Date();
  const [company] = await Promise.all([
    ensureCompanySettings(),
    syncOverdueRecordsIfNeeded(now),
  ]);
  const currency = company.currency || 'PKR';

  // Customer-specific AI Conclusion
  if (params.scope === 'customer' && params.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: params.customerId, deletedAt: null },
      include: {
        assignedEmployee: { select: { fullName: true } },
        deals: {
          where: { deletedAt: null },
          include: { stage: { select: { name: true } } },
          orderBy: { expectedRevenue: 'desc' },
        },
        invoices: {
          where: { deletedAt: null, paymentStatus: { not: 'CANCELLED' } },
          orderBy: { dueDate: 'asc' },
        },
        tasks: { orderBy: { dueDate: 'asc' } },
        _count: { select: { customerNotes: true } },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    const report = synthesizeCustomerConclusion({
      currency,
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        companyName: customer.companyName,
        status: customer.status,
        category: customer.category,
        assignedEmployeeName: customer.assignedEmployee?.fullName ?? null,
      },
      deals: customer.deals.map((d) => ({
        title: d.title,
        status: d.status,
        expectedRevenue: d.expectedRevenue,
        probability: d.probability,
        stageName: d.stage.name,
      })),
      invoices: customer.invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        balanceDue: inv.balanceDue,
        paymentStatus: inv.paymentStatus,
        currency: inv.currency,
      })),
      tasks: customer.tasks.map((t) => ({
        title: t.title,
        effectiveStatus: deriveEffectiveTaskStatus(t.status, t.dueDate, now),
        priority: t.priority,
      })),
      notesCount: customer._count.customerNotes,
    });

    return NextResponse.json({ report });
  }

  // Workspace Dashboard / Reports AI Conclusion
  const { from, to, preset } = resolveDateRange(params.range || 'all', params.from, params.to, now);
  const dateFilter = from ? { gte: from, lte: to } : { lte: to };
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

  const [
    totalCustomers,
    newCustomersThisMonth,
    leads,
    deals,
    invoices,
    payments,
    tasks,
    employees,
  ] = await Promise.all([
    prisma.customer.count({
      where: { deletedAt: null, ...(from ? { createdAt: dateFilter } : {}) },
    }),
    prisma.customer.count({
      where: { deletedAt: null, createdAt: { gte: startOfMonth } },
    }),
    prisma.lead.findMany({
      where: { deletedAt: null, ...(from ? { createdAt: dateFilter } : {}) },
      select: { id: true, status: true, source: true, nextFollowUpDate: true },
    }),
    prisma.deal.findMany({
      where: { deletedAt: null },
      include: { stage: { select: { name: true } } },
    }),
    prisma.invoice.findMany({
      where: { deletedAt: null, paymentStatus: { not: 'CANCELLED' } },
      include: {
        customer: { select: { fullName: true, companyName: true } },
      },
    }),
    prisma.payment.findMany({
      where: from ? { paymentDate: dateFilter } : {},
      select: { amount: true },
    }),
    prisma.task.findMany({
      select: { status: true, dueDate: true },
    }),
    prisma.employee.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      select: {
        fullName: true,
        assignedDeals: {
          where: { deletedAt: null },
          select: { expectedRevenue: true, status: true },
        },
      },
    }),
  ]);

  const convertedLeads = leads.filter((l) => l.status === 'CONVERTED').length;
  const overdueFollowUpsCount = leads.filter(
    (l) =>
      l.status !== 'CONVERTED' &&
      l.status !== 'LOST' &&
      l.nextFollowUpDate &&
      l.nextFollowUpDate.getTime() < now.getTime()
  ).length;

  const openDeals = deals.filter((d) => d.status === 'OPEN');
  const wonDeals = deals.filter((d) => d.status === 'WON');
  const lostDeals = deals.filter((d) => d.status === 'LOST');

  const openPipelineValue = roundMoney(openDeals.reduce((s, d) => s + d.expectedRevenue, 0));
  const weightedPipelineValue = roundMoney(
    openDeals.reduce((s, d) => s + d.expectedRevenue * (d.probability / 100), 0)
  );
  const wonDealsValue = roundMoney(wonDeals.reduce((s, d) => s + d.expectedRevenue, 0));

  const largestOpenDealRow = [...openDeals].sort((a, b) => b.expectedRevenue - a.expectedRevenue)[0];

  const invoicesInRange = from
    ? invoices.filter((inv) => inv.invoiceDate >= from && inv.invoiceDate <= to)
    : invoices;

  const totalInvoiced = roundMoney(invoicesInRange.reduce((s, i) => s + i.totalAmount, 0));
  const totalCollected = roundMoney(payments.reduce((s, p) => s + p.amount, 0));
  const totalOutstanding = roundMoney(invoicesInRange.reduce((s, i) => s + i.balanceDue, 0));

  const overdueInvoices = invoices
    .filter((i) => i.paymentStatus === 'OVERDUE' && i.balanceDue > 0.01)
    .sort((a, b) => b.balanceDue - a.balanceDue)
    .map((i) => ({
      id: i.id,
      invoiceNumber: i.invoiceNumber,
      customerName: i.customer.companyName || i.customer.fullName,
      balanceDue: i.balanceDue,
      currency: i.currency,
    }));

  let overdueTasksCount = 0;
  let pendingTasksCount = 0;
  for (const t of tasks) {
    const eff = deriveEffectiveTaskStatus(t.status, t.dueDate, now);
    if (eff === 'OVERDUE') overdueTasksCount += 1;
    else if (eff !== 'COMPLETED') pendingTasksCount += 1;
  }

  // Top Rep
  const rankedReps = employees
    .map((emp) => {
      const won = emp.assignedDeals.filter((d) => d.status === 'WON');
      const open = emp.assignedDeals.filter((d) => d.status === 'OPEN');
      return {
        fullName: emp.fullName,
        wonDeals: won.length,
        openDeals: open.length,
        wonRevenue: roundMoney(won.reduce((s, d) => s + d.expectedRevenue, 0)),
      };
    })
    .sort((a, b) => b.wonRevenue - a.wonRevenue || b.openDeals - a.openDeals);

  // Top Lead Source
  const sourceAgg = new Map<string, { total: number; converted: number }>();
  for (const l of leads) {
    const cur = sourceAgg.get(l.source) || { total: 0, converted: 0 };
    cur.total += 1;
    if (l.status === 'CONVERTED') cur.converted += 1;
    sourceAgg.set(l.source, cur);
  }
  const rankedSources = Array.from(sourceAgg.entries())
    .map(([source, val]) => ({
      source,
      total: val.total,
      converted: val.converted,
      conversionRate: calculateConversionRate(val.converted, val.total),
    }))
    .sort((a, b) => b.converted - a.converted || b.total - a.total);

  const report = synthesizeWorkspaceConclusion({
    scope: params.scope === 'reports' ? 'reports' : 'dashboard',
    focus: params.focus,
    rangeLabel: RANGE_LABELS[preset] || 'All Time',
    currency,
    totalCustomers,
    newCustomersThisMonth,
    totalLeads: leads.length,
    convertedLeads,
    openDealsCount: openDeals.length,
    openPipelineValue,
    weightedPipelineValue,
    wonDealsCount: wonDeals.length,
    wonDealsValue,
    lostDealsCount: lostDeals.length,
    totalInvoiced,
    totalCollected,
    totalOutstanding,
    overdueInvoices,
    overdueTasksCount,
    pendingTasksCount,
    overdueFollowUpsCount,
    topRep: rankedReps[0] ?? null,
    topLeadSource: rankedSources[0] ?? null,
    largestOpenDeal: largestOpenDealRow
      ? {
          title: largestOpenDealRow.title,
          expectedRevenue: largestOpenDealRow.expectedRevenue,
          stageName: largestOpenDealRow.stage.name,
          probability: largestOpenDealRow.probability,
        }
      : null,
    question: params.question ?? null,
  });

  return NextResponse.json({ report });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get('scope');
    const scope =
      scopeParam === 'reports' || scopeParam === 'customer' ? scopeParam : 'dashboard';

    return await buildAiSummaryResponse({
      scope,
      focus: parseFocus(searchParams.get('focus')),
      range: searchParams.get('range'),
      from: searchParams.get('from'),
      to: searchParams.get('to'),
      customerId: searchParams.get('customerId'),
      question: searchParams.get('question'),
    });
  } catch (err) {
    console.error('GET /api/ai-summary error:', err);
    return NextResponse.json({ error: 'Failed to generate AI summary' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const scope =
      body.scope === 'reports' || body.scope === 'customer' ? body.scope : 'dashboard';

    return await buildAiSummaryResponse({
      scope,
      focus: parseFocus(body.focus),
      range: body.range,
      from: body.from,
      to: body.to,
      customerId: body.customerId,
      question: typeof body.question === 'string' ? body.question : null,
    });
  } catch (err) {
    console.error('POST /api/ai-summary error:', err);
    return NextResponse.json({ error: 'Failed to answer CRM AI query' }, { status: 500 });
  }
}
