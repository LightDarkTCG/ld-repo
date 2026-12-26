import { LucideIcon } from 'lucide-react';

export type CardType = 'Herói' | 'Combatente' | 'Equipamento' | 'Efeito' | 'Token';

export const LEGADO_RARITIES = [
  'Legado Comum',
  'Legado Incomum',
  'Legado Rara',
  'Legado Muito Rara',
  'Legado Lendária',
  'Legado Limitada'
] as const;

export const MODERNO_RARITIES = [
  'Moderno Comum',
  'Moderno Incomum',
  'Moderno Rara',
  'Moderno Muito Rara',
  'Moderno Super Rara',
  'Moderno Lendária',
  'Moderno Super Lendária',
  'Moderno Exclusiva',
  'Moderno Super Exclusiva',
  'Moderno Limitada',
  'Moderno Macroversal'
] as const;

export const ALL_OFFICIAL_RARITIES = [
  ...LEGADO_RARITIES,
  ...MODERNO_RARITIES
] as const;

export type LegadoRarity = typeof LEGADO_RARITIES[number];
export type ModernoRarity = typeof MODERNO_RARITIES[number];
export type CardRarity = LegadoRarity | ModernoRarity | string;

export interface RarityGuideItem {
  id: string;
  name: string;
  frame: 'Moderno' | 'Legado';
  badge?: string;
  iconUrl?: string;
  description: string;
  color?: string;
  isUniquePerYear?: boolean;
}

export type TierGuideItem = RarityGuideItem;

export interface RarePrintOwner {
  userId: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  copies?: number;
  assignedAt?: string;
}

export interface CardVariationItem {
  id: string;
  name: string;
  imageUrl: string;
  frame?: 'Legado' | 'Moderno';
  code?: string;
  collection?: string;
  rarity?: string;
  tier?: string;
  isCatalogCover?: boolean;
  isRarePrint?: boolean;
  requiresAdminVerification?: boolean;
  maxPrintCopies?: number;
  rarePrintOwners?: RarePrintOwner[];
}

export interface RarePrintVersionConfig {
  isRarePrint: boolean;
  maxPrintCopies: number;
  owners?: RarePrintOwner[];
  updatedAt?: string;
}

export interface CardData {
  id?: string;
  name: string;
  type: CardType;
  archetype: string;
  collection: string;
  frame?: 'Legado' | 'Moderno';
  ct: number;
  attack?: number;
  defense?: number;
  description: string;
  imageUrl?: string;
  imageGradient?: string;
  code: string;
  lore?: string;
  deleted?: boolean;
  isHidden?: boolean;
  rarity?: string;
  tier?: string;
  variants?: CardVariationItem[];
  parentCode?: string;
  isVariation?: boolean;
  variationType?: string;
  // Capa do Catálogo
  isCatalogCover?: boolean;
  catalogCoverImageUrl?: string;
  catalogCoverFrame?: 'Legado' | 'Moderno';
  catalogCoverVariationId?: string;
  // Tiragens Raras & Verificação Obrigatória no Álbum (por versão/imagem)
  isRarePrint?: boolean;
  maxPrintCopies?: number; // Ex: 1 cópia única
  requiresAdminVerification?: boolean;
  rarePrintOwners?: RarePrintOwner[];
  rarePrintByImage?: Record<string, RarePrintVersionConfig>;
}

export interface AlbumVerificationRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userPhoto?: string;
  cardCode: string;
  baseCardCode: string;
  cardName: string;
  cardImageUrl?: string;
  cardCollection?: string;
  cardFrame?: 'Legado' | 'Moderno' | string;
  maxPrintCopies?: number;
  proofNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  adminNote?: string;
}

export interface ArchetypeData {
  name: string;
  imageUrl?: string;
  icon?: LucideIcon;
  color?: string;
  description: string;
  patchDate?: string;
  isNew?: boolean;
  updatedAt?: string;
}

export interface ProductMediaItem {
  type: 'image' | 'video';
  url: string;
}

export type CarouselNewsMediaType = 'image' | 'video' | 'youtube';

