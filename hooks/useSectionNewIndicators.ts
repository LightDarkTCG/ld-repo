import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../firebase';
import { CardData, ExclusiveProduct, RafflePublicConfig } from '../types';

export type NewIndicatorSectionKey = 'mercado' | 'sorteio' | 'torneio' | 'lore' | 'catalogo';

const STORAGE_KEY = 'ld_seen_section_fingerprints_v1';

type SeenMap = Partial<Record<NewIndicatorSectionKey, string>>;

function readSeenMap(): SeenMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSeenMap(next: SeenMap) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function fastStringHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function extractTimestampValue(value: any): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value?.toMillis === 'function') {
    try {
      return value.toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof value?.seconds === 'number') {
    return value.seconds * 1000;
  }
  return 0;
}

interface UseSectionNewIndicatorsParams {
  products: ExclusiveProduct[];
  raffleConfig: RafflePublicConfig;
  allCards: CardData[];
}

export function useSectionNewIndicators({
  products,
  raffleConfig,
  allCards
}: UseSectionNewIndicatorsParams) {
  const [seenMap, setSeenMap] = useState<SeenMap>(() => readSeenMap());
  const [marketplaceListingsSig, setMarketplaceListingsSig] = useState<string>('');
  const [torneioSig, setTorneioSig] = useState<string>('');
  const [loreSig, setLoreSig] = useState<string>('');

  // Consulta leve, limitada e única por carregamento para detectar novidades no Mercado (comunidade), Torneio e Lore
  useEffect(() => {
    let cancelled = false;

    const loadRemoteFingerprints = async () => {
      const [listingsRes, tournamentsRes, wbItemsRes, wbTimelineRes, loreArticlesRes] =
        await Promise.allSettled([
          getDocs(query(collection(db, 'marketplaceListings'), limit(50))),
          getDocs(query(collection(db, 'tournaments'), limit(50))),
          getDocs(query(collection(db, 'wbItems'), limit(100))),
          getDocs(query(collection(db, 'wbTimelineEvents'), limit(100))),
          getDocs(query(collection(db, 'loreArticles'), limit(60)))
        ]);

      if (cancelled) return;

      if (listingsRes.status === 'fulfilled') {
        const docs = listingsRes.value.docs;
        if (docs.length > 0) {
          const tokens = docs
            .map((d) => {
              const data = d.data() as any;
              const ts = Math.max(
                extractTimestampValue(data.updatedAt),
                extractTimestampValue(data.createdAt)
              );
              return `${d.id}:${ts}:${data.status || ''}`;
            })
            .sort();
          setMarketplaceListingsSig(`${docs.length}:${fastStringHash(tokens.join('|'))}`);
        } else {
          setMarketplaceListingsSig('0');
        }
      }

      if (tournamentsRes.status === 'fulfilled') {
        const docs = tournamentsRes.value.docs;
        if (docs.length > 0) {
          const tokens = docs
            .map((d) => {
              const data = d.data() as any;
              const ts = Math.max(
                extractTimestampValue(data.updatedAt),
                extractTimestampValue(data.createdAt)
              );
              return `${d.id}:${ts}:${data.status || ''}:${data.name || ''}`;
            })
            .sort();
          setTorneioSig(`${docs.length}:${fastStringHash(tokens.join('|'))}`);
        }
      }

      const loreTokens: string[] = [];
      let loreTotal = 0;

      if (wbItemsRes.status === 'fulfilled') {
        loreTotal += wbItemsRes.value.docs.length;
        wbItemsRes.value.docs.forEach((d) => {
          const data = d.data() as any;
          const ts = Math.max(
            extractTimestampValue(data.updatedAt),
            extractTimestampValue(data.createdAt)
          );
          loreTokens.push(`i:${d.id}:${ts}:${data.title || data.name || ''}`);
        });
      }

      if (wbTimelineRes.status === 'fulfilled') {
        loreTotal += wbTimelineRes.value.docs.length;
        wbTimelineRes.value.docs.forEach((d) => {
          const data = d.data() as any;
          const ts = Math.max(
            extractTimestampValue(data.updatedAt),
            extractTimestampValue(data.createdAt)
          );
          loreTokens.push(`t:${d.id}:${ts}:${data.title || ''}`);
        });
      }

      if (loreArticlesRes.status === 'fulfilled') {
        loreTotal += loreArticlesRes.value.docs.length;
        loreArticlesRes.value.docs.forEach((d) => {
          const data = d.data() as any;
          const ts = Math.max(
            extractTimestampValue(data.updatedAt),
            extractTimestampValue(data.createdAt)
          );
          loreTokens.push(`a:${d.id}:${ts}:${data.title || ''}`);
        });
      }

      if (loreTotal > 0) {
        loreTokens.sort();
        setLoreSig(`${loreTotal}:${fastStringHash(loreTokens.join('|'))}`);
      }
    };

    loadRemoteFingerprints();

    return () => {
      cancelled = true;
    };
  }, []);

  const fingerprints = useMemo<Record<NewIndicatorSectionKey, string>>(() => {
    // 1. Mercado: produtos oficiais + anúncios da comunidade
    const productTokens = (products || [])
      .map((p) => {
        const varCount = Array.isArray(p.priceVariations) ? p.priceVariations.length : 0;
        return `${p.id || p.title}:${p.title}:${p.price || ''}:${varCount}`;
      })
      .sort();
    const mercadoProductsPart =
      productTokens.length > 0
        ? `${productTokens.length}:${fastStringHash(productTokens.join('|'))}`
        : '';
    const mercadoSig =
      mercadoProductsPart || (marketplaceListingsSig && marketplaceListingsSig !== '0')
        ? `${mercadoProductsPart}|${marketplaceListingsSig}`
        : '';

    // 2. Sorteio: configuração pública do sorteio oficial
    const eligibleCount = Array.isArray(raffleConfig?.eligibleProductIds)
      ? raffleConfig.eligibleProductIds.length
      : 0;
    const sorteioRaw = raffleConfig
      ? `${raffleConfig.isEnabled ? '1' : '0'}|${raffleConfig.drawDate || ''}|${raffleConfig.title || ''}|${raffleConfig.prizeName || ''}|${eligibleCount}|${raffleConfig.updatedAt || ''}`
      : '';
    const sorteioSig =
      raffleConfig && (raffleConfig.isEnabled || Boolean(seenMap.sorteio))
        ? fastStringHash(sorteioRaw)
        : '';

    // 3. Catálogo: cartas e coleções atuais
    const cardTokens = (allCards || [])
      .map((c) => `${c.code || c.id || c.name}:${c.collection || ''}`)
      .sort();
    const catalogoSig =
      cardTokens.length > 0
        ? `${cardTokens.length}:${fastStringHash(cardTokens.join('|'))}`
        : '';

    return {
      mercado: mercadoSig,
      sorteio: sorteioSig,
      torneio: torneioSig,
      lore: loreSig,
      catalogo: catalogoSig
    };
  }, [products, marketplaceListingsSig, raffleConfig, allCards, torneioSig, loreSig, seenMap.sorteio]);

  const hasNew = useMemo<Record<NewIndicatorSectionKey, boolean>>(() => {
    const check = (key: NewIndicatorSectionKey): boolean => {
      const current = fingerprints[key];
      if (!current) return false;
      const seen = seenMap[key];
      if (!seen) return true;
      return seen !== current;
    };

    return {
      mercado: check('mercado'),
      sorteio: check('sorteio'),
      torneio: check('torneio'),
      lore: check('lore'),
      catalogo: check('catalogo')
    };
  }, [fingerprints, seenMap]);

  const markSectionSeen = useCallback(
    (key: NewIndicatorSectionKey) => {
      const current = fingerprints[key];
      if (!current) return;
      setSeenMap((prev) => {
        if (prev[key] === current) return prev;
        const next: SeenMap = { ...prev, [key]: current };
        writeSeenMap(next);
        return next;
      });
    },
    [fingerprints]
  );

  return {
    hasNew,
    markSectionSeen
  };
}
