import jsPDF from 'jspdf';

export const today = () => new Date().toISOString().slice(0, 10);
export const money = (n) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(n || 0));
export const uid = (prefix='ID') => `${prefix}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
export const addDays = (dateStr, days) => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
export const overdueDays = (dateStr) => {
  const a = new Date(`${dateStr}T00:00:00`), b = new Date(`${today()}T00:00:00`);
  return Math.max(0, Math.floor((b - a) / 86400000));
};
export const buildSchedule = ({ principal, interestRate, collectionDays, startDate }) => {
  const p = Number(principal || 0), r = Number(interestRate || 0) / 100, n = Number(collectionDays || 1);
  const total = +(p + p * r).toFixed(2);
  const fee = +(total / n).toFixed(2);
  return Array.from({ length: n }, (_, i) => ({
    installmentNo: i + 1,
    dueDate: addDays(startDate, i),
    amountDue: i === n - 1 ? +(total - fee * (n - 1)).toFixed(2) : fee,
    amountPaid: 0,
    status: 'pendiente',
    paymentDate: '',
    paymentMethod: '',
    proofNo: ''
  }));
};
export const toCsv = (rows) => {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s;
  };
  return [headers.join(','), ...rows.map(r => headers.map(h => esc(r[h])).join(','))].join('\n');
};
export const download = (name, content, type) => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
};
export const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});
export const pdfReceipt = ({ client, loan, row, paymentAmount }) => {
  const doc = new jsPDF();
  doc.setFontSize(16); doc.text('Comprobante de Pago', 20, 20);
  doc.setFontSize(11);
  doc.text(`Cliente: ${client.fullName}`, 20, 35);
  doc.text(`Documento: ${client.documentType} ${client.documentNumber}`, 20, 43);
  doc.text(`Prestamo: ${loan.id}`, 20, 51);
  doc.text(`Cuota: ${row.installmentNo}`, 20, 59);
  doc.text(`Monto: ${money(paymentAmount)}`, 20, 67);
  doc.text(`Fecha: ${today()}`, 20, 75);
  doc.text(`Metodo: ${row.paymentMethod || loan.installmentPaymentMethod || client.paymentPreference}`, 20, 83);
  doc.text(`Codigo comprobante: ${row.proofNo || ''}`, 20, 91);
  return doc;
};
