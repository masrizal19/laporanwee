import { buildApiUrl } from './api';
import {
  fetchWithTimeout,
  DEFAULT_REQUEST_TIMEOUT_MS,
  UPLOAD_REQUEST_TIMEOUT_MS,
} from './apiCache';

const FOTOWE_API_BASE = 'https://api-laporanwe.mkverse.my.id/api/fotowe';

export const getActiveToken = (): string => {
  try {
    const raw =
      localStorage.getItem('token') ||
      localStorage.getItem('auth_token') ||
      localStorage.getItem('laporanwee_token') ||
      localStorage.getItem('access_token') ||
      sessionStorage.getItem('token') ||
      sessionStorage.getItem('auth_token') ||
      sessionStorage.getItem('laporanwee_token') ||
      sessionStorage.getItem('access_token') ||
      '';
    const clean = raw.trim();
    if (!clean || clean === 'undefined' || clean === 'null' || clean === 'session-active-token') {
      return '';
    }
    return clean;
  } catch {
    return '';
  }
};

export type FotoweColorMode = 'rgb' | 'grayscale';
export type FotoweQualityPreset = 'low' | 'medium' | 'high';

export interface FotoweFolder {
  id: string;
  name: string;
  project_count?: number;
  created_at?: string;
}

export interface FotoweCanvasJsonPayload {
  colorMode: FotoweColorMode;
  color_mode: FotoweColorMode;
  paperSize?: string;
  dpi?: number;
  quality_preset?: FotoweQualityPreset;
  qualityPreset?: FotoweQualityPreset;
  lossless_export?: boolean;
  losslessExport?: boolean;
  folder_id?: string | number | null;
  visibility?: 'workspace' | 'private';
  shared_editors?: Array<string | number>;
  permissions?: FotowePermissionEntry[];
  artboards: FotoweArtboardPayload[];
  images?: FotoweProjectImageEntry[];
}

export interface FotowePermissionEntry {
  user_id?: number | null;
  user_email: string;
  full_name?: string;
  permission: 'viewer' | 'editor';
}

export interface FotoweCurrentUser {
  id: number;
  email: string;
  name: string;
  full_name: string;
}

export function getCurrentFotoweUser(override?: Partial<FotoweCurrentUser> | null): FotoweCurrentUser {
  let stored: any = null;
  try {
    const raw = localStorage.getItem('laporanwee_user') || localStorage.getItem('user');
    stored = raw ? JSON.parse(raw) : null;
  } catch {
    stored = null;
  }
  const id = Number(override?.id ?? stored?.id ?? stored?.user_id ?? 0) || 0;
  const email = String(override?.email ?? stored?.email ?? '').trim();
  const fullName = String(
    override?.full_name ?? override?.name ?? stored?.full_name ?? stored?.name ?? ''
  ).trim();
  return {
    id,
    email,
    name: fullName,
    full_name: fullName,
  };
}

export interface FotoweProjectImageEntry {
  im?: number;
  source_type: 'device' | 'wedrive';
  wedrive_file_id?: string | number | null;
  photo_id?: number | null;
  url?: string | null;
  path?: string | null;
  name?: string;
  file_size?: number;
  data_url?: string | null;
}

export interface FotoweSlotPayload {
  slot_index: number;
  source_type?: 'device' | 'wedrive';
  photo_id?: number | null;
  photo_url?: string | null;
  photoUrl?: string | null;
  imageUrl?: string | null;
  image_url?: string | null;
  image?: string | { url?: string; src?: string } | null;
  url?: string | null;
  src?: string | null;
  cors_url?: string | null;
  thumb_url?: string | null;
  data_url?: string | null;
  wedrive_file_id?: string | number | null;
  path?: string | null;
  im?: number;
  name?: string;
  file_size?: number;
  z: number;
  ox: number;
  oy: number;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  zoom?: number;
  offset_x?: number;
  offset_y?: number;
  status: 'empty' | 'filled';
}

export interface FotoweArtboardPayload {
  id: string;
  name: string;
  t: string;
  template?: string;
  s: number;
  size_index?: number;
  a: number;
  active_slot?: number;
  thumbnail_url?: string | null;
  slots: FotoweSlotPayload[];
}

export interface FotoweProjectSummary {
  id: string;
  name: string;
  dpi: number;
  quality_preset?: FotoweQualityPreset;
  qualityPreset?: FotoweQualityPreset;
  lossless_export?: boolean;
  losslessExport?: boolean;
  folder_id?: string | null;
  folderId?: string | null;
  folder_name?: string | null;
  folderName?: string | null;
  color: 'rgb' | 'gray' | 'grayscale';
  colorMode: FotoweColorMode;
  color_mode: FotoweColorMode;
  paperSize?: string;
  canvas_json?: FotoweCanvasJsonPayload | null;
  active: number;
  n: number;
  photos: number;
  thumbnail_url?: string | null;
  fallback_preview_url?: string | null;
  artboards?: FotoweArtboardPayload[];
  visibility?: 'workspace' | 'private';
  version?: number;
  owner_user_id: number;
  user_id?: number;
  owner_name: string;
  author_name?: string;
  owner_email: string;
  is_owner: boolean;
  is_admin?: boolean;
  is_editor?: boolean;
  can_edit: boolean;
  is_read_only?: boolean;
  can_delete: boolean;
  can_manage_permissions: boolean;
  access_role: 'admin' | 'owner' | 'editor' | 'viewer';
  shared_editors?: Array<string | number>;
  permissions?: FotowePermissionEntry[];
  saved: number;
  updated_at?: string;
}

export interface FotoweProjectDetail extends FotoweProjectSummary {
  artboards: FotoweArtboardPayload[];
  permissions: FotowePermissionEntry[];
  images?: any[];
  assets?: any[];
  server_photo_count?: number;
}

export interface UploadedFotowePhoto {
  photo_id: number;
  photo_key: string;
  original_name: string;
  file_url: string;
  url: string;
  cors_url: string;
  thumb_url: string;
  thumb_cors_url?: string;
  mime_type: string;
  file_size: number;
  width: number;
  height: number;
}

export const FOTOWE_LIST_CACHE_TTL_MS = 25000; // 25s short-lived cache for project list (15-30s)
export const FOTOWE_MAX_CONCURRENCY = 4;
const FOTOWE_LIGHT_CACHE_STORAGE_KEY = 'fotowe_projects_light_cache_v1';

function stripCacheBusterParam(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, 'https://api-laporanwe.mkverse.my.id');
    parsed.searchParams.delete('t');
    parsed.searchParams.delete('_t');
    return /^https?:\/\//i.test(rawUrl)
      ? parsed.toString()
      : `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl.replace(/([?&])_?t=[^&]*(&?)/gi, (_m, sep, trailing) =>
      sep === '?' && trailing ? '?' : trailing ? sep : ''
    );
  }
}

export function buildFotowePreviewUrl(
  rawUrl?: string | null,
  width = 320,
  quality = 62
): string | null {
  const normalized = normalizeAssetUrl(rawUrl);
  if (!normalized) return null;
  if (normalized.startsWith('data:') || normalized.startsWith('blob:')) {
    return normalized;
  }
  if (normalized.includes('/fotowe/preview_cache.php')) {
    return normalized;
  }
  return `${FOTOWE_API_BASE}/preview_cache.php?src=${encodeURIComponent(normalized)}&w=${Math.round(
    width
  )}&q=${Math.round(quality)}&stream=1`;
}

export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  limit: number = FOTOWE_MAX_CONCURRENCY
): Promise<T[]> {
  if (!tasks.length) return [];
  const cap = Math.max(1, Math.min(FOTOWE_MAX_CONCURRENCY, limit));
  const results = new Array<T>(tasks.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < tasks.length) {
      const idx = cursor++;
      results[idx] = await tasks[idx]();
    }
  };

  const workers = Array.from({ length: Math.min(cap, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function createConcurrencyQueue(limit: number = FOTOWE_MAX_CONCURRENCY) {
  let active = 0;
  const queue: Array<() => void> = [];
  const cap = Math.max(1, Math.min(FOTOWE_MAX_CONCURRENCY, limit));

  return async function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= cap) {
      await new Promise<void>((resolve) => {
        queue.push(resolve);
      });
    }
    active++;
    try {
      return await fn();
    } finally {
      active--;
      const next = queue.shift();
      if (next) next();
    }
  };
}

const enqueuePhotoFetch = createConcurrencyQueue(FOTOWE_MAX_CONCURRENCY);
const enqueueApiGetFetch = createConcurrencyQueue(FOTOWE_MAX_CONCURRENCY);

function readHeaders(): Record<string, string> {
  // Omit Content-Type & X-Admin-Email on GET requests to minimize CORS OPTIONS preflights
  const token = getActiveToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function authHeaders(extra?: Record<string, string>, emailOverride?: string): Record<string, string> {
  const token = getActiveToken();
  const userEmail = (emailOverride ?? getCurrentFotoweUser().email ?? '').trim();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Admin-Email': userEmail,
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function formatFotoweError(err: unknown, fallbackMessage: string): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : '';
  const trimmed = raw.trim();
  if (
    !trimmed ||
    /failed to fetch|load failed|networkerror|network request failed|fetch failed|the internet connection appears to be offline|aborted/i.test(
      trimmed
    )
  ) {
    return fallbackMessage;
  }
  return trimmed;
}

function normalizeAssetUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const clean = rawUrl.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'false' ||
    lower === 'none' ||
    lower === '[object object]' ||
    lower === 'about:blank'
  ) {
    return null;
  }
  if (clean.startsWith('/9j/') && clean.length > 64) {
    return `data:image/jpeg;base64,${clean}`;
  }
  if (clean.startsWith('iVBORw0KGgo') && clean.length > 64) {
    return `data:image/png;base64,${clean}`;
  }
  if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:') || clean.startsWith('blob:')) {
    return clean;
  }
  return `https://api-laporanwe.mkverse.my.id/${clean.replace(/^\/+/, '')}`;
}

function parseJsonObject(input: unknown): Record<string, any> | null {
  let current: unknown = input;
  for (let pass = 0; pass < 2; pass++) {
    if (current && typeof current === 'object' && !Array.isArray(current)) {
      return current as Record<string, any>;
    }
    if (typeof current === 'string') {
      const trimmed = current.trim();
      if (!trimmed) return null;
      try {
        current = JSON.parse(trimmed);
        continue;
      } catch {
        return null;
      }
    }
    break;
  }
  return null;
}

export function normalizeColorModeValue(val: unknown): FotoweColorMode | null {
  if (typeof val !== 'string') return null;
  const norm = val.trim().toLowerCase();
  if (!norm) return null;
  if (
    norm === 'grayscale' ||
    norm === 'gray' ||
    norm === 'greyscale' ||
    norm === 'grey' ||
    norm === 'bw' ||
    norm === 'b&w' ||
    norm === 'black_and_white'
  ) {
    return 'grayscale';
  }
  if (norm === 'rgb' || norm === 'color') {
    return 'rgb';
  }
  return null;
}

function resolveColorMode(raw: any, envelope?: any): FotoweColorMode {
  const rawCanvas = parseJsonObject(raw?.canvas_json);
  const envProjCanvas = parseJsonObject(envelope?.project?.canvas_json);
  const envDataCanvas = parseJsonObject(envelope?.data?.canvas_json);
  const rawPp = parseJsonObject(raw?.pp);
  const envPp = parseJsonObject(envelope?.project?.pp ?? envelope?.data?.pp);

  const explicitCandidates = [
    raw?.color_mode,
    raw?.colorMode,
    rawCanvas?.colorMode,
    rawCanvas?.color_mode,
    envelope?.project?.color_mode,
    envelope?.project?.colorMode,
    envProjCanvas?.colorMode,
    envProjCanvas?.color_mode,
    envelope?.data?.color_mode,
    envelope?.data?.colorMode,
    envDataCanvas?.colorMode,
    envDataCanvas?.color_mode,
    rawPp?.colorMode,
    rawPp?.color_mode,
    envPp?.colorMode,
    envPp?.color_mode,
    raw?.color,
    rawCanvas?.color,
    rawPp?.color,
    envelope?.project?.color,
    envelope?.data?.color,
  ];

  for (const cand of explicitCandidates) {
    const mode = normalizeColorModeValue(cand);
    if (mode === 'grayscale') return 'grayscale';
  }
  for (const cand of explicitCandidates) {
    const mode = normalizeColorModeValue(cand);
    if (mode) return mode;
  }
  return 'rgb';
}

export function normalizeQualityPreset(val: unknown): FotoweQualityPreset | null {
  if (typeof val !== 'string') return null;
  const clean = val.trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'low' || clean === 'ringan' || clean === 'draft' || clean === 'fast') return 'low';
  if (clean === 'medium' || clean === 'med' || clean === 'sedang' || clean === 'balanced') return 'medium';
  if (clean === 'high' || clean === 'tinggi' || clean === 'lossless' || clean === 'max' || clean === 'ultra') {
    return 'high';
  }
  return null;
}

export function normalizeFolderId(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  const clean = String(val).trim();
  if (!clean || clean === '0' || clean.toLowerCase() === 'null' || clean.toLowerCase() === 'undefined' || clean.toLowerCase() === 'none') {
    return null;
  }
  return clean;
}

function resolveQualityPreset(raw: any, envelope?: any): FotoweQualityPreset {
  const payloads = collectParsedPayloads(raw, envelope);
  for (const p of payloads) {
    const cand = normalizeQualityPreset(p?.quality_preset ?? p?.qualityPreset ?? p?.quality);
    if (cand) return cand;
  }
  return 'high';
}

function resolveLosslessExport(raw: any, envelope?: any, qualityPreset?: FotoweQualityPreset): boolean {
  const payloads = collectParsedPayloads(raw, envelope);
  for (const p of payloads) {
    const val = p?.lossless_export ?? p?.losslessExport ?? p?.lossless;
    if (val !== undefined && val !== null && val !== '') {
      return isTruthyFlag(val);
    }
  }
  return (qualityPreset ?? 'high') === 'high';
}

function resolveProjectFolder(raw: any, envelope?: any): { folderId: string | null; folderName: string | null } {
  const payloads = collectParsedPayloads(raw, envelope);
  let folderId: string | null = null;
  let folderName: string | null = null;
  for (const p of payloads) {
    if (!folderId) {
      const candidateId = normalizeFolderId(p?.folder_id ?? p?.folderId ?? p?.folder?.id);
      if (candidateId) folderId = candidateId;
    }
    if (!folderName) {
      const rawName = p?.folder_name ?? p?.folderName ?? p?.folder?.name;
      if (typeof rawName === 'string' && rawName.trim()) {
        folderName = rawName.trim();
      }
    }
    if (folderId && folderName) break;
  }
  return { folderId, folderName };
}

