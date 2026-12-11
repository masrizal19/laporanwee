import { getStoredToken, getStoredUser } from './api';
import { getActiveToken } from './fotoweApi';

export const WEDRIVE_API_URL = 'https://api-laporanwe.mkverse.my.id/api/wedrive/index.php';
export const WEDRIVE_DELETE_URL = 'https://api-laporanwe.mkverse.my.id/api/wedrive/delete.php';
export const GALERI_BERKAS_LIST_URL =
  'https://api-laporanwe.mkverse.my.id/api/galeri-berkas.php?format=json';
export const DELETED_GALERI_BERKAS_URL =
  'https://api-laporanwe.mkverse.my.id/api/deleted-galeri-berkas.php';
export const WEDRIVE_PUBLIC_URL = 'https://laporanwe.mkverse.my.id/Aplikasi/Wedrive';
// 5 TB per akun aktif (5 * 1024^4 bytes)
export const WEDRIVE_QUOTA_BYTES = 5 * 1024 * 1024 * 1024 * 1024;

export interface WedriveSessionPayload {
  token: string;
  auth_token: string;
  user_id: number | string;
  name: string;
  full_name: string;
  email: string;
  quota_bytes: number;
  source: 'laporanwe';
  timestamp: number;
}

export interface WedriveItem {
  id: string;
  user: string;
  user_id?: number | string;
  user_email?: string;
  parent: string;
  name: string;
  folder?: boolean;
  mime?: string;
  size: number;
  mod: number;
  opened?: number;
  star?: boolean;
  trash?: boolean;
  shared?: boolean;
  file_url?: string;
  download_url?: string;
  thumb_url?: string;
  blob?: Blob;
  galeri_id?: number;
  source?: 'wedrive' | 'galeri_berkas' | 'local';
  storageSource?: 'remote' | 'local';
}

export interface WedriveListResult {
  items: WedriveItem[];
  usedBytes: number;
  quotaBytes: number;
  mode: 'remote' | 'local';
  notice?: string;
}

export function formatWedriveSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = safe;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const rounded = value.toFixed(1).replace(/\.0$/, '');
  return `${rounded} ${units[idx]}`;
}

export function formatWedriveDate(ts?: number): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return '-';
  try {
    return new Date(ts).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '-';
  }
}

export function resolveWedriveSession(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
}): WedriveSessionPayload {
  let queryToken = '';
  let queryUserId = '';
  let queryName = '';
  let queryEmail = '';

  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      queryToken = (params.get('token') || params.get('auth_token') || '').trim();
      queryUserId = (params.get('user_id') || '').trim();
      queryName = (params.get('name') || params.get('nama') || '').trim();
      queryEmail = (params.get('email') || '').trim();
    } catch {
      // ignore query parsing errors
    }
  }

  let storedWedrive: any = null;
  try {
    const raw = localStorage.getItem('wedrive_auth') || localStorage.getItem('wedrive_session');
    if (raw) storedWedrive = JSON.parse(raw);
  } catch {
    storedWedrive = null;
  }

  const storedUser = getStoredUser();
  const activeToken =
    (override?.token || '').trim() ||
    getActiveToken() ||
    getStoredToken() ||
    queryToken ||
    String(
      storedWedrive?.token ||
        storedWedrive?.auth_token ||
        (typeof localStorage !== 'undefined' ? localStorage.getItem('wedrive_token') || '' : '')
    ).trim();

  const rawUserId =
    override?.userId ??
    storedUser?.id ??
    (storedUser as any)?.user_id ??
    (queryUserId ||
      storedWedrive?.user_id ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('wedrive_user_id') || '' : '') ||
      0);

  const email = String(
    override?.email ??
      storedUser?.email ??
      (queryEmail ||
        storedWedrive?.email ||
        (typeof localStorage !== 'undefined' ? localStorage.getItem('wedrive_email') || '' : ''))
  ).trim();

  const fullName =
    String(
      override?.name ??
        storedUser?.full_name ??
        storedUser?.name ??
        (queryName ||
          storedWedrive?.full_name ||
          storedWedrive?.name ||
          (typeof localStorage !== 'undefined' ? localStorage.getItem('wedrive_name') || '' : '') ||
          (email ? email.split('@')[0] : 'Pengguna'))
    ).trim() || 'Pengguna';

  return {
    token: activeToken,
    auth_token: activeToken,
    user_id: rawUserId || 0,
    name: fullName,
    full_name: fullName,
    email,
    quota_bytes: WEDRIVE_QUOTA_BYTES,
    source: 'laporanwe',
    timestamp: Date.now(),
  };
}

