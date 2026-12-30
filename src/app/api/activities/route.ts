import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const limit = Math.min(200, Number(req.nextUrl.searchParams.get('limit') || 60));
  const entityType = req.nextUrl.searchParams.get('entityType') || '';
  const entityId = req.nextUrl.searchParams.get('entityId') || '';

  const where: Record<string, unknown> = {};
  if (entityType && entityType !== 'ALL') where.entityType = entityType;
  if (entityId) where.entityId = entityId;

  const activities = await prisma.activity.findMany({
    where,
    include: { actor: { select: { id: true, fullName: true, position: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return NextResponse.json({ activities });
}
