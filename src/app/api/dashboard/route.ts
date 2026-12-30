import { NextRequest, NextResponse } from 'next/server';
import {
  prisma,
  ensurePipelineStages,
  ensureCompanySettings,
  syncOverdueRecordsIfNeeded,
} from '@/lib/prisma';
import {
  calculateConversionRate,
  deriveEffectiveTaskStatus,
  resolveDateRange,
  roundMoney,
} from '@/lib/calculations';
import { LEAD_STATUSES } from '@/config/navigation';

export const dynamic = 'force-dynamic';

function buildLastNMonths(n: number, endDate: Date) {
  const buckets: Array<{ key: string; label: string; year: number; month: number }> = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(endDate.getFullYear(), endDate.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(d);
    buckets.push({ key, label, year: d.getFullYear(), month: d.getMonth() });
  }
  return buckets;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rangeParam = searchParams.get('range') || 'all';
    const customFrom = searchParams.get('from');
    const customTo = searchParams.get('to');

    const now = new Date();
    const { from, to, preset } = resolveDateRange(rangeParam, customFrom, customTo, now);
    const [company, stages] = await Promise.all([
      ensureCompanySettings(),
      ensurePipelineStages(),
      syncOverdueRecordsIfNeeded(now),
    ]);

    const dateFilter = from ? { gte: from, lte: to } : { lte: to };
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const [
      customersInRange,
      newCustomersThisMonth,
      leadsInRange,
      allDeals,
      dealsInRange,
      invoicesAllActive,
      paymentsInRange,
      allPayments,
      allTasks,
      recentCustomers,
      recentActivities,
      pendingFollowUps,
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
        select: { id: true, status: true, estimatedBudget: true, source: true, ownerId: true },
      }),
      prisma.deal.findMany({
        where: { deletedAt: null },
        include: { stage: true },
      }),
      prisma.deal.findMany({
        where: { deletedAt: null, ...(from ? { createdAt: dateFilter } : {}) },
        include: { stage: true },
      }),
      prisma.invoice.findMany({
        where: { deletedAt: null, paymentStatus: { not: 'CANCELLED' } },
        select: {
          id: true,
          invoiceDate: true,
          totalAmount: true,
          paidAmount: true,
          balanceDue: true,
          paymentStatus: true,
        },
      }),
      prisma.payment.findMany({
        where: from ? { paymentDate: dateFilter } : {},
        select: { amount: true, paymentDate: true },
      }),
      prisma.payment.findMany({
        select: { amount: true, paymentDate: true },
      }),
      prisma.task.findMany({
        include: {
          assignedEmployee: { select: { id: true, fullName: true } },
          customer: { select: { id: true, fullName: true, companyName: true } },
          lead: { select: { id: true, fullName: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.customer.findMany({
        where: { deletedAt: null },
        include: {
          assignedEmployee: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.activity.findMany({
        include: {
          actor: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.lead.findMany({
        where: {
          deletedAt: null,
          status: { notIn: ['CONVERTED', 'LOST'] },
          nextFollowUpDate: { not: null },
        },
        include: {
          owner: { select: { id: true, fullName: true } },
        },
        orderBy: { nextFollowUpDate: 'asc' },
        take: 6,
      }),
      prisma.employee.findMany({
        where: { deletedAt: null, status: 'ACTIVE' },
        include: {
          assignedDeals: { where: { deletedAt: null }, select: { expectedRevenue: true, status: true } },
          ownedLeads: { where: { deletedAt: null }, select: { status: true } },
          assignedTasks: { select: { status: true } },
        },
      }),
    ]);

    // 8 Core KPIs
    const totalCustomers = customersInRange;
    const totalLeads = leadsInRange.length;
    const convertedLeads = leadsInRange.filter((l) => l.status === 'CONVERTED').length;
    const conversionRate = calculateConversionRate(convertedLeads, totalLeads);

    const openDeals = allDeals.filter((d) => d.status === 'OPEN');
    const activeDealsCount = openDeals.length;
    const activePipelineValue = roundMoney(
      openDeals.reduce((sum, d) => sum + d.expectedRevenue, 0)
    );

    const totalRevenue = roundMoney(paymentsInRange.reduce((sum, p) => sum + p.amount, 0));

    const invoicesInRange = from
      ? invoicesAllActive.filter((inv) => inv.invoiceDate >= from && inv.invoiceDate <= to)
      : invoicesAllActive;

    const pendingPayments = roundMoney(
      invoicesInRange.reduce((sum, inv) => sum + inv.balanceDue, 0)
    );
    const unpaidInvoiceCount = invoicesInRange.filter((inv) => inv.balanceDue > 0.01).length;

    const enrichedTasks = allTasks.map((t) => ({
      ...t,
      effectiveStatus: deriveEffectiveTaskStatus(t.status, t.dueDate, now),
    }));
    const overdueTasks = enrichedTasks.filter((t) => t.effectiveStatus === 'OVERDUE').length;
    const upcomingTasks = enrichedTasks
      .filter((t) => t.effectiveStatus !== 'COMPLETED')
      .slice(0, 6);

    // 1. Revenue Overview Chart (Last 6 months)
    const months = buildLastNMonths(6, now);
    const revenueMap = new Map(
      months.map((m) => [m.key, { month: m.label, collected: 0, invoiced: 0 }])
    );
    for (const p of allPayments) {
      const bucket = revenueMap.get(monthKey(p.paymentDate));
      if (bucket) bucket.collected = roundMoney(bucket.collected + p.amount);
    }
    for (const inv of invoicesAllActive) {
      const bucket = revenueMap.get(monthKey(inv.invoiceDate));
      if (bucket) bucket.invoiced = roundMoney(bucket.invoiced + inv.totalAmount);
    }
    const revenueOverview = months.map((m) => revenueMap.get(m.key)!);

    // 2. Monthly Sales Performance (Last 6 months)
    const salesMap = new Map(
      months.map((m) => [m.key, { month: m.label, wonValue: 0, pipelineValue: 0, dealsWon: 0 }])
    );
    for (const d of allDeals) {
      const bucket = salesMap.get(monthKey(d.createdAt));
      if (bucket) {
        if (d.status === 'WON') {
          bucket.wonValue = roundMoney(bucket.wonValue + d.expectedRevenue);
          bucket.dealsWon += 1;
        } else if (d.status === 'OPEN') {
          bucket.pipelineValue = roundMoney(bucket.pipelineValue + d.expectedRevenue);
        }
      }
    }
    const monthlySalesPerformance = months.map((m) => salesMap.get(m.key)!);

    // 3. Lead Conversion Chart
    const leadConversionChart = LEAD_STATUSES.map((st) => {
      const subset = leadsInRange.filter((l) => l.status === st.value);
      return {
        status: st.value,
        label: st.label,
        count: subset.length,
        budget: roundMoney(subset.reduce((sum, l) => sum + l.estimatedBudget, 0)),
      };
    });

    // 4. Sales Pipeline Overview
    const pipelineOverview = stages.map((stage) => {
      const stageDeals = allDeals.filter((d) => d.stageId === stage.id);
      const totalValue = roundMoney(stageDeals.reduce((sum, d) => sum + d.expectedRevenue, 0));
      const weightedValue = roundMoney(
        stageDeals.reduce((sum, d) => sum + d.expectedRevenue * (d.probability / 100), 0)
      );
      return {
        id: stage.id,
        key: stage.key,
        name: stage.name,
        color: stage.color,
        isWon: stage.isWon,
        isLost: stage.isLost,
        dealCount: stageDeals.length,
        totalValue,
        weightedValue,
      };
    });

    // 5. Top-Performing Sales Reps
    const topSalesReps = employees
      .map((emp) => {
        const wonDeals = emp.assignedDeals.filter((d) => d.status === 'WON');
        const openEmpDeals = emp.assignedDeals.filter((d) => d.status === 'OPEN');
        const wonRevenue = roundMoney(wonDeals.reduce((sum, d) => sum + d.expectedRevenue, 0));
        const openRevenue = roundMoney(
          openEmpDeals.reduce((sum, d) => sum + d.expectedRevenue, 0)
        );
        const converted = emp.ownedLeads.filter((l) => l.status === 'CONVERTED').length;
        const completedTasks = emp.assignedTasks.filter((t) => t.status === 'COMPLETED').length;
        return {
          id: emp.id,
          fullName: emp.fullName,
          roleLabel: emp.roleLabel,
          department: emp.department,
          wonDeals: wonDeals.length,
          openDeals: openEmpDeals.length,
          wonRevenue,
          openRevenue,
          convertedLeads: converted,
          completedTasks,
        };
      })
      .sort((a, b) => b.wonRevenue - a.wonRevenue || b.openRevenue - a.openRevenue)
      .slice(0, 5);

    const wonDealsInRange = dealsInRange.filter((d) => d.status === 'WON');
    const wonRevenueInRange = roundMoney(
      wonDealsInRange.reduce((sum, d) => sum + d.expectedRevenue, 0)
    );

    return NextResponse.json({
      range: preset,
      currency: company.currency || 'PKR',
      kpis: {
        totalCustomers,
        totalLeads,
        activeDeals: activeDealsCount,
        activePipelineValue,
        totalRevenue,
        wonRevenueInRange,
        pendingPayments,
        unpaidInvoiceCount,
        conversionRate,
        convertedLeads,
        newCustomersThisMonth,
        overdueTasks,
      },
      revenueOverview,
      monthlySalesPerformance,
      leadConversionChart,
      pipelineOverview,
      recentCustomers,
      recentActivities,
      upcomingTasks,
      pendingFollowUps,
      topSalesReps,
    });
  } catch (err) {
    console.error('GET /api/dashboard error:', err);
    return NextResponse.json({ error: 'Failed to load dashboard metrics' }, { status: 500 });
  }
}
