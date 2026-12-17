'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  FileText,
  PlusCircle,
  ShieldCheck,
  Coins,
  LogOut,
  Building2,
  KeyRound,
  X,
} from 'lucide-react';
import { clearAuthSession, getStoredUser, StaffUser, apiFetch } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';

const NAV_ITEMS = [
  { href: '/', label: 'Dasbor', icon: LayoutDashboard },
  { href: '/gadai', label: 'Daftar Gadai (SBG)', icon: FileText },
  { href: '/gadai/baru', label: 'Gadai Baru', icon: PlusCircle },
  { href: '/nasabah', label: 'Nasabah & KYC', icon: Users },
  { href: '/brankas', label: 'Brankas', icon: ShieldCheck },
  { href: '/harga-emas', label: 'Harga Emas', icon: Coins },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<StaffUser | null>(null);
  const [ready, setReady] = useState(false);

  // Change password modal state
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    const stored = getStoredUser();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setUser(stored);
    setReady(true);
  }, [router]);

  async function handleLogout() {
    try {
      const refreshToken = localStorage.getItem('gadai_refresh_token');
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // ignore logout error
    } finally {
      clearAuthSession();
      router.replace('/login');
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    if (newPassword.length < 8) {
      setPwError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setPwSaving(true);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwOpen(false);
      clearAuthSession();
      router.replace('/login');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Gagal mengubah kata sandi');
    } finally {
      setPwSaving(false);
    }
  }

  if (!ready || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Memuat sistem Gadai Emas...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 bg-emerald-950 text-emerald-50 flex flex-col shrink-0">
        <div className="p-5 border-b border-emerald-900">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-emerald-950 flex items-center justify-center font-bold text-lg">
              G
            </div>
            <div>
              <h1 className="font-bold text-base tracking-tight text-white">Gadai Emas</h1>
              <p className="text-xs text-emerald-300">Back-Office Cabang</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href ||
                  (item.href !== '/gadai' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-800 text-amber-300 shadow-sm'
                    : 'text-emerald-100/80 hover:bg-emerald-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-emerald-900 space-y-3">
          <div className="flex items-start gap-2 text-xs text-emerald-200">
            <Building2 className="w-4 h-4 mt-0.5 text-amber-400 shrink-0" />
            <div>
              <p className="font-medium text-white">{user.branchName}</p>
              <p className="text-emerald-300/80 mt-0.5">{user.name}</p>
              <span className="inline-block mt-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[11px] font-semibold">
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setPwError('');
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                setPwOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-xs font-medium text-emerald-100 transition cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Sandi
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-xs font-medium text-emerald-100 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto p-6 md:p-8">{children}</div>
      </main>

      {/* Change Password Modal */}
      {pwOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Ganti Kata Sandi</h3>
              <button
                onClick={() => setPwOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              {pwError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                  {pwError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Sandi Saat Ini *
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Sandi Baru (min. 8 karakter) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Konfirmasi Kata Sandi Baru *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {pwSaving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
