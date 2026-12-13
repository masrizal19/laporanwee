import { getStoredToken, getStoredUser } from './api';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  fetchWithTimeout,
  UPLOAD_REQUEST_TIMEOUT_MS,
} from './apiCache';
import { getActiveToken } from './fotoweApi';

const DEFAULT_WEDESAIN_API_BASE = 'https://api-laporanwe.mkverse.my.id/api/wedesain';

function resolveEnvApiUrlWedesain(): string {
  const viteUrl =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env.VITE_API_URL_WEDESAIN
      : '';
  const procUrl =
    typeof process !== 'undefined' && process.env
      ? process.env.API_URL_WEDESAIN || process.env.VITE_API_URL_WEDESAIN
      : '';
  const raw = String(viteUrl || procUrl || DEFAULT_WEDESAIN_API_BASE).trim();
  const normalized = raw
    .replace(/^http:\/\/api-laporanwe\.mkverse\.my\.id/i, 'https://api-laporanwe.mkverse.my.id')
    .replace(/\/+$/, '');
  return normalized || DEFAULT_WEDESAIN_API_BASE;
}

function extractOrigin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return 'https://api-laporanwe.mkverse.my.id';
  }
}

export const API_URL_WEDESAIN = resolveEnvApiUrlWedesain();
export const WEDESAIN_API_BASE = API_URL_WEDESAIN;
export const WEDESAIN_INDEX_ORIGIN = extractOrigin(API_URL_WEDESAIN);
export const WEDESAIN_INDEX_URL = `${API_URL_WEDESAIN}/index.php`;
export const WEDESAIN_PUBLIC_URL = 'https://laporanwe.mkverse.my.id/Aplikasi/wedesain';

export const DEFAULT_WEDESAIN_ENDPOINTS = {
  index: 'index.php',
  sessionCheck: 'session_check.php',
  get: 'get.php',
  projectCreate: 'project_create.php',
  projectList: 'project_list.php',
  projectLoad: 'project_load.php',
  projectSave: 'project_save.php',
  projectDuplicate: 'project_duplicate.php',
  projectDelete: 'project_delete.php',
  cropSetting: 'crop_setting.php',
  exportSetting: 'export_setting.php',
  mediaList: 'media_list.php',
  mediaUpload: 'media_upload.php',
  mediaDelete: 'media_delete.php',
  versionList: 'version_list.php',
  versionRestore: 'version_restore.php',
  publish: 'publish.php',
  unpublish: 'unpublish.php',
  download: 'download.php',
  view: 'view.php',
  prefsUpdate: 'prefs_update.php',
} as const;

export const WEDESAIN_ENDPOINTS = {
  index: `${WEDESAIN_API_BASE}/index.php`,
  sessionCheck: `${WEDESAIN_API_BASE}/session_check.php`,
  get: `${WEDESAIN_API_BASE}/get.php`,
  projectCreate: `${WEDESAIN_API_BASE}/project_create.php`,
  projectList: `${WEDESAIN_API_BASE}/project_list.php`,
  projectLoad: `${WEDESAIN_API_BASE}/project_load.php`,
  projectSave: `${WEDESAIN_API_BASE}/project_save.php`,
  projectDuplicate: `${WEDESAIN_API_BASE}/project_duplicate.php`,
  projectDelete: `${WEDESAIN_API_BASE}/project_delete.php`,
  cropSetting: `${WEDESAIN_API_BASE}/crop_setting.php`,
  exportSetting: `${WEDESAIN_API_BASE}/export_setting.php`,
  mediaList: `${WEDESAIN_API_BASE}/media_list.php`,
  mediaUpload: `${WEDESAIN_API_BASE}/media_upload.php`,
  mediaDelete: `${WEDESAIN_API_BASE}/media_delete.php`,
  versionList: `${WEDESAIN_API_BASE}/version_list.php`,
  versionRestore: `${WEDESAIN_API_BASE}/version_restore.php`,
  publish: `${WEDESAIN_API_BASE}/publish.php`,
  unpublish: `${WEDESAIN_API_BASE}/unpublish.php`,
  download: `${WEDESAIN_API_BASE}/download.php`,
  view: `${WEDESAIN_API_BASE}/view.php`,
  prefsUpdate: `${WEDESAIN_API_BASE}/prefs_update.php`,
} as const;

export type WedesainEndpointKey = keyof typeof WEDESAIN_ENDPOINTS;

export interface WedesainCropValue {
  x: number; // -100..100 pan horizontal (%)
  y: number; // -100..100 pan vertical (%)
  zoom: number; // 1.0..3.0 scale multiplier
}

export type WedesainCropMap = Record<string, WedesainCropValue>;

