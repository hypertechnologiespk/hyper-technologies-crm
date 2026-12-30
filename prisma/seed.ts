import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_STAGES = [
  { key: 'new_opportunity', name: 'New Opportunity', order: 1, defaultProbability: 10, color: '#64748B', isWon: false, isLost: false },
  { key: 'contacted', name: 'Contacted', order: 2, defaultProbability: 25, color: '#0284C7', isWon: false, isLost: false },
  { key: 'qualified', name: 'Qualified', order: 3, defaultProbability: 45, color: '#2563EB', isWon: false, isLost: false },
  { key: 'proposal', name: 'Proposal', order: 4, defaultProbability: 65, color: '#7C3AED', isWon: false, isLost: false },
  { key: 'negotiation', name: 'Negotiation', order: 5, defaultProbability: 85, color: '#D97706', isWon: false, isLost: false },
  { key: 'won', name: 'Won', order: 6, defaultProbability: 100, color: '#059669', isWon: true, isLost: false },
  { key: 'lost', name: 'Lost', order: 7, defaultProbability: 0, color: '#DC2626', isWon: false, isLost: true },
];

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function monthsAgo(months: number, day = 12): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(Math.min(day, 28));
  return d;
}

async function main() {
  console.log('Seeding Hyper Technologies PK CRM database...');

  // 1. Ensure default Company record
  const existingCompany = await prisma.company.findFirst();
  if (!existingCompany) {
    await prisma.company.create({
      data: {
        name: 'Hyper Technologies PK',
        shortCode: 'HT',
        address: 'Suite 402, Techno City Corporate Tower, I.I. Chundrigar Road',
        city: 'Karachi',
        country: 'Pakistan',
        phone: '+92 21 3589 4410',
        email: 'crm@hypertechnologiespk.com',
        website: 'https://hypertechnologiespk.com',
        currency: 'PKR',
        timezone: 'Asia/Karachi',
        dateFormat: 'DD MMM YYYY',
        timeFormat: '12h',
        profileName: 'Kasim Malik',
        profileEmail: 'kasim@hypertechnologiespk.com',
        profilePhone: '+92 300 8210455',
      },
    });
  }

  // 2. Ensure all 7 Pipeline Stages
  const stageMap: Record<string, string> = {};
  for (const s of DEFAULT_STAGES) {
    const stage = await prisma.pipelineStage.upsert({
      where: { key: s.key },
      update: {
        name: s.name,
        order: s.order,
        defaultProbability: s.defaultProbability,
        color: s.color,
        isWon: s.isWon,
        isLost: s.isLost,
      },
      create: s,
    });
    stageMap[s.key] = stage.id;
  }

  // Skip operational data seeding if employees already exist (idempotent)
  const existingEmployeeCount = await prisma.employee.count();
  if (existingEmployeeCount > 0) {
    console.log('Operational records already exist; keeping current data intact.');
    return;
  }

  // 3. Employees (CRM business roster — NO login accounts)
  const employees = await Promise.all([
    prisma.employee.create({
      data: {
        employeeCode: 'EMP-001',
        fullName: 'Bilal Siddiqui',
        email: 'bilal.siddiqui@hypertechnologiespk.com',
        phone: '+92 300 2145901',
        department: 'Enterprise Sales',
        position: 'Head of Sales',
        roleLabel: 'Sales Manager',
        joiningDate: monthsAgo(18, 4),
        status: 'ACTIVE',
      },
    }),
    prisma.employee.create({
      data: {
        employeeCode: 'EMP-002',
        fullName: 'Ayesha Kamran',
        email: 'ayesha.kamran@hypertechnologiespk.com',
        phone: '+92 321 9043211',
        department: 'Enterprise Sales',
        position: 'Senior Account Executive',
        roleLabel: 'Sales Representative',
        joiningDate: monthsAgo(14, 10),
        status: 'ACTIVE',
      },
    }),
    prisma.employee.create({
      data: {
        employeeCode: 'EMP-003',
        fullName: 'Hamza Tariq',
        email: 'hamza.tariq@hypertechnologiespk.com',
        phone: '+92 333 4821904',
        department: 'Commercial Sales',
        position: 'Account Executive',
        roleLabel: 'Sales Representative',
        joiningDate: monthsAgo(11, 15),
        status: 'ACTIVE',
      },
    }),
    prisma.employee.create({
      data: {
        employeeCode: 'EMP-004',
        fullName: 'Sana Farooq',
        email: 'sana.farooq@hypertechnologiespk.com',
        phone: '+92 301 7742810',
        department: 'Finance & Billing',
        position: 'Commercial Billing Lead',
        roleLabel: 'Admin',
        joiningDate: monthsAgo(16, 2),
        status: 'ACTIVE',
      },
    }),
    prisma.employee.create({
      data: {
        employeeCode: 'EMP-005',
        fullName: 'Usman Raza',
        email: 'usman.raza@hypertechnologiespk.com',
        phone: '+92 345 6190421',
        department: 'Customer Success',
        position: 'Implementation Specialist',
        roleLabel: 'Employee',
        joiningDate: monthsAgo(8, 20),
        status: 'ACTIVE',
      },
    }),
  ]);

  const [bilal, ayesha, hamza, sana, usman] = employees;

  // 4. Products & Services
  const products = await Promise.all([
    prisma.product.create({
      data: {
        sku: 'HT-ERP-001',
        name: 'Enterprise Cloud ERP License (Annual)',
        description: 'Full multi-branch ERP suite with reporting, inventory, and financials.',
        category: 'SaaS Subscriptions',
        price: 850000,
        taxPercent: 13,
        status: 'ACTIVE',
      },
    }),
    prisma.product.create({
      data: {
        sku: 'HT-WEB-002',
        name: 'Custom Web Application Engineering',
        description: 'End-to-end Next.js & cloud engineering delivery package.',
        category: 'Software Development',
        price: 1200000,
        taxPercent: 13,
        status: 'ACTIVE',
      },
    }),
    prisma.product.create({
      data: {
        sku: 'HT-MOB-003',
        name: 'Cross-Platform Mobile App Suite',
        description: 'iOS & Android field operations mobile application with offline sync.',
        category: 'Mobile Engineering',
        price: 950000,
        taxPercent: 13,
        status: 'ACTIVE',
      },
    }),
    prisma.product.create({
      data: {
        sku: 'HT-CLD-004',
        name: 'Managed Cloud Infrastructure & DevOps',
        description: 'Monthly 24/7 cloud monitoring, automated backups, and SLA uptime.',
        category: 'Cloud & Infrastructure',
        price: 185000,
        taxPercent: 13,
        status: 'ACTIVE',
      },
    }),
    prisma.product.create({
      data: {
        sku: 'HT-CON-005',
        name: 'Digital Transformation & Architecture Audit',
        description: 'Enterprise systems audit, security review, and roadmap blueprint.',
        category: 'Advisory & Consulting',
        price: 320000,
        taxPercent: 15,
        status: 'ACTIVE',
      },
    }),
  ]);

  // 5. Customers
  const customers = await Promise.all([
    prisma.customer.create({
      data: {
        customerCode: 'CUS-1001',
        fullName: 'Tariq Mahmood',
        companyName: 'Indus Structural & Civil Works',
        email: 'tariq@induscivil.com.pk',
        phone: '+92 300 8231109',
        altPhone: '+92 21 3511 0291',
        address: 'Plot 14-C, Shahrah-e-Faisal',
        city: 'Karachi',
        country: 'Pakistan',
        category: 'Enterprise',
        status: 'VIP',
        assignedEmployeeId: ayesha.id,
        source: 'Referral',
        notes: 'Flagship construction enterprise account; quarterly executive reviews.',
        createdAt: monthsAgo(5, 8),
      },
    }),
    prisma.customer.create({
      data: {
        customerCode: 'CUS-1002',
        fullName: 'Nadia Qureshi',
        companyName: 'Crescent Logistics & Freight',
        email: 'nadia@crescentfreight.pk',
        phone: '+92 321 4458901',
        address: '92-B Gulberg III Main Boulevard',
        city: 'Lahore',
        country: 'Pakistan',
        category: 'Enterprise',
        status: 'ACTIVE',
        assignedEmployeeId: bilal.id,
        source: 'LinkedIn',
        notes: 'Deploying fleet & warehouse analytics across 4 regional hubs.',
        createdAt: monthsAgo(4, 14),
      },
    }),
    prisma.customer.create({
      data: {
        customerCode: 'CUS-1003',
        fullName: 'Faisal Nadeem',
        companyName: 'Margalla Pharma Distributors',
        email: 'faisal@margallapharma.pk',
        phone: '+92 333 5120987',
        address: 'Blue Area, Jinnah Avenue Sector F-6',
        city: 'Islamabad',
        country: 'Pakistan',
        category: 'Mid-Market',
        status: 'ACTIVE',
        assignedEmployeeId: hamza.id,
        source: 'Website',
        notes: 'Interested in automated invoicing & field sales mobile app.',
        createdAt: monthsAgo(3, 6),
      },
    }),
    prisma.customer.create({
      data: {
        customerCode: 'CUS-1004',
        fullName: 'Zainab Aftab',
        companyName: 'Al-Noor Textile Mills',
        email: 'zainab@alnoortextiles.com.pk',
        phone: '+92 300 6621840',
        address: 'Industrial Estate Phase II, Sargodha Road',
        city: 'Faisalabad',
        country: 'Pakistan',
        category: 'Enterprise',
        status: 'ACTIVE',
        assignedEmployeeId: ayesha.id,
        source: 'Event',
        notes: 'Evaluating cloud migration for export order tracking.',
        createdAt: monthsAgo(2, 19),
      },
    }),
    prisma.customer.create({
      data: {
        customerCode: 'CUS-1005',
        fullName: 'Kamran Javed',
        companyName: 'Metro Retail Holdings',
        email: 'kamran@metroretail.pk',
        phone: '+92 322 7810234',
        address: 'Clifton Block 4, Commercial Zone',
        city: 'Karachi',
        country: 'Pakistan',
        category: 'Mid-Market',
        status: 'ACTIVE',
        assignedEmployeeId: hamza.id,
        source: 'Partner',
        notes: 'Multi-store POS & centralized CRM integration.',
        createdAt: monthsAgo(0, 5),
      },
    }),
    prisma.customer.create({
      data: {
        customerCode: 'CUS-1006',
        fullName: 'Salman Waheed',
        companyName: 'Khyber Energy Engineering',
        email: 'salman@khyberenergy.pk',
        phone: '+92 315 9034112',
        address: 'University Town, Ring Road',
        city: 'Peshawar',
        country: 'Pakistan',
        category: 'SMB',
        status: 'AT_RISK',
        assignedEmployeeId: bilal.id,
        source: 'Website',
        notes: 'Needs quarterly optimization check-in before annual renewal.',
        createdAt: monthsAgo(0, 2),
      },
    }),
  ]);

  const [indus, crescent, margalla, alnoor, metro, khyber] = customers;

  // Customer notes
  await prisma.customerNote.createMany({
    data: [
      {
        customerId: indus.id,
        authorEmployeeId: ayesha.id,
        content: 'Completed Phase 1 ERP rollout across 6 active construction sites. Client requested Phase 2 mobile attendance add-on.',
        createdAt: daysFromNow(-6),
      },
      {
        customerId: crescent.id,
        authorEmployeeId: bilal.id,
        content: 'Technical discovery workshop concluded with CTO. Approved architecture blueprint for Lahore & Karachi depots.',
        createdAt: daysFromNow(-4),
      },
      {
        customerId: margalla.id,
        authorEmployeeId: hamza.id,
        content: 'Shared revised pricing schedule for 45 field rep licenses with 13% provincial sales tax itemized.',
        createdAt: daysFromNow(-2),
      },
    ],
  });

  // 6. Leads
  const leads = await Promise.all([
    prisma.lead.create({
      data: {
        leadCode: 'LD-2001',
        fullName: 'Omer Farooq',
        company: 'Apex Steel & Foundry',
        email: 'omer@apexsteel.pk',
        phone: '+92 300 4129876',
        source: 'Website',
        interestedService: 'Enterprise Cloud ERP License',
        estimatedBudget: 1450000,
        ownerId: ayesha.id,
        priority: 'HIGH',
        status: 'QUALIFIED',
        notes: 'Looking to replace legacy desktop accounting + order tracking.',
        nextFollowUpDate: daysFromNow(1),
        createdAt: daysFromNow(-12),
      },
    }),
    prisma.lead.create({
      data: {
        leadCode: 'LD-2002',
        fullName: 'Hina Mansoor',
        company: 'Horizon Healthcare Clinics',
        email: 'hina@horizonclinics.pk',
        phone: '+92 321 8872310',
        source: 'LinkedIn',
        interestedService: 'Custom Web Application Engineering',
        estimatedBudget: 1800000,
        ownerId: bilal.id,
        priority: 'URGENT',
        status: 'PROPOSAL_SENT',
        notes: 'Proposal submitted for 5-branch patient & billing portal.',
        nextFollowUpDate: daysFromNow(2),
        createdAt: daysFromNow(-9),
      },
    }),
    prisma.lead.create({
      data: {
        leadCode: 'LD-2003',
        fullName: 'Waqas Ahmed',
        company: 'PakGrid Solar Systems',
        email: 'waqas@pakgridsolar.com',
        phone: '+92 334 6521908',
        source: 'Referral',
        interestedService: 'Cross-Platform Mobile App Suite',
        estimatedBudget: 950000,
        ownerId: hamza.id,
        priority: 'HIGH',
        status: 'NEGOTIATION',
        notes: 'Negotiating milestone billing split (40/30/30).',
        nextFollowUpDate: daysFromNow(0),
        createdAt: daysFromNow(-18),
      },
    }),
    prisma.lead.create({
      data: {
        leadCode: 'LD-2004',
        fullName: 'Mariam Sohail',
        company: 'Saffron Foods International',
        email: 'mariam@saffronfoods.pk',
        phone: '+92 302 5541920',
        source: 'Event',
        interestedService: 'Managed Cloud Infrastructure',
        estimatedBudget: 620000,
        ownerId: hamza.id,
        priority: 'MEDIUM',
        status: 'CONTACTED',
        notes: 'Met at ITCN Asia Karachi booth; demo scheduled.',
        nextFollowUpDate: daysFromNow(4),
        createdAt: daysFromNow(-5),
      },
    }),
    prisma.lead.create({
      data: {
        leadCode: 'LD-2005',
        fullName: 'Danish Iqbal',
        company: 'Frontier Cargo Movers',
        email: 'danish@frontiercargo.pk',
        phone: '+92 313 2219084',
        source: 'Cold Call',
        interestedService: 'Digital Transformation Audit',
        estimatedBudget: 420000,
        ownerId: ayesha.id,
        priority: 'LOW',
        status: 'NEW',
        notes: 'Initial qualification call required.',
        nextFollowUpDate: daysFromNow(3),
        createdAt: daysFromNow(-2),
      },
    }),
    prisma.lead.create({
      data: {
        leadCode: 'LD-2006',
        fullName: 'Kamran Javed',
        company: 'Metro Retail Holdings',
        email: 'kamran@metroretail.pk',
        phone: '+92 322 7810234',
        source: 'Partner',
        interestedService: 'Enterprise Cloud ERP License',
        estimatedBudget: 1100000,
        ownerId: hamza.id,
        priority: 'HIGH',
        status: 'CONVERTED',
        convertedCustomerId: metro.id,
        convertedAt: daysFromNow(-14),
        createdAt: daysFromNow(-30),
      },
    }),
  ]);

  // 7. Deals across pipeline stages
  const deals = await Promise.all([
    prisma.deal.create({
      data: {
        dealCode: 'DL-3001',
        title: 'Indus Civil — Multi-Site Mobile Field Suite',
        customerId: indus.id,
        stageId: stageMap['won'],
        assignedEmployeeId: ayesha.id,
        expectedRevenue: 2150000,
        currency: 'PKR',
        probability: 100,
        closingDate: monthsAgo(1, 22),
        status: 'WON',
        notes: 'Signed annual contract + mobile site reporting module.',
        createdAt: monthsAgo(3, 5),
      },
    }),
    prisma.deal.create({
      data: {
        dealCode: 'DL-3002',
        title: 'Crescent Freight — Fleet Analytics Platform',
        customerId: crescent.id,
        stageId: stageMap['negotiation'],
        assignedEmployeeId: bilal.id,
        expectedRevenue: 2800000,
        currency: 'PKR',
        probability: 85,
        closingDate: daysFromNow(10),
        status: 'OPEN',
        notes: 'Legal reviewing SLA clauses; technical scope approved.',
        createdAt: monthsAgo(1, 10),
      },
    }),
    prisma.deal.create({
      data: {
        dealCode: 'DL-3003',
        title: 'Margalla Pharma — Field Sales CRM Rollout',
        customerId: margalla.id,
        stageId: stageMap['proposal'],
        assignedEmployeeId: hamza.id,
        expectedRevenue: 1350000,
        currency: 'PKR',
        probability: 65,
        closingDate: daysFromNow(18),
        status: 'OPEN',
        notes: 'Commercial proposal sent with annual support discount.',
        createdAt: daysFromNow(-20),
      },
    }),
    prisma.deal.create({
      data: {
        dealCode: 'DL-3004',
        title: 'Al-Noor Textiles — Cloud Infrastructure Migration',
        customerId: alnoor.id,
        stageId: stageMap['qualified'],
        assignedEmployeeId: ayesha.id,
        expectedRevenue: 1650000,
        currency: 'PKR',
        probability: 45,
        closingDate: daysFromNow(28),
        status: 'OPEN',
        notes: 'Architecture workshop scheduled with Faisalabad IT team.',
        createdAt: daysFromNow(-14),
      },
    }),
    prisma.deal.create({
      data: {
        dealCode: 'DL-3005',
        title: 'Horizon Clinics — Patient Billing Portal',
        leadId: leads[1].id,
        stageId: stageMap['contacted'],
        assignedEmployeeId: bilal.id,
        expectedRevenue: 1800000,
        currency: 'PKR',
        probability: 25,
        closingDate: daysFromNow(35),
        status: 'OPEN',
        notes: 'Discovery call completed; preparing technical scope deck.',
        createdAt: daysFromNow(-8),
      },
    }),
    prisma.deal.create({
      data: {
        dealCode: 'DL-3006',
        title: 'Metro Retail — Enterprise ERP Deployment',
        customerId: metro.id,
        stageId: stageMap['won'],
        assignedEmployeeId: hamza.id,
        expectedRevenue: 1180000,
        currency: 'PKR',
        probability: 100,
        closingDate: daysFromNow(-5),
        status: 'WON',
        notes: 'Closed won; onboarding kickoff underway.',
        createdAt: monthsAgo(1, 4),
      },
    }),
    prisma.deal.create({
      data: {
        dealCode: 'DL-3007',
        title: 'Apex Steel — Factory Inventory Automation',
        leadId: leads[0].id,
        stageId: stageMap['new_opportunity'],
        assignedEmployeeId: ayesha.id,
        expectedRevenue: 1450000,
        currency: 'PKR',
        probability: 10,
        closingDate: daysFromNow(45),
        status: 'OPEN',
        notes: 'Inbound enterprise inquiry from website.',
        createdAt: daysFromNow(-4),
      },
    }),
  ]);

  // 8. Invoices & Payments (real financial history across recent months)
  const inv1 = await prisma.invoice.create({
    data: {
      invoiceNumber: 'INV-2026-001',
      customerId: indus.id,
      dealId: deals[0].id,
      currency: 'PKR',
      invoiceDate: monthsAgo(3, 15),
      dueDate: monthsAgo(2, 15),
      subtotal: 1200000,
      discountAmount: 50000,
      taxAmount: 149500,
      totalAmount: 1299500,
      paidAmount: 1299500,
      balanceDue: 0,
      paymentStatus: 'PAID',
      notes: 'Milestone 1 — Custom Web & ERP Architecture Delivery.',
      items: {
        create: [
          {
            productId: products[1].id,
            description: 'Custom Web Application Engineering',
            quantity: 1,
            unitPrice: 1200000,
            taxPercent: 13,
            lineTotal: 1356000,
          },
        ],
      },
      payments: {
        create: [
          {
            amount: 1299500,
            currency: 'PKR',
            paymentDate: monthsAgo(3, 25),
            method: 'BANK_TRANSFER',
            reference: 'IBFT-HBL-982341',
            recordedById: sana.id,
          },
        ],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      invoiceNumber: 'INV-2026-002',
      customerId: crescent.id,
      currency: 'PKR',
      invoiceDate: monthsAgo(2, 10),
      dueDate: monthsAgo(1, 10),
      subtotal: 1035000,
      discountAmount: 0,
      taxAmount: 134550,
      totalAmount: 1169550,
      paidAmount: 1169550,
      balanceDue: 0,
      paymentStatus: 'PAID',
      notes: 'Enterprise Cloud ERP License + Managed Cloud Q1.',
      items: {
        create: [
          {
            productId: products[0].id,
            description: 'Enterprise Cloud ERP License (Annual)',
            quantity: 1,
            unitPrice: 850000,
            taxPercent: 13,
            lineTotal: 960500,
          },
          {
            productId: products[3].id,
            description: 'Managed Cloud Infrastructure & DevOps',
            quantity: 1,
            unitPrice: 185000,
            taxPercent: 13,
            lineTotal: 209050,
          },
        ],
      },
      payments: {
        create: [
          {
            amount: 1169550,
            currency: 'PKR',
            paymentDate: monthsAgo(2, 20),
            method: 'BANK_TRANSFER',
            reference: 'RTGS-MEEZAN-44109',
            recordedById: sana.id,
          },
        ],
      },
    },
  });

  const inv3 = await prisma.invoice.create({
    data: {
      invoiceNumber: 'INV-2026-003',
      customerId: metro.id,
      dealId: deals[5].id,
      currency: 'PKR',
      invoiceDate: monthsAgo(1, 18),
      dueDate: daysFromNow(12),
      subtotal: 1035000,
      discountAmount: 35000,
      taxAmount: 130000,
      totalAmount: 1130000,
      paidAmount: 650000,
      balanceDue: 480000,
      paymentStatus: 'PARTIALLY_PAID',
      notes: 'Initial mobilization paid; remaining balance due upon UAT sign-off.',
      items: {
        create: [
          {
            productId: products[0].id,
            description: 'Enterprise Cloud ERP License (Annual)',
            quantity: 1,
            unitPrice: 850000,
            taxPercent: 13,
            lineTotal: 960500,
          },
          {
            productId: products[3].id,
            description: 'Managed Cloud Infrastructure & DevOps',
            quantity: 1,
            unitPrice: 185000,
            taxPercent: 13,
            lineTotal: 209050,
          },
        ],
      },
      payments: {
        create: [
          {
            amount: 650000,
            currency: 'PKR',
            paymentDate: monthsAgo(1, 24),
            method: 'BANK_TRANSFER',
            reference: 'IBFT-UBL-77210',
            recordedById: sana.id,
          },
        ],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      invoiceNumber: 'INV-2026-004',
      customerId: khyber.id,
      currency: 'PKR',
      invoiceDate: daysFromNow(-42),
      dueDate: daysFromNow(-10),
      subtotal: 320000,
      discountAmount: 0,
      taxAmount: 48000,
      totalAmount: 368000,
      paidAmount: 0,
      balanceDue: 368000,
      paymentStatus: 'OVERDUE',
      notes: 'Digital Transformation & Architecture Audit — payment reminder issued.',
      items: {
        create: [
          {
            productId: products[4].id,
            description: 'Digital Transformation & Architecture Audit',
            quantity: 1,
            unitPrice: 320000,
            taxPercent: 15,
            lineTotal: 368000,
          },
        ],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      invoiceNumber: 'INV-2026-005',
      customerId: indus.id,
      dealId: deals[0].id,
      currency: 'PKR',
      invoiceDate: daysFromNow(-4),
      dueDate: daysFromNow(26),
      subtotal: 950000,
      discountAmount: 0,
      taxAmount: 123500,
      totalAmount: 1073500,
      paidAmount: 500000,
      balanceDue: 573500,
      paymentStatus: 'PARTIALLY_PAID',
      notes: 'Phase 2 Cross-Platform Mobile App Suite — 50% advance received.',
      items: {
        create: [
          {
            productId: products[2].id,
            description: 'Cross-Platform Mobile App Suite',
            quantity: 1,
            unitPrice: 950000,
            taxPercent: 13,
            lineTotal: 1073500,
          },
        ],
      },
      payments: {
        create: [
          {
            amount: 500000,
            currency: 'PKR',
            paymentDate: daysFromNow(-2),
            method: 'BANK_TRANSFER',
            reference: 'IBFT-HBL-104829',
            recordedById: sana.id,
          },
        ],
      },
    },
  });

  // 9. Tasks & Follow-ups (including overdue, upcoming, and completed)
  await prisma.task.createMany({
    data: [
      {
        title: 'Finalize SLA redlines with Crescent Freight legal team',
        description: 'Review uptime clauses and finalize sign-off for PKR 2.8M fleet deal.',
        assignedEmployeeId: bilal.id,
        customerId: crescent.id,
        dealId: deals[1].id,
        priority: 'URGENT',
        dueDate: daysFromNow(1),
        reminderAt: daysFromNow(1),
        status: 'IN_PROGRESS',
      },
      {
        title: 'Follow up on overdue invoice INV-2026-004 (Khyber Energy)',
        description: 'Call finance controller and resend PDF statement.',
        assignedEmployeeId: sana.id,
        customerId: khyber.id,
        priority: 'HIGH',
        dueDate: daysFromNow(-2),
        status: 'OVERDUE',
      },
      {
        title: 'Conduct Apex Steel technical ERP demo',
        description: 'Walk through BOQ, warehouse, and multi-branch invoicing flows.',
        assignedEmployeeId: ayesha.id,
        leadId: leads[0].id,
        dealId: deals[6].id,
        priority: 'HIGH',
        dueDate: daysFromNow(2),
        reminderAt: daysFromNow(2),
        status: 'PENDING',
      },
      {
        title: 'Send revised payment schedule to PakGrid Solar',
        description: 'Share 40/30/30 milestone split proposal PDF.',
        assignedEmployeeId: hamza.id,
        leadId: leads[2].id,
        priority: 'MEDIUM',
        dueDate: daysFromNow(-1),
        status: 'OVERDUE',
      },
      {
        title: 'Complete Metro Retail UAT onboarding checklist',
        description: 'Verify SKU catalog import and training completion with store leads.',
        assignedEmployeeId: usman.id,
        customerId: metro.id,
        dealId: deals[5].id,
        priority: 'MEDIUM',
        dueDate: daysFromNow(4),
        status: 'IN_PROGRESS',
      },
      {
        title: 'Deliver Q3 executive health review for Indus Structural',
        description: 'Completed quarterly review and captured Phase 2 expansion requirements.',
        assignedEmployeeId: ayesha.id,
        customerId: indus.id,
        priority: 'LOW',
        dueDate: daysFromNow(-5),
        status: 'COMPLETED',
        completedAt: daysFromNow(-5),
      },
    ],
  });

  // 10. Notifications
  await prisma.notification.createMany({
    data: [
      {
        type: 'PAYMENT_RECEIVED',
        title: 'Payment Recorded — INV-2026-005',
        message: 'PKR 500,000 received from Indus Structural & Civil Works via Bank Transfer.',
        entityType: 'INVOICE',
        entityId: inv1.id,
        href: '/invoices',
        recipientEmployeeId: sana.id,
        isRead: false,
        createdAt: daysFromNow(-2),
      },
      {
        type: 'INVOICE_DUE',
        title: 'Overdue Invoice Alert — INV-2026-004',
        message: 'Khyber Energy Engineering invoice of PKR 368,000 is 10 days past due.',
        entityType: 'INVOICE',
        href: '/invoices',
        recipientEmployeeId: bilal.id,
        isRead: false,
        createdAt: daysFromNow(-1),
      },
      {
        type: 'LEAD_ASSIGNED',
        title: 'New High-Priority Lead Assigned',
        message: 'Horizon Healthcare Clinics (PKR 1,800,000 est.) assigned to Bilal Siddiqui.',
        entityType: 'LEAD',
        entityId: leads[1].id,
        href: '/leads',
        recipientEmployeeId: bilal.id,
        isRead: false,
        createdAt: daysFromNow(-1),
      },
      {
        type: 'TASK_OVERDUE',
        title: '2 Overdue Tasks Require Attention',
        message: 'Invoice follow-up for Khyber Energy and PakGrid milestone schedule are past due.',
        entityType: 'TASK',
        href: '/tasks',
        isRead: false,
        createdAt: daysFromNow(0),
      },
      {
        type: 'DEAL_UPDATE',
        title: 'Deal Closed Won — Metro Retail Holdings',
        message: 'Hamza Tariq closed DL-3006 (PKR 1,180,000) in the Won stage.',
        entityType: 'DEAL',
        entityId: deals[5].id,
        href: '/pipeline',
        isRead: true,
        readAt: daysFromNow(-3),
        createdAt: daysFromNow(-5),
      },
    ],
  });

  // 11. Activity Audit Log
  await prisma.activity.createMany({
    data: [
      {
        actorEmployeeId: sana.id,
        action: 'PAYMENT_RECORDED',
        entityType: 'INVOICE',
        entityId: inv3.id,
        entityLabel: 'INV-2026-005',
        details: 'Recorded PKR 500,000 bank transfer (IBFT-HBL-104829) for Indus Structural & Civil Works.',
        createdAt: daysFromNow(-2),
      },
      {
        actorEmployeeId: hamza.id,
        action: 'DEAL_WON',
        entityType: 'DEAL',
        entityId: deals[5].id,
        entityLabel: 'DL-3006 — Metro Retail ERP',
        details: 'Moved deal to Won stage with expected revenue PKR 1,180,000.',
        createdAt: daysFromNow(-5),
      },
      {
        actorEmployeeId: bilal.id,
        action: 'DEAL_STAGE_CHANGED',
        entityType: 'DEAL',
        entityId: deals[1].id,
        entityLabel: 'DL-3002 — Crescent Freight Analytics',
        details: 'Advanced stage from Proposal to Negotiation (85% probability).',
        createdAt: daysFromNow(-4),
      },
      {
        actorEmployeeId: ayesha.id,
        action: 'LEAD_CREATED',
        entityType: 'LEAD',
        entityId: leads[0].id,
        entityLabel: 'LD-2001 — Apex Steel & Foundry',
        details: 'Registered new enterprise lead from Website (est. PKR 1,450,000).',
        createdAt: daysFromNow(-6),
      },
      {
        actorEmployeeId: hamza.id,
        action: 'LEAD_CONVERTED',
        entityType: 'CUSTOMER',
        entityId: metro.id,
        entityLabel: 'CUS-1005 — Metro Retail Holdings',
        details: 'Converted lead LD-2006 into active customer profile.',
        createdAt: daysFromNow(-14),
      },
    ],
  });

  console.log('Seed completed cleanly.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
