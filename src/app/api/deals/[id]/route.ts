import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { dealSchema } from '@/lib/validations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const deal = await prisma.deal.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      stage: true,
      customer: true,
      assignedEmployee: true,
      stageHistory: {
        include: {
          fromStage: true,
          toStage: true,
          changedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!deal) {
    return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
  }

  return NextResponse.json({ deal });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.deal.findFirst({
      where: { id: params.id, deletedAt: null },
      include: { stage: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    const body = await req.json();
    const parsed = dealSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid deal update' },
        { status: 400 }
      );
    }

    let nextStage = existing.stage;
    const stageChanged = Boolean(parsed.data.stageId && parsed.data.stageId !== existing.stageId);
    if (stageChanged && parsed.data.stageId) {
      const target = await prisma.pipelineStage.findUnique({ where: { id: parsed.data.stageId } });
      if (!target) {
        return NextResponse.json({ error: 'Target pipeline stage not found' }, { status: 400 });
      }
      nextStage = target;
    }

    const nextStatus = nextStage.isWon ? 'WON' : nextStage.isLost ? 'LOST' : 'OPEN';
    const nextProbability = stageChanged
      ? nextStage.defaultProbability
      : parsed.data.probability ?? existing.probability;

    const updated = await prisma.deal.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.customerId !== undefined && { customerId: parsed.data.customerId || null }),
        ...(parsed.data.leadId !== undefined && { leadId: parsed.data.leadId || null }),
        ...(stageChanged && { stageId: nextStage.id }),
        ...(parsed.data.assignedEmployeeId !== undefined && {
          assignedEmployeeId: parsed.data.assignedEmployeeId || null,
        }),
        ...(parsed.data.expectedRevenue !== undefined && {
          expectedRevenue: parsed.data.expectedRevenue,
        }),
        ...(parsed.data.currency !== undefined && { currency: parsed.data.currency }),
        probability: nextProbability,
        status: nextStatus,
        ...(parsed.data.closingDate !== undefined && {
          closingDate: parsed.data.closingDate ? new Date(parsed.data.closingDate) : null,
        }),
        ...(parsed.data.notes !== undefined && { notes: parsed.data.notes || null }),
      },
      include: {
        stage: true,
        customer: { select: { id: true, customerCode: true, fullName: true, companyName: true } },
        assignedEmployee: { select: { id: true, fullName: true } },
      },
    });

    if (stageChanged) {
      await prisma.dealStageHistory.create({
        data: {
          dealId: updated.id,
          fromStageId: existing.stageId,
          toStageId: nextStage.id,
          changedById: updated.assignedEmployeeId,
          note: `Moved from ${existing.stage.name} to ${nextStage.name}.`,
        },
      });

      await logActivity({
        actorEmployeeId: updated.assignedEmployeeId,
        action: nextStage.isWon
          ? 'DEAL_WON'
          : nextStage.isLost
            ? 'DEAL_LOST'
            : 'DEAL_STAGE_CHANGED',
        entityType: 'DEAL',
        entityId: updated.id,
        entityLabel: `${updated.dealCode} — ${updated.title}`,
        details: `Stage updated: ${existing.stage.name} → ${nextStage.name} (${updated.probability}%).`,
      });

      await createNotification({
        type: 'DEAL_UPDATE',
        title: `Deal ${nextStage.isWon ? 'Closed Won' : 'Stage Updated'} — ${updated.dealCode}`,
        message: `${updated.title} moved from ${existing.stage.name} to ${nextStage.name}.`,
        entityType: 'DEAL',
        entityId: updated.id,
        href: '/pipeline',
        recipientEmployeeId: updated.assignedEmployeeId,
      });
    } else {
      await logActivity({
        actorEmployeeId: updated.assignedEmployeeId,
        action: 'DEAL_UPDATED',
        entityType: 'DEAL',
        entityId: updated.id,
        entityLabel: `${updated.dealCode} — ${updated.title}`,
        details: `Updated deal details (${updated.currency} ${updated.expectedRevenue.toLocaleString()}).`,
      });
    }

    return NextResponse.json({ deal: updated });
  } catch (err) {
    console.error('PATCH /api/deals/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update deal' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const existing = await prisma.deal.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
  }

  await prisma.deal.update({
    where: { id: params.id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    action: 'DEAL_DELETED',
    entityType: 'DEAL',
    entityId: existing.id,
    entityLabel: `${existing.dealCode} — ${existing.title}`,
    details: 'Archived sales opportunity.',
  });

  return NextResponse.json({ success: true });
}
