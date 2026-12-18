import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, Loader2, RefreshCw, X } from 'lucide-react';
import {
  postWedriveAuthToFrame,
  syncWedriveSession,
  WEDRIVE_INDEX_ORIGIN,
  WEDRIVE_INDEX_URL,
} from '../utils/wedriveApi';
import { fotoweApi } from '../utils/fotoweApi';

export const WEDRIVE_PICKER_URL = `${WEDRIVE_INDEX_URL}?pick=fotowe`;
export const WEDRIVE_SELECTED_PHOTO_KEY = 'wedrive_selected_photo';

export interface WedriveSelectedPhoto {
  url: string;
  cors_url?: string | null;
  thumb_url?: string | null;
  wedrive_file_id?: string | number | null;
  path?: string | null;
  title: string;
  file_size?: number;
  mime_type?: string;
}

export interface WedrivePickerModalProps {
  isOpen: boolean;
  mode: 'home' | 'editor';
  currentUser?: {
    id?: string | number;
    email?: string;
    name?: string;
  };
  onClose: () => void;
  onSelectPhoto: (photo: WedriveSelectedPhoto) => Promise<void> | void;
}

function normalizeWedriveUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || /^blob:/i.test(trimmed) || /^data:image\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  if (trimmed.startsWith('/')) {
    return `${WEDRIVE_INDEX_ORIGIN}${trimmed}`;
  }
  return `${WEDRIVE_INDEX_ORIGIN}/api/wedrive/${trimmed.replace(/^\.\//, '')}`;
}

function extractWedrivePhotoPayload(rawData: unknown): WedriveSelectedPhoto | null {
  if (rawData === null || rawData === undefined) return null;

  let data: any = rawData;
  if (typeof rawData === 'string') {
    const trimmed = rawData.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        data = JSON.parse(trimmed);
      } catch {
        return null;
      }
    } else if (/^(https?:\/\/|\/|blob:|data:image\/)/i.test(trimmed)) {
      const url = normalizeWedriveUrl(trimmed);
      return url ? { url, title: 'pas-foto.jpg' } : null;
    } else {
      return null;
    }
  }

  if (typeof data !== 'object' || Array.isArray(data)) return null;

  const msgType = String(data.type ?? data.action ?? data.event ?? '').trim();
  const ignoredTypes = new Set([
    'WEDRIVE_AUTH',
    'WEDRIVE_REQUEST_AUTH',
    'WEDRIVE_READY',
    'request_auth',
    'WEDRIVE_CLOSE',
    'WEDRIVE_CANCEL',
    'WEDRIVE_PICK_CANCEL',
    'WEDRIVE_NAVIGATE_BACK',
    'WEDRIVE_BACK',
    'LAPORANWE_BACK',
    'fotowe:close',
  ]);
  if (msgType && ignoredTypes.has(msgType)) {
    return null;
  }

  const candidate =
    (data.photo && typeof data.photo === 'object' ? data.photo : null) ??
    (data.file && typeof data.file === 'object' ? data.file : null) ??
    (data.item && typeof data.item === 'object' ? data.item : null) ??
    (data.payload && typeof data.payload === 'object' ? data.payload : null) ??
    (data.data && typeof data.data === 'object' ? data.data : null) ??
    data;

  const url = normalizeWedriveUrl(
    candidate.file_url ??
      candidate.photo_url ??
      candidate.image_url ??
      candidate.download_url ??
      candidate.url ??
      candidate.src ??
      candidate.path ??
      data.file_url ??
      data.photo_url ??
      data.image_url ??
      data.download_url ??
      data.url ??
      data.src
  );

  if (!url) return null;

  const corsUrl = normalizeWedriveUrl(candidate.cors_url ?? data.cors_url) || url;
  const thumbUrl =
    normalizeWedriveUrl(
      candidate.thumb_url ??
        candidate.thumbnail_url ??
        candidate.preview_url ??
        data.thumb_url ??
        data.thumbnail_url
    ) || url;

  const title =
    String(
      candidate.title ??
        candidate.original_name ??
        candidate.filename ??
        candidate.name ??
        data.title ??
        data.name ??
        'pas-foto.jpg'
    ).trim() || 'pas-foto.jpg';

  const fileSize = Number(candidate.file_size ?? candidate.size ?? data.file_size ?? data.size ?? 0) || undefined;
  const mimeType =
    typeof (candidate.mime_type ?? data.mime_type) === 'string'
      ? String(candidate.mime_type ?? data.mime_type)
      : undefined;

  const wedriveFileId =
    candidate.wedrive_file_id ??
    candidate.file_id ??
    candidate.id ??
    data.wedrive_file_id ??
    data.file_id ??
    null;
  const assetPath =
    typeof (candidate.path ?? candidate.file_path ?? candidate.storage_path ?? data.path) === 'string'
      ? String(candidate.path ?? candidate.file_path ?? candidate.storage_path ?? data.path).trim()
      : null;

  return {
    url,
    cors_url: corsUrl,
    thumb_url: thumbUrl,
    wedrive_file_id: wedriveFileId,
    path: assetPath,
    title,
    file_size: fileSize,
    mime_type: mimeType,
  };
}

