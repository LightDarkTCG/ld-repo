import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage, readBrowserCache, writeBrowserCache } from './firebase';
import { buildCachedUploadMetadata } from './storageCacheService';
import {
  CartItem,
  ExclusiveProduct,
  MarketplaceListing,
  MarketplaceSellerReview,
  OrderStatus,
  PaymentStatus,
  ProductQuantityBonusTier,
  RegionalShippingRate,
  ShippingOption,
  StoreCoupon,
  StoreOrder,
  StoreProductCategory,
  StoreSettings
} from './types';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  originCep: '01001-000',
  originName: 'Matriz Light Dark TCG',
  originStreet: 'Praça da Sé',
  originNumber: '100',
  originComplement: '',
  originNeighborhood: 'Sé',
  originCity: 'São Paulo',
  originState: 'SP',
  supplierOrigins: [],
  freeShippingThreshold: 299,
  handlingDays: 2,
  enableMiniEnvios: true,
  miniEnviosPrice: 16.9,
  miniEnviosDays: '6 a 10 dias úteis',
  enableJadlog: true,
  enableLoggi: true,
  regionalRates: {
    SE: {
      pacBase: 22.9,
      sedexBase: 32.9,
      pacDays: '4 a 7 dias úteis',
      sedexDays: '1 a 3 dias úteis',
      jadlogPackageBase: 19.9,
      jadlogPackageDays: '3 a 6 dias úteis',
      jadlogComBase: 27.9,
      jadlogComDays: '1 a 3 dias úteis',
      loggiExpressBase: 21.5,
      loggiExpressDays: '1 a 3 dias úteis',
      extraPerKg: 6.0
    },
    S: {
      pacBase: 26.9,
      sedexBase: 42.9,
      pacDays: '5 a 8 dias úteis',
      sedexDays: '2 a 4 dias úteis',
      jadlogPackageBase: 23.9,
      jadlogPackageDays: '4 a 7 dias úteis',
      jadlogComBase: 34.9,
      jadlogComDays: '2 a 4 dias úteis',
      loggiExpressBase: 25.9,
      loggiExpressDays: '2 a 5 dias úteis',
      extraPerKg: 8.0
    },
    CO: {
      pacBase: 28.9,
      sedexBase: 46.9,
      pacDays: '5 a 9 dias úteis',
      sedexDays: '2 a 5 dias úteis',
      jadlogPackageBase: 25.9,
      jadlogPackageDays: '4 a 8 dias úteis',
      jadlogComBase: 38.9,
      jadlogComDays: '2 a 5 dias úteis',
      loggiExpressBase: 27.9,
      loggiExpressDays: '2 a 5 dias úteis',
      extraPerKg: 9.0
    },
    NE: {
      pacBase: 34.9,
      sedexBase: 58.9,
      pacDays: '7 a 12 dias úteis',
      sedexDays: '3 a 6 dias úteis',
      jadlogPackageBase: 31.9,
      jadlogPackageDays: '6 a 10 dias úteis',
      jadlogComBase: 48.9,
      jadlogComDays: '3 a 6 dias úteis',
      loggiExpressBase: 33.9,
      loggiExpressDays: '4 a 8 dias úteis',
      extraPerKg: 12.0
    },
    N: {
      pacBase: 39.9,
      sedexBase: 68.9,
      pacDays: '9 a 15 dias úteis',
      sedexDays: '4 a 7 dias úteis',
      jadlogPackageBase: 36.9,
      jadlogPackageDays: '8 a 13 dias úteis',
      jadlogComBase: 56.9,
      jadlogComDays: '4 a 7 dias úteis',
      loggiExpressBase: 38.9,
      loggiExpressDays: '5 a 10 dias úteis',
      extraPerKg: 14.0
    }
  },
  coupons: [
    {
      code: 'BEMVINDO5',
      discountPercent: 5,
      minOrderValue: 50,
      isActive: true
    }
  ],
  whatsappSupport: '5534992166735',
  whatsappNotifyPhone: '5534992166735',
  storeNotice: 'Envio seguro para todo o Brasil via Correios, Jadlog e Loggi com código de rastreio. Pagamento via PIX Instantâneo ou Cartão em até 12x pelo Mercado Pago.'
};

const CART_STORAGE_KEY = 'ld_store_cart_v1';
const LOCAL_ORDERS_KEY = 'ld_local_orders_v1';

