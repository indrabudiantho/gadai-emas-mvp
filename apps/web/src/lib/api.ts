const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'KEPALA_CABANG' | 'PENAKSIR' | 'KASIR';
  branchId: string;
  branchName: string;
}

const ACCESS_KEY = 'gadai_access_token';
const REFRESH_KEY = 'gadai_refresh_token';
const USER_KEY = 'gadai_staff_user';

export function getStoredUser(): StaffUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StaffUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(data: {
  accessToken: string;
  refreshToken: string;
  user: StaffUser;
}) {
  localStorage.setItem(ACCESS_KEY, data.accessToken);
  localStorage.setItem(REFRESH_KEY, data.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

export function clearAuthSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

async function tryRefreshToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return null;

  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    clearAuthSession();
    return null;
  }

  const data = await res.json();
  localStorage.setItem(ACCESS_KEY, data.accessToken);
  localStorage.setItem(REFRESH_KEY, data.refreshToken);
  return data.accessToken;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (res.status === 401 && typeof window !== 'undefined') {
    const newToken = await tryRefreshToken();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    } else {
      window.location.href = '/login';
      throw new Error('Sesi berakhir, silakan masuk kembali');
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: 'Permintaan gagal' }));
    throw new Error(errBody.error || `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export async function uploadImage(
  file: File,
  folder: 'ktp' | 'collateral'
): Promise<{ key: string; url: string }> {
  const form = new FormData();
  form.append('file', file);
  form.append('folder', folder);
  const res = await apiFetch<{ data: { key: string; url: string } }>('/uploads', {
    method: 'POST',
    body: form,
  });
  return res.data;
}

export async function openPdfInNewTab(path: string, filename: string): Promise<void> {
  const token = localStorage.getItem(ACCESS_KEY);
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Gagal mengunduh dokumen PDF');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  }
}
