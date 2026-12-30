import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const [customers, leads, deals, invoices, tasks, products, employees] =
    await Promise.all([
      prisma.customer.findMany({
        where: {
          deletedAt: null,
          OR: [
            { fullName: { contains: q } },
            { companyName: { contains: q } },
            { email: { contains: q } },
            { customerCode: { contains: q } },
            { phone: { contains: q } },
          ],
        },
        take: 5,
      }),
      prisma.lead.findMany({
        where: {
          deletedAt: null,
          OR: [
            { fullName: { contains: q } },
            { company: { contains: q } },
            { email: { contains: q } },
            { leadCode: { contains: q } },
          ],
        },
        take: 5,
      }),
      prisma.deal.findMany({
        where: {
          deletedAt: null,
          OR: [{ title: { contains: q } }, { dealCode: { contains: q } }],
        },
        include: { stage: true },
        take: 5,
      }),
      prisma.invoice.findMany({
        where: {
          deletedAt: null,
          OR: [
            { invoiceNumber: { contains: q } },
            { customer: { fullName: { contains: q } } },
            { customer: { companyName: { contains: q } } },
          ],
        },
        include: { customer: true },
        take: 5,
      }),
      prisma.task.findMany({
        where: {
          OR: [{ title: { contains: q } }, { description: { contains: q } }],
        },
        take: 4,
      }),
      prisma.product.findMany({
        where: {
          deletedAt: null,
          OR: [
            { name: { contains: q } },
            { sku: { contains: q } },
            { category: { contains: q } },
          ],
        },
        take: 4,
      }),
      prisma.employee.findMany({
        where: {
          deletedAt: null,
          OR: [
            { fullName: { contains: q } },
            { email: { contains: q } },
            { department: { contains: q } },
          ],
        },
        take: 4,
      }),
    ]);

  const results = [
    ...customers.map((c) => ({
      id: c.id,
      type: 'Customer',
      title: `${c.customerCode} — ${c.fullName}`,
      subtitle: [c.companyName, c.city, c.email].filter(Boolean).join(' • '),
      href: `/customers/${c.id}`,
    })),
    ...leads.map((l) => ({
      id: l.id,
      type: 'Lead',
      title: `${l.leadCode} — ${l.fullName}`,
      subtitle: [l.company, l.status, l.source].filter(Boolean).join(' • '),
      href: '/leads',
    })),
    ...deals.map((d) => ({
      id: d.id,
      type: 'Deal',
      title: `${d.dealCode} — ${d.title}`,
      subtitle: `${d.stage.name} • ${d.currency} ${d.expectedRevenue.toLocaleString()}`,
      href: '/deals',
    })),
    ...invoices.map((inv) => ({
      id: inv.id,
      type: 'Invoice',
      title: inv.invoiceNumber,
      subtitle: `${inv.customer.companyName || inv.customer.fullName} • ${inv.paymentStatus}`,
      href: `/invoices/${inv.id}`,
    })),
    ...tasks.map((t) => ({
      id: t.id,
      type: 'Task',
      title: t.title,
      subtitle: `${t.priority} • ${t.status}`,
      href: '/tasks',
    })),
    ...products.map((p) => ({
      id: p.id,
      type: 'Product',
      title: `${p.sku} — ${p.name}`,
      subtitle: `${p.category} • PKR ${p.price.toLocaleString()}`,
      href: '/products',
    })),
    ...employees.map((e) => ({
      id: e.id,
      type: 'Employee',
      title: `${e.employeeCode} — ${e.fullName}`,
      subtitle: `${e.position} • ${e.department}`,
      href: '/employees',
    })),
  ];

  return NextResponse.json({ results });
}
