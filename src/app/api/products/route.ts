import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { productSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const category = req.nextUrl.searchParams.get('category') || '';
  const status = req.nextUrl.searchParams.get('status') || '';

  const where: Record<string, unknown> = { deletedAt: null };
  if (category && category !== 'ALL') where.category = category;
  if (status && status !== 'ALL') where.status = status;
  if (q) {
    where.OR = [
      { name: { contains: q } },
      { sku: { contains: q } },
      { description: { contains: q } },
      { category: { contains: q } },
    ];
  }

  const products = await prisma.product.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  const categories = Array.from(new Set(products.map((p) => p.category))).sort();

  return NextResponse.json({ products, categories });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = productSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const dup = await prisma.product.findUnique({ where: { sku: parsed.data.sku } });
    if (dup) {
      return NextResponse.json(
        { error: `SKU "${parsed.data.sku}" already exists.` },
        { status: 409 }
      );
    }

    const product = await prisma.product.create({
      data: {
        sku: parsed.data.sku.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description || null,
        category: parsed.data.category,
        price: parsed.data.price,
        taxPercent: parsed.data.taxPercent,
        status: parsed.data.status,
      },
    });

    await logActivity({
      action: 'PRODUCT_CREATED',
      entityType: 'PRODUCT',
      entityId: product.id,
      entityLabel: `${product.sku} — ${product.name}`,
      details: `Added offering in ${product.category} priced at PKR ${product.price.toLocaleString()}.`,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    console.error('POST /api/products error:', err);
    return NextResponse.json({ error: 'Failed to create product' }, { status: 500 });
  }
}
