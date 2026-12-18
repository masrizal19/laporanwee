import { buildApiUrl } from './api';
import {
  fetchWithTimeout,
  pruneStorageCache,
  DEFAULT_REQUEST_TIMEOUT_MS,
  UPLOAD_REQUEST_TIMEOUT_MS,
} from './apiCache';

const FOTOWE_API_BASE = 'https://api-laporanwe.mkverse.my.id/api/fotowe';
export const FOTOWE_PREVIEW_CACHE_ENDPOINT = `${FOTOWE_API_BASE}/preview_cache.php`;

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

export interface FotoweCanvasJsonPayload {
  colorMode: FotoweColorMode;
  color_mode: FotoweColorMode;
  paperSize?: string;
  dpi?: number;
  visibility?: 'workspace' | 'private';
  shared_editors?: Array<string | number>;
  permissions?: FotowePermissionEntry[];
  artboards: FotoweArtboardPayload[];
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

export interface FotoweAssetEntry {
  id?: string | number;
  photo_id?: number | null;
  wedrive_file_id?: string | number | null;
  artboard_id?: string | null;
  slot_index?: number | null;
  mirror_url?: string | null;
  source_url?: string | null;
  full_url?: string | null;
  url?: string | null;
  cors_url?: string | null;
  thumb_url?: string | null;
  path?: string | null;
  name?: string;
  file_size?: number;
}

export interface FotoweSlotPayload {
  slot_index: number;
  photo_id?: number | null;
  wedrive_file_id?: string | number | null;
  im?: number | null;
  mirror_url?: string | null;
  source_url?: string | null;
  full_url?: string | null;
  photo_url?: string | null;
  photoUrl?: string | null;
  imageUrl?: string | null;
  image_url?: string | null;
  image?: string | { url?: string; src?: string; mirror_url?: string; full_url?: string; source_url?: string } | null;
  url?: string | null;
  src?: string | null;
  path?: string | null;
  cors_url?: string | null;
  thumb_url?: string | null;
  preview_url?: string | null;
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
  color: 'rgb' | 'gray' | 'grayscale';
  colorMode: FotoweColorMode;
  color_mode: FotoweColorMode;
  paperSize?: string;
  canvas_json?: FotoweCanvasJsonPayload | null;
  active: number;
  n: number;
  photos: number;
  photo_count?: number;
  thumbnail_url?: string | null;
  raw_thumbnail_url?: string | null;
  preview_url?: string | null;
  fallback_preview_url?: string | null;
  artboards?: FotoweArtboardPayload[];
  images?: FotoweAssetEntry[];
  assets?: FotoweAssetEntry[];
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
  images?: FotoweAssetEntry[];
  assets?: FotoweAssetEntry[];
}

export interface FotoweWedriveBridgeItem {
  wedrive_file_id: string | number;
  url: string;
  mirror_url?: string | null;
  source_url?: string | null;
  cors_url?: string | null;
  thumb_url?: string | null;
  path?: string | null;
  title: string;
  file_size?: number;
  mime_type?: string;
  updated_at?: string;
}

export interface FotoweWedriveSyncResult {
  success: boolean;
  project_id?: string | number;
  photo_count?: number;
  backup_id?: string | number | null;
  assets: FotoweAssetEntry[];
  images: FotoweAssetEntry[];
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

export function isFotowePreviewCacheUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  return /\/preview_cache\.php(?:\?|$)/i.test(rawUrl);
}

export function unwrapFotoweOriginalUrl(rawUrl?: string | null): string | null {
  let current = normalizeAssetUrl(rawUrl);
  if (!current) return null;
  for (let depth = 0; depth < 3; depth++) {
    if (!isFotowePreviewCacheUrl(current)) break;
    try {
      const parsed = new URL(current, FOTOWE_API_BASE);
      const srcParam = parsed.searchParams.get('src');
      if (!srcParam) break;
      const next = normalizeAssetUrl(srcParam);
      if (!next || next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

export function buildFotowePreviewUrl(
  rawUrl?: string | null,
  width = 320,
  quality = 62
): string | null {
  const original = unwrapFotoweOriginalUrl(rawUrl);
  if (!original) return null;
  if (original.startsWith('data:') || original.startsWith('blob:')) {
    return original;
  }
  if (!/^https?:\/\//i.test(original)) {
    return original;
  }
  return `${FOTOWE_PREVIEW_CACHE_ENDPOINT}?src=${encodeURIComponent(original)}&w=${width}&q=${quality}&stream=1`;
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

function extractSlotUrl(q: any, assetHint?: FotoweAssetEntry | null): string | null {
  if ((!q || typeof q !== 'object') && !assetHint) return null;
  const nestedImg =
    q?.image && typeof q.image === 'object'
      ? q.image.mirror_url ??
        q.image.full_url ??
        q.image.source_url ??
        q.image.url ??
        q.image.src ??
        q.image.imageUrl ??
        q.image.photo_url ??
        null
      : typeof q?.image === 'string'
      ? q.image
      : null;
  const raw =
    q?.mirror_url ??
    q?.full_url ??
    q?.original_url ??
    q?.highres_url ??
    q?.source_url ??
    q?.photo_url ??
    q?.photoUrl ??
    q?.imageUrl ??
    q?.image_url ??
    nestedImg ??
    q?.file_url ??
    q?.url ??
    q?.src ??
    q?.path ??
    assetHint?.mirror_url ??
    assetHint?.full_url ??
    assetHint?.source_url ??
    assetHint?.url ??
    assetHint?.path ??
    q?.previewUrl ??
    q?.preview_url ??
    q?.thumb_url ??
    null;
  return unwrapFotoweOriginalUrl(raw);
}

function extractProjectAssetsList(raw: any, envelope?: any): FotoweAssetEntry[] {
  const rawCanvas = parseJsonObject(raw?.canvas_json);
  const envProjCanvas = parseJsonObject(envelope?.project?.canvas_json);
  const envDataCanvas = parseJsonObject(envelope?.data?.canvas_json);
  const rawDataObj = parseJsonObject(raw?.data);
  const envDataObj = parseJsonObject(envelope?.data);
  const sources = [
    raw?.assets,
    raw?.project_assets,
    raw?.fotowe_project_assets,
    raw?.images,
    rawDataObj?.assets,
    rawDataObj?.images,
    envelope?.assets,
    envelope?.project_assets,
    envelope?.fotowe_project_assets,
    envelope?.images,
    envelope?.project?.assets,
    envelope?.project?.fotowe_project_assets,
    envelope?.project?.images,
    envDataObj?.assets,
    envDataObj?.fotowe_project_assets,
    envDataObj?.images,
    rawCanvas?.images,
    rawCanvas?.assets,
    envProjCanvas?.images,
    envProjCanvas?.assets,
    envDataCanvas?.images,
  ];
  const merged: FotoweAssetEntry[] = [];
  const seenKeys = new Set<string>();
  for (const src of sources) {
    const arr = parseArrayLike(src);
    if (!arr) continue;
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const mirrorUrl = unwrapFotoweOriginalUrl(item.mirror_url ?? null);
      const sourceUrl = unwrapFotoweOriginalUrl(item.source_url ?? item.original_url ?? null);
      const fullUrl = unwrapFotoweOriginalUrl(
        item.full_url ?? item.file_url ?? item.photo_url ?? item.url ?? item.src ?? null
      );
      const resolvedUrl = mirrorUrl || fullUrl || sourceUrl || normalizeAssetUrl(item.path ?? null);
      const photoId = item.photo_id != null && Number(item.photo_id) > 0 ? Number(item.photo_id) : null;
      const wedriveFileId =
        item.wedrive_file_id != null && String(item.wedrive_file_id).trim() !== ''
          ? item.wedrive_file_id
          : null;
      const pathStr = typeof item.path === 'string' && item.path.trim() ? item.path.trim() : null;
      if (!resolvedUrl && !photoId && !wedriveFileId && !pathStr) continue;

      const dedupKey = `${item.artboard_id || ''}:${item.slot_index ?? ''}:${wedriveFileId || ''}:${photoId || ''}:${resolvedUrl || pathStr || ''}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);
      merged.push({
        id: item.id,
        photo_id: photoId,
        wedrive_file_id: wedriveFileId,
        artboard_id: item.artboard_id ? String(item.artboard_id) : null,
        slot_index:
          item.slot_index !== undefined && item.slot_index !== null
            ? Number(item.slot_index)
            : null,
        mirror_url: mirrorUrl,
        source_url: sourceUrl || fullUrl,
        full_url: mirrorUrl || fullUrl || sourceUrl,
        url: resolvedUrl,
        cors_url: unwrapFotoweOriginalUrl(item.cors_url ?? null) || mirrorUrl || fullUrl || sourceUrl,
        thumb_url: buildFotowePreviewUrl(resolvedUrl, 320, 62) || normalizeAssetUrl(item.thumb_url ?? null),
        path: pathStr,
        name: typeof item.name === 'string' ? item.name : typeof item.original_name === 'string' ? item.original_name : '',
        file_size: Number(item.file_size ?? 0) || 0,
      });
    }
  }
  return merged;
}

function buildImagesFromArtboardsAndAssets(
  artboards: FotoweArtboardPayload[],
  assets: FotoweAssetEntry[]
): FotoweAssetEntry[] {
  const out: FotoweAssetEntry[] = [];
  const seen = new Set<string>();
  const pushItem = (item: FotoweAssetEntry) => {
    const primaryUrl = item.mirror_url || item.full_url || item.url || item.source_url || null;
    const key =
      (item.wedrive_file_id ? `wd:${item.wedrive_file_id}` : '') ||
      (item.photo_id ? `pid:${item.photo_id}` : '') ||
      (primaryUrl ? `url:${primaryUrl}` : '') ||
      (item.path ? `path:${item.path}` : '');
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };

  for (const ab of artboards) {
    for (const sl of ab.slots || []) {
      const resolved = sl.mirror_url || sl.full_url || sl.photo_url || sl.url || sl.source_url || sl.src || null;
      if (!resolved && !sl.photo_id && !sl.wedrive_file_id && !sl.path) continue;
      if (sl.status === 'empty' && !resolved) continue;
      pushItem({
        photo_id: sl.photo_id ?? null,
        wedrive_file_id: sl.wedrive_file_id ?? null,
        artboard_id: ab.id,
        slot_index: sl.slot_index,
        mirror_url: sl.mirror_url ?? null,
        source_url: sl.source_url || sl.full_url || sl.url || null,
        full_url: sl.mirror_url || sl.full_url || sl.photo_url || sl.source_url || sl.url || null,
        url: resolved,
        cors_url: sl.mirror_url || sl.cors_url || resolved,
        thumb_url: sl.thumb_url || buildFotowePreviewUrl(resolved, 320, 62),
        path: sl.path ?? null,
        name: sl.name || 'foto.jpg',
        file_size: sl.file_size || 0,
      });
    }
  }

  assets.forEach(pushItem);
  return out;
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
        const hasWedriveId = sl.wedrive_file_id != null && String(sl.wedrive_file_id).trim() !== '';
        const hasIm = typeof sl.im === 'number' && sl.im >= 0;
        const hasFilledImg = Boolean(url || hasPhotoId || hasWedriveId || hasIm);
        if (hasFilledImg && sl.status !== 'empty') {
          count++;
        }
      }
    }
  }
  return { count, hasSlotData };
}

function extractArtboardsArray(raw: any, envelope?: any): any[] {
  const rawCanvas = parseJsonObject(raw?.canvas_json);
  const envProjCanvas = parseJsonObject(envelope?.project?.canvas_json);
  const envDataObj = parseJsonObject(envelope?.data);
  const rawDataObj = parseJsonObject(raw?.data);
  const envDataCanvas = parseJsonObject(envDataObj?.canvas_json);
  const envCanvas = parseJsonObject(envelope?.canvas_json);

  // Check parsed canvas_json.artboards and data.artboards, scoring by length and filled photos
  const candidates = [
    rawCanvas?.artboards,
    envProjCanvas?.artboards,
    envDataCanvas?.artboards,
    envCanvas?.artboards,
    raw?.artboards,
    envelope?.project?.artboards,
    envDataObj?.artboards,
    envelope?.artboards,
    rawDataObj?.artboards,
    rawCanvas?.pages,
    envProjCanvas?.pages,
    envDataCanvas?.pages,
    envCanvas?.pages,
    raw?.pages,
    envelope?.project?.pages,
    envDataObj?.pages,
    rawDataObj?.pages,
    envelope?.pages,
  ];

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

  // Mode Shared Workspace: izinkan edit (can_edit: true) untuk seluruh project lintas user tanpa memblokir akun lain
  const canEdit = true;
  const isReadOnly = false;

  const serverCanDelete = isTruthyFlag(raw?.can_delete);
  const canDelete = Boolean(hasLoggedInUser || isAdmin || isOwner || serverCanDelete || canEdit);
  const canManagePermissions = Boolean(
    hasLoggedInUser || isAdmin || isOwner || isTruthyFlag(raw?.can_manage_permissions) || canEdit
  );
  const accessRole: FotoweProjectSummary['access_role'] = isOwner
    ? 'owner'
    : isAdmin
    ? 'admin'
    : 'editor';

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
  assetsList: FotoweAssetEntry[] = [],
  imagesList: any[] = [],
  projectThumbnailUrl: string | null = null
): FotoweArtboardPayload[] {
  const cleanProjectThumb = unwrapFotoweOriginalUrl(projectThumbnailUrl) || normalizeAssetUrl(projectThumbnailUrl);
  let globalFilledSeq = 0;

  return rawArtboards.map((b: any, abIdx: number) => {
    const abId = String(b?.id || `ab_${abIdx + 1}`);
    const rawSlots = extractSlotsCollection(b?.slots) || [];
    const rawTpl = String(b?.t || b?.template || b?.template_code || fallbackPaper).trim().toUpperCase();
    return {
      id: abId,
      name: String(b?.name || `Artboard ${abIdx + 1}`),
      t: rawTpl || fallbackPaper,
      s: typeof b?.s === 'number' ? b.s : Number(b?.size_index ?? b?.photo_size_index ?? 1) || 1,
      a: typeof b?.a === 'number' ? b.a : Number(b?.active_slot ?? 0) || 0,
      thumbnail_url: normalizeAssetUrl(b?.thumbnail_url ?? null),
      slots: rawSlots.map((q: any, slotIdx: number) => {
        const sIdx = typeof q?.slot_index === 'number' ? q.slot_index : Number(q?.slot_index ?? slotIdx);
        const imIdx = typeof q?.im === 'number' && q.im >= 0 ? q.im : null;
        const imAsset = imIdx !== null && imagesList[imIdx] ? imagesList[imIdx] : null;
        const directSlotUrl = extractSlotUrl(q);
        const hasIntentToFill =
          q?.status !== 'empty' &&
          Boolean(
            q?.status === 'filled' ||
              imIdx !== null ||
              q?.photo_id ||
              q?.wedrive_file_id ||
              q?.path ||
              q?.name ||
              directSlotUrl
          );

        const seqIdx = hasIntentToFill ? globalFilledSeq++ : -1;
        const positionalAsset = hasIntentToFill
          ? (imIdx !== null ? assetsList[imIdx] : null) ||
            (seqIdx >= 0 ? assetsList[seqIdx] : null) ||
            assetsList[sIdx] ||
            assetsList[slotIdx] ||
            null
          : null;

        const matchedAsset =
          assetsList.find(
            (a) =>
              (a.artboard_id && a.artboard_id === abId && a.slot_index === sIdx) ||
              (q?.wedrive_file_id && a.wedrive_file_id && String(a.wedrive_file_id) === String(q.wedrive_file_id)) ||
              (q?.photo_id && a.photo_id && Number(a.photo_id) === Number(q.photo_id))
          ) ||
          imAsset ||
          positionalAsset ||
          null;

        const mirrorUrl =
          unwrapFotoweOriginalUrl(q?.mirror_url ?? matchedAsset?.mirror_url ?? null) || null;
        const sourceUrl =
          unwrapFotoweOriginalUrl(
            q?.source_url ??
              q?.original_url ??
              matchedAsset?.source_url ??
              q?.full_url ??
              q?.photo_url ??
              q?.url ??
              null
          ) || null;
        // Fallback berurutan: slot.url -> data.assets[i].url -> project.thumbnail_url
        const resolvedUrl =
          mirrorUrl ||
          extractSlotUrl(q, matchedAsset) ||
          sourceUrl ||
          (hasIntentToFill ? cleanProjectThumb : null);
        const resolvedPhotoId =
          q?.photo_id != null && Number(q.photo_id) > 0
            ? Number(q.photo_id)
            : matchedAsset?.photo_id ?? null;
        const resolvedWedriveId =
          q?.wedrive_file_id != null && String(q.wedrive_file_id).trim() !== ''
            ? q.wedrive_file_id
            : matchedAsset?.wedrive_file_id ?? null;
        const resolvedPath =
          (typeof q?.path === 'string' && q.path.trim() ? q.path.trim() : null) ||
          matchedAsset?.path ||
          null;
        const resolvedCorsUrl =
          mirrorUrl ||
          unwrapFotoweOriginalUrl(q?.cors_url ?? matchedAsset?.cors_url ?? null) ||
          resolvedUrl;
        const previewFallbackBase =
          resolvedUrl ||
          sourceUrl ||
          (resolvedPhotoId ? buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(resolvedPhotoId))}`) : null);
        const explicitPreview = normalizeAssetUrl(
          q?.preview_url ?? q?.thumb_url ?? matchedAsset?.thumb_url ?? null
        );
        const resolvedThumbUrl =
          buildFotowePreviewUrl(previewFallbackBase || explicitPreview, 320, 62) ?? explicitPreview;
        const isFilled =
          q?.status === 'filled'
            ? Boolean(resolvedPhotoId || resolvedWedriveId || resolvedUrl || resolvedPath || hasIntentToFill)
            : Boolean((resolvedPhotoId || resolvedWedriveId || resolvedUrl || resolvedPath) && q?.status !== 'empty');

        const rawZ = q?.z ?? q?.zoom ?? q?.scale;
        const zoomVal = typeof rawZ === 'number' ? rawZ : Number(rawZ ?? 1) || 1;
        const rawOx = q?.ox ?? q?.offset_x ?? q?.offsetX;
        const oxVal = typeof rawOx === 'number' ? rawOx : Number(rawOx ?? 0) || 0;
        const rawOy = q?.oy ?? q?.offset_y ?? q?.offsetY;
        const oyVal = typeof rawOy === 'number' ? rawOy : Number(rawOy ?? 0) || 0;

        return {
          slot_index: sIdx,
          photo_id: resolvedPhotoId,
          wedrive_file_id: resolvedWedriveId,
          im: typeof q?.im === 'number' ? q.im : null,
          mirror_url: mirrorUrl,
          source_url: sourceUrl,
          full_url: resolvedUrl,
          photo_url: resolvedUrl,
          photoUrl: resolvedUrl,
          imageUrl: resolvedUrl,
          image_url: resolvedUrl,
          url: resolvedUrl,
          src: resolvedUrl,
          path: resolvedPath,
          cors_url: resolvedCorsUrl,
          thumb_url: resolvedThumbUrl,
          preview_url: resolvedThumbUrl,
          name:
            typeof q?.name === 'string' && q.name
              ? q.name
              : typeof q?.photo_name === 'string' && q.photo_name
              ? q.photo_name
              : matchedAsset?.name || '',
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
  const explicit = normalizeAssetUrl(
    raw?.fallback_preview_url ?? raw?.fallbackPreviewUrl ?? raw?.preview_url ?? null
  );
  if (explicit) return buildFotowePreviewUrl(explicit, 320, 62) ?? explicit;
  for (const ab of artboards) {
    for (const sl of ab.slots || []) {
      const origCandidate = unwrapFotoweOriginalUrl(
        sl.full_url ?? sl.photo_url ?? sl.imageUrl ?? sl.url ?? sl.src ?? null
      );
      if (origCandidate) {
        return buildFotowePreviewUrl(origCandidate, 320, 62) ?? origCandidate;
      }
      if (sl.preview_url || sl.thumb_url) {
        const prev = normalizeAssetUrl(sl.preview_url ?? sl.thumb_url);
        if (prev) return buildFotowePreviewUrl(prev, 320, 62) ?? prev;
      }
      if (sl.photo_id && Number(sl.photo_id) > 0) {
        const fileUrl = buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(sl.photo_id))}`);
        return buildFotowePreviewUrl(fileUrl, 320, 62) ?? fileUrl;
      }
    }
  }
  return null;
}

interface FotoweUserDirectoryEntry {
  id: number;
  name: string;
  email: string;
}

interface FotoweUserDirectory {
  byId: Map<number, FotoweUserDirectoryEntry>;
  byEmail: Map<string, FotoweUserDirectoryEntry>;
}

const cachedUserDirectory: FotoweUserDirectory = {
  byId: new Map(),
  byEmail: new Map(),
};

const cachedAllDataProjects = new Map<string, any>();

function cleanMetaString(val: unknown): string {
  if (val === undefined || val === null) return '';
  const clean = String(val).trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower === 'null' || lower === 'undefined' || lower === 'false' || lower === 'nan') {
    return '';
  }
  return clean;
}

function registerUserDirectoryEntry(
  target: FotoweUserDirectory,
  idVal: unknown,
  rawEntry: any
) {
  if (!rawEntry) return;
  const uid = Number(rawEntry?.id ?? rawEntry?.user_id ?? idVal ?? 0) || 0;
  const nameStr =
    typeof rawEntry === 'string'
      ? cleanMetaString(rawEntry)
      : cleanMetaString(
          rawEntry?.full_name ??
            rawEntry?.name ??
            rawEntry?.nama ??
            rawEntry?.display_name ??
            rawEntry?.username
        );
  const emailStr =
    typeof rawEntry === 'object'
      ? cleanMetaString(rawEntry?.email ?? rawEntry?.user_email)
      : '';

  if (uid <= 0 && !emailStr) return;

  const entry: FotoweUserDirectoryEntry = {
    id: uid,
    name: nameStr,
    email: emailStr,
  };

  if (uid > 0) {
    const prev = target.byId.get(uid);
    const merged: FotoweUserDirectoryEntry = {
      id: uid,
      name: entry.name || prev?.name || '',
      email: entry.email || prev?.email || '',
    };
    target.byId.set(uid, merged);
    cachedUserDirectory.byId.set(uid, merged);
  }
  if (emailStr) {
    const key = emailStr.toLowerCase();
    const prev = target.byEmail.get(key);
    const merged: FotoweUserDirectoryEntry = {
      id: entry.id || prev?.id || 0,
      name: entry.name || prev?.name || '',
      email: emailStr,
    };
    target.byEmail.set(key, merged);
    cachedUserDirectory.byEmail.set(key, merged);
  }
}

function extractUsersDirectory(json: any): FotoweUserDirectory {
  const dir: FotoweUserDirectory = {
    byId: new Map(cachedUserDirectory.byId),
    byEmail: new Map(cachedUserDirectory.byEmail),
  };

  if (!json || typeof json !== 'object') return dir;

  const userSources = [
    json?.users,
    json?.data?.users,
    json?.tables?.users,
    json?.user_map,
    json?.users_map,
    json?.data?.user_map,
    json?.data?.users_map,
    json?.owners,
  ];

  for (const src of userSources) {
    if (!src) continue;
    if (Array.isArray(src)) {
      src.forEach((u) => registerUserDirectoryEntry(dir, u?.id ?? u?.user_id, u));
    } else if (typeof src === 'object') {
      Object.entries(src).forEach(([k, v]) => {
        const numericKey = /^\d+$/.test(k) ? Number(k) : 0;
        registerUserDirectoryEntry(dir, numericKey, v);
      });
    }
  }

  return dir;
}

function extractCollectionAsArray(cand: unknown): any[] | null {
  if (!cand) return null;
  if (Array.isArray(cand)) return cand;
  if (typeof cand === 'object') {
    const entries = Object.entries(cand as Record<string, any>);
    if (!entries.length) return null;
    // Ignore non-record wrapper objects whose values are primitives
    const objItems = entries
      .filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v))
      .map(([k, v]) => (v.id === undefined && v.project_id === undefined && k ? { ...v, id: k } : v));
    if (objItems.length > 0 && objItems.length === entries.length) {
      return objItems;
    }
  }
  return null;
}

function extractAllDataProjects(json: any): any[] {
  if (!json) return [];
  const rawList =
    extractCollectionAsArray(json) ??
    extractCollectionAsArray(json?.projects) ??
    extractCollectionAsArray(json?.fotowe_projects) ??
    extractCollectionAsArray(json?.data?.projects) ??
    extractCollectionAsArray(json?.data?.fotowe_projects) ??
    extractCollectionAsArray(json?.tables?.projects) ??
    extractCollectionAsArray(json?.tables?.fotowe_projects) ??
    extractCollectionAsArray(json?.data?.items) ??
    extractCollectionAsArray(json?.data?.list) ??
    extractCollectionAsArray(json?.data) ??
    extractCollectionAsArray(json?.items) ??
    extractCollectionAsArray(json?.list) ??
    extractCollectionAsArray(json?.records) ??
    extractCollectionAsArray(json?.results) ??
    [];

  if (!rawList.length) return [];

  // Re-attach normalized relational tables from all_data.php when provided separately
  const topArtboards =
    extractCollectionAsArray(json?.artboards) ??
    extractCollectionAsArray(json?.data?.artboards) ??
    extractCollectionAsArray(json?.tables?.artboards) ??
    [];
  const topSlots =
    extractCollectionAsArray(json?.slots) ??
    extractCollectionAsArray(json?.data?.slots) ??
    extractCollectionAsArray(json?.tables?.slots) ??
    [];
  const topPhotos =
    extractCollectionAsArray(json?.photos) ??
    extractCollectionAsArray(json?.data?.photos) ??
    extractCollectionAsArray(json?.tables?.photos) ??
    [];

  if (!topArtboards.length) {
    return rawList;
  }

  const photosById = new Map<string, any>();
  topPhotos.forEach((ph) => {
    const pid = cleanMetaString(ph?.id ?? ph?.photo_id);
    if (pid) photosById.set(pid, ph);
  });

  const slotsByArtboardId = new Map<string, any[]>();
  topSlots.forEach((sl) => {
    const aid = cleanMetaString(sl?.artboard_id);
    if (!aid) return;
    const ph = photosById.get(cleanMetaString(sl?.photo_id));
    const enrichedSlot = ph
      ? {
          ...sl,
          full_url: sl.full_url ?? ph.full_url ?? ph.url ?? ph.file_url ?? null,
          photo_url: sl.photo_url ?? ph.photo_url ?? ph.url ?? ph.file_url ?? null,
          cors_url: sl.cors_url ?? ph.cors_url ?? null,
          thumb_url: sl.thumb_url ?? ph.thumb_url ?? null,
          name: sl.name || ph.original_name || ph.name || '',
        }
      : sl;
    const list = slotsByArtboardId.get(aid) || [];
    list.push(enrichedSlot);
    slotsByArtboardId.set(aid, list);
  });

  const artboardsByProjectId = new Map<string, any[]>();
  topArtboards.forEach((ab) => {
    const pid = cleanMetaString(ab?.project_id);
    if (!pid) return;
    const aid = cleanMetaString(ab?.id ?? ab?.artboard_id);
    const abSlots =
      Array.isArray(ab?.slots) && ab.slots.length > 0
        ? ab.slots
        : (aid && slotsByArtboardId.get(aid)) || [];
    const list = artboardsByProjectId.get(pid) || [];
    list.push({ ...ab, slots: abSlots });
    artboardsByProjectId.set(pid, list);
  });

  return rawList.map((projItem) => {
    const existingAbs = extractArtboardsArray(projItem);
    if (existingAbs.length > 0) return projItem;
    const pid = cleanMetaString(projItem?.id ?? projItem?.project_id);
    const attached = pid ? artboardsByProjectId.get(pid) : null;
    if (attached && attached.length > 0) {
      return { ...projItem, artboards: attached };
    }
    return projItem;
  });
}

function reattachRelationalProjectDetail(candidate: any, json: any): any {
  if (!candidate || typeof candidate !== 'object' || !json || typeof json !== 'object') {
    return candidate;
  }

  const topArtboards =
    extractCollectionAsArray(json?.artboards) ??
    extractCollectionAsArray(json?.data?.artboards) ??
    extractCollectionAsArray(json?.project?.artboards) ??
    extractCollectionAsArray(json?.tables?.artboards) ??
    [];
  const topSlots =
    extractCollectionAsArray(json?.slots) ??
    extractCollectionAsArray(json?.data?.slots) ??
    extractCollectionAsArray(json?.project?.slots) ??
    extractCollectionAsArray(json?.tables?.slots) ??
    [];
  const topPhotos =
    extractCollectionAsArray(json?.photos) ??
    extractCollectionAsArray(json?.data?.photos) ??
    extractCollectionAsArray(json?.project?.photos) ??
    extractCollectionAsArray(json?.tables?.photos) ??
    [];

  if (!topArtboards.length && !topSlots.length) {
    return candidate;
  }

  const photosById = new Map<string, any>();
  topPhotos.forEach((ph) => {
    const pid = cleanMetaString(ph?.id ?? ph?.photo_id);
    if (pid) photosById.set(pid, ph);
  });

  const slotsByArtboardId = new Map<string, any[]>();
  topSlots.forEach((sl) => {
    const aid = cleanMetaString(sl?.artboard_id);
    if (!aid) return;
    const ph = photosById.get(cleanMetaString(sl?.photo_id));
    const enrichedSlot = ph
      ? {
          ...sl,
          full_url: sl.full_url ?? ph.full_url ?? ph.url ?? ph.file_url ?? null,
          photo_url: sl.photo_url ?? ph.photo_url ?? ph.url ?? ph.file_url ?? null,
          cors_url: sl.cors_url ?? ph.cors_url ?? null,
          thumb_url: sl.thumb_url ?? ph.thumb_url ?? null,
          name: sl.name || ph.original_name || ph.name || '',
        }
      : sl;
    const list = slotsByArtboardId.get(aid) || [];
    list.push(enrichedSlot);
    slotsByArtboardId.set(aid, list);
  });

  const candidateId = cleanMetaString(candidate?.id ?? candidate?.project_id);
  const existingAbs = extractArtboardsArray(candidate, json);
  const sourceAbs =
    existingAbs.length >= topArtboards.length && existingAbs.length > 0
      ? existingAbs
      : topArtboards.filter((ab) => {
          const abPid = cleanMetaString(ab?.project_id);
          return !abPid || !candidateId || abPid === candidateId;
        });

  if (!sourceAbs.length) {
    return candidate;
  }

  const enrichedArtboards = sourceAbs.map((ab: any) => {
    const aid = cleanMetaString(ab?.id ?? ab?.artboard_id);
    const abSlots = extractSlotsCollection(ab?.slots);
    if (abSlots && abSlots.length > 0) {
      return ab;
    }
    const attachedSlots = (aid && slotsByArtboardId.get(aid)) || [];
    return attachedSlots.length > 0 ? { ...ab, slots: attachedSlots } : ab;
  });

  return {
    ...candidate,
    artboards: enrichedArtboards,
  };
}

function normalizeProjectSummary(
  raw: any,
  envelope?: any,
  userOverride?: Partial<FotoweCurrentUser> | null,
  usersDir?: FotoweUserDirectory
): FotoweProjectSummary {
  const artboardsArr = extractArtboardsArray(raw, envelope);
  const assetsList = extractProjectAssetsList(raw, envelope);
  const rawDataObj = parseJsonObject(raw?.data);
  const envDataObj = parseJsonObject(envelope?.data);
  const rawImagesArr =
    parseArrayLike(
      raw?.images ??
        rawDataObj?.images ??
        envelope?.images ??
        envelope?.project?.images ??
        envDataObj?.images
    ) || [];

  const savedRaw = raw?.saved ?? raw?.updated_at ?? raw?.created_at;
  let savedTs = Date.now();
  if (typeof savedRaw === 'number' && Number.isFinite(savedRaw)) {
    savedTs = savedRaw > 1e12 ? savedRaw : savedRaw * 1000;
  } else if (typeof savedRaw === 'string' && savedRaw.trim()) {
    const parsed = Date.parse(savedRaw);
    if (!Number.isNaN(parsed)) savedTs = parsed;
  }

  const resolvedUsersDir = usersDir || (envelope ? extractUsersDirectory(envelope) : cachedUserDirectory);
  const ownerId = Number(raw?.owner_user_id ?? raw?.user_id ?? 0) || 0;
  const rawOwnerEmail = cleanMetaString(raw?.owner_email ?? raw?.user_email ?? raw?.email);
  const mappedUser =
    (ownerId > 0 ? resolvedUsersDir.byId.get(ownerId) : undefined) ||
    (rawOwnerEmail ? resolvedUsersDir.byEmail.get(rawOwnerEmail.toLowerCase()) : undefined);

  const mappedOwnerName = cleanMetaString(mappedUser?.name);
  const storedOwnerNameRaw = cleanMetaString(
    raw?.owner_name ??
      raw?.author_name ??
      raw?.user_name ??
      raw?.creator_name ??
      raw?.created_by_name
  );
  const storedOwnerName =
    storedOwnerNameRaw && storedOwnerNameRaw.toLowerCase() !== 'anda' ? storedOwnerNameRaw : '';
  const ownerName = mappedOwnerName || storedOwnerName || 'ADMIN';
  const ownerEmail = rawOwnerEmail || cleanMetaString(mappedUser?.email);

  const enrichedRaw = {
    ...raw,
    owner_user_id: ownerId,
    owner_name: ownerName,
    owner_email: ownerEmail,
  };
  const access = resolveProjectAccess(enrichedRaw, userOverride, envelope);

  const rawName = cleanMetaString(
    raw?.name ??
      raw?.nama ??
      raw?.title ??
      raw?.project_name ??
      raw?.nama_project ??
      raw?.label
  );
  const resolvedColorMode = resolveColorMode(raw, envelope);
  const rawCanvas = parseJsonObject(raw?.canvas_json) ?? parseJsonObject(envelope?.project?.canvas_json);
  const resolvedDpi = Number(raw?.dpi ?? rawCanvas?.dpi) > 0 ? Number(raw?.dpi ?? rawCanvas?.dpi) : 300;
  const paperSize = String(raw?.paperSize ?? raw?.paper_size ?? rawCanvas?.paperSize ?? '').trim() || undefined;
  const fallbackPaper = paperSize && ['2R', '3R', '4R', '5R', '6R', '8R', 'A4'].includes(paperSize.toUpperCase())
    ? paperSize.toUpperCase()
    : '4R';
  const rawProjectThumb = unwrapFotoweOriginalUrl(
    raw?.thumbnail_url ??
      raw?.preview_url ??
      raw?.thumbnail ??
      raw?.thumbnail_data ??
      envelope?.thumbnail_url ??
      envelope?.project?.thumbnail_url ??
      envDataObj?.thumbnail_url ??
      null
  ) || normalizeAssetUrl(
    raw?.thumbnail_url ??
      raw?.preview_url ??
      raw?.thumbnail ??
      raw?.thumbnail_data ??
      envelope?.thumbnail_url ??
      envelope?.project?.thumbnail_url ??
      envDataObj?.thumbnail_url ??
      null
  );
  const normalizedArtboards = normalizeArtboardsPayload(
    artboardsArr,
    fallbackPaper,
    assetsList,
    rawImagesArr,
    rawProjectThumb
  );
  const rebuiltImages = buildImagesFromArtboardsAndAssets(normalizedArtboards, assetsList);

  const { count: computedPhotos } = countFilledSlotsInArtboards(normalizedArtboards);
  const hasBackendPhotoCount =
    raw?.photo_count !== undefined &&
    raw?.photo_count !== null &&
    raw?.photo_count !== '' &&
    Number.isFinite(Number(raw.photo_count));
  const serverPhotoCount = Number(
    raw?.photo_count ??
      raw?.photos ??
      raw?.filled_slots ??
      raw?.total_photos ??
      raw?.jumlah_foto ??
      raw?.asset_count ??
      0
  );
  const normalizedServerCount = Number.isFinite(serverPhotoCount) && serverPhotoCount > 0 ? serverPhotoCount : 0;
  const finalPhotos = hasBackendPhotoCount
    ? Math.max(0, Number(raw.photo_count))
    : Math.max(
        computedPhotos,
        normalizedServerCount,
        rebuiltImages.length > 0 && computedPhotos === 0 ? rebuiltImages.length : 0
      );

  const fallbackPreviewUrl = resolveFirstSlotPreviewUrl(normalizedArtboards, raw) ||
    (rebuiltImages[0]?.url ? buildFotowePreviewUrl(rebuiltImages[0].url, 320, 62) ?? rebuiltImages[0].url : null);

  return {
    id: cleanMetaString(raw?.id ?? raw?.project_id ?? raw?.uuid ?? raw?.code),
    name: rawName || 'Project Tanpa Nama',
    dpi: resolvedDpi,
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
    photo_count: finalPhotos,
    thumbnail_url: (() => {
      const rawThumb = normalizeAssetUrl(
        raw?.preview_url ?? raw?.thumbnail_url ?? raw?.thumbnail ?? raw?.thumbnail_data ?? null
      );
      if (!rawThumb) return null;
      return buildFotowePreviewUrl(rawThumb, 320, 62) ?? rawThumb;
    })(),
    raw_thumbnail_url: rawProjectThumb,
    preview_url: (() => {
      const rawPrev = normalizeAssetUrl(
        raw?.preview_url ?? raw?.thumbnail_url ?? raw?.thumbnail ?? fallbackPreviewUrl ?? null
      );
      if (!rawPrev) return fallbackPreviewUrl;
      return buildFotowePreviewUrl(rawPrev, 320, 62) ?? rawPrev;
    })(),
    fallback_preview_url: fallbackPreviewUrl,
    artboards: normalizedArtboards,
    images: rebuiltImages,
    assets: assetsList,
    visibility: resolveVisibility(raw, envelope),
    version: typeof raw?.version === 'number' ? raw.version : 1,
    owner_user_id: ownerId,
    user_id: ownerId,
    owner_name: ownerName,
    author_name: cleanMetaString(raw?.author_name) || ownerName,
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
  const summary = normalizeProjectSummary(raw, envelope, userOverride);
  const rawArtboards = extractArtboardsArray(raw, envelope);
  const assetsList = summary.assets || extractProjectAssetsList(raw, envelope);
  const rawImagesArr = parseArrayLike(raw?.images ?? envelope?.images ?? envelope?.project?.images) || [];

  const fallbackPaper = summary.paperSize && ['2R', '3R', '4R', '5R', '6R', '8R', 'A4'].includes(summary.paperSize.toUpperCase())
    ? summary.paperSize.toUpperCase()
    : '4R';
  const artboards: FotoweArtboardPayload[] =
    summary.artboards && summary.artboards.length > 0
      ? summary.artboards
      : normalizeArtboardsPayload(
          rawArtboards,
          fallbackPaper,
          assetsList,
          rawImagesArr,
          summary.raw_thumbnail_url ?? summary.thumbnail_url ?? null
        );

  const rebuiltImages = buildImagesFromArtboardsAndAssets(artboards, assetsList);
  const permissions =
    summary.permissions && summary.permissions.length > 0
      ? summary.permissions
      : extractPermissionsList(raw, envelope);

  const { count: detailPhotoCount } = countFilledSlotsInArtboards(artboards);
  const combinedCount = Math.max(detailPhotoCount, summary.photo_count || 0, summary.photos || 0);

  return {
    ...summary,
    n: artboards.length > 0 ? artboards.length : summary.n,
    photos: combinedCount,
    photo_count: combinedCount,
    artboards,
    images: rebuiltImages,
    assets: assetsList,
    permissions,
  };
}

interface ParsedFallbackResult {
  res: Response;
  json: any;
}

async function fetchJsonWithFallback(
  urls: string[],
  initFactory: () => RequestInit,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<ParsedFallbackResult> {
  let lastError: (Error & { status?: number }) | null = null;

  for (let idx = 0; idx < urls.length; idx++) {
    const url = urls[idx];
    const hasNext = idx < urls.length - 1;

    try {
      const res = await fetchWithTimeout(url, initFactory(), timeoutMs);
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }

      // If endpoint path doesn't exist (404/405) or returned non-JSON error page, try fallback path
      if (hasNext && (res.status === 404 || res.status === 405 || (!res.ok && json === null))) {
        lastError = Object.assign(
          new Error((json && json.message) || `Endpoint FOTOWE merespons HTTP ${res.status}.`),
          { status: res.status }
        );
        continue;
      }

      if (!res.ok) {
        const err = Object.assign(
          new Error(
            (json && typeof json.message === 'string' && json.message.trim()) ||
              (res.status === 401
                ? 'Sesi akun Anda telah berakhir. Silakan masuk kembali.'
                : res.status === 403
                ? 'Anda tidak memiliki izin untuk melakukan tindakan ini.'
                : `Server FOTOWE merespons HTTP ${res.status}.`)
          ),
          { status: res.status }
        );
        throw err;
      }

      if (json && 'success' in json && !isTruthyFlag(json.success)) {
        const errMsg =
          (typeof json.message === 'string' && json.message.trim()) ||
          (typeof json.error === 'string' && json.error.trim()) ||
          'Permintaan ke server FOTOWE gagal.';
        const err = Object.assign(new Error(errMsg), { status: res.status || 400 });
        throw err;
      }

      // Guard against unexpected HTML 200 fallback pages when another API path exists
      if (json === null && text.trim().startsWith('<') && hasNext) {
        lastError = new Error('Respons server FOTOWE tidak valid.');
        continue;
      }

      return { res, json };
    } catch (err: any) {
      const isHttpAppError = typeof err?.status === 'number' && err.status !== 404 && err.status !== 405;
      if (isHttpAppError) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error('Tidak dapat terhubung ke server FOTOWE.');
      if (!hasNext) {
        throw new Error(
          formatFotoweError(
            lastError,
            'Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.'
          )
        );
      }
    }
  }

  throw new Error(
    formatFotoweError(
      lastError,
      'Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.'
    )
  );
}

export interface FotoweSaveProjectPayload {
  id: string | number;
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
  photo_count?: number;
  canvas_json: FotoweCanvasJsonPayload | string;
  active: number;
  thumbnail_data?: string | null;
  thumbnail_url?: string | null;
  artboards: FotoweArtboardPayload[];
  images?: FotoweAssetEntry[];
  assets?: FotoweAssetEntry[];
  permissions?: FotowePermissionEntry[];
  isRemotePersisted?: boolean;
  isOwner?: boolean;
  owner_user_id?: number;
  owner_email?: string;
  initialServerPhotoCount?: number;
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
    if (cand !== undefined && cand !== null) {
      const clean = String(cand).trim();
      if (clean !== '' && clean !== '0') {
        return /^\d+$/.test(clean) ? Number(clean) : clean;
      }
    }
  }
  return 0;
}

export const fotoweApi = {
  async listProjects(userOverride?: Partial<FotoweCurrentUser> | null): Promise<FotoweProjectSummary[]> {
    const user = getCurrentFotoweUser(userOverride);
    const reqInit = () => ({
      method: 'GET',
      cache: 'no-store' as RequestCache,
      headers: authHeaders(undefined, user.email),
    });

    // Shared Workspace: jangan filter ketat berdasarkan user_id/email tunggal pada query string.
    // Prioritaskan all_data.php lalu fallback ke projects/list_light.php dan endpoint legacy.
    const endpoints = [
      `${FOTOWE_API_BASE}/all_data.php`,
      `${FOTOWE_API_BASE}/projects/list_light.php`,
      `${FOTOWE_API_BASE}/projects/list_light.php?scope=workspace`,
      `${FOTOWE_API_BASE}/project_list_light.php`,
      `${FOTOWE_API_BASE}/projects/read.php?scope=workspace`,
      `${FOTOWE_API_BASE}/read.php?scope=workspace`,
    ];

    let lastError: Error | null = null;
    let emptySuccessResult: FotoweProjectSummary[] | null = null;

    for (const url of endpoints) {
      try {
        const res = await fetchWithTimeout(url, reqInit(), 20000);
        const text = await res.text();
        let json: any = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = null;
        }

        if (!res.ok || json === null) {
          lastError = new Error(
            (json && (json.message || json.error)) || `Endpoint FOTOWE merespons HTTP ${res.status}.`
          );
          continue;
        }

        if ('success' in json && !isTruthyFlag(json.success)) {
          lastError = new Error(
            (typeof json.message === 'string' && json.message.trim()) ||
              (typeof json.error === 'string' && json.error.trim()) ||
              'Permintaan daftar project gagal.'
          );
          continue;
        }

        const usersDir = extractUsersDirectory(json);
        const rawList = extractAllDataProjects(json);
        const normalized = rawList
          .map((item: any) => normalizeProjectSummary(item, json, userOverride, usersDir))
          .filter((p: FotoweProjectSummary) => Boolean(p.id));

        if (normalized.length > 0) {
          rawList.forEach((rawItem: any) => {
            const pid = cleanMetaString(rawItem?.id ?? rawItem?.project_id ?? rawItem?.uuid ?? rawItem?.code);
            if (pid) cachedAllDataProjects.set(pid, rawItem);
          });
          return normalized;
        }

        // Endpoint berhasil merespons 0 data: simpan sebagai fallback jika endpoint lain juga kosong
        emptySuccessResult = [];
      } catch (err: any) {
        lastError = err instanceof Error ? err : new Error('Tidak dapat terhubung ke server FOTOWE.');
      }
    }

    if (emptySuccessResult !== null) {
      return emptySuccessResult;
    }

    throw (
      lastError ||
      new Error('Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.')
    );
  },

  async getProjectDetail(
    projectId: string,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectDetail> {
    const user = getCurrentFotoweUser(userOverride);
    const encodedId = encodeURIComponent(projectId);
    const identityQuery = `&email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;

    try {
      const { json } = await fetchJsonWithFallback(
        [
          `${FOTOWE_API_BASE}/projects/access.php?op=open&id=${encodedId}`,
          `${FOTOWE_API_BASE}/projects/access.php?op=open&id=${encodedId}${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/load.php?id=${encodedId}`,
          `${FOTOWE_API_BASE}/projects/load.php?id=${encodedId}&scope=workspace`,
          `${FOTOWE_API_BASE}/projects/load.php?id=${encodedId}${identityQuery}&scope=workspace`,
          `${FOTOWE_API_BASE}/load.php?id=${encodedId}&scope=workspace`,
          `${FOTOWE_API_BASE}/load.php?id=${encodedId}${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/detail.php?id=${encodedId}&scope=workspace`,
          `${FOTOWE_API_BASE}/projects/read.php?id=${encodedId}&scope=workspace`,
          `${FOTOWE_API_BASE}/read.php?id=${encodedId}&scope=workspace`,
        ],
        () => ({
          method: 'GET',
          cache: 'no-store',
          headers: authHeaders(undefined, user.email),
        }),
        25000
      );

      let candidate: any =
        json?.project ??
        json?.data?.project ??
        json?.data ??
        json?.projects ??
        json;
      if (Array.isArray(candidate)) {
        candidate =
          candidate.find((item) => String(item?.id ?? item?.project_id) === String(projectId)) ??
          candidate[0];
      }
      if (!candidate || typeof candidate !== 'object') {
        throw new Error('Detail project tidak ditemukan di server.');
      }

      const reattached = reattachRelationalProjectDetail(candidate, json);
      const normalized = normalizeProjectDetail(reattached, json, userOverride);

      // Jika load.php belum mengembalikan array artboards lengkap namun all_data.php punya artboards project tsb, gabungkan secara aman
      if (normalized.artboards.length === 0) {
        const cachedRaw = cachedAllDataProjects.get(String(projectId));
        if (cachedRaw && extractArtboardsArray(cachedRaw).length > 0) {
          const cachedDetail = normalizeProjectDetail(cachedRaw, undefined, userOverride);
          if (cachedDetail.artboards.length > 0) {
            return {
              ...cachedDetail,
              ...normalized,
              artboards: cachedDetail.artboards,
              n: cachedDetail.artboards.length,
              images:
                normalized.images && normalized.images.length > 0
                  ? normalized.images
                  : cachedDetail.images,
              assets:
                normalized.assets && normalized.assets.length > 0
                  ? normalized.assets
                  : cachedDetail.assets,
            };
          }
        }
      }

      return normalized;
    } catch (err: any) {
      // Jika load.php gagal namun all_data.php sudah menyediakan data project lengkap, pakai sebagai fallback aman
      const cachedRaw = cachedAllDataProjects.get(String(projectId));
      if (cachedRaw && extractArtboardsArray(cachedRaw).length > 0) {
        return normalizeProjectDetail(cachedRaw, undefined, userOverride);
      }
      throw err;
    }
  },

  async saveProject(
    payload: FotoweSaveProjectPayload,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweProjectSummary> {
    const user = getCurrentFotoweUser(userOverride);
    const { isRemotePersisted, isOwner, initialServerPhotoCount, pages: _ignoredPages, thumbnail: _ignoredThumb, thumbnail_data: _ignoredThumbData, ...restPayload } = payload;
    const normalizedColorMode: FotoweColorMode =
      normalizeColorModeValue(payload.colorMode ?? payload.color_mode ?? payload.color) || 'rgb';
    const fullArtboards = Array.isArray(payload.artboards) ? payload.artboards : [];
    if (fullArtboards.length === 0) {
      throw new Error('Artboard project tidak boleh kosong saat menyimpan.');
    }
    const safeWireId = isRemotePersisted ? pickValidProjectId(payload.id, payload.project_id) : 0;
    const parsedCanvas = parseJsonObject(payload.canvas_json);
    const paperSize = String(
      payload.paper_size ||
        payload.paperSize ||
        parsedCanvas?.paperSize ||
        payload.pp?.template ||
        fullArtboards[0]?.t ||
        '4R'
    );

    const rebuiltImages = buildImagesFromArtboardsAndAssets(fullArtboards, []);
    const { count: filledSlotCount } = countFilledSlotsInArtboards(fullArtboards);
    const computedPhotoCount = Math.max(filledSlotCount, rebuiltImages.length);
    const cachedRawForGuard = safeWireId ? cachedAllDataProjects.get(String(safeWireId)) : null;
    const expectedServerPhotoCount = Math.max(
      Number(initialServerPhotoCount ?? 0) || 0,
      Number(cachedRawForGuard?.photo_count ?? cachedRawForGuard?.photos ?? 0) || 0
    );
    if (isRemotePersisted && expectedServerPhotoCount > 0 && computedPhotoCount === 0) {
      throw new Error(
        'Penyimpanan diblokir: semua slot kosong sementara project di server memiliki foto.'
      );
    }

    const canvasJsonPayload: FotoweCanvasJsonPayload = {
      paperSize,
      dpi: payload.dpi,
      colorMode: normalizedColorMode,
      color_mode: normalizedColorMode,
      artboards: fullArtboards,
    };
    const canvasJsonString = JSON.stringify(canvasJsonPayload);

    const resolvedUserId = Number(payload.user_id ?? user.id ?? 0) || 0;
    const resolvedEmail = String(payload.email ?? user.email ?? '').trim();
    const resolvedOwnerName = String(
      payload.owner_name ?? user.full_name ?? user.name ?? ''
    ).trim();

    const buildWireBody = (thumbUrl: string | null, includeCanvasJsonString = true) =>
      JSON.stringify({
        ...restPayload,
        id: safeWireId,
        project_id: safeWireId,
        user_id: resolvedUserId,
        email: resolvedEmail,
        owner_name: resolvedOwnerName,
        title: payload.title || payload.name,
        nama: payload.name,
        name: payload.name,
        paper_size: paperSize,
        paperSize,
        dpi: payload.dpi,
        color: normalizedColorMode,
        colorMode: normalizedColorMode,
        color_mode: normalizedColorMode,
        artboard_count: fullArtboards.length,
        photo_count: computedPhotoCount,
        data: {
          artboards: fullArtboards,
          images: rebuiltImages,
          paperSize,
          dpi: payload.dpi,
          color_mode: normalizedColorMode,
        },
        artboards: fullArtboards,
        images: rebuiltImages,
        ...(includeCanvasJsonString ? { canvas_json: canvasJsonString } : {}),
        thumbnail_url: thumbUrl,
        pp: {
          ...(payload.pp || {}),
          color: normalizedColorMode,
          colorMode: normalizedColorMode,
          color_mode: normalizedColorMode,
          paperSize,
          dpi: payload.dpi,
        },
        explicit_save: payload.explicit_save ?? true,
      });

    let thumbUrl = payload.thumbnail_url ?? payload.thumbnail_data ?? payload.thumbnail ?? null;
    let bodyStr = buildWireBody(thumbUrl, true);
    const maxBytes = 1.5 * 1024 * 1024;
    if (new Blob([bodyStr]).size > maxBytes && thumbUrl && thumbUrl.startsWith('data:')) {
      thumbUrl = null;
      bodyStr = buildWireBody(null, true);
    }
    if (new Blob([bodyStr]).size > maxBytes) {
      bodyStr = buildWireBody(thumbUrl, false);
    }
    if (new Blob([bodyStr]).size > maxBytes) {
      throw new Error(
        'Ukuran data project melebihi batas 1.5 MB. Silakan kompres ulang foto atau kurangi jumlah foto beresolusi besar.'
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
        can_edit: true,
      };
    };

    const identityQuery = `email=${encodeURIComponent(resolvedEmail)}&user_id=${encodeURIComponent(String(resolvedUserId || ''))}`;
    const accessIdParam = safeWireId && safeWireId !== 0 ? `&id=${encodeURIComponent(String(safeWireId))}` : '';
    const accessSavePrimary = `${FOTOWE_API_BASE}/projects/access.php?op=save${accessIdParam}`;
    const accessSaveWithIdentity = `${FOTOWE_API_BASE}/projects/access.php?op=save${accessIdParam}&${identityQuery}`;
    const isCollaboratorEdit = Boolean(isRemotePersisted && isOwner === false && safeWireId && safeWireId !== 0);
    const SAVE_TIMEOUT_MS = 25000;
    if (isCollaboratorEdit) {
      const { json } = await fetchJsonWithFallback(
        [
          accessSavePrimary,
          accessSaveWithIdentity,
          `${FOTOWE_API_BASE}/projects/save.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/save_project.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/create.php?${identityQuery}`,
        ],
        () => ({
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
          body: bodyStr,
        }),
        SAVE_TIMEOUT_MS
      );
      return normalizeProjectSummary(extractSavedRaw(json), json, userOverride);
    }

    try {
      const { json } = await fetchJsonWithFallback(
        [
          accessSavePrimary,
          accessSaveWithIdentity,
          `${FOTOWE_API_BASE}/projects/save.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/save_project.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/projects/create.php?${identityQuery}`,
          `${FOTOWE_API_BASE}/create.php?${identityQuery}`,
        ],
        () => ({
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
          body: bodyStr,
        }),
        SAVE_TIMEOUT_MS
      );

      // If backend create.php reports project already exists without upserting, apply changes via access.php / projects/save.php
      if (json?.data?.already_exists === true && (json?.data?.id || safeWireId)) {
        const targetId = pickValidProjectId(json.data.id, safeWireId);
        const updateBody = JSON.stringify({
          ...JSON.parse(bodyStr),
          id: targetId,
          project_id: targetId,
        });
        const updated = await fetchJsonWithFallback(
          [
            `${FOTOWE_API_BASE}/projects/access.php?op=save&id=${encodeURIComponent(String(targetId))}`,
            `${FOTOWE_API_BASE}/projects/save.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/save_project.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
          ],
          () => ({
            method: 'POST',
            headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
            body: updateBody,
          }),
          SAVE_TIMEOUT_MS
        );
        return normalizeProjectSummary(extractSavedRaw(updated.json), updated.json, userOverride);
      }

      return normalizeProjectSummary(extractSavedRaw(json), json, userOverride);
    } catch (err: any) {
      // If an existing server project save fails on primary route, retry via projects/update.php
      if (isRemotePersisted && safeWireId && safeWireId !== 0 && !isOfflineOrNetworkError(err)) {
        const { json } = await fetchJsonWithFallback(
          [
            `${FOTOWE_API_BASE}/projects/save.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/projects/update.php?${identityQuery}`,
            `${FOTOWE_API_BASE}/update.php?${identityQuery}`,
          ],
          () => ({
            method: 'POST',
            headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
            body: bodyStr,
          }),
          SAVE_TIMEOUT_MS
        );
        return normalizeProjectSummary(extractSavedRaw(json), json, userOverride);
      }
      throw err;
    }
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
          name: item.name || 'Project Tanpa Nama',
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

    const raw = json?.project ?? json?.data ?? payload;
    return normalizeProjectSummary(raw);
  },

  async deleteProject(projectId: string): Promise<void> {
    const user = getCurrentFotoweUser();
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const bodyStr = JSON.stringify({
      id: projectId,
      project_id: projectId,
      user_id: user.id || 0,
      email: user.email || '',
    });
    await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/delete.php?${identityQuery}`,
        `${FOTOWE_API_BASE}/delete.php?${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      })
    );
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

  async exportZip(params: {
    projectName: string;
    files: Array<{ filename: string; data_url: string }>;
    userOverride?: Partial<FotoweCurrentUser> | null;
  }): Promise<
    | { kind: 'blob'; blob: Blob }
    | { kind: 'url'; downloadUrl: string; filename?: string }
  > {
    const user = getCurrentFotoweUser(params.userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const endpoints = [
      `${FOTOWE_API_BASE}/projects/export_zip.php?${identityQuery}`,
      `${FOTOWE_API_BASE}/export_zip.php?${identityQuery}`,
    ];
    const bodyStr = JSON.stringify({
      project_name: params.projectName,
      name: params.projectName,
      user_id: user.id || 0,
      email: user.email || '',
      files: params.files,
    });

    let lastErr: Error = new Error('Server ZIP tidak merespons.');

    for (let idx = 0; idx < endpoints.length; idx++) {
      const endpoint = endpoints[idx];
      const hasNext = idx < endpoints.length - 1;
      try {
        const res = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: authHeaders(
              {
                'Content-Type': 'application/json',
                Accept: 'application/zip, application/octet-stream, application/json',
              },
              user.email
            ),
            body: bodyStr,
          },
          60000
        );

        if (hasNext && (res.status === 404 || res.status === 405)) {
          lastErr = new Error(`Endpoint export_zip merespons HTTP ${res.status}.`);
          continue;
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json') || !res.ok || contentType.includes('text/')) {
          const text = await res.text().catch(() => '');
          let parsed: any = null;
          try {
            parsed = text ? JSON.parse(text) : null;
          } catch {
            parsed = null;
          }

          if (res.ok && parsed && parsed.success === true) {
            const rawUrl = String(
              parsed.download_url ?? parsed.url ?? parsed.data?.download_url ?? parsed.data?.url ?? ''
            ).trim();
            if (rawUrl && !/^javascript:/i.test(rawUrl)) {
              const resolvedUrl = /^https?:\/\//i.test(rawUrl)
                ? rawUrl
                : `https://api-laporanwe.mkverse.my.id/${rawUrl.replace(/^\/+/, '')}`;
              return {
                kind: 'url',
                downloadUrl: resolvedUrl,
                filename: typeof parsed.filename === 'string' ? parsed.filename : undefined,
              };
            }
          }

          const errMessage =
            (parsed && (parsed.message || parsed.error)) ||
            `Server ZIP merespons HTTP ${res.status}.`;
          lastErr = new Error(String(errMessage));
          if (hasNext && !parsed) continue;
          throw lastErr;
        }

        const blob = await res.blob();
        if (!blob || blob.size < 22) {
          throw new Error('File ZIP dari server kosong atau tidak valid.');
        }

        // Verify PK header bytes (0x50, 0x4B) to guarantee response is actually a binary ZIP
        const headerBytes = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
        if (headerBytes[0] !== 0x50 || headerBytes[1] !== 0x4b) {
          throw new Error('Respons server bukan file ZIP yang valid.');
        }

        return { kind: 'blob', blob };
      } catch (err: any) {
        lastErr = err instanceof Error ? err : new Error('Gagal mengemas ZIP di server.');
        if (!hasNext) throw lastErr;
      }
    }

    throw lastErr;
  },

  async listWedrivePhotos(
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweWedriveBridgeItem[]> {
    const user = getCurrentFotoweUser(userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/wedrive_bridge.php?action=list_wedrive&${identityQuery}`,
        `${FOTOWE_API_BASE}/wedrive_bridge.php?action=list_wedrive&${identityQuery}`,
      ],
      () => ({
        method: 'GET',
        cache: 'no-store',
        headers: authHeaders(undefined, user.email),
      }),
      20000
    );

    const rawItems =
      extractCollectionAsArray(json?.files) ??
      extractCollectionAsArray(json?.photos) ??
      extractCollectionAsArray(json?.items) ??
      extractCollectionAsArray(json?.data?.files) ??
      extractCollectionAsArray(json?.data?.photos) ??
      extractCollectionAsArray(json?.data?.items) ??
      extractCollectionAsArray(json?.data) ??
      extractCollectionAsArray(json) ??
      [];

    return rawItems
      .map((item: any): FotoweWedriveBridgeItem | null => {
        if (!item || typeof item !== 'object') return null;
        const wedriveId =
          item.wedrive_file_id ?? item.file_id ?? item.id ?? '';
        const rawPath =
          typeof item.path === 'string'
            ? item.path.trim()
            : typeof item.file_path === 'string'
            ? item.file_path.trim()
            : typeof item.relative_path === 'string'
            ? item.relative_path.trim()
            : null;
        const rawUrl =
          normalizeAssetUrl(
            item.mirror_url ??
              item.full_url ??
              item.source_url ??
              item.download_url ??
              item.file_url ??
              item.url ??
              item.src ??
              rawPath ??
              null
          ) || '';
        const finalUrl = unwrapFotoweOriginalUrl(rawUrl) || rawUrl;
        if (!finalUrl && !rawPath) return null;
        const mirrorUrl = unwrapFotoweOriginalUrl(item.mirror_url ?? null) || null;
        const sourceUrl = unwrapFotoweOriginalUrl(item.source_url ?? item.url ?? finalUrl) || finalUrl;
        const corsUrl = mirrorUrl || unwrapFotoweOriginalUrl(item.cors_url ?? null) || finalUrl;
        const rawThumb =
          normalizeAssetUrl(item.thumb_url ?? item.preview_url ?? item.thumbnail_url ?? null) ||
          finalUrl;
        const thumbUrl = buildFotowePreviewUrl(finalUrl || rawThumb, 320, 62) || rawThumb;
        const title =
          String(
            item.title ??
              item.original_name ??
              item.filename ??
              item.name ??
              'pas-foto.jpg'
          ).trim() || 'pas-foto.jpg';

        return {
          wedrive_file_id: wedriveId,
          url: finalUrl,
          mirror_url: mirrorUrl,
          source_url: sourceUrl,
          cors_url: corsUrl,
          thumb_url: thumbUrl,
          path: rawPath,
          title,
          file_size: Number(item.file_size ?? item.size ?? 0) || undefined,
          mime_type: typeof item.mime_type === 'string' ? item.mime_type : undefined,
          updated_at: typeof item.updated_at === 'string' ? item.updated_at : undefined,
        };
      })
      .filter((x): x is FotoweWedriveBridgeItem => Boolean(x));
  },

  async syncWedriveBridge(params: {
    projectId?: string | number;
    projectName?: string;
    artboards?: FotoweArtboardPayload[];
    assets?: FotoweAssetEntry[];
    userOverride?: Partial<FotoweCurrentUser> | null;
  }): Promise<FotoweWedriveSyncResult> {
    const user = getCurrentFotoweUser(params.userOverride);
    const identityQuery = `email=${encodeURIComponent(user.email || '')}&user_id=${encodeURIComponent(String(user.id || ''))}`;
    const safeProjectId = pickValidProjectId(params.projectId);
    const artboards = Array.isArray(params.artboards) ? params.artboards : [];
    const derivedAssets =
      params.assets && params.assets.length > 0
        ? params.assets
        : buildImagesFromArtboardsAndAssets(artboards, []);

    const bodyStr = JSON.stringify({
      action: 'sync',
      project_id: safeProjectId,
      id: safeProjectId,
      user_id: user.id || 0,
      email: user.email || '',
      name: params.projectName || '',
      artboards,
      assets: derivedAssets,
      images: derivedAssets,
      create_backup: true,
    });

    const { json } = await fetchJsonWithFallback(
      [
        `${FOTOWE_API_BASE}/projects/wedrive_bridge.php?action=sync&${identityQuery}`,
        `${FOTOWE_API_BASE}/wedrive_bridge.php?action=sync&${identityQuery}`,
      ],
      () => ({
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }, user.email),
        body: bodyStr,
      }),
      25000
    );

    const parsedAssets = extractProjectAssetsList(json, json?.data);
    const rebuiltImages = buildImagesFromArtboardsAndAssets(artboards, parsedAssets);
    const serverCount = Number(
      json?.photo_count ?? json?.data?.photo_count ?? parsedAssets.length ?? 0
    );
    return {
      success: true,
      project_id: json?.project_id ?? json?.data?.project_id ?? safeProjectId,
      photo_count: Number.isFinite(serverCount) && serverCount > 0 ? serverCount : undefined,
      backup_id: json?.backup_id ?? json?.data?.backup_id ?? null,
      assets: parsedAssets,
      images: rebuiltImages,
    };
  },
};

const OFFLINE_DRAFT_PREFIX = 'fotowe_offline_draft_';
const MAX_OFFLINE_DRAFTS = 10;

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const e = err as any;
  if (typeof e?.status === 'number' && e.status >= 400 && e.status !== 408) {
    return false;
  }
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return (
    e?.name === 'TimeoutError' ||
    e?.name === 'TypeError' ||
    /failed to fetch|load failed|network|timeout|offline|terhubung|koneksi/i.test(msg)
  );
}

export function saveOfflineProjectDraft(
  scopeIdentity: string | number,
  projectId: string | number,
  data: Record<string, any>
): boolean {
  try {
    const scopeSlug = String(scopeIdentity || 'anon')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    const cleanId = String(projectId || '').trim();
    if (!cleanId || cleanId === '0') return false;
    const key = `${OFFLINE_DRAFT_PREFIX}${scopeSlug}__${cleanId}`;
    // Strip heavy base64 thumbnail if remote photo URLs exist so offline cache stays ringan
    const slimData = {
      ...data,
      thumbnail_url:
        typeof data.thumbnail_url === 'string' &&
        data.thumbnail_url.startsWith('data:') &&
        data.thumbnail_url.length > 24000
          ? null
          : data.thumbnail_url ?? null,
      saved_locally_at: Date.now(),
    };
    const serialized = JSON.stringify(slimData);
    if (serialized.length > 350000) {
      return false;
    }

    // Enforce bounded offline draft count
    const existingKeys: Array<{ key: string; ts: number }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(OFFLINE_DRAFT_PREFIX) && k !== key) {
        let ts = 0;
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || '{}');
          ts = Number(parsed?.saved_locally_at || 0);
        } catch {}
        existingKeys.push({ key: k, ts });
      }
    }
    if (existingKeys.length >= MAX_OFFLINE_DRAFTS) {
      existingKeys.sort((a, b) => a.ts - b.ts);
      const removeCount = existingKeys.length - MAX_OFFLINE_DRAFTS + 1;
      for (let i = 0; i < removeCount; i++) {
        localStorage.removeItem(existingKeys[i].key);
      }
    }

    localStorage.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}

export function clearOfflineProjectDraft(
  scopeIdentity: string | number,
  projectId: string | number
): void {
  try {
    const scopeSlug = String(scopeIdentity || 'anon')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    const cleanId = String(projectId || '').trim();
    if (!cleanId) return;
    localStorage.removeItem(`${OFFLINE_DRAFT_PREFIX}${scopeSlug}__${cleanId}`);
  } catch {}
}

export function listOfflineProjectDrafts(scopeIdentity: string | number): FotoweProjectSummary[] {
  const out: FotoweProjectSummary[] = [];
  try {
    const scopeSlug = String(scopeIdentity || 'anon')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    const prefix = `${OFFLINE_DRAFT_PREFIX}${scopeSlug}__`;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) {
        out.push(normalizeProjectSummary({ ...parsed, saved: parsed.saved_locally_at || parsed.saved || Date.now() }));
      }
    }
  } catch {}
  return out;
}

export function getOfflineProjectDraft(
  scopeIdentity: string | number,
  projectId: string
): FotoweProjectDetail | null {
  try {
    const scopeSlug = String(scopeIdentity || 'anon')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    const raw = localStorage.getItem(`${OFFLINE_DRAFT_PREFIX}${scopeSlug}__${projectId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed ? normalizeProjectDetail(parsed) : null;
  } catch {
    return null;
  }
}

// Bounded LRU in-memory Blob caches to prevent memory bloat on multi-hundred-photo projects
class BoundedBlobCache {
  private readonly map = new Map<string, Blob>();
  private totalBytes = 0;

  constructor(private readonly maxEntries: number, private readonly maxBytes: number) {}

  get(key: string): Blob | undefined {
    const val = this.map.get(key);
    if (!val) return undefined;
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, blob: Blob): void {
    if (!key || !blob || blob.size <= 0) return;
    if (blob.size > this.maxBytes * 0.5) return;

    const existing = this.map.get(key);
    if (existing) {
      this.totalBytes -= existing.size;
      this.map.delete(key);
    }

    while (
      this.map.size >= this.maxEntries ||
      (this.map.size > 0 && this.totalBytes + blob.size > this.maxBytes)
    ) {
      const oldestKey = this.map.keys().next().value;
      if (!oldestKey) break;
      const oldestBlob = this.map.get(oldestKey);
      if (oldestBlob) this.totalBytes -= oldestBlob.size;
      this.map.delete(oldestKey);
    }

    this.map.set(key, blob);
    this.totalBytes += blob.size;
  }

  clear(): void {
    this.map.clear();
    this.totalBytes = 0;
  }
}

const previewBlobCache = new BoundedBlobCache(100, 12 * 1024 * 1024); // Maks 100 preview (~12 MB)
const fullResBlobCache = new BoundedBlobCache(20, 36 * 1024 * 1024); // Maks 20 full-res aktif (~36 MB)

export async function fetchPhotoBlobCorsSafe(urls: {
  mirrorUrl?: string | null;
  corsUrl?: string | null;
  photoUrl?: string | null;
  sourceUrl?: string | null;
  photoId?: number | null;
}): Promise<Blob | null> {
  const candidates: string[] = [];
  const pushOrig = (raw?: string | null) => {
    const orig = unwrapFotoweOriginalUrl(raw);
    if (orig && !candidates.includes(orig)) {
      candidates.push(orig);
    }
  };

  pushOrig(urls.mirrorUrl);
  pushOrig(urls.corsUrl);
  if (urls.photoId) {
    const proxyUrl = buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(urls.photoId))}`);
    if (!candidates.includes(proxyUrl)) candidates.push(proxyUrl);
  }
  pushOrig(urls.photoUrl);
  pushOrig(urls.sourceUrl);

  const token = getActiveToken();
  const userEmail = getCurrentFotoweUser().email;

  for (const url of candidates) {
    const cached = fullResBlobCache.get(url);
    if (cached) return cached;

    try {
      const isApiProxy = url.includes('/api/fotowe/');
      const reqHeaders: Record<string, string> = {};
      if (isApiProxy && token) reqHeaders.Authorization = `Bearer ${token}`;
      if (isApiProxy && userEmail) reqHeaders['X-Admin-Email'] = userEmail;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          mode: 'cors',
          cache: isApiProxy ? 'no-store' : 'default',
          headers: Object.keys(reqHeaders).length > 0 ? reqHeaders : undefined,
        },
        15000
      );
      if (res.ok) {
        const blob = await res.blob();
        const isImageBlob =
          !blob.type ||
          blob.type.startsWith('image/') ||
          blob.type === 'application/octet-stream';
        if (blob && blob.size > 0 && isImageBlob) {
          fullResBlobCache.set(url, blob);
          const origPhotoUrl = unwrapFotoweOriginalUrl(urls.photoUrl);
          if (origPhotoUrl) fullResBlobCache.set(origPhotoUrl, blob);
          return blob;
        }
      }
    } catch {
      // Try next URL candidate
    }
  }

  return null;
}

export async function fetchPhotoPreviewBlobCorsSafe(urls: {
  previewUrl?: string | null;
  corsUrl?: string | null;
  photoUrl?: string | null;
  photoId?: number | null;
  width?: number;
  quality?: number;
}): Promise<Blob | null> {
  const width = urls.width ?? 320;
  const quality = urls.quality ?? 62;
  const candidates: string[] = [];

  const pushPreview = (raw?: string | null) => {
    const p = buildFotowePreviewUrl(raw, width, quality);
    if (p && !candidates.includes(p)) candidates.push(p);
  };

  pushPreview(urls.previewUrl);
  pushPreview(urls.corsUrl);
  pushPreview(urls.photoUrl);
  if (urls.photoId) {
    const fileUrl = buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(urls.photoId))}`);
    pushPreview(fileUrl);
  }

  const token = getActiveToken();
  const userEmail = getCurrentFotoweUser().email;

  for (const url of candidates) {
    const cached = previewBlobCache.get(url);
    if (cached) return cached;

    try {
      const isApiProxy = url.includes('/api/fotowe/');
      const reqHeaders: Record<string, string> = {};
      if (isApiProxy && token) reqHeaders.Authorization = `Bearer ${token}`;
      if (isApiProxy && userEmail) reqHeaders['X-Admin-Email'] = userEmail;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          mode: 'cors',
          cache: 'default',
          headers: Object.keys(reqHeaders).length > 0 ? reqHeaders : undefined,
        },
        12000
      );
      if (res.ok) {
        const blob = await res.blob();
        const isImageBlob =
          !blob.type ||
          blob.type.startsWith('image/') ||
          blob.type === 'application/octet-stream';
        if (blob && blob.size > 0 && isImageBlob) {
          previewBlobCache.set(url, blob);
          return blob;
        }
      }
    } catch {
      // Try next preview candidate
    }
  }

  return null;
}

export function rememberPhotoBlob(url: string | null | undefined, blob: Blob) {
  if (!url || !blob || blob.size <= 0) return;
  if (isFotowePreviewCacheUrl(url)) {
    previewBlobCache.set(url, blob);
  } else {
    fullResBlobCache.set(url, blob);
  }
}

export function clearFotoweBlobCaches(opts?: { fullResOnly?: boolean }) {
  fullResBlobCache.clear();
  if (!opts?.fullResOnly) {
    previewBlobCache.clear();
  }
}

export async function pruneFotoweLocalCaches(): Promise<void> {
  pruneStorageCache(20, 150000);

  // Hapus entry localStorage FOTOWE lama yang berisi base64 besar berulang
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith('fotowe_') && k !== 'fotowe_last_project_') {
        const v = localStorage.getItem(k) || '';
        if (k.startsWith(OFFLINE_DRAFT_PREFIX)) {
          if (v.length > 350000) {
            localStorage.removeItem(k);
          }
          continue;
        }
        if (v.length > 150000 || v.includes('data:image/')) {
          localStorage.removeItem(k);
        }
      }
    }
  } catch {
    // ignore storage access errors
  }

  // Bersihkan database IndexedDB cache lama yang kosong atau melebihi batas retensi
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    try {
      const dbs = await indexedDB.databases();
      for (const dbInfo of dbs) {
        const dbName = dbInfo?.name || '';
        if (!dbName.startsWith('fotowe')) continue;
        const db = await openDbIfExists(dbName);
        if (!db) continue;
        try {
          const entries = await readAllEntriesFromStore(db);
          if (entries.length === 0) {
            db.close();
            indexedDB.deleteDatabase(dbName);
            continue;
          }
          // Batasi entri cache lokal maks 15 item terbaru; hapus yang kadaluwarsa (> 30 hari)
          const now = Date.now();
          const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
          const sorted = entries
            .map((entry) => ({
              entry,
              ts: Number(entry.value?.saved ?? entry.value?.updated_at ?? 0) || 0,
            }))
            .sort((a, b) => b.ts - a.ts);

          for (let idx = 0; idx < sorted.length; idx++) {
            const { entry, ts } = sorted[idx];
            const isExpired = ts > 0 && now - ts > maxAgeMs;
            if (idx >= 15 || isExpired) {
              await deleteEntryFromStore(db, entry.key);
            }
          }
        } finally {
          try {
            db.close();
          } catch {}
        }
      }
    } catch {
      // ignore IndexedDB inspection errors
    }
  }
}

