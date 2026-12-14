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
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-xs font-medium text-emerald-100 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto p-6 md:p-8">{children}</div>
      </main>
    </div>
  );
}
