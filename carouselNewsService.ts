import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import { auth, db, storage, readBrowserCache, writeBrowserCache } from './firebase';
import { uploadMarketplaceImage } from './storeService';
import { buildCachedUploadMetadata } from './storageCacheService';
import { CarouselNewsConfig, CarouselNewsItem } from './types';

const CAROUSEL_NEWS_CACHE_KEY = 'ld_cache_carouselNews_v1';
const CAROUSEL_NEWS_DOC_PATH = 'homeSettings/carouselNews';

export interface ParsedYouTubeInfo {
  videoId: string;
  startSeconds: number;
  embedUrl: string;
  autoplayEmbedUrl: string;
  watchUrl: string;
  thumbnailUrl: string;
  maxResThumbnailUrl: string;
}

export const DEFAULT_CAROUSEL_NEWS: CarouselNewsItem[] = [
  {
    id: 'news_zubat_mahina_1of1',
    badge: 'Histórico • 1 de 1',
    dateLabel: 'Notícia Oficial',
    title: 'Zubat encontrou o Mahina 1 de 1!',
    summary:
      'Depois de abrir 130 boosters de Light Dark TCG em busca da carta única mais cobiçada da coleção, o Zubat finalmente encontrou o lendário Mahina - O Arauto do Véu (1 de 1) e publicou tudo em vídeo!',
    mediaType: 'youtube',
    mediaUrl: 'https://www.youtube.com/watch?v=jNKPsRwETU0',
    ctaLabel: 'Assistir no YouTube',
    ctaUrl: 'https://www.youtube.com/watch?v=jNKPsRwETU0',
    isActive: true,
    createdAt: '2026-12-15T12:00:00.000Z'
  }
];

function parseYouTubeTimeParam(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) return Math.max(0, parseInt(trimmed, 10));
  let total = 0;
  const h = trimmed.match(/(\d+)h/);
  const m = trimmed.match(/(\d+)m/);
  const s = trimmed.match(/(\d+)s/);
  if (h) total += parseInt(h[1], 10) * 3600;
  if (m) total += parseInt(m[1], 10) * 60;
  if (s) total += parseInt(s[1], 10);
  return Math.max(0, total);
}

/**
 * Extrai ID, thumbnail e embed cookie-free (youtube-nocookie.com) de qualquer link do YouTube.
 */
export function parseCarouselYouTubeUrl(rawUrl?: string | null): ParsedYouTubeInfo | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let videoId = '';
  let startSeconds = 0;

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = parsed.searchParams.get('v');
      if (vParam) {
        videoId = vParam;
      } else {
        const segments = parsed.pathname.split('/').filter(Boolean);
        const markerIdx = segments.findIndex((seg) =>
          ['embed', 'shorts', 'live', 'v'].includes(seg.toLowerCase())
        );
        if (markerIdx >= 0 && segments[markerIdx + 1]) {
          videoId = segments[markerIdx + 1];
        }
      }
    }

    startSeconds = parseYouTubeTimeParam(
      parsed.searchParams.get('t') || parsed.searchParams.get('start')
    );
  } catch {
    const idMatch = trimmed.match(
      /(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([a-zA-Z0-9_-]{11})/i
    );
    if (idMatch) videoId = idMatch[1];
    const tMatch = trimmed.match(/[?&](?:t|start)=([0-9hms]+)/i);
    if (tMatch) startSeconds = parseYouTubeTimeParam(tMatch[1]);
  }

  videoId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!videoId || videoId.length < 6) return null;

  const baseParams = new URLSearchParams();
  if (startSeconds > 0) baseParams.set('start', String(startSeconds));
  baseParams.set('rel', '0');
  baseParams.set('modestbranding', '1');

  const autoplayParams = new URLSearchParams(baseParams);
  autoplayParams.set('autoplay', '1');

  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?${baseParams.toString()}`;
  const autoplayEmbedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?${autoplayParams.toString()}`;
  const watchUrl =
    startSeconds > 0
      ? `https://www.youtube.com/watch?v=${videoId}&t=${startSeconds}s`
      : `https://www.youtube.com/watch?v=${videoId}`;

  return {
    videoId,
    startSeconds,
    embedUrl,
    autoplayEmbedUrl,
    watchUrl,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    maxResThumbnailUrl: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
  };
}

