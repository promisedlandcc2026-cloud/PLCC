import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

type PendingVerificationRow = {
  name: string;
  contact: string;
  signupDate: string;
  status: string;
};

export function createPendingVerificationPdf(
  rows: PendingVerificationRow[],
  dateRange: string,
  logo: Uint8Array,
) {
  const title = 'Pending Contact Verification';
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 36;
  doc.setProperties({ title, author: 'Promised Land Christian Center' });

  autoTable(doc, {
    margin: { top: 116, right: margin, bottom: 44, left: margin },
    head: [['Member', 'Email or phone', 'Date signed up', 'Status']],
    body: rows.map((row) => [row.name, row.contact, row.signupDate, row.status]),
    styles: { fontSize: 9, cellPadding: 7, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: [13, 58, 40], textColor: 255 },
    alternateRowStyles: { fillColor: [241, 245, 242] },
    columnStyles: { 2: { cellWidth: 90 }, 3: { cellWidth: 104 } },
    rowPageBreak: 'avoid',
    willDrawPage: () => {
      doc.setFillColor(8, 41, 29);
      doc.rect(0, 0, width, 80, 'F');
      doc.setFillColor(223, 173, 66);
      doc.rect(0, 80, width, 3, 'F');
      doc.addImage(logo, 'PNG', margin, 15, 50, 50, 'plcc-logo');
      doc.setTextColor(255);
      doc.setFont('helvetica', 'bold').setFontSize(17);
      doc.text('Promised Land Christian Center', margin + 64, 35);
      doc.setFont('helvetica', 'normal').setFontSize(12);
      doc.text(title, margin + 64, 56);
      doc.setTextColor(30, 58, 43);
      doc.setFontSize(10);
      doc.text(`${rows.length} awaiting verification`, margin, 103);
      doc.text(dateRange, width - margin, 103, { align: 'right' });
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(220, 228, 222);
    doc.line(margin, height - 36, width - margin, height - 36);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(75, 94, 83);
    doc.text('PLCC ONE Admissions  |  Internal use', margin, height - 23);
    doc.text(`Page ${page} of ${pageCount}`, width - margin, height - 23, { align: 'right' });
  }

  return doc;
}