export function syncWedriveSession(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
}): WedriveSessionPayload {
  const session = resolveWedriveSession(override);

  if (typeof window !== 'undefined') {
    try {
      const serialized = JSON.stringify(session);
      localStorage.setItem('wedrive_auth', serialized);
      localStorage.setItem('wedrive_session', serialized);
      localStorage.setItem('WEDRIVE_USER', session.name);
      localStorage.setItem('wedrive_user_id', String(session.user_id || ''));
      localStorage.setItem('wedrive_email', session.email || '');
      localStorage.setItem('wedrive_name', session.name || '');
      if (session.token) {
        localStorage.setItem('wedrive_token', session.token);
      }
    } catch {
      // ignore localStorage quota/privacy errors
    }

    try {
      (window as any).WEDRIVE_USER = session.name;
      (window as any).WEDRIVE_AUTH = session;
      window.postMessage(
        {
          type: 'WEDRIVE_AUTH',
          payload: session,
          token: session.token,
          auth_token: session.auth_token,
          user_id: session.user_id,
          name: session.name,
          email: session.email,
          quota_bytes: session.quota_bytes,
        },
        window.location.origin
      );
    } catch {
      // ignore postMessage errors
    }
  }

  return session;
}

export function buildWedriveLaunchQuery(session: WedriveSessionPayload): string {
  const params = new URLSearchParams();
  if (session.token) {
    params.set('token', session.token);
  }
  if (session.user_id !== undefined && session.user_id !== null && String(session.user_id) !== '' && String(session.user_id) !== '0') {
    params.set('user_id', String(session.user_id));
  }
  if (session.email) {
    params.set('email', session.email);
  }
  if (session.name) {
    params.set('name', session.name);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function buildWedrivePublicLaunchUrl(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
}): string {
  const session = resolveWedriveSession(override);
  return `${WEDRIVE_PUBLIC_URL}${buildWedriveLaunchQuery(session)}`;
}

export function buildWedriveAuthQuery(
  session: WedriveSessionPayload,
  extra?: Record<string, string | number | undefined>
): string {
  const params = new URLSearchParams();
  if (session.token) {
    params.set('token', session.token);
  }
  if (session.user_id !== undefined && session.user_id !== null && String(session.user_id) !== '') {
    params.set('user_id', String(session.user_id));
  }
  if (session.email) {
    params.set('email', session.email);
  }
  if (session.name) {
    params.set('name', session.name);
  }
  params.set('quota_bytes', String(WEDRIVE_QUOTA_BYTES));
  if (extra) {
    Object.entries(extra).forEach(([key, val]) => {
      if (val !== undefined && val !== null && String(val) !== '') {
        params.set(key, String(val));
      }
    });
  }
  return `?${params.toString()}`;
}

/**
 * Only send CORS-whitelisted headers supported across api-laporanwe.mkverse.my.id
 * (never custom X-User-Id / X-User-Name headers that trigger CORS preflight failures).
 */
function buildWedriveHeaders(
  session: WedriveSessionPayload,
  options?: { isJson?: boolean; minimalCors?: boolean }
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options?.isJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (session.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  if (!options?.minimalCors && session.email) {
    headers['X-Admin-Email'] = session.email;
  }
  return headers;
}

function normalizeTs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 1_000_000_000_000 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      return num < 1_000_000_000_000 ? num * 1000 : num;
    }
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return Date.now();
}

function normalizeAbsoluteUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const clean = rawUrl.trim();
  if (!clean || clean === 'null' || clean === 'undefined') return undefined;
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('blob:') ||
    clean.startsWith('data:')
  ) {
    return clean;
  }
  return `https://api-laporanwe.mkverse.my.id/${clean.replace(/^\/+/, '')}`;
}

function normalizeBool(val: unknown): boolean {
  if (val === true || val === 1 || val === '1') return true;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    return low === 'true' || low === 'yes';
  }
  return false;
}

function inferMimeFromFilename(filename: string, rawMime?: string): string {
  if (rawMime && rawMime.includes('/')) return rawMime;
  const ext = (filename.split('?')[0].split('.').pop() || '').toLowerCase();
  if (['jpg', 'jpeg'].includes(ext)) return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'avif') return 'image/avif';
  if (ext === 'mp4') return 'video/mp4';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'mkv') return 'video/x-matroska';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'ogg') return 'audio/ogg';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'txt') return 'text/plain';
  return 'application/octet-stream';
}

function parseFormattedSize(rawSize: unknown, rawText?: unknown): number {
  const num = Number(rawSize);
  if (Number.isFinite(num) && num > 0) return num;
  if (typeof rawText === 'string') {
    const m = rawText.trim().match(/^([\d.,]+)\s*(b|kb|mb|gb|tb)$/i);
    if (m) {
      const val = Number(m[1].replace(',', '.'));
      const unit = m[2].toLowerCase();
      const mult: Record<string, number> = {
        b: 1,
        kb: 1024,
        mb: 1024 ** 2,
        gb: 1024 ** 3,
        tb: 1024 ** 4,
      };
      if (Number.isFinite(val) && mult[unit]) {
        return Math.round(val * mult[unit]);
      }
    }
  }
  return 0;
}

