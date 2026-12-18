import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Image as ImageIcon, Loader2, RefreshCw, Search, X } from 'lucide-react';
import {
  postWedriveAuthToFrame,
  syncWedriveSession,
  WEDRIVE_INDEX_ORIGIN,
  WEDRIVE_INDEX_URL,
} from '../utils/wedriveApi';
import {
  buildFotowePreviewUrl,
  fotoweApi,
  FotoweWedriveBridgeItem,
  unwrapFotoweOriginalUrl,
} from '../utils/fotoweApi';

export const WEDRIVE_PICKER_URL = `${WEDRIVE_INDEX_URL}?pick=fotowe`;
export const WEDRIVE_SELECTED_PHOTO_KEY = 'wedrive_selected_photo';

export interface WedriveSelectedPhoto {
  wedrive_file_id?: string | number | null;
  url: string;
  path?: string | null;
  mirror_url?: string | null;
  source_url?: string | null;
  cors_url?: string | null;
  thumb_url?: string | null;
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
      return url ? { url, source_url: url, title: 'pas-foto.jpg' } : null;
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

  const rawPrimaryUrl = normalizeWedriveUrl(
    candidate.mirror_url ??
      candidate.full_url ??
      candidate.original_url ??
      candidate.file_url ??
      candidate.photo_url ??
      candidate.image_url ??
      candidate.download_url ??
      candidate.url ??
      candidate.src ??
      candidate.path ??
      data.mirror_url ??
      data.full_url ??
      data.file_url ??
      data.photo_url ??
      data.image_url ??
      data.download_url ??
      data.url ??
      data.src
  );

  const url = unwrapFotoweOriginalUrl(rawPrimaryUrl) || rawPrimaryUrl;
  if (!url) return null;

  const rawWedriveFileId =
    candidate.wedrive_file_id ??
    candidate.file_id ??
    candidate.id ??
    data.wedrive_file_id ??
    data.file_id ??
    null;
  const wedriveFileId =
    rawWedriveFileId !== null && rawWedriveFileId !== undefined && String(rawWedriveFileId).trim() !== ''
      ? rawWedriveFileId
      : null;

  const rawPath =
    candidate.path ??
    candidate.file_path ??
    candidate.relative_path ??
    data.path ??
    data.file_path ??
    null;
  const path = typeof rawPath === 'string' && rawPath.trim() ? rawPath.trim() : null;

  const rawMirrorUrl = normalizeWedriveUrl(candidate.mirror_url ?? data.mirror_url);
  const mirrorUrl = rawMirrorUrl ? unwrapFotoweOriginalUrl(rawMirrorUrl) || rawMirrorUrl : null;
  const rawSourceUrl = normalizeWedriveUrl(
    candidate.source_url ?? candidate.original_url ?? data.source_url
  );
  const sourceUrl = (rawSourceUrl ? unwrapFotoweOriginalUrl(rawSourceUrl) || rawSourceUrl : '') || url;

  const rawCorsUrl = normalizeWedriveUrl(candidate.cors_url ?? data.cors_url);
  const corsUrl = mirrorUrl || (rawCorsUrl ? unwrapFotoweOriginalUrl(rawCorsUrl) || rawCorsUrl : '') || url;
  const rawThumb =
    normalizeWedriveUrl(
      candidate.preview_url ??
        candidate.thumb_url ??
        candidate.thumbnail_url ??
        data.preview_url ??
        data.thumb_url ??
        data.thumbnail_url
    ) || url;
  const thumbUrl = buildFotowePreviewUrl(url || rawThumb, 320, 62) || rawThumb;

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

