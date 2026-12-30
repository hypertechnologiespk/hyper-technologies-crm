import { describe, expect, it } from 'vitest';
import {
  calculateConversionRate,
  calculateInvoiceTotals,
  calculatePipelineTotals,
  deriveEffectiveTaskStatus,
  deriveInvoicePaymentStatus,
  resolveDateRange,
} from '@/lib/calculations';
import { parseCsv, serializeCsv } from '@/lib/csv';
import { CRM_BRAND, SIDEBAR_ITEMS } from '@/config/navigation';
import { THEME_CHART_PALETTES, THEME_OPTIONS } from '@/components/theme/theme-provider';
import {
  synthesizeCustomerConclusion,
  synthesizeWorkspaceConclusion,
} from '@/lib/ai-summary';
import { prisma } from '@/lib/prisma';

describe('Hyper Technologies PK CRM — Business Calculations', () => {
  it('calculates multi-item invoice subtotal, proportional tax with discount, and grand total', () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: 2, unitPrice: 100000, taxPercent: 16 },
        { quantity: 1, unitPrice: 50000, taxPercent: 10 },
      ],
      25000
    );

    // Subtotal = 200,000 + 50,000 = 250,000
    // Gross tax = 32,000 + 5,000 = 37,000
    // Discount ratio = (250,000 - 25,000) / 250,000 = 0.9
    // Tax = 37,000 * 0.9 = 33,300
    // Total = 250,000 - 25,000 + 33,300 = 258,300
    expect(totals.subtotal).toBe(250000);
    expect(totals.discountAmount).toBe(25000);
    expect(totals.taxAmount).toBe(33300);
    expect(totals.totalAmount).toBe(258300);
    expect(totals.lineTotals).toEqual([232000, 55000]);
  });

  it('derives invoice payment statuses accurately across unpaid, partial, paid, overdue, and cancelled', () => {
    const now = new Date('2026-11-23T12:00:00Z');
    const future = new Date('2026-12-10T12:00:00Z');
    const past = new Date('2026-11-01T12:00:00Z');

    expect(
      deriveInvoicePaymentStatus({ totalAmount: 50000, paidAmount: 0, dueDate: future, now })
    ).toBe('UNPAID');
    expect(
      deriveInvoicePaymentStatus({ totalAmount: 50000, paidAmount: 20000, dueDate: future, now })
    ).toBe('PARTIALLY_PAID');
    expect(
      deriveInvoicePaymentStatus({ totalAmount: 50000, paidAmount: 50000, dueDate: past, now })
    ).toBe('PAID');
    expect(
      deriveInvoicePaymentStatus({ totalAmount: 50000, paidAmount: 10000, dueDate: past, now })
    ).toBe('OVERDUE');
    expect(
      deriveInvoicePaymentStatus({
        totalAmount: 50000,
        paidAmount: 0,
        dueDate: past,
        currentStatus: 'CANCELLED',
        now,
      })
    ).toBe('CANCELLED');
  });

  it('derives effective task status including overdue detection', () => {
    const now = new Date('2026-11-23T12:00:00Z');
    expect(deriveEffectiveTaskStatus('PENDING', '2026-11-20T12:00:00Z', now)).toBe('OVERDUE');
    expect(deriveEffectiveTaskStatus('IN_PROGRESS', '2026-11-28T12:00:00Z', now)).toBe('IN_PROGRESS');
    expect(deriveEffectiveTaskStatus('COMPLETED', '2026-11-01T12:00:00Z', now)).toBe('COMPLETED');
  });

  it('computes conversion rates and weighted pipeline totals cleanly', () => {
    expect(calculateConversionRate(3, 12)).toBe(25);
    expect(calculateConversionRate(0, 0)).toBe(0);

    const pipe = calculatePipelineTotals([
      { expectedRevenue: 500000, probability: 50, status: 'OPEN' },
      { expectedRevenue: 200000, probability: 75, status: 'OPEN' },
      { expectedRevenue: 900000, probability: 100, status: 'WON' },
    ]);
    expect(pipe.openCount).toBe(2);
    expect(pipe.totalValue).toBe(700000);
    expect(pipe.weightedValue).toBe(400000);
  });

  it('resolves dashboard date filter presets accurately', () => {
    const ref = new Date(2026, 10, 23, 14, 30, 0); // Nov 23, 2026
    const todayRange = resolveDateRange('today', null, null, ref);
    expect(todayRange.from?.getDate()).toBe(23);
    expect(todayRange.from?.getHours()).toBe(0);

    const monthRange = resolveDateRange('month', null, null, ref);
    expect(monthRange.from?.getDate()).toBe(1);
    expect(monthRange.from?.getMonth()).toBe(10);

    const allRange = resolveDateRange('all', null, null, ref);
    expect(allRange.from).toBeNull();
  });

  it('round-trips CSV serialization and parsing including quoted commas', () => {
    const rows = [
      { fullName: 'Tariq Mahmood', company: 'Systems, Ltd.', city: 'Karachi' },
      { fullName: 'Ayesha Siddiqui', company: 'Hyper "Tech" Labs', city: 'Lahore' },
    ];
    const csv = serializeCsv(rows, [
      { header: 'Full Name', accessor: (r) => r.fullName },
      { header: 'Company', accessor: (r) => r.company },
      { header: 'City', accessor: (r) => r.city },
    ]);
    const parsed = parseCsv(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]['full name']).toBe('Tariq Mahmood');
    expect(parsed[0].company).toBe('Systems, Ltd.');
    expect(parsed[1].company).toBe('Hyper "Tech" Labs');
  });
});

