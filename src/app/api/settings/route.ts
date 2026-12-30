import { NextRequest, NextResponse } from 'next/server';
import { ensureCompanySettings, invalidateCompanySettingsCache, prisma } from '@/lib/prisma';
import { companySettingsSchema } from '@/lib/validations';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function GET() {
  const company = await ensureCompanySettings();
  return NextResponse.json({ company });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const current = await ensureCompanySettings();

    const parsed = companySettingsSchema.safeParse({
      name: body.name ?? current.name,
      shortCode: body.shortCode ?? current.shortCode,
      logoUrl: body.logoUrl !== undefined ? body.logoUrl : current.logoUrl,
      address: body.address !== undefined ? body.address : current.address,
      city: body.city !== undefined ? body.city : current.city,
      country: body.country !== undefined ? body.country : current.country,
      phone: body.phone !== undefined ? body.phone : current.phone,
      email: body.email !== undefined ? body.email : current.email,
      website: body.website !== undefined ? body.website : current.website,
      currency: body.currency ?? current.currency,
      timezone: body.timezone ?? current.timezone,
      dateFormat: body.dateFormat ?? current.dateFormat,
      timeFormat: body.timeFormat ?? current.timeFormat,
      notificationPrefs: body.notificationPrefs ?? current.notificationPrefs,
      profileName: body.profileName ?? current.profileName,
      profileEmail: body.profileEmail ?? current.profileEmail,
      profilePhone: body.profilePhone ?? current.profilePhone,
      profileAvatarUrl:
        body.profileAvatarUrl !== undefined
          ? body.profileAvatarUrl
          : current.profileAvatarUrl,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid settings' },
        { status: 400 }
      );
    }

    const updated = await prisma.company.update({
      where: { id: current.id },
      data: parsed.data,
    });
    invalidateCompanySettingsCache();

    await logActivity({
      action: 'SETTINGS_UPDATED',
      entityType: 'COMPANY',
      entityId: updated.id,
      entityLabel: updated.name,
      details: `Updated workspace settings (currency: ${updated.currency}, timezone: ${updated.timezone}).`,
    });

    return NextResponse.json({ company: updated });
  } catch (err) {
    console.error('PATCH /api/settings error:', err);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}
