import { NextRequest, NextResponse } from 'next/server';
import { ensurePipelineStages, prisma } from '@/lib/prisma';
import { dealSchema } from '@/lib/validations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const stageId = req.nextUrl.searchParams.get('stageId') || '';
  const status = req.nextUrl.searchParams.get('status') || '';
  const assignedEmployeeId = req.nextUrl.searchParams.get('assignedEmployeeId') || '';

  const stages = await ensurePipelineStages();

  const where: Record<string, unknown> = { deletedAt: null };
  if (stageId && stageId !== 'ALL') where.stageId = stageId;
  if (status && status !== 'ALL') where.status = status;
  if (assignedEmployeeId && assignedEmployeeId !== 'ALL') {
    where.assignedEmployeeId = assignedEmployeeId;
  }
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { dealCode: { contains: q } },
      { customer: { fullName: { contains: q } } },
      { customer: { companyName: { contains: q } } },
    ];
  }

  const deals = await prisma.deal.findMany({
    where,
    include: {
      stage: true,
      customer: { select: { id: true, customerCode: true, fullName: true, companyName: true } },
      lead: { select: { id: true, leadCode: true, fullName: true } },
      assignedEmployee: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ deals, stages });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = dealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid deal details' },
        { status: 400 }
      );
    }

    const stage = await prisma.pipelineStage.findUnique({ where: { id: parsed.data.stageId } });
    if (!stage) {
      return NextResponse.json({ error: 'Selected pipeline stage does not exist.' }, { status: 400 });
    }

    const status = stage.isWon ? 'WON' : stage.isLost ? 'LOST' : 'OPEN';
    const probability = stage.isWon ? 100 : stage.isLost ? 0 : parsed.data.probability;
    const totalCount = await prisma.deal.count();
    const dealCode = `DL-${3001 + totalCount}`;

    const deal = await prisma.deal.create({
      data: {
        dealCode,
        title: parsed.data.title,
        customerId: parsed.data.customerId || null,
        leadId: parsed.data.leadId || null,
        stageId: stage.id,
        assignedEmployeeId: parsed.data.assignedEmployeeId || null,
        expectedRevenue: parsed.data.expectedRevenue,
        currency: parsed.data.currency || 'PKR',
        probability,
        closingDate: parsed.data.closingDate ? new Date(parsed.data.closingDate) : null,
        status,
        notes: parsed.data.notes || null,
        stageHistory: {
          create: {
            toStageId: stage.id,
            changedById: parsed.data.assignedEmployeeId || null,
            note: `Deal created in ${stage.name} stage.`,
          },
        },
      },
      include: {
        stage: true,
        customer: { select: { id: true, fullName: true, companyName: true } },
        assignedEmployee: { select: { id: true, fullName: true } },
      },
    });

    await logActivity({
      actorEmployeeId: deal.assignedEmployeeId,
      action: 'DEAL_CREATED',
      entityType: 'DEAL',
      entityId: deal.id,
      entityLabel: `${deal.dealCode} — ${deal.title}`,
      details: `Created in ${stage.name} (${deal.currency} ${deal.expectedRevenue.toLocaleString()}).`,
    });

    await createNotification({
      type: 'DEAL_UPDATE',
      title: `New Deal Created — ${deal.dealCode}`,
      message: `${deal.title} opened in ${stage.name} (${deal.currency} ${deal.expectedRevenue.toLocaleString()}).`,
      entityType: 'DEAL',
      entityId: deal.id,
      href: '/pipeline',
      recipientEmployeeId: deal.assignedEmployeeId,
    });

    return NextResponse.json({ deal }, { status: 201 });
  } catch (err) {
    console.error('POST /api/deals error:', err);
    return NextResponse.json({ error: 'Failed to create deal' }, { status: 500 });
  }
}
