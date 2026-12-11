import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatFotoweError,
  FotoweColorMode,
  FotoweCurrentUser,
  FotoweGalleryFile,
  FotoweGalleryFolder,
  fotoweGalleryApi,
} from '../utils/fotoweApi';

export interface FotoweGalleryModalProps {
  isOpen: boolean;
  mode: 'home' | 'editor';
  canInsertToEditor: boolean;
  activeColorMode: FotoweColorMode;
  currentUser?: Partial<FotoweCurrentUser> | null;
  onClose: () => void;
  onSelectFilesForEditor: (files: FotoweGalleryFile[]) => Promise<void> | void;
  onNotify?: (message: string, kind?: 'ok' | 'err') => void;
}

export const FotoweGalleryModal: React.FC<FotoweGalleryModalProps> = ({
  isOpen,
  mode,
  canInsertToEditor,
  activeColorMode,
  currentUser,
  onClose,
  onSelectFilesForEditor,
  onNotify,
}) => {
  const [folders, setFolders] = useState<FotoweGalleryFolder[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<FotoweGalleryFolder | null>(null);
  const [files, setFiles] = useState<FotoweGalleryFile[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Create / Rename folder dialog states
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [renamingFolder, setRenamingFolder] = useState<FotoweGalleryFolder | null>(null);
  const [renameFolderName, setRenameFolderName] = useState('');
  const [savingFolderRename, setSavingFolderRename] = useState(false);

  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<FotoweGalleryFolder | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);

  // File states (upload, rename, delete, multi-select, inserting)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [selectedFileIds, setSelectedFileIds] = useState<Array<string | number>>([]);

  const [renamingFile, setRenamingFile] = useState<FotoweGalleryFile | null>(null);
  const [renameFileTitle, setRenameFileTitle] = useState('');
  const [savingFileRename, setSavingFileRename] = useState(false);

  const [confirmDeleteFiles, setConfirmDeleteFiles] = useState<FotoweGalleryFile[] | null>(null);
  const [deletingFiles, setDeletingFiles] = useState(false);
  const [insertingToSlot, setInsertingToSlot] = useState(false);

  // Track failed image URLs so broken icons never render
  const [brokenFolderThumbs, setBrokenFolderThumbs] = useState<Record<string, boolean>>({});
  const [brokenFileThumbs, setBrokenFileThumbs] = useState<Record<string, boolean>>({});

  const notify = useCallback(
    (msg: string, kind: 'ok' | 'err' = 'ok') => {
      if (onNotify) onNotify(msg, kind);
    },
    [onNotify]
  );

  const loadFolders = useCallback(
    async (query?: string) => {
      setLoadingFolders(true);
      setErrorMsg('');
      try {
        const list = await fotoweGalleryApi.listFolders(query, currentUser);
        setFolders(Array.isArray(list) ? list : []);
      } catch (err) {
        setErrorMsg(formatFotoweError(err, 'Gagal memuat folder galeri pas foto.'));
      } finally {
        setLoadingFolders(false);
      }
    },
    [currentUser]
  );

  const loadFiles = useCallback(
    async (folderId: string | number, query?: string) => {
      setLoadingFiles(true);
      setErrorMsg('');
      try {
        const list = await fotoweGalleryApi.listFiles(folderId, query, currentUser);
        setFiles(Array.isArray(list) ? list : []);
      } catch (err) {
        setErrorMsg(formatFotoweError(err, 'Gagal memuat daftar foto dalam folder.'));
      } finally {
        setLoadingFiles(false);
      }
    },
    [currentUser]
  );

  // Reset transient sub-dialogs when modal opens/closes
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setShowCreateFolder(false);
    setRenamingFolder(null);
    setConfirmDeleteFolder(null);
    setRenamingFile(null);
    setConfirmDeleteFiles(null);
    setSelectedFileIds([]);
    loadFolders(selectedFolder ? undefined : searchQuery);
    if (selectedFolder) {
      loadFiles(selectedFolder.id, searchQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Debounced search against API
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      if (selectedFolder) {
        loadFiles(selectedFolder.id, searchQuery);
      } else {
        loadFolders(searchQuery);
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [isOpen, searchQuery, selectedFolder, loadFiles, loadFolders]);

  // Escape key closes topmost dialog or the gallery modal
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDeleteFiles) {
        setConfirmDeleteFiles(null);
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
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [
    isOpen,
    confirmDeleteFiles,
    renamingFile,
    confirmDeleteFolder,
    renamingFolder,
    showCreateFolder,
    onClose,
  ]);

  const safeFolders = useMemo(() => {
    const arr = Array.isArray(folders) ? folders : [];
    const q = searchQuery.trim().toLowerCase();
    if (!q || selectedFolder) return arr;
    return arr.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q)
    );
  }, [folders, searchQuery, selectedFolder]);

  const safeFiles = useMemo(() => {
    const arr = Array.isArray(files) ? files : [];
    const q = searchQuery.trim().toLowerCase();
    if (!q || !selectedFolder) return arr;
    return arr.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.original_name.toLowerCase().includes(q)
    );
  }, [files, searchQuery, selectedFolder]);

  const selectedFileSet = useMemo(
    () => new Set(selectedFileIds.map((id) => String(id))),
    [selectedFileIds]
  );

  const selectedFileObjects = useMemo(
    () => safeFiles.filter((f) => selectedFileSet.has(String(f.id))),
    [safeFiles, selectedFileSet]
  );

  if (!isOpen) return null;

  const canInsert = mode === 'editor' && canInsertToEditor;

  const handleOpenFolder = (folder: FotoweGalleryFolder) => {
    setSelectedFolder(folder);
    setSelectedFileIds([]);
    setSearchQuery('');
    setFiles([]);
    loadFiles(folder.id, '');
  };

  const handleBackToFolders = () => {
    setSelectedFolder(null);
    setSelectedFileIds([]);
    setSearchQuery('');
    setFiles([]);
    loadFolders('');
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newFolderName.trim();
    if (!cleanName || creatingFolder) return;
    setCreatingFolder(true);
    try {
      await fotoweGalleryApi.createFolder(
        { name: cleanName, description: newFolderDesc.trim() },
        currentUser
      );
      setShowCreateFolder(false);
      setNewFolderName('');
      setNewFolderDesc('');
      notify(`Folder "${cleanName}" berhasil dibuat.`);
      await loadFolders(searchQuery);
    } catch (err) {
      notify(formatFotoweError(err, 'Gagal membuat folder baru.'), 'err');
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
      await fotoweGalleryApi.updateFolder(
        { id: renamingFolder.id, name: cleanName },
        currentUser
      );
      if (selectedFolder && String(selectedFolder.id) === String(renamingFolder.id)) {
        setSelectedFolder({ ...selectedFolder, name: cleanName });
      }
      setRenamingFolder(null);
      setRenameFolderName('');
      notify('Nama folder berhasil diperbarui.');
      await loadFolders(searchQuery);
    } catch (err) {
      notify(formatFotoweError(err, 'Gagal mengubah nama folder.'), 'err');
    } finally {
      setSavingFolderRename(false);
    }
  };

  const handleConfirmDeleteFolder = async () => {
    if (!confirmDeleteFolder || deletingFolder) return;
    setDeletingFolder(true);
    try {
      await fotoweGalleryApi.deleteFolder(confirmDeleteFolder.id, currentUser);
      if (selectedFolder && String(selectedFolder.id) === String(confirmDeleteFolder.id)) {
        setSelectedFolder(null);
        setFiles([]);
      }
      notify(`Folder "${confirmDeleteFolder.name}" berhasil dihapus.`);
      setConfirmDeleteFolder(null);
      await loadFolders(searchQuery);
    } catch (err) {
      notify(formatFotoweError(err, 'Gagal menghapus folder.'), 'err');
    } finally {
      setDeletingFolder(false);
    }
  };

  const handleUploadInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawList = Array.from(e.target.files || []).filter((f) => /^image\//.test(f.type));
    e.target.value = '';
    if (!selectedFolder || !rawList.length || uploadingFiles) return;
    setUploadingFiles(true);
    try {
      const uploaded = await fotoweGalleryApi.uploadFiles(
        selectedFolder.id,
        rawList,
        currentUser
      );
      const count = uploaded.length || rawList.length;
      notify(`${count} pas foto berhasil diunggah ke "${selectedFolder.name}".`);
      await Promise.all([
        loadFiles(selectedFolder.id, searchQuery),
        loadFolders(''),
      ]);
    } catch (err) {
      notify(formatFotoweError(err, 'Gagal mengunggah pas foto ke galeri.'), 'err');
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
      await fotoweGalleryApi.updateFile(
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
      notify('Label foto berhasil diperbarui.');
    } catch (err) {
      notify(formatFotoweError(err, 'Gagal mengubah label foto.'), 'err');
    } finally {
      setSavingFileRename(false);
    }
  };

  const handleConfirmDeleteFiles = async () => {
    const targets = Array.isArray(confirmDeleteFiles) ? confirmDeleteFiles : [];
    if (!targets.length || deletingFiles) return;
    setDeletingFiles(true);
    try {
      if (targets.length === 1) {
        await fotoweGalleryApi.deleteFiles({ id: targets[0].id }, currentUser);
      } else {
        await fotoweGalleryApi.deleteFiles(
          { ids: targets.map((t) => t.id) },
          currentUser
        );
      }
      const deletedSet = new Set(targets.map((t) => String(t.id)));
      setFiles((prev) =>
        (Array.isArray(prev) ? prev : []).filter((f) => !deletedSet.has(String(f.id)))
      );
      setSelectedFileIds((prev) => prev.filter((id) => !deletedSet.has(String(id))));
      notify(`${targets.length} pas foto berhasil dihapus.`);
      setConfirmDeleteFiles(null);
      if (selectedFolder) {
        loadFolders('');
      }
    } catch (err) {
      notify(formatFotoweError(err, 'Gagal menghapus pas foto.'), 'err');
    } finally {
      setDeletingFiles(false);
    }
  };

  const toggleSelectFile = (fileId: string | number) => {
    const key = String(fileId);
    setSelectedFileIds((prev) => {
      const exists = prev.some((x) => String(x) === key);
      if (exists) return prev.filter((x) => String(x) !== key);
      return [...prev, fileId];
    });
  };

  const handleToggleSelectAll = () => {
    if (!safeFiles.length) return;
    const allSelected = safeFiles.every((f) => selectedFileSet.has(String(f.id)));
    if (allSelected) {
      setSelectedFileIds([]);
    } else {
      setSelectedFileIds(safeFiles.map((f) => f.id));
    }
  };

  const handleUseFilesInEditor = async (chosenFiles: FotoweGalleryFile[]) => {
    if (!canInsert || insertingToSlot) return;
    const list = (Array.isArray(chosenFiles) ? chosenFiles : []).filter((f) =>
      Boolean(f && f.file_url)
    );
    if (!list.length) return;
    setInsertingToSlot(true);
    try {
      await onSelectFilesForEditor(list);
    } finally {
      setInsertingToSlot(false);
    }
  };

  const allFilesSelected =
    safeFiles.length > 0 && safeFiles.every((f) => selectedFileSet.has(String(f.id)));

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
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-white border-b border-[#1a1446]/10">
          <div className="flex items-center gap-3 min-w-0">
            {selectedFolder ? (
              <button
                type="button"
                onClick={handleBackToFolders}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1a1446] bg-[#f4f5f8] hover:bg-[#e7eaf0] rounded-lg border border-[#1a1446]/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Semua Folder</span>
              </button>
            ) : (
              <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#f4f5f8] text-[#1a1446] shrink-0">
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
              <div className="flex items-center gap-2 text-xs text-[#5d5f75] truncate">
                {selectedFolder ? (
                  <>
                    <span className="tabular-nums">{safeFiles.length} pas foto</span>
                    {canInsert && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Klik foto untuk langsung masuk ke slot aktif
                          {activeColorMode === 'grayscale' ? ' (Mode Grayscale)' : ''}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span>Arsip folder pas foto 300 DPI</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{safeFolders.length} folder</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                selectedFolder
                  ? loadFiles(selectedFolder.id, searchQuery)
                  : loadFolders(searchQuery)
              }
              title="Segarkan galeri"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#1a1446]/12 bg-white hover:bg-[#f4f5f8] text-[#1a1446] transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingFolders || loadingFiles ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup galeri"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#1a1446]/12 bg-white hover:bg-[#f4f5f8] text-[#1a1446] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Primary Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#f4f5f8]/70 border-b border-[#1a1446]/10">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-[#5d5f75] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                selectedFolder ? 'Cari label atau nama pas foto…' : 'Cari folder pas foto…'
              }
              className="w-full h-9 pl-9 pr-8 text-sm bg-white text-[#1a1446] placeholder:text-[#5d5f75]/70 border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#ff3d6e]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5d5f75] hover:text-[#1a1446] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!selectedFolder ? (
              <button
                type="button"
                onClick={() => {
                  setNewFolderName('');
                  setNewFolderDesc('');
                  setShowCreateFolder(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white rounded-lg bg-gradient-to-r from-[#ff3d6e] to-[#ff7a45] hover:brightness-105 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>+ Folder Baru</span>
              </button>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadInputChange}
                />
                {safeFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#1a1446] bg-white hover:bg-[#f4f5f8] border border-[#1a1446]/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {allFilesSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[#ff3d6e]" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-[#5d5f75]" />
                    )}
                    <span>{allFilesSelected ? 'Batal Pilih' : 'Pilih Semua'}</span>
                  </button>
                )}

                {selectedFileObjects.length > 0 && canInsert && (
                  <button
                    type="button"
                    disabled={insertingToSlot}
                    onClick={() => handleUseFilesInEditor(selectedFileObjects)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#1a1446] hover:bg-[#2a216b] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {insertingToSlot ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Gunakan {selectedFileObjects.length} Foto ke Slot</span>
                  </button>
                )}

                {selectedFileObjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFiles(selectedFileObjects)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus ({selectedFileObjects.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={uploadingFiles}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white rounded-lg bg-gradient-to-r from-[#ff3d6e] to-[#ff7a45] hover:brightness-105 disabled:opacity-50 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  {uploadingFiles ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingFiles ? 'Mengunggah…' : '+ Upload Pas Foto'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inline Create Folder Form */}
        {showCreateFolder && !selectedFolder && (
          <form
            onSubmit={handleCreateFolderSubmit}
            className="px-5 py-4 bg-white border-b border-[#1a1446]/10 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5d5f75] mb-1">
                Nama Folder
              </label>
              <input
                type="text"
                required
                autoFocus
                maxLength={80}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Mis. Wisuda SMA 2026 / Karyawan PT…"
                className="w-full h-9 px-3 text-sm bg-[#fbfbfd] text-[#1a1446] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#ff3d6e]"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5d5f75] mb-1">
                Deskripsi (Opsional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
                placeholder="Catatan ukuran atau batch pas foto…"
                className="w-full h-9 px-3 text-sm bg-[#fbfbfd] text-[#1a1446] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#ff3d6e]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateFolder(false)}
                className="h-9 px-3.5 text-xs font-semibold text-[#5d5f75] bg-[#f4f5f8] hover:bg-[#e7eaf0] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingFolder || !newFolderName.trim()}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#1a1446] hover:bg-[#2a216b] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {creatingFolder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Folder</span>
              </button>
            </div>
          </form>
        )}

        {/* Main Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 bg-[#f4f5f8]/50">
          {errorMsg && (
            <div className="mb-4 flex items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() =>
                  selectedFolder
                    ? loadFiles(selectedFolder.id, searchQuery)
                    : loadFolders(searchQuery)
                }
                className="px-2.5 py-1 bg-white border border-rose-200 rounded text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {!selectedFolder ? (
            /* FOLDERS GRID */
            loadingFolders && safeFolders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-sm text-[#5d5f75] gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-[#ff3d6e]" />
                <span>Memuat folder galeri pas foto…</span>
              </div>
            ) : safeFolders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                <div className="w-12 h-12 rounded-xl bg-white border border-[#1a1446]/10 flex items-center justify-center text-[#5d5f75] mb-3">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-[#1a1446]">
                  {searchQuery
                    ? 'Tidak ada folder yang cocok dengan pencarian'
                    : 'Belum ada folder pas foto'}
                </p>
                <p className="text-xs text-[#5d5f75] mt-1 max-w-sm">
                  Buat folder baru untuk menyimpan koleksi pas foto per pelanggan atau acara agar siap dipakai kapan saja.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {safeFolders.map((folder) => {
                  const thumbBroken = brokenFolderThumbs[String(folder.id)];
                  return (
                    <div
                      key={String(folder.id)}
                      onClick={() => handleOpenFolder(folder)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target === e.currentTarget) {
                          handleOpenFolder(folder);
                        }
                      }}
                      tabIndex={0}
                      className="group relative flex flex-col bg-white border border-[#1a1446]/10 hover:border-[#1a1446]/35 rounded-xl overflow-hidden transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3d6e]"
                    >
                      <div className="relative aspect-[4/3] w-full bg-[#e7eaf0] overflow-hidden flex items-center justify-center">
                        {folder.preview_thumb && !thumbBroken ? (
                          <img
                            src={folder.preview_thumb}
                            alt={folder.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenFolderThumbs((prev) => ({
                                ...prev,
                                [String(folder.id)]: true,
                              }))
                            }
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1.5 text-[#5d5f75]">
                            <FolderOpen className="w-8 h-8 opacity-65" />
                          </div>
                        )}

                        {/* Folder Quick Actions */}
                        <div
                          className="absolute top-2 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="Ubah nama folder"
                            onClick={() => {
                              setRenamingFolder(folder);
                              setRenameFolderName(folder.name);
                            }}
                            className="w-7 h-7 rounded-md bg-white/95 hover:bg-white text-[#1a1446] border border-[#1a1446]/12 shadow-xs flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Hapus folder"
                            onClick={() => setConfirmDeleteFolder(folder)}
                            className="w-7 h-7 rounded-md bg-white/95 hover:bg-rose-50 text-rose-600 border border-[#1a1446]/12 shadow-xs flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3.5 flex flex-col gap-1">
                        <div className="text-sm font-bold text-[#1a1446] truncate">
                          {folder.name}
                        </div>
                        {folder.description && (
                          <div className="text-xs text-[#5d5f75] truncate">
                            {folder.description}
                          </div>
                        )}
                        <div className="mt-1 flex items-center justify-between text-[11px] font-semibold text-[#5d5f75] tabular-nums">
                          <span>{folder.file_count} foto</span>
                          <span className="text-[#ff3d6e]">Buka →</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* FILES GRID INSIDE SELECTED FOLDER */
            loadingFiles && safeFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-sm text-[#5d5f75] gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-[#ff3d6e]" />
                <span>Memuat pas foto dalam folder…</span>
              </div>
            ) : safeFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                <div className="w-12 h-12 rounded-xl bg-white border border-[#1a1446]/10 flex items-center justify-center text-[#5d5f75] mb-3">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-[#1a1446]">
                  {searchQuery
                    ? 'Tidak ada foto yang cocok dengan pencarian'
                    : 'Folder ini masih kosong'}
                </p>
                <p className="text-xs text-[#5d5f75] mt-1 max-w-sm">
                  Klik tombol “+ Upload Pas Foto” di atas untuk mengunggah banyak pas foto sekaligus ke folder ini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {safeFiles.map((file) => {
                  const fileKey = String(file.id);
                  const isSelected = selectedFileSet.has(fileKey);
                  const thumbFailed = brokenFileThumbs[fileKey];
                  const previewSrc = !thumbFailed ? file.thumb_url : file.file_url;

                  return (
                    <div
                      key={fileKey}
                      className={`group relative flex flex-col bg-white border rounded-xl overflow-hidden transition-all ${
                        isSelected
                          ? 'border-[#ff3d6e] ring-2 ring-[#ff3d6e]/25'
                          : 'border-[#1a1446]/10 hover:border-[#1a1446]/30'
                      }`}
                    >
                      {/* Thumbnail Container — ALWAYS uses file.thumb_url with lazy + async */}
                      <div
                        onClick={() => {
                          if (canInsert) {
                            if (selectedFileIds.length > 0) {
                              toggleSelectFile(file.id);
                            } else {
                              handleUseFilesInEditor([file]);
                            }
                          } else {
                            toggleSelectFile(file.id);
                          }
                        }}
                        className="relative aspect-[3/4] w-full bg-[#e7eaf0] overflow-hidden cursor-pointer flex items-center justify-center"
                      >
                        {previewSrc && thumbFailed !== undefined && thumbFailed && !file.file_url ? (
                          <div className="flex flex-col items-center justify-center text-[#5d5f75] p-3 text-center">
                            <ImageIcon className="w-6 h-6 opacity-60 mb-1" />
                            <span className="text-[11px] truncate max-w-full">{file.title}</span>
                          </div>
                        ) : (
                          <img
                            src={previewSrc}
                            alt={file.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            style={
                              canInsert && activeColorMode === 'grayscale'
                                ? { filter: 'grayscale(100%)' }
                                : undefined
                            }
                            onError={() => {
                              setBrokenFileThumbs((prev) => ({
                                ...prev,
                                [fileKey]: true,
                              }));
                            }}
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        )}

                        {/* Multi-select checkbox */}
                        <button
                          type="button"
                          aria-label={isSelected ? 'Batal pilih foto' : 'Pilih foto'}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectFile(file.id);
                          }}
                          className={`absolute top-2 left-2 w-7 h-7 rounded-md flex items-center justify-center border shadow-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#ff3d6e] border-[#ff3d6e] text-white'
                              : 'bg-white/95 border-[#1a1446]/15 text-[#1a1446] hover:bg-white'
                          }`}
                        >
                          {isSelected ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-[#5d5f75]" />
                          )}
                        </button>

                        {/* Quick rename & delete icons */}
                        <div
                          className="absolute top-2 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="Ubah label foto"
                            onClick={() => {
                              setRenamingFile(file);
                              setRenameFileTitle(file.title);
                            }}
                            className="w-7 h-7 rounded-md bg-white/95 hover:bg-white text-[#1a1446] border border-[#1a1446]/12 shadow-xs flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Hapus foto"
                            onClick={() => setConfirmDeleteFiles([file])}
                            className="w-7 h-7 rounded-md bg-white/95 hover:bg-rose-50 text-rose-600 border border-[#1a1446]/12 shadow-xs flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Footer Meta + Direct Insert CTA */}
                      <div className="p-2.5 flex flex-col gap-2">
                        <div className="min-w-0">
                          <div
                            className="text-xs font-semibold text-[#1a1446] truncate"
                            title={file.title}
                          >
                            {file.title}
                          </div>
                          {file.width && file.height ? (
                            <div className="text-[11px] text-[#5d5f75] tabular-nums">
                              {file.width} × {file.height} px
                            </div>
                          ) : null}
                        </div>

                        {canInsert && (
                          <button
                            type="button"
                            disabled={insertingToSlot}
                            onClick={() => handleUseFilesInEditor([file])}
                            className="w-full h-8 px-2.5 text-[11px] font-semibold text-white bg-[#1a1446] hover:bg-[#ff3d6e] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {insertingToSlot ? 'Memuat…' : 'Gunakan Foto'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>

        {/* Sub-Dialog: Rename Folder */}
        {renamingFolder && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/35 p-4">
            <form
              onSubmit={handleRenameFolderSubmit}
              className="w-full max-w-sm bg-white rounded-xl border border-[#1a1446]/15 shadow-xl p-5"
            >
              <h3 className="text-sm font-bold text-[#1a1446]">Ubah Nama Folder</h3>
              <input
                type="text"
                required
                autoFocus
                maxLength={80}
                value={renameFolderName}
                onChange={(e) => setRenameFolderName(e.target.value)}
                className="mt-3 w-full h-9 px-3 text-sm bg-[#fbfbfd] text-[#1a1446] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#ff3d6e]"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenamingFolder(null)}
                  className="h-9 px-3.5 text-xs font-semibold text-[#5d5f75] bg-[#f4f5f8] hover:bg-[#e7eaf0] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFolderRename || !renameFolderName.trim()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#1a1446] hover:bg-[#2a216b] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingFolderRename && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Sub-Dialog: Confirm Delete Folder */}
        {confirmDeleteFolder && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/35 p-4">
            <div className="w-full max-w-sm bg-white rounded-xl border border-[#1a1446]/15 shadow-xl p-5">
              <h3 className="text-sm font-bold text-[#1a1446]">Hapus Folder?</h3>
              <p className="mt-1.5 text-xs text-[#5d5f75]">
                Folder “{confirmDeleteFolder.name}” beserta seluruh pas foto di dalamnya akan dihapus permanen.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFolder(null)}
                  className="h-9 px-3.5 text-xs font-semibold text-[#5d5f75] bg-[#f4f5f8] hover:bg-[#e7eaf0] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingFolder}
                  onClick={handleConfirmDeleteFolder}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {deletingFolder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Hapus Folder</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sub-Dialog: Rename Photo Label */}
        {renamingFile && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/35 p-4">
            <form
              onSubmit={handleRenameFileSubmit}
              className="w-full max-w-sm bg-white rounded-xl border border-[#1a1446]/15 shadow-xl p-5"
            >
              <h3 className="text-sm font-bold text-[#1a1446]">Ubah Label Pas Foto</h3>
              <input
                type="text"
                required
                autoFocus
                maxLength={120}
                value={renameFileTitle}
                onChange={(e) => setRenameFileTitle(e.target.value)}
                className="mt-3 w-full h-9 px-3 text-sm bg-[#fbfbfd] text-[#1a1446] border border-[#1a1446]/15 rounded-lg focus:outline-none focus:border-[#ff3d6e]"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenamingFile(null)}
                  className="h-9 px-3.5 text-xs font-semibold text-[#5d5f75] bg-[#f4f5f8] hover:bg-[#e7eaf0] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFileRename || !renameFileTitle.trim()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#1a1446] hover:bg-[#2a216b] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingFileRename && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Label</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Sub-Dialog: Confirm Delete Files */}
        {confirmDeleteFiles && confirmDeleteFiles.length > 0 && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1a1446]/35 p-4">
            <div className="w-full max-w-sm bg-white rounded-xl border border-[#1a1446]/15 shadow-xl p-5">
              <h3 className="text-sm font-bold text-[#1a1446]">
                Hapus {confirmDeleteFiles.length} Pas Foto?
              </h3>
              <p className="mt-1.5 text-xs text-[#5d5f75]">
                {confirmDeleteFiles.length === 1
                  ? `Foto “${confirmDeleteFiles[0].title}” akan dihapus permanen dari galeri.`
                  : `${confirmDeleteFiles.length} foto terpilih akan dihapus permanen dari galeri.`}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFiles(null)}
                  className="h-9 px-3.5 text-xs font-semibold text-[#5d5f75] bg-[#f4f5f8] hover:bg-[#e7eaf0] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingFiles}
                  onClick={handleConfirmDeleteFiles}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {deletingFiles && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Hapus Foto</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FotoweGalleryModal;
