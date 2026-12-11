import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  X, 
  Flame, 
  Crown, 
  Sword, 
  Shield, 
  Sparkles, 
  RefreshCw, 
  Search, 
  Copy, 
  Check, 
  Eye, 
  Layers, 
  TrendingUp,
  BarChart3,
  Zap,
  Info,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { CardData, CardType } from '../types';
import { 
  fetchCommunityDecks, 
  computePopularCards, 
  PopularCardStat, 
  PopularCardsReport 
} from '../popularCardsService';

interface PopularCardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  allCards: CardData[];
  onSelectCard?: (card: CardData) => void;
  onOpenDeckBuilder?: () => void;
}

type TabType = 'overview' | 'heroi' | 'combatente' | 'equipamento' | 'efeito';

export const PopularCardsModal: React.FC<PopularCardsModalProps> = ({
  isOpen,
  onClose,
  allCards,
  onSelectCard,
  onOpenDeckBuilder
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [popularMode, setPopularMode] = useState<'normal' | 'mesao'>('normal');
  const [normalReport, setNormalReport] = useState<PopularCardsReport | null>(null);
  const [mesaoReport, setMesaoReport] = useState<PopularCardsReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [isTopBarMinimized, setIsTopBarMinimized] = useState<boolean>(false);

  const allCardsRef = useRef(allCards);
  allCardsRef.current = allCards;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const decks = await fetchCommunityDecks();
      const normalDecks = decks.filter(d => d.deckMode !== 'mesao');
      const mesaoDecks = decks.filter(d => d.deckMode === 'mesao');
      setNormalReport(computePopularCards(normalDecks, allCardsRef.current || []));
      setMesaoReport(computePopularCards(mesaoDecks, allCardsRef.current || []));
    } catch (err) {
      console.error('Erro ao calcular cartas populares:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const report = popularMode === 'mesao' ? mesaoReport : normalReport;

  useEffect(() => {
    if (isOpen) {
      setIsTopBarMinimized(false);
      loadData();
    }
  }, [isOpen, loadData]);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filterCards = (list: PopularCardStat[]) => {
    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(item => 
      item.card.name.toLowerCase().includes(term) ||
      (item.card.archetype && item.card.archetype.toLowerCase().includes(term)) ||
      (item.card.collection && item.card.collection.toLowerCase().includes(term)) ||
      item.code.toLowerCase().includes(term)
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div 
        data-tour-id="tour-popular-modal"
        className="bg-[#110d15]/96 border border-[#c8a252]/40 rounded-[4px] w-full max-w-6xl max-h-[92vh] shadow-[0_0_60px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden text-[#f5ecda]"
        onClick={e => e.stopPropagation()}
      >
        {isTopBarMinimized ? (
          <div className="bg-[#120e17]/95 border-b border-[#c8a252]/35 px-3 py-1 flex items-center justify-center shrink-0 relative z-30 shadow-md">
            <button
              type="button"
              onClick={() => setIsTopBarMinimized(false)}
              className="arena-btn px-4 py-0.5 rounded-[3px] bg-[#1a1410] hover:bg-[#2a2114] border border-[#c8a252]/45 text-[#e8c367] hover:text-[#f5ecda] transition flex items-center gap-1.5 text-[10px] font-cinzel font-bold uppercase tracking-wider shadow cursor-pointer"
              title="Expandir barra superior de Cartas Populares"
            >
              <ChevronDown size={15} className="text-[#e8c367]" />
            </button>
          </div>
        ) : (
          <>
            {/* CABEÇALHO */}
            <div className="p-4 sm:p-6 border-b border-[#c8a252]/28 bg-[#141019]/95 flex flex-wrap items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-[3px] bg-[#2a1319] border border-[#c8a252]/50 flex items-center justify-center text-[#e8c367] shadow-lg shrink-0">
                  <Flame size={24} />
                </div>
                <div>
                  <span className="block text-[10px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252] mb-0.5">
                    Registros do Meta · Top 10 Cartas
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg sm:text-2xl font-cinzel font-black tracking-wider text-[#f5ecda] flex items-center gap-2">
                      CARTAS POPULARES — {popularMode === 'mesao' ? 'MODO MESÃO' : 'MODO NORMAL'}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider bg-[#2a1319] border border-[#c8a252]/40 text-[#e8c367]">
                      Últimos 30 Dias
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-lore text-[#b8aa93] mt-0.5">
                    Top 10 cartas dos decks {popularMode === 'mesao' ? 'de Mesão (35-40 cartas)' : 'Normais (30-35 cartas)'} nos últimos 30 dias
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Divisão: Cartas Populares Normais vs Mesão */}
                <div className="flex bg-[#0c0910] p-1 border border-[#c8a252]/32 rounded-[3px]">
                  <button
                    type="button"
                    onClick={() => setPopularMode('normal')}
                    className={`arena-btn px-3 py-1.5 rounded-[2px] text-xs font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
                      popularMode === 'normal'
                        ? 'ld-forged-cta'
                        : 'text-[#b8aa93] hover:text-[#f5ecda]'
                    }`}
                  >
                    Modo Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPopularMode('mesao')}
                    className={`arena-btn px-3 py-1.5 rounded-[2px] text-xs font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
                      popularMode === 'mesao'
                        ? 'bg-[#1e5c42] text-[#ecfdf5] border border-[#6ee7b7]/50'
                        : 'text-[#86efac]/85 hover:text-[#ecfdf5]'
                    }`}
                  >
                    Modo Mesão
                  </button>
                </div>

                <button
                  onClick={loadData}
                  disabled={isLoading}
                  className="arena-btn p-2 sm:px-3 sm:py-2 rounded-[3px] bg-[#16111c] hover:bg-[#231b2c] border border-[#c8a252]/35 text-[#dfd4be] hover:text-[#f5ecda] transition flex items-center gap-1.5 text-xs font-cinzel font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                  title="Recarregar estatísticas da comunidade"
                >
                  <RefreshCw size={14} className={isLoading ? 'animate-spin text-[#e8c367]' : 'text-[#c8a252]'} />
                  <span className="hidden sm:inline">Atualizar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTopBarMinimized(true)}
                  className="arena-btn p-2 rounded-[3px] bg-[#16111c] hover:bg-[#231b2c] border border-[#c8a252]/35 text-[#b8aa93] hover:text-[#e8c367] transition cursor-pointer"
                  title="Minimizar barra superior"
                >
                  <ChevronUp size={18} />
                </button>
                <button
                  onClick={onClose}
                  className="arena-btn p-2 rounded-[3px] bg-[#16111c] text-[#dfd4be] hover:text-white hover:bg-[#3b151e] border border-[#c8a252]/35 transition cursor-pointer"
                  title="Fechar"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* BARRA DE ESTATÍSTICAS RÁPIDAS & FILTROS */}
            <div className="px-4 sm:px-6 py-3 bg-[#16111c]/88 border-b border-[#c8a252]/20 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
              <div className="flex items-center gap-3 sm:gap-6 flex-wrap">
                <div className="flex items-center gap-2 text-[#d5c8b0]">
                  <BarChart3 size={15} className="text-[#c8a252]" />
                  <span>Decks {popularMode === 'mesao' ? 'Mesão' : 'Normais'} Analisados:</span>
                  <strong className="text-[#e8c367] font-mono bg-[#0c0910] px-2 py-0.5 rounded-[2px] border border-[#c8a252]/35">
                    {report ? report.totalDecksAnalyzed : '...'}
                  </strong>
                </div>

                {report?.topOverallCard && (
                  <div className="hidden md:flex items-center gap-2 text-[#d5c8b0]">
                    <Crown size={15} className="text-[#e8c367]" />
                    <span>#1 Mais Usada ({popularMode === 'mesao' ? 'Mesão' : 'Normal'}):</span>
                    <span className="text-[#f4e5c2] font-bold">
                      {report.topOverallCard.card.name}
                    </span>
                    <span className="text-[#9e917a] text-[11px] font-mono">
                      ({report.topOverallCard.usagePercentage}%)
                    </span>
                  </div>
                )}
              </div>

              {/* Busca rápida */}
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-2.5 text-[#9e917a]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Filtrar por nome ou arquétipo..."
                  className="w-full bg-[#0b090e] border border-[#c8a252]/30 focus:border-[#e8c367] rounded-[3px] py-1.5 pl-8 pr-3 text-xs text-[#f3ead8] placeholder-[#7f7463] outline-none transition"
                />
              </div>
            </div>

            {/* ABAS POR CATEGORIA */}
            <div className="px-4 sm:px-6 pt-3 border-b border-[#c8a252]/20 flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none bg-[#0d0a11] shrink-0">
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-3 sm:px-4 py-2 rounded-t-[3px] text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] transition flex items-center gap-1.5 whitespace-nowrap border-b-2 cursor-pointer ${
                  activeTab === 'overview'
                    ? 'border-[#e8c367] text-[#f4e5c2] bg-[#1a1421]'
                    : 'border-transparent text-[#9e917a] hover:text-[#dfd4be]'
                }`}
              >
                <TrendingUp size={13} />
                <span>Visão Geral</span>
              </button>

              <button
                onClick={() => setActiveTab('heroi')}
                className={`px-3 sm:px-4 py-2 rounded-t-[3px] text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] transition flex items-center gap-1.5 whitespace-nowrap border-b-2 cursor-pointer ${
                  activeTab === 'heroi'
                    ? 'border-[#e8c367] text-[#f4e5c2] bg-[#1f1810]'
                    : 'border-transparent text-[#9e917a] hover:text-[#dfd4be]'
                }`}
              >
                <Crown size={13} />
                <span>Heróis (Top 10)</span>
              </button>

              <button
                onClick={() => setActiveTab('combatente')}
                className={`px-3 sm:px-4 py-2 rounded-t-[3px] text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] transition flex items-center gap-1.5 whitespace-nowrap border-b-2 cursor-pointer ${
                  activeTab === 'combatente'
                    ? 'border-red-400 text-red-200 bg-red-950/30'
                    : 'border-transparent text-[#9e917a] hover:text-[#dfd4be]'
                }`}
              >
                <Sword size={13} />
                <span>Combatentes (Top 10)</span>
              </button>

              <button
                onClick={() => setActiveTab('equipamento')}
                className={`px-3 sm:px-4 py-2 rounded-t-[3px] text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] transition flex items-center gap-1.5 whitespace-nowrap border-b-2 cursor-pointer ${
                  activeTab === 'equipamento'
                    ? 'border-[#cbd5e1] text-[#f1f5f9] bg-[#181c26]'
                    : 'border-transparent text-[#9e917a] hover:text-[#dfd4be]'
                }`}
              >
                <Shield size={13} />
                <span>Equipamentos (Top 10)</span>
              </button>

              <button
                onClick={() => setActiveTab('efeito')}
                className={`px-3 sm:px-4 py-2 rounded-t-[3px] text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] transition flex items-center gap-1.5 whitespace-nowrap border-b-2 cursor-pointer ${
                  activeTab === 'efeito'
                    ? 'border-emerald-400 text-emerald-200 bg-emerald-950/30'
                    : 'border-transparent text-[#9e917a] hover:text-[#dfd4be]'
                }`}
              >
                <Sparkles size={13} />
                <span>Efeitos (Top 10)</span>
              </button>
            </div>
          </>
        )}

        {/* CONTEÚDO PRINCIPAL */}
        <div
          className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#0b090e] space-y-6"
          onScroll={(e) => {
            if (e.currentTarget.scrollTop > 35 && !isTopBarMinimized) {
              setIsTopBarMinimized(true);
            }
          }}
        >
          {isLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#b8aa93]">
              <RefreshCw size={28} className="animate-spin text-[#e8c367]" />
              <span className="text-sm font-cinzel font-semibold tracking-wider text-[#dfd4be]">
                Calculando cartas mais usadas nos decks da comunidade...
              </span>
            </div>
          ) : !report ? (
            <div className="py-20 text-center text-[#9e917a] text-sm">
              Não foi possível carregar as cartas populares.
            </div>
          ) : activeTab === 'overview' ? (
            /* VISÃO GERAL: PÓDIOS DAS 4 CATEGORIAS */
            <div className="space-y-6">
              {report.totalDecksAnalyzed === 0 && (
                <div className="p-5 rounded-[3px] bg-gradient-to-r from-[#1a1322] via-[#120e17] to-[#1a1322] border border-[#c8a252]/40 text-center flex flex-col items-center justify-center gap-2.5 shadow-[inset_0_1px_0_rgba(232,195,103,0.12)]">
                  <div className="w-11 h-11 rounded-[3px] bg-[#1e1726] border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367]">
                    <Flame size={22} />
                  </div>
                  <h3 className="text-base font-cinzel font-bold uppercase tracking-[0.08em] text-[#f4e5c2]">
                    Ranking Resetado (Ciclo dos Últimos 30 Dias)
                  </h3>
                  <p className="text-xs text-[#d5c8b0] max-w-xl leading-relaxed">
                    A lista de cartas populares foi resetada e agora contabiliza exclusivamente os decks salvos nos <strong className="text-[#f4e5c2]">últimos 30 dias</strong> por jogadores com <strong className="text-[#f4e5c2]">conta de e-mail e senha cadastrada</strong>.
                  </p>
                  <p className="text-xs text-[#c8a252]">
                    Cartas com molduras legadas e modernas serão exibidas exclusivamente na sua versão <strong>Moderna</strong>. Salve seus decks para definir o novo meta!
                  </p>
                  {onOpenDeckBuilder && (
                    <button
                      onClick={() => {
                        onClose();
                        onOpenDeckBuilder();
                      }}
                      className="arena-btn mt-1 px-4 py-2 rounded-[3px] bg-gradient-to-r from-[#8b6a2c] via-[#c8a252] to-[#8b6a2c] hover:brightness-110 text-[#120d06] font-cinzel font-black uppercase tracking-[0.12em] text-xs transition cursor-pointer"
                    >
                      Montar e Salvar Deck
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Heróis */}
                <CategoryPodiumCard
                  title="Heróis mais Usados"
                  icon={<Crown size={17} className="text-[#e8c367]" />}
                  badgeColor="bg-[#241c0d] border-[#c8a252]/45 text-[#f4e5c2]"
                  cards={report.herois.slice(0, 3)}
                  onSelectTab={() => setActiveTab('heroi')}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />

                {/* Combatentes */}
                <CategoryPodiumCard
                  title="Combatentes mais Usados"
                  icon={<Sword size={17} className="text-red-400" />}
                  badgeColor="bg-red-950/50 border-red-500/40 text-red-200"
                  cards={report.combatentes.slice(0, 3)}
                  onSelectTab={() => setActiveTab('combatente')}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />

                {/* Equipamentos */}
                <CategoryPodiumCard
                  title="Equipamentos mais Usados"
                  icon={<Shield size={17} className="text-[#cbd5e1]" />}
                  badgeColor="bg-[#181c26] border-[#94a3b8]/40 text-[#e2e8f0]"
                  cards={report.equipamentos.slice(0, 3)}
                  onSelectTab={() => setActiveTab('equipamento')}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />

                {/* Efeitos */}
                <CategoryPodiumCard
                  title="Efeitos mais Usados"
                  icon={<Sparkles size={17} className="text-emerald-400" />}
                  badgeColor="bg-emerald-950/50 border-emerald-500/40 text-emerald-200"
                  cards={report.efeitos.slice(0, 3)}
                  onSelectTab={() => setActiveTab('efeito')}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />
              </div>

              {/* Dica informativa */}
              <div className="p-4 rounded-[3px] bg-gradient-to-r from-[#16111c] via-[#120e17] to-[#16111c] border border-[#c8a252]/30 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[3px] bg-[#1d1725] border border-[#c8a252]/40 flex items-center justify-center text-[#e8c367] shrink-0">
                    <Zap size={19} />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-cinzel font-bold tracking-[0.06em] text-[#f4e5c2]">
                      Monte ou aprimore seu deck com as cartas mais fortes
                    </h4>
                    <p className="text-[11px] sm:text-xs text-[#b8aa93]">
                      Clique em qualquer carta para ver seus efeitos detalhados ou copie seu código para adicionar diretamente ao seu deck.
                    </p>
                  </div>
                </div>

                {onOpenDeckBuilder && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenDeckBuilder();
                    }}
                    className="arena-btn px-4 py-2 rounded-[3px] bg-gradient-to-r from-[#8b6a2c] via-[#c8a252] to-[#8b6a2c] hover:brightness-110 text-[#120d06] font-cinzel font-black uppercase tracking-[0.12em] text-xs transition active:scale-95 flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Layers size={14} />
                    <span>Ir para Monte seu Deck</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* TAB ESPECÍFICA: TOP 10 COMPLETO */
            <div>
              {activeTab === 'heroi' && (
                <Top10List
                  categoryTitle="Top 10 Heróis da Comunidade"
                  categoryIcon={<Crown size={20} className="text-[#e8c367]" />}
                  cards={filterCards(report.herois)}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />
              )}
              {activeTab === 'combatente' && (
                <Top10List
                  categoryTitle="Top 10 Combatentes da Comunidade"
                  categoryIcon={<Sword size={20} className="text-red-400" />}
                  cards={filterCards(report.combatentes)}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />
              )}
              {activeTab === 'equipamento' && (
                <Top10List
                  categoryTitle="Top 10 Equipamentos da Comunidade"
                  categoryIcon={<Shield size={20} className="text-[#cbd5e1]" />}
                  cards={filterCards(report.equipamentos)}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />
              )}
              {activeTab === 'efeito' && (
                <Top10List
                  categoryTitle="Top 10 Efeitos da Comunidade"
                  categoryIcon={<Sparkles size={20} className="text-emerald-400" />}
                  cards={filterCards(report.efeitos)}
                  onSelectCard={onSelectCard}
                  onCopyCode={handleCopyCode}
                  copiedCode={copiedCode}
                />
              )}
            </div>
          )}
        </div>

        {/* RODAPÉ */}
        <div className="p-3 sm:p-4 bg-[#100c15] border-t border-[#c8a252]/25 text-[11px] text-[#9e917a] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span>
            Estatísticas calculadas a partir de todos os decks salvos na nuvem pelos jogadores.
          </span>
          <button
            onClick={onClose}
            className="arena-btn px-4 py-1.5 rounded-[3px] bg-[#1a1421] hover:bg-[#261d30] border border-[#c8a252]/35 text-[#dfd4be] hover:text-[#f4e5c2] font-cinzel font-bold uppercase tracking-[0.12em] transition text-[11px] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

/* Componente de Pódio (Top 3 de cada categoria) */
const CategoryPodiumCard: React.FC<{
  title: string;
  icon: React.ReactNode;
  badgeColor: string;
  cards: PopularCardStat[];
  onSelectTab: () => void;
  onSelectCard?: (card: CardData) => void;
  onCopyCode: (code: string) => void;
  copiedCode: string | null;
}> = ({ title, icon, badgeColor, cards, onSelectTab, onSelectCard, onCopyCode, copiedCode }) => {
  return (
    <div className="bg-[#120e17] border border-[#c8a252]/25 rounded-[3px] p-4 flex flex-col justify-between shadow-[0_12px_30px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(232,195,103,0.08)] hover:border-[#c8a252]/50 transition">
      <div>
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#c8a252]/20">
          <div className="flex items-center gap-2 min-w-0">
            {icon}
            <h3 className="text-xs sm:text-[13px] font-cinzel font-bold tracking-[0.04em] text-[#f4e5c2] truncate">
              {title}
            </h3>
          </div>
          <span className={`px-2 py-0.5 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider border shrink-0 ${badgeColor}`}>
            Top 3
          </span>
        </div>

        <div className="space-y-2.5">
          {cards.length === 0 ? (
            <div className="py-7 text-center text-[#8f826d] text-xs italic">
              Aguardando decks nos últimos 30 dias.
            </div>
          ) : (
            cards.map((item, idx) => (
              <div
                key={`${item.code}-${item.rank}-${idx}`}
                className="p-2 rounded-[3px] bg-[#0b090e] border border-[#c8a252]/18 hover:border-[#e8c367]/55 transition flex items-center gap-2.5 group cursor-pointer"
                onClick={() => onSelectCard && onSelectCard(item.card)}
              >
                {/* Badge Rank */}
                <div
                  className={`w-6 h-6 rounded-[2px] flex items-center justify-center font-cinzel font-black text-[11px] shrink-0 ${
                    item.rank === 1
                      ? 'bg-gradient-to-b from-[#e8c367] to-[#a98233] text-[#140e05] shadow-[0_0_10px_rgba(232,195,103,0.3)]'
                      : item.rank === 2
                      ? 'bg-gradient-to-b from-[#e2e8f0] to-[#94a3b8] text-[#0f172a]'
                      : 'bg-gradient-to-b from-[#b47142] to-[#7c4620] text-[#fff3e6]'
                  }`}
                >
                  #{item.rank}
                </div>

                {/* Miniatura */}
                <div className="w-9 h-12 rounded-[2px] bg-[#16111c] overflow-hidden shrink-0 border border-[#c8a252]/30">
                  {item.card.imageUrl ? (
                    <img src={item.card.imageUrl} alt={item.card.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-[#16111c] flex items-center justify-center text-[8px] text-[#8f826d]">
                      TCG
                    </div>
                  )}
                </div>

                {/* Informações */}
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-[#f3ead8] truncate group-hover:text-[#e8c367] transition">
                    {item.card.name}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#9e917a] mt-0.5">
                    <span className="text-[#e8c367] font-mono font-semibold">{item.usagePercentage}%</span>
                  </div>
                </div>

                {/* Copiar */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopyCode(item.code);
                  }}
                  className="p-1.5 rounded-[2px] text-[#8f826d] hover:text-[#f4e5c2] hover:bg-[#1e1726] transition cursor-pointer"
                  title="Copiar Código"
                >
                  {copiedCode === item.code ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <button
        onClick={onSelectTab}
        className="arena-btn mt-4 w-full py-2 rounded-[3px] bg-[#181220] hover:bg-[#231b2e] text-[#e8c367] hover:text-[#f8ebcb] text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] transition flex items-center justify-center gap-1.5 border border-[#c8a252]/30 hover:border-[#e8c367]/60 cursor-pointer"
      >
        <span>Ver Todas as 10 Cartas</span>
        <span>→</span>
      </button>
    </div>
  );
};

/* Componente Lista Top 10 Detalhada */
const Top10List: React.FC<{
  categoryTitle: string;
  categoryIcon: React.ReactNode;
  cards: PopularCardStat[];
  onSelectCard?: (card: CardData) => void;
  onCopyCode: (code: string) => void;
  copiedCode: string | null;
}> = ({ categoryTitle, categoryIcon, cards, onSelectCard, onCopyCode, copiedCode }) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[#c8a252]/20">
        <div className="flex items-center gap-2.5">
          {categoryIcon}
          <h3 className="text-base sm:text-lg font-cinzel font-bold uppercase tracking-[0.06em] text-[#f4e5c2]">
            {categoryTitle}
          </h3>
        </div>
        <span className="text-xs text-[#9e917a] font-mono">
          {cards.length} cartas encontradas
        </span>
      </div>

      {cards.length === 0 ? (
        <div className="py-14 text-center text-[#9e917a] text-xs flex flex-col items-center justify-center gap-1.5">
          <p className="font-semibold text-[#d5c8b0]">
            Nenhuma carta encontrada para esta categoria nos últimos 30 dias.
          </p>
          <p className="text-[11px] text-[#8f826d]">
            Salve decks com sua conta registrada por e-mail e senha para compor o Top 10!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {cards.map((item, idx) => {
            const isTop3 = item.rank <= 3;

            return (
              <div
                key={`${item.code}-${item.rank}-${idx}`}
                onClick={() => onSelectCard && onSelectCard(item.card)}
                className={`p-3 sm:p-4 rounded-[3px] border transition-all duration-200 flex items-center gap-3.5 group cursor-pointer ${
                  item.rank === 1
                    ? 'bg-gradient-to-r from-[#221a0d] via-[#14101a] to-[#120e17] border-[#e8c367]/60 shadow-[0_8px_24px_rgba(0,0,0,0.45)] hover:border-[#e8c367]'
                    : item.rank === 2
                    ? 'bg-[#120e17] border-[#cbd5e1]/40 hover:border-[#e2e8f0]/70'
                    : item.rank === 3
                    ? 'bg-[#120e17] border-[#b47142]/45 hover:border-[#d48b58]/75'
                    : 'bg-[#110d16] border-[#c8a252]/20 hover:border-[#c8a252]/55'
                }`}
              >
                {/* Ranking Badge */}
                <div
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[3px] flex items-center justify-center font-cinzel font-black text-sm shrink-0 shadow-md ${
                    item.rank === 1
                      ? 'bg-gradient-to-b from-[#f0cf7b] to-[#a98233] text-[#140e05] ring-1 ring-[#f4e5c2]/60'
                      : item.rank === 2
                      ? 'bg-gradient-to-b from-[#e2e8f0] to-[#94a3b8] text-[#0f172a] ring-1 ring-white/40'
                      : item.rank === 3
                      ? 'bg-gradient-to-b from-[#b47142] to-[#7c4620] text-[#fff3e6] ring-1 ring-[#d48b58]/50'
                      : 'bg-[#1a1421] text-[#cfc2aa] border border-[#c8a252]/25'
                  }`}
                >
                  #{item.rank}
                </div>

                {/* Imagem da carta */}
                <div className="w-12 h-16 sm:w-14 sm:h-20 rounded-[2px] bg-[#0b090e] overflow-hidden shrink-0 border border-[#c8a252]/30 shadow-md group-hover:scale-105 transition-transform">
                  {item.card.imageUrl ? (
                    <img
                      src={item.card.imageUrl}
                      alt={item.card.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[9px] text-[#8f826d] font-bold">
                      TCG
                    </div>
                  )}
                </div>

                {/* Dados da carta */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs sm:text-sm font-cinzel font-bold text-[#f3ead8] truncate group-hover:text-[#e8c367] transition">
                      {item.card.name}
                    </h4>
                    {isTop3 && (
                      <Crown size={13} className={item.rank === 1 ? 'text-[#e8c367]' : 'text-[#cbd5e1]'} />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-[#9e917a] mt-0.5">
                    <span className="font-mono text-[#d5c8b0]">{item.code}</span>
                    <span>•</span>
                    <span className="text-[#c8a252] font-semibold">{item.card.archetype || 'Sem arquétipo'}</span>
                    {item.card.ct !== undefined && (
                      <>
                        <span>•</span>
                        <span className="text-[#e8c367] font-bold">CT {item.card.ct}</span>
                      </>
                    )}
                    {item.card.attack !== undefined && (
                      <span className="text-red-300 font-bold">ATK {item.card.attack}</span>
                    )}
                    {item.card.defense !== undefined && (
                      <span className="text-sky-300 font-bold">DEF {item.card.defense}</span>
                    )}
                  </div>

                  {/* Barra de popularidade */}
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#9e917a] font-medium">Presença nos Decks:</span>
                      <span className="font-mono font-bold text-[#e8c367]">{item.usagePercentage}%</span>
                    </div>
                    <div className="w-full bg-[#09070c] h-1.5 rounded-[1px] overflow-hidden border border-[#c8a252]/20">
                      <div
                        className={`h-full transition-all duration-500 ${
                          item.rank === 1
                            ? 'bg-gradient-to-r from-[#c8a252] to-[#f4e5c2]'
                            : item.rank <= 3
                            ? 'bg-gradient-to-r from-[#8b6a2c] to-[#e8c367]'
                            : 'bg-[#c8a252]/75'
                        }`}
                        style={{ width: `${Math.max(8, Math.min(100, item.usagePercentage))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Botões de Ação */}
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectCard) onSelectCard(item.card);
                    }}
                    className="p-2 rounded-[3px] bg-[#1a1421] hover:bg-[#c8a252] border border-[#c8a252]/30 text-[#dfd4be] hover:text-[#120d06] transition shadow-sm cursor-pointer"
                    title="Ver Detalhes da Carta"
                  >
                    <Eye size={15} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCopyCode(item.code);
                    }}
                    className="p-2 rounded-[3px] bg-[#1a1421] hover:bg-[#261d30] border border-[#c8a252]/30 text-[#dfd4be] hover:text-[#f4e5c2] transition shadow-sm cursor-pointer"
                    title="Copiar Código"
                  >
                    {copiedCode === item.code ? (
                      <Check size={15} className="text-emerald-400" />
                    ) : (
                      <Copy size={15} />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

