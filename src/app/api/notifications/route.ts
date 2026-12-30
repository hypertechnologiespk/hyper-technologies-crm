import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { notificationAnnouncementSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const limit = Math.min(100, Number(req.nextUrl.searchParams.get('limit') || 50));
  const unreadOnly = req.nextUrl.searchParams.get('unreadOnly') === 'true';
  const type = req.nextUrl.searchParams.get('type') || '';

  const where: Record<string, unknown> = {};
  if (unreadOnly) where.isRead = false;
  if (type && type !== 'ALL') where.type = type;

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      include: { recipient: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.notification.count({ where: { isRead: false } }),
  ]);

  return NextResponse.json({ notifications, unreadCount });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = notificationAnnouncementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid notification payload' },
        { status: 400 }
      );
    }

    const notification = await prisma.notification.create({
      data: {
        type: parsed.data.type,
        title: parsed.data.title,
        message: parsed.data.message,
        href: '/notifications',
      },
    });

    await logActivity({
      action: 'ANNOUNCEMENT_POSTED',
      entityType: 'NOTIFICATION',
      entityId: notification.id,
      entityLabel: notification.title,
      details: notification.message,
    });

    return NextResponse.json({ notification }, { status: 201 });
  } catch (err) {
    console.error('POST /api/notifications error:', err);
    return NextResponse.json({ error: 'Failed to create notification' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const now = new Date();

    if (body.markAll) {
      await prisma.notification.updateMany({
        where: { isRead: false },
        data: { isRead: true, readAt: now },
      });
      return NextResponse.json({ success: true });
    }

    if (body.id) {
      await prisma.notification.update({
        where: { id: String(body.id) },
        data: { isRead: body.isRead !== false, readAt: body.isRead !== false ? now : null },
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Specify id or markAll' }, { status: 400 });
  } catch (err) {
    console.error('PATCH /api/notifications error:', err);
    return NextResponse.json({ error: 'Failed to update notification' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Missing notification id' }, { status: 400 });
  }
  await prisma.notification.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ success: true });
}
