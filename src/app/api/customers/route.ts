import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { customerSchema } from '@/lib/validations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const status = req.nextUrl.searchParams.get('status') || '';
  const category = req.nextUrl.searchParams.get('category') || '';
  const assignedEmployeeId = req.nextUrl.searchParams.get('assignedEmployeeId') || '';
  const sortBy = req.nextUrl.searchParams.get('sortBy') || 'createdAt';
  const sortDir = req.nextUrl.searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';

  const where: Record<string, unknown> = { deletedAt: null };
  if (status && status !== 'ALL') where.status = status;
  if (category && category !== 'ALL') where.category = category;
  if (assignedEmployeeId && assignedEmployeeId !== 'ALL') {
    where.assignedEmployeeId = assignedEmployeeId;
  }
  if (q) {
    where.OR = [
      { fullName: { contains: q } },
      { companyName: { contains: q } },
      { email: { contains: q } },
      { phone: { contains: q } },
      { customerCode: { contains: q } },
      { city: { contains: q } },
    ];
  }

  const allowedSorts = new Set(['createdAt', 'fullName', 'companyName', 'status', 'category']);
  const orderField = allowedSorts.has(sortBy) ? sortBy : 'createdAt';

  const customers = await prisma.customer.findMany({
    where,
    orderBy: { [orderField]: sortDir },
    include: {
      assignedEmployee: { select: { id: true, fullName: true, position: true } },
      _count: { select: { deals: true, invoices: true, tasks: true } },
    },
  });

  return NextResponse.json({ customers });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = customerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid customer details' },
        { status: 400 }
      );
    }

    const total = await prisma.customer.count();
    const customerCode = `CUS-${1001 + total}`;

    const customer = await prisma.customer.create({
      data: {
        customerCode,
        fullName: parsed.data.fullName,
        companyName: parsed.data.companyName || null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        altPhone: parsed.data.altPhone || null,
        address: parsed.data.address || null,
        city: parsed.data.city || null,
        country: parsed.data.country || 'Pakistan',
        category: parsed.data.category,
        status: parsed.data.status,
        assignedEmployeeId: parsed.data.assignedEmployeeId || null,
        source: parsed.data.source || 'Direct',
        notes: parsed.data.notes || null,
      },
      include: {
        assignedEmployee: { select: { id: true, fullName: true } },
      },
    });

    await logActivity({
      actorEmployeeId: customer.assignedEmployeeId,
      action: 'CUSTOMER_CREATED',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      entityLabel: `${customer.customerCode} — ${customer.fullName}`,
      details: `Created customer account (${customer.companyName || customer.category}).`,
    });

    if (customer.assignedEmployeeId) {
      await createNotification({
        type: 'CUSTOMER_ASSIGNED',
        title: `New Customer Assigned — ${customer.customerCode}`,
        message: `${customer.fullName}${customer.companyName ? ` (${customer.companyName})` : ''} was assigned to ${customer.assignedEmployee?.fullName || 'team member'}.`,
        entityType: 'CUSTOMER',
        entityId: customer.id,
        href: `/customers/${customer.id}`,
        recipientEmployeeId: customer.assignedEmployeeId,
      });
    }

    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    console.error('POST /api/customers error:', err);
    return NextResponse.json({ error: 'Failed to create customer' }, { status: 500 });
  }
}
