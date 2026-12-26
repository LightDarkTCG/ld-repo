import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ShoppingCart,
  Package,
  Truck,
  QrCode,
  CreditCard,
  Check,
  Copy,
  Plus,
  Minus,
  Trash2,
  Sparkles,
  Calendar,
  ExternalLink,
  Search,
  RefreshCw,
  ShieldCheck,
  MapPin,
  Tag,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  Settings,
  Layers,
  Flame,
  Percent,
  Box,
  SlidersHorizontal,
  User as UserIcon,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Share2,
  Ticket,
  Gift
} from 'lucide-react';
import {
  CardData,
  CartItem,
  ExclusiveProduct,
  MarketplaceListing,
  RafflePublicConfig,
  ShippingOption,
  StoreOrder,
  StoreProductCategory,
  StoreSettings
} from '../types';
import {
  computeTicketsForCartItems,
  findCatalogProductForCartItem,
  formatRaffleDateBR,
  getCartItemRaffleUnitsPerTicket,
  getProductRaffleUnitsPerTicket,
  getRaffleTicketRuleLabel,
  isCartItemEligibleForRaffle,
  isProductEligibleForRaffle
} from '../raffleService';
import {
  addToCart,
  applyProgressivePricingToCart,
  buildUberlandiaPickupOption,
  calculateShippingOptions,
  clearCart,
  computeTierEffectiveUnitPrice,
  convertMarketplaceListingToOfficialProduct,
  createStoreOrder,
  DEFAULT_STORE_SETTINGS,
  evaluateProductQuantityBonuses,
  fetchStoreSettings,
  formatBRL,
  formatCep,
  formatCpf,
  formatPhone,
  formatTierRewardLabel,
  generateCheckoutPreferenceForOrder,
  generateOrderId,
  generatePixForOrder,
  getCartItems,
  getOfficialProductShareUrl,
  getStoreOrderById,
  isCouponExpired,
  formatCouponExpiry,
  isProductEligibleForUberlandiaPickup,
  isUberlandiaCep,
  isValidCpf,
  lookupCepAddress,
  parseBRLPrice,
  subscribeMarketplaceListings,
  syncOrderPaymentStatus,
  tierHasPriceRule,
  UBERLANDIA_PICKUP_OPTION_ID,
  updateCartItemQuantity
} from '../storeService';
import { CommunityMarketplaceView } from './CommunityMarketplaceView';
import { CustomerOrdersArea } from './CustomerOrdersArea';

export type StoreCategoryFilter = 'all' | StoreProductCategory;

export const STORE_CATEGORIES: {
  id: StoreCategoryFilter;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'all',
    label: 'Todos os Produtos',
    shortLabel: 'Todos',
    description: 'Catálogo completo de produtos físicos oficiais Light Dark TCG'
  },
  {
    id: 'decks',
    label: 'Decks',
    shortLabel: 'Decks',
    description: 'Decks estruturais e temáticos prontos para jogar'
  },
  {
    id: 'cartas_avulsas',
    label: 'Cartas Avulsas',
    shortLabel: 'Cartas Avulsas',
    description: 'Singles, cartas promocionais, foils e tiragens especiais'
  },
  {
    id: 'playmats',
    label: 'Playmats',
    shortLabel: 'Playmats',
    description: 'Tapetes de duelo oficiais com zonas demarcadas e arte exclusiva'
  },
  {
    id: 'promocoes',
    label: 'Promoções',
    shortLabel: 'Promoções',
    description: 'Ofertas com descontos especiais por tempo limitado'
  },
  {
    id: 'pre_venda',
    label: 'Pré-venda',
    shortLabel: 'Pré-venda',
    description: 'Lotes antecipados com reserva garantida e bônus exclusivos'
  },
  {
    id: 'kits',
    label: 'Kits',
    shortLabel: 'Kits',
    description: 'Combos de duelista, booster boxes, sleeves e kits completos'
  }
];

export function matchesStoreCategory(prod: ExclusiveProduct, filter: StoreCategoryFilter): boolean {
  if (filter === 'all') return true;

  const explicit = (prod.storeCategory || '').toLowerCase().trim();
  const catText = `${prod.category || ''} ${prod.title || ''} ${prod.badge || ''} ${prod.description || ''}`.toLowerCase();

  const isPreOrderProduct =
    prod.isPreOrder === false && explicit !== 'pre_venda'
      ? false
      : Boolean(prod.isPreOrder || explicit === 'pre_venda');

  const rawPrice = parseBRLPrice(prod.price || '0');
  const rawOriginal = parseBRLPrice(prod.originalPrice || '0');
  const isPromoProduct = Boolean(
    prod.isPromotion ||
      explicit === 'promocoes' ||
      (rawOriginal > 0 && rawOriginal > rawPrice) ||
      catText.includes('promoção') ||
      catText.includes('promocao') ||
      catText.includes('oferta') ||
      catText.includes('desconto')
  );

  if (filter === 'pre_venda') return isPreOrderProduct;
  if (filter === 'promocoes') return isPromoProduct;

  if (explicit) {
    return explicit === filter;
  }

  // Fallback inteligente para produtos antigos sem storeCategory salvo
  switch (filter) {
    case 'decks':
      return catText.includes('deck') || Boolean(prod.cardCodes && prod.cardCodes.trim().length > 0);
    case 'cartas_avulsas':
      return (
        catText.includes('carta avulsa') ||
        catText.includes('cartas avulsas') ||
        catText.includes('single') ||
        catText.includes('avulsa')
      );
    case 'playmats':
      return catText.includes('playmat') || catText.includes('tapete') || catText.includes('campo');
    case 'kits':
      return (
        catText.includes('kit') ||
        catText.includes('combo') ||
        catText.includes('box') ||
        catText.includes('booster')
      );
    default:
      return false;
  }
}

export function getProductCategoryLabel(prod: ExclusiveProduct): string {
  const found = STORE_CATEGORIES.find((c) => c.id === prod.storeCategory);
  if (found && found.id !== 'all') return found.label;
  if (prod.category && prod.category.trim()) return prod.category;
  if (matchesStoreCategory(prod, 'playmats')) return 'Playmats';
  if (matchesStoreCategory(prod, 'kits')) return 'Kits';
  if (matchesStoreCategory(prod, 'cartas_avulsas')) return 'Cartas Avulsas';
  return 'Decks';
}

interface StoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ExclusiveProduct[];
  allCards?: CardData[];
  initialTab?: 'vitrine' | 'carrinho' | 'pedidos';
  initialOrderId?: string | null;
  initialListingId?: string | null;
  initialVariationIdx?: number;
  user?: any;
  isAdmin?: boolean;
  onOpenProductDetail?: (product: ExclusiveProduct, variationIndex?: number) => void;
  onOpenAdminStore?: () => void;
  onOpenAdminRaffle?: () => void;
  onOpenAuth?: () => void;
  onOpenUserOrders?: () => void;
  raffleConfig?: RafflePublicConfig;
}

