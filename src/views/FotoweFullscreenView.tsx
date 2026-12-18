import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import {
  fotoweApi,
  fetchPhotoBlobCorsSafe,
  fetchPhotoPreviewBlobCorsSafe,
  buildFotowePreviewUrl,
  unwrapFotoweOriginalUrl,
  rememberPhotoBlob,
  clearFotoweBlobCaches,
  pruneFotoweLocalCaches,
  formatFotoweError,
  migrateIndexedDbProjects,
  normalizeColorModeValue,
  getCurrentFotoweUser,
  resolveProjectAccess,
  isOfflineOrNetworkError,
  saveOfflineProjectDraft,
  clearOfflineProjectDraft,
  listOfflineProjectDrafts,
  getOfflineProjectDraft,
  saveProjectToIndexedDb,
  listProjectsFromIndexedDb,
  getProjectFromIndexedDb,
  deleteProjectFromIndexedDb,
  FotoweArtboardPayload,
  FotoweAssetEntry,
  FotoweColorMode,
  FotowePermissionEntry,
  FotoweProjectDetail,
  FotoweProjectSummary,
  FotoweSaveProjectPayload,
  FotoweSlotPayload,
  UploadedFotowePhoto,
} from '../utils/fotoweApi';
import { WedrivePickerModal, WedriveSelectedPhoto } from '../components/WedrivePickerModal';
import { syncWedriveSession } from '../utils/wedriveApi';
import { buildApiUrl, getStoredUser, teamService } from '../utils/api';
import '../styles/fotowe.css';

export interface FotoweFullscreenViewProps {
  userId?: string | number;
  userEmail?: string;
  onBackToHub: () => void;
}

