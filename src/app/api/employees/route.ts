import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { employeeSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const department = req.nextUrl.searchParams.get('department') || '';
  const status = req.nextUrl.searchParams.get('status') || '';

  const where: Record<string, unknown> = { deletedAt: null };
  if (department && department !== 'ALL') where.department = department;
  if (status && status !== 'ALL') where.status = status;
  if (q) {
    where.OR = [
      { fullName: { contains: q } },
      { email: { contains: q } },
      { employeeCode: { contains: q } },
      { position: { contains: q } },
      { department: { contains: q } },
    ];
  }

  const employees = await prisma.employee.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      assignedCustomers: { where: { deletedAt: null }, select: { id: true } },
      ownedLeads: { where: { deletedAt: null }, select: { id: true, status: true } },
      assignedDeals: {
        where: { deletedAt: null },
        select: { id: true, expectedRevenue: true, status: true },
      },
      assignedTasks: { select: { id: true, status: true } },
    },
  });

  const enriched = employees.map((emp) => {
    const wonRevenue = emp.assignedDeals
      .filter((d) => d.status === 'WON')
      .reduce((sum, d) => sum + d.expectedRevenue, 0);
    const activePipeline = emp.assignedDeals
      .filter((d) => d.status === 'OPEN')
      .reduce((sum, d) => sum + d.expectedRevenue, 0);
    return {
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      department: emp.department,
      position: emp.position,
      roleLabel: emp.roleLabel,
      joiningDate: emp.joiningDate,
      status: emp.status,
      notes: emp.notes,
      createdAt: emp.createdAt,
      metrics: {
        customersCount: emp.assignedCustomers.length,
        leadsCount: emp.ownedLeads.length,
        convertedLeadsCount: emp.ownedLeads.filter((l) => l.status === 'CONVERTED').length,
        dealsCount: emp.assignedDeals.length,
        wonDealsCount: emp.assignedDeals.filter((d) => d.status === 'WON').length,
        wonRevenue,
        activePipeline,
        tasksCount: emp.assignedTasks.length,
        completedTasksCount: emp.assignedTasks.filter((t) => t.status === 'COMPLETED').length,
      },
    };
  });

  return NextResponse.json({ employees: enriched });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = employeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const existing = await prisma.employee.findUnique({
      where: { email: parsed.data.email },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'An employee with this email already exists.' },
        { status: 409 }
      );
    }

    const totalCount = await prisma.employee.count();
    const employeeCode = `EMP-${String(totalCount + 1).padStart(3, '0')}`;

    const employee = await prisma.employee.create({
      data: {
        employeeCode,
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone || null,
        department: parsed.data.department,
        position: parsed.data.position,
        roleLabel: parsed.data.roleLabel,
        joiningDate: parsed.data.joiningDate ? new Date(parsed.data.joiningDate) : new Date(),
        status: parsed.data.status,
        notes: parsed.data.notes || null,
      },
    });

    await logActivity({
      action: 'EMPLOYEE_CREATED',
      entityType: 'EMPLOYEE',
      entityId: employee.id,
      entityLabel: `${employee.employeeCode} — ${employee.fullName}`,
      details: `Added to ${employee.department} as ${employee.position}.`,
    });

    return NextResponse.json({ employee }, { status: 201 });
  } catch (err) {
    console.error('POST /api/employees error:', err);
    return NextResponse.json({ error: 'Failed to create employee' }, { status: 500 });
  }
}
