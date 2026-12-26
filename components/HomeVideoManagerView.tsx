import React, { useState, useMemo, useRef } from 'react';
import {
  Film,
  Plus,
  Trash2,
  Edit2,
  X,
  Eye,
  EyeOff,
  Search,
  Copy,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Save,
  Database,
  Play,
  Pause,
  Clock,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Upload,
  Loader2,
  Zap
} from 'lucide-react';
import { ref as storageRef, uploadBytesResumable, getDownloadURL, listAll } from 'firebase/storage';
import { storage } from '../firebase';
import {
  ALL_MEDIA_STORAGE_FOLDERS,
  applyOneYearCacheToStorageFolders,
  buildCachedUploadMetadata,
  StorageCacheMigrationProgress
} from '../storageCacheService';

export interface HomeBackgroundVideoItem {
  url: string;
  duration: number;
  position: string;
  transition: string;
  hidden?: boolean;
  label?: string;
}

interface HomeVideoManagerViewProps {
  videos: HomeBackgroundVideoItem[];
  onChangeVideos: (nextVideos: HomeBackgroundVideoItem[]) => void;
  onSaveVideos: (videosToSave?: HomeBackgroundVideoItem[]) => Promise<void>;
  saving?: boolean;
}

type VideoFilterMode = 'all' | 'visible' | 'hidden';

const POSITION_LABELS: Record<string, string> = {
  center: 'Centralizado',
  top: 'Superior',
  bottom: 'Inferior',
  left: 'Esquerda',
  right: 'Direita'
};

const TRANSITION_LABELS: Record<string, string> = {
  fade: 'Fade',
  none: 'Seca'
};

const extractReadableVideoName = (url: string, fallbackIndex: number): string => {
  if (!url || !url.trim()) return `Vídeo #${fallbackIndex + 1} (Sem URL)`;
  try {
    const withoutQuery = url.split('?')[0].split('#')[0];
    const decoded = decodeURIComponent(withoutQuery);
    const parts = decoded.split('/').filter(Boolean);
    const last = parts[parts.length - 1] || '';
    const cleaned = last.replace(/\.(mp4|webm|mov|m4v|ogg)$/i, '').replace(/[_-]+/g, ' ').trim();
    return cleaned || `Vídeo #${fallbackIndex + 1}`;
  } catch {
    return `Vídeo #${fallbackIndex + 1}`;
  }
};

const VideoThumbnailPreview: React.FC<{
  url: string;
  position?: string;
  index: number;
  isHidden: boolean;
}> = ({ url, position = 'center', index, isHidden }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [thumbReady, setThumbReady] = useState(false);

  const resolvedPosition = !position || position === 'center' ? 'center top' : position;
  const trimmedUrl = (url || '').trim();

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setHasError(false);
    try {
      if (Number.isFinite(v.duration) && v.duration > 0.3 && v.currentTime < 0.15) {
        v.currentTime = Math.min(0.6, v.duration * 0.15);
      }
    } catch {
      // Ignore seek errors on streaming videos
    }
  };

  const handleMouseEnter = () => {
    const v = videoRef.current;
    if (!v || !trimmedUrl || hasError) return;
    v.play()
      .then(() => setIsPlaying(true))
      .catch(() => {});
  };

  const handleMouseLeave = () => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setIsPlaying(false);
  };

  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v || !trimmedUrl || hasError) return;
    if (v.paused) {
      v.play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`w-36 h-24 sm:w-48 sm:h-28 rounded-xl bg-black border overflow-hidden shrink-0 flex items-center justify-center relative group ${
        isHidden ? 'border-amber-500/40' : 'border-slate-700'
      }`}
    >
      {trimmedUrl && !hasError ? (
        <>
          <video
            key={trimmedUrl}
            ref={videoRef}
            src={trimmedUrl}
            muted
            loop
            playsInline
            preload="metadata"
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            disableRemotePlayback
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            onLoadedMetadata={handleLoadedMetadata}
            onSeeked={() => setThumbReady(true)}
            onLoadedData={() => setThumbReady(true)}
            onError={() => setHasError(true)}
            className={`w-full h-full object-cover transition duration-300 ${
              isHidden ? 'opacity-65 group-hover:opacity-100' : 'opacity-95 group-hover:opacity-100'
            }`}
            style={{ objectPosition: resolvedPosition }}
          />
          {!thumbReady && (
            <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center pointer-events-none">
              <Film size={20} className="text-slate-600 animate-pulse" />
            </div>
          )}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/75 hover:bg-purple-600 border border-white/15 text-white flex items-center justify-center transition cursor-pointer shadow"
            title={isPlaying ? 'Pausar prévia' : 'Reproduzir prévia'}
          >
            {isPlaying ? <Pause size={12} /> : <Play size={12} className="ml-0.5" />}
          </button>
          {isPlaying && (
            <span className="absolute bottom-1.5 left-1.5 bg-purple-600/90 text-[9px] font-black uppercase tracking-wider text-white px-1.5 py-0.5 rounded pointer-events-none">
              Prévia
            </span>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center gap-1 text-slate-600 px-2 text-center">
          <Film size={22} />
          <span className="text-[10px] font-semibold">
            {hasError ? 'Erro ao carregar' : 'Sem link'}
          </span>
        </div>
      )}
      <span className="absolute top-1.5 left-1.5 bg-black/80 text-[10px] font-mono font-bold text-purple-300 px-1.5 py-0.5 rounded pointer-events-none">
        #{index + 1}
      </span>
    </div>
  );
};

