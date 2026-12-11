import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatFotoweError,
  FotoweColorMode,
  FotoweCurrentUser,
  getActiveToken,
  getCurrentFotoweUser,
} from '../utils/fotoweApi';

const GALERI_ENDPOINT = 'https://api-laporanwe.mkverse.my.id/api/fotowe/galeri-fotowe/index.php';

export interface FotoweGalleryFolder {
  id: string | number;
  name: string;
  description: string;
  preview_thumb: string | null;
  file_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface FotoweGalleryFile {
  id: string | number;
  folder_id: string | number;
  title: string;
  file_url: string;
  thumb_url: string;
  cors_url?: string | null;
  file_size?: number;
  width?: number;
  height?: number;
  created_at?: string;
}

export interface FotoweGalleryModalProps {
  isOpen: boolean;
  mode: 'home' | 'editor';
  canInsertToEditor: boolean;
  activeColorMode: FotoweColorMode;
  currentUser?: Partial<FotoweCurrentUser> | null;
  onClose: () => void;
  onSelectGalleryPhoto: (fileUrl: string, file?: FotoweGalleryFile) => Promise<void> | void;
  onNotify?: (message: string, kind?: 'ok' | 'err') => void;
}

function normalizeGalleryUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'false' ||
    lower === 'none' ||
    lower === '[object object]' ||
    lower === 'about:blank'
  ) {
    return null;
  }
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('blob:')
  ) {
    return clean;
  }
  return `https://api-laporanwe.mkverse.my.id/${clean.replace(/^\/+/, '')}`;
}

function buildGalleryUrl(
  params: Record<string, string | number | undefined | null>,
  userOverride?: Partial<FotoweCurrentUser> | null
): string {
  const user = getCurrentFotoweUser(userOverride);
  const qs = new URLSearchParams();
  qs.set('email', user.email || '');
  qs.set('user_id', String(user.id || ''));
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val) !== '') {
      qs.set(key, String(val));
    }
  });
  return `${GALERI_ENDPOINT}?${qs.toString()}`;
}

function buildGalleryHeaders(
  extra?: Record<string, string>,
  userOverride?: Partial<FotoweCurrentUser> | null
): Record<string, string> {
  const token = getActiveToken();
  const user = getCurrentFotoweUser(userOverride);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Admin-Email': (user.email || '').trim(),
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function normalizeFolder(raw: any): FotoweGalleryFolder | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw.folder_id;
  if (id === undefined || id === null || String(id).trim() === '') return null;
  return {
    id,
    name: String(raw.name ?? raw.folder_name ?? raw.title ?? 'Folder Tanpa Nama').trim() || 'Folder Tanpa Nama',
    description: String(raw.description ?? raw.desc ?? '').trim(),
    preview_thumb: normalizeGalleryUrl(
      raw.preview_thumb ?? raw.preview_url ?? raw.thumb_url ?? raw.cover_url ?? null
    ),
    file_count: Number(raw.file_count ?? raw.files_count ?? raw.total_files ?? raw.count ?? 0) || 0,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  };
}

function normalizeFile(raw: any): FotoweGalleryFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw.file_id;
  if (id === undefined || id === null || String(id).trim() === '') return null;
  const fileUrl =
    normalizeGalleryUrl(
      raw.file_url ?? raw.url ?? raw.photo_url ?? raw.image_url ?? raw.src ?? null
    ) || '';
  if (!fileUrl) return null;
  const thumbUrl =
    normalizeGalleryUrl(
      raw.thumb_url ?? raw.thumbnail_url ?? raw.preview_url ?? fileUrl
    ) || fileUrl;
  const corsUrl = normalizeGalleryUrl(raw.cors_url ?? fileUrl) || fileUrl;
  return {
    id,
    folder_id: raw.folder_id ?? 0,
    title:
      String(raw.title ?? raw.name ?? raw.label ?? raw.original_name ?? 'Pas Foto').trim() ||
      'Pas Foto',
    file_url: fileUrl,
    thumb_url: thumbUrl,
    cors_url: corsUrl,
    file_size: Number(raw.file_size ?? raw.size ?? 0) || 0,
    width: Number(raw.width ?? 0) || 0,
    height: Number(raw.height ?? 0) || 0,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
  };
}