export function parseBRLPrice(raw?: string | number): number {
  if (typeof raw === 'number') return isNaN(raw) ? 0 : raw;
  if (!raw) return 0;
  const str = String(raw).trim();
  // Remove currency symbols and spaces
  const cleaned = str.replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;
  // If both '.' and ',' exist, assume '.' is thousands and ',' is decimal
  if (cleaned.includes('.') && cleaned.includes(',')) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const val = parseFloat(normalized);
    return isNaN(val) ? 0 : val;
  }
  if (cleaned.includes(',')) {
    const normalized = cleaned.replace(',', '.');
    const val = parseFloat(normalized);
    return isNaN(val) ? 0 : val;
  }
  const val = parseFloat(cleaned);
  return isNaN(val) ? 0 : val;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5, 8)}`;
}

export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function isValidCpf(cpf: string): boolean {
  const clean = cpf.replace(/\D/g, '');
  if (clean.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(clean.charAt(i), 10) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== parseInt(clean.charAt(9), 10)) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(clean.charAt(i), 10) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  return rev === parseInt(clean.charAt(10), 10);
}

export function getCouponExpiryTimestamp(expiresAt?: string): number | null {
  if (!expiresAt || !expiresAt.trim()) return null;
  const trimmed = expiresAt.trim();
  // Se for apenas data YYYY-MM-DD, considera válido até o final daquele dia (23:59:59)
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const dt = new Date(`${trimmed}T23:59:59`);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

export function isCouponExpired(coupon?: StoreCoupon | null, nowMs: number = Date.now()): boolean {
  if (!coupon) return true;
  const expTs = getCouponExpiryTimestamp(coupon.expiresAt);
  if (expTs === null) return false;
  return nowMs > expTs;
}

export function formatCouponExpiry(expiresAt?: string): string {
  const expTs = getCouponExpiryTimestamp(expiresAt);
  if (expTs === null) return 'Sem prazo (Ilimitado)';
  const d = new Date(expTs);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// --- CART MANAGEMENT ---
export function getCartItems(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCartItems(items: CartItem[]): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('ld-cart-updated', { detail: items }));
  } catch (e) {
    console.error('Erro ao salvar carrinho:', e);
  }
}

export function buildCartItemFromProduct(
  product: ExclusiveProduct,
  variationIndex?: number,
  quantity: number = 1
): CartItem {
  const variations = Array.isArray(product.priceVariations)
    ? product.priceVariations.filter((v) => v && v.name && v.name.trim() !== '')
    : [];

  let chosenVar = undefined;
  if (variations.length > 0) {
    if (typeof variationIndex === 'number' && variationIndex >= 0 && variationIndex < variations.length) {
      chosenVar = variations[variationIndex];
    } else {
      const def = variations.find((v) => v.isDefault);
      chosenVar = def || variations[0];
    }
  }

  const rawPrice =
    chosenVar && !product.sameVariationPrice && chosenVar.price && chosenVar.price.trim() !== ''
      ? chosenVar.price
      : product.price || chosenVar?.price || 'R$ 89,90';
  const baseUnitPrice = parseBRLPrice(rawPrice) || 89.9;
  const safeQty = Math.max(1, quantity);
  const initialEval = evaluateProductQuantityBonuses(product, safeQty, baseUnitPrice);
  const unitPrice = initialEval.effectiveUnitPrice;
  const productId = product.id || product.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const variationName = chosenVar?.name;
  const cartItemId = `${productId}__${variationName || 'padrao'}`;

  let imageUrl = chosenVar?.imageUrl?.trim() || product.mediaUrl;
  if (!chosenVar?.imageUrl?.trim() && product.mediaList && product.mediaList.length > 0) {
    const firstImage = product.mediaList.find((m) => m.type === 'image' && m.url);
    imageUrl = firstImage?.url || product.mediaList[0]?.url || imageUrl;
  }

  const isPreOrder =
    product.isPreOrder === false && product.storeCategory !== 'pre_venda'
      ? false
      : Boolean(product.isPreOrder || product.storeCategory === 'pre_venda');

  const isCustomSupplier = product.originAddressMode === 'custom_supplier';
  const originAddressFormatted = isCustomSupplier
    ? [
        product.customOriginName ? `${product.customOriginName}` : '',
        product.customOriginStreet
          ? `${product.customOriginStreet}${product.customOriginNumber ? `, Nº ${product.customOriginNumber}` : ''}`
          : '',
        product.customOriginCity || product.customOriginState
          ? `${product.customOriginCity || ''}${product.customOriginState ? `/${product.customOriginState}` : ''}`
          : '',
        product.customOriginCep ? `CEP ${product.customOriginCep}` : ''
      ]
        .filter(Boolean)
        .join(' — ')
    : undefined;

  return {
    cartItemId,
    productId,
    title: product.title || 'Produto Oficial Light Dark',
    variationName,
    badge: chosenVar?.badge || product.badge,
    unitPrice,
    baseUnitPrice,
    appliedTierMinQuantity: initialEval.activePriceTier?.minQuantity,
    formattedPrice: formatBRL(unitPrice),
    quantity: safeQty,
    imageUrl,
    isPreOrder,
    preOrderReleaseDate: product.preOrderReleaseDate || product.noLinkMessage,
    weightGrams: Number(chosenVar?.weightGrams || product.weightGrams || 250),
    freeShipping: Boolean(product.freeShipping),
    allowUberlandiaPickup: isProductEligibleForUberlandiaPickup(product),
    maxStock: chosenVar?.stock !== undefined ? chosenVar.stock : product.stock,
    originName: isCustomSupplier ? product.customOriginName : undefined,
    originCep: isCustomSupplier ? product.customOriginCep : undefined,
    originCity: isCustomSupplier ? product.customOriginCity : undefined,
    originState: isCustomSupplier ? product.customOriginState : undefined,
    originAddressFormatted,
    raffleUnitsPerTicket:
      typeof product.raffleUnitsPerTicket === 'number' && product.raffleUnitsPerTicket >= 1
        ? Math.round(product.raffleUnitsPerTicket)
        : product.enableBoosterPreSaleBonus
        ? 2
        : undefined
  };
}

export function tierHasPriceRule(tier?: ProductQuantityBonusTier | null): boolean {
  if (!tier) return false;
  const fixedPrice = tier.unitPrice ? parseBRLPrice(tier.unitPrice) : 0;
  const discPct = Number(tier.discountPercent) || 0;
  return fixedPrice > 0 || (discPct > 0 && discPct < 100);
}

export function computeTierEffectiveUnitPrice(
  baseUnitPrice: number,
  tier?: ProductQuantityBonusTier | null
): number {
  const safeBase = Number.isFinite(baseUnitPrice) && baseUnitPrice > 0 ? baseUnitPrice : 0;
  if (!tier) return safeBase;
  const fixedPrice = tier.unitPrice ? parseBRLPrice(tier.unitPrice) : 0;
  if (fixedPrice > 0) {
    return Number(fixedPrice.toFixed(2));
  }
  const discPct = Number(tier.discountPercent) || 0;
  if (discPct > 0 && discPct < 100 && safeBase > 0) {
    return Number(Math.max(0.01, safeBase * (1 - discPct / 100)).toFixed(2));
  }
  return safeBase;
}

export function formatTierRewardLabel(
  tier: ProductQuantityBonusTier,
  baseUnitPrice?: number
): string {
  const customTitle = (tier.bonusTitle || '').trim();
  const safeBase = Number(baseUnitPrice) || 0;
  const fixedPrice = tier.unitPrice ? parseBRLPrice(tier.unitPrice) : 0;
  const discPct = Number(tier.discountPercent) || 0;

  let pricePart = '';
  if (fixedPrice > 0) {
    const pctOff =
      safeBase > fixedPrice ? Math.round(((safeBase - fixedPrice) / safeBase) * 100) : 0;
    pricePart =
      pctOff > 0
        ? `${formatBRL(fixedPrice)}/un. (-${pctOff}%)`
        : `${formatBRL(fixedPrice)}/un.`;
  } else if (discPct > 0 && discPct < 100) {
    if (safeBase > 0) {
      const eff = computeTierEffectiveUnitPrice(safeBase, tier);
      pricePart = `${formatBRL(eff)}/un. (-${discPct}%)`;
    } else {
      pricePart = `-${discPct}% por unidade`;
    }
  }

  if (customTitle && pricePart) {
    return `${pricePart} + ${customTitle}`;
  }
  if (customTitle) return customTitle;
  if (pricePart) return `Preço cai para ${pricePart}`;
  return `Meta ${tier.minQuantity}+ un.`;
}

export function getSortedQuantityBonusTiers(
  product?: ExclusiveProduct | null
): ProductQuantityBonusTier[] {
  if (!product || !product.enableBoosterPreSaleBonus || !Array.isArray(product.quantityBonusTiers)) {
    return [];
  }
  return product.quantityBonusTiers
    .filter((t) => {
      if (!t || Number(t.minQuantity) <= 0) return false;
      const hasTitle = Boolean((t.bonusTitle || '').trim());
      return hasTitle || tierHasPriceRule(t);
    })
    .map((t) => {
      const trimmedPrice = (t.unitPrice || '').trim();
      const parsedPrice = trimmedPrice ? parseBRLPrice(trimmedPrice) : 0;
      const rawPct = Number(t.discountPercent);
      const validPct =
        Number.isFinite(rawPct) && rawPct > 0 && rawPct < 100
          ? Number(rawPct.toFixed(2))
          : undefined;
      return {
        ...t,
        minQuantity: Math.max(1, Math.round(Number(t.minQuantity) || 1)),
        bonusTitle: (t.bonusTitle || '').trim(),
        bonusDescription: (t.bonusDescription || '').trim() || undefined,
        badge: (t.badge || '').trim() || undefined,
        unitPrice: parsedPrice > 0 ? trimmedPrice : undefined,
        discountPercent: parsedPrice > 0 ? undefined : validPct
      };
    })
    .sort((a, b) => a.minQuantity - b.minQuantity);
}

export interface EvaluatedQuantityBonuses {
  tiers: ProductQuantityBonusTier[];
  unlockedTiers: ProductQuantityBonusTier[];
  nextTier: ProductQuantityBonusTier | null;
  remainingForNext: number;
  progressPercent: number;
  isCumulative: boolean;
  baseUnitPrice: number;
  effectiveUnitPrice: number;
  activePriceTier: ProductQuantityBonusTier | null;
  hasPriceDrop: boolean;
  unitSavings: number;
  totalSavings: number;
  priceDropPercent: number;
  nextPriceTier: ProductQuantityBonusTier | null;
  remainingForNextPriceTier: number;
}

export function evaluateProductQuantityBonuses(
  product: ExclusiveProduct | null | undefined,
  quantity: number,
  overrideBaseUnitPrice?: number
): EvaluatedQuantityBonuses {
  const tiers = getSortedQuantityBonusTiers(product);
  const safeQty = Math.max(0, Math.round(Number(quantity) || 0));
  const isCumulative = product?.quantityBonusCumulative !== false;

  const fallbackBase =
    typeof overrideBaseUnitPrice === 'number' && Number.isFinite(overrideBaseUnitPrice) && overrideBaseUnitPrice > 0
      ? Number(overrideBaseUnitPrice.toFixed(2))
      : parseBRLPrice(product?.price || product?.priceVariations?.[0]?.price || '') || 0;

  if (tiers.length === 0) {
    return {
      tiers: [],
      unlockedTiers: [],
      nextTier: null,
      remainingForNext: 0,
      progressPercent: 0,
      isCumulative,
      baseUnitPrice: fallbackBase,
      effectiveUnitPrice: fallbackBase,
      activePriceTier: null,
      hasPriceDrop: false,
      unitSavings: 0,
      totalSavings: 0,
      priceDropPercent: 0,
      nextPriceTier: null,
      remainingForNextPriceTier: 0
    };
  }

  const reached = tiers.filter((t) => safeQty >= t.minQuantity);
  const unlockedTiers = isCumulative
    ? reached
    : reached.length > 0
    ? [reached[reached.length - 1]]
    : [];

  // Para queda de preço unitário, aplica sempre a maior meta atingida que define preço/desconto
  const reachedPriceTiers = reached.filter((t) => tierHasPriceRule(t));
  const activePriceTier =
    reachedPriceTiers.length > 0 ? reachedPriceTiers[reachedPriceTiers.length - 1] : null;
  const effectiveUnitPrice = activePriceTier
    ? computeTierEffectiveUnitPrice(fallbackBase, activePriceTier)
    : fallbackBase;

  const hasPriceDrop = fallbackBase > 0 && effectiveUnitPrice > 0 && effectiveUnitPrice < fallbackBase;
  const unitSavings = hasPriceDrop
    ? Number(Math.max(0, fallbackBase - effectiveUnitPrice).toFixed(2))
    : 0;
  const totalSavings = Number((unitSavings * safeQty).toFixed(2));
  const priceDropPercent = hasPriceDrop
    ? Math.round(((fallbackBase - effectiveUnitPrice) / fallbackBase) * 100)
    : 0;

  const nextTier = tiers.find((t) => safeQty < t.minQuantity) || null;
  const remainingForNext = nextTier ? Math.max(0, nextTier.minQuantity - safeQty) : 0;

  const nextPriceTier =
    tiers.find((t) => {
      if (safeQty >= t.minQuantity || !tierHasPriceRule(t)) return false;
      const tierPrice = computeTierEffectiveUnitPrice(fallbackBase, t);
      return fallbackBase <= 0 || tierPrice < effectiveUnitPrice;
    }) || null;
  const remainingForNextPriceTier = nextPriceTier
    ? Math.max(0, nextPriceTier.minQuantity - safeQty)
    : 0;

  const maxGoal = tiers[tiers.length - 1].minQuantity;
  const progressPercent = maxGoal > 0 ? Math.min(100, Math.round((safeQty / maxGoal) * 100)) : 0;

  return {
    tiers,
    unlockedTiers,
    nextTier,
    remainingForNext,
    progressPercent,
    isCumulative,
    baseUnitPrice: fallbackBase,
    effectiveUnitPrice,
    activePriceTier,
    hasPriceDrop,
    unitSavings,
    totalSavings,
    priceDropPercent,
    nextPriceTier,
    remainingForNextPriceTier
  };
}

export function getCatalogBasePriceForCartItem(
  item: CartItem,
  matchedProd?: ExclusiveProduct | null
): number {
  if (matchedProd) {
    const variations = Array.isArray(matchedProd.priceVariations)
      ? matchedProd.priceVariations.filter((v) => v && v.name && v.name.trim() !== '')
      : [];
    const matchedVar = item.variationName
      ? variations.find((v) => v.name === item.variationName)
      : undefined;
    const rawPrice =
      matchedVar && !matchedProd.sameVariationPrice && matchedVar.price && matchedVar.price.trim() !== ''
        ? matchedVar.price
        : matchedProd.price || matchedVar?.price || '';
    const parsed = parseBRLPrice(rawPrice);
    if (parsed > 0) return Number(parsed.toFixed(2));
  }
  const fallback = Number(item.baseUnitPrice || item.unitPrice || 0);
  return Number(fallback.toFixed(2));
}

export function applyProgressivePricingToCart(
  cart: CartItem[],
  products: ExclusiveProduct[]
): CartItem[] {
  if (!Array.isArray(cart) || cart.length === 0) return [];
  const productByItem = cart.map((item) => {
    const matched =
      products.find((p) => p.id && item.productId && p.id === item.productId) ||
      products.find(
        (p) =>
          (p.title || '').trim().toLowerCase() === (item.title || '').trim().toLowerCase()
      ) ||
      null;
    const groupKey = matched?.id || item.productId || item.title;
    return { item, matched, groupKey };
  });

  const groupQtyMap = new Map<string, number>();
  productByItem.forEach(({ item, groupKey }) => {
    groupQtyMap.set(groupKey, (groupQtyMap.get(groupKey) || 0) + Math.max(0, Number(item.quantity) || 0));
  });

  return productByItem.map(({ item, matched, groupKey }) => {
    const baseUnitPrice = getCatalogBasePriceForCartItem(item, matched);
    const totalGroupQty = groupQtyMap.get(groupKey) || item.quantity || 1;
    const allowPickup = matched
      ? isProductEligibleForUberlandiaPickup(matched)
      : item.allowUberlandiaPickup !== false;
    if (!matched || !matched.enableBoosterPreSaleBonus) {
      return {
        ...item,
        baseUnitPrice: item.baseUnitPrice || baseUnitPrice,
        allowUberlandiaPickup: allowPickup
      };
    }
    const bonusEval = evaluateProductQuantityBonuses(matched, totalGroupQty, baseUnitPrice);
    const effectivePrice = bonusEval.effectiveUnitPrice > 0 ? bonusEval.effectiveUnitPrice : baseUnitPrice;
    return {
      ...item,
      baseUnitPrice,
      unitPrice: effectivePrice,
      formattedPrice: formatBRL(effectivePrice),
      appliedTierMinQuantity: bonusEval.activePriceTier?.minQuantity,
      allowUberlandiaPickup: allowPickup
    };
  });
}

export function isProductVisibleInStore(prod?: ExclusiveProduct | null): boolean {
  if (!prod) return false;
  if (prod.isHiddenFromStore === true) return false;
  if (prod.isActive === false) return false;
  return true;
}

export function addToCart(
  product: ExclusiveProduct,
  variationIndex?: number,
  quantity: number = 1
): CartItem[] {
  const current = getCartItems();
  const newItem = buildCartItemFromProduct(product, variationIndex, quantity);
  const existingIdx = current.findIndex((i) => i.cartItemId === newItem.cartItemId);

  if (existingIdx >= 0) {
    const nextQty = current[existingIdx].quantity + quantity;
    const maxS = current[existingIdx].maxStock;
    const clampedQty = maxS && maxS > 0 ? Math.min(maxS, nextQty) : nextQty;
    current[existingIdx] = {
      ...current[existingIdx],
      baseUnitPrice: newItem.baseUnitPrice,
      isPreOrder: newItem.isPreOrder,
      preOrderReleaseDate: newItem.preOrderReleaseDate,
      quantity: clampedQty
    };
  } else {
    current.push(newItem);
  }

  // Recalcula o preço unitário progressivo para todos os itens deste produto no carrinho
  const updated = applyProgressivePricingToCart(current, [product]);
  saveCartItems(updated);
  return updated;
}

export function updateCartItemQuantity(
  cartItemId: string,
  quantity: number,
  catalogProducts?: ExclusiveProduct[]
): CartItem[] {
  const current = getCartItems();
  if (quantity <= 0) {
    const filtered = current.filter((i) => i.cartItemId !== cartItemId);
    const repriced =
      Array.isArray(catalogProducts) && catalogProducts.length > 0
        ? applyProgressivePricingToCart(filtered, catalogProducts)
        : filtered;
    saveCartItems(repriced);
    return repriced;
  }
  const updated = current.map((item) => {
    if (item.cartItemId !== cartItemId) return item;
    const maxS = item.maxStock;
    const clamped = maxS && maxS > 0 ? Math.min(maxS, quantity) : quantity;
    return { ...item, quantity: clamped };
  });
  const repriced =
    Array.isArray(catalogProducts) && catalogProducts.length > 0
      ? applyProgressivePricingToCart(updated, catalogProducts)
      : updated;
  saveCartItems(repriced);
  return repriced;
}

export function clearCart(): void {
  saveCartItems([]);
}

// --- CEP & SHIPPING CALCULATION ---
export async function lookupCepAddress(cepRaw: string): Promise<{
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}> {
  const cleanCep = cepRaw.replace(/\D/g, '');
  if (cleanCep.length !== 8) {
    throw new Error('Digite um CEP válido com 8 números.');
  }

  // Try backend proxy first
  try {
    const apiRes = await fetch(`/api/cep/${cleanCep}`);
    if (apiRes.ok) {
      return await apiRes.json();
    }
  } catch {
    // Fallback to direct ViaCEP
  }

  try {
    const viaRes = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
    if (viaRes.ok) {
      const data = await viaRes.json();
      if (!data.erro) {
        return {
          cep: data.cep || cleanCep,
          street: data.logradouro || '',
          neighborhood: data.bairro || '',
          city: data.localidade || '',
          state: data.uf || ''
        };
      }
    }
  } catch {
    // Fallback to BrasilAPI
  }

  const brRes = await fetch(`https://brasilapi.com.br/api/cep/v1/${cleanCep}`);
  if (brRes.ok) {
    const data = await brRes.json();
    return {
      cep: data.cep || cleanCep,
      street: data.street || '',
      neighborhood: data.neighborhood || '',
      city: data.city || '',
      state: data.state || ''
    };
  }

  throw new Error('CEP não encontrado. Verifique os números digitados.');
}

