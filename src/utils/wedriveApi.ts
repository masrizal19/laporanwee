import { getStoredToken, getStoredUser } from './api';
import { getActiveToken } from './fotoweApi';

export const WEDRIVE_INDEX_URL = 'https://api-laporanwe.mkverse.my.id/api/wedrive/index.php';
export const WEDRIVE_PUBLIC_URL = 'https://laporanwe.mkverse.my.id/Aplikasi/Wedrive';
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
      queryToken = (params.get('auth_token') || params.get('token') || '').trim();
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
      storedWedrive?.auth_token ||
        storedWedrive?.token ||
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
    } catch {
      // ignore global errors
    }
  }

  return session;
}

export function buildWedriveLaunchQuery(session: WedriveSessionPayload): string {
  const params = new URLSearchParams();
  if (session.auth_token) {
    params.set('auth_token', session.auth_token);
    params.set('token', session.auth_token);
  }
  if (
    session.user_id !== undefined &&
    session.user_id !== null &&
    String(session.user_id) !== '' &&
    String(session.user_id) !== '0'
  ) {
    params.set('user_id', String(session.user_id));
  }
  if (session.email) {
    params.set('email', session.email);
  }
  if (session.name) {
    params.set('name', session.name);
    params.set('nama', session.name);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function buildWedriveDirectIndexUrl(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
}): string {
  const session = resolveWedriveSession(override);
  return `${WEDRIVE_INDEX_URL}${buildWedriveLaunchQuery(session)}`;
}

export function redirectToWedriveIndex(
  override?: {
    token?: string;
    userId?: string | number;
    name?: string;
    email?: string;
  },
  replaceHistory = false
): string {
  const session = syncWedriveSession(override);
  const targetUrl = `${WEDRIVE_INDEX_URL}${buildWedriveLaunchQuery(session)}`;
  if (typeof window !== 'undefined') {
    if (replaceHistory) {
      window.location.replace(targetUrl);
    } else {
      window.location.assign(targetUrl);
    }
  }
  return targetUrl;
}
