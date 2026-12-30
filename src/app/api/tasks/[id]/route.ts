import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { taskSchema } from '@/lib/validations';
import { deriveEffectiveTaskStatus } from '@/lib/calculations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const task = await prisma.task.findUnique({
      where: { id: params.id },
      include: {
        assignedEmployee: { select: { id: true, fullName: true, employeeCode: true, roleLabel: true } },
        customer: { select: { id: true, fullName: true, companyName: true, customerCode: true } },
        lead: { select: { id: true, fullName: true, company: true, leadCode: true } },
        deal: { select: { id: true, title: true, dealCode: true } },
      },
    });

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    return NextResponse.json({
      task: {
        ...task,
        effectiveStatus: deriveEffectiveTaskStatus(task.status, task.dueDate),
      },
    });
  } catch (err) {
    console.error('GET /api/tasks/[id] error:', err);
    return NextResponse.json({ error: 'Failed to load task' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.task.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const body = await request.json();
    const partialSchema = taskSchema.partial();
    const parsed = partialSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid task update', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const nextDueDate = data.dueDate ? new Date(data.dueDate) : existing.dueDate;
    if (Number.isNaN(nextDueDate.getTime())) {
      return NextResponse.json({ error: 'Invalid due date' }, { status: 400 });
    }

    let nextReminderAt = existing.reminderAt;
    if (data.reminderAt !== undefined) {
      if (!data.reminderAt) {
        nextReminderAt = null;
      } else {
        const d = new Date(data.reminderAt);
        if (Number.isNaN(d.getTime())) {
          return NextResponse.json({ error: 'Invalid reminder date' }, { status: 400 });
        }
        nextReminderAt = d;
      }
    }

    const requestedStatus = data.status ?? existing.status;
    const effectiveStatus = deriveEffectiveTaskStatus(requestedStatus, nextDueDate);
    const completedAt =
      effectiveStatus === 'COMPLETED'
        ? existing.completedAt ?? new Date()
        : null;

    const task = await prisma.task.update({
      where: { id: params.id },
      data: {
        title: data.title ?? existing.title,
        description: data.description !== undefined ? data.description || null : existing.description,
        assignedEmployeeId:
          data.assignedEmployeeId !== undefined
            ? data.assignedEmployeeId || null
            : existing.assignedEmployeeId,
        customerId: data.customerId !== undefined ? data.customerId || null : existing.customerId,
        leadId: data.leadId !== undefined ? data.leadId || null : existing.leadId,
        dealId: data.dealId !== undefined ? data.dealId || null : existing.dealId,
        priority: data.priority ?? existing.priority,
        dueDate: nextDueDate,
        reminderAt: nextReminderAt,
        status: effectiveStatus,
        completedAt,
      },
      include: {
        assignedEmployee: { select: { id: true, fullName: true, employeeCode: true, roleLabel: true } },
        customer: { select: { id: true, fullName: true, companyName: true, customerCode: true } },
        lead: { select: { id: true, fullName: true, company: true, leadCode: true } },
        deal: { select: { id: true, title: true, dealCode: true } },
      },
    });

    const wasCompleted = existing.status !== 'COMPLETED' && effectiveStatus === 'COMPLETED';
    await logActivity({
      actorEmployeeId: task.assignedEmployeeId,
      action: wasCompleted ? 'TASK_COMPLETED' : 'TASK_UPDATED',
      entityType: 'TASK',
      entityId: task.id,
      entityLabel: task.title,
      details: wasCompleted
        ? `Marked task "${task.title}" as completed`
        : `Updated task status to ${effectiveStatus}`,
    });

    return NextResponse.json({ task: { ...task, effectiveStatus } });
  } catch (err) {
    console.error('PATCH /api/tasks/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update task' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.task.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    await prisma.task.delete({ where: { id: params.id } });

    await logActivity({
      actorEmployeeId: existing.assignedEmployeeId,
      action: 'TASK_DELETED',
      entityType: 'TASK',
      entityId: existing.id,
      entityLabel: existing.title,
      details: `Deleted task "${existing.title}"`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/tasks/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete task' }, { status: 500 });
  }
}
