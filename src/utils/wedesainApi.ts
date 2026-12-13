import { getStoredToken, getStoredUser } from './api';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  fetchWithTimeout,
  UPLOAD_REQUEST_TIMEOUT_MS,
} from './apiCache';
import { getActiveToken } from './fotoweApi';

export const WEDESAIN_INDEX_ORIGIN = 'https://api-laporanwe.mkverse.my.id';
export const WEDESAIN_API_BASE = 'https://api-laporanwe.mkverse.my.id/api/wedesain';
export const WEDESAIN_INDEX_URL = 'https://api-laporanwe.mkverse.my.id/api/wedesain/index.php';
export const WEDESAIN_PUBLIC_URL = 'https://laporanwe.mkverse.my.id/Aplikasi/wedesain';

export const WEDESAIN_ENDPOINTS = {
  projectCreate: `${WEDESAIN_API_BASE}/project_create.php`,
  projectList: `${WEDESAIN_API_BASE}/project_list.php`,
  projectLoad: `${WEDESAIN_API_BASE}/project_load.php`,
  projectSave: `${WEDESAIN_API_BASE}/project_save.php`,
  projectDuplicate: `${WEDESAIN_API_BASE}/project_duplicate.php`,
  projectDelete: `${WEDESAIN_API_BASE}/project_delete.php`,
  mediaUpload: `${WEDESAIN_API_BASE}/media_upload.php`,
  mediaDelete: `${WEDESAIN_API_BASE}/media_delete.php`,
  versionList: `${WEDESAIN_API_BASE}/version_list.php`,
  versionRestore: `${WEDESAIN_API_BASE}/version_restore.php`,
  publish: `${WEDESAIN_API_BASE}/publish.php`,
  unpublish: `${WEDESAIN_API_BASE}/unpublish.php`,
  prefsUpdate: `${WEDESAIN_API_BASE}/prefs_update.php`,
} as const;

export type WedesaiEndpointKey = keyof typeof WEDESAIN_ENDPOINTS;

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
  title: string;
  name?: string;
  slug?: string;
  thumbnail_url?: string | null;
  status?: string;
  is_published?: boolean;
  published_url?: string | null;
  theme?: string;
  updated_at?: string;
  created_at?: string;
  [key: string]: any;
}

export interface WedesainApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  csrf_token?: string;
  [key: string]: any;
}

const CSRF_STORAGE_KEY = 'wedesain_csrf_token';
const inFlightRequests = new Map<string, Promise<any>>();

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
      window.postMessage(
        {
          type: 'WEDESAIN_AUTH',
          source: 'laporanwe',
          payload: session,
          token: session.token,
          auth_token: session.auth_token,
          user_id: session.user_id,
          name: session.name,
          full_name: session.full_name,
          email: session.email,
          csrf_token: session.csrf_token,
        },
        window.location.origin
      );
    } catch {
      // ignore postMessage errors
    }
  }

  return session;
}

