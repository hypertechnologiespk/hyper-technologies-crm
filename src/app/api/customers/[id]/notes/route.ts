import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { customerNoteSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!customer) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    const body = await req.json();
    const parsed = customerNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Note content required' },
        { status: 400 }
      );
    }

    const note = await prisma.customerNote.create({
      data: {
        customerId: customer.id,
        authorEmployeeId: parsed.data.authorEmployeeId || null,
        content: parsed.data.content,
      },
      include: { authorEmployee: { select: { id: true, fullName: true } } },
    });

    await logActivity({
      actorEmployeeId: note.authorEmployeeId,
      action: 'CUSTOMER_NOTE_ADDED',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      entityLabel: `${customer.customerCode} — ${customer.fullName}`,
      details: parsed.data.content.slice(0, 140),
    });

    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    console.error('POST /api/customers/[id]/notes error:', err);
    return NextResponse.json({ error: 'Failed to add note' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const noteId = req.nextUrl.searchParams.get('noteId');
  if (!noteId) {
    return NextResponse.json({ error: 'Missing noteId' }, { status: 400 });
  }
  await prisma.customerNote.delete({ where: { id: noteId } }).catch(() => null);
  return NextResponse.json({ success: true });
}