export const HomeVideoManagerView: React.FC<HomeVideoManagerViewProps> = ({
  videos,
  onChangeVideos,
  onSaveVideos,
  saving = false
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'editor'>('list');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [filterMode, setFilterMode] = useState<VideoFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncingStorage, setSyncingStorage] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<StorageCacheMigrationProgress | null>(null);
  const [uploadState, setUploadState] = useState<{
    fileName: string;
    current: number;
    total: number;
    percent: number;
  } | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );
  const batchUploadInputRef = useRef<HTMLInputElement | null>(null);
  const editorUploadInputRef = useRef<HTMLInputElement | null>(null);

  const safeVideos = Array.isArray(videos) ? videos : [];

  const showBanner = (type: 'success' | 'info' | 'error', text: string) => {
    setBannerMsg({ type, text });
    setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const stats = useMemo(() => {
    const total = safeVideos.length;
    const hidden = safeVideos.filter((v) => Boolean(v?.hidden)).length;
    const visible = safeVideos.filter((v) => !v?.hidden && Boolean(v?.url?.trim())).length;
    return { total, visible, hidden };
  }, [safeVideos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return safeVideos
      .map((vid, idx) => ({ vid, idx }))
      .filter(({ vid, idx }) => {
        const isHidden = Boolean(vid?.hidden);
        if (filterMode === 'visible' && isHidden) return false;
        if (filterMode === 'hidden' && !isHidden) return false;
        if (q) {
          const readable = extractReadableVideoName(vid?.url || '', idx);
          const hay = [
            vid?.label || '',
            readable,
            vid?.url || '',
            POSITION_LABELS[vid?.position || 'center'] || '',
            TRANSITION_LABELS[vid?.transition || 'fade'] || ''
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [safeVideos, filterMode, searchQuery]);

  const updateVideoAt = (
    idx: number,
    updater: (prev: HomeBackgroundVideoItem) => HomeBackgroundVideoItem
  ) => {
    if (idx < 0 || idx >= safeVideos.length) return;
    const next = [...safeVideos];
    next[idx] = updater({ ...next[idx] });
    onChangeVideos(next);
  };

  const handleSaveAndNotify = async (
    overrideList?: HomeBackgroundVideoItem[],
    customMsg?: string
  ) => {
    await onSaveVideos(overrideList);
    showBanner(
      'success',
      customMsg || 'Alterações nos vídeos de fundo da página inicial salvas com sucesso!'
    );
  };

  const handleCreateNewVideo = (startHidden: boolean = false) => {
    const newVideo: HomeBackgroundVideoItem = {
      url: '',
      duration: 0,
      position: 'center',
      transition: 'fade',
      hidden: startHidden,
      label: ''
    };
    const next = [newVideo, ...safeVideos];
    onChangeVideos(next);
    setEditingIndex(0);
    setViewMode('editor');
  };

  const handleToggleVisibility = async (idx: number, shouldHide: boolean) => {
    const next = safeVideos.map((v, i) => (i === idx ? { ...v, hidden: shouldHide } : v));
    onChangeVideos(next);
    await handleSaveAndNotify(
      next,
      shouldHide
        ? 'Vídeo ocultado na página inicial (link mantido salvo).'
        : 'Vídeo marcado como visível na página inicial.'
    );
  };

  const handleMoveVideo = (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= safeVideos.length) return;
    const next = [...safeVideos];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    onChangeVideos(next);
    if (editingIndex === idx) {
      setEditingIndex(targetIdx);
    }
  };

  const handleDuplicateVideo = (idx: number) => {
    const orig = safeVideos[idx];
    if (!orig) return;
    const copy: HomeBackgroundVideoItem = {
      ...orig,
      label: orig.label ? `${orig.label} (Cópia)` : '',
      hidden: true
    };
    const next = [...safeVideos];
    next.splice(idx + 1, 0, copy);
    onChangeVideos(next);
    showBanner('info', 'Cópia criada como oculta logo abaixo. Clique em "Salvar Tudo" para confirmar.');
  };

  const handleDeleteVideo = (idx: number) => {
    const next = safeVideos.filter((_, i) => i !== idx);
    onChangeVideos(next);
    if (editingIndex !== null) {
      if (editingIndex === idx) {
        setEditingIndex(null);
        setViewMode('list');
      } else if (editingIndex > idx) {
        setEditingIndex(editingIndex - 1);
      }
    }
    showBanner('info', 'Vídeo removido da lista. Clique em "Salvar Tudo" para confirmar.');
  };

  const uploadSingleVideoToFirebase = (
    file: File,
    currentIndex: number,
    totalCount: number
  ): Promise<{ url: string; cleanLabel: string }> => {
    return new Promise((resolve, reject) => {
      const originalName = file.name || 'video.mp4';
      const extMatch = originalName.match(/\.([a-zA-Z0-9]+)$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
      const baseName = originalName
        .replace(/\.[^/.]+$/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 70) || 'video_home';

      const storagePath = `home_videos/${Date.now()}_${baseName}.${ext}`;
      const fileRef = storageRef(storage, storagePath);
      const task = uploadBytesResumable(
        fileRef,
        file,
        buildCachedUploadMetadata(file.type || 'video/mp4')
      );

      setUploadState({
        fileName: originalName,
        current: currentIndex,
        total: totalCount,
        percent: 0
      });

      task.on(
        'state_changed',
        (snapshot) => {
          const pct =
            snapshot.totalBytes > 0
              ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
              : 0;
          setUploadState({
            fileName: originalName,
            current: currentIndex,
            total: totalCount,
            percent: pct
          });
        },
        (err) => {
          reject(err);
        },
        async () => {
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            const cleanLabel = originalName
              .replace(/\.[^/.]+$/, '')
              .replace(/[_-]+/g, ' ')
              .trim();
            resolve({ url: downloadUrl, cleanLabel });
          } catch (err) {
            reject(err);
          }
        }
      );
    });
  };

  const handleBatchUploadFromPC = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files: File[] = (Array.from(fileList) as File[]).filter(
      (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(f.name)
    );
    e.target.value = '';

    if (files.length === 0) {
      showBanner('error', 'Selecione apenas arquivos de vídeo válidos (MP4, WebM, MOV).');
      return;
    }

    try {
      const uploadedItems: HomeBackgroundVideoItem[] = [];
      for (let idx = 0; idx < files.length; idx++) {
        const { url, cleanLabel } = await uploadSingleVideoToFirebase(
          files[idx],
          idx + 1,
          files.length
        );
        uploadedItems.push({
          url,
          duration: 0,
          position: 'center',
          transition: 'fade',
          hidden: false,
          label: cleanLabel
        });
      }

      const next = [...uploadedItems, ...safeVideos];
      onChangeVideos(next);
      await handleSaveAndNotify(
        next,
        uploadedItems.length === 1
          ? `Vídeo "${uploadedItems[0].label}" enviado para /home_videos e salvo na página inicial!`
          : `${uploadedItems.length} vídeos enviados para /home_videos e salvos com sucesso!`
      );
    } catch (err: any) {
      showBanner(
        'error',
        `Erro ao enviar vídeo para o Firebase Storage: ${err?.message || 'falha no upload'}`
      );
    } finally {
      setUploadState(null);
    }
  };

  const handleEditorUploadFromPC = async (
    targetIndex: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)) {
      showBanner('error', 'Selecione um arquivo de vídeo válido (MP4, WebM, MOV).');
      return;
    }

    try {
      const { url, cleanLabel } = await uploadSingleVideoToFirebase(file, 1, 1);
      const next = safeVideos.map((v, i) =>
        i === targetIndex
          ? {
              ...v,
              url,
              label: v.label?.trim() ? v.label : cleanLabel
            }
          : v
      );
      onChangeVideos(next);
      await handleSaveAndNotify(
        next,
        `Vídeo enviado para /home_videos e vinculado ao Vídeo #${targetIndex + 1}!`
      );
    } catch (err: any) {
      showBanner(
        'error',
        `Erro ao enviar vídeo para o Firebase Storage: ${err?.message || 'falha no upload'}`
      );
    } finally {
      setUploadState(null);
    }
  };

  const handleSyncStorage = async () => {
    setSyncingStorage(true);
    try {
      const listRef = storageRef(storage, 'home_videos');
      const res = await listAll(listRef);
      if (res.items.length === 0) {
        showBanner('info', 'Nenhum vídeo encontrado no Storage em /home_videos.');
        return;
      }
      const urls = await Promise.all(res.items.map((item) => getDownloadURL(item)));
      const existingUrls = safeVideos.map((v) => v.url);
      const newVideos: HomeBackgroundVideoItem[] = urls
        .filter((u) => !existingUrls.includes(u))
        .map((url) => ({
          url,
          duration: 0,
          position: 'center',
          transition: 'fade',
          hidden: false,
          label: ''
        }));

      if (newVideos.length > 0) {
        const next = [...newVideos, ...safeVideos];
        onChangeVideos(next);
        showBanner(
          'success',
          `${newVideos.length} novo(s) vídeo(s) importado(s) do Storage no topo da lista! Clique em "Salvar Tudo" para gravar.`
        );
      } else {
        showBanner('info', 'Todos os vídeos do Storage já estão na lista.');
      }
    } catch (e: any) {
      showBanner('error', `Erro ao sincronizar Storage: ${e?.message || 'falha desconhecida'}`);
    } finally {
      setSyncingStorage(false);
    }
  };

  const handleApplyOneYearCacheToAll = async () => {
    if (cacheProgress && cacheProgress.phase !== 'done') return;
    setCacheProgress({
      phase: 'listing',
      currentFolder: 'home_videos',
      total: 0,
      processed: 0,
      updated: 0,
      skipped: 0,
      failed: 0
    });
    try {
      const res = await applyOneYearCacheToStorageFolders(ALL_MEDIA_STORAGE_FOLDERS, (progress) => {
        setCacheProgress(progress);
      });
      if (res.failed === 0 && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('ld_storage_cache_1y_videos_v1', 'done');
        } catch {
          // ignore
        }
      }
      showBanner(
        res.failed > 0 && res.updated === 0 ? 'error' : 'success',
        `Cache de 1 ano aplicado! ${res.updated} arquivo(s) atualizado(s), ${res.skipped} já estavam em cache${res.failed > 0 ? `, ${res.failed} com erro` : ''}.`
      );
    } catch (e: any) {
      showBanner('error', `Erro ao aplicar cache de 1 ano: ${e?.message || 'falha desconhecida'}`);
    } finally {
      setTimeout(() => setCacheProgress(null), 5000);
    }
  };

  const activeEditingVideo =
    editingIndex !== null && editingIndex >= 0 && editingIndex < safeVideos.length
      ? safeVideos[editingIndex]
      : null;

  // ============================================================================
  // RENDER: DEDICATED VIDEO EDITOR VIEW (STYLE MATCHING STORE EDITOR)
  // ============================================================================
  if (viewMode === 'editor' && activeEditingVideo && editingIndex !== null) {
    const i = editingIndex;
    const vid = activeEditingVideo;
    const isHidden = Boolean(vid.hidden);
    const resolvedPosition =
      !vid.position || vid.position === 'center' ? 'center top' : vid.position;
    const displayName =
      vid.label?.trim() || extractReadableVideoName(vid.url || '', i);

    return (
      <div className="space-y-6">
        {/* Top Editor Header */}
        <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setEditingIndex(null);
              }}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition shrink-0 cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Voltar aos Vídeos</span>
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold text-purple-400">
                  Vídeo #{i + 1}
                </span>
                {isHidden ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                    <EyeOff size={10} />
                    <span>Oculto (Link Salvo)</span>
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                    <Eye size={10} />
                    <span>Visível na Home</span>
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-black text-white truncate mt-0.5">
                {displayName}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleDeleteVideo(i)}
              className="px-3.5 py-2.5 rounded-xl bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Remover</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveAndNotify()}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider transition flex items-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer"
            >
              <Save size={15} />
              <span>{saving ? 'Salvando...' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </div>

        {uploadState && (
          <div className="p-4 rounded-xl bg-purple-950/60 border border-purple-500/50 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-purple-200">
              <span className="flex items-center gap-2 truncate">
                <Loader2 size={15} className="animate-spin text-purple-400 shrink-0" />
                <span className="truncate">
                  Enviando para <code className="text-purple-300">home_videos/</code>: {uploadState.fileName} ({uploadState.current}/{uploadState.total})
                </span>
              </span>
              <span className="font-mono text-emerald-300 shrink-0 ml-2">{uploadState.percent}%</span>
            </div>
            <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-purple-500/30">
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-emerald-400 transition-all duration-150"
                style={{ width: `${uploadState.percent}%` }}
              />
            </div>
          </div>
        )}

        {bannerMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
              bannerMsg.type === 'success'
                ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                : bannerMsg.type === 'error'
                ? 'bg-red-950/80 border-red-500/60 text-red-200'
                : 'bg-slate-900 border-purple-500/50 text-purple-200'
            }`}
          >
            <span className="flex items-center gap-2">
              {bannerMsg.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
              {bannerMsg.text}
            </span>
            <button type="button" onClick={() => setBannerMsg(null)}>
              <X size={14} />
            </button>
          </div>
        )}

        {/* Editor 2-Column Workspace: Live Preview + Config Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live Hero Preview */}
          <div className="lg:col-span-6 bg-slate-900 border border-slate-700/80 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                <Film size={16} className="text-purple-400" />
                <span>Prévia do Vídeo (Enquadramento Real)</span>
              </h4>
              <span className="text-[11px] font-mono text-slate-400">
                {POSITION_LABELS[vid.position || 'center'] || 'Centralizado'}
              </span>
            </div>

            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-slate-700 flex items-center justify-center">
              {vid.url?.trim() ? (
                <video
                  key={vid.url.trim()}
                  src={vid.url.trim()}
                  controls
                  controlsList="nodownload noplaybackrate"
                  disablePictureInPicture
                  disableRemotePlayback
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                  style={{ objectPosition: resolvedPosition }}
                />
              ) : (
                <div className="text-center space-y-2 text-slate-500 p-6">
                  <Film size={36} className="mx-auto opacity-60" />
                  <p className="text-xs font-semibold">
                    Cole a URL do vídeo ao lado para visualizar a prévia aqui.
                  </p>
                </div>
              )}
              {isHidden && (
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-amber-500/90 text-slate-950 text-[11px] font-black uppercase flex items-center gap-1.5 shadow">
                  <EyeOff size={12} />
                  <span>Oculto na Página Inicial</span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              O enquadramento acima reflete a opção de <strong>Posicionamento</strong> selecionada. Mesmo quando marcado como oculto, o link continua salvo aqui para reativar com um clique.
            </p>
          </div>

          {/* Right: Settings Form */}
          <div className="lg:col-span-6 bg-slate-900 border border-slate-700/80 rounded-2xl p-5 space-y-5">
            <h4 className="text-sm font-black text-white flex items-center gap-2 border-b border-slate-800 pb-3">
              <SlidersHorizontal size={16} className="text-purple-400" />
              <span>Configurações do Vídeo</span>
            </h4>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1.5">
                Nome / Apelido (opcional, facilita identificar na lista)
              </label>
              <input
                type="text"
                value={vid.label || ''}
                onChange={(e) =>
                  updateVideoAt(i, (prev) => ({ ...prev, label: e.target.value }))
                }
                placeholder="Ex: Trailer Natal, Fundo Caos, Dragão Roxo..."
                className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-slate-300">
                  URL do Vídeo (MP4 / WebM / Firebase Storage)
                </label>
                <input
                  ref={editorUploadInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleEditorUploadFromPC(i, e)}
                />
                <button
                  type="button"
                  disabled={Boolean(uploadState) || saving}
                  onClick={() => editorUploadInputRef.current?.click()}
                  className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
                >
                  {uploadState ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                  <span>Enviar Vídeo do PC (home_videos)</span>
                </button>
              </div>
              <input
                type="text"
                value={vid.url || ''}
                onChange={(e) =>
                  updateVideoAt(i, (prev) => ({ ...prev, url: e.target.value }))
                }
                placeholder="https://... ou clique em Enviar Vídeo do PC"
                className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono outline-none"
              />
            </div>

            {/* Visibility Toggle Box */}
            <label
              className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer select-none transition ${
                isHidden
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/15'
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={isHidden}
                  onChange={(e) =>
                    updateVideoAt(i, (prev) => ({ ...prev, hidden: e.target.checked }))
                  }
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
                <div>
                  <div className="text-xs font-black flex items-center gap-1.5">
                    {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>Não exibir na página inicial (manter link salvo)</span>
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    {isHidden
                      ? 'Este vídeo está salvo, mas NÃO aparecerá no fundo da página inicial.'
                      : 'Este vídeo está ativo e pode aparecer no fundo da página inicial.'}
                  </div>
                </div>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">
                  Duração (seg, 0 = loop)
                </label>
                <input
                  type="number"
                  min={0}
                  value={vid.duration ?? 0}
                  onChange={(e) =>
                    updateVideoAt(i, (prev) => ({
                      ...prev,
                      duration: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">
                  Posicionamento
                </label>
                <select
                  value={vid.position || 'center'}
                  onChange={(e) =>
                    updateVideoAt(i, (prev) => ({ ...prev, position: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
                >
                  <option value="center">Centralizado</option>
                  <option value="top">Superior</option>
                  <option value="bottom">Inferior</option>
                  <option value="left">Esquerda</option>
                  <option value="right">Direita</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">
                  Transição (Entrada)
                </label>
                <select
                  value={vid.transition || 'fade'}
                  onChange={(e) =>
                    updateVideoAt(i, (prev) => ({ ...prev, transition: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
                >
                  <option value="fade">Fade</option>
                  <option value="none">Seca</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: STORE-STYLE VIDEO MANAGER DASHBOARD & THUMBNAIL LIST (VIEW A)
  // ============================================================================
  return (
    <div className="space-y-5">
      {/* Top Dashboard Header (Store Style) */}
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <Film size={20} className="text-purple-400" />
              <span>Central de Vídeos de Fundo (Página Inicial)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Veja a miniatura de cada vídeo, passe o mouse para assistir à prévia, oculte links sem apagá-los ou abra a edição completa.
            </p>
          </div>

          {/* Primary Top Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={batchUploadInputRef}
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              onChange={handleBatchUploadFromPC}
            />
            <button
              type="button"
              disabled={Boolean(uploadState) || saving}
              onClick={() => batchUploadInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider transition flex items-center gap-2 shadow-lg shadow-purple-950/50 cursor-pointer"
              title="Enviar um ou mais vídeos direto do computador para a pasta home_videos no Firebase Storage"
            >
              {uploadState ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              <span>{uploadState ? `Enviando ${uploadState.percent}%` : 'Enviar Vídeo do PC'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleCreateNewVideo(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} />
              <span>Colar Link</span>
            </button>

            <button
              type="button"
              onClick={() => handleCreateNewVideo(true)}
              className="px-3.5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Adiciona um vídeo já marcado como Oculto para você salvar o link e exibir depois"
            >
              <EyeOff size={15} className="text-amber-400" />
              <span>+ Vídeo Oculto</span>
            </button>

            <button
              type="button"
              disabled={syncingStorage}
              onClick={handleSyncStorage}
              className="px-3.5 py-2.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 disabled:opacity-50 border border-cyan-500/40 text-cyan-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Database size={15} className="text-cyan-400" />
              <span>{syncingStorage ? 'Sincronizando...' : 'Sincronizar Storage'}</span>
            </button>

            <button
              type="button"
              disabled={Boolean(cacheProgress && cacheProgress.phase !== 'done')}
              onClick={handleApplyOneYearCacheToAll}
              className="px-3.5 py-2.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 disabled:opacity-50 border border-amber-400/50 text-amber-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Aplica cache de 1 ano (public, max-age=31536000) em todos os vídeos e imagens já enviados no Firebase Storage"
            >
              {cacheProgress && cacheProgress.phase !== 'done' ? (
                <Loader2 size={15} className="animate-spin text-amber-300" />
              ) : (
                <Zap size={15} className="text-amber-300" />
              )}
              <span>
                {cacheProgress && cacheProgress.phase !== 'done'
                  ? `Cache ${cacheProgress.processed}/${cacheProgress.total || '...'}`
                  : 'Cache 1 Ano (Storage)'}
              </span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveAndNotify()}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider transition flex items-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer"
            >
              <Save size={15} />
              <span>{saving ? 'Salvando...' : 'Salvar Tudo'}</span>
            </button>
          </div>
        </div>

        {cacheProgress && (
          <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/45 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-amber-200 gap-2">
              <span className="truncate">
                {cacheProgress.phase === 'listing'
                  ? `Listando arquivos em ${cacheProgress.currentFolder}/... (${cacheProgress.total} encontrados)`
                  : cacheProgress.phase === 'updating'
                  ? `Aplicando cache de 1 ano em ${cacheProgress.currentFolder}/ (${cacheProgress.processed}/${cacheProgress.total}) — ${cacheProgress.updated} atualizados, ${cacheProgress.skipped} já em cache`
                  : `Concluído: ${cacheProgress.updated} atualizados, ${cacheProgress.skipped} já em cache${cacheProgress.failed > 0 ? `, ${cacheProgress.failed} falhas` : ''}`}
              </span>
              <span className="font-mono text-amber-300 shrink-0">
                {cacheProgress.total > 0
                  ? `${Math.round((cacheProgress.processed / cacheProgress.total) * 100)}%`
                  : '...'}
              </span>
            </div>
            {cacheProgress.total > 0 && (
              <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-amber-500/30">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${Math.round((cacheProgress.processed / cacheProgress.total) * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Total Salvos</div>
            <div className="text-xl font-black font-mono text-white mt-0.5">{stats.total}</div>
          </div>

          <div className="bg-slate-950/80 border border-emerald-500/30 rounded-xl p-3">
            <div className="text-[11px] text-emerald-300 flex items-center gap-1">
              <Eye size={12} />
              <span>Visíveis na Home</span>
            </div>
            <div className="text-xl font-black font-mono text-emerald-400 mt-0.5">
              {stats.visible}
            </div>
          </div>

          <div className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-3">
            <div className="text-[11px] text-amber-300 flex items-center gap-1">
              <EyeOff size={12} />
              <span>Ocultos (Links Salvos)</span>
            </div>
            <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
              {stats.hidden}
            </div>
          </div>
        </div>
      </div>

      {uploadState && (
        <div className="p-4 rounded-2xl bg-purple-950/60 border border-purple-500/50 space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs font-bold text-purple-200">
            <span className="flex items-center gap-2 truncate">
              <Loader2 size={15} className="animate-spin text-purple-400 shrink-0" />
              <span className="truncate">
                Enviando para <code className="text-purple-300">home_videos/</code>: {uploadState.fileName} ({uploadState.current}/{uploadState.total})
              </span>
            </span>
            <span className="font-mono text-emerald-300 shrink-0 ml-2">{uploadState.percent}%</span>
          </div>
          <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-purple-500/30">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-emerald-400 transition-all duration-150"
              style={{ width: `${uploadState.percent}%` }}
            />
          </div>
        </div>
      )}

      {bannerMsg && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
              : bannerMsg.type === 'error'
              ? 'bg-red-950/80 border-red-500/60 text-red-200'
              : 'bg-slate-900 border-purple-500/50 text-purple-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {bannerMsg.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
            {bannerMsg.text}
          </span>
          <button type="button" onClick={() => setBannerMsg(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `Todos (${stats.total})` },
            { id: 'visible', label: `Visíveis na Home (${stats.visible})` },
            { id: 'hidden', label: `Ocultos / Link Salvo (${stats.hidden})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id as VideoFilterMode)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-purple-600 text-white shadow'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            size={14}
            className="text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome ou URL do vídeo..."
            className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
          />
        </div>
      </div>

      {/* Videos List with Thumbnails & Direct Controls */}
      {filteredVideos.length === 0 ? (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-12 text-center space-y-4">
          <Film size={40} className="mx-auto text-slate-600" />
          <div className="space-y-1">
            <h4 className="text-base font-bold text-white">
              Nenhum vídeo encontrado neste filtro
            </h4>
            <p className="text-xs text-slate-400">
              Adicione um novo vídeo visível ou oculto, ou sincronize os vídeos já enviados ao Storage.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleCreateNewVideo(false)}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition cursor-pointer"
            >
              + Adicionar Vídeo
            </button>
            <button
              type="button"
              onClick={() => handleCreateNewVideo(true)}
              className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold transition cursor-pointer"
            >
              + Adicionar Vídeo Oculto
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredVideos.map(({ vid, idx }) => {
            const isHidden = Boolean(vid?.hidden);
            const displayName =
              vid?.label?.trim() || extractReadableVideoName(vid?.url || '', idx);
            const durationText =
              vid?.duration && vid.duration > 0 ? `${vid.duration}s` : 'Loop completo';

            return (
              <div
                key={`${vid?.url || 'empty'}_${idx}`}
                className={`rounded-2xl border p-4 sm:p-5 transition shadow-lg flex flex-col xl:flex-row xl:items-center justify-between gap-4 ${
                  isHidden
                    ? 'bg-slate-900/60 border-amber-500/40'
                    : 'bg-slate-900 border-slate-700/80 hover:border-purple-500/50'
                }`}
              >
                {/* Left: Live Video Thumbnail + Core Info */}
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <VideoThumbnailPreview
                    url={vid?.url || ''}
                    position={vid?.position}
                    index={idx}
                    isHidden={isHidden}
                  />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {isHidden ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                          <EyeOff size={11} />
                          <span>Oculto (Link Salvo)</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                          <Eye size={11} />
                          <span>Visível na Home</span>
                        </span>
                      )}

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-950/80 border border-purple-700/50 text-purple-200 flex items-center gap-1">
                        <Clock size={10} />
                        <span>{durationText}</span>
                      </span>

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-950 border border-slate-800 text-slate-300">
                        Posição: {POSITION_LABELS[vid?.position || 'center'] || 'Centralizado'}
                      </span>

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-950 border border-slate-800 text-slate-400 flex items-center gap-1">
                        <Sparkles size={10} />
                        <span>{TRANSITION_LABELS[vid?.transition || 'fade'] || 'Fade'}</span>
                      </span>
                    </div>

                    <h4 className="text-base font-black text-white truncate">
                      {displayName}
                    </h4>

                    <p
                      className="text-[11px] font-mono text-slate-400 truncate"
                      title={vid?.url || ''}
                    >
                      {vid?.url?.trim() || '(Nenhuma URL preenchida — clique em Editar Vídeo)'}
                    </p>
                  </div>
                </div>

                {/* Middle: Direct Visibility Toggle (Zero modal needed!) */}
                <div className="flex items-center gap-3 bg-slate-950/90 border border-slate-800 rounded-xl p-3 shrink-0">
                  <label
                    className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition flex items-center gap-2 select-none ${
                      isHidden
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                    title="Marque para não exibir este vídeo na página inicial mantendo o link salvo."
                  >
                    <input
                      type="checkbox"
                      checked={isHidden}
                      disabled={saving}
                      onChange={(e) => handleToggleVisibility(idx, e.target.checked)}
                      className="w-3.5 h-3.5 accent-amber-500 rounded cursor-pointer"
                    />
                    <span>Não exibir na página inicial</span>
                  </label>
                </div>

                {/* Right: Open Dedicated Editor, Reorder, Duplicate, Delete */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingIndex(idx);
                      setViewMode('editor');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black transition flex items-center gap-1.5 shadow-md shadow-purple-950/50 cursor-pointer"
                  >
                    <Edit2 size={14} />
                    <span>Editar Vídeo</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveVideo(idx, 'up')}
                      className="p-2 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-30 border border-slate-800 text-slate-300 transition cursor-pointer"
                      title="Subir na lista"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === safeVideos.length - 1}
                      onClick={() => handleMoveVideo(idx, 'down')}
                      className="p-2 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-30 border border-slate-800 text-slate-300 transition cursor-pointer"
                      title="Descer na lista"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateVideo(idx)}
                      className="p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-purple-300 transition cursor-pointer"
                      title="Duplicar vídeo (cria cópia oculta)"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(idx)}
                      className="p-2 rounded-lg bg-slate-950 hover:bg-red-950/60 border border-slate-800 text-red-400 transition cursor-pointer"
                      title="Remover vídeo"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
