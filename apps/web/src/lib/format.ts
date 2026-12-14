export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}

export function formatDateID(dateStr: string | Date): string {
  if (!dateStr) return '-';
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeID(dateStr: string | Date): string {
  if (!dateStr) return '-';
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const KARAT_LABELS: Record<string, string> = {
  K24: '24K (99.9%)',
  K22: '22K (91.6%)',
  K18: '18K (75.0%)',
  K14: '14K (58.5%)',
};

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Admin',
  KEPALA_CABANG: 'Kepala Cabang',
  PENAKSIR: 'Penaksir',
  KASIR: 'Kasir',
};

export const LOAN_STATUS_STYLE: Record<string, { label: string; className: string }> = {
  AKTIF: { label: 'Aktif', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  DIPERPANJANG: { label: 'Diperpanjang', className: 'bg-sky-100 text-sky-800 border-sky-200' },
  JATUH_TEMPO: { label: 'Jatuh Tempo', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  SIAP_LELANG: { label: 'Siap Lelang', className: 'bg-rose-100 text-rose-800 border-rose-200' },
  LUNAS: { label: 'Lunas', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  LELANG: { label: 'Terlelang', className: 'bg-purple-100 text-purple-800 border-purple-200' },
};

export const VAULT_STATUS_STYLE: Record<string, { label: string; className: string }> = {
  DI_BRANKAS: { label: 'Di Brankas', className: 'bg-emerald-100 text-emerald-800' },
  DISERAHKAN: { label: 'Diserahkan', className: 'bg-slate-100 text-slate-700' },
  SIAP_LELANG: { label: 'Siap Lelang', className: 'bg-rose-100 text-rose-800' },
  TERLELANG: { label: 'Terlelang', className: 'bg-purple-100 text-purple-800' },
};
