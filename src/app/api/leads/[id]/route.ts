import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { leadSchema } from '@/lib/validations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.lead.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    const body = await req.json();
    const parsed = leadSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const updated = await prisma.lead.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.fullName !== undefined && { fullName: parsed.data.fullName }),
        ...(parsed.data.company !== undefined && { company: parsed.data.company || null }),
        ...(parsed.data.email !== undefined && { email: parsed.data.email || null }),
        ...(parsed.data.phone !== undefined && { phone: parsed.data.phone || null }),
        ...(parsed.data.source !== undefined && { source: parsed.data.source }),
        ...(parsed.data.interestedService !== undefined && {
          interestedService: parsed.data.interestedService || null,
        }),
        ...(parsed.data.estimatedBudget !== undefined && {
          estimatedBudget: parsed.data.estimatedBudget,
        }),
        ...(parsed.data.ownerId !== undefined && { ownerId: parsed.data.ownerId || null }),
        ...(parsed.data.priority !== undefined && { priority: parsed.data.priority }),
        ...(parsed.data.status !== undefined && { status: parsed.data.status }),
        ...(parsed.data.notes !== undefined && { notes: parsed.data.notes || null }),
        ...(parsed.data.nextFollowUpDate !== undefined && {
          nextFollowUpDate: parsed.data.nextFollowUpDate
            ? new Date(parsed.data.nextFollowUpDate)
            : null,
        }),
      },
      include: { owner: { select: { id: true, fullName: true } } },
    });

    await logActivity({
      actorEmployeeId: updated.ownerId,
      action: 'LEAD_UPDATED',
      entityType: 'LEAD',
      entityId: updated.id,
      entityLabel: `${updated.leadCode} — ${updated.fullName}`,
      details: `Lead status: ${updated.status}, priority: ${updated.priority}.`,
    });

    if (updated.ownerId && updated.ownerId !== existing.ownerId) {
      await createNotification({
        type: 'LEAD_ASSIGNED',
        title: `Lead Reassigned — ${updated.leadCode}`,
        message: `${updated.fullName} assigned to ${updated.owner?.fullName || 'rep'}.`,
        entityType: 'LEAD',
        entityId: updated.id,
        href: '/leads',
        recipientEmployeeId: updated.ownerId,
      });
    }

    return NextResponse.json({ lead: updated });
  } catch (err) {
    console.error('PATCH /api/leads/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update lead' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const existing = await prisma.lead.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  await prisma.lead.update({
    where: { id: params.id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    action: 'LEAD_DELETED',
    entityType: 'LEAD',
    entityId: existing.id,
    entityLabel: `${existing.leadCode} — ${existing.fullName}`,
    details: 'Archived lead record.',
  });

  return NextResponse.json({ success: true });
}
