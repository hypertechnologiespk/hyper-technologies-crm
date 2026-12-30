import { NextRequest, NextResponse } from 'next/server';
import { prisma, syncOverdueRecordsIfNeeded } from '@/lib/prisma';
import { taskSchema } from '@/lib/validations';
import { deriveEffectiveTaskStatus } from '@/lib/calculations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() || '';
    const assignedEmployeeId = searchParams.get('assignedEmployeeId') || '';
    const priority = searchParams.get('priority') || '';
    const status = searchParams.get('status') || '';
    const overdueOnly = searchParams.get('overdueOnly') === 'true';
    const customerId = searchParams.get('customerId') || '';
    const leadId = searchParams.get('leadId') || '';
    const dealId = searchParams.get('dealId') || '';

    const now = new Date();

    // Throttled overdue sync keeps GET reads lock-free
    await syncOverdueRecordsIfNeeded(now);

    const allTasks = await prisma.task.findMany({
      select: { id: true, status: true, dueDate: true },
    });

    const summary = {
      total: allTasks.length,
      pending: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
    };

    for (const t of allTasks) {
      const eff = deriveEffectiveTaskStatus(t.status, t.dueDate, now);
      if (eff === 'COMPLETED') summary.completed += 1;
      else if (eff === 'OVERDUE') summary.overdue += 1;
      else if (eff === 'IN_PROGRESS') summary.inProgress += 1;
      else summary.pending += 1;
    }

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { title: { contains: q } },
        { description: { contains: q } },
        { customer: { fullName: { contains: q } } },
        { lead: { fullName: { contains: q } } },
        { deal: { title: { contains: q } } },
      ];
    }
    if (assignedEmployeeId) where.assignedEmployeeId = assignedEmployeeId;
    if (priority) where.priority = priority;
    if (customerId) where.customerId = customerId;
    if (leadId) where.leadId = leadId;
    if (dealId) where.dealId = dealId;
    if (overdueOnly) {
      where.status = 'OVERDUE';
    } else if (status) {
      where.status = status;
    }

    const tasks = await prisma.task.findMany({
      where,
      include: {
        assignedEmployee: { select: { id: true, fullName: true, employeeCode: true, roleLabel: true } },
        customer: { select: { id: true, fullName: true, companyName: true, customerCode: true } },
        lead: { select: { id: true, fullName: true, company: true, leadCode: true } },
        deal: { select: { id: true, title: true, dealCode: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    });

    const enriched = tasks.map((task) => ({
      ...task,
      effectiveStatus: deriveEffectiveTaskStatus(task.status, task.dueDate, now),
    }));

    return NextResponse.json({ tasks: enriched, summary });
  } catch (err) {
    console.error('GET /api/tasks error:', err);
    return NextResponse.json({ error: 'Failed to load tasks' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = taskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid task data', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const dueDate = new Date(data.dueDate);
    if (Number.isNaN(dueDate.getTime())) {
      return NextResponse.json({ error: 'Invalid due date' }, { status: 400 });
    }

    const reminderAt = data.reminderAt ? new Date(data.reminderAt) : null;
    if (reminderAt && Number.isNaN(reminderAt.getTime())) {
      return NextResponse.json({ error: 'Invalid reminder date/time' }, { status: 400 });
    }

    const effectiveStatus = deriveEffectiveTaskStatus(data.status, dueDate);

    const task = await prisma.task.create({
      data: {
        title: data.title,
        description: data.description || null,
        assignedEmployeeId: data.assignedEmployeeId || null,
        customerId: data.customerId || null,
        leadId: data.leadId || null,
        dealId: data.dealId || null,
        priority: data.priority,
        dueDate,
        reminderAt,
        status: effectiveStatus,
        completedAt: effectiveStatus === 'COMPLETED' ? new Date() : null,
      },
      include: {
        assignedEmployee: { select: { id: true, fullName: true, employeeCode: true, roleLabel: true } },
        customer: { select: { id: true, fullName: true, companyName: true, customerCode: true } },
        lead: { select: { id: true, fullName: true, company: true, leadCode: true } },
        deal: { select: { id: true, title: true, dealCode: true } },
      },
    });

    await logActivity({
      actorEmployeeId: task.assignedEmployeeId,
      action: 'TASK_CREATED',
      entityType: 'TASK',
      entityId: task.id,
      entityLabel: task.title,
      details: `Priority ${task.priority}, due ${dueDate.toISOString().slice(0, 10)}`,
    });

    if (effectiveStatus === 'OVERDUE') {
      await createNotification({
        type: 'TASK_OVERDUE',
        title: `Overdue Task: ${task.title}`,
        message: `Task "${task.title}" is past its due date and requires immediate attention.`,
        entityType: 'TASK',
        entityId: task.id,
        href: '/tasks',
        recipientEmployeeId: task.assignedEmployeeId,
      });
    } else if (task.reminderAt || task.assignedEmployeeId) {
      await createNotification({
        type: 'FOLLOW_UP',
        title: `New Task Assigned: ${task.title}`,
        message: task.assignedEmployee
          ? `Assigned to ${task.assignedEmployee.fullName} — due ${dueDate.toLocaleDateString('en-GB')}.`
          : `Scheduled follow-up task due ${dueDate.toLocaleDateString('en-GB')}.`,
        entityType: 'TASK',
        entityId: task.id,
        href: '/tasks',
        recipientEmployeeId: task.assignedEmployeeId,
      });
    }

    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    console.error('POST /api/tasks error:', err);
    return NextResponse.json({ error: 'Failed to create task' }, { status: 500 });
  }
}
