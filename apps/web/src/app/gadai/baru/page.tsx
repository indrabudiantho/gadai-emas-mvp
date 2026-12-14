'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, Upload, Calculator, CheckCircle2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, getStoredUser, uploadImage } from '@/lib/api';
import { formatIDR, KARAT_LABELS } from '@/lib/format';

interface Customer {
  id: string;
  nik: string;
  fullName: string;
  phone: string;
}

interface GoldRate {
  karat: string;
  pricePerGram: number;
  maxLtvPercent: number;
}

interface ItemDraft {
  itemType: string;
  description: string;
  karat: 'K24' | 'K22' | 'K18' | 'K14';
  grossWeightGrams: number;
  stoneDeductionGrams: number;
  vaultSlot: string;
  photoKeys: string[];
}

export default function GadaiBaruPage() {
  const router = useRouter();
  const [canOverrideLtv, setCanOverrideLtv] = useState(false);

  useEffect(() => {
    const user = getStoredUser();
    setCanOverrideLtv(user?.role === 'ADMIN' || user?.role === 'KEPALA_CABANG');
  }, []);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [rates, setRates] = useState<GoldRate[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState<ItemDraft[]>([
    {
      itemType: 'Cincin',
      description: 'Cincin emas kuning polos',
      karat: 'K22',
      grossWeightGrams: 5,
      stoneDeductionGrams: 0,
      vaultSlot: 'BRK-A1-02',
      photoKeys: [],
    },
  ]);

  const [principalAmount, setPrincipalAmount] = useState<number>(0);
  const [interestRatePer15Days, setInterestRatePer15Days] = useState<number>(1.2);
  const [adminFee, setAdminFee] = useState<number>(25000);
  const [tenorDays, setTenorDays] = useState<number>(120);
  const [disbursementMethod, setDisbursementMethod] = useState<'TUNAI' | 'TRANSFER'>('TUNAI');
  const [overrideLtv, setOverrideLtv] = useState(false);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiFetch<{ data: Customer[] }>('/customers'),
      apiFetch<{ data: GoldRate[] }>('/gold-rates'),
    ])
      .then(([cRes, rRes]) => {
        setCustomers(cRes.data);
        setRates(rRes.data);
        if (cRes.data.length > 0) setCustomerId(cRes.data[0].id);
      })
      .catch((err) => setError(err.message));
  }, []);

  const rateMap = new Map(rates.map((r) => [r.karat, r]));

  const summary = items.reduce(
    (acc, item) => {
      const rate = rateMap.get(item.karat);
      const net = Math.max(0, Number((item.grossWeightGrams - item.stoneDeductionGrams).toFixed(3)));
      const appraised = rate ? Math.floor(net * rate.pricePerGram) : 0;
      const maxLoan = rate ? Math.floor(appraised * (rate.maxLtvPercent / 100)) : 0;
      return {
        totalNetGrams: Number((acc.totalNetGrams + net).toFixed(3)),
        appraisedTotal: acc.appraisedTotal + appraised,
        maxLoanTotal: acc.maxLoanTotal + maxLoan,
      };
    },
    { totalNetGrams: 0, appraisedTotal: 0, maxLoanTotal: 0 }
  );

  const effectiveLtv =
    summary.appraisedTotal > 0
      ? Number(((principalAmount / summary.appraisedTotal) * 100).toFixed(2))
      : 0;

  function updateItem(idx: number, patch: Partial<ItemDraft>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  async function handlePhotoUpload(idx: number, file?: File) {
    if (!file) return;
    setUploadingIdx(idx);
    try {
      const res = await uploadImage(file, 'collateral');
      updateItem(idx, { photoKeys: [...items[idx].photoKeys, res.key] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal unggah foto barang');
    } finally {
      setUploadingIdx(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: { id: string } }>('/loans', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          principalAmount: Math.round(principalAmount),
          interestRatePer15Days,
          adminFee: Math.round(adminFee),
          tenorDays,
          disbursementMethod,
          overrideLtv,
          notes,
          items,
        }),
      });
      router.push(`/gadai/${res.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan SBG');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">Taksiran & Gadai Baru (SBG)</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Hitung nilai taksiran emas berdasarkan harga dasar hari ini dan terbitkan Surat Bukti Gadai
        </p>
      </div>

      {error && (
        <div className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Customer Selection */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
            <h3 className="font-semibold text-slate-900 mb-3">1. Pilih Nasabah</h3>
            <select
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Pilih Nasabah Terdaftar --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} — NIK {c.nik} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          {/* Collateral Items */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">2. Rincian Barang Jaminan Emas</h3>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      itemType: 'Kalung',
                      description: '',
                      karat: 'K22',
                      grossWeightGrams: 5,
                      stoneDeductionGrams: 0,
                      vaultSlot: 'BRK-A1-03',
                      photoKeys: [],
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Tambah Barang
              </button>
            </div>

            {items.map((item, idx) => {
              const rate = rateMap.get(item.karat);
              const net = Math.max(
                0,
                Number((item.grossWeightGrams - item.stoneDeductionGrams).toFixed(3))
              );
              const val = rate ? Math.floor(net * rate.pricePerGram) : 0;

              return (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-emerald-900">
                      Barang #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Jenis Barang
                      </label>
                      <select
                        value={item.itemType}
                        onChange={(e) => updateItem(idx, { itemType: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                      >
                        <option value="Logam Mulia">Logam Mulia (Antam/UBS)</option>
                        <option value="Cincin">Cincin</option>
                        <option value="Kalung">Kalung</option>
                        <option value="Gelang">Gelang</option>
                        <option value="Anting">Anting</option>
                        <option value="Liontin">Liontin</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Karat / Kemurnian
                      </label>
                      <select
                        value={item.karat}
                        onChange={(e) =>
                          updateItem(idx, { karat: e.target.value as ItemDraft['karat'] })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                      >
                        {Object.entries(KARAT_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Lokasi Slot Brankas
                      </label>
                      <input
                        type="text"
                        required
                        value={item.vaultSlot}
                        onChange={(e) => updateItem(idx, { vaultSlot: e.target.value })}
                        placeholder="BRK-A1-02"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Berat Kotor (gram)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.1"
                        required
                        value={item.grossWeightGrams}
                        onChange={(e) =>
                          updateItem(idx, { grossWeightGrams: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Potongan Batu (gram)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.stoneDeductionGrams}
                        onChange={(e) =>
                          updateItem(idx, { stoneDeductionGrams: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <span className="text-xs text-slate-500">Berat Bersih / Taksiran</span>
                      <span className="text-sm font-bold text-emerald-900 tabular-nums">
                        {net} g · {formatIDR(val)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Deskripsi / Kondisi Fisik
                    </label>
                    <input
                      type="text"
                      required
                      value={item.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                      placeholder="Contoh: Cap toko 750, sedikit goresan halus"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>

                  <div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-emerald-800 cursor-pointer hover:underline">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingIdx === idx
                        ? 'Mengunggah foto...'
                        : `Unggah Foto Barang (${item.photoKeys.length} terunggah)`}
                      {item.photoKeys.length > 0 && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(idx, e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Summary & Loan Terms */}
        <div className="space-y-6">
          <div className="bg-emerald-950 text-white p-6 rounded-xl shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Calculator className="w-4 h-4" />
              Kalkulator Taksiran
            </div>
            <div className="flex justify-between text-sm text-emerald-200">
              <span>Total Berat Bersih</span>
              <span className="font-semibold text-white tabular-nums">
                {summary.totalNetGrams} gram
              </span>
            </div>
            <div className="flex justify-between text-sm text-emerald-200">
              <span>Total Nilai Taksiran</span>
              <span className="font-semibold text-white tabular-nums">
                {formatIDR(summary.appraisedTotal)}
              </span>
            </div>
            <div className="pt-2 border-t border-emerald-800 flex justify-between items-baseline">
              <span className="text-sm text-emerald-200">Maksimal Pinjaman</span>
              <span className="text-xl font-bold text-amber-400 tabular-nums">
                {formatIDR(summary.maxLoanTotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPrincipalAmount(summary.maxLoanTotal)}
              className="w-full py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-xs font-semibold text-amber-200 transition cursor-pointer"
            >
              Gunakan Plafon Maksimal
            </button>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-semibold text-slate-900">3. Ketentuan Pinjaman</h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Uang Pinjaman (IDR) *
              </label>
              <input
                type="number"
                required
                min={50000}
                step={50000}
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-bold text-base tabular-nums"
              />
              <p className="text-xs text-slate-500 mt-1">
                LTV Pinjaman: <strong className="text-slate-800">{effectiveLtv}%</strong>
              </p>
            </div>

            {principalAmount > summary.maxLoanTotal && canOverrideLtv && (
              <label className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideLtv}
                  onChange={(e) => setOverrideLtv(e.target.checked)}
                />
                <span>Setujui Override LTV (Otoritas Kepala Cabang/Admin)</span>
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sewa Modal (% / 15hr)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="10"
                  value={interestRatePer15Days}
                  onChange={(e) => setInterestRatePer15Days(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tenor (Hari)
                </label>
                <input
                  type="number"
                  step="15"
                  min="15"
                  max="360"
                  value={tenorDays}
                  onChange={(e) => setTenorDays(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Biaya Admin (IDR)
                </label>
                <input
                  type="number"
                  step="5000"
                  min="0"
                  value={adminFee}
                  onChange={(e) => setAdminFee(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pencairan
                </label>
                <select
                  value={disbursementMethod}
                  onChange={(e) => setDisbursementMethod(e.target.value as 'TUNAI' | 'TRANSFER')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="TUNAI">Tunai</option>
                  <option value="TRANSFER">Transfer Bank</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !customerId || principalAmount <= 0}
              className="w-full py-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white font-semibold text-sm transition cursor-pointer"
            >
              {submitting ? 'Menerbitkan SBG...' : 'Terbitkan Surat Bukti Gadai'}
            </button>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
