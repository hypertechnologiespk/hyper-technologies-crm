import { prisma } from '@/lib/prisma';

export async function logActivity(params: {
  actorEmployeeId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  details?: string | null;
}) {
  try {
    await prisma.activity.create({
      data: {
        actorEmployeeId: params.actorEmployeeId || null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId || null,
        entityLabel: params.entityLabel || null,
        details: params.details || null,
      },
    });
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
}

export async function createNotification(params: {
  type:
    | 'LEAD_ASSIGNED'
    | 'CUSTOMER_ASSIGNED'
    | 'FOLLOW_UP'
    | 'TASK_OVERDUE'
    | 'DEAL_UPDATE'
    | 'INVOICE_DUE'
    | 'PAYMENT_RECEIVED'
    | 'ANNOUNCEMENT';
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  href?: string | null;
  recipientEmployeeId?: string | null;
}) {
  try {
    await prisma.notification.create({
      data: {
        type: params.type,
        title: params.title,
        message: params.message,
        entityType: params.entityType || null,
        entityId: params.entityId || null,
        href: params.href || null,
        recipientEmployeeId: params.recipientEmployeeId || null,
      },
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}