export interface WedesainExportDefaults {
  dpi: number;
  fmt: 'png' | 'jpeg' | 'webp';
  cs: 'srgb' | 'display-p3' | 'gray';
  quality?: number;
  size?: string;
}

export interface WedesainBootstrapConfig {
  api_base: string;
  csrf_token: string;
  user: {
    id: number | string;
    email: string;
    name: string;
    full_name?: string;
  };
  theme: 'light' | 'dark';
  crop_defaults: WedesainCropValue;
  export_defaults: WedesainExportDefaults;
  templates: any[];
  endpoints: Record<string, string>;
}

export interface WedesainSessionPayload {
  token: string;
  auth_token: string;
  user_id: number | string;
  name: string;
  full_name: string;
  email: string;
  csrf_token: string;
  source: 'laporanwe';
  timestamp: number;
}

export interface WedesainProjectSummary {
  id: string | number;
  title?: string;
  name?: string;
  slug?: string;
  tpl?: string;
  template?: string;
  size?: string;
  dpi?: number;
  data?: Record<string, any>;
  crops?: WedesainCropMap;
  export_settings?: Partial<WedesainExportDefaults>;
  thumbnail_url?: string | null;
  status?: string;
  is_published?: boolean | number;
  published?: boolean | number;
  published_url?: string | null;
  view_url?: string | null;
  download_url?: string | null;
  theme?: string;
  updated_at?: string;
  created_at?: string;
  updated?: number;
  [key: string]: any;
}

export interface WedesainMediaItem {
  id: string | number;
  url: string;
  file_path?: string;
  filename?: string;
  original_name?: string;
  kind?: string;
  mime_type?: string;
  file_size?: number;
  created_at?: string;
  [key: string]: any;
}

export interface WedesainVersionItem {
  id: string | number;
  version_number?: number;
  label?: string;
  note?: string;
  created_at?: string;
  created_by?: string;
  data?: Record<string, any>;
  [key: string]: any;
}

export interface WedesainApiResponse<T = any> {
  success?: boolean;
  ok?: boolean;
  data?: T;
  message?: string;
  error?: string;
  csrf_token?: string;
  [key: string]: any;
}

const CSRF_STORAGE_KEY = 'wedesain_csrf_token';
const inFlightRequests = new Map<string, Promise<any>>();
const mediaBlobCache = new Map<string, string>();

let runtimeApiBase = WEDESAIN_API_BASE;
let runtimeEndpoints: Record<string, string> = {};

