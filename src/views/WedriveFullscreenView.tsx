import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildWedriveLaunchQuery,
  formatWedriveDate,
  formatWedriveSize,
  syncWedriveSession,
  WEDRIVE_QUOTA_BYTES,
  wedriveApi,
  WedriveItem,
  WedriveSessionPayload,
} from '../utils/wedriveApi';
import '../styles/wedrive.css';

export interface WedriveFullscreenViewProps {
  userId?: string | number;
  userEmail?: string;
  userName?: string;
  authToken?: string;
  onBackToLaporanWe: () => void;
}

type WedriveTab = 'drive' | 'shared' | 'recent' | 'star' | 'trash';

interface JobToast {
  id: string;
  text: string;
  pct: number;
  failed?: boolean;
}

interface ClipboardState {
  id: string;
  cut: boolean;
}

interface ContextMenuState {
  x: number;
  y: number;
  item: WedriveItem | null;
}

function getKind(item: WedriveItem): string {
  return (item.mime || '').split('/')[0];
}

function getAccentColor(item: WedriveItem): string {
  const k = getKind(item);
  if (k === 'image') return '#0fa35a';
  if (k === 'video') return '#ec4c89';
  if (item.mime === 'application/pdf') return '#e2574c';
  return '#2b6fe8';
}

function getIconGlyph(item: WedriveItem): string {
  if (item.folder) return '📁';
  const k = getKind(item);
  if (k === 'image') return '🖼';
  if (k === 'video') return '🎬';
  if (k === 'audio') return '🎵';
  return '📄';
}

