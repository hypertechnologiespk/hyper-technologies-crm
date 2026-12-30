import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { leadBulkSchema } from '@/lib/validations';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = leadBulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid bulk request' },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'assign') {
      await prisma.lead.updateMany({
        where: { id: { in: parsed.data.leadIds }, deletedAt: null },
        data: { ownerId: parsed.data.ownerId || null },
      });

      await logActivity({
        actorEmployeeId: parsed.data.ownerId || null,
        action: 'LEADS_BULK_ASSIGNED',
        entityType: 'LEAD',
        entityLabel: `${parsed.data.leadIds.length} Leads`,
        details: `Bulk assigned ${parsed.data.leadIds.length} lead(s).`,
      });

      if (parsed.data.ownerId) {
        await createNotification({
          type: 'LEAD_ASSIGNED',
          title: `${parsed.data.leadIds.length} Leads Assigned`,
          message: `${parsed.data.leadIds.length} leads were assigned in bulk.`,
          entityType: 'LEAD',
          href: '/leads',
          recipientEmployeeId: parsed.data.ownerId,
        });
      }
    } else if (parsed.data.action === 'status' && parsed.data.status) {
      await prisma.lead.updateMany({
        where: { id: { in: parsed.data.leadIds }, deletedAt: null },
        data: { status: parsed.data.status },
      });

      await logActivity({
        action: 'LEADS_BULK_STATUS',
        entityType: 'LEAD',
        entityLabel: `${parsed.data.leadIds.length} Leads`,
        details: `Updated status to ${parsed.data.status} for ${parsed.data.leadIds.length} lead(s).`,
      });
    }

    return NextResponse.json({ success: true, count: parsed.data.leadIds.length });
  } catch (err) {
    console.error('POST /api/leads/bulk error:', err);
    return NextResponse.json({ error: 'Bulk update failed' }, { status: 500 });
  }
}