function getRegionByUfOrCep(uf: string, cep: string): 'SE' | 'S' | 'CO' | 'NE' | 'N' {
  const cleanUf = (uf || '').toUpperCase().trim();
  if (['SP', 'RJ', 'MG', 'ES'].includes(cleanUf)) return 'SE';
  if (['PR', 'SC', 'RS'].includes(cleanUf)) return 'S';
  if (['DF', 'GO', 'MT', 'MS'].includes(cleanUf)) return 'CO';
  if (['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'].includes(cleanUf)) return 'NE';
  if (['AM', 'RR', 'AP', 'PA', 'TO', 'RO', 'AC'].includes(cleanUf)) return 'N';

  const firstDigit = cep.replace(/\D/g, '')[0];
  if (['0', '1', '2', '3'].includes(firstDigit)) return 'SE';
  if (['8', '9'].includes(firstDigit)) return 'S';
  if (firstDigit === '7') return 'CO';
  if (['4', '5'].includes(firstDigit)) return 'NE';
  return 'N';
}

export function getCarrierTrackingUrl(carrier?: string, trackingCode?: string): string {
  const code = (trackingCode || '').trim();
  const c = (carrier || '').toLowerCase();
  if (c.includes('jadlog')) {
    return `https://www.jadlog.com.br/siteInstitucional/tracking.jad?cte=${encodeURIComponent(code)}`;
  }
  if (c.includes('loggi')) {
    return `https://www.loggi.com/rastreador/${encodeURIComponent(code)}`;
  }
  return `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(code)}`;
}

