import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db, readBrowserCache, writeBrowserCache } from './firebase';
import {
  CartItem,
  ExclusiveProduct,
  RaffleAdminData,
  RaffleDrawResult,
  RaffleManualParticipant,
  RafflePublicConfig,
  StoreOrder
} from './types';
const RAFFLE_PUBLIC_CACHE_KEY = 'ld_cache_rafflePublic_v1';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified
    }
  };
  console.error('Firestore Raffle Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const DEFAULT_RAFFLE_PRIZE_IMAGE = '/og-lightdark-tcg.png';

export const DEFAULT_RAFFLE_PUBLIC_CONFIG: RafflePublicConfig = {
  isEnabled: true,
  showInHomeCarousel: true,
  title: 'Grande Sorteio Oficial Light Dark TCG',
  subtitle: 'Cada produto participante comprado na loja gera 1 ticket! Comprou 5 itens, garante 5 chances.',
  prizeName: 'Kit Especial de Colecionador Light Dark TCG',
  prizeDescription:
    'A cada unidade de produto participante adquirida na loja oficial (dos Playmats em diante), você recebe automaticamente 1 ticket numerado para o sorteio oficial do dia 09/01/2027.',
  prizeImageUrl: '',
  drawDate: '2027-01-09',
  drawTime: '20:00',
  eligibleProductIds: [],
  eligibleProductsInitialized: false,
  totalTicketsActive: 0,
  totalParticipantsActive: 0,
  lastOfficialWinner: null
};

export const DEFAULT_RAFFLE_ADMIN_DATA: RaffleAdminData = {
  orderTicketOverrides: {},
  manualParticipants: [],
  officialDraws: []
};

// --- CANONICAL PRODUCT KEY & ELIGIBILITY ("DOS PLAYMATS PRA FRENTE") ---

export function normalizeRaffleSlug(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getProductRaffleKey(product: ExclusiveProduct): string {
  if (product.id && product.id.trim()) {
    return product.id.trim();
  }
  return `slug_${normalizeRaffleSlug(product.title || 'produto')}`;
}

export function isProductPlaymat(product: ExclusiveProduct): boolean {
  const cat = (product.storeCategory || '').toLowerCase();
  if (cat === 'playmats') return true;
  const hay = `${product.title || ''} ${product.category || ''} ${product.badge || ''}`.toLowerCase();
  return hay.includes('playmat') || hay.includes('tapete');
}

/**
 * Regra padrão solicitada: "dos playmat pra frente sao todos".
 * Encontra o primeiro Playmat na ordem oficial dos produtos e marca dele até o final.
 */
export function computeDefaultEligibleProductIds(products: ExclusiveProduct[]): string[] {
  if (!Array.isArray(products) || products.length === 0) return [];
  const firstPlaymatIndex = products.findIndex((p) => p && isProductPlaymat(p));
  const startIdx = firstPlaymatIndex >= 0 ? firstPlaymatIndex : 0;
  return products
    .slice(startIdx)
    .filter((p) => Boolean(p))
    .map((p) => getProductRaffleKey(p));
}

export function getEffectiveEligibleProductIdSet(
  config: RafflePublicConfig | null | undefined,
  products: ExclusiveProduct[]
): Set<string> {
  if (config?.eligibleProductsInitialized) {
    return new Set((config.eligibleProductIds || []).map((id) => id.trim()).filter(Boolean));
  }
  if (config && Array.isArray(config.eligibleProductIds) && config.eligibleProductIds.length > 0) {
    return new Set(config.eligibleProductIds.map((id) => id.trim()).filter(Boolean));
  }
  return new Set(computeDefaultEligibleProductIds(products));
}

export function isProductEligibleForRaffle(
  product: ExclusiveProduct | null | undefined,
  config: RafflePublicConfig | null | undefined,
  allProducts: ExclusiveProduct[]
): boolean {
  if (!product || config?.isEnabled === false) return false;
  const eligibleSet = getEffectiveEligibleProductIdSet(config, allProducts);
  const key = getProductRaffleKey(product);
  if (eligibleSet.has(key)) return true;
  const slugKey = `slug_${normalizeRaffleSlug(product.title || '')}`;
  return eligibleSet.has(slugKey);
}

/**
 * Determina quantas unidades de um produto são necessárias para gerar 1 ticket no sorteio.
 * - Produtos de pré-venda de booster (ou com bônus progressivo de booster ativo) usam 2 unidades = 1 ticket por padrão.
 * - Demais produtos participantes usam 1 unidade = 1 ticket (salvo configuração explícita em raffleUnitsPerTicket).
 */
export function getProductRaffleUnitsPerTicket(product?: ExclusiveProduct | null): number {
  if (!product) return 1;
  if (typeof product.raffleUnitsPerTicket === 'number' && Number.isFinite(product.raffleUnitsPerTicket) && product.raffleUnitsPerTicket >= 1) {
    return Math.max(1, Math.round(product.raffleUnitsPerTicket));
  }
  if (product.enableBoosterPreSaleBonus) {
    return 2;
  }
  const isPreOrder = Boolean(product.isPreOrder || product.storeCategory === 'pre_venda');
  const titleLower = (product.title || '').toLowerCase();
  const isSingleBoosterPreSale =
    isPreOrder &&
    /\bboosters?\b/.test(titleLower) &&
    !/(booster\s*box|box\b|caixa|display|combo|kit)/.test(titleLower);
  if (isSingleBoosterPreSale) {
    return 2;
  }
  return 1;
}

export function findCatalogProductForCartItem(
  item: CartItem,
  allProducts: ExclusiveProduct[]
): ExclusiveProduct | undefined {
  if (!item || !Array.isArray(allProducts)) return undefined;
  return allProducts.find((p) => {
    if (!p) return false;
    const pKey = getProductRaffleKey(p);
    if (item.productId && (p.id === item.productId || pKey === item.productId)) return true;
    return normalizeRaffleSlug(p.title || '') === normalizeRaffleSlug(item.title || '');
  });
}

export function getCartItemRaffleUnitsPerTicket(
  item: CartItem,
  allProducts: ExclusiveProduct[]
): number {
  const matchedProd = findCatalogProductForCartItem(item, allProducts);
  if (matchedProd) {
    return getProductRaffleUnitsPerTicket(matchedProd);
  }
  if (typeof item.raffleUnitsPerTicket === 'number' && Number.isFinite(item.raffleUnitsPerTicket) && item.raffleUnitsPerTicket >= 1) {
    return Math.max(1, Math.round(item.raffleUnitsPerTicket));
  }
  const titleLower = (item.title || '').toLowerCase();
  if (
    item.isPreOrder &&
    /\bboosters?\b/.test(titleLower) &&
    !/(booster\s*box|box\b|caixa|display|combo|kit)/.test(titleLower)
  ) {
    return 2;
  }
  return 1;
}

export function getRaffleTicketRuleLabel(
  unitsPerTicket: number,
  variant: 'short' | 'full' | 'badge' = 'full'
): string {
  const u = Math.max(1, Math.round(unitsPerTicket || 1));
  if (u <= 1) {
    if (variant === 'short') return '+1 ticket/un.';
    if (variant === 'badge') return '+1 Ticket';
    return '+1 ticket por unidade';
  }
  if (variant === 'short') return `1 ticket / ${u} un.`;
  if (variant === 'badge') return `1 Ticket a cada ${u} un.`;
  return `1 ticket a cada ${u} unidades`;
}

export function computeTicketsForSingleCartItem(
  item: CartItem,
  config: RafflePublicConfig | null | undefined,
  allProducts: ExclusiveProduct[]
): number {
  if (!item || !isCartItemEligibleForRaffle(item, config, allProducts)) return 0;
  const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
  const unitsPerTicket = getCartItemRaffleUnitsPerTicket(item, allProducts);
  return Math.floor(qty / unitsPerTicket);
}

/**
 * Verifica se um CartItem (do carrinho ou de um StoreOrder antigo) corresponde a um produto participante.
 */
export function isCartItemEligibleForRaffle(
  item: CartItem,
  config: RafflePublicConfig | null | undefined,
  allProducts: ExclusiveProduct[]
): boolean {
  if (!item || config?.isEnabled === false) return false;
  const eligibleSet = getEffectiveEligibleProductIdSet(config, allProducts);

  if (item.productId && eligibleSet.has(item.productId.trim())) {
    return true;
  }

  const itemTitleSlug = `slug_${normalizeRaffleSlug(item.title || '')}`;
  if (eligibleSet.has(itemTitleSlug)) {
    return true;
  }

  // Match against current catalog by ID or normalized title
  const matchedProd = findCatalogProductForCartItem(item, allProducts);

  if (matchedProd) {
    return eligibleSet.has(getProductRaffleKey(matchedProd));
  }

  return false;
}

export function computeTicketsForCartItems(
  items: CartItem[],
  config: RafflePublicConfig | null | undefined,
  allProducts: ExclusiveProduct[]
): number {
  if (!Array.isArray(items) || items.length === 0) return 0;

  // Agrupa itens elegíveis pelo mesmo produto (assim comprar 1x Arte A + 1x Arte B de booster 2:1 soma 2 boosters = 1 ticket!)
  const grouped = new Map<string, { qty: number; unitsPerTicket: number }>();

  for (const item of items) {
    if (!item) continue;
    if (!isCartItemEligibleForRaffle(item, config, allProducts)) continue;

    const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
    if (qty <= 0) continue;

    const unitsPerTicket = getCartItemRaffleUnitsPerTicket(item, allProducts);
    const matchedProd = findCatalogProductForCartItem(item, allProducts);
    const groupKey = matchedProd
      ? getProductRaffleKey(matchedProd)
      : item.productId || `slug_${normalizeRaffleSlug(item.title || '')}`;

    const prev = grouped.get(groupKey);
    if (prev) {
      prev.qty += qty;
    } else {
      grouped.set(groupKey, { qty, unitsPerTicket });
    }
  }

  let totalTickets = 0;
  grouped.forEach(({ qty, unitsPerTicket }) => {
    totalTickets += Math.floor(qty / Math.max(1, unitsPerTicket));
  });
  return totalTickets;
}

export function isOrderConsideredPaid(order: StoreOrder): boolean {
  if (!order) return false;
  if (order.orderStatus === 'cancelled' || order.paymentStatus === 'cancelled') return false;
  return (
    order.paymentStatus === 'approved' ||
    order.orderStatus === 'paid' ||
    order.orderStatus === 'pre_order_reserved' ||
    order.orderStatus === 'preparing_shipment' ||
    order.orderStatus === 'shipped' ||
    order.orderStatus === 'delivered'
  );
}

// --- UNIFIED TICKET POOL BUILDER (SITE ORDERS + MANUAL EXTERNAL PARTICIPANTS) ---

export interface RaffleTicketEntry {
  ticketNumber: number; // Sequential 1..N
  participantKey: string;
  participantName: string;
  contact?: string;
  source: 'order' | 'manual' | 'test';
  sourceOrderId?: string;
  note?: string;
}

export interface RaffleParticipantSummary {
  participantKey: string;
  name: string;
  contact?: string;
  source: 'order' | 'manual' | 'test';
  sourceOrderId?: string;
  note?: string;
  ticketsCount: number;
  startTicket: number;
  endTicket: number;
  probabilityPercent: number;
}

export interface RafflePoolSnapshot {
  tickets: RaffleTicketEntry[];
  participants: RaffleParticipantSummary[];
  totalTickets: number;
  totalParticipants: number;
}

export function resolveOrderRaffleStatus(
  order: StoreOrder,
  publicConfig: RafflePublicConfig,
  adminData: RaffleAdminData,
  allProducts: ExclusiveProduct[]
): {
  autoTickets: number;
  effectiveTickets: number;
  isIncluded: boolean;
  isRetroactivePending: boolean;
  hasExplicitOverride: boolean;
  overrideNote?: string;
} {
  const autoTickets = computeTicketsForCartItems(order.items || [], publicConfig, allProducts);
  const override = adminData.orderTicketOverrides?.[order.id];
  const hasExplicitOverride = Boolean(override);

  // Orders created while raffle was active and already paid auto-include if not manually disabled;
  // Past orders without raffleTicketsEarned stay explicitly flagged as "retroactive pending" until admin activates them (1 click)!
  const createdWithRaffleActive = typeof order.raffleTicketsEarned === 'number' && order.raffleTicketsEarned > 0;
  const paid = isOrderConsideredPaid(order);

  const isIncluded = hasExplicitOverride
    ? Boolean(override.included)
    : Boolean(paid && createdWithRaffleActive && autoTickets > 0);

  const effectiveTickets =
    hasExplicitOverride && typeof override.customTickets === 'number' && override.customTickets >= 0
      ? Math.round(override.customTickets)
      : autoTickets;

  const isRetroactivePending = !hasExplicitOverride && !isIncluded && paid;

  return {
    autoTickets,
    effectiveTickets,
    isIncluded: isIncluded && effectiveTickets > 0,
    isRetroactivePending,
    hasExplicitOverride,
    overrideNote: override?.note
  };
}

export function buildRafflePool(
  orders: StoreOrder[],
  publicConfig: RafflePublicConfig,
  adminData: RaffleAdminData,
  allProducts: ExclusiveProduct[]
): RafflePoolSnapshot {
  const tickets: RaffleTicketEntry[] = [];
  const participants: RaffleParticipantSummary[] = [];

  let cursor = 1;

  // 1. Active Site Orders (sorted chronologically oldest -> newest so ticket numbers stay stable)
  const sortedOrders = [...orders]
    .filter((o) => o && o.orderStatus !== 'cancelled' && o.paymentStatus !== 'cancelled')
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

  for (const order of sortedOrders) {
    const resolved = resolveOrderRaffleStatus(order, publicConfig, adminData, allProducts);
    if (!resolved.isIncluded || resolved.effectiveTickets <= 0) continue;

    const startTicket = cursor;
    const endTicket = cursor + resolved.effectiveTickets - 1;
    const participantKey = `order_${order.id}`;
    const contact = order.customerPhone || order.userEmail || '';

    for (let i = 0; i < resolved.effectiveTickets; i++) {
      tickets.push({
        ticketNumber: cursor++,
        participantKey,
        participantName: order.customerName || 'Cliente da Loja',
        contact,
        source: 'order',
        sourceOrderId: order.id,
        note: resolved.overrideNote || `Pedido ${order.id}`
      });
    }

    participants.push({
      participantKey,
      name: order.customerName || 'Cliente da Loja',
      contact,
      source: 'order',
      sourceOrderId: order.id,
      note: resolved.overrideNote || `Pedido ${order.id}`,
      ticketsCount: resolved.effectiveTickets,
      startTicket,
      endTicket,
      probabilityPercent: 0
    });
  }

  // 2. Manual Off-site Participants
  const sortedManual = [...(adminData.manualParticipants || [])].sort(
    (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
  );

  for (const mp of sortedManual) {
    const qty = Math.max(0, Math.round(Number(mp.tickets) || 0));
    if (!mp.name?.trim() || qty <= 0) continue;

    const startTicket = cursor;
    const endTicket = cursor + qty - 1;
    const participantKey = `manual_${mp.id}`;

    for (let i = 0; i < qty; i++) {
      tickets.push({
        ticketNumber: cursor++,
        participantKey,
        participantName: mp.name.trim(),
        contact: mp.contact?.trim() || undefined,
        source: 'manual',
        note: mp.note?.trim() || 'Participante externo'
      });
    }

    participants.push({
      participantKey,
      name: mp.name.trim(),
      contact: mp.contact?.trim() || undefined,
      source: 'manual',
      note: mp.note?.trim() || 'Participante externo',
      ticketsCount: qty,
      startTicket,
      endTicket,
      probabilityPercent: 0
    });
  }

  const totalTickets = tickets.length;
  participants.forEach((p) => {
    p.probabilityPercent = totalTickets > 0 ? (p.ticketsCount / totalTickets) * 100 : 0;
  });

  return {
    tickets,
    participants,
    totalTickets,
    totalParticipants: participants.length
  };
}

/**
 * Pool fictício para testes imediatos do sorteador sem precisar mexer em dados reais!
 */
export function buildSampleTestRafflePool(): RafflePoolSnapshot {
  const sampleEntries: Array<{ name: string; tickets: number; note: string }> = [
    { name: 'Lucas Ferreira (Teste)', tickets: 5, note: 'Comprou 5 itens participantes' },
    { name: 'Mariana Souza (Teste)', tickets: 3, note: 'Comprou 2 Playmats + 1 Deck' },
    { name: 'Gabriel Costa (Teste)', tickets: 8, note: 'Combo Colecionador (8 tickets)' },
    { name: 'Ana Beatriz (Teste)', tickets: 1, note: 'Comprou 1 Playmat' },
    { name: 'Rafael Oliveira (Teste)', tickets: 4, note: 'Compra via WhatsApp (externo)' },
    { name: 'Pedro Henrique (Teste)', tickets: 2, note: 'Comprou 2 Decks' },
    { name: 'Camila Rocha (Teste)', tickets: 6, note: 'Pedido anterior ativado (6 tickets)' },
    { name: 'Thiago Mendes (Teste)', tickets: 1, note: 'Participante presencial' }
  ];

  const tickets: RaffleTicketEntry[] = [];
  const participants: RaffleParticipantSummary[] = [];
  let cursor = 1;

  sampleEntries.forEach((entry, idx) => {
    const startTicket = cursor;
    const endTicket = cursor + entry.tickets - 1;
    const participantKey = `test_${idx}`;
    for (let i = 0; i < entry.tickets; i++) {
      tickets.push({
        ticketNumber: cursor++,
        participantKey,
        participantName: entry.name,
        source: 'test',
        note: entry.note
      });
    }
    participants.push({
      participantKey,
      name: entry.name,
      source: 'test',
      note: entry.note,
      ticketsCount: entry.tickets,
      startTicket,
      endTicket,
      probabilityPercent: 0
    });
  });

  const totalTickets = tickets.length;
  participants.forEach((p) => {
    p.probabilityPercent = totalTickets > 0 ? (p.ticketsCount / totalTickets) * 100 : 0;
  });

  return {
    tickets,
    participants,
    totalTickets,
    totalParticipants: participants.length
  };
}

/**
 * Sorteio criptograficamente justo (CSPRNG via window.crypto.getRandomValues com rejection sampling
 * para eliminar modulo bias).
 */
export function pickFairRandomIndex(length: number): number {
  if (length <= 1) return 0;
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const maxUint32 = 0xffffffff;
    const limit = maxUint32 - (maxUint32 % length);
    const buf = new Uint32Array(1);
    let rand = 0;
    do {
      window.crypto.getRandomValues(buf);
      rand = buf[0];
    } while (rand >= limit);
    return rand % length;
  }
  return Math.floor(Math.random() * length);
}

export function runStatisticalFairnessTest(
  pool: RafflePoolSnapshot,
  iterations = 1000
): Array<{
  participantKey: string;
  name: string;
  ticketsCount: number;
  expectedPct: number;
  wins: number;
  observedPct: number;
}> {
  if (pool.totalTickets === 0) return [];
  const winCounts = new Map<string, number>();
  for (let i = 0; i < iterations; i++) {
    const idx = pickFairRandomIndex(pool.totalTickets);
    const chosen = pool.tickets[idx];
    if (chosen) {
      winCounts.set(chosen.participantKey, (winCounts.get(chosen.participantKey) || 0) + 1);
    }
  }
  return pool.participants.map((p) => {
    const wins = winCounts.get(p.participantKey) || 0;
    return {
      participantKey: p.participantKey,
      name: p.name,
      ticketsCount: p.ticketsCount,
      expectedPct: p.probabilityPercent,
      wins,
      observedPct: (wins / iterations) * 100
    };
  });
}

// --- DATE FORMATTING & COUNTDOWN HELPERS ---

export function formatRaffleDateBR(isoDate?: string): string {
  if (!isoDate) return '09/01/2027';
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return isoDate;
}

export function getDaysUntilRaffle(isoDate?: string): number | null {
  if (!isoDate) return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59);
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

// --- FIRESTORE READ / WRITE / SUBSCRIBE ---

export function hasCachedRafflePublicConfig(): boolean {
  return Boolean(readBrowserCache<RafflePublicConfig>(RAFFLE_PUBLIC_CACHE_KEY));
}

export function readCachedRafflePublicConfig(): RafflePublicConfig {
  const cached = readBrowserCache<RafflePublicConfig>(RAFFLE_PUBLIC_CACHE_KEY);
  return cached ? { ...DEFAULT_RAFFLE_PUBLIC_CONFIG, ...cached } : DEFAULT_RAFFLE_PUBLIC_CONFIG;
}

export function subscribeRafflePublicConfig(
  onConfig: (config: RafflePublicConfig) => void,
  onError?: (err: unknown) => void
) {
  const path = 'homeSettings/rafflePublic';
  return onSnapshot(
    doc(db, 'homeSettings', 'rafflePublic'),
    (snap) => {
      if (snap.exists()) {
        const merged: RafflePublicConfig = {
          ...DEFAULT_RAFFLE_PUBLIC_CONFIG,
          ...(snap.data() as Partial<RafflePublicConfig>)
        };
        writeBrowserCache(RAFFLE_PUBLIC_CACHE_KEY, merged);
        onConfig(merged);
      } else {
        onConfig(DEFAULT_RAFFLE_PUBLIC_CONFIG);
      }
    },
    (err) => {
      if (onError) onError(err);
      console.warn(`Erro ao assinar ${path}:`, err);
    }
  );
}

export async function saveRafflePublicConfig(config: RafflePublicConfig): Promise<void> {
  const path = 'homeSettings/rafflePublic';
  try {
    const clean: RafflePublicConfig = JSON.parse(
      JSON.stringify({
        ...config,
        updatedAt: new Date().toISOString()
      })
    );
    await setDoc(doc(db, 'homeSettings', 'rafflePublic'), clean, { merge: true });
    writeBrowserCache(RAFFLE_PUBLIC_CACHE_KEY, clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchRaffleAdminData(): Promise<RaffleAdminData> {
  const path = 'raffleAdmin/campaignData';
  try {
    const snap = await getDoc(doc(db, 'raffleAdmin', 'campaignData'));
    if (snap.exists()) {
      const data = snap.data() as Partial<RaffleAdminData>;
      return {
        orderTicketOverrides: data.orderTicketOverrides || {},
        manualParticipants: Array.isArray(data.manualParticipants) ? data.manualParticipants : [],
        officialDraws: Array.isArray(data.officialDraws) ? data.officialDraws : [],
        updatedAt: data.updatedAt
      };
    }
    return DEFAULT_RAFFLE_ADMIN_DATA;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeRaffleAdminData(
  onData: (data: RaffleAdminData) => void,
  onError?: (err: unknown) => void
) {
  const path = 'raffleAdmin/campaignData';
  return onSnapshot(
    doc(db, 'raffleAdmin', 'campaignData'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<RaffleAdminData>;
        onData({
          orderTicketOverrides: data.orderTicketOverrides || {},
          manualParticipants: Array.isArray(data.manualParticipants) ? data.manualParticipants : [],
          officialDraws: Array.isArray(data.officialDraws) ? data.officialDraws : [],
          updatedAt: data.updatedAt
        });
      } else {
        onData(DEFAULT_RAFFLE_ADMIN_DATA);
      }
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function saveRaffleAdminData(data: RaffleAdminData): Promise<void> {
  const path = 'raffleAdmin/campaignData';
  try {
    const clean: RaffleAdminData = JSON.parse(
      JSON.stringify({
        ...data,
        updatedAt: new Date().toISOString()
      })
    );
    await setDoc(doc(db, 'raffleAdmin', 'campaignData'), clean, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function createOfficialDrawRecord(
  winnerTicket: RaffleTicketEntry,
  pool: RafflePoolSnapshot,
  prizeName: string,
  prizeImageUrl?: string,
  isTestDraw = false
): RaffleDrawResult {
  const winnerSummary = pool.participants.find((p) => p.participantKey === winnerTicket.participantKey);
  return {
    id: `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    drawnAt: new Date().toISOString(),
    prizeName,
    prizeImageUrl: prizeImageUrl || undefined,
    winnerName: winnerTicket.participantName,
    winnerContact: winnerTicket.contact,
    winnerSource: winnerTicket.source,
    sourceOrderId: winnerTicket.sourceOrderId,
    winningTicketNumber: winnerTicket.ticketNumber,
    winnerTotalTickets: winnerSummary?.ticketsCount || 1,
    totalTicketsInPool: pool.totalTickets,
    totalParticipantsInPool: pool.totalParticipants,
    isTestDraw
  };
}