function extractUploaderName(raw: any, fallbackName = ''): string {
  const candidate =
    raw?.uploader_name ??
    raw?.uploaded_by_name ??
    raw?.author_name ??
    raw?.user_name ??
    raw?.owner_name ??
    raw?.full_name ??
    raw?.created_by_name ??
    raw?.nama_pengunggah ??
    raw?.nama ??
    raw?.uploaded_by ??
    raw?.user;
  const clean = candidate !== undefined && candidate !== null ? String(candidate).trim() : '';
  return clean || fallbackName;
}

function extractUploaderEmail(raw: any, fallbackEmail = ''): string {
  const candidate =
    raw?.uploader_email ??
    raw?.uploaded_by_email ??
    raw?.author_email ??
    raw?.user_email ??
    raw?.owner_email ??
    raw?.created_by_email ??
    raw?.email_pengunggah ??
    raw?.email;
  const clean = candidate !== undefined && candidate !== null ? String(candidate).trim() : '';
  return clean || fallbackEmail;
}

function normalizeRemoteItem(raw: any, session: WedriveSessionPayload): WedriveItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw.item_id ?? raw.file_id ?? raw.berkas_id ?? raw.folder_id;
  if (id === undefined || id === null || String(id).trim() === '') return null;

  const isFolder =
    normalizeBool(raw.folder) ||
    normalizeBool(raw.is_folder) ||
    String(raw.type || raw.item_type || '').toLowerCase() === 'folder' ||
    String(raw.mime || raw.mime_type || '').toLowerCase() === 'inode/directory';

  const rawParent = raw.parent ?? raw.parent_id ?? raw.folder_id ?? '';
  const parent =
    rawParent === null ||
    rawParent === undefined ||
    rawParent === 0 ||
    rawParent === '0' ||
    rawParent === 'root'
      ? ''
      : String(rawParent).trim();

  const itemName =
    String(
      raw.original_name ?? raw.file_name ?? raw.name ?? raw.title ?? raw.n ?? 'Tanpa Nama'
    ).trim() || 'Tanpa Nama';

  const fileUrl = normalizeAbsoluteUrl(raw.file_url ?? raw.url ?? raw.src ?? raw.path);
  const downloadUrl = normalizeAbsoluteUrl(raw.download_url ?? raw.file_url ?? raw.url ?? raw.src);
  const thumbUrl = normalizeAbsoluteUrl(raw.thumb_url ?? raw.thumbnail_url ?? raw.preview_url);

  const sourceKind: WedriveItem['source'] =
    raw.source === 'galeri_berkas' || raw.galeri_id || raw.berkas_id
      ? 'galeri_berkas'
      : 'wedrive';

  const uploaderName = extractUploaderName(raw, session.name || 'Tim LaporanWe');
  const uploaderEmail = extractUploaderEmail(
    raw,
    sourceKind === 'wedrive' && String(raw.user_id || '') === String(session.user_id || '')
      ? session.email
      : ''
  );

  const numericGaleriId = Number(raw.galeri_id ?? raw.berkas_id ?? 0) || undefined;

  return {
    id: String(id),
    user: uploaderName,
    user_id: raw.user_id ?? raw.uploader_id ?? session.user_id,
    user_email: uploaderEmail,
    parent,
    name: itemName,
    folder: isFolder,
    mime: isFolder
      ? 'inode/directory'
      : inferMimeFromFilename(itemName, String(raw.mime ?? raw.mime_type ?? '')),
    size: parseFormattedSize(raw.size ?? raw.file_size, raw.s ?? raw.size_formatted),
    mod: normalizeTs(
      raw.mod ?? raw.updated_at ?? raw.modified_at ?? raw.created_at ?? raw.uploaded_at
    ),
    opened:
      raw.opened || raw.opened_at ? normalizeTs(raw.opened ?? raw.opened_at) : undefined,
    star: normalizeBool(raw.star ?? raw.is_starred ?? raw.starred),
    trash: normalizeBool(raw.trash ?? raw.is_trashed ?? raw.trashed) || Boolean(raw.deleted_at),
    shared: normalizeBool(raw.shared ?? raw.is_shared),
    file_url: fileUrl,
    download_url: downloadUrl || fileUrl,
    thumb_url: thumbUrl,
    galeri_id: numericGaleriId,
    source: sourceKind,
    storageSource: 'remote',
  };
}

