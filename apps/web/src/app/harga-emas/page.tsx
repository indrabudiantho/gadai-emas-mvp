'use client';

import React, { useEffect, useState } from 'react';
import { Save, Coins } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, getStoredUser } from '@/lib/api';
import { formatDateTimeID, formatIDR, KARAT_LABELS } from '@/lib/format';

interface GoldRate {
  karat: string;
  purityPercent: number;
  pricePerGram: number;
  maxLtvPercent: number;
  effectiveDate: string;
  updatedBy?: { name: string } | null;
}

export default function HargaEmasPage() {
  const [rates, setRates] = useState<GoldRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [canEdit, setCanEdit] = useState(false);

  useEffect(() => {
    const user = getStoredUser();
    setCanEdit(user?.role === 'ADMIN' || user?.role === 'KEPALA_CABANG');
  }, []);

  useEffect(() => {
    apiFetch<{ data: GoldRate[] }>('/gold-rates')
      .then((res) => setRates(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  function updateField(idx: number, field: 'pricePerGram' | 'maxLtvPercent', value: number) {
    setRates((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: Number.isNaN(value) ? 0 : value } : r))
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await apiFetch<{ data: GoldRate[] }>('/gold-rates', {
        method: 'PUT',
        body: JSON.stringify({
          rates: rates.map((r) => ({
            karat: r.karat,
            purityPercent: r.purityPercent,
            pricePerGram: Math.round(r.pricePerGram),
            maxLtvPercent: r.maxLtvPercent,
          })),
        }),
      });
      setRates(res.data);
      setMessage('Harga emas dasar berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan harga emas');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">Harga Emas Dasar & Batas LTV</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Acuan perhitungan taksiran dan plafon maksimal pinjaman gadai per gram (IDR)
        </p>
      </div>

      {message && (
        <div className="mb-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-600" />
            <h3 className="font-semibold text-slate-900">Daftar Harga per Karat</h3>
          </div>
          {!canEdit && (
            <span className="text-xs px-2.5 py-1 rounded bg-slate-100 text-slate-600">
              Mode Baca (Hanya Kepala Cabang / Admin yang dapat mengubah)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-6 py-3">Karat / Kemurnian</th>
                <th className="text-left px-6 py-3">Harga Dasar / Gram (IDR)</th>
                <th className="text-left px-6 py-3">Maksimal LTV (%)</th>
                <th className="text-right px-6 py-3">Maks Pinjaman / Gram</th>
                <th className="text-left px-6 py-3">Terakhir Diubah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    Memuat harga emas...
                  </td>
                </tr>
              ) : (
                rates.map((r, idx) => (
                  <tr key={r.karat}>
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {KARAT_LABELS[r.karat] || r.karat}
                    </td>
                    <td className="px-6 py-4">
                      {canEdit ? (
                        <input
                          type="number"
                          min={100000}
                          step={5000}
                          value={r.pricePerGram}
                          onChange={(e) => updateField(idx, 'pricePerGram', Number(e.target.value))}
                          className="w-44 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold tabular-nums"
                        />
                      ) : (
                        <span className="font-semibold tabular-nums">{formatIDR(r.pricePerGram)}</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {canEdit ? (
                        <input
                          type="number"
                          min={10}
                          max={95}
                          step={1}
                          value={r.maxLtvPercent}
                          onChange={(e) => updateField(idx, 'maxLtvPercent', Number(e.target.value))}
                          className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold tabular-nums"
                        />
                      ) : (
                        <span className="font-semibold">{r.maxLtvPercent}%</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-emerald-900 tabular-nums">
                      {formatIDR(Math.floor(r.pricePerGram * (r.maxLtvPercent / 100)))}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500">
                      {formatDateTimeID(r.effectiveDate)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {canEdit && (
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Harga Emas'}
            </button>
          </div>
        )}
      </form>
    </AppShell>
  );
}
