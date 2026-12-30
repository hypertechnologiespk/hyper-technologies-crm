import { NextRequest, NextResponse } from 'next/server';
import { prisma, ensureCompanySettings, ensurePipelineStages } from '@/lib/prisma';
import {
  calculateConversionRate,
  resolveDateRange,
  roundMoney,
} from '@/lib/calculations';
import { LEAD_STATUSES } from '@/config/navigation';

export const dynamic = 'force-dynamic';

function buildMonths(count: number, endDate: Date) {
  const result: Array<{ key: string; label: string }> = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(endDate.getFullYear(), endDate.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(d);
    result.push({ key, label });
  }
  return result;
}

function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rangeParam = searchParams.get('range') || 'all';
    const customFrom = searchParams.get('from');
    const customTo = searchParams.get('to');

    const now = new Date();
    const { from, to, preset } = resolveDateRange(rangeParam, customFrom, customTo, now);
    const company = await ensureCompanySettings();
    const stages = await ensurePipelineStages();

    const [customers, leads, deals, invoices, payments, employees] = await Promise.all([
      prisma.customer.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          category: true,
          status: true,
          createdAt: true,
          assignedEmployeeId: true,
        },
      }),
      prisma.lead.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          source: true,
          status: true,
          estimatedBudget: true,
          ownerId: true,
          createdAt: true,
        },
      }),
      prisma.deal.findMany({
        where: { deletedAt: null },
        include: { stage: true },
      }),
      prisma.invoice.findMany({
        where: { deletedAt: null, paymentStatus: { not: 'CANCELLED' } },
        include: {
          customer: { select: { id: true, fullName: true, companyName: true } },
        },
      }),
      prisma.payment.findMany({
        select: {
          id: true,
          amount: true,
          method: true,
          paymentDate: true,
        },
      }),
      prisma.employee.findMany({
        where: { deletedAt: null },
        include: {
          assignedCustomers: { where: { deletedAt: null }, select: { id: true } },
          ownedLeads: { where: { deletedAt: null }, select: { status: true } },
          assignedDeals: {
            where: { deletedAt: null },
            select: { expectedRevenue: true, status: true },
          },
          assignedTasks: { select: { status: true } },
        },
      }),
    ]);

    const inRange = (d: Date) => (!from || d >= from) && d <= to;

    const filteredCustomers = customers.filter((c) => inRange(c.createdAt));
    const filteredLeads = leads.filter((l) => inRange(l.createdAt));
    const filteredDeals = deals.filter((d) => inRange(d.createdAt));
    const filteredInvoices = invoices.filter((inv) => inRange(inv.invoiceDate));
    const filteredPayments = payments.filter((p) => inRange(p.paymentDate));

    // 1. Total Sales Summary
    const wonDeals = filteredDeals.filter((d) => d.status === 'WON');
    const lostDeals = filteredDeals.filter((d) => d.status === 'LOST');
    const openDeals = filteredDeals.filter((d) => d.status === 'OPEN');
    const wonSalesValue = roundMoney(wonDeals.reduce((sum, d) => sum + d.expectedRevenue, 0));
    const totalInvoiced = roundMoney(filteredInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0));
    const totalCollected = roundMoney(filteredPayments.reduce((sum, p) => sum + p.amount, 0));
    const totalOutstanding = roundMoney(
      filteredInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0)
    );
    const closedCount = wonDeals.length + lostDeals.length;
    const winRate = calculateConversionRate(wonDeals.length, closedCount);
    const avgDealSize = wonDeals.length > 0 ? roundMoney(wonSalesValue / wonDeals.length) : 0;

    // 2. Revenue by Month (6 months)
    const months = buildMonths(6, now);
    const revByMonthMap = new Map(
      months.map((m) => [
        m.key,
        { month: m.label, invoiced: 0, collected: 0, wonDeals: 0, newCustomers: 0 },
      ])
    );
    for (const inv of invoices) {
      const b = revByMonthMap.get(toMonthKey(inv.invoiceDate));
      if (b) b.invoiced = roundMoney(b.invoiced + inv.totalAmount);
    }
    for (const p of payments) {
      const b = revByMonthMap.get(toMonthKey(p.paymentDate));
      if (b) b.collected = roundMoney(b.collected + p.amount);
    }
    for (const d of deals) {
      if (d.status !== 'WON') continue;
      const b = revByMonthMap.get(toMonthKey(d.createdAt));
      if (b) b.wonDeals = roundMoney(b.wonDeals + d.expectedRevenue);
    }
    for (const c of customers) {
      const b = revByMonthMap.get(toMonthKey(c.createdAt));
      if (b) b.newCustomers += 1;
    }

    const revenueByMonth = months.map((m) => revByMonthMap.get(m.key)!);

    // 3. Customer Growth (cumulative + by category)
    let runningCustomers = customers.filter(
      (c) => toMonthKey(c.createdAt) < months[0].key
    ).length;
    const customerGrowth = revenueByMonth.map((row) => {
      runningCustomers += row.newCustomers;
      return {
        month: row.month,
        newCustomers: row.newCustomers,
        totalCustomers: runningCustomers,
      };
    });

    const categoryMap = new Map<string, number>();
    for (const c of filteredCustomers) {
      categoryMap.set(c.category, (categoryMap.get(c.category) || 0) + 1);
    }
    const customersByCategory = Array.from(categoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    // 4. Lead Conversion
    const convertedLeads = filteredLeads.filter((l) => l.status === 'CONVERTED').length;
    const leadConversionRate = calculateConversionRate(convertedLeads, filteredLeads.length);
    const leadConversionByStatus = LEAD_STATUSES.map((st) => {
      const subset = filteredLeads.filter((l) => l.status === st.value);
      return {
        status: st.value,
        label: st.label,
        count: subset.length,
        estimatedBudget: roundMoney(subset.reduce((sum, l) => sum + l.estimatedBudget, 0)),
      };
    });

    // 5. Deal Performance
    const dealPerformance = {
      openCount: openDeals.length,
      openValue: roundMoney(openDeals.reduce((sum, d) => sum + d.expectedRevenue, 0)),
      wonCount: wonDeals.length,
      wonValue: wonSalesValue,
      lostCount: lostDeals.length,
      lostValue: roundMoney(lostDeals.reduce((sum, d) => sum + d.expectedRevenue, 0)),
      winRate,
      avgDealSize,
    };

    // 6. Employee Performance
    const employeePerformance = employees
      .map((emp) => {
        const empWon = emp.assignedDeals.filter((d) => d.status === 'WON');
        const empOpen = emp.assignedDeals.filter((d) => d.status === 'OPEN');
        const empConverted = emp.ownedLeads.filter((l) => l.status === 'CONVERTED').length;
        const empCompletedTasks = emp.assignedTasks.filter((t) => t.status === 'COMPLETED').length;
        return {
          id: emp.id,
          fullName: emp.fullName,
          department: emp.department,
          roleLabel: emp.roleLabel,
          customersManaged: emp.assignedCustomers.length,
          leadsOwned: emp.ownedLeads.length,
          leadsConverted: empConverted,
          leadConversionRate: calculateConversionRate(empConverted, emp.ownedLeads.length),
          openDeals: empOpen.length,
          wonDeals: empWon.length,
          wonRevenue: roundMoney(empWon.reduce((sum, d) => sum + d.expectedRevenue, 0)),
          tasksCompleted: empCompletedTasks,
        };
      })
      .sort((a, b) => b.wonRevenue - a.wonRevenue || b.leadsConverted - a.leadsConverted);

    // 7. Outstanding Invoices
    const outstandingInvoices = invoices
      .filter((inv) => inv.balanceDue > 0.01)
      .map((inv) => {
        const daysOverdue = Math.max(
          0,
          Math.floor((now.getTime() - inv.dueDate.getTime()) / (1000 * 60 * 60 * 24))
        );
        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customer.companyName || inv.customer.fullName,
          currency: inv.currency,
          dueDate: inv.dueDate.toISOString(),
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          balanceDue: inv.balanceDue,
          paymentStatus: inv.paymentStatus,
          daysOverdue,
        };
      })
      .sort((a, b) => b.daysOverdue - a.daysOverdue || b.balanceDue - a.balanceDue);

    // 8. Payment Collection by Method
    const methodMap = new Map<string, { method: string; count: number; amount: number }>();
    for (const p of filteredPayments) {
      const cur = methodMap.get(p.method) || { method: p.method, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount = roundMoney(cur.amount + p.amount);
      methodMap.set(p.method, cur);
    }
    const paymentCollection = {
      collectionRate:
        totalInvoiced > 0 ? Math.min(100, Math.round((totalCollected / totalInvoiced) * 1000) / 10) : 0,
      totalInvoiced,
      totalCollected,
      totalOutstanding,
      byMethod: Array.from(methodMap.values()).sort((a, b) => b.amount - a.amount),
    };

    // 9. Lead Sources
    const sourceMap = new Map<
      string,
      { source: string; total: number; converted: number; budget: number }
    >();
    for (const l of filteredLeads) {
      const cur = sourceMap.get(l.source) || {
        source: l.source,
        total: 0,
        converted: 0,
        budget: 0,
      };
      cur.total += 1;
      if (l.status === 'CONVERTED') cur.converted += 1;
      cur.budget = roundMoney(cur.budget + l.estimatedBudget);
      sourceMap.set(l.source, cur);
    }
    const leadSources = Array.from(sourceMap.values())
      .map((s) => ({
        ...s,
        conversionRate: calculateConversionRate(s.converted, s.total),
      }))
      .sort((a, b) => b.total - a.total);

    // 10. Sales Pipeline Value
    const pipelineValue = stages.map((stage) => {
      const stageDeals = deals.filter((d) => d.stageId === stage.id);
      const rawValue = roundMoney(stageDeals.reduce((sum, d) => sum + d.expectedRevenue, 0));
      const weightedValue = roundMoney(
        stageDeals.reduce((sum, d) => sum + d.expectedRevenue * (d.probability / 100), 0)
      );
      return {
        stageId: stage.id,
        stageName: stage.name,
        color: stage.color,
        dealCount: stageDeals.length,
        rawValue,
        weightedValue,
      };
    });

    const totalOpenPipelineValue = roundMoney(
      deals.filter((d) => d.status === 'OPEN').reduce((sum, d) => sum + d.expectedRevenue, 0)
    );
    const totalWeightedPipelineValue = roundMoney(
      deals
        .filter((d) => d.status === 'OPEN')
        .reduce((sum, d) => sum + d.expectedRevenue * (d.probability / 100), 0)
    );

    return NextResponse.json({
      range: preset,
      currency: company.currency || 'PKR',
      totalSales: {
        wonSalesValue,
        totalInvoiced,
        totalCollected,
        totalOutstanding,
        winRate,
        avgDealSize,
        totalCustomers: filteredCustomers.length,
        totalLeads: filteredLeads.length,
        leadConversionRate,
        totalOpenPipelineValue,
        totalWeightedPipelineValue,
      },
      revenueByMonth,
      customerGrowth,
      customersByCategory,
      leadConversionByStatus,
      dealPerformance,
      employeePerformance,
      outstandingInvoices,
      paymentCollection,
      leadSources,
      pipelineValue,
    });
  } catch (err) {
    console.error('GET /api/reports error:', err);
    return NextResponse.json({ error: 'Failed to generate analytics report' }, { status: 500 });
  }
}