function parseArrayLike(input: unknown): any[] | null {
  let current: unknown = input;
  for (let pass = 0; pass < 2; pass++) {
    if (Array.isArray(current)) return current;
    if (typeof current === 'string') {
      const trimmed = current.trim();
      if (!trimmed) return null;
      try {
        current = JSON.parse(trimmed);
        continue;
      } catch {
        return null;
      }
    }
    break;
  }
  return null;
}

function extractSlotUrl(q: any): string | null {
  if (!q || typeof q !== 'object') return null;
    const nestedImg =
    q.image && typeof q.image === 'object'
      ? q.image.url ?? q.image.src ?? q.image.imageUrl ?? q.image.photo_url ?? null
      : typeof q.image === 'string'
      ? q.image
      : null;
  const raw =
    q.url ??
    q.photo_url ??
    q.photoUrl ??
    q.imageUrl ??
    q.image_url ??
    nestedImg ??
    q.file_url ??
    q.mirror_url ??
    q.source_url ??
    q.src ??
    q.path ??
    q.previewUrl ??
    q.thumb_url ??
    null;
  return normalizeAssetUrl(raw);
}

function extractEntryUrl(entry: any): string | null {
  if (!entry) return null;
  if (typeof entry === 'string') return normalizeAssetUrl(entry);
  if (typeof entry !== 'object') return null;
  return normalizeAssetUrl(
    entry.url ??
      entry.file_url ??
      entry.photo_url ??
      entry.mirror_url ??
      entry.source_url ??
      entry.src ??
      entry.data_url ??
      entry.path ??
      null
  );
}

function collectParsedPayloads(raw: any, envelope?: any): Array<Record<string, any>> {
  const rawObj = parseJsonObject(raw) ?? (raw && typeof raw === 'object' ? raw : null);
  const envObj = parseJsonObject(envelope) ?? (envelope && typeof envelope === 'object' ? envelope : null);
  const rawDataObj = parseJsonObject(rawObj?.data);
  const rawProjJson = parseJsonObject(rawObj?.project_json);
  const rawCanvas = parseJsonObject(rawObj?.canvas_json);
  const rawDataProjJson = parseJsonObject(rawDataObj?.project_json);
  const rawDataCanvas = parseJsonObject(rawDataObj?.canvas_json);

  const envProj = parseJsonObject(envObj?.project);
  const envProjData = parseJsonObject(envProj?.data);
  const envProjJson = parseJsonObject(envProj?.project_json);
  const envProjCanvas = parseJsonObject(envProj?.canvas_json);
  const envProjDataProjJson = parseJsonObject(envProjData?.project_json);

  const envData = parseJsonObject(envObj?.data);
  const envDataProj = parseJsonObject(envData?.project);
  const envDataProjData = parseJsonObject(envDataProj?.data);
  const envDataProjJson = parseJsonObject(envData?.project_json);
  const envDataCanvas = parseJsonObject(envData?.canvas_json);

  const envProjJsonTop = parseJsonObject(envObj?.project_json);
  const envCanvas = parseJsonObject(envObj?.canvas_json);

  const list: Array<Record<string, any>> = [];
  const pushUnique = (obj: Record<string, any> | null) => {
    if (obj && typeof obj === 'object' && !list.includes(obj)) {
      list.push(obj);
    }
  };
  [
    rawObj,
    rawDataObj,
    rawProjJson,
    rawDataProjJson,
    rawCanvas,
    rawDataCanvas,
    envProj,
    envProjData,
    envProjJson,
    envProjDataProjJson,
    envProjCanvas,
    envData,
    envDataProj,
    envDataProjData,
    envDataProjJson,
    envDataCanvas,
    envProjJsonTop,
    envCanvas,
    envObj,
  ].forEach(pushUnique);
  return list;
}

function parseArrayOrIndexedMap(input: unknown): any[] | null {
  const arr = parseArrayLike(input);
  if (arr) return arr;
  const obj = parseJsonObject(input);
  if (obj) {
    const entries = Object.entries(obj).filter(([k]) => /^\d+$/.test(k));
    if (entries.length > 0) {
      entries.sort(([a], [b]) => Number(a) - Number(b));
      const dense: any[] = [];
      entries.forEach(([k, val]) => {
        dense[Number(k)] = val;
      });
      return dense;
    }
  }
  return null;
}

function extractImagesCollection(raw: any, envelope?: any): any[] {
  const payloads = collectParsedPayloads(raw, envelope);
  for (const p of payloads) {
    const arr = parseArrayOrIndexedMap(p?.images);
    if (arr && arr.length > 0) return arr;
  }
  return [];
}

function extractAssetsCollection(raw: any, envelope?: any): any[] {
  const payloads = collectParsedPayloads(raw, envelope);
  for (const p of payloads) {
    const arr = parseArrayOrIndexedMap(p?.assets);
    if (arr && arr.length > 0) return arr;
  }
  return [];
}

function extractUsersMapFromEnvelope(envelope?: any): Map<string, { name: string; email: string }> {
  const map = new Map<string, { name: string; email: string }>();
  const rawUsers =
    envelope?.users ??
    envelope?.data?.users ??
    envelope?.user_map ??
    envelope?.data?.user_map ??
    null;
  if (!rawUsers) return map;

  const pushUser = (u: any, fallbackKey?: string) => {
    if (!u || typeof u !== 'object') return;
    const uid = String(u.id ?? u.user_id ?? fallbackKey ?? '').trim();
    const email = String(u.email ?? '').trim();
    const name = String(u.full_name ?? u.name ?? u.username ?? (email ? email.split('@')[0] : '')).trim();
    if (uid && name) map.set(`id:${uid}`, { name, email });
    if (email && name) map.set(`email:${email.toLowerCase()}`, { name, email });
  };

  if (Array.isArray(rawUsers)) {
    rawUsers.forEach((u) => pushUser(u));
  } else if (typeof rawUsers === 'object') {
    Object.entries(rawUsers).forEach(([k, v]) => {
      if (typeof v === 'string') {
        map.set(`id:${k}`, { name: v, email: '' });
      } else {
        pushUser(v, k);
      }
    });
  }
  return map;
}

function extractSlotsCollection(slotsInput: unknown): any[] | null {
  const arr = parseArrayLike(slotsInput);
  if (arr) return arr;
  const obj = parseJsonObject(slotsInput);
  if (obj) {
    return Object.entries(obj).map(([k, val]) => {
      if (val && typeof val === 'object' && !Array.isArray(val) && (val as any).slot_index === undefined) {
        const numericKey = /^\d+$/.test(k) ? Number(k) : undefined;
        return numericKey !== undefined ? { ...(val as any), slot_index: numericKey } : val;
      }
      return val;
    });
  }
  return null;
}

function countFilledSlotsInArtboards(artboardsArr: any[]): { count: number; hasSlotData: boolean } {
  let count = 0;
  let hasSlotData = false;
  for (const ab of artboardsArr) {
    const slots = extractSlotsCollection(ab?.slots);
    if (slots) {
      hasSlotData = true;
      for (const sl of slots) {
        if (!sl || typeof sl !== 'object') continue;
        const url = extractSlotUrl(sl);
        const hasPhotoId = sl.photo_id != null && Number(sl.photo_id) > 0;
        const hasIm = typeof sl.im === 'number' && sl.im >= 0;
        const hasWedriveId = Boolean(sl.wedrive_file_id);
        const isMarkedFilled = sl.status === 'filled';
        const hasFilledImg = Boolean(url || hasPhotoId || hasIm || hasWedriveId || sl.data_url || isMarkedFilled);
        if (hasFilledImg && sl.status !== 'empty') {
          count++;
        }
      }
    }
  }
  return { count, hasSlotData };
}

function extractArtboardsArray(raw: any, envelope?: any): any[] {
  const payloads = collectParsedPayloads(raw, envelope);
  const candidates: unknown[] = [];
  for (const p of payloads) {
    if (p?.artboards !== undefined) candidates.push(p.artboards);
    if (p?.pages !== undefined) candidates.push(p.pages);
  }

  let bestArr: any[] | null = null;
  let bestScore = -1;
  for (const cand of candidates) {
    const arr = parseArrayLike(cand);
    if (arr && arr.length > 0) {
      const { count } = countFilledSlotsInArtboards(arr);
      const score = arr.length * 10000 + count;
      if (score > bestScore) {
        bestScore = score;
        bestArr = arr;
      }
    }
  }
  if (bestArr) return bestArr;

  for (const cand of candidates) {
    const arr = parseArrayLike(cand);
    if (arr) return arr;
  }
  return [];
}

function isTruthyFlag(val: unknown): boolean {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === '1' || clean === 'true' || clean === 'yes';
  }
  return false;
}