  return {
    wedrive_file_id: wedriveFileId,
    url,
    path,
    mirror_url: mirrorUrl,
    source_url: sourceUrl,
    cors_url: corsUrl,
    thumb_url: thumbUrl,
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
  const [activeTab, setActiveTab] = useState<'bridge' | 'explorer'>('bridge');
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [inserting, setInserting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bridgePhotos, setBridgePhotos] = useState<FotoweWedriveBridgeItem[]>([]);
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const processingSelectionRef = useRef(false);

  const pushAuth = useCallback(() => {
    const session = syncWedriveSession({
      userId: currentUser?.id,
      email: currentUser?.email,
      name: currentUser?.name,
    });
    postWedriveAuthToFrame(iframeRef.current?.contentWindow, session);
  }, [currentUser?.id, currentUser?.email, currentUser?.name]);

  const loadBridgePhotos = useCallback(async () => {
    setBridgeLoading(true);
    setBridgeError(null);
    try {
      const items = await fotoweApi.listWedrivePhotos({
        id: currentUser?.id ? Number(currentUser.id) : undefined,
        email: currentUser?.email,
        name: currentUser?.name,
        full_name: currentUser?.name,
      });
      setBridgePhotos(items);
      if (!items.length) {
        setActiveTab('explorer');
      }
    } catch {
      setBridgeError('Gagal memuat daftar foto cepat. Membuka Explorer WEDRIVE…');
      setActiveTab('explorer');
    } finally {
      setBridgeLoading(false);
    }
  }, [currentUser?.id, currentUser?.email, currentUser?.name]);

  const handlePhotoPicked = useCallback(
    async (photo: WedriveSelectedPhoto) => {
      if (processingSelectionRef.current) return;
      processingSelectionRef.current = true;
      setErrorMessage(null);
      setInserting(true);
      try {
        await onSelectPhoto(photo);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Gagal memuat foto dari WEDRIVE ke kanvas.');
      } finally {
        setInserting(false);
        processingSelectionRef.current = false;
      }
    },
    [onSelectPhoto]
  );

  const handleSelectBridgeItem = useCallback(
    (item: FotoweWedriveBridgeItem) => {
      const primaryUrl = unwrapFotoweOriginalUrl(item.mirror_url || item.url || item.source_url) || item.url;
      void handlePhotoPicked({
        wedrive_file_id: item.wedrive_file_id,
        url: primaryUrl,
        path: item.path ?? null,
        mirror_url: item.mirror_url ?? null,
        source_url: item.source_url || primaryUrl,
        cors_url: item.mirror_url || item.cors_url || primaryUrl,
        thumb_url: item.thumb_url || buildFotowePreviewUrl(primaryUrl, 320, 62),
        title: item.title || 'pas-foto.jpg',
        file_size: item.file_size,
        mime_type: item.mime_type,
      });
    },
    [handlePhotoPicked]
  );

  const filteredBridgePhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bridgePhotos;
    return bridgePhotos.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        String(item.path || '').toLowerCase().includes(q)
    );
  }, [bridgePhotos, searchQuery]);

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

    setActiveTab('bridge');
    setFrameLoaded(false);
    setErrorMessage(null);
    setBridgeError(null);
    setSearchQuery('');
    setInserting(false);
    processingSelectionRef.current = false;

    try {
      localStorage.removeItem(WEDRIVE_SELECTED_PHOTO_KEY);
    } catch {
      // ignore localStorage errors
    }

    pushAuth();
    void loadBridgePhotos();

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
      window.clearInterval(pollId);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, pushAuth, onClose, handlePhotoPicked, consumeLocalStorageSelection, loadBridgePhotos]);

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
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[rgba(20,20,60,0.08)] bg-[#fafafe]">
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
                  ? 'Pilih foto dari penyimpanan WEDRIVE untuk langsung ditautkan ke slot aktif.'
                  : 'Telusuri aset pas foto yang tersinkron antara WEDRIVE dan FOTOWE.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {inserting && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2738ea] px-2.5 py-1 rounded-lg bg-[#2738ea]/10">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Memuat foto...</span>
              </span>
            )}
            <div className="inline-flex rounded-lg border border-[rgba(20,20,60,0.12)] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('bridge')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'bridge'
                    ? 'bg-[#2738ea] text-white'
                    : 'text-[#5d5f75] hover:text-[#1a1446]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Foto WEDRIVE</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('explorer')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'explorer'
                    ? 'bg-[#2738ea] text-white'
                    : 'text-[#5d5f75] hover:text-[#1a1446]'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explorer WEDRIVE</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'bridge') {
                  void loadBridgePhotos();
                } else {
                  setFrameLoaded(false);
                  setFrameKey((k) => k + 1);
                }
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

        {activeTab === 'bridge' ? (
          <div className="flex flex-1 flex-col bg-[#f6f6f7] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[rgba(20,20,60,0.08)] bg-white">
              <div className="relative flex-1 max-w-md">
                <Search className="h-3.5 w-3.5 text-[#5d5f75] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama file atau folder di WEDRIVE..."
                  className="w-full rounded-lg border border-[rgba(20,20,60,0.14)] bg-[#fafafe] pl-8 pr-3 py-1.5 text-xs text-[#1a1446] placeholder:text-[#86889d] focus:outline-none focus:border-[#2738ea]"
                />
              </div>
              <span className="text-[11px] font-medium text-[#5d5f75] shrink-0">
                {bridgeLoading ? 'Memuat…' : `${filteredBridgePhotos.length} foto`}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {bridgeLoading ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-[#5d5f75]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#2738ea]" aria-hidden="true" />
                  <span className="text-xs font-medium">Memuat galeri foto WEDRIVE…</span>
                </div>
              ) : filteredBridgePhotos.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-[#5d5f75]">
                  <p className="text-xs font-medium">
                    {bridgeError || 'Tidak ada foto ditemukan di tampilan cepat.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('explorer')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2738ea] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1f2ec7] transition-colors cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Buka Explorer WEDRIVE</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {filteredBridgePhotos.map((item) => {
                    const thumbSrc =
                      item.thumb_url || buildFotowePreviewUrl(item.mirror_url || item.url, 320, 62) || item.url;
                    return (
                      <button
                        key={`${String(item.wedrive_file_id || '')}-${item.url}`}
                        type="button"
                        disabled={inserting}
                        onClick={() => handleSelectBridgeItem(item)}
                        className="group flex flex-col overflow-hidden rounded-xl border border-[rgba(20,20,60,0.1)] bg-white text-left transition-all hover:border-[#2738ea] hover:shadow-md disabled:opacity-60 cursor-pointer"
                      >
                        <div className="aspect-[3/4] w-full bg-[#eef1f7] overflow-hidden relative">
                          <img
                            src={thumbSrc}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2 min-w-0 w-full">
                          <div className="text-[11px] font-semibold text-[#1a1446] truncate">
                            {item.title}
                          </div>
                          {item.path && (
                            <div className="text-[10px] text-[#5d5f75] truncate mt-0.5">
                              {item.path}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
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
        )}
      </div>
    </div>
  );
};

export default WedrivePickerModal;
