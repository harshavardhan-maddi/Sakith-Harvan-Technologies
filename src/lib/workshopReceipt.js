// Workshop payment receipt (PDF) — generated in the browser with jsPDF and downloaded as a file.
import logoUrl from '../assets/logo.png';

export const COMPANY = {
  name: 'Sakith Harvan Technologies',
  tagline: 'Innovate. Integrate. Elevate.',
  phones: '+91 7981847745  |  +91 9014340739',
  emails: 'mharshavardhan048@gmail.com  |  saikrishnathoka2526@gmail.com',
  website: 'www.sakithharvantechnologies.in'
};

// Helvetica in jsPDF has no rupee glyph, so amounts are written as "INR".
const inr = (amount) =>
  `INR ${(Number(amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (value) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const describePayment = (r) => {
  if (!(Number(r.amount) > 0)) return { mode: 'Free registration', receivedBy: '' };
  if (r.paymentType === 'Offline') return { mode: 'Offline (Cash)', receivedBy: r.receiverName || '' };
  if (r.paymentType === 'Online' && r.paymentApp) {
    const receivedBy = [r.receiverName, r.receiverNumber].filter(Boolean).join(' - ');
    return { mode: `Online - ${r.paymentApp}`, receivedBy };
  }
  if (r.paymentGateway === 'Razorpay' || r.paymentOrderId) return { mode: 'Online - Razorpay', receivedBy: '' };
  return { mode: 'Online', receivedBy: r.receiverName || '' };
};

const loadLogo = () =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d').drawImage(img, 0, 0);
        resolve({ data: canvas.toDataURL('image/png'), ratio: img.naturalWidth / img.naturalHeight });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = logoUrl;
  });

export const downloadWorkshopReceipt = async (r) => {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), loadLogo()]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 18;
  const navy = [15, 23, 42];
  const grey = [100, 116, 139];
  const line = [226, 232, 240];

  // ---- Header: logo + company info ----
  let x = M;
  if (logo) {
    const h = 22;
    const w = Math.min(h * logo.ratio, 40);
    doc.addImage(logo.data, 'PNG', M, 14, w, w / logo.ratio);
    x = M + w + 6;
  }
  doc.setTextColor(...navy);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(COMPANY.name, x, 20);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(...grey);
  doc.text(`"${COMPANY.tagline}"`, x, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Phone: ${COMPANY.phones}`, x, 30);
  doc.text(`Email: ${COMPANY.emails}`, x, 34.5);
  doc.text(`Website: ${COMPANY.website}`, x, 39);

  doc.setDrawColor(...navy);
  doc.setLineWidth(0.6);
  doc.line(M, 45, W - M, 45);

  // ---- Title ----
  doc.setTextColor(...navy);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PAYMENT RECEIPT', W / 2, 56, { align: 'center' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grey);
  doc.text(`Receipt No: ${r.id}`, M, 65);
  doc.text(`Date: ${formatDate(r.verifiedAt || r.paymentSubmittedAt || r.updatedAt)}`, W - M, 65, { align: 'right' });

  // ---- Details table ----
  const { mode, receivedBy } = describePayment(r);
  const rows = [
    ['Student Name', r.name],
    ['Registration ID', r.id],
    ['College', r.college],
    ['Section / Roll Number', `${r.section || '-'} / ${r.rollNumber || '-'}`],
    ['Mobile', r.mobile],
    ['Email', r.email],
    ['Workshop Session', r.sessionName],
    ...(r.sessionDuration ? [['Duration', r.sessionDuration]] : []),
    ['Payment Mode', mode],
    ...(receivedBy ? [['Received By', receivedBy]] : []),
    ['Payment Ref. ID', r.utr || (Number(r.amount) > 0 ? '-' : 'Not applicable')],
    ['Payment Status', r.status === 'Paid' ? 'PAID' : r.status]
  ];

  let y = 72;
  const labelW = 58;
  doc.setLineWidth(0.2);
  doc.setDrawColor(...line);
  rows.forEach(([label, value], i) => {
    const text = doc.splitTextToSize(String(value ?? '-'), W - 2 * M - labelW - 6);
    const h = Math.max(9, text.length * 4.6 + 4.4);
    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(M, y, W - 2 * M, h, 'F');
    }
    doc.rect(M, y, W - 2 * M, h);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grey);
    doc.text(label, M + 3, y + 5.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...navy);
    doc.text(text, M + labelW, y + 5.8);
    y += h;
  });

  // ---- Amount ----
  y += 4;
  doc.setFillColor(...navy);
  doc.rect(M, y, W - 2 * M, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Amount Paid', M + 3, y + 7.8);
  doc.text(Number(r.amount) > 0 ? inr(r.amount) : 'Free', W - M - 3, y + 7.8, { align: 'right' });

  // ---- Signature space ----
  const sigY = Math.max(y + 48, 235);
  doc.setDrawColor(...grey);
  doc.setLineWidth(0.3);
  doc.line(W - M - 62, sigY, W - M, sigY);
  doc.setTextColor(...navy);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Authorised Signatory', W - M - 31, sigY + 5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grey);
  doc.text(`For ${COMPANY.name}`, W - M - 31, sigY + 9.5, { align: 'center' });

  doc.setFontSize(8.5);
  doc.text('Thank you for registering. Please keep this receipt for your records.', M, sigY + 5);

  // ---- Footer (light) ----
  doc.setDrawColor(...line);
  doc.line(M, 279, W - M, 279);
  doc.setFontSize(7.5);
  doc.setTextColor(170, 180, 195);
  doc.text('This is a digital copy and does not require any signatory.', W / 2, 284, { align: 'center' });

  doc.save(`Receipt_${r.id}.pdf`);
};
