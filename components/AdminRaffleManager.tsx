import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Ticket,
  Trophy,
  Gift,
  Calendar,
  Users,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Check,
  X,
  Search,
  Upload,
  Sparkles,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  ShieldCheck,
  AlertTriangle,
  BarChart3,
  Save,
  Loader2,
  Clock,
  FlaskConical,
  Award,
  CheckSquare
} from 'lucide-react';
import {
  ExclusiveProduct,
  RaffleAdminData,
  RaffleDrawResult,
  RaffleManualParticipant,
  RafflePublicConfig,
  StoreOrder
} from '../types';
import {
  DEFAULT_RAFFLE_ADMIN_DATA,
  DEFAULT_RAFFLE_PRIZE_IMAGE,
  DEFAULT_RAFFLE_PUBLIC_CONFIG,
  RafflePoolSnapshot,
  RaffleTicketEntry,
  buildRafflePool,
  buildSampleTestRafflePool,
  computeDefaultEligibleProductIds,
  computeTicketsForSingleCartItem,
  createOfficialDrawRecord,
  formatRaffleDateBR,
  getCartItemRaffleUnitsPerTicket,
  getDaysUntilRaffle,
  getEffectiveEligibleProductIdSet,
  getProductRaffleKey,
  isCartItemEligibleForRaffle,
  isOrderConsideredPaid,
  isProductPlaymat,
  pickFairRandomIndex,
  resolveOrderRaffleStatus,
  runStatisticalFairnessTest,
  saveRaffleAdminData,
  saveRafflePublicConfig,
  subscribeRaffleAdminData,
  subscribeRafflePublicConfig
} from '../raffleService';
import {
  ORDER_STATUS_LABELS,
  formatBRL,
  subscribeAllStoreOrders,
  uploadMarketplaceImage
} from '../storeService';

interface AdminRaffleManagerProps {
  products: ExclusiveProduct[];
  initialTab?: 'sortear' | 'produtos' | 'pedidos' | 'externos' | 'config';
}

const REEL_CARD_WIDTH = 184;
const REEL_CARD_GAP = 12;
const REEL_STRIDE = REEL_CARD_WIDTH + REEL_CARD_GAP;
const REEL_TOTAL_SLOTS = 64;
const REEL_WINNER_SLOT_INDEX = 50;

