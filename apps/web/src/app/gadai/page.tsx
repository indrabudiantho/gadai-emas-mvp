'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { PlusCircle, Search, FileText } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatDateID, formatIDR, LOAN_STATUS_STYLE } from '@/lib/format';

interface LoanItem {
  id: string;
  ticketNumber: string;
  status: string;
  principalAmount: number;
  outstandingPrincipal: number;
  appraisedTotalValue: number;
  ltvPercent: number;
  maturityDate: string;
  customer: { fullName: string; nik: string; phone: string };
  accrual: { slabsUsed: number; accruedInterest: number; totalPayoff: number };
}

const STATUS_FILTERS = [
  { value: '', label: 'Semua Status' },
  { value: 'AKTIF', label: 'Aktif' },
  { value: 'DIPERPANJANG', label: 'Diperpanjang' },
  { value: 'JATUH_TEMPO', label: 'Jatuh Tempo' },
  { value: 'SIAP_LELANG', label: 'Siap Lelang' },
  { value: 'LUNAS', label: 'Lunas' },
  { value: 'LELANG', label: 'Terlelang' },
];

export default function DaftarGadaiPage() {
  const [loans, setLoans] = useState<LoanItem[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLoans = useCallback(async (q: string, st: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (st) params.set('status', st);
      const res = await apiFetch<{ data: LoanItem[] }>(`/loans?${params.toString()}`);
      setLoans(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLoans('', status);
  }, [loadLoans, status]);

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Daftar Surat Bukti Gadai (SBG)</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau pinjaman aktif, sewa modal berjalan (per 15 hari), jatuh tempo, dan pelunasan
          </p>
        </div>
        <Link
          href="/gadai/baru"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition"
        >
          <PlusCircle className="w-4 h-4" />
          Gadai Baru
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 mb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadLoans(search, status);
          }}
          className="flex gap-2 flex-1"
        >
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari No. SBG, Nama Nasabah, atau NIK..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-emerald-600 outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
          >
            Cari
          </button>
        </form>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
        >
          {STATUS_FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-5 py-3">No. SBG</th>
                <th className="text-left px-5 py-3">Nasabah</th>
                <th className="text-right px-5 py-3">Sisa Pokok</th>
                <th className="text-right px-5 py-3">Sewa Modal Berjalan</th>
                <th className="text-left px-5 py-3">Jatuh Tempo</th>
                <th className="text-left px-5 py-3">Status</th>
                <th className="text-right px-5 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    Memuat daftar gadai...
                  </td>
                </tr>
              ) : loans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    Tidak ada data gadai sesuai filter.
                  </td>
                </tr>
              ) : (
                loans.map((l) => {
                  const st = LOAN_STATUS_STYLE[l.status] || {
                    label: l.status,
                    className: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono font-semibold text-emerald-900">
                        <Link href={`/gadai/${l.id}`} className="hover:underline">
                          {l.ticketNumber}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{l.customer.fullName}</p>
                        <p className="text-xs text-slate-500">{l.customer.nik}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums">
                        {formatIDR(l.outstandingPrincipal)}
                        <span className="block text-[11px] font-normal text-slate-500">
                          LTV {l.ltvPercent}%
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        {l.status === 'LUNAS' || l.status === 'LELANG' ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <>
                            <span className="font-semibold text-amber-700">
                              {formatIDR(l.accrual.accruedInterest)}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              {l.accrual.slabsUsed} periode (x15 hr)
                            </span>
                          </>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{formatDateID(l.maturityDate)}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.className}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/gadai/${l.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Detail
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