export const WedrivePickerModal: React.FC<WedrivePickerModalProps> = ({
  isOpen,
  mode,
  currentUser,
  onClose,
  onSelectPhoto,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [inserting, setInserting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const processingSelectionRef = useRef(false);
  const wedriveBridgeListRef = useRef<any[]>([]);

  const pushAuth = useCallback(() => {
    const session = syncWedriveSession({
      userId: currentUser?.id,
      email: currentUser?.email,
      name: currentUser?.name,
    });
    postWedriveAuthToFrame(iframeRef.current?.contentWindow, session);
  }, [currentUser?.id, currentUser?.email, currentUser?.name]);

  const enrichFromWedriveBridge = useCallback((photo: WedriveSelectedPhoto): WedriveSelectedPhoto => {
    if (photo.wedrive_file_id && photo.path) return photo;
    const list = wedriveBridgeListRef.current;
    if (!list.length) return photo;
    const cleanUrl = (photo.url || '').trim();
    const cleanTitle = (photo.title || '').trim().toLowerCase();
    const matched = list.find((item) => {
      if (!item || typeof item !== 'object') return false;
      const itemUrl = String(item.url ?? item.file_url ?? item.download_url ?? '').trim();
      const itemName = String(item.name ?? item.original_name ?? item.title ?? '').trim().toLowerCase();
      return (cleanUrl && itemUrl && itemUrl === cleanUrl) || (cleanTitle && itemName && itemName === cleanTitle);
    });
    if (!matched) return photo;
    return {
      ...photo,
      wedrive_file_id: photo.wedrive_file_id ?? matched.wedrive_file_id ?? matched.file_id ?? matched.id ?? null,
      path: photo.path ?? matched.path ?? matched.file_path ?? null,
    };
  }, []);

  const handlePhotoPicked = useCallback(
    async (photo: WedriveSelectedPhoto) => {
      if (processingSelectionRef.current) return;
      processingSelectionRef.current = true;
      setErrorMessage(null);
      setInserting(true);
      try {
        await onSelectPhoto(enrichFromWedriveBridge(photo));
      } catch (err: any) {
        setErrorMessage(err?.message || 'Gagal memuat foto dari WEDRIVE ke kanvas.');
      } finally {
        setInserting(false);
        processingSelectionRef.current = false;
      }
    },
    [onSelectPhoto, enrichFromWedriveBridge]
  );

  const consumeLocalStorageSelection = useCallback(() => {
    try {
      const raw = localStorage.getItem(WEDRIVE_SELECTED_PHOTO_KEY);
      if (!raw || !raw.trim()) return;
      localStorage.removeItem(WEDRIVE_SELECTED_PHOTO_KEY);
      const parsed = extractWedrivePhotoPayload(raw);
      if (parsed) {
        void handlePhotoPicked(parsed);
      }
    } catch {
      // ignore localStorage access errors
    }
  }, [handlePhotoPicked]);

  useEffect(() => {
    if (!isOpen) return;

    setFrameLoaded(false);
    setErrorMessage(null);
    setInserting(false);
    processingSelectionRef.current = false;

    try {
      localStorage.removeItem(WEDRIVE_SELECTED_PHOTO_KEY);
    } catch {
      // ignore localStorage errors
    }

    pushAuth();

    let cancelled = false;
    fotoweApi
      .listWedrivePhotos({
        id: currentUser?.id ? Number(currentUser.id) : undefined,
        email: currentUser?.email,
        name: currentUser?.name,
      })
      .then((items) => {
        if (!cancelled && Array.isArray(items)) {
          wedriveBridgeListRef.current = items;
        }
      })
      .catch(() => {
        // Iframe picker continues working even if bridge listing is unavailable
      });

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== WEDRIVE_INDEX_ORIGIN && event.origin !== window.location.origin) {
        return;
      }
      const rawData = event.data;
      const msgType =
        typeof rawData === 'string'
          ? rawData
          : String(rawData?.type ?? rawData?.action ?? rawData?.event ?? '').trim();

      if (
        msgType === 'WEDRIVE_REQUEST_AUTH' ||
        msgType === 'WEDRIVE_READY' ||
        msgType === 'request_auth'
      ) {
        pushAuth();
        return;
      }

      if (
        msgType === 'WEDRIVE_CLOSE' ||
        msgType === 'WEDRIVE_CANCEL' ||
        msgType === 'WEDRIVE_PICK_CANCEL' ||
        msgType === 'WEDRIVE_NAVIGATE_BACK' ||
        msgType === 'WEDRIVE_BACK' ||
        msgType === 'fotowe:close'
      ) {
        onClose();
        return;
      }

      const photo = extractWedrivePhotoPayload(rawData);
      if (photo) {
        void handlePhotoPicked(photo);
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === WEDRIVE_SELECTED_PHOTO_KEY && event.newValue) {
        consumeLocalStorageSelection();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !processingSelectionRef.current) {
        event.preventDefault();
        onClose();
      }
    };

    const onWindowFocus = () => {
      consumeLocalStorageSelection();
    };

    const pollId = window.setInterval(consumeLocalStorageSelection, 300);

    window.addEventListener('message', onMessage);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, pushAuth, onClose, handlePhotoPicked, consumeLocalStorageSelection, currentUser?.id, currentUser?.email, currentUser?.name]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0f1126]/65 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Galeri Foto WEDRIVE"
      onClick={(e) => {
        if (e.target === e.currentTarget && !inserting) {
          onClose();
        }
      }}
    >
      <div className="flex flex-col w-full max-w-[1220px] h-[90dvh] rounded-2xl bg-white shadow-2xl border border-[rgba(20,20,60,0.12)] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[rgba(20,20,60,0.08)] bg-[#fafafe]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2738ea]/10 text-[#2738ea]">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#1a1446] truncate">
                {mode === 'editor' ? 'Pilih Pas Foto dari WEDRIVE' : 'Galeri Foto · WEDRIVE'}
              </div>
              <div className="text-[11px] text-[#5d5f75] truncate">
                {mode === 'editor'
                  ? 'Pilih foto dari penyimpanan WEDRIVE untuk langsung dimasukkan ke slot aktif.'
                  : 'Kelola dan telusuri pas foto langsung di penyimpanan WEDRIVE.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {inserting && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2738ea] px-2.5 py-1 rounded-lg bg-[#2738ea]/10">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Memuat foto...</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setFrameLoaded(false);
                setFrameKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(20,20,60,0.12)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1a1446] hover:bg-[#f2f3f9] transition-colors cursor-pointer"
              title="Muat ulang WEDRIVE"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={inserting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a1446] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2a216a] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="px-4 py-2 bg-[#ff3d6e]/10 border-b border-[#ff3d6e]/20 text-xs font-medium text-[#b51d47] flex items-center justify-between gap-2">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        <div className="relative flex-1 bg-[#f6f6f7] overflow-hidden">
          {!frameLoaded && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#f6f6f7] text-[#5d5f75]">
              <Loader2 className="h-6 w-6 animate-spin text-[#2738ea]" aria-hidden="true" />
              <span className="text-xs font-medium">Menghubungkan ke WEDRIVE...</span>
            </div>
          )}
          <iframe
            ref={iframeRef}
            key={frameKey}
            src={WEDRIVE_PICKER_URL}
            title="WEDRIVE Galeri Pas Foto"
            className="block w-full h-full border-0"
            allow="clipboard-read; clipboard-write"
            onLoad={() => {
              setFrameLoaded(true);
              pushAuth();
              window.setTimeout(pushAuth, 250);
              window.setTimeout(pushAuth, 800);
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default WedrivePickerModal;
