'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Search, UserPlus, Upload, X, CheckCircle2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, uploadImage } from '@/lib/api';

interface Customer {
  id: string;
  nik: string;
  fullName: string;
  phone: string;
  address: string;
  ktpPhotoKey?: string | null;
  ktpPhotoUrl?: string | null;
  notes?: string | null;
  isBlacklisted: boolean;
  _count?: { pawnLoans: number };
}

export default function NasabahPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Form states
  const [nik, setNik] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [ktpPhotoKey, setKtpPhotoKey] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCustomers = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ data: Customer[] }>(
        `/customers${query ? `?q=${encodeURIComponent(query)}` : ''}`
      );
      setCustomers(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers('');
  }, [loadCustomers]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const res = await uploadImage(file, 'ktp');
      setKtpPhotoKey(res.key);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunggah foto KTP');
    } finally {
      setUploading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiFetch('/customers', {
        method: 'POST',
        body: JSON.stringify({ nik, fullName, phone, address, notes, ktpPhotoKey }),
      });
      setShowModal(false);
      setNik('');
      setFullName('');
      setPhone('');
      setAddress('');
      setNotes('');
      setKtpPhotoKey(null);
      loadCustomers(search);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data nasabah');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Nasabah & KYC</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola data identitas nasabah (KTP / NIK) dan riwayat gadai
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Nasabah
        </button>
      </div>

      {/* Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadCustomers(search);
        }}
        className="mb-5 flex gap-2"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIK (16 digit), atau nomor HP..."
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

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-5 py-3">NIK (KTP)</th>
                <th className="text-left px-5 py-3">Nama Lengkap</th>
                <th className="text-left px-5 py-3">No. Telepon</th>
                <th className="text-left px-5 py-3">Alamat</th>
                <th className="text-center px-5 py-3">Foto KTP</th>
                <th className="text-center px-5 py-3">Total SBG</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Memuat data nasabah...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Tidak ada nasabah ditemukan.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-slate-800">{c.nik}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{c.fullName}</td>
                    <td className="px-5 py-3.5 text-slate-600">{c.phone}</td>
                    <td className="px-5 py-3.5 text-slate-600 max-w-xs truncate">{c.address}</td>
                    <td className="px-5 py-3.5 text-center">
                      {c.ktpPhotoUrl ? (
                        <a
                          href={c.ktpPhotoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-emerald-800 hover:underline"
                        >
                          Lihat KTP
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">Belum ada</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center font-semibold text-slate-800">
                      {c._count?.pawnLoans ?? 0}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Registrasi Nasabah Baru (KYC)</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NIK KTP (16 Digit) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  pattern="\d{16}"
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, ''))}
                  placeholder="3171041205880001"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sesuai KTP"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Handphone *
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat Domisili *
                </label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Foto KTP (Opsional — S3/MinIO)
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-300 hover:border-emerald-600 cursor-pointer text-sm text-slate-600">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploading
                      ? 'Mengunggah...'
                      : ktpPhotoKey
                      ? 'Foto KTP berhasil diunggah'
                      : 'Pilih file foto KTP (JPG/PNG)'}
                  </span>
                  {ktpPhotoKey && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploading}
                  className="px-5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Nasabah'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
