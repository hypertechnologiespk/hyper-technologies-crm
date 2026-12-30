import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseCsv } from '@/lib/csv';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const csvText = String(body.csvText || '');
    const rows = parseCsv(csvText);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'CSV file must contain a header row and at least one customer record.' },
        { status: 400 }
      );
    }

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    let count = await prisma.customer.count();

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const fullName = r['full name'] || r['fullname'] || r['name'] || '';
      if (fullName.trim().length < 2) {
        skipped += 1;
        errors.push(`Row ${i + 2}: missing Full Name`);
        continue;
      }

      const email = (r['email'] || r['email address'] || '').trim() || null;
      if (email) {
        const existing = await prisma.customer.findFirst({
          where: { email, deletedAt: null },
        });
        if (existing) {
          skipped += 1;
          continue;
        }
      }

      count += 1;
      const customerCode = `CUS-${1001 + count}`;

      await prisma.customer.create({
        data: {
          customerCode,
          fullName: fullName.trim(),
          companyName: (r['company'] || r['company name'] || '').trim() || null,
          email,
          phone: (r['phone'] || r['phone number'] || '').trim() || null,
          altPhone: (r['alt phone'] || r['alternative phone'] || '').trim() || null,
          address: (r['address'] || '').trim() || null,
          city: (r['city'] || '').trim() || null,
          country: (r['country'] || 'Pakistan').trim() || 'Pakistan',
          category: (r['category'] || 'Enterprise').trim() || 'Enterprise',
          status: 'ACTIVE',
          source: (r['source'] || 'CSV Import').trim() || 'CSV Import',
          notes: (r['notes'] || '').trim() || null,
        },
      });
      imported += 1;
    }

    if (imported > 0) {
      await logActivity({
        action: 'CUSTOMERS_CSV_IMPORTED',
        entityType: 'CUSTOMER',
        entityLabel: `CSV Import (${imported} rows)`,
        details: `Imported ${imported} customer(s); skipped ${skipped}.`,
      });
    }

    return NextResponse.json({ imported, skipped, errors });
  } catch (err) {
    console.error('POST /api/customers/import error:', err);
    return NextResponse.json({ error: 'CSV import failed' }, { status: 500 });
  }
}
