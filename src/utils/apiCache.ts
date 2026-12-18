/**
 * In-Memory & Local Persistent Fast-Page-Load Caching + Request Deduplication & Timeout
 * Mendukung Stale-While-Revalidate yang tahan browser reload (F5), in-flight promise
 * deduplication agar request URL yang sama tidak terkirim ganda, dan timeout AbortController.
 */

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();
const TTL = 120000; // 2 menit cache aktif
const MAX_MEMORY_ENTRIES = 60;
const MAX_STORAGE_ENTRY_CHARS = 180000; // ~180 KB maks per entry localStorage
export const DEFAULT_REQUEST_TIMEOUT_MS = 15000;
export const UPLOAD_REQUEST_TIMEOUT_MS = 60000;

function setMemoryCacheEntry<T>(key: string, data: T, timestamp: number = Date.now()): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (now - entry.timestamp > TTL * 3) {
      memoryCache.delete(k);
    }
  }
  while (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, { data, timestamp });
}

function containsHeavyBase64(serialized: string): boolean {
  const idx = serialized.indexOf('data:image/');
  if (idx === -1) return false;
  // Izinkan thumbnail kecil (< 16KB), blokir base64 berulang/besar
  return serialized.length > 24000 || serialized.indexOf('data:image/', idx + 12) !== -1;
}

