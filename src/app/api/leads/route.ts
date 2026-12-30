import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { leadSchema } from '@/lib/validations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const status = req.nextUrl.searchParams.get('status') || '';
  const source = req.nextUrl.searchParams.get('source') || '';
  const priority = req.nextUrl.searchParams.get('priority') || '';
  const ownerId = req.nextUrl.searchParams.get('ownerId') || '';

  const where: Record<string, unknown> = { deletedAt: null };
  if (status && status !== 'ALL') where.status = status;
  if (source && source !== 'ALL') where.source = source;
  if (priority && priority !== 'ALL') where.priority = priority;
  if (ownerId && ownerId !== 'ALL') where.ownerId = ownerId;
  if (q) {
    where.OR = [
      { fullName: { contains: q } },
      { company: { contains: q } },
      { email: { contains: q } },
      { phone: { contains: q } },
      { leadCode: { contains: q } },
      { interestedService: { contains: q } },
    ];
  }

  const leads = await prisma.lead.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      owner: { select: { id: true, fullName: true } },
      convertedCustomer: { select: { id: true, customerCode: true, fullName: true } },
    },
  });

  return NextResponse.json({ leads });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = leadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid lead fields' },
        { status: 400 }
      );
    }

    // Duplicate lead detection on email or phone unless explicitly overridden
    if (!parsed.data.allowDuplicate) {
      const orClauses: Array<Record<string, string>> = [];
      if (parsed.data.email) orClauses.push({ email: parsed.data.email });
      if (parsed.data.phone) orClauses.push({ phone: parsed.data.phone });

      if (orClauses.length > 0) {
        const duplicate = await prisma.lead.findFirst({
          where: { deletedAt: null, OR: orClauses },
          select: { id: true, leadCode: true, fullName: true, email: true, phone: true, company: true },
        });
        if (duplicate) {
          return NextResponse.json(
            {
              error: `Possible duplicate lead detected (${duplicate.leadCode} — ${duplicate.fullName}).`,
              duplicate,
            },
            { status: 409 }
          );
        }
      }
    }

    const total = await prisma.lead.count();
    const leadCode = `LD-${2001 + total}`;

    const lead = await prisma.lead.create({
      data: {
        leadCode,
        fullName: parsed.data.fullName,
        company: parsed.data.company || null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        source: parsed.data.source,
        interestedService: parsed.data.interestedService || null,
        estimatedBudget: parsed.data.estimatedBudget,
        ownerId: parsed.data.ownerId || null,
        priority: parsed.data.priority,
        status: parsed.data.status,
        notes: parsed.data.notes || null,
        nextFollowUpDate: parsed.data.nextFollowUpDate
          ? new Date(parsed.data.nextFollowUpDate)
          : null,
      },
      include: { owner: { select: { id: true, fullName: true } } },
    });

    await logActivity({
      actorEmployeeId: lead.ownerId,
      action: 'LEAD_CREATED',
      entityType: 'LEAD',
      entityId: lead.id,
      entityLabel: `${lead.leadCode} — ${lead.fullName}`,
      details: `Captured lead from ${lead.source} (Est. budget PKR ${lead.estimatedBudget.toLocaleString()}).`,
    });

    if (lead.ownerId) {
      await createNotification({
        type: 'LEAD_ASSIGNED',
        title: `New Lead Assigned — ${lead.leadCode}`,
        message: `${lead.fullName}${lead.company ? ` (${lead.company})` : ''} assigned to ${lead.owner?.fullName || 'team member'}.`,
        entityType: 'LEAD',
        entityId: lead.id,
        href: '/leads',
        recipientEmployeeId: lead.ownerId,
      });
    }

    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    console.error('POST /api/leads error:', err);
    return NextResponse.json({ error: 'Failed to create lead' }, { status: 500 });
  }
}
