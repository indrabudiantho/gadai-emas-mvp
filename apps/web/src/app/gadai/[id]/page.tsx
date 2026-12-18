'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Printer,
  CreditCard,
  AlertOctagon,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { WorkflowGraphView, WorkflowGraphData } from '@/components/WorkflowGraphView';
import { apiFetch, getStoredUser, openPdfInNewTab } from '@/lib/api';
import {
  formatDateID,
  formatDateTimeID,
  formatIDR,
  KARAT_LABELS,
  LOAN_STATUS_STYLE,
  VAULT_STATUS_STYLE,
} from '@/lib/format';

interface LoanDetail {
  id: string;
  ticketNumber: string;
  status: string;
  principalAmount: number;
  outstandingPrincipal: number;
  appraisedTotalValue: number;
  ltvPercent: number;
  interestRatePer15Days: number;
  adminFee: number;
  startDate: string;
  maturityDate: string;
  gracePeriodEndDate: string;
  renewalCount: number;
  workflowExecutionArn?: string | null;
  notes?: string | null;
  customer: { fullName: string; nik: string; phone: string; address: string };
  appraiser: { name: string };
  accrual: {
    elapsedDays: number;
    slabsUsed: number;
    interestPerSlab: number;
    accruedInterest: number;
    totalPayoff: number;
  };
  collateralItems: Array<{
    id: string;
    itemType: string;
    description: string;
    karat: string;
    grossWeightGrams: number;
    stoneDeductionGrams: number;
    netWeightGrams: number;
    appraisedValue: number;
    sealCode: string;
    vaultSlot: string;
    vaultStatus: string;
    photoUrls: string[];
  }>;
  payments: Array<{
    id: string;
    receiptNumber: string;
    type: string;
    amount: number;
    principalPaid: number;
    interestPaid: number;
    feePaid: number;
    slabsCovered: number;
    paymentMethod: string;
    paidAt: string;
    cashier: { name: string };
    notes?: string | null;
  }>;
}

