import React, { useState, useEffect, useMemo } from 'react';
import { X, ShoppingCart, Play, Image as ImageIcon, ChevronLeft, ChevronRight, Layers, Sword, Shield, Sparkles, ExternalLink, Copy, Check, Info, Calendar, Dices, Share2, Ticket, Gift, Plus, Minus, MapPin } from 'lucide-react';
import { ExclusiveProduct, ProductMediaItem, CardData, ProductPriceVariation, ProductIndividualCardItem, RafflePublicConfig } from '../types';
import { parseDeckFromCode, ParsedDeckData, DeckCardEntry } from '../deckUtils';
import {
  computeTierEffectiveUnitPrice,
  evaluateProductQuantityBonuses,
  formatBRL,
  formatTierRewardLabel,
  getOfficialProductShareUrl,
  isProductEligibleForUberlandiaPickup,
  parseBRLPrice,
  tierHasPriceRule
} from '../storeService';
import { formatRaffleDateBR, getProductRaffleUnitsPerTicket, getRaffleTicketRuleLabel, isProductEligibleForRaffle } from '../raffleService';
import { MulliganSimulatorModal } from './MulliganSimulatorModal';

interface ProductDetailModalProps {
  product: ExclusiveProduct | null;
  onClose: () => void;
  allCards: CardData[];
  onSelectCard?: (card: CardData) => void;
  initialVariationIndex?: number;
  onAddToCart?: (product: ExclusiveProduct, variationIndex: number, quantity?: number) => void;
  onBuyNow?: (product: ExclusiveProduct, variationIndex: number, quantity?: number) => void;
  raffleConfig?: RafflePublicConfig;
  allProducts?: ExclusiveProduct[];
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  allCards,
  onSelectCard,
  initialVariationIndex,
  onAddToCart,
  onBuyNow,
  raffleConfig,
  allProducts = []
}) => {
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedProductLink, setCopiedProductLink] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [addedToCartFeedback, setAddedToCartFeedback] = useState(false);
  const [showMulliganSimulator, setShowMulliganSimulator] = useState(false);
  const [inspectCustomCard, setInspectCustomCard] = useState<ProductIndividualCardItem | null>(null);
  const [selectedQuantity, setSelectedQuantity] = useState(1);

  // Extract all media items
  const mediaList: ProductMediaItem[] = useMemo(() => {
    if (!product) return [{ type: 'image', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe' }];
    if (product.mediaList && Array.isArray(product.mediaList) && product.mediaList.length > 0) {
      const valid = product.mediaList.filter(m => m && m.url && m.url.trim() !== '');
      if (valid.length > 0) return valid;
    }
    if (product.mediaUrl && product.mediaUrl.trim() !== '') {
      return [{ type: product.mediaType || 'image', url: product.mediaUrl }];
    }
    return [{ type: 'image', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe' }];
  }, [product]);

  // Parse card codes from Deck Builder code or code list
  const deckData: ParsedDeckData = useMemo(() => {
    if (!product) return { cards: [], mainCount: 0, sideCount: 0, heroCount: 0 };
    return parseDeckFromCode(product.cardCodes, allCards);
  }, [product?.cardCodes, allCards]);

  // Suporte a variações de preço (ex: Versão Normal vs Versão Full Foil)
  const priceVariations: ProductPriceVariation[] = useMemo(() => {
    if (!product?.priceVariations || !Array.isArray(product.priceVariations)) return [];
    return product.priceVariations.filter(v => v && v.name && v.name.trim() !== '');
  }, [product?.priceVariations]);

  const hasVariations = priceVariations.length > 0;

  // Estado da variação selecionada (inicia com initialVariationIndex, isDefault ou índice 0)
  const [selectedVariationIndex, setSelectedVariationIndex] = useState<number>(() => {
    if (typeof initialVariationIndex === 'number' && initialVariationIndex >= 0) {
      return initialVariationIndex;
    }
    if (!product?.priceVariations || product.priceVariations.length === 0) return 0;
    const defIdx = product.priceVariations.findIndex(v => v.isDefault);
    return defIdx >= 0 ? defIdx : 0;
  });

  // Sincroniza se o produto ou initialVariationIndex mudar
  useEffect(() => {
    if (typeof initialVariationIndex === 'number' && initialVariationIndex >= 0 && initialVariationIndex < priceVariations.length) {
      setSelectedVariationIndex(initialVariationIndex);
      return;
    }
    if (priceVariations.length > 0) {
      const defIdx = priceVariations.findIndex(v => v.isDefault);
      setSelectedVariationIndex(defIdx >= 0 ? defIdx : 0);
    } else {
      setSelectedVariationIndex(0);
    }
    setActiveMediaIndex(0);
  }, [product, initialVariationIndex, priceVariations.length]);

  const [showingVariationPhoto, setShowingVariationPhoto] = useState<boolean>(true);

  useEffect(() => {
    setShowingVariationPhoto(true);
    setSelectedQuantity(1);
  }, [selectedVariationIndex, product]);

  if (!product) return null;

  const activeVariationIndex = (selectedVariationIndex >= 0 && selectedVariationIndex < priceVariations.length)
    ? selectedVariationIndex
    : 0;

  const selectedVariation: ProductPriceVariation | null = hasVariations
    ? priceVariations[activeVariationIndex]
    : null;

  const currentMedia =
    showingVariationPhoto && selectedVariation?.imageUrl && selectedVariation.imageUrl.trim() !== ''
      ? { type: 'image' as const, url: selectedVariation.imageUrl.trim() }
      : mediaList[activeMediaIndex] || mediaList[0];

  const handleCopyDeckCode = () => {
    if (!deckData.rawDeckBuilderCode) return;
    navigator.clipboard.writeText(deckData.rawDeckBuilderCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const isButtonEnabled = product.isButtonActive !== false && product.isActive !== false;
  const currentPrice =
    selectedVariation && !product.sameVariationPrice && selectedVariation.price
      ? selectedVariation.price
      : product.price || selectedVariation?.price || '';
  const currentLink = (selectedVariation?.buttonLink && selectedVariation.buttonLink.trim() !== '')
    ? selectedVariation.buttonLink
    : product.buttonLink;
  const hasLink = Boolean(currentLink && currentLink.trim() !== '');

  const buttonText = selectedVariation?.buttonText || product.buttonText || (
    hasLink 
      ? (hasVariations ? `Comprar ${selectedVariation?.name}` : 'Comprar Agora')
      : 'Consultar Pré-Venda'
  );

  const raffleUnitsPerTicket = getProductRaffleUnitsPerTicket(product);
  const isRaffleEligible =
    raffleConfig?.isEnabled !== false &&
    isProductEligibleForRaffle(product, raffleConfig, allProducts.length > 0 ? allProducts : [product]);
  const hasBoosterBonus = Boolean(product.enableBoosterPreSaleBonus);
  const maxStock = selectedVariation?.stock !== undefined ? selectedVariation.stock : product.stock;
  const safeQuantity = Math.max(
    1,
    maxStock && maxStock > 0 ? Math.min(maxStock, selectedQuantity) : selectedQuantity
  );
  const numericUnitPrice = parseBRLPrice(currentPrice) || 0;
  const bonusEval = evaluateProductQuantityBonuses(product, safeQuantity, numericUnitPrice);
  const effectiveUnitPrice =
    hasBoosterBonus && bonusEval.effectiveUnitPrice > 0
      ? bonusEval.effectiveUnitPrice
      : numericUnitPrice;
  const previewTickets = isRaffleEligible ? Math.floor(safeQuantity / raffleUnitsPerTicket) : 0;

  const renderCardGrid = (entries: DeckCardEntry[]) => {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {entries.map((item, idx) => {
          const card = item.card;
          return (
            <div 
              key={idx}
              onClick={() => card && onSelectCard && onSelectCard(card)}
              className={`p-3 rounded-xl border flex items-center gap-3 transition-all duration-200 group ${
                card 
                  ? 'bg-slate-950/80 border-slate-800 hover:border-purple-500/60 cursor-pointer hover:bg-slate-850 hover:shadow-lg' 
                  : 'bg-slate-950/40 border-slate-850 opacity-70'
              }`}
            >
              {/* Quantity multiplier */}
              <span className="shrink-0 bg-purple-900/80 border border-purple-600/50 text-purple-200 font-mono font-bold text-xs px-2 py-1 rounded-md shadow-sm">
                {item.qty}x
              </span>

              {/* Card art or placeholder */}
              <div className="w-11 aspect-[63/88] rounded overflow-hidden shrink-0 bg-slate-900 border border-slate-800 flex items-center justify-center">
                {card?.imageUrl ? (
                  <img 
                    src={card.imageUrl} 
                    alt={card.name || ""} 
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-fill group-hover:scale-105 transition-transform" 
                  />
                ) : (
                  <Layers size={18} className="text-slate-600" />
                )}
              </div>

              {/* Card Info */}
              <div className="flex-1 min-w-0">
                <div className="font-bold text-sm text-white truncate group-hover:text-purple-300 transition-colors">
                  {card ? card.name : item.code}
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400 font-mono">
                  {card?.type && (
                    <span className={`font-semibold ${
                      card.type === 'Herói' ? 'text-red-400' :
                      card.type === 'Combatente' ? 'text-blue-400' :
                      card.type === 'Equipamento' ? 'text-green-400' :
                      'text-purple-400'
                    }`}>
                      {card.type}
                    </span>
                  )}
                  {card?.ct !== undefined && (
                    <span className="text-yellow-400 font-bold">CT {card.ct}</span>
                  )}
                  {(card?.attack !== undefined && card?.defense !== undefined && (card.type === 'Herói' || card.type === 'Combatente')) && (
                    <span className="text-slate-400">{card.attack}/{card.defense}</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 font-mono truncate">
                  {item.code}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="bg-slate-900 border border-purple-900/50 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-[0_0_50px_rgba(168,85,247,0.25)] overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-purple-900/30 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <span className="bg-purple-950 text-purple-300 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-purple-700/50">
              {product.badge || 'Produto Oficial'}
            </span>
            <h3 className="text-white font-bold text-base md:text-lg truncate max-w-[280px] sm:max-w-md">
              {product.title || 'Detalhes do Produto'}
            </h3>
          </div>
          <button 
            onClick={onClose}
            className="p-2 rounded-full bg-slate-800/80 hover:bg-purple-900/50 text-slate-400 hover:text-white transition"
            title="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 md:p-7 space-y-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Media Gallery (Left Side - 7 Cols on lg) */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-slate-800 shadow-xl flex items-center justify-center">
                {currentMedia?.type === 'video' ? (
                  <video 
                    key={currentMedia.url}
                    src={currentMedia.url} 
                    controls 
                    controlsList="nodownload noplaybackrate"
                    disablePictureInPicture
                    disableRemotePlayback
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    autoPlay 
                    loop 
                    muted 
                    playsInline 
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <img 
                    key={currentMedia?.url}
                    src={currentMedia?.url} 
                    alt={product.title}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    onContextMenu={(e) => e.preventDefault()}
                    className="w-full h-full object-contain select-none"
                  />
                )}

                {/* Media Counter Badge */}
                {mediaList.length > 1 && (
                  <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-sm text-white text-xs font-mono font-bold px-2.5 py-1 rounded-md border border-white/10">
                    {activeMediaIndex + 1} / {mediaList.length}
                  </div>
                )}
              </div>

              {/* Thumbnails strip */}
              {mediaList.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 custom-scrollbar">
                  {mediaList.map((m, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setShowingVariationPhoto(false);
                        setActiveMediaIndex(idx);
                      }}
                      className={`relative shrink-0 w-20 h-14 rounded-lg overflow-hidden border-2 transition-all duration-200 ${
                        !showingVariationPhoto && activeMediaIndex === idx 
                          ? 'border-purple-500 ring-2 ring-purple-500/50 scale-105' 
                          : 'border-slate-800 opacity-60 hover:opacity-100'
                      }`}
                    >
                      {m.type === 'video' ? (
                        <div className="w-full h-full bg-slate-950 flex items-center justify-center relative">
                          <video
                            src={m.url}
                            className="w-full h-full object-cover"
                            muted
                            controlsList="nodownload noplaybackrate"
                            disablePictureInPicture
                            disableRemotePlayback
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                          />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <Play size={16} className="text-white fill-white" />
                          </div>
                        </div>
                      ) : (
                        <img
                          src={m.url}
                          alt=""
                          draggable={false}
                          onDragStart={(e) => e.preventDefault()}
                          onContextMenu={(e) => e.preventDefault()}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Info and Purchase (Right Side - 5 Cols on lg) */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-5 bg-slate-950/50 border border-purple-900/20 p-5 rounded-xl">
              <div>
                <h2 className="text-2xl md:text-3xl font-black text-white leading-tight mb-3">
                  {product.title || 'Produto Exclusivo'}
                </h2>

                <div className="text-slate-300 text-sm md:text-base leading-relaxed whitespace-pre-line mb-6">
                  {product.description}
                </div>

                {deckData.isValid && (
                  <div className="mb-4 inline-flex items-center gap-2 bg-purple-950/70 border border-purple-800/60 px-3.5 py-1.5 rounded-lg text-purple-300 text-xs font-bold font-mono">
                    <Layers size={15} />
                    <span>
                      DECK PRÉ-MONTADO COM {deckData.totalCount} CARTAS
                      {deckData.totalSideCount > 0 ? ` (${deckData.totalMainCount} Principal + ${deckData.totalSideCount} Side)` : ''}
                    </span>
                  </div>
                )}

                {isRaffleEligible && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/50 flex items-start gap-2.5 text-xs">
                      <Ticket size={16} className="text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-black text-amber-300 uppercase tracking-wide">
                          Participa do Sorteio Oficial ({formatRaffleDateBR(raffleConfig?.drawDate)})
                        </div>
                        <p className="text-slate-300 mt-0.5 leading-snug">
                          Regra deste produto:{' '}
                          <strong className="text-amber-200">
                            {getRaffleTicketRuleLabel(raffleUnitsPerTicket, 'full')}
                          </strong>
                          {hasBoosterBonus && (
                            <span className="block text-amber-300 font-mono mt-0.5">
                              Com {safeQuantity}x selecionado(s):{' '}
                              {previewTickets > 0
                                ? `+${previewTickets} ticket${previewTickets > 1 ? 's' : ''} garantido${previewTickets > 1 ? 's' : ''}!`
                                : `adicione +${raffleUnitsPerTicket - (safeQuantity % raffleUnitsPerTicket)} para ganhar 1 ticket!`}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  )}

                {/* Bônus Progressivo por Quantidade (Pré-Venda de Booster) */}
                {hasBoosterBonus && bonusEval.tiers.length > 0 && (
                  <div className="mt-3 p-3.5 rounded-xl bg-slate-900/95 border border-amber-500/45 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                        <Gift size={14} className="text-amber-400 shrink-0" />
                        <span>Bônus por Quantidade de Boosters</span>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-400">
                        {bonusEval.unlockedTiers.length}/{bonusEval.tiers.length} liberada(s)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 bg-slate-950 border border-amber-500/40 rounded-lg p-1">
                        <button
                          type="button"
                          onClick={() => setSelectedQuantity((q) => Math.max(1, q - 1))}
                          className="w-7 h-7 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="min-w-[36px] text-center font-mono font-black text-sm text-white tabular-nums">
                          {safeQuantity}x
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedQuantity((q) =>
                              maxStock && maxStock > 0 ? Math.min(maxStock, q + 1) : q + 1
                            )
                          }
                          className="w-7 h-7 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <Plus size={13} />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {bonusEval.tiers.map((t) => {
                          const reached = safeQuantity >= t.minQuantity;
                          const isExact = safeQuantity === t.minQuantity;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                setSelectedQuantity(
                                  maxStock && maxStock > 0
                                    ? Math.min(maxStock, t.minQuantity)
                                    : t.minQuantity
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-black border transition cursor-pointer ${
                                isExact
                                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                                  : reached
                                  ? 'bg-emerald-950 text-emerald-300 border-emerald-500/60'
                                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-amber-400/60'
                              }`}
                            >
                              {t.minQuantity}x
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="h-2 w-full bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-300"
                          style={{ width: `${bonusEval.progressPercent}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {bonusEval.nextTier ? (
                          <>
                            Faltam{' '}
                            <strong className="text-amber-300 font-mono">
                              +{bonusEval.remainingForNext}
                            </strong>{' '}
                            un. para liberar:{' '}
                            <strong className="text-white">
                              {formatTierRewardLabel(bonusEval.nextTier, numericUnitPrice)}
                            </strong>
                          </>
                        ) : (
                          <span className="text-emerald-300 font-bold">
                            Todas as metas de bônus estão liberadas!
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-slate-800">
                      {bonusEval.tiers.map((t) => {
                        const unlocked = bonusEval.unlockedTiers.some((u) => u.id === t.id);
                        const isActivePrice = bonusEval.activePriceTier?.id === t.id;
                        const hasTierPrice = tierHasPriceRule(t);
                        const tierUnitVal = hasTierPrice
                          ? computeTierEffectiveUnitPrice(numericUnitPrice, t)
                          : numericUnitPrice;
                        const tierPct =
                          hasTierPrice && numericUnitPrice > 0 && tierUnitVal < numericUnitPrice
                            ? Math.round(((numericUnitPrice - tierUnitVal) / numericUnitPrice) * 100)
                            : Number(t.discountPercent) || 0;
                        return (
                          <div
                            key={t.id}
                            onClick={() =>
                              setSelectedQuantity(
                                maxStock && maxStock > 0
                                  ? Math.min(maxStock, t.minQuantity)
                                  : t.minQuantity
                              )
                            }
                            className={`p-2 rounded-lg border text-xs flex items-start gap-2 cursor-pointer transition ${
                              unlocked || isActivePrice
                                ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-100'
                                : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-amber-500/40'
                            }`}
                          >
                            <span className="mt-0.5 shrink-0">
                              {unlocked || isActivePrice ? (
                                <Check size={13} className="text-emerald-400" />
                              ) : (
                                <span className="inline-block w-3 h-3 rounded-full border border-slate-600" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="font-mono font-black text-amber-300">
                                  {t.minQuantity}+ un.:
                                </span>
                                {hasTierPrice && (
                                  <span className="text-[11px] font-mono font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/45">
                                    {tierUnitVal > 0 ? `${formatBRL(tierUnitVal)}/un.` : `-${tierPct}%`}
                                    {tierUnitVal > 0 && tierPct > 0 ? ` (-${tierPct}%)` : ''}
                                  </span>
                                )}
                                {t.bonusTitle && (
                                  <span className="font-bold text-white">{t.bonusTitle}</span>
                                )}
                                {t.badge && (
                                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">
                                    {t.badge}
                                  </span>
                                )}
                              </div>
                              {t.bonusDescription && (
                                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                                  {t.bonusDescription}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Buy Action & Variations */}
              <div className="pt-4 border-t border-slate-800/80 flex flex-col gap-4">
                
                {/* Seletor de Variações de Preço (ex: Versão Normal vs Versão Full Foil) */}
                {hasVariations && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                        <Sparkles size={14} className="text-amber-400" />
                        <span>Escolha a Versão:</span>
                      </label>
                      <span className="text-[11px] text-slate-400 font-medium font-mono">
                        {priceVariations.length} opções
                      </span>
                    </div>

                    {priceVariations.length > 4 && (
                      <select
                        value={activeVariationIndex}
                        onChange={(e) => {
                          setSelectedVariationIndex(Number(e.target.value));
                          setShowingVariationPhoto(true);
                        }}
                        className="w-full bg-slate-950 border border-purple-500/40 focus:border-purple-400 rounded-xl px-3 py-2 text-xs text-white font-bold outline-none cursor-pointer"
                      >
                        {priceVariations.map((variation, idx) => {
                          const vPriceStr = product.sameVariationPrice
                            ? product.price || variation.price || ''
                            : variation.price || product.price || '';
                          const formattedP = vPriceStr.startsWith('R$') ? vPriceStr : `R$ ${vPriceStr}`;
                          return (
                            <option key={idx} value={idx}>
                              {idx + 1}. {variation.name} — {formattedP}
                            </option>
                          );
                        })}
                      </select>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                      {priceVariations.map((variation, idx) => {
                        const isSelected = activeVariationIndex === idx;
                        const isFoil = (variation.name || '').toLowerCase().includes('foil') || 
                                       (variation.badge || '').toLowerCase().includes('foil');
                        const isWithPlaymat =
                          (variation.name || '').toLowerCase().includes('com playmat') ||
                          (variation.badge || '').toLowerCase().includes('com playmat');

                        return (
                          <div
                            key={idx}
                            onClick={() => {
                              setSelectedVariationIndex(idx);
                              setShowingVariationPhoto(true);
                            }}
                            className={`p-3 rounded-xl border-2 transition-all duration-200 cursor-pointer relative flex flex-col justify-between gap-1.5 text-left ${
                              isSelected
                                ? 'bg-gradient-to-br from-purple-950/90 via-slate-900 to-indigo-950/90 border-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.35)] ring-1 ring-purple-400'
                                : 'bg-slate-900/70 border-slate-800 hover:border-slate-700 hover:bg-slate-850'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  isSelected ? 'border-purple-400 bg-purple-600' : 'border-slate-600 bg-slate-950'
                                }`}>
                                  {isSelected && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                                </div>
                                {variation.imageUrl && (
                                  <img
                                    src={variation.imageUrl}
                                    alt={variation.name}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-8 rounded-lg object-cover border border-white/20 shrink-0"
                                  />
                                )}
                                <span className={`font-bold text-sm truncate ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                                  {variation.name}
                                </span>
                              </div>

                              {/* Badge da Variação */}
                              {(variation.badge || isFoil || isWithPlaymat) && (
                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1 border shadow-sm ${
                                  isWithPlaymat
                                    ? 'bg-emerald-950 text-emerald-300 border-emerald-500/60'
                                    : isFoil
                                    ? 'bg-gradient-to-r from-amber-500/25 to-yellow-500/25 text-yellow-300 border-yellow-500/50'
                                    : 'bg-purple-950 text-purple-300 border-purple-700/60'
                                }`}>
                                  {isFoil && <Sparkles size={10} className="text-yellow-400" />}
                                  <span>{variation.badge || (isWithPlaymat ? 'Com Playmat' : 'Full Foil')}</span>
                                </span>
                              )}
                            </div>

                            {variation.description && (
                              <p className="text-[11px] text-slate-400 leading-tight pl-6">
                                {variation.description}
                              </p>
                            )}

                            <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 pl-6 mt-0.5">
                              <span className="text-[10px] text-slate-400 font-medium">Preço desta versão:</span>
                              <span className={`font-black font-mono text-base ${isSelected ? 'text-emerald-400 font-bold' : 'text-slate-300'}`}>
                                {(() => {
                                  const vPriceStr = product.sameVariationPrice
                                    ? product.price || variation.price || ''
                                    : variation.price || product.price || '';
                                  return vPriceStr.startsWith('R$') ? vPriceStr : `R$ ${vPriceStr}`;
                                })()}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Exibição do Preço Selecionado */}
                {currentPrice && currentPrice.trim() !== '' && (
                  <div className="flex items-center justify-between gap-3 bg-slate-900/90 border border-emerald-500/40 px-4 py-3 rounded-xl shadow-inner">
                    <div>
                      <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block">
                        {hasBoosterBonus && (safeQuantity > 1 || bonusEval.hasPriceDrop)
                          ? `Total (${safeQuantity}x ${formatBRL(effectiveUnitPrice)}/un.):`
                          : hasVariations
                          ? `Valor da Versão (${selectedVariation?.name}):`
                          : 'Valor do Produto:'}
                      </span>
                      {hasBoosterBonus && bonusEval.hasPriceDrop && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[11px] font-mono text-slate-400 line-through">
                            {formatBRL(numericUnitPrice)}/un.
                          </span>
                          <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            -{bonusEval.priceDropPercent}% · Economize {formatBRL(bonusEval.totalSavings)}
                          </span>
                        </div>
                      )}
                      {hasVariations && selectedVariation?.badge && (
                        <span className="text-[10px] text-amber-300 font-mono flex items-center gap-1 mt-0.5">
                          <Sparkles size={10} /> {selectedVariation.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      {hasBoosterBonus && bonusEval.hasPriceDrop && numericUnitPrice > 0 && (
                        <span className="block text-xs font-mono text-slate-500 line-through">
                          {formatBRL(numericUnitPrice * safeQuantity)}
                        </span>
                      )}
                      <span className="text-2xl font-black text-emerald-400 font-mono">
                        {hasBoosterBonus && (safeQuantity > 1 || bonusEval.hasPriceDrop) && effectiveUnitPrice > 0
                          ? formatBRL(effectiveUnitPrice * safeQuantity)
                          : currentPrice.startsWith('R$')
                          ? currentPrice
                          : `R$ ${currentPrice}`}
                      </span>
                    </div>
                  </div>
                )}

                {/* Aviso de Pré-Venda / Lançamento */}
                {(product.isPreOrder || product.preOrderReleaseDate || (!hasLink && product.noLinkMessage)) && (
                  <div className="p-3.5 rounded-xl bg-purple-950/60 border border-purple-800/60 flex items-center gap-3 text-left">
                    <Calendar size={22} className="text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                        {product.isPreOrder ? 'Lote Oficial de Pré-Venda' : 'Previsão de Envio / Lançamento'}
                      </div>
                      <div className="text-sm font-black text-amber-400">
                        {product.preOrderReleaseDate || product.noLinkMessage || 'Reserva Garantida · Envio via Correios c/ Rastreio'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Retirada com o Vendedor — Somente em Uberlândia */}
                {isProductEligibleForUberlandiaPickup(product) && (
                  <div className="p-3.5 rounded-xl bg-emerald-950/45 border border-emerald-500/45 flex items-start gap-3 text-left">
                    <MapPin size={20} className="text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-black text-emerald-300 uppercase tracking-wide">
                          Retirar com o Vendedor (Grátis)
                        </span>
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/50">
                          Somente em Uberlândia
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                        Disponível exclusivamente para retirada presencial em <strong className="text-white">Uberlândia - MG</strong>. Selecione esta opção no carrinho ou informe seu CEP de Uberlândia.
                      </p>
                    </div>
                  </div>
                )}

                {isButtonEnabled ? (
                  onBuyNow && product.allowInternalCheckout !== false ? (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      {onAddToCart && (
                        <button
                          type="button"
                          onClick={() => {
                            onAddToCart(product, activeVariationIndex, hasBoosterBonus ? safeQuantity : 1);
                            setAddedToCartFeedback(true);
                            setTimeout(() => setAddedToCartFeedback(false), 1800);
                          }}
                          className={`py-3.5 px-4 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 border cursor-pointer ${
                            addedToCartFeedback
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                          }`}
                        >
                          {addedToCartFeedback ? (
                            <>
                              <Check size={16} />
                              <span>No Carrinho!</span>
                            </>
                          ) : (
                            <>
                              <ShoppingCart size={16} />
                              <span>
                                {hasBoosterBonus && safeQuantity > 1
                                  ? `Por ${safeQuantity}x no Carrinho`
                                  : 'Por no Carrinho'}
                              </span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onBuyNow(product, activeVariationIndex, hasBoosterBonus ? safeQuantity : 1)
                        }
                        className="flex-1 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-4 px-6 rounded-xl transition-all duration-300 flex items-center justify-center gap-2.5 shadow-lg shadow-purple-900/50 hover:scale-[1.02] active:scale-[0.98] text-sm sm:text-base cursor-pointer"
                      >
                        <ShoppingCart size={20} />
                        <span>
                          {hasBoosterBonus && safeQuantity > 1
                            ? `Reservar ${safeQuantity}x (PIX / Cartão)`
                            : hasVariations
                            ? `Comprar ${selectedVariation?.name} (PIX / Cartão)`
                            : buttonText}
                        </span>
                      </button>
                    </div>
                  ) : hasLink ? (
                    <a 
                      href={currentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-4 px-6 rounded-xl transition-all duration-300 flex items-center justify-center gap-2.5 shadow-lg shadow-purple-900/50 hover:scale-[1.02] active:scale-[0.98] text-base"
                    >
                      <ShoppingCart size={20} />
                      <span>{buttonText}</span>
                      <ExternalLink size={16} className="opacity-70 ml-1" />
                    </a>
                  ) : (
                    <button 
                      type="button"
                      onClick={() => setShowNotice(true)}
                      className="w-full bg-gradient-to-r from-amber-600 via-purple-600 to-indigo-600 hover:from-amber-500 hover:via-purple-500 hover:to-indigo-500 text-white font-bold py-4 px-6 rounded-xl transition-all duration-300 flex items-center justify-center gap-2.5 shadow-lg shadow-purple-900/50 hover:scale-[1.02] active:scale-[0.98] text-base cursor-pointer"
                    >
                      <Calendar size={20} className="text-amber-300" />
                      <span>{buttonText}</span>
                    </button>
                  )
                ) : (
                  <div className="w-full py-3.5 px-4 rounded-xl bg-slate-800/60 border border-slate-700/50 text-slate-400 text-xs text-center font-medium">
                    Vendas temporariamente indisponíveis
                  </div>
                )}

                {/* Botão de Compartilhar Link Direto do Produto */}
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = getOfficialProductShareUrl(
                      product,
                      hasVariations ? activeVariationIndex : undefined
                    );
                    navigator.clipboard.writeText(shareUrl);
                    setCopiedProductLink(true);
                    setTimeout(() => setCopiedProductLink(false), 2500);
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 border cursor-pointer ${
                    copiedProductLink
                      ? 'bg-emerald-950/90 border-emerald-500 text-emerald-300'
                      : 'bg-slate-900/90 hover:bg-slate-800 border-purple-500/40 text-purple-200'
                  }`}
                >
                  {copiedProductLink ? (
                    <>
                      <Check size={14} className="text-emerald-400" />
                      <span>Link do Produto Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Share2 size={14} className="text-purple-400" />
                      <span>Compartilhar Link deste Produto</span>
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>

          {/* ===================================================================== */}
          {/* IMAGENS INDIVIDUAIS DAS CARTAS DO PRODUTO (DO SITE OU NOVAS EXCLUSIVAS) */}
          {/* ===================================================================== */}
          {Array.isArray(product.productCards) && product.productCards.length > 0 && (
            <div className="border-t border-cyan-500/30 pt-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/80 border border-cyan-500/30 p-4 rounded-xl">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="text-cyan-400" size={20} />
                    <h4 className="text-lg md:text-xl font-bold text-white tracking-wide">
                      Imagens Individuais das Cartas do Produto
                    </h4>
                    <span className="bg-cyan-950 text-cyan-300 border border-cyan-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      {product.productCards.reduce((acc, c) => acc + (c.quantity || 1), 0)} Cartas
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Clique em qualquer carta abaixo para ampliar a imagem individual ou inspecionar seus detalhes.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {product.productCards.map((pc, idx) => {
                  const matchedInCatalog =
                    pc.source === 'catalog' && pc.cardCode
                      ? allCards.find((c) => c.code === pc.cardCode)
                      : allCards.find(
                          (c) =>
                            (pc.cardCode && c.code === pc.cardCode) ||
                            c.name.toLowerCase() === (pc.name || '').toLowerCase()
                        );
                  const displayCollection = pc.collection || matchedInCatalog?.collection || 'Natal Macroversal';
                  return (
                    <div
                      key={pc.id || idx}
                      onClick={() => {
                        setInspectCustomCard(pc);
                      }}
                      className="group bg-slate-950/90 border border-slate-800 hover:border-cyan-400/70 rounded-xl overflow-hidden cursor-pointer transition-all duration-200 hover:-translate-y-1 shadow-md flex flex-col"
                    >
                      <div className="relative aspect-[63/88] w-full bg-slate-950 overflow-hidden">
                        {pc.imageUrl ? (
                          <img
                            src={pc.imageUrl}
                            alt={pc.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-fill group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-600">
                            <ImageIcon size={28} />
                          </div>
                        )}
                        <span
                          className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shadow ${
                            pc.source === 'custom_new' && !pc.cardCode
                              ? 'bg-emerald-600/95 text-white border border-emerald-400/50'
                              : 'bg-purple-600/95 text-white border border-purple-400/50'
                          }`}
                        >
                          {displayCollection}
                        </span>
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/85 border border-white/15 text-emerald-400 font-mono font-black text-xs">
                          {pc.quantity || 1}x
                        </span>
                      </div>
                      <div className="p-2.5 flex-1 flex flex-col justify-between">
                        <div className="text-xs font-bold text-white truncate group-hover:text-cyan-300 transition">
                          {pc.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {pc.cardCode ? `${pc.cardCode} • ${displayCollection}` : displayCollection}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Deck List Section (if valid deck cards exist) */}
          {deckData.isValid && (
            <div className="border-t border-purple-900/30 pt-6 space-y-6">
              
              {/* Header with Copy Action */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/70 border border-purple-900/30 p-4 rounded-xl">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Layers className="text-purple-400" size={20} />
                    <h4 className="text-lg md:text-xl font-bold text-white tracking-wide">
                      Composição do Deck
                    </h4>
                    {deckData.isDeckBuilderCode && (
                      <span className="bg-purple-900/60 text-purple-300 border border-purple-700/40 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                        Criador de Deck
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Clique em qualquer carta para ver todos os detalhes e efeitos completos.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMulliganSimulator(true)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-xs bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400/50 transition-all shadow-md cursor-pointer"
                    title="Simular Mão Inicial de 5 cartas e Mulligan deste Deck"
                  >
                    <Dices size={16} />
                    <span>Simular Mão Inicial (5 Cartas)</span>
                  </button>

                  {deckData.rawDeckBuilderCode && (
                    <button
                      onClick={handleCopyDeckCode}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-xs transition-all shadow-md ${
                        copiedCode
                          ? 'bg-emerald-600 text-white border border-emerald-400 shadow-emerald-950/50'
                          : 'bg-purple-600/80 hover:bg-purple-600 text-white border border-purple-500/50 hover:scale-[1.02] active:scale-[0.98]'
                      }`}
                      title="Copiar código do deck para o Criador de Deck"
                    >
                      {copiedCode ? (
                        <>
                          <Check size={16} className="text-white" />
                          <span>Código do Deck Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={16} />
                          <span>Copiar Código do Deck</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Main Deck */}
              {deckData.mainDeck.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h5 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                      Deck Principal ({deckData.totalMainCount} cartas)
                    </h5>
                  </div>
                  {renderCardGrid(deckData.mainDeck)}
                </div>
              )}

              {/* Side Deck */}
              {deckData.sideDeck.length > 0 && (
                <div className="border-t border-slate-800/80 pt-5">
                  <div className="flex items-center justify-between mb-3">
                    <h5 className="text-sm font-bold text-amber-300 uppercase tracking-wider flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                      Side Deck ({deckData.totalSideCount} cartas)
                    </h5>
                  </div>
                  {renderCardGrid(deckData.sideDeck)}
                </div>
              )}

              {/* Unrecognized codes notice if any */}
              {deckData.missingCodes.length > 0 && (
                <div className="bg-amber-950/30 border border-amber-800/40 rounded-lg p-3 text-xs text-amber-300 flex items-start gap-2">
                  <Info size={16} className="shrink-0 mt-0.5 text-amber-400" />
                  <div>
                    <span className="font-bold">Alguns códigos não foram encontrados no banco atual: </span>
                    <span className="font-mono text-amber-200">{deckData.missingCodes.join(', ')}</span>
                  </div>
                </div>
              )}

            </div>
          )}
        </div>
      </div>

      {/* Lightbox para Ampliar Imagem Individual de Carta do Produto */}
      {inspectCustomCard && (() => {
        const linkedCatalogCard =
          inspectCustomCard.cardCode
            ? allCards.find((c) => c.code === inspectCustomCard.cardCode)
            : allCards.find((c) => c.name.toLowerCase() === (inspectCustomCard.name || '').toLowerCase());
        const cardCol = inspectCustomCard.collection || linkedCatalogCard?.collection || 'Natal Macroversal';
        return (
          <div
            className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
            onClick={() => setInspectCustomCard(null)}
          >
            <div
              className="bg-slate-900 border border-cyan-500/50 rounded-2xl max-w-[420px] w-full p-4 sm:p-5 relative shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-600/30 text-emerald-300 border border-emerald-500/40">
                      {cardCol}
                    </span>
                    {inspectCustomCard.cardCode && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-purple-900/50 text-purple-300 border border-purple-500/30">
                        {inspectCustomCard.cardCode}
                      </span>
                    )}
                  </div>
                  <h4 className="text-base font-black text-white mt-1 truncate">
                    {inspectCustomCard.name} ({inspectCustomCard.quantity || 1}x)
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectCustomCard(null)}
                  className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="w-full rounded-xl overflow-hidden shadow-xl border border-slate-800/80">
                <img
                  src={inspectCustomCard.imageUrl}
                  alt={inspectCustomCard.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto max-h-[72vh] object-fill block mx-auto"
                />
              </div>

              {linkedCatalogCard && onSelectCard && (
                <button
                  type="button"
                  onClick={() => {
                    const cardWithThisImage: CardData = {
                      ...linkedCatalogCard,
                      imageUrl: inspectCustomCard.imageUrl || linkedCatalogCard.imageUrl,
                      collection: cardCol
                    };
                    setInspectCustomCard(null);
                    onSelectCard(cardWithThisImage);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase tracking-wider transition shadow-md cursor-pointer"
                >
                  Ver Ficha Completa da Carta no Catálogo ({linkedCatalogCard.code})
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* On-screen Notice Modal when there's no link */}
      {showNotice && (
        <div 
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setShowNotice(false)}
        >
          <div 
            className="bg-slate-900 border-2 border-purple-500/70 rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-[0_0_50px_rgba(168,85,247,0.5)] text-center relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-purple-500 to-indigo-500"></div>
            
            <button 
              onClick={() => setShowNotice(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-full bg-slate-800/80 hover:bg-slate-700 transition"
            >
              <X size={18} />
            </button>

            <div className="w-16 h-16 rounded-2xl bg-purple-950/80 border border-purple-500/40 text-purple-300 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-purple-950">
              <Calendar size={32} className="text-amber-400 animate-pulse" />
            </div>

            <div className="inline-block bg-purple-950/90 text-purple-300 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-purple-700/50 mb-2">
              Aviso de Lançamento
            </div>

            <h4 className="text-xl sm:text-2xl font-black text-white mb-2">
              {product.title || 'Produto Oficial'}
            </h4>

            {hasVariations && selectedVariation && (
              <div className="mb-2 px-3 py-1.5 rounded-lg bg-purple-950/70 border border-purple-700/60 inline-flex items-center gap-2 text-xs font-mono text-purple-200">
                <span>Versão: <strong className="text-white">{selectedVariation.name}</strong></span>
                <span className="text-emerald-400 font-bold">
                  ({selectedVariation.price.startsWith('R$') ? selectedVariation.price : `R$ ${selectedVariation.price}`})
                </span>
              </div>
            )}

            <div className="my-5 p-4 rounded-xl bg-slate-950 border border-purple-500/40 shadow-inner">
              <p className="text-lg sm:text-xl font-black text-amber-400 tracking-wide uppercase">
                {product.noLinkMessage || 'PRÉ VENDA ABRE EM 15/10'}
              </p>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 mb-6 leading-relaxed">
              Este item ainda não possui link de compra direta. Fique atento às nossas novidades para não perder a data de abertura!
            </p>

            <button
              onClick={() => setShowNotice(false)}
              className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold transition shadow-lg shadow-purple-900/40"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Mulligan Hand Simulator Modal */}
      {showMulliganSimulator && deckData.isValid && (
        <MulliganSimulatorModal
          isOpen={showMulliganSimulator}
          onClose={() => setShowMulliganSimulator(false)}
          deck={deckData.mainDeck.flatMap(entry =>
            entry.card ? Array(entry.qty).fill(entry.card) : []
          )}
          sideDeck={deckData.sideDeck.flatMap(entry =>
            entry.card ? Array(entry.qty).fill(entry.card) : []
          )}
          deckTitle={product.title}
          onInspectCard={onSelectCard}
        />
      )}
    </div>
  );
};
