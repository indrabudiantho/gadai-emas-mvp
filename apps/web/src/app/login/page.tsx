'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Coins, Lock, Mail } from 'lucide-react';
import { apiFetch, saveAuthSession, StaffUser } from '@/lib/api';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@gadaiemas.id' },
  { label: 'Kepala Cabang', email: 'kepala.cabang@gadaiemas.id' },
  { label: 'Penaksir', email: 'penaksir@gadaiemas.id' },
  { label: 'Kasir', email: 'kasir@gadaiemas.id' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('penaksir@gadaiemas.id');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        user: StaffUser;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      saveAuthSession(res);
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-emerald-900 px-8 py-7 text-white text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-500 text-emerald-950 flex items-center justify-center mx-auto mb-3 shadow">
            <Coins className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Sistem Back-Office Gadai Emas</h1>
          <p className="text-emerald-200 text-sm mt-1">Masuk dengan akun petugas cabang Anda</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Petugas</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none"
                placeholder="nama@gadaiemas.id"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Kata Sandi</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white font-semibold text-sm transition cursor-pointer"
          >
            {loading ? 'Memproses...' : 'Masuk'}
          </button>

          <div className="pt-4 border-t border-slate-200">
            <p className="text-xs text-slate-500 mb-2 font-medium">Akun Demo Cepat (Password: Password123!):</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Password123!');
                  }}
                  className="text-left px-3 py-1.5 rounded-md border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 text-xs text-slate-700 transition cursor-pointer"
                >
                  <span className="font-semibold block">{acc.label}</span>
                  <span className="text-[11px] text-slate-500 truncate block">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
