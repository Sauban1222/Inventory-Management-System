import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BusinessSettings, Customer, Sale } from '../types/domain';
import { formatCurrency, formatDate } from './format';

export function downloadInvoicePdf(
  sale: Sale,
  customer: Customer | undefined,
  settings: BusinessSettings | null
) {
  const currency = settings?.currency || 'USD';
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Band
  doc.setFillColor(20, 33, 61); // #14213D Deep Navy
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(settings?.businessName || 'NexStock Enterprise', 40, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const contactLine = [
    settings?.businessEmail,
    settings?.phone,
    settings?.address,
  ]
    .filter(Boolean)
    .join('  ·  ');
  if (contactLine) {
    doc.text(contactLine, 40, 58);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('INVOICE', pageWidth - 40, 38, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(sale.invoiceNumber, pageWidth - 40, 56, { align: 'right' });

  // Metadata & Bill To
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BILL TO', 40, 120);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(customer?.name || sale.customerName, 40, 136);
  let yMeta = 151;
  if (customer?.email) {
    doc.setTextColor(100, 116, 139);
    doc.text(customer.email, 40, yMeta);
    yMeta += 14;
  }
  if (customer?.phone) {
    doc.setTextColor(100, 116, 139);
    doc.text(customer.phone, 40, yMeta);
    yMeta += 14;
  }
  if (customer?.address || customer?.city) {
    doc.setTextColor(100, 116, 139);
    doc.text(
      [customer.address, customer.city].filter(Boolean).join(', '),
      40,
      yMeta
    );
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE DETAILS', pageWidth - 200, 120);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDate(sale.createdAt)}`, pageWidth - 200, 136);
  doc.text(
    `Payment Status: ${sale.paymentStatus.toUpperCase()}`,
    pageWidth - 200,
    151
  );
  doc.text(
    `Method: ${sale.paymentMethod.replace('_', ' ').toUpperCase()}`,
    pageWidth - 200,
    166
  );

  // Line items table
  autoTable(doc, {
    startY: 200,
    head: [['Product', 'SKU', 'Qty', 'Unit Price', 'Line Total']],
    body: sale.items.map((item) => [
      item.productName,
      item.sku,
      String(item.quantity),
      formatCurrency(item.unitPrice, currency),
      formatCurrency(item.lineTotal, currency),
    ]),
    headStyles: {
      fillColor: [20, 33, 61],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9.5,
    },
    bodyStyles: {
      fontSize: 9.5,
      textColor: [15, 23, 42],
    },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
    margin: { left: 40, right: 40 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY || 340;

  const summaryX = pageWidth - 210;
  let sy = finalY + 28;
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal:', summaryX, sy);
  doc.text(formatCurrency(sale.subtotal, currency), pageWidth - 40, sy, {
    align: 'right',
  });

  sy += 18;
  doc.text('Discount:', summaryX, sy);
  doc.text(`-${formatCurrency(sale.discount, currency)}`, pageWidth - 40, sy, {
    align: 'right',
  });

  sy += 18;
  doc.text('Tax:', summaryX, sy);
  doc.text(formatCurrency(sale.taxAmount, currency), pageWidth - 40, sy, {
    align: 'right',
  });

  sy += 10;
  doc.setDrawColor(226, 232, 240);
  doc.line(summaryX, sy, pageWidth - 40, sy);

  sy += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(20, 33, 61);
  doc.text('Grand Total:', summaryX, sy);
  doc.text(formatCurrency(sale.totalAmount, currency), pageWidth - 40, sy, {
    align: 'right',
  });

  sy += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Amount Paid:', summaryX, sy);
  doc.text(formatCurrency(sale.paidAmount, currency), pageWidth - 40, sy, {
    align: 'right',
  });

  if (sale.notes) {
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Notes: ${sale.notes}`, 40, finalY + 28, { maxWidth: 260 });
  }

  doc.save(`${sale.invoiceNumber}.pdf`);
}

export function downloadReportPdf(params: {
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  summaryLines?: Array<{ label: string; value: string }>;
  businessName?: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 33, 61);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(
    `${params.businessName || 'NexStock'} — ${params.title}`,
    36,
    30
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(params.subtitle, 36, 48);

  let startY = 84;
  if (params.summaryLines && params.summaryLines.length > 0) {
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    let x = 36;
    for (const item of params.summaryLines) {
      doc.setFont('helvetica', 'bold');
      doc.text(`${item.label}: `, x, startY);
      const labelWidth = doc.getTextWidth(`${item.label}: `);
      doc.setFont('helvetica', 'normal');
      doc.text(item.value, x + labelWidth, startY);
      x += labelWidth + doc.getTextWidth(item.value) + 26;
    }
    startY += 22;
  }

  autoTable(doc, {
    startY,
    head: [params.columns],
    body: params.rows.map((r) => r.map((cell) => String(cell))),
    headStyles: {
      fillColor: [20, 33, 61],
      textColor: [255, 255, 255],
      fontSize: 9,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
    },
    margin: { left: 36, right: 36 },
  });

  const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`nexstock_${slug}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function downloadReportExcel(params: {
  filename: string;
  sheetName: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NexStock';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(params.sheetName.slice(0, 31));
  const headerRow = sheet.addRow(params.columns);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF14213D' },
  };

  for (const row of params.rows) {
    sheet.addRow(row);
  }

  sheet.columns.forEach((col) => {
    col.width = 20;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${params.filename}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
