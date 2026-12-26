import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Newspaper,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
  Youtube
} from 'lucide-react';
import { CarouselNewsItem, CarouselNewsMediaType } from '../types';
import {
  isSafeHttpUrl,
  parseCarouselYouTubeUrl,
  uploadCarouselNewsImage,
  uploadCarouselNewsVideo
} from '../carouselNewsService';
import { CyberArcaneCornerFrame } from './ArcaneCyberTheme';

const NEWS_BADGE_PRESETS = [
  'Notícia',
  'Histórico • 1 de 1',
  'Comunidade',
  'Evento',
  'Lançamento',
  'Torneio'
];

interface CarouselNewsViewerModalProps {
  item: CarouselNewsItem | null;
  onClose: () => void;
}

export const CarouselNewsViewerModal: React.FC<CarouselNewsViewerModalProps> = ({
  item,
  onClose
}) => {
  if (!item) return null;

  const ytInfo = item.mediaType === 'youtube' ? parseCarouselYouTubeUrl(item.mediaUrl) : null;
  const externalLink =
    (item.ctaUrl && isSafeHttpUrl(item.ctaUrl) ? item.ctaUrl.trim() : '') ||
    (ytInfo ? ytInfo.watchUrl : '');
  const externalLabel =
    item.ctaLabel?.trim() || (ytInfo ? 'Assistir no YouTube' : 'Abrir Link');

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-black/88 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="cyber-arcane-box relative w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col border-[#c8a252]/60 shadow-[0_24px_70px_rgba(0,0,0,0.9)] bg-[#0c0910]"
        onClick={(e) => e.stopPropagation()}
      >
        <CyberArcaneCornerFrame accent="gold" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#c8a252]/28 bg-[#120e17] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[2px] bg-[#6b1419]/80 border border-[#e8c367]/50 text-[#f5d98a] font-cinzel font-bold text-[10px] uppercase tracking-[0.16em]">
              <Newspaper size={11} />
              <span>{item.badge || 'Notícia'}</span>
            </span>
            {item.dateLabel && (
              <span className="text-[11px] font-mono text-[#b4a792]">{item.dateLabel}</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar notícia"
            className="p-1.5 rounded-[3px] bg-[#1a1522] hover:bg-[#2a2135] border border-[#c8a252]/30 text-[#d8ccb5] hover:text-white transition cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          {/* Media Stage */}
          <div className="w-full bg-black border-b border-[#c8a252]/25">
            {item.mediaType === 'youtube' && ytInfo ? (
              <div className="relative w-full aspect-video bg-black">
                <iframe
                  src={ytInfo.autoplayEmbedUrl}
                  title={item.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            ) : item.mediaType === 'video' && item.mediaUrl ? (
              <div className="relative w-full aspect-video bg-black">
                <video
                  src={item.mediaUrl}
                  poster={item.thumbnailUrl || undefined}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              </div>
            ) : (
              <div className="w-full bg-[#070509] flex items-center justify-center">
                <img
                  src={item.mediaUrl || '/og-lightdark-tcg.png'}
                  alt={item.title}
                  className="w-full max-h-[58vh] object-contain"
                />
              </div>
            )}
          </div>

          {/* Editorial Body */}
          <div className="p-5 sm:p-7 space-y-4">
            <h3 className="text-xl sm:text-2xl md:text-3xl font-cinzel font-black text-[#f5ecda] leading-tight tracking-wide">
              {item.title}
            </h3>

            {item.summary && (
              <p className="font-lore text-sm sm:text-base text-[#dfd4be] leading-relaxed whitespace-pre-line">
                {item.summary}
              </p>
            )}

            <div className="pt-3 border-t border-[#c8a252]/20 flex flex-wrap items-center justify-between gap-3">
              {externalLink ? (
                <a
                  href={externalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="arena-btn ld-forged-cta inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm"
                >
                  {ytInfo ? <Youtube size={16} /> : <ExternalLink size={15} />}
                  <span>{externalLabel}</span>
                </a>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-[3px] bg-[#17131d] hover:bg-[#231c2b] border border-[#c8a252]/35 text-[#e6decb] font-cinzel font-bold uppercase tracking-wider text-xs transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CarouselNewsManagerTabProps {
  draftNews: CarouselNewsItem[];
  onChangeDraftNews: (next: CarouselNewsItem[]) => void;
}

const createEmptyNewsForm = (): {
  id: string | null;
  title: string;
  summary: string;
  badge: string;
  dateLabel: string;
  mediaType: CarouselNewsMediaType;
  mediaUrl: string;
  thumbnailUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  isActive: boolean;
} => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return {
    id: null,
    title: '',
    summary: '',
    badge: 'Notícia',
    dateLabel: `${dd}/${mm}/${yyyy}`,
    mediaType: 'youtube',
    mediaUrl: '',
    thumbnailUrl: '',
    ctaLabel: '',
    ctaUrl: '',
    isActive: true
  };
};

export const CarouselNewsManagerTab: React.FC<CarouselNewsManagerTabProps> = ({
  draftNews,
  onChangeDraftNews
}) => {
  const [form, setForm] = useState(createEmptyNewsForm);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingThumb, setIsUploadingThumb] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedYouTube = useMemo(
    () => (form.mediaType === 'youtube' ? parseCarouselYouTubeUrl(form.mediaUrl) : null),
    [form.mediaType, form.mediaUrl]
  );

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setIsUploadingImage(true);
    try {
      const url = await uploadCarouselNewsImage(file);
      setForm((prev) => ({ ...prev, mediaType: 'image', mediaUrl: url }));
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao enviar imagem. Tente novamente.');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleThumbFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setIsUploadingThumb(true);
    try {
      const url = await uploadCarouselNewsImage(file);
      setForm((prev) => ({ ...prev, thumbnailUrl: url }));
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao enviar imagem de capa.');
    } finally {
      setIsUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setIsUploadingVideo(true);
    setVideoUploadProgress(0);
    try {
      const url = await uploadCarouselNewsVideo(file, (pct) => setVideoUploadProgress(pct));
      setForm((prev) => ({ ...prev, mediaType: 'video', mediaUrl: url }));
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao enviar vídeo. Verifique o tamanho (máx. 120 MB).');
    } finally {
      setIsUploadingVideo(false);
      e.target.value = '';
    }
  };

  const handleCommitForm = () => {
    setFormError(null);
    const title = form.title.trim();
    const mediaUrl = form.mediaUrl.trim();
    if (!title) {
      setFormError('Informe um título para a notícia.');
      return;
    }
    if (!mediaUrl) {
      setFormError(
        form.mediaType === 'youtube'
          ? 'Cole o link do vídeo do YouTube.'
          : form.mediaType === 'video'
          ? 'Envie um vídeo ou cole o link direto do vídeo.'
          : 'Envie uma imagem ou cole o link da imagem.'
      );
      return;
    }
    if (form.mediaType === 'youtube' && !parseCarouselYouTubeUrl(mediaUrl)) {
      setFormError('Link do YouTube inválido. Use um link como https://www.youtube.com/watch?v=...');
      return;
    }

    const nextItem: CarouselNewsItem = {
      id: form.id || `news_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      summary: form.summary.trim(),
      badge: form.badge.trim() || 'Notícia',
      dateLabel: form.dateLabel.trim(),
      mediaType: form.mediaType,
      mediaUrl,
      ...(form.thumbnailUrl.trim() ? { thumbnailUrl: form.thumbnailUrl.trim() } : {}),
      ...(form.ctaLabel.trim() ? { ctaLabel: form.ctaLabel.trim() } : {}),
      ...(form.ctaUrl.trim()
        ? { ctaUrl: form.ctaUrl.trim() }
        : form.mediaType === 'youtube' && parsedYouTube
        ? { ctaUrl: parsedYouTube.watchUrl, ctaLabel: form.ctaLabel.trim() || 'Assistir no YouTube' }
        : {}),
      isActive: form.isActive,
      createdAt: form.id
        ? draftNews.find((n) => n.id === form.id)?.createdAt || new Date().toISOString()
        : new Date().toISOString()
    };

    if (form.id) {
      onChangeDraftNews(draftNews.map((item) => (item.id === form.id ? nextItem : item)));
    } else {
      onChangeDraftNews([nextItem, ...draftNews]);
    }
    setForm(createEmptyNewsForm());
  };

  const handleEditItem = (item: CarouselNewsItem) => {
    setFormError(null);
    setForm({
      id: item.id,
      title: item.title || '',
      summary: item.summary || '',
      badge: item.badge || 'Notícia',
      dateLabel: item.dateLabel || '',
      mediaType: item.mediaType || 'image',
      mediaUrl: item.mediaUrl || '',
      thumbnailUrl: item.thumbnailUrl || '',
      ctaLabel: item.ctaLabel || '',
      ctaUrl: item.ctaUrl || '',
      isActive: item.isActive !== false
    });
  };

  const handleMoveItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draftNews.length) return;
    const next = [...draftNews];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    onChangeDraftNews(next);
  };

  const handleToggleActive = (id: string) => {
    onChangeDraftNews(
      draftNews.map((item) =>
        item.id === id ? { ...item, isActive: item.isActive === false } : item
      )
    );
  };

  const handleDeleteItem = (id: string) => {
    if (form.id === id) setForm(createEmptyNewsForm());
    onChangeDraftNews(draftNews.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Editor Card */}
      <div className="p-4 sm:p-5 rounded-xl bg-slate-900 border border-amber-500/35 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Newspaper size={16} className="text-amber-400" />
              <span>{form.id ? 'Editando Notícia do Carrossel' : 'Nova Notícia para o Carrossel'}</span>
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Publique novidades da comunidade, conquistas 1 de 1, torneios ou avisos com imagem, vídeo enviado ou link do YouTube.
            </p>
          </div>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(createEmptyNewsForm())}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
            >
              Cancelar Edição
            </button>
          )}
        </div>

        {/* Media Type Selector */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'youtube', label: 'Link do YouTube', icon: Youtube },
              { id: 'image', label: 'Imagem Upada', icon: ImageIcon },
              { id: 'video', label: 'Vídeo Upado', icon: Film }
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = form.mediaType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFormError(null);
                  setForm((prev) => ({
                    ...prev,
                    mediaType: id,
                    mediaUrl: prev.mediaType === id ? prev.mediaUrl : ''
                  }));
                }}
                className={`px-3 py-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                <Icon size={15} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Media Input Area */}
        <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
          {form.mediaType === 'youtube' && (
            <>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Link do Vídeo no YouTube
              </label>
              <input
                type="url"
                value={form.mediaUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, mediaUrl: e.target.value }))}
                placeholder="https://www.youtube.com/watch?v=jNKPsRwETU0"
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              {parsedYouTube ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/35">
                  <div className="relative w-36 aspect-video rounded overflow-hidden bg-black shrink-0 border border-slate-700">
                    <img
                      src={parsedYouTube.thumbnailUrl}
                      alt="Miniatura do YouTube"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <Play size={20} className="text-white fill-white" />
                    </div>
                  </div>
                  <div className="text-xs text-emerald-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <Check size={14} /> Vídeo do YouTube reconhecido (modo sem cookies ativo)
                    </div>
                    <div className="text-[11px] text-slate-300 font-mono">
                      ID: {parsedYouTube.videoId}
                      {parsedYouTube.startSeconds > 0 ? ` · inicia em ${parsedYouTube.startSeconds}s` : ''}
                    </div>
                  </div>
                </div>
              ) : form.mediaUrl.trim() ? (
                <p className="text-xs text-rose-300">
                  Não foi possível identificar o vídeo. Cole o link completo do YouTube (watch, youtu.be ou shorts).
                </p>
              ) : null}
            </>
          )}

          {form.mediaType === 'image' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-200 text-xs font-bold cursor-pointer transition">
                  {isUploadingImage ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Upload size={14} />
                  )}
                  <span>{isUploadingImage ? 'Enviando imagem...' : 'Subir Imagem do Dispositivo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileUpload}
                    disabled={isUploadingImage}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-slate-400">ou cole uma URL direta abaixo</span>
              </div>

              <input
                type="url"
                value={form.mediaUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, mediaUrl: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />

              {form.mediaUrl.trim() && (
                <div className="flex items-center gap-3 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <img
                    src={form.mediaUrl}
                    alt="Prévia da imagem"
                    className="w-32 h-20 object-cover rounded bg-black border border-slate-700 shrink-0"
                  />
                  <span className="text-xs text-emerald-300 font-bold">
                    Imagem pronta para exibição no carrossel.
                  </span>
                </div>
              )}
            </div>
          )}

          {form.mediaType === 'video' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/50 text-purple-200 text-xs font-bold cursor-pointer transition">
                  {isUploadingVideo ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Upload size={14} />
                  )}
                  <span>
                    {isUploadingVideo
                      ? `Enviando vídeo (${videoUploadProgress}%)...`
                      : 'Subir Vídeo MP4/WebM (máx. 120 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    onChange={handleVideoFileUpload}
                    disabled={isUploadingVideo}
                    className="hidden"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition">
                  {isUploadingThumb ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <ImageIcon size={13} />
                  )}
                  <span>{isUploadingThumb ? 'Subindo capa...' : 'Capa Opcional'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleThumbFileUpload}
                    disabled={isUploadingThumb}
                    className="hidden"
                  />
                </label>
              </div>

              {isUploadingVideo && (
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-purple-400 transition-all duration-200"
                    style={{ width: `${videoUploadProgress}%` }}
                  />
                </div>
              )}

              <input
                type="url"
                value={form.mediaUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, mediaUrl: e.target.value }))}
                placeholder="Ou cole a URL direta do vídeo (.mp4 / .webm)..."
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />

              {form.mediaUrl.trim() && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <video
                    src={form.mediaUrl}
                    poster={form.thumbnailUrl || undefined}
                    muted
                    playsInline
                    controls
                    className="w-44 aspect-video rounded bg-black border border-slate-700 shrink-0"
                  />
                  <div className="text-xs text-emerald-300 space-y-1">
                    <div className="font-bold">Vídeo carregado e pronto!</div>
                    {form.thumbnailUrl && (
                      <div className="text-[11px] text-slate-400">Capa personalizada anexada.</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Title, Badge, Date */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
              Título da Notícia *
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Ex: Zubat encontrou o Mahina 1 de 1!"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
              Selo / Categoria
            </label>
            <input
              type="text"
              value={form.badge}
              onChange={(e) => setForm((prev) => ({ ...prev, badge: e.target.value }))}
              placeholder="Notícia"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
              Data / Destaque
            </label>
            <input
              type="text"
              value={form.dateLabel}
              onChange={(e) => setForm((prev) => ({ ...prev, dateLabel: e.target.value }))}
              placeholder="Ex: 15/12/2026"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Badge quick presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1">Selos rápidos:</span>
          {NEWS_BADGE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, badge: preset }))}
              className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                form.badge === preset
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Summary */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
            Texto / Descrição da Notícia
          </label>
          <textarea
            rows={3}
            value={form.summary}
            onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
            placeholder="Conte os detalhes da novidade, link de vídeo, campeonatos, cartas raras encontradas..."
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 resize-y"
          />
        </div>

        {/* Optional External CTA */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Texto do Botão Externo (Opcional)
            </label>
            <input
              type="text"
              value={form.ctaLabel}
              onChange={(e) => setForm((prev) => ({ ...prev, ctaLabel: e.target.value }))}
              placeholder="Ex: Assistir no YouTube / Ver Post"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Link Externo (Opcional)
            </label>
            <input
              type="url"
              value={form.ctaUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, ctaUrl: e.target.value }))}
              placeholder="https://... (no YouTube preenche sozinho)"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {formError && (
          <div className="px-3 py-2 rounded-lg bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs font-bold">
            {formError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
              className="accent-amber-500 w-4 h-4"
            />
            <span>Exibir imediatamente no carrossel da página inicial</span>
          </label>

          <button
            type="button"
            onClick={handleCommitForm}
            disabled={isUploadingImage || isUploadingVideo || isUploadingThumb}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider shadow cursor-pointer transition"
          >
            {form.id ? <Check size={15} /> : <Plus size={15} />}
            <span>{form.id ? 'Atualizar Notícia na Lista' : 'Adicionar Notícia à Lista'}</span>
          </button>
        </div>
      </div>

      {/* Existing News List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-300">
            Notícias Cadastradas ({draftNews.length})
          </h4>
          <span className="text-[11px] text-slate-400">
            Clique em &ldquo;Salvar Alterações do Carrossel&rdquo; abaixo para publicar no site.
          </span>
        </div>

        {draftNews.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-900/60 border border-dashed border-slate-700 text-center text-xs text-slate-400">
            Nenhuma notícia cadastrada. Use o formulário acima para publicar a primeira notícia.
          </div>
        ) : (
          <div className="space-y-2.5">
            {draftNews.map((item, idx) => {
              const yt = item.mediaType === 'youtube' ? parseCarouselYouTubeUrl(item.mediaUrl) : null;
              const thumbSrc =
                item.thumbnailUrl ||
                (yt ? yt.thumbnailUrl : item.mediaType === 'image' ? item.mediaUrl : '');
              const active = item.isActive !== false;

              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    active
                      ? 'bg-slate-900 border-amber-500/40'
                      : 'bg-slate-900/50 border-slate-800 opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-20 h-14 rounded-lg overflow-hidden bg-black border border-slate-700 shrink-0 flex items-center justify-center">
                      {thumbSrc ? (
                        <img src={thumbSrc} alt={item.title} className="w-full h-full object-cover" />
                      ) : (
                        <Film size={20} className="text-purple-300" />
                      )}
                      <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded bg-black/85 text-[9px] font-mono font-bold text-amber-300 uppercase">
                        {item.mediaType === 'youtube' ? 'YT' : item.mediaType === 'video' ? 'MP4' : 'IMG'}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-rose-950/80 border border-rose-500/40 text-amber-300 text-[10px] font-bold uppercase">
                          {item.badge || 'Notícia'}
                        </span>
                        {item.dateLabel && (
                          <span className="text-[10px] font-mono text-slate-400">{item.dateLabel}</span>
                        )}
                        {!active && (
                          <span className="text-[10px] font-mono text-slate-500 uppercase">• Oculta</span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-white truncate mt-0.5">
                        {item.title}
                      </div>
                      {item.summary && (
                        <div className="text-xs text-slate-400 line-clamp-1">{item.summary}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, -1)}
                      disabled={idx === 0}
                      title="Mover para cima"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 cursor-pointer"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, 1)}
                      disabled={idx === draftNews.length - 1}
                      title="Mover para baixo"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 cursor-pointer"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(item.id)}
                      title={active ? 'Ocultar do carrossel' : 'Mostrar no carrossel'}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        active
                          ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {active ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditItem(item)}
                      title="Editar notícia"
                      className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-200 cursor-pointer"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      title="Excluir notícia"
                      className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/40 text-rose-300 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