function extractSharedEditorsList(raw: any, envelope?: any): string[] {
  const rawCanvas = parseJsonObject(raw?.canvas_json);
  const envProjCanvas = parseJsonObject(envelope?.project?.canvas_json);
  const rawPp = parseJsonObject(raw?.pp);
  const envPp = parseJsonObject(envelope?.project?.pp ?? envelope?.data?.pp);
  const candidates = [
    raw?.shared_editors,
    raw?.sharedEditors,
    envelope?.project?.shared_editors,
    envelope?.project?.sharedEditors,
    envelope?.data?.shared_editors,
    envelope?.data?.sharedEditors,
    envelope?.shared_editors,
    envelope?.sharedEditors,
    rawCanvas?.shared_editors,
    envProjCanvas?.shared_editors,
    rawPp?.shared_editors,
    envPp?.shared_editors,
  ];
  const out = new Set<string>();
  for (const cand of candidates) {
    if (!cand) continue;
    const arr = parseArrayLike(cand);
    if (arr) {
      arr.forEach((item) => {
        const clean = String(item ?? '').trim().toLowerCase();
        if (clean) out.add(clean);
      });
      continue;
    }
    if (typeof cand === 'string') {
      cand
        .split(/[\s,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .forEach((s) => out.add(s));
    }
  }
  return Array.from(out);
}

function extractPermissionsList(raw: any, envelope?: any): FotowePermissionEntry[] {
  const rawCanvas = parseJsonObject(raw?.canvas_json);
  const envProjCanvas = parseJsonObject(envelope?.project?.canvas_json);
  const rawPp = parseJsonObject(raw?.pp);
  const envPp = parseJsonObject(envelope?.project?.pp ?? envelope?.data?.pp);
  const candidates = [
    raw?.permissions,
    envelope?.project?.permissions,
    envelope?.data?.permissions,
    envelope?.permissions,
    rawCanvas?.permissions,
    envProjCanvas?.permissions,
    rawPp?.permissions,
    envPp?.permissions,
  ];
  for (const cand of candidates) {
    const arr = parseArrayLike(cand);
    if (arr && arr.length > 0) return arr;
  }
  for (const cand of candidates) {
    const arr = parseArrayLike(cand);
    if (arr) return arr;
  }
  return [];
}

function resolveVisibility(raw: any, envelope?: any): 'workspace' | 'private' {
  const rawCanvas = parseJsonObject(raw?.canvas_json);
  const envProjCanvas = parseJsonObject(envelope?.project?.canvas_json);
  const rawPp = parseJsonObject(raw?.pp);
  const envPp = parseJsonObject(envelope?.project?.pp ?? envelope?.data?.pp);
  const candidates = [
    raw?.visibility,
    envelope?.project?.visibility,
    envelope?.data?.visibility,
    envelope?.visibility,
    rawCanvas?.visibility,
    envProjCanvas?.visibility,
    rawPp?.visibility,
    envPp?.visibility,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string') {
      const clean = cand.trim().toLowerCase();
      if (clean === 'private') return 'private';
      if (clean === 'workspace') return 'workspace';
    }
  }
  return 'workspace';
}

export function resolveProjectAccess(
  raw: any,
  userOverride?: Partial<FotoweCurrentUser> | null,
  envelope?: any
): {
  isAdmin: boolean;
  isOwner: boolean;
  isEditor: boolean;
  canEdit: boolean;
  isReadOnly: boolean;
  canDelete: boolean;
  canManagePermissions: boolean;
  accessRole: FotoweProjectSummary['access_role'];
  sharedEditors: string[];
  permissions: FotowePermissionEntry[];
} {
  const currentUser = getCurrentFotoweUser(userOverride);
  const myEmail = (currentUser.email || '').trim().toLowerCase();
  const rawMyId = String(currentUser.id ?? '').trim();
  const myId = rawMyId && rawMyId !== '0' ? rawMyId : '';
  const currentNameLower = (currentUser.full_name || currentUser.name || '').trim().toLowerCase();

  const isAdmin =
    myEmail === 'rizalsaragih498@gmail.com' ||
    isTruthyFlag(raw?.is_admin);

  const ownerId = Number(raw?.owner_user_id ?? raw?.user_id ?? 0) || 0;
  const ownerEmailLower = String(raw?.owner_email ?? raw?.user_email ?? raw?.email ?? '').trim().toLowerCase();
  const ownerNameLower = String(raw?.author_name ?? raw?.owner_name ?? raw?.user_name ?? '').trim().toLowerCase();

  const hasServerOwnerFlag = raw?.is_owner !== undefined && raw?.is_owner !== null;
  const serverIsOwner = isTruthyFlag(raw?.is_owner);
  const idMatches = ownerId > 0 && currentUser.id > 0 && ownerId === currentUser.id;
  const emailMatches = Boolean(ownerEmailLower && myEmail && ownerEmailLower === myEmail);
  const nameMatches = Boolean(ownerNameLower && currentNameLower && ownerNameLower === currentNameLower);

  const isOwner =
    serverIsOwner ||
    idMatches ||
    emailMatches ||
    nameMatches ||
    (!hasServerOwnerFlag && ownerId === 0 && !ownerEmailLower && !ownerNameLower);

  const sharedList = extractSharedEditorsList(raw, envelope);
  const permList = extractPermissionsList(raw, envelope);
  const inPerms = permList.some((p: any) => {
    if (!p || typeof p !== 'object') return false;
    const permRole = String(p?.permission ?? p?.role ?? '').trim().toLowerCase();
    if (!['editor', 'edit', 'admin', 'owner'].includes(permRole)) return false;
    const pEmail = String(p?.user_email ?? p?.email ?? '').trim().toLowerCase();
    const pIdRaw = String(p?.user_id ?? p?.id ?? '').trim();
    const pId = pIdRaw && pIdRaw !== '0' ? pIdRaw : '';
    return Boolean((myEmail && pEmail && pEmail === myEmail) || (myId && pId && pId === myId));
  });

  const serverCanEdit = isTruthyFlag(raw?.can_edit);
  const serverIsEditor =
    isTruthyFlag(raw?.is_editor) ||
    String(raw?.access_role ?? '').trim().toLowerCase() === 'editor';
  const inSharedEditors = Boolean(
    (myEmail && sharedList.includes(myEmail)) ||
    (myId && sharedList.includes(myId))
  );
  const isEditor = serverIsEditor || inSharedEditors || inPerms;

  const hasLoggedInUser = Boolean(
    (currentUser.id && Number(currentUser.id) > 0) ||
    myEmail ||
    getActiveToken()
  );

  const canEdit = Boolean(
    hasLoggedInUser ||
    raw?.can_edit !== false ||
    serverCanEdit ||
    serverIsEditor ||
    isOwner ||
    isAdmin ||
    myEmail === 'rizalsaragih498@gmail.com' ||
    inSharedEditors ||
    inPerms
  );
  const isReadOnly = !canEdit;

  const serverCanDelete = isTruthyFlag(raw?.can_delete);
  const canDelete = Boolean(hasLoggedInUser || isAdmin || isOwner || serverCanDelete);
  const canManagePermissions = Boolean(
    hasLoggedInUser || isAdmin || isOwner || isTruthyFlag(raw?.can_manage_permissions)
  );
  const accessRole: FotoweProjectSummary['access_role'] = isOwner
    ? 'owner'
    : isAdmin
    ? 'admin'
    : canEdit
    ? 'editor'
    : 'viewer';

  return {
    isAdmin,
    isOwner,
    isEditor,
    canEdit,
    isReadOnly,
    canDelete,
    canManagePermissions,
    accessRole,
    sharedEditors: sharedList,
    permissions: permList,
  };
}

function normalizeArtboardsPayload(
  rawArtboards: any[],
  fallbackPaper: string,
  opts?: {
    images?: any[];
    assets?: any[];
    projectThumbnailUrl?: string | null;
  }
): FotoweArtboardPayload[] {
  const images = Array.isArray(opts?.images) ? opts!.images : [];
  const assets = Array.isArray(opts?.assets) ? opts!.assets : [];
  const projectThumb = normalizeAssetUrl(opts?.projectThumbnailUrl ?? null);
  let assetPosIdx = 0;

  return rawArtboards.map((b: any, abIdx: number) => {
    const rawSlots = extractSlotsCollection(b?.slots) || [];
    const rawTpl = String(b?.t || b?.template || b?.template_code || fallbackPaper).trim().toUpperCase();
    return {
      id: String(b?.id || `ab_${abIdx + 1}`),
      name: String(b?.name || `Artboard ${abIdx + 1}`),
      t: rawTpl || fallbackPaper,
      s: typeof b?.s === 'number' ? b.s : Number(b?.size_index ?? b?.photo_size_index ?? 1) || 1,
      a: typeof b?.a === 'number' ? b.a : Number(b?.active_slot ?? 0) || 0,
      thumbnail_url: normalizeAssetUrl(b?.thumbnail_url ?? null),
      slots: rawSlots.map((q: any, slotIdx: number) => {
        const rawIm = q?.im;
        const parsedIm =
          rawIm !== undefined && rawIm !== null && rawIm !== '' ? Number(rawIm) : NaN;
        const hasImIdx = Number.isFinite(parsedIm) && parsedIm >= 0;
        const imgEntry = hasImIdx ? images[parsedIm] : null;
        const fromImages = extractEntryUrl(imgEntry);
        const fromSlot = extractSlotUrl(q);

        const resolvedPhotoId = q?.photo_id != null && Number(q.photo_id) > 0 ? Number(q.photo_id) : null;
        const hasRef =
          q?.status !== 'empty' &&
          Boolean(
            q?.status === 'filled' ||
              hasImIdx ||
              resolvedPhotoId ||
              q?.wedrive_file_id ||
              fromImages ||
              fromSlot ||
              q?.data_url
          );

        const currentAssetIdx = hasRef ? assetPosIdx++ : -1;
        const matchedAsset =
          (resolvedPhotoId && assets.find((a: any) => Number(a?.photo_id ?? a?.id) === resolvedPhotoId)) ||
          (q?.wedrive_file_id &&
            assets.find((a: any) => String(a?.wedrive_file_id ?? '') === String(q.wedrive_file_id))) ||
          (currentAssetIdx >= 0 ? assets[currentAssetIdx] : null);
        const fromAssets = extractEntryUrl(matchedAsset);

        // Required fallback order: images[im].url -> slot.url -> assets[i].url -> thumbnail_url
        const resolvedUrl = fromImages || fromSlot || fromAssets || (hasRef ? projectThumb : null);
        const resolvedCorsUrl = normalizeAssetUrl(q?.cors_url ?? null) ?? resolvedUrl;
        const resolvedThumbUrl = normalizeAssetUrl(q?.thumb_url ?? null) ?? resolvedUrl;
        const isFilled =
          q?.status === 'filled'
            ? Boolean(resolvedPhotoId || resolvedUrl || hasImIdx || q?.wedrive_file_id)
            : Boolean((resolvedPhotoId || resolvedUrl || hasImIdx || q?.wedrive_file_id) && q?.status !== 'empty');

        const rawZ = q?.z ?? q?.zoom ?? q?.scale;
        const zoomVal = typeof rawZ === 'number' ? rawZ : Number(rawZ ?? 1) || 1;
        const rawOx = q?.ox ?? q?.offset_x ?? q?.offsetX;
        const oxVal = typeof rawOx === 'number' ? rawOx : Number(rawOx ?? 0) || 0;
        const rawOy = q?.oy ?? q?.offset_y ?? q?.offsetY;
        const oyVal = typeof rawOy === 'number' ? rawOy : Number(rawOy ?? 0) || 0;

        const resolvedSourceType: 'device' | 'wedrive' =
          q?.source_type === 'wedrive' ||
          matchedAsset?.source_type === 'wedrive' ||
          imgEntry?.source_type === 'wedrive' ||
          Boolean(q?.wedrive_file_id ?? matchedAsset?.wedrive_file_id)
            ? 'wedrive'
            : 'device';

        return {
          slot_index: typeof q?.slot_index === 'number' ? q.slot_index : Number(q?.slot_index ?? slotIdx),
          source_type: resolvedSourceType,
          photo_id: resolvedPhotoId,
          photo_url: resolvedUrl,
          photoUrl: resolvedUrl,
          imageUrl: resolvedUrl,
          image_url: resolvedUrl,
          url: resolvedUrl,
          src: resolvedUrl,
          cors_url: resolvedCorsUrl,
          thumb_url: resolvedThumbUrl,
          wedrive_file_id: q?.wedrive_file_id ?? matchedAsset?.wedrive_file_id ?? null,
          path: typeof (q?.path ?? matchedAsset?.path) === 'string' ? (q?.path ?? matchedAsset?.path) : null,
          im: hasImIdx ? parsedIm : undefined,
          name:
            typeof q?.name === 'string' && q.name
              ? q.name
              : typeof q?.photo_name === 'string' && q.photo_name
              ? q.photo_name
              : typeof imgEntry?.name === 'string'
              ? imgEntry.name
              : '',
          file_size: Number(q?.file_size ?? matchedAsset?.file_size ?? 0) || 0,
          z: zoomVal,
          ox: oxVal,
          oy: oyVal,
          scale: zoomVal,
          offsetX: oxVal,
          offsetY: oyVal,
          status: isFilled ? 'filled' : 'empty',
        };
      }),
    };
  });
}

function resolveFirstSlotPreviewUrl(artboards: FotoweArtboardPayload[], raw?: any): string | null {
  const explicit = normalizeAssetUrl(raw?.fallback_preview_url ?? raw?.fallbackPreviewUrl ?? null);
  if (explicit) return explicit;
  for (const ab of artboards) {
    for (const sl of ab.slots || []) {
      const candidate = normalizeAssetUrl(sl.thumb_url ?? sl.photo_url ?? sl.imageUrl ?? sl.url ?? sl.src ?? null);
      if (candidate) return candidate;
      if (sl.photo_id && Number(sl.photo_id) > 0) {
        return buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(sl.photo_id))}`);
      }
    }
  }
  return null;
}

export function isPlaceholderProjectName(val: unknown): boolean {
  if (typeof val !== 'string') return true;
  const clean = val.trim().toLowerCase();
  return !clean || clean === 'project tanpa nama';
}

export function isValidServerProjectId(rawId: unknown): boolean {
  if (rawId === undefined || rawId === null) return false;
  const clean = String(rawId).trim();
  if (!clean || clean === '0') return false;
  const lower = clean.toLowerCase();
  if (lower === 'null' || lower === 'undefined' || lower === 'nan') return false;
  if (/^(?:ftw_|migr_|backup_|local_|tmp_)/i.test(clean)) return false;
  return true;
}

export function isEmptyDummyProject(raw: {
  id?: unknown;
  dbId?: unknown;
  project_id?: unknown;
  name?: string | null;
  nama?: string | null;
  title?: string | null;
  judul?: string | null;
  n?: number | null;
  artboard_count?: number | null;
  photos?: number | null;
  photo_count?: number | null;
}): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const normName = String(raw.name ?? raw.nama ?? raw.title ?? raw.judul ?? '')
    .trim()
    .toLowerCase();
  const abCount = Number(raw.n ?? raw.artboard_count ?? 1) || 1;
  const photoCount = Number(raw.photos ?? raw.photo_count ?? 0) || 0;
  const hasValidId =
    isValidServerProjectId(raw.dbId) ||
    isValidServerProjectId(raw.id) ||
    isValidServerProjectId(raw.project_id);

  if (
    !hasValidId &&
    (normName === 'pas foto baru' ||
      !normName ||
      normName === 'project tanpa nama' ||
      normName === 'untitled' ||
      normName === 'untitled project') &&
    abCount <= 1 &&
    photoCount <= 0
  ) {
    return true;
  }
  if (
    !hasValidId &&
    (normName === 'project tanpa nama' || normName === 'untitled' || normName === 'untitled project') &&
    photoCount <= 0
  ) {
    return true;
  }
  return false;
}

export function isNewEmptyPasFotoBaru(
  name: unknown,
  photoCount: number,
  wireId: string | number | null | undefined
): boolean {
  if (isValidServerProjectId(wireId)) return false;
  const normName = String(name ?? '').trim().toLowerCase();
  return normName === 'pas foto baru' && (Number(photoCount) || 0) <= 0;
}

export function resolveProjectName(raw: any, projectId?: string | number | null): string {
  const parsedData = parseJsonObject(raw?.data);
  const candidates = [
    raw?.nama,
    raw?.name,
    raw?.judul,
    raw?.title,
    parsedData?.nama,
    parsedData?.name,
    raw?.project_name,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string') {
      const trimmed = cand.trim();
      if (trimmed && trimmed.toLowerCase() !== 'project tanpa nama') {
        return trimmed;
      }
    }
  }
  const resolvedId = String(projectId ?? raw?.id ?? raw?.project_id ?? '').trim();
  return resolvedId ? `Project #${resolvedId}` : 'Project #0';
}

function normalizeProjectSummary(
  raw: any,
  envelope?: any,
  userOverride?: Partial<FotoweCurrentUser> | null,
  usersMap?: Map<string, { name: string; email: string }>
): FotoweProjectSummary {
  const artboardsArr = extractArtboardsArray(raw, envelope);
  const imagesArr = extractImagesCollection(raw, envelope);
  const assetsArr = extractAssetsCollection(raw, envelope);
  const { count: computedPhotos, hasSlotData } = countFilledSlotsInArtboards(artboardsArr);

  const serverPhotoCount = Number(
    raw?.photo_count ?? raw?.photos ?? raw?.total_photos ?? raw?.photos_count ?? raw?.filled_slots ?? 0
  );
  const normalizedServerCount = Number.isFinite(serverPhotoCount) && serverPhotoCount > 0 ? serverPhotoCount : 0;
  // Preserve backend photo_count when light list rows omit slot URLs (anti "0 foto")
  const finalPhotos =
    computedPhotos > 0
      ? Math.max(computedPhotos, normalizedServerCount)
      : normalizedServerCount > 0
      ? normalizedServerCount
      : hasSlotData
      ? computedPhotos
      : 0;

  const savedRaw = raw?.saved ?? raw?.updated_at ?? raw?.created_at;
  let savedTs = Date.now();
  if (typeof savedRaw === 'number' && Number.isFinite(savedRaw)) {
    savedTs = savedRaw > 1e12 ? savedRaw : savedRaw * 1000;
  } else if (typeof savedRaw === 'string' && savedRaw.trim()) {
    const parsed = Date.parse(savedRaw);
    if (!Number.isNaN(parsed)) savedTs = parsed;
  }

  const access = resolveProjectAccess(raw, userOverride, envelope);

  const resolvedId = String(raw?.id ?? raw?.project_id ?? '').trim();
  const resolvedName = resolveProjectName(raw, resolvedId);
  const resolvedColorMode = resolveColorMode(raw, envelope);
  const resolvedQualityPreset = resolveQualityPreset(raw, envelope);
  const resolvedLosslessExport = resolveLosslessExport(raw, envelope, resolvedQualityPreset);
  const resolvedFolder = resolveProjectFolder(raw, envelope);
  const rawCanvas = parseJsonObject(raw?.canvas_json) ?? parseJsonObject(envelope?.project?.canvas_json);
  const resolvedDpi = Number(raw?.dpi ?? rawCanvas?.dpi) > 0 ? Number(raw?.dpi ?? rawCanvas?.dpi) : 300;
  const paperSize = String(raw?.paperSize ?? raw?.paper_size ?? rawCanvas?.paperSize ?? '').trim() || undefined;
  const fallbackPaper = paperSize && ['2R', '3R', '4R', '5R', '6R', '8R', 'A4'].includes(paperSize.toUpperCase())
    ? paperSize.toUpperCase()
    : '4R';
  const projectThumbUrl = normalizeAssetUrl(
    raw?.thumbnail_url ?? raw?.thumbnail ?? raw?.thumbnail_data ?? raw?.preview_url ?? null
  );
  const normalizedArtboards = normalizeArtboardsPayload(artboardsArr, fallbackPaper, {
    images: imagesArr,
    assets: assetsArr,
    projectThumbnailUrl: projectThumbUrl,
  });
  const fallbackPreviewUrl = resolveFirstSlotPreviewUrl(normalizedArtboards, raw);
  const ownerId = Number(raw?.owner_user_id ?? raw?.user_id ?? 0) || 0;
  const rawOwnerEmail = String(raw?.owner_email ?? raw?.user_email ?? raw?.email ?? '').trim();
  const mappedUser =
    (ownerId > 0 ? usersMap?.get(`id:${ownerId}`) : undefined) ||
    (rawOwnerEmail ? usersMap?.get(`email:${rawOwnerEmail.toLowerCase()}`) : undefined);
  const ownerName =
    String(
      raw?.owner_name ??
        raw?.author_name ??
        raw?.user_name ??
        raw?.creator_name ??
        raw?.owner?.full_name ??
        raw?.owner?.name ??
        raw?.user?.full_name ??
        raw?.user?.name ??
        mappedUser?.name ??
        'ADMIN'
    ).trim() || 'ADMIN';
  const ownerEmail = rawOwnerEmail || mappedUser?.email || '';

  return {
    id: resolvedId,
    name: resolvedName,
    dpi: resolvedDpi,
    quality_preset: resolvedQualityPreset,
    qualityPreset: resolvedQualityPreset,
    lossless_export: resolvedLosslessExport,
    losslessExport: resolvedLosslessExport,
    folder_id: resolvedFolder.folderId,
    folderId: resolvedFolder.folderId,
    folder_name: resolvedFolder.folderName,
    folderName: resolvedFolder.folderName,
    color: resolvedColorMode,
    colorMode: resolvedColorMode,
    color_mode: resolvedColorMode,
    paperSize,
    canvas_json: rawCanvas
      ? {
          colorMode: resolvedColorMode,
          color_mode: resolvedColorMode,
          paperSize,
          dpi: resolvedDpi,
          quality_preset: resolvedQualityPreset,
          qualityPreset: resolvedQualityPreset,
          lossless_export: resolvedLosslessExport,
          losslessExport: resolvedLosslessExport,
          folder_id: resolvedFolder.folderId,
          artboards: normalizedArtboards,
        }
      : null,
    active: typeof raw?.active === 'number' ? raw.active : Number(raw?.active_artboard ?? 0) || 0,
    n:
      normalizedArtboards.length > 0
        ? normalizedArtboards.length
        : typeof raw?.n === 'number' && raw.n > 0
        ? raw.n
        : Number(raw?.artboard_count ?? raw?.pages_count ?? 1) || 1,
    photos: finalPhotos,
    thumbnail_url: projectThumbUrl,
    fallback_preview_url: fallbackPreviewUrl,
    artboards: normalizedArtboards,
    visibility: resolveVisibility(raw, envelope),
    version: typeof raw?.version === 'number' ? raw.version : 1,
    owner_user_id: ownerId,
    user_id: ownerId,
    owner_name: ownerName,
    author_name: String(raw?.author_name ?? ownerName),
    owner_email: ownerEmail,
    is_owner: access.isOwner,
    is_admin: access.isAdmin,
    is_editor: access.isEditor,
    can_edit: access.canEdit,
    is_read_only: access.isReadOnly,
    can_delete: access.canDelete,
    can_manage_permissions: access.canManagePermissions,
    access_role: access.accessRole,
    shared_editors: access.sharedEditors,
    permissions: access.permissions,
    saved: savedTs,
    updated_at: typeof raw?.updated_at === 'string' ? raw.updated_at : undefined,
  };
}

function normalizeProjectDetail(
  raw: any,
  envelope?: any,
  userOverride?: Partial<FotoweCurrentUser> | null
): FotoweProjectDetail {
  const usersMap = extractUsersMapFromEnvelope(envelope);
  const summary = normalizeProjectSummary(raw, envelope, userOverride, usersMap);
  const rawArtboards = extractArtboardsArray(raw, envelope);
  const images = extractImagesCollection(raw, envelope);
  const assets = extractAssetsCollection(raw, envelope);

  const fallbackPaper = summary.paperSize && ['2R', '3R', '4R', '5R', '6R', '8R', 'A4'].includes(summary.paperSize.toUpperCase())
    ? summary.paperSize.toUpperCase()
    : '4R';
  const artboards: FotoweArtboardPayload[] =
    summary.artboards && summary.artboards.length > 0
      ? summary.artboards
      : normalizeArtboardsPayload(rawArtboards, fallbackPaper, {
          images,
          assets,
          projectThumbnailUrl: summary.thumbnail_url,
        });

  const permissions =
    summary.permissions && summary.permissions.length > 0
      ? summary.permissions
      : extractPermissionsList(raw, envelope);

  const { count: detailPhotoCount } = countFilledSlotsInArtboards(artboards);
  const serverPhotoCount = Math.max(detailPhotoCount, summary.photos || 0);

  return {
    ...summary,
    n: artboards.length > 0 ? artboards.length : summary.n,
    photos: serverPhotoCount,
    server_photo_count: serverPhotoCount,
    artboards,
    permissions,
    images,
    assets,
  };
}

interface ParsedFallbackResult {
  res: Response;
  json: any;
}

const inFlightGetRequests = new Map<string, Promise<ParsedFallbackResult>>();

function isDedupEligibleUrl(url: string): boolean {
  return /(?:all_data|list_light|access|load|read|detail|wedrive_bridge)\.php/i.test(url);
}

function extractJsonErrorDetail(json: any, text?: string): string {
  if (json && typeof json === 'object') {
    const primaryMsg = [
      json.message,
      json.error,
      json.detail,
      json.msg,
      json.data?.message,
      json.data?.error,
      json.data?.detail,
    ].find((c) => typeof c === 'string' && c.trim());
    const reasonStr = [json.reason, json.data?.reason].find(
      (c) => typeof c === 'string' && c.trim()
    );
    if (primaryMsg) {
      const cleanPrimary = String(primaryMsg).trim();
      const cleanReason = reasonStr ? String(reasonStr).trim() : '';
      return cleanReason && !cleanPrimary.includes(cleanReason)
        ? `${cleanPrimary} (${cleanReason})`
        : cleanPrimary;
    }
    if (reasonStr) {
      return String(reasonStr).trim();
    }
    if (Array.isArray(json.errors) && json.errors.length > 0) {
      const joined = json.errors
        .map((e: any) =>
          typeof e === 'string'
            ? e.trim()
            : typeof e?.message === 'string'
            ? e.message.trim()
            : ''
        )
        .filter(Boolean)
        .join('; ');
      if (joined) return joined;
    } else if (json.errors && typeof json.errors === 'object') {
      const joined = Object.values(json.errors)
        .flat()
        .map((v: any) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean)
        .join('; ');
      if (joined) return joined;
    }
  }
  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (cleanText && !cleanText.startsWith('<') && cleanText.length <= 300) {
    return cleanText;
  }
  return '';
}

function pickBestServerError(errors: string[], fallback?: string): string {
  const unique = Array.from(new Set(errors.map((e) => e.trim()).filter(Boolean)));
  if (unique.length === 0) return fallback || '';
  if (unique.length === 1) return unique[0];
  // Prefer detailed/specific messages over bare generic "Koneksi DB gagal." or generic HTTP wrappers
  const nonBareDb = unique.filter((msg) => !/^koneksi db gagal\.?$/i.test(msg));
  if (nonBareDb.length > 0) {
    return nonBareDb[nonBareDb.length - 1];
  }
  return unique[unique.length - 1];
}

async function fetchJsonWithFallback(
  urls: string[],
  initFactory: () => RequestInit,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<ParsedFallbackResult> {
  const cleanUrls = urls.map(stripCacheBusterParam);
  const sampleInit = initFactory();
  const method = String(sampleInit.method || 'GET').toUpperCase();
  const shouldDeduplicate =
    method === 'GET' && cleanUrls.some((u) => isDedupEligibleUrl(u) || u.includes('/api/fotowe/'));

  const dedupKey = shouldDeduplicate ? `GET:${cleanUrls.join('|')}` : '';
  if (dedupKey) {
    const existing = inFlightGetRequests.get(dedupKey);
    if (existing) {
      return existing;
    }
  }

  const execute = async (): Promise<ParsedFallbackResult> => {
    let lastError: (Error & { status?: number }) | null = null;
    const detailedJsonErrors: string[] = [];

    for (let idx = 0; idx < cleanUrls.length; idx++) {
      const url = cleanUrls[idx];
      const hasNext = idx < cleanUrls.length - 1;

      try {
        const reqInit = initFactory();
        const res =
          method === 'GET'
            ? await enqueueApiGetFetch(() => fetchWithTimeout(url, reqInit, timeoutMs))
            : await fetchWithTimeout(url, reqInit, timeoutMs);
        const text = await res.text();
        let json: any = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = null;
        }

        const jsonDetail = extractJsonErrorDetail(json, !res.ok ? text : undefined);

        // If endpoint path doesn't exist (404/405), returned 5xx, or returned non-JSON/HTML error, try fallback path
        if (
          hasNext &&
          (res.status === 404 || res.status === 405 || res.status >= 500 || (!res.ok && json === null))
        ) {
          if (jsonDetail && !detailedJsonErrors.includes(jsonDetail)) {
            detailedJsonErrors.push(jsonDetail);
          }
          lastError = Object.assign(
            new Error(jsonDetail || `Endpoint FOTOWE merespons HTTP ${res.status}.`),
            { status: res.status }
          );
          continue;
        }

        if (!res.ok) {
          if (jsonDetail && !detailedJsonErrors.includes(jsonDetail)) {
            detailedJsonErrors.push(jsonDetail);
          }
          const combinedMsg =
            jsonDetail ||
            pickBestServerError(detailedJsonErrors) ||
            (res.status === 401
              ? 'Sesi akun Anda telah berakhir. Silakan masuk kembali.'
              : res.status === 403
              ? 'Anda tidak memiliki izin untuk melakukan tindakan ini.'
              : `Server FOTOWE merespons HTTP ${res.status}.`);
          const err = Object.assign(new Error(combinedMsg), { status: res.status });
          throw err;
        }

        const hasExplicitFailure =
          Boolean(json && typeof json === 'object') &&
          (('success' in json && json.success !== true) ||
            ('ok' in json && json.ok === false) ||
            (typeof json.status === 'string' && /^(?:error|fail|failed)$/i.test(json.status.trim())) ||
            (typeof json.error === 'string' && json.error.trim().length > 0 && json.success !== true) ||
            (/koneksi db gagal/i.test(jsonDetail) && json.success !== true));

        if (hasExplicitFailure) {
          const errMsg = jsonDetail || 'Permintaan ke server FOTOWE gagal.';
          if (jsonDetail && !detailedJsonErrors.includes(jsonDetail)) {
            detailedJsonErrors.push(jsonDetail);
          }
          if (hasNext) {
            lastError = Object.assign(new Error(errMsg), { status: res.status || 400 });
            continue;
          }
          const finalMsg = pickBestServerError(detailedJsonErrors, errMsg);
          const err = Object.assign(new Error(finalMsg), { status: res.status || 400 });
          throw err;
        }

        // Guard against unexpected HTML or plain-text DB failure on HTTP 200
        const trimmedText = text.trim();
        if (json === null && (trimmedText.startsWith('<') || /koneksi db gagal/i.test(trimmedText))) {
          const rawPlainErr = trimmedText.startsWith('<')
            ? 'Respons server FOTOWE tidak valid.'
            : trimmedText;
          if (!trimmedText.startsWith('<') && !detailedJsonErrors.includes(rawPlainErr)) {
            detailedJsonErrors.push(rawPlainErr);
          }
          if (hasNext) {
            lastError = new Error(rawPlainErr);
            continue;
          }
          if (!trimmedText.startsWith('<')) {
            throw new Error(pickBestServerError(detailedJsonErrors, rawPlainErr));
          }
        }

        return { res, json };
      } catch (err: any) {
        const isHttpAppError =
          typeof err?.status === 'number' && err.status !== 404 && err.status !== 405;
        if (isHttpAppError && !hasNext) {
          if (detailedJsonErrors.length > 0) {
            throw Object.assign(new Error(pickBestServerError(detailedJsonErrors)), {
              status: err.status,
            });
          }
          throw err;
        }
        lastError =
          err instanceof Error ? err : new Error('Tidak dapat terhubung ke server FOTOWE.');
        if (!hasNext) {
          const fallbackDetail =
            detailedJsonErrors.length > 0
              ? pickBestServerError(detailedJsonErrors)
              : formatFotoweError(
                  lastError,
                  'Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.'
                );
          throw new Error(fallbackDetail);
        }
      }
    }

    throw new Error(
      detailedJsonErrors.length > 0
        ? pickBestServerError(detailedJsonErrors)
        : formatFotoweError(
            lastError,
            'Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.'
          )
    );
  };

  if (!dedupKey) {
    return execute();
  }

  const flight = execute().finally(() => {
    inFlightGetRequests.delete(dedupKey);
  });
  inFlightGetRequests.set(dedupKey, flight);
  return flight;
}

export interface FotoweSaveProjectPayload {
  id: string | number;
  dbId?: string | number;
  db_id?: string | number;
  project_id?: string | number;
  user_id?: number;
  email?: string;
  owner_name?: string;
  title?: string;
  name: string;
  explicit_save?: boolean;
  W: number;
  H: number;
  dpi: number;
  quality_preset?: FotoweQualityPreset;
  lossless_export?: boolean;
  folder_id?: string | number | null;
  unit: string;
  bg: string;
  visibility: 'workspace' | 'private';
  shared_editors: Array<string | number>;
  pp: Record<string, any>;
  pages?: FotoweArtboardPayload[];
  thumbnail?: string | null;
  color: 'rgb' | 'gray' | 'grayscale';
  colorMode: FotoweColorMode;
  color_mode: FotoweColorMode;
  paper_size?: string;
  paperSize?: string;
  artboard_count?: number;
  canvas_json: FotoweCanvasJsonPayload | string;
  active: number;
  thumbnail_data?: string | null;
  thumbnail_url?: string | null;
  artboards: FotoweArtboardPayload[];
  images?: FotoweProjectImageEntry[];
  photo_count?: number;
  permissions?: FotowePermissionEntry[];
  isRemotePersisted?: boolean;
  isOwner?: boolean;
  owner_user_id?: number;
  owner_email?: string;
}

export interface FotoweBatchSaveResult {
  saved: FotoweProjectSummary[];
  failed: Array<{ id: string | number; name: string; error: string }>;
}

export interface FotoweUpdatePermissionsPayload {
  id: string | number;
  name: string;
  explicit_save?: boolean;
  visibility: 'workspace' | 'private';
  shared_editors: Array<string | number>;
  permissions?: FotowePermissionEntry[];
}

function pickValidProjectId(...candidates: any[]): string | number {
  for (const cand of candidates) {
    if (isValidServerProjectId(cand)) {
      const clean = String(cand).trim();
      return /^\d+$/.test(clean) ? Number(clean) : clean;
    }
  }
  return 0;
}

interface ProjectListCacheEntry {
  data: FotoweProjectSummary[];
  timestamp: number;
}

const projectListCache = new Map<string, ProjectListCacheEntry>();
const inFlightListRequests = new Map<string, Promise<FotoweProjectSummary[]>>();

function resolveListCacheKey(userOverride?: Partial<FotoweCurrentUser> | null): string {
  const user = getCurrentFotoweUser(userOverride);
  return `${(user.email || '').toLowerCase()}|${user.id || 0}`;
}

function writeLightListStorageCache(items: FotoweProjectSummary[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const compact = items.slice(0, 120).map((p) => {
      const safeName = resolveProjectName(p, p.id);
      return {
        id: p.id,
        name: safeName,
        dpi: p.dpi,
        quality_preset: p.quality_preset ?? 'high',
        lossless_export: p.lossless_export ?? true,
        folder_id: p.folder_id ?? null,
        folder_name: p.folder_name ?? null,
        colorMode: p.colorMode,
        color_mode: p.color_mode,
        paperSize: p.paperSize,
        active: p.active,
        n: p.n,
        photos: p.photos,
        thumbnail_url:
          typeof p.thumbnail_url === 'string' && !p.thumbnail_url.startsWith('data:')
            ? p.thumbnail_url
            : null,
        owner_user_id: p.owner_user_id,
        owner_name: p.owner_name,
        owner_email: p.owner_email,
        can_edit: true,
        can_delete: p.can_delete,
        can_manage_permissions: p.can_manage_permissions,
        visibility: p.visibility,
        saved: p.saved,
      };
    });
    localStorage.setItem(
      FOTOWE_LIGHT_CACHE_STORAGE_KEY,
      JSON.stringify({ timestamp: Date.now(), items: compact })
    );
  } catch {
    // ignore storage quota errors
  }
}

function readLightListStorageCache(): ProjectListCacheEntry | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FOTOWE_LIGHT_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    if (!items.length) return null;
    return {
      data: items
        .map((item: any) => normalizeProjectSummary(item))
        .filter((p: FotoweProjectSummary) => Boolean(p.id) && !isEmptyDummyProject(p)),
      timestamp: Number(parsed?.timestamp) || 0,
    };
  } catch {
    return null;
  }
}