export interface CarouselNewsItem {
  id: string;
  title: string;
  summary: string;
  badge?: string;
  dateLabel?: string;
  mediaType: CarouselNewsMediaType;
  mediaUrl: string;
  thumbnailUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface CarouselNewsConfig {
  initialized?: boolean;
  items: CarouselNewsItem[];
  updatedAt?: string;
}

export interface ProductPriceVariation {
  id?: string;
  name: string;
  price: string;
  imageUrl?: string;
  description?: string;
  buttonLink?: string;
  buttonText?: string;
  badge?: string;
  isDefault?: boolean;
  stock?: number;
  weightGrams?: number;
}

export interface ProductIndividualCardItem {
  id: string;
  source: 'catalog' | 'custom_new';
  cardCode?: string;
  name: string;
  imageUrl: string;
  type?: string;
  rarity?: string;
  collection?: string;
  frame?: 'Legado' | 'Moderno';
  syncedToCatalog?: boolean;
  quantity: number;
  description?: string;
}

export type StoreProductCategory =
  | 'decks'
  | 'cartas_avulsas'
  | 'playmats'
  | 'promocoes'
  | 'pre_venda'
  | 'kits';

export interface ProductQuantityBonusTier {
  id: string;
  minQuantity: number; // Quantidade mínima para liberar o bônus/preço (ex: 4, 8, 12, 24)
  bonusTitle: string; // Ex: "1 Carta Promo Exclusiva Foil" (pode ficar vazio se a meta for apenas queda de preço unitário)
  bonusDescription?: string; // Detalhes opcionais do brinde
  badge?: string; // Ex: "Mais Popular", "Meta Máxima"
  unitPrice?: string; // Novo preço unitário ao atingir esta meta (ex: "R$ 17,90")
  discountPercent?: number; // Alternativa: desconto percentual no preço unitário (ex: 10 = -10%)
}

export interface ExclusiveProduct {
  id?: string;
  title: string;
  description: string;
  category?: string;
  storeCategory?: StoreProductCategory;
  isPromotion?: boolean;
  mediaType?: 'image' | 'video';
  mediaUrl?: string;
  mediaList?: ProductMediaItem[];
  cardCodes?: string;
  productCards?: ProductIndividualCardItem[];
  hasPlaymatOption?: boolean;
  playmatImageUrl?: string;
  badge?: string;
  price?: string;
  originalPrice?: string;
  priceVariations?: ProductPriceVariation[];
  sameVariationPrice?: boolean;
  buttonText?: string;
  buttonLink?: string;
  isActive?: boolean;
  isHiddenFromStore?: boolean;
  showInHomeCarousel?: boolean;
  isButtonActive?: boolean;
  noLinkMessage?: string;
  // Loja Interna, Pré-Venda e Cálculo de Frete
  isPreOrder?: boolean;
  preOrderReleaseDate?: string;
  preOrderBonus?: string;
  // Pré-Venda de Booster com Bônus Progressivo por Quantidade & Regra de Tickets
  enableBoosterPreSaleBonus?: boolean;
  quantityBonusTiers?: ProductQuantityBonusTier[];
  quantityBonusCumulative?: boolean; // true = acumula todas as metas atingidas; false = apenas a maior meta
  raffleUnitsPerTicket?: number; // Ex: 2 = a cada 2 boosters ganha 1 ticket no sorteio (padrão 1 para demais produtos)
  stock?: number;
  weightGrams?: number;
  freeShipping?: boolean;
  allowUberlandiaPickup?: boolean;
  allowInternalCheckout?: boolean;
  // Endereço de Origem do Produto / Fornecedor Terceiro
  originAddressMode?: 'store_default' | 'custom_supplier';
  supplierOriginId?: string;
  customOriginName?: string;
  customOriginCep?: string;
  customOriginStreet?: string;
  customOriginNumber?: string;
  customOriginComplement?: string;
  customOriginNeighborhood?: string;
  customOriginCity?: string;
  customOriginState?: string;
}

export interface CartItem {
  cartItemId: string;
  productId: string;
  title: string;
  variationName?: string;
  badge?: string;
  unitPrice: number;
  baseUnitPrice?: number;
  appliedTierMinQuantity?: number;
  formattedPrice: string;
  quantity: number;
  imageUrl?: string;
  isPreOrder?: boolean;
  preOrderReleaseDate?: string;
  weightGrams: number;
  freeShipping?: boolean;
  allowUberlandiaPickup?: boolean;
  maxStock?: number;
  originName?: string;
  originCep?: string;
  originCity?: string;
  originState?: string;
  originAddressFormatted?: string;
  raffleUnitsPerTicket?: number;
  unlockedBonuses?: string[];
}

export type MarketplaceListingType = 'single_card' | 'collection';
export type CardCondition = 'Mint' | 'Near Mint (NM)' | 'Slightly Played (SP)' | 'Moderately Played (MP)' | 'Heavily Played (HP)';

export interface MarketplaceCardEntry {
  cardId: string;
  cardName: string;
  cardType?: string;
  cardImageUrl?: string;
  quantity: number;
  isFoil?: boolean;
  condition?: CardCondition;
}

export interface MarketplaceListing {
  id: string;
  listingType: MarketplaceListingType;
  title: string;
  description: string;
  price: number; // Valor numérico em R$
  formattedPrice: string;
  stockQuantity: number;
  condition: CardCondition;
  isFoil?: boolean;
  language?: string;
  imageUrl: string;
  additionalImages?: string[];
  priceVariations?: ProductPriceVariation[];
  sameVariationPrice?: boolean;
  productCards?: ProductIndividualCardItem[];
  hasPlaymatOption?: boolean;
  playmatImageUrl?: string;
  // Se for carta avulsa ou coleção vinculada a cartas do catálogo
  cardId?: string;
  cardName?: string;
  cardFaction?: string;
  cardRarity?: string;
  includedCards?: MarketplaceCardEntry[];
  totalCardsCount?: number;
  deckCode?: string;
  collectionName?: string;
  // Dados do vendedor (negociação e entrega direta entre os jogadores)
  sellerId: string;
  sellerName: string;
  sellerEmail: string;
  sellerAvatar?: string;
  sellerWhatsapp: string;
  sellerCity?: string;
  sellerState?: string;
  sellerCep?: string;
  sellerExternalLink?: string; // Link opcional (Mercado Livre, Shopee, OLX, MYP Cards, Discord, etc.)
  deliveryNotes?: string;      // Como o vendedor combina o envio (ex: Carta Registrada, Correios, Em mãos)
  status: 'active' | 'sold' | 'paused';
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceSellerReview {
  id: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  buyerEmail?: string;
  buyerAvatar?: string;
  listingId?: string;
  listingTitle?: string;
  rating: number; // 1 a 5 estrelas
  comment: string;
  recommendSeller: boolean;
  createdAt: string;
}

export interface ShippingOption {
  id:
    | 'pac'
    | 'sedex'
    | 'mini'
    | 'jadlog_package'
    | 'jadlog_com'
    | 'loggi_express'
    | 'free'
    | 'uberlandia_pickup';
  name: string;
  company: string;
  price: number;
  estimatedDays: string;
  description?: string;
}

export interface StoreCoupon {
  code: string;
  discountPercent?: number;
  discountFixed?: number;
  minOrderValue?: number;
  isActive: boolean;
  expiresAt?: string;
  usageCount?: number;
  createdAt?: string;
}

export interface CollaboratorProfile {
  uid?: string;
  email: string;
  displayName: string;
  roleTitle: string;
  canEditLore: boolean;
  canEditCardLore: boolean;
  canManageTournaments?: boolean;
  createdAt: string;
  createdBy?: string;
}

export interface OfficialJudgeProfile {
  uid?: string;
  email: string;
  displayName: string;
  roleTitle: string;
  createdAt: string;
  createdBy?: string;
}

export interface RegionalShippingRate {
  pacBase: number;
  sedexBase: number;
  pacDays: string;
  sedexDays: string;
  jadlogPackageBase?: number;
  jadlogPackageDays?: string;
  jadlogComBase?: number;
  jadlogComDays?: string;
  loggiExpressBase?: number;
  loggiExpressDays?: string;
  extraPerKg: number;
}

export interface SupplierOriginAddress {
  id: string;
  name: string;
  contactOrCompany?: string;
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  isDefault?: boolean;
}

export interface StoreSettings {
  originCep: string;
  originName?: string;
  originStreet?: string;
  originNumber?: string;
  originComplement?: string;
  originNeighborhood?: string;
  originCity?: string;
  originState?: string;
  supplierOrigins?: SupplierOriginAddress[];
  freeShippingThreshold: number;
  handlingDays: number;
  enableMiniEnvios: boolean;
  miniEnviosPrice: number;
  miniEnviosDays: string;
  enableJadlog?: boolean;
  enableLoggi?: boolean;
  regionalRates: {
    SE: RegionalShippingRate;
    S: RegionalShippingRate;
    CO: RegionalShippingRate;
    NE: RegionalShippingRate;
    N: RegionalShippingRate;
  };
  coupons: StoreCoupon[];
  whatsappSupport: string;
  whatsappNotifyPhone?: string;
  whatsappCallmebotApiKey?: string;
  whatsappWebhookUrl?: string;
  storeNotice?: string;
}

export interface StoreOrderAddress {
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

export type OrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'pre_order_reserved'
  | 'preparing_shipment'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'in_process';

export interface StoreOrder {
  id: string;
  userId?: string;
  userEmail: string;
  customerName: string;
  customerCpf: string;
  customerPhone: string;
  shippingAddress: StoreOrderAddress;
  items: CartItem[];
  subtotal: number;
  shippingMethodId: string;
  shippingMethodName: string;
  shippingCost: number;
  shippingEstimatedDays: string;
  couponCode?: string;
  discountAmount: number;
  totalAmount: number;
  hasPreOrderItems: boolean;
  preOrderReleaseNotes?: string;
  // Comissões do Mercado de Usuários (10% site / 90% vendedor)
  hasCommunityItems?: boolean;
  platformCommissionTotal?: number; // Total retido pelo site (10% dos itens de jogadores)
  sellerPayoutTotal?: number;       // Total líquido a repassar aos vendedores (90%)
  sellerPayoutStatus?: 'not_applicable' | 'pending_payout' | 'paid_out';
  paymentMethod: 'pix' | 'checkout_pro';
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  mpPaymentId?: string;
  mpPreferenceId?: string;
  mpInitPoint?: string;
  mpPixQrCode?: string;
  mpPixQrCodeBase64?: string;
  mpPixTicketUrl?: string;
  trackingCode?: string;
  trackingCarrier?: string;
  customerNotes?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  shippedAt?: string;
  raffleTicketsEarned?: number;
  unlockedBonusesSummary?: string[];
}

export interface FeaturedRareCardItem {
  id: string;
  source: 'catalog' | 'custom';
  cardCode?: string;
  name: string;
  collection: string;
  rarity: string;
  type?: string;
  imageUrl: string;
  description?: string;
  badge?: string;
}

export interface FeaturedRareCardsConfig {
  isEnabled?: boolean;
  title?: string; // Default: "Cartas Raras da Coleção Atual"
  collectionName?: string; // Ex: "Coleção Atual"
  subtitle?: string;
  frequencyMode?: 'high_interleaved' | 'medium_interleaved' | 'per_card_interleaved' | 'once_first';
  cards: FeaturedRareCardItem[];
}

export interface RaffleOrderTicketOverride {
  orderId: string;
  included: boolean;
  customTickets?: number;
  note?: string;
  activatedAt?: string;
}

export interface RaffleManualParticipant {
  id: string;
  name: string;
  contact?: string;
  tickets: number;
  note?: string;
  createdAt: string;
}

export interface RaffleDrawResult {
  id: string;
  drawnAt: string;
  prizeName: string;
  prizeImageUrl?: string;
  winnerName: string;
  winnerContact?: string;
  winnerSource: 'order' | 'manual' | 'test';
  sourceOrderId?: string;
  winningTicketNumber: number;
  winnerTotalTickets: number;
  totalTicketsInPool: number;
  totalParticipantsInPool: number;
  isTestDraw: boolean;
}

export interface RafflePublicConfig {
  isEnabled: boolean;
  showInHomeCarousel: boolean;
  title: string;
  subtitle: string;
  prizeName: string;
  prizeDescription: string;
  prizeImageUrl: string;
  drawDate: string; // YYYY-MM-DD (ex: '2027-01-09')
  drawTime?: string; // ex: '20:00'
  eligibleProductIds: string[];
  eligibleProductsInitialized?: boolean;
  totalTicketsActive?: number;
  totalParticipantsActive?: number;
  lastOfficialWinner?: {
    winnerName: string;
    winningTicketNumber: number;
    totalTicketsInPool: number;
    drawnAt: string;
    prizeName: string;
  } | null;
  updatedAt?: string;
}

export interface RaffleAdminData {
  orderTicketOverrides: Record<string, RaffleOrderTicketOverride>;
  manualParticipants: RaffleManualParticipant[];
  officialDraws: RaffleDrawResult[];
  updatedAt?: string;
}



