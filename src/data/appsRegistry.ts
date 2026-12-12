export interface RegisteredApp {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  status: 'available' | 'maintenance';
  statusLabel: string;
  sourceUrl: string;
  iconType: 'camera' | 'music' | 'drive' | 'design';
}

export const REGISTERED_APPS: RegisteredApp[] = [
  {
    id: 'fotowe',
    slug: 'Fotowe',
    name: 'FOTOWE',
    category: 'Desain & Fotografi',
    description:
      'Aplikasi editor foto dan pas foto digital untuk membuat, mengatur, dan mencetak pas foto dengan berbagai ukuran.',
    status: 'available',
    statusLabel: 'Tersedia',
    sourceUrl: '/Aplikasi/Fotowe',
    iconType: 'camera',
  },
  {
    id: 'musikwe',
    slug: 'Musikwe',
    name: 'MusikWe (.MUSIKWE)',
    category: 'Musik & Hiburan Tim',
    description:
      'Pemutar musik kolaboratif dengan antrean request, voting lagu, lirik sinkron, playlist, serta pemutaran YouTube dan audio.',
    status: 'available',
    statusLabel: 'Tersedia',
    sourceUrl: '/Aplikasi/Musikwe',
    iconType: 'music',
  },
  {
    id: 'wedrive',
    slug: 'Wedrive',
    name: 'WEDRIVE',
    category: 'Penyimpanan Cloud',
    description:
      'Penyimpanan cloud pribadi dan tim untuk menyimpan, mengelola folder, pratinjau media, serta berbagi berkas dengan kuota 5 TB per akun.',
    status: 'available',
    statusLabel: 'Tersedia',
    sourceUrl: '/Aplikasi/Wedrive',
    iconType: 'drive',
  },
  {
    id: 'wedesain',
    slug: 'wedesain',
    name: 'WeDesain',
    category: 'Desain Grafis & Web',
    description:
      'Editor desain visual dan halaman interaktif lengkap dengan template siap pakai, unggah media, riwayat versi, preferensi tema, dan publikasi instan.',
    status: 'available',
    statusLabel: 'Tersedia',
    sourceUrl: '/Aplikasi/wedesain',
    iconType: 'design',
  },
];

export function findAppBySlug(slug?: string | null): RegisteredApp | undefined {
  if (!slug) return undefined;
  const normalized = slug.trim().toLowerCase();
  return REGISTERED_APPS.find(
    (app) => app.slug.toLowerCase() === normalized || app.id.toLowerCase() === normalized
  );
}
