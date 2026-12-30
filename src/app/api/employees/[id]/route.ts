import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { employeeSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const employee = await prisma.employee.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      assignedCustomers: { where: { deletedAt: null }, take: 10 },
      ownedLeads: { where: { deletedAt: null }, take: 10 },
      assignedDeals: { where: { deletedAt: null }, include: { stage: true }, take: 10 },
      assignedTasks: { orderBy: { dueDate: 'asc' }, take: 10 },
      activities: { orderBy: { createdAt: 'desc' }, take: 20 },
    },
  });

  if (!employee) {
    return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  }

  return NextResponse.json({ employee });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const existing = await prisma.employee.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    }

    const parsed = employeeSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const updated = await prisma.employee.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.fullName !== undefined && { fullName: parsed.data.fullName }),
        ...(parsed.data.email !== undefined && { email: parsed.data.email }),
        ...(parsed.data.phone !== undefined && { phone: parsed.data.phone || null }),
        ...(parsed.data.department !== undefined && { department: parsed.data.department }),
        ...(parsed.data.position !== undefined && { position: parsed.data.position }),
        ...(parsed.data.roleLabel !== undefined && { roleLabel: parsed.data.roleLabel }),
        ...(parsed.data.joiningDate && { joiningDate: new Date(parsed.data.joiningDate) }),
        ...(parsed.data.status !== undefined && { status: parsed.data.status }),
        ...(parsed.data.notes !== undefined && { notes: parsed.data.notes || null }),
      },
    });

    await logActivity({
      action:
        parsed.data.status && parsed.data.status !== existing.status
          ? `EMPLOYEE_${parsed.data.status}`
          : 'EMPLOYEE_UPDATED',
      entityType: 'EMPLOYEE',
      entityId: updated.id,
      entityLabel: `${updated.employeeCode} — ${updated.fullName}`,
      details: `Updated employee record (${updated.department} • ${updated.status}).`,
    });

    return NextResponse.json({ employee: updated });
  } catch (err) {
    console.error('PATCH /api/employees/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update employee' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const existing = await prisma.employee.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  }

  await prisma.employee.update({
    where: { id: params.id },
    data: { deletedAt: new Date(), status: 'INACTIVE' },
  });

  await logActivity({
    action: 'EMPLOYEE_DELETED',
    entityType: 'EMPLOYEE',
    entityId: existing.id,
    entityLabel: `${existing.employeeCode} — ${existing.fullName}`,
    details: 'Archived employee record.',
  });

  return NextResponse.json({ success: true });
}
