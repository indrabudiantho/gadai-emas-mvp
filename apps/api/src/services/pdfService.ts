import PDFDocument from 'pdfkit';
import { formatIDR, formatDateID, formatDateTimeID, karatLabel } from '../lib/formatters';

export interface SbgPdfData {
  ticketNumber: string;
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  customerName: string;
  customerNik: string;
  customerPhone: string;
  customerAddress: string;
  appraiserName: string;
  startDate: Date;
  maturityDate: Date;
  gracePeriodEndDate: Date;
  appraisedTotalValue: number;
  principalAmount: number;
  outstandingPrincipal: number;
  ltvPercent: number;
  interestRatePer15Days: number;
  adminFee: number;
  status: string;
  notes?: string | null;
  items: Array<{
    itemType: string;
    description: string;
    karat: string;
    grossWeightGrams: number;
    stoneDeductionGrams: number;
    netWeightGrams: number;
    appraisedValue: number;
    sealCode: string;
    vaultSlot: string;
  }>;
}

export interface ReceiptPdfData {
  receiptNumber: string;
  ticketNumber: string;
  branchName: string;
  branchAddress: string;
  customerName: string;
  customerNik: string;
  cashierName: string;
  paymentType: string;
  paymentMethod: string;
  paidAt: Date;
  amount: number;
  principalPaid: number;
  interestPaid: number;
  feePaid: number;
  slabsCovered: number;
  remainingPrincipal: number;
  newMaturityDate: Date;
  loanStatus: string;
  notes?: string | null;
}

export function generateSbgPdf(data: SbgPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#064e3b').text('SURAT BUKTI GADAI (SBG)', {
      align: 'center',
    });
    doc.fontSize(10).font('Helvetica').fillColor('#334155').text(data.branchName, { align: 'center' });
    doc.text(`${data.branchAddress} | Telp: ${data.branchPhone}`, { align: 'center' });
    doc.moveDown(0.5);
    doc.moveTo(45, doc.y).lineTo(550, doc.y).strokeColor('#d97706').lineWidth(2).stroke();
    doc.moveDown(0.8);

    // Ticket Metadata
    doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold');
    doc.text(`No. SBG: ${data.ticketNumber}`, 45, doc.y, { continued: true });
    doc.text(`Status: ${data.status}`, { align: 'right' });
    doc.font('Helvetica').fontSize(10);
    doc.text(`Tanggal Gadai: ${formatDateID(data.startDate)}`, 45, doc.y + 4, { continued: true });
    doc.text(`Jatuh Tempo: ${formatDateID(data.maturityDate)}`, { align: 'right' });
    doc.text(`Batas Masa Tenggang: ${formatDateID(data.gracePeriodEndDate)}`);
    doc.moveDown(0.8);

    // Customer Box
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#064e3b').text('DATA NASABAH');
    doc.font('Helvetica').fontSize(10).fillColor('#0f172a');
    doc.text(`Nama Lengkap : ${data.customerName}`);
    doc.text(`NIK (KTP)    : ${data.customerNik}`);
    doc.text(`No. Telepon  : ${data.customerPhone}`);
    doc.text(`Alamat       : ${data.customerAddress}`);
    doc.moveDown(0.8);

    // Collateral Items Table
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#064e3b').text('RINCIAN BARANG JAMINAN EMAS');
    doc.moveDown(0.3);

    const startY = doc.y;
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#334155');
    doc.text('No', 45, startY);
    doc.text('Jenis & Keterangan', 70, startY);
    doc.text('Karat', 235, startY);
    doc.text('Bruto / Netto', 295, startY);
    doc.text('Segel / Brankas', 375, startY);
    doc.text('Nilai Taksiran', 465, startY, { width: 85, align: 'right' });
    doc.moveTo(45, startY + 14).lineTo(550, startY + 14).strokeColor('#cbd5e1').lineWidth(1).stroke();

    let rowY = startY + 20;
    doc.font('Helvetica').fillColor('#0f172a');
    data.items.forEach((item, idx) => {
      doc.text(String(idx + 1), 45, rowY);
      doc.text(`${item.itemType} - ${item.description}`, 70, rowY, { width: 160 });
      doc.text(karatLabel(item.karat), 235, rowY, { width: 55 });
      doc.text(`${item.grossWeightGrams}g / ${item.netWeightGrams}g`, 295, rowY, { width: 75 });
      doc.text(`${item.sealCode}\n(${item.vaultSlot})`, 375, rowY, { width: 85 });
      doc.text(formatIDR(item.appraisedValue), 465, rowY, { width: 85, align: 'right' });
      rowY += 32;
    });

    doc.y = rowY + 6;
    doc.moveTo(45, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.8);

    // Financial Summary
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#064e3b').text('RINCIAN PINJAMAN & SEWA MODAL');
    doc.font('Helvetica').fontSize(10).fillColor('#0f172a');
    doc.text(`Total Nilai Taksiran     : ${formatIDR(data.appraisedTotalValue)}`);
    doc.text(`Uang Pinjaman (Pokok)    : ${formatIDR(data.principalAmount)} (LTV ${data.ltvPercent}%)`);
    doc.text(`Sisa Pokok Pinjaman      : ${formatIDR(data.outstandingPrincipal)}`);
    doc.text(`Tarif Sewa Modal         : ${data.interestRatePer15Days}% per 15 hari`);
    doc.text(`Biaya Administrasi       : ${formatIDR(data.adminFee)}`);
    if (data.notes) {
      doc.text(`Catatan                  : ${data.notes}`);
    }
    doc.moveDown(1);

    // Terms
    doc.fontSize(8.5).fillColor('#475569').text(
      'Syarat & Ketentuan Ringkas: Sewa modal dihitung per kelipatan 15 hari kalender sejak tanggal akad/perpanjangan terakhir. ' +
        'Nasabah dapat melakukan pembayaran sewa modal, cicil pokok, perpanjangan, atau pelunasan sebelum tanggal jatuh tempo. ' +
        'Apabila melewati masa tenggang tanpa konfirmasi, barang jaminan berhak dilelang sesuai ketentuan yang berlaku.',
      { align: 'justify' }
    );
    doc.moveDown(2);

    // Signatures
    const sigY = doc.y;
    doc.fontSize(10).fillColor('#0f172a');
    doc.text('Nasabah,', 80, sigY, { width: 150, align: 'center' });
    doc.text('Penaksir / Petugas Cabang,', 350, sigY, { width: 170, align: 'center' });
    doc.text(`(${data.customerName})`, 80, sigY + 55, { width: 150, align: 'center' });
    doc.text(`(${data.appraiserName})`, 350, sigY + 55, { width: 170, align: 'center' });

    doc.end();
  });
}

