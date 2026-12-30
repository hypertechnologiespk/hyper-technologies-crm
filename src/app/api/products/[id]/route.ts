import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { productSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const existing = await prisma.product.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const parsed = productSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const updated = await prisma.product.update({
      where: { id: params.id },
      data: {
        ...(parsed.data.sku !== undefined && { sku: parsed.data.sku.toUpperCase() }),
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && { description: parsed.data.description || null }),
        ...(parsed.data.category !== undefined && { category: parsed.data.category }),
        ...(parsed.data.price !== undefined && { price: parsed.data.price }),
        ...(parsed.data.taxPercent !== undefined && { taxPercent: parsed.data.taxPercent }),
        ...(parsed.data.status !== undefined && { status: parsed.data.status }),
      },
    });

    await logActivity({
      action: 'PRODUCT_UPDATED',
      entityType: 'PRODUCT',
      entityId: updated.id,
      entityLabel: `${updated.sku} — ${updated.name}`,
      details: `Updated pricing/details (PKR ${updated.price.toLocaleString()}, tax ${updated.taxPercent}%).`,
    });

    return NextResponse.json({ product: updated });
  } catch (err) {
    console.error('PATCH /api/products/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update product' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const existing = await prisma.product.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  await prisma.product.update({
    where: { id: params.id },
    data: { deletedAt: new Date(), status: 'INACTIVE' },
  });

  await logActivity({
    action: 'PRODUCT_DELETED',
    entityType: 'PRODUCT',
    entityId: existing.id,
    entityLabel: `${existing.sku} — ${existing.name}`,
    details: 'Archived product/service from catalog.',
  });

  return NextResponse.json({ success: true });
}