export function postWedesainAuthToFrame(
  targetWindow: Window | null | undefined,
  session: WedesainSessionPayload
): void {
  if (!targetWindow) return;
  const message = {
    type: 'WEDESAIN_AUTH',
    source: 'laporanwe',
    payload: session,
    token: session.token,
    auth_token: session.auth_token,
    user_id: session.user_id,
    name: session.name,
    full_name: session.full_name,
    email: session.email,
    csrf_token: session.csrf_token,
  };
  try {
    targetWindow.postMessage(message, WEDESAIN_INDEX_ORIGIN);
  } catch {
    // ignore cross-window postMessage errors
  }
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

function resolveEndpointUrl(endpointOrUrl: string): string {
  const trimmed = (endpointOrUrl || '').trim();
  if (trimmed.startsWith(`${WEDESAIN_API_BASE}/`)) {
    return trimmed;
  }
  const cleanFile = trimmed.replace(/^\/+/, '').replace(/^api\/wedesain\//i, '');
  if (!cleanFile) {
    throw new Error('Endpoint WeDesain tidak valid.');
  }
  return `${WEDESAIN_API_BASE}/${cleanFile}`;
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
): Promise<WedesainNormalizedResult<T>> {
  const session = resolveWedesainSession();
  const baseUrl = resolveEndpointUrl(endpointOrUrl);
  const method = options.method || 'POST';
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const url = new URL(baseUrl);
  url.searchParams.set('user_id', String(session.user_id || ''));
  url.searchParams.set('email', session.email || '');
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

    if (json && typeof json === 'object' && typeof json.csrf_token === 'string' && json.csrf_token) {
      setWedesainCsrfToken(json.csrf_token);
    }

    if (!response.ok || json?.success === false) {
      const errMsg =
        json?.message ||
        json?.error ||
        `Permintaan WeDesain gagal (HTTP ${response.status}).`;
      const err: any = new Error(errMsg);
      err.status = response.status;
      err.payload = json;
      throw err;
    }

    return json as WedesainNormalizedResult<T>;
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

type WedesainNormalizedResult<T> = WedesainApiResponse<T>;

export const wedesainApi = {
  request: executeWedesainRequest,

  async listProjects(params?: { search?: string; status?: string; limit?: number }) {
    return executeWedesainRequest<WedesainProjectListData>(WEDESAIN_ENDPOINTS.projectList, {
      method: 'GET',
      query: {
        q: params?.search,
        status: params?.status,
        limit: params?.limit,
      },
    });
  },

  async createProject(payload: {
    title?: string;
    name?: string;
    template_id?: string | number;
    data?: Record<string, any>;
    theme?: string;
    [key: string]: any;
  }) {
    return executeWedesainRequest<WedesainProjectDetailData>(WEDESAIN_ENDPOINTS.projectCreate, {
      method: 'POST',
      body: payload,
    });
  },

  async loadProject(projectId: string | number) {
    return executeWedesainRequest<WedesainProjectDetailData>(WEDESAIN_ENDPOINTS.projectLoad, {
      method: 'GET',
      query: { id: projectId, project_id: projectId },
    });
  },

  async saveProject(payload: {
    id: string | number;
    project_id?: string | number;
    title?: string;
    data?: Record<string, any>;
    html?: string;
    css?: string;
    theme?: string;
    [key: string]: any;
  }) {
    const projectId = payload.project_id ?? payload.id;
    return executeWedesainRequest<WedesainProjectDetailData>(WEDESAIN_ENDPOINTS.projectSave, {
      method: 'POST',
      body: {
        ...payload,
        id: payload.id ?? projectId,
        project_id: projectId,
      },
    });
  },

  async duplicateProject(projectId: string | number, title?: string) {
    return executeWedesainRequest<WedesainProjectDetailData>(WEDESAIN_ENDPOINTS.projectDuplicate, {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
        ...(title ? { title } : {}),
      },
    });
  },

  async deleteProject(projectId: string | number) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.projectDelete, {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
      },
    });
  },

  async uploadMedia(
    file: File,
    options?: { project_id?: string | number; kind?: 'photo' | 'logo' | string }
  ) {
    const fd = new FormData();
    fd.append('file', file, file.name);
    if (options?.project_id !== undefined && options.project_id !== null) {
      fd.append('project_id', String(options.project_id));
    }
    if (options?.kind) {
      fd.append('kind', options.kind);
    }
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.mediaUpload, {
      method: 'POST',
      body: fd,
      timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
    });
  },

  async deleteMedia(mediaId: string | number, projectId?: string | number) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.mediaDelete, {
      method: 'POST',
      body: {
        id: mediaId,
        media_id: mediaId,
        ...(projectId !== undefined ? { project_id: projectId } : {}),
      },
    });
  },

  async listVersions(projectId: string | number) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.versionList, {
      method: 'GET',
      query: { id: projectId, project_id: projectId },
    });
  },

  async restoreVersion(projectId: string | number, versionId: string | number) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.versionRestore, {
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
    payload?: { slug?: string; custom_domain?: string; [key: string]: any }
  ) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.publish, {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
        ...(payload || {}),
      },
    });
  },

  async unpublishProject(projectId: string | number) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.unpublish, {
      method: 'POST',
      body: {
        id: projectId,
        project_id: projectId,
      },
    });
  },

  async updatePrefs(prefs: { theme?: string; [key: string]: any }) {
    return executeWedesainRequest(WEDESAIN_ENDPOINTS.prefsUpdate, {
      method: 'POST',
      body: prefs,
    });
  },
};

type WedesainProjectListData = WedesainProjectSummary[] | { projects?: WedesainProjectSummary[] };
type WedesainProjectDetailData = WedesainProjectSummary;