function normalizeGaleriBerkasItem(raw: any, isTrashed = false): WedriveItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawId = Number(raw.id ?? raw.file_id ?? raw.berkas_id ?? 0);
  if (!Number.isFinite(rawId) || rawId <= 0) return null;

  const itemName =
    String(raw.original_name || raw.title || raw.name || raw.n || 'Berkas').trim() || 'Berkas';
  const fileUrl = normalizeAbsoluteUrl(raw.src ?? raw.url ?? raw.file_url ?? raw.path);
  const uploaderName = extractUploaderName(raw, 'Tim LaporanWe');
  const uploaderEmail = extractUploaderEmail(raw, '');

  return {
    id: `gb-${rawId}`,
    galeri_id: rawId,
    user: uploaderName,
    user_id: raw.user_id ?? raw.uploader_id,
    user_email: uploaderEmail,
    parent: '',
    name: itemName,
    folder: false,
    mime: inferMimeFromFilename(itemName, String(raw.mime ?? raw.mime_type ?? '')),
    size: parseFormattedSize(raw.file_size ?? raw.size, raw.s ?? raw.size_formatted),
    mod: normalizeTs(raw.updated_at ?? raw.created_at ?? raw.uploaded_at),
    opened: raw.opened_at ? normalizeTs(raw.opened_at) : undefined,
    star: normalizeBool(raw.star ?? raw.is_starred),
    trash: isTrashed || Boolean(raw.deleted_at),
    shared: true,
    file_url: fileUrl,
    download_url: fileUrl,
    thumb_url: normalizeAbsoluteUrl(raw.thumb_url ?? raw.thumbnail_url),
    source: 'galeri_berkas',
    storageSource: 'remote',
  };
}

/* ============================================================================
   User-scoped IndexedDB Local Cache / Offline Fallback
   ============================================================================ */