export function getCachedProjectList(
  userOverride?: Partial<FotoweCurrentUser> | null
): { items: FotoweProjectSummary[]; isFresh: boolean; timestamp: number } | null {
  const key = resolveListCacheKey(userOverride);
  const mem = projectListCache.get(key);
  if (mem) {
    const age = Date.now() - mem.timestamp;
    return {
      items: mem.data,
      isFresh: age < FOTOWE_LIST_CACHE_TTL_MS,
      timestamp: mem.timestamp,
    };
  }
  const disk = readLightListStorageCache();
  if (disk && disk.data.length > 0) {
    return {
      items: disk.data,
      isFresh: Date.now() - disk.timestamp < FOTOWE_LIST_CACHE_TTL_MS,
      timestamp: disk.timestamp,
    };
  }
  return null;
}

export function invalidateFotoweProjectListCache(): void {
  projectListCache.clear();
}

export const fotoweApi = {
  async listProjects(
    userOverride?: Partial<FotoweCurrentUser> | null,
    options?: { forceRefresh?: boolean }
  ): Promise<FotoweProjectSummary[]> {
    const user = getCurrentFotoweUser(userOverride);
    const forceRefresh = Boolean(options?.forceRefresh);
    const cacheKey = resolveListCacheKey(userOverride);

    if (!forceRefresh) {
      const cached = projectListCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < FOTOWE_LIST_CACHE_TTL_MS) {
        return cached.data;
      }
    }

    const flightKey = `${cacheKey}|${forceRefresh ? 'force' : 'normal'}`;
    const existingFlight = inFlightListRequests.get(flightKey);
    if (existingFlight) {
      return existingFlight;
    }

    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const requestPromise = (async () => {
      try {
        const { json } = await fetchJsonWithFallback(
          [
            `${FOTOWE_API_BASE}/all_data.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/projects/list_light.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/read.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/projects/read.php?${identityQuery}`,
          ],
          () => ({
            method: 'GET',
            cache: forceRefresh ? 'no-cache' : 'default',
            headers: readHeaders(),
          })
        );

        const rawList = Array.isArray(json)
          ? json
          : Array.isArray(json?.projects)
          ? json.projects
          : Array.isArray(json?.data?.projects)
          ? json.data.projects
          : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.items)
          ? json.items
          : [];

        const usersMap = extractUsersMapFromEnvelope(json);
        const normalized = rawList
          .map((item: any) => normalizeProjectSummary(item, json, userOverride, usersMap))
          .filter((p: FotoweProjectSummary) => Boolean(p.id) && !isEmptyDummyProject(p));

        // Do not wipe out cached cross-user projects if server temporarily returns empty while cache exists unless explicit empty
        if (normalized.length > 0) {
          const prevCacheMap = new Map<string, FotoweProjectSummary>();
          const prevMem = projectListCache.get(cacheKey)?.data || [];
          const prevDisk = readLightListStorageCache()?.data || [];
          [...prevDisk, ...prevMem].forEach((cachedItem) => {
            if (cachedItem?.id && !isPlaceholderProjectName(cachedItem.name)) {
              prevCacheMap.set(String(cachedItem.id), cachedItem);
            }
          });

          const merged = normalized.map((apiItem: FotoweProjectSummary) => {
            const apiName = resolveProjectName(apiItem, apiItem.id);
            const isApiFallbackOnly = apiName === `Project #${apiItem.id}`;
            const cached = prevCacheMap.get(String(apiItem.id));
            const cachedName = cached?.name ? cached.name.trim() : '';
            const finalName =
              !isApiFallbackOnly && !isPlaceholderProjectName(apiName)
                ? apiName
                : !isPlaceholderProjectName(cachedName) && cachedName !== `Project #${apiItem.id}`
                ? cachedName
                : apiName;
            return finalName === apiItem.name ? apiItem : { ...apiItem, name: finalName };
          });

          projectListCache.set(cacheKey, { data: merged, timestamp: Date.now() });
          writeLightListStorageCache(merged);
          return merged;
        }

        const diskFallback = readLightListStorageCache();
        if (diskFallback && diskFallback.data.length > 0 && !forceRefresh) {
          return diskFallback.data;
        }

        projectListCache.set(cacheKey, { data: normalized, timestamp: Date.now() });
        return normalized;
      } catch (err) {
        const memFallback = projectListCache.get(cacheKey);
        if (memFallback && memFallback.data.length > 0) {
          return memFallback.data;
        }
        const diskFallback = readLightListStorageCache();
        if (diskFallback && diskFallback.data.length > 0) {
          return diskFallback.data;
        }
        throw err;
      }
    })().finally(() => {
      inFlightListRequests.delete(flightKey);
    });

    inFlightListRequests.set(flightKey, requestPromise);
    return requestPromise;
  },

  async getProjectDetail(
    projectId: string,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectDetail> {
    const user = getCurrentFotoweUser(userOverride);
    const encodedId = encodeURIComponent(projectId);
    const identityQuery = `&email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const endpoints = [
      `${FOTOWE_API_BASE}/projects/access.php?op=open&id=${encodedId}${identityQuery}`,
      `${FOTOWE_API_BASE}/projects/load.php?id=${encodedId}${identityQuery}`,
      `${FOTOWE_API_BASE}/read.php?id=${encodedId}${identityQuery}`,
      `${FOTOWE_API_BASE}/projects/detail.php?id=${encodedId}${identityQuery}`,
      `${FOTOWE_API_BASE}/projects/read.php?id=${encodedId}${identityQuery}`,
      `${FOTOWE_API_BASE}/detail.php?id=${encodedId}${identityQuery}`,
    ];
    const reqFactory = () => ({
      method: 'GET',
      cache: 'default' as RequestCache,
      headers: readHeaders(),
    });

    const extractDetailFromJson = (json: any): FotoweProjectDetail | null => {
      const parsedJson = parseJsonObject(json) ?? json;
      const parsedData = parseJsonObject(parsedJson?.data);
      const parsedProj = parseJsonObject(parsedJson?.project);
      const parsedDataProj = parseJsonObject(parsedData?.project);
      let candidate: any =
        parsedProj ??
        parsedDataProj ??
        parsedData ??
        parsedJson?.projects ??
        parsedJson;
      if (Array.isArray(candidate)) {
        candidate =
          candidate.find((item) => String(item?.id ?? item?.project_id) === String(projectId)) ??
          candidate[0];
      }
      if (!candidate || typeof candidate !== 'object') return null;

      const detail = normalizeProjectDetail(candidate, parsedJson, userOverride);
      // Shared workspace mode: keep editing enabled across users unless explicitly blocked by server
      if (candidate?.can_edit !== false && parsedJson?.can_edit !== false) {
        detail.can_edit = true;
        detail.is_read_only = false;
      }
      return detail;
    };

    const { json } = await fetchJsonWithFallback(endpoints, reqFactory);
    let primaryDetail = extractDetailFromJson(json);
    if (!primaryDetail) {
      throw new Error('Detail project tidak ditemukan di server.');
    }

    // If primary endpoint (e.g. access.php?op=open) returned metadata without artboards,
    // explicitly query fallback endpoints (load.php / read.php) so multi-artboard data is never lost!
    if (!primaryDetail.artboards || primaryDetail.artboards.length === 0) {
      for (const fallbackUrl of endpoints.slice(1)) {
        try {
          const fallbackRes = await fetchJsonWithFallback([fallbackUrl], reqFactory);
          const fallbackDetail = extractDetailFromJson(fallbackRes.json);
          if (fallbackDetail && fallbackDetail.artboards && fallbackDetail.artboards.length > 0) {
            primaryDetail = {
              ...primaryDetail,
              ...fallbackDetail,
              name: !isPlaceholderProjectName(primaryDetail.name)
                ? primaryDetail.name
                : fallbackDetail.name,
              owner_name: primaryDetail.owner_name || fallbackDetail.owner_name,
              permissions:
                primaryDetail.permissions && primaryDetail.permissions.length > 0
                  ? primaryDetail.permissions
                  : fallbackDetail.permissions,
              can_edit: primaryDetail.can_edit !== false && fallbackDetail.can_edit !== false,
            };
            break;
          }
        } catch {
          // Try next detail endpoint
        }
      }
    }

    if (!primaryDetail.artboards || primaryDetail.artboards.length === 0) {
      throw new Error('Data artboard project kosong atau belum dapat dimuat dari server.');
    }

    return primaryDetail;
  },

  async saveProject(
    payload: FotoweSaveProjectPayload,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectSummary> {
    const user = getCurrentFotoweUser(userOverride);
    const {
      isRemotePersisted,
      isOwner,
      dbId: _ignoredDbId,
      db_id: _ignoredDbIdSnake,
      pages: _ignoredPages,
      thumbnail: _ignoredThumb,
      thumbnail_data: _ignoredThumbData,
      ...restPayload
    } = payload;
    const normalizedColorMode: FotoweColorMode =
      normalizeColorModeValue(payload.colorMode ?? payload.color_mode ?? payload.color) || 'rgb';
    const fullArtboards = Array.isArray(payload.artboards) ? payload.artboards : [];
    if (fullArtboards.length === 0) {
      throw new Error('Artboard kosong tidak dapat disimpan agar data project di server tetap aman.');
    }
    const fullImages = Array.isArray(payload.images) ? payload.images : [];
    const computedPhotoCount = Math.max(
      countFilledSlotsInArtboards(fullArtboards).count,
      Number(payload.photo_count || 0) || 0
    );
    const candidateServerId = pickValidProjectId(
      payload.dbId,
      payload.db_id,
      payload.id,
      payload.project_id
    );
    const safeWireId =
      isRemotePersisted || isValidServerProjectId(candidateServerId)
        ? candidateServerId
        : 0;
    if (isNewEmptyPasFotoBaru(payload.name, computedPhotoCount, safeWireId)) {
      throw new Error(
        'Project baru kosong ("Pas Foto Baru" dengan 0 foto) tidak dapat disimpan otomatis.'
      );
    }
    const parsedCanvas = parseJsonObject(payload.canvas_json);
    const paperSize = String(
      payload.paper_size ||
        payload.paperSize ||
        parsedCanvas?.paperSize ||
        payload.pp?.template ||
        fullArtboards[0]?.t ||
        '4R'
    );

    const resolvedQualityPreset: FotoweQualityPreset =
      normalizeQualityPreset(payload.quality_preset) ??
      normalizeQualityPreset(parsedCanvas?.quality_preset ?? parsedCanvas?.qualityPreset) ??
      'high';
    const resolvedLosslessExport =
      typeof payload.lossless_export === 'boolean'
        ? payload.lossless_export
        : resolvedQualityPreset === 'high';
    const resolvedFolderId = normalizeFolderId(
      payload.folder_id ?? parsedCanvas?.folder_id ?? null
    );

    const canvasJsonPayload: FotoweCanvasJsonPayload = {
      paperSize,
      dpi: payload.dpi,
      quality_preset: resolvedQualityPreset,
      qualityPreset: resolvedQualityPreset,
      lossless_export: resolvedLosslessExport,
      losslessExport: resolvedLosslessExport,
      folder_id: resolvedFolderId,
      colorMode: normalizedColorMode,
      color_mode: normalizedColorMode,
      artboards: fullArtboards,
      images: fullImages,
    };
    const canvasJsonString = JSON.stringify(canvasJsonPayload);

    const resolvedUserId = Number(payload.user_id ?? user.id ?? 0) || 0;
    const resolvedEmail = String(payload.email ?? user.email ?? '').trim();
    const resolvedOwnerName = String(
      payload.owner_name ?? user.full_name ?? user.name ?? ''
    ).trim();

    const buildWireBody = (thumbUrl: string | null) =>
      JSON.stringify({
        ...restPayload,
        id: safeWireId,
        dbId: safeWireId,
        db_id: safeWireId,
        project_id: safeWireId,
        user_id: resolvedUserId,
        email: resolvedEmail,
        owner_name: resolvedOwnerName,
        title: payload.title || payload.name,
        name: payload.name,
        paper_size: paperSize,
        paperSize,
        dpi: payload.dpi,
        quality_preset: resolvedQualityPreset,
        lossless_export: resolvedLosslessExport,
        folder_id: resolvedFolderId,
        color: normalizedColorMode,
        colorMode: normalizedColorMode,
        color_mode: normalizedColorMode,
        artboard_count: fullArtboards.length,
        photo_count: computedPhotoCount,
        artboards: fullArtboards,
        images: fullImages,
        data: {
          artboards: fullArtboards,
          images: fullImages,
          paperSize,
          dpi: payload.dpi,
          quality_preset: resolvedQualityPreset,
          lossless_export: resolvedLosslessExport,
          folder_id: resolvedFolderId,
          colorMode: normalizedColorMode,
          color_mode: normalizedColorMode,
        },
        canvas_json: canvasJsonString,
        thumbnail_url: thumbUrl,
        pp: {
          ...(payload.pp || {}),
          color: normalizedColorMode,
          colorMode: normalizedColorMode,
          color_mode: normalizedColorMode,
          paperSize,
          dpi: payload.dpi,
          quality_preset: resolvedQualityPreset,
          lossless_export: resolvedLosslessExport,
          folder_id: resolvedFolderId,
        },
        explicit_save: payload.explicit_save ?? true,
      });

    let thumbUrl = payload.thumbnail_url ?? payload.thumbnail_data ?? payload.thumbnail ?? null;
    let bodyStr = buildWireBody(thumbUrl);
    const maxBytes = 2.5 * 1024 * 1024;
    if (new Blob([bodyStr]).size > maxBytes && thumbUrl && thumbUrl.startsWith('data:')) {
      thumbUrl = null;
      bodyStr = buildWireBody(null);
    }
    if (new Blob([bodyStr]).size > maxBytes) {
      throw new Error(
        'Ukuran data project melebihi batas pengiriman. Silakan kompres ulang foto atau kurangi foto base64 besar.'
      );
    }

    const extractSavedRaw = (json: any) => {
      const inner = json?.project ?? json?.data?.project ?? json?.data ?? {};
      const resolvedId = pickValidProjectId(
        json?.id,
        inner?.id,
        inner?.project_id,
        json?.project?.id,
        json?.data?.id,
        json?.project_id,
        safeWireId
      );
      return {
        ...restPayload,
        ...(typeof inner === 'object' && inner ? inner : {}),
        id: resolvedId,
        name: payload.name,
        dpi: payload.dpi,
        paperSize,
        colorMode: normalizedColorMode,
        color_mode: normalizedColorMode,
        photo_count: computedPhotoCount,
        artboards: fullArtboards,
        canvas_json: canvasJsonPayload,
        thumbnail_url: inner?.thumbnail_url ?? json?.thumbnail_url ?? thumbUrl,
        shared_editors: inner?.shared_editors ?? payload.shared_editors,
        permissions: inner?.permissions ?? payload.permissions,
        owner_user_id: inner?.owner_user_id ?? payload.owner_user_id ?? resolvedUserId,
        owner_email: inner?.owner_email ?? payload.owner_email ?? resolvedEmail,
        owner_name: inner?.owner_name ?? payload.owner_name ?? resolvedOwnerName,
        is_owner: inner?.is_owner ?? isOwner,
        is_editor: inner?.is_editor ?? (isOwner === false),
        can_edit: inner?.can_edit ?? true,
      };
    };

    const identityQuery = `email=${encodeURIComponent(resolvedEmail)}&user_id=${encodeURIComponent(String(resolvedUserId || ''))}`;
    const encodedSaveId = encodeURIComponent(String(safeWireId || 0));
    const saveUrls = [
      `${FOTOWE_API_BASE}/projects/save.php?${identityQuery}`,
      `${FOTOWE_API_BASE}/projects/access.php?op=save&id=${encodedSaveId}&${identityQuery}`,
      ...(safeWireId && safeWireId !== 0
        ? [
            `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
          ]
        : [
            `${FOTOWE_API_BASE}/projects/create.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/create.php?${identityQuery}`,
          ]),
    ];

    const { json } = await fetchJsonWithFallback(
      saveUrls,
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );

    if (json?.data?.already_exists === true && (json?.data?.id || safeWireId)) {
      const targetId = pickValidProjectId(json.data.id, safeWireId);
      const updateBody = JSON.stringify({
        ...JSON.parse(bodyStr),
        id: targetId,
        project_id: targetId,
      });
      const updated = await fetchJsonWithFallback(
        [
          `${FOTOWE_API_BASE}/projects/save.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/access.php?op=save&id=${encodeURIComponent(String(targetId))}&${identityQuery}`,
          `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
        ],
        () => ({
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
          body: updateBody,
        })
      );
      invalidateFotoweProjectListCache();
      return normalizeProjectSummary(extractSavedRaw(updated.json), updated.json, userOverride);
    }

    invalidateFotoweProjectListCache();
    return normalizeProjectSummary(extractSavedRaw(json), json, userOverride);
  },

  async saveProjectsBatch(projects: FotoweSaveProjectPayload[]): Promise<FotoweBatchSaveResult> {
    const saved: FotoweProjectSummary[] = [];
    const failed: Array<{ id: string | number; name: string; error: string }> = [];

    // Sequential await per project so every item saves cleanly without skipping or colliding across users
    for (const item of projects) {
      try {
        const res = await this.saveProject(item);
        saved.push(res);
      } catch (err: any) {
        failed.push({
          id: item.id,
          name: resolveProjectName(item, item.id),
          error: formatFotoweError(err, 'Gagal menyimpan project.'),
        });
      }
    }

    return { saved, failed };
  },

  async updatePermissions(
    payload: FotoweUpdatePermissionsPayload,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectSummary> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const wireBodyObj = {
      id: payload.id,
      user_id: user.id || 0,
      email: user.email || '',
      visibility: payload.visibility,
      shared_editors: payload.shared_editors,
      permissions: payload.permissions ?? [],
      explicit_save: payload.explicit_save ?? true,
    };
    const bodyStr = JSON.stringify(wireBodyObj);
    let responseJson: any = null;

    try {
      const { json } = await fetchJsonWithFallback(
        [
          `${FOTOWE_API_BASE}/create.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/create.php?${identityQuery}`,
        ],
        () => ({
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
          body: bodyStr,
        })
      );
      responseJson = json;

      if (json?.data?.already_exists === true) {
        const updateBody = JSON.stringify({
          ...wireBodyObj,
          project_id: payload.id,
          name: payload.name,
          user_id: user.id || 0,
          email: user.email || '',
        });
        const updated = await fetchJsonWithFallback(
          [
            `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
          ],
          () => ({
            method: 'POST',
            headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
            body: updateBody,
          })
        );
        responseJson = updated.json;
      }
    } catch {
      const updateBody = JSON.stringify({
        ...wireBodyObj,
        project_id: payload.id,
        name: payload.name,
        user_id: user.id || 0,
        email: user.email || '',
      });
      const updated = await fetchJsonWithFallback(
        [
          `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
        ],
        () => ({
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
          body: updateBody,
        })
      );
      responseJson = updated.json;
    }

    const serverProj =
      responseJson?.project ?? responseJson?.data?.project ?? responseJson?.data ?? {};
    const hasServerPerms =
      Array.isArray(serverProj?.permissions) || typeof serverProj?.permissions === 'string';
    const hasServerShared =
      Array.isArray(serverProj?.shared_editors) || typeof serverProj?.shared_editors === 'string';
    const mergedRaw = {
      ...payload,
      ...(typeof serverProj === 'object' && serverProj ? serverProj : {}),
      visibility: serverProj?.visibility ?? payload.visibility,
      shared_editors: hasServerShared ? serverProj.shared_editors : payload.shared_editors,
      permissions: hasServerPerms ? serverProj.permissions : payload.permissions,
    };
    invalidateFotoweProjectListCache();
    return normalizeProjectSummary(mergedRaw, responseJson, userOverride);
  },

  async createProject(payload: {
    id?: string | number;
    name: string;
    explicit_save?: boolean;
    dpi: number;
    color?: 'rgb' | 'gray' | 'grayscale';
    colorMode?: FotoweColorMode;
    color_mode?: FotoweColorMode;
    paperSize?: string;
    canvas_json?: FotoweCanvasJsonPayload;
    active: number;
    thumbnail_data?: string | null;
    thumbnail_url?: string | null;
    visibility?: 'workspace' | 'private';
    artboards: FotoweArtboardPayload[];
    pages?: FotoweArtboardPayload[];
    permissions?: FotowePermissionEntry[];
  }): Promise<FotoweProjectSummary> {
    const normalizedColorMode: FotoweColorMode =
      normalizeColorModeValue(payload.colorMode ?? payload.color_mode ?? payload.color) || 'rgb';
    const fullArtboards = Array.isArray(payload.artboards) ? payload.artboards : [];
    const canvasJsonPayload: FotoweCanvasJsonPayload = payload.canvas_json ?? {
      colorMode: normalizedColorMode,
      color_mode: normalizedColorMode,
      paperSize: payload.paperSize || String(fullArtboards[0]?.t || '4R'),
      dpi: payload.dpi,
      artboards: fullArtboards,
    };

    const user = getCurrentFotoweUser();
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const bodyStr = JSON.stringify({
      ...payload,
      user_id: user.id || 0,
      email: user.email || '',
      color: normalizedColorMode,
      colorMode: normalizedColorMode,
      color_mode: normalizedColorMode,
      paperSize: canvasJsonPayload.paperSize,
      canvas_json: canvasJsonPayload,
      explicit_save: payload.explicit_save ?? true,
      artboards: fullArtboards,
      pages: payload.pages ?? fullArtboards,
    });
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/create.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/projects/create.php?${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );

    invalidateFotoweProjectListCache();
    const inner = json?.project ?? json?.data ?? {};
    const resolvedId = pickValidProjectId(inner?.id, inner?.project_id, json?.id, json?.project_id, payload.id);
    return normalizeProjectSummary({
      ...payload,
      ...(typeof inner === 'object' && inner ? inner : {}),
      id: resolvedId,
      colorMode: normalizedColorMode,
      color_mode: normalizedColorMode,
      canvas_json: canvasJsonPayload,
    });
  },

  async updateProject(payload: {
    id: string;
    name?: string;
    explicit_save?: boolean;
    dpi?: number;
    color?: 'rgb' | 'gray' | 'grayscale';
    colorMode?: FotoweColorMode;
    color_mode?: FotoweColorMode;
    paperSize?: string;
    canvas_json?: FotoweCanvasJsonPayload;
    active?: number;
    thumbnail_data?: string | null;
    thumbnail_url?: string | null;
    visibility?: 'workspace' | 'private';
    shared_editors?: Array<string | number>;
    artboards?: FotoweArtboardPayload[];
    pages?: FotoweArtboardPayload[];
    permissions?: FotowePermissionEntry[];
  }): Promise<FotoweProjectSummary> {
    const user = getCurrentFotoweUser();
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const normalizedColorMode = normalizeColorModeValue(
      payload.colorMode ?? payload.color_mode ?? payload.color
    );
    const bodyStr = JSON.stringify({
      ...payload,
      user_id: user.id || 0,
      email: user.email || '',
      ...(normalizedColorMode
        ? {
            color: normalizedColorMode,
            colorMode: normalizedColorMode,
            color_mode: normalizedColorMode,
          }
        : {}),
      explicit_save: payload.explicit_save ?? true,
    });
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/create.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/projects/create.php?${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );

    invalidateFotoweProjectListCache();
    const raw = json?.project ?? json?.data ?? payload;
    return normalizeProjectSummary(raw);
  },

  async deleteProject(
    projectId: string | number,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<void> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const wireId = pickValidProjectId(projectId) || projectId;
    const bodyStr = JSON.stringify({
      op: 'delete',
      id: wireId,
      project_id: wireId,
      user_id: user.id || 0,
      email: user.email || '',
    });
    await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/settings.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/projects/delete.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/delete.php?${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );
    invalidateFotoweProjectListCache();
  },

  async listFolders(
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweFolder[]> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/folders/manage.php?op=list&${identityQuery}`,
      ],
      () => ({
        method: 'GET',
        cache: 'no-cache',
        headers: readHeaders(),
      })
    );
    const rawFolders = Array.isArray(json)
      ? json
      : Array.isArray(json?.folders)
      ? json.folders
      : Array.isArray(json?.data?.folders)
      ? json.data.folders
      : Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.items)
      ? json.items
      : [];
    const seen = new Set<string>();
    const normalized: FotoweFolder[] = [];
    for (const f of rawFolders) {
      if (!f || typeof f !== 'object') continue;
      const fid = normalizeFolderId(f.id ?? f.folder_id);
      if (!fid || seen.has(fid)) continue;
      seen.add(fid);
      const fname = String(f.name ?? f.nama ?? f.title ?? '').trim() || `Folder #${fid}`;
      normalized.push({
        id: fid,
        name: fname,
        project_count: Number(f.project_count ?? f.projects_count ?? f.count ?? 0) || 0,
        created_at: typeof f.created_at === 'string' ? f.created_at : undefined,
      });
    }
    return normalized;
  },

  async createFolder(
    name: string,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweFolder> {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      throw new Error('Nama folder wajib diisi.');
    }
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const bodyStr = JSON.stringify({
      op: 'create',
      name: cleanName,
      user_id: user.id || 0,
      email: user.email || '',
    });
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/folders/manage.php?${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );
    const inner = json?.folder ?? json?.data?.folder ?? json?.data ?? json ?? {};
    const fid = normalizeFolderId(inner?.id ?? inner?.folder_id ?? json?.id ?? json?.folder_id);
    if (!fid) {
      throw new Error('Server tidak mengembalikan ID folder yang valid.');
    }
    invalidateFotoweProjectListCache();
    return {
      id: fid,
      name: String(inner?.name ?? inner?.nama ?? cleanName).trim() || cleanName,
      project_count: Number(inner?.project_count ?? 0) || 0,
      created_at: typeof inner?.created_at === 'string' ? inner.created_at : undefined,
    };
  },

  async updateProjectSettings(
    params: {
      id: string | number;
      name?: string;
      dpi?: number;
      quality_preset?: FotoweQualityPreset;
      color_mode?: FotoweColorMode;
      lossless_export?: boolean;
      folder_id?: string | number | null;
    },
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectSummary> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const wireId = pickValidProjectId(params.id) || params.id;
    const normalizedColor = params.color_mode ? normalizeColorModeValue(params.color_mode) : null;
    const normalizedQuality = params.quality_preset ? normalizeQualityPreset(params.quality_preset) : null;

    const payloadObj: Record<string, any> = {
      op: 'update',
      id: wireId,
      project_id: wireId,
      user_id: user.id || 0,
      email: user.email || '',
    };
    if (params.name !== undefined) {
      const trimmed = String(params.name).trim();
      if (trimmed) {
        payloadObj.nama = trimmed;
        payloadObj.name = trimmed;
        payloadObj.title = trimmed;
      }
    }
    if (params.dpi !== undefined && Number(params.dpi) > 0) {
      payloadObj.dpi = Math.round(Number(params.dpi));
    }
    if (normalizedQuality) {
      payloadObj.quality_preset = normalizedQuality;
    }
    if (normalizedColor) {
      payloadObj.color_mode = normalizedColor;
      payloadObj.colorMode = normalizedColor;
      payloadObj.color = normalizedColor;
    }
    if (params.lossless_export !== undefined) {
      payloadObj.lossless_export = Boolean(params.lossless_export);
    }
    if (params.folder_id !== undefined) {
      const cleanFolderId = normalizeFolderId(params.folder_id);
      payloadObj.folder_id = cleanFolderId ? (/^\d+$/.test(cleanFolderId) ? Number(cleanFolderId) : cleanFolderId) : null;
    }

    const bodyStr = JSON.stringify(payloadObj);
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/settings.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/projects/access.php?op=update&${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );

    invalidateFotoweProjectListCache();
    const rawProj = json?.project ?? json?.data?.project ?? json?.data ?? {};
    const mergedRaw = {
      ...payloadObj,
      ...(typeof rawProj === 'object' && rawProj ? rawProj : {}),
      id: pickValidProjectId(rawProj?.id, rawProj?.project_id, wireId),
    };
    const summary = normalizeProjectSummary(mergedRaw, json, userOverride);

    if (payloadObj.name) {
      summary.name = payloadObj.name;
    }
    if (payloadObj.dpi !== undefined) {
      summary.dpi = payloadObj.dpi;
    }
    if (normalizedQuality) {
      summary.quality_preset = normalizedQuality;
      summary.qualityPreset = normalizedQuality;
    }
    if (params.lossless_export !== undefined) {
      const losslessBool = Boolean(params.lossless_export);
      summary.lossless_export = losslessBool;
      summary.losslessExport = losslessBool;
    }
    if (normalizedColor) {
      summary.color = normalizedColor;
      summary.colorMode = normalizedColor;
      summary.color_mode = normalizedColor;
    }
    if (params.folder_id !== undefined) {
      const explicitFolderId = normalizeFolderId(params.folder_id);
      summary.folder_id = explicitFolderId;
      summary.folderId = explicitFolderId;
      if (!explicitFolderId) {
        summary.folder_name = null;
        summary.folderName = null;
      }
    }

    return summary;
  },

  async batchDeleteProjects(
    projectIds: Array<string | number>,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<{ succeededIds: string[]; failed: Array<{ id: string; error: string }> }> {
    const uniqueIds = Array.from(
      new Set(
        projectIds
          .map((id) => String(id ?? '').trim())
          .filter((id) => isValidServerProjectId(id))
      )
    );
    const succeededIds: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    const tasks = uniqueIds.map((pid) => async () => {
      try {
        await this.deleteProject(pid, userOverride);
        succeededIds.push(pid);
      } catch (err: any) {
        failed.push({
          id: pid,
          error: formatFotoweError(err, 'Gagal menghapus project.'),
        });
      }
    });

    await runWithConcurrency(tasks, FOTOWE_MAX_CONCURRENCY);
    invalidateFotoweProjectListCache();
    return { succeededIds, failed };
  },

  async batchUpdateProjectSettings(
    projectIds: Array<string | number>,
    settings: {
      dpi?: number;
      quality_preset?: FotoweQualityPreset;
      color_mode?: FotoweColorMode;
      lossless_export?: boolean;
      folder_id?: string | number | null;
    },
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<{ updated: FotoweProjectSummary[]; failed: Array<{ id: string; error: string }> }> {
    const uniqueIds = Array.from(
      new Set(
        projectIds
          .map((id) => String(id ?? '').trim())
          .filter((id) => isValidServerProjectId(id))
      )
    );
    const updated: FotoweProjectSummary[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    const tasks = uniqueIds.map((pid) => async () => {
      try {
        const res = await this.updateProjectSettings(
          {
            id: pid,
            ...settings,
          },
          userOverride
        );
        updated.push(res);
      } catch (err: any) {
        failed.push({
          id: pid,
          error: formatFotoweError(err, 'Gagal memperbarui pengaturan project.'),
        });
      }
    });

    await runWithConcurrency(tasks, FOTOWE_MAX_CONCURRENCY);
    invalidateFotoweProjectListCache();
    return { updated, failed };
  },

  async duplicateProject(
    source: string | FotoweProjectSummary,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectSummary> {
    const user = getCurrentFotoweUser(userOverride);
    const projectId = typeof source === 'string' ? source : source.id;
    if (!isValidServerProjectId(projectId)) {
      throw new Error('ID project tidak valid untuk diduplikasi.');
    }

    const detail = await this.getProjectDetail(String(projectId), userOverride);
    const baseName = resolveProjectName(detail, detail.id);
    const copyName = `${baseName} (Salinan)`;
    const clonedArtboards: FotoweArtboardPayload[] = (detail.artboards || []).map((ab, abIdx) => ({
      id: `ab_${Date.now().toString(36)}_${abIdx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      name: ab.name || `Artboard ${abIdx + 1}`,
      t: ab.t || detail.paperSize || '4R',
      s: typeof ab.s === 'number' ? ab.s : 1,
      a: typeof ab.a === 'number' ? ab.a : 0,
      slots: (ab.slots || []).map((sl, slIdx) => {
        const remoteUrl = normalizeAssetUrl(
          sl.photo_url ?? sl.photoUrl ?? sl.imageUrl ?? sl.url ?? sl.src ?? null
        );
        const isDevice = (sl.source_type || (sl.wedrive_file_id ? 'wedrive' : 'device')) === 'device';
        const dataFallback =
          isDevice && !remoteUrl && typeof sl.data_url === 'string' && sl.data_url.startsWith('data:image/')
            ? sl.data_url
            : undefined;
        return {
          ...sl,
          slot_index: typeof sl.slot_index === 'number' ? sl.slot_index : slIdx,
          source_type: isDevice ? 'device' : 'wedrive',
          photo_url: remoteUrl || dataFallback || null,
          url: remoteUrl || dataFallback || null,
          imageUrl: remoteUrl || dataFallback || null,
          cors_url: sl.cors_url ?? remoteUrl,
          thumb_url: sl.thumb_url ?? remoteUrl,
          ...(dataFallback ? { data_url: dataFallback } : { data_url: undefined }),
        };
      }),
    }));

    if (clonedArtboards.length === 0) {
      throw new Error('Artboard project kosong sehingga tidak dapat diduplikasi.');
    }

    // Build isolated FOTOWE images[] references preserving source_type ("device" | "wedrive"), wedrive_file_id, url
    const isolatedImages: FotoweProjectImageEntry[] = [];
    const seenImgKeys = new Map<string, number>();
    clonedArtboards.forEach((ab) => {
      ab.slots.forEach((sl) => {
        if (sl.status !== 'filled') return;
        const remoteUrl = normalizeAssetUrl(sl.photo_url ?? sl.url ?? null);
        const sourceType: 'device' | 'wedrive' =
          sl.source_type === 'wedrive' || sl.wedrive_file_id ? 'wedrive' : 'device';
        const key = sl.wedrive_file_id
          ? `wd:${String(sl.wedrive_file_id)}`
          : sl.photo_id
          ? `pid:${String(sl.photo_id)}`
          : remoteUrl
          ? `url:${remoteUrl}`
          : `slot:${ab.id}:${sl.slot_index}`;
        let imIdx = seenImgKeys.get(key);
        if (imIdx === undefined) {
          imIdx = isolatedImages.length;
          seenImgKeys.set(key, imIdx);
          isolatedImages.push({
            im: imIdx,
            source_type: sourceType,
            wedrive_file_id: sl.wedrive_file_id ?? null,
            photo_id: sl.photo_id ?? null,
            url: remoteUrl,
            path: sl.path ?? null,
            name: sl.name || 'foto.jpg',
            file_size: sl.file_size || 0,
            ...(sourceType === 'device' && !remoteUrl && sl.data_url
              ? { data_url: sl.data_url }
              : {}),
          });
        }
        sl.im = imIdx;
      });
    });

    const paperSize = detail.paperSize || clonedArtboards[0]?.t || '4R';
    const dpi = detail.dpi || 300;
    const qPreset: FotoweQualityPreset = detail.quality_preset || detail.qualityPreset || 'high';
    const losslessFlag =
      typeof (detail.lossless_export ?? detail.losslessExport) === 'boolean'
        ? Boolean(detail.lossless_export ?? detail.losslessExport)
        : qPreset === 'high';
    const colorMode: FotoweColorMode = detail.color_mode || detail.colorMode || 'rgb';
    const folderId = normalizeFolderId(detail.folder_id ?? detail.folderId ?? null);
    const { count: computedPhotos } = countFilledSlotsInArtboards(clonedArtboards);
    const photoCount = Math.max(computedPhotos, detail.photos || 0);

    const canvasJsonPayload: FotoweCanvasJsonPayload = {
      paperSize,
      dpi,
      quality_preset: qPreset,
      qualityPreset: qPreset,
      lossless_export: losslessFlag,
      losslessExport: losslessFlag,
      folder_id: folderId,
      colorMode,
      color_mode: colorMode,
      visibility: detail.visibility === 'private' ? 'private' : 'workspace',
      shared_editors: detail.shared_editors || [],
      permissions: detail.permissions || [],
      artboards: clonedArtboards,
      images: isolatedImages,
    };

    return this.saveProject(
      {
        id: 0,
        dbId: 0,
        project_id: 0,
        isRemotePersisted: false,
        user_id: user.id || 0,
        email: user.email || '',
        owner_user_id: user.id || detail.owner_user_id || 0,
        owner_email: user.email || detail.owner_email || '',
        owner_name: user.full_name || user.name || detail.owner_name || '',
        title: copyName,
        name: copyName,
        explicit_save: true,
        W: Math.round((152.4 * dpi) / 25.4),
        H: Math.round((101.6 * dpi) / 25.4),
        dpi,
        quality_preset: qPreset,
        lossless_export: losslessFlag,
        folder_id: folderId,
        unit: 'mm',
        bg: '#ffffff',
        visibility: detail.visibility === 'private' ? 'private' : 'workspace',
        shared_editors: detail.shared_editors || [],
        pp: {
          template: paperSize,
          sizeIndex: clonedArtboards[0]?.s ?? 1,
          activeSlot: clonedArtboards[0]?.a ?? 0,
          color: colorMode,
          colorMode,
          color_mode: colorMode,
          paperSize,
          dpi,
          quality_preset: qPreset,
          lossless_export: losslessFlag,
          folder_id: folderId,
        },
        color: colorMode,
        colorMode,
        color_mode: colorMode,
        paper_size: paperSize,
        paperSize,
        artboard_count: clonedArtboards.length,
        photo_count: photoCount,
        canvas_json: canvasJsonPayload,
        active: 0,
        thumbnail_url: detail.thumbnail_url ?? null,
        artboards: clonedArtboards,
        images: isolatedImages,
        permissions: detail.permissions || [],
      },
      userOverride
    );
  },

  async batchDuplicateProjects(
    projectIds: Array<string | number>,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<{ duplicated: FotoweProjectSummary[]; failed: Array<{ id: string; error: string }> }> {
    const uniqueIds = Array.from(
      new Set(
        projectIds
          .map((id) => String(id ?? '').trim())
          .filter((id) => isValidServerProjectId(id))
      )
    );
    const duplicated: FotoweProjectSummary[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    for (const pid of uniqueIds) {
      try {
        const res = await this.duplicateProject(pid, userOverride);
        duplicated.push(res);
      } catch (err: any) {
        failed.push({
          id: pid,
          error: formatFotoweError(err, 'Gagal menduplikasi project.'),
        });
      }
    }

    invalidateFotoweProjectListCache();
    return { duplicated, failed };
  },

  async uploadPhoto(
    blob: Blob,
    fileName: string,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<UploadedFotowePhoto> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const cleanName = fileName && fileName.trim() ? fileName.trim() : 'foto.jpg';
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/upload.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/upload.php?${identityQuery}`,
      ],
      () => {
        const formData = new FormData();
        formData.append('photo', blob, cleanName);
        formData.append('user_id', String(user.id || ''));
        formData.append('email', user.email || '');
        return {
          method: 'POST',
          headers: authHeaders(undefined, user.email),
          body: formData,
        };
      },
      UPLOAD_REQUEST_TIMEOUT_MS
    );

    const raw = json?.data ?? json?.photo ?? json ?? {};
    const fileUrl =
      normalizeAssetUrl(
        raw.url ?? raw.file_url ?? raw.photo_url ?? raw.image_url ?? raw.src ?? json?.url
      ) || '';
    const corsUrl = normalizeAssetUrl(raw.cors_url ?? fileUrl) || fileUrl;
    const thumbUrl = normalizeAssetUrl(raw.thumb_url ?? fileUrl) || fileUrl;

    if (!fileUrl && !(Number(raw.photo_id ?? raw.id ?? 0) > 0)) {
      throw new Error('Server tidak mengembalikan URL foto yang valid.');
    }

    return {
      photo_id: Number(raw.photo_id ?? raw.id ?? 0) || 0,
      photo_key: String(raw.photo_key ?? ''),
      original_name: String(raw.original_name ?? raw.name ?? cleanName),
      file_url: fileUrl,
      url: fileUrl,
      cors_url: corsUrl,
      thumb_url: thumbUrl,
      thumb_cors_url: normalizeAssetUrl(raw.thumb_cors_url) || undefined,
      mime_type: String(raw.mime_type ?? blob.type ?? 'image/jpeg'),
      file_size: Number(raw.file_size ?? blob.size) || blob.size,
      width: Number(raw.width ?? 0) || 0,
      height: Number(raw.height ?? 0) || 0,
    };
  },

  async deletePhoto(photoId: number): Promise<void> {
    const user = getCurrentFotoweUser();
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const bodyStr = JSON.stringify({
      photo_id: photoId,
      id: photoId,
      user_id: user.id || 0,
      email: user.email || '',
    });
    await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/delete.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/projects/delete.php?${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );
  },

  async listWedrivePhotos(userOverride?: Partial<FotoweCurrentUser> | null): Promise<any[]> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/wedrive_bridge.php?action=list_wedrive&${identityQuery}`,
      ],
      () => ({
        method: 'GET',
        cache: 'default',
        headers: readHeaders(),
      })
    );
    const rawList = Array.isArray(json)
      ? json
      : Array.isArray(json?.files)
      ? json.files
      : Array.isArray(json?.data?.files)
      ? json.data.files
      : Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.items)
      ? json.items
      : [];
    return rawList;
  },

  async syncWedriveAssets(
    params: {
      projectId?: string | number | null;
      assets: Array<{
        source_type?: 'device' | 'wedrive';
        wedrive_file_id?: string | number | null;
        url: string;
        path?: string | null;
        cors_url?: string | null;
        thumb_url?: string | null;
        name?: string;
        file_size?: number;
        slot_index?: number;
        artboard_id?: string;
      }>;
      artboards?: FotoweArtboardPayload[];
      createBackup?: boolean;
    },
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<any> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const bodyStr = JSON.stringify({
      action: 'sync',
      project_id: params.projectId ?? 0,
      user_id: user.id || 0,
      email: user.email || '',
      assets: params.assets,
      artboards: params.artboards ?? [],
      create_backup: params.createBackup !== false,
    });
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/wedrive_bridge.php?action=sync&${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );
    return json;
  },

  async exportZip(params: {
    projectId?: string | number | null;
    name: string;
    filename: string;
    files: Array<{ filename: string; data_url: string }>;
  }): Promise<Blob> {
    const user = getCurrentFotoweUser();
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const bodyStr = JSON.stringify({
      project_id: params.projectId ?? 0,
      name: params.name,
      filename: params.filename,
      files: params.files,
    });
    const endpoints = [
      `${FOTOWE_API_BASE}/projects/export_zip.php?${identityQuery}`,
      `${FOTOWE_API_BASE}/export_zip.php?${identityQuery}`,
    ];

    let lastErr: Error | null = null;
    for (const url of endpoints) {
      try {
        const res = await fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
            body: bodyStr,
          },
          UPLOAD_REQUEST_TIMEOUT_MS
        );
        if (!res.ok) {
          lastErr = new Error(`ZIP HTTP ${res.status}`);
          continue;
        }
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const isZipSignature = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
        const isZipMime = ct.includes('zip') || ct.includes('octet-stream');
        if (!isZipSignature && !isZipMime) {
          lastErr = new Error('Respons server bukan file ZIP.');
          continue;
        }
        return new Blob([buf], { type: 'application/zip' });
      } catch (err: any) {
        lastErr = err instanceof Error ? err : new Error('Gagal membuat ZIP di server.');
      }
    }
    throw lastErr || new Error('Gagal membuat ZIP di server.');
  },
};

// Shared in-memory Blob cache (capped) + in-flight deduplication so duplicated/reopened photos load once cleanly
const MAX_REMOTE_BLOB_CACHE_ENTRIES = 160;
const remoteBlobCache = new Map<string, Blob>();
const inFlightPhotoBlobs = new Map<string, Promise<Blob | null>>();

function cachePhotoBlobEntry(key: string, blob: Blob) {
  if (!key || !blob) return;
  if (remoteBlobCache.has(key)) {
    remoteBlobCache.delete(key);
  }
  remoteBlobCache.set(key, blob);
  while (remoteBlobCache.size > MAX_REMOTE_BLOB_CACHE_ENTRIES) {
    const oldestKey = remoteBlobCache.keys().next().value;
    if (!oldestKey) break;
    remoteBlobCache.delete(oldestKey);
  }
}

export async function fetchPhotoBlobCorsSafe(urls: {
  corsUrl?: string | null;
  photoUrl?: string | null;
  photoId?: number | null;
}): Promise<Blob | null> {
  const candidates: string[] = [];
  const pushUnique = (u?: string | null) => {
    if (!u || typeof u !== 'string') return;
    const clean = stripCacheBusterParam(u);
    if (clean && !candidates.includes(clean)) candidates.push(clean);
  };

  if (urls.photoId) {
    pushUnique(buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(urls.photoId))}`));
  }

  const cleanCors = urls.corsUrl ? stripCacheBusterParam(urls.corsUrl) : '';
  const cleanPhoto = urls.photoUrl ? stripCacheBusterParam(urls.photoUrl) : '';

  // Prefer FOTOWE-hosted media URLs first so export/canvas avoids cross-domain WEDRIVE CORS blocks
  if (cleanCors && cleanCors.includes('/api/fotowe/')) pushUnique(cleanCors);
  if (cleanPhoto && cleanPhoto.includes('/api/fotowe/')) pushUnique(cleanPhoto);

  // Fallback to FOTOWE media cache proxy for any remote asset (including WEDRIVE / external URLs)
  const rawRemoteForCache = cleanPhoto || cleanCors || '';
  if (rawRemoteForCache && /^https?:\/\//i.test(rawRemoteForCache)) {
    const cacheProxyUrl = buildFotowePreviewUrl(rawRemoteForCache, 2400, 98);
    if (cacheProxyUrl) pushUnique(cacheProxyUrl);
  }

  // Remaining direct candidates
  pushUnique(cleanCors);
  pushUnique(cleanPhoto);

  const token = getActiveToken();

  for (const url of candidates) {
    const cached = remoteBlobCache.get(url);
    if (cached) return cached;

    let inFlight = inFlightPhotoBlobs.get(url);
    if (!inFlight) {
      inFlight = enqueuePhotoFetch(async () => {
        const rechecked = remoteBlobCache.get(url);
        if (rechecked) return rechecked;
        try {
          const needsBearerAuth = Boolean(token && url.includes('/api/fotowe/file.php'));
          const res = await fetchWithTimeout(
            url,
            {
              method: 'GET',
              mode: 'cors',
              cache: 'default',
              headers: needsBearerAuth ? { Authorization: `Bearer ${token}` } : undefined,
            },
            DEFAULT_REQUEST_TIMEOUT_MS
          );
          if (res.ok) {
            const blob = await res.blob();
            if (blob && blob.size > 0) {
              cachePhotoBlobEntry(url, blob);
              if (urls.photoUrl) cachePhotoBlobEntry(stripCacheBusterParam(urls.photoUrl), blob);
              return blob;
            }
          }
        } catch {
          // Try next URL candidate
        }
        return null;
      }).finally(() => {
        inFlightPhotoBlobs.delete(url);
      });
      inFlightPhotoBlobs.set(url, inFlight);
    }

    const blob = await inFlight;
    if (blob) return blob;
  }

  return null;
}

export function rememberPhotoBlob(url: string | null | undefined, blob: Blob) {
  if (url && blob) {
    cachePhotoBlobEntry(stripCacheBusterParam(url), blob);
  }
}

/* ==========================================================================
   Safe One-Time IndexedDB -> MySQL Migration
   - Scans both legacy 'fotowe' DB and user-scoped 'fotowe_u_*' DBs
   - Uploads every photo Blob and creates full project + artboards on server
   - ONLY deletes each IndexedDB record after server confirms 100% success
   ========================================================================== */

function openDbIfExists(dbName: string): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let createdNew = false;
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      createdNew = true;
      if (!req.result.objectStoreNames.contains('p')) {
        req.result.createObjectStore('p');
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      if (createdNew) {
        // DB didn't exist prior to this check — close & delete empty shell
        db.close();
        try {
          indexedDB.deleteDatabase(dbName);
        } catch {}
        resolve(null);
        return;
      }
      resolve(db);
    };
    req.onerror = () => resolve(null);
  });
}

