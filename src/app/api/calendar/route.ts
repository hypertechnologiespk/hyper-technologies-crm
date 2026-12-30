import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { deriveEffectiveTaskStatus, deriveInvoicePaymentStatus } from '@/lib/calculations';

export const dynamic = 'force-dynamic';

export interface CalendarEventItem {
  id: string;
  recordId: string;
  kind: 'TASK' | 'FOLLOW_UP' | 'DEAL_CLOSING' | 'INVOICE_DUE';
  date: string;
  dateKey: string;
  title: string;
  subtitle: string;
  status: string;
  priority?: string;
  assignee?: string | null;
  amount?: number;
  currency?: string;
  href: string;
}

function toDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const year = Number(searchParams.get('year')) || now.getFullYear();
    const month = Number(searchParams.get('month')) || now.getMonth() + 1; // 1-12

    // Query padded window (7 days before month start to 7 days after month end)
    const rangeStart = new Date(year, month - 1, 1);
    rangeStart.setDate(rangeStart.getDate() - 7);
    rangeStart.setHours(0, 0, 0, 0);

    const rangeEnd = new Date(year, month, 0);
    rangeEnd.setDate(rangeEnd.getDate() + 7);
    rangeEnd.setHours(23, 59, 59, 999);

    const [tasks, leads, deals, invoices] = await Promise.all([
      prisma.task.findMany({
        where: { dueDate: { gte: rangeStart, lte: rangeEnd } },
        include: {
          assignedEmployee: { select: { fullName: true } },
          customer: { select: { fullName: true, companyName: true } },
          lead: { select: { fullName: true, company: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.lead.findMany({
        where: {
          deletedAt: null,
          nextFollowUpDate: { gte: rangeStart, lte: rangeEnd },
        },
        include: {
          owner: { select: { fullName: true } },
        },
        orderBy: { nextFollowUpDate: 'asc' },
      }),
      prisma.deal.findMany({
        where: {
          deletedAt: null,
          closingDate: { gte: rangeStart, lte: rangeEnd },
        },
        include: {
          customer: { select: { fullName: true, companyName: true } },
          stage: { select: { name: true } },
          assignedEmployee: { select: { fullName: true } },
        },
        orderBy: { closingDate: 'asc' },
      }),
      prisma.invoice.findMany({
        where: {
          deletedAt: null,
          paymentStatus: { not: 'CANCELLED' },
          dueDate: { gte: rangeStart, lte: rangeEnd },
        },
        include: {
          customer: { select: { fullName: true, companyName: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
    ]);

    const events: CalendarEventItem[] = [];

    for (const task of tasks) {
      const effectiveStatus = deriveEffectiveTaskStatus(task.status, task.dueDate, now);
      const related =
        task.customer?.companyName ||
        task.customer?.fullName ||
        task.lead?.company ||
        task.lead?.fullName ||
        'Internal CRM Task';
      events.push({
        id: `task-${task.id}`,
        recordId: task.id,
        kind: 'TASK',
        date: task.dueDate.toISOString(),
        dateKey: toDateKey(task.dueDate),
        title: task.title,
        subtitle: related,
        status: effectiveStatus,
        priority: task.priority,
        assignee: task.assignedEmployee?.fullName ?? null,
        href: '/tasks',
      });
    }

    for (const lead of leads) {
      if (!lead.nextFollowUpDate) continue;
      events.push({
        id: `lead-${lead.id}`,
        recordId: lead.id,
        kind: 'FOLLOW_UP',
        date: lead.nextFollowUpDate.toISOString(),
        dateKey: toDateKey(lead.nextFollowUpDate),
        title: `Follow-up: ${lead.fullName}`,
        subtitle: lead.company || lead.interestedService || lead.source,
        status: lead.status,
        priority: lead.priority,
        assignee: lead.owner?.fullName ?? null,
        href: '/leads',
      });
    }

    for (const deal of deals) {
      if (!deal.closingDate) continue;
      events.push({
        id: `deal-${deal.id}`,
        recordId: deal.id,
        kind: 'DEAL_CLOSING',
        date: deal.closingDate.toISOString(),
        dateKey: toDateKey(deal.closingDate),
        title: deal.title,
        subtitle: `${deal.customer?.companyName || deal.customer?.fullName || 'Unassigned'} • ${deal.stage.name}`,
        status: deal.status,
        assignee: deal.assignedEmployee?.fullName ?? null,
        amount: deal.expectedRevenue,
        currency: deal.currency,
        href: '/deals',
      });
    }

    for (const inv of invoices) {
      const status = deriveInvoicePaymentStatus({
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        dueDate: inv.dueDate,
        currentStatus: inv.paymentStatus,
        now,
      });
      events.push({
        id: `inv-${inv.id}`,
        recordId: inv.id,
        kind: 'INVOICE_DUE',
        date: inv.dueDate.toISOString(),
        dateKey: toDateKey(inv.dueDate),
        title: `Invoice ${inv.invoiceNumber}`,
        subtitle: inv.customer.companyName || inv.customer.fullName,
        status,
        amount: inv.balanceDue > 0 ? inv.balanceDue : inv.totalAmount,
        currency: inv.currency,
        href: `/invoices/${inv.id}`,
      });
    }

    events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const counts = {
      total: events.length,
      tasks: events.filter((e) => e.kind === 'TASK').length,
      followUps: events.filter((e) => e.kind === 'FOLLOW_UP').length,
      dealClosings: events.filter((e) => e.kind === 'DEAL_CLOSING').length,
      invoiceDue: events.filter((e) => e.kind === 'INVOICE_DUE').length,
    };

    return NextResponse.json({ year, month, events, counts });
  } catch (err) {
    console.error('GET /api/calendar error:', err);
    return NextResponse.json({ error: 'Failed to load calendar events' }, { status: 500 });
  }
}