function getLocalDbName(session: WedriveSessionPayload): string {
  const scope = String(session.user_id || session.email || session.name || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  return `wedrive_u_${scope}`;
}

function openLocalDb(session: WedriveSessionPayload): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(getLocalDbName(session), 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('items')) {
          req.result.createObjectStore('items', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll(session: WedriveSessionPayload): Promise<WedriveItem[]> {
  const db = await openLocalDb(session);
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('items', 'readonly');
      const req = tx.objectStore('items').getAll();
      tx.oncomplete = () => {
        db.close();
        resolve(Array.isArray(req.result) ? req.result : []);
      };
      tx.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

async function idbPut(session: WedriveSessionPayload, item: WedriveItem): Promise<void> {
  const db = await openLocalDb(session);
  if (!db) return;
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction('items', 'readwrite');
      tx.objectStore('items').put(item);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Gagal menyimpan item lokal.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

async function idbDelete(session: WedriveSessionPayload, id: string): Promise<void> {
  const db = await openLocalDb(session);
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('items', 'readwrite');
      tx.objectStore('items').delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function parseJsonSafe(res: Response): Promise<any> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    return res.ok ? { success: true } : {};
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    // Tolerate PHP warnings/notices prepended before valid JSON output
    const objStart = trimmed.indexOf('{');
    const arrStart = trimmed.indexOf('[');
    const startIdx =
      objStart >= 0 && arrStart >= 0
        ? Math.min(objStart, arrStart)
        : Math.max(objStart, arrStart);
    if (startIdx >= 0) {
      const sub = trimmed.slice(startIdx);
      const lastBrace = Math.max(sub.lastIndexOf('}'), sub.lastIndexOf(']'));
      if (lastBrace > 0) {
        try {
          return JSON.parse(sub.slice(0, lastBrace + 1));
        } catch {
          // continue below
        }
      }
    }
    if (res.ok && !trimmed.startsWith('<')) {
      return { success: true, message: trimmed };
    }
    throw new Error(`Respons server tidak valid (${res.status})`);
  }
}

async function fetchWithCorsFallback(
  url: string,
  initBuilder: (minimalCors: boolean) => RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  const runOnce = async (minimalCors: boolean) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        ...initBuilder(minimalCors),
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    return await runOnce(false);
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    // Retry once without X-Admin-Email in case endpoint Access-Control-Allow-Headers is strict
    return await runOnce(true);
  }
}

async function callRemoteAction(
  session: WedriveSessionPayload,
  action: string,
  payload: Record<string, any>
): Promise<any> {
  const qs = buildWedriveAuthQuery(session, { action });
  const bodyPayload = {
    action,
    token: session.token,
    user_id: session.user_id,
    email: session.email,
    name_user: session.name,
    user_name: session.name,
    ...payload,
  };

  const res = await fetchWithCorsFallback(`${WEDRIVE_API_URL}${qs}`, (minimalCors) => ({
    method: 'POST',
    headers: buildWedriveHeaders(session, { isJson: !minimalCors, minimalCors }),
    body: minimalCors
      ? (() => {
          const params = new URLSearchParams();
          Object.entries(bodyPayload).forEach(([k, v]) => {
            if (v !== undefined && v !== null) params.set(k, String(v));
          });
          return params;
        })()
      : JSON.stringify(bodyPayload),
  }));

  const json = await parseJsonSafe(res);
  if (!res.ok || json?.success === false) {
    throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
  }
  return json;
}

async function fetchGaleriBerkasMergedItems(
  session: WedriveSessionPayload
): Promise<WedriveItem[]> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  const [activeRes, deletedRes] = await Promise.allSettled([
    fetchWithCorsFallback(
      `${GALERI_BERKAS_LIST_URL}&t=${Date.now()}`,
      () => ({ method: 'GET', cache: 'no-store', headers }),
      12000
    ).then((r) => (r.ok ? parseJsonSafe(r) : null)),
    fetchWithCorsFallback(
      `${DELETED_GALERI_BERKAS_URL}?action=list_deleted&t=${Date.now()}`,
      () => ({ method: 'GET', cache: 'no-store', headers }),
      12000
    ).then((r) => (r.ok ? parseJsonSafe(r) : null)),
  ]);

  const out: WedriveItem[] = [];

  if (activeRes.status === 'fulfilled' && activeRes.value) {
    const rawList = Array.isArray(activeRes.value?.data)
      ? activeRes.value.data
      : Array.isArray(activeRes.value?.items)
      ? activeRes.value.items
      : Array.isArray(activeRes.value)
      ? activeRes.value
      : [];
    rawList.forEach((raw: any) => {
      const item = normalizeGaleriBerkasItem(raw, false);
      if (item) out.push(item);
    });
  }

  if (deletedRes.status === 'fulfilled' && deletedRes.value) {
    const rawDel = Array.isArray(deletedRes.value?.data)
      ? deletedRes.value.data
      : Array.isArray(deletedRes.value?.items)
      ? deletedRes.value.items
      : Array.isArray(deletedRes.value)
      ? deletedRes.value
      : [];
    rawDel.forEach((raw: any) => {
      const item = normalizeGaleriBerkasItem(raw, true);
      if (item) out.push(item);
    });
  }

  return out;
}

function mergeWedriveAndGaleriItems(
  wedriveItems: WedriveItem[],
  galeriItems: WedriveItem[]
): WedriveItem[] {
  if (!galeriItems.length) return wedriveItems;

  const byUrl = new Map<string, WedriveItem>();
  const byGaleriId = new Map<number, WedriveItem>();

  wedriveItems.forEach((item) => {
    if (item.file_url) {
      byUrl.set(item.file_url.split('?')[0].toLowerCase(), item);
    }
    if (item.galeri_id) {
      byGaleriId.set(item.galeri_id, item);
    }
  });

  const merged = [...wedriveItems];

  galeriItems.forEach((gb) => {
    const urlKey = gb.file_url ? gb.file_url.split('?')[0].toLowerCase() : '';
    const existing =
      (gb.galeri_id ? byGaleriId.get(gb.galeri_id) : undefined) ||
      (urlKey ? byUrl.get(urlKey) : undefined);

    if (existing) {
      // Enrich uploader metadata / galeri_id without duplicating row
      if (!existing.galeri_id && gb.galeri_id) existing.galeri_id = gb.galeri_id;
      if ((!existing.user || existing.user === 'Saya') && gb.user) existing.user = gb.user;
      if (!existing.user_email && gb.user_email) existing.user_email = gb.user_email;
      if (!existing.size && gb.size) existing.size = gb.size;
      return;
    }

    merged.push(gb);
  });

  return merged;
}

export async function readBlobWithProgress(
  blob: Blob,
  onProgress: (pct: number) => void
): Promise<Blob> {
  const total = Math.max(1, blob.size);
  const step = Math.max(262144, Math.ceil(total / 40));
  const parts: ArrayBuffer[] = [];
  for (let offset = 0; offset < blob.size; offset += step) {
    const chunk = await blob.slice(offset, offset + step).arrayBuffer();
    parts.push(chunk);
    const pct = Math.min(99, Math.round(((offset + step) / total) * 100));
    onProgress(pct);
    await new Promise((r) => window.setTimeout(r, 15));
  }
  return new Blob(parts, { type: blob.type });
}

export const wedriveApi = {
  async listItems(session: WedriveSessionPayload): Promise<WedriveListResult> {
    const qs = buildWedriveAuthQuery(session, {
      action: 'list',
      include_galeri: 1,
      t: Date.now(),
    });

    const [remoteAttempt, galeriAttempt] = await Promise.allSettled([
      fetchWithCorsFallback(`${WEDRIVE_API_URL}${qs}`, (minimalCors) => ({
        method: 'GET',
        cache: 'no-store',
        headers: buildWedriveHeaders(session, { minimalCors }),
      })).then(async (res) => {
        const json = await parseJsonSafe(res);
        if (!res.ok || json?.success === false) {
          throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
        }
        return json;
      }),
      fetchGaleriBerkasMergedItems(session),
    ]);

    const galeriItems =
      galeriAttempt.status === 'fulfilled' ? galeriAttempt.value : [];

    if (remoteAttempt.status === 'fulfilled') {
      const json = remoteAttempt.value;
      const rawItems: any[] = [];
      const dataObj =
        json?.data && typeof json.data === 'object' && !Array.isArray(json.data)
          ? json.data
          : json;

      if (Array.isArray(dataObj?.items)) {
        rawItems.push(...dataObj.items);
      } else {
        if (Array.isArray(dataObj?.folders)) {
          rawItems.push(...dataObj.folders.map((f: any) => ({ ...f, folder: true })));
        }
        if (Array.isArray(dataObj?.files)) {
          rawItems.push(...dataObj.files);
        }
        if (Array.isArray(dataObj?.uploads)) {
          rawItems.push(...dataObj.uploads);
        }
        if (Array.isArray(dataObj?.galeri_berkas)) {
          rawItems.push(
            ...dataObj.galeri_berkas.map((g: any) => ({ ...g, source: 'galeri_berkas' }))
          );
        }
        if (!rawItems.length && Array.isArray(json?.data)) {
          rawItems.push(...json.data);
        } else if (!rawItems.length && Array.isArray(json)) {
          rawItems.push(...json);
        }
      }

      const normalizedRemote = rawItems
        .map((entry) => normalizeRemoteItem(entry, session))
        .filter((item): item is WedriveItem => Boolean(item));

      const merged = mergeWedriveAndGaleriItems(normalizedRemote, galeriItems);

      const usedFromApi = Number(
        dataObj?.used_bytes ?? dataObj?.storage_used ?? json?.used_bytes ?? -1
      );
      const computedUsed = merged.reduce((acc, item) => acc + (item.size || 0), 0);
      const usedBytes =
        Number.isFinite(usedFromApi) && usedFromApi >= 0
          ? Math.max(usedFromApi, computedUsed)
          : computedUsed;

      const quotaFromApi = Number(
        dataObj?.quota_bytes ?? dataObj?.storage_quota ?? json?.quota_bytes ?? 0
      );
      const quotaBytes =
        Number.isFinite(quotaFromApi) && quotaFromApi >= WEDRIVE_QUOTA_BYTES
          ? quotaFromApi
          : WEDRIVE_QUOTA_BYTES;

      return {
        items: merged,
        usedBytes,
        quotaBytes,
        mode: 'remote',
      };
    }

    const localItems = (await idbGetAll(session)).map((i) => ({
      ...i,
      storageSource: 'local' as const,
      source: 'local' as const,
    }));
    const mergedFallback = mergeWedriveAndGaleriItems(localItems, galeriItems);
    const usedBytes = mergedFallback.reduce((acc, item) => acc + (item.size || 0), 0);

    return {
      items: mergedFallback,
      usedBytes,
      quotaBytes: WEDRIVE_QUOTA_BYTES,
      mode: galeriItems.length > 0 ? 'remote' : 'local',
    };
  },

  async createFolder(
    session: WedriveSessionPayload,
    name: string,
    parent: string
  ): Promise<WedriveItem> {
    const cleanName = name.trim();
    const fallbackItem: WedriveItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      user: session.name,
      user_id: session.user_id,
      user_email: session.email,
      parent,
      name: cleanName,
      folder: true,
      mime: 'inode/directory',
      size: 0,
      mod: Date.now(),
      source: 'local',
      storageSource: 'local',
    };

    try {
      const json = await callRemoteAction(session, 'create_folder', {
        name: cleanName,
        parent,
        parent_id: parent || 0,
      });
      const candidate =
        json?.folder ?? json?.item ?? json?.data?.folder ?? json?.data?.item ?? json?.data;
      const normalized = normalizeRemoteItem(candidate, session);
      if (normalized) return normalized;
      return { ...fallbackItem, source: 'wedrive', storageSource: 'remote' };
    } catch {
      await idbPut(session, fallbackItem);
      return fallbackItem;
    }
  },

  async uploadFile(
    session: WedriveSessionPayload,
    file: File,
    parent: string,
    onProgress: (pct: number) => void
  ): Promise<WedriveItem> {
    const qs = buildWedriveAuthQuery(session, { action: 'upload' });

    const sendXhrUpload = (withCustomAdminHeader: boolean) =>
      new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${WEDRIVE_API_URL}${qs}`, true);
        if (session.token) {
          xhr.setRequestHeader('Authorization', `Bearer ${session.token}`);
        }
        if (withCustomAdminHeader && session.email) {
          xhr.setRequestHeader('X-Admin-Email', session.email);
        }
        xhr.timeout = 120000;

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            onProgress(Math.min(98, Math.round((ev.loaded / ev.total) * 100)));
          }
        };

        xhr.onload = () => {
          const text = (xhr.responseText || '').trim();
          let parsed: any = null;
          try {
            parsed = text ? JSON.parse(text) : { success: xhr.status >= 200 && xhr.status < 300 };
          } catch {
            const idx = text.indexOf('{');
            if (idx >= 0) {
              try {
                parsed = JSON.parse(text.slice(idx));
              } catch {
                parsed = null;
              }
            }
          }
          if (xhr.status >= 200 && xhr.status < 300 && parsed?.success !== false) {
            resolve(parsed || { success: true });
          } else {
            reject(new Error(parsed?.message || parsed?.error || `HTTP ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error('Koneksi ke server WEDRIVE gagal.'));
        xhr.ontimeout = () => reject(new Error('Unggahan melebihi batas waktu.'));

        const fd = new FormData();
        fd.append('action', 'upload');
        fd.append('parent', parent);
        fd.append('parent_id', parent || '0');
        fd.append('user_id', String(session.user_id || ''));
        fd.append('email', session.email || '');
        fd.append('name', session.name || '');
        fd.append('user_name', session.name || '');
        fd.append('token', session.token || '');
        fd.append('file', file, file.name);
        fd.append('files[]', file, file.name);
        xhr.send(fd);
      });

    try {
      let remoteJson: any;
      try {
        remoteJson = await sendXhrUpload(true);
      } catch {
        remoteJson = await sendXhrUpload(false);
      }

      const candidate =
        remoteJson?.file ??
        remoteJson?.item ??
        remoteJson?.data?.file ??
        remoteJson?.data?.item ??
        (Array.isArray(remoteJson?.files) ? remoteJson.files[0] : null) ??
        (Array.isArray(remoteJson?.data?.files) ? remoteJson.data.files[0] : null) ??
        remoteJson?.data;

      const normalized = normalizeRemoteItem(candidate, session);
      if (normalized) return normalized;

      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        user: session.name,
        user_id: session.user_id,
        user_email: session.email,
        parent,
        name: file.name,
        mime: file.type || inferMimeFromFilename(file.name),
        size: file.size,
        mod: Date.now(),
        source: 'wedrive',
        storageSource: 'remote',
      };
    } catch {
      const processedBlob = await readBlobWithProgress(file, onProgress);
      const localItem: WedriveItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        user: session.name,
        user_id: session.user_id,
        user_email: session.email,
        parent,
        name: file.name,
        mime: file.type || inferMimeFromFilename(file.name),
        size: file.size,
        mod: Date.now(),
        blob: processedBlob,
        source: 'local',
        storageSource: 'local',
      };
      await idbPut(session, localItem);
      return localItem;
    }
  },

  async updateItem(
    session: WedriveSessionPayload,
    item: WedriveItem,
    patch: Partial<WedriveItem>,
    actionHint: 'rename' | 'star' | 'trash' | 'restore' | 'move' | 'touch_open'
  ): Promise<WedriveItem> {
    const updated: WedriveItem = { ...item, ...patch };
    if (item.storageSource === 'remote') {
      if (
        (actionHint === 'trash' || actionHint === 'restore') &&
        item.galeri_id
      ) {
        try {
          await fetchWithCorsFallback(DELETED_GALERI_BERKAS_URL, (minimalCors) => ({
            method: 'POST',
            headers: buildWedriveHeaders(session, { isJson: !minimalCors, minimalCors }),
            body: JSON.stringify({
              action: actionHint === 'trash' ? 'soft_delete' : 'restore',
              ids: [item.galeri_id],
            }),
          }));
        } catch {
          // ignore and continue to index.php
        }
      }

      try {
        await callRemoteAction(session, actionHint, {
          id: item.galeri_id && item.id.startsWith('gb-') ? item.galeri_id : item.id,
          galeri_id: item.galeri_id,
          source: item.source,
          name: updated.name,
          parent: updated.parent,
          parent_id: updated.parent || 0,
          star: updated.star ? 1 : 0,
          trash: updated.trash ? 1 : 0,
          opened: updated.opened,
        });
        return updated;
      } catch {
        // Fallback so UI updates smoothly
      }
    }
    if (item.storageSource !== 'remote') {
      await idbPut(session, updated).catch(() => {});
    }
    return updated;
  },

  async copyItem(
    session: WedriveSessionPayload,
    source: WedriveItem,
    targetParent: string,
    newName: string,
    allItems: WedriveItem[]
  ): Promise<WedriveItem[]> {
    if (source.storageSource === 'remote') {
      try {
        await callRemoteAction(session, 'copy', {
          id: source.id,
          parent: targetParent,
          parent_id: targetParent || 0,
          name: newName,
        });
        const refreshed = await this.listItems(session);
        return refreshed.items;
      } catch {
        // Fallback below if remote copy action unavailable
      }
    }

    const created: WedriveItem[] = [];
    const cloneRecursive = async (node: WedriveItem, parentId: string, nodeName: string) => {
      const cloned: WedriveItem = {
        ...node,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        parent: parentId,
        name: nodeName,
        mod: Date.now(),
      };
      created.push(cloned);
      if (cloned.storageSource !== 'remote') {
        await idbPut(session, cloned);
      }
      const children = allItems.filter((x) => x.parent === node.id);
      for (const child of children) {
        await cloneRecursive(child, cloned.id, child.name);
      }
    };

    await cloneRecursive(source, targetParent, newName);
    return [...allItems, ...created];
  },

  /**
   * Permanent delete connected to https://api-laporanwe.mkverse.my.id/api/wedrive/delete.php
   * plus Galeri Berkas permanent_delete cleanup so records are deleted thoroughly without CORS/JSON errors.
   */
  async destroyItem(
    session: WedriveSessionPayload,
    item: WedriveItem,
    allItems: WedriveItem[]
  ): Promise<{ deletedRemote: boolean; message?: string }> {
    const numericGaleriId =
      item.galeri_id ||
      (item.id.startsWith('gb-') ? Number(item.id.replace('gb-', '')) || undefined : undefined);

    const targetId = numericGaleriId && item.id.startsWith('gb-') ? numericGaleriId : item.id;
    let deletedRemote = false;
    let remoteErrorMessage: string | undefined;

    if (item.storageSource === 'remote' || numericGaleriId) {
      const qs = buildWedriveAuthQuery(session, {
        action: 'permanent_delete',
        id: String(targetId),
      });

      const deletePayload = {
        action: 'permanent_delete',
        permanent: 1,
        id: targetId,
        item_id: targetId,
        file_id: targetId,
        galeri_id: numericGaleriId || null,
        berkas_id: numericGaleriId || null,
        source: item.source || 'wedrive',
        file_url: item.file_url || '',
        url: item.file_url || '',
        name: item.name,
        folder: item.folder ? 1 : 0,
        user_id: session.user_id,
        email: session.email,
        user_name: session.name,
        token: session.token,
      };

      try {
        const res = await fetchWithCorsFallback(`${WEDRIVE_DELETE_URL}${qs}`, (minimalCors) => {
          if (minimalCors) {
            const fd = new FormData();
            Object.entries(deletePayload).forEach(([k, v]) => {
              if (v !== undefined && v !== null) fd.append(k, String(v));
            });
            return {
              method: 'POST',
              headers: buildWedriveHeaders(session, { isJson: false, minimalCors: true }),
              body: fd,
            };
          }
          return {
            method: 'POST',
            headers: buildWedriveHeaders(session, { isJson: true, minimalCors: false }),
            body: JSON.stringify(deletePayload),
          };
        });

        const json = await parseJsonSafe(res);
        if (!res.ok || json?.success === false) {
          remoteErrorMessage = json?.message || json?.error || `HTTP ${res.status}`;
        } else {
          deletedRemote = true;
        }
      } catch (err: any) {
        remoteErrorMessage = err?.message || 'Gagal menghubungi wedrive/delete.php';
      }

      // Ensure Galeri Berkas table is also deleted cleanly if item belongs to Galeri Berkas
      if (numericGaleriId) {
        try {
          const gbRes = await fetchWithCorsFallback(
            DELETED_GALERI_BERKAS_URL,
            (minimalCors) => ({
              method: 'POST',
              headers: buildWedriveHeaders(session, { isJson: !minimalCors, minimalCors }),
              body: minimalCors
                ? (() => {
                    const p = new URLSearchParams();
                    p.set('action', 'permanent_delete');
                    p.append('ids[]', String(numericGaleriId));
                    return p;
                  })()
                : JSON.stringify({
                    action: 'permanent_delete',
                    ids: [numericGaleriId],
                  }),
            })
          );
          const gbJson = await parseJsonSafe(gbRes).catch(() => null);
          if (gbRes.ok && gbJson?.success !== false) {
            deletedRemote = true;
          }
        } catch {
          // If delete.php already deleted it from galeri_berkas, ignore secondary cleanup failure
        }
      }

      if (item.storageSource === 'remote' && !deletedRemote && remoteErrorMessage) {
        throw new Error(remoteErrorMessage);
      }
    }

    const removeRecursive = async (node: WedriveItem) => {
      const children = allItems.filter((x) => x.parent === node.id);
      for (const child of children) {
        await removeRecursive(child);
      }
      await idbDelete(session, node.id);
    };
    await removeRecursive(item);

    return { deletedRemote };
  },

  async downloadItemBlob(
    session: WedriveSessionPayload,
    item: WedriveItem,
    onProgress: (pct: number) => void
  ): Promise<Blob> {
    if (item.blob) {
      return readBlobWithProgress(item.blob, onProgress);
    }

    const candidateUrl =
      item.download_url ||
      item.file_url ||
      `${WEDRIVE_API_URL}${buildWedriveAuthQuery(session, { action: 'download', id: item.id })}`;

    const res = await fetchWithCorsFallback(candidateUrl, (minimalCors) => ({
      method: 'GET',
      headers: candidateUrl.includes('/api/wedrive/')
        ? buildWedriveHeaders(session, { minimalCors })
        : undefined,
    }));

    if (!res.ok) {
      throw new Error(`Gagal mengunduh (${res.status}).`);
    }

    const contentLength = Number(res.headers.get('content-length') || item.size || 0);
    if (!res.body) {
      const b = await res.blob();
      onProgress(100);
      return b;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.length;
        if (contentLength > 0) {
          onProgress(Math.min(99, Math.round((loaded / contentLength) * 100)));
        }
      }
    }
    onProgress(100);
    return new Blob(chunks as BlobPart[], { type: item.mime || 'application/octet-stream' });
  },
};
