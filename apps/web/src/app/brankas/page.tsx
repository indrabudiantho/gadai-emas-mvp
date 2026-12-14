'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Search, ShieldCheck, ArrowRightLeft } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatDateTimeID, formatIDR, KARAT_LABELS, VAULT_STATUS_STYLE } from '@/lib/format';

interface VaultItem {
  id: string;
  itemType: string;
  description: string;
  karat: string;
  netWeightGrams: number;
  appraisedValue: number;
  sealCode: string;
  vaultSlot: string;
  vaultStatus: string;
  pawnLoan: {
    id: string;
    ticketNumber: string;
    status: string;
    customer: { fullName: string; nik: string };
  };
  vaultLogs: Array<{
    id: string;
    action: string;
    fromSlot?: string | null;
    toSlot?: string | null;
    createdAt: string;
    performedBy: { name: string };
  }>;
}

export default function BrankasPage() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('DI_BRANKAS');
  const [loading, setLoading] = useState(true);

  const loadVault = useCallback(async (q: string, st: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (st) params.set('status', st);
      const res = await apiFetch<{ data: VaultItem[] }>(`/vault?${params.toString()}`);
      setItems(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVault('', status);
  }, [loadVault, status]);

  async function handleRelocate(item: VaultItem) {
    const newSlot = prompt(`Masukkan lokasi rak brankas baru untuk segel ${item.sealCode}:`, item.vaultSlot);
    if (!newSlot || newSlot.trim() === item.vaultSlot) return;
    try {
      await apiFetch(`/vault/${item.id}/relocate`, {
        method: 'PATCH',
        body: JSON.stringify({ vaultSlot: newSlot.trim() }),
      });
      loadVault(search, status);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal memindahkan lokasi brankas');
    }
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">Inventaris Brankas</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Pelacakan kode segel, lokasi rak penyimpanan, dan riwayat serah-terima barang jaminan
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-3 mb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadVault(search, status);
          }}
          className="flex gap-2 flex-1"
        >
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode segel, slot rak, atau No. SBG..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer"
          >
            Cari
          </button>
        </form>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium"
        >
          <option value="">Semua Status Brankas</option>
          <option value="DI_BRANKAS">Di Brankas</option>
          <option value="SIAP_LELANG">Siap Lelang</option>
          <option value="DISERAHKAN">Diserahkan (Tebus)</option>
          <option value="TERLELANG">Terlelang</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-5 py-3">Segel & Slot Rak</th>
                <th className="text-left px-5 py-3">No. SBG & Nasabah</th>
                <th className="text-left px-5 py-3">Barang Emas</th>
                <th className="text-left px-5 py-3">Status</th>
                <th className="text-left px-5 py-3">Aktivitas Terakhir</th>
                <th className="text-right px-5 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Memuat data brankas...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Tidak ada barang pada kategori ini.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const st = VAULT_STATUS_STYLE[item.vaultStatus] || {
                    label: item.vaultStatus,
                    className: 'bg-slate-100',
                  };
                  const lastLog = item.vaultLogs[0];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-mono font-semibold text-slate-900">{item.sealCode}</p>
                        <p className="text-xs font-mono text-emerald-800 flex items-center gap-1 mt-0.5">
                          <ShieldCheck className="w-3.5 h-3.5" /> {item.vaultSlot}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/gadai/${item.pawnLoan.id}`}
                          className="font-mono font-semibold text-emerald-900 hover:underline"
                        >
                          {item.pawnLoan.ticketNumber}
                        </Link>
                        <p className="text-xs text-slate-500">{item.pawnLoan.customer.fullName}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {item.itemType} · {KARAT_LABELS[item.karat] || item.karat} (
                          {item.netWeightGrams}g)
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Taksiran {formatIDR(item.appraisedValue)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${st.className}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {lastLog ? (
                          <>
                            <p className="font-medium text-slate-800">{lastLog.action}</p>
                            <p className="text-slate-500">
                              {lastLog.performedBy.name} · {formatDateTimeID(lastLog.createdAt)}
                            </p>
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {(item.vaultStatus === 'DI_BRANKAS' ||
                          item.vaultStatus === 'SIAP_LELANG') && (
                          <button
                            onClick={() => handleRelocate(item)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" /> Pindah Rak
                          </button>
                        )}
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
