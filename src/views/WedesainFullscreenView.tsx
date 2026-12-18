import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import {
  buildWedesainDownloadUrl,
  buildWedesainViewUrl,
  extractWedesainStoragePath,
  getRememberedWedesainBlobUrl,
  normalizeCropValue,
  normalizeExportDefaults,
  normalizeWedesainAssetUrl,
  rememberWedesainMediaBlob,
  syncWedesainSession,
  wedesainApi,
  WedesainCropMap,
  WedesainCropValue,
  WedesainExportDefaults,
  WedesainMediaItem,
  WedesainProjectSummary,
  WedesainVersionItem,
} from '../utils/wedesainApi';
import '../styles/wedesain.css';

export interface WedesainFullscreenViewProps {
  userId?: string | number;
  userEmail?: string;
  userName?: string;
  onBackToHub: () => void;
}

type TemplateId = 'berita' | 'lomba' | 'loker' | 'koran1' | 'koran2' | 'juara' | 'ultah';
type SidebarTab = 'tp' | 'gp' | 'ed';
type ModalKind = null | 'size' | 'exp' | 'ver';
type SlotKey = 'foto' | 'foto2' | 'foto3' | 'logo';

interface ElementStyleOverride {
  text?: string;
  font?: string;
  color?: string;
  bg?: string;
  weight?: number | string;
  italic?: string;
  size?: number;
  deco?: string;
  align?: string;
  ls?: number;
  lh?: number;
  mt?: number;
  pad?: number;
  x?: number;
  y?: number;
  rot?: number;
  sc?: number;
  op?: number;
  hide?: number;
  z?: number;
}

interface EditorState {
  tpl: TemplateId;
  size: string;
  tanggal: string;
  waktu: string;
  foto: string;
  foto2: string;
  foto3: string;
  logo: string;
  spons: string;
  mode: 'page' | 'block';
  ig: string;
  wa: string;
  yt: string;
  kategori: string;
  judul: string;
  desk: string;
  cta: string;
  lokasi: string;
  koran: string;
  org: string;
  sorot: string;
  sorot2: string;
  kontak: string;
  nm1: string;
  nm2: string;
  nm3: string;
  ds1: string;
  ds2: string;
  ds3: string;
  cnt: number;
  show: Record<string, number>;
  store: Record<string, any>;
  sty: Record<string, ElementStyleOverride>;
  crops: WedesainCropMap;
}

interface FormFieldItem {
  key: string;
  label: string;
  type: 'heading' | 'text' | 'area' | 'date' | 'time' | 'file' | 'seg';
}

const ICONS: Record<string, string> = {
  bars: '<path d="M7 17V9M12 17V6M17 17v-5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  size: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
  file: '<path d="M7 3h8l4 4v14H7z"/><path d="M14 3v5h5"/>',
  logout: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  dots: '<path d="M12 5v.01M12 12v.01M12 19v.01"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  plus: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  sliders: '<path d="M6 4v6M6 14v6M12 4v10M12 18v2M18 4v2M18 10v10M4 12h4M10 16h4M16 8h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  userplus: '<circle cx="10" cy="8" r="3"/><path d="M4 20c0-4 3-6 6-6M17 9v6M14 12h6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>',
  minus: '<path d="M6 12h12"/>',
  plusS: '<path d="M12 6v12M6 12h12"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  tablet: '<rect x="6" y="3" width="12" height="18" rx="2"/>',
  mobile: '<rect x="8" y="3" width="8" height="18" rx="2"/>',
  mail: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M4 8l8 6 8-6"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
};

const BLOCKS: Array<[string, string, 't' | 'f', string]> = [
  ['berita', 'Berita', 't', '<path d="M8 10h38M14 18h26M14 25h26" />'],
  ['lomba', 'Lomba', 't', '<rect x="8" y="6" width="18" height="26"/><rect x="30" y="6" width="16" height="26" /><path d="M12 26h10"/>'],
  ['loker', 'Loker', 't', '<rect x="8" y="12" width="38" height="20" rx="2"/><path d="M20 12V8h14v4"/>'],
  ['koran1', 'Koran Gradasi', 't', '<rect x="12" y="4" width="30" height="32" rx="2"/><path d="M17 12h20M17 19h9M17 26h20"/>'],
  ['koran2', 'Koran Biru', 't', '<rect x="10" y="6" width="34" height="28" rx="1"/><path d="M14 12h26M14 17h10M28 17h12v8H28z"/>'],
  ['foto', 'Foto', 'f', '<rect x="8" y="6" width="38" height="28" rx="2"/><path d="M8 28l10-9 10 8 6-5 12 9"/>'],
  ['jadwal', 'Jadwal', 'f', '<rect x="8" y="8" width="12" height="12"/><rect x="21" y="8" width="12" height="12"/><rect x="34" y="8" width="12" height="12"/><path d="M8 28h38"/>'],
  ['tombol', 'Tombol', 'f', '<path d="M10 10h34M10 17h34"/><rect x="14" y="24" width="26" height="9" rx="4"/>'],
  ['sosial', 'Sosial', 'f', '<circle cx="16" cy="20" r="6"/><circle cx="29" cy="20" r="6"/><circle cx="42" cy="20" r="6"/>'],
  ['sponsor', 'Sponsor', 'f', '<path d="M6 12h14M24 12h10M38 12h10M6 26h10M20 26h14M38 26h10"/>'],
];

const TEMPLATES: Array<[TemplateId, string, string, string]> = [
  ['berita', 'Berita', 'Kabar dan pengumuman', 'berita'],
  ['lomba', 'Lomba', 'Pendaftaran dan jadwal lomba', 'lomba'],
  ['loker', 'Lowongan kerja', 'Posisi dan batas lamaran', 'loker'],
  ['koran1', 'Koran Gradasi', 'Poster koran dipegang tangan', 'koran'],
  ['koran2', 'Koran Biru', 'Koran dengan angka sorotan', 'koran'],
  ['juara', 'Pemenang Lomba', 'Satu sampai tiga foto juara', 'lomba'],
  ['ultah', 'Ulang Tahun', 'Ucapan dengan bingkai foto', 'ucapan'],
];

const TEMPLATE_CHIPS: Array<[string, string]> = [
  ['all', 'Semua'],
  ['berita', 'Berita'],
  ['lomba', 'Lomba'],
  ['loker', 'Loker'],
  ['koran', 'Koran'],
  ['ucapan', 'Ucapan'],
];

const DEF: Record<TemplateId, Record<string, any>> = {
  berita: {
    org: 'Weberita',
    kategori: 'Kabar terbaru',
    judul: 'Perpustakaan Kota Buka 24 Jam.',
    desk: 'Mulai bulan depan, perpustakaan pusat melayani pelajar dan pekerja malam sepanjang hari.',
    cta: 'Baca selengkapnya',
    lokasi: 'Medan',
  },
  lomba: {
    org: 'Weberita',
    kategori: 'Pendaftaran dibuka',
    judul: 'Lomba Desain Poster Pelajar.',
    desk: 'Terbuka untuk SMA dan SMK se-Sumatera Utara. Kirim satu karya orisinal bertema lingkungan.',
    cta: 'Daftar sekarang',
    lokasi: 'Daring',
  },
  loker: {
    org: 'Weberita',
    kategori: 'Kami sedang mencari',
    judul: 'Content Writer Penuh Waktu.',
    desk: 'Menulis artikel harian, menyunting naskah kontributor, dan menjaga gaya bahasa redaksi.',
    cta: 'Lamar sekarang',
    lokasi: 'Medan, hybrid',
  },
  koran1: {
    kategori: 'Jadilah bagian dari tim kami',
    judul: 'Kami sedang mencari',
    desk: 'Posisi tersedia:\n• Digital Marketing\n• Content Creator\n• Videografer dan Editor\n• Client Manager\n• Sales Executive',
    cta: 'Sudah melamar?',
    lokasi: 'weberita.id',
    koran: 'WEBERITA TIMES',
    org: 'WEBERITA',
    kontak: 'Hubungi kami:\nEmail: hrd@weberita.id',
    ig: '@weberita',
    wa: '0812-0000-0000',
    yt: 'WeberitaTV',
  },
  koran2: {
    kategori: '#BersamaWeberita',
    judul: 'Segera daftarkan putra-putri Anda!',
    desk: 'Pendaftaran Gelombang 1 masih dibuka hingga 31 Desember 2026.',
    cta: 'Potongan biaya hingga',
    lokasi: 'Medan',
    koran: 'WEBERITA NEWS',
    org: 'Sekolah Contoh KB-TK-SD',
    sorot: '850 K',
    sorot2: 'Khusus pendaftaran gelombang 1',
    kontak: 'Kuota terbatas!\nHubungi admin atau kunjungi situs kami untuk formulir pendaftaran.',
    ig: '@weberita',
    wa: '0812-0000-0000',
    yt: 'WeberitaTV',
  },
  juara: {
    org: 'Diumumkan resmi di Instagram dan YouTube',
    kategori: 'Pengumuman Pemenang',
    judul: 'Juara Lomba Desain Poster',
    sorot2: 'Tingkat SMA dan SMK se-Sumatera Utara',
    nm1: 'Adinda Putri',
    nm2: 'Rafi Ahmad',
    nm3: 'Salsabila Nur',
    ds1: 'Poster Hutan Kita, SMAN 1 Medan',
    ds2: 'Poster Laut Bersih, SMKN 2 Binjai',
    ds3: 'Poster Udara Sehat, SMAN 5 Deli Serdang',
    cta: 'Selengkapnya di',
    lokasi: 'weberita.id',
    kontak: 'Narahubung:\n0812-0000-0000',
    cnt: 3,
  },
  ultah: {
    org: 'WEBERITA',
    judul: 'Selamat Ulang Tahun!',
    nm1: 'Kak Jheny',
    desk: 'Semoga panjang umur, sehat selalu, tercapai semua impian dan jangan lupa bahagia',
    ig: '@weberita',
    wa: '0812-0000-0000',
    yt: 'WeberitaTV',
  },
};

const EMOJI: Record<TemplateId, string> = {
  berita: '📰',
  lomba: '🏆',
  loker: '💼',
  koran1: '📰',
  koran2: '📰',
  juara: '🏆',
  ultah: '🎂',
};

const CONTENT_KEYS = [
  'kategori',
  'judul',
  'desk',
  'cta',
  'lokasi',
  'koran',
  'org',
  'sorot',
  'sorot2',
  'kontak',
  'nm1',
  'nm2',
  'nm3',
  'ds1',
  'ds2',
  'ds3',
  'cnt',
] as const;

const CAP: Record<string, string[]> = {
  main: ['foto', 'jadwal', 'tombol', 'sosial', 'sponsor'],
  koran1: ['foto', 'jadwal', 'tombol', 'sosial'],
  koran2: ['foto', 'jadwal', 'tombol', 'sosial'],
  juara: ['jadwal', 'tombol'],
  ultah: ['sosial'],
};

const MAX_LEN: Record<string, number> = {
  kategori: 28,
  judul: 90,
  desk: 300,
  cta: 30,
  lokasi: 40,
  koran: 24,
  org: 45,
  sorot: 8,
  sorot2: 50,
  kontak: 120,
  ig: 30,
  wa: 20,
  yt: 30,
  nm1: 30,
  nm2: 30,
  nm3: 30,
  ds1: 70,
  ds2: 70,
  ds3: 70,
  spons: 120,
};

const FONTS = [
  'Montserrat',
  'Poppins',
  'Instrument Serif',
  'Great Vibes',
  'Playfair Display',
  'Oswald',
  'Bebas Neue',
  'Lobster',
  'Pacifico',
  'Roboto',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Courier New',
];

const SIZES = ['640x960', '1080x1920', '1920x1080'];
const DPIS = [150, 200, 300, 450, 600];

const HAND_SVG =
  '<path d="M0 60Q10 30 50 28Q86 26 92 52Q96 70 78 78Q96 92 90 116Q84 140 48 146L0 200Z" fill="#f2c7a8"/><path d="M52 40q22-4 34 10M50 88q20 2 30-8" fill="none" stroke="#dca384" stroke-width="3" stroke-linecap="round"/>';

const SELECTABLE_SEL =
  '[data-o],#o-kategori,#o-judul,#o-desk,#o-tanggal,#o-waktu,#o-lokasi,#ctab,.nav,#spn>span,.limg,.pic,.mt,.tt,.od,.odd,.so,.wr,.bd3,.wt b,.yn i,.sp3 b,.soc i,.bl,.cf,.sp1,.bs,.hd,.c1,.ph2,.ph3,.dg1,.pp1,.pp2,.fr,.sp3,.wc,.col,.shp1,.shp2,.lg1,.lu,.cl,.cr,.ft3,.hd2,.rb2,.bg2';
const STATIC_SEL = '.wr,.bd3,.wt b,.yn i,.sp3 b,.soc i';

const DEFAULT_CROP: WedesainCropValue = { x: 0, y: 0, zoom: 1 };

function groupOf(tpl: TemplateId): string {
  if (tpl.startsWith('koran')) return tpl;
  if (tpl === 'juara' || tpl === 'ultah') return tpl;
  return 'main';
}

function contentForTemplate(tpl: TemplateId): Record<string, any> {
  const base: Record<string, any> = {};
  CONTENT_KEYS.forEach((k) => {
    base[k] = '';
  });
  base.cnt = 3;
  const def = DEF[tpl] || DEF.berita;
  Object.entries(def).forEach(([k, v]) => {
    if ((CONTENT_KEYS as readonly string[]).includes(k)) {
      base[k] = v;
    }
  });
  base.show = { foto: 1, jadwal: 1, tombol: 1, sosial: 1, sponsor: 1 };
  return base;
}

function createFreshState(defaultCrop: WedesainCropValue = DEFAULT_CROP, defaultSize = '640x960'): EditorState {
  const c = normalizeCropValue(defaultCrop);
  return {
    tpl: 'berita',
    size: SIZES.includes(defaultSize) ? defaultSize : '640x960',
    tanggal: '2026-12-20',
    waktu: '09:00',
    foto: '',
    foto2: '',
    foto3: '',
    logo: '',
    spons: 'Mercedes, emtax, ZIBA, pickyourtrail, pinecrow',
    mode: 'page',
    ig: '@weberita',
    wa: '0812-0000-0000',
    yt: 'WeberitaTV',
    store: {},
    sty: {},
    crops: {
      foto: { ...c },
      foto2: { ...c },
      foto3: { ...c },
    },
    ...(contentForTemplate('berita') as any),
  };
}

