import { NextRequest, NextResponse } from 'next/server';
import { prisma, ensureCompanySettings } from '@/lib/prisma';
import { invoiceItemSchema } from '@/lib/validations';
import {
  calculateInvoiceTotals,
  deriveInvoicePaymentStatus,
  roundMoney,
} from '@/lib/calculations';
import { logActivity } from '@/lib/activity';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const invoicePatchSchema = z.object({
  dueDate: z.string().optional(),
  invoiceDate: z.string().optional(),
  currency: z.string().trim().min(3).max(5).optional(),
  discountAmount: z.coerce.number().min(0).optional(),
  notes: z.string().trim().optional().nullable(),
  paymentStatus: z.enum(['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED']).optional(),
  items: z.array(invoiceItemSchema).min(1).optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const company = await ensureCompanySettings();
    const invoice = await prisma.invoice.findFirst({
      where: { id: params.id, deletedAt: null },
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
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true } },
          },
        },
        payments: {
          orderBy: { paymentDate: 'desc' },
          include: {
            recordedBy: { select: { id: true, fullName: true, employeeCode: true } },
          },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const derivedStatus = deriveInvoicePaymentStatus({
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      dueDate: invoice.dueDate,
      currentStatus: invoice.paymentStatus,
    });

    if (derivedStatus !== invoice.paymentStatus) {
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: { paymentStatus: derivedStatus },
      });
      invoice.paymentStatus = derivedStatus;
    }

    return NextResponse.json({ invoice, company });
  } catch (err) {
    console.error('GET /api/invoices/[id] error:', err);
    return NextResponse.json({ error: 'Failed to load invoice' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.invoice.findFirst({
      where: { id: params.id, deletedAt: null },
      include: { items: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const body = await request.json();
    const parsed = invoicePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid invoice update' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const nextInvoiceDate = data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate;
    const nextDueDate = data.dueDate ? new Date(data.dueDate) : existing.dueDate;
    if (Number.isNaN(nextInvoiceDate.getTime()) || Number.isNaN(nextDueDate.getTime())) {
      return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
    }

    const itemsToCalculate = data.items
      ? data.items
      : existing.items.map((item) => ({
          productId: item.productId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          taxPercent: item.taxPercent,
        }));

    const nextDiscount = data.discountAmount ?? existing.discountAmount;
    const totals = calculateInvoiceTotals(itemsToCalculate, nextDiscount);
    const nextBalance = roundMoney(Math.max(0, totals.totalAmount - existing.paidAmount));
    const nextStatus =
      data.paymentStatus === 'CANCELLED'
        ? 'CANCELLED'
        : deriveInvoicePaymentStatus({
            totalAmount: totals.totalAmount,
            paidAmount: existing.paidAmount,
            dueDate: nextDueDate,
            currentStatus: data.paymentStatus ?? (existing.paymentStatus === 'CANCELLED' ? 'UNPAID' : existing.paymentStatus),
          });

    const updated = await prisma.$transaction(async (tx) => {
      if (data.items) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
        await tx.invoiceItem.createMany({
          data: data.items.map((item, idx) => ({
            invoiceId: existing.id,
            productId: item.productId || null,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            taxPercent: item.taxPercent,
            lineTotal: totals.lineTotals[idx] ?? 0,
          })),
        });
      }

      return tx.invoice.update({
        where: { id: existing.id },
        data: {
          invoiceDate: nextInvoiceDate,
          dueDate: nextDueDate,
          currency: data.currency ?? existing.currency,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxAmount: totals.taxAmount,
          totalAmount: totals.totalAmount,
          balanceDue: nextStatus === 'CANCELLED' ? 0 : nextBalance,
          paymentStatus: nextStatus,
          notes: data.notes !== undefined ? data.notes || null : existing.notes,
        },
        include: {
          customer: true,
          deal: true,
          items: true,
          payments: { orderBy: { paymentDate: 'desc' } },
        },
      });
    });

    await logActivity({
      action: nextStatus === 'CANCELLED' ? 'INVOICE_CANCELLED' : 'INVOICE_UPDATED',
      entityType: 'INVOICE',
      entityId: updated.id,
      entityLabel: updated.invoiceNumber,
      details:
        nextStatus === 'CANCELLED'
          ? `Cancelled invoice ${updated.invoiceNumber}`
          : `Updated invoice ${updated.invoiceNumber} (${updated.currency} ${updated.totalAmount.toLocaleString()})`,
    });

    return NextResponse.json({ invoice: updated });
  } catch (err) {
    console.error('PATCH /api/invoices/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update invoice' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.invoice.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    await prisma.invoice.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await logActivity({
      action: 'INVOICE_DELETED',
      entityType: 'INVOICE',
      entityId: existing.id,
      entityLabel: existing.invoiceNumber,
      details: `Archived invoice ${existing.invoiceNumber}`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/invoices/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete invoice' }, { status: 500 });
  }
}