export const AdminRaffleManager: React.FC<AdminRaffleManagerProps> = ({
  products,
  initialTab = 'sortear'
}) => {
  const [subTab, setSubTab] = useState<'sortear' | 'produtos' | 'pedidos' | 'externos' | 'config'>(
    initialTab
  );

  // Live Firestore State
  const [publicConfig, setPublicConfig] = useState<RafflePublicConfig>(DEFAULT_RAFFLE_PUBLIC_CONFIG);
  const [adminData, setAdminData] = useState<RaffleAdminData>(DEFAULT_RAFFLE_ADMIN_DATA);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Config Tab Draft
  const [draftConfig, setDraftConfig] = useState<RafflePublicConfig>(DEFAULT_RAFFLE_PUBLIC_CONFIG);
  const [uploadingPrizeImg, setUploadingPrizeImg] = useState(false);

  // Products Tab Search
  const [productSearch, setProductSearch] = useState('');

  // Orders Tab Filters & Custom Ticket Inputs
  const [orderFilter, setOrderFilter] = useState<'pending_retro' | 'active' | 'all'>('pending_retro');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderCustomTicketsDraft, setOrderCustomTicketsDraft] = useState<Record<string, string>>({});

  // External Manual Participant Form
  const [manualName, setManualName] = useState('');
  const [manualTickets, setManualTickets] = useState('1');
  const [manualContact, setManualContact] = useState('');
  const [manualNote, setManualNote] = useState('');

  // Draw Roulette & Testing State
  const [drawMode, setDrawMode] = useState<'test' | 'official'>('test');
  const [useSamplePoolInTest, setUseSamplePoolInTest] = useState(false);
  const [officialSafetyConfirmed, setOfficialSafetyConfirmed] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreenStage, setIsFullscreenStage] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const [reelTickets, setReelTickets] = useState<RaffleTicketEntry[]>([]);
  const [lastDrawnResult, setLastDrawnResult] = useState<RaffleDrawResult | null>(null);
  const [testDrawHistory, setTestDrawHistory] = useState<RaffleDrawResult[]>([]);
  const [fairnessReport, setFairnessReport] = useState<
    Array<{
      participantKey: string;
      name: string;
      ticketsCount: number;
      expectedPct: number;
      wins: number;
      observedPct: number;
    }>
  >([]);

  const reelViewportRef = useRef<HTMLDivElement | null>(null);
  const reelTrackRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const spinTweenRef = useRef<gsap.core.Tween | null>(null);

  // Subscribe to Firestore collections
  useEffect(() => {
    const unsubPublic = subscribeRafflePublicConfig((cfg) => {
      setPublicConfig(cfg);
      setDraftConfig(cfg);
    });
    const unsubAdmin = subscribeRaffleAdminData(
      (data) => {
        setAdminData(data);
      },
      (err) => {
        console.warn('Erro ao carregar raffleAdmin:', err);
      }
    );
    const unsubOrders = subscribeAllStoreOrders(
      (list) => {
        setOrders(list);
        setLoadingOrders(false);
      },
      () => setLoadingOrders(false)
    );
    return () => {
      unsubPublic();
      unsubAdmin();
      unsubOrders();
      spinTweenRef.current?.kill();
    };
  }, []);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  // Eligible product set (defaults to Playmats onwards until admin customizes)
  const eligibleProductSet = useMemo(
    () => getEffectiveEligibleProductIdSet(publicConfig, products),
    [publicConfig, products]
  );

  // Real ticket pool (Active Orders + Manual Off-site Participants)
  const realPool = useMemo<RafflePoolSnapshot>(
    () => buildRafflePool(orders, publicConfig, adminData, products),
    [orders, publicConfig, adminData, products]
  );

  // Sample test pool (8 mock participants, 30 tickets)
  const samplePool = useMemo<RafflePoolSnapshot>(() => buildSampleTestRafflePool(), []);

  // Effective pool used by the draw stage
  const activeDrawPool = useMemo<RafflePoolSnapshot>(() => {
    if (drawMode === 'test' && (useSamplePoolInTest || realPool.totalTickets === 0)) {
      return samplePool;
    }
    return realPool;
  }, [drawMode, useSamplePoolInTest, realPool, samplePool]);

  const isUsingSampleData =
    drawMode === 'test' && (useSamplePoolInTest || realPool.totalTickets === 0);

  // Helper to persist both adminData and aggregate public counts cleanly
  const persistRaffleChanges = async (
    nextPublic: RafflePublicConfig,
    nextAdmin: RaffleAdminData,
    successMsg?: string
  ) => {
    setSaving(true);
    try {
      const nextPool = buildRafflePool(orders, nextPublic, nextAdmin, products);
      const syncedPublic: RafflePublicConfig = {
        ...nextPublic,
        totalTicketsActive: nextPool.totalTickets,
        totalParticipantsActive: nextPool.totalParticipants
      };
      await Promise.all([
        saveRaffleAdminData(nextAdmin),
        saveRafflePublicConfig(syncedPublic)
      ]);
      setPublicConfig(syncedPublic);
      setDraftConfig(syncedPublic);
      setAdminData(nextAdmin);
      if (successMsg) showToast(successMsg, 'ok');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao salvar dados do sorteio no Firebase.', 'err');
    } finally {
      setSaving(false);
    }
  };

  // --- AUDIO FEEDBACK (WEB AUDIO API) ---
  const playTickSound = (pitch = 620) => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.032);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.038);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch {
      // Ignore audio errors
    }
  };

  const playWinnerFanfare = () => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();

      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = ctx.currentTime + i * 0.09;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.58);
      });
    } catch {
      // Ignore audio errors
    }
  };

  // --- HANDLERS: ELIGIBLE PRODUCTS ---
  const handleToggleEligibleProduct = async (productKey: string) => {
    const nextSet = new Set(eligibleProductSet);
    if (nextSet.has(productKey)) {
      nextSet.delete(productKey);
    } else {
      nextSet.add(productKey);
    }
    const nextPublic: RafflePublicConfig = {
      ...publicConfig,
      eligibleProductIds: Array.from(nextSet),
      eligibleProductsInitialized: true
    };
    await persistRaffleChanges(nextPublic, adminData, 'Produtos participantes atualizados!');
  };

  const handleApplyPlaymatOnwardsRule = async () => {
    const defaultIds = computeDefaultEligibleProductIds(products);
    const nextPublic: RafflePublicConfig = {
      ...publicConfig,
      eligibleProductIds: defaultIds,
      eligibleProductsInitialized: true
    };
    await persistRaffleChanges(
      nextPublic,
      adminData,
      `Regra aplicada: ${defaultIds.length} produto(s) marcados dos Playmats em diante.`
    );
  };

  const handleSelectAllProducts = async (selectAll: boolean) => {
    const ids = selectAll ? products.map((p) => getProductRaffleKey(p)) : [];
    const nextPublic: RafflePublicConfig = {
      ...publicConfig,
      eligibleProductIds: ids,
      eligibleProductsInitialized: true
    };
    await persistRaffleChanges(
      nextPublic,
      adminData,
      selectAll ? 'Todos os produtos foram marcados.' : 'Todos os produtos foram desmarcados.'
    );
  };

  // --- HANDLERS: ORDERS & RETROACTIVE TICKETS ---
  const handleToggleOrderIncluded = async (
    order: StoreOrder,
    nextIncluded: boolean,
    customTickets?: number
  ) => {
    const existing = adminData.orderTicketOverrides?.[order.id];
    const autoTickets = resolveOrderRaffleStatus(order, publicConfig, adminData, products).autoTickets;
    const finalCustom =
      typeof customTickets === 'number'
        ? Math.max(0, Math.round(customTickets))
        : existing?.customTickets !== undefined
          ? existing.customTickets
          : autoTickets > 0
            ? undefined
            : Math.max(
                1,
                (order.items || []).reduce((acc, it) => acc + Math.max(1, it.quantity || 1), 0)
              );

    const nextOverrides = {
      ...(adminData.orderTicketOverrides || {}),
      [order.id]: {
        orderId: order.id,
        included: nextIncluded,
        ...(finalCustom !== undefined ? { customTickets: finalCustom } : {}),
        activatedAt: nextIncluded ? new Date().toISOString() : existing?.activatedAt
      }
    };

    await persistRaffleChanges(
      publicConfig,
      { ...adminData, orderTicketOverrides: nextOverrides },
      nextIncluded
        ? `Tickets do pedido ${order.id} ativados no sorteio!`
        : `Pedido ${order.id} removido do sorteio.`
    );
  };

  const handleSaveOrderCustomTickets = async (order: StoreOrder) => {
    const raw = orderCustomTicketsDraft[order.id];
    if (raw === undefined) return;
    const parsed = Math.max(0, Math.round(Number(raw) || 0));
    const currentStatus = resolveOrderRaffleStatus(order, publicConfig, adminData, products);
    const nextOverrides = {
      ...(adminData.orderTicketOverrides || {}),
      [order.id]: {
        orderId: order.id,
        included: parsed > 0 ? true : false,
        customTickets: parsed,
        activatedAt: currentStatus.isIncluded
          ? adminData.orderTicketOverrides?.[order.id]?.activatedAt || new Date().toISOString()
          : new Date().toISOString()
      }
    };
    await persistRaffleChanges(
      publicConfig,
      { ...adminData, orderTicketOverrides: nextOverrides },
      `Quantidade do pedido ${order.id} ajustada para ${parsed} ticket(s).`
    );
  };

  const handleActivateAllRetroactivePaidOrders = async () => {
    const nextOverrides = { ...(adminData.orderTicketOverrides || {}) };
    let activatedCount = 0;

    for (const order of orders) {
      if (!isOrderConsideredPaid(order)) continue;
      const status = resolveOrderRaffleStatus(order, publicConfig, adminData, products);
      if (status.isIncluded) continue;
      if (status.autoTickets > 0) {
        nextOverrides[order.id] = {
          orderId: order.id,
          included: true,
          activatedAt: new Date().toISOString()
        };
        activatedCount++;
      }
    }

    if (activatedCount === 0) {
      showToast('Nenhum pedido pago pendente com produtos participantes encontrado.', 'err');
      return;
    }

    await persistRaffleChanges(
      publicConfig,
      { ...adminData, orderTicketOverrides: nextOverrides },
      `${activatedCount} pedido(s) pago(s) ativado(s) no sorteio!`
    );
  };

  // --- HANDLERS: MANUAL EXTERNAL PARTICIPANTS ---
  const handleAddManualParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = manualName.trim();
    const qty = Math.max(1, Math.round(Number(manualTickets) || 1));
    if (!cleanName) {
      showToast('Informe o nome do participante.', 'err');
      return;
    }

    const newParticipant: RaffleManualParticipant = {
      id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      contact: manualContact.trim() || undefined,
      tickets: qty,
      note: manualNote.trim() || undefined,
      createdAt: new Date().toISOString()
    };

    const nextManual = [...(adminData.manualParticipants || []), newParticipant];
    await persistRaffleChanges(
      publicConfig,
      { ...adminData, manualParticipants: nextManual },
      `${cleanName} adicionado com ${qty} ticket(s)!`
    );

    setManualName('');
    setManualTickets('1');
    setManualContact('');
    setManualNote('');
  };

  const handleAdjustManualTickets = async (id: string, delta: number) => {
    const nextManual = (adminData.manualParticipants || [])
      .map((p) => {
        if (p.id !== id) return p;
        return { ...p, tickets: Math.max(1, (p.tickets || 1) + delta) };
      });
    await persistRaffleChanges(publicConfig, { ...adminData, manualParticipants: nextManual });
  };

  const handleDeleteManualParticipant = async (id: string) => {
    const nextManual = (adminData.manualParticipants || []).filter((p) => p.id !== id);
    await persistRaffleChanges(
      publicConfig,
      { ...adminData, manualParticipants: nextManual },
      'Participante externo removido.'
    );
  };

  // --- HANDLERS: PRIZE, DATE & CAROUSEL CONFIG ---
  const handleUploadPrizeImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPrizeImg(true);
    try {
      const url = await uploadMarketplaceImage(file, 'raffle_prizes');
      setDraftConfig((prev) => ({ ...prev, prizeImageUrl: url }));
      showToast('Imagem do prêmio enviada! Clique em Salvar Configurações.', 'ok');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao enviar imagem do prêmio.', 'err');
    } finally {
      setUploadingPrizeImg(false);
      e.target.value = '';
    }
  };

  const handleSaveGeneralConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextPublic: RafflePublicConfig = {
      ...publicConfig,
      ...draftConfig,
      eligibleProductIds: Array.from(eligibleProductSet),
      eligibleProductsInitialized: publicConfig.eligibleProductsInitialized
    };
    await persistRaffleChanges(nextPublic, adminData, 'Configurações do sorteio e carrossel salvas!');
  };

  // --- HANDLERS: DRAW ROULETTE ENGINE ---
  const handleStartSpin = () => {
    if (isSpinning) return;
    const pool = activeDrawPool;
    if (pool.totalTickets === 0) {
      showToast('Não há tickets ativos para sortear. Ative pedidos ou use o Modo Teste.', 'err');
      return;
    }
    if (drawMode === 'official' && !officialSafetyConfirmed) {
      showToast('Marque a confirmação de segurança antes de realizar o sorteio oficial.', 'err');
      return;
    }

    // 1. Cryptographically fair uniform selection across every single ticket
    const winningIdx = pickFairRandomIndex(pool.totalTickets);
    const winningTicket = pool.tickets[winningIdx];

    // 2. Populate reel strip (REEL_TOTAL_SLOTS cards, winner fixed at REEL_WINNER_SLOT_INDEX)
    const strip: RaffleTicketEntry[] = [];
    for (let i = 0; i < REEL_TOTAL_SLOTS; i++) {
      if (i === REEL_WINNER_SLOT_INDEX) {
        strip.push(winningTicket);
      } else {
        const randIdx = pickFairRandomIndex(pool.totalTickets);
        strip.push(pool.tickets[randIdx]);
      }
    }

    setReelTickets(strip);
    setLastDrawnResult(null);
    setIsSpinning(true);

    // 3. Animate on next frame after DOM paints the strip
    requestAnimationFrame(() => {
      const viewport = reelViewportRef.current;
      const track = reelTrackRef.current;
      if (!viewport || !track) {
        setIsSpinning(false);
        return;
      }

      const viewportWidth = viewport.clientWidth;
      // Subtle random landing offset within +/- 28% of the winning card center for realism
      const microOffset = (Math.random() - 0.5) * (REEL_CARD_WIDTH * 0.45);
      const winnerCenterX = REEL_WINNER_SLOT_INDEX * REEL_STRIDE + REEL_CARD_WIDTH / 2;
      const targetX = viewportWidth / 2 - winnerCenterX + microOffset;

      spinTweenRef.current?.kill();
      gsap.set(track, { x: 0 });

      let lastTickIndex = -1;

      spinTweenRef.current = gsap.to(track, {
        x: targetX,
        duration: 6.4,
        ease: 'power4.out',
        onUpdate: () => {
          const currentX = Number(gsap.getProperty(track, 'x')) || 0;
          const centerPosInTrack = viewportWidth / 2 - currentX;
          const currentCardIdx = Math.floor(centerPosInTrack / REEL_STRIDE);
          if (currentCardIdx !== lastTickIndex && currentCardIdx >= 0) {
            lastTickIndex = currentCardIdx;
            const progress = spinTweenRef.current?.progress() || 0;
            playTickSound(540 + (1 - progress) * 260);
          }
        },
        onComplete: async () => {
          setIsSpinning(false);
          playWinnerFanfare();

          const result = createOfficialDrawRecord(
            winningTicket,
            pool,
            publicConfig.prizeName || DEFAULT_RAFFLE_PUBLIC_CONFIG.prizeName,
            publicConfig.prizeImageUrl || DEFAULT_RAFFLE_PRIZE_IMAGE,
            drawMode === 'test'
          );

          setLastDrawnResult(result);

          if (drawMode === 'test') {
            setTestDrawHistory((prev) => [result, ...prev].slice(0, 15));
          } else {
            const nextOfficialDraws = [result, ...(adminData.officialDraws || [])];
            const nextPublic: RafflePublicConfig = {
              ...publicConfig,
              lastOfficialWinner: {
                winnerName: result.winnerName,
                winningTicketNumber: result.winningTicketNumber,
                totalTicketsInPool: result.totalTicketsInPool,
                drawnAt: result.drawnAt,
                prizeName: result.prizeName
              }
            };
            await persistRaffleChanges(
              nextPublic,
              { ...adminData, officialDraws: nextOfficialDraws },
              `Sorteio oficial salvo! Vencedor: ${result.winnerName} (Ticket #${String(result.winningTicketNumber).padStart(4, '0')})`
            );
            setOfficialSafetyConfirmed(false);
          }
        }
      });
    });
  };

  const handleRunFairnessCheck = () => {
    const report = runStatisticalFairnessTest(activeDrawPool, 1000);
    setFairnessReport(report);
  };

  const handleDeleteOfficialDraw = async (drawId: string) => {
    const nextDraws = (adminData.officialDraws || []).filter((d) => d.id !== drawId);
    const latest = nextDraws[0] || null;
    const nextPublic: RafflePublicConfig = {
      ...publicConfig,
      lastOfficialWinner: latest
        ? {
            winnerName: latest.winnerName,
            winningTicketNumber: latest.winningTicketNumber,
            totalTicketsInPool: latest.totalTicketsInPool,
            drawnAt: latest.drawnAt,
            prizeName: latest.prizeName
          }
        : null
    };
    await persistRaffleChanges(
      nextPublic,
      { ...adminData, officialDraws: nextDraws },
      'Registro de sorteio removido.'
    );
  };

  // Filtered lists for Orders & Products tabs
  const enrichedOrders = useMemo(() => {
    return orders.map((order) => ({
      order,
      paid: isOrderConsideredPaid(order),
      status: resolveOrderRaffleStatus(order, publicConfig, adminData, products)
    }));
  }, [orders, publicConfig, adminData, products]);

  const retroactivePendingCount = useMemo(
    () => enrichedOrders.filter((e) => e.status.isRetroactivePending).length,
    [enrichedOrders]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return enrichedOrders.filter(({ order, status }) => {
      if (orderFilter === 'pending_retro' && status.isIncluded) return false;
      if (orderFilter === 'active' && !status.isIncluded) return false;
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        (order.customerName || '').toLowerCase().includes(q) ||
        (order.userEmail || '').toLowerCase().includes(q) ||
        (order.customerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedOrders, orderFilter, orderSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products
      .map((prod, idx) => ({ prod, idx, key: getProductRaffleKey(prod) }))
      .filter(({ prod }) => {
        if (!q) return true;
        return (
          (prod.title || '').toLowerCase().includes(q) ||
          (prod.category || '').toLowerCase().includes(q) ||
          (prod.storeCategory || '').toLowerCase().includes(q)
        );
      });
  }, [products, productSearch]);

  const daysRemaining = getDaysUntilRaffle(publicConfig.drawDate);
  const effectivePrizeImage = publicConfig.prizeImageUrl?.trim() || DEFAULT_RAFFLE_PRIZE_IMAGE;
  const draftPrizePreview = draftConfig.prizeImageUrl?.trim() || DEFAULT_RAFFLE_PRIZE_IMAGE;

  return (
    <div
      className={
        isFullscreenStage
          ? 'fixed inset-0 z-[120] bg-[#07060c] overflow-y-auto p-4 sm:p-8'
          : 'space-y-6'
      }
    >
      {/* HEADER BAR & KEY METRICS */}
      <div className="bg-[#0e0c16] border border-amber-500/35 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-400/90 font-medium mb-1">
              <span>Sorteio Oficial</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatRaffleDateBR(publicConfig.drawDate)}</span>
              {daysRemaining !== null && daysRemaining >= 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {daysRemaining === 0 ? 'Hoje' : `Faltam ${daysRemaining} dias`}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-cinzel font-black text-amber-50">
              Central do Sorteio Light Dark TCG
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              1 unidade de produto participante comprada = 1 ticket numerado. Gerencie produtos, ative pedidos anteriores, adicione participantes externos e teste o sorteador.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isFullscreenStage && (
              <button
                type="button"
                onClick={() => setIsFullscreenStage(false)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Minimize2 size={14} />
                <span>Sair da Tela Cheia</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSubTab('sortear');
                setIsFullscreenStage((v) => !v);
              }}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
            >
              <Maximize2 size={14} />
              <span>{isFullscreenStage ? 'Modo Painel' : 'Modo Telão / Live'}</span>
            </button>
          </div>
        </div>

        {/* 4-COLUMN METRIC ROW (TABULAR NUMERALS) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80">
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3.5">
            <div className="text-xs text-slate-400">Tickets Ativos no Pool</div>
            <div className="text-2xl font-mono font-black tabular-nums text-amber-300 mt-1">
              {realPool.totalTickets}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {realPool.totalParticipants} participante(s)
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3.5">
            <div className="text-xs text-slate-400">Produtos Participantes</div>
            <div className="text-2xl font-mono font-black tabular-nums text-emerald-300 mt-1">
              {eligibleProductSet.size}
              <span className="text-sm text-slate-500 font-normal"> / {products.length}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              1 ticket por unidade comprada
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3.5">
            <div className="text-xs text-slate-400">Pedidos Pendentes (Retroativos)</div>
            <div className="text-2xl font-mono font-black tabular-nums text-cyan-300 mt-1">
              {retroactivePendingCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Compras já feitas para conferir
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3.5">
            <div className="text-xs text-slate-400">Participantes Externos</div>
            <div className="text-2xl font-mono font-black tabular-nums text-purple-300 mt-1">
              {(adminData.manualParticipants || []).length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {(adminData.manualParticipants || []).reduce((acc, p) => acc + (p.tickets || 0), 0)} tickets manuais
            </div>
          </div>
        </div>

        {/* SUB-NAVIGATION TABS */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950/90 border border-slate-800 rounded-lg">
          {[
            { id: 'sortear', label: 'Sistema de Sorteio & Testes', icon: Trophy },
            { id: 'produtos', label: `Produtos Participantes (${eligibleProductSet.size})`, icon: ShoppingBag },
            {
              id: 'pedidos',
              label: `Pedidos & Retroativos${retroactivePendingCount > 0 ? ` (${retroactivePendingCount})` : ''}`,
              icon: Ticket
            },
            {
              id: 'externos',
              label: `Externos (${(adminData.manualParticipants || []).length})`,
              icon: Users
            },
            { id: 'config', label: 'Prêmio, Data & Carrossel', icon: Gift }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as typeof subTab)}
                className={`px-3.5 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TOAST FEEDBACK */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs font-bold flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/85 border-emerald-500/60 text-emerald-200'
              : 'bg-red-950/85 border-red-500/60 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: SISTEMA DE SORTEIO & SIMULADOR DE TESTES                     */}
      {/* =================================================================== */}
      {subTab === 'sortear' && (
        <div className="space-y-6">
          {/* MODE SWITCHER: MODO TESTE vs MODO OFICIAL */}
          <div className="bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => {
                    setDrawMode('test');
                    setLastDrawnResult(null);
                  }}
                  className={`px-4 py-2 rounded-md text-xs font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                    drawMode === 'test'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FlaskConical size={14} />
                  <span>Modo Teste (Simulação)</span>
                </button>
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => {
                    setDrawMode('official');
                    setLastDrawnResult(null);
                    setOfficialSafetyConfirmed(false);
                  }}
                  className={`px-4 py-2 rounded-md text-xs font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                    drawMode === 'official'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Award size={14} />
                  <span>Modo Oficial (Salvar Resultado)</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {drawMode === 'test' && (
                  <button
                    type="button"
                    disabled={isSpinning}
                    onClick={() => {
                      setUseSamplePoolInTest((v) => !v);
                      setFairnessReport([]);
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      isUsingSampleData
                        ? 'bg-cyan-950/70 border-cyan-500/60 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {isUsingSampleData
                      ? 'Usando Pool Fictício (30 tickets)'
                      : `Usar Pool Fictício de Teste (8 pessoas / 30 tickets)`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  title="Ativar ou silenciar som da roleta"
                >
                  {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  <span>{soundEnabled ? 'Som Ativo' : 'Mudo'}</span>
                </button>
              </div>
            </div>

            {/* MODE CONTEXT BANNER */}
            {drawMode === 'test' ? (
              <div className="px-4 py-3 rounded-lg bg-cyan-950/40 border border-cyan-500/40 text-xs text-cyan-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>Ambiente de Testes Ativo:</strong> Você pode girar quantas vezes quiser para testar a animação, o som e as probabilidades. Nenhum teste é salvo como vencedor oficial.
                  {realPool.totalTickets === 0 && (
                    <span className="text-cyan-300 font-semibold">
                      {' '}
                      Como o pool real ainda tem 0 tickets, carregamos automaticamente 8 participantes fictícios (30 tickets) para você testar agora mesmo.
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="px-4 py-3 rounded-lg bg-amber-950/45 border border-amber-500/50 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-400 shrink-0" />
                  <span>
                    <strong>Modo Oficial ({formatRaffleDateBR(publicConfig.drawDate)}):</strong> O sorteio usará exclusivamente os{' '}
                    <strong className="font-mono">{realPool.totalTickets}</strong> tickets reais ativos e salvará o vencedor permanentemente no banco de dados.
                  </span>
                </div>
                <label className="flex items-center gap-2 font-bold text-amber-200 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={officialSafetyConfirmed}
                    onChange={(e) => setOfficialSafetyConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span>Confirmo realizar sorteio oficial</span>
                </label>
              </div>
            )}

            {/* PRIZE PREVIEW + HORIZONTAL TICKET ROULETTE DRUM */}
            <div className="bg-[#08060d] border border-amber-500/40 rounded-xl p-5 sm:p-6 space-y-5 relative overflow-hidden">
              {/* Top Stage Bar: Prize Thumbnail + Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={effectivePrizeImage}
                    alt={publicConfig.prizeName}
                    referrerPolicy="no-referrer"
                    className="w-20 h-14 object-cover rounded-lg border border-amber-500/50 shrink-0 bg-slate-900"
                  />
                  <div>
                    <div className="text-xs text-amber-400 font-medium">
                      {drawMode === 'test' ? 'Simulação de Sorteio' : `Sorteio Oficial · ${formatRaffleDateBR(publicConfig.drawDate)}`}
                    </div>
                    <h3 className="text-lg sm:text-xl font-cinzel font-black text-white">
                      {publicConfig.prizeName}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-300">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Pool Atual</span>
                    <strong className="text-amber-300 text-base">{activeDrawPool.totalTickets} tickets</strong>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div>
                    <span className="text-slate-500 block text-[11px]">Participantes</span>
                    <strong className="text-white text-base">{activeDrawPool.totalParticipants}</strong>
                  </div>
                </div>
              </div>

              {/* HORIZONTAL PRECISION REEL */}
              <div className="relative">
                {/* Center Golden Indicator Needle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center justify-between"
                  aria-hidden="true"
                >
                  <div className="w-0 h-0 border-l-[9px] border-r-[9px] border-t-[12px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
                  <div className="w-[2px] flex-1 bg-gradient-to-b from-amber-400 via-amber-300/70 to-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)]" />
                  <div className="w-0 h-0 border-l-[9px] border-r-[9px] border-b-[12px] border-l-transparent border-r-transparent border-b-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
                </div>

                {/* Left & Right Edge Vignettes */}
                <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#08060d] to-transparent z-20" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#08060d] to-transparent z-20" />

                <div
                  ref={reelViewportRef}
                  className="relative h-36 bg-[#0d0a14] border-y border-amber-500/35 overflow-hidden flex items-center"
                >
                  {reelTickets.length > 0 ? (
                    <div
                      ref={reelTrackRef}
                      className="flex items-center gap-3 will-change-transform"
                    >
                      {reelTickets.map((tk, idx) => {
                        const isWinningSlot =
                          !isSpinning && Boolean(lastDrawnResult) && idx === REEL_WINNER_SLOT_INDEX;
                        return (
                          <div
                            key={`${tk.ticketNumber}_${idx}`}
                            className={`w-[184px] h-24 shrink-0 rounded-lg border px-3.5 py-2.5 flex flex-col justify-between transition-colors ${
                              isWinningSlot
                                ? 'bg-gradient-to-b from-amber-500/25 to-amber-950/80 border-amber-300 shadow-[0_0_28px_rgba(245,158,11,0.55)]'
                                : tk.source === 'manual'
                                  ? 'bg-[#171225] border-purple-500/35'
                                  : 'bg-[#13111c] border-amber-500/25'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                              <span
                                className={
                                  isWinningSlot
                                    ? 'text-amber-300 font-black'
                                    : 'text-amber-400/85 font-bold'
                                }
                              >
                                #{String(tk.ticketNumber).padStart(4, '0')}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {tk.source === 'order'
                                  ? 'Site'
                                  : tk.source === 'manual'
                                    ? 'Externo'
                                    : 'Teste'}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-white truncate">
                              {tk.participantName}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {tk.sourceOrderId ? `Pedido ${tk.sourceOrderId}` : tk.note || 'Ticket válido'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="w-full text-center px-6">
                      <p className="text-sm font-bold text-amber-100">
                        Roleta pronta com {activeDrawPool.totalTickets} ticket(s) numerado(s)
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Clique em &ldquo;{drawMode === 'test' ? 'Girar Sorteio de Teste' : 'Sortear Vencedor Oficial'}&rdquo; abaixo para iniciar a seleção aleatória justa (CSPRNG).
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* PRIMARY DRAW CTA */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={
                    isSpinning ||
                    activeDrawPool.totalTickets === 0 ||
                    (drawMode === 'official' && !officialSafetyConfirmed)
                  }
                  onClick={handleStartSpin}
                  className={`px-8 py-3.5 rounded-xl font-cinzel font-black text-sm sm:text-base tracking-wide flex items-center gap-2.5 shadow-xl transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    drawMode === 'test'
                      ? 'bg-gradient-to-r from-cyan-500 to-sky-400 hover:from-cyan-400 hover:to-sky-300 text-slate-950'
                      : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950'
                  }`}
                >
                  {isSpinning ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      <span>Sorteando Ticket...</span>
                    </>
                  ) : (
                    <>
                      <Play size={18} />
                      <span>
                        {drawMode === 'test'
                          ? 'Girar Sorteio de Teste'
                          : 'Sortear Vencedor Oficial'}
                      </span>
                    </>
                  )}
                </button>

                {lastDrawnResult && !isSpinning && (
                  <button
                    type="button"
                    onClick={() => {
                      setLastDrawnResult(null);
                      setReelTickets([]);
                    }}
                    className="px-4 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={14} />
                    <span>Limpar Palco</span>
                  </button>
                )}
              </div>

              {/* WINNER REVEAL CARD */}
              {lastDrawnResult && !isSpinning && (
                <div
                  className={`mt-4 p-5 rounded-xl border-2 flex flex-col sm:flex-row items-center justify-between gap-5 ${
                    lastDrawnResult.isTestDraw
                      ? 'bg-cyan-950/40 border-cyan-400/70'
                      : 'bg-gradient-to-r from-amber-950/60 via-[#1d1508] to-amber-950/60 border-amber-400 shadow-[0_0_40px_rgba(245,158,11,0.28)]'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 ${
                        lastDrawnResult.isTestDraw
                          ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-300'
                          : 'bg-amber-500/20 border border-amber-400 text-amber-300'
                      }`}
                    >
                      <Trophy size={28} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-amber-300 flex items-center gap-2">
                        <span>
                          {lastDrawnResult.isTestDraw
                            ? 'RESULTADO DE SIMULAÇÃO (NÃO OFICIAL)'
                            : 'VENCEDOR OFICIAL SORTEADO'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Ticket #{String(lastDrawnResult.winningTicketNumber).padStart(4, '0')}
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl font-cinzel font-black text-white mt-0.5">
                        {lastDrawnResult.winnerName}
                      </div>
                      <div className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>
                          Origem:{' '}
                          <strong>
                            {lastDrawnResult.sourceOrderId
                              ? `Pedido ${lastDrawnResult.sourceOrderId}`
                              : lastDrawnResult.winnerSource === 'manual'
                                ? 'Participante Externo'
                                : 'Simulação'}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Possuía {lastDrawnResult.winnerTotalTickets} de {lastDrawnResult.totalTicketsInPool} tickets (
                          {((lastDrawnResult.winnerTotalTickets / lastDrawnResult.totalTicketsInPool) * 100).toFixed(1)}%)
                        </span>
                        {lastDrawnResult.winnerContact && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Contato: {lastDrawnResult.winnerContact}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* STATISTICAL FAIRNESS TEST + ACTIVE POOL BREAKDOWN */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* LEFT: ACTIVE TICKETS POOL TABLE */}
            <div className="bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Participantes no Pool Atual ({isUsingSampleData ? 'Fictício de Teste' : 'Real'})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Faixas numeradas de tickets e probabilidade exata de cada participante.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-amber-300 font-bold">
                  {activeDrawPool.totalTickets} tickets
                </span>
              </div>

              {activeDrawPool.participants.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
                  Nenhum ticket ativo ainda. Ative pedidos na aba &ldquo;Pedidos & Retroativos&rdquo; ou adicione participantes externos.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 px-2.5 font-semibold">Participante</th>
                        <th className="py-2 px-2.5 font-semibold">Origem</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Tickets</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Faixa</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Chance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {activeDrawPool.participants.map((p) => (
                        <tr key={p.participantKey} className="hover:bg-slate-900/50">
                          <td className="py-2 px-2.5 font-bold text-slate-100">{p.name}</td>
                          <td className="py-2 px-2.5 text-slate-400">
                            {p.sourceOrderId ? p.sourceOrderId : p.source === 'manual' ? 'Externo' : 'Teste'}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-amber-300">
                            {p.ticketsCount}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-400">
                            #{String(p.startTicket).padStart(4, '0')}–#{String(p.endTicket).padStart(4, '0')}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-300">
                            {p.probabilityPercent.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* RIGHT: STATISTICAL FAIRNESS SIMULATOR (1,000 DRAWS) + RECENT HISTORY */}
            <div className="bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <BarChart3 size={16} className="text-cyan-400" />
                    <span>Auditoria de Justiça (1.000 Sorteios)</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Valide se quem tem 5 tickets realmente ganha proporcionalmente 5x mais que quem tem 1 ticket.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={activeDrawPool.totalTickets === 0}
                  onClick={handleRunFairnessCheck}
                  className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
                >
                  Rodar 1.000 Simulações
                </button>
              </div>

              {fairnessReport.length > 0 ? (
                <div className="overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 px-2.5 font-semibold">Participante</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Tickets</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Esperado</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Vitórias (1000x)</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Realizado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {fairnessReport.map((row) => (
                        <tr key={row.participantKey}>
                          <td className="py-2 px-2.5 font-semibold text-slate-200">{row.name}</td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-300">
                            {row.ticketsCount}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-400">
                            {row.expectedPct.toFixed(1)}%
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-cyan-300">
                            {row.wins}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-300">
                            {row.observedPct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
                  Clique em &ldquo;Rodar 1.000 Simulações&rdquo; para conferir a distribuição real de vitórias por quantidade de tickets.
                </div>
              )}

              {/* OFFICIAL & TEST DRAW HISTORY */}
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-300">
                  {drawMode === 'test'
                    ? `Últimos Testes Realizados (${testDrawHistory.length})`
                    : `Histórico de Sorteios Oficiais Salvos (${(adminData.officialDraws || []).length})`}
                </div>
                {(drawMode === 'test' ? testDrawHistory : adminData.officialDraws || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhum sorteio registrado ainda.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {(drawMode === 'test' ? testDrawHistory : adminData.officialDraws || []).map((dr) => (
                      <div
                        key={dr.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            #{String(dr.winningTicketNumber).padStart(4, '0')} · {dr.winnerName}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {new Date(dr.drawnAt).toLocaleString('pt-BR')} · {dr.winnerTotalTickets}/{dr.totalTicketsInPool} tickets
                          </div>
                        </div>
                        {!dr.isTestDraw && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteOfficialDraw(dr.id)}
                            className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-950/60 rounded cursor-pointer"
                            title="Remover registro"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: PRODUTOS PARTICIPANTES ("DOS PLAYMATS PRA FRENTE")           */}
      {/* =================================================================== */}
      {subTab === 'produtos' && (
        <div className="bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">
                Marcar Produtos Participantes do Sorteio
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Cada unidade comprada de um produto marcado gera 1 ticket automático (ex: 5 unidades na mesma compra = 5 tickets).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleApplyPlaymatOnwardsRule()}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckSquare size={14} />
                <span>Marcar dos Playmats pra frente</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSelectAllProducts(true)}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Marcar Todos
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSelectAllProducts(false)}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Desmarcar Todos
              </button>
            </div>
          </div>

          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Buscar produto por nome ou categoria..."
              className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
            {filteredProducts.map(({ prod, idx, key }) => {
              const isEligible = eligibleProductSet.has(key);
              const isPlaymat = isProductPlaymat(prod);
              const thumb =
                prod.mediaList?.find((m) => m.type === 'image' && m.url)?.url || prod.mediaUrl || '';

              return (
                <button
                  key={`${key}_${idx}`}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleToggleEligibleProduct(key)}
                  className={`text-left p-3 rounded-xl border flex items-center gap-3.5 transition cursor-pointer ${
                    isEligible
                      ? 'bg-emerald-950/30 border-emerald-500/60 hover:border-emerald-400'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                      isEligible
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-slate-900 border-slate-700 text-transparent'
                    }`}
                  >
                    <Check size={14} strokeWidth={3} />
                  </div>

                  {thumb ? (
                    <img
                      src={thumb}
                      alt={prod.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-700 shrink-0 bg-slate-900"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                      <ShoppingBag size={18} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                      <span>#{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{prod.storeCategory || prod.category || 'Produto'}</span>
                      {isPlaymat && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300 font-sans font-bold">Playmat</span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white truncate">{prod.title}</div>
                    <div className="text-xs mt-0.5 flex items-center gap-2">
                      <span className="font-mono text-slate-300">{prod.price || 'Variações'}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className={isEligible ? 'text-emerald-300 font-bold' : 'text-slate-500'}>
                        {isEligible ? 'Gera 1 ticket por unidade' : 'Fora do sorteio'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: PEDIDOS DA LOJA & ATIVAÇÃO DE COMPRAS ANTERIORES RETROATIVAS */}
      {/* =================================================================== */}
      {subTab === 'pedidos' && (
        <div className="bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">
                Pedidos do Site & Ativação de Compras Anteriores
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Ative com 1 clique os tickets de quem já comprou antes do sorteio ficar ativo, ou ajuste manualmente a quantidade de tickets de qualquer pedido.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleActivateAllRetroactivePaidOrders()}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check size={14} strokeWidth={3} />
              <span>Ativar Todos os Pagos Elegíveis</span>
            </button>
          </div>

          {/* FILTERS */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              {[
                { id: 'pending_retro', label: 'Pendentes / Retroativos' },
                { id: 'active', label: 'Ativos no Sorteio' },
                { id: 'all', label: `Todos (${orders.length})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id as typeof orderFilter)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                    orderFilter === f.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Buscar por nome, e-mail ou código LD-..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
              />
            </div>
          </div>

          {/* ORDERS LIST */}
          {loadingOrders ? (
            <div className="py-12 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              <span>Carregando pedidos da loja...</span>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
              Nenhum pedido encontrado nesse filtro.
            </div>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {filteredOrders.map(({ order, paid, status }) => {
                const statusMeta = ORDER_STATUS_LABELS[order.orderStatus] || {
                  label: order.orderStatus,
                  color: 'text-slate-300 bg-slate-900 border-slate-700',
                  desc: ''
                };
                const draftVal =
                  orderCustomTicketsDraft[order.id] !== undefined
                    ? orderCustomTicketsDraft[order.id]
                    : String(status.effectiveTickets);

                return (
                  <div
                    key={order.id}
                    className={`p-4 rounded-xl border transition ${
                      status.isIncluded
                        ? 'bg-emerald-950/20 border-emerald-500/50'
                        : 'bg-slate-950/75 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-black text-amber-300">{order.id}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="font-bold text-white">{order.customerName}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="text-slate-400 font-mono">
                            {new Date(order.createdAt).toLocaleDateString('pt-BR')}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className={paid ? 'text-emerald-300 font-bold' : 'text-amber-300 font-semibold'}>
                            {statusMeta.label}
                          </span>
                          {status.isRetroactivePending && (
                            <>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="text-cyan-300 font-bold">Compra anterior — ainda não ativada</span>
                            </>
                          )}
                        </div>

                        <div className="text-xs text-slate-400">
                          {order.userEmail} {order.customerPhone ? `· ${order.customerPhone}` : ''} · Total {formatBRL(order.totalAmount)}
                        </div>

                        {/* ITEMS BREAKDOWN */}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs">
                          {(order.items || []).map((item, i) => {
                            const eligible = isCartItemEligibleForRaffle(item, publicConfig, products);
                            const unitsPerTk = getCartItemRaffleUnitsPerTicket(item, products);
                            const itemTickets = computeTicketsForSingleCartItem(item, publicConfig, products);
                            return (
                              <span
                                key={`${item.cartItemId}_${i}`}
                                className={eligible ? 'text-emerald-300 font-semibold' : 'text-slate-500'}
                              >
                                {item.quantity}x {item.title}
                                {eligible
                                  ? unitsPerTk > 1
                                    ? ` (+${itemTickets} ticket${itemTickets !== 1 ? 's' : ''} · ${unitsPerTk} un./tk)`
                                    : ` (+${itemTickets} ticket${itemTickets !== 1 ? 's' : ''})`
                                  : ' (não participa)'}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* CONTROLS: TICKETS OVERRIDE + ACTIVATE TOGGLE */}
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5">
                          <span className="text-[11px] text-slate-400">Tickets:</span>
                          <input
                            type="number"
                            min={0}
                            value={draftVal}
                            onChange={(e) =>
                              setOrderCustomTicketsDraft((prev) => ({
                                ...prev,
                                [order.id]: e.target.value
                              }))
                            }
                            className="w-14 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-center font-mono tabular-nums font-bold text-amber-300 text-xs"
                          />
                          {orderCustomTicketsDraft[order.id] !== undefined &&
                            Number(orderCustomTicketsDraft[order.id]) !== status.effectiveTickets && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleSaveOrderCustomTickets(order)}
                                className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer"
                              >
                                Aplicar
                              </button>
                            )}
                        </div>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleOrderIncluded(order, !status.isIncluded)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                            status.isIncluded
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          {status.isIncluded ? (
                            <>
                              <Check size={14} />
                              <span>Ativo ({status.effectiveTickets} tk)</span>
                            </>
                          ) : (
                            <>
                              <Ticket size={14} />
                              <span>Ativar no Sorteio</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: PARTICIPANTES EXTERNOS (FORA DO SITE)                        */}
      {/* =================================================================== */}
      {subTab === 'externos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ADD FORM */}
          <form
            onSubmit={handleAddManualParticipant}
            className="lg:col-span-5 bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <h3 className="text-base font-bold text-white">Adicionar Participante Externo</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Para pessoas que compraram fora do site (WhatsApp, presencial, torneios ou PIX direto).
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nome do Participante *
                </label>
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Ex: João Pedro Silva"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Quantidade de Tickets *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={manualTickets}
                    onChange={(e) => setManualTickets(e.target.value)}
                    className="w-24 px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm font-mono tabular-nums font-bold text-amber-300 focus:outline-none focus:border-amber-500/70"
                  />
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setManualTickets(String(n))}
                        className={`px-2.5 py-2 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                          Number(manualTickets) === n
                            ? 'bg-amber-500 border-amber-400 text-slate-950'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {n}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  WhatsApp / Instagram / E-mail (opcional)
                </label>
                <input
                  type="text"
                  value={manualContact}
                  onChange={(e) => setManualContact(e.target.value)}
                  placeholder="Ex: (34) 99999-9999 ou @usuario"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Observação / Compra realizada (opcional)
                </label>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="Ex: Comprou 3 Playmats + 2 Decks no WhatsApp"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Plus size={15} />
              <span>Adicionar ao Sorteio</span>
            </button>
          </form>

          {/* MANUAL PARTICIPANTS LIST */}
          <div className="lg:col-span-7 bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Participantes Externos Cadastrados ({(adminData.manualParticipants || []).length})
              </h3>
              <span className="text-xs font-mono tabular-nums text-amber-300 font-bold">
                {(adminData.manualParticipants || []).reduce((acc, p) => acc + (p.tickets || 0), 0)} tickets
              </span>
            </div>

            {(adminData.manualParticipants || []).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
                Nenhum participante externo cadastrado ainda. Use o formulário ao lado para adicionar quem comprou fora do site.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {(adminData.manualParticipants || []).map((mp) => (
                  <div
                    key={mp.id}
                    className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white truncate">{mp.name}</div>
                      <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        {mp.contact && <span>{mp.contact}</span>}
                        {mp.contact && mp.note && <span aria-hidden="true">·</span>}
                        {mp.note && <span>{mp.note}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg p-1">
                        <button
                          type="button"
                          disabled={saving || mp.tickets <= 1}
                          onClick={() => void handleAdjustManualTickets(mp.id, -1)}
                          className="p-1 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                          title="Diminuir 1 ticket"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="px-2 font-mono tabular-nums font-black text-amber-300 text-xs">
                          {mp.tickets} tk
                        </span>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleAdjustManualTickets(mp.id, 1)}
                          className="p-1 text-slate-300 hover:text-white cursor-pointer"
                          title="Adicionar 1 ticket"
                        >
                          <Plus size={13} />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDeleteManualParticipant(mp.id)}
                        className="p-2 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 cursor-pointer"
                        title="Remover participante"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: PRÊMIO, DATA E EXIBIÇÃO NO CARROSSEL                         */}
      {/* =================================================================== */}
      {subTab === 'config' && (
        <form
          onSubmit={handleSaveGeneralConfig}
          className="bg-[#0e0c16] border border-slate-800 rounded-xl p-5 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white">
                Prêmio, Data do Sorteio & Carrossel da Página Inicial
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure a foto do prêmio, a data (padrão 09/01/2027) e os textos que aparecem no carrossel da Home.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Salvar Configurações</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT FORM */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-6 p-3.5 rounded-lg bg-slate-950/80 border border-slate-800">
                <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftConfig.isEnabled}
                    onChange={(e) => setDraftConfig({ ...draftConfig, isEnabled: e.target.checked })}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span>Sorteio Ativo no Site</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftConfig.showInHomeCarousel}
                    onChange={(e) =>
                      setDraftConfig({ ...draftConfig, showInHomeCarousel: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span>Mostrar Slide do Sorteio no Carrossel da Home</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Data do Sorteio
                  </label>
                  <input
                    type="date"
                    value={draftConfig.drawDate || '2027-01-09'}
                    onChange={(e) => setDraftConfig({ ...draftConfig, drawDate: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-amber-500/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Horário Previsto (opcional)
                  </label>
                  <input
                    type="text"
                    value={draftConfig.drawTime || ''}
                    onChange={(e) => setDraftConfig({ ...draftConfig, drawTime: e.target.value })}
                    placeholder="Ex: 20:00"
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-amber-500/70"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Título da Campanha no Carrossel
                </label>
                <input
                  type="text"
                  value={draftConfig.title || ''}
                  onChange={(e) => setDraftConfig({ ...draftConfig, title: e.target.value })}
                  placeholder="Grande Sorteio Oficial Light Dark TCG"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500/70"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nome do Prêmio
                </label>
                <input
                  type="text"
                  value={draftConfig.prizeName || ''}
                  onChange={(e) => setDraftConfig({ ...draftConfig, prizeName: e.target.value })}
                  placeholder="Ex: PlayStation 5 / Box Especial Colecionador"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500/70"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Descrição / Como Participar
                </label>
                <textarea
                  rows={3}
                  value={draftConfig.prizeDescription || ''}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, prizeDescription: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500/70"
                />
              </div>
            </div>

            {/* RIGHT: PRIZE IMAGE UPLOAD & PREVIEW */}
            <div className="lg:col-span-5 space-y-3">
              <label className="block text-xs font-semibold text-slate-300">
                Imagem do Prêmio (exibida no Carrossel e no Sorteador)
              </label>

              <div className="relative aspect-video rounded-xl overflow-hidden border border-amber-500/40 bg-slate-950">
                <img
                  src={draftPrizePreview}
                  alt={draftConfig.prizeName || 'Prêmio do Sorteio'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-3">
                  <div className="text-[11px] font-mono text-amber-300">
                    Sorteio em {formatRaffleDateBR(draftConfig.drawDate)}
                  </div>
                  <div className="text-sm font-cinzel font-bold text-white truncate">
                    {draftConfig.prizeName}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex-1 px-3.5 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition">
                  {uploadingPrizeImg ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Upload size={14} />
                  )}
                  <span>{uploadingPrizeImg ? 'Enviando foto...' : 'Enviar Foto do PC'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadPrizeImage}
                    className="hidden"
                  />
                </label>

                {draftConfig.prizeImageUrl && (
                  <button
                    type="button"
                    onClick={() => setDraftConfig({ ...draftConfig, prizeImageUrl: '' })}
                    className="px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Usar Padrão
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Ou cole a URL direta da imagem:
                </label>
                <input
                  type="text"
                  value={draftConfig.prizeImageUrl || ''}
                  onChange={(e) => setDraftConfig({ ...draftConfig, prizeImageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
                />
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