function formatDateLong(v: string): string {
  if (!v) return 'Tanggal belum diisi';
  const d = new Date(`${v}T00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatDateShort(v: string): string {
  if (!v) return '';
  const d = new Date(`${v}T00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatTimeWib(v: string): string {
  return v ? `${v.replace(':', '.')} WIB` : 'Waktu belum diisi';
}

function escapeHtml(s: string): string {
  return String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}

function rgbToHex(c: string): string {
  const m = (c || '').match(/\d+/g);
  return m
    ? '#' +
        m
          .slice(0, 3)
          .map((n) => Number(n).toString(16).padStart(2, '0'))
          .join('')
    : '#000000';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Exact anti-peyang cover geometry calculation.
 * Guarantees natural aspect ratio (dw / dh === nw / nh) in BOTH live DOM and html2canvas export.
 */
function computeCoverRect(
  cw: number,
  ch: number,
  nw: number,
  nh: number,
  crop: WedesainCropValue,
  collageTile?: string
): { dx: number; dy: number; dw: number; dh: number } {
  const safeCw = Math.max(1, cw);
  const safeCh = Math.max(1, ch);
  const safeNw = Math.max(1, nw);
  const safeNh = Math.max(1, nh);

  let effectiveZoom = clamp(Number(crop.zoom) || 1, 1, 3);
  let effectiveX = clamp(Number(crop.x) || 0, -100, 100);
  let effectiveY = clamp(Number(crop.y) || 0, -100, 100);

  // Koran1 collage secondary tiles get subtle detail crop offsets without CSS distortion
  if (collageTile === '2') {
    effectiveZoom = clamp(effectiveZoom * 1.45, 1.35, 3);
    effectiveX = clamp(effectiveX + 30, -100, 100);
    effectiveY = clamp(effectiveY + 24, -100, 100);
  } else if (collageTile === '3') {
    effectiveZoom = clamp(effectiveZoom * 1.45, 1.35, 3);
    effectiveX = clamp(effectiveX - 30, -100, 100);
    effectiveY = clamp(effectiveY - 24, -100, 100);
  }

  const baseScale = Math.max(safeCw / safeNw, safeCh / safeNh);
  const scale = baseScale * effectiveZoom;
  const dw = safeNw * scale;
  const dh = safeNh * scale;
  const overX = Math.max(0, dw - safeCw);
  const overY = Math.max(0, dh - safeCh);

  // Positive crop.x shifts photo right (revealing left area); positive crop.y shifts photo down
  const dx = (safeCw - dw) / 2 + (effectiveX / 100) * (overX / 2);
  const dy = (safeCh - dh) / 2 + (effectiveY / 100) * (overY / 2);

  return { dx, dy, dw, dh };
}

function applyExactPhotoGeometry(img: HTMLImageElement, crop: WedesainCropValue, collageTile?: string): void {
  const box = img.parentElement;
  if (!box || img.hidden) return;
  const cw = box.clientWidth || box.offsetWidth;
  const ch = box.clientHeight || box.offsetHeight;
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;

  if (!cw || !ch || !nw || !nh) {
    // Fallback before image natural dimensions resolve
    img.style.inset = '0';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.left = '';
    img.style.top = '';
    img.style.objectFit = 'cover';
    img.style.objectPosition = `${50 - crop.x * 0.5}% ${50 - crop.y * 0.5}%`;
    img.style.transform = crop.zoom > 1 ? `scale(${crop.zoom})` : 'none';
    return;
  }

  const { dx, dy, dw, dh } = computeCoverRect(cw, ch, nw, nh, crop, collageTile);
  img.style.inset = 'auto';
  img.style.left = `${dx}px`;
  img.style.top = `${dy}px`;
  img.style.width = `${dw}px`;
  img.style.height = `${dh}px`;
  img.style.objectFit = 'fill';
  img.style.objectPosition = '50% 50%';
  img.style.transform = 'none';
}

function resolveDisplaySrc(raw?: string): string {
  if (!raw) return '';
  const cached = getRememberedWedesainBlobUrl(raw);
  if (cached) return cached;
  return normalizeWedesainAssetUrl(raw);
}

async function loadExportableImage(src: string): Promise<{ img: HTMLImageElement; tempUrl?: string } | null> {
  if (!src) return null;
  const resolved = resolveDisplaySrc(src);
  const loadFromUrl = (url: string, withCors: boolean) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const im = new Image();
      if (withCors && !url.startsWith('blob:') && !url.startsWith('data:')) {
        im.crossOrigin = 'anonymous';
      }
      im.onload = () => resolve(im.naturalWidth > 0 ? im : null);
      im.onerror = () => resolve(null);
      im.src = url;
    });

  // 1. Blob / data URL directly
  if (resolved.startsWith('blob:') || resolved.startsWith('data:')) {
    const im = await loadFromUrl(resolved, false);
    if (im) return { img: im };
  }

  // 2. Fetch as CORS blob so canvas is guaranteed untainted
  for (const creds of ['include', 'omit'] as RequestCredentials[]) {
    try {
      const resp = await fetch(resolved, { mode: 'cors', credentials: creds });
      if (resp.ok) {
        const blob = await resp.blob();
        if (blob.size > 0) {
          const tempUrl = URL.createObjectURL(blob);
          const im = await loadFromUrl(tempUrl, false);
          if (im) return { img: im, tempUrl };
          URL.revokeObjectURL(tempUrl);
        }
      }
    } catch {
      // fallback below
    }
  }

  // 3. Direct crossOrigin anonymous load
  const corsIm = await loadFromUrl(resolved, true);
  if (corsIm) return { img: corsIm };

  return null;
}

const IconSvg: React.FC<{ name: string; className?: string }> = ({ name, className = 'i' }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: ICONS[name] || '' }}
  />
);

