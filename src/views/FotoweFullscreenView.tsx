import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import {
  fotoweApi,
  fetchPhotoBlobCorsSafe,
  rememberPhotoBlob,
  formatFotoweError,
  migrateIndexedDbProjects,
  normalizeColorModeValue,
  normalizeQualityPreset,
  normalizeFolderId,
  getCurrentFotoweUser,
  resolveProjectAccess,
  buildFotowePreviewUrl,
  getCachedProjectList,
  runWithConcurrency,
  resolveProjectName,
  isPlaceholderProjectName,
  isValidServerProjectId,
  isEmptyDummyProject,
  isNewEmptyPasFotoBaru,
  FOTOWE_MAX_CONCURRENCY,
  FotoweArtboardPayload,
  FotoweColorMode,
  FotoweFolder,
  FotowePermissionEntry,
  FotoweProjectDetail,
  FotoweProjectImageEntry,
  FotoweProjectSummary,
  FotoweQualityPreset,
  FotoweSaveProjectPayload,
  FotoweSlotPayload,
  UploadedFotowePhoto,
  saveLocalProjectBackup,
  deleteLocalProjectBackup,
} from '../utils/fotoweApi';
import { WedrivePickerModal, WedriveSelectedPhoto } from '../components/WedrivePickerModal';
import { syncWedriveSession } from '../utils/wedriveApi';
import { getStoredUser, teamService } from '../utils/api';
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
      photoUrl?: string | null;
      imageUrl?: string | null;
      src?: string | null;
      corsUrl?: string | null;
      thumbUrl?: string | null;
      sourceType?: 'device' | 'wedrive';
      dataUrl?: string | null;
      wedriveFileId?: string | number | null;
      path?: string | null;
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
      dbId?: string | number;
      name: string;
      dpi: number;
      qualityPreset: FotoweQualityPreset;
      losslessExport: boolean;
      folderId: string | null;
      folderName?: string | null;
      colorMode: FotoweColorMode;
      active: number;
      artboards: Artboard[];
      saved?: number;
      serverPhotoCount?: number;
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
        photoUrl: null,
        imageUrl: null,
        src: null,
        corsUrl: null,
        thumbUrl: null,
        sourceType: 'device',
        dataUrl: null,
        wedriveFileId: null,
        path: null,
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
    let foldersList: FotoweFolder[] = [];
    let selectedFolderFilter: string = 'all';
    let isLoadingList = true;
    let listError = '';
    let savedSig: string | null = null;
    let hasUnsavedChanges = false;
    let busy = '';
    let thT = 0;
    let hsz = 1;
    let isRefreshingList = false;

    // Deduplicated photo upload promise map keyed by Blob reference
    const blobUploadMap = new Map<Blob, Promise<UploadedFotowePhoto>>();
    // Deduplicated lazy hydration per project+artboard
    const artboardHydrationMap = new Map<string, Promise<number>>();
    // Sequential save queue lock per editor session so createProject never runs twice concurrently
    let activeSavePromise: Promise<void> | null = null;
    let trailingSaveRequested = false;
    // Unsaved projects edited during this session (for sequential Save All)
    const dirtyProjects = new Map<string, ProjectData>();
    const localBackupProjects = new Set<string>();
    let isBatchSaving = false;
    let openRequestToken = 0;
    let isOpeningProject = false;
    let activeContextMenuCleanup: (() => void) | null = null;
    const selectedProjectIds = new Set<string>();
    let isBatchActionRunning = false;
    const recentSettingsOverrides = new Map<
      string,
      { patch: Partial<FotoweProjectSummary>; expiresAt: number }
    >();

    function recordRecentSettingsOverride(
      projectId: string | number,
      patch: Partial<FotoweProjectSummary>
    ) {
      const key = String(projectId ?? '').trim();
      if (!key) return;
      const prev = recentSettingsOverrides.get(key);
      const mergedPatch: Partial<FotoweProjectSummary> = {
        ...(prev && prev.expiresAt > Date.now() ? prev.patch : {}),
        ...patch,
      };
      recentSettingsOverrides.set(key, {
        patch: mergedPatch,
        expiresAt: Date.now() + 90_000,
      });
    }

    function applyRecentSettingsOverrides(items: FotoweProjectSummary[]): FotoweProjectSummary[] {
      const now = Date.now();
      Array.from(recentSettingsOverrides.entries()).forEach(([k, entry]) => {
        if (entry.expiresAt <= now) recentSettingsOverrides.delete(k);
      });
      if (recentSettingsOverrides.size === 0) return items;
      return items.map((item) => {
        const entry = recentSettingsOverrides.get(String(item.id));
        if (!entry || entry.expiresAt <= now) return item;
        const p = entry.patch;
        const nextFolderId = p.folder_id !== undefined ? p.folder_id : item.folder_id;
        const resolvedFolderName =
          p.folder_name !== undefined
            ? p.folder_name
            : nextFolderId
            ? foldersList.find((f) => String(f.id) === String(nextFolderId))?.name ?? item.folder_name ?? null
            : null;
        return {
          ...item,
          ...p,
          folder_id: nextFolderId,
          folderId: nextFolderId,
          folder_name: resolvedFolderName,
          folderName: resolvedFolderName,
        };
      });
    }

    function isEditorHash(hash = window.location.hash): boolean {
      return /^#editor(?:[#/?].*)?$/i.test(String(hash || '').trim());
    }

    function isExportHash(hash = window.location.hash): boolean {
      return /#export\b|[?&]tab=export\b/i.test(String(hash || ''));
    }

    function countProjectPhotos(targetProj: ProjectData | null | undefined): number {
      if (!targetProj || !Array.isArray(targetProj.artboards)) return 0;
      let count = 0;
      targetProj.artboards.forEach((b) => {
        b.slots.forEach((s) => {
          if (
            s &&
            (s.img ||
              s.status === 'filled' ||
              s.photoId ||
              s.photoUrl ||
              s.imageUrl ||
              s.src ||
              s.wedriveFileId)
          ) {
            count++;
          }
        });
      });
      return count;
    }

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
      if (isEmptyDummyProject(p)) return true;
      const normName = (p.name || '').trim().toLowerCase();
      const isUntitled =
        !normName ||
        normName === 'project tanpa nama' ||
        normName === 'untitled' ||
        normName === 'untitled project';
      return isUntitled && (p.photos || 0) <= 0;
    }
    function isEmptyNewPasFotoBaruProj(targetProj: ProjectData | null | undefined): boolean {
      if (!targetProj) return false;
      const wireId = getActiveProjectId(targetProj);
      return isNewEmptyPasFotoBaru(targetProj.name, countProjectPhotos(targetProj), wireId);
    }
    function newAb(name: string, t: string, s?: number): Artboard {
      return { id: 'ab_' + Math.random().toString(36).slice(2, 9), name, t, s: s == null ? 1 : s, a: 0, slots: [] };
    }
    function syncAb() {
      if (ab) {
        ab.t = st.t;
        ab.s = st.s;
        ab.a = st.a;
        ab.slots = slots;
      }
    }
    function canModify(): boolean {
      if (!proj) return false;
      const cu = resolveCurrentUser();
      const access = resolveProjectAccess(
        {
          owner_user_id: proj.ownerUserId,
          owner_email: proj.ownerEmail,
          owner_name: proj.ownerName,
          is_owner: proj.isOwner,
          is_admin: proj.isAdmin,
          is_editor: proj.isEditor,
          can_edit: proj.canEdit,
          shared_editors: proj.sharedEditors || [],
          permissions: proj.permissions || [],
        },
        cu
      );
      const hasFullAccess = Boolean(
        (cu?.id && Number(cu.id) > 0) ||
        (cu?.email && cu.email.trim()) ||
        proj.canEdit !== false ||
        access.canEdit
      );
      proj.canEdit = hasFullAccess;
      proj.isEditor = access.isEditor || hasFullAccess;
      proj.isReadOnly = !hasFullAccess;
      proj.canManagePermissions = access.canManagePermissions || hasFullAccess;
      proj.canDelete = access.canDelete || hasFullAccess;
      return hasFullAccess;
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
      opts?: {
        actionUrl?: string;
        actionLabel?: string;
        downloadName?: string;
        durationMs?: number;
      }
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
      const textSpan = document.createElement('span');
      textSpan.textContent = t;
      d.appendChild(textSpan);

      if (opts?.actionUrl) {
        d.style.pointerEvents = 'auto';
        const link = document.createElement('a');
        link.href = opts.actionUrl;
        if (opts.downloadName) link.download = opts.downloadName;
        link.textContent = opts.actionLabel || 'Klik untuk unduh';
        link.style.marginLeft = '10px';
        link.style.color = '#7ef2c2';
        link.style.textDecoration = 'underline';
        link.style.fontWeight = '700';
        d.appendChild(link);
      }
      b.appendChild(d);

      const holdMs = opts?.durationMs ?? (opts?.actionUrl ? 12000 : 2800);
      activeToastHideTimer = safeSetTimeout(() => {
        activeToastHideTimer = 0;
        d.classList.add('out');
        activeToastRemoveTimer = safeSetTimeout(() => {
          activeToastRemoveTimer = 0;
          if (d.parentNode === b) d.remove();
        }, 220);
      }, holdMs);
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
        svBtn.hidden = false;
        svBtn.textContent = loading ? 'Menyimpan…' : 'Save Project';
        svBtn.disabled = loading || !canModify();
      }
    }
    function restoreEditorActionButtons() {
      if (disposed) return;
      const svBtn = $('sv') as HTMLButtonElement | null;
      if (svBtn) {
        svBtn.hidden = false;
        if (!activeSavePromise) svBtn.textContent = 'Save Project';
      }
      const dlBtn = $('dl') as HTMLButtonElement | null;
      if (dlBtn) {
        dlBtn.hidden = false;
        dlBtn.textContent = 'Download PNG';
      }
      const prBtn = $('pr') as HTMLButtonElement | null;
      if (prBtn) {
        prBtn.hidden = false;
        prBtn.textContent = 'Print';
      }
      const dlaBtn = $('dla') as HTMLButtonElement | null;
      if (dlaBtn) {
        dlaBtn.hidden = false;
        dlaBtn.textContent = 'Export All (ZIP)';
      }
      const pjSetBtn = $('pjSet') as HTMLButtonElement | null;
      if (pjSetBtn) {
        pjSetBtn.hidden = false;
        pjSetBtn.textContent = 'Setting';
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
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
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
      const svBtn = $('sv') as HTMLButtonElement | null;
      if (svBtn) {
        svBtn.hidden = false;
        svBtn.disabled = !editable || Boolean(activeSavePromise);
      }
      const shrBtn = $('shr') as HTMLButtonElement | null;
      if (shrBtn) {
        shrBtn.hidden = !proj.canManagePermissions;
      }
      const pjSetBtn = $('pjSet') as HTMLButtonElement | null;
      if (pjSetBtn) {
        pjSetBtn.hidden = false;
        pjSetBtn.disabled = !editable;
      }

      const activeQuality = proj.qualityPreset || 'high';
      const dpiRow = $('edDpi');
      if (dpiRow) {
        dpiRow.querySelectorAll<HTMLButtonElement>('[data-dpi]').forEach((btn) => {
          const val = Number(btn.dataset.dpi);
          btn.classList.toggle('on', val === proj!.dpi);
          btn.disabled = !editable;
        });
      }
      const qualRow = $('edQual');
      if (qualRow) {
        qualRow.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
          btn.classList.toggle('on', btn.dataset.q === activeQuality);
          btn.disabled = !editable;
        });
      }

      ['abAdd', 'abDup', 'abRen', 'abDel'].forEach((k) => {
        ($(k) as HTMLButtonElement).disabled = !editable;
      });
      sizeBtns($('es'));

      status();
      const disOut = f === 0;
      const dlBtn = $('dl') as HTMLButtonElement | null;
      if (dlBtn) {
        dlBtn.hidden = false;
        dlBtn.disabled = disOut;
      }
      const prBtn = $('pr') as HTMLButtonElement | null;
      if (prBtn) {
        prBtn.hidden = false;
        prBtn.disabled = disOut;
      }
      const dlaBtn = $('dla') as HTMLButtonElement | null;
      if (dlaBtn) {
        dlaBtn.hidden = false;
        dlaBtn.disabled = !proj.artboards.some((b) =>
          b.slots.some(
            (x) => !!(x && (x.img || x.status === 'filled' || x.photoUrl || x.imageUrl || x.src || x.dataUrl || x.photoId || x.wedriveFileId))
          )
        );
      }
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
      const qLabel =
        activeQuality === 'low'
          ? 'Low'
          : activeQuality === 'medium'
          ? 'Medium'
          : 'High (Lossless)';
      const activeFolderLabel =
        proj.folderName ||
        (proj.folderId && foldersList.find((fd) => String(fd.id) === String(proj!.folderId))?.name) ||
        '';
      $('editor').classList.toggle('gray', proj.colorMode === 'grayscale');
      $('ft').textContent = `Template ${st.t}${editable ? '' : ' · Mode Baca Saja'}`;
      $('inf').innerHTML =
        `<dt>Project</dt><dd>${esc(proj.name)}</dd>` +
        (activeFolderLabel ? `<dt>Folder</dt><dd>${esc(activeFolderLabel)}</dd>` : '') +
        `<dt>Pemilik</dt><dd>${esc(proj.ownerName || proj.ownerEmail || 'Anda')}</dd>` +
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
        `<dt>Output</dt><dd>${proj.dpi} DPI · ${qLabel} · ${proj.colorMode === 'grayscale' ? 'GRAYSCALE' : 'RGB'}</dd>` +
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
      const permanentUrl = uploaded.url || uploaded.file_url || uploaded.cors_url || null;
      scopeProj.artboards.forEach((b) => {
        b.slots.forEach((s) => {
          if (!s) return;
          const slotUrl = s.photoUrl || s.imageUrl || s.src || null;
          const matchesBlob = Boolean(source.blob && s.blob === source.blob);
          const matchesImg = Boolean(source.img && s.img === source.img);
          const matchesData = Boolean(source.dataUrl && slotUrl === source.dataUrl);
          if (matchesBlob || matchesImg || matchesData) {
            s.photoId = uploaded.photo_id || s.photoId || null;
            s.photoUrl = permanentUrl;
            s.imageUrl = permanentUrl;
            s.src = permanentUrl;
            s.corsUrl = uploaded.cors_url || permanentUrl;
            s.thumbUrl = uploaded.thumb_url || permanentUrl;
            s.sourceType = s.sourceType || (s.wedriveFileId ? 'wedrive' : 'device');
            if (isRemotePhotoUrl(permanentUrl)) {
              s.dataUrl = null;
            }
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
        photoUrl: null,
        imageUrl: null,
        src: null,
        corsUrl: null,
        thumbUrl: null,
        sourceType: 'device',
        dataUrl: null,
        wedriveFileId: null,
        path: null,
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
        photoUrl: s.photoUrl,
        imageUrl: s.imageUrl ?? s.photoUrl,
        src: s.src ?? s.photoUrl,
        corsUrl: s.corsUrl,
        thumbUrl: s.thumbUrl,
        sourceType: s.sourceType || (s.wedriveFileId ? 'wedrive' : 'device'),
        dataUrl: s.dataUrl ?? null,
        wedriveFileId: s.wedriveFileId,
        path: s.path,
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

    async function resolveCorsSafeArtboardForExport(a: Artboard): Promise<Artboard> {
      const abIdx = proj ? proj.artboards.indexOf(a) : -1;
      if (proj && abIdx >= 0) {
        const needsHydrate = a.slots.some(
          (s) =>
            s &&
            !s.img &&
            Boolean(s.status === 'filled' || s.photoUrl || s.imageUrl || s.src || s.dataUrl || s.photoId)
        );
        if (needsHydrate) {
          await ensureArtboardSlotsLoaded(proj, abIdx, { renderIfActive: false });
        }
      }

      const clonedSlots: SlotState[] = await Promise.all(
        a.slots.map(async (s) => {
          if (!s || !s.img) return s;
          const imgSrc = s.img.currentSrc || s.img.src || '';
          const mayBeTainted =
            isRemotePhotoUrl(imgSrc) &&
            !s.img.crossOrigin &&
            !s.blob;
          if (!mayBeTainted) return s;

          try {
            const safeBlob = await fetchPhotoBlobCorsSafe({
              corsUrl: s.corsUrl,
              photoUrl: s.photoUrl || s.imageUrl || s.src || imgSrc,
              photoId: s.photoId,
            });
            if (safeBlob) {
              const safeMedia = await load(safeBlob, s.name || 'foto.jpg');
              if (safeMedia) {
                s.blob = safeBlob;
                return { ...s, img: safeMedia.img, blob: safeBlob };
              }
            }
            const cacheUrl = buildFotowePreviewUrl(
              s.photoUrl || s.imageUrl || s.src || imgSrc,
              2400,
              98
            );
            if (cacheUrl) {
              const corsImg = await loadImageFromRemoteUrl(cacheUrl, 'anonymous');
              if (corsImg) {
                return { ...s, img: corsImg };
              }
            }
          } catch {
            // Keep existing slot image if fallback fails
          }
          return s;
        })
      );

      return { ...a, slots: clonedSlots };
    }

    interface RenderedExportOutput {
      bytes: Uint8Array;
      mime: 'image/png' | 'image/jpeg';
      ext: 'png' | 'jpg';
      filename: string;
    }

    function slug(t: string): string {
      return (
        String(t)
          .trim()
          .replace(/[^\w-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'x'
      );
    }

    function fname(a: Artboard, ext: 'png' | 'jpg' = 'png'): string {
      return `${slug(proj!.name)}-${slug(a.name)}-${a.t}-${proj!.dpi}dpi.${ext}`;
    }

    async function rend(
      a: Artboard,
      opts?: { forcePng?: boolean }
    ): Promise<RenderedExportOutput> {
      const exportAb = await resolveCorsSafeArtboardForExport(a);
      const p = P[exportAb.t];
      const activeDpi = proj!.dpi || 300;
      const dpiScale = activeDpi / 300;
      const k = (300 / 25.4) * dpiScale;
      const W = Math.round(p.w * k);
      const H = Math.round(p.h * k);
      if (W * H > 12e7) return Promise.reject(new Error('big'));
      const o = document.createElement('canvas');
      o.width = W;
      o.height = H;
      const g = o.getContext('2d')!;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      const isGrayMode = proj!.colorMode === 'grayscale';
      draw(g, k, false, W, H, 0, exportAb, isGrayMode);
      if (isGrayMode) {
        try {
          gray(g, W, H);
        } catch {
          // Canvas already painted with grayscale(100%) filter if cross-origin image tainted
        }
      }

      const qPreset: FotoweQualityPreset = proj!.qualityPreset || 'high';
      const useLosslessPng = Boolean(
        opts?.forcePng || proj!.losslessExport || qPreset === 'high'
      );

      if (useLosslessPng) {
        const ppm = Math.round(activeDpi / 0.0254);
        return new Promise((res, rej) => {
          try {
            o.toBlob(async (bl) => {
              try {
                if (!bl) return rej(new Error('blob'));
                const u = new Uint8Array(await bl.arrayBuffer());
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
                res({
                  bytes: full,
                  mime: 'image/png',
                  ext: 'png',
                  filename: fname(a, 'png'),
                });
              } catch (innerErr) {
                rej(innerErr instanceof Error ? innerErr : new Error('blob'));
              }
            }, 'image/png');
          } catch (blobErr) {
            rej(blobErr instanceof Error ? blobErr : new Error('tainted'));
          }
        });
      }

      const jpegQuality = qPreset === 'low' ? 0.72 : 0.9;
      return new Promise((res, rej) => {
        try {
          o.toBlob(
            async (bl) => {
              try {
                if (!bl) return rej(new Error('blob'));
                const u = new Uint8Array(await bl.arrayBuffer());
                res({
                  bytes: u,
                  mime: 'image/jpeg',
                  ext: 'jpg',
                  filename: fname(a, 'jpg'),
                });
              } catch (innerErr) {
                rej(innerErr instanceof Error ? innerErr : new Error('blob'));
              }
            },
            'image/jpeg',
            jpegQuality
          );
        } catch (blobErr) {
          rej(blobErr instanceof Error ? blobErr : new Error('tainted'));
        }
      });
    }

    function uint8ToDataUrl(bytes: Uint8Array, mime: string = 'image/png'): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('base64'));
        reader.readAsDataURL(new Blob([bytes.buffer as ArrayBuffer], { type: mime }));
      });
    }

    function saveFile(
      name: string,
      data: Uint8Array | Blob,
      mime: string,
      successMessage?: string
    ): string {
      const blob =
        data instanceof Blob ? data : new Blob([data.buffer as ArrayBuffer], { type: mime });
      const url = trackObjectUrl(URL.createObjectURL(blob));
      let clicked = false;
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.rel = 'noopener';
        a.style.display = 'none';
        root.appendChild(a);
        a.click();
        a.remove();
        clicked = true;
      } catch {
        clicked = false;
      }
      if (successMessage) {
        toast(successMessage, '', {
          actionUrl: url,
          actionLabel: 'Unduh manual',
          downloadName: name,
          durationMs: clicked ? 6500 : 14000,
        });
      }
      safeSetTimeout(() => {
        activeObjectUrls.delete(url);
        URL.revokeObjectURL(url);
      }, 60000);
      return url;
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

    async function doExport(all: boolean) {
      if (!proj || !ab) return;
      syncAb();
      const dlBtn = $('dl') as HTMLButtonElement | null;
      const prBtn = $('pr') as HTMLButtonElement | null;
      const dlaBtn = $('dla') as HTMLButtonElement | null;
      if (dlBtn) dlBtn.disabled = true;
      if (prBtn) prBtn.disabled = true;
      if (dlaBtn) dlaBtn.disabled = true;

      try {
        if (!all) {
          if (dlBtn) dlBtn.textContent = 'Merender…';
          const out = await rend(ab);
          saveFile(
            out.filename,
            out.bytes,
            out.mime,
            `${out.ext.toUpperCase()} (${proj.dpi} DPI) berhasil diekspor.`
          );
        } else {
          const fs: Array<{ name: string; data: Uint8Array; mime: string }> = [];
          const used: Record<string, number> = {};
          const bs = proj.artboards;
          for (let i = 0; i < bs.length; i++) {
            if (disposed) return;
            if (dlaBtn) dlaBtn.textContent = `Render ${i + 1}/${bs.length}`;
            toast(`Mengekspor ${i + 1} / ${bs.length}…`);
            const out = await rend(bs[i]);
            let n = out.filename;
            used[n] = (used[n] || 0) + 1;
            if (used[n] > 1) n = n.replace(/\.(png|jpg)$/i, `-${used[n]}.$1`);
            fs.push({ name: n, data: out.bytes, mime: out.mime });
            await new Promise((r) => safeSetTimeout(() => r(undefined), 16));
          }
          if (disposed) return;
          if (dlaBtn) dlaBtn.textContent = 'Mengemas ZIP…';

          const zipName = `${slug(proj.name)}-semua-artboard.zip`;
          let finalZipBlob: Blob | null = null;
          let estimatedChars = 0;
          const payloadFiles: Array<{ filename: string; data_url: string }> = [];

          for (const item of fs) {
            const est = Math.ceil((item.data.length * 4) / 3) + item.name.length + 64;
            if (estimatedChars + est > 14 * 1024 * 1024) {
              estimatedChars = Infinity;
              break;
            }
            const dataUrl = await uint8ToDataUrl(item.data, item.mime);
            estimatedChars += dataUrl.length + item.name.length + 64;
            payloadFiles.push({ filename: item.name, data_url: dataUrl });
          }

          if (estimatedChars <= 14 * 1024 * 1024 && payloadFiles.length === fs.length) {
            try {
              finalZipBlob = await fotoweApi.exportZip({
                projectId: getActiveProjectId(proj),
                name: proj.name,
                filename: zipName,
                files: payloadFiles,
              });
            } catch {
              finalZipBlob = null;
            }
          }

          // Local fallback uses STORE (compression method 0) to keep lossless files crisp
          const outputZip =
            finalZipBlob || new Blob([zip(fs).buffer as ArrayBuffer], { type: 'application/zip' });
          saveFile(
            zipName,
            outputZip,
            'application/zip',
            `ZIP berisi ${fs.length} artboard (${proj.dpi} DPI) berhasil diekspor.`
          );
        }
      } catch (e: any) {
        toast(
          e && e.message === 'big'
            ? 'Resolusi terlalu tinggi untuk ukuran kertas ini.'
            : 'Export gagal.',
          'err'
        );
      } finally {
        if (dlBtn) dlBtn.textContent = 'Download PNG';
        if (prBtn) prBtn.textContent = 'Print';
        if (dlaBtn) dlaBtn.textContent = 'Export All (ZIP)';
        if (!disposed) ui();
      }
    }

    $('dl').onclick = () => doExport(false);
    $('dla').onclick = () => doExport(true);

    /* ---- Native Print Sheet (No Iframe) ---- */
    $('pr').onclick = async () => {
      if (!proj || !ab) return;
      const dlBtn = $('dl') as HTMLButtonElement | null;
      const prBtn = $('pr') as HTMLButtonElement | null;
      const dlaBtn = $('dla') as HTMLButtonElement | null;
      if (dlBtn) dlBtn.disabled = true;
      if (prBtn) {
        prBtn.disabled = true;
        prBtn.textContent = 'Menyiapkan…';
      }
      if (dlaBtn) dlaBtn.disabled = true;

      toast('Menyiapkan cetak…');
      syncAb();
      try {
        const out = await rend(ab, { forcePng: true });
        if (disposed) return;

        if (activePrintCleanup) activePrintCleanup();

        const p = P[ab.t];
        const imgUrl = URL.createObjectURL(new Blob([out.bytes.buffer as ArrayBuffer], { type: 'image/png' }));

        const pageStyle = document.createElement('style');
        pageStyle.id = 'fotowe-print-page-css';
        pageStyle.textContent = `@page{size:${p.w}mm ${p.h}mm;margin:0}`;
        document.head.appendChild(pageStyle);

        const portal = document.createElement('div');
        portal.id = 'fotowe-print-portal';
        const img = document.createElement('img');
        img.src = imgUrl;
        img.style.cssText = `display:block;width:${p.w}mm;height:${p.h}mm;margin:0;padding:0`;
        portal.appendChild(img);
        document.body.appendChild(portal);
        document.body.classList.add('fotowe-printing');

        const cleanupPrint = () => {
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
          window.print();
        };

        if (img.complete) {
          triggerPrint();
        } else {
          img.onload = triggerPrint;
          img.onerror = cleanupPrint;
        }
      } catch {
        toast('Export gagal.', 'err');
      } finally {
        if (dlBtn) dlBtn.textContent = 'Download PNG';
        if (prBtn) prBtn.textContent = 'Print';
        if (dlaBtn) dlaBtn.textContent = 'Export All (ZIP)';
        if (!disposed) ui();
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
      if (target?.closest?.('.pjc-check,.pd-more')) return;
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
      photoUrl?: string | null;
      imageUrl?: string | null;
      src?: string | null;
      corsUrl?: string | null;
      thumbUrl?: string | null;
      sourceType?: 'device' | 'wedrive';
      dataUrl?: string | null;
      wedriveFileId?: string | number | null;
      path?: string | null;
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
          photoUrl: s.photoUrl,
          imageUrl: s.imageUrl ?? s.photoUrl,
          src: s.src ?? s.photoUrl,
          corsUrl: s.corsUrl,
          thumbUrl: s.thumbUrl,
          sourceType: s.sourceType || (s.wedriveFileId ? 'wedrive' : 'device'),
          dataUrl: s.dataUrl ?? null,
          wedriveFileId: s.wedriveFileId,
          path: s.path,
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
          photoUrl: c.photoUrl,
          imageUrl: c.imageUrl ?? c.photoUrl,
          src: c.src ?? c.photoUrl,
          corsUrl: c.corsUrl,
          thumbUrl: c.thumbUrl,
          sourceType: c.sourceType || (c.wedriveFileId ? 'wedrive' : 'device'),
          dataUrl: c.dataUrl ?? null,
          wedriveFileId: c.wedriveFileId,
          path: c.path,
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
      const a: Array<string | number> = [
        proj!.name,
        proj!.dpi,
        proj!.qualityPreset || 'high',
        proj!.losslessExport ? 1 : 0,
        proj!.folderId || '',
        proj!.colorMode,
        proj!.active,
      ];
      proj!.artboards.forEach((b) => {
        a.push(`#${b.id}${b.name}${b.t}${b.s}${b.a}`);
        b.slots.forEach((x) => {
          const sz = x && x.blob ? x.blob.size : x?.fileSize || 0;
          const urlKey = x?.photoUrl || x?.imageUrl || x?.src || '';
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
      const isClean = proj.isRemotePersisted && savedSig !== null && savedSig === sig();
      hasUnsavedChanges = !isClean;
      if (isClean || isEmptyNewPasFotoBaruProj(proj) || proj.artboards.length === 0) {
        dirtyProjects.delete(String(proj.id));
        if (isClean) localBackupProjects.delete(String(proj.id));
      } else {
        dirtyProjects.set(String(proj.id), proj);
      }
      updateSaveAllButton();
      el.textContent =
        busy ||
        (localBackupProjects.has(String(proj.id)) && !isClean
          ? 'Tersimpan lokal (cadangan offline)'
          : !proj.isRemotePersisted || savedSig === null
          ? 'Belum tersimpan'
          : !hasUnsavedChanges
          ? 'Semua perubahan tersimpan'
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
          if (x && (x.img || x.photoUrl || x.imageUrl || x.src || x.dataUrl || x.photoId || x.wedriveFileId)) {
            photoCount++;
            if (!firstPhotoUrl) {
              firstPhotoUrl = x.photoUrl || x.imageUrl || x.src || x.thumbUrl || x.dataUrl || null;
            }
          }
        }
      });
      const serializedArtboards = serializeArtboards(targetProj);
      const colorMode: FotoweColorMode = targetProj.colorMode === 'grayscale' ? 'grayscale' : 'rgb';
      const firstPaper = targetProj.artboards[0]?.t || serverSummary?.paperSize || '4R';
      const resolvedEditors =
        targetProj.sharedEditors && targetProj.sharedEditors.length > 0
          ? targetProj.sharedEditors
          : (targetProj.permissions || [])
              .filter((p) => ['editor', 'admin', 'owner'].includes(String(p.permission || '').toLowerCase()))
              .map((p) => p.user_email || p.user_id || '')
              .filter(Boolean);
      return {
        id: targetProj.id,
        name: targetProj.name,
        dpi: targetProj.dpi,
        quality_preset: targetProj.qualityPreset || 'high',
        qualityPreset: targetProj.qualityPreset || 'high',
        lossless_export: targetProj.losslessExport,
        losslessExport: targetProj.losslessExport,
        folder_id: serverSummary?.folder_id ?? targetProj.folderId ?? null,
        folderId: serverSummary?.folder_id ?? targetProj.folderId ?? null,
        folder_name: serverSummary?.folder_name ?? targetProj.folderName ?? null,
        folderName: serverSummary?.folder_name ?? targetProj.folderName ?? null,
        color: colorMode,
        colorMode,
        color_mode: colorMode,
        paperSize: firstPaper,
        active: targetProj.active,
        n: targetProj.artboards.length,
        photos: photoCount,
        thumbnail_url: serverSummary?.thumbnail_url ?? targetProj.thumbnailUrl ?? null,
        fallback_preview_url: serverSummary?.fallback_preview_url ?? firstPhotoUrl ?? null,
        artboards:
          serverSummary?.artboards && serverSummary.artboards.length > 0
            ? serverSummary.artboards
            : serializedArtboards,
        visibility: targetProj.visibility,
        version: serverSummary?.version ?? targetProj.version ?? 1,
        owner_user_id: serverSummary?.owner_user_id ?? targetProj.ownerUserId ?? 0,
        owner_name: serverSummary?.owner_name ?? targetProj.ownerName ?? 'Anda',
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
      if (idx < 0) {
        plist.unshift({ ...m, name: resolveProjectName(m, m.id) });
      } else {
        const existingName = plist[idx].name;
        const incomingName = m.name;
        const safeName = !isPlaceholderProjectName(incomingName)
          ? incomingName.trim()
          : !isPlaceholderProjectName(existingName)
          ? existingName.trim()
          : resolveProjectName(m, m.id);
        plist[idx] = { ...plist[idx], ...m, name: safeName };
      }
      plist.sort((a, b) => b.saved - a.saved);
    }

    function blobToDataUrl(blob: Blob): Promise<string | null> {
      return new Promise((resolve) => {
        try {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        } catch {
          resolve(null);
        }
      });
    }

    async function ensureAllSlotsUploaded(targetProj: ProjectData): Promise<void> {
      const uploadsToWait: Array<Promise<void>> = [];
      const inFlightImgUploads = new Map<HTMLImageElement, Promise<void>>();
      const inFlightDataUploads = new Map<string, Promise<void>>();

      for (const b of targetProj.artboards) {
        for (const s of b.slots) {
          if (!s) continue;
          const existingUrl = s.photoUrl || s.imageUrl || s.src || null;
          if (isRemotePhotoUrl(existingUrl)) {
            s.dataUrl = null;
            continue;
          }

          const inlineDataUrl =
            s.dataUrl && s.dataUrl.startsWith('data:image/')
              ? s.dataUrl
              : typeof existingUrl === 'string' && existingUrl.startsWith('data:image/')
              ? existingUrl
              : null;
          const isDataUrl = Boolean(inlineDataUrl);
          if (!s.img && !s.blob && !isDataUrl) continue;

          if (s.img && inFlightImgUploads.has(s.img)) {
            uploadsToWait.push(inFlightImgUploads.get(s.img)!);
            continue;
          }
          if (inlineDataUrl && inFlightDataUploads.has(inlineDataUrl)) {
            uploadsToWait.push(inFlightDataUploads.get(inlineDataUrl)!);
            continue;
          }

          const task = (async () => {
            let uploadBlob: Blob | null = s.blob || null;
            const origBlob = s.blob || null;
            const origImg = s.img || null;
            const origDataUrl = inlineDataUrl;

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

            if (!uploadBlob) {
              if ((s.sourceType || (s.wedriveFileId ? 'wedrive' : 'device')) === 'device' && origDataUrl) {
                s.dataUrl = origDataUrl;
              }
              return;
            }

            const uploadName = (s.name || 'foto.jpg').replace(/\.png$/i, '.jpg');
            let permanentUrl: string | null = null;
            let uploaded: UploadedFotowePhoto | null = null;
            try {
              uploaded = await ensureBlobUpload(uploadBlob, uploadName);
              permanentUrl = uploaded.url || uploaded.file_url || uploaded.cors_url || null;
            } catch {
              uploaded = null;
              permanentUrl = null;
            }

            if (uploaded && isRemotePhotoUrl(permanentUrl)) {
              s.photoId = uploaded.photo_id || s.photoId || null;
              s.photoUrl = permanentUrl;
              s.imageUrl = permanentUrl;
              s.src = permanentUrl;
              s.corsUrl = uploaded.cors_url || permanentUrl;
              s.thumbUrl = uploaded.thumb_url || permanentUrl;
              s.dataUrl = null;
              s.fileSize = uploaded.file_size || uploadBlob.size;

              applyUploadMetadataToAllMatchingSlots(
                { blob: origBlob || uploadBlob, img: origImg, dataUrl: origDataUrl },
                uploaded,
                targetProj
              );
              if (origBlob && origBlob !== uploadBlob) {
                applyUploadMetadataToAllMatchingSlots({ blob: uploadBlob }, uploaded, targetProj);
              }
            } else if ((s.sourceType || (s.wedriveFileId ? 'wedrive' : 'device')) === 'device') {
              // Fallback: include compact data_url ONLY for new device photos that do not yet have a server URL
              const fallbackDataUrl = (await blobToDataUrl(uploadBlob)) || origDataUrl;
              if (fallbackDataUrl) {
                targetProj.artboards.forEach((tb) => {
                  tb.slots.forEach((ts) => {
                    if (!ts) return;
                    const matches =
                      (origBlob && ts.blob === origBlob) ||
                      (uploadBlob && ts.blob === uploadBlob) ||
                      (origImg && ts.img === origImg);
                    if (matches && !isRemotePhotoUrl(ts.photoUrl || ts.imageUrl || ts.src || null)) {
                      ts.dataUrl = fallbackDataUrl;
                    }
                  });
                });
              }
            }
          })();

          if (s.img) inFlightImgUploads.set(s.img, task);
          if (inlineDataUrl) inFlightDataUploads.set(inlineDataUrl, task);
          uploadsToWait.push(task);
        }
      }

      if (uploadsToWait.length > 0) {
        await Promise.all(uploadsToWait);
      }
    }

    function buildImagesAndArtboardsPayload(targetProj: ProjectData): {
      artboards: FotoweArtboardPayload[];
      images: FotoweProjectImageEntry[];
      photoCount: number;
    } {
      const images: FotoweProjectImageEntry[] = [];
      const imageIndexMap = new Map<string, number>();
      let photoCount = 0;

      const artboards = targetProj.artboards.map((b) => {
        const L = layout(P[b.t] || P['4R'], S[b.s] || S[1]);
        const maxSlots = Math.max(L.n, b.slots.length);
        const mappedSlots: FotoweSlotPayload[] = [];
        for (let idx = 0; idx < maxSlots; idx++) {
          const s = b.slots[idx];
          const resolvedUrl = s ? (s.photoUrl || s.imageUrl || s.src || null) : null;
          const remoteUrl = isRemotePhotoUrl(resolvedUrl) ? resolvedUrl : null;
          const slotSourceType: 'device' | 'wedrive' =
            s?.sourceType || (s?.wedriveFileId ? 'wedrive' : 'device');
          const inlineFallbackDataUrl =
            !remoteUrl && slotSourceType === 'device'
              ? s?.dataUrl && s.dataUrl.startsWith('data:image/')
                ? s.dataUrl
                : typeof resolvedUrl === 'string' && resolvedUrl.startsWith('data:image/')
                ? resolvedUrl
                : null
              : null;

          if (
            s &&
            (s.img || s.status === 'filled') &&
            (s.photoId || remoteUrl || s.wedriveFileId || inlineFallbackDataUrl)
          ) {
            photoCount++;
            const effectiveUrl = remoteUrl || inlineFallbackDataUrl || null;
            const dedupeKey = s.wedriveFileId
              ? `wd:${String(s.wedriveFileId)}`
              : s.photoId
              ? `pid:${String(s.photoId)}`
              : remoteUrl
              ? `url:${remoteUrl}`
              : inlineFallbackDataUrl
              ? `data:${inlineFallbackDataUrl.slice(0, 64)}:${inlineFallbackDataUrl.length}`
              : `slot:${b.id}:${idx}`;

            let imIdx = imageIndexMap.get(dedupeKey);
            if (imIdx === undefined) {
              imIdx = images.length;
              imageIndexMap.set(dedupeKey, imIdx);
              images.push({
                im: imIdx,
                source_type: slotSourceType,
                wedrive_file_id: s.wedriveFileId ?? null,
                photo_id: s.photoId ?? null,
                url: remoteUrl,
                path: s.path ?? null,
                name: s.name || 'foto.jpg',
                file_size: s.fileSize || (s.blob ? s.blob.size : 0),
                ...(inlineFallbackDataUrl ? { data_url: inlineFallbackDataUrl } : {}),
              });
            }

            mappedSlots.push({
              slot_index: idx,
              im: imIdx,
              source_type: slotSourceType,
              photo_id: s.photoId ?? null,
              photo_url: effectiveUrl,
              url: effectiveUrl,
              imageUrl: effectiveUrl,
              cors_url: s.corsUrl ?? remoteUrl,
              thumb_url: s.thumbUrl ?? remoteUrl,
              ...(inlineFallbackDataUrl ? { data_url: inlineFallbackDataUrl } : {}),
              wedrive_file_id: s.wedriveFileId ?? null,
              path: s.path ?? null,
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
              photo_url: null,
              cors_url: null,
              thumb_url: null,
              wedrive_file_id: null,
              path: null,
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

      return { artboards, images, photoCount };
    }

    function serializeArtboards(targetProj: ProjectData): FotoweArtboardPayload[] {
      return buildImagesAndArtboardsPayload(targetProj).artboards;
    }

    function getActiveProjectId(target: ProjectData | null): string | number {
      if (!target) return 0;
      if (isValidServerProjectId(target.dbId)) {
        return normalizeWireProjectId(target.dbId);
      }
      if (!target.isRemotePersisted) {
        if (isValidServerProjectId(target.id)) {
          return normalizeWireProjectId(target.id);
        }
        return 0;
      }
      if (target === proj) {
        const fromState = normalizeWireProjectId(activeProjectId);
        if (isValidServerProjectId(fromState)) return fromState;
      }
      return isValidServerProjectId(target.id) ? normalizeWireProjectId(target.id) : 0;
    }

    async function buildSavePayload(targetProj: ProjectData): Promise<FotoweSaveProjectPayload> {
      await ensureAllSlotsUploaded(targetProj);
      const coverData = generateCoverThumbnail(targetProj);
      if (coverData) {
        targetProj.thumbnailUrl = coverData;
      }
      const {
        artboards: artboardsPayload,
        images: imagesPayload,
        photoCount,
      } = buildImagesAndArtboardsPayload(targetProj);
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
      const qPreset: FotoweQualityPreset = targetProj.qualityPreset || 'high';
      const losslessFlag =
        typeof targetProj.losslessExport === 'boolean'
          ? targetProj.losslessExport
          : qPreset === 'high';
      const canvasJsonString = JSON.stringify({
        paperSize,
        dpi: targetProj.dpi,
        quality_preset: qPreset,
        qualityPreset: qPreset,
        lossless_export: losslessFlag,
        losslessExport: losslessFlag,
        folder_id: targetProj.folderId ?? null,
        colorMode,
        color_mode: colorMode,
        visibility: targetProj.visibility,
        shared_editors: selectedEditors,
        permissions: targetProj.permissions || [],
        artboards: artboardsPayload,
        images: imagesPayload,
      });

      return {
        id: currentProjectId || 0,
        dbId: currentProjectId || 0,
        db_id: currentProjectId || 0,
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
        quality_preset: qPreset,
        lossless_export: losslessFlag,
        folder_id: targetProj.folderId ?? null,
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
          quality_preset: qPreset,
          lossless_export: losslessFlag,
          folder_id: targetProj.folderId ?? null,
          visibility: targetProj.visibility,
          shared_editors: selectedEditors,
        },
        color: colorMode,
        colorMode,
        color_mode: colorMode,
        paper_size: paperSize,
        paperSize,
        artboard_count: artboardsPayload.length,
        photo_count: photoCount,
        canvas_json: canvasJsonString,
        active: targetProj.active,
        thumbnail_url: coverData || targetProj.thumbnailUrl || null,
        artboards: artboardsPayload,
        images: imagesPayload,
        permissions: targetProj.permissions || [],
        isRemotePersisted: targetProj.isRemotePersisted,
        isOwner: targetProj.isOwner,
      };
    }

    function applySavedProjectResult(
      targetProj: ProjectData,
      prevLocalId: string,
      resSummary: FotoweProjectSummary
    ) {
      const candidatePersisted = isValidServerProjectId(resSummary.id)
        ? String(resSummary.id)
        : isValidServerProjectId(targetProj.dbId)
        ? String(targetProj.dbId)
        : isValidServerProjectId(targetProj.id)
        ? String(targetProj.id)
        : prevLocalId;
      const persistedId = String(candidatePersisted);
      if (persistedId && persistedId !== prevLocalId) {
        plist = plist.filter((item) => String(item.id) !== String(prevLocalId));
        dirtyProjects.delete(prevLocalId);
        targetProj.id = persistedId;
      }
      if (isValidServerProjectId(persistedId)) {
        targetProj.dbId = normalizeWireProjectId(persistedId);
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
      const savedTs = resSummary.saved || Date.now();
      targetProj.saved = savedTs;

      const mergedSummary = buildSummaryFromProj(targetProj, savedTs, resSummary);
      upsertSummary(mergedSummary);
    }

    function syncProjectAssetsBridgeBackground(
      targetProj: ProjectData,
      artboardsPayload: FotoweArtboardPayload[]
    ) {
      const pid = getActiveProjectId(targetProj);
      if (!pid || !artboardsPayload.length) return;
      const collectedAssets: Array<{
        source_type?: 'device' | 'wedrive';
        wedrive_file_id?: string | number | null;
        url: string;
        path?: string | null;
        cors_url?: string | null;
        thumb_url?: string | null;
        name?: string;
        file_size?: number;
        slot_index?: number;
        artboard_id?: string;
      }> = [];
      artboardsPayload.forEach((b) => {
        b.slots.forEach((s) => {
          const url = s.photo_url || s.url || s.imageUrl || '';
          if (s.status === 'filled' && (s.wedrive_file_id || isRemotePhotoUrl(url))) {
            collectedAssets.push({
              source_type: s.source_type || (s.wedrive_file_id ? 'wedrive' : 'device'),
              wedrive_file_id: s.wedrive_file_id ?? null,
              url: isRemotePhotoUrl(url) ? url : '',
              path: s.path ?? null,
              cors_url: s.cors_url ?? (isRemotePhotoUrl(url) ? url : null),
              thumb_url: s.thumb_url ?? (isRemotePhotoUrl(url) ? url : null),
              name: s.name || 'foto.jpg',
              file_size: s.file_size || 0,
              slot_index: s.slot_index,
              artboard_id: b.id,
            });
          }
        });
      });
      if (!collectedAssets.length) return;
      fotoweApi
        .syncWedriveAssets(
          {
            projectId: pid,
            assets: collectedAssets,
            artboards: artboardsPayload,
            createBackup: true,
          },
          resolveCurrentUser()
        )
        .catch(() => {
          // Non-blocking background mirror/backup sync
        });
    }

    function buildSavePayloadFromCurrentState(targetProj: ProjectData): FotoweSaveProjectPayload {
      syncAb();
      const {
        artboards: artboardsPayload,
        images: imagesPayload,
        photoCount,
      } = buildImagesAndArtboardsPayload(targetProj);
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
      const coverData = generateCoverThumbnail(targetProj);
      const qPreset: FotoweQualityPreset = targetProj.qualityPreset || 'high';
      const losslessFlag =
        typeof targetProj.losslessExport === 'boolean'
          ? targetProj.losslessExport
          : qPreset === 'high';
      const canvasJsonString = JSON.stringify({
        paperSize,
        dpi: targetProj.dpi,
        quality_preset: qPreset,
        qualityPreset: qPreset,
        lossless_export: losslessFlag,
        losslessExport: losslessFlag,
        folder_id: targetProj.folderId ?? null,
        colorMode,
        color_mode: colorMode,
        visibility: targetProj.visibility,
        shared_editors: selectedEditors,
        permissions: targetProj.permissions || [],
        artboards: artboardsPayload,
        images: imagesPayload,
      });

      return {
        id: currentProjectId || 0,
        dbId: currentProjectId || 0,
        db_id: currentProjectId || 0,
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
        quality_preset: qPreset,
        lossless_export: losslessFlag,
        folder_id: targetProj.folderId ?? null,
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
          quality_preset: qPreset,
          lossless_export: losslessFlag,
          folder_id: targetProj.folderId ?? null,
          visibility: targetProj.visibility,
          shared_editors: selectedEditors,
        },
        color: colorMode,
        colorMode,
        color_mode: colorMode,
        paper_size: paperSize,
        paperSize,
        artboard_count: artboardsPayload.length,
        photo_count: photoCount,
        canvas_json: canvasJsonString,
        active: targetProj.active,
        thumbnail_url: coverData || targetProj.thumbnailUrl || null,
        artboards: artboardsPayload,
        images: imagesPayload,
        permissions: targetProj.permissions || [],
        isRemotePersisted: targetProj.isRemotePersisted,
        isOwner: targetProj.isOwner,
      };
    }

    function saveProject(manual: boolean, opts?: { suppressToast?: boolean }): Promise<boolean> {
      if (!proj || !canModify()) return Promise.resolve(false);
      // Guard against overwriting server project with 0 artboards, accidental empty slots, or unsaved empty "Pas Foto Baru"
      if (!proj.artboards || proj.artboards.length === 0) {
        if (manual && !opts?.suppressToast) {
          toast('Artboard kosong tidak dapat disimpan.', 'err');
        }
        return Promise.resolve(false);
      }
      if (isEmptyNewPasFotoBaruProj(proj)) {
        if (manual && !opts?.suppressToast) {
          toast('Tambahkan minimal 1 foto atau ubah nama project sebelum menyimpan "Pas Foto Baru".', 'err');
        }
        return Promise.resolve(false);
      }
      if (!manual && (proj.serverPhotoCount || 0) > 0 && countProjectPhotos(proj) === 0) {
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
          if (!targetProj.artboards || targetProj.artboards.length === 0) break;
          if (isEmptyNewPasFotoBaruProj(targetProj)) break;
          if (!manual && (targetProj.serverPhotoCount || 0) > 0 && countProjectPhotos(targetProj) === 0) {
            break;
          }
          syncAb();
          const prevLocalId = targetProj.id;

          busy = 'Menyimpan…';
          setSaveBarLoading(true);
          status();

          let builtPayload: FotoweSaveProjectPayload | null = null;
          try {
            builtPayload = await buildSavePayload(targetProj);
            // Capture signature AFTER uploads/compression settle so permanent URLs match cleanly
            const postUploadSig = sig();
            const resSummary = await fotoweApi.saveProject(builtPayload, resolveCurrentUser());
            applySavedProjectResult(targetProj, prevLocalId, resSummary);
            targetProj.serverPhotoCount = Math.max(
              countProjectPhotos(targetProj),
              targetProj.serverPhotoCount || 0
            );
            localBackupProjects.delete(String(prevLocalId));
            localBackupProjects.delete(String(targetProj.id));
            deleteLocalProjectBackup(scopeIdentityRef.current, resSummary.id || prevLocalId).catch(() => {});
            syncProjectAssetsBridgeBackground(targetProj, builtPayload.artboards);
            lastSucceeded = true;

            if (!disposed && proj && proj === targetProj) {
              busy = '';
              if (sig() === postUploadSig) {
                savedSig = postUploadSig;
                hasUnsavedChanges = false;
              }
              setSaveBarLoading(false);
              status();
              if (manual && !opts?.suppressToast && !trailingSaveRequested) {
                toast('Tersimpan di Cloud.');
              }
            }
          } catch (err: any) {
            lastSucceeded = false;
            const backupPayload = builtPayload || buildSavePayloadFromCurrentState(targetProj);
            const backedUp = await saveLocalProjectBackup(scopeIdentityRef.current, backupPayload).catch(
              () => false
            );
            if (backedUp) {
              localBackupProjects.add(String(targetProj.id));
            }
            const errMsg = formatFotoweError(
              err,
              'Gagal menyimpan project ke server.'
            );
            if (!disposed) {
              busy = '';
              setSaveBarLoading(false);
              status();
              toast(
                backedUp
                  ? `${errMsg} Salinan cadangan disimpan di penyimpanan lokal browser (IndexedDB).`
                  : errMsg,
                'err',
                { durationMs: 6500 }
              );
            }
          }
        } while (trailingSaveRequested && !disposed && proj && proj === targetProj && canModify());
      };

      activeSavePromise = runSave().finally(() => {
        activeSavePromise = null;
        busy = '';
        if (!disposed) {
          setSaveBarLoading(false);
          status();
        }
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
        proj.artboards.length > 0 &&
        !isEmptyNewPasFotoBaruProj(proj) &&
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
          p.artboards.length > 0 &&
          !isEmptyNewPasFotoBaruProj(p) &&
          !((p.serverPhotoCount || 0) > 0 && countProjectPhotos(p) === 0) &&
          (hasLoggedIn || p.canEdit || p.isEditor || p.isOwner || p.isAdmin)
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
          let payloadForBackup: FotoweSaveProjectPayload | null = null;
          try {
            payloadForBackup = await buildSavePayload(item);
            const postUploadSig = proj === item ? sig() : null;
            const resSummary = await fotoweApi.saveProject(payloadForBackup, resolveCurrentUser());
            applySavedProjectResult(item, prevLocalId, resSummary);
            item.serverPhotoCount = Math.max(
              countProjectPhotos(item),
              item.serverPhotoCount || 0
            );
            localBackupProjects.delete(String(prevLocalId));
            localBackupProjects.delete(String(item.id));
            deleteLocalProjectBackup(scopeIdentityRef.current, resSummary.id || prevLocalId).catch(() => {});
            syncProjectAssetsBridgeBackground(item, payloadForBackup.artboards);
            if (proj === item && postUploadSig && sig() === postUploadSig) {
              savedSig = postUploadSig;
              hasUnsavedChanges = false;
              status();
            }
            savedCount++;
          } catch {
            // Keep failed project in dirtyProjects & store IndexedDB backup so user never loses changes
            const backupPayload = payloadForBackup || buildSavePayloadFromCurrentState(item);
            await saveLocalProjectBackup(scopeIdentityRef.current, backupPayload).catch(() => false);
            localBackupProjects.add(String(item.id));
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
          await refreshList({ silent: true, forceRefresh: true });
        }
      } finally {
        isBatchSaving = false;
        setHomeBarLoading(isLoadingList);
        updateSaveAllButton();
      }
    }

    async function loadMediaForSlot(
      s: SlotState,
      fallbackThumbUrl?: string | null
    ): Promise<{ img: HTMLImageElement; name: string; blob: Blob | null } | null> {
      const primaryUrl = s.photoUrl || s.imageUrl || s.src || s.dataUrl || null;
      const candidateUrls = Array.from(
        new Set(
          [primaryUrl, s.corsUrl, s.thumbUrl, s.dataUrl, fallbackThumbUrl].filter((u): u is string =>
            Boolean(u && u.trim())
          )
        )
      );

      // Tier 1: Fetch blob via CORS-safe deduplicated loader (concurrency capped at 4)
      const blob = await fetchPhotoBlobCorsSafe({
        corsUrl: s.corsUrl,
        photoUrl: primaryUrl || fallbackThumbUrl || null,
        photoId: s.photoId,
      });
      if (blob) {
        const loaded = await load(blob, s.name || 'foto.jpg');
        if (loaded) return loaded;
      }

      // Tier 2: Direct HTMLImageElement load with crossOrigin="anonymous"
      for (const candidateUrl of candidateUrls) {
        const corsImg = await loadImageFromRemoteUrl(candidateUrl, 'anonymous');
        if (corsImg) {
          return { img: corsImg, name: s.name || 'foto.jpg', blob: null };
        }
      }

      // Tier 3: Plain Image fallback without CORS so image remains visible on canvas
      for (const candidateUrl of candidateUrls) {
        const plainImg = await loadImageFromRemoteUrl(candidateUrl, null);
        if (plainImg) {
          return { img: plainImg, name: s.name || 'foto.jpg', blob: null };
        }
      }

      return null;
    }

    async function ensureArtboardSlotsLoaded(
      targetProj: ProjectData,
      abIdx: number,
      opts?: { renderIfActive?: boolean }
    ): Promise<number> {
      const targetAb = targetProj.artboards[abIdx];
      if (!targetAb || disposed) return 0;

      const flightKey = `${targetProj.id}:${abIdx}:${targetAb.id}`;
      const existing = artboardHydrationMap.get(flightKey);
      if (existing) {
        return existing;
      }

      const task = (async () => {
        const mediaCache = new Map<
          string,
          Promise<{ img: HTMLImageElement; name: string; blob: Blob | null } | null>
        >();

        const slotsToLoad: Array<{ slotIdx: number; slot: SlotState }> = [];
        targetAb.slots.forEach((s, slotIdx) => {
          if (!s || s.img) return;
          const slotUrl = s.photoUrl || s.imageUrl || s.src || s.corsUrl || s.thumbUrl || s.dataUrl || null;
          if (s.status === 'filled' || s.photoId || slotUrl) {
            slotsToLoad.push({ slotIdx, slot: s });
          }
        });

        if (!slotsToLoad.length) return 0;

        let missing = 0;
        const tasks = slotsToLoad.map(({ slot }) => async () => {
          if (disposed || slot.img) return;
          const slotUrl =
            slot.photoUrl || slot.imageUrl || slot.src || slot.dataUrl || targetProj.thumbnailUrl || null;
          const cacheKey = slotUrl
            ? `url:${slotUrl}`
            : slot.photoId
            ? `id:${slot.photoId}`
            : `thumb:${slot.thumbUrl || ''}`;
          let mediaPromise = mediaCache.get(cacheKey);
          if (!mediaPromise) {
            mediaPromise = loadMediaForSlot(slot, targetProj.thumbnailUrl);
            mediaCache.set(cacheKey, mediaPromise);
          }
          const media = await mediaPromise;
          if (disposed) return;

          const wasClean = Boolean(
            proj === targetProj &&
              targetProj.isRemotePersisted &&
              savedSig !== null &&
              savedSig === sig()
          );

          if (media) {
            slot.img = media.img;
            if (!slot.blob && media.blob) slot.blob = media.blob;
            if (!slot.name) slot.name = media.name || 'foto.jpg';
            if (!slot.fileSize && media.blob) slot.fileSize = media.blob.size;
            slot.status = 'filled';
            if (wasClean && proj === targetProj) {
              savedSig = sig();
            }
          } else {
            missing++;
          }
        });

        await runWithConcurrency(tasks, FOTOWE_MAX_CONCURRENCY);

        if (!disposed && opts?.renderIfActive !== false && proj === targetProj) {
          if (targetProj.active === abIdx) {
            ui();
            kick();
          }
          const stripItem = $('abl')?.children[abIdx];
          if (stripItem && stripItem.firstChild) {
            thumb(stripItem.firstChild as HTMLCanvasElement, targetAb);
          }
        }
        return missing;
      })().finally(() => {
        artboardHydrationMap.delete(flightKey);
      });

      artboardHydrationMap.set(flightKey, task);
      return task;
    }

    async function hydrateServerDetail(detail: FotoweProjectDetail): Promise<{ project: ProjectData; missingCount: number }> {
      const resolveSlotImgUrl = (s: FotoweSlotPayload): string | null => {
        const nestedImg =
          s.image && typeof s.image === 'object'
            ? s.image.url ?? s.image.src ?? null
            : typeof s.image === 'string'
            ? s.image
            : null;
        return (
          s.photo_url ||
          s.photoUrl ||
          s.imageUrl ||
          s.image_url ||
          nestedImg ||
          s.url ||
          s.src ||
          null
        );
      };

      const imagesArr = Array.isArray(detail.images) ? detail.images : [];
      const assetsArr = Array.isArray(detail.assets) ? detail.assets : [];
      let assetIdx = 0;

      const hydratedArtboards: Artboard[] = (detail.artboards || []).map((b, abIdx) => {
        const tpl = P[b.t] ? b.t : '4R';
        const szIdx = S[b.s] ? b.s : 1;
        const rawSlots = Array.isArray(b.slots) ? b.slots : [];

        const maxIdx = rawSlots.reduce((mx, q, arrIdx) => {
          const idx =
            typeof q?.slot_index === 'number' && Number.isFinite(q.slot_index) && q.slot_index >= 0
              ? q.slot_index
              : arrIdx;
          return Math.max(mx, idx);
        }, -1);

        const hydratedSlots: SlotState[] = [];
        for (let i = 0; i <= maxIdx; i++) {
          hydratedSlots[i] = blank();
        }

        rawSlots.forEach((q, arrIdx) => {
          const targetIdx =
            typeof q?.slot_index === 'number' && Number.isFinite(q.slot_index) && q.slot_index >= 0
              ? q.slot_index
              : arrIdx;
          const rawIm: unknown = q?.im;
          const imIndex =
            typeof rawIm === 'number'
              ? rawIm
              : typeof rawIm === 'string' && rawIm.trim() !== ''
              ? Number(rawIm)
              : NaN;
          const hasImIndex = Number.isFinite(imIndex) && imIndex >= 0;
          const imgObj = hasImIndex && imagesArr[imIndex] ? imagesArr[imIndex] : null;
          const fromImgArr =
            typeof imgObj === 'string'
              ? imgObj
              : imgObj?.url ??
                imgObj?.file_url ??
                imgObj?.photo_url ??
                imgObj?.mirror_url ??
                imgObj?.src ??
                imgObj?.data_url ??
                null;
          const fromSlot = q ? resolveSlotImgUrl(q) || q.data_url || null : null;
          const hasMediaRef = Boolean(
            q &&
              q.status !== 'empty' &&
              (q.photo_id || fromImgArr || fromSlot || hasImIndex || q.wedrive_file_id || q.data_url || q.status === 'filled')
          );

          if (hasMediaRef && q) {
            const matchedAsset =
              (q.photo_id && assetsArr.find((a: any) => Number(a?.photo_id ?? a?.id) === Number(q.photo_id))) ||
              (q.wedrive_file_id &&
                assetsArr.find((a: any) => String(a?.wedrive_file_id ?? '') === String(q.wedrive_file_id))) ||
              assetsArr[assetIdx++] ||
              null;
            const fromAsset =
              typeof matchedAsset === 'string'
                ? matchedAsset
                : matchedAsset?.url ??
                  matchedAsset?.file_url ??
                  matchedAsset?.photo_url ??
                  matchedAsset?.mirror_url ??
                  matchedAsset?.source_url ??
                  null;

            // Priority: images[im].url -> slot.url -> assets[i].url -> thumbnail_url
            const resolvedUrl =
              fromImgArr || fromSlot || fromAsset || detail.thumbnail_url || null;
            const slotSourceType: 'device' | 'wedrive' =
              q.source_type === 'wedrive' || imgObj?.source_type === 'wedrive' || matchedAsset?.source_type === 'wedrive' || q.wedrive_file_id
                ? 'wedrive'
                : 'device';
            const slotDataUrl =
              !isRemotePhotoUrl(resolvedUrl) &&
              typeof (q.data_url || imgObj?.data_url || resolvedUrl) === 'string' &&
              String(q.data_url || imgObj?.data_url || resolvedUrl).startsWith('data:image/')
                ? String(q.data_url || imgObj?.data_url || resolvedUrl)
                : null;

            const rawZ = q.z ?? q.zoom ?? q.scale;
            const zVal = typeof rawZ === 'number' ? rawZ : Number(rawZ ?? 1) || 1;
            const rawOx = q.ox ?? q.offset_x ?? q.offsetX;
            const oxVal = typeof rawOx === 'number' ? rawOx : Number(rawOx ?? 0) || 0;
            const rawOy = q.oy ?? q.offset_y ?? q.offsetY;
            const oyVal = typeof rawOy === 'number' ? rawOy : Number(rawOy ?? 0) || 0;

            hydratedSlots[targetIdx] = {
              img: null,
              name: q.name || imgObj?.name || 'foto.jpg',
              blob: null,
              photoId: q.photo_id ?? imgObj?.photo_id ?? null,
              photoUrl: resolvedUrl,
              imageUrl: resolvedUrl,
              src: resolvedUrl,
              corsUrl: q.cors_url ?? resolvedUrl,
              thumbUrl: q.thumb_url ?? resolvedUrl,
              sourceType: slotSourceType,
              dataUrl: slotDataUrl,
              wedriveFileId: q.wedrive_file_id ?? imgObj?.wedrive_file_id ?? matchedAsset?.wedrive_file_id ?? null,
              path: q.path ?? imgObj?.path ?? matchedAsset?.path ?? null,
              fileSize: q.file_size || imgObj?.file_size || matchedAsset?.file_size || 0,
              z: zVal,
              ox: oxVal,
              oy: oyVal,
              status: 'filled',
            };
          } else {
            hydratedSlots[targetIdx] = blank();
          }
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

      if (!hydratedArtboards.length) {
        throw new Error('Data artboard project kosong atau gagal dimuat dari server.');
      }

      const resolvedColorMode: FotoweColorMode =
        normalizeColorModeValue(
          detail.color_mode ?? detail.colorMode ?? detail.canvas_json?.colorMode ?? detail.color
        ) || 'rgb';

      const activeArtboardIdx =
        typeof detail.active === 'number' &&
        detail.active >= 0 &&
        detail.active < hydratedArtboards.length
          ? detail.active
          : 0;

      const resolvedQualityPreset: FotoweQualityPreset =
        normalizeQualityPreset(
          detail.quality_preset ?? detail.qualityPreset ?? detail.canvas_json?.quality_preset
        ) || 'high';
      const resolvedLossless =
        typeof (detail.lossless_export ?? detail.losslessExport) === 'boolean'
          ? Boolean(detail.lossless_export ?? detail.losslessExport)
          : resolvedQualityPreset === 'high';
      const resolvedFolderId = normalizeFolderId(
        detail.folder_id ?? detail.folderId ?? detail.canvas_json?.folder_id ?? null
      );

      const access = resolveProjectAccess(detail, resolveCurrentUser());
      const projectObj: ProjectData = {
        id: detail.id,
        dbId: isValidServerProjectId(detail.id) ? normalizeWireProjectId(detail.id) : undefined,
        name: detail.name,
        dpi: detail.dpi || 300,
        qualityPreset: resolvedQualityPreset,
        losslessExport: resolvedLossless,
        folderId: resolvedFolderId,
        folderName: detail.folder_name ?? detail.folderName ?? null,
        colorMode: resolvedColorMode,
        active: activeArtboardIdx,
        saved: detail.saved,
        serverPhotoCount: Math.max(detail.server_photo_count || 0, detail.photos || 0),
        ownerUserId: detail.owner_user_id,
        ownerName: detail.owner_name,
        ownerEmail: detail.owner_email,
        isOwner: access.isOwner,
        isAdmin: access.isAdmin,
        isEditor: access.isEditor,
        canEdit: access.canEdit !== false,
        isReadOnly: access.canEdit === false,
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
        artboards: hydratedArtboards,
        isRemotePersisted: true,
      };

      // Eagerly hydrate ONLY active artboard with max 4 concurrency
      const missingCount = await ensureArtboardSlotsLoaded(projectObj, activeArtboardIdx, {
        renderIfActive: false,
      });
      return { project: projectObj, missingCount };
    }

    async function openProject(id: string): Promise<void> {
      if (activeSavePromise) {
        await activeSavePromise.catch(() => {});
      }

      const myToken = ++openRequestToken;
      isOpeningProject = true;
      setHomeBarLoading(true);
      toast('Membuka project dari server…');
      try {
        const detail = await fotoweApi.getProjectDetail(id, resolveCurrentUser());
        if (disposed || myToken !== openRequestToken) return;
        const { project: hydrated, missingCount } = await hydrateServerDetail(detail);
        if (disposed || myToken !== openRequestToken) return;
        if (!hydrated.artboards || hydrated.artboards.length === 0) {
          throw new Error('Data artboard project kosong atau gagal dimuat dari server.');
        }

        const dbProjectId = String(hydrated.id || id);
        hydrated.id = dbProjectId;
        hydrated.dbId = isValidServerProjectId(dbProjectId)
          ? normalizeWireProjectId(dbProjectId)
          : hydrated.dbId;
        hydrated.isRemotePersisted = true;

        ab = null;
        proj = hydrated;
        activeProjectId = normalizeWireProjectId(dbProjectId);
        persistLastActiveProjectId(dbProjectId);
        useAb(hydrated.active || 0);

        if (!isEditorHash()) {
          window.location.hash = 'editor';
        }
        route();

        // Set baseline savedSig AFTER route()/setup()/ui()/clamp so status immediately reads saved
        frame();
        savedSig = sig();
        hasUnsavedChanges = false;
        status();
        kick();

        const hasAnyImageLoaded = hydrated.artboards.some((b) => b.slots.some((s) => Boolean(s?.img)));
        const hasFallbackThumb = Boolean(hydrated.thumbnailUrl || detail.fallback_preview_url);
        if (missingCount > 0 && !hasAnyImageLoaded && !hasFallbackThumb) {
          toast(`${missingCount} foto pada project ini tidak dapat dimuat dari server.`, 'err');
        } else if (!canModify()) {
          toast('Mode baca saja: Anda dapat melihat, export PNG/ZIP, dan mencetak project ini.');
        } else {
          toast('Project berhasil dibuka.');
        }
      } catch (err: any) {
        if (!disposed && myToken === openRequestToken) {
          toast(
            formatFotoweError(err, 'Project tidak dapat dibuka dari server. Data project lama tidak diubah.'),
            'err',
            { durationMs: 5500 }
          );
        }
      } finally {
        if (myToken === openRequestToken) {
          isOpeningProject = false;
        }
        setHomeBarLoading(isLoadingList);
        if (!disposed) {
          restoreEditorActionButtons();
          if (proj) ui();
        }
      }
    }

    function closeContextMenu() {
      if (activeContextMenuCleanup) {
        activeContextMenuCleanup();
        activeContextMenuCleanup = null;
      }
    }

    function applyUpdatedSummaryToState(updated: FotoweProjectSummary) {
      upsertSummary(updated);
      const updatedId = String(updated.id ?? '').trim();
      if (
        proj &&
        (String(proj.id) === updatedId ||
          (proj.dbId && String(proj.dbId) === updatedId) ||
          String(getActiveProjectId(proj) || '') === updatedId)
      ) {
        proj.name = updated.name || proj.name;
        if (updated.dpi) proj.dpi = updated.dpi;
        if (updated.quality_preset) proj.qualityPreset = updated.quality_preset;
        if (typeof updated.lossless_export === 'boolean') proj.losslessExport = updated.lossless_export;
        if (updated.colorMode) proj.colorMode = updated.colorMode;
        if (updated.folder_id !== undefined) proj.folderId = updated.folder_id ?? null;
        if (updated.folder_name !== undefined) proj.folderName = updated.folder_name ?? null;
        if (savedSig !== null) savedSig = sig();
        if (!$('editor').hidden) {
          ui();
          renderStrip();
        }
      }
      renderProjects();
    }

    function openCreateFolderModal(targetProjSummary?: FotoweProjectSummary | null) {
      const targetSnapshot: FotoweProjectSummary | null = targetProjSummary
        ? { ...targetProjSummary }
        : null;
      closeContextMenu();
      const moveCheckHtml = targetSnapshot
        ? `<label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;font-weight:600;color:var(--ink);cursor:pointer"><input type="checkbox" id="mvAfterCreate" checked><span>Pindahkan “${esc(resolveProjectName(targetSnapshot, targetSnapshot.id))}” ke folder ini</span></label>`
        : '';
      modal({
        title: 'Buat Folder Baru',
        sub: 'Kelompokkan project workspace FOTOWE agar lebih rapi.',
        okLabel: 'Buat Folder',
        body:
          '<div class="lbl" style="margin-top:14px">Nama folder</div>' +
          '<input type="text" id="mfName" maxlength="60" placeholder="mis. Pas Foto Sekolah" autocomplete="off">' +
          moveCheckHtml,
        ok: (ov) => {
          const fname = ov.querySelector<HTMLInputElement>('#mfName')!.value.trim();
          if (!fname) return 'Nama folder wajib diisi.';
          const shouldMove = Boolean(
            targetSnapshot && ov.querySelector<HTMLInputElement>('#mvAfterCreate')?.checked
          );
          setHomeBarLoading(true);
          fotoweApi
            .createFolder(fname, resolveCurrentUser())
            .then(async (folder) => {
              if (disposed) return;
              foldersList = [
                ...foldersList.filter((f) => String(f.id) !== String(folder.id)),
                folder,
              ];
              if (shouldMove && targetSnapshot) {
                const updated = await fotoweApi.updateProjectSettings(
                  { id: targetSnapshot.id, folder_id: folder.id },
                  resolveCurrentUser()
                );
                updated.folder_id = folder.id;
                updated.folder_name = folder.name;
                recordRecentSettingsOverride(targetSnapshot.id, {
                  folder_id: folder.id,
                  folderId: folder.id,
                  folder_name: folder.name,
                  folderName: folder.name,
                });
                applyUpdatedSummaryToState(updated);
                toast(`Folder “${folder.name}” dibuat & project dipindahkan.`);
              } else {
                toast(`Folder “${folder.name}” berhasil dibuat.`);
              }
              await refreshList({ silent: true, forceRefresh: true });
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(formatFotoweError(err, 'Gagal membuat folder baru.'), 'err');
              }
            })
            .finally(() => {
              setHomeBarLoading(isLoadingList);
            });
        },
      });
    }

    function openRenameProjectModal(r: FotoweProjectSummary) {
      const targetSnapshot: FotoweProjectSummary = { ...r };
      closeContextMenu();
      const currentName = resolveProjectName(targetSnapshot, targetSnapshot.id);
      const ov = modal({
        title: 'Ganti Nama Project',
        okLabel: 'Simpan Nama',
        body:
          '<div class="lbl" style="margin-top:14px">Nama project</div>' +
          '<input type="text" id="mrName" maxlength="80" autocomplete="off">',
        ok: (mOv) => {
          const newName = mOv.querySelector<HTMLInputElement>('#mrName')!.value.trim();
          if (!newName) return 'Nama project tidak boleh kosong.';
          setHomeBarLoading(true);
          fotoweApi
            .updateProjectSettings({ id: targetSnapshot.id, name: newName }, resolveCurrentUser())
            .then((updated) => {
              if (disposed) return;
              updated.name = newName;
              recordRecentSettingsOverride(targetSnapshot.id, { name: newName });
              applyUpdatedSummaryToState(updated);
              toast(`Nama project diubah menjadi “${newName}”.`);
              void refreshList({ silent: true, forceRefresh: true });
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(formatFotoweError(err, 'Gagal mengganti nama project.'), 'err');
              }
            })
            .finally(() => {
              setHomeBarLoading(isLoadingList);
            });
        },
      });
      const inp = ov.querySelector<HTMLInputElement>('#mrName');
      if (inp) {
        inp.value = currentName;
        inp.select();
      }
    }

    function openMoveToFolderModal(r: FotoweProjectSummary) {
      const targetSnapshot: FotoweProjectSummary = { ...r };
      closeContextMenu();
      const currentFolderId = normalizeFolderId(targetSnapshot.folder_id) || '';
      const optionsHtml =
        `<option value="">Tanpa Folder</option>` +
        foldersList
          .map(
            (f) =>
              `<option value="${esc(f.id)}"${String(f.id) === currentFolderId ? ' selected' : ''}>${esc(f.name)}</option>`
          )
          .join('');
      modal({
        title: 'Pindahkan ke Folder',
        sub: `Pilih folder tujuan untuk “${resolveProjectName(targetSnapshot, targetSnapshot.id)}”.`,
        okLabel: 'Pindahkan',
        body:
          '<div class="lbl" style="margin-top:14px">Folder tujuan</div>' +
          `<select id="mfSel">${optionsHtml}</select>` +
          '<div style="margin-top:10px"><button type="button" class="b" id="mfQuickNew" style="height:32px;font-size:12px;padding:0 12px">+ Buat Folder Baru</button></div>',
        ok: (mOv) => {
          const val = mOv.querySelector<HTMLSelectElement>('#mfSel')?.value || '';
          const targetFolderId = val ? val : null;
          const targetFolderName = targetFolderId
            ? foldersList.find((f) => String(f.id) === String(targetFolderId))?.name || null
            : null;
          setHomeBarLoading(true);
          fotoweApi
            .updateProjectSettings(
              { id: targetSnapshot.id, folder_id: targetFolderId },
              resolveCurrentUser()
            )
            .then((updated) => {
              if (disposed) return;
              updated.folder_id = targetFolderId;
              updated.folder_name = targetFolderName;
              recordRecentSettingsOverride(targetSnapshot.id, {
                folder_id: targetFolderId,
                folderId: targetFolderId,
                folder_name: targetFolderName,
                folderName: targetFolderName,
              });
              applyUpdatedSummaryToState(updated);
              toast(
                targetFolderName
                  ? `Project dipindahkan ke folder “${targetFolderName}”.`
                  : 'Project dikeluarkan dari folder.'
              );
              void refreshList({ silent: true, forceRefresh: true });
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(formatFotoweError(err, 'Gagal memindahkan folder project.'), 'err');
              }
            })
            .finally(() => {
              setHomeBarLoading(isLoadingList);
            });
        },
      });
      const quickBtn = root.querySelector<HTMLButtonElement>('#mfQuickNew');
      if (quickBtn) {
        quickBtn.onclick = () => {
          const activeMo = quickBtn.closest('.mo');
          const cancelBtn = activeMo?.querySelector<HTMLButtonElement>('[data-x]');
          if (cancelBtn) cancelBtn.click();
          else if (activeMo) activeMo.remove();
          openCreateFolderModal(targetSnapshot);
        };
      }
    }

    function openProjectSettingsModal(r: FotoweProjectSummary) {
      const targetSnapshot: FotoweProjectSummary = { ...r };
      closeContextMenu();
      const targetId = String(targetSnapshot.id ?? '').trim();
      const currentName = resolveProjectName(targetSnapshot, targetId);
      const currentDpi = targetSnapshot.dpi || 300;
      const presetDpiStr = [300, 600, 800].includes(currentDpi) ? String(currentDpi) : 'c';
      const currentQuality: FotoweQualityPreset =
        targetSnapshot.quality_preset || targetSnapshot.qualityPreset || 'high';
      const currentLossless =
        typeof (targetSnapshot.lossless_export ?? targetSnapshot.losslessExport) === 'boolean'
          ? Boolean(targetSnapshot.lossless_export ?? targetSnapshot.losslessExport)
          : currentQuality === 'high';
      const currentColor: FotoweColorMode =
        normalizeColorModeValue(
          targetSnapshot.color_mode ?? targetSnapshot.colorMode ?? targetSnapshot.color
        ) || 'rgb';
      const currentFolderId = normalizeFolderId(targetSnapshot.folder_id) || '';
      const folderOptions =
        `<option value="">Tanpa Folder</option>` +
        foldersList
          .map(
            (f) =>
              `<option value="${esc(f.id)}"${String(f.id) === currentFolderId ? ' selected' : ''}>${esc(f.name)}</option>`
          )
          .join('');

      const ov = modal({
        title: 'Setting Kualitas & DPI',
        sub: 'Atur resolusi cetak hingga 800 DPI, mode kualitas, warna, dan folder project.',
        okLabel: 'Simpan Pengaturan',
        body:
          '<div class="lbl" style="margin-top:14px">Nama project</div>' +
          '<input type="text" id="msName" maxlength="80" autocomplete="off">' +
          '<div class="lbl">Resolusi Export (DPI)</div>' +
          seg(
            'sdpi',
            [
              ['300', '300 DPI'],
              ['600', '600 DPI'],
              ['800', '800 DPI'],
              ['c', 'Custom'],
            ],
            presetDpiStr
          ) +
          `<input type="number" id="msCd" min="72" max="1200" value="${currentDpi}" placeholder="72–1200" style="margin-top:8px"${presetDpiStr !== 'c' ? ' hidden' : ''}>` +
          '<div class="lbl">Preset Kualitas</div>' +
          seg(
            'sq',
            [
              ['low', 'Low'],
              ['medium', 'Medium'],
              ['high', 'High'],
            ],
            currentQuality
          ) +
          '<div class="lbl">Mode Export</div>' +
          seg(
            'sloss',
            [
              ['1', 'Lossless PNG'],
              ['0', 'Kompresi Sesuai Preset'],
            ],
            currentLossless ? '1' : '0'
          ) +
          '<div class="lbl">Color Mode</div>' +
          seg(
            'scol',
            [
              ['rgb', 'RGB'],
              ['grayscale', 'Grayscale'],
            ],
            currentColor
          ) +
          '<div class="lbl">Folder</div>' +
          `<select id="msFold">${folderOptions}</select>`,
        onseg: (mOv, k, v) => {
          if (k === 'sdpi') {
            const c = mOv.querySelector<HTMLInputElement>('#msCd')!;
            c.hidden = v !== 'c';
            if (v === 'c') c.focus();
          } else if (k === 'sq') {
            const lossBtns = mOv.querySelectorAll<HTMLElement>('.seg[data-k="sloss"] .b');
            const autoLoss = v === 'high' ? '1' : '0';
            lossBtns.forEach((b) => b.classList.toggle('on', b.dataset.v === autoLoss));
          }
        },
        ok: async (mOv) => {
          const newName = mOv.querySelector<HTMLInputElement>('#msName')!.value.trim();
          if (!newName) return 'Nama project wajib diisi.';
          const dv = sv(mOv, 'sdpi');
          const dpiVal =
            dv === 'c' ? Math.round(+mOv.querySelector<HTMLInputElement>('#msCd')!.value) : +dv;
          if (!(dpiVal >= 72 && dpiVal <= 1200)) return 'DPI custom harus antara 72 dan 1200.';
          const qVal = (normalizeQualityPreset(sv(mOv, 'sq')) || 'high') as FotoweQualityPreset;
          const losslessVal = sv(mOv, 'sloss') === '1';
          const colorVal: FotoweColorMode = sv(mOv, 'scol') === 'grayscale' ? 'grayscale' : 'rgb';
          const folderSelVal = mOv.querySelector<HTMLSelectElement>('#msFold')?.value || '';
          const folderIdVal = folderSelVal ? folderSelVal : null;
          const folderNameVal = folderIdVal
            ? foldersList.find((f) => String(f.id) === String(folderIdVal))?.name || null
            : null;

          // If this is an unsaved new project in editor, apply locally right away
          if (
            proj &&
            !proj.isRemotePersisted &&
            (String(proj.id) === targetId || String(getActiveProjectId(proj) || '') === targetId)
          ) {
            proj.name = newName;
            proj.dpi = dpiVal;
            proj.qualityPreset = qVal;
            proj.losslessExport = losslessVal;
            proj.colorMode = colorVal;
            proj.folderId = folderIdVal;
            proj.folderName = folderNameVal;
            ui();
            renderStrip();
            toast('Pengaturan project diperbarui.');
            return;
          }

          if (!isValidServerProjectId(targetId)) {
            return 'ID project tidak valid untuk menyimpan pengaturan.';
          }

          setHomeBarLoading(true);
          try {
            const updated = await fotoweApi.updateProjectSettings(
              {
                id: targetId,
                name: newName,
                dpi: dpiVal,
                quality_preset: qVal,
                color_mode: colorVal,
                lossless_export: losslessVal,
                folder_id: folderIdVal,
              },
              resolveCurrentUser()
            );
            if (disposed) return;

            const savedPatch: Partial<FotoweProjectSummary> = {
              name: newName,
              dpi: dpiVal,
              quality_preset: qVal,
              qualityPreset: qVal,
              lossless_export: losslessVal,
              losslessExport: losslessVal,
              color: colorVal,
              colorMode: colorVal,
              color_mode: colorVal,
              folder_id: folderIdVal,
              folderId: folderIdVal,
              folder_name: folderNameVal,
              folderName: folderNameVal,
            };
            const existingEntry = plist.find((x) => String(x.id) === targetId) || targetSnapshot;
            const mergedSummary: FotoweProjectSummary = {
              ...existingEntry,
              ...updated,
              id: targetId,
              n: updated.artboards?.length || existingEntry.n || updated.n || 1,
              photos:
                (updated.photos && updated.photos > 0 ? updated.photos : existingEntry.photos) ?? 0,
              thumbnail_url: updated.thumbnail_url || existingEntry.thumbnail_url || null,
              fallback_preview_url:
                updated.fallback_preview_url || existingEntry.fallback_preview_url || null,
              artboards:
                updated.artboards && updated.artboards.length > 0
                  ? updated.artboards
                  : existingEntry.artboards || [],
              owner_name:
                existingEntry.owner_name && existingEntry.owner_name !== 'ADMIN'
                  ? existingEntry.owner_name
                  : updated.owner_name,
              owner_email: existingEntry.owner_email || updated.owner_email,
              ...savedPatch,
            };
            recordRecentSettingsOverride(targetId, savedPatch);
            applyUpdatedSummaryToState(mergedSummary);
            toast(`Pengaturan “${newName}” (${dpiVal} DPI · ${qVal.toUpperCase()}) disimpan.`);
            void refreshList({ silent: true, forceRefresh: true });
          } catch (err: any) {
            const errMsg = formatFotoweError(err, 'Gagal menyimpan pengaturan project.');
            if (!disposed) {
              toast(errMsg, 'err');
            }
            return errMsg;
          } finally {
            setHomeBarLoading(isLoadingList);
          }
        },
      });
      const nameInp = ov.querySelector<HTMLInputElement>('#msName');
      if (nameInp) nameInp.value = currentName;
    }

    function confirmDeleteProject(r: FotoweProjectSummary) {
      const targetSnapshot: FotoweProjectSummary = { ...r };
      closeContextMenu();
      const cardName = resolveProjectName(targetSnapshot, targetSnapshot.id);
      modal({
        title: 'Hapus project?',
        sub: `“${cardName}” beserta semua artboard dan fotonya akan dihapus permanen dari server workspace.`,
        okLabel: 'Hapus',
        ok: () => {
          setHomeBarLoading(true);
          fotoweApi
            .deleteProject(targetSnapshot.id, resolveCurrentUser())
            .then(() => {
              if (disposed) return;
              plist = plist.filter((x) => String(x.id) !== String(targetSnapshot.id));
              if (proj && String(proj.id) === String(targetSnapshot.id)) {
                proj = null;
                activeProjectId = 0;
                ab = null;
                savedSig = null;
              }
              renderProjects();
              toast('Project berhasil dihapus dari semua perangkat.');
              void refreshList({ silent: true, forceRefresh: true });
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
    }

    function handleDuplicateSingleProject(r: FotoweProjectSummary) {
      const targetSnapshot: FotoweProjectSummary = { ...r };
      closeContextMenu();
      const cardName = resolveProjectName(targetSnapshot, targetSnapshot.id);
      setHomeBarLoading(true);
      toast(`Menduplikasi “${cardName}”…`);
      fotoweApi
        .duplicateProject(targetSnapshot, resolveCurrentUser())
        .then((created) => {
          if (disposed) return;
          upsertSummary(created);
          renderProjects();
          toast(`Project diduplikasi menjadi “${resolveProjectName(created, created.id)}”.`);
          void refreshList({ silent: true, forceRefresh: true });
        })
        .catch((err: any) => {
          if (!disposed) {
            toast(formatFotoweError(err, 'Gagal menduplikasi project.'), 'err');
          }
        })
        .finally(() => {
          setHomeBarLoading(isLoadingList);
        });
    }

    function openProjectContextMenu(
      r: FotoweProjectSummary,
      clientX: number,
      clientY: number
    ) {
      const targetSnapshot: FotoweProjectSummary = { ...r };
      closeContextMenu();
      if (disposed) return;

      const menu = document.createElement('div');
      menu.className = 'fotowe-ctx-menu';
      menu.setAttribute('role', 'menu');
      menu.addEventListener('mousedown', (ev) => ev.stopPropagation());
      menu.addEventListener('pointerdown', (ev) => ev.stopPropagation());

      const pid = String(targetSnapshot.id);
      const isSelected = selectedProjectIds.has(pid);

      const items: Array<
        | { sep: true }
        | { label: string; danger?: boolean; action: () => void }
      > = [
        { label: 'Buka Project', action: () => { closeContextMenu(); void openProject(targetSnapshot.id); } },
        {
          label: isSelected ? 'Batal Centang Project' : 'Centang / Pilih Project',
          action: () => {
            closeContextMenu();
            if (selectedProjectIds.has(pid)) selectedProjectIds.delete(pid);
            else selectedProjectIds.add(pid);
            updateBatchSelectionUI();
          },
        },
        { label: 'Duplikat Project', action: () => handleDuplicateSingleProject(targetSnapshot) },
        { label: 'Setting Kualitas & DPI', action: () => openProjectSettingsModal(targetSnapshot) },
        { label: 'Ganti Nama Project', action: () => openRenameProjectModal(targetSnapshot) },
        { label: 'Buat Folder Baru', action: () => openCreateFolderModal(targetSnapshot) },
        { label: 'Pindahkan ke Folder', action: () => openMoveToFolderModal(targetSnapshot) },
      ];
      if (targetSnapshot.can_delete) {
        items.push({ sep: true });
        items.push({
          label: 'Hapus Project',
          danger: true,
          action: () => confirmDeleteProject(targetSnapshot),
        });
      }

      items.forEach((it) => {
        if ('sep' in it) {
          const sep = document.createElement('div');
          sep.className = 'fotowe-ctx-sep';
          menu.appendChild(sep);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fotowe-ctx-item' + (it.danger ? ' is-danger' : '');
        btn.textContent = it.label;
        btn.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          it.action();
        };
        menu.appendChild(btn);
      });

      menu.style.left = `${Math.max(8, clientX)}px`;
      menu.style.top = `${Math.max(8, clientY)}px`;
      root.appendChild(menu);

      // Clamp menu inside viewport
      const rectBox = menu.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const clampedX = Math.max(8, Math.min(clientX, vw - rectBox.width - 8));
      const clampedY = Math.max(8, Math.min(clientY, vh - rectBox.height - 8));
      menu.style.left = `${clampedX}px`;
      menu.style.top = `${clampedY}px`;

      const onOutsidePointer = (ev: PointerEvent) => {
        if (!menu.contains(ev.target as Node)) {
          closeContextMenu();
        }
      };
      const onEscKey = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeContextMenu();
        }
      };
      const onScrollOrResize = () => closeContextMenu();

      const tid = safeSetTimeout(() => {
        document.addEventListener('pointerdown', onOutsidePointer, true);
      }, 0);
      document.addEventListener('keydown', onEscKey, true);
      window.addEventListener('resize', onScrollOrResize);
      $('home')?.addEventListener('scroll', onScrollOrResize, { passive: true });

      activeContextMenuCleanup = () => {
        safeClearTimeout(tid);
        document.removeEventListener('pointerdown', onOutsidePointer, true);
        document.removeEventListener('keydown', onEscKey, true);
        window.removeEventListener('resize', onScrollOrResize);
        $('home')?.removeEventListener('scroll', onScrollOrResize);
        if (menu.parentNode) menu.remove();
      };
    }

    function renderFolderBar(allVisible: FotoweProjectSummary[]) {
      const bar = $('pjFolders');
      if (!bar) return;
      bar.innerHTML = '';

      if (
        selectedFolderFilter !== 'all' &&
        selectedFolderFilter !== 'none' &&
        !foldersList.some((f) => String(f.id) === selectedFolderFilter)
      ) {
        selectedFolderFilter = 'all';
      }

      const makeBtn = (label: string, active: boolean, onClick: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'b' + (active ? ' on' : '');
        b.textContent = label;
        b.onclick = onClick;
        return b;
      };

      const unfolderedCount = allVisible.filter((p) => !normalizeFolderId(p.folder_id)).length;
      bar.appendChild(
        makeBtn(`Semua (${allVisible.length})`, selectedFolderFilter === 'all', () => {
          selectedFolderFilter = 'all';
          renderProjects();
        })
      );
      if (foldersList.length > 0 || unfolderedCount < allVisible.length) {
        bar.appendChild(
          makeBtn(`Tanpa Folder (${unfolderedCount})`, selectedFolderFilter === 'none', () => {
            selectedFolderFilter = 'none';
            renderProjects();
          })
        );
      }

      foldersList.forEach((folder) => {
        const fid = String(folder.id);
        const count = allVisible.filter((p) => normalizeFolderId(p.folder_id) === fid).length;
        bar.appendChild(
          makeBtn(`${folder.name} (${count})`, selectedFolderFilter === fid, () => {
            selectedFolderFilter = fid;
            renderProjects();
          })
        );
      });

      bar.appendChild(
        makeBtn('+ Folder', false, () => openCreateFolderModal(null))
      );
    }

    async function refreshFolders(): Promise<void> {
      try {
        const fetched = await fotoweApi.listFolders(resolveCurrentUser());
        if (!disposed) {
          foldersList = fetched;
        }
      } catch {
        // Keep previously loaded folder list silently if offline
      }
    }

    async function refreshList(opts?: { silent?: boolean; forceRefresh?: boolean }): Promise<void> {
      if (disposed || isRefreshingList) return;
      isRefreshingList = true;
      const silent = Boolean(opts?.silent);
      const forceRefresh = Boolean(opts?.forceRefresh);
      if (!silent) {
        isLoadingList = true;
        listError = '';
        renderProjects();
      }
      try {
        const [listResult] = await Promise.all([
          fotoweApi.listProjects(resolveCurrentUser(), { forceRefresh }),
          refreshFolders(),
        ]);
        if (disposed) return;
        const mergedList = applyRecentSettingsOverrides(listResult);
        if (mergedList.length > 0 || plist.length === 0) {
          plist = mergedList;
        }
        isLoadingList = false;
        listError = '';
      } catch (err: any) {
        if (disposed) return;
        isLoadingList = false;
        listError = formatFotoweError(
          err,
          'Tidak dapat terhubung ke server FOTOWE. Periksa koneksi internet Anda lalu coba lagi.'
        );
      } finally {
        isRefreshingList = false;
        if (!disposed) renderProjects();
      }
    }

    function getVisibleHomeProjects(): {
      allVisibleProjects: FotoweProjectSummary[];
      visibleProjects: FotoweProjectSummary[];
    } {
      const allVisibleProjects = plist.filter((p) => !isEmptyUntitledProject(p));
      const visibleProjects =
        selectedFolderFilter === 'all'
          ? allVisibleProjects
          : selectedFolderFilter === 'none'
          ? allVisibleProjects.filter((p) => !normalizeFolderId(p.folder_id))
          : allVisibleProjects.filter(
              (p) => normalizeFolderId(p.folder_id) === selectedFolderFilter
            );
      return { allVisibleProjects, visibleProjects };
    }

    function updateBatchSelectionUI() {
      if (disposed) return;
      const { allVisibleProjects, visibleProjects } = getVisibleHomeProjects();
      const validVisibleSet = new Set(allVisibleProjects.map((p) => String(p.id)));
      Array.from(selectedProjectIds).forEach((sid) => {
        if (!validVisibleSet.has(sid)) {
          selectedProjectIds.delete(sid);
        }
      });

      const cards = root.querySelectorAll<HTMLElement>('#pl .pjc[data-pid]');
      cards.forEach((card) => {
        const pid = card.dataset.pid || '';
        const checked = selectedProjectIds.has(pid);
        card.classList.toggle('is-selected', checked);
        const chk = card.querySelector<HTMLButtonElement>('.pjc-check');
        if (chk) {
          chk.classList.toggle('is-checked', checked);
          chk.setAttribute('aria-checked', checked ? 'true' : 'false');
        }
      });

      const selCount = selectedProjectIds.size;
      const allVisibleSelected =
        visibleProjects.length > 0 &&
        visibleProjects.every((p) => selectedProjectIds.has(String(p.id)));

      const selAllBtn = $('pjSelectAll') as HTMLButtonElement | null;
      if (selAllBtn) {
        selAllBtn.hidden = visibleProjects.length === 0;
        selAllBtn.disabled = isLoadingList || isBatchActionRunning;
        selAllBtn.textContent = allVisibleSelected ? 'Semua Terpilih' : 'Pilih Semua';
        selAllBtn.classList.toggle('on', allVisibleSelected);
      }

      const clearSelBtn = $('pjClearSel') as HTMLButtonElement | null;
      if (clearSelBtn) {
        clearSelBtn.hidden = selCount === 0;
        clearSelBtn.disabled = isBatchActionRunning;
      }

      const bar = $('pjBatchBar');
      if (bar) {
        const homeVisible = !$('home')?.hidden;
        bar.hidden = !homeVisible || selCount === 0;
        const countEl = $('pjBatchCount');
        if (countEl) {
          countEl.textContent = `${selCount} project dipilih`;
        }
        ['batchMoveBtn', 'batchDupBtn', 'batchQualBtn', 'batchDelBtn', 'batchCancelBtn'].forEach(
          (id) => {
            const btn = $(id) as HTMLButtonElement | null;
            if (btn) btn.disabled = isBatchActionRunning;
          }
        );
      }
    }

    function runBatchDelete() {
      const selectedIds = Array.from(selectedProjectIds).filter((id) =>
        isValidServerProjectId(id)
      );
      if (!selectedIds.length || isBatchActionRunning) return;
      modal({
        title: `Hapus ${selectedIds.length} project terpilih?`,
        sub: `${selectedIds.length} project beserta seluruh artboard dan fotonya akan dihapus permanen dari server workspace.`,
        okLabel: 'Hapus Terpilih',
        ok: () => {
          isBatchActionRunning = true;
          updateBatchSelectionUI();
          setHomeBarLoading(true);
          const delBtn = $('batchDelBtn') as HTMLButtonElement | null;
          if (delBtn) delBtn.textContent = 'Menghapus…';
          fotoweApi
            .batchDeleteProjects(selectedIds, resolveCurrentUser())
            .then(async (res) => {
              if (disposed) return;
              const deletedSet = new Set(res.succeededIds.map((id) => String(id)));
              plist = plist.filter((p) => !deletedSet.has(String(p.id)));
              if (proj && deletedSet.has(String(proj.id))) {
                proj = null;
                activeProjectId = 0;
                ab = null;
                savedSig = null;
              }
              if (res.failed.length > 0) {
                toast(
                  `${res.succeededIds.length} project dihapus, ${res.failed.length} gagal dihapus.`,
                  'err',
                  { durationMs: 5000 }
                );
              } else {
                toast(`${res.succeededIds.length} project terpilih berhasil dihapus.`);
              }
              await refreshList({ silent: true, forceRefresh: true });
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(formatFotoweError(err, 'Gagal menghapus project terpilih.'), 'err');
              }
            })
            .finally(() => {
              isBatchActionRunning = false;
              selectedProjectIds.clear();
              if (delBtn) delBtn.textContent = 'Hapus Terpilih';
              setHomeBarLoading(isLoadingList);
              if (!disposed) {
                renderProjects();
                updateBatchSelectionUI();
              }
            });
        },
      });
    }

    function openBatchMoveFolderModal() {
      const selectedIds = Array.from(selectedProjectIds).filter((id) =>
        isValidServerProjectId(id)
      );
      if (!selectedIds.length || isBatchActionRunning) return;
      const optionsHtml =
        `<option value="">Tanpa Folder</option>` +
        foldersList
          .map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
          .join('');
      modal({
        title: `Pindahkan ${selectedIds.length} Project ke Folder`,
        sub: 'Pilih folder tujuan untuk semua project yang dicentang.',
        okLabel: 'Pindahkan Semua',
        body:
          '<div class="lbl" style="margin-top:14px">Folder tujuan</div>' +
          `<select id="mbFold">${optionsHtml}</select>`,
        ok: (mOv) => {
          const val = mOv.querySelector<HTMLSelectElement>('#mbFold')?.value || '';
          const targetFolderId = val ? val : null;
          const targetFolderName = targetFolderId
            ? foldersList.find((f) => String(f.id) === String(targetFolderId))?.name || null
            : null;
          isBatchActionRunning = true;
          updateBatchSelectionUI();
          setHomeBarLoading(true);
          const moveBtn = $('batchMoveBtn') as HTMLButtonElement | null;
          if (moveBtn) moveBtn.textContent = 'Memindahkan…';
          fotoweApi
            .batchUpdateProjectSettings(
              selectedIds,
              { folder_id: targetFolderId },
              resolveCurrentUser()
            )
            .then(async (res) => {
              if (disposed) return;
              res.updated.forEach((u) => {
                u.folder_id = targetFolderId;
                u.folder_name = targetFolderName;
                recordRecentSettingsOverride(u.id, {
                  folder_id: targetFolderId,
                  folderId: targetFolderId,
                  folder_name: targetFolderName,
                  folderName: targetFolderName,
                });
                applyUpdatedSummaryToState(u);
              });
              if (res.failed.length > 0) {
                toast(
                  `${res.updated.length} project dipindahkan, ${res.failed.length} gagal.`,
                  'err',
                  { durationMs: 5000 }
                );
              } else {
                toast(
                  targetFolderName
                    ? `${res.updated.length} project dipindahkan ke folder “${targetFolderName}”.`
                    : `${res.updated.length} project dikeluarkan dari folder.`
                );
              }
              await refreshList({ silent: true, forceRefresh: true });
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(formatFotoweError(err, 'Gagal memindahkan folder project terpilih.'), 'err');
              }
            })
            .finally(() => {
              isBatchActionRunning = false;
              selectedProjectIds.clear();
              if (moveBtn) moveBtn.textContent = 'Pindah Folder';
              setHomeBarLoading(isLoadingList);
              if (!disposed) {
                renderProjects();
                updateBatchSelectionUI();
              }
            });
        },
      });
    }

    function runBatchDuplicate() {
      const selectedIds = Array.from(selectedProjectIds).filter((id) =>
        isValidServerProjectId(id)
      );
      if (!selectedIds.length || isBatchActionRunning) return;
      isBatchActionRunning = true;
      updateBatchSelectionUI();
      setHomeBarLoading(true);
      const dupBtn = $('batchDupBtn') as HTMLButtonElement | null;
      if (dupBtn) dupBtn.textContent = 'Menduplikat…';
      toast(`Menduplikasi ${selectedIds.length} project…`);
      fotoweApi
        .batchDuplicateProjects(selectedIds, resolveCurrentUser())
        .then(async (res) => {
          if (disposed) return;
          res.duplicated.forEach((item) => upsertSummary(item));
          if (res.failed.length > 0) {
            toast(
              `${res.duplicated.length} project diduplikasi, ${res.failed.length} gagal.`,
              'err',
              { durationMs: 5000 }
            );
          } else {
            toast(`${res.duplicated.length} project berhasil diduplikasi.`);
          }
          await refreshList({ silent: true, forceRefresh: true });
        })
        .catch((err: any) => {
          if (!disposed) {
            toast(formatFotoweError(err, 'Gagal menduplikasi project terpilih.'), 'err');
          }
        })
        .finally(() => {
          isBatchActionRunning = false;
          selectedProjectIds.clear();
          if (dupBtn) dupBtn.textContent = 'Duplikat';
          setHomeBarLoading(isLoadingList);
          if (!disposed) {
            renderProjects();
            updateBatchSelectionUI();
          }
        });
    }

    function openBatchQualityModal() {
      const selectedIds = Array.from(selectedProjectIds).filter((id) =>
        isValidServerProjectId(id)
      );
      if (!selectedIds.length || isBatchActionRunning) return;
      modal({
        title: `Ubah DPI & Kualitas (${selectedIds.length} Project)`,
        sub: 'Terapkan resolusi export, preset kualitas, dan mode warna sekaligus ke project terpilih.',
        okLabel: 'Terapkan ke Semua',
        body:
          '<div class="lbl" style="margin-top:14px">Resolusi Export (DPI)</div>' +
          seg(
            'bdpi',
            [
              ['300', '300 DPI'],
              ['600', '600 DPI'],
              ['800', '800 DPI'],
              ['c', 'Custom'],
            ],
            '800'
          ) +
          '<input type="number" id="mbCd" min="72" max="1200" value="800" placeholder="72–1200" style="margin-top:8px" hidden>' +
          '<div class="lbl">Preset Kualitas</div>' +
          seg(
            'bq',
            [
              ['low', 'Low'],
              ['medium', 'Medium'],
              ['high', 'High'],
            ],
            'high'
          ) +
          '<div class="lbl">Mode Export</div>' +
          seg(
            'bloss',
            [
              ['1', 'Lossless PNG'],
              ['0', 'Kompresi Sesuai Preset'],
            ],
            '1'
          ) +
          '<div class="lbl">Color Mode</div>' +
          seg(
            'bcol',
            [
              ['rgb', 'RGB'],
              ['grayscale', 'Grayscale'],
            ],
            'rgb'
          ),
        onseg: (mOv, k, v) => {
          if (k === 'bdpi') {
            const c = mOv.querySelector<HTMLInputElement>('#mbCd')!;
            c.hidden = v !== 'c';
            if (v === 'c') c.focus();
          } else if (k === 'bq') {
            const lossBtns = mOv.querySelectorAll<HTMLElement>('.seg[data-k="bloss"] .b');
            const autoLoss = v === 'high' ? '1' : '0';
            lossBtns.forEach((b) => b.classList.toggle('on', b.dataset.v === autoLoss));
          }
        },
        ok: (mOv) => {
          const dv = sv(mOv, 'bdpi');
          const dpiVal =
            dv === 'c' ? Math.round(+mOv.querySelector<HTMLInputElement>('#mbCd')!.value) : +dv;
          if (!(dpiVal >= 72 && dpiVal <= 1200)) return 'DPI custom harus antara 72 dan 1200.';
          const qVal = (normalizeQualityPreset(sv(mOv, 'bq')) || 'high') as FotoweQualityPreset;
          const losslessVal = sv(mOv, 'bloss') === '1';
          const colorVal: FotoweColorMode = sv(mOv, 'bcol') === 'grayscale' ? 'grayscale' : 'rgb';

          isBatchActionRunning = true;
          updateBatchSelectionUI();
          setHomeBarLoading(true);
          const qualBtn = $('batchQualBtn') as HTMLButtonElement | null;
          if (qualBtn) qualBtn.textContent = 'Menyimpan…';
          fotoweApi
            .batchUpdateProjectSettings(
              selectedIds,
              {
                dpi: dpiVal,
                quality_preset: qVal,
                lossless_export: losslessVal,
                color_mode: colorVal,
              },
              resolveCurrentUser()
            )
            .then(async (res) => {
              if (disposed) return;
              res.updated.forEach((u) => {
                u.dpi = dpiVal;
                u.quality_preset = qVal;
                u.lossless_export = losslessVal;
                u.colorMode = colorVal;
                u.color_mode = colorVal;
                recordRecentSettingsOverride(u.id, {
                  dpi: dpiVal,
                  quality_preset: qVal,
                  qualityPreset: qVal,
                  lossless_export: losslessVal,
                  losslessExport: losslessVal,
                  color: colorVal,
                  colorMode: colorVal,
                  color_mode: colorVal,
                });
                applyUpdatedSummaryToState(u);
              });
              if (res.failed.length > 0) {
                toast(
                  `${res.updated.length} project diperbarui, ${res.failed.length} gagal.`,
                  'err',
                  { durationMs: 5000 }
                );
              } else {
                toast(
                  `${res.updated.length} project diatur ke ${dpiVal} DPI · ${qVal.toUpperCase()} (${colorVal.toUpperCase()}).`
                );
              }
              await refreshList({ silent: true, forceRefresh: true });
            })
            .catch((err: any) => {
              if (!disposed) {
                toast(
                  formatFotoweError(err, 'Gagal memperbarui pengaturan kualitas project.'),
                  'err'
                );
              }
            })
            .finally(() => {
              isBatchActionRunning = false;
              selectedProjectIds.clear();
              if (qualBtn) qualBtn.textContent = 'DPI / Kualitas';
              setHomeBarLoading(isLoadingList);
              if (!disposed) {
                renderProjects();
                updateBatchSelectionUI();
              }
            });
        },
      });
    }

    function renderProjects() {
      if (disposed) return;
      const sec = $('pj');
      const g = $('pl');
      const stateEl = $('pjState');
      g.innerHTML = '';
      sec.hidden = false;
      setHomeBarLoading(isLoadingList);

      const { allVisibleProjects, visibleProjects } = getVisibleHomeProjects();
      renderFolderBar(allVisibleProjects);

      if (isLoadingList && !allVisibleProjects.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box';
        stateEl.innerHTML = '<span>Memuat daftar project tersimpan dari server…</span>';
        updateBatchSelectionUI();
        return;
      }

      if (listError && !allVisibleProjects.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box is-error';
        stateEl.innerHTML = '';
        const msgSpan = document.createElement('span');
        msgSpan.textContent = listError;
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'b';
        retryBtn.textContent = 'Coba Lagi';
        retryBtn.onclick = () => refreshList({ silent: false, forceRefresh: true });
        stateEl.appendChild(msgSpan);
        stateEl.appendChild(retryBtn);
        updateBatchSelectionUI();
        return;
      }

      if (!allVisibleProjects.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box';
        stateEl.innerHTML = '<span>Belum ada project tersimpan untuk akun ini</span>';
        updateBatchSelectionUI();
        return;
      }

      if (!visibleProjects.length) {
        stateEl.hidden = false;
        stateEl.className = 'pj-status-box';
        stateEl.innerHTML = '<span>Tidak ada project di folder ini</span>';
        updateBatchSelectionUI();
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
        retryBtn.onclick = () => refreshList({ silent: false, forceRefresh: true });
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
          slot.photo_url ||
          slot.photoUrl ||
          slot.imageUrl ||
          slot.image_url ||
          imgObjUrl ||
          slot.url ||
          slot.src ||
          slot.thumb_url ||
          slot.cors_url ||
          '';
        return typeof candidate === 'string' ? candidate.trim() : '';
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
            const slotUrl =
              resolveSlotPreviewUrl(slotData) || (idx === 0 ? r.fallback_preview_url || '' : '');
            const isSlotFilled = Boolean(
              slotUrl ||
                (slotData &&
                  slotData.status === 'filled' &&
                  (slotData.photo_id || slotData.wedrive_file_id)) ||
                (idx < (r.photos || 0) && !slotsArr.length)
            );
            if (isSlotFilled) {
              // Avoid bulk mass-loading wd_*.jpg slots across all workspace cards on Home
              slotEl.classList.add('is-filled');
            }
            gridEl.appendChild(slotEl);
          }

          sheet.appendChild(gridEl);
          illEl.appendChild(sheet);
        };

        const rawThumbUrl =
          typeof r.thumbnail_url === 'string' ? r.thumbnail_url.trim() : '';
        const rawFallbackUrl =
          typeof r.fallback_preview_url === 'string' ? r.fallback_preview_url.trim() : '';
        const primaryThumbSrc = rawThumbUrl || rawFallbackUrl;
        const previewSrc = primaryThumbSrc
          ? buildFotowePreviewUrl(primaryThumbSrc, 320, 62)
          : null;

        const candidates: string[] = [];
        if (previewSrc) candidates.push(previewSrc);
        if (rawThumbUrl && !candidates.includes(rawThumbUrl)) {
          candidates.push(rawThumbUrl);
        }

        if (candidates.length > 0) {
          let candIdx = 0;
          const img = document.createElement('img');
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = r.name || 'Preview Project';
          img.style.objectFit = 'contain';
          if (isGray) {
            img.style.filter = 'grayscale(100%)';
          }
          const tryNextOrFallback = () => {
            candIdx++;
            if (candIdx < candidates.length) {
              img.src = candidates[candIdx];
            } else {
              mountMiniSheetFallback();
            }
          };
          img.onerror = tryNextOrFallback;
          img.onload = () => {
            if (img.naturalWidth === 0) tryNextOrFallback();
          };
          img.src = candidates[0];
          illEl.appendChild(img);
          if (img.complete && img.naturalWidth === 0) {
            tryNextOrFallback();
          }
        } else {
          mountMiniSheetFallback();
        }
      }

      visibleProjects.forEach((r) => {
        const pid = String(r.id);
        const isChecked = selectedProjectIds.has(pid);
        const d = document.createElement('div');
        d.className = 'tc pjc' + (isChecked ? ' is-selected' : '');
        d.dataset.pid = pid;
        d.tabIndex = 0;

        d.innerHTML =
          `<button type="button" class="pjc-check${isChecked ? ' is-checked' : ''}" role="checkbox" aria-checked="${isChecked ? 'true' : 'false'}" title="Pilih project" aria-label="Pilih project">` +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
          '</button>' +
          '<button type="button" class="b pd pd-more" title="Opsi project" aria-label="Opsi project">⋮</button>' +
          '<div class="ill"></div>' +
          '<div class="tn"></div><div class="td"></div><div class="tf"><span></span><span class="go">Buka →</span></div>';

        const illEl = d.querySelector('.ill') as HTMLElement | null;
        if (illEl) {
          renderProjectCardThumbnail(illEl, r);
        }

        const cardProjectName = resolveProjectName(r, r.id);
        const cardFolderId = normalizeFolderId(r.folder_id);
        const cardFolderName =
          r.folder_name ||
          (cardFolderId && foldersList.find((f) => String(f.id) === cardFolderId)?.name) ||
          '';
        d.querySelector('.tn')!.textContent = cardProjectName;
        d.querySelector('.td')!.textContent =
          `${r.n} artboard · ${r.photos} foto · Oleh ${r.owner_name || r.owner_email || 'Tim'}` +
          (cardFolderName ? ` · ${cardFolderName}` : '');
        const cardColorLabel =
          (r.color_mode || r.colorMode) === 'grayscale' ? 'GRAYSCALE' : 'RGB';
        d.querySelector('.tf span')!.textContent =
          `${r.dpi || 300} DPI · ${cardColorLabel} · ${roleLabel(r)}`;

        const checkBtn = d.querySelector('.pjc-check') as HTMLButtonElement | null;
        if (checkBtn) {
          checkBtn.onclick = (e) => {
            e.stopPropagation();
            e.preventDefault();
            if (selectedProjectIds.has(pid)) {
              selectedProjectIds.delete(pid);
            } else {
              selectedProjectIds.add(pid);
            }
            updateBatchSelectionUI();
          };
        }

        d.onclick = () => openProject(r.id);
        d.onkeydown = (e) => {
          if (e.key === 'Enter' && e.target === d) openProject(r.id);
        };
        d.oncontextmenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          openProjectContextMenu(r, e.clientX, e.clientY);
        };

        const moreBtn = d.querySelector('.pd-more') as HTMLButtonElement | null;
        if (moreBtn) {
          moreBtn.onclick = (e) => {
            e.stopPropagation();
            const rectBtn = moreBtn.getBoundingClientRect();
            openProjectContextMenu(r, rectBtn.right - 224, rectBtn.bottom + 6);
          };
        }
        g.appendChild(d);
      });

      updateBatchSelectionUI();
    }

    /* ---- Modals ---- */
    interface ModalOpts {
      title: string;
      sub?: string;
      okLabel?: string;
      body?: string;
      onseg?: (ov: HTMLElement, k: string, v: string) => void;
      ok: (ov: HTMLElement) => string | void | Promise<string | void>;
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
      const openedAt = Date.now();
      let isSubmitting = false;
      let pointerDownOnBackdrop = false;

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
      const okBtnLabel = o.okLabel || 'OK';
      const okBtn = ov.querySelector<HTMLButtonElement>('[data-ok]')!;
      const cancelBtn = ov.querySelector<HTMLButtonElement>('[data-x]')!;
      const errEl = ov.querySelector<HTMLElement>('.err')!;
      okBtn.textContent = okBtnLabel;

      const close = () => {
        if (isSubmitting) return;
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
        if (isSubmitting) return;
        errEl.textContent = '';
        const r = o.ok(ov);
        if (typeof r === 'string') {
          errEl.textContent = r;
          return;
        }
        if (r && typeof (r as Promise<any>).then === 'function') {
          isSubmitting = true;
          okBtn.disabled = true;
          cancelBtn.disabled = true;
          okBtn.textContent = 'Menyimpan…';
          Promise.resolve(r)
            .then((asyncMsg) => {
              if (disposed || !ov.isConnected) return;
              if (typeof asyncMsg === 'string' && asyncMsg.trim()) {
                errEl.textContent = asyncMsg;
                return;
              }
              isSubmitting = false;
              close();
            })
            .catch((err: any) => {
              if (!disposed && ov.isConnected) {
                errEl.textContent = formatFotoweError(err, 'Gagal menyimpan perubahan.');
              }
            })
            .finally(() => {
              isSubmitting = false;
              if (ov.isConnected) {
                okBtn.disabled = false;
                okBtn.textContent = okBtnLabel;
                cancelBtn.disabled = false;
              }
            });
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
        pointerDownOnBackdrop = e.target === ov && Date.now() - openedAt >= 260;
      });
      ov.addEventListener('click', (e) => {
        if (e.target === ov && pointerDownOnBackdrop && Date.now() - openedAt >= 260) {
          close();
        }
        pointerDownOnBackdrop = false;
      });
      cancelBtn.onclick = close;
      okBtn.onclick = submit;
      ov.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        const b = target?.closest?.('.seg .b') as HTMLElement | null;
        if (!b || isSubmitting) return;
        b.parentNode!.querySelectorAll('.b').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        errEl.textContent = '';
        if (o.onseg) o.onseg(ov, (b.parentNode as HTMLElement).dataset.k!, b.dataset.v!);
      });
      root.appendChild(ov);
      const f = ov.querySelector<HTMLElement>('input');
      if (f) f.focus();
      else okBtn.focus();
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
      const defaultFolder =
        selectedFolderFilter !== 'all' && selectedFolderFilter !== 'none'
          ? selectedFolderFilter
          : '';
      const folderOptionsHtml =
        `<option value="">Tanpa Folder</option>` +
        foldersList
          .map(
            (f) =>
              `<option value="${esc(f.id)}"${String(f.id) === defaultFolder ? ' selected' : ''}>${esc(f.name)}</option>`
          )
          .join('');
      modal({
        title: 'Project baru',
        sub: 'Atur nama, ukuran kertas, resolusi hingga 800 DPI, kualitas, dan mode warna.',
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
              ['300', '300 DPI'],
              ['600', '600 DPI'],
              ['800', '800 DPI'],
              ['c', 'Custom'],
            ],
            '300'
          ) +
          '<input type="number" id="cd" min="72" max="1200" value="300" placeholder="72–1200" style="margin-top:8px" hidden>' +
          '<div class="lbl">Preset Kualitas</div>' +
          seg(
            'q',
            [
              ['low', 'Low'],
              ['medium', 'Medium'],
              ['high', 'High'],
            ],
            'high'
          ) +
          '<div class="lbl">Color mode</div>' +
          seg(
            'color',
            [
              ['rgb', 'RGB'],
              ['grayscale', 'Grayscale'],
            ],
            'rgb'
          ) +
          '<div class="lbl">Folder</div>' +
          `<select id="mnFold">${folderOptionsHtml}</select>`,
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
          const qPreset = (normalizeQualityPreset(sv(ov, 'q')) || 'high') as FotoweQualityPreset;
          const foldSelVal = ov.querySelector<HTMLSelectElement>('#mnFold')?.value || '';
          const foldId = foldSelVal ? foldSelVal : null;
          const foldName = foldId
            ? foldersList.find((f) => String(f.id) === String(foldId))?.name || null
            : null;
          const me = getStoredUser();
          ab = null;
          activeProjectId = 0;
          proj = {
            id: uid(),
            name: nm,
            dpi,
            qualityPreset: qPreset,
            losslessExport: qPreset === 'high',
            folderId: foldId,
            folderName: foldName,
            colorMode: sv(ov, 'color') === 'grayscale' ? 'grayscale' : 'rgb',
            active: 0,
            artboards: [newAb('Artboard 1', size, hsz)],
            ownerUserId: me?.id ? Number(me.id) : undefined,
            ownerName: me?.name || me?.email || 'Anda',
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
          if (!isEmptyNewPasFotoBaruProj(proj)) {
            dirtyProjects.set(String(proj.id), proj);
          }
          useAb(0);
          savedSig = null;
          if (isEditorHash()) route();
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
            if (isEmptyNewPasFotoBaruProj(targetProj)) {
              setSaveBarLoading(Boolean(activeSavePromise));
              toast(
                'Tambahkan minimal 1 foto atau ubah nama project terlebih dahulu sebelum membagikan.',
                'err'
              );
              return;
            }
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
      if (proj) {
        void ensureArtboardSlotsLoaded(proj, i, { renderIfActive: true });
      }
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
          x && (x.img || x.status === 'filled')
            ? {
                img: x.img,
                name: x.name,
                blob: x.blob,
                photoId: x.photoId,
                photoUrl: x.photoUrl,
                imageUrl: x.imageUrl ?? x.photoUrl,
                src: x.src ?? x.photoUrl,
                corsUrl: x.corsUrl,
                thumbUrl: x.thumbUrl,
                sourceType: x.sourceType || (x.wedriveFileId ? 'wedrive' : 'device'),
                dataUrl: x.dataUrl ?? null,
                wedriveFileId: x.wedriveFileId,
                path: x.path,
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
          if (getActiveProjectId(proj)) {
            saveProject(false, { suppressToast: true }).then((ok) => {
              if (!disposed && ok) {
                toast('Nama artboard diganti.');
              }
            });
          } else {
            toast('Nama artboard diganti.');
          }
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
    const pjSetBtn = $('pjSet');
    if (pjSetBtn) {
      pjSetBtn.onclick = () => {
        if (!proj) return;
        const activeId = String(getActiveProjectId(proj) || proj.id);
        const liveSummary = buildSummaryFromProj(proj, proj.saved || Date.now());
        const listMatch = plist.find((x) => String(x.id) === activeId);
        const targetSnapshot: FotoweProjectSummary = {
          ...(listMatch || {}),
          ...liveSummary,
          id: activeId,
        };
        openProjectSettingsModal(targetSnapshot);
      };
    }

    function persistQuickEditorSetting(fields: {
      dpi?: number;
      quality_preset?: FotoweQualityPreset;
      lossless_export?: boolean;
    }) {
      if (!proj || !canModify()) return;
      if (fields.dpi !== undefined) proj.dpi = fields.dpi;
      if (fields.quality_preset !== undefined) {
        proj.qualityPreset = fields.quality_preset;
        proj.losslessExport =
          fields.lossless_export !== undefined
            ? fields.lossless_export
            : fields.quality_preset === 'high';
      } else if (fields.lossless_export !== undefined) {
        proj.losslessExport = fields.lossless_export;
      }
      ui();
      renderStrip();
      const pid = getActiveProjectId(proj);
      if (pid) {
        const snapshotProj = proj;
        const quickPatch: Partial<FotoweProjectSummary> = {
          dpi: snapshotProj.dpi,
          quality_preset: snapshotProj.qualityPreset,
          qualityPreset: snapshotProj.qualityPreset,
          lossless_export: snapshotProj.losslessExport,
          losslessExport: snapshotProj.losslessExport,
        };
        fotoweApi
          .updateProjectSettings(
            {
              id: pid,
              dpi: snapshotProj.dpi,
              quality_preset: snapshotProj.qualityPreset,
              lossless_export: snapshotProj.losslessExport,
            },
            resolveCurrentUser()
          )
          .then((updated) => {
            if (disposed) return;
            Object.assign(updated, quickPatch);
            recordRecentSettingsOverride(pid, quickPatch);
            upsertSummary(updated);
            if (proj === snapshotProj && savedSig !== null) {
              savedSig = sig();
              status();
            }
          })
          .catch(() => {
            // Keep local quality/DPI ready; Save Project will persist full payload
          });
      }
    }

    const edDpiRow = $('edDpi');
    if (edDpiRow) {
      edDpiRow.querySelectorAll<HTMLButtonElement>('[data-dpi]').forEach((btn) => {
        btn.onclick = () => {
          if (!proj || !canModify()) return;
          const nextDpi = Number(btn.dataset.dpi);
          if (!Number.isFinite(nextDpi) || nextDpi <= 0) return;
          if (tooBig(ab?.t || '4R', nextDpi)) {
            toast('Resolusi terlalu tinggi untuk ukuran kertas ini.', 'err');
            return;
          }
          persistQuickEditorSetting({ dpi: nextDpi });
          toast(`Resolusi diatur ke ${nextDpi} DPI.`);
        };
      });
    }

    const edQualRow = $('edQual');
    if (edQualRow) {
      edQualRow.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
        btn.onclick = () => {
          if (!proj || !canModify()) return;
          const q = normalizeQualityPreset(btn.dataset.q);
          if (!q) return;
          const lossless = q === 'high';
          persistQuickEditorSetting({ quality_preset: q, lossless_export: lossless });
          toast(
            q === 'high'
              ? 'Kualitas High (PNG Lossless) aktif.'
              : q === 'medium'
              ? 'Kualitas Medium aktif.'
              : 'Kualitas Low (ukuran ringan) aktif.'
          );
        };
      });
    }

    const pjRefreshBtn = $('pjRef');
    if (pjRefreshBtn) pjRefreshBtn.onclick = () => refreshList({ silent: false, forceRefresh: true });
    const pjSaveAllBtn = $('pjSaveAll');
    if (pjSaveAllBtn) pjSaveAllBtn.onclick = () => saveAllPendingProjects();
    const pjSelectAllBtn = $('pjSelectAll');
    if (pjSelectAllBtn) {
      pjSelectAllBtn.onclick = () => {
        const { visibleProjects } = getVisibleHomeProjects();
        if (!visibleProjects.length) return;
        const allSelected = visibleProjects.every((p) => selectedProjectIds.has(String(p.id)));
        if (allSelected) {
          visibleProjects.forEach((p) => selectedProjectIds.delete(String(p.id)));
        } else {
          visibleProjects.forEach((p) => selectedProjectIds.add(String(p.id)));
        }
        updateBatchSelectionUI();
      };
    }
    const pjClearSelBtn = $('pjClearSel');
    if (pjClearSelBtn) {
      pjClearSelBtn.onclick = () => {
        selectedProjectIds.clear();
        updateBatchSelectionUI();
      };
    }
    const batchMoveBtnEl = $('batchMoveBtn');
    if (batchMoveBtnEl) batchMoveBtnEl.onclick = openBatchMoveFolderModal;
    const batchDupBtnEl = $('batchDupBtn');
    if (batchDupBtnEl) batchDupBtnEl.onclick = runBatchDuplicate;
    const batchQualBtnEl = $('batchQualBtn');
    if (batchQualBtnEl) batchQualBtnEl.onclick = openBatchQualityModal;
    const batchDelBtnEl = $('batchDelBtn');
    if (batchDelBtnEl) batchDelBtnEl.onclick = runBatchDelete;
    const batchCancelBtnEl = $('batchCancelBtn');
    if (batchCancelBtnEl) {
      batchCancelBtnEl.onclick = () => {
        selectedProjectIds.clear();
        updateBatchSelectionUI();
      };
    }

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
      const fileUrl = String(photo?.url || '').trim();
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
      const corsTarget = photo?.cors_url || fileUrl;
      let loadedSlotMedia: { img: HTMLImageElement; name: string; blob: Blob } | null = null;

      const blob = await fetchPhotoBlobCorsSafe({
        corsUrl: corsTarget,
        photoUrl: fileUrl,
      });
      if (blob) {
        rememberPhotoBlob(fileUrl, blob);
        if (corsTarget) rememberPhotoBlob(corsTarget, blob);
        loadedSlotMedia = await load(blob, fileTitle);
      }

      if (!loadedSlotMedia) {
        const candidates = Array.from(
          new Set([corsTarget, fileUrl].filter((u): u is string => Boolean(u && u.trim())))
        );
        for (const candidateUrl of candidates) {
          const corsImg = await loadImageFromRemoteUrl(candidateUrl, 'anonymous');
          if (corsImg) {
            loadedSlotMedia = {
              img: corsImg,
              name: fileTitle,
              blob: new Blob([], { type: 'image/jpeg' }),
            };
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
              break;
            }
          }
        }
      }

      if (disposed) return;
      if (!loadedSlotMedia) {
        throw new Error('Foto dari WEDRIVE gagal dimuat ke kanvas.');
      }

      put(st.a, loadedSlotMedia);
      const activeSlot = slots[st.a];
      if (activeSlot) {
        activeSlot.photoUrl = fileUrl;
        activeSlot.imageUrl = fileUrl;
        activeSlot.src = fileUrl;
        activeSlot.corsUrl = corsTarget;
        activeSlot.thumbUrl = photo?.thumb_url || fileUrl;
        activeSlot.sourceType = 'wedrive';
        activeSlot.dataUrl = null;
        activeSlot.wedriveFileId = photo?.wedrive_file_id ?? null;
        activeSlot.path = photo?.path ?? null;
        if (photo?.file_size) activeSlot.fileSize = photo.file_size;
      }

      const activePid = getActiveProjectId(proj);
      if (activePid) {
        fotoweApi
          .syncWedriveAssets(
            {
              projectId: activePid,
              assets: [
                {
                  source_type: 'wedrive',
                  wedrive_file_id: photo?.wedrive_file_id ?? null,
                  url: fileUrl,
                  path: photo?.path ?? null,
                  cors_url: corsTarget,
                  thumb_url: photo?.thumb_url || fileUrl,
                  name: fileTitle,
                  file_size: photo?.file_size || 0,
                  slot_index: st.a,
                  artboard_id: ab?.id,
                },
              ],
            },
            resolveCurrentUser()
          )
          .catch(() => {
            // Non-blocking background asset bridge registration
          });
      }

      say(`Foto dari WEDRIVE dimasukkan ke Slot ${st.a + 1}.`);
      ui();
      renderStrip();
      setGalleryOpen(false);
    };

    /* ---- Internal FOTOWE Sub-Routing (Home <-> Editor) ---- */
    function route() {
      if (disposed) return;
      if (!/^\/aplikasi\/fotowe/i.test(window.location.pathname)) return;
      closeContextMenu();
      const exportFocus = isExportHash();
      if (isEditorHash() && proj) {
        if (st.a >= cur().n) st.a = 0;
        swap('editor', 'home');
        updateBatchSelectionUI();
        $('editor').classList.toggle('gray', proj.colorMode === 'grayscale');
        restoreEditorActionButtons();
        setup();
        ui();
        renderStrip();
        say('');
        void ensureArtboardSlotsLoaded(proj, proj.active, { renderIfActive: true });
        if (exportFocus) {
          safeSetTimeout(() => {
            const dlBtn = $('dl');
            if (dlBtn && dlBtn.scrollIntoView) {
              dlBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
          }, 120);
        }
      } else if (isEditorHash() && isOpeningProject) {
        return;
      } else {
        if (proj) {
          if (
            canModify() &&
            proj.artboards.length > 0 &&
            !isEmptyNewPasFotoBaruProj(proj) &&
            (!proj.isRemotePersisted || savedSig !== sig())
          ) {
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
      const cachedList = getCachedProjectList(resolveCurrentUser());
      if (cachedList && cachedList.items.length > 0 && !plist.length) {
        plist = cachedList.items;
        isLoadingList = false;
        listError = '';
        renderProjects();
        await refreshList({ silent: true, forceRefresh: !cachedList.isFresh });
      } else {
        await refreshList({ silent: false });
      }
      if (disposed) return;

      if (isEditorHash() && !proj && !isOpeningProject) {
        const validProjects = plist.filter((p) => !isEmptyUntitledProject(p));
        if (validProjects.length) {
          const lastId = readLastActiveProjectId();
          const target =
            (lastId && validProjects.find((p) => String(p.id) === lastId)) ||
            validProjects[0];
          return openProject(target.id);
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
      closeContextMenu();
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
                <button
                  type="button"
                  className="b"
                  id="pjSelectAll"
                  style={{ height: 30, fontSize: 11, padding: '0 12px' }}
                  hidden
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  className="b"
                  id="pjClearSel"
                  style={{ height: 30, fontSize: 11, padding: '0 12px' }}
                  hidden
                >
                  Batal Pilih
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
            <div id="pjFolders" className="pj-folders" />
            <div className="grid" id="pl" />
          </div>
          <div className="lbl" style={{ marginTop: 0 }}>
            Template baru
          </div>
          <div className="grid" id="tg" />
          <div id="pjBatchBar" className="fotowe-batch-bar" role="region" aria-label="Aksi massal project" hidden>
            <span id="pjBatchCount" className="batch-count">
              0 project dipilih
            </span>
            <button type="button" className="batch-btn" id="batchMoveBtn">
              Pindah Folder
            </button>
            <button type="button" className="batch-btn" id="batchDupBtn">
              Duplikat
            </button>
            <button type="button" className="batch-btn" id="batchQualBtn">
              DPI / Kualitas
            </button>
            <button type="button" className="batch-btn is-danger" id="batchDelBtn">
              Hapus Terpilih
            </button>
            <button type="button" className="batch-btn is-ghost" id="batchCancelBtn">
              Batal Pilih
            </button>
          </div>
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
              <div className="lbl">Resolusi &amp; Kualitas</div>
              <div className="row row-compact" id="edDpi">
                <button type="button" className="b" data-dpi="300">
                  300 DPI
                </button>
                <button type="button" className="b" data-dpi="600">
                  600 DPI
                </button>
                <button type="button" className="b" data-dpi="800">
                  800 DPI
                </button>
              </div>
              <div className="row row-compact" id="edQual" style={{ marginTop: 8 }}>
                <button type="button" className="b" data-q="low">
                  Low
                </button>
                <button type="button" className="b" data-q="medium">
                  Medium
                </button>
                <button type="button" className="b" data-q="high">
                  High
                </button>
              </div>
              <div className="lbl">Export</div>
              <div className="row">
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
                <button
                  type="button"
                  className="b"
                  id="pjSet"
                  title="Setting Kualitas, DPI & Folder"
                >
                  Setting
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