function readStorageSafe(storage: Storage | undefined, key: string): string {
  try {
    return storage?.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeStorageSafe(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // ignore storage quota/privacy errors
  }
}

function generateCsrfToken(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(24);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random()
    .toString(36)
    .slice(2)}`;
}

function readCookieCsrf(): string {
  if (typeof document === 'undefined') return '';
  try {
    const match = document.cookie.match(/(?:^|;\s*)(?:XSRF-TOKEN|wedesain_csrf|csrf_token)=([^;]+)/i);
    return match && match[1] ? decodeURIComponent(match[1]).trim() : '';
  } catch {
    return '';
  }
}

export function getOrCreateWedesainCsrfToken(): string {
  const ss = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  const ls = typeof localStorage !== 'undefined' ? localStorage : undefined;

  const existing =
    readStorageSafe(ss, CSRF_STORAGE_KEY) ||
    readStorageSafe(ls, CSRF_STORAGE_KEY) ||
    readCookieCsrf();

  if (existing && existing.trim().length >= 8) {
    return existing.trim();
  }

  const created = generateCsrfToken();
  writeStorageSafe(ss, CSRF_STORAGE_KEY, created);
  writeStorageSafe(ls, CSRF_STORAGE_KEY, created);
  return created;
}

export function setWedesainCsrfToken(token?: string | null): string {
  const clean = typeof token === 'string' ? token.trim() : '';
  if (!clean) return getOrCreateWedesainCsrfToken();
  const ss = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  const ls = typeof localStorage !== 'undefined' ? localStorage : undefined;
  writeStorageSafe(ss, CSRF_STORAGE_KEY, clean);
  writeStorageSafe(ls, CSRF_STORAGE_KEY, clean);
  return clean;
}

function getActiveWedesainOrigin(): string {
  return extractOrigin(runtimeApiBase || WEDESAIN_API_BASE);
}

export function normalizeWedesainAssetUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|blob:|data:image\/)/i.test(trimmed)) {
    if (trimmed.startsWith('http://api-laporanwe.mkverse.my.id')) {
      return trimmed.replace('http://', 'https://');
    }
    return trimmed;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  const activeOrigin = getActiveWedesainOrigin();
  if (trimmed.startsWith('/')) {
    return `${activeOrigin}${trimmed}`;
  }
  const clean = trimmed.replace(/^\.\//, '');
  if (clean.startsWith('uploads/') || clean.startsWith('api/wedesain/')) {
    return `${activeOrigin}/${clean}`;
  }
  return `${runtimeApiBase.replace(/\/+$/, '')}/${clean}`;
}

/**
 * Extracts canonical server storage path (e.g. /uploads/wedesain/file.jpg) for database persistence
 * so project_save.php / project_create.php stores lightweight file paths instead of base64.
 */
export function extractWedesainStoragePath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('blob:')) return '';
  if (trimmed.startsWith('/uploads/wedesain/')) return trimmed;
  if (trimmed.startsWith('uploads/wedesain/')) return `/${trimmed}`;
  const uploadsMatch = trimmed.match(/(\/uploads\/wedesain\/[^\s?#]+)/i);
  if (uploadsMatch && uploadsMatch[1]) {
    return uploadsMatch[1];
  }
  return trimmed;
}

export function rememberWedesainMediaBlob(remoteUrl: string, blobOrFile: Blob): string {
  if (!remoteUrl) return '';
  const existing = mediaBlobCache.get(remoteUrl);
  if (existing) return existing;
  try {
    const objUrl = URL.createObjectURL(blobOrFile);
    mediaBlobCache.set(remoteUrl, objUrl);
    const normalized = normalizeWedesainAssetUrl(remoteUrl);
    if (normalized && normalized !== remoteUrl) {
      mediaBlobCache.set(normalized, objUrl);
    }
    return objUrl;
  } catch {
    return '';
  }
}

export function getRememberedWedesainBlobUrl(remoteUrl: string): string {
  if (!remoteUrl) return '';
  return (
    mediaBlobCache.get(remoteUrl) ||
    mediaBlobCache.get(normalizeWedesainAssetUrl(remoteUrl)) ||
    ''
  );
}

export function resolveWedesainSession(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
  csrfToken?: string;
}): WedesainSessionPayload {
  let storedWedesain: any = null;
  try {
    const raw =
      readStorageSafe(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined, 'wedesain_auth') ||
      readStorageSafe(typeof localStorage !== 'undefined' ? localStorage : undefined, 'wedesain_auth') ||
      readStorageSafe(typeof localStorage !== 'undefined' ? localStorage : undefined, 'wedesain_session');
    if (raw) storedWedesain = JSON.parse(raw);
  } catch {
    storedWedesain = null;
  }

  const storedUser = getStoredUser();
  const ss = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  const ls = typeof localStorage !== 'undefined' ? localStorage : undefined;

  const activeToken =
    (override?.token || '').trim() ||
    getActiveToken() ||
    getStoredToken() ||
    String(
      storedWedesain?.auth_token ||
        storedWedesain?.token ||
        readStorageSafe(ss, 'wedesain_auth_token') ||
        readStorageSafe(ls, 'wedesain_auth_token') ||
        readStorageSafe(ls, 'wedesain_token')
    ).trim();

  const rawUserId =
    override?.userId ??
    storedUser?.id ??
    (storedUser as any)?.user_id ??
    (storedWedesain?.user_id ||
      readStorageSafe(ss, 'wedesain_user_id') ||
      readStorageSafe(ls, 'wedesain_user_id') ||
      0);

  const email = String(
    override?.email ??
      storedUser?.email ??
      (storedWedesain?.email ||
        readStorageSafe(ss, 'wedesain_email') ||
        readStorageSafe(ls, 'wedesain_email'))
  ).trim();

  const fullName =
    String(
      override?.name ??
        storedUser?.full_name ??
        storedUser?.name ??
        (storedWedesain?.full_name ||
          storedWedesain?.name ||
          readStorageSafe(ss, 'wedesain_name') ||
          readStorageSafe(ls, 'wedesain_name') ||
          (email ? email.split('@')[0] : 'Pengguna'))
    ).trim() || 'Pengguna';

  const csrfToken =
    (override?.csrfToken || '').trim() ||
    String(storedWedesain?.csrf_token || '').trim() ||
    getOrCreateWedesainCsrfToken();

  return {
    token: activeToken,
    auth_token: activeToken,
    user_id: rawUserId || 0,
    name: fullName,
    full_name: fullName,
    email,
    csrf_token: csrfToken,
    source: 'laporanwe',
    timestamp: Date.now(),
  };
}

export function syncWedesainSession(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
  csrfToken?: string;
}): WedesainSessionPayload {
  const session = resolveWedesainSession(override);

  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(session);
    const storages: Array<Storage | undefined> = [
      typeof localStorage !== 'undefined' ? localStorage : undefined,
      typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
    ];

    storages.forEach((store) => {
      writeStorageSafe(store, 'wedesain_auth', serialized);
      writeStorageSafe(store, 'wedesain_session', serialized);
      writeStorageSafe(store, 'WEDESAIN_USER', session.name);
      writeStorageSafe(store, 'wedesain_user_id', String(session.user_id || ''));
      writeStorageSafe(store, 'wedesain_email', session.email || '');
      writeStorageSafe(store, 'wedesain_name', session.name || '');
      writeStorageSafe(store, CSRF_STORAGE_KEY, session.csrf_token);
      if (session.token) {
        writeStorageSafe(store, 'wedesain_token', session.token);
        writeStorageSafe(store, 'wedesain_auth_token', session.token);
      }
    });

    try {
      (window as any).WEDESAIN_USER = session.name;
      (window as any).WEDESAIN_AUTH = session;
    } catch {
      // ignore global assignment errors
    }
  }

  return session;
}

export function clearWedesainSessionStorage(): void {
  const keys = [
    'wedesain_auth',
    'wedesain_session',
    'wedesain_token',
    'wedesain_auth_token',
    'wedesain_user_id',
    'wedesain_email',
    'wedesain_name',
    CSRF_STORAGE_KEY,
    'WEDESAIN_USER',
  ];
  keys.forEach((key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
  });
}

function buildWedesainHeaders(
  session: WedesainSessionPayload,
  extra?: Record<string, string>,
  isMultipart: boolean = false
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-CSRF-Token': session.csrf_token,
  };
  if (!isMultipart) {
    headers['Content-Type'] = 'application/json';
  }
  if (session.token) {
    headers['Authorization'] = `Bearer ${session.token}`;
  }
  if (session.email) {
    headers['X-Admin-Email'] = session.email;
    headers['X-User-Email'] = session.email;
  }
  if (session.user_id) {
    headers['X-User-Id'] = String(session.user_id);
  }
  if (extra) {
    Object.assign(headers, extra);
  }
  return headers;
}

function resolveEndpointUrl(keyOrPath: string): string {
  const trimmed = (keyOrPath || '').trim();
  const base = runtimeApiBase.replace(/\/+$/, '');

  // Check if a dynamic endpoint mapping was returned by index.php
  const mapped =
    runtimeEndpoints[trimmed] ||
    runtimeEndpoints[trimmed.replace(/\.php$/i, '')] ||
    runtimeEndpoints[trimmed.replace(/([A-Z])/g, '_$1').toLowerCase()];

  const candidate = (mapped || trimmed).trim();

  if (/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith('http://api-laporanwe.mkverse.my.id')) {
      return candidate.replace('http://', 'https://');
    }
    return candidate;
  }
  if (candidate.startsWith('/')) {
    return `${getActiveWedesainOrigin()}${candidate}`;
  }

  const cleanFile = candidate.replace(/^\/+/, '').replace(/^api\/wedesain\//i, '');
  if (!cleanFile) {
    throw new Error('Endpoint WeDesain tidak valid.');
  }
  return `${base}/${cleanFile}`;
}

export function buildWedesainViewUrl(projectIdOrSlug: string | number, isSlug = false): string {
  const base = resolveEndpointUrl('view.php');
  const url = new URL(base);
  if (isSlug) {
    url.searchParams.set('slug', String(projectIdOrSlug));
  } else {
    url.searchParams.set('id', String(projectIdOrSlug));
  }
  return url.toString();
}

export function buildWedesainDownloadUrl(
  projectId: string | number,
  options?: { fmt?: string; dpi?: number; cs?: string }
): string {
  const session = resolveWedesainSession();
  const base = resolveEndpointUrl('download.php');
  const url = new URL(base);
  url.searchParams.set('id', String(projectId));
  url.searchParams.set('project_id', String(projectId));
  if (options?.fmt) url.searchParams.set('fmt', options.fmt);
  if (options?.dpi) url.searchParams.set('dpi', String(options.dpi));
  if (options?.cs) url.searchParams.set('cs', options.cs);
  if (session.user_id) url.searchParams.set('user_id', String(session.user_id));
  if (session.email) url.searchParams.set('email', session.email);
  return url.toString();
}

async function executeWedesainRequest<T = any>(
  endpointOrUrl: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    query?: Record<string, string | number | boolean | undefined | null>;
    body?: Record<string, any> | FormData | null;
    headers?: Record<string, string>;
    dedupeKey?: string;
    timeoutMs?: number;
  } = {}
): Promise<WedesainApiResponse<T>> {
  const session = resolveWedesainSession();
  const baseUrl = resolveEndpointUrl(endpointOrUrl);
  const method = options.method || 'POST';
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const url = new URL(baseUrl);
  if (session.user_id) url.searchParams.set('user_id', String(session.user_id));
  if (session.email) url.searchParams.set('email', session.email);
  url.searchParams.set('csrf_token', session.csrf_token);
  if (options.query) {
    Object.entries(options.query).forEach(([key, val]) => {
      if (val !== undefined && val !== null && String(val) !== '') {
        url.searchParams.set(key, String(val));
      }
    });
  }

  let requestBody: BodyInit | undefined;
  if (method !== 'GET') {
    if (isFormData) {
      const fd = options.body as FormData;
      if (!fd.has('user_id') && session.user_id) fd.append('user_id', String(session.user_id));
      if (!fd.has('email') && session.email) fd.append('email', session.email);
      if (!fd.has('csrf_token')) fd.append('csrf_token', session.csrf_token);
      if (!fd.has('auth_token') && session.token) fd.append('auth_token', session.token);
      requestBody = fd;
    } else {
      const payload = {
        ...(options.body && typeof options.body === 'object' ? options.body : {}),
        user_id: (options.body as any)?.user_id ?? session.user_id,
        email: (options.body as any)?.email ?? session.email,
        csrf_token: (options.body as any)?.csrf_token ?? session.csrf_token,
      };
      requestBody = JSON.stringify(payload);
    }
  }

  const dedupeKey =
    options.dedupeKey ||
    (isFormData
      ? ''
      : `${method}:${url.toString()}:${typeof requestBody === 'string' ? requestBody : ''}`);

  if (dedupeKey && inFlightRequests.has(dedupeKey)) {
    return inFlightRequests.get(dedupeKey)!;
  }

  const run = (async () => {
    const response = await fetchWithTimeout(
      url.toString(),
      {
        method,
        credentials: 'include',
        headers: buildWedesainHeaders(session, options.headers, isFormData),
        ...(requestBody !== undefined ? { body: requestBody } : {}),
      },
      options.timeoutMs ?? (isFormData ? UPLOAD_REQUEST_TIMEOUT_MS : DEFAULT_REQUEST_TIMEOUT_MS)
    );

    const responseCsrf = response.headers.get('X-CSRF-Token') || response.headers.get('x-csrf-token');
    if (responseCsrf) {
      setWedesainCsrfToken(responseCsrf);
    }

    const rawText = await response.text();
    let json: any = null;
    try {
      json = rawText ? JSON.parse(rawText) : {};
    } catch {
      json = { success: response.ok, message: rawText || response.statusText };
    }

    const returnedCsrf =
      json?.csrf_token ?? json?.data?.csrf_token ?? json?.config?.csrf_token ?? null;
    if (typeof returnedCsrf === 'string' && returnedCsrf.trim()) {
      setWedesainCsrfToken(returnedCsrf.trim());
    }

    if (!response.ok || json?.success === false || json?.ok === false) {
      const errMsg =
        json?.message ||
        json?.error ||
        `Permintaan WeDesain gagal (HTTP ${response.status}).`;
      const err: any = new Error(errMsg);
      err.status = response.status;
      err.payload = json;
      throw err;
    }

    return json as WedesainApiResponse<T>;
  })();

  if (dedupeKey) {
    inFlightRequests.set(dedupeKey, run);
  }
  try {
    return await run;
  } finally {
    if (dedupeKey) {
      inFlightRequests.delete(dedupeKey);
    }
  }
}

export function normalizeCropValue(raw?: Partial<WedesainCropValue> | null): WedesainCropValue {
  const x = Number(raw?.x);
  const y = Number(raw?.y);
  const zoom = Number(raw?.zoom);
  return {
    x: Number.isFinite(x) ? Math.max(-100, Math.min(100, Math.round(x))) : 0,
    y: Number.isFinite(y) ? Math.max(-100, Math.min(100, Math.round(y))) : 0,
    zoom: Number.isFinite(zoom) ? Math.max(1, Math.min(3, Math.round(zoom * 100) / 100)) : 1,
  };
}

export function normalizeExportDefaults(raw?: any): WedesainExportDefaults {
  const dpi = Number(raw?.dpi ?? 150);
  const fmtRaw = String(raw?.fmt ?? raw?.format ?? 'png').toLowerCase();
  const fmt: 'png' | 'jpeg' | 'webp' =
    fmtRaw === 'jpg' || fmtRaw === 'jpeg' ? 'jpeg' : fmtRaw === 'webp' ? 'webp' : 'png';
  const csRaw = String(raw?.cs ?? raw?.color_space ?? raw?.colorSpace ?? 'srgb').toLowerCase();
  const cs: 'srgb' | 'display-p3' | 'gray' =
    csRaw === 'display-p3' ? 'display-p3' : csRaw === 'gray' || csRaw === 'grayscale' ? 'gray' : 'srgb';
  const quality = Number(raw?.quality ?? 0.95);
  return {
    dpi: [150, 200, 300, 450, 600].includes(dpi) ? dpi : 150,
    fmt,
    cs,
    quality: Number.isFinite(quality) && quality > 0 && quality <= 1 ? quality : 0.95,
    size: typeof raw?.size === 'string' && raw.size ? raw.size : '640x960',
  };
}

export const wedesainApi = {
  request: executeWedesainRequest,

  /**
   * JSON configuration bridge via index.php (fetches api_base, csrf_token, user, theme, crop_defaults, export_defaults, templates, endpoints)
   */
  async bootstrap(userOverride?: {
    userId?: string | number;
    email?: string;
    name?: string;
  }): Promise<WedesainBootstrapConfig> {
    const session = syncWedesainSession(userOverride);
    const defaults: WedesainBootstrapConfig = {
      api_base: WEDESAIN_API_BASE,
      csrf_token: session.csrf_token,
      user: {
        id: session.user_id,
        email: session.email,
        name: session.name,
        full_name: session.full_name,
      },
      theme: 'light',
      crop_defaults: { x: 0, y: 0, zoom: 1 },
      export_defaults: { dpi: 150, fmt: 'png', cs: 'srgb', quality: 0.95, size: '640x960' },
      templates: [],
      endpoints: { ...DEFAULT_WEDESAIN_ENDPOINTS },
    };

    try {
      const res = await executeWedesainRequest<any>(WEDESAIN_ENDPOINTS.index, {
        method: 'GET',
        query: { format: 'json', json: 1 },
        dedupeKey: `bootstrap:${session.user_id}:${session.email}`,
      });
      const payload = res?.data && typeof res.data === 'object' ? res.data : res;

      if (typeof payload?.api_base === 'string' && payload.api_base.trim().startsWith('http')) {
        runtimeApiBase = payload.api_base
          .trim()
          .replace(/^http:\/\/api-laporanwe\.mkverse\.my\.id/i, 'https://api-laporanwe.mkverse.my.id')
          .replace(/\/+$/, '');
      }
      if (payload?.endpoints && typeof payload.endpoints === 'object') {
        runtimeEndpoints = { ...runtimeEndpoints, ...payload.endpoints };
      }

      const csrf = String(payload?.csrf_token || res?.csrf_token || session.csrf_token).trim();
      if (csrf) setWedesainCsrfToken(csrf);

      const rawTheme = String(payload?.theme ?? payload?.tema ?? payload?.prefs?.theme ?? '').toLowerCase();
      const theme: 'light' | 'dark' = rawTheme === 'dark' ? 'dark' : 'light';

      return {
        api_base: runtimeApiBase,
        csrf_token: csrf || session.csrf_token,
        user: {
          id: payload?.user?.id ?? session.user_id,
          email: payload?.user?.email ?? session.email,
          name: payload?.user?.name ?? payload?.user?.full_name ?? session.name,
          full_name: payload?.user?.full_name ?? payload?.user?.name ?? session.full_name,
        },
        theme,
        crop_defaults: normalizeCropValue(payload?.crop_defaults),
        export_defaults: normalizeExportDefaults(payload?.export_defaults),
        templates: Array.isArray(payload?.templates) ? payload.templates : [],
        endpoints: { ...DEFAULT_WEDESAIN_ENDPOINTS, ...(payload?.endpoints || {}) },
      };
    } catch {
      return defaults;
    }
  },

  async checkSession() {
    return executeWedesainRequest<any>('session_check.php', {
      method: 'GET',
      dedupeKey: 'wedesain:session_check',
    });
  },

  async listProjects(params?: { search?: string; status?: string; limit?: number }): Promise<WedesainProjectSummary[]> {
    const res = await executeWedesainRequest<any>('project_list.php', {
      method: 'GET',
      query: {
        q: params?.search,
        status: params?.status,
        limit: params?.limit,
      },
    });
    const list = Array.isArray(res?.projects)
      ? res.projects
      : Array.isArray(res?.data?.projects)
      ? res.data.projects
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : [];
    return list;
  },

  async createProject(payload: {
    title?: string;
    name?: string;
    tpl?: string;
    template?: string;
    size?: string;
    dpi?: number;
    data?: Record<string, any>;
    crops?: WedesainCropMap;
    export_settings?: Partial<WedesainExportDefaults>;
    theme?: string;
    [key: string]: any;
  }) {
    return executeWedesainRequest<WedesainProjectSummary>('project_create.php', {
      method: 'POST',
      body: {
        ...payload,
        name: payload.name || payload.title || 'Proyek WeDesain',
        title: payload.title || payload.name || 'Proyek WeDesain',
      },
    });
  },

  async getProject(projectIdOrSlug: string | number, isSlug = false) {
    return executeWedesainRequest<WedesainProjectSummary>('get.php', {
      method: 'GET',
      query: isSlug
        ? { slug: projectIdOrSlug }
        : { id: projectIdOrSlug, project_id: projectIdOrSlug },
    });
  },

  async loadProject(projectId: string | number) {
    try {
      return await executeWedesainRequest<WedesainProjectSummary>('project_load.php', {
        method: 'GET',
        query: { id: projectId, project_id: projectId },
      });
    } catch {
      return executeWedesainRequest<WedesainProjectSummary>('get.php', {
        method: 'GET',
        query: { id: projectId, project_id: projectId },
      });
    }
  },

  async saveProject(payload: {
    id: string | number;
    project_id?: string | number;
    title?: string;
    name?: string;
    tpl?: string;
    size?: string;
    dpi?: number;
    data?: Record<string, any>;
    crops?: WedesainCropMap;
    export_settings?: Partial<WedesainExportDefaults>;
    theme?: string;
    [key: string]: any;
  }) {
    const projectId = payload.project_id ?? payload.id;
    return executeWedesainRequest<WedesainProjectSummary>('project_save.php', {
      method: 'POST',
      body: {
        ...payload,
        id: payload.id ?? projectId,
        project_id: projectId,
        name: payload.name || payload.title || 'Proyek WeDesain',
        title: payload.title || payload.name || 'Proyek WeDesain',
      },
    });
  },

  async duplicateProject(projectId: string | number, title?: string) {
    return executeWedesainRequest<WedesainProjectSummary>('project_duplicate.php', {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
        ...(title ? { title, name: title } : {}),
      },
    });
  },

  async deleteProject(projectId: string | number) {
    return executeWedesainRequest('project_delete.php', {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
      },
    });
  },

  async getCropSettings(projectId?: string | number) {
    return executeWedesainRequest<any>('crop_setting.php', {
      method: 'GET',
      query: projectId ? { project_id: projectId, id: projectId } : undefined,
    });
  },

  async saveCropSettings(payload: {
    project_id?: string | number | null;
    slot?: string;
    crop?: WedesainCropValue;
    crops: WedesainCropMap;
  }) {
    return executeWedesainRequest<any>('crop_setting.php', {
      method: 'POST',
      body: {
        project_id: payload.project_id ?? '',
        id: payload.project_id ?? '',
        slot: payload.slot || 'foto',
        crop: payload.crop || payload.crops[payload.slot || 'foto'] || { x: 0, y: 0, zoom: 1 },
        crops: payload.crops,
      },
    });
  },

  async getExportSettings(projectId?: string | number) {
    return executeWedesainRequest<any>('export_setting.php', {
      method: 'GET',
      query: projectId ? { project_id: projectId, id: projectId } : undefined,
    });
  },

  async saveExportSettings(payload: {
    project_id?: string | number | null;
    dpi: number;
    fmt: 'png' | 'jpeg' | 'webp';
    cs: 'srgb' | 'display-p3' | 'gray';
    size?: string;
    quality?: number;
  }) {
    return executeWedesainRequest<any>('export_setting.php', {
      method: 'POST',
      body: {
        project_id: payload.project_id ?? '',
        id: payload.project_id ?? '',
        dpi: payload.dpi,
        fmt: payload.fmt,
        format: payload.fmt,
        cs: payload.cs,
        color_space: payload.cs,
        size: payload.size || '640x960',
        quality: payload.quality ?? 0.95,
      },
    });
  },

  async listMedia(projectId?: string | number | null): Promise<WedesainMediaItem[]> {
    const res = await executeWedesainRequest<any>('media_list.php', {
      method: 'GET',
      query: projectId ? { project_id: projectId } : undefined,
    });
    const rawList = Array.isArray(res?.media)
      ? res.media
      : Array.isArray(res?.files)
      ? res.files
      : Array.isArray(res?.data?.media)
      ? res.data.media
      : Array.isArray(res?.data?.files)
      ? res.data.files
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : [];

    return rawList
      .map((item: any): WedesainMediaItem | null => {
        if (!item || typeof item !== 'object') return null;
        const rawUrl = item.url ?? item.file_url ?? item.file_path ?? item.path ?? item.src ?? '';
        const url = normalizeWedesainAssetUrl(rawUrl);
        if (!url) return null;
        return {
          ...item,
          id: item.id ?? item.media_id ?? rawUrl,
          url,
          file_path: item.file_path ?? item.path ?? rawUrl,
          original_name: item.original_name ?? item.filename ?? item.name ?? 'gambar.jpg',
          kind: item.kind ?? item.slot ?? 'foto',
        };
      })
      .filter((x: WedesainMediaItem | null): x is WedesainMediaItem => Boolean(x));
  },

  async uploadMedia(
    file: File,
    options?: { project_id?: string | number | null; kind?: string; slot?: string }
  ): Promise<WedesainMediaItem> {
    const fd = new FormData();
    fd.append('file', file, file.name);
    if (options?.project_id !== undefined && options?.project_id !== null && options.project_id !== '') {
      fd.append('project_id', String(options.project_id));
    }
    if (options?.kind) fd.append('kind', options.kind);
    if (options?.slot) fd.append('slot', options.slot);

    const res = await executeWedesainRequest<any>('media_upload.php', {
      method: 'POST',
      body: fd,
      timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
    });

    const raw = res?.media ?? res?.file ?? res?.data?.media ?? res?.data?.file ?? res?.data ?? res;
    const rawPath =
      raw?.file_path ??
      raw?.path ??
      raw?.url ??
      raw?.file_url ??
      raw?.src ??
      res?.file_path ??
      res?.path ??
      res?.url ??
      '';
    const rawUrl =
      raw?.url ?? raw?.file_url ?? raw?.file_path ?? raw?.path ?? raw?.src ?? res?.url ?? res?.file_path ?? '';
    const storagePath = extractWedesainStoragePath(rawPath || rawUrl);
    const url = normalizeWedesainAssetUrl(rawUrl || storagePath);
    if (!url) {
      throw new Error('Server tidak mengembalikan URL/path media.');
    }

    rememberWedesainMediaBlob(url, file);
    if (storagePath && storagePath !== url) {
      rememberWedesainMediaBlob(storagePath, file);
    }
    if (rawPath && rawPath !== url && rawPath !== storagePath) {
      rememberWedesainMediaBlob(rawPath, file);
    }

    return {
      ...raw,
      id: raw?.id ?? raw?.media_id ?? Date.now(),
      url,
      file_path: storagePath || rawPath || url,
      original_name: raw?.original_name ?? raw?.filename ?? file.name,
      kind: raw?.kind ?? options?.kind ?? 'foto',
    };
  },

  async deleteMedia(mediaId: string | number, filePath?: string, projectId?: string | number | null) {
    return executeWedesainRequest('media_delete.php', {
      method: 'POST',
      body: {
        id: mediaId,
        media_id: mediaId,
        ...(filePath ? { file_path: filePath, path: filePath } : {}),
        ...(projectId !== undefined && projectId !== null ? { project_id: projectId } : {}),
      },
    });
  },

  async listVersions(projectId: string | number): Promise<WedesainVersionItem[]> {
    const res = await executeWedesainRequest<any>('version_list.php', {
      method: 'GET',
      query: { id: projectId, project_id: projectId },
    });
    const list = Array.isArray(res?.versions)
      ? res.versions
      : Array.isArray(res?.data?.versions)
      ? res.data.versions
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : [];
    return list;
  },

  async restoreVersion(projectId: string | number, versionId: string | number) {
    return executeWedesainRequest<any>('version_restore.php', {
      method: 'POST',
      body: {
        project_id: projectId,
        id: versionId,
        version_id: versionId,
      },
    });
  },

  async publishProject(
    projectId: string | number,
    payload?: {
      slug?: string;
      title?: string;
      dpi?: number;
      fmt?: string;
      cs?: string;
      image_blob?: Blob | null;
      filename?: string;
      data?: Record<string, any>;
    }
  ) {
    if (payload?.image_blob) {
      const fd = new FormData();
      fd.append('id', String(projectId));
      fd.append('project_id', String(projectId));
      if (payload.slug) fd.append('slug', payload.slug);
      if (payload.title) fd.append('title', payload.title);
      if (payload.dpi) fd.append('dpi', String(payload.dpi));
      if (payload.fmt) fd.append('fmt', payload.fmt);
      if (payload.cs) fd.append('cs', payload.cs);
      if (payload.data) fd.append('data', JSON.stringify(payload.data));
      fd.append('image', payload.image_blob, payload.filename || 'poster.png');
      return executeWedesainRequest<any>('publish.php', {
        method: 'POST',
        body: fd,
        timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
      });
    }

    return executeWedesainRequest<any>('publish.php', {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
        ...(payload || {}),
      },
    });
  },

  async unpublishProject(projectId: string | number) {
    return executeWedesainRequest<any>('unpublish.php', {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
      },
    });
  },

  async recordDownload(
    projectId: string | number,
    payload?: { dpi?: number; fmt?: string; cs?: string; size?: string }
  ) {
    return executeWedesainRequest<any>('download.php', {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
        action: 'record',
        ...(payload || {}),
      },
    });
  },

  async updatePrefs(prefs: { theme?: 'light' | 'dark'; tema?: 'light' | 'dark'; [key: string]: any }) {
    const theme = prefs.theme || prefs.tema || 'light';
    return executeWedesainRequest('prefs_update.php', {
      method: 'POST',
      body: {
        ...prefs,
        theme,
        tema: theme,
      },
    });
  },
};