// IndexedDB local backup cache (never loses work even offline)
function openLocalDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('weberita_wedesain', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('p')) {
          req.result.createObjectStore('p', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveLocalCache(record: {
  id: string;
  name: string;
  updated: number;
  dpi: number;
  data: EditorState;
}): Promise<void> {
  const db = await openLocalDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('p', 'readwrite');
      tx.objectStore('p').put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function listLocalCache(): Promise<WedesainProjectSummary[]> {
  const db = await openLocalDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('p', 'readonly');
      const req = tx.objectStore('p').getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        resolve(rows.sort((a: any, b: any) => (b.updated || 0) - (a.updated || 0)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function deleteLocalCache(id: string | number): Promise<void> {
  const db = await openLocalDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('p', 'readwrite');
      tx.objectStore('p').delete(String(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function getFormFields(st: EditorState): FormFieldItem[] {
  const g = groupOf(st.tpl);
  const isOn = (b: string) => CAP[g].includes(b) && Boolean(st.show[b]);
  const list: FormFieldItem[] = [];
  const f = (key: string, label: string, type: FormFieldItem['type'] = 'text') => list.push({ key, label, type });
  const h = (label: string) => list.push({ key: `#-${label}-${list.length}`, label, type: 'heading' });
  const pic = (key: SlotKey, label: string) => list.push({ key, label, type: 'file' });
  const when = (withTime: boolean) => {
    if (isOn('jadwal')) {
      f('tanggal', 'Tanggal', 'date');
      if (withTime) f('waktu', 'Waktu', 'time');
    }
  };
  const sos = () => {
    if (isOn('sosial')) {
      h('Media sosial');
      f('ig', 'Instagram');
      f('wa', 'WhatsApp');
      f('yt', 'YouTube');
    }
  };
  const logo = () => pic('logo', 'Logo');

  if (g === 'main') {
    h('Teks');
    f('kategori', 'Label kecil');
    f('judul', 'Judul');
    f('desk', 'Deskripsi', 'area');
    if (isOn('jadwal')) {
      h('Jadwal');
      when(true);
      f('lokasi', 'Lokasi');
    }
    if (isOn('tombol')) {
      h('Tombol');
      f('cta', 'Teks tombol');
    }
    h('Identitas');
    f('org', 'Nama brand (atas)');
    logo();
    if (isOn('foto')) {
      h('Foto');
      pic('foto', 'Foto utama');
    }
    if (isOn('sponsor')) {
      h('Sponsor');
      f('spons', 'Sponsor (pisahkan koma)');
    }
  }

  if (g === 'koran1' || g === 'koran2') {
    const isBlue = g === 'koran2';
    h('Kepala koran');
    f('koran', 'Nama koran');
    f('kategori', isBlue ? 'Tagar kanan atas' : 'Teks di bawah nama koran');
    f('org', 'Nama organisasi');
    logo();
    h('Isi');
    f('judul', 'Judul');
    f('desk', 'Deskripsi', 'area');
    f('lokasi', 'Lokasi atau situs');
    when(true);
    if (isOn('tombol')) {
      f('cta', isBlue ? 'Teks pita biru' : 'Teks kotak pertanyaan');
    }
    if (isBlue) {
      f('sorot', 'Angka sorotan');
      f('sorot2', 'Teks sorotan');
    }
    f('kontak', 'Kontak atau ajakan', 'area');
    if (isOn('foto')) {
      h('Foto');
      pic('foto', 'Foto koran');
    }
    sos();
  }

  if (g === 'juara') {
    h('Judul');
    f('org', 'Teks paling atas');
    f('kategori', 'Label kecil');
    f('judul', 'Judul');
    f('sorot2', 'Tema');
    when(false);
    h('Pemenang');
    list.push({ key: 'cnt', label: 'Jumlah pemenang', type: 'seg' });
    for (let i = 1; i <= st.cnt; i++) {
      h(`Juara ${i}`);
      f(`nm${i}`, 'Nama');
      f(`ds${i}`, 'Keterangan');
      pic((i > 1 ? `foto${i}` : 'foto') as SlotKey, `Foto juara ${i}`);
    }
    h('Bagian bawah');
    f('kontak', 'Narahubung', 'area');
    if (isOn('tombol')) {
      f('cta', 'Teks ajakan');
      f('lokasi', 'Situs');
    }
  }

  if (g === 'ultah') {
    h('Ucapan');
    f('judul', 'Judul ucapan');
    f('nm1', 'Nama yang berulang tahun');
    f('desk', 'Doa dan harapan', 'area');
    h('Foto');
    pic('foto', 'Foto');
    h('Identitas');
    f('org', 'Nama brand (atas)');
    logo();
    sos();
  }

  return list;
}

export const WedesainFullscreenView: React.FC<WedesainFullscreenViewProps> = ({
  userId,
  userEmail,
  userName,
  onBackToHub,
}) => {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const fitRef = useRef<HTMLDivElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const inspRef = useRef<HTMLDivElement | null>(null);
  const ctxRef = useRef<HTMLDivElement | null>(null);
  const loadFileRef = useRef<HTMLInputElement | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('wb-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('tp');
  const [tplFilter, setTplFilter] = useState<string>('all');
  const [blockSearch, setBlockSearch] = useState<string>('');
  const [modal, setModal] = useState<ModalKind>(null);
  const [homeOpen, setHomeOpen] = useState<boolean>(true);
  const [projectName, setProjectName] = useState<string>('Proyek WEBERITA');
  const [projectId, setProjectId] = useState<string | number | null>(null);
  const [publishedUrl, setPublishedUrl] = useState<string>('');
  const [publishedSlug, setPublishedSlug] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [defaultCrop, setDefaultCrop] = useState<WedesainCropValue>(DEFAULT_CROP);
  const [exportOpts, setExportOpts] = useState<WedesainExportDefaults>({
    dpi: 150,
    fmt: 'png',
    cs: 'srgb',
    quality: 0.95,
    size: '640x960',
  });
  const [state, setState] = useState<EditorState>(() => createFreshState());
  const [projects, setProjects] = useState<WedesainProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState<boolean>(false);
  const [mediaItems, setMediaItems] = useState<WedesainMediaItem[]>([]);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [versions, setVersions] = useState<WedesainVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState<boolean>(false);
  const [busyExport, setBusyExport] = useState<boolean>(false);
  const [busyPublish, setBusyPublish] = useState<boolean>(false);
  const [savingCloud, setSavingCloud] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [activeCropSlot, setActiveCropSlot] = useState<SlotKey>('foto');

  // Home creation wizard state
  const [newProjName, setNewProjName] = useState<string>('');
  const [newProjTpl, setNewProjTpl] = useState<TemplateId>('berita');
  const [newProjSize, setNewProjSize] = useState<string>('640x960');
  const [newProjDpi, setNewProjDpi] = useState<number>(150);

  // Refs synced with latest state for imperative canvas engine
  const stateRef = useRef<EditorState>(state);
  const projectIdRef = useRef<string | number | null>(projectId);
  const projectNameRef = useRef<string>(projectName);
  const exportOptsRef = useRef<WedesainExportDefaults>(exportOpts);
  const zoomRef = useRef<number>(zoom);
  const themeRef = useRef<'light' | 'dark'>(theme);
  const homeOpenRef = useRef<boolean>(homeOpen);

  stateRef.current = state;
  projectIdRef.current = projectId;
  projectNameRef.current = projectName;
  exportOptsRef.current = exportOpts;
  zoomRef.current = zoom;
  themeRef.current = theme;
  homeOpenRef.current = homeOpen;

  // Undo/Redo history & timers
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const toastTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const cropTimerRef = useRef<number | null>(null);
  const commitTimerRef = useRef<number | null>(null);
  const curSelRef = useRef<string>('');
  const editingElRef = useRef<HTMLElement | null>(null);
  const styleClipRef = useRef<ElementStyleOverride | null>(null);

  const displayName = useMemo(() => {
    const clean = (userName || '').trim();
    if (clean) return clean;
    if (userEmail) return userEmail.split('@')[0];
    return 'Pengguna';
  }, [userName, userEmail]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2400);
  }, []);

  const slugify = useCallback((name?: string) => {
    return (
      (name || projectNameRef.current || 'weberita')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'weberita'
    );
  }, []);

  // Inject WEBERITA Google Fonts cleanly once
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('wedesain-google-fonts')) {
      const link = document.createElement('link');
      link.id = 'wedesain-google-fonts';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,500;0,600;0,800;1,800&family=Poppins:wght@400;500;600&family=Instrument+Serif&family=Great+Vibes&family=Playfair+Display:wght@400;800&family=Oswald:wght@400;700&family=Bebas+Neue&family=Lobster&family=Pacifico&family=Roboto:wght@400;800&display=swap';
      document.head.appendChild(link);
    }

    try {
      if (window.location.search && /^\/aplikasi\/wedesain$/i.test(window.location.pathname)) {
        window.history.replaceState({}, '', '/Aplikasi/wedesain');
      }
    } catch {
      // ignore history errors
    }
  }, []);

  // ---------- Cloud & Local Persistence ----------
  const refreshProjectsList = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const remote = await wedesainApi.listProjects();
      if (Array.isArray(remote) && remote.length > 0) {
        setProjects(remote);
        setProjectsLoading(false);
        return remote;
      }
      const local = await listLocalCache();
      setProjects(remote.length > 0 ? remote : local);
      setProjectsLoading(false);
      return remote.length > 0 ? remote : local;
    } catch {
      const local = await listLocalCache();
      setProjects(local);
      setProjectsLoading(false);
      return local;
    }
  }, []);

  const refreshMediaList = useCallback(async (pid?: string | number | null) => {
    try {
      const list = await wedesainApi.listMedia(pid ?? projectIdRef.current);
      setMediaItems(list);
    } catch {
      // keep existing media items
    }
  }, []);

  const persistProjectNow = useCallback(
    async (opts?: { silent?: boolean; forceCreate?: boolean }) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const rawSt = stateRef.current;
      const st: EditorState = {
        ...rawSt,
        foto: extractWedesainStoragePath(rawSt.foto) || rawSt.foto,
        foto2: extractWedesainStoragePath(rawSt.foto2) || rawSt.foto2,
        foto3: extractWedesainStoragePath(rawSt.foto3) || rawSt.foto3,
        logo: extractWedesainStoragePath(rawSt.logo) || rawSt.logo,
      };
      const name = (projectNameRef.current || 'Proyek WEBERITA').trim() || 'Proyek WEBERITA';
      const exp = exportOptsRef.current;
      let pid = projectIdRef.current;

      setSavingCloud(true);
      try {
        if (!pid && opts?.forceCreate) {
          const created = await wedesainApi.createProject({
            title: name,
            name,
            tpl: st.tpl,
            template: st.tpl,
            size: st.size,
            dpi: exp.dpi,
            data: st,
            crops: st.crops,
            export_settings: exp,
            theme: themeRef.current,
          });
          const createdObj = created?.project ?? created?.data?.project ?? created?.data ?? created;
          pid = createdObj?.id ?? createdObj?.project_id ?? Date.now();
          setProjectId(pid);
          projectIdRef.current = pid;
        } else if (pid) {
          await wedesainApi.saveProject({
            id: pid,
            project_id: pid,
            title: name,
            name,
            tpl: st.tpl,
            size: st.size,
            dpi: exp.dpi,
            data: st,
            crops: st.crops,
            export_settings: exp,
            theme: themeRef.current,
          });
        }

        const cacheId = String(pid || Date.now());
        await saveLocalCache({
          id: cacheId,
          name,
          updated: Date.now(),
          dpi: exp.dpi,
          data: st,
        });

        if (!opts?.silent) {
          showToast('Proyek tersimpan ke server');
        }
      } catch {
        const cacheId = String(pid || Date.now());
        await saveLocalCache({
          id: cacheId,
          name,
          updated: Date.now(),
          dpi: exp.dpi,
          data: st,
        });
        if (!opts?.silent) {
          showToast('Tersimpan lokal (server sedang tidak terjangkau)');
        }
      } finally {
        setSavingCloud(false);
      }
    },
    [showToast]
  );

  const scheduleAutoSave = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      if (projectIdRef.current) {
        void persistProjectNow({ silent: true });
      }
    }, 800);
  }, [persistProjectNow]);

  const scheduleCropSave = useCallback(
    (slot: SlotKey, crops: WedesainCropMap) => {
      if (cropTimerRef.current) window.clearTimeout(cropTimerRef.current);
      cropTimerRef.current = window.setTimeout(async () => {
        const crop = crops[slot] || DEFAULT_CROP;
        try {
          await wedesainApi.saveCropSettings({
            project_id: projectIdRef.current,
            slot,
            crop,
            crops,
          });
        } catch {
          // non-blocking
        }
        if (projectIdRef.current) {
          void persistProjectNow({ silent: true });
        }
      }, 600);
    },
    [persistProjectNow]
  );

  // ---------- History (Undo / Redo) ----------
  const commitHistory = useCallback(
    (nextState?: EditorState) => {
      const snap = JSON.stringify(nextState || stateRef.current);
      const hist = historyRef.current;
      const idx = historyIdxRef.current;
      if (hist[idx] === snap) return;
      hist.length = idx + 1;
      hist.push(snap);
      if (hist.length > 40) {
        hist.shift();
      }
      historyIdxRef.current = hist.length - 1;
      scheduleAutoSave();
    },
    [scheduleAutoSave]
  );

  const applyHistoryAt = useCallback(
    (targetIdx: number) => {
      const hist = historyRef.current;
      if (targetIdx < 0 || targetIdx >= hist.length) return;
      historyIdxRef.current = targetIdx;
      try {
        const parsed = JSON.parse(hist[targetIdx]) as EditorState;
        stateRef.current = parsed;
        setState(parsed);
        scheduleAutoSave();
      } catch {
        // ignore invalid snapshot
      }
    },
    [scheduleAutoSave]
  );

  // ---------- Imperative Canvas Engine (Poster Rendering, Fit, Styles, Selection, Crops) ----------
  const nodeFromKey = useCallback((key: string): HTMLElement | null => {
    const poster = posterRef.current;
    if (!poster || !key) return null;
    const [tpl, path] = key.split(':');
    if (tpl !== stateRef.current.tpl || !path) return null;
    let cur: Element | null = poster;
    for (const part of path.split('.')) {
      const idx = Number(part);
      cur = cur && cur.children[idx] ? cur.children[idx] : null;
    }
    return cur as HTMLElement | null;
  }, []);

  const keyOfNode = useCallback((el: Element): string => {
    const poster = posterRef.current;
    if (!poster) return '';
    const parts: number[] = [];
    let cur: Element | null = el;
    while (cur && cur !== poster && cur.parentElement) {
      const siblings = Array.from(cur.parentElement.children);
      parts.unshift(siblings.indexOf(cur));
      cur = cur.parentElement;
    }
    return `${stateRef.current.tpl}:${parts.join('.')}`;
  }, []);

  const applyAllPhotoCropsToDom = useCallback(() => {
    const poster = posterRef.current;
    if (!poster) return;
    const st = stateRef.current;
    const imgs = poster.querySelectorAll<HTMLImageElement>('.pic img, .ph2 img, .ph3 img');
    imgs.forEach((img) => {
      if (img.hidden) return;
      const slot = (img.dataset.slot || 'foto') as SlotKey;
      const crop = normalizeCropValue(st.crops?.[slot] || DEFAULT_CROP);
      applyExactPhotoGeometry(img, crop, img.dataset.collage);
    });
  }, []);

  const updateInspectorPanel = useCallback((el: HTMLElement | null) => {
    const insp = inspRef.current;
    if (!insp) return;
    const curKey = curSelRef.current;
    if (!el || !curKey) {
      insp.style.display = 'none';
      insp.dataset.k = '';
      return;
    }
    insp.style.display = 'block';
    if (insp.dataset.k !== curKey) {
      insp.dataset.k = curKey;
      const num = (k: string, l: string, attrs = '') =>
        `<label>${l}<input type="number" data-p="${k}" ${attrs}></label>`;
      const btn = (a: string, l: string) => `<button type="button" data-a="${a}">${l}</button>`;
      insp.innerHTML =
        `<div class="br">${btn('edit', 'Edit isi')}${btn('close', 'Tutup')}</div>` +
        `<label>Font<select data-p="font"><option value="">Bawaan</option>${FONTS.map(
          (f) => `<option value="${f}">${f}</option>`
        ).join('')}</select></label>` +
        num('size', 'Ukuran', 'min="4" max="300"') +
        `<label>Warna teks<input type="color" data-p="color"></label>` +
        `<label>Latar<input type="color" data-p="bg"></label>` +
        `<div class="br">${btn('b', '<b>B</b>')}${btn('i', '<i>I</i>')}${btn('u', '<u>U</u>')}${btn(
          'left',
          'Kiri'
        )}${btn('center', 'Tengah')}${btn('right', 'Kanan')}</div>` +
        num('ls', 'Spasi huruf', 'step="0.5"') +
        num('lh', 'Spasi baris', 'step="0.1" min="0.5"') +
        num('mt', 'Jarak atas') +
        num('pad', 'Jarak dalam', 'min="0"') +
        num('x', 'Posisi X') +
        num('y', 'Posisi Y') +
        num('rot', 'Putar (°)') +
        num('sc', 'Skala (%)', 'min="10"') +
        num('op', 'Opasitas', 'min="0" max="100"') +
        `<div class="br">${btn('reset', 'Reset gaya')}${btn('hide', 'Sembunyikan')}</div>`;
    }

    const v = stateRef.current.sty?.[curKey] || {};
    const cs = window.getComputedStyle(el);
    const defaults: Record<string, any> = {
      font: '',
      size: Math.round(parseFloat(cs.fontSize) || 16),
      color: rgbToHex(cs.color),
      bg: rgbToHex(cs.backgroundColor),
      ls: parseFloat(cs.letterSpacing) || 0,
      lh: '',
      mt: parseFloat(cs.marginTop) || 0,
      pad: parseFloat(cs.paddingTop) || 0,
      x: 0,
      y: 0,
      rot: 0,
      sc: 100,
      op: 100,
    };
    insp.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-p]').forEach((inp) => {
      const prop = inp.dataset.p || '';
      if (document.activeElement !== inp) {
        const val = (v as any)[prop] ?? defaults[prop];
        inp.value = val !== undefined && val !== null ? String(val) : '';
      }
    });
  }, []);

  const markSelected = useCallback(() => {
    const poster = posterRef.current;
    if (!poster) return;
    poster.querySelectorAll('.ed-sel').forEach((n) => n.classList.remove('ed-sel'));
    const el = curSelRef.current ? nodeFromKey(curSelRef.current) : null;
    if (el) {
      el.classList.add('ed-sel');
    } else {
      curSelRef.current = '';
    }
    updateInspectorPanel(el);
  }, [nodeFromKey, updateInspectorPanel]);

  const setImpStyle = (el: HTMLElement, prop: string, val: string) => {
    if (!el.hasAttribute('data-o0')) {
      el.setAttribute('data-o0', el.getAttribute('style') || '');
    }
    el.style.setProperty(prop, val, 'important');
  };

  const clearElementStyles = useCallback(() => {
    const poster = posterRef.current;
    if (!poster) return;
    poster.querySelectorAll<HTMLElement>('[data-o0]').forEach((e) => {
      e.setAttribute('style', e.getAttribute('data-o0') || '');
      e.removeAttribute('data-o0');
    });
    poster.querySelectorAll<HTMLElement>('[data-h0]').forEach((e) => {
      e.innerHTML = e.getAttribute('data-h0') || '';
      e.removeAttribute('data-h0');
    });
  }, []);

  const applyElementStyles = useCallback(() => {
    const st = stateRef.current;
    for (const [k, v] of Object.entries(st.sty || {})) {
      const el = nodeFromKey(k);
      if (!el || !v) continue;
      const all = [el, ...Array.from(el.querySelectorAll<HTMLElement>('b,em,span'))];
      const each = (p: string, x: string) => all.forEach((n) => setImpStyle(n, p, x));
      if (v.text != null) {
        el.setAttribute('data-h0', el.innerHTML);
        el.textContent = v.text;
      }
      if (v.font) each('font-family', `"${v.font}",sans-serif`);
      if (v.color) each('color', v.color);
      if (v.weight) each('font-weight', String(v.weight));
      if (v.italic) each('font-style', v.italic);
      if (v.size) setImpStyle(el, 'font-size', `${v.size}px`);
      if (v.deco) setImpStyle(el, 'text-decoration', v.deco);
      if (v.align) setImpStyle(el, 'text-align', v.align);
      if (v.ls != null) setImpStyle(el, 'letter-spacing', `${v.ls}px`);
      if (v.lh) setImpStyle(el, 'line-height', String(v.lh));
      if (v.mt != null) setImpStyle(el, 'margin-top', `${v.mt}px`);
      if (v.pad != null) setImpStyle(el, 'padding', `${v.pad}px`);
      if (v.bg) setImpStyle(el, 'background', v.bg);
      if (v.op != null) setImpStyle(el, 'opacity', String(v.op / 100));
      if (v.hide) setImpStyle(el, 'visibility', 'hidden');
      if (v.z != null) {
        if (window.getComputedStyle(el).position === 'static') {
          setImpStyle(el, 'position', 'relative');
        }
        setImpStyle(el, 'z-index', String(v.z));
      }
      if (v.x || v.y || v.rot || v.sc) {
        const cs = window.getComputedStyle(el);
        const baseTransform = cs.transform;
        if (cs.display === 'inline') setImpStyle(el, 'display', 'inline-block');
        setImpStyle(
          el,
          'transform',
          `translate(${v.x || 0}px,${v.y || 0}px) ${baseTransform && baseTransform !== 'none' ? baseTransform : ''} rotate(${
            v.rot || 0
          }deg) scale(${(v.sc || 100) / 100})`
        );
      }
    }
  }, [nodeFromKey]);

  const fitPosterText = useCallback(() => {
    const poster = posterRef.current;
    if (!poster || editingElRef.current) return;
    clearElementStyles();

    const run = (selector: string, over: (box: HTMLElement) => boolean, target?: string) => {
      poster.querySelectorAll<HTMLElement>(selector).forEach((box) => {
        const targetEl = target ? (box.querySelector<HTMLElement>(target) || box) : box;
        targetEl.style.fontSize = '';
        let z = parseFloat(window.getComputedStyle(targetEl).fontSize) || 16;
        const min = z * 0.45;
        let guard = 0;
        while (z > min && guard < 80 && over(box)) {
          z -= 1;
          targetEl.style.fontSize = `${z}px`;
          guard++;
        }
      });
    };

    const wide = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;
    const boxes: Array<[string, number]> = [
      ['.mh', 84],
      ['.bn', 72],
      ['.jd', 150],
      ['.jt', 140],
      ['.sp3', 48],
      ['.tt', 128],
      ['.sg', 72],
      ['.qt', 106],
      ['.bt1', 90],
      ['.bt2', 150],
      ['.wn', 38],
      ['.wt p', 76],
      ['.w0', 40],
      ['.kt', 40],
      ['.hd2', 92],
      ['.ht', 60],
      ['.sub', 32],
      ['.dg1 p', 90],
      ['.dl', 42],
      ['.s2', 76],
      ['.ft3 .k', 70],
      ['.lu', 90],
    ];
    boxes.forEach(([sel, maxH]) => run(sel, (e) => e.offsetHeight > maxH || wide(e)));
    run('.sr', (e) => e.offsetWidth > 260);
    run('.mt', wide);
    run('.nav', (e) => e.offsetWidth > poster.clientWidth * 0.82);
    run('.bx', (e) => e.scrollHeight > e.clientHeight + 1);
    run('.pp2', (e) => e.scrollHeight > e.clientHeight + 1, '.ds2');
    run('.main', (e) => e.scrollHeight > e.clientHeight + 1, '.sel');

    applyElementStyles();
    applyAllPhotoCropsToDom();
    markSelected();
  }, [clearElementStyles, applyElementStyles, applyAllPhotoCropsToDom, markSelected]);

  const layoutPoster = useCallback(
    (animate = false) => {
      const poster = posterRef.current;
      const cv = cvRef.current;
      const fitEl = fitRef.current;
      const wrapEl = wrapRef.current;
      if (!poster || !cv || !fitEl || !wrapEl) return;

      const st = stateRef.current;
      const [w, h] = st.size.split('x').map(Number);
      poster.style.width = `${w}px`;
      poster.style.height = `${h}px`;
      poster.style.setProperty('--u', String(Math.min(w, h * 0.667) / 640));
      poster.style.setProperty('--ns', String(Math.min(w / 640, h / 960)));
      poster.style.setProperty('--ns2', String(Math.min(w / 540, h / 960)));
      poster.classList.toggle('land', w > h);
      poster.dataset.t = st.tpl;

      const aw = Math.max(200, cv.clientWidth - 44);
      const ah = Math.max(200, cv.clientHeight - 44);
      const sc = Math.max(0.05, Math.min(aw / w, ah / h)) * zoomRef.current;
      fitEl.style.transform = `scale(${sc})`;
      wrapEl.style.width = `${w * sc}px`;
      wrapEl.style.height = `${h * sc}px`;

      fitPosterText();
      if (animate) {
        poster.classList.remove('pop');
        void poster.offsetWidth;
        poster.classList.add('pop');
      }
    },
    [fitPosterText]
  );

  const renderPosterDom = useCallback(() => {
    const poster = posterRef.current;
    if (!poster) return;
    const st = stateRef.current;
    poster.dataset.t = st.tpl;

    const q = <T extends Element = HTMLElement>(sel: string) => poster.querySelector<T>(sel);
    const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(poster.querySelectorAll<T>(sel));

    const setText = (id: string, val: string) => {
      const el = q(`#o-${id}`);
      if (el && el.textContent !== val) el.textContent = val;
    };

    setText('kategori', st.kategori);
    setText('judul', st.judul);
    setText('desk', st.desk);
    setText('tanggal', formatDateLong(st.tanggal));
    setText('waktu', formatTimeWib(st.waktu));
    setText('lokasi', st.lokasi || 'Lokasi');
    setText('cta', st.cta);

    const fotoSrc = resolveDisplaySrc(st.foto);
    const foto2Src = resolveDisplaySrc(st.foto2);
    const foto3Src = resolveDisplaySrc(st.foto3);
    const logoSrc = resolveDisplaySrc(st.logo);

    const mainImg = q<HTMLImageElement>('#img');
    const emEl = q('#em');
    if (mainImg) {
      mainImg.hidden = !fotoSrc;
      if (fotoSrc && mainImg.src !== fotoSrc) mainImg.src = fotoSrc;
      if (!fotoSrc) mainImg.removeAttribute('src');
    }
    if (emEl) {
      emEl.textContent = EMOJI[st.tpl] || '📰';
      emEl.style.display = fotoSrc ? 'none' : '';
    }

    q('#pic')?.classList.toggle('hide', !st.show.foto);
    q('#meta')?.classList.toggle('hide', !st.show.jadwal);
    q('#ctab')?.classList.toggle('hide', !st.show.tombol);
    q('#soc')?.classList.toggle('hide', !st.show.sosial);

    const sponsors = (st.spons || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const spnEl = q('#spn');
    if (spnEl) {
      spnEl.innerHTML = sponsors.map((s) => `<span>${escapeHtml(s)}</span>`).join('');
      spnEl.classList.toggle('hide', !st.show.sponsor || !sponsors.length);
    }

    // Special templates (koran1, koran2, juara, ultah)
    qa<SVGSVGElement>('svg.hd').forEach((s) => {
      if (!s.firstChild) {
        s.setAttribute('viewBox', '0 0 120 200');
        s.innerHTML = HAND_SVG;
      }
    });

    qa('[data-o]').forEach((el) => {
      const k = el.dataset.o || '';
      const val = (st as any)[k] || '';
      if (el.textContent !== String(val)) el.textContent = String(val);
    });

    const dtText = [formatDateShort(st.tanggal), st.waktu ? formatTimeWib(st.waktu) : ''].filter(Boolean).join(', ');
    qa('.od').forEach((el) => {
      el.textContent = dtText;
    });
    qa('.odd').forEach((el) => {
      el.textContent = formatDateShort(st.tanggal);
    });

    qa<HTMLImageElement>('.pimg').forEach((im) => {
      im.hidden = !fotoSrc;
      if (fotoSrc && im.src !== fotoSrc) im.src = fotoSrc;
      if (!fotoSrc) im.removeAttribute('src');
    });
    qa('.ph2 span').forEach((sp) => {
      sp.hidden = Boolean(fotoSrc);
    });

    qa<HTMLImageElement>('.limg').forEach((im) => {
      im.hidden = !logoSrc;
      if (logoSrc && im.src !== logoSrc) im.src = logoSrc;
      if (!logoSrc) im.removeAttribute('src');
    });
    const l1t = q('#l1t');
    if (l1t) l1t.hidden = Boolean(logoSrc);
    const dotEl = q('#dot');
    if (dotEl) dotEl.hidden = Boolean(logoSrc);
    const luEl = q('#lu');
    if (luEl) luEl.hidden = Boolean(logoSrc);

    const mast = q('#mast2');
    if (mast) {
      const words = (st.koran || '').trim().split(/\s+/);
      mast.innerHTML = `<b>${escapeHtml(words[0] || '')}</b> <em>${escapeHtml(words.slice(1).join(' '))}</em>`;
    }

    const socialHtml = [
      ['IG', st.ig],
      ['WA', st.wa],
      ['YT', st.yt],
    ]
      .filter((x) => Boolean(x[1]))
      .map((x) => `<span class="so"><i>${x[0]}</i>${escapeHtml(x[1])}</span>`)
      .join('');
    qa('.soc2').forEach((el) => {
      el.innerHTML = socialHtml;
    });

    const winnerPhotos = [fotoSrc, foto2Src, foto3Src];
    [1, 2, 3].forEach((idx) => {
      const card = q(`#wb${idx}`);
      if (!card) return;
      card.classList.toggle('hide', idx > st.cnt);
      const im = card.querySelector<HTMLImageElement>('img');
      const phSpan = card.querySelector<HTMLElement>('.ph3 span');
      const src = winnerPhotos[idx - 1];
      if (im) {
        im.hidden = !src;
        if (src && im.src !== src) im.src = src;
        if (!src) im.removeAttribute('src');
      }
      if (phSpan) phSpan.hidden = Boolean(src);
    });
    const wlEl = q('#wl');
    if (wlEl) wlEl.dataset.n = String(st.cnt);

    const uWords = (st.judul || '').trim().split(' ');
    const firstWord = uWords[0] || '';
    const u0 = q('#u0');
    const u1 = q('#u1');
    const u2 = q('#u2');
    if (u0) u0.textContent = firstWord.slice(0, 1);
    if (u1) u1.textContent = firstWord.slice(1);
    if (u2) u2.textContent = uWords.slice(1).join(' ');

    const isMain = groupOf(st.tpl) === 'main';
    const isBlockOnly = isMain && st.mode === 'block';
    poster.classList.toggle('blockonly', isBlockOnly);

    const toggleHide = (selector: string, hide: boolean) => {
      qa(selector).forEach((el) => el.classList.toggle('hide', hide));
    };
    toggleHide('.col,.r2 .ph2', !st.show.foto);
    qa('.r2').forEach((el) => el.classList.toggle('nof', !st.show.foto));
    toggleHide('.od,.odd', !st.show.jadwal);
    toggleHide('.dg1,.rb2,.fc', !st.show.tombol);
    toggleHide('.soc2', !st.show.sosial);

    layoutPoster(false);
  }, [layoutPoster]);

  // Sync DOM poster whenever React state or zoom changes
  useEffect(() => {
    renderPosterDom();
  }, [state, zoom, renderPosterDom]);

  // Re-layout on window resize & fonts ready & image loads
  useEffect(() => {
    const onResize = () => layoutPoster(false);
    window.addEventListener('resize', onResize);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => fitPosterText());
    }
    const poster = posterRef.current;
    const onImgLoad = (e: Event) => {
      if ((e.target as HTMLElement)?.tagName === 'IMG') {
        applyAllPhotoCropsToDom();
      }
    };
    poster?.addEventListener('load', onImgLoad, true);
    return () => {
      window.removeEventListener('resize', onResize);
      poster?.removeEventListener('load', onImgLoad, true);
    };
  }, [layoutPoster, fitPosterText, applyAllPhotoCropsToDom]);

  // ---------- Bootstrap from index.php JSON Bridge & session_check.php ----------
  useEffect(() => {
    let active = true;
    const init = async () => {
      syncWedesainSession({
        userId,
        email: userEmail,
        name: displayName,
      });

      const cfg = await wedesainApi.bootstrap({
        userId,
        email: userEmail,
        name: displayName,
      });
      if (!active) return;

      // Validate backend session quietly
      wedesainApi.checkSession().catch(() => {});

      const normCrop = normalizeCropValue(cfg.crop_defaults);
      const normExp = normalizeExportDefaults(cfg.export_defaults);
      setDefaultCrop(normCrop);
      setExportOpts(normExp);
      setNewProjDpi(normExp.dpi);
      if (normExp.size && SIZES.includes(normExp.size)) {
        setNewProjSize(normExp.size);
      }

      const savedLocalTheme = (() => {
        try {
          return localStorage.getItem('wb-theme');
        } catch {
          return null;
        }
      })();
      if (!savedLocalTheme && (cfg.theme === 'dark' || cfg.theme === 'light')) {
        setTheme(cfg.theme);
      }

      const initialState = createFreshState(normCrop, normExp.size);
      stateRef.current = initialState;
      setState(initialState);
      historyRef.current = [JSON.stringify(initialState)];
      historyIdxRef.current = 0;

      await Promise.all([refreshProjectsList(), refreshMediaList(null)]);
    };
    void init();

    return () => {
      active = false;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (cropTimerRef.current) window.clearTimeout(cropTimerRef.current);
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    };
  }, [userId, userEmail, displayName, refreshProjectsList, refreshMediaList]);

  // ---------- Mutators ----------
  const updateState = useCallback(
    (updater: (prev: EditorState) => EditorState, options?: { commitNow?: boolean; debouncedCommit?: boolean }) => {
      setState((prev) => {
        const next = updater(prev);
        stateRef.current = next;
        if (options?.commitNow) {
          commitHistory(next);
        } else if (options?.debouncedCommit) {
          if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
          commitTimerRef.current = window.setTimeout(() => {
            commitHistory(stateRef.current);
          }, 500);
        }
        return next;
      });
    },
    [commitHistory]
  );

  const selectTemplate = useCallback(
    (nextTpl: TemplateId, announce = true) => {
      if (nextTpl === stateRef.current.tpl) return;
      curSelRef.current = '';
      updateState(
        (prev) => {
          const keep: Record<string, any> = { show: { ...prev.show } };
          CONTENT_KEYS.forEach((k) => {
            keep[k] = (prev as any)[k];
          });
          const nextStore = { ...prev.store, [prev.tpl]: keep };
          const restored = nextStore[nextTpl] || contentForTemplate(nextTpl);
          return {
            ...prev,
            ...restored,
            show: { ...(restored.show || prev.show) },
            store: nextStore,
            tpl: nextTpl,
          };
        },
        { commitNow: true }
      );
      if (announce) {
        const meta = TEMPLATES.find((t) => t[0] === nextTpl);
        showToast(`Template ${meta ? meta[1] : nextTpl} dipakai`);
      }
      window.setTimeout(() => layoutPoster(true), 20);
    },
    [updateState, showToast, layoutPoster]
  );

  const toggleBlock = useCallback(
    (blockId: string) => {
      updateState(
        (prev) => ({
          ...prev,
          show: { ...prev.show, [blockId]: prev.show[blockId] ? 0 : 1 },
        }),
        { commitNow: true }
      );
    },
    [updateState]
  );

  const updateField = useCallback(
    (key: string, value: string | number) => {
      updateState(
        (prev) => ({
          ...prev,
          [key]: value,
        }),
        { debouncedCommit: true }
      );
    },
    [updateState]
  );

  const updateCrop = useCallback(
    (slot: SlotKey, patch: Partial<WedesainCropValue>) => {
      setActiveCropSlot(slot);
      updateState(
        (prev) => {
          const current = normalizeCropValue(prev.crops?.[slot] || defaultCrop);
          const nextCrop = normalizeCropValue({
            x: patch.x !== undefined ? patch.x : current.x,
            y: patch.y !== undefined ? patch.y : current.y,
            zoom: patch.zoom !== undefined ? patch.zoom : current.zoom,
          });
          const nextCrops: WedesainCropMap = {
            ...(prev.crops || {}),
            [slot]: nextCrop,
          };
          scheduleCropSave(slot, nextCrops);
          return {
            ...prev,
            crops: nextCrops,
          };
        },
        { debouncedCommit: true }
      );
    },
    [defaultCrop, scheduleCropSave, updateState]
  );

  const nudgeCrop = useCallback(
    (slot: SlotKey, dx: number, dy: number) => {
      const current = normalizeCropValue(stateRef.current.crops?.[slot] || defaultCrop);
      updateCrop(slot, {
        x: clamp(current.x + dx, -100, 100),
        y: clamp(current.y + dy, -100, 100),
      });
    },
    [defaultCrop, updateCrop]
  );

  const resetCrop = useCallback(
    (slot: SlotKey) => {
      const resetVal = normalizeCropValue(defaultCrop);
      updateCrop(slot, resetVal);
      showToast('Crop foto direset');
    },
    [defaultCrop, updateCrop, showToast]
  );

  const updateSize = useCallback(
    (nextSize: string) => {
      updateState((prev) => ({ ...prev, size: nextSize }), { commitNow: true });
      const nextExp = { ...exportOptsRef.current, size: nextSize };
      setExportOpts(nextExp);
      wedesainApi
        .saveExportSettings({
          project_id: projectIdRef.current,
          ...nextExp,
        })
        .catch(() => {});
      window.setTimeout(() => layoutPoster(true), 20);
    },
    [updateState, layoutPoster]
  );

  const updateExportOption = useCallback(
    (patch: Partial<WedesainExportDefaults>) => {
      const next = normalizeExportDefaults({
        ...exportOptsRef.current,
        ...patch,
        size: stateRef.current.size,
      });
      setExportOpts(next);
      exportOptsRef.current = next;
      wedesainApi
        .saveExportSettings({
          project_id: projectIdRef.current,
          ...next,
        })
        .catch(() => {});
      scheduleAutoSave();
    },
    [scheduleAutoSave]
  );

  const toggleTheme = useCallback(() => {
    const next: 'light' | 'dark' = themeRef.current === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('wb-theme', next);
    } catch {
      // ignore
    }
    wedesainApi.updatePrefs({ theme: next, tema: next }).catch(() => {});
    showToast(next === 'dark' ? 'Mode gelap aktif' : 'Mode terang aktif');
  }, [showToast]);

  // ---------- Media Upload (server file path/URL + local blob cache) ----------
  const handleFileUpload = useCallback(
    async (file: File | null | undefined, slot: SlotKey) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('Pilih berkas gambar (PNG/JPG/WebP)');
        return;
      }

      setUploadingSlot(slot);
      try {
        const uploaded = await wedesainApi.uploadMedia(file, {
          project_id: projectIdRef.current,
          kind: slot === 'logo' ? 'logo' : 'foto',
          slot,
        });

        const storedPath =
          extractWedesainStoragePath(uploaded.file_path || uploaded.url) ||
          uploaded.url ||
          normalizeWedesainAssetUrl(uploaded.file_path);
        rememberWedesainMediaBlob(storedPath, file);
        if (uploaded.url && uploaded.url !== storedPath) {
          rememberWedesainMediaBlob(uploaded.url, file);
        }

        updateState(
          (prev) => ({
            ...prev,
            [slot]: storedPath,
            ...(slot === 'foto' ? { show: { ...prev.show, foto: 1 } } : {}),
            crops:
              slot === 'logo'
                ? prev.crops
                : {
                    ...(prev.crops || {}),
                    [slot]: normalizeCropValue(defaultCrop),
                  },
          }),
          { commitNow: true }
        );
        if (slot !== 'logo') {
          setActiveCropSlot(slot);
          scheduleCropSave(slot, {
            ...(stateRef.current.crops || {}),
            [slot]: normalizeCropValue(defaultCrop),
          });
        }
        setMediaItems((prev) => [uploaded, ...prev.filter((m) => String(m.id) !== String(uploaded.id))]);
        showToast(slot === 'logo' ? 'Logo berhasil diunggah' : 'Foto berhasil diunggah');
      } catch {
        // Fallback to local object/data URL so user isn't blocked if upload fails
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          updateState(
            (prev) => ({
              ...prev,
              [slot]: dataUrl,
              ...(slot === 'foto' ? { show: { ...prev.show, foto: 1 } } : {}),
            }),
            { commitNow: true }
          );
          showToast('Gambar dipasang lokal (gagal unggah ke server)');
        };
        reader.readAsDataURL(file);
      } finally {
        setUploadingSlot(null);
      }
    },
    [defaultCrop, scheduleCropSave, showToast, updateState]
  );

  const handleDeleteMedia = useCallback(
    async (item: WedesainMediaItem) => {
      try {
        await wedesainApi.deleteMedia(item.id, item.file_path, projectIdRef.current);
        setMediaItems((prev) => prev.filter((m) => String(m.id) !== String(item.id)));
        showToast('Media dihapus');
      } catch (err: any) {
        showToast(err?.message || 'Gagal menghapus media');
      }
    },
    [showToast]
  );

  const applySavedMediaToSlot = useCallback(
    (item: WedesainMediaItem, slot: SlotKey) => {
      const storedPath =
        extractWedesainStoragePath(item.file_path || item.url) ||
        normalizeWedesainAssetUrl(item.url || item.file_path);
      if (!storedPath) return;
      updateState(
        (prev) => ({
          ...prev,
          [slot]: storedPath,
          ...(slot === 'foto' ? { show: { ...prev.show, foto: 1 } } : {}),
        }),
        { commitNow: true }
      );
      showToast('Media diterapkan ke kanvas');
    },
    [showToast, updateState]
  );

  // ---------- Direct Canvas Editing, Dragging, Inspector, Context Menu ----------
  const putStyle = useCallback(
    (patch: Partial<ElementStyleOverride>) => {
      const curKey = curSelRef.current;
      if (!curKey) return;
      updateState(
        (prev) => ({
          ...prev,
          sty: {
            ...(prev.sty || {}),
            [curKey]: {
              ...(prev.sty?.[curKey] || {}),
              ...patch,
            },
          },
        }),
        { debouncedCommit: true }
      );
    },
    [updateState]
  );

  const fieldNameForElement = (el: HTMLElement): string | undefined => {
    if (el.dataset.o) return el.dataset.o;
    if (el.id && el.id.startsWith('o-') && !/tanggal|waktu/.test(el.id)) return el.id.slice(2);
    if (el.id === 'ctab') return 'cta';
    if (el.matches('.mt')) return 'koran';
    if (el.matches('.tt')) return 'judul';
    if (el.matches('.so')) return el.querySelector('i')?.textContent?.toLowerCase();
    if (el.parentElement?.id === 'spn') return 'spons';
    return undefined;
  };

  const startInlineEdit = useCallback(() => {
    const poster = posterRef.current;
    if (!poster) return;
    let el = curSelRef.current ? nodeFromKey(curSelRef.current) : null;
    if (!el) return;

    if (el.matches('.pic,.ph2,.ph3,.limg')) {
      const wb = el.closest('.wb');
      const slot: SlotKey = el.matches('.limg')
        ? 'logo'
        : wb && wb.id !== 'wb1'
        ? (`foto${wb.id.slice(2)}` as SlotKey)
        : 'foto';
      setSidebarTab('ed');
      setActiveCropSlot(slot === 'logo' ? 'foto' : slot);
      window.setTimeout(() => {
        const input = shellRef.current?.querySelector<HTMLInputElement>(`input[data-slot-input="${slot}"]`);
        if (input) input.click();
        else showToast('Gunakan tab EDIT untuk mengganti foto');
      }, 40);
      return;
    }

    if (el.matches('.od,.odd,#o-tanggal,#o-waktu')) {
      setSidebarTab('ed');
      const targetKey = el.id === 'o-waktu' ? 'waktu' : 'tanggal';
      window.setTimeout(() => {
        shellRef.current?.querySelector<HTMLInputElement>(`input[data-field="${targetKey}"]`)?.focus();
      }, 40);
      return;
    }

    if (el.id === 'ctab') {
      const inner = poster.querySelector<HTMLElement>('#o-cta');
      if (inner) el = inner;
    }

    const field = fieldNameForElement(el);
    const isStatic = el.matches(STATIC_SEL);
    if (!field && !isStatic) {
      showToast('Elemen ini tidak berisi teks');
      return;
    }

    const key = curSelRef.current;
    const prevHtml = el.innerHTML;
    const idx = field === 'spons' && el.parentElement ? Array.from(el.parentElement.children).indexOf(el) : 0;
    const sponsArr = (stateRef.current.spons || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    editingElRef.current = el;
    el.textContent = isStatic
      ? el.textContent
      : field === 'spons'
      ? sponsArr[idx] || ''
      : String((stateRef.current as any)[field!] || '');
    setImpStyle(el, 'text-transform', 'none');
    el.setAttribute('contenteditable', 'plaintext-only');
    if (!el.isContentEditable) el.setAttribute('contenteditable', 'true');
    el.focus();

    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);

    let cancelled = false;
    el.onkeydown = (ev: KeyboardEvent) => {
      ev.stopPropagation();
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        el?.blur();
        void persistProjectNow({ forceCreate: true });
      } else if (ev.key === 'Escape') {
        cancelled = true;
        el?.blur();
      } else if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        el?.blur();
      }
    };

    el.onblur = () => {
      const val = (el!.innerText ?? el!.textContent ?? '').trim();
      el!.onblur = null;
      el!.onkeydown = null;
      el!.removeAttribute('contenteditable');
      el!.innerHTML = prevHtml;
      editingElRef.current = null;
      window.getSelection()?.removeAllRanges();

      if (!cancelled) {
        if (isStatic) {
          updateState(
            (prev) => ({
              ...prev,
              sty: {
                ...(prev.sty || {}),
                [key]: { ...(prev.sty?.[key] || {}), text: val },
              },
            }),
            { commitNow: true }
          );
        } else if (field === 'spons') {
          sponsArr[idx] = val.replace(/,/g, ' ');
          updateState((prev) => ({ ...prev, spons: sponsArr.join(', ') }), { commitNow: true });
        } else if (field) {
          const maxL = MAX_LEN[field] || 300;
          updateState((prev) => ({ ...prev, [field]: val.slice(0, maxL) }), { commitNow: true });
        }
      } else {
        fitPosterText();
      }
    };
  }, [nodeFromKey, showToast, persistProjectNow, updateState, fitPosterText]);

  const runCanvasAction = useCallback(
    (action: string) => {
      const curKey = curSelRef.current;
      const v = stateRef.current.sty?.[curKey] || {};
      const el = curKey ? nodeFromKey(curKey) : null;
      const cs = el ? window.getComputedStyle(el) : null;

      switch (action) {
        case 'edit':
          startInlineEdit();
          break;
        case 'close':
          curSelRef.current = '';
          markSelected();
          break;
        case 'b':
          putStyle({ weight: cs && Number(cs.fontWeight) >= 600 ? 400 : 800 });
          break;
        case 'i':
          putStyle({ italic: cs && cs.fontStyle === 'italic' ? 'normal' : 'italic' });
          break;
        case 'u':
          putStyle({ deco: v.deco === 'underline' ? 'none' : 'underline' });
          break;
        case 'left':
          putStyle({ align: 'left' });
          break;
        case 'center':
          putStyle({ align: 'center' });
          break;
        case 'right':
          putStyle({ align: 'right' });
          break;
        case 'hide':
          putStyle({ hide: 1 });
          curSelRef.current = '';
          markSelected();
          break;
        case 'reset':
          if (!curKey) return;
          updateState(
            (prev) => {
              const nextSty = { ...(prev.sty || {}) };
              delete nextSty[curKey];
              return { ...prev, sty: nextSty };
            },
            { commitNow: true }
          );
          if (inspRef.current) inspRef.current.dataset.k = '';
          break;
        case 'front':
          putStyle({ z: 50 });
          break;
        case 'back':
          putStyle({ z: 0 });
          break;
        case 'copy': {
          const { text: _t, x: _x, y: _y, hide: _h, ...rest } = v;
          styleClipRef.current = rest;
          showToast('Gaya disalin');
          break;
        }
        case 'paste':
          if (styleClipRef.current) putStyle(styleClipRef.current);
          else showToast('Belum ada gaya yang disalin');
          break;
        case 'show':
          updateState(
            (prev) => {
              const nextSty: Record<string, ElementStyleOverride> = {};
              for (const [k, obj] of Object.entries(prev.sty || {})) {
                const { hide: _h, ...rest } = obj;
                nextSty[k] = rest;
              }
              return { ...prev, sty: nextSty };
            },
            { commitNow: true }
          );
          break;
        case 'save':
          void persistProjectNow({ forceCreate: true });
          break;
        case 'export':
          setModal('exp');
          break;
        case 'undo':
          applyHistoryAt(historyIdxRef.current - 1);
          break;
        case 'redo':
          applyHistoryAt(historyIdxRef.current + 1);
          break;
      }
    },
    [
      nodeFromKey,
      startInlineEdit,
      markSelected,
      putStyle,
      updateState,
      showToast,
      persistProjectNow,
      applyHistoryAt,
    ]
  );

  // Attach pointer, contextmenu, inspector, and keyboard listeners
  useEffect(() => {
    const poster = posterRef.current;
    const cv = cvRef.current;
    const insp = inspRef.current;
    const ctx = ctxRef.current;
    if (!poster || !cv || !insp || !ctx) return;

    const onPosterPointerDown = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null;
      if (editingElRef.current) {
        if (target && !editingElRef.current.contains(target)) {
          editingElRef.current.blur();
        } else {
          return;
        }
      }
      const match = target?.closest<HTMLElement>(SELECTABLE_SEL) || null;
      curSelRef.current = match && poster.contains(match) ? keyOfNode(match) : '';
      markSelected();
      if (!match || !curSelRef.current || ev.button !== 0) return;

      ev.preventDefault();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      const box = match.closest<HTMLElement>('.npi') || poster;
      const scaleRatio = box.getBoundingClientRect().width / (box.offsetWidth || 1) || 1;
      const v = stateRef.current.sty?.[curSelRef.current] || {};
      const x0 = v.x || 0;
      const y0 = v.y || 0;
      let moved = false;

      const onMove = (m: PointerEvent) => {
        const dx = (m.clientX - ev.clientX) / scaleRatio;
        const dy = (m.clientY - ev.clientY) / scaleRatio;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        moved = true;
        putStyle({ x: Math.round(x0 + dx), y: Math.round(y0 + dy) });
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    const onPosterDblClick = () => {
      if (!editingElRef.current) startInlineEdit();
    };

    const onCvPointerDown = (ev: PointerEvent) => {
      if (ev.target instanceof Node && !poster.contains(ev.target)) {
        curSelRef.current = '';
        markSelected();
      }
    };

    const onInspInput = (ev: Event) => {
      const target = ev.target as HTMLInputElement | HTMLSelectElement;
      const prop = target.dataset.p;
      if (!prop || (target.type === 'number' && target.value === '')) return;
      putStyle({ [prop]: target.type === 'number' ? Number(target.value) : target.value } as any);
    };

    const onInspClick = (ev: MouseEvent) => {
      const btn = (ev.target as HTMLElement)?.closest<HTMLElement>('[data-a]');
      if (btn?.dataset.a) runCanvasAction(btn.dataset.a);
    };

    const onCvContextMenu = (ev: MouseEvent) => {
      if (editingElRef.current && ev.target instanceof Node && editingElRef.current.contains(ev.target)) return;
      ev.preventDefault();
      const target = ev.target as HTMLElement | null;
      const match = target && poster.contains(target) ? target.closest<HTMLElement>(SELECTABLE_SEL) : null;
      curSelRef.current = match ? keyOfNode(match) : '';
      markSelected();

      const items: Array<[string, string, string?]> = (
        curSelRef.current
          ? ([
              ['edit', 'Edit isi', 'Enter'],
              ['copy', 'Salin gaya', 'Ctrl+C'],
              ['paste', 'Tempel gaya', 'Ctrl+V'],
              ['front', 'Bawa ke depan'],
              ['back', 'Kirim ke belakang'],
              ['hide', 'Sembunyikan', 'Del'],
              ['reset', 'Reset gaya'],
            ] as Array<[string, string, string?]>)
          : []
      ).concat([
        ['show', 'Tampilkan yang tersembunyi'],
        ['undo', 'Urungkan', 'Ctrl+Z'],
        ['redo', 'Ulangi', 'Ctrl+R'],
        ['save', 'Simpan proyek', 'Ctrl+S'],
        ['export', 'Unduh / Publish'],
      ]);

      ctx.innerHTML = items
        .map(([a, lbl, hint]) => `<button type="button" data-a="${a}">${lbl}<small>${hint || ''}</small></button>`)
        .join('');
      ctx.style.display = 'block';
      ctx.style.left = `${Math.max(4, Math.min(ev.clientX, window.innerWidth - ctx.offsetWidth - 8))}px`;
      ctx.style.top = `${Math.max(4, Math.min(ev.clientY, window.innerHeight - ctx.offsetHeight - 8))}px`;
    };

    const onCtxClick = (ev: MouseEvent) => {
      const btn = (ev.target as HTMLElement)?.closest<HTMLElement>('[data-a]');
      if (btn?.dataset.a) {
        ctx.style.display = 'none';
        runCanvasAction(btn.dataset.a);
      }
    };

    const onGlobalPointerDown = (ev: PointerEvent) => {
      if (ev.target instanceof Node && !ctx.contains(ev.target)) {
        ctx.style.display = 'none';
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      const key = ev.key.toLowerCase();
      const mod = ev.ctrlKey || ev.metaKey;
      const target = ev.target as HTMLElement | null;
      const typing = Boolean(target?.closest('input,textarea,select,[contenteditable]'));

      if (mod && key === 's') {
        ev.preventDefault();
        void persistProjectNow({ forceCreate: true });
        return;
      }

      if (mod && !ev.altKey && (key === 'z' || key === 'r' || key === 'y')) {
        const isRedo = key === 'r' || key === 'y' || (key === 'z' && ev.shiftKey);
        if (!homeOpenRef.current && !(editingElRef.current && key !== 'r')) {
          ev.preventDefault();
          if (editingElRef.current) editingElRef.current.blur();
          if (typing && target) target.blur();
          if (isRedo) {
            if (historyIdxRef.current >= historyRef.current.length - 1) {
              showToast('Tidak ada yang bisa diulangi');
            } else {
              applyHistoryAt(historyIdxRef.current + 1);
            }
          } else {
            if (historyIdxRef.current <= 0) {
              showToast('Tidak ada yang bisa diurungkan');
            } else {
              applyHistoryAt(historyIdxRef.current - 1);
            }
          }
          return;
        }
      }

      if (key === 'escape') {
        ctx.style.display = 'none';
        setModal(null);
      }
      if (typing || editingElRef.current || homeOpenRef.current) return;

      if (mod) {
        if (curSelRef.current && key === 'c') {
          ev.preventDefault();
          runCanvasAction('copy');
        } else if (curSelRef.current && key === 'v') {
          ev.preventDefault();
          runCanvasAction('paste');
        }
        return;
      }

      if (!curSelRef.current) return;
      const deltaMap: Record<string, ['x' | 'y', number]> = {
        arrowleft: ['x', -1],
        arrowright: ['x', 1],
        arrowup: ['y', -1],
        arrowdown: ['y', 1],
      };
      const delta = deltaMap[key];
      if (delta) {
        ev.preventDefault();
        const curSty = stateRef.current.sty?.[curSelRef.current] || {};
        const step = ev.shiftKey ? 10 : 1;
        putStyle({ [delta[0]]: (curSty[delta[0]] || 0) + delta[1] * step });
      } else if (key === 'delete' || key === 'backspace') {
        ev.preventDefault();
        runCanvasAction('hide');
      } else if (key === 'enter' && !target?.closest('button')) {
        ev.preventDefault();
        startInlineEdit();
      } else if (key === 'escape') {
        runCanvasAction('close');
      }
    };

    poster.addEventListener('pointerdown', onPosterPointerDown);
    poster.addEventListener('dblclick', onPosterDblClick);
    cv.addEventListener('pointerdown', onCvPointerDown);
    cv.addEventListener('contextmenu', onCvContextMenu);
    insp.addEventListener('input', onInspInput);
    insp.addEventListener('click', onInspClick);
    ctx.addEventListener('click', onCtxClick);
    window.addEventListener('pointerdown', onGlobalPointerDown, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      poster.removeEventListener('pointerdown', onPosterPointerDown);
      poster.removeEventListener('dblclick', onPosterDblClick);
      cv.removeEventListener('pointerdown', onCvPointerDown);
      cv.removeEventListener('contextmenu', onCvContextMenu);
      insp.removeEventListener('input', onInspInput);
      insp.removeEventListener('click', onInspClick);
      ctx.removeEventListener('click', onCtxClick);
      window.removeEventListener('pointerdown', onGlobalPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    keyOfNode,
    markSelected,
    putStyle,
    startInlineEdit,
    runCanvasAction,
    persistProjectNow,
    applyHistoryAt,
    showToast,
  ]);

  // ---------- Anti-Peyang + Anti-Overlay Export Engine ----------
  const calcExportDims = useCallback(() => {
    const [w, h] = stateRef.current.size.split('x').map(Number);
    let sc = exportOptsRef.current.dpi / 96;
    const cap = 8000 / Math.max(w, h);
    const capped = sc > cap;
    if (capped) sc = cap;
    return { sc, W: Math.round(w * sc), H: Math.round(h * sc), capped };
  }, []);

  const renderPosterBlob = useCallback(async (): Promise<{ blob: Blob; ext: string; mime: string }> => {
    const poster = posterRef.current;
    if (!poster) throw new Error('Kanvas poster tidak ditemukan');

    if (editingElRef.current) editingElRef.current.blur();
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const st = stateRef.current;
    const exp = exportOptsRef.current;
    const { sc } = calcExportDims();

    // Pre-resolve every visible image in the poster as an untainted HTMLImageElement
    const liveImgs = Array.from(poster.querySelectorAll<HTMLImageElement>('img'));
    const tempObjectUrls: string[] = [];
    const loadedByIdx = new Map<
      number,
      {
        img: HTMLImageElement;
        isLogo: boolean;
        slot: SlotKey;
        collageTile?: string;
        cw: number;
        ch: number;
      }
    >();

    await Promise.all(
      liveImgs.map(async (im, idx) => {
        if (im.hidden) return;
        const slot = (im.dataset.slot || (im.classList.contains('limg') ? 'logo' : 'foto')) as SlotKey;
        const rawSrc = (st as any)[slot] || im.getAttribute('src') || '';
        if (!rawSrc) return;
        const loaded = await loadExportableImage(rawSrc);
        if (loaded) {
          if (loaded.tempUrl) tempObjectUrls.push(loaded.tempUrl);
          const parent = im.parentElement;
          loadedByIdx.set(idx, {
            img: loaded.img,
            isLogo: im.classList.contains('limg'),
            slot,
            collageTile: im.dataset.collage,
            cw: parent?.clientWidth || parent?.offsetWidth || im.clientWidth || 100,
            ch: parent?.clientHeight || parent?.offsetHeight || im.clientHeight || 100,
          });
        }
      })
    );

    try {
      const activeGroup = groupOf(st.tpl);
      const rawCanvas = await html2canvas(poster, {
        scale: sc,
        useCORS: true,
        allowTaint: false,
        backgroundColor: null,
        logging: false,
        onclone: (clonedDoc) => {
          const clonedFit = clonedDoc.getElementById('wb-fit');
          if (clonedFit) clonedFit.style.transform = 'none';

          const clonedPoster = clonedDoc.getElementById('wb-poster');
          if (!clonedPoster) return;

          // 1. ANTI-OVERLAY: Strip all editor chrome, selection borders, tags, and inactive template panels
          clonedPoster.querySelectorAll('.ed-sel').forEach((n) => n.classList.remove('ed-sel'));
          clonedPoster.querySelectorAll('.sel.on').forEach((n) => n.classList.remove('on'));
          clonedPoster.querySelectorAll('[contenteditable]').forEach((n) => n.removeAttribute('contenteditable'));

          ['#wb-insp', '#wb-ctx', '#wb-home', '#wb-toast'].forEach((idSel) => {
            const el = clonedDoc.querySelector<HTMLElement>(idSel);
            if (el) el.style.display = 'none';
          });
          clonedDoc.querySelectorAll<HTMLElement>('.mo').forEach((el) => {
            el.style.display = 'none';
          });

          // Enforce single active template panel (zero bleed/overlap between .main and .np1/.np2/.np3/.np4)
          const hideSel = (sel: string) => {
            const el = clonedPoster.querySelector<HTMLElement>(sel);
            if (el) el.style.setProperty('display', 'none', 'important');
          };
          if (activeGroup === 'main') {
            hideSel('.np1');
            hideSel('.np2');
            hideSel('.np3');
            hideSel('.np4');
          } else {
            hideSel('.main');
            hideSel('.spn');
            if (st.tpl !== 'koran1') hideSel('.np1');
            if (st.tpl !== 'koran2') hideSel('.np2');
            if (st.tpl !== 'juara') hideSel('.np3');
            if (st.tpl !== 'ultah') hideSel('.np4');
          }

          // 2. ANTI-PEYANG: Bake every visible photo & logo <img> into an exact aspect-ratio <canvas>
          const clonedImgs = Array.from(clonedPoster.querySelectorAll<HTMLImageElement>('img'));
          clonedImgs.forEach((clonedImg, idx) => {
            const entry = loadedByIdx.get(idx);
            if (!entry || clonedImg.hidden) return;
            const parent = clonedImg.parentElement;
            if (!parent) return;

            const nw = entry.img.naturalWidth;
            const nh = entry.img.naturalHeight;
            if (!nw || !nh) return;

            if (entry.isLogo) {
              // Preserve exact natural aspect ratio for logos (object-fit: contain)
              const cs = clonedDoc.defaultView?.getComputedStyle(clonedImg);
              const maxH = parseFloat(cs?.height || '40') || 40;
              const maxW = parseFloat(cs?.maxWidth || '180') || 180;
              const ratio = Math.min(maxW / nw, maxH / nh);
              const drawW = Math.max(1, nw * ratio);
              const drawH = Math.max(1, nh * ratio);

              const logoCanvas = clonedDoc.createElement('canvas');
              logoCanvas.width = Math.max(1, Math.round(drawW * sc));
              logoCanvas.height = Math.max(1, Math.round(drawH * sc));
              logoCanvas.style.width = `${drawW}px`;
              logoCanvas.style.height = `${drawH}px`;
              logoCanvas.style.display = 'block';
              logoCanvas.style.flexShrink = '0';

              const lctx = logoCanvas.getContext('2d');
              if (lctx) {
                lctx.imageSmoothingEnabled = true;
                lctx.imageSmoothingQuality = 'high';
                lctx.drawImage(entry.img, 0, 0, logoCanvas.width, logoCanvas.height);
              }
              clonedImg.replaceWith(logoCanvas);
              return;
            }

            // Photo slot (.pic, .ph2, .ph3): exact cover + crop math inside parent box
            const cw = parent.clientWidth || parent.offsetWidth || entry.cw;
            const ch = parent.clientHeight || parent.offsetHeight || entry.ch;
            const crop = normalizeCropValue(st.crops?.[entry.slot] || DEFAULT_CROP);
            const { dx, dy, dw, dh } = computeCoverRect(cw, ch, nw, nh, crop, entry.collageTile);

            const photoCanvas = clonedDoc.createElement('canvas');
            photoCanvas.width = Math.max(1, Math.round(cw * sc));
            photoCanvas.height = Math.max(1, Math.round(ch * sc));
            photoCanvas.style.position = 'absolute';
            photoCanvas.style.left = '0';
            photoCanvas.style.top = '0';
            photoCanvas.style.width = '100%';
            photoCanvas.style.height = '100%';
            photoCanvas.style.display = 'block';

            const pctx = photoCanvas.getContext('2d');
            if (pctx) {
              pctx.imageSmoothingEnabled = true;
              pctx.imageSmoothingQuality = 'high';
              pctx.drawImage(entry.img, dx * sc, dy * sc, dw * sc, dh * sc);
            }

            // Hide any placeholder emoji span in the photo container
            parent.querySelectorAll<HTMLElement>(':scope > span').forEach((sp) => {
              sp.style.display = 'none';
            });
            parent.style.overflow = 'hidden';
            clonedImg.replaceWith(photoCanvas);
          });
        },
      });

      const out = document.createElement('canvas');
      out.width = rawCanvas.width;
      out.height = rawCanvas.height;
      let ctx2d: CanvasRenderingContext2D | null = null;
      try {
        ctx2d = out.getContext('2d', {
          colorSpace: exp.cs === 'display-p3' ? 'display-p3' : 'srgb',
        });
      } catch {
        ctx2d = out.getContext('2d');
      }
      if (!ctx2d) throw new Error('Gagal membuat konteks kanvas ekspor');

      if (exp.fmt === 'jpeg') {
        ctx2d.fillStyle = '#ffffff';
        ctx2d.fillRect(0, 0, out.width, out.height);
      }
      if (exp.cs === 'gray') {
        ctx2d.filter = 'grayscale(1)';
      }
      ctx2d.drawImage(rawCanvas, 0, 0);

      const mime = `image/${exp.fmt}`;
      const ext = exp.fmt === 'jpeg' ? 'jpg' : exp.fmt;
      const blob = await new Promise<Blob>((resolve, reject) => {
        out.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error('Gagal menghasilkan berkas gambar'));
          },
          mime,
          exp.quality ?? 0.95
        );
      });

      return { blob, ext, mime };
    } finally {
      tempObjectUrls.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
    }
  }, [calcExportDims]);

  const handleDownloadPoster = useCallback(async () => {
    setBusyExport(true);
    try {
      const { blob, ext } = await renderPosterBlob();
      const exp = exportOptsRef.current;
      const filename = `${slugify()}-${exp.dpi}dpi.${ext}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);

      // Save export setting & notify download.php
      wedesainApi
        .saveExportSettings({
          project_id: projectIdRef.current,
          ...exp,
          size: stateRef.current.size,
        })
        .catch(() => {});
      if (projectIdRef.current) {
        wedesainApi
          .recordDownload(projectIdRef.current, {
            dpi: exp.dpi,
            fmt: exp.fmt,
            cs: exp.cs,
            size: stateRef.current.size,
          })
          .catch(() => {});
      }

      setModal(null);
      showToast('Gambar berhasil diunduh (proporsi terjaga)');
    } catch (err: any) {
      showToast(err?.message || 'Gagal mengunduh. Coba DPI lebih kecil');
    } finally {
      setBusyExport(false);
    }
  }, [renderPosterBlob, slugify, showToast]);

  const handlePublishOnline = useCallback(async () => {
    setBusyPublish(true);
    try {
      if (!projectIdRef.current) {
        await persistProjectNow({ silent: true, forceCreate: true });
      } else {
        await persistProjectNow({ silent: true });
      }
      const pid = projectIdRef.current;
      if (!pid) throw new Error('Proyek harus tersimpan terlebih dahulu');

      const { blob, ext } = await renderPosterBlob();
      const exp = exportOptsRef.current;
      const res = await wedesainApi.publishProject(pid, {
        title: projectNameRef.current,
        slug: slugify(),
        dpi: exp.dpi,
        fmt: exp.fmt,
        cs: exp.cs,
        image_blob: blob,
        filename: `${slugify()}-${exp.dpi}dpi.${ext}`,
        data: stateRef.current,
      });

      const raw = res?.data ?? res;
      const slugVal = String(raw?.slug || slugify());
      const viewUrl =
        raw?.view_url ||
        raw?.published_url ||
        raw?.url ||
        buildWedesainViewUrl(slugVal || pid, Boolean(raw?.slug));
      setPublishedSlug(slugVal);
      setPublishedUrl(viewUrl);
      showToast('Desain berhasil dipublikasikan');
    } catch (err: any) {
      showToast(err?.message || 'Gagal mempublikasikan desain');
    } finally {
      setBusyPublish(false);
    }
  }, [persistProjectNow, renderPosterBlob, slugify, showToast]);

  const handleUnpublishOnline = useCallback(async () => {
    if (!projectIdRef.current) return;
    setBusyPublish(true);
    try {
      await wedesainApi.unpublishProject(projectIdRef.current);
      setPublishedUrl('');
      setPublishedSlug('');
      showToast('Publikasi dicabut');
    } catch (err: any) {
      showToast(err?.message || 'Gagal mencabut publikasi');
    } finally {
      setBusyPublish(false);
    }
  }, [showToast]);

  // ---------- Project Lifecycle (Create / Open / Duplicate / Delete / JSON Import-Export) ----------
  const applyLoadedProject = useCallback(
    async (proj: WedesainProjectSummary) => {
      const pid = proj.id ?? proj.project_id;
      let full = proj;
      if (pid && !proj.data) {
        try {
          const loaded = await wedesainApi.loadProject(pid);
          full = loaded?.project ?? loaded?.data?.project ?? loaded?.data ?? loaded ?? proj;
        } catch {
          // use summary if load fails
        }
      }

      const rawData =
        typeof full.data === 'string'
          ? (() => {
              try {
                return JSON.parse(full.data);
              } catch {
                return {};
              }
            })()
          : full.data || {};

      const tpl = (rawData.tpl || full.tpl || full.template || 'berita') as TemplateId;
      const validTpl: TemplateId = DEF[tpl] ? tpl : 'berita';
      const base = createFreshState(defaultCrop, rawData.size || full.size || '640x960');
      const merged: EditorState = {
        ...base,
        ...contentForTemplate(validTpl),
        ...rawData,
        tpl: validTpl,
        size: rawData.size || full.size || base.size,
        show: { ...base.show, ...(rawData.show || {}) },
        crops: {
          ...base.crops,
          ...(rawData.crops || {}),
          ...(full.crops || {}),
        },
        sty: rawData.sty || {},
      };

      // Fetch latest crop & export settings from dedicated endpoints if available
      if (pid) {
        try {
          const cropRes = await wedesainApi.getCropSettings(pid);
          const serverCrops = cropRes?.crops ?? cropRes?.data?.crops ?? cropRes?.data;
          if (serverCrops && typeof serverCrops === 'object') {
            Object.entries(serverCrops).forEach(([slotKey, cVal]) => {
              if (cVal && typeof cVal === 'object') {
                merged.crops[slotKey] = normalizeCropValue(cVal as any);
              }
            });
          }
        } catch {
          // optional
        }

        try {
          const expRes = await wedesainApi.getExportSettings(pid);
          const serverExp = expRes?.export_settings ?? expRes?.data ?? expRes;
          if (serverExp && (serverExp.dpi || serverExp.fmt || serverExp.format)) {
            setExportOpts(normalizeExportDefaults({ ...serverExp, size: merged.size }));
          } else if (full.export_settings || full.dpi) {
            setExportOpts(normalizeExportDefaults({ ...(full.export_settings || {}), dpi: full.dpi, size: merged.size }));
          }
        } catch {
          if (full.export_settings || full.dpi) {
            setExportOpts(normalizeExportDefaults({ ...(full.export_settings || {}), dpi: full.dpi, size: merged.size }));
          }
        }
      }

      curSelRef.current = '';
      setProjectId(pid ?? null);
      projectIdRef.current = pid ?? null;
      const nextName = full.title || full.name || 'Proyek WEBERITA';
      setProjectName(nextName);
      projectNameRef.current = nextName;

      const isPub = Boolean(full.is_published || full.published || full.published_url || full.view_url);
      setPublishedSlug(full.slug || '');
      setPublishedUrl(
        isPub
          ? full.view_url || full.published_url || (pid ? buildWedesainViewUrl(full.slug || pid, Boolean(full.slug)) : '')
          : ''
      );

      stateRef.current = merged;
      setState(merged);
      setZoom(1);
      historyRef.current = [JSON.stringify(merged)];
      historyIdxRef.current = 0;
      setHomeOpen(false);
      void refreshMediaList(pid);
      window.setTimeout(() => layoutPoster(true), 30);
    },
    [defaultCrop, layoutPoster, refreshMediaList]
  );

  const handleCreateProject = useCallback(async () => {
    const cleanName = newProjName.trim() || `Proyek ${TEMPLATES.find((t) => t[0] === newProjTpl)?.[1] || 'WEBERITA'}`;
    const base = createFreshState(defaultCrop, newProjSize);
    const nextState: EditorState = {
      ...base,
      ...contentForTemplate(newProjTpl),
      tpl: newProjTpl,
      size: newProjSize,
    };
    const nextExp = normalizeExportDefaults({ ...exportOptsRef.current, dpi: newProjDpi, size: newProjSize });

    let createdId: string | number = Date.now();
    try {
      const res = await wedesainApi.createProject({
        title: cleanName,
        name: cleanName,
        tpl: newProjTpl,
        template: newProjTpl,
        size: newProjSize,
        dpi: newProjDpi,
        data: nextState,
        crops: nextState.crops,
        export_settings: nextExp,
        theme: themeRef.current,
      });
      const obj = res?.project ?? res?.data?.project ?? res?.data ?? res;
      if (obj?.id || obj?.project_id) {
        createdId = obj.id ?? obj.project_id;
      }
    } catch {
      // keep local timestamp id
    }

    curSelRef.current = '';
    setProjectId(createdId);
    projectIdRef.current = createdId;
    setProjectName(cleanName);
    projectNameRef.current = cleanName;
    setExportOpts(nextExp);
    exportOptsRef.current = nextExp;
    setPublishedUrl('');
    setPublishedSlug('');
    stateRef.current = nextState;
    setState(nextState);
    setZoom(1);
    historyRef.current = [JSON.stringify(nextState)];
    historyIdxRef.current = 0;
    setHomeOpen(false);
    setNewProjName('');

    await saveLocalCache({
      id: String(createdId),
      name: cleanName,
      updated: Date.now(),
      dpi: newProjDpi,
      data: nextState,
    });
    void refreshMediaList(createdId);
    window.setTimeout(() => layoutPoster(true), 30);
    showToast('Proyek baru dibuat');
  }, [newProjName, newProjTpl, newProjSize, newProjDpi, defaultCrop, layoutPoster, refreshMediaList, showToast]);

  const handleDuplicateProject = useCallback(
    async (proj: WedesainProjectSummary) => {
      try {
        await wedesainApi.duplicateProject(proj.id, `${proj.title || proj.name || 'Proyek'} (Salinan)`);
        showToast('Proyek diduplikasi');
        await refreshProjectsList();
      } catch (err: any) {
        showToast(err?.message || 'Gagal menduplikasi proyek');
      }
    },
    [refreshProjectsList, showToast]
  );

  const handleDeleteProject = useCallback(
    async (proj: WedesainProjectSummary) => {
      const idStr = String(proj.id);
      if (confirmDeleteId !== idStr) {
        setConfirmDeleteId(idStr);
        return;
      }
      setConfirmDeleteId(null);
      try {
        await wedesainApi.deleteProject(proj.id);
      } catch {
        // also remove local cache
      }
      await deleteLocalCache(proj.id);
      if (String(projectIdRef.current) === idStr) {
        setProjectId(null);
        projectIdRef.current = null;
      }
      setProjects((prev) => prev.filter((p) => String(p.id) !== idStr));
      showToast('Proyek dihapus');
    },
    [confirmDeleteId, showToast]
  );

  const openHomeOverlay = useCallback(async () => {
    if (editingElRef.current) editingElRef.current.blur();
    curSelRef.current = '';
    markSelected();
    setModal(null);
    if (projectIdRef.current) {
      await persistProjectNow({ silent: true });
    }
    setHomeOpen(true);
    void refreshProjectsList();
  }, [markSelected, persistProjectNow, refreshProjectsList]);

  // ---------- Version History ----------
  const openVersionModal = useCallback(async () => {
    setModal('ver');
    if (!projectIdRef.current) {
      setVersions([]);
      return;
    }
    setVersionsLoading(true);
    try {
      const list = await wedesainApi.listVersions(projectIdRef.current);
      setVersions(list);
    } catch {
      setVersions([]);
    } finally {
      setVersionsLoading(false);
    }
  }, []);

  const handleRestoreVersion = useCallback(
    async (ver: WedesainVersionItem) => {
      if (!projectIdRef.current) return;
      try {
        const res = await wedesainApi.restoreVersion(projectIdRef.current, ver.id);
        const restored = res?.project ?? res?.data?.project ?? res?.data ?? null;
        if (restored && (restored.data || restored.tpl)) {
          await applyLoadedProject(restored);
        } else {
          await applyLoadedProject({ id: projectIdRef.current, title: projectNameRef.current });
        }
        setModal(null);
        showToast('Versi berhasil dipulihkan');
      } catch (err: any) {
        showToast(err?.message || 'Gagal memulihkan versi');
      }
    },
    [applyLoadedProject, showToast]
  );

  // ---------- JSON Backup Download / Load ----------
  const handleExportJsonBackup = useCallback(() => {
    const blob = new Blob(
      [JSON.stringify({ app: 'weberita', name: projectNameRef.current, ...stateRef.current }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify()}.weberita.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [slugify]);

  const handleImportJsonFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (parsed.app !== 'weberita') throw new Error('Invalid');
          const tpl = (parsed.tpl || 'berita') as TemplateId;
          const validTpl: TemplateId = DEF[tpl] ? tpl : 'berita';
          const nextState: EditorState = {
            ...createFreshState(defaultCrop, parsed.size || '640x960'),
            ...contentForTemplate(validTpl),
            ...parsed,
            tpl: validTpl,
            crops: {
              ...createFreshState(defaultCrop).crops,
              ...(parsed.crops || {}),
            },
          };
          setProjectName(parsed.name || 'Proyek WEBERITA');
          stateRef.current = nextState;
          setState(nextState);
          commitHistory(nextState);
          showToast('Proyek JSON berhasil dibuka');
        } catch {
          showToast('Berkas bukan proyek WEBERITA');
        }
      };
      reader.readAsText(file);
    },
    [defaultCrop, commitHistory, showToast]
  );

  // Derived lists
  const filteredTemplates = useMemo(
    () => TEMPLATES.filter((t) => tplFilter === 'all' || t[3] === tplFilter),
    [tplFilter]
  );
  const filteredBlocks = useMemo(() => {
    const g = groupOf(state.tpl);
    const q = blockSearch.trim().toLowerCase();
    return BLOCKS.filter((b) => b[2] === 'f' && CAP[g].includes(b[0]) && b[1].toLowerCase().includes(q));
  }, [state.tpl, blockSearch]);
  const formFields = useMemo(() => getFormFields(state), [state]);
  const exportDims = calcExportDims();
  const isMainGroup = groupOf(state.tpl) === 'main';
  const currentTplMeta = TEMPLATES.find((t) => t[0] === state.tpl);

  return (
    <div className="wedesain-shell" data-wb-theme={theme} ref={shellRef}>
      <div className="win">
        {/* Left Navigation Rail */}
        <nav className="rail">
          <div className="lg" title="WeDesain">
            <IconSvg name="bars" />
          </div>
          <button
            type="button"
            className={`rb${sidebarTab === 'tp' ? ' on' : ''}`}
            aria-label="Template"
            title="Template"
            onClick={() => setSidebarTab('tp')}
          >
            <IconSvg name="grid" />
          </button>
          <button
            type="button"
            className={`rb${modal === 'size' ? ' on' : ''}`}
            aria-label="Ukuran proyek"
            title="Ukuran proyek"
            onClick={() => setModal('size')}
          >
            <IconSvg name="size" />
          </button>
          <button
            type="button"
            className={`rb${modal === 'exp' ? ' on' : ''}`}
            aria-label="Unduh & Publish"
            title="Unduh & Publish"
            onClick={() => setModal('exp')}
          >
            <IconSvg name="file" />
          </button>
          <button
            type="button"
            className={`rb${modal === 'ver' ? ' on' : ''}`}
            aria-label="Riwayat versi"
            title="Riwayat versi"
            onClick={() => void openVersionModal()}
          >
            <IconSvg name="history" />
          </button>
          <button
            type="button"
            className="rb out"
            aria-label="Reset proyek"
            title="Reset kanvas"
            onClick={() => {
              const resetState = createFreshState(defaultCrop, state.size);
              stateRef.current = resetState;
              setState(resetState);
              setZoom(1);
              commitHistory(resetState);
              showToast('Proyek direset');
            }}
          >
            <IconSvg name="logout" />
          </button>
        </nav>

        <div className="mn">
          {/* Top Header Bar */}
          <header className="top">
            <div className="tl">
              <button
                type="button"
                className="cir"
                style={{ border: 0 }}
                aria-label="Kembali ke LaporanWe"
                title="Kembali ke menu Aplikasi"
                onClick={async () => {
                  if (projectIdRef.current) {
                    await persistProjectNow({ silent: true });
                  }
                  onBackToHub();
                }}
              >
                <IconSvg name="back" />
              </button>
              <div>
                <input
                  value={projectName}
                  onChange={(e) => {
                    setProjectName(e.target.value);
                    projectNameRef.current = e.target.value;
                    scheduleAutoSave();
                  }}
                  aria-label="Nama proyek"
                />
                <small>{savingCloud ? 'Menyimpan...' : 'https://www.weberita.id'}</small>
              </div>
              <button
                type="button"
                className="ic"
                title="Unduh cadangan JSON"
                aria-label="Unduh cadangan JSON"
                onClick={handleExportJsonBackup}
              >
                <IconSvg name="dots" />
              </button>
            </div>

            <div className="mid">
              <button
                type="button"
                className="tb"
                data-tip="Simpan proyek"
                aria-label="Simpan proyek"
                onClick={() => void persistProjectNow({ forceCreate: true })}
              >
                <IconSvg name="check" />
              </button>
              <button
                type="button"
                className="tb"
                data-tip="Buka JSON"
                aria-label="Buka berkas proyek JSON"
                onClick={() => loadFileRef.current?.click()}
              >
                <IconSvg name="copy" />
              </button>
              <button
                type="button"
                className={`tb${sidebarTab === 'ed' ? ' on' : ''}`}
                data-tip="Edit isi"
                aria-label="Edit isi"
                onClick={() => setSidebarTab('ed')}
              >
                <IconSvg name="edit" />
              </button>
              <button
                type="button"
                className="tb"
                data-tip="Foto baru"
                aria-label="Ganti foto"
                onClick={() => {
                  setSidebarTab('ed');
                  if (!state.show.foto) {
                    updateState((prev) => ({ ...prev, show: { ...prev.show, foto: 1 } }), { commitNow: true });
                  }
                  window.setTimeout(() => {
                    shellRef.current?.querySelector<HTMLInputElement>('input[data-slot-input="foto"]')?.click();
                  }, 50);
                }}
              >
                <IconSvg name="plus" />
              </button>
              <button
                type="button"
                className="tb"
                data-tip="Ukuran"
                aria-label="Ukuran proyek"
                onClick={() => setModal('size')}
              >
                <IconSvg name="sliders" />
              </button>
              <button
                type="button"
                className="tb"
                data-tip="Riwayat versi"
                aria-label="Riwayat versi"
                onClick={() => void openVersionModal()}
              >
                <IconSvg name="gear" />
              </button>
            </div>

            <div className="ric">
              <button
                type="button"
                className="cir"
                title={theme === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
                aria-label={theme === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
                onClick={toggleTheme}
              >
                <IconSvg name={theme === 'dark' ? 'sun' : 'moon'} />
              </button>
              <button type="button" className="pub sec" onClick={() => void openHomeOverlay()} title="Daftar & buat proyek baru">
                + Proyek
              </button>
              <button type="button" className="pub" onClick={() => setModal('exp')}>
                Publish
              </button>
              <div className="usr" title={userEmail || displayName}>
                <span className="av" />
                <span className="usr-name">{displayName}</span>
                <IconSvg name="down" />
              </div>
            </div>
          </header>

          {/* Main Workspace Body */}
          <div className="bd">
            {/* Left Sidebar */}
            <aside className="side">
              <div className="tabs">
                <button type="button" className={sidebarTab === 'tp' ? 'on' : ''} onClick={() => setSidebarTab('tp')}>
                  TEMPLATE
                </button>
                <button type="button" className={sidebarTab === 'gp' ? 'on' : ''} onClick={() => setSidebarTab('gp')}>
                  DESIGN
                </button>
                <button type="button" className={sidebarTab === 'ed' ? 'on' : ''} onClick={() => setSidebarTab('ed')}>
                  EDIT
                </button>
              </div>

              {/* TAB 1: TEMPLATE */}
              <div className={`gp${sidebarTab === 'tp' ? ' on' : ''}`}>
                <div className="tph">
                  <h2>Pilih template</h2>
                  <span>{filteredTemplates.length} template</span>
                </div>
                <div className="tch">
                  {TEMPLATE_CHIPS.map(([code, label]) => (
                    <button
                      type="button"
                      key={code}
                      aria-pressed={tplFilter === code}
                      onClick={() => setTplFilter(code)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="tl2">
                  {filteredTemplates.map(([id, title, desc]) => {
                    const active = state.tpl === id;
                    return (
                      <button
                        type="button"
                        key={id}
                        className={`tc${active ? ' on' : ''}`}
                        aria-pressed={active}
                        onClick={() => selectTemplate(id, true)}
                      >
                        <div className="th" data-th={id}>
                          <i />
                          <i />
                          <i />
                        </div>
                        <div>
                          <strong>{title}</strong>
                          <span>{desc}</span>
                        </div>
                        {active && <em>Dipakai</em>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TAB 2: DESIGN BLOCKS */}
              <div className={`gp${sidebarTab === 'gp' ? ' on' : ''}`}>
                <div className="srch">
                  <input
                    value={blockSearch}
                    onChange={(e) => setBlockSearch(e.target.value)}
                    placeholder="Search Blocks"
                    aria-label="Cari blok"
                  />
                  <IconSvg name="search" />
                </div>
                <div className="grid">
                  {filteredBlocks.map(([id, label, , pathSvg]) => {
                    const active = Boolean(state.show[id]);
                    return (
                      <button
                        type="button"
                        key={id}
                        className={`blk${active ? ' on' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleBlock(id)}
                      >
                        <svg
                          className="b"
                          viewBox="0 0 54 40"
                          aria-hidden="true"
                          dangerouslySetInnerHTML={{ __html: pathSvg }}
                        />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TAB 3: EDIT CONTENT + PHOTO CROP CONTROLS + MEDIA LIBRARY */}
              <div className={`ed${sidebarTab === 'ed' ? ' on' : ''}`}>
                <p className="who">
                  Mengedit template: <b>{currentTplMeta?.[1] || state.tpl}</b>
                </p>

                {formFields.map((field) => {
                  if (field.type === 'heading') {
                    return <h3 key={field.key}>{field.label}</h3>;
                  }

                  if (field.type === 'seg') {
                    return (
                      <div key={field.key}>
                        <label>{field.label}</label>
                        <div className="seg">
                          {[1, 2, 3].map((v) => (
                            <button
                              type="button"
                              key={v}
                              aria-pressed={state.cnt === v}
                              onClick={() => updateState((prev) => ({ ...prev, cnt: v }), { commitNow: true })}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (field.type === 'file') {
                    const slot = field.key as SlotKey;
                    const hasVal = Boolean((state as any)[slot]);
                    const isPhotoSlot = slot !== 'logo';
                    const crop = normalizeCropValue(state.crops?.[slot] || defaultCrop);

                    return (
                      <div key={field.key}>
                        <label>{field.label}</label>
                        <label
                          className={`drop${dragOverSlot === slot ? ' over' : ''}`}
                          style={{ margin: 0 }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverSlot(slot);
                          }}
                          onDragLeave={() => setDragOverSlot(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverSlot(null);
                            void handleFileUpload(e.dataTransfer.files?.[0], slot);
                          }}
                        >
                          <span>
                            {uploadingSlot === slot
                              ? 'Mengunggah ke server...'
                              : hasVal
                              ? 'Sudah terpasang. Klik atau seret untuk ganti'
                              : 'Klik atau seret gambar ke sini'}
                          </span>
                          <input
                            type="file"
                            data-slot-input={slot}
                            accept="image/*"
                            hidden
                            onChange={(e) => {
                              void handleFileUpload(e.target.files?.[0], slot);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        {hasVal && (
                          <button
                            type="button"
                            className="lnk"
                            onClick={() =>
                              updateState((prev) => ({ ...prev, [slot]: '' }), { commitNow: true })
                            }
                          >
                            Hapus {field.label.toLowerCase()}
                          </button>
                        )}

                        {/* Photo Crop Controls: Geser Kiri/Kanan/Atas/Bawah, Zoom, Reset */}
                        {isPhotoSlot && hasVal && (
                          <div className="crop-box">
                            <div className="crop-head">
                              <span>Crop &amp; Posisi Foto</span>
                              <small>
                                X:{crop.x}% · Y:{crop.y}% · {Math.round(crop.zoom * 100)}%
                              </small>
                            </div>
                            <div className="crop-pad">
                              <span />
                              <button
                                type="button"
                                title="Geser atas"
                                aria-label="Geser foto ke atas"
                                onClick={() => nudgeCrop(slot, 0, -10)}
                              >
                                ↑
                              </button>
                              <span />
                              <button
                                type="button"
                                title="Geser kiri"
                                aria-label="Geser foto ke kiri"
                                onClick={() => nudgeCrop(slot, -10, 0)}
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                title="Pusatkan"
                                aria-label="Pusatkan posisi foto"
                                onClick={() => updateCrop(slot, { x: 0, y: 0 })}
                              >
                                •
                              </button>
                              <button
                                type="button"
                                title="Geser kanan"
                                aria-label="Geser foto ke kanan"
                                onClick={() => nudgeCrop(slot, 10, 0)}
                              >
                                →
                              </button>
                              <span />
                              <button
                                type="button"
                                title="Geser bawah"
                                aria-label="Geser foto ke bawah"
                                onClick={() => nudgeCrop(slot, 0, 10)}
                              >
                                ↓
                              </button>
                              <span />
                            </div>
                            <div className="crop-zoom">
                              <button
                                type="button"
                                aria-label="Perkecil zoom foto"
                                onClick={() => updateCrop(slot, { zoom: clamp(crop.zoom - 0.1, 1, 3) })}
                              >
                                −
                              </button>
                              <input
                                type="range"
                                min={100}
                                max={300}
                                step={5}
                                value={Math.round(crop.zoom * 100)}
                                aria-label="Zoom foto"
                                onChange={(e) => updateCrop(slot, { zoom: Number(e.target.value) / 100 })}
                              />
                              <button
                                type="button"
                                aria-label="Perbesar zoom foto"
                                onClick={() => updateCrop(slot, { zoom: clamp(crop.zoom + 0.1, 1, 3) })}
                              >
                                +
                              </button>
                              <span>{Math.round(crop.zoom * 100)}%</span>
                            </div>
                            <div className="crop-actions">
                              <small style={{ color: 'var(--mut)', fontSize: 11 }}>
                                Auto-simpan ke server
                              </small>
                              <button
                                type="button"
                                className="crop-reset"
                                onClick={() => resetCrop(slot)}
                              >
                                Reset Crop
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  }

                  const val = String((state as any)[field.key] ?? '');
                  if (field.type === 'area') {
                    return (
                      <div key={field.key}>
                        <label htmlFor={`wb-f-${field.key}`}>{field.label}</label>
                        <textarea
                          id={`wb-f-${field.key}`}
                          data-field={field.key}
                          maxLength={MAX_LEN[field.key]}
                          value={val}
                          onChange={(e) => updateField(field.key, e.target.value)}
                        />
                      </div>
                    );
                  }

                  return (
                    <div key={field.key}>
                      <label htmlFor={`wb-f-${field.key}`}>{field.label}</label>
                      <input
                        id={`wb-f-${field.key}`}
                        data-field={field.key}
                        type={field.type}
                        maxLength={MAX_LEN[field.key]}
                        value={val}
                        onChange={(e) => updateField(field.key, e.target.value)}
                      />
                    </div>
                  );
                })}

                {/* Saved Server Media Picker (media_list.php + media_delete.php) */}
                {mediaItems.length > 0 && (
                  <div className="media-box">
                    <div className="media-head">
                      <span>Media Tersimpan ({mediaItems.length})</span>
                      <span>Slot: {activeCropSlot}</span>
                    </div>
                    <div className="media-grid">
                      {mediaItems.slice(0, 12).map((item) => (
                        <div
                          key={String(item.id)}
                          className="media-item"
                          title={`Pakai ${item.original_name || 'gambar'} ke ${activeCropSlot}`}
                          onClick={() => applySavedMediaToSlot(item, activeCropSlot)}
                        >
                          <img src={resolveDisplaySrc(item.url)} alt={item.original_name || 'Media'} loading="lazy" />
                          <button
                            type="button"
                            className="media-del"
                            aria-label="Hapus media"
                            title="Hapus media"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteMedia(item);
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>

            {/* Right Canvas Stage */}
            <section className="cvw">
              <div className="ctl">
                <div className="pgt">
                  <button
                    type="button"
                    disabled={!isMainGroup}
                    className={isMainGroup && state.mode === 'block' ? 'on' : ''}
                    onClick={() => updateState((prev) => ({ ...prev, mode: 'block' }))}
                  >
                    Block
                  </button>
                  <button
                    type="button"
                    className={!isMainGroup || state.mode === 'page' ? 'on' : ''}
                    onClick={() => updateState((prev) => ({ ...prev, mode: 'page' }))}
                  >
                    Page
                  </button>
                </div>
                <button type="button" className="tplb" onClick={() => setSidebarTab('tp')}>
                  Template
                </button>
                <button
                  type="button"
                  className="cir"
                  title="Urungkan (Ctrl+Z)"
                  aria-label="Urungkan"
                  onClick={() => applyHistoryAt(historyIdxRef.current - 1)}
                >
                  <IconSvg name="undo" />
                </button>
                <button
                  type="button"
                  className="cir"
                  title="Ulangi (Ctrl+R)"
                  aria-label="Ulangi"
                  onClick={() => applyHistoryAt(historyIdxRef.current + 1)}
                >
                  <IconSvg name="redo" />
                </button>
                <span style={{ flex: 1 }} />
                <div className="zm">
                  <button
                    type="button"
                    className="cir"
                    aria-label="Perkecil"
                    onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 10) / 10))}
                  >
                    <IconSvg name="minus" />
                  </button>
                  <span>{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    className="cir"
                    aria-label="Perbesar"
                    onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10))}
                  >
                    <IconSvg name="plusS" />
                  </button>
                </div>
                <button
                  type="button"
                  className="cir"
                  aria-label="Pas layar"
                  title="Pas layar (100%)"
                  onClick={() => setZoom(1)}
                >
                  <IconSvg name="full" />
                </button>
                <button
                  type="button"
                  className="cir"
                  style={{ background: state.size === '1920x1080' ? 'var(--orl)' : undefined }}
                  aria-label="1920 x 1080"
                  title="1920 × 1080"
                  onClick={() => updateSize('1920x1080')}
                >
                  <IconSvg name="desktop" />
                </button>
                <button
                  type="button"
                  className="cir"
                  style={{ background: state.size === '640x960' ? 'var(--orl)' : undefined }}
                  aria-label="640 x 960"
                  title="640 × 960"
                  onClick={() => updateSize('640x960')}
                >
                  <IconSvg name="tablet" />
                </button>
                <button
                  type="button"
                  className="cir"
                  style={{ background: state.size === '1080x1920' ? 'var(--orl)' : undefined }}
                  aria-label="1080 x 1920"
                  title="1080 × 1920"
                  onClick={() => updateSize('1080x1920')}
                >
                  <IconSvg name="mobile" />
                </button>
              </div>

              {/* Floating Direct-Canvas Style Inspector */}
              <div id="wb-insp" ref={inspRef} />

              {/* Poster Viewport */}
              <div className="cv" ref={cvRef}>
                <div className="wrap" ref={wrapRef}>
                  <div id="wb-fit" ref={fitRef}>
                    <div id="wb-poster" data-t="berita" ref={posterRef}>
                      {/* MAIN TEMPLATE (berita / lomba / loker) */}
                      <div className="main">
                        <div className="nav">
                          <i id="dot" />
                          <img className="limg" data-slot="logo" alt="" hidden />
                          <span data-o="org" />
                        </div>
                        <div className="pic" id="pic">
                          <span id="em">📰</span>
                          <img id="img" data-slot="foto" alt="" hidden />
                        </div>
                        <div className="sel" id="selb" data-tag="Kolom teks">
                          <span className="kat" id="o-kategori" />
                          <h1>
                            <span id="o-judul" />
                          </h1>
                          <p className="ds" id="o-desk" />
                          <div className="meta" id="meta">
                            <span id="o-tanggal" />
                            <span id="o-waktu" />
                            <span id="o-lokasi" />
                          </div>
                        </div>
                        <span className="cta" id="ctab">
                          <i>
                            <IconSvg name="mail" />
                          </i>
                          <span id="o-cta" />
                          <span style={{ display: 'contents' }}>
                            <IconSvg name="chev" />
                          </span>
                        </span>
                        <span className="shp1" />
                        <svg className="shp2" viewBox="0 0 40 40" aria-hidden="true">
                          <defs>
                            <linearGradient id="wb-zg" x1="0" x2="1">
                              <stop stopColor="#c98a2b" />
                              <stop offset="1" stopColor="#8a4a12" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M6 34L30 28 8 22 32 16 10 10 30 5"
                            fill="none"
                            stroke="url(#wb-zg)"
                            strokeWidth="5"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <div className="soc" id="soc">
                          <i>DR</i>
                          <i>IG</i>
                          <i>in</i>
                        </div>
                      </div>
                      <div className="spn" id="spn" />

                      {/* JUARA TEMPLATE (np3) */}
                      <div className="np np3">
                        <div className="npi">
                          <div className="cl" />
                          <div className="cr" />
                          <svg className="str" viewBox="0 0 640 420" aria-hidden="true">
                            <path d="M0 330Q320 372 640 322" fill="none" stroke="#fff" strokeWidth="1.6" opacity=".8" />
                          </svg>
                          <div className="w0" data-o="org" />
                          <div className="kt">
                            ✦ <span data-o="kategori" /> ✦
                          </div>
                          <div className="jt" data-o="judul" />
                          <div className="sp3">
                            <b>Tema</b>
                            <span data-o="sorot2" />
                          </div>
                          <div className="wl" id="wl" data-n="3">
                            <div className="wb" id="wb1">
                              <div className="wc">
                                <i className="cp" style={{ background: '#7fe3d0' }} />
                                <div className="ph3">
                                  <span>🏅</span>
                                  <img data-slot="foto" alt="" hidden />
                                </div>
                                <div className="wn" data-o="nm1" />
                                <div className="wr">Juara 1</div>
                                <div className="bd3" style={{ background: '#ee4d3d' }}>
                                  1
                                </div>
                              </div>
                              <div className="wt">
                                <b>01_</b>
                                <p data-o="ds1" />
                                <span className="odd" />
                              </div>
                            </div>
                            <div className="wb" id="wb2">
                              <div className="wc">
                                <i className="cp" style={{ background: '#f2b48c' }} />
                                <div className="ph3">
                                  <span>🏅</span>
                                  <img data-slot="foto2" alt="" hidden />
                                </div>
                                <div className="wn" data-o="nm2" />
                                <div className="wr">Juara 2</div>
                                <div className="bd3" style={{ background: '#f0488a' }}>
                                  2
                                </div>
                              </div>
                              <div className="wt">
                                <b>02_</b>
                                <p data-o="ds2" />
                                <span className="odd" />
                              </div>
                            </div>
                            <div className="wb" id="wb3">
                              <div className="wc">
                                <i className="cp" style={{ background: '#d3f066' }} />
                                <div className="ph3">
                                  <span>🏅</span>
                                  <img data-slot="foto3" alt="" hidden />
                                </div>
                                <div className="wn" data-o="nm3" />
                                <div className="wr">Juara 3</div>
                                <div className="bd3" style={{ background: '#ff7a2e' }}>
                                  3
                                </div>
                              </div>
                              <div className="wt">
                                <b>03_</b>
                                <p data-o="ds3" />
                                <span className="odd" />
                              </div>
                            </div>
                          </div>
                          <div className="ft3">
                            <span className="k" data-o="kontak" />
                            <span className="fc">
                              ↗ <span data-o="cta" /> <b data-o="lokasi" />
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* ULTAH TEMPLATE (np4) */}
                      <div className="np np4">
                        <div className="npi">
                          <div className="bl" style={{ right: -34, top: 96, width: 130, height: 152 }} />
                          <div className="bl" style={{ left: -48, top: 650, width: 150, height: 172 }} />
                          <span className="cf" style={{ left: -14, top: 230, ['--r' as any]: '28deg' }} />
                          <span className="cf" style={{ left: 34, top: 430, ['--r' as any]: '24deg' }} />
                          <span className="cf" style={{ left: 30, top: 560, ['--r' as any]: '-30deg' }} />
                          <span className="cf" style={{ right: -14, top: 700, ['--r' as any]: '20deg' }} />
                          <span className="cf" style={{ right: 60, top: 236, ['--r' as any]: '-24deg' }} />
                          <div className="lu">
                            <img className="limg" data-slot="logo" alt="" hidden />
                            <span id="lu" data-o="org" />
                          </div>
                          <div className="fr">
                            <div className="ph2">
                              <span>📷</span>
                              <img className="pimg" data-slot="foto" alt="" hidden />
                            </div>
                            <div className="sg" data-o="nm1" />
                          </div>
                          <div className="tt">
                            <b className="s0" id="u0" />
                            <span id="u1" />
                            <br />
                            <span id="u2" />
                          </div>
                          <div className="qt" data-o="desk" />
                          <div className="soc2" />
                        </div>
                      </div>

                      {/* KORAN GRADASI TEMPLATE (np1) */}
                      <div className="np np1">
                        <div className="npi">
                          <div className="c1" />
                          <svg className="sp1" viewBox="0 0 60 60" style={{ left: 46, top: 112, width: 70 }}>
                            <path d="M30 0L36 24 60 30 36 36 30 60 24 36 0 30 24 24z" />
                          </svg>
                          <svg className="sp1" viewBox="0 0 60 60" style={{ left: 78, top: 170, width: 104 }}>
                            <path d="M30 0L36 24 60 30 36 36 30 60 24 36 0 30 24 24z" />
                          </svg>
                          <svg className="bs" viewBox="-30 -30 60 60">
                            <path
                              d="M-22 0H22M0-22V22M-15.5-15.5L15.5 15.5M-15.5 15.5L15.5-15.5"
                              stroke="#16162b"
                              strokeWidth="13"
                              strokeLinecap="round"
                            />
                            <path
                              d="M-22 0H22M0-22V22M-15.5-15.5L15.5 15.5M-15.5 15.5L15.5-15.5"
                              stroke="#fff"
                              strokeWidth="7"
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="lg1">
                            <img className="limg" data-slot="logo" alt="" hidden />
                            <span id="l1t" data-o="org" />
                          </div>
                          <div className="pp1">
                            <div className="mh" data-o="koran" />
                            <div className="sub" data-o="kategori" />
                            <div className="col">
                              <div className="ph2">
                                <span>📷</span>
                                <img className="pimg" data-slot="foto" alt="" hidden />
                              </div>
                              <div className="ph2">
                                <span>📷</span>
                                <img className="pimg" data-slot="foto" data-collage="2" alt="" hidden />
                              </div>
                              <div className="ph2">
                                <span>📷</span>
                                <img className="pimg" data-slot="foto" data-collage="3" alt="" hidden />
                              </div>
                            </div>
                            <div className="bn" data-o="judul" />
                            <div className="bx" data-o="desk" />
                            <div className="ft1">
                              <span data-o="lokasi" />
                              <span className="od" />
                            </div>
                          </div>
                          <svg className="hd l" />
                          <svg className="hd r" />
                          <div className="dg1">
                            <div className="bar" />
                            <p data-o="cta" />
                            <div className="yn">
                              <i>Ya</i>
                              <i>Ya</i>
                            </div>
                          </div>
                          <div className="bt1" data-o="kontak" />
                          <div className="soc2" />
                        </div>
                      </div>

                      {/* KORAN BIRU TEMPLATE (np2) */}
                      <div className="np np2">
                        <div className="npi">
                          <div className="hd2">
                            <img className="limg" data-slot="logo" alt="" hidden />
                            <span data-o="org" />
                          </div>
                          <div className="ht" data-o="kategori" />
                          <div className="pp2">
                            <div className="dl">
                              <span data-o="lokasi" />
                              <span className="od" />
                            </div>
                            <div className="mt" id="mast2" />
                            <div className="r2">
                              <div className="ph2">
                                <span>📷</span>
                                <img className="pimg" data-slot="foto" alt="" hidden />
                              </div>
                              <div className="jd" data-o="judul" />
                            </div>
                            <div className="ds2" data-o="desk" />
                            <div className="rb2">
                              <span data-o="cta" />
                            </div>
                            <div className="bg2">
                              <div className="sr" data-o="sorot" />
                              <div className="s2" data-o="sorot2" />
                            </div>
                          </div>
                          <svg className="hd l" />
                          <svg className="hd r" />
                          <div className="bt2" data-o="kontak" />
                          <div className="soc2" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* SIZE MODAL */}
      <div
        className={`mo${modal === 'size' ? ' on' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Ukuran proyek"
        onClick={(e) => {
          if (e.target === e.currentTarget) setModal(null);
        }}
      >
        <div className="md">
          <h2>Ukuran proyek</h2>
          <p>Dipakai untuk kanvas dan hasil unduhan.</p>
          <label>Pilih rasio</label>
          <div className="seg">
            {SIZES.map((sz) => (
              <button
                type="button"
                key={sz}
                aria-pressed={state.size === sz}
                onClick={() => updateSize(sz)}
              >
                {sz.replace('x', ' × ')}
              </button>
            ))}
          </div>
          <p style={{ marginTop: 10 }}>640 × 960 adalah ukuran default.</p>
          <button type="button" className="pub" style={{ width: '100%', marginTop: 14 }} onClick={() => setModal(null)}>
            Selesai
          </button>
        </div>
      </div>

      {/* EXPORT & PUBLISH MODAL */}
      <div
        className={`mo${modal === 'exp' ? ' on' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Unduh dan Publish gambar"
        onClick={(e) => {
          if (e.target === e.currentTarget) setModal(null);
        }}
      >
        <div className="md">
          <h2>Publish &amp; Unduh Gambar</h2>
          <p>Proporsi foto terjaga otomatis (anti-peyang) tanpa overlay editor.</p>

          <label>Resolusi (DPI)</label>
          <div className="seg">
            {DPIS.map((d) => (
              <button
                type="button"
                key={d}
                aria-pressed={exportOpts.dpi === d}
                onClick={() => updateExportOption({ dpi: d })}
              >
                {d}
              </button>
            ))}
          </div>

          <label>Format</label>
          <div className="seg">
            {[
              ['png', 'PNG'],
              ['jpeg', 'JPG'],
              ['webp', 'WebP'],
            ].map(([val, lbl]) => (
              <button
                type="button"
                key={val}
                aria-pressed={exportOpts.fmt === val}
                onClick={() => updateExportOption({ fmt: val as any })}
              >
                {lbl}
              </button>
            ))}
          </div>

          <label>Profil warna</label>
          <div className="seg">
            {[
              ['srgb', 'sRGB'],
              ['display-p3', 'Display P3'],
              ['gray', 'Hitam putih'],
            ].map(([val, lbl]) => (
              <button
                type="button"
                key={val}
                aria-pressed={exportOpts.cs === val}
                onClick={() => updateExportOption({ cs: val as any })}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="info">
            Hasil: {exportDims.W} × {exportDims.H} piksel
            {exportDims.capped ? ' (dibatasi 8000 piksel agar peramban tidak gagal)' : ''}
            {exportOpts.cs === 'display-p3'
              ? '. Display P3 hanya terbaca di layar dan aplikasi yang mendukung.'
              : ''}
          </div>

          <div className={`pbar${busyExport || busyPublish ? ' on' : ''}`}>
            <i />
          </div>

          <div className="two" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="pub sec"
              disabled={busyExport || busyPublish}
              onClick={() => void handlePublishOnline()}
            >
              {busyPublish ? 'Mempublikasikan...' : publishedUrl ? 'Perbarui Publikasi' : 'Publish Online'}
            </button>
            <button
              type="button"
              className="pub"
              disabled={busyExport || busyPublish}
              onClick={() => void handleDownloadPoster()}
            >
              {busyExport ? 'Memproses...' : 'Unduh Gambar'}
            </button>
          </div>

          {/* Published link panel (view.php & download.php & unpublish.php) */}
          {publishedUrl && (
            <div className="pub-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 12 }}>Tautan Publik Aktif</strong>
                <button
                  type="button"
                  className="lnk"
                  style={{ padding: 0 }}
                  disabled={busyPublish}
                  onClick={() => void handleUnpublishOnline()}
                >
                  Cabut Publikasi
                </button>
              </div>
              <div className="pub-url">
                <input readOnly value={publishedUrl} aria-label="URL publikasi" />
                <button
                  type="button"
                  className="pub sec"
                  style={{ padding: '6px 10px', fontSize: 12 }}
                  onClick={() => {
                    navigator.clipboard?.writeText(publishedUrl).catch(() => {});
                    showToast('Tautan publik disalin');
                  }}
                >
                  Salin
                </button>
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 12 }}>
                <a
                  href={publishedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--or)', fontWeight: 600 }}
                >
                  Lihat Halaman Publik
                </a>
                {projectId && (
                  <a
                    href={buildWedesainDownloadUrl(projectId, {
                      dpi: exportOpts.dpi,
                      fmt: exportOpts.fmt,
                      cs: exportOpts.cs,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--ink)', fontWeight: 600 }}
                  >
                    Unduh dari Server
                  </a>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            className="pub sec"
            style={{ width: '100%', marginTop: 12 }}
            onClick={() => setModal(null)}
          >
            Tutup
          </button>
        </div>
      </div>

      {/* VERSION HISTORY MODAL */}
      <div
        className={`mo${modal === 'ver' ? ' on' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Riwayat versi proyek"
        onClick={(e) => {
          if (e.target === e.currentTarget) setModal(null);
        }}
      >
        <div className="md">
          <h2>Riwayat Versi</h2>
          <p>Pulihkan versi sebelumnya dari proyek yang tersimpan di server.</p>

          {versionsLoading ? (
            <p style={{ marginTop: 14 }}>Memuat riwayat versi...</p>
          ) : versions.length === 0 ? (
            <p style={{ marginTop: 14 }}>Belum ada riwayat versi untuk proyek ini.</p>
          ) : (
            <div style={{ marginTop: 10 }}>
              {versions.map((ver, idx) => (
                <div className="ver-row" key={String(ver.id || idx)}>
                  <div>
                    <strong>{ver.label || `Versi #${ver.version_number || versions.length - idx}`}</strong>
                    <small>
                      {ver.created_at
                        ? new Date(ver.created_at).toLocaleString('id-ID', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : 'Tersimpan'}
                      {ver.note ? ` · ${ver.note}` : ''}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="pub sec"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => void handleRestoreVersion(ver)}
                  >
                    Pulihkan
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            className="pub"
            style={{ width: '100%', marginTop: 16 }}
            onClick={() => setModal(null)}
          >
            Tutup
          </button>
        </div>
      </div>

      {/* PROJECT HOME OVERLAY */}
      <div id="wb-home" className={homeOpen ? 'on' : ''} role="dialog" aria-modal="true" aria-label="Proyek WeDesain">
        <div className="in">
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <h2>Proyek baru</h2>
              <button
                type="button"
                onClick={onBackToHub}
                style={{ fontSize: 12 }}
              >
                ← Kembali ke Aplikasi
              </button>
            </div>
            <label htmlFor="wb-h-name">Nama proyek</label>
            <input
              id="wb-h-name"
              maxLength={60}
              placeholder="Contoh: Poster Lomba Desember"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreateProject();
              }}
            />

            <label>Template</label>
            <div className="g">
              {TEMPLATES.map(([id, title, desc]) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={newProjTpl === id}
                  onClick={() => setNewProjTpl(id)}
                >
                  <b>{title}</b>
                  <small>{desc}</small>
                </button>
              ))}
            </div>

            <label>Ukuran (piksel)</label>
            <div className="g">
              {SIZES.map((sz) => (
                <button
                  type="button"
                  key={sz}
                  aria-pressed={newProjSize === sz}
                  onClick={() => setNewProjSize(sz)}
                >
                  {sz.replace('x', ' × ')}
                </button>
              ))}
            </div>

            <label>Resolusi unduhan (DPI)</label>
            <div className="g">
              {DPIS.map((d) => (
                <button
                  type="button"
                  key={d}
                  aria-pressed={newProjDpi === d}
                  onClick={() => setNewProjDpi(d)}
                >
                  {d}
                </button>
              ))}
            </div>

            <button type="button" className="go" onClick={() => void handleCreateProject()}>
              Buat proyek
            </button>
          </section>

          <section>
            <h2>Proyek sebelumnya</h2>
            {projectsLoading ? (
              <small>Memuat daftar proyek...</small>
            ) : projects.length > 0 ? (
              projects.map((proj) => {
                const pTpl = (proj.data?.tpl || proj.tpl || proj.template || 'berita') as TemplateId;
                const pSize = proj.data?.size || proj.size || '640x960';
                const pDate = proj.updated_at || proj.created_at || proj.updated;
                const idStr = String(proj.id);
                return (
                  <div className="row" key={idStr}>
                    <div>
                      <b>{proj.title || proj.name || 'Tanpa nama'}</b>
                      <small>
                        {TEMPLATES.find((t) => t[0] === pTpl)?.[1] || pTpl} · {pSize}
                        {pDate
                          ? ` · ${new Date(pDate).toLocaleString('id-ID', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}`
                          : ''}
                      </small>
                    </div>
                    <button type="button" onClick={() => void applyLoadedProject(proj)}>
                      Buka
                    </button>
                    <button type="button" onClick={() => void handleDuplicateProject(proj)}>
                      Duplikat
                    </button>
                    <button type="button" onClick={() => void handleDeleteProject(proj)}>
                      {confirmDeleteId === idStr ? 'Yakin?' : 'Hapus'}
                    </button>
                  </div>
                );
              })
            ) : (
              <small>Belum ada proyek tersimpan.</small>
            )}

            <button
              type="button"
              style={{ marginTop: 14, width: '100%' }}
              onClick={() => setHomeOpen(false)}
            >
              {projectId ? 'Kembali ke editor' : 'Lewati, langsung ke editor'}
            </button>
          </section>
        </div>
      </div>

      {/* Hidden JSON import input */}
      <input
        type="file"
        ref={loadFileRef}
        accept=".json"
        hidden
        onChange={(e) => {
          handleImportJsonFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Right-click context menu */}
      <div id="wb-ctx" ref={ctxRef} />

      {/* Toast Notification */}
      <div id="wb-toast" className={`toast${toastVisible ? ' on' : ''}`} role="status">
        {toastMsg}
      </div>
    </div>
  );
};

export default WedesainFullscreenView;
