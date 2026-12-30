import { NextRequest, NextResponse } from 'next/server';
import { ensurePipelineStages, prisma } from '@/lib/prisma';
import { calculatePipelineTotals } from '@/lib/calculations';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const assignedEmployeeId = req.nextUrl.searchParams.get('assignedEmployeeId') || '';

  const stages = await ensurePipelineStages();
  const where: Record<string, unknown> = { deletedAt: null };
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
      customer: { select: { id: true, customerCode: true, fullName: true, companyName: true } },
      lead: { select: { id: true, leadCode: true, fullName: true, company: true } },
      assignedEmployee: { select: { id: true, fullName: true } },
      stage: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  const summary = calculatePipelineTotals(deals);
  const wonValue = deals
    .filter((d) => d.status === 'WON')
    .reduce((sum, d) => sum + d.expectedRevenue, 0);

  const columns = stages.map((stage) => {
    const stageDeals = deals.filter((d) => d.stageId === stage.id);
    const stageValue = stageDeals.reduce((s, d) => s + d.expectedRevenue, 0);
    return {
      ...stage,
      deals: stageDeals,
      totalValue: stageValue,
      dealCount: stageDeals.length,
    };
  });

  return NextResponse.json({
    stages,
    columns,
    summary: { ...summary, wonValue, totalDeals: deals.length },
  });
}
