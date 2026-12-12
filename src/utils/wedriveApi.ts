import { getStoredToken, getStoredUser } from './api';
import { getActiveToken } from './fotoweApi';

export const WEDRIVE_INDEX_ORIGIN = 'https://api-laporanwe.mkverse.my.id';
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

export function resolveWedriveSession(override?: {
  token?: string;
  userId?: string | number;
  name?: string;
  email?: string;
}): WedriveSessionPayload {
  let storedWedrive: any = null;
  try {
    const raw =
      readStorageSafe(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined, 'wedrive_auth') ||
      readStorageSafe(typeof localStorage !== 'undefined' ? localStorage : undefined, 'wedrive_auth') ||
      readStorageSafe(typeof localStorage !== 'undefined' ? localStorage : undefined, 'wedrive_session');
    if (raw) storedWedrive = JSON.parse(raw);
  } catch {
    storedWedrive = null;
  }

  const storedUser = getStoredUser();
  const ss = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  const ls = typeof localStorage !== 'undefined' ? localStorage : undefined;

  const activeToken =
    (override?.token || '').trim() ||
    getActiveToken() ||
    getStoredToken() ||
    String(
      storedWedrive?.auth_token ||
        storedWedrive?.token ||
        readStorageSafe(ss, 'wedrive_auth_token') ||
        readStorageSafe(ls, 'wedrive_auth_token') ||
        readStorageSafe(ls, 'wedrive_token')
    ).trim();

  const rawUserId =
    override?.userId ??
    storedUser?.id ??
    (storedUser as any)?.user_id ??
    (storedWedrive?.user_id ||
      readStorageSafe(ss, 'wedrive_user_id') ||
      readStorageSafe(ls, 'wedrive_user_id') ||
      0);

  const email = String(
    override?.email ??
      storedUser?.email ??
      (storedWedrive?.email ||
        readStorageSafe(ss, 'wedrive_email') ||
        readStorageSafe(ls, 'wedrive_email'))
  ).trim();

  const fullName =
    String(
      override?.name ??
        storedUser?.full_name ??
        storedUser?.name ??
        (storedWedrive?.full_name ||
          storedWedrive?.name ||
          readStorageSafe(ss, 'wedrive_name') ||
          readStorageSafe(ls, 'wedrive_name') ||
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
    const serialized = JSON.stringify(session);
    const storages: Array<Storage | undefined> = [
      typeof localStorage !== 'undefined' ? localStorage : undefined,
      typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
    ];

    storages.forEach((store) => {
      writeStorageSafe(store, 'wedrive_auth', serialized);
      writeStorageSafe(store, 'wedrive_session', serialized);
      writeStorageSafe(store, 'WEDRIVE_USER', session.name);
      writeStorageSafe(store, 'wedrive_user_id', String(session.user_id || ''));
      writeStorageSafe(store, 'wedrive_email', session.email || '');
      writeStorageSafe(store, 'wedrive_name', session.name || '');
      writeStorageSafe(store, 'wedrive_quota_bytes', String(WEDRIVE_QUOTA_BYTES));
      if (session.token) {
        writeStorageSafe(store, 'wedrive_token', session.token);
        writeStorageSafe(store, 'wedrive_auth_token', session.token);
      }
    });

    try {
      (window as any).WEDRIVE_USER = session.name;
      (window as any).WEDRIVE_AUTH = session;
      window.postMessage(
        {
          type: 'WEDRIVE_AUTH',
          source: 'laporanwe',
          payload: session,
          token: session.token,
          auth_token: session.auth_token,
          user_id: session.user_id,
          name: session.name,
          full_name: session.full_name,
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

export function postWedriveAuthToFrame(
  targetWindow: Window | null | undefined,
  session: WedriveSessionPayload
): void {
  if (!targetWindow) return;
  const message = {
    type: 'WEDRIVE_AUTH',
    source: 'laporanwe',
    payload: session,
    token: session.token,
    auth_token: session.auth_token,
    user_id: session.user_id,
    name: session.name,
    full_name: session.full_name,
    email: session.email,
    quota_bytes: session.quota_bytes,
  };
  try {
    targetWindow.postMessage(message, WEDRIVE_INDEX_ORIGIN);
  } catch {
    // ignore cross-window postMessage errors
  }
}
