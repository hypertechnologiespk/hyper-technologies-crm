import { NextRequest, NextResponse } from 'next/server';
import { ensurePipelineStages, prisma } from '@/lib/prisma';
import { createNotification, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json().catch(() => ({}));
    const createDeal = body.createDeal !== false;

    const lead = await prisma.lead.findFirst({
      where: { id: params.id, deletedAt: null },
    });
    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }
    if (lead.convertedCustomerId) {
      return NextResponse.json(
        { error: 'Lead has already been converted into a customer.' },
        { status: 409 }
      );
    }

    const stages = await ensurePipelineStages();
    const targetStage = stages.find((s) => s.key === 'qualified') ?? stages[0];

    const result = await prisma.$transaction(async (tx) => {
      const custCount = await tx.customer.count();
      const customerCode = `CUS-${1001 + custCount}`;

      const customer = await tx.customer.create({
        data: {
          customerCode,
          fullName: lead.fullName,
          companyName: lead.company || null,
          email: lead.email || null,
          phone: lead.phone || null,
          country: 'Pakistan',
          category: lead.estimatedBudget >= 1000000 ? 'Enterprise' : 'Mid-Market',
          status: 'ACTIVE',
          assignedEmployeeId: lead.ownerId,
          source: lead.source,
          notes: lead.notes
            ? `Converted from ${lead.leadCode}. ${lead.notes}`
            : `Converted from lead ${lead.leadCode}.`,
        },
      });

      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: 'CONVERTED',
          convertedCustomerId: customer.id,
          convertedAt: new Date(),
        },
      });

      let deal = null;
      if (createDeal && targetStage) {
        const dealCount = await tx.deal.count();
        const dealCode = `DL-${3001 + dealCount}`;
        const closingDate = new Date();
        closingDate.setDate(closingDate.getDate() + 30);

        deal = await tx.deal.create({
          data: {
            dealCode,
            title: `${lead.company || lead.fullName} — ${lead.interestedService || 'CRM Opportunity'}`,
            customerId: customer.id,
            leadId: lead.id,
            stageId: targetStage.id,
            assignedEmployeeId: lead.ownerId,
            expectedRevenue: lead.estimatedBudget || 0,
            currency: 'PKR',
            probability: targetStage.defaultProbability,
            closingDate,
            status: 'OPEN',
            notes: lead.notes || null,
          },
        });
      }

      return { customer, lead: updatedLead, deal };
    });

    await logActivity({
      actorEmployeeId: lead.ownerId,
      action: 'LEAD_CONVERTED',
      entityType: 'CUSTOMER',
      entityId: result.customer.id,
      entityLabel: `${result.customer.customerCode} — ${result.customer.fullName}`,
      details: `Converted lead ${lead.leadCode} into customer${result.deal ? ` and deal ${result.deal.dealCode}` : ''}.`,
    });

    await createNotification({
      type: 'CUSTOMER_ASSIGNED',
      title: `Lead Converted — ${result.customer.customerCode}`,
      message: `${lead.fullName} converted from ${lead.leadCode} into an active customer profile.`,
      entityType: 'CUSTOMER',
      entityId: result.customer.id,
      href: `/customers/${result.customer.id}`,
      recipientEmployeeId: lead.ownerId,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('POST /api/leads/[id]/convert error:', err);
    return NextResponse.json({ error: 'Failed to convert lead' }, { status: 500 });
  }
}
