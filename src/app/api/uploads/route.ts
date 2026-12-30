import { NextRequest, NextResponse } from 'next/server';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'application/pdf',
  'text/csv',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const entityType = String(formData.get('entityType') || 'GENERAL').toUpperCase();
    const entityId = String(formData.get('entityId') || 'workspace');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File exceeds 5MB limit' }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: `Unsupported file type (${file.type || 'unknown'})` },
        { status: 400 }
      );
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const uniqueName = `${Date.now()}-${safeName}`;
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadsDir, { recursive: true });

    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(uploadsDir, uniqueName), buffer);

    const publicUrl = `/uploads/${uniqueName}`;
    const attachment = await prisma.attachment.create({
      data: {
        entityType,
        entityId,
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
        storagePath: publicUrl,
      },
    });

    await logActivity({
      action: 'FILE_UPLOADED',
      entityType,
      entityId,
      entityLabel: file.name,
      details: `Uploaded attachment (${Math.round(file.size / 1024)} KB).`,
    });

    return NextResponse.json({ url: publicUrl, attachment }, { status: 201 });
  } catch (err) {
    console.error('POST /api/uploads error:', err);
    return NextResponse.json({ error: 'File upload failed' }, { status: 500 });
  }
}