/* ==========================================================================
   Bounded IndexedDB Project Persistence + Safe One-Time Migration
   ========================================================================== */

function getScopedIndexedDbName(userScopeIdentity: string | number): string {
  const scopeSlug = String(userScopeIdentity || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  return `fotowe_u_${scopeSlug}`;
}

function openOrCreateProjectDb(dbName: string): Promise<IDBDatabase | null> {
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

export async function saveProjectToIndexedDb(
  scopeIdentity: string | number,
  data: Record<string, any>
): Promise<boolean> {
  const cleanId = String(data?.id || '').trim();
  if (!cleanId || cleanId === '0') return false;
  // Anti data hilang: jangan pernah simpan/menimpa IndexedDB dengan artboards kosong
  if (!Array.isArray(data?.artboards) || data.artboards.length === 0) {
    return false;
  }
  const db = await openOrCreateProjectDb(getScopedIndexedDbName(scopeIdentity));
  if (!db) return false;

  try {
    // Cek jika record lama punya foto tapi snapshot baru kosong tanpa izin eksplisit
    const existingRaw = await new Promise<any>((resolve) => {
      try {
        const tx = db.transaction('p', 'readonly');
        const req = tx.objectStore('p').get(cleanId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (
      existingRaw &&
      Array.isArray(existingRaw.artboards) &&
      existingRaw.artboards.length > 0 &&
      (!Array.isArray(data.artboards) || data.artboards.length === 0)
    ) {
      return false;
    }

    const slimThumb =
      typeof data.thumbnail_url === 'string' &&
      data.thumbnail_url.startsWith('data:') &&
      data.thumbnail_url.length > 24000
        ? null
        : data.thumbnail_url ?? null;

    const record = {
      ...data,
      id: cleanId,
      thumbnail_url: slimThumb,
      saved: Number(data.saved || Date.now()),
    };

    const ok = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction('p', 'readwrite');
        tx.objectStore('p').put(record, cleanId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });

    // Enforce bounded count (max 15 recent records per user)
    if (ok) {
      const entries = await readAllEntriesFromStore(db);
      if (entries.length > 15) {
        const sorted = entries
          .map((e) => ({
            key: e.key,
            ts: Number(e.value?.saved ?? e.value?.updated_at ?? 0) || 0,
          }))
          .sort((a, b) => b.ts - a.ts);
        for (let i = 15; i < sorted.length; i++) {
          await deleteEntryFromStore(db, sorted[i].key);
        }
      }
    }
    return ok;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export async function listProjectsFromIndexedDb(
  scopeIdentity: string | number,
  userOverride?: Partial<FotoweCurrentUser> | null
): Promise<FotoweProjectSummary[]> {
  const db = await openDbIfExists(getScopedIndexedDbName(scopeIdentity));
  if (!db) return [];
  try {
    const entries = await readAllEntriesFromStore(db);
    return entries
      .map((e) => e.value)
      .filter((val) => val && typeof val === 'object' && val.id)
      .map((val) => normalizeProjectSummary(val, undefined, userOverride))
      .sort((a, b) => b.saved - a.saved);
  } catch {
    return [];
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export async function getProjectFromIndexedDb(
  scopeIdentity: string | number,
  projectId: string,
  userOverride?: Partial<FotoweCurrentUser> | null
): Promise<FotoweProjectDetail | null> {
  const cleanId = String(projectId || '').trim();
  if (!cleanId) return null;
  const db = await openDbIfExists(getScopedIndexedDbName(scopeIdentity));
  if (!db) return null;
  try {
    const raw = await new Promise<any>((resolve) => {
      try {
        const tx = db.transaction('p', 'readonly');
        const req = tx.objectStore('p').get(cleanId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return raw ? normalizeProjectDetail(raw, undefined, userOverride) : null;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export async function deleteProjectFromIndexedDb(
  scopeIdentity: string | number,
  projectId: string | number
): Promise<void> {
  const cleanId = String(projectId || '').trim();
  if (!cleanId) return;
  const db = await openDbIfExists(getScopedIndexedDbName(scopeIdentity));
  if (!db) return;
  try {
    await deleteEntryFromStore(db, cleanId);
  } finally {
    try {
      db.close();
    } catch {}
  }
}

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


