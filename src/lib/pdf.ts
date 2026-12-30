'use client';

import { formatCurrency, formatDate } from '@/lib/format';

export interface PrintableInvoiceData {
  invoiceNumber: string;
  currency: string;
  invoiceDate: string;
  dueDate: string;
  paymentStatus: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  notes?: string | null;
  customer: {
    fullName: string;
    companyName?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxPercent: number;
    lineTotal: number;
  }>;
  company?: {
    name: string;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
  };
}

async function loadPdfModules() {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF, autoTable };
}

export async function downloadInvoicePdf(invoice: PrintableInvoiceData) {
  const { jsPDF, autoTable } = await loadPdfModules();
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const companyName = invoice.company?.name || 'Hyper Technologies PK';

  // Navy header bar
  doc.setFillColor(16, 24, 39);
  doc.rect(0, 0, 595, 92, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(companyName, 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const subline = [invoice.company?.address, invoice.company?.city, invoice.company?.country]
    .filter(Boolean)
    .join(', ');
  if (subline) doc.text(subline, 40, 58);
  const contactLine = [invoice.company?.phone, invoice.company?.email, invoice.company?.website]
    .filter(Boolean)
    .join('  •  ');
  if (contactLine) doc.text(contactLine, 40, 72);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('INVOICE', 555, 42, { align: 'right' });
  doc.setFontSize(11);
  doc.setTextColor(147, 197, 253);
  doc.text(invoice.invoiceNumber, 555, 60, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(226, 232, 240);
  doc.text(`Status: ${invoice.paymentStatus.replace('_', ' ')}`, 555, 74, { align: 'right' });

  // Billing & Invoice Metadata
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('BILL TO', 40, 122);
  doc.text('INVOICE DETAILS', 360, 122);

  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(invoice.customer.companyName || invoice.customer.fullName, 40, 139);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  let yCust = 154;
  if (invoice.customer.companyName) {
    doc.text(`Attn: ${invoice.customer.fullName}`, 40, yCust);
    yCust += 14;
  }
  if (invoice.customer.address) {
    doc.text(invoice.customer.address, 40, yCust);
    yCust += 14;
  }
  const loc = [invoice.customer.city, invoice.customer.country].filter(Boolean).join(', ');
  if (loc) {
    doc.text(loc, 40, yCust);
    yCust += 14;
  }
  if (invoice.customer.email || invoice.customer.phone) {
    doc.text(
      [invoice.customer.email, invoice.customer.phone].filter(Boolean).join(' • '),
      40,
      yCust
    );
  }

  // Right details
  doc.setFontSize(9.5);
  doc.text('Invoice Date:', 360, 139);
  doc.setTextColor(23, 32, 51);
  doc.text(formatDate(invoice.invoiceDate), 555, 139, { align: 'right' });

  doc.setTextColor(71, 85, 105);
  doc.text('Due Date:', 360, 155);
  doc.setTextColor(23, 32, 51);
  doc.text(formatDate(invoice.dueDate), 555, 155, { align: 'right' });

  doc.setTextColor(71, 85, 105);
  doc.text('Currency:', 360, 171);
  doc.setTextColor(23, 32, 51);
  doc.text(invoice.currency, 555, 171, { align: 'right' });

  // Line items table
  autoTable(doc, {
    startY: 215,
    head: [['Description', 'Qty', 'Unit Price', 'Tax %', 'Line Total']],
    body: invoice.items.map((item) => [
      item.description,
      String(item.quantity),
      formatCurrency(item.unitPrice, invoice.currency),
      `${item.taxPercent}%`,
      formatCurrency(item.lineTotal, invoice.currency),
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [16, 24, 39],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 9,
      cellPadding: 8,
      textColor: [23, 32, 51],
      lineColor: [229, 231, 235],
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 40, right: 40 },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 380) +
    20;

  // Totals summary box
  const summaryX = 355;
  const valX = 555;
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal', summaryX, finalY);
  doc.setTextColor(23, 32, 51);
  doc.text(formatCurrency(invoice.subtotal, invoice.currency), valX, finalY, { align: 'right' });

  doc.setTextColor(71, 85, 105);
  doc.text('Discount', summaryX, finalY + 18);
  doc.setTextColor(23, 32, 51);
  doc.text(`- ${formatCurrency(invoice.discountAmount, invoice.currency)}`, valX, finalY + 18, {
    align: 'right',
  });

  doc.setTextColor(71, 85, 105);
  doc.text('Tax', summaryX, finalY + 36);
  doc.setTextColor(23, 32, 51);
  doc.text(formatCurrency(invoice.taxAmount, invoice.currency), valX, finalY + 36, {
    align: 'right',
  });

  doc.setDrawColor(229, 231, 235);
  doc.line(summaryX, finalY + 46, valX, finalY + 46);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(16, 24, 39);
  doc.text('Total Amount', summaryX, finalY + 64);
  doc.text(formatCurrency(invoice.totalAmount, invoice.currency), valX, finalY + 64, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(5, 150, 105);
  doc.text('Amount Paid', summaryX, finalY + 82);
  doc.text(formatCurrency(invoice.paidAmount, invoice.currency), valX, finalY + 82, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text('Balance Due', summaryX, finalY + 100);
  doc.text(formatCurrency(invoice.balanceDue, invoice.currency), valX, finalY + 100, {
    align: 'right',
  });

  if (invoice.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('NOTES', 40, finalY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(invoice.notes, 280);
    doc.text(wrapped, 40, finalY + 15);
  }

  // Footer attribution
  doc.setDrawColor(229, 231, 235);
  doc.line(40, 795, 555, 795);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`${companyName} CRM  •  Developed by hypertechnologiespk`, 40, 812);
  doc.text(`Generated ${formatDate(new Date())}`, 555, 812, { align: 'right' });

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export async function downloadAnalyticsReportPdf(params: {
  title: string;
  subtitle: string;
  kpis: Array<{ label: string; value: string }>;
  sections: Array<{
    heading: string;
    columns: string[];
    rows: string[][];
  }>;
}) {
  const { jsPDF, autoTable } = await loadPdfModules();
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFillColor(16, 24, 39);
  doc.rect(0, 0, 595, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(params.title, 40, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(params.subtitle, 40, 52);

  let y = 96;
  autoTable(doc, {
    startY: y,
    head: [['Metric', 'Value']],
    body: params.kpis.map((k) => [k.label, k.value]),
    theme: 'striped',
    headStyles: { fillColor: [37, 99, 235], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  y =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 20;

  for (const section of params.sections) {
    if (y > 700) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(16, 24, 39);
    doc.text(section.heading, 40, y);

    autoTable(doc, {
      startY: y + 8,
      head: [section.columns],
      body:
        section.rows.length > 0
          ? section.rows
          : [section.columns.map((_, i) => (i === 0 ? 'No records in selected range' : ''))],
      theme: 'grid',
      headStyles: { fillColor: [16, 24, 39], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 6 },
      margin: { left: 40, right: 40 },
    });

    y =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) +
      24;
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Hyper Technologies PK CRM  •  Developed by hypertechnologiespk', 40, 820);
    doc.text(`Page ${p} of ${pageCount}`, 555, 820, { align: 'right' });
  }

  const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