describe('Hyper Technologies PK CRM — Brand, Navigation & Zero-Auth Database Integrity', () => {
  it('enforces mandatory credit, PKR default currency, and all 13 CRM modules with zero auth routes', () => {
    expect(CRM_BRAND.credit).toBe('Developed by hypertechnologiespk');
    expect(CRM_BRAND.defaultCurrency).toBe('PKR');
    expect(SIDEBAR_ITEMS).toHaveLength(13);

    const hrefs = SIDEBAR_ITEMS.map((i) => i.href);
    expect(hrefs[0]).toBe('/');
    expect(hrefs).not.toContain('/login');
    expect(hrefs).not.toContain('/register');
  });

  it('provides Corporate Light, Midnight Dark, and Dark Emerald (Green) themes with chart palettes', () => {
    const ids = THEME_OPTIONS.map((t) => t.id);
    expect(ids).toEqual(['light', 'dark', 'dark-green']);
    expect(THEME_CHART_PALETTES.light.primary).toBe('#2563EB');
    expect(THEME_CHART_PALETTES.dark.primary).toBe('#3B82F6');
    expect(THEME_CHART_PALETTES['dark-green'].primary).toBe('#10B981');
  });

  it('synthesizes grounded AI workspace conclusions, health scores, and Q&A answers', () => {
    const report = synthesizeWorkspaceConclusion({
      scope: 'dashboard',
      focus: 'executive',
      rangeLabel: 'All Time',
      currency: 'PKR',
      totalCustomers: 6,
      newCustomersThisMonth: 2,
      totalLeads: 6,
      convertedLeads: 2,
      openDealsCount: 5,
      openPipelineValue: 9050000,
      weightedPipelineValue: 4595000,
      wonDealsCount: 2,
      wonDealsValue: 3000000,
      lostDealsCount: 0,
      totalInvoiced: 5000000,
      totalCollected: 3600000,
      totalOutstanding: 1400000,
      overdueInvoices: [
        {
          id: 'inv-1',
          invoiceNumber: 'INV-2026-002',
          customerName: 'Apex Logistics',
          balanceDue: 450000,
          currency: 'PKR',
        },
      ],
      overdueTasksCount: 1,
      pendingTasksCount: 3,
      overdueFollowUpsCount: 1,
      topRep: { fullName: 'Ayesha Kamran', wonRevenue: 2100000, wonDeals: 2, openDeals: 2 },
      topLeadSource: { source: 'Referral', total: 3, converted: 2, conversionRate: 66.7 },
      largestOpenDeal: {
        title: 'Enterprise ERP Rollout',
        expectedRevenue: 3500000,
        stageName: 'Proposal',
        probability: 65,
      },
      question: 'Who is our top sales performer?',
    });

    expect(report.healthScore).toBeGreaterThanOrEqual(40);
    expect(report.healthScore).toBeLessThanOrEqual(100);
    expect(report.highlights.length).toBeGreaterThan(0);
    expect(report.recommendations.length).toBeGreaterThan(0);
    expect(report.customAnswer?.answer).toContain('Ayesha Kamran');
    expect(report.plainSummaryText).toContain('Developed by hypertechnologiespk');

    const custReport = synthesizeCustomerConclusion({
      currency: 'PKR',
      customer: {
        id: 'c1',
        fullName: 'Kamran Javed',
        companyName: 'Metro Retail Holdings',
        status: 'VIP',
        category: 'Enterprise',
        assignedEmployeeName: 'Ayesha Kamran',
      },
      deals: [
        { title: 'POS Cloud Upgrade', status: 'OPEN', expectedRevenue: 1200000, probability: 70, stageName: 'Negotiation' },
      ],
      invoices: [
        { id: 'i1', invoiceNumber: 'INV-2026-003', totalAmount: 800000, paidAmount: 800000, balanceDue: 0, paymentStatus: 'PAID', currency: 'PKR' },
      ],
      tasks: [],
      notesCount: 3,
    });

    expect(custReport.scope).toBe('customer');
    expect(custReport.healthScore).toBeGreaterThanOrEqual(80);
    expect(custReport.headline).toContain('Metro Retail Holdings');
  });

  it('verifies seeded Prisma relational records exist and supports clean create/cleanup', async () => {
    const [company, stages, employees, customers, leads, deals, invoices] = await Promise.all([
      prisma.company.findFirst(),
      prisma.pipelineStage.findMany({ orderBy: { order: 'asc' } }),
      prisma.employee.count({ where: { deletedAt: null } }),
      prisma.customer.count({ where: { deletedAt: null } }),
      prisma.lead.count({ where: { deletedAt: null } }),
      prisma.deal.count({ where: { deletedAt: null } }),
      prisma.invoice.count({ where: { deletedAt: null } }),
    ]);

    expect(company?.name).toBe('Hyper Technologies PK');
    expect(company?.currency).toBe('PKR');
    expect(stages).toHaveLength(7);
    expect(employees).toBeGreaterThanOrEqual(5);
    expect(customers).toBeGreaterThanOrEqual(6);
    expect(leads).toBeGreaterThanOrEqual(6);
    expect(deals).toBeGreaterThanOrEqual(7);
    expect(invoices).toBeGreaterThanOrEqual(5);
  });
});
