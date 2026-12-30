import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { customerSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const customer = await prisma.customer.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      assignedEmployee: { select: { id: true, fullName: true, position: true, email: true } },
      customerNotes: {
        include: { authorEmployee: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
      },
      deals: {
        where: { deletedAt: null },
        include: {
          stage: true,
          assignedEmployee: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      invoices: {
        where: { deletedAt: null },
        orderBy: { invoiceDate: 'desc' },
      },
      tasks: {
        include: { assignedEmployee: { select: { id: true, fullName: true } } },
        orderBy: { dueDate: 'asc' },
      },
    },
  });

  if (!customer) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  }

  const [activities, attachments] = await Promise.all([
    prisma.activity.findMany({
      where: { entityType: 'CUSTOMER', entityId: customer.id },
      include: { actor: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    prisma.attachment.findMany({
      where: { entityType: 'CUSTOMER', entityId: customer.id },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return NextResponse.json({ customer, activities, attachments });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const existing = await prisma.customer.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    const parsed = customerSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid customer data' },
        { status: 400 }
      );
    }

    const updated = await prisma.customer.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.fullName !== undefined && { fullName: parsed.data.fullName }),
        ...(parsed.data.companyName !== undefined && { companyName: parsed.data.companyName || null }),
        ...(parsed.data.email !== undefined && { email: parsed.data.email || null }),
        ...(parsed.data.phone !== undefined && { phone: parsed.data.phone || null }),
        ...(parsed.data.altPhone !== undefined && { altPhone: parsed.data.altPhone || null }),
        ...(parsed.data.address !== undefined && { address: parsed.data.address || null }),
        ...(parsed.data.city !== undefined && { city: parsed.data.city || null }),
        ...(parsed.data.country !== undefined && { country: parsed.data.country }),
        ...(parsed.data.category !== undefined && { category: parsed.data.category }),
        ...(parsed.data.status !== undefined && { status: parsed.data.status }),
        ...(parsed.data.assignedEmployeeId !== undefined && {
          assignedEmployeeId: parsed.data.assignedEmployeeId || null,
        }),
        ...(parsed.data.source !== undefined && { source: parsed.data.source }),
        ...(parsed.data.notes !== undefined && { notes: parsed.data.notes || null }),
      },
    });

    await logActivity({
      actorEmployeeId: updated.assignedEmployeeId,
      action: 'CUSTOMER_UPDATED',
      entityType: 'CUSTOMER',
      entityId: updated.id,
      entityLabel: `${updated.customerCode} — ${updated.fullName}`,
      details: `Updated customer details (status: ${updated.status}, category: ${updated.category}).`,
    });

    return NextResponse.json({ customer: updated });
  } catch (err) {
    console.error('PATCH /api/customers/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update customer' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const existing = await prisma.customer.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  }

  await prisma.customer.update({
    where: { id: params.id },
    data: { deletedAt: new Date(), status: 'INACTIVE' },
  });

  await logActivity({
    action: 'CUSTOMER_DELETED',
    entityType: 'CUSTOMER',
    entityId: existing.id,
    entityLabel: `${existing.customerCode} — ${existing.fullName}`,
    details: 'Archived customer record.',
  });

  return NextResponse.json({ success: true });
}
