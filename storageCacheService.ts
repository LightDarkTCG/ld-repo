import {
  getMetadata,
  listAll,
  ref as storageRef,
  StorageReference,
  updateMetadata,
  UploadMetadata
} from 'firebase/storage';
import { storage } from './firebase';

/**
 * Cabeçalho HTTP de cache de 1 ano (31.536.000 segundos) para arquivos imutáveis
 * (vídeos, cartas e imagens salvos com timestamp/nome único no Firebase Storage).
 * Evita que o navegador baixe novamente o mesmo vídeo/imagem a cada loop ou visita,
 * reduzindo drasticamente o consumo de egress/banda no Google Cloud Storage.
 */
export const ONE_YEAR_CACHE_CONTROL = 'public, max-age=31536000, immutable';

export const PRIORITY_VIDEO_STORAGE_FOLDERS = [
  'home_videos',
  'duel_videos',
  'VIDEOS',
  'carousel_news'
] as const;

export const ALL_MEDIA_STORAGE_FOLDERS = [
  'home_videos',
  'duel_videos',
  'VIDEOS',
  'carousel_news',
  'home_images',
  'products',
  'cards',
  'cards_variations',
  'wb_images',
  'market_media',
  'marketplace_covers',
  'blair_tour',
  'blair_tour_audio',
  'rarity_icons',
  'archetype_icons',
  'booster_covers',
  'daily_quiz',
  'theme_textures',
  'variations'
] as const;

export function buildCachedUploadMetadata(
  fileOrContentType?: File | Blob | string | null,
  extra?: Partial<UploadMetadata>
): UploadMetadata {
  let contentType: string | undefined;
  if (typeof fileOrContentType === 'string') {
    contentType = fileOrContentType.trim() || undefined;
  } else if (fileOrContentType && typeof fileOrContentType.type === 'string' && fileOrContentType.type.trim()) {
    contentType = fileOrContentType.type.trim();
  }

  return {
    ...(extra || {}),
    ...(contentType ? { contentType } : {}),
    cacheControl: ONE_YEAR_CACHE_CONTROL
  };
}

export interface StorageCacheMigrationProgress {
  phase: 'listing' | 'updating' | 'done';
  currentFolder: string;
  total: number;
  processed: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface StorageCacheMigrationResult {
  total: number;
  processed: number;
  updated: number;
  skipped: number;
  failed: number;
}

async function collectAllStorageRefsRecursive(
  dirRef: StorageReference,
  out: StorageReference[],
  depth = 0
): Promise<void> {
  if (depth > 4) return;
  try {
    const res = await listAll(dirRef);
    for (const item of res.items) {
      out.push(item);
    }
    for (const subPrefix of res.prefixes) {
      await collectAllStorageRefsRecursive(subPrefix, out, depth + 1);
    }
  } catch {
    // Pasta inexistente ou sem permissão de listagem — ignora e segue para a próxima
  }
}

/**
 * Percorre pastas existentes no Firebase Storage e aplica `cacheControl: public, max-age=31536000, immutable`
 * em todos os arquivos que ainda não possuem cache de 1 ano.
 * Deve ser executado por uma conta Admin autenticada com permissão de escrita no Storage.
 */
export async function applyOneYearCacheToStorageFolders(
  folders: readonly string[] = ALL_MEDIA_STORAGE_FOLDERS,
  onProgress?: (progress: StorageCacheMigrationProgress) => void
): Promise<StorageCacheMigrationResult> {
  const allRefs: StorageReference[] = [];
  const seenPaths = new Set<string>();

  for (const folder of folders) {
    onProgress?.({
      phase: 'listing',
      currentFolder: folder,
      total: allRefs.length,
      processed: 0,
      updated: 0,
      skipped: 0,
      failed: 0
    });
    const folderRefs: StorageReference[] = [];
    await collectAllStorageRefsRecursive(storageRef(storage, folder), folderRefs);
    for (const itemRef of folderRefs) {
      if (!seenPaths.has(itemRef.fullPath)) {
        seenPaths.add(itemRef.fullPath);
        allRefs.push(itemRef);
      }
    }
  }

  const result: StorageCacheMigrationResult = {
    total: allRefs.length,
    processed: 0,
    updated: 0,
    skipped: 0,
    failed: 0
  };

  const BATCH_SIZE = 8;
  for (let i = 0; i < allRefs.length; i += BATCH_SIZE) {
    const batch = allRefs.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (itemRef) => {
        try {
          const meta = await getMetadata(itemRef);
          const currentCache = String(meta.cacheControl || '');
          if (currentCache.includes('max-age=31536000')) {
            result.skipped += 1;
          } else {
            await updateMetadata(itemRef, {
              cacheControl: ONE_YEAR_CACHE_CONTROL
            });
            result.updated += 1;
          }
        } catch {
          result.failed += 1;
        } finally {
          result.processed += 1;
        }
      })
    );

    const lastRef = batch[batch.length - 1];
    const currentFolder = lastRef ? lastRef.fullPath.split('/')[0] || '' : '';
    onProgress?.({
      phase: 'updating',
      currentFolder,
      ...result
    });
  }

  onProgress?.({
    phase: 'done',
    currentFolder: '',
    ...result
  });

  return result;
}
