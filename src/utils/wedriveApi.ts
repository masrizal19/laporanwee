import { getStoredToken, getStoredUser } from './api';
import { getActiveToken } from './fotoweApi';

export const WEDRIVE_API_URL = 'https://api-laporanwe.mkverse.my.id/api/wedrive/index.php';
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
  const rounded = value >= 10 || idx === 0 ? value.toFixed(1).replace(/\.0$/, '') : value.toFixed(1).replace(/\.0$/, '');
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
    String(storedWedrive?.token || storedWedrive?.auth_token || '').trim();

  const rawUserId =
    override?.userId ??
    storedUser?.id ??
    (storedUser as any)?.user_id ??
    (queryUserId || storedWedrive?.user_id || 0);

  const email = String(
    override?.email ?? storedUser?.email ?? queryEmail ?? storedWedrive?.email ?? ''
  ).trim();

  const fullName = String(
    override?.name ??
      storedUser?.full_name ??
      storedUser?.name ??
      queryName ??
      storedWedrive?.full_name ??
      storedWedrive?.name ??
      (email ? email.split('@')[0] : 'Pengguna')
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

export function buildWedriveAuthQuery(session: WedriveSessionPayload, extra?: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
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

function buildWedriveHeaders(
  session: WedriveSessionPayload,
  isJson = false
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Admin-Email': session.email || '',
    'X-User-Id': String(session.user_id || ''),
    'X-User-Name': session.name || '',
  };
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (session.token) {
    headers.Authorization = `Bearer ${session.token}`;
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

function normalizeRemoteItem(raw: any, session: WedriveSessionPayload): WedriveItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw.item_id ?? raw.file_id ?? raw.folder_id;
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

  const fileUrl = normalizeAbsoluteUrl(raw.file_url ?? raw.url ?? raw.src ?? raw.path);
  const downloadUrl = normalizeAbsoluteUrl(raw.download_url ?? raw.file_url ?? raw.url);
  const thumbUrl = normalizeAbsoluteUrl(raw.thumb_url ?? raw.thumbnail_url ?? raw.preview_url);

  return {
    id: String(id),
    user: String(raw.user_name ?? raw.owner_name ?? raw.user ?? session.name ?? 'Saya').trim(),
    user_id: raw.user_id ?? session.user_id,
    user_email: String(raw.user_email ?? raw.email ?? session.email ?? '').trim(),
    parent,
    name: String(raw.name ?? raw.file_name ?? raw.original_name ?? raw.title ?? 'Tanpa Nama').trim() || 'Tanpa Nama',
    folder: isFolder,
    mime: String(raw.mime ?? raw.mime_type ?? (isFolder ? 'inode/directory' : 'application/octet-stream')),
    size: Number(raw.size ?? raw.file_size ?? 0) || 0,
    mod: normalizeTs(raw.mod ?? raw.updated_at ?? raw.modified_at ?? raw.created_at),
    opened: raw.opened || raw.opened_at ? normalizeTs(raw.opened ?? raw.opened_at) : undefined,
    star: normalizeBool(raw.star ?? raw.is_starred ?? raw.starred),
    trash: normalizeBool(raw.trash ?? raw.is_trashed ?? raw.trashed),
    shared: normalizeBool(raw.shared ?? raw.is_shared),
    file_url: fileUrl,
    download_url: downloadUrl || fileUrl,
    thumb_url: thumbUrl,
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
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Respons server tidak valid (${res.status})`);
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

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${WEDRIVE_API_URL}${qs}`, {
      method: 'POST',
      headers: buildWedriveHeaders(session, true),
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
    const json = await parseJsonSafe(res);
    if (!res.ok || json?.success === false) {
      throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
    }
    return json;
  } finally {
    window.clearTimeout(timeout);
  }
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
      t: Date.now(),
    });

    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${WEDRIVE_API_URL}${qs}`, {
        method: 'GET',
        cache: 'no-store',
        headers: buildWedriveHeaders(session, false),
        signal: controller.signal,
      }).finally(() => window.clearTimeout(timeout));

      const json = await parseJsonSafe(res);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
      }

      const rawItems: any[] = [];
      const dataObj = json?.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;

      if (Array.isArray(dataObj?.items)) {
        rawItems.push(...dataObj.items);
      } else {
        if (Array.isArray(dataObj?.folders)) {
          rawItems.push(...dataObj.folders.map((f: any) => ({ ...f, folder: true })));
        }
        if (Array.isArray(dataObj?.files)) {
          rawItems.push(...dataObj.files);
        }
        if (!rawItems.length && Array.isArray(json?.data)) {
          rawItems.push(...json.data);
        } else if (!rawItems.length && Array.isArray(json)) {
          rawItems.push(...json);
        }
      }

      const normalized = rawItems
        .map((entry) => normalizeRemoteItem(entry, session))
        .filter((item): item is WedriveItem => Boolean(item));

      const usedFromApi = Number(
        dataObj?.used_bytes ?? dataObj?.storage_used ?? json?.used_bytes ?? -1
      );
      const usedBytes =
        Number.isFinite(usedFromApi) && usedFromApi >= 0
          ? usedFromApi
          : normalized.reduce((acc, item) => acc + (item.size || 0), 0);

      const quotaFromApi = Number(
        dataObj?.quota_bytes ?? dataObj?.storage_quota ?? json?.quota_bytes ?? 0
      );
      const quotaBytes =
        Number.isFinite(quotaFromApi) && quotaFromApi >= WEDRIVE_QUOTA_BYTES
          ? quotaFromApi
          : WEDRIVE_QUOTA_BYTES;

      return {
        items: normalized,
        usedBytes,
        quotaBytes,
        mode: 'remote',
      };
    } catch {
      const localItems = await idbGetAll(session);
      const usedBytes = localItems.reduce((acc, item) => acc + (item.size || 0), 0);
      return {
        items: localItems.map((i) => ({ ...i, storageSource: 'local' })),
        usedBytes,
        quotaBytes: WEDRIVE_QUOTA_BYTES,
        mode: 'local',
      };
    }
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
      storageSource: 'local',
    };

    try {
      const json = await callRemoteAction(session, 'create_folder', {
        name: cleanName,
        parent,
        parent_id: parent || 0,
      });
      const candidate = json?.folder ?? json?.item ?? json?.data?.folder ?? json?.data?.item ?? json?.data;
      const normalized = normalizeRemoteItem(candidate, session);
      if (normalized) return normalized;
      return { ...fallbackItem, storageSource: 'remote' };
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

    try {
      const remoteJson = await new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${WEDRIVE_API_URL}${qs}`, true);
        if (session.token) {
          xhr.setRequestHeader('Authorization', `Bearer ${session.token}`);
        }
        if (session.email) {
          xhr.setRequestHeader('X-Admin-Email', session.email);
        }
        if (session.user_id) {
          xhr.setRequestHeader('X-User-Id', String(session.user_id));
        }
        xhr.timeout = 120000;

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            onProgress(Math.min(98, Math.round((ev.loaded / ev.total) * 100)));
          }
        };

        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300 && parsed?.success !== false) {
              resolve(parsed);
            } else {
              reject(new Error(parsed?.message || parsed?.error || `HTTP ${xhr.status}`));
            }
          } catch {
            reject(new Error(`Respons unggah tidak valid (${xhr.status})`));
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
        fd.append('token', session.token || '');
        fd.append('file', file, file.name);
        fd.append('files[]', file, file.name);
        xhr.send(fd);
      });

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
        mime: file.type || 'application/octet-stream',
        size: file.size,
        mod: Date.now(),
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
        mime: file.type || 'application/octet-stream',
        size: file.size,
        mod: Date.now(),
        blob: processedBlob,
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
      try {
        await callRemoteAction(session, actionHint, {
          id: item.id,
          name: updated.name,
          parent: updated.parent,
          parent_id: updated.parent || 0,
          star: updated.star ? 1 : 0,
          trash: updated.trash ? 1 : 0,
          opened: updated.opened,
        });
        return updated;
      } catch {
        // Fallback to local state/IDB so UI updates smoothly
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

  async destroyItem(
    session: WedriveSessionPayload,
    item: WedriveItem,
    allItems: WedriveItem[]
  ): Promise<void> {
    if (item.storageSource === 'remote') {
      try {
        await callRemoteAction(session, 'delete', { id: item.id });
        return;
      } catch {
        // Continue cleanup locally as well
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

    const res = await fetch(candidateUrl, {
      method: 'GET',
      headers: candidateUrl.includes('/api/wedrive/')
        ? buildWedriveHeaders(session, false)
        : undefined,
    });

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