export const StoreModal: React.FC<StoreModalProps> = ({
  isOpen,
  onClose,
  products,
  allCards = [],
  initialTab = 'vitrine',
  initialOrderId,
  initialListingId,
  initialVariationIdx,
  user,
  isAdmin,
  onOpenProductDetail,
  onOpenAdminStore,
  onOpenAdminRaffle,
  onOpenAuth,
  onOpenUserOrders,
  raffleConfig
}) => {
  // Store Mode: Official Products vs Community Player Listings vs Customer Area
  const [marketSection, setMarketSection] = useState<'official' | 'community' | 'customer_area'>(() =>
    initialListingId ? 'community' : initialTab === 'pedidos' ? 'customer_area' : 'official'
  );
  const [communityListings, setCommunityListings] = useState<MarketplaceListing[]>([]);
  const [openSellTrigger, setOpenSellTrigger] = useState(0);

  useEffect(() => {
    if (initialListingId) {
      setMarketSection('community');
    } else if (initialTab === 'pedidos') {
      setMarketSection('customer_area');
    }
  }, [initialListingId, initialTab]);

  // Store Filter & Search States
  const [selectedCategory, setSelectedCategory] = useState<StoreCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name-asc'>('featured');
  const [onlyFreeShipping, setOnlyFreeShipping] = useState(false);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyRaffleEligible, setOnlyRaffleEligible] = useState(false);

  // Cart Drawer & Checkout Flow States
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [cartStep, setCartStep] = useState<'cart' | 'checkout' | 'payment'>('cart');

  const [cart, setCart] = useState<CartItem[]>(() => getCartItems());
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [selectedVariations, setSelectedVariations] = useState<Record<number, number>>({});
  const [selectedQuantities, setSelectedQuantities] = useState<Record<number, number>>({});
  const [bonusModalProductIdx, setBonusModalProductIdx] = useState<number | null>(null);
  const [addedFeedbackIdx, setAddedFeedbackIdx] = useState<number | null>(null);
  const [copiedLinkIdx, setCopiedLinkIdx] = useState<number | null>(null);

  // Shipping & Coupon State
  const [cep, setCep] = useState('');
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState('');
  const [selectedShippingId, setSelectedShippingId] = useState<string>('pac');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  const [couponMessage, setCouponMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Customer & Address Form State
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerCpf, setCustomerCpf] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'checkout_pro'>('pix');

  // Checkout Execution State
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [activeOrder, setActiveOrder] = useState<StoreOrder | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [isTopBarMinimized, setIsTopBarMinimized] = useState(false);

  useEffect(() => {
    if (isOpen) setIsTopBarMinimized(false);
  }, [isOpen]);

  // Sync user data into customer form
  useEffect(() => {
    if (user) {
      if (!customerName && user.displayName) setCustomerName(user.displayName);
      if (!customerEmail && user.email) setCustomerEmail(user.email);
    }
  }, [user]);

  // Listen to cart updates
  useEffect(() => {
    const syncCart = () => setCart(getCartItems());
    window.addEventListener('ld-cart-updated', syncCart);
    return () => window.removeEventListener('ld-cart-updated', syncCart);
  }, []);

  // Load Store Settings & initial state when store opens
  useEffect(() => {
    if (!isOpen) return;
    setCart(getCartItems());
    fetchStoreSettings().then(setStoreSettings);

    const unsubListings = subscribeMarketplaceListings((list) => {
      setCommunityListings(list);
      // Se a conta oficial estiver logada, qualquer anúncio de revenda criado por ela é automaticamente convertido em Produto Oficial
      if (isAdmin || user?.email?.toLowerCase() === 'viniciuspdiasuzumaki@gmail.com') {
        const adminResaleItems = list.filter(
          (item) => item.sellerEmail?.toLowerCase() === 'viniciuspdiasuzumaki@gmail.com'
        );
        adminResaleItems.forEach((item) => {
          convertMarketplaceListingToOfficialProduct(item).catch((e) =>
            console.warn('Auto-conversão para Produto Oficial:', e)
          );
        });
      }
    });

    if (initialOrderId) {
      getStoreOrderById(initialOrderId).then((ord) => {
        if (ord) {
          syncOrderPaymentStatus(ord).then((synced) => {
            setActiveOrder(synced);
            setCartStep('payment');
            setIsCartDrawerOpen(true);
          });
        }
      });
    } else if (initialTab === 'carrinho') {
      setCartStep('cart');
      setIsCartDrawerOpen(true);
    } else {
      setIsCartDrawerOpen(false);
      setCartStep('cart');
    }

    return () => {
      unsubListings();
    };
  }, [isOpen, initialTab, initialOrderId]);

  // Poll payment status automatically when on 'payment' step and order is pending
  useEffect(() => {
    if (!isOpen || !isCartDrawerOpen || cartStep !== 'payment' || !activeOrder) return;
    if (activeOrder.paymentStatus === 'approved') return;

    const interval = setInterval(async () => {
      const updated = await syncOrderPaymentStatus(activeOrder);
      if (updated.paymentStatus !== activeOrder.paymentStatus) {
        setActiveOrder(updated);
      }
    }, 4500);

    return () => clearInterval(interval);
  }, [isOpen, isCartDrawerOpen, cartStep, activeOrder]);

  const activeProducts = useMemo(() => {
    return (products || []).filter((p) => p && p.isActive !== false && !p.isHiddenFromStore);
  }, [products]);

  const hiddenProductsCount = useMemo(() => {
    return (products || []).filter((p) => p && (p.isActive === false || p.isHiddenFromStore)).length;
  }, [products]);

  // Category counts for badges
  const categoryCounts = useMemo(() => {
    const counts: Record<StoreCategoryFilter, number> = {
      all: activeProducts.length,
      decks: 0,
      cartas_avulsas: 0,
      playmats: 0,
      promocoes: 0,
      pre_venda: 0,
      kits: 0
    };
    for (const p of activeProducts) {
      if (matchesStoreCategory(p, 'decks')) counts.decks++;
      if (matchesStoreCategory(p, 'cartas_avulsas')) counts.cartas_avulsas++;
      if (matchesStoreCategory(p, 'playmats')) counts.playmats++;
      if (matchesStoreCategory(p, 'promocoes')) counts.promocoes++;
      if (matchesStoreCategory(p, 'pre_venda')) counts.pre_venda++;
      if (matchesStoreCategory(p, 'kits')) counts.kits++;
    }
    return counts;
  }, [activeProducts]);

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    const list = activeProducts
      .map((prod, originalIdx) => ({ prod, originalIdx }))
      .filter(({ prod }) => {
        if (!matchesStoreCategory(prod, selectedCategory)) return false;

        if (onlyFreeShipping && !prod.freeShipping) return false;

        if (onlyInStock) {
          const outOfStock = prod.stock !== undefined && prod.stock === 0;
          if (outOfStock) return false;
        }

        if (onlyRaffleEligible && !isProductEligibleForRaffle(prod, raffleConfig, products)) {
          return false;
        }

        if (q) {
          const hay = `${prod.title || ''} ${prod.description || ''} ${prod.badge || ''} ${prod.category || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      });

    list.sort((a, b) => {
      const priceA = parseBRLPrice(a.prod.priceVariations?.[0]?.price || a.prod.price || '89,90');
      const priceB = parseBRLPrice(b.prod.priceVariations?.[0]?.price || b.prod.price || '89,90');

      if (sortBy === 'price-asc') return priceA - priceB;
      if (sortBy === 'price-desc') return priceB - priceA;
      if (sortBy === 'name-asc') return (a.prod.title || '').localeCompare(b.prod.title || '');
      return a.originalIdx - b.originalIdx;
    });

    return list;
  }, [activeProducts, selectedCategory, searchQuery, sortBy, onlyFreeShipping, onlyInStock, onlyRaffleEligible, raffleConfig, products]);

  const pricedCart = useMemo(() => {
    return applyProgressivePricingToCart(cart, products);
  }, [cart, products]);

  const progressiveSavingsTotal = useMemo(() => {
    return Number(
      pricedCart
        .reduce((acc, item) => {
          const base = Number(item.baseUnitPrice || item.unitPrice || 0);
          return base > item.unitPrice ? acc + (base - item.unitPrice) * item.quantity : acc;
        }, 0)
        .toFixed(2)
    );
  }, [pricedCart]);

  const subtotal = useMemo(() => {
    return pricedCart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  }, [pricedCart]);

  const totalItemsCount = useMemo(() => {
    return pricedCart.reduce((acc, item) => acc + item.quantity, 0);
  }, [pricedCart]);

  const isCartItemCurrentlyPreOrder = (item: CartItem): boolean => {
    const liveProd = activeProducts.find(
      (p) => (p.id && p.id === item.productId) || p.title === item.title
    );
    if (liveProd) {
      return matchesStoreCategory(liveProd, 'pre_venda');
    }
    return Boolean(item.isPreOrder);
  };

  const hasPreOrderItems = useMemo(() => {
    return pricedCart.some((item) => isCartItemCurrentlyPreOrder(item));
  }, [pricedCart, activeProducts]);

  const allCartItemsAllowUberlandiaPickup = useMemo(() => {
    return (
      pricedCart.length > 0 &&
      pricedCart.every((item) => item.allowUberlandiaPickup !== false)
    );
  }, [pricedCart]);

  const [preferUberlandiaPickup, setPreferUberlandiaPickup] = useState(false);

  const shippingOptions: ShippingOption[] = useMemo(() => {
    const clean = cep.replace(/\D/g, '');
    if (clean.length !== 8) {
      if (preferUberlandiaPickup && allCartItemsAllowUberlandiaPickup) {
        return [buildUberlandiaPickupOption()];
      }
      return [];
    }
    // Even if cart is empty, allow previewing shipping rates using a standard 250g item
    const itemsForCalc: CartItem[] =
      pricedCart.length > 0
        ? pricedCart
        : [
            {
              cartItemId: 'preview',
              productId: 'preview',
              title: 'Deck Padrão',
              unitPrice: 89.9,
              formattedPrice: 'R$ 89,90',
              quantity: 1,
              weightGrams: 250,
              allowUberlandiaPickup: true
            }
          ];
    const subForCalc = pricedCart.length > 0 ? subtotal : 89.9;
    return calculateShippingOptions(clean, stateUf, itemsForCalc, subForCalc, storeSettings, city);
  }, [
    cep,
    stateUf,
    city,
    pricedCart,
    subtotal,
    storeSettings,
    preferUberlandiaPickup,
    allCartItemsAllowUberlandiaPickup
  ]);

  useEffect(() => {
    if (shippingOptions.length > 0) {
      const exists = shippingOptions.some((o) => o.id === selectedShippingId);
      if (!exists) {
        setSelectedShippingId(shippingOptions[0].id);
      }
    }
  }, [shippingOptions, selectedShippingId]);

  const selectedShipping: ShippingOption | null = useMemo(() => {
    return shippingOptions.find((o) => o.id === selectedShippingId) || shippingOptions[0] || null;
  }, [shippingOptions, selectedShippingId]);

  const isUberlandiaPickupSelected = selectedShipping?.id === UBERLANDIA_PICKUP_OPTION_ID;

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    const found = (storeSettings.coupons || []).find(
      (c) => c.isActive && c.code.toUpperCase() === appliedCoupon.toUpperCase()
    );
    if (!found || isCouponExpired(found)) return 0;
    if (found.minOrderValue && subtotal < found.minOrderValue) return 0;
    if (found.discountPercent && found.discountPercent > 0) {
      return Number(((subtotal * found.discountPercent) / 100).toFixed(2));
    }
    if (found.discountFixed && found.discountFixed > 0) {
      return Math.min(subtotal, Number(found.discountFixed.toFixed(2)));
    }
    return 0;
  }, [appliedCoupon, subtotal, storeSettings.coupons]);

  const shippingCost = selectedShipping ? selectedShipping.price : 0;
  const totalAmount = Math.max(0.5, Number((subtotal - discountAmount + shippingCost).toFixed(2)));

  const handleCepChange = async (rawVal: string) => {
    const formatted = formatCep(rawVal);
    setCep(formatted);
    setCepError('');

    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 8) {
      if (!isUberlandiaCep(digits)) {
        setPreferUberlandiaPickup(false);
      }
      setCepLoading(true);
      try {
        const addr = await lookupCepAddress(digits);
        if (addr.street) setStreet(addr.street);
        if (addr.neighborhood) setNeighborhood(addr.neighborhood);
        if (addr.city) setCity(addr.city);
        if (addr.state) setStateUf(addr.state);
      } catch (err: any) {
        setCepError(err.message || 'Não foi possível buscar o endereço pelo CEP.');
      } finally {
        setCepLoading(false);
      }
    }
  };

  const handleApplyCoupon = () => {
    setCouponMessage(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) return;

    const found = (storeSettings.coupons || []).find(
      (c) => c.isActive && c.code.toUpperCase() === code
    );
    if (!found) {
      setCouponMessage({ type: 'err', text: 'Cupom inválido ou inativo.' });
      return;
    }
    if (isCouponExpired(found)) {
      setCouponMessage({
        type: 'err',
        text: `Este cupom expirou em ${formatCouponExpiry(found.expiresAt)}.`
      });
      return;
    }
    if (found.minOrderValue && subtotal < found.minOrderValue) {
      setCouponMessage({
        type: 'err',
        text: `Este cupom exige pedido mínimo de ${formatBRL(found.minOrderValue)}.`
      });
      return;
    }

    setAppliedCoupon(found.code.toUpperCase());
    setCouponMessage({
      type: 'ok',
      text: `Cupom ${found.code.toUpperCase()} aplicado com sucesso!${
        found.expiresAt ? ` (Válido até ${formatCouponExpiry(found.expiresAt)})` : ''
      }`
    });
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');

    if (cart.length === 0) {
      setCheckoutError('Seu carrinho está vazio.');
      return;
    }
    if (!customerName.trim() || customerName.trim().split(/\s+/).length < 2) {
      setCheckoutError('Por favor, informe seu Nome e Sobrenome completos.');
      return;
    }
    if (!customerEmail.trim() || !customerEmail.includes('@')) {
      setCheckoutError('Por favor, informe um e-mail válido para receber o comprovante e rastreio.');
      return;
    }
    if (!isValidCpf(customerCpf)) {
      setCheckoutError('Por favor, informe um CPF válido (11 dígitos) para emissão do pagamento e envio.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 10) {
      setCheckoutError('Por favor, informe seu WhatsApp/Telefone com DDD.');
      return;
    }
    if (!selectedShipping) {
      setCheckoutError('Selecione uma modalidade de frete ou retirada em Uberlândia.');
      return;
    }
    const cleanCheckoutCep = cep.replace(/\D/g, '');
    if (isUberlandiaPickupSelected) {
      if (!allCartItemsAllowUberlandiaPickup) {
        setCheckoutError('Um ou mais itens do carrinho não possuem retirada presencial em Uberlândia.');
        return;
      }
      if (cleanCheckoutCep.length > 0 && (cleanCheckoutCep.length !== 8 || !isUberlandiaCep(cleanCheckoutCep))) {
        setCheckoutError(
          'A opção "Retirar com o Vendedor" está disponível SOMENTE em Uberlândia - MG. Informe um CEP de Uberlândia ou volte e selecione um frete.'
        );
        return;
      }
    } else if (
      cleanCheckoutCep.length !== 8 ||
      !street.trim() ||
      !number.trim() ||
      !city.trim() ||
      !stateUf.trim()
    ) {
      setCheckoutError('Preencha o CEP e o endereço completo de entrega (Rua, Número, Cidade e UF).');
      return;
    }

    setIsSubmittingOrder(true);
    try {
      const orderId = generateOrderId();
      const nowIso = new Date().toISOString();
      const productTotalQtyMap = new Map<string, number>();
      pricedCart.forEach((ci) => {
        const matched = findCatalogProductForCartItem(ci, products);
        const key = matched?.id || ci.productId || ci.title;
        productTotalQtyMap.set(key, (productTotalQtyMap.get(key) || 0) + (ci.quantity || 1));
      });

      const unlockedBonusesSet = new Set<string>();
      const normalizedCartItems: CartItem[] = pricedCart.map((item) => {
        const matchedProd = findCatalogProductForCartItem(item, products);
        const unitsPerTicket = getCartItemRaffleUnitsPerTicket(item, products);
        const groupKey = matchedProd?.id || item.productId || item.title;
        const totalGroupQty = productTotalQtyMap.get(groupKey) || item.quantity;
        const bonusEval = evaluateProductQuantityBonuses(
          matchedProd,
          totalGroupQty,
          item.baseUnitPrice || item.unitPrice
        );
        const unlockedTitles = bonusEval.unlockedTiers.map(
          (t) => `${formatTierRewardLabel(t, item.baseUnitPrice || item.unitPrice)} (meta ${t.minQuantity}+ un.)`
        );
        unlockedTitles.forEach((txt) => unlockedBonusesSet.add(`${item.title}: ${txt}`));
        return {
          ...item,
          isPreOrder: isCartItemCurrentlyPreOrder(item),
          raffleUnitsPerTicket: unitsPerTicket > 1 ? unitsPerTicket : item.raffleUnitsPerTicket,
          unlockedBonuses: unlockedTitles.length > 0 ? unlockedTitles : undefined
        };
      });
      const preOrderNotes = normalizedCartItems
        .filter((i) => i.isPreOrder && i.preOrderReleaseDate)
        .map((i) => `${i.title}: ${i.preOrderReleaseDate}`)
        .join(' | ');
      const unlockedBonusesSummary = Array.from(unlockedBonusesSet);

      const newOrder: StoreOrder = {
        id: orderId,
        userId: user?.uid || undefined,
        userEmail: customerEmail.trim(),
        customerName: customerName.trim(),
        customerCpf: customerCpf.replace(/\D/g, ''),
        customerPhone: customerPhone.trim(),
        shippingAddress: isUberlandiaPickupSelected
          ? {
              cep: cleanCheckoutCep || '38400000',
              street: street.trim() || 'Retirar com o Vendedor (Somente em Uberlândia)',
              number: number.trim() || 'S/N',
              complement: complement.trim() || undefined,
              neighborhood: neighborhood.trim() || 'Uberlândia',
              city: 'Uberlândia',
              state: 'MG'
            }
          : {
              cep: cleanCheckoutCep,
              street: street.trim(),
              number: number.trim(),
              complement: complement.trim() || undefined,
              neighborhood: neighborhood.trim(),
              city: city.trim(),
              state: stateUf.trim().toUpperCase()
            },
        items: normalizedCartItems,
        subtotal: Number(subtotal.toFixed(2)),
        shippingMethodId: selectedShipping.id,
        shippingMethodName: selectedShipping.name,
        shippingCost: Number(shippingCost.toFixed(2)),
        shippingEstimatedDays: selectedShipping.estimatedDays,
        couponCode: appliedCoupon || undefined,
        discountAmount: Number(discountAmount.toFixed(2)),
        totalAmount,
        hasPreOrderItems,
        preOrderReleaseNotes: preOrderNotes || undefined,
        paymentMethod,
        paymentStatus: 'pending',
        orderStatus: 'awaiting_payment',
        customerNotes: customerNotes.trim() || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
        raffleTicketsEarned: computeTicketsForCartItems(normalizedCartItems, raffleConfig, products),
        unlockedBonusesSummary: unlockedBonusesSummary.length > 0 ? unlockedBonusesSummary : undefined
      };

      await createStoreOrder(newOrder);

      if (paymentMethod === 'pix') {
        const pixData = await generatePixForOrder(newOrder);
        const updatedOrder: StoreOrder = {
          ...newOrder,
          mpPaymentId: pixData.paymentId,
          mpPixQrCode: pixData.qrCode,
          mpPixQrCodeBase64: pixData.qrCodeBase64,
          mpPixTicketUrl: pixData.ticketUrl,
          paymentStatus: pixData.status || 'pending'
        };
        setActiveOrder(updatedOrder);
        clearCart();
        setCartStep('payment');
      } else {
        const prefData = await generateCheckoutPreferenceForOrder(newOrder);
        const updatedOrder: StoreOrder = {
          ...newOrder,
          mpPreferenceId: prefData.preferenceId,
          mpInitPoint: prefData.initPoint
        };
        setActiveOrder(updatedOrder);
        clearCart();
        setCartStep('payment');
      }
    } catch (err: any) {
      console.error('Erro ao processar checkout:', err);
      setCheckoutError(err.message || 'Erro ao iniciar pagamento no Mercado Pago.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const handleSwitchOrderToCheckoutPro = async () => {
    if (!activeOrder) return;
    setIsCheckingPayment(true);
    setCheckoutError('');
    try {
      const pref = await generateCheckoutPreferenceForOrder(activeOrder);
      const updated = {
        ...activeOrder,
        paymentMethod: 'checkout_pro' as const,
        mpPreferenceId: pref.preferenceId,
        mpInitPoint: pref.initPoint
      };
      setActiveOrder(updated);
    } catch (err: any) {
      setCheckoutError(err.message || 'Erro ao gerar link de cartão.');
    } finally {
      setIsCheckingPayment(false);
    }
  };

  const handleSwitchOrderToPix = async () => {
    if (!activeOrder) return;
    setIsCheckingPayment(true);
    setCheckoutError('');
    try {
      const pix = await generatePixForOrder(activeOrder);
      const updated = {
        ...activeOrder,
        paymentMethod: 'pix' as const,
        mpPaymentId: pix.paymentId,
        mpPixQrCode: pix.qrCode,
        mpPixQrCodeBase64: pix.qrCodeBase64,
        mpPixTicketUrl: pix.ticketUrl
      };
      setActiveOrder(updated);
    } catch (err: any) {
      setCheckoutError(err.message || 'Erro ao gerar QR Code PIX.');
    } finally {
      setIsCheckingPayment(false);
    }
  };

  const handleManualVerifyPayment = async (orderToCheck: StoreOrder) => {
    setIsCheckingPayment(true);
    try {
      const synced = await syncOrderPaymentStatus(orderToCheck);
      if (activeOrder && activeOrder.id === synced.id) {
        setActiveOrder(synced);
      }
    } finally {
      setIsCheckingPayment(false);
    }
  };

  const getCategoryIcon = (catId: StoreCategoryFilter, size = 15) => {
    switch (catId) {
      case 'decks':
        return <Layers size={size} />;
      case 'cartas_avulsas':
        return <Sparkles size={size} />;
      case 'playmats':
        return <Package size={size} />;
      case 'promocoes':
        return <Percent size={size} />;
      case 'pre_venda':
        return <Calendar size={size} />;
      case 'kits':
        return <Box size={size} />;
      default:
        return <Flame size={size} />;
    }
  };

  if (!isOpen) return null;

  const freeShippingRemaining =
    storeSettings.freeShippingThreshold > 0
      ? Math.max(0, storeSettings.freeShippingThreshold - subtotal)
      : 0;

  const activeCategoryMeta =
    STORE_CATEGORIES.find((c) => c.id === selectedCategory) || STORE_CATEGORIES[0];

  return (
    <div data-tour-id="tour-store-main" className="fixed inset-0 z-[70] bg-[#0a0a0c] text-[#e6decb] flex flex-col overflow-hidden animate-in fade-in duration-200">
      {isTopBarMinimized ? (
        <div className="bg-[#0d0a12]/95 border-b border-[#c8a252]/30 px-3 py-1 flex items-center justify-center shrink-0 relative z-30 shadow-md">
          <button
            type="button"
            onClick={() => setIsTopBarMinimized(false)}
            className="arena-btn px-4 py-0.5 bg-[#15111b] hover:bg-[#1e1826] border border-[#c8a252]/45 text-[#e8c367] hover:text-[#fdf4df] transition flex items-center gap-1.5 text-[10px] font-cinzel font-bold uppercase tracking-wider shadow cursor-pointer rounded-[2px]"
            title="Expandir barra superior do Mercado"
          >
            <ChevronDown size={15} className="text-[#e8c367]" />
          </button>
        </div>
      ) : (
        <>
          {/* ================= TOP ANNOUNCEMENT BAR ================= */}
          {storeSettings.freeShippingThreshold > 0 && (
            <div className="bg-[#09070d]/95 border-b border-[#c8a252]/18 px-4 sm:px-8 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs shrink-0">
              <div className="flex items-center gap-2 text-[#cfc3ab]">
                <ShieldCheck size={14} className="text-[#69c293] shrink-0" />
                <span className="truncate">
                  {storeSettings.storeNotice ||
                    'Mercado Light Dark TCG · Produtos Oficiais & Cartas/Coleções de Jogadores · Pagamento seguro via Mercado Pago'}
                </span>
              </div>
              <div className="font-mono text-xs shrink-0">
                {subtotal === 0 ? (
                  <span className="text-[#e8c367]">
                    Frete Grátis em compras acima de{' '}
                    <strong>{formatBRL(storeSettings.freeShippingThreshold)}</strong>
                  </span>
                ) : freeShippingRemaining > 0 ? (
                  <span className="text-[#e8c367]">
                    Faltam <strong className="tabular-nums">{formatBRL(freeShippingRemaining)}</strong> para{' '}
                    <strong>Frete Grátis</strong>!
                  </span>
                ) : (
                  <span className="text-[#78d9a6] font-bold">
                    ✓ Você desbloqueou Frete Grátis neste pedido!
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ================= MAIN STORE HEADER ================= */}
          <header className="bg-[#0d0a12]/96 border-b border-[#c8a252]/30 px-4 sm:px-8 py-3.5 shrink-0 shadow-[0_12px_32px_rgba(0,0,0,0.8)]">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 sm:gap-6">
              {/* Left: Back to Site + Store Brand */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="arena-btn px-3 py-2 bg-[#16121d] hover:bg-[#201929] text-[#e8d5a8] hover:text-[#fdf4df] border border-[#c8a252]/35 transition flex items-center gap-2 text-xs font-cinzel font-bold uppercase tracking-wider cursor-pointer rounded-[3px]"
                  title="Voltar para a página inicial"
                >
                  <ArrowLeft size={16} />
                  <span className="hidden sm:inline">Voltar ao Site</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <img
                    src="https://i.imgur.com/cDLxOtO.png"
                    alt="Light Dark TCG"
                    className="h-9 w-auto object-contain hidden sm:block drop-shadow-[0_2px_8px_rgba(200,162,82,0.28)]"
                  />
                  <div>
                    <span className="block text-[9px] font-cinzel uppercase tracking-[0.22em] text-[#c8a252]">
                      Acervo Oficial &amp; Intercâmbio
                    </span>
                    <h1 className="text-base sm:text-xl font-cinzel font-black text-[#f5ecda] tracking-wider leading-none mt-0.5">
                      MERCADO
                    </h1>
                  </div>
                </div>
              </div>

              {/* Center: Mode Switcher (Produtos Oficiais vs Cartas & Coleções de Usuários vs Área do Cliente) */}
              <div className="order-3 md:order-2 w-full md:w-auto flex flex-wrap items-center gap-1 bg-[#120e18] p-1 border border-[#c8a252]/28 rounded-[3px]">
                <button
                  type="button"
                  onClick={() => setMarketSection('official')}
                  className={`arena-btn px-3.5 py-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer rounded-[2px] ${
                    marketSection === 'official'
                      ? 'ld-forged-cta'
                      : 'text-[#d5c8b0] hover:text-[#fdf4df] hover:bg-[#1e1726]'
                  }`}
                >
                  <Package size={15} />
                  <span>Produtos Oficiais ({activeProducts.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMarketSection('community')}
                  className={`arena-btn px-3.5 py-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer rounded-[2px] ${
                    marketSection === 'community'
                      ? 'bg-[#1e5c42] text-[#f5ecda] border border-[#69c293]/55 shadow-md'
                      : 'text-[#9bd5b6] hover:text-[#fdf4df] hover:bg-[#173629]/50'
                  }`}
                >
                  <Sparkles size={15} />
                  <span>
                    Cartas &amp; Coleções (
                    {communityListings.filter((l) => l.status === 'active' && l.stockQuantity > 0).length}
                    )
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMarketSection('customer_area')}
                  className={`arena-btn px-3.5 py-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer rounded-[2px] ${
                    marketSection === 'customer_area'
                      ? 'bg-[#2a2117] text-[#f5e3b8] border border-[#e8c367]/60 shadow-md'
                      : 'text-[#cfc3ab] hover:text-[#fdf4df] hover:bg-[#1e1726]'
                  }`}
                  title="Acompanhar minhas compras, etapas de separação e códigos de rastreio"
                >
                  <Truck size={15} />
                  <span>Minhas Compras</span>
                </button>
              </div>

              {/* Right: Sell Button (only for non-admin community players), Admin Button & Cart Icon */}
              <div className="order-2 md:order-3 flex items-center gap-2">
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMarketSection('community');
                      setOpenSellTrigger((prev) => prev + 1);
                    }}
                    className="arena-btn px-3 py-2.5 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer bg-[#143024]/80 hover:bg-[#1b4030] text-[#9be0bc] border border-[#4fa379]/45 rounded-[3px]"
                    title="Vender suas cartas avulsas, deck por código ou coleções no Mercado"
                  >
                    <Plus size={14} />
                    <span className="hidden sm:inline">Vender Cartas / Coleção</span>
                  </button>
                )}

                {isAdmin && onOpenAdminRaffle && (
                  <button
                    type="button"
                    onClick={onOpenAdminRaffle}
                    className="arena-btn px-3 py-2.5 text-xs font-cinzel font-bold uppercase tracking-wider bg-[#1d1712] hover:bg-[#2a2118] text-[#e8c367] border border-[#c8a252]/55 transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer rounded-[3px]"
                    title="Abrir Painel do Sorteio Oficial (09/01/2027)"
                  >
                    <Ticket size={14} className="text-[#e8c367]" />
                    <span className="hidden md:inline">Sorteio {formatRaffleDateBR(raffleConfig?.drawDate)}</span>
                  </button>
                )}

                {isAdmin && onOpenAdminStore && (
                  <button
                    type="button"
                    onClick={onOpenAdminStore}
                    className="arena-btn ld-forged-cta px-3.5 py-2.5 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer rounded-[3px]"
                    title="Abrir Gerenciar Produtos, Controle de Estoque, Pedidos e Frete (Fornecedores Terceiros)"
                  >
                    <Settings size={15} />
                    <span className="hidden sm:inline">Gerenciar Loja &amp; Frete</span>
                    {hiddenProductsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-[#0b090e] text-[#e8c367] text-[10px] font-black font-mono">
                        {hiddenProductsCount} oculto(s)
                      </span>
                    )}
                  </button>
                )}

                {/* Cart Icon Button */}
                <button
                  type="button"
                  onClick={() => {
                    setCartStep(activeOrder && cart.length === 0 ? 'payment' : 'cart');
                    setIsCartDrawerOpen(true);
                  }}
                  className="arena-btn relative p-2.5 bg-[#16121d] hover:bg-[#1f1929] border border-[#c8a252]/40 hover:border-[#e8c367]/70 transition flex items-center justify-center group cursor-pointer rounded-[3px]"
                  title="Abrir Carrinho e Calcular Frete"
                >
                  <ShoppingCart
                    size={20}
                    className="text-[#e8c367] group-hover:scale-105 transition-transform"
                  />
                  {totalItemsCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 bg-[#c8a252] text-[#140e07] text-[10px] font-black font-mono flex items-center justify-center tabular-nums shadow rounded-[2px]">
                      {totalItemsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsTopBarMinimized(true)}
                  className="arena-btn p-2.5 bg-[#16121d] hover:bg-[#1f1929] border border-[#c8a252]/28 text-[#b5a78e] hover:text-[#e8c367] transition flex items-center justify-center cursor-pointer rounded-[3px]"
                  title="Minimizar barra superior"
                >
                  <ChevronUp size={18} />
                </button>
              </div>
            </div>

            {/* ================= HORIZONTAL CATEGORY BAR (FOR OFFICIAL PRODUCTS) ================= */}
            {marketSection === 'official' && (
              <div className="max-w-7xl mx-auto mt-3 pt-2.5 border-t border-[#c8a252]/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {STORE_CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat.id;
                    const count = categoryCounts[cat.id];
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-3 py-1.5 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                          isSelected
                            ? 'text-[#f5e3b8] border-[#e8c367] bg-[#c8a252]/12'
                            : 'text-[#bcae94] hover:text-[#f5ecda] border-transparent hover:border-[#c8a252]/35'
                        }`}
                      >
                        {getCategoryIcon(cat.id, 14)}
                        <span>{cat.label}</span>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isSelected ? 'text-[#e8c367] font-black' : 'text-[#8c7e68]'
                          }`}
                        >
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    size={14}
                    className="text-[#c8a252]/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar produto oficial..."
                    className="w-full bg-[#0b090e] border border-[#c8a252]/30 focus:border-[#e8c367] pl-9 pr-8 py-1.5 text-xs text-[#f5ecda] placeholder-[#7e7260] outline-none transition rounded-[3px]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9b8d75] hover:text-[#f5ecda]"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </header>
        </>
      )}

      {/* ================= MAIN FULL-PAGE STORE BODY ================= */}
      <div
        className="flex-1 overflow-y-auto custom-scrollbar"
        onScroll={(e) => {
          if (e.currentTarget.scrollTop > 35 && !isTopBarMinimized) {
            setIsTopBarMinimized(true);
          }
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {marketSection === 'customer_area' ? (
            <CustomerOrdersArea
              user={user}
              onContinueShopping={() => setMarketSection('official')}
              onOpenOrderPayment={(orderId) => {
                getStoreOrderById(orderId).then((ord) => {
                  if (ord) {
                    syncOrderPaymentStatus(ord).then((synced) => {
                      setActiveOrder(synced);
                      setCartStep('payment');
                      setIsCartDrawerOpen(true);
                    });
                  }
                });
              }}
            />
          ) : marketSection === 'community' ? (
            <CommunityMarketplaceView
              listings={communityListings}
              allCards={allCards}
              user={user}
              isAdmin={isAdmin}
              initialListingId={initialListingId}
              initialVariationIdx={initialVariationIdx}
              openSellTrigger={openSellTrigger}
              onOfficialProductCreated={() => setMarketSection('official')}
              onOpenAuth={onOpenAuth}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT SIDEBAR: UNIFIED CARVED STONE RAIL (3 COLS ON DESKTOP) */}
            <aside className="lg:col-span-3 cyber-arcane-box-sm divide-y divide-[#c8a252]/18">
              {/* Categories Filter Section */}
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] font-cinzel font-bold uppercase tracking-[0.16em] text-[#e8c367] flex items-center gap-1.5">
                    <SlidersHorizontal size={13} className="text-[#c8a252]" />
                    <span>Categorias</span>
                  </h2>
                  {selectedCategory !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className="text-[11px] text-[#e8c367] hover:text-[#fdf4df] underline cursor-pointer"
                    >
                      Ver todas
                    </button>
                  )}
                </div>

                <div className="space-y-0.5">
                  {STORE_CATEGORIES.map((cat) => {
                    const isSel = selectedCategory === cat.id;
                    const count = categoryCounts[cat.id];
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`w-full px-2.5 py-2 rounded-[2px] text-xs font-semibold transition flex items-center justify-between cursor-pointer border-l-2 ${
                          isSel
                            ? 'bg-[#c8a252]/14 text-[#f5e3b8] border-[#e8c367]'
                            : 'text-[#cfc3ab] hover:bg-[#1a1522]/70 hover:text-[#f5ecda] border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {getCategoryIcon(cat.id, 14)}
                          <span>{cat.label}</span>
                        </span>
                        <span className="text-[11px] font-mono text-[#9d8f78] tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Refinements & Availability Filter */}
              <div className="p-4 space-y-2.5">
                <h3 className="text-[11px] font-cinzel font-bold uppercase tracking-[0.16em] text-[#e8c367]">
                  Filtros Rápidos
                </h3>

                <label className="flex items-center justify-between gap-2 text-xs text-[#d6cab5] cursor-pointer py-1">
                  <span>Apenas com Frete Grátis</span>
                  <input
                    type="checkbox"
                    checked={onlyFreeShipping}
                    onChange={(e) => setOnlyFreeShipping(e.target.checked)}
                    className="accent-[#c8a252] w-4 h-4 rounded-[2px]"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-[#d6cab5] cursor-pointer py-1">
                  <span>Apenas em Estoque</span>
                  <input
                    type="checkbox"
                    checked={onlyInStock}
                    onChange={(e) => setOnlyInStock(e.target.checked)}
                    className="accent-[#c8a252] w-4 h-4 rounded-[2px]"
                  />
                </label>

                {raffleConfig?.isEnabled !== false && (
                  <label className="flex items-center justify-between gap-2 text-xs text-[#e8c367] font-bold cursor-pointer py-1.5 border-t border-[#c8a252]/15 pt-2.5">
                    <span className="flex items-center gap-1.5">
                      <Ticket size={13} className="text-[#e8c367]" />
                      <span>Itens do Sorteio ({formatRaffleDateBR(raffleConfig?.drawDate)})</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={onlyRaffleEligible}
                      onChange={(e) => setOnlyRaffleEligible(e.target.checked)}
                      className="accent-[#e8c367] w-4 h-4 rounded-[2px]"
                    />
                  </label>
                )}
              </div>

              {/* Quick CEP Shipping Simulator in Sidebar */}
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-cinzel font-bold uppercase tracking-[0.16em] text-[#e8c367] flex items-center gap-1.5">
                    <Truck size={13} className="text-[#69c293]" />
                    <span>Simular Frete</span>
                  </h3>
                  {city && stateUf && (
                    <span className="text-[11px] text-[#78d9a6] font-semibold flex items-center gap-1">
                      <MapPin size={11} />
                      {city}/{stateUf}
                    </span>
                  )}
                </div>

                <div className="relative">
                  <input
                    type="text"
                    value={cep}
                    onChange={(e) => handleCepChange(e.target.value)}
                    placeholder="Digite seu CEP (00000-000)"
                    maxLength={9}
                    className="w-full bg-[#0b090e] border border-[#c8a252]/28 focus:border-[#e8c367] rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] font-mono outline-none"
                  />
                  {cepLoading && (
                    <RefreshCw
                      size={13}
                      className="animate-spin text-[#e8c367] absolute right-3 top-1/2 -translate-y-1/2"
                    />
                  )}
                </div>

                {cepError && <p className="text-[11px] text-[#e87c7c]">{cepError}</p>}

                {shippingOptions.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {shippingOptions.map((opt) => (
                      <div
                        key={opt.id}
                        className="flex items-center justify-between text-[11px] bg-[#0b090e]/85 border border-[#c8a252]/20 rounded-[2px] px-2.5 py-1.5"
                      >
                        <div>
                          <div className="font-bold text-[#f5ecda]">{opt.name}</div>
                          <div className="text-[10px] text-[#9c8e78]">{opt.estimatedDays}</div>
                        </div>
                        <span className="font-mono font-bold text-[#78d9a6] tabular-nums">
                          {opt.price === 0 ? 'GRÁTIS' : formatBRL(opt.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#a89b85] leading-relaxed">
                    Consulte prazos e valores via <strong>Correios</strong>, <strong>Jadlog</strong> e{' '}
                    <strong>Loggi</strong> informando seu CEP.
                  </p>
                )}
              </div>

              {/* Marketplaces Parceiros Section */}
              <div className="p-4 space-y-2">
                <h3 className="text-[11px] font-cinzel font-bold uppercase tracking-[0.16em] text-[#bcae94]">
                  Lojas Parceiras
                </h3>
                <a
                  href="https://mypcards.com/LightDarkCardGame"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-2 px-2.5 rounded-[2px] hover:bg-[#1a1522]/80 border-b border-[#c8a252]/12 transition text-xs group"
                >
                  <div>
                    <div className="font-bold text-[#f5ecda] group-hover:text-[#e8c367] transition-colors">MYP Cards</div>
                    <div className="text-[11px] text-[#9b8e78]">Cartas Avulsas &amp; Singles</div>
                  </div>
                  <ExternalLink size={13} className="text-[#9b8e78] group-hover:text-[#e8c367]" />
                </a>

                <a
                  href="https://lista.mercadolivre.com.br/_CustId_3408665465?item_id=MLB6798439252&category_id=MLB432989&seller_id=3408665465&client=recoview-selleritems&recos_listing=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-2 px-2.5 rounded-[2px] hover:bg-[#1a1522]/80 border-b border-[#c8a252]/12 transition text-xs group"
                >
                  <div>
                    <div className="font-bold text-[#e8c367]">Mercado Livre</div>
                    <div className="text-[11px] text-[#9b8e78]">Loja Oficial Parceira</div>
                  </div>
                  <ExternalLink size={13} className="text-[#9b8e78] group-hover:text-[#e8c367]" />
                </a>

                <a
                  href="https://shopee.com.br/lps_cards_store"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-2 px-2.5 rounded-[2px] hover:bg-[#1a1522]/80 transition text-xs group"
                >
                  <div>
                    <div className="font-bold text-[#e5a87a]">Shopee</div>
                    <div className="text-[11px] text-[#9b8e78]">LPS Cards Store</div>
                  </div>
                  <ExternalLink size={13} className="text-[#9b8e78] group-hover:text-[#e8c367]" />
                </a>
              </div>
            </aside>

            {/* RIGHT MAIN AREA: PRODUCT SHOWCASE GRID (9 COLS ON DESKTOP) */}
            <main className="lg:col-span-9 space-y-5">
              {/* Category Header & Sort Bar — Open Engraved Strip */}
              <div className="pb-4 border-b border-[#c8a252]/25 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#e8c367]">{getCategoryIcon(selectedCategory, 18)}</span>
                    <h2 className="text-xl sm:text-2xl font-cinzel font-black text-[#f5ecda] tracking-wide">
                      {activeCategoryMeta.label}
                    </h2>
                    <span className="text-xs font-mono text-[#c8a252] tabular-nums">
                      · {filteredProducts.length}{' '}
                      {filteredProducts.length === 1 ? 'item' : 'itens'}
                    </span>
                  </div>
                  <p className="text-xs text-[#b5a78e] mt-1 font-lore italic">{activeCategoryMeta.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-[#a89b85]">Ordenar:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="bg-[#120f17] border border-[#c8a252]/30 rounded-[3px] px-3 py-1.5 text-xs text-[#f5ecda] font-semibold outline-none focus:border-[#e8c367] cursor-pointer"
                  >
                    <option value="featured">Mais Relevantes</option>
                    <option value="price-asc">Menor Preço</option>
                    <option value="price-desc">Maior Preço</option>
                    <option value="name-asc">Nome (A - Z)</option>
                  </select>
                </div>
              </div>

              {/* Compact Official Raffle Banner in Store Vitrine */}
              {raffleConfig?.isEnabled !== false && (
                <div className="cyber-arcane-box-sm border-[#c8a252]/45 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[3px] bg-[#c8a252]/12 border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367] shrink-0">
                      <Ticket size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-cinzel uppercase tracking-[0.2em] text-[#e8c367] font-bold">
                        Sorteio Oficial · {formatRaffleDateBR(raffleConfig?.drawDate)}
                      </div>
                      <p className="text-xs sm:text-sm font-medium text-[#f0e5d1] truncate">
                        Produtos marcados com o selo dourado geram <span className="text-[#e8c367] font-bold">+1 ticket por unidade comprada</span>.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOnlyRaffleEligible((prev) => !prev)}
                      className={`arena-btn px-3.5 py-2 rounded-[3px] text-xs font-cinzel font-bold uppercase tracking-wider transition cursor-pointer border ${
                        onlyRaffleEligible
                          ? 'ld-forged-cta'
                          : 'bg-[#1c1610] hover:bg-[#292016] text-[#f0d592] border-[#c8a252]/45'
                      }`}
                    >
                      {onlyRaffleEligible ? 'Mostrando só Sorteio ✓' : 'Filtrar Participantes'}
                    </button>
                    {isAdmin && onOpenAdminRaffle && (
                      <button
                        type="button"
                        onClick={onOpenAdminRaffle}
                        className="arena-btn px-3 py-2 rounded-[3px] bg-[#16121d] hover:bg-[#211b2b] border border-[#c8a252]/30 text-[#e8c367] text-xs font-bold transition cursor-pointer"
                      >
                        Configurar
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Products Grid */}
              {filteredProducts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
                  {filteredProducts.map(({ prod, originalIdx: idx }) => {
                    const variations = Array.isArray(prod.priceVariations)
                      ? prod.priceVariations.filter((v) => v && v.name && v.name.trim() !== '')
                      : [];
                    const hasVars = variations.length > 0;
                    const defaultVarIdx = hasVars
                      ? Math.max(0, variations.findIndex((v) => v.isDefault))
                      : 0;
                    const activeVarIdx =
                      selectedVariations[idx] !== undefined
                        ? selectedVariations[idx]
                        : defaultVarIdx;
                    const chosenVar = hasVars ? variations[activeVarIdx] || variations[0] : null;

                    const rawPrice =
                      chosenVar && !prod.sameVariationPrice && chosenVar.price
                        ? chosenVar.price
                        : prod.price || chosenVar?.price || 'R$ 89,90';
                    const numericPrice = parseBRLPrice(rawPrice) || 89.9;
                    const numericOriginalPrice = prod.originalPrice
                      ? parseBRLPrice(prod.originalPrice)
                      : 0;
                    const hasDiscount = numericOriginalPrice > numericPrice;
                    const discountPct = hasDiscount
                      ? Math.round(
                          ((numericOriginalPrice - numericPrice) / numericOriginalPrice) * 100
                        )
                      : 0;

                    const currentStock =
                      chosenVar?.stock !== undefined ? chosenVar.stock : prod.stock;
                    const isOutOfStock = currentStock !== undefined && currentStock === 0;

                    const isPreOrder = matchesStoreCategory(prod, 'pre_venda');
                    const isPromo = matchesStoreCategory(prod, 'promocoes');

                    const medias =
                      prod.mediaList && prod.mediaList.length > 0
                        ? prod.mediaList
                        : prod.mediaUrl
                        ? [{ type: prod.mediaType || 'image', url: prod.mediaUrl }]
                        : [];
                    const coverMedia = chosenVar?.imageUrl?.trim()
                      ? { type: 'image' as const, url: chosenVar.imageUrl.trim() }
                      : medias[0];

                    const raffleUnitsPerTicket = getProductRaffleUnitsPerTicket(prod);
                    const isRaffleEligible =
                      raffleConfig?.isEnabled !== false &&
                      isProductEligibleForRaffle(prod, raffleConfig, products);
                    const hasBoosterBonus = Boolean(prod.enableBoosterPreSaleBonus);
                    const selectedQty = Math.max(
                      1,
                      Math.min(
                        currentStock && currentStock > 0 ? currentStock : 999,
                        selectedQuantities[idx] || 1
                      )
                    );
                    const bonusEval = evaluateProductQuantityBonuses(prod, selectedQty, numericPrice);
                    const effectiveCardUnitPrice =
                      hasBoosterBonus && bonusEval.effectiveUnitPrice > 0
                        ? bonusEval.effectiveUnitPrice
                        : numericPrice;
                    const previewTicketsForQty = isRaffleEligible
                      ? Math.floor(selectedQty / raffleUnitsPerTicket)
                      : 0;

                    return (
                      <div
                        key={idx}
                        className="cyber-arcane-box-sm h-full overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#e8c367]/65"
                      >
                        <div>
                          {/* Product Media */}
                          <div
                            onClick={() =>
                              onOpenProductDetail && onOpenProductDetail(prod, activeVarIdx)
                            }
                            className="relative aspect-[4/3] bg-[#08060b] overflow-hidden cursor-pointer group border-b border-[#c8a252]/18"
                          >
                            {coverMedia?.type === 'video' ? (
                              <video
                                src={coverMedia.url}
                                autoPlay
                                loop
                                muted
                                playsInline
                                controlsList="nodownload noplaybackrate"
                                disablePictureInPicture
                                disableRemotePlayback
                                draggable={false}
                                onContextMenu={(e) => e.preventDefault()}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : coverMedia?.url ? (
                              <img
                                src={coverMedia.url}
                                alt={prod.title}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                draggable={false}
                                onDragStart={(e) => e.preventDefault()}
                                onContextMenu={(e) => e.preventDefault()}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#0d0a12] text-[#6d6253]">
                                <Package size={48} />
                              </div>
                            )}

                            <div className="absolute inset-0 bg-gradient-to-t from-[#0b090e]/92 via-transparent to-transparent" />

                            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#f0d592] bg-[#0b090e]/88 border border-[#c8a252]/40 px-2.5 py-1 rounded-[2px]">
                                {isPreOrder
                                  ? 'Pré-Venda'
                                  : prod.badge || getProductCategoryLabel(prod)}
                              </span>

                              <div className="flex items-center gap-1.5">
                                {(isPromo || hasDiscount) && (
                                  <span className="text-[10px] font-black text-[#140e07] bg-[#e8c367] px-2 py-0.5 rounded-[2px]">
                                    {discountPct > 0 ? `-${discountPct}% OFF` : 'PROMO'}
                                  </span>
                                )}
                                {prod.freeShipping && (
                                  <span className="text-[10px] font-bold text-[#9be0bc] bg-[#10261d]/92 border border-[#4fa379]/45 px-2 py-0.5 rounded-[2px]">
                                    Frete Grátis
                                  </span>
                                )}
                              </div>
                            </div>

                            {isRaffleEligible && (
                              <div className="absolute bottom-3 left-3 bg-[#0b090e]/92 backdrop-blur-sm border border-[#e8c367]/70 px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-black uppercase tracking-wider text-[#f0d592] flex items-center gap-1.5 shadow-[0_0_16px_rgba(200,162,82,0.28)]">
                                <Ticket size={12} className="text-[#e8c367] shrink-0" />
                                <span>
                                  Sorteio · {getRaffleTicketRuleLabel(raffleUnitsPerTicket, 'badge')}
                                </span>
                              </div>
                            )}

                            {onOpenProductDetail && (
                              <div className="absolute bottom-3 right-3 bg-[#0b090e]/85 backdrop-blur-sm px-2.5 py-1 rounded-[2px] text-[11px] text-[#e6decb] font-semibold flex items-center gap-1 border border-[#c8a252]/25">
                                <Eye size={12} className="text-[#c8a252]" />
                                <span>Detalhes</span>
                              </div>
                            )}
                          </div>

                          {/* Product Info */}
                          <div className="p-4 sm:p-5 space-y-2.5">
                            <div className="text-[11px] text-[#9b8e78] flex items-center gap-1.5 flex-wrap">
                              <span className="text-[#c8a252] font-semibold">
                                {getProductCategoryLabel(prod)}
                              </span>
                              <span>·</span>
                              <span>{prod.weightGrams || 250}g</span>
                              {currentStock !== undefined && currentStock > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#e8c367] font-mono tabular-nums">
                                    {currentStock} disp.
                                  </span>
                                </>
                              )}
                            </div>

                            <h3
                              onClick={() =>
                                onOpenProductDetail && onOpenProductDetail(prod, activeVarIdx)
                              }
                              className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] leading-snug hover:text-[#e8c367] cursor-pointer transition"
                            >
                              {prod.title}
                            </h3>

                            <p className="text-xs text-[#b5a78e] line-clamp-2 leading-relaxed">
                              {chosenVar?.description || prod.description}
                            </p>

                            {/* Pre-order Release Notice */}
                            {(isPreOrder || prod.preOrderReleaseDate) && (
                              <div className="p-2 rounded-[2px] bg-[#1a1410] border border-[#c8a252]/35 flex items-center gap-2 text-[11px] text-[#e8c367]">
                                <Calendar size={13} className="shrink-0 text-[#c8a252]" />
                                <span className="font-semibold truncate">
                                  {prod.preOrderReleaseDate ||
                                    prod.noLinkMessage ||
                                    'Lote de Pré-Venda c/ Reserva Garantida'}
                                </span>
                              </div>
                            )}

                            {/* Retirada com o Vendedor — Somente em Uberlândia */}
                            {isProductEligibleForUberlandiaPickup(prod) && (
                              <div className="px-2 py-1.5 rounded-[2px] bg-[#0e201b] border border-[#4fa379]/40 flex items-center justify-between gap-1.5 text-[10px]">
                                <span className="text-[#9be0bc] font-bold flex items-center gap-1 min-w-0">
                                  <MapPin size={11} className="text-[#78d9a6] shrink-0" />
                                  <span className="truncate">Retirar com o Vendedor (Grátis)</span>
                                </span>
                                <span className="text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] bg-[#2a1f12] text-[#e8c367] border border-[#c8a252]/40 shrink-0">
                                  Somente em Uberlândia
                                </span>
                              </div>
                            )}

                            {/* Mini Preview de Imagens Individuais das Cartas do Produto */}
                            {Array.isArray(prod.productCards) && prod.productCards.length > 0 && (
                              <div
                                onClick={() =>
                                  onOpenProductDetail && onOpenProductDetail(prod, activeVarIdx)
                                }
                                className="p-2 rounded-[2px] bg-[#0b090e]/90 border border-[#c8a252]/30 hover:border-[#e8c367]/60 transition cursor-pointer flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <div className="flex -space-x-2 overflow-hidden shrink-0">
                                    {prod.productCards.slice(0, 4).map((pc, pIdx) => (
                                      <img
                                        key={pc.id || pIdx}
                                        src={pc.imageUrl}
                                        alt={pc.name}
                                        referrerPolicy="no-referrer"
                                        className="w-6 h-8 rounded-[2px] object-cover border border-[#c8a252]/30 bg-black"
                                      />
                                    ))}
                                  </div>
                                  <span className="text-[11px] font-bold text-[#e8c367] truncate">
                                    {prod.productCards.reduce((a, b) => a + (b.quantity || 1), 0)} Cartas (Ver Imagens)
                                  </span>
                                </div>
                                <Eye size={13} className="text-[#c8a252] shrink-0" />
                              </div>
                            )}

                            {/* Compact Variations Selector (Zero Layout Stretch & Zero Heavy Multi-Image Decoding) */}
                            {hasVars && (
                              <div className="space-y-1.5 pt-1">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="text-[11px] text-[#a89b85] font-semibold">
                                    Escolha a Versão ({variations.length}):
                                  </label>
                                  {variations.length > 2 && onOpenProductDetail && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenProductDetail(prod, activeVarIdx)}
                                      className="text-[11px] text-[#e8c367] hover:text-[#fdf4df] font-bold cursor-pointer"
                                    >
                                      Ver todas ({variations.length})
                                    </button>
                                  )}
                                </div>

                                {variations.length <= 2 ? (
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {variations.map((v, vIdx) => {
                                      const isSel = activeVarIdx === vIdx;
                                      const varDisplayPrice = prod.sameVariationPrice
                                        ? formatBRL(parseBRLPrice(prod.price || v.price))
                                        : formatBRL(parseBRLPrice(v.price || prod.price));
                                      return (
                                        <button
                                          key={vIdx}
                                          type="button"
                                          onClick={() =>
                                            setSelectedVariations((prev) => ({
                                              ...prev,
                                              [idx]: vIdx
                                            }))
                                          }
                                          className={`px-2.5 py-2 rounded-[2px] border text-left transition cursor-pointer ${
                                            isSel
                                              ? 'bg-[#261d14] border-[#e8c367] text-[#fdf4df]'
                                              : 'bg-[#0b090e]/80 border-[#c8a252]/20 text-[#cfc3ab] hover:border-[#c8a252]/45'
                                          }`}
                                        >
                                          <div className="text-[11px] font-bold truncate">
                                            {v.name}
                                          </div>
                                          <div className="text-xs font-mono font-bold text-[#78d9a6] tabular-nums">
                                            {varDisplayPrice}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <select
                                      value={activeVarIdx}
                                      onChange={(e) =>
                                        setSelectedVariations((prev) => ({
                                          ...prev,
                                          [idx]: Number(e.target.value)
                                        }))
                                      }
                                      className="flex-1 min-w-0 bg-[#0b090e] border border-[#c8a252]/35 focus:border-[#e8c367] rounded-[2px] px-3 py-2 text-xs text-[#f5ecda] font-bold outline-none cursor-pointer truncate"
                                    >
                                      {variations.map((v, vIdx) => {
                                        const varDisplayPrice = prod.sameVariationPrice
                                          ? formatBRL(parseBRLPrice(prod.price || v.price))
                                          : formatBRL(parseBRLPrice(v.price || prod.price));
                                        return (
                                          <option key={vIdx} value={vIdx}>
                                            {vIdx + 1}. {v.name} — {varDisplayPrice}
                                          </option>
                                        );
                                      })}
                                    </select>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedVariations((prev) => ({
                                          ...prev,
                                          [idx]: (activeVarIdx - 1 + variations.length) % variations.length
                                        }))
                                      }
                                      className="px-2.5 py-2 rounded-[2px] bg-[#16121d] hover:bg-[#221b2b] border border-[#c8a252]/28 text-[#e6decb] text-xs font-bold cursor-pointer shrink-0"
                                      title="Versão anterior"
                                    >
                                      ‹
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedVariations((prev) => ({
                                          ...prev,
                                          [idx]: (activeVarIdx + 1) % variations.length
                                        }))
                                      }
                                      className="px-2.5 py-2 rounded-[2px] bg-[#16121d] hover:bg-[#221b2b] border border-[#c8a252]/28 text-[#e6decb] text-xs font-bold cursor-pointer shrink-0"
                                      title="Próxima versão"
                                    >
                                      ›
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                            {/* Bônus Progressivo por Quantidade — Versão Compacta no Card */}
                            {hasBoosterBonus && bonusEval.tiers.length > 0 && (
                              <div className="mt-2 p-2.5 rounded-[3px] bg-[#120e18] border border-[#c8a252]/38 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-cinzel font-black uppercase tracking-wider text-[#e8c367] flex items-center gap-1.5 min-w-0">
                                    <Gift size={12} className="text-[#e8c367] shrink-0" />
                                    <span className="truncate">Bônus por Qtd</span>
                                    <span className="font-mono text-[10px] font-bold text-[#78d9a6] shrink-0">
                                      ({bonusEval.unlockedTiers.length}/{bonusEval.tiers.length})
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setBonusModalProductIdx(idx);
                                    }}
                                    className="text-[10px] font-bold text-[#e8c367] hover:text-[#f7e2a4] underline underline-offset-2 shrink-0 cursor-pointer transition"
                                  >
                                    Ver metas ({bonusEval.tiers.length})
                                  </button>
                                </div>

                                {/* Stepper + Atalhos em linha única sem esticar o card */}
                                <div className="flex items-center gap-1.5">
                                  <div className="flex items-center gap-0.5 bg-[#09070c] border border-[#c8a252]/35 rounded-[2px] p-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedQuantities((prev) => ({
                                          ...prev,
                                          [idx]: Math.max(1, selectedQty - 1)
                                        }))
                                      }
                                      className="w-5 h-5 flex items-center justify-center text-[#cfc3ab] hover:text-white hover:bg-[#1e1726] rounded-[2px] cursor-pointer"
                                      title="Diminuir quantidade"
                                    >
                                      <Minus size={10} />
                                    </button>
                                    <span className="min-w-[26px] text-center text-[11px] font-mono font-black text-[#f5ecda] tabular-nums">
                                      {selectedQty}x
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedQuantities((prev) => ({
                                          ...prev,
                                          [idx]:
                                            currentStock && currentStock > 0
                                              ? Math.min(currentStock, selectedQty + 1)
                                              : selectedQty + 1
                                        }))
                                      }
                                      className="w-5 h-5 flex items-center justify-center text-[#cfc3ab] hover:text-white hover:bg-[#1e1726] rounded-[2px] cursor-pointer"
                                      title="Aumentar quantidade"
                                    >
                                      <Plus size={10} />
                                    </button>
                                  </div>

                                  <div className="flex items-center gap-1 overflow-x-auto flex-nowrap min-w-0 flex-1 py-0.5">
                                    {bonusEval.tiers.map((t) => {
                                      const reached = selectedQty >= t.minQuantity;
                                      const isExact = selectedQty === t.minQuantity;
                                      return (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() =>
                                            setSelectedQuantities((prev) => ({
                                              ...prev,
                                              [idx]:
                                                currentStock && currentStock > 0
                                                  ? Math.min(currentStock, t.minQuantity)
                                                  : t.minQuantity
                                            }))
                                          }
                                          className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono font-black border transition shrink-0 cursor-pointer ${
                                            isExact
                                              ? 'bg-[#e8c367] text-[#140e07] border-[#f4dc9b]'
                                              : reached
                                              ? 'bg-[#173526] text-[#8ce6b5] border-[#4fa379]/60'
                                              : 'bg-[#0b090e] text-[#b5a78e] border-[#c8a252]/25 hover:border-[#e8c367]/60 hover:text-[#f5ecda]'
                                          }`}
                                          title={`Selecionar ${t.minQuantity} un.: ${formatTierRewardLabel(t, numericPrice)}`}
                                        >
                                          {t.minQuantity}x
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Barra de Progresso + Resumo Clicável em 1 Linha */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setBonusModalProductIdx(idx);
                                  }}
                                  className="w-full text-left space-y-1 group/bonus cursor-pointer"
                                  title="Clique para ver todas as metas e brindes por quantidade"
                                >
                                  <div className="h-1.5 w-full bg-[#09070c] rounded-full overflow-hidden border border-[#c8a252]/20">
                                    <div
                                      className="h-full bg-gradient-to-r from-[#c8a252] via-[#e8c367] to-[#78d9a6] transition-all duration-300"
                                      style={{ width: `${bonusEval.progressPercent}%` }}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between gap-1.5 text-[10px] text-[#c7baa2] leading-tight">
                                    <span className="truncate">
                                      {bonusEval.nextTier ? (
                                        <>
                                          <strong className="text-[#e8c367] font-mono">
                                            +{bonusEval.remainingForNext}
                                          </strong>{' '}
                                          p/ liberar:{' '}
                                          <span className="text-[#f5ecda] font-semibold">
                                            {formatTierRewardLabel(bonusEval.nextTier, numericPrice)}
                                          </span>
                                        </>
                                      ) : (
                                        <span className="text-[#78d9a6] font-bold">
                                          Todas as {bonusEval.tiers.length} metas liberadas!
                                        </span>
                                      )}
                                    </span>
                                    <ChevronRight
                                      size={12}
                                      className="text-[#c8a252] group-hover/bonus:translate-x-0.5 transition shrink-0"
                                    />
                                  </div>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Price & Actions Footer */}
                        <div className="p-4 sm:p-5 pt-3 border-t border-[#c8a252]/18 space-y-3 bg-[#09070c]/60">
                          {isRaffleEligible && (
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#e8c367]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Ticket size={13} className="text-[#c8a252] shrink-0" />
                                <span className="truncate">
                                  Sorteio {formatRaffleDateBR(raffleConfig?.drawDate)} ·{' '}
                                  {getRaffleTicketRuleLabel(raffleUnitsPerTicket, 'full')}
                                </span>
                              </div>
                              {hasBoosterBonus && (
                                <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded-[2px] bg-[#1a1410] border border-[#c8a252]/40 text-[#f0d592] shrink-0">
                                  {previewTicketsForQty > 0
                                    ? `+${previewTicketsForQty} tk`
                                    : `${raffleUnitsPerTicket} = 1 tk`}
                                </span>
                              )}
                            </div>
                          )}
                          <div className="flex items-baseline justify-between gap-2">
                            <div>
                              {hasBoosterBonus && bonusEval.hasPriceDrop ? (
                                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                  <span className="text-xs text-[#8a7d68] line-through font-mono tabular-nums">
                                    {formatBRL(numericPrice * selectedQty)}
                                  </span>
                                  <span className="text-[10px] font-black font-mono px-1.5 py-0.5 rounded-[2px] bg-[#102b1f] text-[#78d9a6] border border-[#4fa379]/50">
                                    -{bonusEval.priceDropPercent}% · Economize {formatBRL(bonusEval.totalSavings)}
                                  </span>
                                </div>
                              ) : hasDiscount ? (
                                <span className="text-xs text-[#8a7d68] line-through font-mono block tabular-nums">
                                  {formatBRL(numericOriginalPrice)}
                                </span>
                              ) : null}
                              <span className="text-[11px] text-[#9b8e78] block">
                                {hasBoosterBonus && (selectedQty > 1 || bonusEval.hasPriceDrop) ? (
                                  <>
                                    {selectedQty}x de{' '}
                                    <strong className={bonusEval.hasPriceDrop ? 'text-[#78d9a6] font-mono' : 'text-[#e6decb] font-mono'}>
                                      {formatBRL(effectiveCardUnitPrice)}/un.
                                    </strong>{' '}
                                    {bonusEval.hasPriceDrop && (
                                      <span className="line-through text-[#6d6253] font-mono">
                                        ({formatBRL(numericPrice)})
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  'À vista no PIX ou Cartão'
                                )}
                              </span>
                              <span className="text-xl font-black text-[#e8c367] font-mono tabular-nums">
                                {formatBRL(effectiveCardUnitPrice * (hasBoosterBonus ? selectedQty : 1))}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#9b8e78] font-mono tabular-nums">
                              até 12x
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isOutOfStock}
                              onClick={() => {
                                addToCart(prod, activeVarIdx, hasBoosterBonus ? selectedQty : 1);
                                setAddedFeedbackIdx(idx);
                                setTimeout(() => setAddedFeedbackIdx(null), 1500);
                              }}
                              className={`arena-btn flex-1 py-2.5 px-3 rounded-[3px] font-bold text-xs transition flex items-center justify-center gap-1.5 border cursor-pointer ${
                                isOutOfStock
                                  ? 'bg-[#17131d] text-[#6d6253] border-[#3d352a] cursor-not-allowed'
                                  : addedFeedbackIdx === idx
                                  ? 'bg-[#1e5c42] text-[#f5ecda] border-[#69c293]/60'
                                  : 'bg-[#16121d] hover:bg-[#221b2b] text-[#f0e5d1] border-[#c8a252]/32'
                              }`}
                            >
                              {isOutOfStock ? (
                                <span>Esgotado</span>
                              ) : addedFeedbackIdx === idx ? (
                                <>
                                  <Check size={14} />
                                  <span>No Carrinho!</span>
                                </>
                              ) : (
                                <>
                                  <Plus size={14} />
                                  <span>
                                    {hasBoosterBonus && selectedQty > 1
                                      ? `Add ${selectedQty}x`
                                      : 'Por no Carrinho'}
                                  </span>
                                </>
                              )}
                            </button>

                            {!isOutOfStock && (
                              <button
                                type="button"
                                onClick={() => {
                                  addToCart(prod, activeVarIdx, hasBoosterBonus ? selectedQty : 1);
                                  setCartStep('cart');
                                  setIsCartDrawerOpen(true);
                                }}
                                className="arena-btn ld-forged-cta flex-1 py-2.5 px-3 rounded-[3px] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <ShoppingCart size={14} />
                                <span>
                                  {isPreOrder
                                    ? hasBoosterBonus && selectedQty > 1
                                      ? `Reservar ${selectedQty}x`
                                      : 'Reservar'
                                    : 'Comprar'}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              title="Copiar Link deste Produto"
                              onClick={() => {
                                const shareUrl = getOfficialProductShareUrl(
                                  prod,
                                  hasVars ? activeVarIdx : undefined
                                );
                                navigator.clipboard.writeText(shareUrl);
                                setCopiedLinkIdx(idx);
                                setTimeout(() => setCopiedLinkIdx(null), 2000);
                              }}
                              className={`arena-btn p-2.5 rounded-[3px] border text-xs font-bold transition flex items-center justify-center shrink-0 cursor-pointer ${
                                copiedLinkIdx === idx
                                  ? 'bg-[#1e5c42] text-[#f5ecda] border-[#69c293]/60'
                                  : 'bg-[#16121d] hover:bg-[#221b2b] text-[#e8c367] border-[#c8a252]/32'
                              }`}
                            >
                              {copiedLinkIdx === idx ? <Check size={14} /> : <Share2 size={14} />}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-16 cyber-arcane-box-sm p-8 space-y-4">
                  <Package size={44} className="mx-auto text-[#c8a252]/60" />
                  <div className="space-y-1">
                    <h3 className="text-lg font-cinzel font-bold text-[#f5ecda]">
                      Nenhum produto encontrado em &ldquo;{activeCategoryMeta.label}&rdquo;
                    </h3>
                    <p className="text-xs text-[#b5a78e] max-w-md mx-auto">
                      {searchQuery || onlyFreeShipping || onlyInStock || onlyRaffleEligible
                        ? 'Tente limpar os filtros de busca ou selecionar outra categoria de produtos.'
                        : 'Em breve novos produtos desta categoria estarão disponíveis na Loja Oficial.'}
                    </p>
                  </div>
                  {(selectedCategory !== 'all' || onlyRaffleEligible || onlyFreeShipping || onlyInStock || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('all');
                        setSearchQuery('');
                        setOnlyFreeShipping(false);
                        setOnlyInStock(false);
                        setOnlyRaffleEligible(false);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition cursor-pointer"
                    >
                      Ver Todos os Produtos ({activeProducts.length})
                    </button>
                  )}
                </div>
              )}
            </main>
          </div>
          )}
        </div>
      </div>

      {/* ================= SLIDE-OVER CART & SHIPPING DRAWER (MERCADO LIVRE STYLE) ================= */}
      {isCartDrawerOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex justify-end animate-in fade-in duration-200"
          onClick={() => setIsCartDrawerOpen(false)}
        >
          <div
            className="bg-[#0d0d12] w-full max-w-2xl h-full border-l border-slate-800 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <ShoppingCart size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-white leading-tight">
                    {cartStep === 'cart' && `Meu Carrinho (${totalItemsCount})`}
                    {cartStep === 'checkout' && 'Endereço de Entrega e Pagamento'}
                    {cartStep === 'payment' && 'Pagamento do Pedido'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {cartStep === 'cart' &&
                      'Calcule o frete via Correios, Jadlog ou Loggi antes de finalizar'}
                    {cartStep === 'checkout' &&
                      'Informe onde devemos entregar seus produtos físicos'}
                    {cartStep === 'payment' &&
                      'Pagamento seguro processado pelo Mercado Pago'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(false)}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Step Progress Indicator inside Drawer */}
            {cart.length > 0 && cartStep !== 'payment' && (
              <div className="px-5 py-2.5 bg-slate-900/70 border-b border-slate-800 flex items-center gap-2 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setCartStep('cart')}
                  className={`font-bold flex items-center gap-1.5 cursor-pointer ${
                    cartStep === 'cart' ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center text-[10px] font-mono">
                    1
                  </span>
                  <span>Carrinho e Frete</span>
                </button>
                <ChevronRight size={14} className="text-slate-600" />
                <button
                  type="button"
                  onClick={() => setCartStep('checkout')}
                  className={`font-bold flex items-center gap-1.5 cursor-pointer ${
                    cartStep === 'checkout' ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-purple-500/20 border border-purple-500/50 flex items-center justify-center text-[10px] font-mono">
                    2
                  </span>
                  <span>Entrega e Pagamento</span>
                </button>
              </div>
            )}

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
              {/* STEP 1: CART ITEMS & SHIPPING CALCULATOR */}
              {cartStep === 'cart' && (
                <>
                  {cart.length === 0 ? (
                    <div className="text-center py-16 space-y-4">
                      <ShoppingCart size={48} className="mx-auto text-slate-600" />
                      <div className="space-y-1">
                        <h3 className="text-lg font-bold text-white">Seu carrinho está vazio</h3>
                        <p className="text-xs text-slate-400 max-w-xs mx-auto">
                          Explore as categorias da Loja Oficial para adicionar Decks, Cartas Avulsas, Playmats ou Kits.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsCartDrawerOpen(false)}
                        className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition cursor-pointer"
                      >
                        Continuar Comprando
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Cart Items List */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                          <span className="text-xs font-bold text-white">
                            Produtos Selecionados ({totalItemsCount})
                          </span>
                          <button
                            type="button"
                            onClick={() => clearCart()}
                            className="text-[11px] text-slate-400 hover:text-red-400 transition cursor-pointer"
                          >
                            Esvaziar carrinho
                          </button>
                        </div>

                        <div className="divide-y divide-slate-800/80">
                          {pricedCart.map((item) => {
                            const matchedProd = findCatalogProductForCartItem(item, products);
                            const sameProdTotalQty = pricedCart.reduce((acc, ci) => {
                              const m = findCatalogProductForCartItem(ci, products);
                              const same =
                                (matchedProd && m && matchedProd.id && m.id === matchedProd.id) ||
                                ci.productId === item.productId;
                              return same ? acc + (ci.quantity || 0) : acc;
                            }, 0);
                            const itemBasePrice = Number(item.baseUnitPrice || item.unitPrice || 0);
                            const itemHasPriceDrop = itemBasePrice > item.unitPrice;
                            const itemPriceDropPct = itemHasPriceDrop
                              ? Math.round(((itemBasePrice - item.unitPrice) / itemBasePrice) * 100)
                              : 0;
                            const itemBonusEval = evaluateProductQuantityBonuses(
                              matchedProd,
                              sameProdTotalQty,
                              itemBasePrice
                            );
                            const itemUnitsPerTicket = getCartItemRaffleUnitsPerTicket(
                              item,
                              products
                            );
                            const itemRaffleEligible =
                              raffleConfig?.isEnabled !== false &&
                              isCartItemEligibleForRaffle(item, raffleConfig, products);
                            const missingForNextTicket =
                              itemRaffleEligible && itemUnitsPerTicket > 1
                                ? (itemUnitsPerTicket - (sameProdTotalQty % itemUnitsPerTicket)) %
                                  itemUnitsPerTicket
                                : 0;

                            return (
                              <div key={item.cartItemId} className="py-3 first:pt-0 last:pb-0 space-y-2">
                                <div className="flex items-center gap-3">
                                  <div className="w-14 h-14 rounded-xl bg-black border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                                    {item.imageUrl ? (
                                      <img
                                        src={item.imageUrl}
                                        alt={item.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Package size={20} className="text-slate-600" />
                                    )}
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <div className="font-bold text-xs sm:text-sm text-white truncate">
                                      {item.title}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                                      {item.variationName && (
                                        <span className="text-purple-300 font-semibold">
                                          {item.variationName}
                                        </span>
                                      )}
                                      {item.isPreOrder && (
                                        <span className="text-amber-300 font-semibold">
                                          · Pré-Venda
                                        </span>
                                      )}
                                      <span>·</span>
                                      {itemHasPriceDrop ? (
                                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                          <span className="line-through text-slate-500">
                                            {formatBRL(itemBasePrice)}
                                          </span>
                                          <strong className="text-emerald-300">
                                            {formatBRL(item.unitPrice)} un.
                                          </strong>
                                          {itemPriceDropPct > 0 && (
                                            <span className="text-[9px] font-black px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                              -{itemPriceDropPct}%
                                            </span>
                                          )}
                                        </span>
                                      ) : (
                                        <span className="font-mono tabular-nums">
                                          {formatBRL(item.unitPrice)} un.
                                        </span>
                                      )}
                                    </div>
                                    {itemRaffleEligible && itemUnitsPerTicket > 1 && (
                                      <div className="text-[10px] text-amber-300/95 font-semibold mt-0.5 flex flex-wrap items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1">
                                          <Ticket size={10} className="text-amber-400" />
                                          {Math.floor(sameProdTotalQty / itemUnitsPerTicket)} ticket(s) (1 a cada {itemUnitsPerTicket} un.)
                                        </span>
                                        {missingForNextTicket > 0 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateCartItemQuantity(
                                                item.cartItemId,
                                                item.quantity + missingForNextTicket,
                                                products
                                              )
                                            }
                                            className="underline text-amber-200 hover:text-white cursor-pointer"
                                          >
                                            +{missingForNextTicket} para +1 ticket
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {/* Quantity Controls */}
                                  <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartItemQuantity(
                                          item.cartItemId,
                                          item.quantity - 1,
                                          products
                                        )
                                      }
                                      className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
                                    >
                                      <Minus size={12} />
                                    </button>
                                    <span className="w-6 text-center text-xs font-mono font-bold text-white tabular-nums">
                                      {item.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartItemQuantity(
                                          item.cartItemId,
                                          item.quantity + 1,
                                          products
                                        )
                                      }
                                      className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
                                    >
                                      <Plus size={12} />
                                    </button>
                                  </div>

                                  <div className="text-right shrink-0 w-20">
                                    {itemHasPriceDrop && (
                                      <div className="text-[10px] font-mono text-slate-500 line-through tabular-nums">
                                        {formatBRL(itemBasePrice * item.quantity)}
                                      </div>
                                    )}
                                    <div className="text-xs sm:text-sm font-black font-mono text-emerald-400 tabular-nums">
                                      {formatBRL(item.unitPrice * item.quantity)}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartItemQuantity(item.cartItemId, 0, products)
                                      }
                                      className="text-[10px] text-slate-500 hover:text-red-400 transition cursor-pointer"
                                    >
                                      Remover
                                    </button>
                                  </div>
                                </div>

                                {/* Bônus Progressivo de Pré-Venda no Carrinho */}
                                {itemBonusEval.tiers.length > 0 && (
                                  <div className="p-2.5 rounded-xl bg-slate-950/90 border border-amber-500/35 space-y-1.5 text-[11px]">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-amber-300 flex items-center gap-1.5">
                                        <Gift size={12} className="text-amber-400 shrink-0" />
                                        <span>Bônus Progressivo ({sameProdTotalQty} un.)</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-emerald-300 font-bold">
                                        {itemBonusEval.unlockedTiers.length}/{itemBonusEval.tiers.length}
                                      </span>
                                    </div>

                                    {itemBonusEval.unlockedTiers.length > 0 && (
                                      <div className="space-y-0.5">
                                        {itemBonusEval.unlockedTiers.map((ut) => (
                                          <div
                                            key={ut.id}
                                            className="flex items-center gap-1.5 text-emerald-300 font-semibold"
                                          >
                                            <Check size={11} className="shrink-0" />
                                            <span>
                                              {formatTierRewardLabel(ut, itemBasePrice)} ({ut.minQuantity}+ un.)
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {itemBonusEval.nextTier && (
                                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/90">
                                        <span className="text-slate-300">
                                          Faltam{' '}
                                          <strong className="text-amber-300">
                                            +{itemBonusEval.remainingForNext}
                                          </strong>{' '}
                                          para:{' '}
                                          <strong className="text-white">
                                            {formatTierRewardLabel(itemBonusEval.nextTier, itemBasePrice)}
                                          </strong>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateCartItemQuantity(
                                              item.cartItemId,
                                              item.quantity + itemBonusEval.remainingForNext,
                                              products
                                            )
                                          }
                                          className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-black text-[10px] shrink-0 cursor-pointer transition"
                                        >
                                          +{itemBonusEval.remainingForNext} un.
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Shipping Calculator by CEP */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3.5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                            <Truck size={16} className="text-purple-400" />
                            <span>Frete e Prazo (Correios, Jadlog e Loggi)</span>
                          </h3>
                          {city && stateUf && (
                            <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                              <MapPin size={12} />
                              {city} / {stateUf}
                            </span>
                          )}
                        </div>

                        <div className="flex gap-2 items-center">
                          <div className="relative flex-1">
                            <input
                              type="text"
                              value={cep}
                              onChange={(e) => handleCepChange(e.target.value)}
                              placeholder="Digite seu CEP (00000-000)"
                              maxLength={9}
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white font-mono outline-none"
                            />
                            {cepLoading && (
                              <RefreshCw
                                size={14}
                                className="animate-spin text-purple-400 absolute right-3 top-1/2 -translate-y-1/2"
                              />
                            )}
                          </div>
                          <a
                            href="https://buscacepinter.correios.com.br/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-purple-400 hover:text-purple-300 underline whitespace-nowrap"
                          >
                            Não sei meu CEP
                          </a>
                        </div>

                        {cepError && <p className="text-xs text-red-400">{cepError}</p>}

                        {/* Atalho explícito: Retirar com o Vendedor (Somente em Uberlândia) */}
                        {allCartItemsAllowUberlandiaPickup && (() => {
                          const cleanDigits = cep.replace(/\D/g, '');
                          const isOtherCityCep = cleanDigits.length === 8 && !isUberlandiaCep(cleanDigits);
                          if (isOtherCityCep) {
                            return (
                              <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
                                <MapPin size={13} className="text-slate-500 shrink-0" />
                                <span>
                                  Retirar com o vendedor está disponível <strong className="text-slate-300">somente em Uberlândia - MG</strong>.
                                </span>
                              </div>
                            );
                          }
                          if (cleanDigits.length < 8) {
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = !preferUberlandiaPickup;
                                  setPreferUberlandiaPickup(next);
                                  if (next) {
                                    setSelectedShippingId(UBERLANDIA_PICKUP_OPTION_ID);
                                    if (!city.trim()) setCity('Uberlândia');
                                    if (!stateUf.trim()) setStateUf('MG');
                                  }
                                }}
                                className={`w-full p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                                  preferUberlandiaPickup
                                    ? 'bg-emerald-950/60 border-emerald-500 text-white'
                                    : 'bg-slate-950/80 border-emerald-500/35 hover:border-emerald-400 text-slate-200'
                                }`}
                              >
                                <div className="flex items-start gap-2.5">
                                  <MapPin size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                                  <div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs font-black text-white">
                                        Retirar com o Vendedor
                                      </span>
                                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/50">
                                        Somente em Uberlândia
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-300 mt-0.5">
                                      Mora em Uberlândia - MG? Clique para retirar pessoalmente sem frete.
                                    </div>
                                  </div>
                                </div>
                                <span className="text-xs font-black font-mono text-emerald-400 shrink-0">
                                  GRÁTIS
                                </span>
                              </button>
                            );
                          }
                          return null;
                        })()}

                        {shippingOptions.length > 0 ? (
                          <div className="space-y-2">
                            {shippingOptions.map((opt) => {
                              const isSel = selectedShipping?.id === opt.id;
                              const isPickupOpt = opt.id === UBERLANDIA_PICKUP_OPTION_ID;
                              const companyLower = (opt.company || '').toLowerCase();
                              const badgeColor = isPickupOpt
                                ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50'
                                : companyLower.includes('loggi')
                                ? 'bg-sky-950/90 text-sky-300 border-sky-500/40'
                                : companyLower.includes('jadlog')
                                ? 'bg-rose-950/90 text-rose-300 border-rose-500/40'
                                : 'bg-amber-950/90 text-amber-300 border-amber-500/40';
                              return (
                                <label
                                  key={opt.id}
                                  onClick={() => setSelectedShippingId(opt.id)}
                                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                                    isSel
                                      ? isPickupOpt
                                        ? 'bg-emerald-950/60 border-emerald-400 text-white'
                                        : 'bg-purple-950/60 border-purple-500 text-white'
                                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <input
                                      type="radio"
                                      name="drawerShippingOption"
                                      checked={isSel}
                                      onChange={() => setSelectedShippingId(opt.id)}
                                      className={isPickupOpt ? 'accent-emerald-500' : 'accent-purple-500'}
                                    />
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-xs font-bold text-white">
                                          {opt.name}
                                        </span>
                                        <span
                                          className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded border ${badgeColor}`}
                                        >
                                          {opt.company}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-400">
                                        {isPickupOpt ? (
                                          <strong className="text-amber-300">
                                            Retirada presencial · Somente em Uberlândia - MG (combinar via WhatsApp)
                                          </strong>
                                        ) : (
                                          <>
                                            Prazo estimado: <strong>{opt.estimatedDays}</strong>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-xs sm:text-sm font-black font-mono text-emerald-400 tabular-nums shrink-0 ml-2">
                                    {opt.price === 0 ? 'GRÁTIS' : formatBRL(opt.price)}
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            Informe seu CEP de 8 dígitos para calcular o frete via Correios, Jadlog ou Loggi (ou selecione retirada presencial acima se estiver em Uberlândia - MG).
                          </p>
                        )}
                      </div>

                      {/* Discount Coupon */}
                      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Tag size={13} className="text-purple-400" />
                          <span>Cupom de Desconto</span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                            placeholder="Código do cupom"
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase outline-none focus:border-purple-500"
                          />
                          <button
                            type="button"
                            onClick={handleApplyCoupon}
                            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 transition cursor-pointer"
                          >
                            Aplicar
                          </button>
                        </div>
                        {couponMessage && (
                          <p
                            className={`text-xs font-semibold ${
                              couponMessage.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {couponMessage.text}
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}

              {/* STEP 2: DELIVERY ADDRESS & PAYMENT METHOD FORM */}
              {cartStep === 'checkout' && cart.length > 0 && (
                <form id="store-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-purple-300 border-b border-slate-800 pb-2">
                      1. Dados do Destinatário
                    </h3>

                    <div>
                      <label className="text-xs text-slate-400 block mb-1">
                        Nome Completo do Destinatário *
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Nome e Sobrenome"
                        className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2 text-sm text-white outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-slate-400 block mb-1">
                          CPF (para Nota/Envio) *
                        </label>
                        <input
                          type="text"
                          required
                          value={customerCpf}
                          onChange={(e) => setCustomerCpf(formatCpf(e.target.value))}
                          placeholder="000.000.000-00"
                          maxLength={14}
                          className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2 text-sm text-white font-mono outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-400 block mb-1">
                          WhatsApp c/ DDD *
                        </label>
                        <input
                          type="text"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(formatPhone(e.target.value))}
                          placeholder="(11) 99999-9999"
                          maxLength={15}
                          className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2 text-sm text-white font-mono outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs text-slate-400 block mb-1">
                        E-mail (para receber o Rastreio) *
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="seuemail@exemplo.com"
                        className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3.5 py-2 text-sm text-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-purple-300 border-b border-slate-800 pb-2">
                      {isUberlandiaPickupSelected
                        ? '2. Retirada com o Vendedor — Somente em Uberlândia/MG (GRÁTIS)'
                        : `2. Endereço de Entrega (${selectedShipping?.name || 'Frete'})`}
                    </h3>

                    {isUberlandiaPickupSelected ? (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/45 text-xs text-emerald-100 space-y-1">
                          <div className="font-black text-amber-300 uppercase tracking-wide flex items-center gap-1.5">
                            <MapPin size={14} className="text-emerald-400 shrink-0" />
                            <span>Válido SOMENTE em Uberlândia - MG</span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            Você escolheu <strong className="text-white">Retirar com o Vendedor</strong> sem custo de frete. Após a confirmação do pagamento, combinaremos o local e horário da retirada em Uberlândia pelo WhatsApp informado acima.
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-slate-400 block mb-1">
                              Bairro em Uberlândia (opcional)
                            </label>
                            <input
                              type="text"
                              value={neighborhood}
                              onChange={(e) => setNeighborhood(e.target.value)}
                              placeholder="Ex: Centro, Santa Mônica..."
                              className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-400 block mb-1">
                              CEP de Uberlândia (opcional)
                            </label>
                            <input
                              type="text"
                              value={cep}
                              onChange={(e) => handleCepChange(e.target.value)}
                              placeholder="38400-000"
                              maxLength={9}
                              className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-xs text-slate-400 block mb-1">
                            Observações / Melhor horário para retirada (opcional)
                          </label>
                          <input
                            type="text"
                            value={customerNotes}
                            onChange={(e) => setCustomerNotes(e.target.value)}
                            placeholder="Ex: Posso retirar após as 18h ou no fim de semana..."
                            className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="col-span-1">
                            <label className="text-xs text-slate-400 block mb-1">CEP *</label>
                            <input
                              type="text"
                              required
                              value={cep}
                              onChange={(e) => handleCepChange(e.target.value)}
                              placeholder="00000-000"
                              maxLength={9}
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="text-xs text-slate-400 block mb-1">
                              Rua / Logradouro *
                            </label>
                            <input
                              type="text"
                              required
                              value={street}
                              onChange={(e) => setStreet(e.target.value)}
                              placeholder="Rua, Avenida..."
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="text-xs text-slate-400 block mb-1">Número *</label>
                            <input
                              type="text"
                              required
                              value={number}
                              onChange={(e) => setNumber(e.target.value)}
                              placeholder="123"
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="text-xs text-slate-400 block mb-1">
                              Complemento (Apto, Bloco)
                            </label>
                            <input
                              type="text"
                              value={complement}
                              onChange={(e) => setComplement(e.target.value)}
                              placeholder="Opcional"
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-5 gap-3">
                          <div className="col-span-2">
                            <label className="text-xs text-slate-400 block mb-1">Bairro *</label>
                            <input
                              type="text"
                              required
                              value={neighborhood}
                              onChange={(e) => setNeighborhood(e.target.value)}
                              placeholder="Bairro"
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="text-xs text-slate-400 block mb-1">Cidade *</label>
                            <input
                              type="text"
                              required
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder="Cidade"
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                          <div className="col-span-1">
                            <label className="text-xs text-slate-400 block mb-1">UF *</label>
                            <input
                              type="text"
                              required
                              maxLength={2}
                              value={stateUf}
                              onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                              placeholder="SP"
                              className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-2 py-2 text-xs text-white font-mono uppercase text-center outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-xs text-slate-400 block mb-1">
                            Observações do Pedido (opcional)
                          </label>
                          <input
                            type="text"
                            value={customerNotes}
                            onChange={(e) => setCustomerNotes(e.target.value)}
                            placeholder="Algum detalhe sobre entrega ou pedido..."
                            className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Payment Method Selector */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-purple-300 border-b border-slate-800 pb-2">
                      3. Forma de Pagamento (Mercado Pago)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('pix')}
                        className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                          paymentMethod === 'pix'
                            ? 'bg-emerald-950/70 border-emerald-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <QrCode size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs font-bold">PIX Instantâneo</div>
                          <div className="text-[11px] text-slate-400">
                            QR Code na tela · Aprovação imediata
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('checkout_pro')}
                        className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                          paymentMethod === 'checkout_pro'
                            ? 'bg-purple-950/70 border-purple-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <CreditCard size={18} className="text-purple-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs font-bold">Cartão / Boleto / MP</div>
                          <div className="text-[11px] text-slate-400">
                            Em até 12x via Mercado Pago
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {checkoutError && (
                    <div className="p-3 rounded-xl bg-red-950/70 border border-red-600/50 text-xs text-red-200 flex items-center gap-2">
                      <AlertCircle size={15} className="text-red-400 shrink-0" />
                      <span>{checkoutError}</span>
                    </div>
                  )}
                </form>
              )}

              {/* STEP 3: ACTIVE ORDER PAYMENT SCREEN */}
              {cartStep === 'payment' && activeOrder && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
                  {activeOrder.paymentStatus === 'approved' ? (
                    <div className="text-center space-y-4 py-4">
                      <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                        <Check size={34} />
                      </div>
                      <div className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-bold">
                        Pagamento Confirmado pelo Mercado Pago
                      </div>
                      <h3 className="text-xl font-black text-white">
                        Pedido #{activeOrder.id} Confirmado!
                      </h3>
                      <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                        Recebemos seu pagamento! Você pode acompanhar a separação, as atualizações e o código de rastreio (Correios, Jadlog ou Loggi) diretamente na <strong>Área do Cliente</strong>.
                      </p>

                      <button
                        type="button"
                        onClick={() => {
                          setIsCartDrawerOpen(false);
                          setMarketSection('customer_area');
                        }}
                        className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Truck size={15} />
                        <span>Acompanhar Compra na Área do Cliente</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <div>
                          <span className="text-xs text-slate-400 font-mono">
                            Pedido #{activeOrder.id}
                          </span>
                          <h3 className="text-base font-black text-white">
                            {activeOrder.paymentMethod === 'pix'
                              ? 'Escaneie o QR Code PIX'
                              : 'Conclua no Mercado Pago'}
                          </h3>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-400 block">Total</span>
                          <span className="text-lg font-black font-mono text-emerald-400 tabular-nums">
                            {formatBRL(activeOrder.totalAmount)}
                          </span>
                        </div>
                      </div>

                      {activeOrder.paymentMethod === 'pix' && activeOrder.mpPixQrCode ? (
                        <div className="space-y-4 text-center">
                          {activeOrder.mpPixQrCodeBase64 && (
                            <div className="bg-white p-3.5 rounded-2xl w-52 h-52 mx-auto flex items-center justify-center shadow-lg">
                              <img
                                src={`data:image/png;base64,${activeOrder.mpPixQrCodeBase64}`}
                                alt="QR Code PIX Mercado Pago"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          )}

                          <div className="space-y-1.5 text-left">
                            <label className="text-xs font-bold text-slate-300 block">
                              PIX Copia e Cola:
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                readOnly
                                value={activeOrder.mpPixQrCode}
                                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 font-mono outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(activeOrder.mpPixQrCode || '');
                                  setCopiedPix(true);
                                  setTimeout(() => setCopiedPix(false), 2500);
                                }}
                                className={`px-3.5 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                                  copiedPix
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-purple-600 hover:bg-purple-500 text-white'
                                }`}
                              >
                                {copiedPix ? <Check size={14} /> : <Copy size={14} />}
                                <span>{copiedPix ? 'Copiado!' : 'Copiar'}</span>
                              </button>
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-300">
                            <div className="flex items-center gap-2">
                              <RefreshCw
                                size={14}
                                className="animate-spin text-emerald-400 shrink-0"
                              />
                              <span>Aguardando pagamento...</span>
                            </div>
                            <button
                              type="button"
                              disabled={isCheckingPayment}
                              onClick={() => handleManualVerifyPayment(activeOrder)}
                              className="text-purple-400 hover:text-purple-300 font-bold underline shrink-0 cursor-pointer"
                            >
                              Já paguei, verificar
                            </button>
                          </div>

                          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                            <span>Prefere Cartão de Crédito?</span>
                            <button
                              type="button"
                              onClick={handleSwitchOrderToCheckoutPro}
                              className="text-purple-400 hover:text-purple-300 font-bold underline cursor-pointer"
                            >
                              Mudar para Cartão (até 12x)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4 text-center py-3">
                          {activeOrder.mpInitPoint && (
                            <a
                              href={activeOrder.mpInitPoint}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs sm:text-sm transition shadow-lg shadow-purple-950/50"
                            >
                              <CreditCard size={16} />
                              <span>
                                Pagar no Mercado Pago ({formatBRL(activeOrder.totalAmount)})
                              </span>
                              <ExternalLink size={14} />
                            </a>
                          )}

                          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-300">
                            <span>Concluiu o pagamento na outra aba?</span>
                            <button
                              type="button"
                              disabled={isCheckingPayment}
                              onClick={() => handleManualVerifyPayment(activeOrder)}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold shrink-0 cursor-pointer"
                            >
                              Verificar Status
                            </button>
                          </div>

                          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                            <span>Prefere pagar via PIX na tela?</span>
                            <button
                              type="button"
                              onClick={handleSwitchOrderToPix}
                              className="text-emerald-400 hover:text-emerald-300 font-bold underline cursor-pointer"
                            >
                              Gerar QR Code PIX
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-800 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCartDrawerOpen(false);
                            setMarketSection('customer_area');
                          }}
                          className="text-xs text-emerald-400 hover:text-emerald-300 font-bold underline cursor-pointer"
                        >
                          Ir para a Área do Cliente (Acompanhar Minhas Compras)
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer (Summary + Primary CTA) */}
            {cart.length > 0 && cartStep !== 'payment' && (
              <div className="p-5 bg-slate-950 border-t border-slate-800 space-y-3 shrink-0">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Subtotal ({totalItemsCount} itens):</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatBRL(subtotal)}
                    </span>
                  </div>
                  {progressiveSavingsTotal > 0 && (
                    <div className="flex justify-between text-emerald-400 font-semibold">
                      <span>Economia progressiva aplicada:</span>
                      <span className="font-mono tabular-nums">
                        - {formatBRL(progressiveSavingsTotal)}
                      </span>
                    </div>
                  )}
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>Cupom ({appliedCoupon}):</span>
                      <span className="font-mono tabular-nums">- {formatBRL(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-400">
                    <span>
                      Frete ({selectedShipping ? selectedShipping.name : 'Informe o CEP'}):
                    </span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {selectedShipping
                        ? selectedShipping.price === 0
                          ? 'GRÁTIS'
                          : formatBRL(selectedShipping.price)
                        : 'A calcular'}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline pt-2 border-t border-slate-800 text-sm font-black text-white">
                    <span>Total do Pedido:</span>
                    <span className="text-lg text-emerald-400 font-mono tabular-nums">
                      {formatBRL(totalAmount)}
                    </span>
                  </div>
                  {raffleConfig?.isEnabled !== false &&
                    computeTicketsForCartItems(cart, raffleConfig, products) > 0 && (
                      <div className="flex items-center justify-between pt-1.5 text-xs text-amber-300 font-bold">
                        <span className="flex items-center gap-1.5">
                          <Ticket size={13} className="text-amber-400" />
                          <span>Sorteio {formatRaffleDateBR(raffleConfig?.drawDate)}:</span>
                        </span>
                        <span className="font-mono tabular-nums">
                          +{computeTicketsForCartItems(cart, raffleConfig, products)} ticket
                          {computeTicketsForCartItems(cart, raffleConfig, products) > 1 ? 's' : ''}
                        </span>
                      </div>
                    )}
                </div>

                {cartStep === 'cart' ? (
                  <button
                    type="button"
                    onClick={() => setCartStep('checkout')}
                    className="w-full py-3.5 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer"
                  >
                    <span>Continuar para Entrega e Pagamento</span>
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCartStep('cart')}
                      className="px-4 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold border border-slate-800 transition cursor-pointer"
                    >
                      Voltar
                    </button>
                    <button
                      type="submit"
                      form="store-checkout-form"
                      disabled={isSubmittingOrder}
                      className="flex-1 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer"
                    >
                      {isSubmittingOrder ? (
                        <>
                          <RefreshCw size={15} className="animate-spin" />
                          <span>Processando...</span>
                        </>
                      ) : paymentMethod === 'pix' ? (
                        <>
                          <QrCode size={16} />
                          <span>Gerar PIX ({formatBRL(totalAmount)})</span>
                        </>
                      ) : (
                        <>
                          <CreditCard size={16} />
                          <span>Pagar com Cartão ({formatBRL(totalAmount)})</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Interativo de Metas de Bônus por Quantidade (não estica o grid da loja) */}
      {bonusModalProductIdx !== null && (() => {
        const prod = products[bonusModalProductIdx];
        if (!prod || !prod.enableBoosterPreSaleBonus) return null;

        const variations = Array.isArray(prod.priceVariations)
          ? prod.priceVariations.filter((v) => v && v.name && v.name.trim() !== '')
          : [];
        const hasVars = variations.length > 0;
        const defaultVarIdx = hasVars ? Math.max(0, variations.findIndex((v) => v.isDefault)) : 0;
        const activeVarIdx =
          selectedVariations[bonusModalProductIdx] !== undefined
            ? selectedVariations[bonusModalProductIdx]
            : defaultVarIdx;
        const chosenVar = hasVars ? variations[activeVarIdx] || variations[0] : null;
        const rawPrice =
          chosenVar && !prod.sameVariationPrice && chosenVar.price
            ? chosenVar.price
            : prod.price || chosenVar?.price || 'R$ 89,90';
        const numericPrice = parseBRLPrice(rawPrice) || 89.9;
        const currentStock = chosenVar?.stock !== undefined ? chosenVar.stock : prod.stock;
        const isOutOfStock = currentStock !== undefined && currentStock === 0;
        const isPreOrder = matchesStoreCategory(prod, 'pre_venda');
        const selectedQty = Math.max(
          1,
          Math.min(
            currentStock && currentStock > 0 ? currentStock : 999,
            selectedQuantities[bonusModalProductIdx] || 1
          )
        );
        const bonusEval = evaluateProductQuantityBonuses(prod, selectedQty, numericPrice);
        const effectiveUnit =
          bonusEval.effectiveUnitPrice > 0 ? bonusEval.effectiveUnitPrice : numericPrice;
        const raffleUnitsPerTicket = getProductRaffleUnitsPerTicket(prod);
        const isRaffleEligible =
          raffleConfig?.isEnabled !== false &&
          isProductEligibleForRaffle(prod, raffleConfig, products);
        const previewTickets = isRaffleEligible
          ? Math.floor(selectedQty / raffleUnitsPerTicket)
          : 0;

        const setModalQty = (nextQty: number) => {
          const clamped = Math.max(
            1,
            currentStock && currentStock > 0 ? Math.min(currentStock, nextQty) : nextQty
          );
          setSelectedQuantities((prev) => ({
            ...prev,
            [bonusModalProductIdx]: clamped
          }));
        };

        return (
          <div
            className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setBonusModalProductIdx(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-[4px] bg-[#0e0b13] border border-[#c8a252]/55 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden"
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-[#c8a252]/25 bg-[#140f1c] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-cinzel font-black uppercase tracking-widest text-[#e8c367]">
                    <Gift size={13} className="shrink-0" />
                    <span>Bônus Cumulativo por Quantidade</span>
                  </div>
                  <h3 className="mt-1 text-base font-cinzel font-black text-[#f5ecda] truncate">
                    {prod.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBonusModalProductIdx(null)}
                  className="p-1.5 rounded-[3px] text-[#b5a78e] hover:text-white hover:bg-[#231b2e] transition cursor-pointer shrink-0"
                  aria-label="Fechar metas de bônus"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 overflow-y-auto space-y-4">
                {/* Stepper + Quick Shortcuts + Live Summary */}
                <div className="p-3.5 rounded-[3px] bg-[#14101c] border border-[#c8a252]/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 bg-[#09070c] border border-[#c8a252]/40 rounded-[2px] p-1">
                      <button
                        type="button"
                        onClick={() => setModalQty(selectedQty - 1)}
                        className="w-7 h-7 flex items-center justify-center text-[#cfc3ab] hover:text-white hover:bg-[#1e1726] rounded-[2px] cursor-pointer"
                        title="Diminuir quantidade"
                      >
                        <Minus size={13} />
                      </button>
                      <span className="min-w-[40px] text-center text-sm font-mono font-black text-[#f5ecda] tabular-nums">
                        {selectedQty}x
                      </span>
                      <button
                        type="button"
                        onClick={() => setModalQty(selectedQty + 1)}
                        className="w-7 h-7 flex items-center justify-center text-[#cfc3ab] hover:text-white hover:bg-[#1e1726] rounded-[2px] cursor-pointer"
                        title="Aumentar quantidade"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    <div className="text-right">
                      <div className="text-xs text-[#9b8e78] font-mono tabular-nums">
                        {selectedQty}x de{' '}
                        <strong className={bonusEval.hasPriceDrop ? 'text-[#78d9a6]' : 'text-[#f5ecda]'}>
                          {formatBRL(effectiveUnit)}/un.
                        </strong>
                      </div>
                      <div className="text-lg font-black font-mono text-[#e8c367] tabular-nums">
                        {formatBRL(effectiveUnit * selectedQty)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {bonusEval.tiers.map((t) => {
                      const reached = selectedQty >= t.minQuantity;
                      const isExact = selectedQty === t.minQuantity;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setModalQty(t.minQuantity)}
                          className={`px-2.5 py-1 rounded-[2px] text-[11px] font-mono font-black border transition cursor-pointer ${
                            isExact
                              ? 'bg-[#e8c367] text-[#140e07] border-[#f4dc9b]'
                              : reached
                              ? 'bg-[#173526] text-[#8ce6b5] border-[#4fa379]/60'
                              : 'bg-[#0b090e] text-[#b5a78e] border-[#c8a252]/25 hover:border-[#e8c367]/60 hover:text-[#f5ecda]'
                          }`}
                        >
                          {t.minQuantity}x
                        </button>
                      );
                    })}
                  </div>

                  {/* Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#c7baa2]">
                        {bonusEval.nextTier ? (
                          <>
                            Faltam{' '}
                            <strong className="text-[#e8c367] font-mono">
                              +{bonusEval.remainingForNext}
                            </strong>{' '}
                            para a próxima meta
                          </>
                        ) : (
                          <span className="text-[#78d9a6] font-bold">
                            Todas as metas liberadas!
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-bold text-[#78d9a6]">
                        {bonusEval.unlockedTiers.length}/{bonusEval.tiers.length} metas
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#09070c] rounded-full overflow-hidden border border-[#c8a252]/25">
                      <div
                        className="h-full bg-gradient-to-r from-[#c8a252] via-[#e8c367] to-[#78d9a6] transition-all duration-300"
                        style={{ width: `${bonusEval.progressPercent}%` }}
                      />
                    </div>
                    {(bonusEval.hasPriceDrop || previewTickets > 0) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {bonusEval.hasPriceDrop && (
                          <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-[2px] bg-[#102b1f] text-[#78d9a6] border border-[#4fa379]/50">
                            -{bonusEval.priceDropPercent}% · Economize {formatBRL(bonusEval.totalSavings)}
                          </span>
                        )}
                        {previewTickets > 0 && (
                          <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-[2px] bg-[#1a1410] text-[#f0d592] border border-[#c8a252]/40 flex items-center gap-1">
                            <Ticket size={11} />
                            +{previewTickets} {previewTickets === 1 ? 'ticket' : 'tickets'} no sorteio
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Full Interactive Tiers List */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-cinzel font-bold uppercase tracking-widest text-[#9b8e78]">
                    Clique em uma meta para selecionar a quantidade
                  </div>
                  {bonusEval.tiers.map((t) => {
                    const unlocked = bonusEval.unlockedTiers.some((u) => u.id === t.id);
                    const isActivePrice = bonusEval.activePriceTier?.id === t.id;
                    const hasTierPrice = tierHasPriceRule(t);
                    const tierUnitVal = hasTierPrice
                      ? computeTierEffectiveUnitPrice(numericPrice, t)
                      : numericPrice;
                    const tierPct =
                      hasTierPrice && numericPrice > 0 && tierUnitVal < numericPrice
                        ? Math.round(((numericPrice - tierUnitVal) / numericPrice) * 100)
                        : Number(t.discountPercent) || 0;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setModalQty(t.minQuantity)}
                        className={`w-full text-left flex items-start gap-2.5 text-xs px-3 py-2.5 rounded-[3px] cursor-pointer transition border ${
                          unlocked || isActivePrice
                            ? 'bg-[#122a1e]/90 text-[#b7f2d0] border-[#4fa379]/50'
                            : 'bg-[#120e18] text-[#bfb39d] border-[#c8a252]/20 hover:border-[#e8c367]/55'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">
                          {unlocked || isActivePrice ? (
                            <Check size={14} className="text-[#78d9a6]" />
                          ) : (
                            <span className="inline-block w-3.5 h-3.5 rounded-full border border-[#6d6253]" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-black text-[#e8c367]">
                              {t.minQuantity}+ un.
                            </span>
                            {hasTierPrice && (
                              <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded-[2px] bg-[#102b1f] text-[#78d9a6] border border-[#4fa379]/45">
                                {tierUnitVal > 0 ? `${formatBRL(tierUnitVal)}/un.` : `-${tierPct}%`}
                                {tierUnitVal > 0 && tierPct > 0 ? ` (-${tierPct}%)` : ''}
                              </span>
                            )}
                            {t.badge && (
                              <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-[#2a1f12] text-[#e8c367] border border-[#c8a252]/35 rounded-[2px]">
                                {t.badge}
                              </span>
                            )}
                          </div>
                          {t.bonusTitle && (
                            <div className={unlocked ? 'font-bold text-[#f5ecda]' : 'text-[#d7ccb8]'}>
                              {t.bonusTitle}
                            </div>
                          )}
                          {t.bonusDescription && (
                            <div className="text-[11px] text-[#9b8e78] leading-snug">
                              {t.bonusDescription}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="px-5 py-3.5 border-t border-[#c8a252]/25 bg-[#09070c] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBonusModalProductIdx(null)}
                  className="px-3.5 py-2.5 rounded-[3px] bg-[#16121d] hover:bg-[#221b2b] text-[#d7ccb8] border border-[#c8a252]/30 text-xs font-bold transition cursor-pointer"
                >
                  Manter {selectedQty}x
                </button>
                {!isOutOfStock && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(prod, activeVarIdx, selectedQty);
                        setAddedFeedbackIdx(bonusModalProductIdx);
                        setTimeout(() => setAddedFeedbackIdx(null), 1500);
                        setBonusModalProductIdx(null);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-[3px] bg-[#1a1524] hover:bg-[#261f33] text-[#f5ecda] border border-[#c8a252]/40 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add {selectedQty}x</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(prod, activeVarIdx, selectedQty);
                        setBonusModalProductIdx(null);
                        setCartStep('cart');
                        setIsCartDrawerOpen(true);
                      }}
                      className="arena-btn ld-forged-cta flex-1 py-2.5 px-3 rounded-[3px] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingCart size={14} />
                      <span>{isPreOrder ? `Reservar ${selectedQty}x` : `Comprar ${selectedQty}x`}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