export function generateReceiptPdf(data: ReceiptPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(15).font('Helvetica-Bold').fillColor('#064e3b').text('BUKTI PEMBAYARAN GADAI', {
      align: 'center',
    });
    doc.fontSize(9).font('Helvetica').fillColor('#334155').text(data.branchName, { align: 'center' });
    doc.text(data.branchAddress, { align: 'center' });
    doc.moveDown(0.5);
    doc.moveTo(36, doc.y).lineTo(384, doc.y).strokeColor('#d97706').lineWidth(1.5).stroke();
    doc.moveDown(0.8);

    doc.fontSize(10).fillColor('#0f172a');
    doc.text(`No. Kwitansi   : ${data.receiptNumber}`);
    doc.text(`No. SBG        : ${data.ticketNumber}`);
    doc.text(`Tanggal Bayar  : ${formatDateTimeID(data.paidAt)}`);
    doc.text(`Nasabah        : ${data.customerName} (NIK: ${data.customerNik})`);
    doc.text(`Jenis Transaksi: ${data.paymentType}`);
    doc.text(`Metode Bayar   : ${data.paymentMethod}`);
    doc.moveDown(0.6);

    doc.font('Helvetica-Bold').text('Rincian Nominal:');
    doc.font('Helvetica');
    doc.text(`- Pokok Dibayar     : ${formatIDR(data.principalPaid)}`);
    doc.text(`- Sewa Modal (${data.slabsCovered}x15hr): ${formatIDR(data.interestPaid)}`);
    doc.text(`- Biaya Admin/Lain  : ${formatIDR(data.feePaid)}`);
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').fontSize(11).text(`TOTAL DIBAYAR       : ${formatIDR(data.amount)}`);
    doc.moveDown(0.6);

    doc.font('Helvetica').fontSize(9.5);
    doc.text(`Sisa Pokok Pinjaman : ${formatIDR(data.remainingPrincipal)}`);
    doc.text(`Jatuh Tempo Terbaru : ${formatDateID(data.newMaturityDate)}`);
    doc.text(`Status Pinjaman     : ${data.loanStatus}`);
    if (data.notes) {
      doc.text(`Catatan             : ${data.notes}`);
    }
    doc.moveDown(1.5);
    doc.text(`Kasir: ${data.cashierName}`, { align: 'right' });

    doc.end();
  });
}