export default function DetailGadaiPage() {
  const params = useParams<{ id: string }>();
  const [canPay, setCanPay] = useState(false);
  const [canForfeit, setCanForfeit] = useState(false);

  useEffect(() => {
    const user = getStoredUser();
    setCanPay(
      user?.role === 'KASIR' || user?.role === 'KEPALA_CABANG' || user?.role === 'ADMIN'
    );
    setCanForfeit(user?.role === 'KEPALA_CABANG' || user?.role === 'ADMIN');
  }, []);

  const [loan, setLoan] = useState<LoanDetail | null>(null);
  const [workflow, setWorkflow] = useState<WorkflowGraphData | null>(null);
  const [workflowLoading, setWorkflowLoading] = useState(false);
  const [workflowError, setWorkflowError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Payment modal state
  const [payOpen, setPayOpen] = useState(false);
  const [payType, setPayType] = useState<'SEWA_MODAL' | 'CICIL_POKOK' | 'PERPANJANGAN' | 'PELUNASAN'>('SEWA_MODAL');
  const [principalPaid, setPrincipalPaid] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'TUNAI' | 'TRANSFER'>('TUNAI');
  const [payNotes, setPayNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadWorkflow = useCallback(async () => {
    setWorkflowLoading(true);
    setWorkflowError('');
    try {
      const res = await apiFetch<{ data: WorkflowGraphData | null }>(
        `/loans/${params.id}/workflow`
      );
      setWorkflow(res.data);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : 'Gagal memuat Graph View AWS Step Functions');
    } finally {
      setWorkflowLoading(false);
    }
  }, [params.id]);

  const loadLoan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ data: LoanDetail }>(`/loans/${params.id}`);
      setLoan(res.data);
      if (res.data.workflowExecutionArn) {
        loadWorkflow();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail SBG');
    } finally {
      setLoading(false);
    }
  }, [params.id, loadWorkflow]);

  useEffect(() => {
    loadLoan();
  }, [loadLoan]);

  async function handlePaymentSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/loans/${params.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          type: payType,
          principalPaid:
            payType === 'CICIL_POKOK' || payType === 'PERPANJANGAN' ? Math.round(principalPaid) : 0,
          paymentMethod,
          notes: payNotes,
        }),
      });
      setPayOpen(false);
      setPrincipalPaid(0);
      setPayNotes('');
      await loadLoan();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForfeit() {
    if (!confirm('Tetapkan pinjaman ini ke status LELANG? Barang jaminan akan ditandai keluar lelang.')) {
      return;
    }
    try {
      await apiFetch(`/loans/${params.id}/forfeit`, { method: 'POST', body: JSON.stringify({}) });
      await loadLoan();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menetapkan lelang');
    }
  }

  const isClosed = loan?.status === 'LUNAS' || loan?.status === 'LELANG';
  const statusInfo = loan
    ? LOAN_STATUS_STYLE[loan.status] || { label: loan.status, className: 'bg-slate-100' }
    : null;

  return (
    <AppShell>
      <div className="mb-5">
        <Link
          href="/gadai"
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-emerald-900 mb-3"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Daftar Gadai
        </Link>

        {loan && (
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-bold text-slate-900 font-mono">{loan.ticketNumber}</h2>
                {statusInfo && (
                  <span
                    className={`px-3 py-0.5 rounded-full text-xs font-semibold border ${statusInfo.className}`}
                  >
                    {statusInfo.label}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-0.5">
                Nasabah: <strong className="text-slate-800">{loan.customer.fullName}</strong> (NIK:{' '}
                {loan.customer.nik}) · Penaksir: {loan.appraiser.name}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => openPdfInNewTab(`/loans/${loan.id}/pdf`, `${loan.ticketNumber}.pdf`)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak SBG (PDF)
              </button>

              {!isClosed && canPay && (
                <button
                  onClick={() => setPayOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" /> Proses Pembayaran / Tebus
                </button>
              )}

              {loan.status === 'SIAP_LELANG' && canForfeit && (
                <button
                  onClick={handleForfeit}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold cursor-pointer"
                >
                  <AlertOctagon className="w-4 h-4" /> Tetapkan Lelang
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading || !loan ? (
        <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-slate-500">
          Memuat Surat Bukti Gadai...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500 font-medium">Sisa Pokok Pinjaman</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {formatIDR(loan.outstandingPrincipal)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Awal: {formatIDR(loan.principalAmount)} (LTV {loan.ltvPercent}%)
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500 font-medium">Sewa Modal Berjalan</p>
              <p className="text-xl font-bold text-amber-700 tabular-nums mt-1">
                {formatIDR(loan.accrual.accruedInterest)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {loan.accrual.slabsUsed} periode x 15 hari ({loan.interestRatePer15Days}%)
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500 font-medium">Total Pelunasan Hari Ini</p>
              <p className="text-xl font-bold text-emerald-900 tabular-nums mt-1">
                {formatIDR(loan.accrual.totalPayoff)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Diperpanjang {loan.renewalCount} kali
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500 font-medium">Jatuh Tempo & Tenggang</p>
              <p className="text-base font-bold text-slate-900 mt-1">
                {formatDateID(loan.maturityDate)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Batas Lelang: {formatDateID(loan.gracePeriodEndDate)}
              </p>
            </div>
          </div>

          {/* Collateral Items */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-800" />
              <h3 className="font-semibold text-slate-900">Barang Jaminan Emas</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="text-left px-6 py-3">Jenis & Keterangan</th>
                    <th className="text-left px-6 py-3">Karat</th>
                    <th className="text-left px-6 py-3">Berat (Bruto / Netto)</th>
                    <th className="text-left px-6 py-3">Segel & Brankas</th>
                    <th className="text-right px-6 py-3">Nilai Taksiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loan.collateralItems.map((item) => {
                    const vst = VAULT_STATUS_STYLE[item.vaultStatus] || {
                      label: item.vaultStatus,
                      className: 'bg-slate-100',
                    };
                    return (
                      <tr key={item.id}>
                        <td className="px-6 py-4">
                          <p className="font-semibold text-slate-900">{item.itemType}</p>
                          <p className="text-xs text-slate-500">{item.description}</p>
                          {item.photoUrls.filter(Boolean).length > 0 && (
                            <div className="flex gap-2 mt-1.5">
                              {item.photoUrls.filter(Boolean).map((url, i) => (
                                <a
                                  key={i}
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-emerald-800 underline"
                                >
                                  Foto #{i + 1}
                                </a>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 font-medium">
                          {KARAT_LABELS[item.karat] || item.karat}
                        </td>
                        <td className="px-6 py-4 tabular-nums">
                          {item.grossWeightGrams}g /{' '}
                          <strong className="text-slate-900">{item.netWeightGrams}g</strong>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-mono text-xs font-semibold text-slate-800">
                            {item.sealCode}
                          </p>
                          <p className="text-xs text-slate-500">Slot: {item.vaultSlot}</p>
                          <span
                            className={`inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-semibold ${vst.className}`}
                          >
                            {vst.label}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right font-bold text-slate-900 tabular-nums">
                          {formatIDR(item.appraisedValue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* AWS Step Functions Graph View */}
          {workflowError && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
              <strong>Graph View AWS Step Functions:</strong> {workflowError}
            </div>
          )}
          {workflow && (
            <WorkflowGraphView
              data={workflow}
              loading={workflowLoading}
              onRefresh={loadWorkflow}
            />
          )}

          {/* Payment History */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
              <Receipt className="w-5 h-5 text-amber-600" />
              <h3 className="font-semibold text-slate-900">Riwayat Transaksi & Pembayaran</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="text-left px-6 py-3">No. Kwitansi</th>
                    <th className="text-left px-6 py-3">Tanggal</th>
                    <th className="text-left px-6 py-3">Jenis</th>
                    <th className="text-right px-6 py-3">Pokok</th>
                    <th className="text-right px-6 py-3">Sewa Modal</th>
                    <th className="text-right px-6 py-3">Total</th>
                    <th className="text-right px-6 py-3">Kwitansi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loan.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-800">
                        {p.receiptNumber}
                      </td>
                      <td className="px-6 py-3.5 text-slate-600">{formatDateTimeID(p.paidAt)}</td>
                      <td className="px-6 py-3.5 font-medium text-slate-900">
                        {p.type} <span className="text-xs text-slate-500">({p.paymentMethod})</span>
                      </td>
                      <td className="px-6 py-3.5 text-right tabular-nums">
                        {formatIDR(p.principalPaid)}
                      </td>
                      <td className="px-6 py-3.5 text-right tabular-nums">
                        {formatIDR(p.interestPaid)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-bold tabular-nums">
                        {formatIDR(p.amount)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          onClick={() =>
                            openPdfInNewTab(
                              `/loans/payments/${p.id}/pdf`,
                              `${p.receiptNumber}.pdf`
                            )
                          }
                          className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                        >
                          Cetak PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payOpen && loan && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Proses Pembayaran — {loan.ticketNumber}</h3>
              <button
                onClick={() => setPayOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Transaksi
                </label>
                <select
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as typeof payType)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium"
                >
                  <option value="SEWA_MODAL">Bayar Sewa Modal Saja</option>
                  <option value="PERPANJANGAN">Perpanjangan Tenor (+120 Hari)</option>
                  <option value="CICIL_POKOK">Cicil Pokok + Sewa Modal</option>
                  <option value="PELUNASAN">Pelunasan & Tebus Emas</option>
                </select>
              </div>

              {(payType === 'CICIL_POKOK' || payType === 'PERPANJANGAN') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nominal Pengurangan Pokok (IDR){' '}
                    {payType === 'PERPANJANGAN' ? '(Opsional)' : '*'}
                  </label>
                  <input
                    type="number"
                    min={payType === 'CICIL_POKOK' ? 50000 : 0}
                    max={loan.outstandingPrincipal - 1}
                    step={50000}
                    required={payType === 'CICIL_POKOK'}
                    value={principalPaid}
                    onChange={(e) => setPrincipalPaid(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-semibold tabular-nums"
                  />
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Sewa Modal ({loan.accrual.slabsUsed} x 15hr)
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatIDR(loan.accrual.accruedInterest)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Pokok Dibayar</span>
                  <span className="font-semibold tabular-nums">
                    {formatIDR(
                      payType === 'PELUNASAN'
                        ? loan.outstandingPrincipal
                        : payType === 'SEWA_MODAL'
                        ? 0
                        : principalPaid
                    )}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-slate-200 flex justify-between font-bold text-emerald-900">
                  <span>Total Tagihan</span>
                  <span className="tabular-nums">
                    {formatIDR(
                      loan.accrual.accruedInterest +
                        (payType === 'PELUNASAN'
                          ? loan.outstandingPrincipal
                          : payType === 'SEWA_MODAL'
                          ? 0
                          : principalPaid)
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Metode Pembayaran
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'TUNAI' | 'TRANSFER')}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="TUNAI">Tunai</option>
                  <option value="TRANSFER">Transfer Bank</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Konfirmasi Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
