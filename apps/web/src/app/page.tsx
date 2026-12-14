'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  PlusCircle,
  AlertTriangle,
  ShieldCheck,
  Wallet,
  Clock,
  ArrowRight,
  Coins,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatDateID, formatIDR, KARAT_LABELS, LOAN_STATUS_STYLE } from '@/lib/format';

interface DashboardData {
  kpis: {
    activeLoanCount: number;
    totalActivePrincipal: number;
    dueSoonCount: number;
    overdueCount: number;
    siapLelangCount: number;
    vaultItemCount: number;
    todayTransactionCount: number;
    todayInflow: number;
    todayDisbursement: number;
  };
  goldRates: Array<{
    karat: string;
    purityPercent: number;
    pricePerGram: number;
    maxLtvPercent: number;
  }>;
  recentLoans: Array<{
    id: string;
    ticketNumber: string;
    customerName: string;
    customerNik: string;
    principalAmount: number;
    outstandingPrincipal: number;
    maturityDate: string;
    status: string;
  }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ data: DashboardData }>('/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dasbor Operasional</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Ringkasan portofolio gadai emas, brankas, dan harga emas hari ini
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/gadai/baru"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            Gadai Baru (SBG)
          </Link>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
                <span>Total Pinjaman Aktif</span>
                <Wallet className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatIDR(data.kpis.totalActivePrincipal)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {data.kpis.activeLoanCount} Surat Bukti Gadai aktif
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
                <span>Jatuh Tempo ≤ 7 Hari</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-700 tabular-nums">
                {data.kpis.dueSoonCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">Perlu pengingat perpanjangan</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
                <span>Menunggak / Siap Lelang</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-2xl font-bold text-rose-700 tabular-nums">
                {data.kpis.overdueCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {data.kpis.siapLelangCount} melewati masa tenggang
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
                <span>Barang di Brankas</span>
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {data.kpis.vaultItemCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Transaksi hari ini: {data.kpis.todayTransactionCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Loans */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">Surat Bukti Gadai Terbaru</h3>
                <Link
                  href="/gadai"
                  className="text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1"
                >
                  Lihat Semua <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                    <tr>
                      <th className="text-left px-5 py-3">No. SBG</th>
                      <th className="text-left px-5 py-3">Nasabah</th>
                      <th className="text-right px-5 py-3">Sisa Pokok</th>
                      <th className="text-left px-5 py-3">Jatuh Tempo</th>
                      <th className="text-left px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentLoans.map((loan) => {
                      const st = LOAN_STATUS_STYLE[loan.status] || {
                        label: loan.status,
                        className: 'bg-slate-100 text-slate-700',
                      };
                      return (
                        <tr key={loan.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-mono font-semibold text-emerald-900">
                            <Link href={`/gadai/${loan.id}`} className="hover:underline">
                              {loan.ticketNumber}
                            </Link>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-slate-900">{loan.customerName}</p>
                            <p className="text-xs text-slate-500">{loan.customerNik}</p>
                          </td>
                          <td className="px-5 py-3.5 text-right font-semibold tabular-nums">
                            {formatIDR(loan.outstandingPrincipal)}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600">
                            {formatDateID(loan.maturityDate)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.className}`}
                            >
                              {st.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {data.recentLoans.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                          Belum ada data gadai.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Today's Gold Rates */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-amber-600" />
                  <h3 className="font-semibold text-slate-900">Harga Emas Dasar</h3>
                </div>
                <Link
                  href="/harga-emas"
                  className="text-xs font-semibold text-emerald-800 hover:underline"
                >
                  Kelola
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {data.goldRates.map((rate) => (
                  <div key={rate.karat} className="px-5 py-3.5 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {KARAT_LABELS[rate.karat] || rate.karat}
                      </p>
                      <p className="text-xs text-slate-500">Maks LTV {rate.maxLtvPercent}%</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-900 tabular-nums">
                        {formatIDR(rate.pricePerGram)}
                      </p>
                      <p className="text-[11px] text-slate-500">per gram</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