export function pruneStorageCache(maxCacheKeys = 24, maxEntryChars = MAX_STORAGE_ENTRY_CHARS): void {
  try {
    const cacheKeys: Array<{ key: string; size: number }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('cache_')) continue;
      const val = localStorage.getItem(key) || '';
      if (val.length > maxEntryChars || containsHeavyBase64(val)) {
        cacheKeys.push({ key, size: -1 });
      } else {
        cacheKeys.push({ key, size: val.length });
      }
    }

    const kept: Array<{ key: string; size: number }> = [];
    for (const item of cacheKeys) {
      if (item.size < 0) {
        localStorage.removeItem(item.key);
      } else {
        kept.push(item);
      }
    }

    if (kept.length > maxCacheKeys) {
      const excess = kept.length - maxCacheKeys;
      for (let i = 0; i < excess; i++) {
        localStorage.removeItem(kept[i].key);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function safeWriteStorageCache(storageKey: string, data: unknown): void {
  const fullKey = `cache_${storageKey}`;
  try {
    const serialized = JSON.stringify(data);
    if (!serialized || serialized.length > MAX_STORAGE_ENTRY_CHARS || containsHeavyBase64(serialized)) {
      localStorage.removeItem(fullKey);
      return;
    }
    localStorage.setItem(fullKey, serialized);
  } catch (e: any) {
    try {
      pruneStorageCache(12, 100000);
      const serialized = JSON.stringify(data);
      if (serialized && serialized.length <= MAX_STORAGE_ENTRY_CHARS && !containsHeavyBase64(serialized)) {
        localStorage.setItem(fullKey, serialized);
      }
    } catch {
      console.warn(`[apiCache] Gagal menyimpan backup ${fullKey}:`, e);
    }
  }
}

/**
 * Fetch wrapper with AbortController timeout support + external signal forwarding
 */
export const fetchWithTimeout = async (
  url: string,
  options: RequestInit = {},
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<Response> => {
  const controller = new AbortController();
  let timedOut = false;

  const timerId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timerId);
      const abortErr = new Error('Permintaan dibatalkan.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (timedOut) {
      const timeoutErr: any = new Error(
        'Permintaan ke server melebihi batas waktu. Periksa koneksi internet Anda lalu coba lagi.'
      );
      timeoutErr.name = 'TimeoutError';
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timerId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
};

/**
 * Fetch data dengan in-memory cache, in-flight request deduplication,
 * timeout protection, dan backup persistent storage yang dibatasi ukurannya.
 */
export const fetchWithCache = async <T = any>(
  url: string,
  optionsOrHeaders: RequestInit | HeadersInit = {},
  storageKey?: string,
  ttlMs: number = TTL
): Promise<T> => {
  let reqOptions: RequestInit = {};
  if (
    typeof optionsOrHeaders === 'object' &&
    optionsOrHeaders !== null &&
    ('headers' in optionsOrHeaders || 'method' in optionsOrHeaders || 'signal' in optionsOrHeaders)
  ) {
    reqOptions = optionsOrHeaders as RequestInit;
  } else {
    reqOptions = { headers: optionsOrHeaders as HeadersInit };
  }

  // 1. Cek memory cache
  const mem = memoryCache.get(url);
  const now = Date.now();
  if (mem && now - mem.timestamp < ttlMs) {
    memoryCache.delete(url);
    memoryCache.set(url, mem);
    return mem.data;
  }

  // 2. Cek local backup saat reload browser
  if (storageKey && !mem) {
    try {
      const backup = localStorage.getItem(`cache_${storageKey}`);
      if (backup) {
        if (backup.length > MAX_STORAGE_ENTRY_CHARS || containsHeavyBase64(backup)) {
          localStorage.removeItem(`cache_${storageKey}`);
        } else {
          const parsed = JSON.parse(backup);
          setMemoryCacheEntry(url, parsed, now);
        }
      }
    } catch (e) {
      console.warn(`[apiCache] Gagal membaca backup cache_${storageKey}:`, e);
    }
  }

  // 3. Deduplikasi request identik yang sedang berjalan (in-flight)
  const existingFlight = inFlightRequests.get(url);
  if (existingFlight) {
    return existingFlight;
  }

  // 4. Fetch data terbaru dengan timeout
  const flightPromise = (async () => {
    try {
      const res = await fetchWithTimeout(url, reqOptions, DEFAULT_REQUEST_TIMEOUT_MS);
      const json = await res.json();
      if (json && json.success !== false) {
        setMemoryCacheEntry(url, json, Date.now());
        if (storageKey) {
          safeWriteStorageCache(storageKey, json);
        }
        return json;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw err;
      }
      console.warn(`[apiCache] Network fetch fallback to cached/backup for ${url}:`, err);
    } finally {
      inFlightRequests.delete(url);
    }

    return (memoryCache.get(url)?.data as T) || (mem?.data as T) || (null as any);
  })();

  inFlightRequests.set(url, flightPromise);
  return flightPromise;
};

/**
 * Mengambil data cache secara sinkron untuk inisialisasi state seketika (0ms reload tahan F5)
 */
export const getCachedData = <T = any>(url: string, storageKey?: string): T | null => {
  const mem = memoryCache.get(url);
  if (mem) {
    memoryCache.delete(url);
    memoryCache.set(url, mem);
    return mem.data;
  }

  if (storageKey) {
    try {
      const backup = localStorage.getItem(`cache_${storageKey}`);
      if (backup) {
        if (backup.length > MAX_STORAGE_ENTRY_CHARS || containsHeavyBase64(backup)) {
          localStorage.removeItem(`cache_${storageKey}`);
          return null;
        }
        const parsed = JSON.parse(backup);
        setMemoryCacheEntry(url, parsed, Date.now());
        return parsed;
      }
    } catch (_) {}
  }

  return null;
};

/**
 * Menyimpan data ke dalam memoryCache dan backup localStorage
 */
export const setCachedData = <T = any>(url: string, data: T, storageKey?: string): void => {
  if (data !== undefined && data !== null) {
    setMemoryCacheEntry(url, data, Date.now());
    if (storageKey) {
      safeWriteStorageCache(storageKey, data);
    }
  }
};

/**
 * Invalidate cache di memori dan storage secara aman (mendukung pola/prefix)
 */
export const invalidateCache = (pattern?: string): void => {
  if (!pattern) {
    memoryCache.clear();
    return;
  }

  for (const key of Array.from(memoryCache.keys())) {
    if (key.includes(pattern)) {
      memoryCache.delete(key);
    }
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('cache_') && key.includes(pattern)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (_) {}
};

export const fetchWithFastCache = fetchWithCache;

export default {
  fetchWithCache,
  fetchWithFastCache,
  fetchWithTimeout,
  getCachedData,
  setCachedData,
  invalidateCache,
  pruneStorageCache,
};