function readAllEntriesFromStore(
  db: IDBDatabase
): Promise<Array<{ key: IDBValidKey; value: any }>> {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains('p')) {
      resolve([]);
      return;
    }
    try {
      const tx = db.transaction('p', 'readonly');
      const store = tx.objectStore('p');
      const items: Array<{ key: IDBValidKey; value: any }> = [];
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          items.push({ key: cursor.key, value: cursor.value });
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve(items);
      tx.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function deleteEntryFromStore(db: IDBDatabase, key: IDBValidKey): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('p', 'readwrite');
      tx.objectStore('p').delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function openBackupDbWritable(dbName: string): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('p')) {
          req.result.createObjectStore('p');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalProjectBackup(
  userScopeIdentity: string | number,
  backupPayload: FotoweSaveProjectPayload
): Promise<boolean> {
  const scopeSlug = String(userScopeIdentity || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  const dbName = `fotowe_u_${scopeSlug}`;
  const db = await openBackupDbWritable(dbName);
  if (!db) return false;
  try {
    const recordKey = String(
      backupPayload.id || backupPayload.project_id || `backup_${Date.now().toString(36)}`
    );
    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction('p', 'readwrite');
        tx.objectStore('p').put(
          {
            ...backupPayload,
            saved: Date.now(),
            isLocalBackup: true,
          },
          recordKey
        );
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalProjectBackup(
  userScopeIdentity: string | number,
  projectId: string | number
): Promise<void> {
  const cleanId = String(projectId ?? '').trim();
  if (!cleanId) return;
  const scopeSlug = String(userScopeIdentity || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  const db = await openDbIfExists(`fotowe_u_${scopeSlug}`);
  if (!db) return;
  try {
    await deleteEntryFromStore(db, cleanId);
  } finally {
    db.close();
  }
}

export async function migrateIndexedDbProjects(
  userScopeIdentity: string | number
): Promise<{ migratedCount: number; failedCount: number }> {
  const scopeSlug = String(userScopeIdentity || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');

  const candidateDbNames = Array.from(
    new Set([`fotowe_u_${scopeSlug}`, 'fotowe', 'fotowe_u_anon'])
  );

  // Verify server availability first before reading/migrating
  let serverProjectIds: Set<string>;
  try {
    const serverProjects = await fotoweApi.listProjects();
    serverProjectIds = new Set(serverProjects.map((p) => p.id));
  } catch {
    return { migratedCount: 0, failedCount: 0 };
  }

  let migratedCount = 0;
  let failedCount = 0;

  for (const dbName of candidateDbNames) {
    const db = await openDbIfExists(dbName);
    if (!db) continue;

    try {
      const entries = await readAllEntriesFromStore(db);
      for (const entry of entries) {
        const raw = entry.value;
        if (!raw || typeof raw !== 'object') continue;

        const rawAbCheck = Array.isArray(raw.artboards)
          ? raw.artboards
          : Array.isArray(raw.slots)
          ? [{ slots: raw.slots }]
          : [];
        const rawFilledCount = countFilledSlotsInArtboards(rawAbCheck).count;
        const isEmptyDummyEntry =
          isEmptyDummyProject({
            id: raw.id,
            dbId: raw.dbId,
            project_id: raw.project_id,
            name: raw.name ?? raw.title ?? raw.nama,
            n: rawAbCheck.length || 1,
            photos: rawFilledCount,
          }) ||
          (String(raw.name ?? raw.title ?? '').trim().toLowerCase() === 'pas foto baru' &&
            rawFilledCount === 0 &&
            !isValidServerProjectId(raw.dbId ?? raw.id));
        if (isEmptyDummyEntry) {
          await deleteEntryFromStore(db, entry.key);
          continue;
        }

        if (raw.isLocalBackup === true && Array.isArray(raw.artboards) && raw.artboards.length > 0) {
          try {
            const savedRes = await fotoweApi.saveProject(raw as FotoweSaveProjectPayload);
            if (savedRes && savedRes.id) {
              await deleteEntryFromStore(db, entry.key);
              serverProjectIds.add(String(savedRes.id));
              migratedCount++;
            } else {
              failedCount++;
            }
          } catch {
            failedCount++;
          }
          continue;
        }

        // Normalize legacy 'current' format vs multi-artboard format
        const rawImages: Array<{ blob?: Blob; name?: string }> = Array.isArray(raw.images)
          ? raw.images
          : [];
        const rawArtboards: any[] = Array.isArray(raw.artboards)
          ? raw.artboards
          : Array.isArray(raw.slots)
          ? [
              {
                id: 'legacy_ab_1',
                name: 'Artboard 1',
                t: raw.t || '4R',
                s: raw.s ?? 1,
                a: raw.a ?? 0,
                slots: raw.slots,
              },
            ]
          : [];

        if (!rawArtboards.length) continue;

        const projId = String(raw.id || `migr_${Date.now().toString(36)}`);
        if (serverProjectIds.has(projId)) {
          // Verify project detail really exists on server before clearing local copy
          try {
            await fotoweApi.getProjectDetail(projId);
            await deleteEntryFromStore(db, entry.key);
          } catch {
            // Keep local backup until verified
          }
          continue;
        }

        try {
          // 1. Upload all image blobs referenced by this project
          const uploadedImages: Array<UploadedFotowePhoto | null> = [];
          for (let i = 0; i < rawImages.length; i++) {
            const imgEntry = rawImages[i];
            if (imgEntry && imgEntry.blob instanceof Blob && imgEntry.blob.size > 0) {
              const uploaded = await fotoweApi.uploadPhoto(
                imgEntry.blob,
                imgEntry.name || `foto-${i + 1}.jpg`
              );
              rememberPhotoBlob(uploaded.cors_url, imgEntry.blob);
              rememberPhotoBlob(uploaded.file_url, imgEntry.blob);
              uploadedImages[i] = uploaded;
            } else {
              uploadedImages[i] = null;
            }
          }

          // 2. Build full artboard & slot payload matching MySQL schema
          const artboardsPayload: FotoweArtboardPayload[] = rawArtboards.map((b, abIdx) => {
            const rawSlots: any[] = Array.isArray(b.slots) ? b.slots : [];
            const mappedSlots: FotoweSlotPayload[] = rawSlots.map((q, slotIdx) => {
              const imgIdx = typeof q?.im === 'number' ? q.im : -1;
              const uploaded = imgIdx >= 0 ? uploadedImages[imgIdx] : null;
              if (uploaded) {
                return {
                  slot_index: slotIdx,
                  photo_id: uploaded.photo_id,
                  photo_url: uploaded.file_url,
                  thumb_url: uploaded.thumb_url,
                  name: uploaded.original_name,
                  file_size: uploaded.file_size,
                  z: typeof q.z === 'number' ? q.z : 1,
                  ox: typeof q.ox === 'number' ? q.ox : 0,
                  oy: typeof q.oy === 'number' ? q.oy : 0,
                  status: 'filled',
                };
              }
              return {
                slot_index: slotIdx,
                photo_id: null,
                photo_url: null,
                thumb_url: null,
                name: '',
                file_size: 0,
                z: 1,
                ox: 0,
                oy: 0,
                status: 'empty',
              };
            });

            return {
              id: String(b.id || `ab_${abIdx + 1}`),
              name: String(b.name || `Artboard ${abIdx + 1}`),
              t: String(b.t || '4R'),
              s: typeof b.s === 'number' ? b.s : 1,
              a: typeof b.a === 'number' ? b.a : 0,
              slots: mappedSlots,
            };
          });

          const migColorMode = normalizeColorModeValue(raw.color_mode ?? raw.colorMode ?? raw.color) || 'rgb';
          const migDpi = typeof raw.dpi === 'number' ? raw.dpi : 300;
          const created = await fotoweApi.createProject({
            id: 0,
            name: String(raw.name || 'Project Migrasi'),
            dpi: migDpi,
            color: migColorMode,
            colorMode: migColorMode,
            color_mode: migColorMode,
            paperSize: String(rawArtboards[0]?.t || '4R'),
            canvas_json: {
              colorMode: migColorMode,
              color_mode: migColorMode,
              paperSize: String(rawArtboards[0]?.t || '4R'),
              dpi: migDpi,
              artboards: artboardsPayload,
            },
            active: typeof raw.active === 'number' ? raw.active : 0,
            visibility: 'workspace',
            artboards: artboardsPayload,
          });

          // Confirm created on server before deleting IndexedDB record
          if (created && created.id) {
            await deleteEntryFromStore(db, entry.key);
            serverProjectIds.add(created.id);
            migratedCount++;
          } else {
            failedCount++;
          }
        } catch (migErr) {
          console.warn('[FOTOWE Migration] Ditunda, data lokal tetap aman:', migErr);
          failedCount++;
        }
      }
    } finally {
      db.close();
    }
  }

  return { migratedCount, failedCount };
}