export const UBERLANDIA_PICKUP_OPTION_ID = 'uberlandia_pickup';

function normalizeCityKey(raw?: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function isUberlandiaCep(cepRaw?: string): boolean {
  const digits = (cepRaw || '').replace(/\D/g, '');
  if (digits.length !== 8) return false;
  const num = Number(digits);
  return num >= 38400000 && num <= 38419999;
}

export function isUberlandiaDestination(
  cepRaw?: string,
  city?: string,
  stateUf?: string
): boolean {
  const digits = (cepRaw || '').replace(/\D/g, '');
  if (digits.length === 8) {
    return isUberlandiaCep(digits);
  }
  const cityKey = normalizeCityKey(city);
  const uf = (stateUf || '').trim().toUpperCase();
  return cityKey === 'uberlandia' && (!uf || uf === 'MG');
}

export function isProductEligibleForUberlandiaPickup(
  product?: ExclusiveProduct | null
): boolean {
  if (!product) return false;
  if (product.allowUberlandiaPickup === true) return true;
  if (product.allowUberlandiaPickup === false) return false;
  if (
    product.originAddressMode === 'custom_supplier' &&
    (product.customOriginCity || product.customOriginCep)
  ) {
    return isUberlandiaDestination(
      product.customOriginCep,
      product.customOriginCity,
      product.customOriginState
    );
  }
  return true;
}

export function buildUberlandiaPickupOption(): ShippingOption {
  return {
    id: UBERLANDIA_PICKUP_OPTION_ID,
    name: 'Retirar com o Vendedor (Somente em Uberlândia)',
    company: 'Somente em Uberlândia - MG',
    price: 0,
    estimatedDays: 'A combinar via WhatsApp · Somente em Uberlândia/MG',
    description:
      'Retirada presencial gratuita diretamente com o vendedor. Disponível SOMENTE em Uberlândia - MG.'
  };
}

export function calculateShippingOptions(
  cepRaw: string,
  stateUf: string,
  items: CartItem[],
  subtotal: number,
  settings: StoreSettings = DEFAULT_STORE_SETTINGS,
  destCity?: string
): ShippingOption[] {
  const cleanCep = cepRaw.replace(/\D/g, '');
  if (cleanCep.length !== 8 || items.length === 0) return [];

  // Determine effective origin from items (if third-party supplier origin) or global store settings
  const itemWithCustomOrigin = items.find((i) => i.originCep || i.originState || i.originCity);
  const effectiveOriginCep = itemWithCustomOrigin?.originCep || settings.originCep || '01001-000';
  const effectiveOriginState = itemWithCustomOrigin?.originState || settings.originState || '';
  const effectiveOriginCity = itemWithCustomOrigin?.originCity || settings.originCity || '';
  const effectiveOriginName = itemWithCustomOrigin?.originName || settings.originName || '';

  const originLabelParts = [
    effectiveOriginName ? effectiveOriginName : '',
    effectiveOriginCity || effectiveOriginState
      ? `${effectiveOriginCity}${effectiveOriginState ? `/${effectiveOriginState}` : ''}`
      : '',
    effectiveOriginCep ? `CEP ${effectiveOriginCep}` : ''
  ].filter(Boolean);
  const originSuffix = originLabelParts.length > 0 ? ` · Origem: ${originLabelParts.join(' - ')}` : '';

  const destRegion = getRegionByUfOrCep(stateUf, cleanCep);
  const originRegion = getRegionByUfOrCep(effectiveOriginState, effectiveOriginCep);
  // If origin is in the same region as destination, use the local/SE base rate if lower
  const effectiveRegion =
    originRegion === destRegion && destRegion !== 'SE' ? 'SE' : destRegion;

  const defaultRegionRates = DEFAULT_STORE_SETTINGS.regionalRates[effectiveRegion];
  const rates: RegionalShippingRate = {
    ...defaultRegionRates,
    ...(settings.regionalRates?.[effectiveRegion] || {})
  };

  const totalGrams = items.reduce((acc, item) => acc + (item.weightGrams || 250) * item.quantity, 0);
  const extraKg = Math.max(0, Math.ceil((totalGrams - 500) / 1000));
  const extraWeightCost = extraKg * (rates.extraPerKg || 6);

  const allItemsFreeShipping = items.every((i) => i.freeShipping);
  const allItemsAllowUberlandiaPickup = items.every((i) => i.allowUberlandiaPickup !== false);
  const qualifiesFreeShipping =
    allItemsFreeShipping ||
    (settings.freeShippingThreshold > 0 && subtotal >= settings.freeShippingThreshold);

  const options: ShippingOption[] = [];

  if (allItemsAllowUberlandiaPickup && isUberlandiaDestination(cleanCep, destCity, stateUf)) {
    options.push(buildUberlandiaPickupOption());
  }

  if (qualifiesFreeShipping) {
    options.push({
      id: 'free',
      name: 'Frete Grátis (Envio Econômico c/ Rastreio)',
      company: 'Correios / Transportadora',
      price: 0,
      estimatedDays: rates.jadlogPackageDays || rates.pacDays,
      description: `Desbloqueado para o seu pedido!${originSuffix}`
    });
  }

  if (settings.enableMiniEnvios && totalGrams <= 350 && !qualifiesFreeShipping) {
    options.push({
      id: 'mini',
      name: 'Correios Mini Envios',
      company: 'Correios',
      price: Number((settings.miniEnviosPrice || 16.9).toFixed(2)),
      estimatedDays: settings.miniEnviosDays || '6 a 10 dias úteis',
      description: `Econômico com rastreamento para pedidos leves${originSuffix}`
    });
  }

  if (settings.enableLoggi !== false) {
    const loggiBase = rates.loggiExpressBase ?? defaultRegionRates.loggiExpressBase ?? 21.5;
    const loggiPrice = Number((loggiBase + extraWeightCost * 0.9).toFixed(2));
    options.push({
      id: 'loggi_express',
      name: 'Loggi Express',
      company: 'Loggi',
      price: loggiPrice,
      estimatedDays: rates.loggiExpressDays || defaultRegionRates.loggiExpressDays || '1 a 4 dias úteis',
      description: `Transportadora expressa com rastreio em tempo real${originSuffix}`
    });
  }

  if (settings.enableJadlog !== false) {
    const jadlogPkgBase = rates.jadlogPackageBase ?? defaultRegionRates.jadlogPackageBase ?? 19.9;
    const jadlogComBase = rates.jadlogComBase ?? defaultRegionRates.jadlogComBase ?? 27.9;
    const jadlogPkgPrice = Number((jadlogPkgBase + extraWeightCost * 0.85).toFixed(2));
    const jadlogComPrice = Number((jadlogComBase + extraWeightCost * 1.15).toFixed(2));

    options.push({
      id: 'jadlog_package',
      name: 'Jadlog .Package',
      company: 'Jadlog',
      price: jadlogPkgPrice,
      estimatedDays: rates.jadlogPackageDays || defaultRegionRates.jadlogPackageDays || '3 a 7 dias úteis',
      description: `Modalidade econômica Jadlog com seguro e rastreamento${originSuffix}`
    });

    options.push({
      id: 'jadlog_com',
      name: 'Jadlog .Com (Expresso)',
      company: 'Jadlog',
      price: jadlogComPrice,
      estimatedDays: rates.jadlogComDays || defaultRegionRates.jadlogComDays || '1 a 4 dias úteis',
      description: `Modalidade expressa prioritária Jadlog com seguro total${originSuffix}`
    });
  }

  const pacPrice = Number((rates.pacBase + extraWeightCost).toFixed(2));
  const sedexPrice = Number((rates.sedexBase + extraWeightCost * 1.35).toFixed(2));

  options.push({
    id: 'pac',
    name: 'Correios PAC',
    company: 'Correios',
    price: pacPrice,
    estimatedDays: rates.pacDays,
    description: `Entrega econômica dos Correios com seguro e código de rastreio${originSuffix}`
  });

  options.push({
    id: 'sedex',
    name: 'Correios SEDEX',
    company: 'Correios',
    price: sedexPrice,
    estimatedDays: rates.sedexDays,
    description: `Entrega expressa prioritária dos Correios com seguro e rastreio${originSuffix}`
  });

  return options.sort((a, b) => a.price - b.price);
}

// --- STORE SETTINGS FIRESTORE ---
export async function fetchStoreSettings(): Promise<StoreSettings> {
  const cached = readBrowserCache<StoreSettings>('ld_cache_storeSettings_v1');
  try {
    const snap = await getDoc(doc(db, 'homeSettings', 'storeSettings'));
    if (snap.exists()) {
      const rawData = snap.data() as Partial<StoreSettings>;
      const rawRegional = (rawData?.regionalRates || {}) as Partial<StoreSettings['regionalRates']>;
      const merged: StoreSettings = {
        ...DEFAULT_STORE_SETTINGS,
        ...rawData,
        whatsappSupport:
          !rawData.whatsappSupport || rawData.whatsappSupport === '5511999999999'
            ? '5534992166735'
            : rawData.whatsappSupport,
        whatsappNotifyPhone: rawData.whatsappNotifyPhone || '5534992166735',
        enableJadlog: rawData.enableJadlog ?? DEFAULT_STORE_SETTINGS.enableJadlog,
        enableLoggi: rawData.enableLoggi ?? DEFAULT_STORE_SETTINGS.enableLoggi,
        regionalRates: {
          SE: { ...DEFAULT_STORE_SETTINGS.regionalRates.SE, ...(rawRegional.SE || {}) },
          S: { ...DEFAULT_STORE_SETTINGS.regionalRates.S, ...(rawRegional.S || {}) },
          CO: { ...DEFAULT_STORE_SETTINGS.regionalRates.CO, ...(rawRegional.CO || {}) },
          NE: { ...DEFAULT_STORE_SETTINGS.regionalRates.NE, ...(rawRegional.NE || {}) },
          N: { ...DEFAULT_STORE_SETTINGS.regionalRates.N, ...(rawRegional.N || {}) }
        }
      };
      writeBrowserCache('ld_cache_storeSettings_v1', merged);
      return merged;
    }
  } catch (err) {
    console.warn('Usando configurações padrão de loja:', err);
  }
  return cached || DEFAULT_STORE_SETTINGS;
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  const path = 'homeSettings/storeSettings';
  try {
    // Never store sensitive WhatsApp API keys or webhook URLs in publicly readable homeSettings
    const sanitized = { ...settings };
    delete sanitized.whatsappCallmebotApiKey;
    delete sanitized.whatsappWebhookUrl;
    const clean = JSON.parse(JSON.stringify(sanitized));
    await setDoc(doc(db, 'homeSettings', 'storeSettings'), clean);
    writeBrowserCache('ld_cache_storeSettings_v1', clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- ORDERS FIRESTORE & LOCAL CACHE ---
export function getLocalOrderIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalOrderId(orderId: string): void {
  try {
    const current = getLocalOrderIds();
    if (!current.includes(orderId)) {
      const next = [orderId, ...current].slice(0, 30);
      localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore
  }
}

export function removeLocalOrderId(orderId: string): void {
  try {
    const current = getLocalOrderIds();
    const next = current.filter((id) => id !== orderId);
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function deleteStoreOrder(orderId: string): Promise<void> {
  const path = `storeOrders/${orderId}`;
  removeLocalOrderId(orderId);
  try {
    await deleteDoc(doc(db, 'storeOrders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function notifyAdminWhatsAppOnOrder(
  order: StoreOrder,
  eventType: 'new_order' | 'payment_approved' = 'new_order'
): Promise<void> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore if guest checkout
    }

    await fetch('/api/whatsapp/notify-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        order,
        eventType
      })
    });
  } catch (err) {
    console.warn('Falha ao enviar alerta automático de WhatsApp:', err);
  }
}

export function generateOrderId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `LD-${y}${m}${d}-${hex}`;
}

export async function createStoreOrder(order: StoreOrder): Promise<StoreOrder> {
  const path = `storeOrders/${order.id}`;
  try {
    const clean = JSON.parse(JSON.stringify(order));
    await setDoc(doc(db, 'storeOrders', order.id), clean);
    saveLocalOrderId(order.id);
    notifyAdminWhatsAppOnOrder(order, 'new_order').catch(() => {});
    return order;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStoreOrderFields(
  orderId: string,
  fields: Partial<StoreOrder>
): Promise<void> {
  if (fields.orderStatus === 'cancelled' || fields.paymentStatus === 'cancelled') {
    removeLocalOrderId(orderId);
  }
  const path = `storeOrders/${orderId}`;
  try {
    const payload = JSON.parse(
      JSON.stringify({
        ...fields,
        updatedAt: new Date().toISOString()
      })
    );
    await updateDoc(doc(db, 'storeOrders', orderId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getStoreOrderById(orderId: string): Promise<StoreOrder | null> {
  const cleanId = orderId.trim().replace(/^#/, '').toUpperCase();
  const path = `storeOrders/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'storeOrders', cleanId));
    if (snap.exists()) {
      return snap.data() as StoreOrder;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

const CUSTOMER_LOOKUP_STORAGE_KEY = 'ld_customer_lookup_v1';

export function getSavedCustomerLookup(): { cpf?: string; email?: string } {
  try {
    const raw = localStorage.getItem(CUSTOMER_LOOKUP_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export function saveCustomerLookup(data: { cpf?: string; email?: string }): void {
  try {
    const current = getSavedCustomerLookup();
    const next = { ...current, ...data };
    localStorage.setItem(CUSTOMER_LOOKUP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function searchAndLinkCustomerOrders(rawInput: string): Promise<StoreOrder[]> {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const matched: StoreOrder[] = [];
  const cleanCode = trimmed.replace(/^#/, '').toUpperCase();
  const isEmail = trimmed.includes('@');

  try {
    if (cleanCode.startsWith('LD-')) {
      const byId = await getStoreOrderById(cleanCode);
      if (byId && byId.orderStatus !== 'cancelled' && byId.paymentStatus !== 'cancelled') {
        saveLocalOrderId(byId.id);
        matched.push(byId);
      }
      return matched;
    }

    // Security: only query orders owned by the currently authenticated user's email (never scan full collection)
    const loggedEmail = (auth.currentUser?.email || '').trim().toLowerCase();
    if (isEmail && loggedEmail && trimmed.toLowerCase() === loggedEmail) {
      const q = query(collection(db, 'storeOrders'), where('userEmail', '==', auth.currentUser!.email!));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const ord = d.data() as StoreOrder;
        if (ord.orderStatus === 'cancelled' || ord.paymentStatus === 'cancelled') return;
        saveLocalOrderId(ord.id);
        matched.push(ord);
      });
      saveCustomerLookup({ email: loggedEmail });
    }
  } catch (err) {
    console.warn('Erro ao buscar pedidos do cliente:', err);
  }

  matched.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return matched;
}

export function subscribeCustomerOrders(
  params: { userId?: string; userEmail?: string },
  onOrders: (orders: StoreOrder[]) => void,
  onError?: (err: unknown) => void
) {
  const unsubscribers: Array<() => void> = [];
  const sourceMaps = {
    byUid: new Map<string, StoreOrder>(),
    byEmail: new Map<string, StoreOrder>(),
    byLocalDoc: new Map<string, StoreOrder>()
  };

  const emitMerged = () => {
    const merged = new Map<string, StoreOrder>();
    for (const map of [sourceMaps.byLocalDoc, sourceMaps.byEmail, sourceMaps.byUid]) {
      for (const [id, ord] of map.entries()) {
        if (!ord || !ord.id) continue;
        if (ord.orderStatus === 'cancelled' || ord.paymentStatus === 'cancelled') {
          removeLocalOrderId(ord.id);
          continue;
        }
        merged.set(id, ord);
      }
    }
    const list = Array.from(merged.values());
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    onOrders(list);
  };

  // 1. Scoped query by authenticated userId
  if (params.userId) {
    const qUid = query(collection(db, 'storeOrders'), where('userId', '==', params.userId));
    unsubscribers.push(
      onSnapshot(
        qUid,
        (snap) => {
          sourceMaps.byUid.clear();
          snap.docs.forEach((d) => {
            const ord = d.data() as StoreOrder;
            if (ord?.id) sourceMaps.byUid.set(ord.id, ord);
          });
          emitMerged();
        },
        (err) => {
          if (onError) onError(err);
        }
      )
    );
  }

  // 2. Scoped query by authenticated userEmail
  if (params.userEmail) {
    const qEmail = query(collection(db, 'storeOrders'), where('userEmail', '==', params.userEmail));
    unsubscribers.push(
      onSnapshot(
        qEmail,
        (snap) => {
          sourceMaps.byEmail.clear();
          snap.docs.forEach((d) => {
            const ord = d.data() as StoreOrder;
            if (ord?.id) sourceMaps.byEmail.set(ord.id, ord);
          });
          emitMerged();
        },
        (err) => {
          if (onError) onError(err);
        }
      )
    );
  }

  // 3. Direct doc subscriptions for guest/local order IDs (never reads other customers' orders)
  const localIds = getLocalOrderIds().slice(0, 15);
  for (const localId of localIds) {
    const cleanId = localId.trim().toUpperCase();
    if (!cleanId) continue;
    unsubscribers.push(
      onSnapshot(
        doc(db, 'storeOrders', cleanId),
        (docSnap) => {
          if (docSnap.exists()) {
            const ord = docSnap.data() as StoreOrder;
            if (ord?.id) sourceMaps.byLocalDoc.set(ord.id, ord);
          } else {
            sourceMaps.byLocalDoc.delete(cleanId);
          }
          emitMerged();
        },
        () => {
          // Ignore permission errors on stale/unowned local order IDs
          sourceMaps.byLocalDoc.delete(cleanId);
          emitMerged();
        }
      )
    );
  }

  if (unsubscribers.length === 0) {
    onOrders([]);
  }

  return () => {
    unsubscribers.forEach((u) => {
      try {
        u();
      } catch {
        // ignore
      }
    });
  };
}

export async function fetchCustomerOrders(userId?: string, userEmail?: string): Promise<StoreOrder[]> {
  const ordersMap = new Map<string, StoreOrder>();

  // 1. Fetch by userId if logged in
  if (userId) {
    try {
      const q = query(collection(db, 'storeOrders'), where('userId', '==', userId));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const data = d.data() as StoreOrder;
        ordersMap.set(data.id, data);
      });
    } catch (err) {
      console.warn('Erro ao buscar pedidos por userId:', err);
    }
  }

  // 2. Fetch by userEmail if logged in
  if (userEmail) {
    try {
      const q = query(collection(db, 'storeOrders'), where('userEmail', '==', userEmail));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const data = d.data() as StoreOrder;
        ordersMap.set(data.id, data);
      });
    } catch (err) {
      console.warn('Erro ao buscar pedidos por email:', err);
    }
  }

  // 3. Also load any orders stored in local browser history
  const localIds = getLocalOrderIds();
  for (const id of localIds) {
    if (!ordersMap.has(id)) {
      try {
        const snap = await getDoc(doc(db, 'storeOrders', id));
        if (snap.exists()) {
          ordersMap.set(id, snap.data() as StoreOrder);
        }
      } catch {
        // ignore
      }
    }
  }

  const list = Array.from(ordersMap.values()).filter((o) => {
    const isCancelled = o.orderStatus === 'cancelled' || o.paymentStatus === 'cancelled';
    if (isCancelled) {
      removeLocalOrderId(o.id);
      return false;
    }
    return true;
  });
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return list;
}

export function subscribeAllStoreOrders(
  onOrders: (orders: StoreOrder[]) => void,
  onError?: (err: unknown) => void
) {
  const path = 'storeOrders';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const rawList = snap.docs.map((d) => d.data() as StoreOrder);
      const isAdminSession = auth.currentUser?.email === 'viniciuspdiasuzumaki@gmail.com';
      const activeList: StoreOrder[] = [];

      for (const ord of rawList) {
        if (ord.orderStatus === 'cancelled' || ord.paymentStatus === 'cancelled') {
          removeLocalOrderId(ord.id);
          if (isAdminSession && ord.id) {
            deleteDoc(doc(db, path, ord.id)).catch(() => {});
          }
        } else {
          activeList.push(ord);
        }
      }

      activeList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onOrders(activeList);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

// --- MERCADO PAGO API CLIENT HELPERS ---
async function parseMpApiResponse(res: Response, fallbackError: string): Promise<any> {
  const rawText = await res.text();
  try {
    return JSON.parse(rawText);
  } catch {
    if (res.status === 404 || rawText.includes('The page could not be found')) {
      throw new Error(
        'Rota de pagamento (/api/mercadopago) não encontrada no servidor. Faça o deploy atualizado na Vercel com a pasta /api e configure a variável MERCADOPAGO_ACCESS_TOKEN.'
      );
    }
    throw new Error(fallbackError);
  }
}

export async function generatePixForOrder(order: StoreOrder): Promise<{
  paymentId: string;
  status: PaymentStatus;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl?: string;
}> {
  const itemSummary = order.items
    .map((i) => `${i.quantity}x ${i.title}${i.variationName ? ` (${i.variationName})` : ''}`)
    .join(', ');

  const res = await fetch('/api/mercadopago/pix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: order.id,
      amount: order.totalAmount,
      description: `Pedido ${order.id}: ${itemSummary}`.slice(0, 240),
      payerEmail: order.userEmail,
      payerName: order.customerName,
      payerCpf: order.customerCpf
    })
  });

  const data = await parseMpApiResponse(res, 'Erro ao gerar PIX no Mercado Pago.');
  if (!res.ok) {
    throw new Error(data.error || 'Erro ao gerar PIX no Mercado Pago.');
  }

  await updateStoreOrderFields(order.id, {
    mpPaymentId: data.paymentId,
    mpPixQrCode: data.qrCode,
    mpPixQrCodeBase64: data.qrCodeBase64,
    mpPixTicketUrl: data.ticketUrl || '',
    paymentStatus: (data.status as PaymentStatus) || 'pending'
  });

  return data;
}

export async function generateCheckoutPreferenceForOrder(order: StoreOrder): Promise<{
  preferenceId: string;
  initPoint: string;
}> {
  const res = await fetch('/api/mercadopago/preference', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: order.id,
      items: order.items,
      shippingCost: order.shippingCost,
      discountAmount: order.discountAmount,
      originUrl: window.location.origin,
      payer: {
        name: order.customerName,
        email: order.userEmail,
        cpf: order.customerCpf,
        cep: order.shippingAddress.cep,
        street: order.shippingAddress.street,
        number: order.shippingAddress.number,
        shippingMethodName: order.shippingMethodName
      }
    })
  });

  const data = await parseMpApiResponse(res, 'Erro ao criar link de pagamento no Mercado Pago.');
  if (!res.ok) {
    throw new Error(data.error || 'Erro ao criar link de pagamento no Mercado Pago.');
  }

  await updateStoreOrderFields(order.id, {
    mpPreferenceId: data.preferenceId,
    mpInitPoint: data.initPoint
  });

  return data;
}

export async function syncOrderPaymentStatus(order: StoreOrder): Promise<StoreOrder> {
  try {
    let mpStatus: string | undefined;
    let mpPaymentId = order.mpPaymentId;

    if (mpPaymentId) {
      const res = await fetch(`/api/mercadopago/payment/${encodeURIComponent(mpPaymentId)}`);
      if (res.ok) {
        const data = await parseMpApiResponse(res, 'Erro ao consultar pagamento.');
        mpStatus = data.status;
      }
    } else {
      const res = await fetch(`/api/mercadopago/order/${encodeURIComponent(order.id)}`);
      if (res.ok) {
        const data = await parseMpApiResponse(res, 'Erro ao consultar pedido.');
        if (data.found) {
          mpStatus = data.status;
          mpPaymentId = data.paymentId;
        }
      }
    }

    if (mpStatus && mpStatus !== order.paymentStatus) {
      const isApproved = mpStatus === 'approved';
      const nextOrderStatus: OrderStatus = isApproved
        ? order.hasPreOrderItems
          ? 'pre_order_reserved'
          : 'paid'
        : mpStatus === 'cancelled' || mpStatus === 'rejected'
        ? 'cancelled'
        : order.orderStatus;

      const updates: Partial<StoreOrder> = {
        paymentStatus: mpStatus as PaymentStatus,
        orderStatus: nextOrderStatus,
        ...(mpPaymentId ? { mpPaymentId } : {}),
        ...(isApproved && !order.paidAt ? { paidAt: new Date().toISOString() } : {})
      };

      const nextOrder = { ...order, ...updates };
      if (nextOrderStatus === 'cancelled') {
        removeLocalOrderId(order.id);
        if (auth.currentUser?.email === 'viniciuspdiasuzumaki@gmail.com') {
          await deleteStoreOrder(order.id);
          return nextOrder;
        }
      }

      await updateStoreOrderFields(order.id, updates);
      if (isApproved) {
        notifyAdminWhatsAppOnOrder(nextOrder, 'payment_approved').catch(() => {});
      }
      return nextOrder;
    }
  } catch (err) {
    console.warn('Falha ao sincronizar status no Mercado Pago:', err);
  }
  return order;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, { label: string; color: string; desc: string }> = {
  awaiting_payment: {
    label: 'Aguardando Pagamento',
    color: 'text-amber-300 bg-amber-950/80 border-amber-700/60',
    desc: 'Conclua o pagamento via PIX ou Cartão para confirmar seu pedido.'
  },
  paid: {
    label: 'Pagamento Aprovado',
    color: 'text-emerald-300 bg-emerald-950/80 border-emerald-600/60',
    desc: 'Pagamento confirmado! Seu pedido entrará em separação.'
  },
  pre_order_reserved: {
    label: 'Pré-Venda Confirmada',
    color: 'text-purple-200 bg-purple-950/90 border-purple-500/60',
    desc: 'Sua vaga no lote de Pré-Venda está garantida e paga!'
  },
  preparing_shipment: {
    label: 'Em Separação / Embalagem',
    color: 'text-cyan-300 bg-cyan-950/80 border-cyan-600/60',
    desc: 'Estamos preparando e embalando seu pedido com proteção.'
  },
  shipped: {
    label: 'Pedido Enviado',
    color: 'text-blue-300 bg-blue-950/80 border-blue-500/60',
    desc: 'Seu pedido foi despachado! Acompanhe pelo código de rastreio.'
  },
  delivered: {
    label: 'Entregue',
    color: 'text-emerald-300 bg-emerald-950/90 border-emerald-500/70',
    desc: 'Pedido entregue no endereço destinatário. Bom jogo!'
  },
  cancelled: {
    label: 'Cancelado',
    color: 'text-red-300 bg-red-950/80 border-red-700/60',
    desc: 'Este pedido foi cancelado.'
  }
};

// --- MERCADO DA COMUNIDADE (COMÉRCIO LIVRE ENTRE JOGADORES + AVALIAÇÕES) ---
export function subscribeMarketplaceListings(
  onListings: (listings: MarketplaceListing[]) => void,
  onError?: (err: unknown) => void
) {
  const path = 'marketplaceListings';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as MarketplaceListing);
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onListings(list);
    },
    (err) => {
      if (onError) onError(err);
      console.warn('Erro ao assinar marketplaceListings:', err);
    }
  );
}

export async function createMarketplaceListing(listing: MarketplaceListing): Promise<MarketplaceListing> {
  const path = `marketplaceListings/${listing.id}`;
  try {
    const enriched: MarketplaceListing = {
      ...listing,
      formattedPrice: formatBRL(listing.price),
      createdAt: listing.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const clean = JSON.parse(JSON.stringify(enriched));
    await setDoc(doc(db, 'marketplaceListings', listing.id), clean);
    return enriched;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMarketplaceListing(
  listingId: string,
  fields: Partial<MarketplaceListing>
): Promise<void> {
  const path = `marketplaceListings/${listingId}`;
  try {
    const extra: Partial<MarketplaceListing> = {
      updatedAt: new Date().toISOString()
    };
    if (typeof fields.price === 'number') {
      extra.formattedPrice = formatBRL(fields.price);
    }
    const payload = JSON.parse(JSON.stringify({ ...fields, ...extra }));
    await updateDoc(doc(db, 'marketplaceListings', listingId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMarketplaceListing(listingId: string): Promise<void> {
  const path = `marketplaceListings/${listingId}`;
  try {
    await deleteDoc(doc(db, 'marketplaceListings', listingId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- SISTEMA DE AVALIAÇÃO POR COMPRADOR (REPUTAÇÃO DE VENDEDORES) ---
export function subscribeMarketplaceSellerReviews(
  onReviews: (reviews: MarketplaceSellerReview[]) => void,
  onError?: (err: unknown) => void
) {
  const path = 'marketplaceSellerReviews';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as MarketplaceSellerReview);
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onReviews(list);
    },
    (err) => {
      if (onError) onError(err);
      console.warn('Erro ao assinar marketplaceSellerReviews:', err);
    }
  );
}

export async function createMarketplaceSellerReview(
  review: MarketplaceSellerReview
): Promise<MarketplaceSellerReview> {
  const path = `marketplaceSellerReviews/${review.id}`;
  try {
    const clean = JSON.parse(
      JSON.stringify({
        ...review,
        rating: Math.max(1, Math.min(5, Math.round(review.rating || 5))),
        createdAt: review.createdAt || new Date().toISOString()
      })
    );
    await setDoc(doc(db, 'marketplaceSellerReviews', review.id), clean);
    return clean;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMarketplaceSellerReview(reviewId: string): Promise<void> {
  const path = `marketplaceSellerReviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'marketplaceSellerReviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- UPLOAD DE FOTO DE PRODUTO / VARIAÇÃO (COM COMPRESSÃO AUTOMÁTICA WEBP/JPEG LEVE) ---
async function compressImageToDataUrl(file: File, maxDimension = 720, quality = 0.74): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        if (width > height && width > maxDimension) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else if (height >= width && height > maxDimension) {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(e.target?.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webpUrl = canvas.toDataURL('image/webp', quality);
        if (webpUrl && webpUrl.startsWith('data:image/webp')) {
          resolve(webpUrl);
        } else {
          resolve(canvas.toDataURL('image/jpeg', quality));
        }
      };
      img.onerror = (err) => reject(err);
      img.src = String(e.target?.result || '');
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

async function compressImageFileToBlob(file: File, maxDimension = 1280, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let width = img.width;
      let height = img.height;
      // Only resize if larger than maxDimension or file > 300KB
      if (width <= maxDimension && height <= maxDimension && file.size <= 300 * 1024) {
        resolve(file);
        return;
      }
      if (width > height && width > maxDimension) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else if (height >= width && height > maxDimension) {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size < file.size) {
            resolve(blob);
          } else {
            resolve(file);
          }
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadMarketplaceImage(
  file: File,
  folder: string = 'home_images'
): Promise<string> {
  const isVideo = file.type.startsWith('video/');
  const targetFolder = isVideo ? 'home_videos' : folder === 'product_media' ? 'home_images' : folder;
  const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
  try {
    const optimizedBlob = isVideo ? file : await compressImageFileToBlob(file, 1280, 0.82);
    const ext = isVideo
      ? file.name.split('.').pop() || 'mp4'
      : optimizedBlob.type === 'image/webp'
      ? 'webp'
      : file.name.split('.').pop() || 'jpg';
    const path = `home_images/${targetFolder}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${baseName}.${ext}`;
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, optimizedBlob, buildCachedUploadMetadata(optimizedBlob));
    const downloadUrl = await getDownloadURL(fileRef);
    return downloadUrl;
  } catch (storageErr) {
    console.warn('Fallback para imagem comprimida em base64 (Storage restrito ou indisponível):', storageErr);
    return await compressImageToDataUrl(file, 680, 0.72);
  }
}

async function uploadDataUrlToStorageIfPossible(dataUrl: string, label: string): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const path = `home_images/migrated_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${label}.webp`;
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, blob, buildCachedUploadMetadata(blob));
    return await getDownloadURL(fileRef);
  } catch {
    return dataUrl;
  }
}

export async function optimizeBase64ImagesInProducts(
  products: ExclusiveProduct[]
): Promise<{ nextProducts: ExclusiveProduct[]; changed: boolean }> {
  if (!Array.isArray(products) || products.length === 0) {
    return { nextProducts: products || [], changed: false };
  }
  let changed = false;
  const nextProducts = await Promise.all(
    products.map(async (prod, pIdx) => {
      if (!prod) return prod;
      const copy: ExclusiveProduct = { ...prod };

      if (copy.mediaUrl && copy.mediaUrl.startsWith('data:image/')) {
        const uploaded = await uploadDataUrlToStorageIfPossible(copy.mediaUrl, `cover_${pIdx}`);
        if (uploaded !== copy.mediaUrl) {
          copy.mediaUrl = uploaded;
          changed = true;
        }
      }

      if (Array.isArray(copy.mediaList) && copy.mediaList.length > 0) {
        const nextMediaList = await Promise.all(
          copy.mediaList.map(async (m, mIdx) => {
            if (m?.url && m.url.startsWith('data:image/')) {
              const uploaded = await uploadDataUrlToStorageIfPossible(m.url, `media_${pIdx}_${mIdx}`);
              if (uploaded !== m.url) {
                changed = true;
                return { ...m, url: uploaded };
              }
            }
            return m;
          })
        );
        copy.mediaList = nextMediaList;
      }

      if (Array.isArray(copy.priceVariations) && copy.priceVariations.length > 0) {
        const nextVars = await Promise.all(
          copy.priceVariations.map(async (v, vIdx) => {
            if (v?.imageUrl && v.imageUrl.startsWith('data:image/')) {
              const uploaded = await uploadDataUrlToStorageIfPossible(v.imageUrl, `var_${pIdx}_${vIdx}`);
              if (uploaded !== v.imageUrl) {
                changed = true;
                return { ...v, imageUrl: uploaded };
              }
            }
            return v;
          })
        );
        copy.priceVariations = nextVars;
      }

      return copy;
    })
  );

  return { nextProducts, changed };
}

// --- ADICIONAR / ATUALIZAR / CONVERTER PRODUTO OFICIAL DIRETO NO CATÁLOGO OFICIAL (CONTA ADMIN) ---
export async function saveOfficialProductToStore(
  product: ExclusiveProduct,
  editingProductId?: string
): Promise<ExclusiveProduct[]> {
  const path = 'homeSettings/global';
  try {
    const snap = await getDoc(doc(db, 'homeSettings', 'global'));
    const currentSettings: any = snap.exists() ? snap.data() : {};
    const existingList: ExclusiveProduct[] = Array.isArray(currentSettings.exclusiveProducts)
      ? [...currentSettings.exclusiveProducts]
      : [];

    const normalizedVariations = Array.isArray(product.priceVariations)
      ? product.priceVariations
          .filter((v) => v && v.name && v.name.trim() !== '')
          .map((v, idx) => ({
            id: v.id || `var_${Date.now()}_${idx}`,
            name: v.name.trim(),
            price: product.sameVariationPrice
              ? product.price || v.price || 'R$ 49,90'
              : v.price || product.price || 'R$ 49,90',
            imageUrl: v.imageUrl || '',
            description: v.description || '',
            badge: v.badge || '',
            buttonLink: v.buttonLink || '',
            isDefault: idx === 0 ? true : Boolean(v.isDefault),
            stock: v.stock !== undefined ? Number(v.stock) : undefined,
            weightGrams: v.weightGrams || product.weightGrams || 250
          }))
      : [];

    const prodId =
      editingProductId ||
      product.id ||
      `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const isHidden = Boolean(product.isHiddenFromStore || product.isActive === false);

    const cleanProd: ExclusiveProduct = JSON.parse(
      JSON.stringify({
        id: prodId,
        isActive: !isHidden,
        isHiddenFromStore: isHidden,
        isButtonActive: product.isButtonActive !== false,
        title: product.title,
        category: product.category || 'Produto Oficial',
        storeCategory: product.storeCategory || 'decks',
        description: product.description || '',
        price: product.price || normalizedVariations[0]?.price || 'R$ 49,90',
        originalPrice: product.originalPrice || '',
        mediaType: product.mediaType || 'image',
        mediaUrl: product.mediaUrl || normalizedVariations[0]?.imageUrl || 'https://i.imgur.com/cDLxOtO.png',
        mediaList:
          product.mediaList && product.mediaList.length > 0
            ? product.mediaList
            : [
                {
                  url: product.mediaUrl || normalizedVariations[0]?.imageUrl || 'https://i.imgur.com/cDLxOtO.png',
                  type: product.mediaType || 'image'
                }
              ],
        buttonText: product.buttonText || 'Comprar Agora',
        buttonLink: product.buttonLink || '',
        badge: product.badge || 'OFICIAL LIGHT DARK',
        cardCodes: product.cardCodes || '',
        productCards: Array.isArray(product.productCards) ? product.productCards : [],
        hasPlaymatOption: Boolean(product.hasPlaymatOption),
        playmatImageUrl: product.playmatImageUrl || '',
        isPreOrder: Boolean(product.isPreOrder),
        preOrderReleaseDate: product.preOrderReleaseDate || '',
        isPromotion: Boolean(product.isPromotion),
        stock: product.stock ?? (product as any).stockCount ?? 50,
        weightGrams: product.weightGrams || 250,
        freeShipping: Boolean(product.freeShipping),
        sameVariationPrice: Boolean(product.sameVariationPrice),
        priceVariations: normalizedVariations,
        originAddressMode: product.originAddressMode || 'store_default',
        supplierOriginId: product.supplierOriginId || '',
        customOriginName: product.customOriginName || '',
        customOriginCep: product.customOriginCep || '',
        customOriginStreet: product.customOriginStreet || '',
        customOriginNumber: product.customOriginNumber || '',
        customOriginComplement: product.customOriginComplement || '',
        customOriginNeighborhood: product.customOriginNeighborhood || '',
        customOriginCity: product.customOriginCity || '',
        customOriginState: product.customOriginState || ''
      })
    );

    let updatedList: ExclusiveProduct[];
    if (editingProductId) {
      const idx = existingList.findIndex(
        (p) => p.id === editingProductId || p.title === editingProductId
      );
      if (idx >= 0) {
        updatedList = [...existingList];
        updatedList[idx] = cleanProd;
      } else {
        updatedList = [cleanProd, ...existingList];
      }
    } else {
      updatedList = [cleanProd, ...existingList];
    }

    const updatedSettings = {
      ...currentSettings,
      exclusiveProducts: updatedList
    };

    await setDoc(doc(db, 'homeSettings', 'global'), JSON.parse(JSON.stringify(updatedSettings)), {
      merge: true
    });
    writeBrowserCache('ld_cache_homeSettings_v2', updatedSettings);
    return updatedList;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function convertMarketplaceListingToOfficialProduct(
  listing: MarketplaceListing,
  overrideStoreCategory?: StoreProductCategory
): Promise<ExclusiveProduct> {
  const inferredCategory: StoreProductCategory =
    overrideStoreCategory ||
    (listing.listingType === 'single_card'
      ? 'cartas_avulsas'
      : listing.deckCode
      ? 'decks'
      : 'kits');

  // Build cardCodes from deckCode, single cardId, or includedCards
  let cardCodes = listing.deckCode || '';
  if (!cardCodes) {
    if (listing.listingType === 'single_card' && listing.cardId) {
      cardCodes = listing.cardId;
    } else if (listing.includedCards && listing.includedCards.length > 0) {
      const codes: string[] = [];
      for (const entry of listing.includedCards) {
        const qty = Math.max(1, Number(entry.quantity) || 1);
        for (let i = 0; i < qty; i++) {
          codes.push(entry.cardId);
        }
      }
      cardCodes = codes.join(', ');
    }
  }

  const allPhotos = [
    listing.imageUrl,
    ...(Array.isArray(listing.additionalImages) ? listing.additionalImages : [])
  ].filter((u) => u && u.trim() !== '');

  const officialProduct: ExclusiveProduct = {
    isActive: true,
    title: listing.title,
    category:
      inferredCategory === 'cartas_avulsas'
        ? 'Carta Avulsa Oficial'
        : inferredCategory === 'decks'
        ? 'Deck Personalizado Oficial'
        : 'Coleção Oficial / Booster',
    storeCategory: inferredCategory,
    description: listing.description,
    price: formatBRL(listing.price),
    mediaType: 'image',
    mediaUrl: allPhotos[0] || 'https://i.imgur.com/cDLxOtO.png',
    mediaList:
      allPhotos.length > 0
        ? allPhotos.map((url) => ({ url, type: 'image' as const }))
        : [
            {
              url: 'https://i.imgur.com/cDLxOtO.png',
              type: 'image'
            }
          ],
    buttonText: 'Comprar Agora',
    buttonLink: '',
    badge: listing.isFoil ? 'FOIL OFICIAL' : 'OFICIAL LIGHT DARK',
    cardCodes,
    productCards: Array.isArray(listing.productCards) ? listing.productCards : [],
    hasPlaymatOption: Boolean(listing.hasPlaymatOption),
    playmatImageUrl: listing.playmatImageUrl || '',
    stock: listing.stockQuantity || 10,
    weightGrams: listing.listingType === 'single_card' ? 50 : 250,
    sameVariationPrice: Boolean(listing.sameVariationPrice),
    priceVariations: listing.priceVariations || []
  };

  await saveOfficialProductToStore(officialProduct);
  // Remove from resale listings so it only exists as an Official Product
  await deleteMarketplaceListing(listing.id);
  return officialProduct;
}

export function toProductSlug(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getOfficialProductShareUrl(
  product: ExclusiveProduct,
  variationIndex?: number
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.lightdark.com.br';
  const slug = toProductSlug(product.title || 'produto');
  const params = new URLSearchParams();
  params.set('produto', slug);
  if (typeof variationIndex === 'number' && variationIndex > 0) {
    params.set('variacao', String(variationIndex));
  }
  return `${origin}/mercado?${params.toString()}`;
}

export function getCommunityListingShareUrl(
  listingId: string,
  variationIndex?: number
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.lightdark.com.br';
  const params = new URLSearchParams();
  params.set('anuncio', listingId);
  if (typeof variationIndex === 'number' && variationIndex > 0) {
    params.set('variacao', String(variationIndex));
  }
  return `${origin}/mercado?${params.toString()}`;
}
