import { NextRequest, NextResponse } from 'next/server';
import { prisma, ensureCompanySettings, syncOverdueRecordsIfNeeded } from '@/lib/prisma';
import { invoiceSchema } from '@/lib/validations';
import {
  calculateInvoiceTotals,
  deriveInvoicePaymentStatus,
  roundMoney,
} from '@/lib/calculations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

async function generateInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const existing = await prisma.invoice.findMany({
    where: { invoiceNumber: { startsWith: prefix } },
    select: { invoiceNumber: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.invoiceNumber.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() || '';
    const paymentStatus = searchParams.get('paymentStatus') || '';
    const customerId = searchParams.get('customerId') || '';
    const currency = searchParams.get('currency') || '';

    const now = new Date();
    const [company] = await Promise.all([
      ensureCompanySettings(),
      syncOverdueRecordsIfNeeded(now),
    ]);

    const allActive = await prisma.invoice.findMany({
      where: { deletedAt: null },
      select: {
        totalAmount: true,
        paidAmount: true,
        balanceDue: true,
        paymentStatus: true,
      },
    });

    const summary = {
      count: allActive.length,
      totalInvoiced: 0,
      totalCollected: 0,
      totalOutstanding: 0,
      overdueCount: 0,
      paidCount: 0,
    };

    for (const inv of allActive) {
      if (inv.paymentStatus !== 'CANCELLED') {
        summary.totalInvoiced = roundMoney(summary.totalInvoiced + inv.totalAmount);
        summary.totalCollected = roundMoney(summary.totalCollected + inv.paidAmount);
        summary.totalOutstanding = roundMoney(summary.totalOutstanding + inv.balanceDue);
      }
      if (inv.paymentStatus === 'OVERDUE') summary.overdueCount += 1;
      if (inv.paymentStatus === 'PAID') summary.paidCount += 1;
    }

    const where: Record<string, unknown> = { deletedAt: null };
    if (q) {
      where.OR = [
        { invoiceNumber: { contains: q } },
        { notes: { contains: q } },
        { customer: { fullName: { contains: q } } },
        { customer: { companyName: { contains: q } } },
      ];
    }
    if (paymentStatus) where.paymentStatus = paymentStatus;
    if (customerId) where.customerId = customerId;
    if (currency) where.currency = currency;

    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            companyName: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            country: true,
          },
        },
        deal: { select: { id: true, dealCode: true, title: true } },
        items: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
          include: {
            recordedBy: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ invoices, summary, company });
  } catch (err) {
    console.error('GET /api/invoices error:', err);
    return NextResponse.json({ error: 'Failed to load invoices' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = invoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid invoice payload', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, deletedAt: null },
    });
    if (!customer) {
      return NextResponse.json({ error: 'Selected customer does not exist' }, { status: 404 });
    }

    const invoiceDate = new Date(data.invoiceDate);
    const dueDate = new Date(data.dueDate);
    if (Number.isNaN(invoiceDate.getTime()) || Number.isNaN(dueDate.getTime())) {
      return NextResponse.json({ error: 'Invalid invoice or due date' }, { status: 400 });
    }

    const totals = calculateInvoiceTotals(data.items, data.discountAmount);
    const paymentStatus = deriveInvoicePaymentStatus({
      totalAmount: totals.totalAmount,
      paidAmount: 0,
      dueDate,
    });
    const invoiceNumber = await generateInvoiceNumber();

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        customerId: data.customerId,
        dealId: data.dealId || null,
        currency: data.currency || 'PKR',
        invoiceDate,
        dueDate,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        paidAmount: 0,
        balanceDue: totals.totalAmount,
        paymentStatus,
        notes: data.notes || null,
        items: {
          create: data.items.map((item, idx) => ({
            productId: item.productId || null,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            taxPercent: item.taxPercent,
            lineTotal: totals.lineTotals[idx] ?? 0,
          })),
        },
      },
      include: {
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            companyName: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            country: true,
          },
        },
        deal: { select: { id: true, dealCode: true, title: true } },
        items: true,
        payments: true,
      },
    });

    await logActivity({
      action: 'INVOICE_GENERATED',
      entityType: 'INVOICE',
      entityId: invoice.id,
      entityLabel: invoice.invoiceNumber,
      details: `Generated ${invoice.invoiceNumber} for ${customer.companyName || customer.fullName} (${invoice.currency} ${invoice.totalAmount.toLocaleString()})`,
    });

    await createNotification({
      type: 'INVOICE_DUE',
      title: `Invoice Generated: ${invoice.invoiceNumber}`,
      message: `${customer.companyName || customer.fullName} billed ${invoice.currency} ${invoice.totalAmount.toLocaleString()} — due ${dueDate.toLocaleDateString('en-GB')}.`,
      entityType: 'INVOICE',
      entityId: invoice.id,
      href: `/invoices/${invoice.id}`,
    });

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    console.error('POST /api/invoices error:', err);
    return NextResponse.json({ error: 'Failed to generate invoice' }, { status: 500 });
  }
}