async function parseGalleryResponse(res: Response): Promise<any> {
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const msg =
      (json && typeof json.message === 'string' && json.message.trim()) ||
      (json && typeof json.error === 'string' && json.error.trim()) ||
      (res.status === 401
        ? 'Sesi akun Anda telah berakhir. Silakan masuk kembali.'
        : res.status === 403
        ? 'Anda tidak memiliki izin mengakses galeri pas foto.'
        : `Server Galeri merespons HTTP ${res.status}.`);
    throw new Error(msg);
  }
  if (json && 'success' in json && json.success !== true) {
    const errMsg =
      (typeof json.message === 'string' && json.message.trim()) ||
      (typeof json.error === 'string' && json.error.trim()) ||
      'Permintaan ke Galeri Pas Foto gagal.';
    throw new Error(errMsg);
  }
  return json;
}

const galleryService = {
  async listFolders(userOverride?: Partial<FotoweCurrentUser> | null): Promise<FotoweGalleryFolder[]> {
    const url = buildGalleryUrl({}, userOverride);
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers: buildGalleryHeaders(undefined, userOverride),
    });
    const json = await parseGalleryResponse(res);
    const candidates = [
      json?.folders,
      json?.data?.folders,
      json?.data,
      json?.items,
      json,
    ];
    const rawArr = candidates.find((c) => Array.isArray(c));
    const safeRaw = Array.isArray(rawArr) ? rawArr : [];
    return safeRaw
      .map(normalizeFolder)
      .filter((f): f is FotoweGalleryFolder => Boolean(f));
  },

  async createFolder(
    payload: { name: string; description?: string },
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweGalleryFolder | null> {
    const url = buildGalleryUrl({}, userOverride);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildGalleryHeaders({ 'Content-Type': 'application/json' }, userOverride),
      body: JSON.stringify({
        action: 'create_folder',
        name: payload.name.trim(),
        description: (payload.description || '').trim(),
      }),
    });
    const json = await parseGalleryResponse(res);
    return normalizeFolder(json?.folder ?? json?.data?.folder ?? json?.data ?? null);
  },

  async updateFolder(
    payload: { id: string | number; name: string },
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<void> {
    const url = buildGalleryUrl({}, userOverride);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildGalleryHeaders({ 'Content-Type': 'application/json' }, userOverride),
      body: JSON.stringify({
        action: 'update_folder',
        id: payload.id,
        name: payload.name.trim(),
      }),
    });
    await parseGalleryResponse(res);
  },

  async deleteFolder(
    id: string | number,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<void> {
    const url = buildGalleryUrl({}, userOverride);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildGalleryHeaders({ 'Content-Type': 'application/json' }, userOverride),
      body: JSON.stringify({
        action: 'delete_folder',
        id,
      }),
    });
    await parseGalleryResponse(res);
  },

  async listFiles(
    folderId: string | number,
    searchQuery?: string,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweGalleryFile[]> {
    const url = buildGalleryUrl(
      {
        folder_id: folderId,
        q: (searchQuery || '').trim(),
      },
      userOverride
    );
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers: buildGalleryHeaders(undefined, userOverride),
    });
    const json = await parseGalleryResponse(res);
    const candidates = [
      json?.files,
      json?.data?.files,
      json?.data,
      json?.items,
      json,
    ];
    const rawArr = candidates.find((c) => Array.isArray(c));
    const safeRaw = Array.isArray(rawArr) ? rawArr : [];
    return safeRaw
      .map(normalizeFile)
      .filter((f): f is FotoweGalleryFile => Boolean(f));
  },

  async uploadFiles(
    folderId: string | number,
    files: File[],
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<FotoweGalleryFile[]> {
    const url = buildGalleryUrl({}, userOverride);
    const formData = new FormData();
    formData.append('action', 'upload_file');
    formData.append('folder_id', String(folderId));
    const safeList = Array.isArray(files) ? files : [];
    safeList.forEach((file) => {
      formData.append('files[]', file, file.name);
    });
    const res = await fetch(url, {
      method: 'POST',
      headers: buildGalleryHeaders(undefined, userOverride),
      body: formData,
    });
    const json = await parseGalleryResponse(res);
    const candidates = [
      json?.files,
      json?.data?.files,
      json?.uploaded,
      json?.data,
      json?.file ? [json.file] : null,
    ];
    const rawArr = candidates.find((c) => Array.isArray(c));
    const safeRaw = Array.isArray(rawArr) ? rawArr : [];
    return safeRaw
      .map(normalizeFile)
      .filter((f): f is FotoweGalleryFile => Boolean(f));
  },

  async updateFile(
    payload: { id: string | number; title: string },
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<void> {
    const url = buildGalleryUrl({}, userOverride);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildGalleryHeaders({ 'Content-Type': 'application/json' }, userOverride),
      body: JSON.stringify({
        action: 'update_file',
        id: payload.id,
        title: payload.title.trim(),
      }),
    });
    await parseGalleryResponse(res);
  },

  async deleteFile(
    id: string | number,
    userOverride?: Partial<FotoweCurrentUser> | null
  ): Promise<void> {
    const url = buildGalleryUrl({}, userOverride);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildGalleryHeaders({ 'Content-Type': 'application/json' }, userOverride),
      body: JSON.stringify({
        action: 'delete_file',
        id,
      }),
    });
    await parseGalleryResponse(res);
  },
};

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FotoweGalleryModal: React.FC<FotoweGalleryModalProps> = ({
  isOpen,
  mode,
  canInsertToEditor,
  activeColorMode,
  currentUser,
  onClose,
  onSelectGalleryPhoto,
  onNotify,
}) => {
  const [folders, setFolders] = useState<FotoweGalleryFolder[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<FotoweGalleryFolder | null>(null);
  const [files, setFiles] = useState<FotoweGalleryFile[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // In-modal notification banner so feedback stays visible above modal backdrop
  const [modalNotice, setModalNotice] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);
  const noticeTimerRef = useRef<number>(0);

  // Create / Rename / Delete Folder states
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [renamingFolder, setRenamingFolder] = useState<FotoweGalleryFolder | null>(null);
  const [renameFolderName, setRenameFolderName] = useState('');
  const [savingFolderRename, setSavingFolderRename] = useState(false);

  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<FotoweGalleryFolder | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);

  // File operations states
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  const [renamingFile, setRenamingFile] = useState<FotoweGalleryFile | null>(null);
  const [renameFileTitle, setRenameFileTitle] = useState('');
  const [savingFileRename, setSavingFileRename] = useState(false);

  const [confirmDeleteFile, setConfirmDeleteFile] = useState<FotoweGalleryFile | null>(null);
  const [deletingFile, setDeletingFile] = useState(false);

  const [insertingFileId, setInsertingFileId] = useState<string | number | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const pushNotice = useCallback(
    (message: string, kind: 'ok' | 'err' = 'ok') => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      setModalNotice({ text: message, kind });
      noticeTimerRef.current = window.setTimeout(() => {
        setModalNotice(null);
      }, 3000);
      if (onNotify) onNotify(message, kind);
    },
    [onNotify]
  );

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const safeFolders = useMemo(
    () => (Array.isArray(folders) ? folders : []),
    [folders]
  );
  const safeFiles = useMemo(
    () => (Array.isArray(files) ? files : []),
    [files]
  );

  const visibleFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return safeFolders;
    return safeFolders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
    );
  }, [safeFolders, searchQuery]);

  const loadFolders = useCallback(async () => {
    setLoadingFolders(true);
    setErrorMsg('');
    try {
      const list = await galleryService.listFolders(currentUser);
      setFolders(Array.isArray(list) ? list : []);
    } catch (err) {
      setErrorMsg(formatFotoweError(err, 'Gagal memuat daftar folder galeri.'));
    } finally {
      setLoadingFolders(false);
    }
  }, [currentUser]);

  const loadFiles = useCallback(
    async (folderId: string | number, query: string) => {
      setLoadingFiles(true);
      setErrorMsg('');
      try {
        const list = await galleryService.listFiles(folderId, query, currentUser);
        setFiles(Array.isArray(list) ? list : []);
      } catch (err) {
        setErrorMsg(formatFotoweError(err, 'Gagal memuat foto di folder ini.'));
      } finally {
        setLoadingFiles(false);
      }
    },
    [currentUser]
  );

  useEffect(() => {
    if (!isOpen) return;
    setSelectedFolder(null);
    setFiles([]);
    setSearchQuery('');
    setErrorMsg('');
    setModalNotice(null);
    setShowCreateFolder(false);
    setRenamingFolder(null);
    setConfirmDeleteFolder(null);
    setRenamingFile(null);
    setConfirmDeleteFile(null);
    setInsertingFileId(null);
    setBrokenImages({});
    loadFolders();
  }, [isOpen, loadFolders]);

  useEffect(() => {
    if (!isOpen || !selectedFolder) return;
    const timer = window.setTimeout(() => {
      loadFiles(selectedFolder.id, searchQuery);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isOpen, selectedFolder, searchQuery, loadFiles]);

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDeleteFile) {
        setConfirmDeleteFile(null);
        return;
      }
      if (renamingFile) {
        setRenamingFile(null);
        return;
      }
      if (confirmDeleteFolder) {
        setConfirmDeleteFolder(null);
        return;
      }
      if (renamingFolder) {
        setRenamingFolder(null);
        return;
      }
      if (showCreateFolder) {
        setShowCreateFolder(false);
        return;
      }
      onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [
    isOpen,
    confirmDeleteFile,
    renamingFile,
    confirmDeleteFolder,
    renamingFolder,
    showCreateFolder,
    onClose,
  ]);

  if (!isOpen) return null;

  const canInsert = mode === 'editor' && canInsertToEditor;
  const isGrayscale = mode === 'editor' && activeColorMode === 'grayscale';

  const handleOpenFolder = (folder: FotoweGalleryFolder) => {
    setSelectedFolder(folder);
    setSearchQuery('');
    setFiles([]);
    setErrorMsg('');
  };

  const handleBackToFolders = () => {
    setSelectedFolder(null);
    setFiles([]);
    setSearchQuery('');
    setErrorMsg('');
    loadFolders();
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newFolderName.trim();
    if (!cleanName || creatingFolder) return;
    setCreatingFolder(true);
    try {
      await galleryService.createFolder(
        { name: cleanName, description: newFolderDesc.trim() },
        currentUser
      );
      setNewFolderName('');
      setNewFolderDesc('');
      setShowCreateFolder(false);
      pushNotice(`Folder "${cleanName}" berhasil dibuat.`);
      await loadFolders();
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal membuat folder baru.'), 'err');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleRenameFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFolder || savingFolderRename) return;
    const cleanName = renameFolderName.trim();
    if (!cleanName) return;
    setSavingFolderRename(true);
    try {
      await galleryService.updateFolder(
        { id: renamingFolder.id, name: cleanName },
        currentUser
      );
      setFolders((prev) =>
        (Array.isArray(prev) ? prev : []).map((f) =>
          String(f.id) === String(renamingFolder.id) ? { ...f, name: cleanName } : f
        )
      );
      if (selectedFolder && String(selectedFolder.id) === String(renamingFolder.id)) {
        setSelectedFolder({ ...selectedFolder, name: cleanName });
      }
      setRenamingFolder(null);
      setRenameFolderName('');
      pushNotice('Nama folder berhasil diperbarui.');
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal mengubah nama folder.'), 'err');
    } finally {
      setSavingFolderRename(false);
    }
  };

  const handleConfirmDeleteFolder = async () => {
    if (!confirmDeleteFolder || deletingFolder) return;
    setDeletingFolder(true);
    try {
      const targetId = confirmDeleteFolder.id;
      const targetName = confirmDeleteFolder.name;
      await galleryService.deleteFolder(targetId, currentUser);
      setFolders((prev) =>
        (Array.isArray(prev) ? prev : []).filter((f) => String(f.id) !== String(targetId))
      );
      if (selectedFolder && String(selectedFolder.id) === String(targetId)) {
        setSelectedFolder(null);
        setFiles([]);
      }
      setConfirmDeleteFolder(null);
      pushNotice(`Folder "${targetName}" telah dihapus.`);
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal menghapus folder.'), 'err');
    } finally {
      setDeletingFolder(false);
    }
  };

  const handleUploadInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawList = Array.from(e.target.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    e.target.value = '';
    if (!selectedFolder || !rawList.length || uploadingFiles) return;
    setUploadingFiles(true);
    try {
      await galleryService.uploadFiles(selectedFolder.id, rawList, currentUser);
      pushNotice(`${rawList.length} pas foto berhasil diunggah ke "${selectedFolder.name}".`);
      await loadFiles(selectedFolder.id, searchQuery);
      loadFolders();
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal mengunggah pas foto ke galeri.'), 'err');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleRenameFileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFile || savingFileRename) return;
    const cleanTitle = renameFileTitle.trim();
    if (!cleanTitle) return;
    setSavingFileRename(true);
    try {
      await galleryService.updateFile(
        { id: renamingFile.id, title: cleanTitle },
        currentUser
      );
      setFiles((prev) =>
        (Array.isArray(prev) ? prev : []).map((f) =>
          String(f.id) === String(renamingFile.id) ? { ...f, title: cleanTitle } : f
        )
      );
      setRenamingFile(null);
      setRenameFileTitle('');
      pushNotice('Label foto berhasil diperbarui.');
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal mengubah label foto.'), 'err');
    } finally {
      setSavingFileRename(false);
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!confirmDeleteFile || deletingFile) return;
    setDeletingFile(true);
    try {
      const targetId = confirmDeleteFile.id;
      await galleryService.deleteFile(targetId, currentUser);
      setFiles((prev) =>
        (Array.isArray(prev) ? prev : []).filter((f) => String(f.id) !== String(targetId))
      );
      setConfirmDeleteFile(null);
      pushNotice('Pas foto berhasil dihapus dari folder.');
      loadFolders();
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal menghapus pas foto.'), 'err');
    } finally {
      setDeletingFile(false);
    }
  };

  const handleClickPhoto = async (file: FotoweGalleryFile) => {
    if (!canInsert || insertingFileId !== null) return;
    setInsertingFileId(file.id);
    try {
      await onSelectGalleryPhoto(file.file_url, file);
    } catch (err) {
      pushNotice(formatFotoweError(err, 'Gagal memuat foto ke slot kanvas.'), 'err');
    } finally {
      setInsertingFileId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#1a1446]/45 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fotowe-gallery-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-5xl max-h-[90vh] bg-[#fbfbfd] text-[#1a1446] border border-[#1a1446]/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-white border-b border-[#1a1446]/10">
          <div className="flex items-center gap-3 min-w-0">
            {selectedFolder ? (
              <button
                type="button"
                onClick={handleBackToFolders}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg border border-[#1a1446]/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Semua Folder</span>
              </button>
            ) : (
              <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#1a1446]/6 text-[#1a1446] shrink-0">
                <FolderOpen className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="fotowe-gallery-modal-title"
                className="text-base sm:text-lg font-extrabold tracking-tight text-[#1a1446] truncate"
              >
                {selectedFolder ? selectedFolder.name : 'Galeri Pas Foto Workspace'}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#69688a]">
                {selectedFolder ? (
                  <>
                    <span className="tabular-nums">{safeFiles.length} foto</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {canInsert
                        ? 'Klik foto untuk memasukkan ke slot aktif'
                        : 'Pratinjau resolusi penuh tersimpan di server'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="tabular-nums">{safeFolders.length} folder</span>
                    <span aria-hidden="true">·</span>
                    <span>Kelola folder &amp; koleksi pas foto workspace</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedFolder ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadInputChange}
                />
                <button
                  type="button"
                  disabled={uploadingFiles}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#ff3d6e] hover:bg-[#eb2d5e] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {uploadingFiles ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingFiles ? 'Mengunggah...' : '+ Upload Pas Foto'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowCreateFolder(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#1a1446] hover:bg-[#2a2268] rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>+ Folder Baru</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                selectedFolder ? loadFiles(selectedFolder.id, searchQuery) : loadFolders()
              }
              title="Muat ulang"
              aria-label="Muat ulang galeri"
              className="inline-flex items-center justify-center w-9 h-9 text-[#69688a] hover:text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg border border-[#1a1446]/10 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingFolders || loadingFiles ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup galeri"
              className="inline-flex items-center justify-center w-9 h-9 text-[#69688a] hover:text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg border border-[#1a1446]/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Helper Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#f4f5f8]/75 border-b border-[#1a1446]/8">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[#69688a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                selectedFolder
                  ? 'Cari label pas foto di folder ini...'
                  : 'Cari nama atau deskripsi folder...'
              }
              className="w-full pl-9 pr-8 py-2 text-xs bg-white text-[#1a1446] placeholder-[#69688a] border border-[#1a1446]/12 rounded-lg focus:outline-none focus:border-[#1a1446]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69688a] hover:text-[#1a1446] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {canInsert && selectedFolder ? (
            <span className="text-xs font-medium text-[#69688a]">
              Klik foto manapun untuk mengisi slot aktif kanvas
              {isGrayscale ? ' · Pratinjau Grayscale aktif' : ''}
            </span>
          ) : null}
        </div>

        {/* In-modal feedback strip */}
        {modalNotice ? (
          <div
            className={`px-5 py-2 text-xs font-semibold border-b ${
              modalNotice.kind === 'err'
                ? 'bg-[#fff2f5] text-[#c71f4a] border-[#ff3d6e]/20'
                : 'bg-[#eefaf3] text-[#17683e] border-[#17683e]/15'
            }`}
          >
            {modalNotice.text}
          </div>
        ) : null}

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {errorMsg ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-white border border-[#ff3d6e]/25 rounded-xl">
              <p className="text-sm font-semibold text-[#1a1446] mb-1">
                Gagal Memuat Data Galeri
              </p>
              <p className="text-xs text-[#69688a] mb-4 max-w-md">{errorMsg}</p>
              <button
                type="button"
                onClick={() =>
                  selectedFolder ? loadFiles(selectedFolder.id, searchQuery) : loadFolders()
                }
                className="px-4 py-2 text-xs font-bold text-white bg-[#1a1446] rounded-lg hover:bg-[#2a2268] cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          ) : !selectedFolder ? (
            /* ---- FOLDER LIST GRID ---- */
            loadingFolders && safeFolders.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-52 rounded-xl bg-white border border-[#1a1446]/8 animate-pulse"
                  />
                ))}
              </div>
            ) : visibleFolders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-4 text-center bg-white border border-dashed border-[#1a1446]/15 rounded-xl">
                <FolderOpen className="w-10 h-10 text-[#69688a]/60 mb-3" />
                <p className="text-sm font-bold text-[#1a1446]">
                  {searchQuery ? 'Folder Tidak Ditemukan' : 'Belum Ada Folder Pas Foto'}
                </p>
                <p className="text-xs text-[#69688a] mt-1 mb-4 max-w-sm">
                  {searchQuery
                    ? 'Ubah kata kunci pencarian Anda untuk menemukan folder lain.'
                    : 'Buat folder baru untuk mengelompokkan koleksi pas foto berdasarkan kategori atau ukuran.'}
                </p>
                {!searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setShowCreateFolder(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1a1446] hover:bg-[#2a2268] rounded-lg cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>+ Folder Baru</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {visibleFolders.map((folder) => {
                  const thumbBroken = brokenImages[`folder_${folder.id}`];
                  return (
                    <div
                      key={folder.id}
                      onClick={() => handleOpenFolder(folder)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenFolder(folder);
                        }
                      }}
                      className="group flex flex-col bg-white border border-[#1a1446]/12 hover:border-[#1a1446] rounded-xl overflow-hidden transition-all cursor-pointer text-left"
                    >
                      <div className="relative h-36 bg-[#f4f5f8] overflow-hidden flex items-center justify-center">
                        {folder.preview_thumb && !thumbBroken ? (
                          <img
                            src={folder.preview_thumb}
                            alt={folder.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenImages((prev) => ({
                                ...prev,
                                [`folder_${folder.id}`]: true,
                              }))
                            }
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1.5 text-[#69688a]/70">
                            <FolderOpen className="w-9 h-9" />
                          </div>
                        )}
                      </div>

                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#1a1446] truncate">
                            {folder.name}
                          </h3>
                          <p className="text-xs text-[#69688a] mt-0.5 truncate">
                            <span className="tabular-nums">{folder.file_count}</span> foto
                            {folder.description ? ` · ${folder.description}` : ''}
                          </p>
                        </div>

                        <div
                          className="flex items-center justify-between pt-2 border-t border-[#1a1446]/8"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenFolder(folder)}
                            className="text-xs font-bold text-[#ff3d6e] hover:text-[#d62655] cursor-pointer whitespace-nowrap"
                          >
                            Buka Folder →
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit Nama Folder"
                              aria-label={`Edit nama folder ${folder.name}`}
                              onClick={() => {
                                setRenamingFolder(folder);
                                setRenameFolderName(folder.name);
                              }}
                              className="p-1.5 text-[#69688a] hover:text-[#1a1446] hover:bg-[#f4f5f8] rounded-md transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Hapus Folder"
                              aria-label={`Hapus folder ${folder.name}`}
                              onClick={() => setConfirmDeleteFolder(folder)}
                              className="p-1.5 text-[#69688a] hover:text-[#ff3d6e] hover:bg-[#fff2f5] rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : /* ---- FOLDER FILES GRID ---- */
          loadingFiles && safeFiles.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] rounded-xl bg-white border border-[#1a1446]/8 animate-pulse"
                />
              ))}
            </div>
          ) : safeFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-4 text-center bg-white border border-dashed border-[#1a1446]/15 rounded-xl">
              <ImageIcon className="w-10 h-10 text-[#69688a]/60 mb-3" />
              <p className="text-sm font-bold text-[#1a1446]">
                {searchQuery ? 'Pas Foto Tidak Ditemukan' : 'Folder Ini Masih Kosong'}
              </p>
              <p className="text-xs text-[#69688a] mt-1 mb-4 max-w-sm">
                {searchQuery
                  ? 'Tidak ada foto yang cocok dengan kata kunci tersebut.'
                  : 'Unggah satu atau beberapa pas foto sekaligus ke dalam folder ini.'}
              </p>
              {!searchQuery ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#ff3d6e] hover:bg-[#eb2d5e] rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>+ Upload Pas Foto</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {safeFiles.map((file) => {
                const fileBroken = brokenImages[`file_${file.id}`];
                const isInserting = String(insertingFileId) === String(file.id);
                const sizeLabel = formatFileSize(file.file_size);
                return (
                  <div
                    key={file.id}
                    onClick={() => {
                      if (canInsert) handleClickPhoto(file);
                    }}
                    className={`group flex flex-col bg-white border rounded-xl overflow-hidden transition-all ${
                      canInsert
                        ? 'border-[#1a1446]/12 hover:border-[#ff3d6e] cursor-pointer'
                        : 'border-[#1a1446]/12'
                    }`}
                  >
                    <div className="relative aspect-[3/4] bg-[#f4f5f8] overflow-hidden flex items-center justify-center">
                      {!fileBroken ? (
                        <img
                          src={file.thumb_url}
                          alt={file.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`file_${file.id}`]: true,
                            }))
                          }
                          className={`w-full h-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                            isGrayscale ? 'grayscale' : ''
                          }`}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1 p-3 text-center text-[#69688a]">
                          <ImageIcon className="w-8 h-8 opacity-60" />
                          <span className="text-[11px] truncate max-w-full">{file.title}</span>
                        </div>
                      )}

                      {isInserting ? (
                        <div className="absolute inset-0 bg-[#1a1446]/55 flex flex-col items-center justify-center gap-1.5 text-white">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-[11px] font-semibold">Memuat ke slot...</span>
                        </div>
                      ) : canInsert ? (
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-[#1a1446]/80 via-[#1a1446]/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex justify-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#ff3d6e] rounded-md shadow-xs">
                            <Check className="w-3 h-3" />
                            <span>Pilih ke Slot</span>
                          </span>
                        </div>
                      ) : null}
                    </div>

                    <div className="p-2.5 flex flex-col gap-1.5">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1a1446] truncate" title={file.title}>
                          {file.title}
                        </p>
                        <p className="text-[11px] text-[#69688a] tabular-nums truncate">
                          {file.width && file.height
                            ? `${file.width} × ${file.height} px${sizeLabel ? ` · ${sizeLabel}` : ''}`
                            : sizeLabel || 'Pas Foto'}
                        </p>
                      </div>

                      <div
                        className="flex items-center justify-between pt-1.5 border-t border-[#1a1446]/8"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canInsert ? (
                          <button
                            type="button"
                            disabled={insertingFileId !== null}
                            onClick={() => handleClickPhoto(file)}
                            className="text-[11px] font-bold text-[#ff3d6e] hover:text-[#d62655] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            Gunakan
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#69688a]">Tersimpan</span>
                        )}
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            title="Edit Label Foto"
                            aria-label={`Edit label foto ${file.title}`}
                            onClick={() => {
                              setRenamingFile(file);
                              setRenameFileTitle(file.title);
                            }}
                            className="p-1 text-[#69688a] hover:text-[#1a1446] hover:bg-[#f4f5f8] rounded transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Hapus Foto"
                            aria-label={`Hapus foto ${file.title}`}
                            onClick={() => setConfirmDeleteFile(file)}
                            className="p-1 text-[#69688a] hover:text-[#ff3d6e] hover:bg-[#fff2f5] rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ---- Sub-Dialog: Create Folder ---- */}
        {showCreateFolder ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/45 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !creatingFolder) setShowCreateFolder(false);
            }}
          >
            <form
              onSubmit={handleCreateFolderSubmit}
              className="w-full max-w-md bg-white border border-[#1a1446]/12 rounded-xl shadow-xl p-5"
            >
              <h3 className="text-base font-extrabold text-[#1a1446]">Buat Folder Baru</h3>
              <p className="text-xs text-[#69688a] mt-1 mb-4">
                Kelompokkan pas foto per klien, angkatan, atau ukuran cetak.
              </p>
              <label className="block text-xs font-bold text-[#1a1446] mb-1">
                Nama Folder
              </label>
              <input
                type="text"
                required
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Misal: Wisuda 2026 / Porsenik"
                className="w-full px-3 py-2 text-xs text-[#1a1446] bg-[#fbfbfd] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#1a1446] mb-3"
              />
              <label className="block text-xs font-bold text-[#1a1446] mb-1">
                Deskripsi (Opsional)
              </label>
              <input
                type="text"
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
                placeholder="Keterangan singkat folder"
                className="w-full px-3 py-2 text-xs text-[#1a1446] bg-[#fbfbfd] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#1a1446] mb-5"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={creatingFolder}
                  onClick={() => setShowCreateFolder(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingFolder || !newFolderName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1a1446] hover:bg-[#2a2268] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {creatingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{creatingFolder ? 'Menyimpan...' : 'Buat Folder'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* ---- Sub-Dialog: Rename Folder ---- */}
        {renamingFolder ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/45 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !savingFolderRename) setRenamingFolder(null);
            }}
          >
            <form
              onSubmit={handleRenameFolderSubmit}
              className="w-full max-w-md bg-white border border-[#1a1446]/12 rounded-xl shadow-xl p-5"
            >
              <h3 className="text-base font-extrabold text-[#1a1446]">Ubah Nama Folder</h3>
              <p className="text-xs text-[#69688a] mt-1 mb-4">
                Masukkan nama baru untuk folder ini.
              </p>
              <input
                type="text"
                required
                autoFocus
                value={renameFolderName}
                onChange={(e) => setRenameFolderName(e.target.value)}
                className="w-full px-3 py-2 text-xs text-[#1a1446] bg-[#fbfbfd] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#1a1446] mb-5"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingFolderRename}
                  onClick={() => setRenamingFolder(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFolderRename || !renameFolderName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1a1446] hover:bg-[#2a2268] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingFolderRename ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{savingFolderRename ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* ---- Sub-Dialog: Delete Folder ---- */}
        {confirmDeleteFolder ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/45 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deletingFolder) setConfirmDeleteFolder(null);
            }}
          >
            <div className="w-full max-w-md bg-white border border-[#1a1446]/12 rounded-xl shadow-xl p-5">
              <h3 className="text-base font-extrabold text-[#1a1446]">Hapus Folder?</h3>
              <p className="text-xs text-[#69688a] mt-1 mb-5">
                Folder <b>{confirmDeleteFolder.name}</b> beserta seluruh pas foto di dalamnya akan
                dihapus permanen dari galeri.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingFolder}
                  onClick={() => setConfirmDeleteFolder(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingFolder}
                  onClick={handleConfirmDeleteFolder}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#ff3d6e] hover:bg-[#eb2d5e] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {deletingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{deletingFolder ? 'Menghapus...' : 'Hapus Folder'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ---- Sub-Dialog: Rename File ---- */}
        {renamingFile ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/45 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !savingFileRename) setRenamingFile(null);
            }}
          >
            <form
              onSubmit={handleRenameFileSubmit}
              className="w-full max-w-md bg-white border border-[#1a1446]/12 rounded-xl shadow-xl p-5"
            >
              <h3 className="text-base font-extrabold text-[#1a1446]">Edit Label Pas Foto</h3>
              <p className="text-xs text-[#69688a] mt-1 mb-4">
                Perbarui judul atau label nama untuk foto ini.
              </p>
              <input
                type="text"
                required
                autoFocus
                value={renameFileTitle}
                onChange={(e) => setRenameFileTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs text-[#1a1446] bg-[#fbfbfd] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#1a1446] mb-5"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingFileRename}
                  onClick={() => setRenamingFile(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFileRename || !renameFileTitle.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1a1446] hover:bg-[#2a2268] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingFileRename ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{savingFileRename ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* ---- Sub-Dialog: Delete File ---- */}
        {confirmDeleteFile ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/45 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deletingFile) setConfirmDeleteFile(null);
            }}
          >
            <div className="w-full max-w-md bg-white border border-[#1a1446]/12 rounded-xl shadow-xl p-5">
              <h3 className="text-base font-extrabold text-[#1a1446]">Hapus Pas Foto?</h3>
              <p className="text-xs text-[#69688a] mt-1 mb-5">
                Pas foto <b>{confirmDeleteFile.title}</b> akan dihapus permanen dari folder ini.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingFile}
                  onClick={() => setConfirmDeleteFile(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e8ebf2] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingFile}
                  onClick={handleConfirmDeleteFile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#ff3d6e] hover:bg-[#eb2d5e] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {deletingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{deletingFile ? 'Menghapus...' : 'Hapus Foto'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default FotoweGalleryModal;