export function isSafeHttpUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeCarouselNewsItem(raw: Partial<CarouselNewsItem>, fallbackIdx = 0): CarouselNewsItem {
  const mediaType: CarouselNewsItem['mediaType'] =
    raw.mediaType === 'video' || raw.mediaType === 'youtube' ? raw.mediaType : 'image';
  const cleaned: CarouselNewsItem = {
    id: (raw.id || `news_${Date.now()}_${fallbackIdx}`).trim(),
    title: (raw.title || 'Notícia Light Dark TCG').trim().slice(0, 160),
    summary: (raw.summary || '').trim().slice(0, 2000),
    badge: (raw.badge || 'Notícia').trim().slice(0, 48),
    dateLabel: (raw.dateLabel || '').trim().slice(0, 40),
    mediaType,
    mediaUrl: (raw.mediaUrl || '').trim(),
    isActive: raw.isActive !== false,
    createdAt: raw.createdAt || new Date().toISOString()
  };
  if (raw.thumbnailUrl && raw.thumbnailUrl.trim()) {
    cleaned.thumbnailUrl = raw.thumbnailUrl.trim();
  }
  if (raw.ctaLabel && raw.ctaLabel.trim()) {
    cleaned.ctaLabel = raw.ctaLabel.trim().slice(0, 60);
  }
  if (raw.ctaUrl && raw.ctaUrl.trim()) {
    cleaned.ctaUrl = raw.ctaUrl.trim();
  }
  return cleaned;
}

export function hasCachedCarouselNews(): boolean {
  return Boolean(readBrowserCache<CarouselNewsConfig>(CAROUSEL_NEWS_CACHE_KEY));
}

export function readCachedCarouselNews(): CarouselNewsItem[] {
  const cached = readBrowserCache<CarouselNewsConfig>(CAROUSEL_NEWS_CACHE_KEY);
  if (cached && cached.initialized) {
    return Array.isArray(cached.items) ? cached.items : [];
  }
  return DEFAULT_CAROUSEL_NEWS;
}

export function subscribeCarouselNews(
  onItems: (items: CarouselNewsItem[]) => void,
  onError?: (err: unknown) => void
) {
  return onSnapshot(
    doc(db, 'homeSettings', 'carouselNews'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<CarouselNewsConfig>;
        const items = Array.isArray(data.items)
          ? data.items.map((item, idx) => normalizeCarouselNewsItem(item, idx))
          : [];
        const cfg: CarouselNewsConfig = {
          initialized: true,
          items,
          updatedAt: data.updatedAt
        };
        writeBrowserCache(CAROUSEL_NEWS_CACHE_KEY, cfg);
        onItems(items);
      } else {
        onItems(DEFAULT_CAROUSEL_NEWS);
      }
    },
    (err) => {
      console.error('Erro ao ouvir notícias do carrossel:', {
        path: CAROUSEL_NEWS_DOC_PATH,
        error: err instanceof Error ? err.message : String(err),
        userId: auth.currentUser?.uid
      });
      if (onError) onError(err);
    }
  );
}

export async function saveCarouselNews(items: CarouselNewsItem[]): Promise<CarouselNewsItem[]> {
  const normalized = (items || []).map((item, idx) => normalizeCarouselNewsItem(item, idx));
  const payload: CarouselNewsConfig = JSON.parse(
    JSON.stringify({
      initialized: true,
      items: normalized,
      updatedAt: new Date().toISOString()
    })
  );

  try {
    await setDoc(doc(db, 'homeSettings', 'carouselNews'), payload, { merge: true });
    writeBrowserCache(CAROUSEL_NEWS_CACHE_KEY, payload);
    return normalized;
  } catch (err) {
    console.error('Erro ao salvar notícias do carrossel:', {
      path: CAROUSEL_NEWS_DOC_PATH,
      error: err instanceof Error ? err.message : String(err),
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email
    });
    throw err;
  }
}

export async function uploadCarouselNewsImage(file: File): Promise<string> {
  return uploadMarketplaceImage(file, 'carousel_news/images');
}

export async function uploadCarouselNewsVideo(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const maxBytes = 120 * 1024 * 1024; // 120 MB
  if (file.size > maxBytes) {
    throw new Error('O vídeo excede o limite de 120 MB. Comprima o arquivo ou use um link do YouTube.');
  }

  const safeName = (file.name || 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileRef = storageRef(storage, `carousel_news/videos/${Date.now()}_${safeName}`);

  return new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(
      fileRef,
      file,
      buildCachedUploadMetadata(file.type || 'video/mp4')
    );

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}