export const FotoweFullscreenView: React.FC<FotoweFullscreenViewProps> = ({
  userId,
  userEmail,
  onBackToHub,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const onBackToHubRef = useRef(onBackToHub);
  onBackToHubRef.current = onBackToHub;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const userEmailRef = useRef(userEmail);
  userEmailRef.current = userEmail;

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryMode, setGalleryMode] = useState<'home' | 'editor'>('home');
  const isGalleryOpenRef = useRef(false);
  isGalleryOpenRef.current = galleryOpen;

  const onSelectGalleryPhotoRef = useRef<
    (photo: WedriveSelectedPhoto) => Promise<void>
  >(async () => {});

  const stored = getStoredUser();
  const uidNumProp = userId ? Number(userId) : 0;
  const galleryUser = getCurrentFotoweUser({
    id: uidNumProp > 0 ? uidNumProp : undefined,
    email: userEmail || undefined,
  });

  useEffect(() => {
    syncWedriveSession({
      userId: galleryUser.id || undefined,
      email: galleryUser.email || undefined,
      name: galleryUser.full_name || galleryUser.name || undefined,
    });
  }, [galleryUser.id, galleryUser.email, galleryUser.full_name, galleryUser.name]);

  const handleCloseGallery = useCallback(() => {
    setGalleryOpen(false);
  }, []);

  const handleSelectGalleryPhoto = useCallback(
    async (photo: WedriveSelectedPhoto) => {
      await onSelectGalleryPhotoRef.current(photo);
    },
    []
  );

  const initialIdentityRef = useRef<string | number>(
    userId || userEmail || stored?.id || stored?.email || 'anon'
  );
  if (
    initialIdentityRef.current === 'anon' &&
    (userId || userEmail)
  ) {
    initialIdentityRef.current = userId || userEmail || 'anon';
  }
  const scopeIdentityRef = useRef<string | number>(initialIdentityRef.current);
  scopeIdentityRef.current = userId || userEmail || scopeIdentityRef.current;

  useEffect(() => {
    const rootNode = rootRef.current;
    if (!rootNode) return;
    const root: HTMLDivElement = rootNode;

    let disposed = false;
    function resolveCurrentUser() {
      const uidNum = userIdRef.current ? Number(userIdRef.current) : 0;
      return getCurrentFotoweUser({
        id: uidNum > 0 ? uidNum : undefined,
        email: userEmailRef.current || undefined,
      });
    }
    const activeTimers = new Set<number>();
    const activeObjectUrls = new Set<string>();
    const modalCleanupFns = new Set<() => void>();
    let activePrintCleanup: (() => void) | null = null;
    let pollIntervalId = 0;

    function safeSetTimeout(fn: () => void, ms: number): number {
      const id = window.setTimeout(() => {
        activeTimers.delete(id);
        if (!disposed) fn();
      }, ms);
      activeTimers.add(id);
      return id;
    }

    function safeClearTimeout(id: number) {
      if (id) {
        window.clearTimeout(id);
        activeTimers.delete(id);
      }
    }

    function trackObjectUrl(url: string): string {
      activeObjectUrls.add(url);
      return url;
    }

    function $(id: string): HTMLElement {
      return root.querySelector(`[id="${id}"]`) as HTMLElement;
    }

    interface PaperSpec {
      w: number;
      h: number;
      d: string;
    }
    interface PhotoSizeSpec {
      l: string;
      w: number;
      h: number;
    }
    interface LayoutSpec {
      cols: number;
      rows: number;
      n: number;
      w: number;
      h: number;
      rot: boolean;
      x0: number;
      y0: number;
    }
    interface SlotState {
      img: HTMLImageElement | null;
      name: string;
      z: number;
      ox: number;
      oy: number;
      status: string;
      blob: Blob | null;
      photoId?: number | null;
      wedriveFileId?: string | number | null;
      filePath?: string | null;
      mirrorUrl?: string | null;
      sourceUrl?: string | null;
      fullUrl?: string | null;
      photoUrl?: string | null;
      imageUrl?: string | null;
      src?: string | null;
      corsUrl?: string | null;
      thumbUrl?: string | null;
      isPreviewImg?: boolean;
      fileSize?: number;
      shown?: number;
      t0?: number;
      zv?: number;
      oxv?: number;
      oyv?: number;
    }
    interface Artboard {
      id: string;
      name: string;
      t: string;
      s: number;
      a: number;
      slots: SlotState[];
    }
    interface ProjectData {
      id: string;
      name: string;
      dpi: number;
      colorMode: FotoweColorMode;
      active: number;
      artboards: Artboard[];
      saved?: number;
      ownerUserId?: number;
      ownerName?: string;
      ownerEmail?: string;
      isOwner: boolean;
      isAdmin?: boolean;
      isEditor?: boolean;
      canEdit: boolean;
      isReadOnly: boolean;
      canDelete: boolean;
      canManagePermissions: boolean;
      accessRole: 'admin' | 'owner' | 'editor' | 'viewer';
      visibility: 'workspace' | 'private';
      version?: number;
      thumbnailUrl?: string | null;
      sharedEditors?: Array<string | number>;
      permissions: FotowePermissionEntry[];
      assets?: FotoweAssetEntry[];
      images?: FotoweAssetEntry[];
      initialServerPhotoCount?: number;
      isRemotePersisted: boolean;
    }

    const P: Record<string, PaperSpec> = {
      '2R': { w: 63.5, h: 88.9, d: '2,5 × 3,5 inci' },
      '3R': { w: 88.9, h: 127, d: '3,5 × 5 inci' },
      '4R': { w: 101.6, h: 152.4, d: '4 × 6 inci' },
      '5R': { w: 127, h: 177.8, d: '5 × 7 inci' },
      '6R': { w: 152.4, h: 203.2, d: '6 × 8 inci' },
      '8R': { w: 203.2, h: 254, d: '8 × 10 inci' },
      A4: { w: 210, h: 297, d: '210 × 297 mm' },
    };
    const S: PhotoSizeSpec[] = [
      { l: '2 × 3 cm', w: 20, h: 30 },
      { l: '3 × 4 cm', w: 30, h: 40 },
      { l: '4 × 6 cm', w: 40, h: 60 },
    ];
    const MARGIN = 3;
    const GAP = 2;
    const st = { t: '4R', s: 1, a: 0 };
    let slots: SlotState[] = [];
    let sel: number[] = [0];

    function blank(): SlotState {
      return {
        img: null,
        name: '',
        z: 1,
        ox: 0,
        oy: 0,
        status: 'empty',
        blob: null,
        photoId: null,
        wedriveFileId: null,
        filePath: null,
        mirrorUrl: null,
        sourceUrl: null,
        fullUrl: null,
        photoUrl: null,
        imageUrl: null,
        src: null,
        corsUrl: null,
        thumbUrl: null,
        isPreviewImg: false,
        fileSize: 0,
      };
    }
    function sl(i: number): SlotState {
      return slots[i] || (slots[i] = blank());
    }
    function fmt(n: number): string {
      return String(n).replace('.', ',');
    }

    /* Layout dalam milimeter */
    function layout(p: PaperSpec, s: PhotoSizeSpec): LayoutSpec {
      let best: LayoutSpec | null = null;
      [
        [s.w, s.h],
        [s.h, s.w],
      ].forEach((d) => {
        let c = Math.floor((p.w - 2 * MARGIN + GAP) / (d[0] + GAP));
        let r = Math.floor((p.h - 2 * MARGIN + GAP) / (d[1] + GAP));
        c = Math.max(0, c);
        r = Math.max(0, r);
        if (!best || c * r > best.n) {
          best = { cols: c, rows: r, n: c * r, w: d[0], h: d[1], rot: d[0] !== s.w, x0: 0, y0: 0 };
        }
      });
      if (
        s.w === 20 &&
        s.h === 30 &&
        p.w - 2 * MARGIN >= 4 * 20 + 3 * GAP &&
        p.h - 2 * MARGIN >= 4 * 30 + 3 * GAP
      ) {
        best = { cols: 4, rows: 4, n: 16, w: 20, h: 30, rot: false, x0: 0, y0: 0 };
      }
      const res = best!;
      res.x0 = (p.w - (res.cols * res.w + (res.cols - 1) * GAP)) / 2;
      res.y0 = (p.h - (res.rows * res.h + (res.rows - 1) * GAP)) / 2;
      return res;
    }

    function cur(): LayoutSpec {
      return layout(P[st.t], S[st.s]);
    }

    function rect(L: LayoutSpec, i: number) {
      return {
        x: L.x0 + (i % L.cols) * (L.w + GAP),
        y: L.y0 + Math.floor(i / L.cols) * (L.h + GAP),
        w: L.w,
        h: L.h,
      };
    }

    /* ---- Motion engine variables ---- */
    const RM =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const POP = 300;
    let HA: number[] = [];
    let HV: number[] = [];
    let FL: number[] = [];
    let GH: Array<{
      i: number;
      img: HTMLImageElement;
      z: number;
      ox: number;
      oy: number;
      t0: number;
    }> = [];
    let hov = -1;
    let raf = 0;
    let animReady = false;
    let cardAnim = false;

    /* ---- Project & Cloud Sync state variables ---- */
    let proj: ProjectData | null = null;
    let activeProjectId: string | number = 0;
    let ab: Artboard | null = null;
    let plist: FotoweProjectSummary[] = [];
    let isLoadingList = true;
    let listError = '';
    let savedSig: string | null = null;
    let localSavedSig: string | null = null;
    let hasUnsavedChanges = false;
    let isExporting = false;
    let busy = '';
    let thT = 0;
    let hsz = 1;
    let isRefreshingList = false;

    // Deduplicated photo upload promise map keyed by Blob reference
    const blobUploadMap = new Map<Blob, Promise<UploadedFotowePhoto>>();
    // Sequential save queue lock per editor session so createProject never runs twice concurrently
    let activeSavePromise: Promise<void> | null = null;
    let trailingSaveRequested = false;
    // Unsaved projects edited during this session (for sequential Save All)
    const dirtyProjects = new Map<string, ProjectData>();
    let isBatchSaving = false;

    function getLastProjectStorageKey(): string {
      const slug = String(scopeIdentityRef.current || 'anon')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_');
      return `fotowe_last_project_${slug}`;
    }

    function persistLastActiveProjectId(pid: string | number | null | undefined) {
      try {
        const clean = String(pid ?? '').trim();
        if (clean && clean !== '0') {
          sessionStorage.setItem(getLastProjectStorageKey(), clean);
        }
      } catch {
        // ignore storage errors
      }
    }

    function readLastActiveProjectId(): string {
      try {
        return String(sessionStorage.getItem(getLastProjectStorageKey()) || '').trim();
      } catch {
        return '';
      }
    }

    function uid(): string {
      return 'ftw_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
    }
    function esc(t: string): string {
      return String(t).replace(/[&<>"']/g, (c) => {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c;
      });
    }
    function normalizeWireProjectId(rawId: string | number | null | undefined): string | number {
      const clean = String(rawId ?? '').trim();
      if (!clean || clean === '0') return 0;
      return /^\d+$/.test(clean) ? Number(clean) : clean;
    }
    function isRemotePhotoUrl(url?: string | null): boolean {
      if (!url || typeof url !== 'string') return false;
      return /^https?:\/\//i.test(url.trim());
    }
    function isEmptyUntitledProject(p: FotoweProjectSummary): boolean {
      // Jangan pernah menyembunyikan project real yang tersimpan di server (all_data / list_light)
      if (!String(p.id || '').startsWith('ftw_')) return false;
      const normName = (p.name || '').trim().toLowerCase();
      const isUntitled =
        !normName ||
        normName === 'project tanpa nama' ||
        normName === 'untitled' ||
        normName === 'untitled project';
      return isUntitled && (p.photos || 0) <= 0;
    }
    function countFilledPhotosInProj(targetProj: ProjectData | null): number {
      if (!targetProj || !Array.isArray(targetProj.artboards)) return 0;
      let count = 0;
      targetProj.artboards.forEach((b) => {
        (b.slots || []).forEach((s) => {
          if (
            s &&
            s.status !== 'empty' &&
            (s.img ||
              s.blob ||
              s.mirrorUrl ||
              s.fullUrl ||
              s.photoUrl ||
              s.imageUrl ||
              s.src ||
              s.sourceUrl ||
              s.photoId ||
              s.wedriveFileId ||
              s.filePath)
          ) {
            count++;
          }
        });
      });
      return count;
    }
    function buildProjectImagesArray(
      artboardsPayload: FotoweArtboardPayload[],
      existingAssets: FotoweAssetEntry[] = []
    ): FotoweAssetEntry[] {
      const out: FotoweAssetEntry[] = [];
      const seen = new Set<string>();
      const pushAsset = (entry: FotoweAssetEntry) => {
        const primaryUrl = entry.mirror_url || entry.full_url || entry.url || entry.source_url || null;
        const key =
          (entry.wedrive_file_id ? `wd:${entry.wedrive_file_id}` : '') ||
          (entry.photo_id ? `pid:${entry.photo_id}` : '') ||
          (primaryUrl ? `url:${primaryUrl}` : '') ||
          (entry.path ? `path:${entry.path}` : '');
        if (!key || seen.has(key)) return;
        seen.add(key);
        out.push(entry);
      };
      artboardsPayload.forEach((abItem) => {
        (abItem.slots || []).forEach((slItem) => {
          const urlVal =
            slItem.mirror_url || slItem.full_url || slItem.photo_url || slItem.url || slItem.source_url || null;
          if (!urlVal && !slItem.photo_id && !slItem.wedrive_file_id && !slItem.path) return;
          if (slItem.status === 'empty' && !urlVal) return;
          pushAsset({
            photo_id: slItem.photo_id ?? null,
            wedrive_file_id: slItem.wedrive_file_id ?? null,
            artboard_id: abItem.id,
            slot_index: slItem.slot_index,
            mirror_url: slItem.mirror_url ?? null,
            source_url: slItem.source_url || urlVal,
            full_url: slItem.mirror_url || urlVal,
            url: urlVal,
            cors_url: slItem.mirror_url || slItem.cors_url || urlVal,
            thumb_url: slItem.thumb_url || buildFotowePreviewUrl(urlVal, 320, 62),
            path: slItem.path ?? null,
            name: slItem.name || 'foto.jpg',
            file_size: slItem.file_size || 0,
          });
        });
      });
      existingAssets.forEach(pushAsset);
      return out;
    }
    function applySyncedBridgeAssets(
      targetProj: ProjectData,
      syncRes: { assets?: FotoweAssetEntry[]; images?: FotoweAssetEntry[]; photo_count?: number }
    ) {
      const wasClean = Boolean(
        typeof sig === 'function' &&
          proj === targetProj &&
          savedSig !== null &&
          savedSig === sig()
      );
      const mergedAssets = [
        ...(Array.isArray(syncRes.assets) ? syncRes.assets : []),
        ...(Array.isArray(syncRes.images) ? syncRes.images : []),
      ];
      if (mergedAssets.length > 0) {
        targetProj.assets = mergedAssets;
        targetProj.images = syncRes.images?.length ? syncRes.images : mergedAssets;
        targetProj.artboards.forEach((b) => {
          b.slots.forEach((s, slotIdx) => {
            if (!s) return;
            const match = mergedAssets.find(
              (a) =>
                (a.artboard_id && a.artboard_id === b.id && a.slot_index === slotIdx) ||
                (s.wedriveFileId && a.wedrive_file_id && String(a.wedrive_file_id) === String(s.wedriveFileId)) ||
                (s.filePath && a.path && a.path === s.filePath) ||
                (s.sourceUrl && a.source_url && a.source_url === s.sourceUrl) ||
                (s.photoId && a.photo_id && Number(a.photo_id) === Number(s.photoId))
            );
            if (!match) return;
            const bestMirror = unwrapFotoweOriginalUrl(match.mirror_url) || match.mirror_url || null;
            const bestSource =
              unwrapFotoweOriginalUrl(match.source_url || match.full_url || match.url) ||
              match.source_url ||
              match.full_url ||
              match.url ||
              null;
            if (bestMirror) {
              s.mirrorUrl = bestMirror;
              s.fullUrl = bestMirror;
              s.photoUrl = bestMirror;
              s.imageUrl = bestMirror;
              s.src = bestMirror;
              s.corsUrl = bestMirror;
              s.thumbUrl = buildFotowePreviewUrl(bestMirror, 320, 62) || s.thumbUrl;
            }
            if (!s.sourceUrl && bestSource) s.sourceUrl = bestSource;
            if (!s.wedriveFileId && match.wedrive_file_id) s.wedriveFileId = match.wedrive_file_id;
            if (!s.filePath && match.path) s.filePath = match.path;
            if (!s.photoId && match.photo_id) s.photoId = match.photo_id;
          });
        });
      }
      if (typeof syncRes.photo_count === 'number' && syncRes.photo_count > 0) {
        targetProj.initialServerPhotoCount = Math.max(
          targetProj.initialServerPhotoCount || 0,
          syncRes.photo_count
        );
      }
      if (wasClean && !disposed && proj === targetProj) {
        savedSig = sig();
        status();
      }
    }
    function newAb(name: string, t: string, s?: number): Artboard {
      return { id: 'ab_' + Math.random().toString(36).slice(2, 9), name, t, s: s == null ? 1 : s, a: 0, slots: [] };
    }
    function syncAb() {
      if (ab) {
        ab.t = st.t;
        ab.s = st.s;
        ab.a = st.a;
      }
    }
    function canModify(): boolean {
      if (!proj) return false;
      // Mode Shared Workspace: seluruh project lintas user dapat diedit (can_edit: true)
      proj.canEdit = true;
      proj.isEditor = true;
      proj.isReadOnly = false;
      proj.canManagePermissions = true;
      proj.canDelete = true;
      return true;
    }
    function roleLabel(r: FotoweProjectSummary): string {
      const access = resolveProjectAccess(r, resolveCurrentUser());
      if (access.isOwner) return 'Pemilik';
      if (access.isAdmin) return 'Admin';
      if (access.canEdit) return 'Editor';
      return 'Hanya Lihat';
    }

    /* ---- Single Toast & Feedback (anti-double notification) ---- */
    let lastT = '';
    let lastAt = 0;
    let activeToastHideTimer = 0;
    let activeToastRemoveTimer = 0;
    function toast(
      t: string,
      kind?: string,
      actionLink?: { href: string; download: string; label: string }
    ) {
      if (disposed || !t) return;
      const b = $('toasts');
      if (!b) return;
      // Clear any previous toast timers and active toast so only ONE toast is shown at a time
      safeClearTimeout(activeToastHideTimer);
      safeClearTimeout(activeToastRemoveTimer);
      activeToastHideTimer = 0;
      activeToastRemoveTimer = 0;
      b.innerHTML = '';

      const d = document.createElement('div');
      d.className = 'toast' + (kind === 'err' ? ' err' : '');
      const span = document.createElement('span');
      span.textContent = t;
      d.appendChild(span);

      if (actionLink && actionLink.href && !/^javascript:/i.test(actionLink.href)) {
        const a = document.createElement('a');
        a.href = actionLink.href;
        a.download = actionLink.download;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = actionLink.label;
        d.appendChild(a);
      }

      b.appendChild(d);

      const duration = actionLink ? 9000 : 2800;
      activeToastHideTimer = safeSetTimeout(() => {
        activeToastHideTimer = 0;
        d.classList.add('out');
        activeToastRemoveTimer = safeSetTimeout(() => {
          activeToastRemoveTimer = 0;
          if (d.parentNode === b) d.remove();
        }, 220);
      }, duration);
    }
    function showBackupDownloadLink(url: string, filename: string, message: string) {
      if (disposed || !url || /^javascript:/i.test(url)) return;
      const msgEl = $('msg');
      if (msgEl) {
        msgEl.innerHTML = '';
        const txt = document.createElement('span');
        txt.textContent = `${message} `;
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = `Unduh ${filename}`;
        msgEl.appendChild(txt);
        msgEl.appendChild(a);
      }
      toast(message, '', { href: url, download: filename, label: 'Unduh ZIP' });
    }
    function say(t: string) {
      const m = $('msg');
      if (m) m.textContent = t;
      if (!t) return;
      const n = Date.now();
      if (t === lastT && n - lastAt < 1500) return;
      lastT = t;
      lastAt = n;
      toast(t, /tidak|gagal|belum|semua slot|pilih |penuh|baca saja|ditolak/i.test(t) ? 'err' : '');
    }
    function setSaveBarLoading(loading: boolean) {
      if (disposed) return;
      const bar = $('svLoadingBar');
      if (bar) bar.hidden = !loading;
      const svBtn = $('sv') as HTMLButtonElement | null;
      if (svBtn) {
        svBtn.textContent = loading ? 'Menyimpan…' : 'Save Project';
        svBtn.disabled = loading || !canModify();
      }
    }
    function setExportButtonsBusy(
      busyAction: { target: 'dl' | 'dla' | 'pr'; text: string } | null
    ) {
      isExporting = Boolean(busyAction);
      if (disposed) return;
      const dlBtn = $('dl') as HTMLButtonElement | null;
      const dlaBtn = $('dla') as HTMLButtonElement | null;
      const prBtn = $('pr') as HTMLButtonElement | null;
      if (busyAction) {
        if (dlBtn) {
          dlBtn.disabled = true;
          dlBtn.textContent = busyAction.target === 'dl' ? busyAction.text : 'Download PNG';
        }
        if (dlaBtn) {
          dlaBtn.disabled = true;
          dlaBtn.textContent = busyAction.target === 'dla' ? busyAction.text : 'Export All (ZIP)';
        }
        if (prBtn) {
          prBtn.disabled = true;
          prBtn.textContent = busyAction.target === 'pr' ? busyAction.text : 'Print';
        }
        return;
      }

      if (dlBtn) dlBtn.textContent = 'Download PNG';
      if (dlaBtn) dlaBtn.textContent = 'Export All (ZIP)';
      if (prBtn) prBtn.textContent = 'Print';

      if (proj && ab) {
        const L = cur();
        const hasAnyFilledOnAb = filled(L) > 0;
        const hasAnyFilledInProj = proj.artboards.some((b) => b.slots.some((x) => !!(x && x.img)));
        if (dlBtn) dlBtn.disabled = !hasAnyFilledOnAb;
        if (prBtn) prBtn.disabled = !hasAnyFilledOnAb;
        if (dlaBtn) dlaBtn.disabled = !hasAnyFilledInProj;
      } else {
        if (dlBtn) dlBtn.disabled = true;
        if (prBtn) prBtn.disabled = true;
        if (dlaBtn) dlaBtn.disabled = true;
      }
    }
    function updateSaveAllButton() {
      if (disposed) return;
      const btn = $('pjSaveAll') as HTMLButtonElement | null;
      if (!btn) return;
      const count = dirtyProjects.size;
      btn.textContent = isBatchSaving
        ? 'Menyimpan Semua…'
        : count > 0
        ? `Save All (${count})`
        : 'Save All';
      btn.disabled = isBatchSaving || isLoadingList;
    }
    function setHomeBarLoading(loading: boolean) {
      if (disposed) return;
      const bar = $('pjLoadingBar');
      if (bar) bar.hidden = !loading;
      const refBtn = $('pjRef') as HTMLButtonElement | null;
      if (refBtn) {
        refBtn.disabled = loading;
        refBtn.textContent = loading ? 'Memuat…' : 'Segarkan';
      }
      updateSaveAllButton();
    }

    /* ---- Home rendering ---- */
    function sizeBtns(el: HTMLElement, home?: boolean) {
      el.innerHTML = '';
      const c = home ? hsz : st.s;
      const ro = !home && !canModify();
      S.forEach((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'b' + (i === c ? ' on' : '');
        b.textContent = s.l;
        if (ro) b.disabled = true;
        b.onclick = () => {
          if (home) {
            hsz = i;
            renderHome();
          } else {
            if (!canModify()) return;
            st.s = i;
            st.a = 0;
            sel = [0];
            setup();
            ui();
          }
        };
        el.appendChild(b);
      });
    }

    function renderHome() {
      sizeBtns($('hs'), true);
      const g = $('tg');
      const an = cardAnim;
      cardAnim = false;
      g.innerHTML = '';
      Object.keys(P).forEach((k, ix) => {
        const p = P[k];
        const L = layout(p, S[hsz]);
        let sv = `<svg viewBox="0 0 ${p.w} ${p.h}"><rect width="${p.w}" height="${p.h}" fill="#fff"/>`;
        for (let i = 0; i < L.n; i++) {
          const r = rect(L, i);
          sv += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#c9d3e6"/>`;
        }
        sv += '</svg>';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tc' + (an ? ' in' : '');
        b.style.setProperty('--i', String(ix));
        b.innerHTML =
          `<div class="ill">${sv}</div>` +
          `<div class="tn">${k}</div>` +
          `<div class="td">${p.d}</div>` +
          `<div class="tf"><span>${L.n ? `${L.n} foto · ${S[hsz].l}` : 'Tidak muat'}</span><span class="go">Pilih →</span></div>`;
        b.onclick = () => {
          b.classList.add('pick');
          safeSetTimeout(() => newProject(k), RM ? 0 : 200);
        };
        g.appendChild(b);
      });
    }

    /* ---- Canvas & Viewport Drawing ---- */
    const cv = $('c') as HTMLCanvasElement;
    const cx = cv.getContext('2d')!;
    let KP = 5;

    function setup() {
      const p = P[st.t];
      KP = 1400 / Math.max(p.w, p.h);
      cv.width = Math.round(p.w * KP);
      cv.height = Math.round(p.h * KP);
      $('pp').style.setProperty('--r', String(p.w / p.h));
      sizeBtns($('es'));
    }

    function clamp(s: SlotState, w: number, h: number) {
      if (!s.img) return;
      s.z = Math.min(5, Math.max(1, s.z));
      const b = Math.max(w / s.img.width, h / s.img.height) * s.z;
      const mx = (s.img.width * b - w) / 2 / w;
      const my = (s.img.height * b - h) / 2 / h;
      s.ox = Math.min(mx, Math.max(-mx, s.ox));
      s.oy = Math.min(my, Math.max(-my, s.oy));
    }

    function view(s: SlotState, w: number, h: number, pv: boolean) {
      let z = s.z;
      let ox = s.ox;
      let oy = s.oy;
      if (pv && s.zv != null) {
        z = s.zv;
        ox = s.oxv ?? s.ox;
        oy = s.oyv ?? s.oy;
      }
      const b = Math.max(w / s.img!.width, h / s.img!.height) * z;
      const dw = s.img!.width * b;
      const dh = s.img!.height * b;
      const mx = (dw - w) / 2 / w;
      const my = (dh - h) / 2 / h;
      return {
        dw,
        dh,
        ox: Math.min(mx, Math.max(-mx, ox)),
        oy: Math.min(my, Math.max(-my, oy)),
      };
    }

    function paint(
      g: CanvasRenderingContext2D,
      img: HTMLImageElement,
      x: number,
      y: number,
      w: number,
      h: number,
      v: { dw: number; dh: number; ox: number; oy: number },
      a: number,
      sc: number,
      isGrayscale?: boolean
    ) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.globalAlpha = a;
      if (isGrayscale) {
        g.filter = 'grayscale(100%)';
      }
      if (sc !== 1) {
        const mx = x + w / 2;
        const my = y + h / 2;
        g.translate(mx, my);
        g.scale(sc, sc);
        g.translate(-mx, -my);
      }
      g.drawImage(
        img,
        x + w / 2 - v.dw / 2 + v.ox * w,
        y + h / 2 - v.dh / 2 + v.oy * h,
        v.dw,
        v.dh
      );
      g.restore();
    }

    function back(t: number): number {
      const c = 1.70158;
      t -= 1;
      return 1 + (c + 1) * t * t * t + c * t * t;
    }

    function draw(
      g: CanvasRenderingContext2D,
      k: number,
      pv: boolean,
      W: number,
      H: number,
      now: number,
      abx?: Artboard,
      isGrayscaleOverride?: boolean
    ) {
      const L = abx ? layout(P[abx.t], S[abx.s]) : cur();
      const gs = abx ? (i: number) => abx.slots[i] || blank() : sl;
      const isGrayMode =
        isGrayscaleOverride !== undefined
          ? isGrayscaleOverride
          : Boolean(proj && proj.colorMode === 'grayscale');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      const u = k / 5;

      function R(i: number) {
        const m = rect(L, i);
        return [Math.round(m.x * k), Math.round(m.y * k), Math.round(m.w * k), Math.round(m.h * k)];
      }

      for (let i = 0; i < L.n; i++) {
        const q = R(i);
        const x = q[0];
        const y = q[1];
        const w = q[2];
        const h = q[3];
        const s = gs(i);

        if (s.img) {
          clamp(s, w, h);
          let a = 1;
          let sc = 1;
          if (pv && s.t0) {
            let p = (now - s.t0) / POP;
            if (p < 1) {
              p = Math.max(0, p);
              a = Math.min(1, p * 1.6);
              sc = 0.9 + 0.1 * back(p);
            }
          }
          paint(g, s.img, x, y, w, h, view(s, w, h, pv), a, sc, isGrayMode);
        } else if (pv) {
          g.fillStyle = '#f1f2f6';
          g.fillRect(x, y, w, h);
          g.strokeStyle = '#c5c8d4';
          g.lineWidth = 1.5 * u;
          g.setLineDash([6 * u, 5 * u]);
          g.strokeRect(x + u, y + u, w - 2 * u, h - 2 * u);
          g.setLineDash([]);
          g.fillStyle = '#9aa0b4';
          g.font = `600 ${Math.max(9 * u, Math.min(w, h) / 5)}px Inter,sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(String(i + 1), x + w / 2, y + h / 2);
        }

        if (pv) {
          const ha = HA[i] === undefined ? (sel.indexOf(i) >= 0 ? 1 : 0) : HA[i];
          const hv = HV[i] || 0;
          g.strokeStyle = '#ff3d6e';
          if (hv > 0.01 && ha < 1) {
            g.globalAlpha = 0.5 * hv * (1 - ha);
            g.lineWidth = 2.5 * u;
            g.strokeRect(x - 1.25 * u, y - 1.25 * u, w + 2.5 * u, h + 2.5 * u);
          }
          if (ha > 0.01) {
            g.globalAlpha = ha;
            g.lineWidth = 3.5 * u;
            g.strokeRect(x - 1.75 * u, y - 1.75 * u, w + 3.5 * u, h + 3.5 * u);
          }
          g.globalAlpha = 1;
          const f = FL[i];
          if (f && now - f < 300 && now >= f) {
            g.fillStyle = `rgba(255,255,255,${0.5 * (1 - (now - f) / 300)})`;
            g.fillRect(x, y, w, h);
          }
        }
      }

      if (pv) {
        GH.forEach((o) => {
          const q = R(o.i);
          const p = Math.min(1, (now - o.t0) / 200);
          paint(
            g,
            o.img,
            q[0],
            q[1],
            q[2],
            q[3],
            view({ img: o.img, name: '', status: 'filled', blob: null, z: o.z, ox: o.ox, oy: o.oy }, q[2], q[3], false),
            1 - p,
            1 - 0.05 * p,
            isGrayMode
          );
        });
      }
    }

    function filled(L: LayoutSpec): number {
      let n = 0;
      for (let i = 0; i < L.n; i++) if (sl(i).img) n++;
      return n;
    }

    function ui() {
      if (!proj || !ab || disposed) return;
      const L = cur();
      const p = P[st.t];
      const f = filled(L);
      const editable = canModify();

      sel = sel.filter((i) => i < L.n);
      if (sel.indexOf(st.a) < 0) sel = [st.a];
      markNew();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      frame();
      afterUi();

      const has = L.n > 0 && !!sl(st.a).img;
      $('sel').textContent = L.n ? `Slot ${st.a + 1}${has ? '' : ' (kosong)'}` : '–';
      ['zi', 'zo', 'rs', 'del', 'dup'].forEach((k) => {
        ($(k) as HTMLButtonElement).disabled = !has || !editable;
      });
      root.querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => {
        b.disabled = !has || !editable;
      });
      ($('up') as HTMLButtonElement).disabled = !L.n || !editable;
      const pickGalleryEl = $('pickGallery') as HTMLButtonElement | null;
      if (pickGalleryEl) pickGalleryEl.disabled = !L.n || !editable;
      ($('delsel') as HTMLButtonElement).disabled = !editable || !sel.some((i) => !!sl(i).img);
      ($('sv') as HTMLButtonElement).disabled = !editable || Boolean(activeSavePromise);
      const shrBtn = $('shr') as HTMLButtonElement | null;
      if (shrBtn) {
        shrBtn.hidden = !proj.canManagePermissions;
      }

      ['abAdd', 'abDup', 'abRen', 'abDel'].forEach((k) => {
        ($(k) as HTMLButtonElement).disabled = !editable;
      });
      sizeBtns($('es'));

      status();
      const disOut = f === 0;
      ($('dl') as HTMLButtonElement).disabled = isExporting || disOut;
      ($('pr') as HTMLButtonElement).disabled = isExporting || disOut;
      ($('dla') as HTMLButtonElement).disabled =
        isExporting || !proj.artboards.some((b) => b.slots.some((x) => !!(x && x.img)));
      const ct = `${('0' + f).slice(-2)} / ${('0' + L.n).slice(-2)}`;
      const cntEl = $('cnt');
      if (cntEl.textContent !== ct) {
        cntEl.textContent = ct;
        if (animReady && !RM && cntEl.animate) {
          cntEl.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], {
            duration: 240,
            easing: 'cubic-bezier(.34,1.56,.64,1)',
          });
        }
      }
      $('editor').classList.toggle('gray', proj.colorMode === 'grayscale');
      $('ft').textContent = `Template ${st.t}${editable ? '' : ' · Mode Baca Saja'}`;
      $('inf').innerHTML =
        `<dt>Project</dt><dd>${esc(proj.name)}</dd>` +
        `<dt>Pemilik</dt><dd>${esc(proj.ownerName || proj.ownerEmail || 'ADMIN')}</dd>` +
        `<dt>Akses</dt><dd>${esc(
          proj.isOwner
            ? 'Pemilik'
            : proj.isAdmin || proj.accessRole === 'admin'
            ? 'Admin'
            : editable
            ? 'Editor'
            : 'Hanya Lihat'
        )}</dd>` +
        `<dt>Artboard</dt><dd>${proj.active + 1} / ${proj.artboards.length} · ${esc(ab.name)}</dd>` +
        `<dt>Output</dt><dd>${proj.dpi} DPI · ${proj.colorMode === 'grayscale' ? 'GRAYSCALE' : 'RGB'}</dd>` +
        `<dt>Template</dt><dd>${st.t}</dd>` +
        `<dt>Kertas</dt><dd>${p.d} (${fmt(p.w)} × ${fmt(p.h)} mm)</dd>` +
        `<dt>Foto</dt><dd>${S[st.s].l}${L.rot ? ' (diputar)' : ''}</dd>` +
        `<dt>Slot</dt><dd>${L.n}</dd>` +
        `<dt>Terisi</dt><dd>${f}</dd>`;
      if (!L.n) say('Ukuran foto tidak muat di kertas ini. Pilih ukuran foto yang lebih kecil.');
    }

    /* ---- Upload / Cloud Photo Operations ---- */
    function load(f: Blob, fallbackName?: string): Promise<{ img: HTMLImageElement; name: string; blob: Blob } | null> {
      return new Promise((res) => {
        const im = new Image();
        const url = trackObjectUrl(URL.createObjectURL(f));
        im.onload = () => res({ img: im, name: (f as File).name || fallbackName || 'foto.png', blob: f });
        im.onerror = () => res(null);
        im.src = url;
      });
    }

    function loadImageFromRemoteUrl(
      url: string,
      crossOriginMode: 'anonymous' | null
    ): Promise<HTMLImageElement | null> {
      return new Promise((resolve) => {
        let settled = false;
        const im = new Image();
        const finish = (val: HTMLImageElement | null) => {
          if (settled) return;
          settled = true;
          safeClearTimeout(tid);
          resolve(val);
        };
        const tid = safeSetTimeout(() => finish(null), 12000);
        if (crossOriginMode) {
          im.crossOrigin = crossOriginMode;
        }
        im.onload = () => finish(im);
        im.onerror = () => finish(null);
        im.src = url;
      });
    }

    function compressImageToJpegBlob(
      img: HTMLImageElement,
      maxDim = 1600,
      quality = 0.85
    ): Promise<Blob | null> {
      return new Promise((resolve) => {
        try {
          const nw = img.naturalWidth || img.width || 0;
          const nh = img.naturalHeight || img.height || 0;
          if (!nw || !nh) {
            resolve(null);
            return;
          }
          const scale = Math.min(1, maxDim / Math.max(nw, nh));
          const tw = Math.max(1, Math.round(nw * scale));
          const th = Math.max(1, Math.round(nh * scale));
          const c = document.createElement('canvas');
          c.width = tw;
          c.height = th;
          const g = c.getContext('2d');
          if (!g) {
            resolve(null);
            return;
          }
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, tw, th);
          g.drawImage(img, 0, 0, tw, th);
          c.toBlob((bl) => resolve(bl), 'image/jpeg', quality);
        } catch {
          resolve(null);
        }
      });
    }

    function ensureBlobUpload(blob: Blob, name: string): Promise<UploadedFotowePhoto> {
      const existing = blobUploadMap.get(blob);
      if (existing) return existing;
      const promise = fotoweApi
        .uploadPhoto(blob, name)
        .then((res) => {
          rememberPhotoBlob(res.cors_url, blob);
          rememberPhotoBlob(res.file_url, blob);
          return res;
        })
        .catch((err) => {
          blobUploadMap.delete(blob);
          throw err;
        });
      blobUploadMap.set(blob, promise);
      return promise;
    }

    function applyUploadMetadataToAllMatchingSlots(
      source: { blob?: Blob | null; img?: HTMLImageElement | null; dataUrl?: string | null },
      uploaded: UploadedFotowePhoto,
      targetProj?: ProjectData | null
    ) {
      const scopeProj = targetProj || proj;
      if (!scopeProj) return;
      const permanentUrl = unwrapFotoweOriginalUrl(uploaded.url || uploaded.file_url || uploaded.cors_url) || uploaded.url || uploaded.file_url || uploaded.cors_url || null;
      const previewUrl = buildFotowePreviewUrl(permanentUrl, 320, 62) || uploaded.thumb_url || permanentUrl;
      scopeProj.artboards.forEach((b) => {
        b.slots.forEach((s) => {
          if (!s) return;
          const slotUrl = s.fullUrl || s.photoUrl || s.imageUrl || s.src || null;
          const matchesBlob = Boolean(source.blob && s.blob === source.blob);
          const matchesImg = Boolean(source.img && s.img === source.img);
          const matchesData = Boolean(source.dataUrl && slotUrl === source.dataUrl);
          if (matchesBlob || matchesImg || matchesData) {
            s.photoId = uploaded.photo_id || s.photoId || null;
            s.fullUrl = permanentUrl;
            s.photoUrl = permanentUrl;
            s.imageUrl = permanentUrl;
            s.src = permanentUrl;
            s.corsUrl = uploaded.cors_url || permanentUrl;
            s.thumbUrl = previewUrl;
            s.fileSize = uploaded.file_size || s.fileSize;
          }
        });
      });
    }

    function put(i: number, o: { img: HTMLImageElement; name: string; blob: Blob }) {
      slots[i] = {
        img: o.img,
        name: o.name,
        blob: o.blob,
        z: 1,
        ox: 0,
        oy: 0,
        status: 'filled',
        photoId: null,
        wedriveFileId: null,
        filePath: null,
        mirrorUrl: null,
        sourceUrl: null,
        fullUrl: null,
        photoUrl: null,
        imageUrl: null,
        src: null,
        corsUrl: null,
        thumbUrl: null,
        isPreviewImg: false,
        fileSize: o.blob.size,
      };
    }

    $('up').onclick = () => {
      if (!canModify()) {
        say('Anda hanya memiliki izin melihat project ini.');
        return;
      }
      ($('file') as HTMLInputElement).click();
    };

    ($('file') as HTMLInputElement).onchange = async (e) => {
      const inp = e.target as HTMLInputElement;
      const fs = [].slice
        .call(inp.files || [])
        .filter((f: File) => /^image\//.test(f.type));
      inp.value = '';
      if (!fs.length || !canModify()) return;

      const L = cur();
      const ims = (await Promise.all(fs.map((f: File) => load(f, f.name)))).filter(Boolean) as {
        img: HTMLImageElement;
        name: string;
        blob: Blob;
      }[];
      if (disposed) return;
      if (!ims.length) {
        say('File gambar tidak dapat dibaca.');
        return;
      }

      const placedBlobs: Array<{ blob: Blob; name: string }> = [];
      if (ims.length === 1 && sl(st.a).img) {
        put(st.a, ims[0]);
        placedBlobs.push({ blob: ims[0].blob, name: ims[0].name });
        say(`Foto slot ${st.a + 1} diganti.`);
        ui();
      } else {
        let emp: number[] = [];
        for (let i = 0; i < L.n; i++) if (!sl(i).img) emp.push(i);
        if (!emp.length) {
          say('Semua slot terisi. Pilih satu slot lalu upload 1 foto untuk menggantinya.');
          return;
        }
        if (emp.indexOf(st.a) > 0) emp = [st.a].concat(emp.filter((i) => i !== st.a));
        const n = Math.min(ims.length, emp.length);
        for (let j = 0; j < n; j++) {
          put(emp[j], ims[j]);
          placedBlobs.push({ blob: ims[j].blob, name: ims[j].name });
        }
        st.a = emp[0];
        say(
          ims.length > n
            ? `${n} foto masuk. ${ims.length - n} foto tidak dimuat karena slot penuh.`
            : `${n} foto dimasukkan ke slot berbeda.`
        );
        ui();
      }

      // Immediately start cloud upload in background so photo_id is ready cleanly
      placedBlobs.forEach(({ blob, name }) => {
        ensureBlobUpload(blob, name)
          .then((uploaded) => {
            if (!disposed) applyUploadMetadataToAllMatchingSlots({ blob }, uploaded);
          })
          .catch(() => {
            // saveProject() will retry upload cleanly before committing
          });
      });
    };

    $('dup').onclick = () => {
      if (!canModify()) return;
      const L = cur();
      const s = sl(st.a);
      if (!s.img) return;
      let t = -1;
      for (let i = st.a + 1; i < L.n; i++) {
        if (!sl(i).img) {
          t = i;
          break;
        }
      }
      if (t < 0) {
        for (let i = 0; i < st.a; i++) {
          if (!sl(i).img) {
            t = i;
            break;
          }
        }
      }
      if (t < 0) {
        say('Semua slot sudah terisi. Hapus satu foto untuk membuat ruang.');
        return;
      }
      slots[t] = {
        img: s.img,
        name: s.name,
        blob: s.blob,
        photoId: s.photoId,
        wedriveFileId: s.wedriveFileId ?? null,
        filePath: s.filePath ?? null,
        mirrorUrl: s.mirrorUrl ?? null,
        sourceUrl: s.sourceUrl ?? null,
        fullUrl: s.fullUrl ?? s.photoUrl ?? null,
        photoUrl: s.photoUrl,
        imageUrl: s.imageUrl ?? s.photoUrl,
        src: s.src ?? s.photoUrl,
        corsUrl: s.corsUrl,
        thumbUrl: s.thumbUrl,
        isPreviewImg: Boolean(s.isPreviewImg),
        fileSize: s.fileSize,
        z: s.z,
        ox: s.ox,
        oy: s.oy,
        status: 'filled',
      };
      say(`Foto slot ${st.a + 1} diduplikat ke slot ${t + 1}.`);
      ui();
    };

    $('del').onclick = () => {
      if (!canModify()) return;
      kill(st.a);
      say(`Slot ${st.a + 1} dikosongkan.`);
      ui();
    };

    /* ---- Edit & Pointer Drag ---- */
    let drag: { x: number; y: number } | null = null;
    function mv(dx: number, dy: number) {
      if (!canModify()) return;
      const s = sl(st.a);
      if (s.img) {
        s.ox += dx;
        s.oy += dy;
        ui();
      }
    }
    $('zi').onclick = () => {
      if (!canModify()) return;
      sl(st.a).z *= 1.1;
      ui();
    };
    $('zo').onclick = () => {
      if (!canModify()) return;
      sl(st.a).z /= 1.1;
      ui();
    };
    $('rs').onclick = () => {
      if (!canModify()) return;
      const s = sl(st.a);
      s.z = 1;
      s.ox = s.oy = 0;
      ui();
    };
    root.querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => {
      b.onclick = () => {
        const d = b.dataset.m!.split(',');
        mv(+d[0] * 0.04, +d[1] * 0.04);
      };
    });

    function hit(e: PointerEvent): number {
      const r = cv.getBoundingClientRect();
      const p = P[st.t];
      const L = cur();
      const x = ((e.clientX - r.left) / r.width) * p.w;
      const y = ((e.clientY - r.top) / r.height) * p.h;
      for (let i = 0; i < L.n; i++) {
        const m = rect(L, i);
        if (x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) return i;
      }
      return -1;
    }

    cv.onpointerdown = (e) => {
      const i = hit(e);
      if (i < 0) return;
      if (e.shiftKey) {
        const q = sel.indexOf(i);
        if (q < 0) {
          sel.push(i);
          st.a = i;
        } else if (sel.length > 1) {
          sel.splice(q, 1);
          if (st.a === i) st.a = sel[sel.length - 1];
        }
        drag = null;
        ui();
        return;
      }
      st.a = i;
      sel = [i];
      if (canModify()) {
        drag = { x: e.clientX, y: e.clientY };
        cv.setPointerCapture(e.pointerId);
      } else {
        drag = null;
      }
      ui();
    };

    cv.onpointermove = (e) => {
      if (!drag || !canModify()) {
        const hh = hit(e);
        if (hh !== hov) {
          hov = hh;
          cv.style.cursor = hh < 0 ? 'default' : !canModify() ? 'pointer' : sl(hh).img ? 'grab' : 'pointer';
          kick();
        }
        return;
      }
      const r = cv.getBoundingClientRect();
      const f = P[st.t].w / r.width;
      const L = cur();
      const s = sl(st.a);
      if (s.img) {
        s.ox += ((e.clientX - drag.x) * f) / L.w;
        s.oy += ((e.clientY - drag.y) * f) / L.h;
      }
      drag = { x: e.clientX, y: e.clientY };
      ui();
    };

    cv.onpointerup = cv.onpointercancel = () => {
      drag = null;
      kick();
    };
    cv.onpointerleave = () => {
      if (hov !== -1) {
        hov = -1;
        cv.style.cursor = '';
        kick();
      }
    };

    /* ---- Export PNG (DPI pHYs) & ZIP ---- */
    let T: number[] | null = null;
    function crc(b: Uint8Array): number {
      if (!T) {
        T = [];
        for (let n = 0; n < 256; n++) {
          let c = n;
          for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          T[n] = c >>> 0;
        }
      }
      let c = 0xffffffff;
      for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    }

    function gray(g: CanvasRenderingContext2D, W: number, H: number) {
      for (let y = 0; y < H; y += 512) {
        const hh = Math.min(512, H - y);
        const d = g.getImageData(0, y, W, hh);
        const a = d.data;
        for (let i = 0; i < a.length; i += 4) {
          const v = ((a[i] * 299 + a[i + 1] * 587 + a[i + 2] * 114) / 1000) | 0;
          a[i] = a[i + 1] = a[i + 2] = v;
        }
        g.putImageData(d, 0, y);
      }
    }

    function tooBig(t: string, dpi: number): boolean {
      const k = dpi / 25.4;
      return Math.round(P[t].w * k) * Math.round(P[t].h * k) > 12e7;
    }

    function loadImageFromTempObjectUrl(
      blob: Blob,
      tempObjectUrls: string[]
    ): Promise<HTMLImageElement | null> {
      return new Promise((resolve) => {
        let settled = false;
        const objUrl = URL.createObjectURL(blob);
        tempObjectUrls.push(objUrl);
        const im = new Image();
        const finish = (res: HTMLImageElement | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(tid);
          resolve(res);
        };
        const tid = window.setTimeout(() => finish(null), 10000);
        im.onload = () => finish(im);
        im.onerror = () => finish(null);
        im.src = objUrl;
      });
    }

    function resolveSlotFullResImageForExport(
      s: SlotState,
      tempObjectUrls: string[],
      dedup: Map<string, Promise<HTMLImageElement | null>>
    ): Promise<HTMLImageElement | null> {
      // 1. Jika slot masih memiliki Blob lokal asli (belum berupa preview) dan tidak ditandai preview
      if (s.blob && s.blob.size > 0) {
        if (!s.isPreviewImg && s.img && s.img.naturalWidth > 0) {
          return Promise.resolve(s.img);
        }
        return loadImageFromTempObjectUrl(s.blob, tempObjectUrls).then((im) => im || s.img);
      }

      const origMirrorUrl = unwrapFotoweOriginalUrl(s.mirrorUrl);
      const origSourceUrl = unwrapFotoweOriginalUrl(s.sourceUrl);
      const origFullUrl = origMirrorUrl || unwrapFotoweOriginalUrl(s.fullUrl || s.photoUrl || s.imageUrl || s.src) || origSourceUrl;
      const origCorsUrl = origMirrorUrl || unwrapFotoweOriginalUrl(s.corsUrl);
      const hasRemoteRef = Boolean(origMirrorUrl || origFullUrl || origCorsUrl || origSourceUrl || s.photoId);

      // 2. Jika gambar sudah full-res di memori DAN aman CORS (blob:/data:/anonymous), gunakan langsung
      const curSrc = s.img?.src || '';
      const isSafeImg = Boolean(
        s.img &&
          s.img.naturalWidth > 0 &&
          (!/^https?:/i.test(curSrc) || s.img.crossOrigin === 'anonymous')
      );
      if (!s.isPreviewImg && isSafeImg && !/\/preview_cache\.php/i.test(curSrc)) {
        return Promise.resolve(s.img);
      }

      if (!hasRemoteRef) {
        return Promise.resolve(s.img || null);
      }

      const cacheKey = origMirrorUrl
        ? `mirror:${origMirrorUrl}`
        : origFullUrl
        ? `full:${origFullUrl}`
        : origCorsUrl
        ? `cors:${origCorsUrl}`
        : `id:${s.photoId}`;
      let pending = dedup.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          // Prioritas 1: Ambil blob full-res (prioritaskan mirror_url tersinkron agar bebas CORS)
          const fullBlob = await fetchPhotoBlobCorsSafe({
            mirrorUrl: origMirrorUrl,
            corsUrl: origCorsUrl,
            photoUrl: origFullUrl,
            sourceUrl: origSourceUrl,
            photoId: s.photoId,
          });
          if (fullBlob) {
            const decoded = await loadImageFromTempObjectUrl(fullBlob, tempObjectUrls);
            if (decoded) return decoded;
          }

          const fileEndpoint = s.photoId
            ? buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(s.photoId))}`)
            : null;
          const candidates = Array.from(
            new Set(
              [origMirrorUrl, origCorsUrl, origFullUrl, origSourceUrl, fileEndpoint].filter(
                (u): u is string => Boolean(u && u.trim() && !/\/preview_cache\.php/i.test(u))
              )
            )
          );

          // Prioritas 2: Load langsung dengan crossOrigin="anonymous"
          for (const candidateUrl of candidates) {
            const corsImg = await loadImageFromRemoteUrl(candidateUrl, 'anonymous');
            if (corsImg && corsImg.naturalWidth > 0) return corsImg;
          }

          // Prioritas 3: Jika host asal tidak mengirim header CORS, proksi high-res lewat preview_cache CORS endpoint
          for (const candidateUrl of candidates) {
            const highResCorsProxy = buildFotowePreviewUrl(candidateUrl, 2400, 95);
            if (highResCorsProxy) {
              const proxyBlob = await fetchPhotoPreviewBlobCorsSafe({
                previewUrl: highResCorsProxy,
                photoUrl: candidateUrl,
                photoId: s.photoId,
                width: 2400,
                quality: 95,
              });
              if (proxyBlob) {
                const decodedProxy = await loadImageFromTempObjectUrl(proxyBlob, tempObjectUrls);
                if (decodedProxy) return decodedProxy;
              }
              const proxyImg = await loadImageFromRemoteUrl(highResCorsProxy, 'anonymous');
              if (proxyImg && proxyImg.naturalWidth > 0) return proxyImg;
            }
          }

          return s.img || null;
        })();
        dedup.set(cacheKey, pending);
      }
      return pending;
    }

    async function prepareArtboardForFullResExport(targetAb: Artboard): Promise<{
      exportAb: Artboard;
      cleanup: () => void;
    }> {
      const tempObjectUrls: string[] = [];
      const dedup = new Map<string, Promise<HTMLImageElement | null>>();
      const L = layout(P[targetAb.t] || P['4R'], S[targetAb.s] || S[1]);
      const slotLimit = Math.max(L.n, targetAb.slots.length);
      const exportSlots: SlotState[] = targetAb.slots.map((s) => (s ? { ...s } : blank()));
      const jobs: Array<() => Promise<void>> = [];

      for (let idx = 0; idx < slotLimit; idx++) {
        const slot = exportSlots[idx];
        if (!slot) continue;
        const hasSource = Boolean(
          slot.img ||
            slot.blob ||
            slot.mirrorUrl ||
            slot.fullUrl ||
            slot.photoUrl ||
            slot.imageUrl ||
            slot.src ||
            slot.sourceUrl ||
            slot.photoId
        );
        if (!hasSource || slot.status === 'empty') continue;

        jobs.push(async () => {
          const fullImg = await resolveSlotFullResImageForExport(slot, tempObjectUrls, dedup);
          if (fullImg) {
            slot.img = fullImg;
            slot.isPreviewImg = false;
          }
        });
      }

      const workerCount = Math.min(4, jobs.length);
      let cursor = 0;
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (cursor < jobs.length) {
            const current = cursor++;
            await jobs[current]();
          }
        })
      );

      return {
        exportAb: { ...targetAb, slots: exportSlots },
        cleanup: () => {
          tempObjectUrls.forEach((u) => {
            try {
              URL.revokeObjectURL(u);
            } catch {}
          });
        },
      };
    }

    async function rend(a: Artboard): Promise<Uint8Array> {
      const p = P[a.t];
      const k = proj!.dpi / 25.4;
      const W = Math.round(p.w * k);
      const H = Math.round(p.h * k);
      if (W * H > 12e7) throw new Error('big');

      const { exportAb, cleanup } = await prepareArtboardForFullResExport(a);
      const o = document.createElement('canvas');
      o.width = W;
      o.height = H;
      try {
        const g = o.getContext('2d')!;
        const isGrayMode = proj!.colorMode === 'grayscale';
        draw(g, k, false, W, H, 0, exportAb, isGrayMode);
        if (isGrayMode) {
          try {
            gray(g, W, H);
          } catch {
            // Canvas already painted with grayscale(100%) filter if cross-origin image tainted
          }
        }
        const ppm = Math.round(proj!.dpi / 0.0254);
        return await new Promise<Uint8Array>((res, rej) => {
          let settled = false;
          const finishResolve = (bytes: Uint8Array) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(blobTimer);
            res(bytes);
          };
          const finishReject = (err: unknown) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(blobTimer);
            rej(err);
          };
          const blobTimer = window.setTimeout(() => {
            finishReject(new Error('Render gambar melebihi batas waktu.'));
          }, 25000);
          try {
            o.toBlob(async (bl) => {
              if (!bl) return finishReject(new Error('blob'));
              try {
                const u = new Uint8Array(await bl.arrayBuffer());
                if (u.length < 33) {
                  finishResolve(u);
                  return;
                }
                const c = new Uint8Array(13);
                const v = new DataView(c.buffer);
                c.set([112, 72, 89, 115], 0);
                v.setUint32(4, ppm);
                v.setUint32(8, ppm);
                c[12] = 1;
                const ck = new Uint8Array(21);
                const dv = new DataView(ck.buffer);
                dv.setUint32(0, 9);
                ck.set(c, 4);
                dv.setUint32(17, crc(c));
                const full = new Uint8Array(u.length + 21);
                full.set(u.subarray(0, 33), 0);
                full.set(ck, 33);
                full.set(u.subarray(33), 54);
                finishResolve(full);
              } catch (convErr) {
                finishReject(convErr);
              }
            }, 'image/png');
          } catch (blobErr: any) {
            finishReject(
              blobErr && /taint|security/i.test(String(blobErr.message || blobErr.name || ''))
                ? new Error('cors_tainted')
                : blobErr
            );
          }
        });
      } finally {
        cleanup();
        o.width = 0;
        o.height = 0;
      }
    }

    function slug(t: string): string {
      return (
        String(t)
          .trim()
          .replace(/[^\w-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'x'
      );
    }

    function fname(a: Artboard): string {
      return `${slug(proj!.name)}-${slug(a.name)}-${a.t}-${proj!.dpi}dpi.png`;
    }

    function saveFile(name: string, data: Uint8Array | Blob, mime: string, keepAliveMs = 15000): string {
      const blob =
        data instanceof Blob ? data : new Blob([data.buffer as ArrayBuffer], { type: mime });
      const url = trackObjectUrl(URL.createObjectURL(blob));
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.target = '_blank';
      a.rel = 'noopener';
      root.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), keepAliveMs);
      return url;
    }

    function triggerUrlDownload(url: string, filename: string) {
      if (!url || /^javascript:/i.test(url)) return;
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener';
      root.appendChild(a);
      a.click();
      a.remove();
    }

    function zip(fs: Array<{ name: string; data: Uint8Array }>): Uint8Array {
      const ch: Uint8Array[] = [];
      const cen: Uint8Array[] = [];
      let off = 0;
      const d = new Date();
      const dt = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
      const dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
      const enc = new TextEncoder();

      fs.forEach((f) => {
        const nm = enc.encode(f.name);
        const c = crc(f.data);
        const n = f.data.length;
        const h = new Uint8Array(30 + nm.length);
        const v = new DataView(h.buffer);
        v.setUint32(0, 0x04034b50, true);
        v.setUint16(4, 20, true);
        v.setUint16(6, 0x0800, true);
        v.setUint16(10, dt, true);
        v.setUint16(12, dd, true);
        v.setUint32(14, c, true);
        v.setUint32(18, n, true);
        v.setUint32(22, n, true);
        v.setUint16(26, nm.length, true);
        h.set(nm, 30);
        ch.push(h, f.data);

        const e = new Uint8Array(46 + nm.length);
        const w = new DataView(e.buffer);
        w.setUint32(0, 0x02014b50, true);
        w.setUint16(4, 20, true);
        w.setUint16(6, 20, true);
        w.setUint16(8, 0x0800, true);
        w.setUint16(12, dt, true);
        w.setUint16(14, dd, true);
        w.setUint32(16, c, true);
        w.setUint32(20, n, true);
        w.setUint32(24, n, true);
        w.setUint16(28, nm.length, true);
        w.setUint32(42, off, true);
        e.set(nm, 46);
        cen.push(e);
        off += h.length + n;
      });

      const cs = cen.reduce((a, b) => a + b.length, 0);
      const end = new Uint8Array(22);
      const x = new DataView(end.buffer);
      x.setUint32(0, 0x06054b50, true);
      x.setUint16(8, fs.length, true);
      x.setUint16(10, fs.length, true);
      x.setUint32(12, cs, true);
      x.setUint32(16, off, true);
      const all = ch.concat(cen, [end]);
      const o = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
      let p = 0;
      all.forEach((a) => {
        o.set(a, p);
        p += a.length;
      });
      return o;
    }

    function uint8ArrayToDataUrl(bytes: Uint8Array, mime = 'image/png'): Promise<string> {
      return new Promise((resolve, reject) => {
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Gagal mengonversi PNG ke data_url.'));
        };
        reader.onerror = () => reject(reader.error || new Error('Gagal membaca hasil PNG.'));
        reader.readAsDataURL(blob);
      });
    }

    async function doExport(all: boolean) {
      if (!proj || !ab || isExporting) return;
      syncAb();
      setExportButtonsBusy({
        target: all ? 'dla' : 'dl',
        text: all ? 'Menyiapkan ZIP…' : 'Menyiapkan PNG…',
      });
      try {
        if (!all) {
          toast('Menyiapkan PNG resolusi penuh…');
          const d = await rend(ab);
          if (disposed) return;
          saveFile(fname(ab), d, 'image/png');
          toast('PNG berhasil diekspor.');
        } else {
          const rawFiles: Array<{ name: string; data: Uint8Array }> = [];
          const apiFiles: Array<{ filename: string; data_url: string }> = [];
          const used: Record<string, number> = {};
          const bs = proj.artboards;
          const MAX_SERVER_ZIP_BYTES = 14 * 1024 * 1024;
          let estimatedWireBytes = 512;

          for (let i = 0; i < bs.length; i++) {
            if (disposed) return;
            setExportButtonsBusy({
              target: 'dla',
              text: `Render ${i + 1}/${bs.length}`,
            });
            toast(`Merender artboard ${i + 1} / ${bs.length} secara berurutan…`);
            await new Promise((r) => window.setTimeout(r, 16));
            if (disposed) return;
            let n = fname(bs[i]);
            used[n] = (used[n] || 0) + 1;
            if (used[n] > 1) n = n.replace(/\.png$/, `-${used[n]}.png`);
            const pngBytes = await rend(bs[i]);
            rawFiles.push({ name: n, data: pngBytes });

            const approxDataUrlBytes = Math.ceil((pngBytes.length * 4) / 3) + 64;
            if (estimatedWireBytes + approxDataUrlBytes <= MAX_SERVER_ZIP_BYTES) {
              const dataUrl = await uint8ArrayToDataUrl(pngBytes, 'image/png');
              estimatedWireBytes += dataUrl.length + n.length + 64;
              if (estimatedWireBytes <= MAX_SERVER_ZIP_BYTES) {
                apiFiles.push({ filename: n, data_url: dataUrl });
              }
            } else {
              estimatedWireBytes += approxDataUrlBytes;
            }
            await new Promise((r) => window.setTimeout(r, 16));
          }

          if (disposed) return;
          setExportButtonsBusy({
            target: 'dla',
            text: 'Mengemas ZIP…',
          });
          toast('Mengemas ZIP…');

          const zipFilename = `${slug(proj.name)}.zip`;
          const canSendToServer =
            apiFiles.length === rawFiles.length && estimatedWireBytes <= MAX_SERVER_ZIP_BYTES;

          if (!canSendToServer) {
            const clientZipBytes = zip(rawFiles);
            if (disposed) return;
            const localZipUrl = saveFile(zipFilename, clientZipBytes, 'application/zip', 90000);
            showBackupDownloadLink(
              localZipUrl,
              zipFilename,
              `Payload > 14 MB: ZIP berisi ${rawFiles.length} artboard dikemas di perangkat.`
            );
          } else {
            try {
              const serverRes = await fotoweApi.exportZip({
                projectName: proj.name,
                files: apiFiles,
                userOverride: resolveCurrentUser(),
              });
              if (disposed) return;
              if (serverRes.kind === 'url') {
                const targetFile = serverRes.filename || zipFilename;
                triggerUrlDownload(serverRes.downloadUrl, targetFile);
                showBackupDownloadLink(
                  serverRes.downloadUrl,
                  targetFile,
                  `ZIP berisi ${rawFiles.length} artboard siap diunduh.`
                );
              } else {
                const zipUrl = saveFile(zipFilename, serverRes.blob, 'application/zip', 90000);
                showBackupDownloadLink(
                  zipUrl,
                  zipFilename,
                  `ZIP berisi ${rawFiles.length} artboard berhasil diunduh.`
                );
              }
            } catch {
              if (disposed) return;
              const fallbackZipBytes = zip(rawFiles);
              const fallbackZipUrl = saveFile(zipFilename, fallbackZipBytes, 'application/zip', 90000);
              showBackupDownloadLink(
                fallbackZipUrl,
                zipFilename,
                `ZIP berisi ${rawFiles.length} artboard dikemas di perangkat.`
              );
            }
          }
        }
      } catch (e: any) {
        if (!disposed) {
          toast(
            e && e.message === 'big'
              ? 'Resolusi terlalu tinggi untuk ukuran kertas ini.'
              : e && e.message === 'cors_tainted'
              ? 'Gambar lintas domain tidak mengizinkan export langsung. Coba segarkan foto.'
              : formatFotoweError(e, 'Export gagal. Silakan coba lagi.'),
            'err'
          );
        }
      } finally {
        clearFotoweBlobCaches({ fullResOnly: true });
        setExportButtonsBusy(null);
      }
    }

    $('dl').onclick = () => doExport(false);
    $('dla').onclick = () => doExport(true);

    /* ---- Native Print Sheet (No Iframe) ---- */
    $('pr').onclick = async () => {
      if (!proj || !ab || isExporting) return;
      toast('Menyiapkan cetak…');
      syncAb();
      setExportButtonsBusy({ target: 'pr', text: 'Menyiapkan…' });
      let d: Uint8Array;
      try {
        d = await rend(ab);
      } catch (e: any) {
        if (!disposed) {
          toast(
            e && e.message === 'cors_tainted'
              ? 'Gambar tidak dapat dicetak karena pembatasan CORS. Coba muat ulang foto.'
              : formatFotoweError(e, 'Gagal menyiapkan halaman cetak.'),
            'err'
          );
        }
        setExportButtonsBusy(null);
        return;
      } finally {
        setExportButtonsBusy(null);
      }
      if (disposed) return;

      if (activePrintCleanup) activePrintCleanup();

      const p = P[ab.t];
      const imgUrl = URL.createObjectURL(new Blob([d.buffer as ArrayBuffer], { type: 'image/png' }));

      const pageStyle = document.createElement('style');
      pageStyle.id = 'fotowe-print-page-css';
      pageStyle.textContent = `@page{size:${p.w}mm ${p.h}mm;margin:0}`;
      document.head.appendChild(pageStyle);

      const portal = document.createElement('div');
      portal.id = 'fotowe-print-portal';
      const img = document.createElement('img');
      img.src = imgUrl;
      img.style.cssText = `display:block;width:${p.w}mm;height:${p.h}mm;max-height:100vh;page-break-after:avoid;margin:0;padding:0`;
      portal.appendChild(img);
      document.body.appendChild(portal);
      document.body.classList.add('fotowe-printing');

      let printFallbackTimer = 0;
      const cleanupPrint = () => {
        if (printFallbackTimer) {
          window.clearTimeout(printFallbackTimer);
          printFallbackTimer = 0;
        }
        window.removeEventListener('afterprint', cleanupPrint);
        document.body.classList.remove('fotowe-printing');
        portal.remove();
        pageStyle.remove();
        URL.revokeObjectURL(imgUrl);
        if (activePrintCleanup === cleanupPrint) activePrintCleanup = null;
      };
      activePrintCleanup = cleanupPrint;

      const triggerPrint = () => {
        if (disposed) {
          cleanupPrint();
          return;
        }
        window.addEventListener('afterprint', cleanupPrint, { once: true });
        printFallbackTimer = window.setTimeout(cleanupPrint, 60000);
        try {
          window.print();
        } catch {
          cleanupPrint();
          toast('Dialog cetak dibatalkan.', 'err');
        }
      };

      if (img.complete) {
        triggerPrint();
      } else {
        img.onload = triggerPrint;
        img.onerror = () => {
          cleanupPrint();
          toast('Gagal memuat gambar cetak.', 'err');
        };
      }
    };

    /* ---- Motion Layer Helpers ---- */
    function enter(el: HTMLElement) {
      if (RM) return;
      el.classList.remove('enter');
      void el.offsetWidth;
      el.classList.add('enter');
    }

    function swap(a: string, b: string) {
      const el = $(a);
      const was = el.hidden;
      $(b).hidden = true;
      el.hidden = false;
      if (was) enter(el);
    }

    function kill(i: number) {
      const s = sl(i);
      if (s.img && !RM) {
        GH.push({
          i,
          img: s.img,
          z: s.zv == null ? s.z : s.zv,
          ox: s.oxv == null ? s.ox : s.oxv,
          oy: s.oyv == null ? s.oy : s.oyv,
          t0: performance.now(),
        });
      }
      slots[i] = blank();
    }

    function markNew() {
      const L = cur();
      const now = performance.now();
      let c = 0;
      for (let i = 0; i < L.n; i++) {
        const s = slots[i];
        if (s && s.img && !s.shown) {
          s.shown = 1;
          if (animReady && !RM) s.t0 = now + Math.min(c++, 10) * 40;
        }
      }
    }

    function step(now: number): boolean {
      const L = cur();
      let act = false;
      for (let i = 0; i < L.n; i++) {
        const ts = sel.indexOf(i) >= 0 ? 1 : 0;
        const th = i === hov ? 1 : 0;
        if (RM) {
          HA[i] = ts;
          HV[i] = th;
        } else {
          const d1 = ts - (HA[i] || 0);
          const d2 = th - (HV[i] || 0);
          if (Math.abs(d1) > 0.02 || Math.abs(d2) > 0.02) {
            HA[i] = (HA[i] || 0) + d1 * 0.3;
            HV[i] = (HV[i] || 0) + d2 * 0.3;
            act = true;
          } else {
            HA[i] = ts;
            HV[i] = th;
          }
        }
        const s = slots[i];
        if (!s || !s.img) continue;
        if (s.zv == null || RM || (drag && i === st.a)) {
          s.zv = s.z;
          s.oxv = s.ox;
          s.oyv = s.oy;
        } else {
          const dz = s.z - s.zv;
          const dx = s.ox - (s.oxv ?? s.ox);
          const dy = s.oy - (s.oyv ?? s.oy);
          if (Math.abs(dz) > 0.001 || Math.abs(dx) > 0.0005 || Math.abs(dy) > 0.0005) {
            s.zv += dz * 0.3;
            s.oxv = (s.oxv ?? s.ox) + dx * 0.3;
            s.oyv = (s.oyv ?? s.oy) + dy * 0.3;
            act = true;
          } else {
            s.zv = s.z;
            s.oxv = s.ox;
            s.oyv = s.oy;
          }
        }
        if (s.t0 && now - s.t0 < POP) act = true;
        if (FL[i] && now - FL[i] < 300) act = true;
      }
      GH = GH.filter((o) => now - o.t0 < 200);
      if (GH.length) act = true;
      return act;
    }

    function frame() {
      raf = 0;
      if (disposed) return;
      const now = performance.now();
      const act = step(now);
      draw(cx, KP, true, cv.width, cv.height, now);
      if (act) kick();
    }

    function kick() {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    }

    const onPointerDownRipple = (e: PointerEvent) => {
      if (RM) return;
      const target = e.target as HTMLElement | null;
      const el = target?.closest?.('.b,.pill,.tc') as HTMLButtonElement | null;
      if (!el || el.disabled) return;
      const r = el.getBoundingClientRect();
      const z = Math.max(r.width, r.height) * 2;
      const d = document.createElement('span');
      d.className = 'rip';
      d.style.cssText = `width:${z}px;height:${z}px;left:${e.clientX - r.left - z / 2}px;top:${
        e.clientY - r.top - z / 2
      }px`;
      el.appendChild(d);
      safeSetTimeout(() => d.remove(), 520);
    };
    root.addEventListener('pointerdown', onPointerDownRipple);

    /* ---- Multi-Select & Copy / Paste ---- */
    let clip: Array<{
      dr: number;
      dc: number;
      img: HTMLImageElement;
      name: string;
      blob: Blob | null;
      photoId?: number | null;
      wedriveFileId?: string | number | null;
      filePath?: string | null;
      mirrorUrl?: string | null;
      sourceUrl?: string | null;
      fullUrl?: string | null;
      photoUrl?: string | null;
      imageUrl?: string | null;
      src?: string | null;
      corsUrl?: string | null;
      thumbUrl?: string | null;
      isPreviewImg?: boolean;
      fileSize?: number;
      z: number;
      ox: number;
      oy: number;
    }> | null = null;

    function delSel() {
      if (!canModify()) return;
      let n = 0;
      sel.forEach((i) => {
        if (sl(i).img) {
          kill(i);
          n++;
        }
      });
      say(n ? `${n} foto dihapus.` : 'Tidak ada foto terpilih.');
      ui();
    }
    $('delsel').onclick = delSel;

    function copySel() {
      const C = cur().cols;
      const ix = sel
        .slice()
        .sort((a, b) => a - b)
        .filter((i) => !!sl(i).img);
      if (!ix.length) {
        say('Pilih foto yang akan disalin.');
        return;
      }
      let mr = 1e9;
      let mc = 1e9;
      ix.forEach((i) => {
        mr = Math.min(mr, Math.floor(i / C));
        mc = Math.min(mc, i % C);
      });
      clip = ix.map((i) => {
        const s = sl(i);
        return {
          dr: Math.floor(i / C) - mr,
          dc: (i % C) - mc,
          img: s.img!,
          name: s.name,
          blob: s.blob,
          photoId: s.photoId,
          wedriveFileId: s.wedriveFileId ?? null,
          filePath: s.filePath ?? null,
          mirrorUrl: s.mirrorUrl ?? null,
          sourceUrl: s.sourceUrl ?? null,
          fullUrl: s.fullUrl ?? s.photoUrl ?? null,
          photoUrl: s.photoUrl,
          imageUrl: s.imageUrl ?? s.photoUrl,
          src: s.src ?? s.photoUrl,
          corsUrl: s.corsUrl,
          thumbUrl: s.thumbUrl,
          isPreviewImg: Boolean(s.isPreviewImg),
          fileSize: s.fileSize,
          z: s.z,
          ox: s.ox,
          oy: s.oy,
        };
      });
      ix.forEach((i) => {
        FL[i] = performance.now();
      });
      kick();
      say(`${ix.length} foto disalin.`);
    }

    function pasteClip() {
      if (!canModify()) {
        say('Mode baca saja. Anda tidak dapat menempel foto di project ini.');
        return;
      }
      if (!clip) {
        say('Belum ada foto yang disalin (Ctrl + C).');
        return;
      }
      const L = cur();
      const C = L.cols;
      const emp: number[] = [];
      for (let i = 0; i < L.n; i++) if (!sl(i).img) emp.push(i);
      if (!emp.length) {
        say('Semua slot sudah terisi.');
        return;
      }
      let tg: number[] | null = null;
      let part = false;
      for (let i = 1; i <= L.n && !tg; i++) {
        const a = (st.a + i) % L.n;
        const ar = Math.floor(a / C);
        const ac = a % C;
        const t: number[] = [];
        let ok = true;
        for (let k = 0; k < clip.length; k++) {
          const r = ar + clip[k].dr;
          const c = ac + clip[k].dc;
          if (r >= L.rows || c >= C || sl(r * C + c).img) {
            ok = false;
            break;
          }
          t.push(r * C + c);
        }
        if (ok) tg = t;
      }
      if (!tg) {
        tg = emp.slice(0, clip.length);
        part = true;
      }
      tg.forEach((ix, k) => {
        const c = clip![k];
        slots[ix] = {
          img: c.img,
          name: c.name,
          blob: c.blob,
          photoId: c.photoId,
          wedriveFileId: c.wedriveFileId ?? null,
          filePath: c.filePath ?? null,
          mirrorUrl: c.mirrorUrl ?? null,
          sourceUrl: c.sourceUrl ?? null,
          fullUrl: c.fullUrl ?? c.photoUrl ?? null,
          photoUrl: c.photoUrl,
          imageUrl: c.imageUrl ?? c.photoUrl,
          src: c.src ?? c.photoUrl,
          corsUrl: c.corsUrl,
          thumbUrl: c.thumbUrl,
          isPreviewImg: Boolean(c.isPreviewImg),
          fileSize: c.fileSize,
          z: c.z,
          ox: c.ox,
          oy: c.oy,
          status: 'filled',
        };
      });
      sel = tg.slice();
      st.a = tg[0];
      say(
        tg.length < clip.length
          ? `${tg.length} dari ${clip.length} foto ditempel (slot kosong tidak cukup).`
          : part
          ? `${clip.length} foto ditempel ke slot kosong berurutan.`
          : `${clip.length} foto ditempel.`
      );
      ui();
    }

    function useAb(i: number) {
      syncAb();
      proj!.active = i;
      ab = proj!.artboards[i];
      slots = ab.slots;
      st.t = ab.t;
      st.s = ab.s;
      st.a = ab.a || 0;
      sel = [st.a];
      HA = [];
      HV = [];
      FL = [];
      GH = [];
      hov = -1;
      slots.forEach((x) => {
        if (x && x.img) x.shown = 1;
      });
    }

    function sig(): string {
      syncAb();
      const a: Array<string | number> = [proj!.name, proj!.dpi, proj!.colorMode, proj!.active];
      proj!.artboards.forEach((b) => {
        a.push(`#${b.id}${b.name}${b.t}${b.s}${b.a}`);
        b.slots.forEach((x) => {
          const sz = x && x.blob ? x.blob.size : x?.fileSize || 0;
          const urlKey = x?.fullUrl || x?.photoUrl || x?.imageUrl || x?.src || '';
          a.push(
            x && (x.img || urlKey)
              ? [
                  x.name,
                  sz,
                  urlKey,
                  Number((x.z ?? 1).toFixed(5)),
                  Number((x.ox ?? 0).toFixed(5)),
                  Number((x.oy ?? 0).toFixed(5)),
                ].join('|')
              : '-'
          );
        });
      });
      return a.join(';');
    }

    function status() {
      if (disposed) return;
      const el = $('svs');
      if (!el || !proj) return;
      if (!canModify()) {
        hasUnsavedChanges = false;
        el.textContent = 'Mode Baca Saja';
        return;
      }
      const curSig = sig();
      const isRemoteClean = proj.isRemotePersisted && savedSig !== null && savedSig === curSig;
      const isLocalClean = !isRemoteClean && localSavedSig !== null && localSavedSig === curSig;
      hasUnsavedChanges = !(isRemoteClean || isLocalClean);
      if (isRemoteClean) {
        dirtyProjects.delete(String(proj.id));
      } else {
        dirtyProjects.set(String(proj.id), proj);
      }
      updateSaveAllButton();
      el.textContent =
        busy ||
        (isRemoteClean
          ? 'Semua perubahan tersimpan'
          : isLocalClean
          ? 'Tersimpan lokal (offline)'
          : !proj.isRemotePersisted && localSavedSig === null
          ? 'Belum tersimpan'
          : 'Ada perubahan belum disimpan');
    }

    function updThumb() {
      if (disposed) return;
      safeClearTimeout(thT);
      thT = safeSetTimeout(() => {
        const d = $('abl').children[proj ? proj.active : -1];
        if (d && proj) thumb(d.firstChild as HTMLCanvasElement, proj.artboards[proj.active]);
      }, 120);
    }

    function afterUi() {
      if (!proj || disposed) return;
      updThumb();
      status();
    }

    function generateCoverThumbnail(targetProj: ProjectData): string | null {
      try {
        const firstAb = targetProj.artboards[0];
        if (!firstAb) return null;
        const p = P[firstAb.t] || P['4R'];
        const w = 360;
        const k = w / p.w;
        const h = Math.max(80, Math.round(p.h * k));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        if (!g) return null;
        const isGrayMode = targetProj.colorMode === 'grayscale';
        draw(g, k, false, w, h, 0, firstAb, isGrayMode);
        const L = layout(p, S[firstAb.s] || S[1]);
        for (let i = 0; i < L.n; i++) {
          const slot = firstAb.slots[i];
          if (!slot || !slot.img) {
            const m = rect(L, i);
            g.fillStyle = '#eef1f7';
            g.fillRect(
              Math.round(m.x * k),
              Math.round(m.y * k),
              Math.round(m.w * k),
              Math.round(m.h * k)
            );
          }
        }
        if (isGrayMode) {
          try {
            gray(g, w, h);
          } catch {
            // Keep canvas filter fallback if cross-origin pixels are tainted
          }
        }
        return c.toDataURL('image/jpeg', 0.82);
      } catch {
        return null;
      }
    }

    function buildSummaryFromProj(targetProj: ProjectData, savedTs: number, serverSummary?: FotoweProjectSummary): FotoweProjectSummary {
      let photoCount = 0;
      let firstPhotoUrl: string | null = null;
      targetProj.artboards.forEach((b) => {
        const L = layout(P[b.t] || P['4R'], S[b.s] || S[1]);
        const limit = Math.max(L.n, b.slots.length);
        for (let idx = 0; idx < limit; idx++) {
          const x = b.slots[idx];
          if (
            x &&
            (x.img ||
              x.mirrorUrl ||
              x.fullUrl ||
              x.photoUrl ||
              x.imageUrl ||
              x.src ||
              x.sourceUrl ||
              x.photoId ||
              x.wedriveFileId)
          ) {
            photoCount++;
            if (!firstPhotoUrl) {
              firstPhotoUrl =
                unwrapFotoweOriginalUrl(
                  x.mirrorUrl || x.fullUrl || x.photoUrl || x.imageUrl || x.src || x.sourceUrl
                ) ||
                x.thumbUrl ||
                (x.photoId ? buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(x.photoId))}`) : null);
            }
          }
        }
      });
      const firstAbOnly = targetProj.artboards[0]
        ? serializeArtboards({ ...targetProj, artboards: [targetProj.artboards[0]] })
        : [];
      const fullSerialized = serializeArtboards(targetProj);
      const rebuiltImages = buildProjectImagesArray(fullSerialized, targetProj.assets || targetProj.images || []);
      const combinedPhotoCount = Math.max(
        photoCount,
        Number(serverSummary?.photo_count ?? serverSummary?.photos ?? 0) || 0,
        rebuiltImages.length > 0 && photoCount === 0 ? rebuiltImages.length : 0
      );
      const colorMode: FotoweColorMode = targetProj.colorMode === 'grayscale' ? 'grayscale' : 'rgb';
      const firstPaper = targetProj.artboards[0]?.t || serverSummary?.paperSize || '4R';
      const resolvedEditors =
        targetProj.sharedEditors && targetProj.sharedEditors.length > 0
          ? targetProj.sharedEditors
          : (targetProj.permissions || [])
              .filter((p) => ['editor', 'admin', 'owner'].includes(String(p.permission || '').toLowerCase()))
              .map((p) => p.user_email || p.user_id || '')
              .filter(Boolean);
      const rawThumb = serverSummary?.thumbnail_url ?? targetProj.thumbnailUrl ?? null;
      const safeThumbUrl =
        rawThumb && rawThumb.startsWith('data:') && firstPhotoUrl
          ? buildFotowePreviewUrl(firstPhotoUrl, 320, 62) || firstPhotoUrl
          : buildFotowePreviewUrl(rawThumb, 320, 62) ?? rawThumb;
      const previewUrl =
        buildFotowePreviewUrl(
          serverSummary?.preview_url ?? safeThumbUrl ?? firstPhotoUrl,
          320,
          62
        ) ?? safeThumbUrl;
      return {
        id: targetProj.id,
        name: targetProj.name,
        dpi: targetProj.dpi,
        color: colorMode,
        colorMode,
        color_mode: colorMode,
        paperSize: firstPaper,
        active: targetProj.active,
        n: targetProj.artboards.length,
        photos: combinedPhotoCount,
        photo_count: combinedPhotoCount,
        images: rebuiltImages,
        assets: targetProj.assets || rebuiltImages,
        thumbnail_url: safeThumbUrl,
        preview_url: previewUrl,
        fallback_preview_url:
          serverSummary?.fallback_preview_url ??
          (firstPhotoUrl ? buildFotowePreviewUrl(firstPhotoUrl, 320, 62) || firstPhotoUrl : null),
        artboards:
          serverSummary?.artboards && serverSummary.artboards.length > 0
            ? serverSummary.artboards.slice(0, 1)
            : firstAbOnly,
        visibility: targetProj.visibility,
        version: serverSummary?.version ?? targetProj.version ?? 1,
        owner_user_id: serverSummary?.owner_user_id ?? targetProj.ownerUserId ?? 0,
        owner_name:
          serverSummary?.owner_name && serverSummary.owner_name !== 'ADMIN'
            ? serverSummary.owner_name
            : targetProj.ownerName || serverSummary?.owner_name || 'ADMIN',
        owner_email: serverSummary?.owner_email ?? targetProj.ownerEmail ?? '',
        is_owner: serverSummary?.is_owner ?? targetProj.isOwner,
        is_admin: serverSummary?.is_admin ?? targetProj.isAdmin,
        is_editor: serverSummary?.is_editor ?? targetProj.isEditor,
        can_edit: serverSummary?.can_edit ?? targetProj.canEdit,
        is_read_only: !(serverSummary?.can_edit ?? targetProj.canEdit),
        can_delete: serverSummary?.can_delete ?? targetProj.canDelete,
        can_manage_permissions: serverSummary?.can_manage_permissions ?? targetProj.canManagePermissions,
        access_role: serverSummary?.access_role ?? targetProj.accessRole,
        shared_editors: serverSummary?.shared_editors ?? resolvedEditors,
        permissions: serverSummary?.permissions ?? targetProj.permissions,
        saved: savedTs,
      };
    }

    function upsertSummary(m: FotoweProjectSummary) {
      const idx = plist.findIndex((x) => String(x.id) === String(m.id));
      if (idx < 0) plist.unshift(m);
      else plist[idx] = { ...plist[idx], ...m };
      plist.sort((a, b) => b.saved - a.saved);
    }

    async function ensureAllSlotsUploaded(targetProj: ProjectData): Promise<void> {
      const uploadsToWait: Array<Promise<void>> = [];
      const inFlightImgUploads = new Map<HTMLImageElement, Promise<void>>();
      const inFlightDataUploads = new Map<string, Promise<void>>();

      for (const b of targetProj.artboards) {
        for (const s of b.slots) {
          if (!s) continue;
          const existingUrl = s.photoUrl || s.imageUrl || s.src || null;
          if (isRemotePhotoUrl(existingUrl)) continue;

          const isDataUrl = typeof existingUrl === 'string' && existingUrl.startsWith('data:image/');
          if (!s.img && !s.blob && !isDataUrl) continue;

          if (s.img && inFlightImgUploads.has(s.img)) {
            uploadsToWait.push(inFlightImgUploads.get(s.img)!);
            continue;
          }
          if (isDataUrl && existingUrl && inFlightDataUploads.has(existingUrl)) {
            uploadsToWait.push(inFlightDataUploads.get(existingUrl)!);
            continue;
          }

          const task = (async () => {
            let uploadBlob: Blob | null = s.blob || null;
            const origBlob = s.blob || null;
            const origImg = s.img || null;
            const origDataUrl = isDataUrl ? existingUrl : null;

            // Compress large raw images or convert base64 data:image/* to JPEG 0.85 so payload stays < 1.5 MB
            if (origImg) {
              const nw = origImg.naturalWidth || origImg.width || 0;
              const nh = origImg.naturalHeight || origImg.height || 0;
              const needsCompression =
                !uploadBlob ||
                Boolean(origDataUrl) ||
                uploadBlob.size > 400 * 1024 ||
                nw > 1600 ||
                nh > 1600;
              if (needsCompression) {
                const compressed = await compressImageToJpegBlob(origImg, 1600, 0.85);
                if (compressed && (!uploadBlob || compressed.size < uploadBlob.size || Boolean(origDataUrl))) {
                  uploadBlob = compressed;
                  s.blob = compressed;
                  s.fileSize = compressed.size;
                }
              }
            } else if (origDataUrl && !uploadBlob) {
              try {
                const fetched = await fetch(origDataUrl);
                uploadBlob = await fetched.blob();
              } catch {
                uploadBlob = null;
              }
            }

            if (!uploadBlob) return;

            const uploadName = (s.name || 'foto.jpg').replace(/\.png$/i, '.jpg');
            const uploaded = await ensureBlobUpload(uploadBlob, uploadName);
            const permanentUrl = uploaded.url || uploaded.file_url || uploaded.cors_url || null;
            s.photoId = uploaded.photo_id || s.photoId || null;
            s.photoUrl = permanentUrl;
            s.imageUrl = permanentUrl;
            s.src = permanentUrl;
            s.corsUrl = uploaded.cors_url || permanentUrl;
            s.thumbUrl = uploaded.thumb_url || permanentUrl;
            s.fileSize = uploaded.file_size || uploadBlob.size;

            applyUploadMetadataToAllMatchingSlots(
              { blob: origBlob || uploadBlob, img: origImg, dataUrl: origDataUrl },
              uploaded,
              targetProj
            );
            if (origBlob && origBlob !== uploadBlob) {
              applyUploadMetadataToAllMatchingSlots({ blob: uploadBlob }, uploaded, targetProj);
            }
          })();

          if (s.img) inFlightImgUploads.set(s.img, task);
          if (isDataUrl && existingUrl) inFlightDataUploads.set(existingUrl, task);
          uploadsToWait.push(task);
        }
      }

      if (uploadsToWait.length > 0) {
        await Promise.all(uploadsToWait);
      }
    }

    function serializeArtboards(targetProj: ProjectData): FotoweArtboardPayload[] {
      return targetProj.artboards.map((b) => {
        const L = layout(P[b.t] || P['4R'], S[b.s] || S[1]);
        const maxSlots = Math.max(L.n, b.slots.length);
        const mappedSlots: FotoweSlotPayload[] = [];
        for (let idx = 0; idx < maxSlots; idx++) {
          const s = b.slots[idx];
          const rawMirror = s ? s.mirrorUrl || null : null;
          const resolvedMirror = unwrapFotoweOriginalUrl(rawMirror) || rawMirror;
          const rawSource = s ? s.sourceUrl || null : null;
          const resolvedSource = unwrapFotoweOriginalUrl(rawSource) || rawSource;
          const rawUrl = s
            ? resolvedMirror || s.fullUrl || s.photoUrl || s.imageUrl || s.src || resolvedSource || null
            : null;
          const resolvedUrl = unwrapFotoweOriginalUrl(rawUrl) || rawUrl;
          const resolvedCors = resolvedMirror || unwrapFotoweOriginalUrl(s?.corsUrl) || s?.corsUrl || resolvedUrl;
          const resolvedThumb = buildFotowePreviewUrl(resolvedUrl, 320, 62) || s?.thumbUrl || resolvedUrl;
          const hasMediaRef = Boolean(
            s && (s.photoId || s.wedriveFileId || resolvedMirror || resolvedUrl || resolvedSource || s.filePath)
          );
          if (s && (s.img || s.status === 'filled') && hasMediaRef) {
            mappedSlots.push({
              slot_index: idx,
              photo_id: s.photoId ?? null,
              wedrive_file_id: s.wedriveFileId ?? null,
              mirror_url: resolvedMirror,
              source_url: resolvedSource || resolvedUrl,
              full_url: resolvedUrl,
              photo_url: resolvedUrl,
              imageUrl: resolvedUrl,
              url: resolvedUrl,
              path: s.filePath ?? null,
              cors_url: resolvedCors,
              thumb_url: resolvedThumb,
              preview_url: resolvedThumb,
              name: s.name || 'foto.jpg',
              file_size: s.fileSize || (s.blob ? s.blob.size : 0),
              z: s.z,
              ox: s.ox,
              oy: s.oy,
              scale: s.z,
              offsetX: s.ox,
              offsetY: s.oy,
              status: 'filled',
            });
          } else {
            mappedSlots.push({
              slot_index: idx,
              photo_id: null,
              wedrive_file_id: null,
              mirror_url: null,
              source_url: null,
              full_url: null,
              photo_url: null,
              url: null,
              path: null,
              cors_url: null,
              thumb_url: null,
              preview_url: null,
              name: '',
              file_size: 0,
              z: 1,
              ox: 0,
              oy: 0,
              status: 'empty',
            });
          }
        }
        return {
          id: b.id,
          name: b.name,
          t: b.t,
          s: b.s,
          a: b.a,
          slots: mappedSlots,
        };
      });
    }

    function getActiveProjectId(target: ProjectData | null): string | number {
      if (!target || !target.isRemotePersisted) return 0;
      if (target === proj) {
        const fromState = normalizeWireProjectId(activeProjectId);
        if (fromState !== 0) return fromState;
      }
      return normalizeWireProjectId(target.id);
    }

    async function buildSavePayload(targetProj: ProjectData): Promise<FotoweSaveProjectPayload> {
      await ensureAllSlotsUploaded(targetProj);
      const coverData = generateCoverThumbnail(targetProj);
      if (coverData) {
        targetProj.thumbnailUrl = coverData;
      }
      const artboardsPayload = serializeArtboards(targetProj);
      const imagesPayload = buildProjectImagesArray(
        artboardsPayload,
        targetProj.assets || targetProj.images || []
      );
      targetProj.images = imagesPayload;
      const photoCountVal = Math.max(
        countFilledPhotosInProj(targetProj),
        imagesPayload.length
      );
      const activeAb = targetProj.artboards[targetProj.active] || targetProj.artboards[0];
      const paperSize = activeAb?.t || '4R';
      const activePaper = P[paperSize] || P['4R'];
      const widthPx = Math.round((activePaper.w * targetProj.dpi) / 25.4);
      const heightPx = Math.round((activePaper.h * targetProj.dpi) / 25.4);
      const colorMode: FotoweColorMode = targetProj.colorMode === 'grayscale' ? 'grayscale' : 'rgb';
      const selectedEditorsFromPerms = (targetProj.permissions || [])
        .filter((p) => ['editor', 'admin', 'owner'].includes(String(p.permission || '').toLowerCase()) && p.user_email)
        .map((p) => p.user_email.toLowerCase());
      const selectedEditors =
        selectedEditorsFromPerms.length > 0
          ? selectedEditorsFromPerms
          : (targetProj.sharedEditors || []).map((v) => String(v).trim().toLowerCase()).filter(Boolean);
      const currentProjectId = getActiveProjectId(targetProj);
      const cu = resolveCurrentUser();
      const canvasJsonString = JSON.stringify({
        paperSize,
        dpi: targetProj.dpi,
        colorMode,
        color_mode: colorMode,
        visibility: targetProj.visibility,
        shared_editors: selectedEditors,
        permissions: targetProj.permissions || [],
        photo_count: photoCountVal,
        images: imagesPayload,
        artboards: artboardsPayload,
      });

      return {
        id: currentProjectId || 0,
        project_id: currentProjectId || 0,
        user_id: cu.id || targetProj.ownerUserId || 0,
        email: cu.email || targetProj.ownerEmail || '',
        owner_user_id: targetProj.ownerUserId || cu.id || 0,
        owner_email: targetProj.ownerEmail || cu.email || '',
        owner_name: targetProj.ownerName || cu.full_name || cu.name || '',
        title: targetProj.name,
        name: targetProj.name,
        explicit_save: true,
        W: widthPx,
        H: heightPx,
        dpi: targetProj.dpi,
        unit: 'mm',
        bg: '#ffffff',
        visibility: targetProj.visibility,
        shared_editors: selectedEditors,
        pp: {
          template: paperSize,
          sizeIndex: activeAb?.s ?? 1,
          photoSize: S[activeAb?.s ?? 1]?.l || '3 × 4 cm',
          activeSlot: activeAb?.a ?? 0,
          color: colorMode,
          colorMode,
          color_mode: colorMode,
          paperSize,
          dpi: targetProj.dpi,
          visibility: targetProj.visibility,
          shared_editors: selectedEditors,
        },
        color: colorMode,
        colorMode,
        color_mode: colorMode,
        paper_size: paperSize,
        paperSize,
        artboard_count: artboardsPayload.length,
        photo_count: photoCountVal,
        canvas_json: canvasJsonString,
        active: targetProj.active,
        thumbnail_url: coverData || targetProj.thumbnailUrl || null,
        artboards: artboardsPayload,
        images: imagesPayload,
        assets: targetProj.assets || imagesPayload,
        permissions: targetProj.permissions || [],
        isRemotePersisted: targetProj.isRemotePersisted,
        isOwner: targetProj.isOwner,
        initialServerPhotoCount: targetProj.initialServerPhotoCount || 0,
      };
    }

    function applySavedProjectResult(
      targetProj: ProjectData,
      prevLocalId: string,
      resSummary: FotoweProjectSummary
    ) {
      const persistedId = String(
        resSummary.id || (targetProj.isRemotePersisted ? targetProj.id : prevLocalId)
      );
      clearOfflineProjectDraft(scopeIdentityRef.current, prevLocalId);
      clearOfflineProjectDraft(scopeIdentityRef.current, persistedId);
      if (prevLocalId && prevLocalId !== persistedId) {
        void deleteProjectFromIndexedDb(scopeIdentityRef.current, prevLocalId);
        plist = plist.filter((item) => String(item.id) !== String(prevLocalId));
        dirtyProjects.delete(prevLocalId);
        targetProj.id = persistedId;
      }
      targetProj.isRemotePersisted = true;
      dirtyProjects.delete(persistedId);

      if (proj === targetProj) {
        activeProjectId = normalizeWireProjectId(persistedId);
        persistLastActiveProjectId(persistedId);
      }

      if (resSummary.visibility === 'private' || resSummary.visibility === 'workspace') {
        targetProj.visibility = resSummary.visibility;
      }
      if (Array.isArray(resSummary.shared_editors)) {
        targetProj.sharedEditors = resSummary.shared_editors;
      }
      if (Array.isArray(resSummary.permissions) && resSummary.permissions.length > 0) {
        targetProj.permissions = resSummary.permissions;
      }
      if (resSummary.thumbnail_url) {
        targetProj.thumbnailUrl = resSummary.thumbnail_url;
      }
      if (typeof resSummary.version === 'number') {
        targetProj.version = resSummary.version;
      }
      targetProj.initialServerPhotoCount = Math.max(
        countFilledPhotosInProj(targetProj),
        Number(resSummary.photo_count ?? resSummary.photos ?? 0) || 0
      );
      const savedTs = resSummary.saved || Date.now();
      targetProj.saved = savedTs;

      const mergedSummary = buildSummaryFromProj(targetProj, savedTs, resSummary);
      upsertSummary(mergedSummary);
    }

    function buildOfflineSnapshot(targetProj: ProjectData): Record<string, any> {
      const artboardsPayload = serializeArtboards(targetProj);
      const imagesPayload = buildProjectImagesArray(
        artboardsPayload,
        targetProj.assets || targetProj.images || []
      );
      const activeAb = targetProj.artboards[targetProj.active] || targetProj.artboards[0];
      const paperSize = activeAb?.t || '4R';
      const colorMode: FotoweColorMode = targetProj.colorMode === 'grayscale' ? 'grayscale' : 'rgb';
      const cu = resolveCurrentUser();
      return {
        id: targetProj.id,
        name: targetProj.name,
        dpi: targetProj.dpi,
        colorMode,
        color_mode: colorMode,
        paperSize,
        paper_size: paperSize,
        active: targetProj.active,
        visibility: targetProj.visibility,
        shared_editors: targetProj.sharedEditors || [],
        permissions: targetProj.permissions || [],
        owner_user_id: targetProj.ownerUserId || cu.id || 0,
        owner_email: targetProj.ownerEmail || cu.email || '',
        owner_name: targetProj.ownerName || cu.full_name || cu.name || 'ADMIN',
        isRemotePersisted: targetProj.isRemotePersisted,
        thumbnail_url: targetProj.thumbnailUrl || null,
        photo_count: Math.max(countFilledPhotosInProj(targetProj), imagesPayload.length),
        images: imagesPayload,
        assets: targetProj.assets || imagesPayload,
        artboards: artboardsPayload,
        saved: Date.now(),
      };
    }

    function saveProject(manual: boolean, opts?: { suppressToast?: boolean }): Promise<boolean> {
      if (!proj || !canModify()) return Promise.resolve(false);
      // Anti data hilang: blokir simpan bila artboards kosong atau semua slot kosong padahal photo_count server > 0
      if (!Array.isArray(proj.artboards) || proj.artboards.length === 0) {
        if (manual && !opts?.suppressToast) {
          toast('Penyimpanan diblokir: artboard project tidak boleh kosong.', 'err');
        }
        return Promise.resolve(false);
      }
      if (
        (proj.initialServerPhotoCount || 0) > 0 &&
        countFilledPhotosInProj(proj) === 0
      ) {
        if (manual && !opts?.suppressToast) {
          toast(
            'Penyimpanan diblokir: semua slot foto kosong sementara project server memiliki foto.',
            'err'
          );
        }
        return Promise.resolve(false);
      }

      if (activeSavePromise) {
        trailingSaveRequested = true;
        return activeSavePromise.then(() => Boolean(proj && proj.isRemotePersisted));
      }

      const targetProj = proj;
      let lastSucceeded = false;
      const runSave = async () => {
        do {
          trailingSaveRequested = false;
          syncAb();
          if (
            !Array.isArray(targetProj.artboards) ||
            targetProj.artboards.length === 0 ||
            ((targetProj.initialServerPhotoCount || 0) > 0 &&
              countFilledPhotosInProj(targetProj) === 0)
          ) {
            lastSucceeded = false;
            continue;
          }
          const prevLocalId = targetProj.id;

          busy = 'Menyimpan ke IndexedDB…';
          setSaveBarLoading(true);
          status();

          // 1. Simpan snapshot ke IndexedDB terlebih dahulu agar aman sebelum sinkron server
          const idbSnapshot = buildOfflineSnapshot(targetProj);
          const savedToIdb = await saveProjectToIndexedDb(scopeIdentityRef.current, idbSnapshot);
          const preSyncSig = sig();

          if (!disposed && proj === targetProj) {
            busy = 'Menyinkronkan…';
            status();
          }

          try {
            const payload = await buildSavePayload(targetProj);
            // Capture signature AFTER uploads/compression settle so permanent URLs match cleanly
            const postUploadSig = sig();
            let syncedSig = postUploadSig;
            const resSummary = await fotoweApi.saveProject(payload, resolveCurrentUser());
            applySavedProjectResult(targetProj, prevLocalId, resSummary);

            // Sinkronkan aset WEDRIVE ke fotowe_project_assets & buat backup di fotowe_project_backups
            const hasBridgeableAssets = payload.artboards.some((bItem) =>
              bItem.slots.some(
                (slItem) =>
                  slItem.status !== 'empty' &&
                  Boolean(slItem.wedrive_file_id || slItem.path || slItem.source_url || slItem.full_url)
              )
            );
            if (hasBridgeableAssets) {
              try {
                const syncRes = await fotoweApi.syncWedriveBridge({
                  projectId: resSummary.id || targetProj.id,
                  projectName: targetProj.name,
                  artboards: payload.artboards,
                  assets: targetProj.assets || targetProj.images,
                  userOverride: resolveCurrentUser(),
                });
                if (!disposed) {
                  const hadNoEditDuringSync = proj === targetProj && sig() === postUploadSig;
                  applySyncedBridgeAssets(targetProj, syncRes);
                  if (hadNoEditDuringSync) {
                    syncedSig = sig();
                  }
                  upsertSummary(buildSummaryFromProj(targetProj, targetProj.saved || Date.now(), resSummary));
                }
              } catch {
                // Jangan menggagalkan Save Project jika mirror bridge sementara offline
              }
            }

            // Perbarui cache IndexedDB dengan ID server yang tersinkron
            void saveProjectToIndexedDb(scopeIdentityRef.current, {
              ...buildOfflineSnapshot(targetProj),
              isRemotePersisted: true,
              synced_at: Date.now(),
            });
            lastSucceeded = true;

            if (!disposed && proj && proj === targetProj) {
              busy = '';
              if (sig() === syncedSig) {
                savedSig = syncedSig;
                localSavedSig = null;
                hasUnsavedChanges = false;
              }
              setSaveBarLoading(false);
              status();
              if (manual && !opts?.suppressToast && !trailingSaveRequested) {
                toast('Tersimpan di IndexedDB & Cloud.');
              }
            }
          } catch (err: any) {
            lastSucceeded = false;
            const savedOfflineFallback = saveOfflineProjectDraft(
              scopeIdentityRef.current,
              targetProj.id,
              idbSnapshot
            );
            const hasLocalSaved = savedToIdb || savedOfflineFallback;

            if (isOfflineOrNetworkError(err) && hasLocalSaved) {
              const offlineSummary = buildSummaryFromProj(
                targetProj,
                idbSnapshot.saved || Date.now()
              );
              upsertSummary(offlineSummary);
              if (!disposed && proj && proj === targetProj) {
                busy = '';
                if (sig() === preSyncSig) {
                  localSavedSig = preSyncSig;
                  hasUnsavedChanges = false;
                }
                setSaveBarLoading(false);
                status();
                if (manual && !opts?.suppressToast && !trailingSaveRequested) {
                  toast('Offline/Timeout: project disimpan di IndexedDB lokal.');
                }
              }
              continue;
            }

            if (hasLocalSaved && !disposed && proj && proj === targetProj && sig() === preSyncSig) {
              localSavedSig = preSyncSig;
            }
            const errMsg = formatFotoweError(
              err,
              'Gagal menyinkronkan ke server. Salinan tersimpan aman di IndexedDB.'
            );
            if (!disposed) {
              busy = '';
              setSaveBarLoading(false);
              status();
              toast(errMsg, 'err');
            }
          }
        } while (trailingSaveRequested && !disposed && proj && proj === targetProj && canModify());
      };

      activeSavePromise = runSave().finally(() => {
        activeSavePromise = null;
        setSaveBarLoading(false);
      });
      return activeSavePromise.then(() => lastSucceeded);
    }

    async function saveAllPendingProjects(): Promise<void> {
      if (disposed || isBatchSaving) return;
      if (activeSavePromise) {
        await activeSavePromise.catch(() => {});
      }

      if (
        proj &&
        canModify() &&
        Array.isArray(proj.artboards) &&
        proj.artboards.length > 0 &&
        !(
          proj.isRemotePersisted &&
          (proj.initialServerPhotoCount || 0) > 0 &&
          countFilledPhotosInProj(proj) === 0
        ) &&
        (!proj.isRemotePersisted || savedSig !== sig())
      ) {
        dirtyProjects.set(String(proj.id), proj);
      }

      const cu = resolveCurrentUser();
      const hasLoggedIn = Boolean(
        (cu?.id && Number(cu.id) > 0) || (cu?.email && cu.email.trim())
      );
      const pendingList = Array.from(dirtyProjects.values()).filter(
        (p) =>
          (hasLoggedIn || p.canEdit || p.isEditor || p.isOwner || p.isAdmin) &&
          Array.isArray(p.artboards) &&
          p.artboards.length > 0 &&
          !((p.initialServerPhotoCount || 0) > 0 && countFilledPhotosInProj(p) === 0)
      );
      isBatchSaving = true;
      setHomeBarLoading(true);
      updateSaveAllButton();

      let savedCount = 0;
      let totalCount = pendingList.length;

      try {
        for (const item of pendingList) {
          if (disposed) break;
          const prevLocalId = item.id;
          try {
            const payload = await buildSavePayload(item);
            const postUploadSig = proj === item ? sig() : null;
            const resSummary = await fotoweApi.saveProject(payload, resolveCurrentUser());
            applySavedProjectResult(item, prevLocalId, resSummary);
            if (proj === item && postUploadSig && sig() === postUploadSig) {
              savedSig = postUploadSig;
              hasUnsavedChanges = false;
              status();
            }
            savedCount++;
          } catch {
            // Keep failed project in dirtyProjects so user can retry without losing changes
          }
        }

        const migRes = await migrateIndexedDbProjects(scopeIdentityRef.current).catch(() => ({
          migratedCount: 0,
          failedCount: 0,
        }));
        savedCount += migRes.migratedCount;
        totalCount += migRes.migratedCount + migRes.failedCount;

        if (!disposed) {
          if (totalCount === 0) {
            toast('Semua project Anda sudah tersimpan.');
          } else {
            toast(
              `${savedCount} dari ${totalCount} project berhasil disimpan.`,
              savedCount < totalCount ? 'err' : ''
            );
          }
          await refreshList({ silent: true });
        }
      } finally {
        isBatchSaving = false;
        setHomeBarLoading(isLoadingList);
        updateSaveAllButton();
      }
    }

    async function hydrateServerDetail(detail: FotoweProjectDetail): Promise<{
      project: ProjectData;
      missingCount: number;
      loadedCount: number;
      hasAnyLoadableMedia: boolean;
    }> {
      // Deduplicate fetching low-res preview photos across all artboards/slots with bounded concurrency
      const fetchPromises = new Map<
        string,
        Promise<{ img: HTMLImageElement; name: string; blob: Blob | null; isPreview: boolean } | null>
      >();
      let missingCount = 0;
      let loadedCount = 0;

      const rawArtboards = Array.isArray(detail.artboards) ? detail.artboards : [];
      const detailAssets: FotoweAssetEntry[] = Array.isArray(detail.assets) ? detail.assets : [];
      const rawDetailImages: FotoweAssetEntry[] = Array.isArray(detail.images) ? detail.images : [];
      const rebuiltImages: FotoweAssetEntry[] =
        rawDetailImages.length > 0
          ? rawDetailImages
          : buildProjectImagesArray(rawArtboards, detailAssets);
      const combinedAssets = detailAssets.length > 0 ? detailAssets : rebuiltImages;
      const projectThumbnailFallback = unwrapFotoweOriginalUrl(
        detail.raw_thumbnail_url ||
          detail.thumbnail_url ||
          detail.preview_url ||
          detail.fallback_preview_url ||
          null
      );

      const findAssetForSlot = (
        abId: string,
        slotIdx: number,
        s: FotoweSlotPayload,
        seqIdx: number
      ): FotoweAssetEntry | null => {
        if (typeof s.im === 'number' && s.im >= 0 && rebuiltImages[s.im]) {
          return rebuiltImages[s.im];
        }
        const matched =
          combinedAssets.find(
            (a) =>
              (a.artboard_id && a.artboard_id === abId && a.slot_index === slotIdx) ||
              (s.wedrive_file_id && a.wedrive_file_id && String(a.wedrive_file_id) === String(s.wedrive_file_id)) ||
              (s.path && a.path && a.path === s.path) ||
              (s.photo_id && a.photo_id && Number(a.photo_id) === Number(s.photo_id))
          ) || null;
        if (matched) return matched;
        if (typeof s.im === 'number' && s.im >= 0 && detailAssets[s.im]) {
          return detailAssets[s.im];
        }
        if (seqIdx >= 0) {
          return (
            detailAssets[seqIdx] ||
            combinedAssets[seqIdx] ||
            detailAssets[slotIdx] ||
            combinedAssets[slotIdx] ||
            null
          );
        }
        return null;
      };

      const resolveAssetUrl = (asset?: FotoweAssetEntry | null): string | null => {
        if (!asset) return null;
        const raw =
          asset.mirror_url ||
          asset.full_url ||
          asset.source_url ||
          asset.url ||
          asset.cors_url ||
          asset.thumb_url ||
          asset.path ||
          null;
        return unwrapFotoweOriginalUrl(raw) || raw;
      };

      const resolveSlotOriginalUrl = (
        s: FotoweSlotPayload,
        assetHint?: FotoweAssetEntry | null,
        allowThumbFallback = false
      ): string | null => {
        const nestedImg =
          s.image && typeof s.image === 'object'
            ? s.image.mirror_url ?? s.image.full_url ?? s.image.source_url ?? s.image.url ?? s.image.src ?? null
            : typeof s.image === 'string'
            ? s.image
            : null;
        // Urutan fallback: slot.url -> data.assets[i].url -> project.thumbnail_url
        const slotDirectUrl =
          s.mirror_url ||
          s.full_url ||
          s.photo_url ||
          s.photoUrl ||
          s.imageUrl ||
          s.image_url ||
          nestedImg ||
          s.url ||
          s.src ||
          s.source_url ||
          s.path ||
          null;
        const candidate =
          slotDirectUrl ||
          resolveAssetUrl(assetHint) ||
          (allowThumbFallback ? projectThumbnailFallback : null);
        return unwrapFotoweOriginalUrl(candidate) || candidate;
      };

      const fetchSlotPreviewMedia = (
        s: FotoweSlotPayload,
        assetHint?: FotoweAssetEntry | null,
        sequentialFallbackUrls: string[] = []
      ): Promise<{ img: HTMLImageElement; name: string; blob: Blob | null; isPreview: boolean } | null> => {
        const origMirrorUrl = unwrapFotoweOriginalUrl(s.mirror_url || assetHint?.mirror_url || null);
        const origSourceUrl = unwrapFotoweOriginalUrl(s.source_url || assetHint?.source_url || null);
        const origFullUrl = resolveSlotOriginalUrl(s, assetHint, true);
        const origCorsUrl =
          origMirrorUrl ||
          unwrapFotoweOriginalUrl(s.cors_url || assetHint?.cors_url) ||
          s.cors_url ||
          origFullUrl;
        const previewSrc =
          buildFotowePreviewUrl(
            origFullUrl ||
              origCorsUrl ||
              s.preview_url ||
              s.thumb_url ||
              assetHint?.thumb_url ||
              (s.photo_id ? buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(s.photo_id))}`) : null),
            320,
            62
          ) ||
          s.preview_url ||
          s.thumb_url ||
          assetHint?.thumb_url ||
          projectThumbnailFallback ||
          null;

        const fallbackSig = sequentialFallbackUrls.join('|');
        const cacheKey = `${
          previewSrc
            ? `prev:${previewSrc}`
            : origMirrorUrl
            ? `mir:${origMirrorUrl}`
            : origFullUrl
            ? `url:${origFullUrl}`
            : s.photo_id
            ? `id:${s.photo_id}`
            : s.wedrive_file_id
            ? `wd:${s.wedrive_file_id}`
            : ''
        }#fb:${fallbackSig}`;

        let p = fetchPromises.get(cacheKey);
        if (!p) {
          p = (async () => {
            // Tier 1: Ambil preview rendah ter-cache (w=320&q=62) agar proyek ratusan foto cepat tampil
            const previewBlob = await fetchPhotoPreviewBlobCorsSafe({
              previewUrl: previewSrc,
              corsUrl: origCorsUrl,
              photoUrl: origFullUrl,
              photoId: s.photo_id,
              width: 320,
              quality: 62,
            });
            if (previewBlob) {
              const loaded = await load(previewBlob, s.name || assetHint?.name || 'foto.jpg');
              if (loaded) {
                return { img: loaded.img, name: loaded.name, blob: null, isPreview: true };
              }
            }

            // Tier 2: Direct HTMLImageElement preview_cache.php dengan crossOrigin="anonymous"
            const previewCandidates = Array.from(
              new Set([previewSrc, s.thumb_url, assetHint?.thumb_url].filter((u): u is string => Boolean(u && u.trim())))
            );
            for (const candidateUrl of previewCandidates) {
              const corsImg = await loadImageFromRemoteUrl(candidateUrl, 'anonymous');
              if (corsImg) {
                return { img: corsImg, name: s.name || assetHint?.name || 'foto.jpg', blob: null, isPreview: true };
              }
            }
            for (const candidateUrl of previewCandidates) {
              const plainImg = await loadImageFromRemoteUrl(candidateUrl, null);
              if (plainImg) {
                return { img: plainImg, name: s.name || assetHint?.name || 'foto.jpg', blob: null, isPreview: true };
              }
            }

            // Tier 3: Fallback ke file mirror / asli jika preview_cache gagal
            const origBlob = await fetchPhotoBlobCorsSafe({
              mirrorUrl: origMirrorUrl,
              corsUrl: origCorsUrl,
              photoUrl: origFullUrl,
              sourceUrl: origSourceUrl,
              photoId: s.photo_id,
            });
            if (origBlob) {
              const loaded = await load(origBlob, s.name || assetHint?.name || 'foto.jpg');
              if (loaded) {
                return { img: loaded.img, name: loaded.name, blob: null, isPreview: false };
              }
            }

            const origCandidates = Array.from(
              new Set(
                [origMirrorUrl, origFullUrl, origCorsUrl, origSourceUrl, ...sequentialFallbackUrls].filter(
                  (u): u is string => Boolean(u && u.trim())
                )
              )
            );
            for (const candidateUrl of origCandidates) {
              const corsImg = await loadImageFromRemoteUrl(candidateUrl, 'anonymous');
              if (corsImg) {
                return { img: corsImg, name: s.name || assetHint?.name || 'foto.jpg', blob: null, isPreview: false };
              }
            }
            for (const candidateUrl of origCandidates) {
              const plainImg = await loadImageFromRemoteUrl(candidateUrl, null);
              if (plainImg) {
                return { img: plainImg, name: s.name || assetHint?.name || 'foto.jpg', blob: null, isPreview: false };
              }
            }

            return null;
          })();
          fetchPromises.set(cacheKey, p);
        }
        return p;
      };

      const activeAbIdx = Math.max(0, Math.min(rawArtboards.length - 1, Number(detail.active || 0)));

      interface SlotJob {
        abIdx: number;
        slotIdx: number;
        priority: number;
        run: () => Promise<void>;
      }

      const slotResults: Array<Array<{ idx: number; slot: SlotState }>> = rawArtboards.map(() => []);
      const jobs: SlotJob[] = [];
      let needsBridgeSync = false;
      let globalFilledSlotSeq = 0;

      rawArtboards.forEach((b, abIdx) => {
        const abIdStr = String(b.id || `ab_${abIdx + 1}`);
        const rawSlots = Array.isArray(b.slots) ? b.slots : [];
        rawSlots.forEach((q, arrIdx) => {
          const targetIdx =
            typeof q?.slot_index === 'number' && Number.isFinite(q.slot_index) && q.slot_index >= 0
              ? q.slot_index
              : arrIdx;
          const imIdx = typeof q?.im === 'number' && q.im >= 0 ? q.im : null;
          const hasSlotIntent =
            Boolean(q) &&
            q.status !== 'empty' &&
            Boolean(
              q.status === 'filled' ||
                imIdx !== null ||
                q.photo_id ||
                q.wedrive_file_id ||
                q.path ||
                q.name ||
                resolveSlotOriginalUrl(q, null, false)
            );
          const seqIdx = hasSlotIntent ? globalFilledSlotSeq++ : -1;
          const assetHint = q ? findAssetForSlot(abIdStr, targetIdx, q, seqIdx) : null;
          const slotOrigUrl = q ? resolveSlotOriginalUrl(q, assetHint, hasSlotIntent) : null;
          const slotMirrorUrl = q ? (unwrapFotoweOriginalUrl(q.mirror_url || assetHint?.mirror_url || null) || null) : null;
          const slotSourceUrl = q ? (unwrapFotoweOriginalUrl(q.source_url || assetHint?.source_url || slotOrigUrl) || slotOrigUrl) : null;
          const resolvedPhotoId = q?.photo_id ?? assetHint?.photo_id ?? null;
          const resolvedWedriveId = q?.wedrive_file_id ?? assetHint?.wedrive_file_id ?? null;
          const resolvedPath = q?.path ?? assetHint?.path ?? null;
          const hasMediaRef = Boolean(
            q &&
              q.status !== 'empty' &&
              (resolvedPhotoId || resolvedWedriveId || resolvedPath || slotMirrorUrl || slotOrigUrl || hasSlotIntent)
          );

          const sequentialFallbacks = Array.from(
            new Set(
              [
                resolveAssetUrl(assetHint),
                seqIdx >= 0 ? resolveAssetUrl(detailAssets[seqIdx]) : null,
                resolveAssetUrl(detailAssets[targetIdx]),
                projectThumbnailFallback,
                detail.thumbnail_url || null,
              ].filter((u): u is string => Boolean(u && u.trim()))
            )
          );

          if (hasMediaRef && q) {
            if ((resolvedWedriveId || resolvedPath || slotSourceUrl) && !slotMirrorUrl) {
              needsBridgeSync = true;
            }
            const rawZ = q.z ?? q.zoom ?? q.scale;
            const zVal = typeof rawZ === 'number' ? rawZ : Number(rawZ ?? 1) || 1;
            const rawOx = q.ox ?? q.offset_x ?? q.offsetX;
            const oxVal = typeof rawOx === 'number' ? rawOx : Number(rawOx ?? 0) || 0;
            const rawOy = q.oy ?? q.offset_y ?? q.offsetY;
            const oyVal = typeof rawOy === 'number' ? rawOy : Number(rawOy ?? 0) || 0;
            const slotCorsUrl = slotMirrorUrl || unwrapFotoweOriginalUrl(q.cors_url || assetHint?.cors_url) || slotOrigUrl;
            const slotPreviewUrl =
              buildFotowePreviewUrl(
                slotOrigUrl ||
                  slotCorsUrl ||
                  q.preview_url ||
                  q.thumb_url ||
                  assetHint?.thumb_url ||
                  projectThumbnailFallback ||
                  (resolvedPhotoId ? buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(resolvedPhotoId))}`) : null),
                320,
                62
              ) ??
              q.thumb_url ??
              assetHint?.thumb_url ??
              projectThumbnailFallback ??
              slotOrigUrl;

            jobs.push({
              abIdx,
              slotIdx: targetIdx,
              priority: abIdx === activeAbIdx ? 0 : 1,
              run: async () => {
                const media = await fetchSlotPreviewMedia(q, assetHint, sequentialFallbacks);
                if (media) {
                  loadedCount++;
                  slotResults[abIdx].push({
                    idx: targetIdx,
                    slot: {
                      img: media.img,
                      name: q.name || assetHint?.name || media.name || 'foto.jpg',
                      blob: null,
                      photoId: resolvedPhotoId,
                      wedriveFileId: resolvedWedriveId,
                      filePath: resolvedPath,
                      mirrorUrl: slotMirrorUrl,
                      sourceUrl: slotSourceUrl,
                      fullUrl: slotOrigUrl,
                      photoUrl: slotOrigUrl,
                      imageUrl: slotOrigUrl,
                      src: slotOrigUrl,
                      corsUrl: slotCorsUrl,
                      thumbUrl: slotPreviewUrl,
                      isPreviewImg: media.isPreview,
                      fileSize: q.file_size || assetHint?.file_size || 0,
                      z: zVal,
                      ox: oxVal,
                      oy: oyVal,
                      status: 'filled',
                    },
                  });
                } else {
                  missingCount++;
                  slotResults[abIdx].push({
                    idx: targetIdx,
                    slot: {
                      img: null,
                      name: q.name || assetHint?.name || 'foto.jpg',
                      blob: null,
                      photoId: resolvedPhotoId,
                      wedriveFileId: resolvedWedriveId,
                      filePath: resolvedPath,
                      mirrorUrl: slotMirrorUrl,
                      sourceUrl: slotSourceUrl,
                      fullUrl: slotOrigUrl,
                      photoUrl: slotOrigUrl,
                      imageUrl: slotOrigUrl,
                      src: slotOrigUrl,
                      corsUrl: slotCorsUrl,
                      thumbUrl: slotPreviewUrl,
                      isPreviewImg: false,
                      fileSize: q.file_size || assetHint?.file_size || 0,
                      z: zVal,
                      ox: oxVal,
                      oy: oyVal,
                      status: 'filled',
                    },
                  });
                }
              },
            });
          } else {
            slotResults[abIdx].push({ idx: targetIdx, slot: blank() });
          }
        });
      });

      // Prioritaskan artboard aktif agar editor langsung terbuka cepat, dengan maks 6 koneksi paralel
      jobs.sort((a, b) => a.priority - b.priority || a.abIdx - b.abIdx || a.slotIdx - b.slotIdx);
      const concurrency = Math.min(6, jobs.length);
      let cursor = 0;
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (cursor < jobs.length) {
            const job = jobs[cursor++];
            await job.run();
          }
        })
      );

      // Verifikasi thumbnail_url/assets/images bila semua slot gagal, agar error tidak muncul selama minimal 1 URL bisa dimuat
      let hasAnyLoadableMedia = loadedCount > 0;
      if (!hasAnyLoadableMedia) {
        const fallbackProbeUrls = Array.from(
          new Set(
            [
              projectThumbnailFallback,
              detail.thumbnail_url || null,
              ...combinedAssets.slice(0, 3).map((a) => resolveAssetUrl(a)),
              ...rebuiltImages.slice(0, 3).map((a) => resolveAssetUrl(a)),
            ].filter((u): u is string => Boolean(u && u.trim()))
          )
        );
        for (const probeUrl of fallbackProbeUrls) {
          const probeImg =
            (await loadImageFromRemoteUrl(probeUrl, 'anonymous')) ||
            (await loadImageFromRemoteUrl(probeUrl, null));
          if (probeImg) {
            hasAnyLoadableMedia = true;
            break;
          }
        }
      }

      const hydratedArtboards: Artboard[] = rawArtboards.map((b, abIdx) => {
        const tpl = P[b.t] ? b.t : '4R';
        const szIdx = S[b.s] ? b.s : 1;
        const resolvedEntries = slotResults[abIdx] || [];
        const maxIdx = resolvedEntries.reduce((mx, entry) => Math.max(mx, entry.idx), -1);
        const hydratedSlots: SlotState[] = [];
        for (let i = 0; i <= maxIdx; i++) {
          hydratedSlots[i] = blank();
        }
        resolvedEntries.forEach((entry) => {
          hydratedSlots[entry.idx] = entry.slot;
        });

        return {
          id: b.id || `ab_${abIdx + 1}`,
          name: b.name || `Artboard ${abIdx + 1}`,
          t: tpl,
          s: szIdx,
          a: typeof b.a === 'number' ? b.a : 0,
          slots: hydratedSlots,
        };
      });

      // Jangan pernah membuat "Artboard 1" kosong bila respons server valid tidak memiliki artboard lengkap
      if (!hydratedArtboards.length) {
        throw new Error(
          'Data artboard project tidak ditemukan dari server sehingga pembukaan dibatalkan demi keamanan data.'
        );
      }

      const resolvedColorMode: FotoweColorMode =
        normalizeColorModeValue(
          detail.color_mode ?? detail.colorMode ?? detail.canvas_json?.colorMode ?? detail.color
        ) || 'rgb';

      const access = resolveProjectAccess(detail, resolveCurrentUser());
      const hydratedProj: ProjectData = {
        id: detail.id,
        name: detail.name,
        dpi: detail.dpi || 300,
        colorMode: resolvedColorMode,
        active: Math.max(0, Math.min(hydratedArtboards.length - 1, Number(detail.active || 0))),
        saved: detail.saved,
        ownerUserId: detail.owner_user_id,
        ownerName: detail.owner_name,
        ownerEmail: detail.owner_email,
        isOwner: access.isOwner,
        isAdmin: access.isAdmin,
        isEditor: access.isEditor,
        canEdit: access.canEdit,
        isReadOnly: !access.canEdit,
        canDelete: access.canDelete,
        canManagePermissions: access.canManagePermissions,
        accessRole: access.accessRole,
        visibility: detail.visibility === 'private' ? 'private' : 'workspace',
        version: detail.version || 1,
        thumbnailUrl: detail.thumbnail_url || null,
        sharedEditors: access.sharedEditors,
        permissions:
          access.permissions.length > 0
            ? access.permissions
            : Array.isArray(detail.permissions)
            ? detail.permissions
            : [],
        assets: combinedAssets,
        images: rebuiltImages,
        initialServerPhotoCount: Math.max(detail.photo_count || 0, detail.photos || 0, rebuiltImages.length),
        artboards: hydratedArtboards,
        isRemotePersisted: true,
      };

      // Jika ada foto WEDRIVE yang belum punya mirror_url, sinkronkan ke fotowe_project_assets & backup di background
      if (
        needsBridgeSync &&
        !String(detail.id).startsWith('ftw_') &&
        hydratedProj.artboards.length > 0 &&
        countFilledPhotosInProj(hydratedProj) > 0
      ) {
        void fotoweApi
          .syncWedriveBridge({
            projectId: detail.id,
            projectName: detail.name,
            artboards: serializeArtboards(hydratedProj),
            assets: combinedAssets,
            userOverride: resolveCurrentUser(),
          })
          .then((syncRes) => {
            if (!disposed) {
              applySyncedBridgeAssets(hydratedProj, syncRes);
            }
          })
          .catch(() => {
            // Non-blocking background sync
          });
      }

      return {
        missingCount,
        loadedCount,
        hasAnyLoadableMedia,
        project: hydratedProj,
      };
    }

    async function mergeWithOfflineDrafts(
      baseList: FotoweProjectSummary[]
    ): Promise<FotoweProjectSummary[]> {
      const cu = resolveCurrentUser();
      const [idbProjects, lsDrafts] = await Promise.all([
        listProjectsFromIndexedDb(scopeIdentityRef.current, cu).catch(() => []),
        Promise.resolve(listOfflineProjectDrafts(scopeIdentityRef.current)),
      ]);
      const merged = new Map<string, FotoweProjectSummary>();
      baseList.forEach((item) => {
        if (item && item.id) merged.set(String(item.id), item);
      });
      // IndexedDB menambah/memulihkan project saat offline tanpa menimpa metadata owner/thumbnail server yang sudah ada
      idbProjects.forEach((draft) => {
        if (!draft || !draft.id) return;
        const key = String(draft.id);
        if (!merged.has(key)) {
          merged.set(key, draft);
        }
      });
      lsDrafts.forEach((draft) => {
        if (!draft || !draft.id) return;
        const key = String(draft.id);
        const existing = merged.get(key);
        if (!existing) {
          merged.set(key, draft);
        } else if (draft.saved > existing.saved) {
          merged.set(key, {
            ...draft,
            owner_name: existing.owner_name || draft.owner_name,
            owner_email: existing.owner_email || draft.owner_email,
            owner_user_id: existing.owner_user_id || draft.owner_user_id,
          });
        }
      });
      return Array.from(merged.values()).sort((a, b) => b.saved - a.saved);
    }

    async function loadLocalDetailFallback(id: string): Promise<FotoweProjectDetail | null> {
      const cu = resolveCurrentUser();
      const idbDetail = await getProjectFromIndexedDb(scopeIdentityRef.current, id, cu).catch(
        () => null
      );
      if (idbDetail) return idbDetail;
      return getOfflineProjectDraft(scopeIdentityRef.current, id);
    }

    async function openProject(id: string): Promise<void> {
      if (activeSavePromise) {
        await activeSavePromise.catch(() => {});
      }

      setHomeBarLoading(true);
      toast('Membuka project…');
      try {
        let detail: FotoweProjectDetail | null = null;
        let openedFromOffline = false;

        if (String(id).startsWith('ftw_')) {
          const localOnlyDraft = await loadLocalDetailFallback(id);
          if (localOnlyDraft) {
            detail = localOnlyDraft;
            openedFromOffline = true;
          }
        }

        if (!detail) {
          try {
            detail = await fotoweApi.getProjectDetail(id, resolveCurrentUser());
          } catch (err: any) {
            if (isOfflineOrNetworkError(err)) {
              const fallbackDraft = await loadLocalDetailFallback(id);
              if (fallbackDraft) {
                detail = fallbackDraft;
                openedFromOffline = true;
              } else {
                throw err;
              }
            } else {
              throw err;
            }
          }
        }

        if (disposed || !detail) return;
        const {
          project: hydrated,
          missingCount,
          loadedCount,
          hasAnyLoadableMedia,
        } = await hydrateServerDetail(detail);
        if (disposed) return;

        const dbProjectId = String(hydrated.id || id);
        hydrated.id = dbProjectId;
        hydrated.isRemotePersisted = !openedFromOffline && !dbProjectId.startsWith('ftw_');

        ab = null;
        proj = hydrated;
        activeProjectId = hydrated.isRemotePersisted ? normalizeWireProjectId(dbProjectId) : 0;
        persistLastActiveProjectId(dbProjectId);
        useAb(Math.max(0, Math.min(hydrated.artboards.length - 1, hydrated.active || 0)));

        if (parseFotoweHash().isEditor) route();
        else window.location.hash = 'editor';

        $('editor').classList.toggle('gray', hydrated.colorMode === 'grayscale');
        setup();
        ui();
        renderStrip();
        frame();

        // Set baseline savedSig AFTER initial setup/clamp/frame so status immediately reads saved
        if (openedFromOffline) {
          savedSig = null;
          localSavedSig = sig();
        } else {
          savedSig = sig();
          localSavedSig = null;
        }
        hasUnsavedChanges = false;
        status();
        kick();

        if (openedFromOffline) {
          toast('Project dibuka dari IndexedDB lokal.');
        } else if (missingCount > 0 && loadedCount === 0 && !hasAnyLoadableMedia) {
          toast(`${missingCount} foto pada project ini tidak dapat dimuat dari server.`, 'err');
        } else if (!canModify()) {
          toast('Mode baca saja: Anda dapat melihat, export PNG/ZIP, dan mencetak project ini.');
        } else {
          toast('Project berhasil dibuka.');
        }
      } catch (err: any) {
        if (!disposed) {
          toast(
            formatFotoweError(err, 'Project tidak dapat dibuka dari server. Silakan coba lagi.'),
            'err'
          );
        }
      } finally {
        setHomeBarLoading(isLoadingList);
      }
    }

    async function refreshList(opts?: { silent?: boolean }): Promise<void> {
      if (disposed || isRefreshingList) return;
      isRefreshingList = true;
      const silent = Boolean(opts?.silent);
      if (!silent) {
        isLoadingList = true;
        listError = '';
        renderProjects();
      }
      try {
        const list = await fotoweApi.listProjects(resolveCurrentUser());
        if (disposed) return;
        plist = await mergeWithOfflineDrafts(list);
        if (disposed) return;
        isLoadingList = false;
        listError = '';
      } catch (err: any) {
        if (disposed) return;
        isLoadingList = false;
        plist = await mergeWithOfflineDrafts(plist);
        if (disposed) return;
        listError = plist.length
          ? ''
          : formatFotoweError(
              err,
              'Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.'
            );
      } finally {
        isRefreshingList = false;
        if (!disposed) renderProjects();
      }
    }

    function renderProjects() {
      if (disposed) return;
      const sec = $('pj');
      const g = $('pl');
      const stateEl = $('pjState');
      g.innerHTML = '';
      sec.hidden = false;
      setHomeBarLoading(isLoadingList);

      const visibleProjects = plist.filter((p) => !isEmptyUntitledProject(p));

      if (isLoadingList && !visibleProjects.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box';
        stateEl.innerHTML = '<span>Memuat daftar project tersimpan dari server…</span>';
        return;
      }

      if (listError && !visibleProjects.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box is-error';
        stateEl.innerHTML = '';
        const msgSpan = document.createElement('span');
        msgSpan.textContent = listError;
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'b';
        retryBtn.textContent = 'Coba Lagi';
        retryBtn.onclick = () => refreshList({ silent: false });
        stateEl.appendChild(msgSpan);
        stateEl.appendChild(retryBtn);
        return;
      }

      if (!visibleProjects.length && !plist.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box';
        stateEl.innerHTML = '<span>Belum ada project tersimpan di workspace</span>';
        return;
      }

      if (listError) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box is-error';
        stateEl.innerHTML = '';
        const msgSpan = document.createElement('span');
        msgSpan.textContent = `Gagal menyegarkan: ${listError}`;
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'b';
        retryBtn.textContent = 'Coba Lagi';
        retryBtn.onclick = () => refreshList({ silent: false });
        stateEl.appendChild(msgSpan);
        stateEl.appendChild(retryBtn);
      } else {
        stateEl.hidden = true;
        stateEl.className = 'td';
        stateEl.innerHTML = '';
      }

      function resolveSlotPreviewUrl(slot: FotoweSlotPayload | undefined): string {
        if (!slot) return '';
        const imgField = slot.image;
        const imgObjUrl =
          typeof imgField === 'string'
            ? imgField
            : imgField && typeof imgField === 'object'
            ? imgField.url || imgField.src || ''
            : '';
        const candidate =
          slot.preview_url ||
          slot.thumb_url ||
          slot.mirror_url ||
          slot.full_url ||
          slot.photo_url ||
          slot.photoUrl ||
          slot.imageUrl ||
          slot.image_url ||
          imgObjUrl ||
          slot.url ||
          slot.src ||
          slot.source_url ||
          slot.cors_url ||
          (slot.photo_id ? buildApiUrl(`/fotowe/file.php?id=${encodeURIComponent(String(slot.photo_id))}`) : '') ||
          '';
        const clean = typeof candidate === 'string' ? candidate.trim() : '';
        if (!clean) return '';
        return buildFotowePreviewUrl(clean, 320, 62) || clean;
      }

      function renderProjectCardThumbnail(illEl: HTMLElement, r: FotoweProjectSummary) {
        const isGray = normalizeColorModeValue(r.color_mode ?? r.colorMode ?? r.color) === 'grayscale';

        const mountMiniSheetFallback = () => {
          illEl.innerHTML = '';
          const firstAb =
            (Array.isArray(r.artboards) && r.artboards[0]) ||
            (Array.isArray(r.canvas_json?.artboards) && r.canvas_json.artboards[0]) ||
            null;
          const tplCandidate = String(
            firstAb?.t || firstAb?.template || r.paperSize || r.canvas_json?.paperSize || '4R'
          ).toUpperCase();
          const paperSpec = P[tplCandidate] || P['4R'];
          const rawSz = Number(firstAb?.s ?? firstAb?.size_index ?? 1);
          const sizeSpec = S[Number.isFinite(rawSz) && S[rawSz] ? rawSz : 1] || S[1];
          const L = layout(paperSpec, sizeSpec);
          const cols = Math.max(1, L.cols || 2);
          const rows = Math.max(1, L.rows || 2);
          const totalSlots = Math.max(1, cols * rows);

          const sheet = document.createElement('div');
          sheet.className = 'mini-paper-sheet';
          sheet.style.aspectRatio = `${paperSpec.w} / ${paperSpec.h}`;
          if (isGray) {
            sheet.style.filter = 'grayscale(100%)';
          }

          const gridEl = document.createElement('div');
          gridEl.className = 'mini-paper-grid';
          gridEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
          gridEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;

          const slotsArr = Array.isArray(firstAb?.slots) ? firstAb.slots : [];
          for (let idx = 0; idx < totalSlots; idx++) {
            const slotEl = document.createElement('div');
            slotEl.className = 'mini-paper-slot';
            const slotData = slotsArr[idx];
            const fallbackRaw = idx === 0 && r.fallback_preview_url ? r.fallback_preview_url : '';
            const fallbackPreview = fallbackRaw ? buildFotowePreviewUrl(fallbackRaw, 320, 62) || fallbackRaw : '';
            const slotUrl = resolveSlotPreviewUrl(slotData) || fallbackPreview;
            if (slotUrl) {
              slotEl.classList.add('is-filled');
              const slotImg = document.createElement('img');
              slotImg.className = 'mini-paper-slot-img';
              slotImg.loading = 'lazy';
              slotImg.decoding = 'async';
              slotImg.alt = '';
              slotImg.crossOrigin = 'anonymous';
              let retriedPlain = false;
              slotImg.onerror = () => {
                if (!retriedPlain) {
                  retriedPlain = true;
                  slotImg.removeAttribute('crossorigin');
                  slotImg.src = slotUrl;
                  return;
                }
                slotImg.remove();
                slotEl.classList.remove('is-filled');
              };
              slotImg.src = slotUrl;
              slotEl.appendChild(slotImg);
            }
            gridEl.appendChild(slotEl);
          }

          sheet.appendChild(gridEl);
          illEl.appendChild(sheet);
        };

        const rawThumb =
          (typeof r.preview_url === 'string' && r.preview_url.trim()) ||
          (typeof r.thumbnail_url === 'string' && r.thumbnail_url.trim()) ||
          '';
        const thumbSrc = rawThumb ? buildFotowePreviewUrl(rawThumb, 320, 62) || rawThumb : '';
        if (thumbSrc) {
          const img = document.createElement('img');
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = r.name || 'Preview Project';
          img.style.objectFit = 'contain';
          img.crossOrigin = 'anonymous';
          if (isGray) {
            img.style.filter = 'grayscale(100%)';
          }
          let retriedPlain = false;
          let fellBack = false;
          const triggerFallback = () => {
            if (fellBack) return;
            fellBack = true;
            mountMiniSheetFallback();
          };
          img.onerror = () => {
            if (!retriedPlain) {
              retriedPlain = true;
              img.removeAttribute('crossorigin');
              img.src = thumbSrc;
              return;
            }
            triggerFallback();
          };
          img.onload = () => {
            if (img.naturalWidth === 0) triggerFallback();
          };
          img.src = thumbSrc;
          illEl.appendChild(img);
          if (img.complete && img.naturalWidth === 0) {
            triggerFallback();
          }
        } else {
          mountMiniSheetFallback();
        }
      }

      visibleProjects.forEach((r) => {
        const d = document.createElement('div');
        d.className = 'tc pjc';
        d.tabIndex = 0;

        d.innerHTML =
          (r.can_delete
            ? '<button type="button" class="b pd" title="Hapus project" aria-label="Hapus project">✕</button>'
            : '') +
          '<div class="ill"></div>' +
          '<div class="tn"></div><div class="td"></div><div class="tf"><span></span><span class="go">Buka →</span></div>';

        const illEl = d.querySelector('.ill') as HTMLElement | null;
        if (illEl) {
          renderProjectCardThumbnail(illEl, r);
        }

        d.querySelector('.tn')!.textContent = r.name;
        const displayPhotoCount = r.photo_count ?? r.photos ?? 0;
        d.querySelector('.td')!.textContent =
          `${r.n} artboard · ${displayPhotoCount} foto · Oleh ${r.owner_name || r.owner_email || 'ADMIN'}`;
        const cardColorLabel =
          (r.color_mode || r.colorMode) === 'grayscale' ? 'GRAYSCALE' : 'RGB';
        d.querySelector('.tf span')!.textContent =
          `${r.dpi || 300} DPI · ${cardColorLabel} · ${roleLabel(r)}`;

        d.onclick = () => openProject(r.id);
        d.onkeydown = (e) => {
          if (e.key === 'Enter' && e.target === d) openProject(r.id);
        };

        const delBtn = d.querySelector('.pd') as HTMLButtonElement | null;
        if (delBtn) {
          delBtn.onclick = (e) => {
            e.stopPropagation();
            modal({
              title: 'Hapus project?',
              sub: `“${r.name}” beserta semua artboard dan fotonya akan dihapus permanen dari server workspace.`,
              okLabel: 'Hapus',
              ok: () => {
                if (String(r.id).startsWith('ftw_')) {
                  clearOfflineProjectDraft(scopeIdentityRef.current, r.id);
                  void deleteProjectFromIndexedDb(scopeIdentityRef.current, r.id);
                  dirtyProjects.delete(String(r.id));
                  plist = plist.filter((x) => String(x.id) !== String(r.id));
                  if (proj && String(proj.id) === String(r.id)) {
                    proj = null;
                    activeProjectId = 0;
                    ab = null;
                    savedSig = null;
                    localSavedSig = null;
                  }
                  renderProjects();
                  toast('Project lokal berhasil dihapus.');
                  return;
                }
                setHomeBarLoading(true);
                fotoweApi
                  .deleteProject(r.id)
                  .then(() => {
                    if (disposed) return;
                    clearOfflineProjectDraft(scopeIdentityRef.current, r.id);
                    void deleteProjectFromIndexedDb(scopeIdentityRef.current, r.id);
                    dirtyProjects.delete(String(r.id));
                    plist = plist.filter((x) => String(x.id) !== String(r.id));
                    if (proj && String(proj.id) === String(r.id)) {
                      proj = null;
                      activeProjectId = 0;
                      ab = null;
                      savedSig = null;
                      localSavedSig = null;
                    }
                    renderProjects();
                    toast('Project berhasil dihapus dari semua perangkat.');
                  })
                  .catch((err: any) => {
                    if (!disposed) {
                      toast(
                        formatFotoweError(err, 'Gagal menghapus project. Silakan coba lagi.'),
                        'err'
                      );
                    }
                  })
                  .finally(() => {
                    setHomeBarLoading(isLoadingList);
                  });
              },
            });
          };
        }
        g.appendChild(d);
      });
    }

    /* ---- Modals ---- */
    interface ModalOpts {
      title: string;
      sub?: string;
      okLabel?: string;
      body?: string;
      onseg?: (ov: HTMLElement, k: string, v: string) => void;
      ok: (ov: HTMLElement) => string | void;
    }

    function seg(k: string, items: Array<[string, string]>, curVal: string): string {
      return (
        `<div class="row seg" data-k="${k}">` +
        items
          .map(
            (it) =>
              `<button type="button" class="b${it[0] === curVal ? ' on' : ''}" data-v="${it[0]}">${it[1]}</button>`
          )
          .join('') +
        '</div>'
      );
    }

    function sv(ov: HTMLElement, k: string): string {
      const b = ov.querySelector<HTMLElement>(`.seg[data-k="${k}"] .on`);
      return (b && b.dataset.v) || '';
    }

    function modal(o: ModalOpts): HTMLElement {
      const ov = document.createElement('div');
      ov.className = 'mo';
      ov.innerHTML =
        '<div class="md" role="dialog" aria-modal="true"><h2></h2><p class="desc" style="margin:4px 0 0"></p><div>' +
        (o.body || '') +
        '</div><div class="err" role="alert"></div><div class="act"><button type="button" class="b" data-x>Batal</button><button type="button" class="pill" data-ok></button></div></div>';
      ov.querySelector('h2')!.textContent = o.title;
      const ds = ov.querySelector('.desc')!;
      if (o.sub) ds.textContent = o.sub;
      else ds.remove();
      ov.querySelector('[data-ok]')!.textContent = o.okLabel || 'OK';

      const close = () => {
        document.removeEventListener('keydown', kd, true);
        modalCleanupFns.delete(forceRemove);
        ov.classList.add('out');
        safeSetTimeout(() => ov.remove(), 170);
      };
      const forceRemove = () => {
        document.removeEventListener('keydown', kd, true);
        ov.remove();
      };
      const submit = () => {
        const r = o.ok(ov);
        if (typeof r === 'string') {
          ov.querySelector('.err')!.textContent = r;
          return;
        }
        close();
      };
      const kd = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        } else if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName === 'INPUT') {
          e.preventDefault();
          submit();
        }
      };

      modalCleanupFns.add(forceRemove);
      document.addEventListener('keydown', kd, true);
      ov.addEventListener('mousedown', (e) => {
        if (e.target === ov) close();
      });
      (ov.querySelector('[data-x]') as HTMLButtonElement).onclick = close;
      (ov.querySelector('[data-ok]') as HTMLButtonElement).onclick = submit;
      ov.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        const b = target?.closest?.('.seg .b') as HTMLElement | null;
        if (!b) return;
        b.parentNode!.querySelectorAll('.b').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        ov.querySelector('.err')!.textContent = '';
        if (o.onseg) o.onseg(ov, (b.parentNode as HTMLElement).dataset.k!, b.dataset.v!);
      });
      root.appendChild(ov);
      const f = ov.querySelector<HTMLElement>('input');
      if (f) f.focus();
      else (ov.querySelector('[data-ok]') as HTMLElement).focus();
      return ov;
    }

    function sizeSeg(curVal: string): string {
      return (
        seg(
          'size',
          Object.keys(P).map((k) => [k, k]),
          curVal
        ) + `<div class="td" id="md" style="margin-top:6px">${P[curVal].d}</div>`
      );
    }

    function sizeHint(ov: HTMLElement, k: string, v: string) {
      if (k === 'size') ov.querySelector('#md')!.textContent = P[v].d;
    }

    function newProject(def: string) {
      modal({
        title: 'Project baru',
        sub: 'Atur nama, ukuran kertas, resolusi, dan mode warna.',
        okLabel: 'Buat Project',
        body:
          '<div class="lbl" style="margin-top:14px">Nama project</div>' +
          '<input type="text" id="mn" maxlength="60" placeholder="mis. Pas Foto Budi" autocomplete="off">' +
          '<div class="lbl">Ukuran template</div>' +
          sizeSeg(def) +
          '<div class="lbl">Resolusi (DPI)</div>' +
          seg(
            'dpi',
            [
              ['150', '150'],
              ['300', '300'],
              ['600', '600'],
              ['c', 'Custom'],
            ],
            '300'
          ) +
          '<input type="number" id="cd" min="72" max="1200" value="300" placeholder="72–1200" style="margin-top:8px" hidden>' +
          '<div class="lbl">Color mode</div>' +
          seg(
            'color',
            [
              ['rgb', 'RGB'],
              ['grayscale', 'Grayscale'],
            ],
            'rgb'
          ),
        onseg: (ov, k, v) => {
          sizeHint(ov, k, v);
          if (k === 'dpi') {
            const c = ov.querySelector<HTMLInputElement>('#cd')!;
            c.hidden = v !== 'c';
            if (v === 'c') c.focus();
          }
        },
        ok: (ov) => {
          const nm = ov.querySelector<HTMLInputElement>('#mn')!.value.trim();
          if (!nm) return 'Nama project wajib diisi.';
          const size = sv(ov, 'size');
          const dv = sv(ov, 'dpi');
          const dpi = dv === 'c' ? Math.round(+ov.querySelector<HTMLInputElement>('#cd')!.value) : +dv;
          if (!(dpi >= 72 && dpi <= 1200)) return 'DPI custom harus antara 72 dan 1200.';
          if (tooBig(size, dpi))
            return 'Resolusi terlalu tinggi untuk ukuran ini (maks. 120 megapiksel).';
          const me = getStoredUser();
          ab = null;
          activeProjectId = 0;
          proj = {
            id: uid(),
            name: nm,
            dpi,
            colorMode: sv(ov, 'color') === 'grayscale' ? 'grayscale' : 'rgb',
            active: 0,
            artboards: [newAb('Artboard 1', size, hsz)],
            ownerUserId: me?.id ? Number(me.id) : undefined,
            ownerName: me?.name || me?.email || 'ADMIN',
            ownerEmail: me?.email || '',
            isOwner: true,
            isEditor: false,
            canEdit: true,
            isReadOnly: false,
            canDelete: true,
            canManagePermissions: true,
            accessRole: 'owner',
            visibility: 'workspace',
            sharedEditors: [],
            permissions: [],
            isRemotePersisted: false,
          };
          dirtyProjects.set(String(proj.id), proj);
          useAb(0);
          savedSig = null;
          localSavedSig = null;
          if (parseFotoweHash().isEditor) route();
          else window.location.hash = 'editor';
        },
      });
    }

    /* ---- Collaborator Permissions Modal ---- */
    async function openShareModal() {
      const cu = resolveCurrentUser();
      const hasLoggedIn = Boolean(
        (cu?.id && Number(cu.id) > 0) || (cu?.email && cu.email.trim())
      );
      if (!proj || (!hasLoggedIn && !proj.canManagePermissions)) {
        say('Silakan masuk akun untuk mengelola izin project.');
        return;
      }
      const targetProj = proj;
      let selectedVisibility: 'workspace' | 'private' =
        targetProj.visibility === 'private' ? 'private' : 'workspace';
      const uidByEmail = new Map<string, number | null>();
      const editorEmails = new Set<string>();
      const editorIds = new Set<string>();

      (targetProj.permissions || []).forEach((p) => {
        const pEmail = String(p.user_email ?? (p as any).email ?? '').trim().toLowerCase();
        const pIdNum = p.user_id != null && Number(p.user_id) > 0 ? Number(p.user_id) : null;
        if (pEmail) {
          uidByEmail.set(pEmail, pIdNum);
        }
        const perm = String(p.permission || '').trim().toLowerCase();
        if (['editor', 'edit', 'admin', 'owner'].includes(perm)) {
          if (pEmail) editorEmails.add(pEmail);
          if (pIdNum) editorIds.add(String(pIdNum));
        }
      });

      (targetProj.sharedEditors || []).forEach((v) => {
        const clean = String(v ?? '').trim().toLowerCase();
        if (!clean) return;
        if (clean.includes('@')) editorEmails.add(clean);
        else editorIds.add(clean);
      });

      const ov = modal({
        title: 'Izin Akses Workspace',
        sub: `Atur anggota tim LaporanWe yang dapat mengedit “${targetProj.name}”.`,
        okLabel: 'Simpan Izin',
        body:
          '<div class="lbl" style="margin-top:14px">Visibilitas Project</div>' +
          seg(
            'vis',
            [
              ['workspace', 'Workspace Tim'],
              ['private', 'Hanya Yang Diizinkan'],
            ],
            selectedVisibility
          ) +
          '<div class="lbl">Anggota Tim LaporanWe</div>' +
          '<div id="permBox" class="perm-list"><div class="td">Memuat daftar anggota tim…</div></div>',
        onseg: (_ov, k, v) => {
          if (k === 'vis') {
            selectedVisibility = v === 'private' ? 'private' : 'workspace';
          }
        },
        ok: (modalOv) => {
          const visFromDom = sv(modalOv, 'vis');
          if (visFromDom === 'private' || visFromDom === 'workspace') {
            selectedVisibility = visFromDom;
          }

          const listEl = modalOv.querySelector('#permBox');
          if (listEl) {
            listEl.querySelectorAll<HTMLButtonElement>('[data-email]').forEach((btn) => {
              const email = (btn.dataset.email || '').toLowerCase();
              const uidAttr = btn.dataset.uid ? Number(btn.dataset.uid) : null;
              if (email && uidAttr) {
                uidByEmail.set(email, uidAttr);
              }
            });
          }

          const selectedEditors = Array.from(editorEmails).filter(Boolean);
          const nextPermissions: FotowePermissionEntry[] = selectedEditors.map((email) => ({
            user_id: uidByEmail.get(email) ?? null,
            user_email: email,
            permission: 'editor',
          }));

          targetProj.visibility = selectedVisibility;
          targetProj.sharedEditors = selectedEditors;
          targetProj.permissions = nextPermissions;

          const currentProjectId = getActiveProjectId(targetProj);
          setSaveBarLoading(true);

          if (!currentProjectId) {
            // Project belum tersimpan ke server: jalankan Save Project terlebih dahulu beserta izin aksesnya
            saveProject(false, { suppressToast: true })
              .then((savedOk) => {
                if (disposed) return;
                if (savedOk && getActiveProjectId(targetProj)) {
                  toast('Izin akses workspace berhasil disimpan');
                }
              })
              .finally(() => {
                setSaveBarLoading(Boolean(activeSavePromise));
              });
            return;
          }

          fotoweApi
            .updatePermissions(
              {
                id: currentProjectId,
                name: targetProj.name,
                explicit_save: true,
                visibility: selectedVisibility,
                shared_editors: selectedEditors,
                permissions: nextPermissions,
              },
              resolveCurrentUser()
            )
            .then((resSummary) => {
              if (disposed) return;
              targetProj.visibility =
                resSummary.visibility === 'private' ? 'private' : 'workspace';
              targetProj.sharedEditors = Array.isArray(resSummary.shared_editors)
                ? resSummary.shared_editors
                : selectedEditors;
              targetProj.permissions =
                Array.isArray(resSummary.permissions) && resSummary.permissions.length > 0
                  ? resSummary.permissions
                  : nextPermissions;
              if (typeof resSummary.version === 'number') {
                targetProj.version = resSummary.version;
              }
              const mergedSummary = buildSummaryFromProj(targetProj, Date.now(), resSummary);
              upsertSummary(mergedSummary);
              renderProjects();
              toast('Izin akses workspace berhasil disimpan');
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(
                  formatFotoweError(err, 'Gagal memperbarui izin akses. Silakan coba lagi.'),
                  'err'
                );
              }
            })
            .finally(() => {
              setSaveBarLoading(Boolean(activeSavePromise));
            });
        },
      });

      try {
        const { members } = await teamService.fetchTeamMembers();
        if (disposed || !ov.isConnected) return;
        const box = ov.querySelector('#permBox');
        if (!box) return;
        const ownerEmailLower = (targetProj.ownerEmail || '').toLowerCase();
        const others = members.filter(
          (m) => Boolean(m.email && m.email.toLowerCase() !== ownerEmailLower)
        );
        if (!others.length) {
          box.innerHTML = '<div class="td">Tidak ada anggota tim lain yang terdaftar.</div>';
          return;
        }
        box.innerHTML = '';
        others.forEach((m) => {
          const emailVal = String(m.email || '').trim();
          const emailLower = emailVal.toLowerCase();
          const memberIdStr = m.id ? String(m.id).trim() : '';
          if (m.id) uidByEmail.set(emailLower, Number(m.id));
          if (memberIdStr && editorIds.has(memberIdStr) && emailLower) {
            editorEmails.add(emailLower);
          }

          const row = document.createElement('div');
          row.className = 'perm-item';
          row.innerHTML =
            '<div class="perm-meta"><div class="perm-name"></div><div class="perm-email"></div></div>' +
            '<button type="button" class="b"></button>';
          row.querySelector('.perm-name')!.textContent = m.name || emailVal;
          row.querySelector('.perm-email')!.textContent = emailVal;
          const btn = row.querySelector('button')!;
          btn.dataset.email = emailLower;
          if (m.id) btn.dataset.uid = String(m.id);

          const renderToggle = () => {
            const active =
              (Boolean(emailLower) && editorEmails.has(emailLower)) ||
              (Boolean(memberIdStr) && editorIds.has(memberIdStr));
            btn.className = 'b' + (active ? ' on' : '');
            btn.textContent = active ? 'Editor ✓' : 'Hanya Lihat';
          };
          renderToggle();
          btn.onclick = () => {
            const currentlyActive =
              (Boolean(emailLower) && editorEmails.has(emailLower)) ||
              (Boolean(memberIdStr) && editorIds.has(memberIdStr));
            if (currentlyActive) {
              if (emailLower) editorEmails.delete(emailLower);
              if (memberIdStr) editorIds.delete(memberIdStr);
            } else {
              if (emailLower) editorEmails.add(emailLower);
              if (memberIdStr) editorIds.add(memberIdStr);
            }
            renderToggle();
          };
          box.appendChild(row);
        });
      } catch {
        const box = ov.querySelector('#permBox');
        if (box) box.innerHTML = '<div class="td">Gagal memuat daftar anggota tim.</div>';
      }
    }

    /* ---- Artboards Strip & Actions ---- */
    function thumb(c: HTMLCanvasElement, a: Artboard) {
      syncAb();
      const p = P[a.t];
      const k = 130 / Math.max(p.w, p.h);
      c.width = Math.round(p.w * k);
      c.height = Math.round(p.h * k);
      draw(c.getContext('2d')!, k, false, c.width, c.height, 0, a, Boolean(proj && proj.colorMode === 'grayscale'));
    }

    function renderStrip() {
      const b = $('abl');
      b.innerHTML = '';
      proj!.artboards.forEach((a, i) => {
        const d = document.createElement('div');
        d.className = 'ab' + (i === proj!.active ? ' on' : '');
        d.title = `${a.name} · ${a.t}`;
        const c = document.createElement('canvas');
        const n = document.createElement('span');
        n.textContent = a.name;
        d.appendChild(c);
        d.appendChild(n);
        thumb(c, a);
        d.onclick = () => {
          if (i !== proj!.active) switchAb(i);
        };
        d.ondblclick = () => {
          if (canModify()) renAb();
        };
        b.appendChild(d);
      });
      $('hd').textContent = `${proj!.name} · ${proj!.artboards.length} artboard`;
      $('hr').textContent = `${proj!.dpi} DPI · ${proj!.colorMode === 'grayscale' ? 'GRAYSCALE' : 'RGB'}`;
      const on = b.children[proj!.active] as HTMLElement | undefined;
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function switchAb(i: number) {
      useAb(i);
      setup();
      ui();
      renderStrip();
    }

    function addAb() {
      if (!canModify()) return;
      modal({
        title: 'Artboard baru',
        okLabel: 'Tambah',
        body:
          '<div class="lbl" style="margin-top:14px">Nama (opsional)</div>' +
          `<input type="text" id="mn" maxlength="60" placeholder="Artboard ${
            proj!.artboards.length + 1
          }" autocomplete="off">` +
          '<div class="lbl">Ukuran template</div>' +
          sizeSeg(ab!.t),
        onseg: sizeHint,
        ok: (ov) => {
          const size = sv(ov, 'size');
          if (tooBig(size, proj!.dpi)) return 'Resolusi project terlalu tinggi untuk ukuran ini.';
          const nm =
            ov.querySelector<HTMLInputElement>('#mn')!.value.trim() ||
            `Artboard ${proj!.artboards.length + 1}`;
          proj!.artboards.push(newAb(nm, size, ab!.s));
          switchAb(proj!.artboards.length - 1);
          toast(`Artboard “${nm}” ditambahkan.`);
        },
      });
    }

    function dupAb() {
      if (!canModify()) return;
      syncAb();
      const c: Artboard = {
        id: 'ab_' + Math.random().toString(36).slice(2, 9),
        name: `${ab!.name} (salinan)`,
        t: ab!.t,
        s: ab!.s,
        a: ab!.a,
        slots: ab!.slots.map((x) =>
          x && x.img
            ? {
                img: x.img,
                name: x.name,
                blob: x.blob,
                photoId: x.photoId,
                wedriveFileId: x.wedriveFileId ?? null,
                filePath: x.filePath ?? null,
                mirrorUrl: x.mirrorUrl ?? null,
                sourceUrl: x.sourceUrl ?? null,
                fullUrl: x.fullUrl ?? x.photoUrl ?? null,
                photoUrl: x.photoUrl,
                imageUrl: x.imageUrl ?? x.photoUrl,
                src: x.src ?? x.photoUrl,
                corsUrl: x.corsUrl,
                thumbUrl: x.thumbUrl,
                isPreviewImg: Boolean(x.isPreviewImg),
                fileSize: x.fileSize,
                z: x.z,
                ox: x.ox,
                oy: x.oy,
                status: 'filled',
              }
            : blank()
        ),
      };
      proj!.artboards.splice(proj!.active + 1, 0, c);
      switchAb(proj!.active + 1);
      toast('Artboard diduplikasi beserta semua foto.');
    }

    function renAb() {
      if (!canModify()) return;
      const m = modal({
        title: 'Ganti nama artboard',
        okLabel: 'Simpan',
        body: '<input type="text" id="mn" maxlength="60" autocomplete="off" style="margin-top:14px">',
        ok: (ov) => {
          const nm = ov.querySelector<HTMLInputElement>('#mn')!.value.trim();
          if (!nm) return 'Nama tidak boleh kosong.';
          ab!.name = nm;
          renderStrip();
          ui();
          saveProject(false, { suppressToast: true }).then((ok) => {
            if (!disposed && ok) {
              toast('Nama artboard diganti.');
            }
          });
        },
      });
      (m.querySelector('#mn') as HTMLInputElement).value = ab!.name;
    }

    function delAb() {
      if (!canModify()) return;
      if (proj!.artboards.length < 2) {
        toast('Project harus memiliki minimal 1 artboard.', 'err');
        return;
      }
      modal({
        title: 'Hapus artboard?',
        sub: `“${ab!.name}” beserta semua foto di dalamnya akan dihapus.`,
        okLabel: 'Hapus',
        ok: () => {
          const i = proj!.active;
          proj!.artboards.splice(i, 1);
          ab = null;
          useAb(Math.min(i, proj!.artboards.length - 1));
          setup();
          ui();
          renderStrip();
          toast('Artboard dihapus.');
        },
      });
    }

    $('abAdd').onclick = addAb;
    $('abDup').onclick = dupAb;
    $('abRen').onclick = renAb;
    $('abDel').onclick = delAb;
    $('sv').onclick = () => saveProject(true);
    const shrButton = $('shr');
    if (shrButton) shrButton.onclick = openShareModal;
    const pjRefreshBtn = $('pjRef');
    if (pjRefreshBtn) pjRefreshBtn.onclick = () => refreshList({ silent: false });
    const pjSaveAllBtn = $('pjSaveAll');
    if (pjSaveAllBtn) pjSaveAllBtn.onclick = () => saveAllPendingProjects();

    function openGalleryModal(mode: 'home' | 'editor') {
      if (disposed) return;
      const activeUser = resolveCurrentUser();
      syncWedriveSession({
        userId: activeUser.id || undefined,
        email: activeUser.email || undefined,
        name: activeUser.full_name || activeUser.name || undefined,
      });
      setGalleryMode(mode);
      setGalleryOpen(true);
    }

    const pjGalleryBtn = $('pjGallery');
    if (pjGalleryBtn) pjGalleryBtn.onclick = () => openGalleryModal('home');

    const pickGalleryBtn = $('pickGallery');
    if (pickGalleryBtn) {
      pickGalleryBtn.onclick = () => {
        if (!canModify()) {
          say('Anda hanya memiliki izin melihat project ini.');
          return;
        }
        openGalleryModal('editor');
      };
    }

    onSelectGalleryPhotoRef.current = async (photo: WedriveSelectedPhoto) => {
      const rawUrl = String(photo?.mirror_url || photo?.url || photo?.source_url || '').trim();
      const fileUrl = unwrapFotoweOriginalUrl(rawUrl) || rawUrl;
      if (disposed || !fileUrl) return;
      if (!proj || !ab || $('editor').hidden) {
        setGalleryOpen(false);
        toast('Buka project atau pilih template terlebih dahulu untuk memasukkan foto dari WEDRIVE.');
        return;
      }
      if (!canModify()) {
        say('Anda hanya memiliki izin melihat project ini.');
        return;
      }
      const L = cur();
      if (!L.n) {
        say('Ukuran foto tidak muat di kertas ini. Pilih ukuran foto yang lebih kecil.');
        return;
      }

      const fileTitle = photo?.title || 'pas-foto.jpg';
      const wedriveFileId = photo?.wedrive_file_id ?? null;
      const filePath = photo?.path ?? null;
      const mirrorTarget = photo?.mirror_url
        ? unwrapFotoweOriginalUrl(photo.mirror_url) || photo.mirror_url
        : null;
      const sourceTarget =
        (photo?.source_url ? unwrapFotoweOriginalUrl(photo.source_url) || photo.source_url : '') ||
        fileUrl;
      const corsTarget =
        mirrorTarget || unwrapFotoweOriginalUrl(photo?.cors_url || fileUrl) || photo?.cors_url || fileUrl;
      const previewUrl = buildFotowePreviewUrl(fileUrl, 320, 62) || photo?.thumb_url || fileUrl;
      let loadedSlotMedia: { img: HTMLImageElement; name: string; blob: Blob } | null = null;
      let loadedAsPreview = false;

      // Muat preview cache 320px/q=62 lebih dahulu agar kanvas instan, simpan full_url asli untuk export 300 DPI
      const previewBlob = await fetchPhotoPreviewBlobCorsSafe({
        previewUrl,
        corsUrl: corsTarget,
        photoUrl: fileUrl,
        width: 320,
        quality: 62,
      });
      if (previewBlob) {
        loadedSlotMedia = await load(previewBlob, fileTitle);
        loadedAsPreview = Boolean(loadedSlotMedia);
      }

      if (!loadedSlotMedia) {
        const previewImgCors = await loadImageFromRemoteUrl(previewUrl, 'anonymous');
        if (previewImgCors) {
          loadedSlotMedia = { img: previewImgCors, name: fileTitle, blob: new Blob([], { type: 'image/jpeg' }) };
          loadedAsPreview = true;
        }
      }

      if (!loadedSlotMedia) {
        const blob = await fetchPhotoBlobCorsSafe({
          mirrorUrl: mirrorTarget,
          corsUrl: corsTarget,
          photoUrl: fileUrl,
          sourceUrl: sourceTarget,
        });
        if (blob) {
          rememberPhotoBlob(fileUrl, blob);
          if (corsTarget) rememberPhotoBlob(corsTarget, blob);
          loadedSlotMedia = await load(blob, fileTitle);
          loadedAsPreview = false;
        }
      }

      if (!loadedSlotMedia) {
        const candidates = Array.from(
          new Set([mirrorTarget, corsTarget, fileUrl, sourceTarget].filter((u): u is string => Boolean(u && u.trim())))
        );
        for (const candidateUrl of candidates) {
          const corsImg = await loadImageFromRemoteUrl(candidateUrl, 'anonymous');
          if (corsImg) {
            loadedSlotMedia = {
              img: corsImg,
              name: fileTitle,
              blob: new Blob([], { type: 'image/jpeg' }),
            };
            loadedAsPreview = false;
            break;
          }
        }
        if (!loadedSlotMedia) {
          for (const candidateUrl of candidates) {
            const plainImg = await loadImageFromRemoteUrl(candidateUrl, null);
            if (plainImg) {
              loadedSlotMedia = {
                img: plainImg,
                name: fileTitle,
                blob: new Blob([], { type: 'image/jpeg' }),
              };
              loadedAsPreview = false;
              break;
            }
          }
        }
      }

      if (disposed) return;
      if (!loadedSlotMedia) {
        throw new Error('Foto dari WEDRIVE gagal dimuat ke kanvas.');
      }

      const targetProj = proj;
      put(st.a, loadedSlotMedia);
      const activeSlot = slots[st.a];
      if (activeSlot) {
        // Remote WEDRIVE file menyimpan wedrive_file_id, url, path, mirrorUrl & sourceUrl
        activeSlot.blob = null;
        activeSlot.wedriveFileId = wedriveFileId;
        activeSlot.filePath = filePath;
        activeSlot.mirrorUrl = mirrorTarget;
        activeSlot.sourceUrl = sourceTarget;
        activeSlot.fullUrl = fileUrl;
        activeSlot.photoUrl = fileUrl;
        activeSlot.imageUrl = fileUrl;
        activeSlot.src = fileUrl;
        activeSlot.corsUrl = corsTarget;
        activeSlot.thumbUrl = previewUrl;
        activeSlot.isPreviewImg = loadedAsPreview;
        if (photo?.file_size) activeSlot.fileSize = photo.file_size;
      }

      say(`Foto dari WEDRIVE dimasukkan ke Slot ${st.a + 1}.`);
      ui();
      renderStrip();
      setGalleryOpen(false);

      // Sinkronkan aset terpilih ke fotowe_project_assets & buat snapshot fotowe_project_backups
      const syncedAb = targetProj.artboards[targetProj.active];
      const serialized = serializeArtboards(targetProj);
      void fotoweApi
        .syncWedriveBridge({
          projectId: targetProj.isRemotePersisted ? targetProj.id : 0,
          projectName: targetProj.name,
          artboards: serialized,
          assets: [
            {
              wedrive_file_id: wedriveFileId,
              artboard_id: syncedAb?.id || null,
              slot_index: st.a,
              mirror_url: mirrorTarget,
              source_url: sourceTarget,
              full_url: fileUrl,
              url: fileUrl,
              cors_url: corsTarget,
              thumb_url: previewUrl,
              path: filePath,
              name: fileTitle,
              file_size: photo?.file_size || 0,
            },
          ],
          userOverride: resolveCurrentUser(),
        })
        .then((syncRes) => {
          if (!disposed) {
            applySyncedBridgeAssets(targetProj, syncRes);
          }
        })
        .catch(() => {
          // Slot tetap menyimpan url + source_url + path + wedrive_file_id secara aman
        });
    };

    /* ---- Internal FOTOWE Sub-Routing (Home <-> Editor / #editor#export) ---- */
    function parseFotoweHash(rawHash = window.location.hash): {
      isEditor: boolean;
      focusExport: boolean;
    } {
      const clean = String(rawHash || '').replace(/^#/, '').toLowerCase();
      const parts = clean.split('#').filter(Boolean);
      return {
        isEditor: parts.includes('editor') || parts.includes('export'),
        focusExport: parts.includes('export'),
      };
    }

    function focusExportPanel() {
      if (disposed) return;
      const panel = $('exportPanel');
      if (!panel) return;
      panel.classList.remove('export-focus');
      void panel.offsetWidth;
      panel.classList.add('export-focus');
      if (typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
      }
      const focusTarget =
        !($('dl') as HTMLButtonElement).disabled
          ? ($('dl') as HTMLButtonElement)
          : !($('dla') as HTMLButtonElement).disabled
          ? ($('dla') as HTMLButtonElement)
          : ($('pr') as HTMLButtonElement);
      if (focusTarget && typeof focusTarget.focus === 'function') {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch {}
      }
      safeSetTimeout(() => {
        if (!disposed) panel.classList.remove('export-focus');
      }, 2200);
    }

    function route() {
      if (disposed) return;
      if (!/^\/aplikasi\/fotowe/i.test(window.location.pathname)) return;
      const { isEditor, focusExport } = parseFotoweHash();
      if (isEditor && proj) {
        if (st.a >= cur().n) st.a = 0;
        swap('editor', 'home');
        $('editor').classList.toggle('gray', proj.colorMode === 'grayscale');
        setup();
        ui();
        renderStrip();
        say('');
        if (focusExport) {
          safeSetTimeout(focusExportPanel, 80);
        }
      } else {
        if (proj) {
          const canQueueProject =
            canModify() &&
            Array.isArray(proj.artboards) &&
            proj.artboards.length > 0 &&
            !(
              proj.isRemotePersisted &&
              (proj.initialServerPhotoCount || 0) > 0 &&
              countFilledPhotosInProj(proj) === 0
            ) &&
            (!proj.isRemotePersisted || savedSig !== sig());
          if (canQueueProject) {
            dirtyProjects.set(String(proj.id), proj);
          }
          refreshList({ silent: true });
        }
        cardAnim = Boolean($('home').hidden);
        swap('home', 'editor');
        $('hd').textContent = 'Studio Pas Foto Digital';
        $('hr').textContent = 'Shared Workspace';
        renderHome();
        renderProjects();
      }
    }

    window.addEventListener('hashchange', route);
    $('lg').onclick = $('bk').onclick = () => {
      window.location.hash = 'home';
    };

    const backBtn = root.querySelector<HTMLAnchorElement>('.back-laporanwe');
    if (backBtn) {
      backBtn.onclick = (e) => {
        e.preventDefault();
        onBackToHubRef.current();
      };
    }

    const onVisibilityChange = () => {
      if (!document.hidden && !$('home').hidden && !root.querySelector('.mo') && !isGalleryOpenRef.current) {
        refreshList({ silent: true });
      }
    };
    const onWindowFocus = () => {
      if (!disposed && !$('home').hidden && !root.querySelector('.mo') && !isGalleryOpenRef.current) {
        refreshList({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);

    const onKeyDown = (e: KeyboardEvent) => {
      if (disposed || isGalleryOpenRef.current || $('editor').hidden || root.querySelector('.mo')) return;
      const t = e.target as HTMLElement | null;
      const tg = t && t.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (t && t.isContentEditable)) {
        return;
      }
      const k = (e.key || '').toLowerCase();
      const m = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
      if (m && k === 's') {
        e.preventDefault();
        if (!e.repeat && canModify()) saveProject(true);
        return;
      }
      if (m && k === 'e') {
        e.preventDefault();
        if (!e.repeat && !($('dl') as HTMLButtonElement).disabled) $('dl').click();
        return;
      }
      if (m && k === 'c') {
        if (window.getSelection && String(window.getSelection())) return;
        e.preventDefault();
        copySel();
        return;
      }
      if (m && k === 'v') {
        e.preventDefault();
        pasteClip();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (k === 'delete' || k === 'backspace')) {
        if (!canModify()) return;
        e.preventDefault();
        delSel();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    /* ---- Boot Sequence ---- */
    const bt = performance.now();
    let bd = false;
    function hideBoot() {
      if (bd || disposed) return;
      bd = true;
      safeSetTimeout(() => {
        const h = !$('home').hidden;
        cardAnim = h;
        if (h) renderHome();
        enter(h ? $('home') : $('editor'));
        animReady = true;
        const bootEl = $('boot');
        if (bootEl) {
          bootEl.classList.add('off');
          safeSetTimeout(() => bootEl.remove(), 400);
        }
      }, Math.max(0, 450 - (performance.now() - bt)));
    }

    async function init() {
      await refreshList({ silent: false });
      if (disposed) return;

      const { isEditor, focusExport } = parseFotoweHash();
      if (isEditor) {
        const validProjects = plist.filter((p) => !isEmptyUntitledProject(p));
        if (validProjects.length) {
          const lastId = readLastActiveProjectId();
          const target =
            (lastId && validProjects.find((p) => String(p.id) === lastId)) ||
            validProjects[0];
          return openProject(target.id);
        }
        if (focusExport) {
          const me = getStoredUser();
          ab = null;
          activeProjectId = 0;
          proj = {
            id: uid(),
            name: 'Project Pas Foto',
            dpi: 300,
            colorMode: 'rgb',
            active: 0,
            artboards: [newAb('Artboard 1', '4R', hsz)],
            ownerUserId: me?.id ? Number(me.id) : undefined,
            ownerName: me?.name || me?.email || 'ADMIN',
            ownerEmail: me?.email || '',
            isOwner: true,
            isEditor: false,
            canEdit: true,
            isReadOnly: false,
            canDelete: true,
            canManagePermissions: true,
            accessRole: 'owner',
            visibility: 'workspace',
            sharedEditors: [],
            permissions: [],
            isRemotePersisted: false,
          };
          useAb(0);
          savedSig = null;
          localSavedSig = null;
          route();
          return;
        }
        window.location.hash = 'home';
      }
    }

    // Periodic cross-device workspace refresh every 15s while on Home view
    pollIntervalId = window.setInterval(() => {
      if (!disposed && !document.hidden && !$('home').hidden && !root.querySelector('.mo') && !isGalleryOpenRef.current) {
        refreshList({ silent: true });
      }
    }, 15000);

    route();
    void pruneFotoweLocalCaches();
    const fr =
      document.fonts && document.fonts.ready
        ? Promise.race([
            document.fonts.ready,
            new Promise((r) => safeSetTimeout(() => r(undefined), 1500)),
          ])
        : Promise.resolve();
    Promise.all([init(), fr]).then(hideBoot, hideBoot);

    return () => {
      disposed = true;
      if (pollIntervalId) window.clearInterval(pollIntervalId);
      if (raf) cancelAnimationFrame(raf);
      activeTimers.forEach((id) => window.clearTimeout(id));
      activeTimers.clear();
      modalCleanupFns.forEach((fn) => fn());
      modalCleanupFns.clear();
      if (activePrintCleanup) activePrintCleanup();
      window.removeEventListener('hashchange', route);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('pointerdown', onPointerDownRipple);
      activeObjectUrls.forEach((u) => URL.revokeObjectURL(u));
      activeObjectUrls.clear();
      clearFotoweBlobCaches({ fullResOnly: true });
    };
  }, []);

  return (
    <>
      <div ref={rootRef} className="fotowe-fullscreen-shell">
        <div className="app">
        <header>
          <a
            className="back-laporanwe"
            href="/Aplikasi"
            aria-label="Kembali ke aplikasi LaporanWe"
            title="Kembali ke aplikasi LaporanWe"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            <span className="back-label">Kembali ke LaporanWe</span>
          </a>
          <button type="button" className="logo" id="lg">
            fotowe<b>.</b>
          </button>
          <span id="hd">Studio Pas Foto Digital</span>
          <span id="hr">Shared Workspace</span>
        </header>

        <section id="home">
          <div className="hero">
            <div className="lbl" style={{ marginTop: 0 }}>
              FOTOWE
            </div>
            <h1>
              Studio Pas Foto
              <br />
              Digital
            </h1>
            <p className="desc">
              Pilih ukuran kertas dan template pas foto sesuai kebutuhan cetak Anda.
            </p>
            <div className="lbl">Ukuran foto</div>
            <div className="row" id="hs" />
          </div>
          <div id="pj" style={{ marginBottom: 28 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 8,
              }}
            >
              <div className="lbl" style={{ margin: 0 }}>
                Workspace Project Tersimpan
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="b"
                  id="pjGallery"
                  style={{
                    height: 30,
                    fontSize: 11,
                    padding: '0 12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Galeri Foto</span>
                </button>
                <button
                  type="button"
                  className="b"
                  id="pjSaveAll"
                  style={{ height: 30, fontSize: 11, padding: '0 12px' }}
                >
                  Save All
                </button>
                <button
                  type="button"
                  className="b"
                  id="pjRef"
                  style={{ height: 30, fontSize: 11, padding: '0 12px' }}
                >
                  Segarkan
                </button>
              </div>
            </div>
            <div
              id="pjLoadingBar"
              className="fotowe-loading-bar"
              style={{ marginBottom: 10 }}
              hidden
            >
              <i />
            </div>
            <div id="pjState" className="td" style={{ marginBottom: 10 }} hidden />
            <div className="grid" id="pl" />
          </div>
          <div className="lbl" style={{ marginTop: 0 }}>
            Template baru
          </div>
          <div className="grid" id="tg" />
        </section>

        <section id="editor" hidden>
          <div className="ed">
            <div className="side">
              <button type="button" className="b" id="bk">
                ← Kembali ke Home
              </button>
              <div className="lbl">Ukuran foto</div>
              <div className="row" id="es" />
              <input id="file" type="file" accept="image/*" multiple hidden />
              <div className="row" style={{ marginTop: 20 }}>
                <button type="button" className="pill" id="up">
                  Upload Foto
                </button>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="b"
                  id="pickGallery"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Pilih dari Galeri</span>
                </button>
                <button type="button" className="b" id="del">
                  Hapus Foto
                </button>
                <button type="button" className="b" id="dup">
                  Duplikat Foto
                </button>
                <button type="button" className="b" id="delsel" title="Delete / Backspace">
                  Hapus Pilihan
                </button>
              </div>
              <p className="note" id="msg" aria-live="polite" />
              <div className="lbl">
                Slot aktif: <b id="sel">–</b>
              </div>
              <div className="row">
                <button type="button" className="b" id="zi">
                  ＋ Zoom
                </button>
                <button type="button" className="b" id="zo">
                  － Zoom
                </button>
              </div>
              <div className="lbl">Geser gambar</div>
              <div className="pad">
                <span />
                <button type="button" className="b" data-m="0,-1" title="Atas">
                  ↑
                </button>
                <span />
                <button type="button" className="b" data-m="-1,0" title="Kiri">
                  ←
                </button>
                <button
                  type="button"
                  className="b"
                  id="rs"
                  title="Reset"
                  style={{ fontSize: 12 }}
                >
                  ⟲
                </button>
                <button type="button" className="b" data-m="1,0" title="Kanan">
                  →
                </button>
                <span />
                <button type="button" className="b" data-m="0,1" title="Bawah">
                  ↓
                </button>
                <span />
              </div>
              <div className="lbl" id="exportPanelLbl">Export</div>
              <div className="row" id="exportPanel">
                <button type="button" className="pill" id="dl">
                  Download PNG
                </button>
                <button type="button" className="b" id="pr">
                  Print
                </button>
                <button type="button" className="b" id="dla">
                  Export All (ZIP)
                </button>
              </div>
              <div className="lbl">Project</div>
              <div className="row" style={{ alignItems: 'center' }}>
                <button type="button" className="b" id="sv" title="Ctrl + S">
                  Save Project
                </button>
                <button type="button" className="b" id="shr" title="Kelola izin editor" hidden>
                  Izin Akses
                </button>
                <span
                  id="svs"
                  style={{ fontSize: 12, color: 'var(--mute)', fontWeight: 600 }}
                />
              </div>
              <div
                id="svLoadingBar"
                className="fotowe-loading-bar"
                style={{ marginTop: 8 }}
                hidden
              >
                <i />
              </div>
              <dl className="info" id="inf" />
            </div>

            <div className="main">
              <div className="stage">
                <div className="paper" id="pp">
                  <canvas id="c" />
                </div>
              </div>
              <div className="strip">
                <div className="sa">
                  <button type="button" className="b" id="abAdd">
                    ＋ Artboard
                  </button>
                  <button type="button" className="b" id="abDup">
                    Duplicate Artboard
                  </button>
                  <button type="button" className="b" id="abRen">
                    Ganti Nama
                  </button>
                  <button type="button" className="b" id="abDel">
                    Hapus Artboard
                  </button>
                </div>
                <div className="abl" id="abl" />
              </div>
            </div>
          </div>

          <footer>
            <span id="ft">Template</span>
            <span id="cnt">00 / 00</span>
            <span>Klik slot · Shift + klik pilih banyak · seret untuk menggeser</span>
          </footer>
        </section>
      </div>

      <div id="boot">
        <div className="bl">
          fotowe<b>.</b>
        </div>
        <div className="bar">
          <i />
        </div>
      </div>

      <div id="toasts" role="status" aria-live="polite" />
      </div>

      <WedrivePickerModal
        isOpen={galleryOpen}
        mode={galleryMode}
        currentUser={{
          id: galleryUser.id,
          email: galleryUser.email,
          name: galleryUser.full_name || galleryUser.name,
        }}
        onClose={handleCloseGallery}
        onSelectPhoto={handleSelectGalleryPhoto}
      />
    </>
  );
};

export default FotoweFullscreenView;