export const WedriveFullscreenView: React.FC<WedriveFullscreenViewProps> = ({
  userId,
  userEmail,
  userName,
  authToken,
  onBackToLaporanWe,
}) => {
  const [session, setSession] = useState<WedriveSessionPayload>(() =>
    syncWedriveSession({
      token: authToken,
      userId,
      name: userName,
      email: userEmail,
    })
  );

  const [items, setItems] = useState<WedriveItem[]>([]);
  const [usedBytes, setUsedBytes] = useState<number>(0);
  const [quotaBytes, setQuotaBytes] = useState<number>(WEDRIVE_QUOTA_BYTES);
  const [activeTab, setActiveTab] = useState<WedriveTab>('drive');
  const [currentDir, setCurrentDir] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedRowId, setSelectedRowId] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Splash loading state
  const [splashPct, setSplashPct] = useState<number>(0);
  const [splashDone, setSplashDone] = useState<boolean>(false);

  // Progress jobs
  const [jobs, setJobs] = useState<JobToast[]>([]);

  // Modals
  const [folderModal, setFolderModal] = useState<{
    open: boolean;
    title: string;
    submitLabel: string;
    value: string;
    renameId: string;
  }>({
    open: false,
    title: 'Folder baru',
    submitLabel: 'Buat folder',
    value: '',
    renameId: '',
  });

  const [previewModal, setPreviewModal] = useState<{
    open: boolean;
    type: 'media' | 'text';
    item?: WedriveItem;
    mediaUrl?: string;
    textContent?: string;
  }>({ open: false, type: 'text' });

  // Clipboard & Context Menu
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [confirmWipeCtx, setConfirmWipeCtx] = useState<boolean>(false);
  const [confirmDeleteBtnId, setConfirmDeleteBtnId] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const blobUrlsRef = useRef<Record<string, string>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);

  // Sync auth session to localStorage, URL query, window, and postMessage whenever active account props change
  useEffect(() => {
    const synced = syncWedriveSession({
      token: authToken,
      userId,
      name: userName,
      email: userEmail,
    });
    setSession(synced);
    try {
      const qs = buildWedriveLaunchQuery(synced);
      if (qs && window.location.pathname.toLowerCase().includes('/aplikasi/wedrive')) {
        const currentParams = new URLSearchParams(window.location.search);
        if (!currentParams.get('email') || !currentParams.get('token')) {
          window.history.replaceState({}, '', `${window.location.pathname}${qs}`);
        }
      }
    } catch {
      // ignore history errors
    }
  }, [authToken, userId, userName, userEmail]);

  // Listen for postMessage requests from external windows/scripts requesting WEDRIVE auth
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'WEDRIVE_REQUEST_AUTH') {
        syncWedriveSession({
          token: authToken,
          userId,
          name: userName,
          email: userEmail,
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [authToken, userId, userName, userEmail]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(blobUrlsRef.current).forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
      blobUrlsRef.current = {};
    };
  }, []);

  const getItemMediaUrl = useCallback((item: WedriveItem): string | undefined => {
    if (item.file_url) return item.file_url;
    if (item.thumb_url) return item.thumb_url;
    if (item.blob) {
      if (!blobUrlsRef.current[item.id]) {
        blobUrlsRef.current[item.id] = URL.createObjectURL(item.blob);
      }
      return blobUrlsRef.current[item.id];
    }
    return undefined;
  }, []);

  const createJob = useCallback((label: string) => {
    const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setJobs((prev) => [...prev, { id, text: label ? `${label} 0%` : '', pct: 0 }]);

    const update = (pct: number, text?: string) => {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === id ? { ...j, pct, text: text ?? `${label} ${pct}%` } : j
        )
      );
    };

    const end = (text: string) => {
      update(100, text);
      window.setTimeout(() => {
        setJobs((prev) => prev.filter((j) => j.id !== id));
      }, 2500);
    };

    const fail = (text: string) => {
      setJobs((prev) =>
        prev.map((j) => (j.id === id ? { ...j, pct: 0, text, failed: true } : j))
      );
      window.setTimeout(() => {
        setJobs((prev) => prev.filter((j) => j.id !== id));
      }, 4500);
    };

    return { update, end, fail };
  }, []);

  const refreshItems = useCallback(async (activeSession: WedriveSessionPayload) => {
    const res = await wedriveApi.listItems(activeSession);
    setItems(res.items);
    setUsedBytes(res.usedBytes);
    setQuotaBytes(res.quotaBytes || WEDRIVE_QUOTA_BYTES);
  }, []);

  // Initial load + splash screen animation
  useEffect(() => {
    let active = true;
    const ticker = window.setInterval(() => {
      setSplashPct((prev) => Math.min(prev + 6, 90));
    }, 30);

    refreshItems(session)
      .catch(() => {})
      .finally(() => {
        if (!active) return;
        window.clearInterval(ticker);
        setSplashPct(100);
        window.setTimeout(() => {
          if (active) setSplashDone(true);
        }, 250);
      });

    return () => {
      active = false;
      window.clearInterval(ticker);
    };
  }, [refreshItems, session]);

  // Recalculate used bytes cleanly whenever items change
  useEffect(() => {
    const total = items.reduce((acc, it) => acc + (it.size || 0), 0);
    setUsedBytes(total);
  }, [items]);

  const itemMap = useMemo(() => {
    const map = new Map<string, WedriveItem>();
    items.forEach((it) => map.set(it.id, it));
    return map;
  }, [items]);

  const isTrashed = useCallback(
    (item?: WedriveItem): boolean => {
      let cur = item;
      const visited = new Set<string>();
      while (cur) {
        if (cur.trash) return true;
        if (!cur.parent || visited.has(cur.id)) break;
        visited.add(cur.id);
        cur = itemMap.get(cur.parent);
      }
      return false;
    },
    [itemMap]
  );

  const isInside = useCallback(
    (candidateParentId: string, rootFolderId: string): boolean => {
      let curId = candidateParentId;
      const visited = new Set<string>();
      while (curId) {
        if (curId === rootFolderId) return true;
        if (visited.has(curId)) break;
        visited.add(curId);
        curId = itemMap.get(curId)?.parent || '';
      }
      return false;
    },
    [itemMap]
  );

  const getFolderTotalSize = useCallback(
    (item: WedriveItem): number => {
      if (!item.folder) return item.size || 0;
      const walk = (id: string, depth = 0): number => {
        if (depth > 20) return 0;
        return items
          .filter((x) => x.parent === id)
          .reduce((acc, child) => acc + (child.folder ? walk(child.id, depth + 1) : child.size || 0), 0);
      };
      return walk(item.id);
    },
    [items]
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = items.filter((it) => (activeTab === 'trash' ? Boolean(it.trash) : !isTrashed(it)));
    if (q) {
      list = list.filter((it) => it.name.toLowerCase().includes(q));
    } else if (activeTab === 'drive') {
      list = list.filter((it) => (it.parent || '') === currentDir);
    }

    if (activeTab === 'star') list = list.filter((it) => Boolean(it.star));
    if (activeTab === 'recent') list = list.filter((it) => !it.folder).sort((a, b) => b.mod - a.mod);
    if (activeTab === 'shared') list = list.filter((it) => Boolean(it.shared));

    return list;
  }, [items, activeTab, searchQuery, currentDir, isTrashed]);

  const visibleFolders = useMemo(
    () => visibleItems.filter((it) => Boolean(it.folder)),
    [visibleItems]
  );

  const visibleFiles = useMemo(
    () => visibleItems.filter((it) => !it.folder),
    [visibleItems]
  );

  const quickFiles = useMemo(() => {
    if (activeTab !== 'drive' || searchQuery.trim()) return [];
    return [...visibleFiles]
      .sort((a, b) => (b.opened || b.mod) - (a.opened || a.mod))
      .slice(0, 6);
  }, [visibleFiles, activeTab, searchQuery]);

  const pageTitle = useMemo(() => {
    if (activeTab === 'drive') {
      return currentDir ? itemMap.get(currentDir)?.name || 'Drive Saya' : 'Drive Saya';
    }
    const labels: Record<Exclude<WedriveTab, 'drive'>, string> = {
      shared: 'Dibagikan',
      recent: 'Terbaru',
      star: 'Berbintang',
      trash: 'Sampah',
    };
    return labels[activeTab];
  }, [activeTab, currentDir, itemMap]);

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const targetDir = activeTab === 'drive' ? currentDir : '';

      let runningUsed = usedBytes;
      for (const f of files) {
        const j = createJob(`Mengunggah ${f.name}`);
        if (runningUsed + f.size > quotaBytes) {
          j.fail(`Penyimpanan penuh (batas 5 TB): ${f.name}`);
          continue;
        }
        try {
          const uploaded = await wedriveApi.uploadFile(session, f, targetDir, (pct) => {
            j.update(pct);
          });
          runningUsed += uploaded.size || f.size;
          setItems((prev) => [uploaded, ...prev.filter((x) => x.id !== uploaded.id)]);
          j.end(`Terunggah: ${f.name}`);
        } catch (err: any) {
          j.fail(err?.message || `Gagal mengunggah ${f.name}`);
        }
      }
    },
    [activeTab, currentDir, usedBytes, quotaBytes, createJob, session]
  );

  const handleDownload = useCallback(
    async (item: WedriveItem) => {
      const j = createJob(`Mengunduh ${item.name}`);
      try {
        const blob = await wedriveApi.downloadItemBlob(session, item, (pct) => j.update(pct));
        const href = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = href;
        link.download = item.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(href), 60000);
        j.end(`Siap disimpan: ${item.name}`);
      } catch (err: any) {
        j.fail(err?.message || `Gagal mengunduh ${item.name}`);
      }
    },
    [createJob, session]
  );

  const handleOpenItem = useCallback(
    (item: WedriveItem) => {
      if (activeTab === 'trash') return;
      if (item.folder) {
        setCurrentDir(item.id);
        setActiveTab('drive');
        setSearchQuery('');
        return;
      }

      const now = Date.now();
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, opened: now } : x))
      );
      wedriveApi.updateItem(session, item, { opened: now }, 'touch_open').catch(() => {});

      const mediaUrl = getItemMediaUrl(item);
      setPreviewModal({
        open: true,
        type: 'media',
        item,
        mediaUrl,
      });
    },
    [activeTab, session, getItemMediaUrl]
  );

  const handleToggleStar = useCallback(
    async (item: WedriveItem) => {
      const nextStar = !item.star;
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, star: nextStar } : x)));
      await wedriveApi.updateItem(session, item, { star: nextStar }, 'star');
    },
    [session]
  );

  const handleToggleTrash = useCallback(
    async (item: WedriveItem, toTrash: boolean) => {
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, trash: toTrash } : x)));
      await wedriveApi.updateItem(
        session,
        item,
        { trash: toTrash },
        toTrash ? 'trash' : 'restore'
      );
    },
    [session]
  );

  const handleDestroy = useCallback(
    async (item: WedriveItem) => {
      const j = createJob(`Menghapus permanen ${item.name}`);
      try {
        await wedriveApi.destroyItem(session, item, items);
        const collectIds = (rootId: string): Set<string> => {
          const ids = new Set<string>([rootId]);
          let added = true;
          while (added) {
            added = false;
            items.forEach((x) => {
              if (x.parent && ids.has(x.parent) && !ids.has(x.id)) {
                ids.add(x.id);
                added = true;
              }
            });
          }
          return ids;
        };
        const removedIds = collectIds(item.id);
        setItems((prev) => prev.filter((x) => !removedIds.has(x.id)));
        setConfirmDeleteBtnId('');
        j.end(`Terhapus permanen: ${item.name}`);
      } catch (err: any) {
        setConfirmDeleteBtnId('');
        j.fail(err?.message || `Gagal menghapus permanen ${item.name}`);
      }
    },
    [items, session, createJob]
  );

  const openAskFolderModal = useCallback(
    (title: string, submitLabel: string, value: string, renameId: string) => {
      setFolderModal({
        open: true,
        title,
        submitLabel,
        value,
        renameId,
      });
      window.setTimeout(() => {
        folderInputRef.current?.focus();
        folderInputRef.current?.select();
      }, 40);
    },
    []
  );

  const handleFolderModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = folderModal.value.trim();
    if (!cleanName) return;

    if (folderModal.renameId) {
      const target = itemMap.get(folderModal.renameId);
      if (target) {
        const updated = await wedriveApi.updateItem(
          session,
          target,
          { name: cleanName, mod: Date.now() },
          'rename'
        );
        setItems((prev) => prev.map((x) => (x.id === target.id ? updated : x)));
      }
    } else {
      const created = await wedriveApi.createFolder(session, cleanName, currentDir);
      setItems((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
    }
    setFolderModal((prev) => ({ ...prev, open: false }));
  };

  const handlePaste = useCallback(
    async (targetParentId: string) => {
      if (!clipboard) return;
      const src = itemMap.get(clipboard.id);
      if (!src || isTrashed(src)) {
        setClipboard(null);
        createJob('').fail('Item sumber sudah tidak ada.');
        return;
      }
      if (src.folder && isInside(targetParentId, src.id)) {
        createJob('').fail('Folder tidak bisa ditempel ke dalam dirinya sendiri.');
        return;
      }
      if (clipboard.cut) {
        const moved = await wedriveApi.updateItem(
          session,
          src,
          { parent: targetParentId, mod: Date.now() },
          'move'
        );
        setItems((prev) => prev.map((x) => (x.id === src.id ? moved : x)));
        setClipboard(null);
      } else {
        const needed = getFolderTotalSize(src);
        if (usedBytes + needed > quotaBytes) {
          createJob('').fail('Penyimpanan penuh (batas 5 TB).');
          return;
        }
        let copyName = src.name;
        while (
          items.some(
            (x) => (x.parent || '') === targetParentId && !x.trash && x.name === copyName
          )
        ) {
          copyName = src.folder
            ? `${copyName} (salinan)`
            : copyName.replace(/(\.[^.]*)?$/, ' (salinan)$1');
        }
        const nextItems = await wedriveApi.copyItem(
          session,
          src,
          targetParentId,
          copyName,
          items
        );
        setItems(nextItems);
      }
    },
    [
      clipboard,
      itemMap,
      isTrashed,
      isInside,
      createJob,
      session,
      getFolderTotalSize,
      usedBytes,
      quotaBytes,
      items,
    ]
  );

  // Close context menu / modals on Escape or outside click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCtxMenu(null);
        setConfirmWipeCtx(false);
        setFolderModal((prev) => ({ ...prev, open: false }));
        setPreviewModal((prev) => ({ ...prev, open: false }));
      }
    };
    const onScroll = () => setCtxMenu(null);
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && !target.closest('.wd-ctx')) {
        setCtxMenu(null);
        setConfirmWipeCtx(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('click', onDocClick, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('click', onDocClick, true);
    };
  }, []);

  const showContextMenu = useCallback((x: number, y: number, item: WedriveItem | null) => {
    const menuW = 210;
    const menuH = 290;
    const clampedX = Math.max(8, Math.min(x, window.innerWidth - menuW - 8));
    const clampedY = Math.max(8, Math.min(y, window.innerHeight - menuH - 8));
    setConfirmWipeCtx(false);
    setCtxMenu({ x: clampedX, y: clampedY, item });
  }, []);

  const handleTouchStartItem = (e: React.TouchEvent, item: WedriveItem) => {
    longPressTriggeredRef.current = false;
    const touch = e.touches[0];
    if (!touch) return;
    const { clientX, clientY } = touch;
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      showContextMenu(clientX, clientY, item);
    }, 550);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const usedPercent = Math.min(100, Math.max(0, (usedBytes / quotaBytes) * 100));
  const usedSummaryText = `${formatWedriveSize(usedBytes)} dari ${formatWedriveSize(quotaBytes)}`;
  const userInitial = (session.name || 'P').charAt(0).toUpperCase();

  const renderItemActions = (item: WedriveItem) => (
    <span className="wd-act" onClick={(e) => e.stopPropagation()}>
      {activeTab === 'trash' ? (
        <>
          <button
            type="button"
            title="Pulihkan"
            onClick={() => handleToggleTrash(item, false)}
          >
            ↺
          </button>
          <button
            type="button"
            title={
              confirmDeleteBtnId === item.id
                ? 'Klik lagi untuk hapus permanen'
                : 'Hapus permanen'
            }
            onClick={() => {
              if (confirmDeleteBtnId === item.id) {
                handleDestroy(item);
              } else {
                setConfirmDeleteBtnId(item.id);
              }
            }}
          >
            {confirmDeleteBtnId === item.id ? '❗' : '✕'}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            title="Bintang"
            onClick={() => handleToggleStar(item)}
          >
            {item.star ? '★' : '☆'}
          </button>
          {!item.folder && (
            <button
              type="button"
              title="Unduh"
              onClick={() => handleDownload(item)}
            >
              ⬇
            </button>
          )}
          <button
            type="button"
            title="Buang"
            onClick={() => handleToggleTrash(item, true)}
          >
            🗑
          </button>
        </>
      )}
    </span>
  );

  return (
    <div
      className={`wedrive-fullscreen-shell${isDragging ? ' wd-drag' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer?.files?.length) {
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('input,.wd-ov,.wd-ctx')) return;
        e.preventDefault();
        const itemEl = target.closest('[data-wd-id]') as HTMLElement | null;
        const hitItem = itemEl ? itemMap.get(itemEl.dataset.wdId || '') || null : null;
        showContextMenu(e.clientX, e.clientY, hitItem);
      }}
    >
      {/* Splash Loader */}
      <div className={`wd-splash${splashDone ? ' done' : ''}`} aria-hidden={splashDone}>
        <b>WEDRIVE.</b>
        <span>{splashPct}%</span>
      </div>

      <div className="wd-app">
        {/* Sidebar */}
        <aside className="wd-aside">
          <div className="wd-logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z" />
            </svg>
            WEDRIVE.
          </div>

          <button
            type="button"
            className="wd-fab"
            title="Unggah file"
            onClick={() => fileInputRef.current?.click()}
          >
            +
          </button>

          <nav className="wd-nav" aria-label="Navigasi WEDRIVE">
            <button
              type="button"
              className={activeTab === 'drive' ? 'on' : ''}
              title="Drive Saya"
              onClick={() => {
                setActiveTab('drive');
                setCurrentDir('');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z" />
              </svg>
            </button>
            <button
              type="button"
              className={activeTab === 'shared' ? 'on' : ''}
              title="Dibagikan"
              onClick={() => {
                setActiveTab('shared');
                setCurrentDir('');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-6 12-6 12 0zM16 6a3 3 0 0 1 0 5M18 15c2 1 3 2 3 4" />
              </svg>
            </button>
            <button
              type="button"
              className={activeTab === 'recent' ? 'on' : ''}
              title="Terbaru"
              onClick={() => {
                setActiveTab('recent');
                setCurrentDir('');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2" />
              </svg>
            </button>
            <button
              type="button"
              className={activeTab === 'star' ? 'on' : ''}
              title="Berbintang"
              onClick={() => {
                setActiveTab('star');
                setCurrentDir('');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z" />
              </svg>
            </button>
            <button
              type="button"
              className={activeTab === 'trash' ? 'on' : ''}
              title="Sampah"
              onClick={() => {
                setActiveTab('trash');
                setCurrentDir('');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
              </svg>
            </button>
            <a
              href="/Aplikasi"
              title="Web utama"
              onClick={(e) => {
                e.preventDefault();
                onBackToLaporanWe();
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 11l8-7 8 7M6 10v10h12V10" />
              </svg>
            </a>
          </nav>

          <div
            className="wd-ring"
            style={{ '--p': usedPercent } as React.CSSProperties}
            title={usedSummaryText}
          >
            <span>{usedSummaryText}</span>
          </div>

          <a
            className="wd-back"
            href="/Aplikasi"
            onClick={(e) => {
              e.preventDefault();
              onBackToLaporanWe();
            }}
          >
            ← Web utama
          </a>
        </aside>

        {/* Main Content */}
        <main className={`wd-main${viewMode === 'list' ? ' wd-list' : ''}`}>
          <header className="wd-header">
            <div className="wd-search-wrap">
              <input
                className="wd-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari di WEDRIVE..."
                aria-label="Cari di WEDRIVE"
              />
            </div>

            <button
              type="button"
              className="wd-ib"
              title="Bantuan"
              onClick={() =>
                setPreviewModal({
                  open: true,
                  type: 'text',
                  textContent:
                    'Tombol + hijau di kiri untuk mengunggah file, tombol + di samping judul untuk membuat folder baru.\nFile juga dapat diseret langsung ke halaman. Klik kanan atau tekan lama item untuk menu opsi.',
                })
              }
            >
              ?
            </button>
            <button
              type="button"
              className="wd-ib"
              title="Info penyimpanan"
              onClick={() =>
                setPreviewModal({
                  open: true,
                  type: 'text',
                  textContent: `Akun aktif: ${session.name}${
                    session.email ? ` (${session.email})` : ''
                  }\nID Pengguna: ${session.user_id || '-'}\nTerpakai: ${usedSummaryText}\nKuota per akun: 5 TB`,
                })
              }
            >
              ⚙
            </button>

            <span className="wd-user" title={session.email || session.name}>
              <span className="wd-av">{userInitial}</span>
              <span className="wd-user-name">{session.name}</span>
            </span>
          </header>

          <div className="wd-bar">
            <h1>{pageTitle}</h1>
            <button
              type="button"
              className="wd-round"
              title="Kembali ke folder sebelumnya"
              onClick={() => {
                if (activeTab !== 'drive') {
                  setActiveTab('drive');
                  return;
                }
                const parentId = currentDir ? itemMap.get(currentDir)?.parent || '' : '';
                setCurrentDir(parentId);
              }}
            >
              ‹
            </button>
            <button
              type="button"
              className="wd-round green"
              title="Buat folder"
              onClick={() => {
                setActiveTab('drive');
                openAskFolderModal('Folder baru', 'Buat folder', '', '');
              }}
            >
              +
            </button>

            <span className="wd-sp" />

            <button
              type="button"
              className={`wd-ib${viewMode === 'list' ? ' on' : ''}`}
              title="Tampilan daftar"
              onClick={() => setViewMode('list')}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <button
              type="button"
              className={`wd-ib${viewMode === 'grid' ? ' on' : ''}`}
              title="Tampilan kisi"
              onClick={() => setViewMode('grid')}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16v16H4zM4 12h16M12 4v16" />
              </svg>
            </button>
          </div>

          {/* Akses Cepat */}
          {quickFiles.length > 0 && (
            <>
              <h2 className="wd-quick-heading">Akses cepat</h2>
              <div className="wd-quick">
                {visibleFolders.length > 0 && (
                  <div className="wd-side">
                    {visibleFolders.slice(0, 3).map((folder) => (
                      <div
                        key={`q-f-${folder.id}`}
                        data-wd-id={folder.id}
                        className={`wd-folder${clipboard?.cut && clipboard.id === folder.id ? ' wd-cut' : ''}`}
                        onClick={() => {
                          if (longPressTriggeredRef.current) return;
                          handleOpenItem(folder);
                        }}
                        onTouchStart={(e) => handleTouchStartItem(e, folder)}
                        onTouchEnd={clearLongPress}
                        onTouchMove={clearLongPress}
                        onTouchCancel={clearLongPress}
                      >
                        <span>📁</span>
                        <span className="wd-name">{folder.name}</span>
                      </div>
                    ))}
                  </div>
                )}

                {quickFiles.map((file, idx) => {
                  const k = getKind(file);
                  const mediaUrl = getItemMediaUrl(file);
                  return (
                    <div
                      key={`q-${file.id}`}
                      data-wd-id={file.id}
                      style={{ animationDelay: `${Math.min(idx, 10) * 50}ms` }}
                      className={`wd-card${clipboard?.cut && clipboard.id === file.id ? ' wd-cut' : ''}`}
                      onClick={() => {
                        if (longPressTriggeredRef.current) return;
                        handleOpenItem(file);
                      }}
                      onTouchStart={(e) => handleTouchStartItem(e, file)}
                      onTouchEnd={clearLongPress}
                      onTouchMove={clearLongPress}
                      onTouchCancel={clearLongPress}
                    >
                      <div className="wd-thumb">
                        {k === 'image' && mediaUrl ? (
                          <img src={mediaUrl} alt={file.name} />
                        ) : k === 'video' && mediaUrl ? (
                          <video src={mediaUrl} muted />
                        ) : (
                          <span>{getIconGlyph(file)}</span>
                        )}
                      </div>
                      <span
                        className="wd-name"
                        style={{ '--c': getAccentColor(file) } as React.CSSProperties}
                      >
                        {file.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Folder Grid */}
          {visibleFolders.length > 0 && (
            <>
              <h2>Folder</h2>
              <div className="wd-grid">
                {visibleFolders.map((folder, idx) => {
                  const colorVariant = idx < 3 ? ` c${idx}` : '';
                  return (
                    <div
                      key={folder.id}
                      data-wd-id={folder.id}
                      style={{ animationDelay: `${Math.min(idx, 10) * 50}ms` }}
                      className={`wd-folder${colorVariant}${
                        clipboard?.cut && clipboard.id === folder.id ? ' wd-cut' : ''
                      }`}
                      onClick={() => {
                        if (longPressTriggeredRef.current) return;
                        handleOpenItem(folder);
                      }}
                      onTouchStart={(e) => handleTouchStartItem(e, folder)}
                      onTouchEnd={clearLongPress}
                      onTouchMove={clearLongPress}
                      onTouchCancel={clearLongPress}
                    >
                      <span>📁</span>
                      <span className="wd-name">{folder.name}</span>
                      {renderItemActions(folder)}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* File Table */}
          {visibleFiles.length > 0 && (
            <>
              <h2>File</h2>
              <div className="wd-row wd-head">
                <span>Nama</span>
                <span className="wd-col-extra">Pemilik</span>
                <span className="wd-col-extra">Terakhir diubah</span>
                <span className="wd-col-extra">Terakhir dibuka</span>
                <span />
              </div>

              {visibleFiles.map((file, idx) => {
                const isSelected = selectedRowId === file.id;
                return (
                  <div
                    key={file.id}
                    data-wd-id={file.id}
                    style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                    className={`wd-row${isSelected ? ' sel' : ''}${
                      clipboard?.cut && clipboard.id === file.id ? ' wd-cut' : ''
                    }`}
                    onClick={() => {
                      if (longPressTriggeredRef.current) return;
                      setSelectedRowId(file.id);
                      handleOpenItem(file);
                    }}
                    onTouchStart={(e) => handleTouchStartItem(e, file)}
                    onTouchEnd={clearLongPress}
                    onTouchMove={clearLongPress}
                    onTouchCancel={clearLongPress}
                  >
                    <span className="wd-name">
                      {getIconGlyph(file)} {file.name}
                    </span>
                    <span
                      className="wd-col-extra wd-owner"
                      title={
                        file.user_email
                          ? `${file.user || 'Saya'} (${file.user_email})`
                          : file.user || 'Saya'
                      }
                    >
                      <span className="wd-owner-name">{file.user || 'Saya'}</span>
                      {file.user_email && (
                        <span className="wd-owner-email">{file.user_email}</span>
                      )}
                    </span>
                    <span className="wd-col-extra">{formatWedriveDate(file.mod)}</span>
                    <span className="wd-col-extra">{formatWedriveDate(file.opened)}</span>
                    {renderItemActions(file)}
                  </div>
                );
              })}
            </>
          )}

          {/* Empty State */}
          {visibleFolders.length === 0 && visibleFiles.length === 0 && (
            <>
              <h2 />
              <div className="wd-empty">
                {activeTab === 'drive' && !searchQuery.trim()
                  ? 'Folder ini kosong. Seret file ke sini atau klik “+” untuk mengunggah.'
                  : 'Tidak ada item.'}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) {
            handleUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* New Folder / Rename Modal */}
      {folderModal.open && (
        <div
          className="wd-ov"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setFolderModal((prev) => ({ ...prev, open: false }));
            }
          }}
        >
          <form className="wd-box" onSubmit={handleFolderModalSubmit}>
            <h2>{folderModal.title}</h2>
            <input
              ref={folderInputRef}
              value={folderModal.value}
              onChange={(e) =>
                setFolderModal((prev) => ({ ...prev, value: e.target.value }))
              }
              placeholder="Nama folder"
              required
              maxLength={60}
            />
            <button type="submit" className="wd-pri">
              {folderModal.submitLabel}
            </button>
            <button
              type="button"
              className="wd-sec"
              onClick={() => setFolderModal((prev) => ({ ...prev, open: false }))}
            >
              Batal
            </button>
          </form>
        </div>
      )}

      {/* Preview / Info / Help Modal */}
      {previewModal.open && (
        <div
          className="wd-ov"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPreviewModal((prev) => ({ ...prev, open: false }));
            }
          }}
        >
          <div className="wd-box wide">
            <div className="wd-media">
              {previewModal.type === 'text' ? (
                <p>{previewModal.textContent}</p>
              ) : previewModal.item ? (
                (() => {
                  const it = previewModal.item;
                  const kind = getKind(it);
                  const url = previewModal.mediaUrl;
                  if (kind === 'image' && url) {
                    return <img src={url} alt={it.name} />;
                  }
                  if (kind === 'video' && url) {
                    return <video src={url} controls autoPlay />;
                  }
                  if (kind === 'audio' && url) {
                    return <audio src={url} controls style={{ width: '100%' }} />;
                  }
                  return (
                    <p>
                      {it.name} ({formatWedriveSize(it.size)})
                      <br />
                      Unduh untuk membuka file ini.
                    </p>
                  );
                })()
              ) : null}
            </div>

            {previewModal.type === 'media' && previewModal.item && (
              <button
                type="button"
                className="wd-pri"
                onClick={() => handleDownload(previewModal.item!)}
              >
                Unduh File
              </button>
            )}
            <button
              type="button"
              className="wd-sec"
              onClick={() => setPreviewModal((prev) => ({ ...prev, open: false }))}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Active Upload/Download Progress Toasts */}
      <div className="wd-jobs" aria-live="polite">
        {jobs.map((job) => (
          <div key={job.id} className="wd-job">
            <span className="wd-name">{job.text}</span>
            <span
              className={`wd-job-bar${job.failed ? ' fail' : ''}`}
              style={{ width: `${job.failed ? 100 : job.pct}%` }}
            />
          </div>
        ))}
      </div>

      {/* Right-Click / Long-Press Context Menu */}
      {ctxMenu && (
        <div
          className="wd-ctx"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {activeTab === 'trash' ? (
            ctxMenu.item ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleToggleTrash(ctxMenu.item!, false);
                    setCtxMenu(null);
                  }}
                >
                  Pulihkan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = ctxMenu.item!;
                    setCtxMenu(null);
                    setPreviewModal({
                      open: true,
                      type: 'text',
                      textContent: `${target.name}\nJenis: ${
                        target.folder ? 'Folder' : target.mime || 'File'
                      }\nUkuran: ${formatWedriveSize(getFolderTotalSize(target))}\nLokasi: ${
                        itemMap.get(target.parent)?.name || 'Drive Saya'
                      }\nPengunggah: ${target.user}${
                        target.user_email ? ` (${target.user_email})` : ''
                      }\nDiubah: ${formatWedriveDate(
                        target.mod
                      )}\nDibuka: ${formatWedriveDate(target.opened)}`,
                    });
                  }}
                >
                  Info
                </button>
                <button
                  type="button"
                  className="del"
                  onClick={() => {
                    if (!confirmWipeCtx) {
                      setConfirmWipeCtx(true);
                      return;
                    }
                    handleDestroy(ctxMenu.item!);
                    setCtxMenu(null);
                    setConfirmWipeCtx(false);
                  }}
                >
                  {confirmWipeCtx ? 'Klik lagi untuk hapus' : 'Hapus permanen'}
                </button>
              </>
            ) : null
          ) : ctxMenu.item ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  handleOpenItem(target);
                }}
              >
                Buka
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  openAskFolderModal('Ganti nama', 'Simpan', target.name, target.id);
                }}
              >
                Ganti nama
              </button>
              <button
                type="button"
                onClick={() => {
                  setClipboard({ id: ctxMenu.item!.id, cut: true });
                  setCtxMenu(null);
                }}
              >
                Cut (potong)
              </button>
              <button
                type="button"
                onClick={() => {
                  setClipboard({ id: ctxMenu.item!.id, cut: false });
                  setCtxMenu(null);
                }}
              >
                Copy (salin)
              </button>
              {ctxMenu.item.folder && clipboard && (
                <button
                  type="button"
                  onClick={() => {
                    const dest = ctxMenu.item!.id;
                    setCtxMenu(null);
                    handlePaste(dest);
                  }}
                >
                  Tempel ke folder ini
                </button>
              )}
              {!ctxMenu.item.folder && (
                <button
                  type="button"
                  onClick={() => {
                    const target = ctxMenu.item!;
                    setCtxMenu(null);
                    handleDownload(target);
                  }}
                >
                  Unduh
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  handleToggleStar(target);
                }}
              >
                {ctxMenu.item.star ? 'Hapus bintang' : 'Beri bintang'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  setPreviewModal({
                    open: true,
                    type: 'text',
                    textContent: `${target.name}\nJenis: ${
                      target.folder ? 'Folder' : target.mime || 'File'
                    }\nUkuran: ${formatWedriveSize(getFolderTotalSize(target))}\nLokasi: ${
                      itemMap.get(target.parent)?.name || 'Drive Saya'
                    }\nPengunggah: ${target.user}${
                      target.user_email ? ` (${target.user_email})` : ''
                    }\nDiubah: ${formatWedriveDate(
                      target.mod
                    )}\nDibuka: ${formatWedriveDate(target.opened)}`,
                  });
                }}
              >
                Info
              </button>
              <button
                type="button"
                className="del"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  handleToggleTrash(target, true);
                }}
              >
                Hapus
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null);
                  setActiveTab('drive');
                  openAskFolderModal('Folder baru', 'Buat folder', '', '');
                }}
              >
                Folder baru
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null);
                  fileInputRef.current?.click();
                }}
              >
                Unggah file
              </button>
              {clipboard && activeTab === 'drive' && (
                <button
                  type="button"
                  onClick={() => {
                    setCtxMenu(null);
                    handlePaste(currentDir);
                  }}
                >
                  Tempel
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default WedriveFullscreenView;
