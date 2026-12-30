import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { paymentSchema } from '@/lib/validations';
import { deriveInvoicePaymentStatus, roundMoney } from '@/lib/calculations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id: params.id, deletedAt: null },
      include: { customer: { select: { fullName: true, companyName: true } } },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    if (invoice.paymentStatus === 'CANCELLED') {
      return NextResponse.json(
        { error: 'Cannot record payments against a cancelled invoice' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid payment details', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const paymentDate = data.paymentDate ? new Date(data.paymentDate) : new Date();
    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: 'Invalid payment date' }, { status: 400 });
    }

    const amount = roundMoney(data.amount);
    if (invoice.balanceDue > 0 && amount > roundMoney(invoice.balanceDue + 0.01)) {
      return NextResponse.json(
        {
          error: `Payment amount (${invoice.currency} ${amount.toLocaleString()}) exceeds remaining balance (${invoice.currency} ${invoice.balanceDue.toLocaleString()}).`,
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          amount,
          currency: invoice.currency,
          paymentDate,
          method: data.method,
          reference: data.reference || null,
          notes: data.notes || null,
          recordedById: data.recordedById || null,
        },
        include: {
          recordedBy: { select: { id: true, fullName: true } },
        },
      });

      const aggregate = await tx.payment.aggregate({
        where: { invoiceId: invoice.id },
        _sum: { amount: true },
      });

      const totalPaid = roundMoney(aggregate._sum.amount ?? 0);
      const balanceDue = roundMoney(Math.max(0, invoice.totalAmount - totalPaid));
      const paymentStatus = deriveInvoicePaymentStatus({
        totalAmount: invoice.totalAmount,
        paidAmount: totalPaid,
        dueDate: invoice.dueDate,
        currentStatus: invoice.paymentStatus,
      });

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: totalPaid,
          balanceDue,
          paymentStatus,
        },
        include: {
          customer: true,
          items: true,
          payments: {
            orderBy: { paymentDate: 'desc' },
            include: { recordedBy: { select: { id: true, fullName: true } } },
          },
        },
      });

      return { payment, invoice: updatedInvoice };
    });

    const customerName = invoice.customer.companyName || invoice.customer.fullName;

    await logActivity({
      actorEmployeeId: data.recordedById || null,
      action: 'PAYMENT_RECORDED',
      entityType: 'INVOICE',
      entityId: invoice.id,
      entityLabel: invoice.invoiceNumber,
      details: `Recorded ${invoice.currency} ${amount.toLocaleString()} via ${data.method.replace('_', ' ')} for ${customerName}`,
    });

    await createNotification({
      type: 'PAYMENT_RECEIVED',
      title: `Payment Confirmed: ${invoice.invoiceNumber}`,
      message: `Received ${invoice.currency} ${amount.toLocaleString()} from ${customerName}. Status is now ${result.invoice.paymentStatus.replace('_', ' ')}.`,
      entityType: 'INVOICE',
      entityId: invoice.id,
      href: `/invoices/${invoice.id}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('POST /api/invoices/[id]/payments error:', err);
    return NextResponse.json({ error: 'Failed to record payment' }, { status: 500 });
  }
}
