import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from "motion/react";
import { 
  Zap, Heart, Layers, Hexagon, BookOpen,
  ShoppingCart, ExternalLink, Search, Filter, Box, ArrowDownAZ,
  Menu, X, ChevronRight, ChevronDown, ChevronUp, Scale, Ghost, Instagram, MessageCircle, Mail, Music, Info,
  Sword, Shield, Clock, AlertTriangle, Users, FileText, CheckCircle, Crown, Youtube, Settings, Sparkles,
  LogIn, LogOut, BookmarkCheck, Cloud, User as UserIcon, Edit2, Check, Flame, Trophy, Award, Package, Truck, Ticket, GraduationCap, Compass, Palette, Film
} from 'lucide-react';
import { Card } from './components/Card';
import { GameField } from './components/GameField';
import { DeckBuilderModal } from './components/DeckBuilderModal';
import { CardDetailModal } from './components/CardDetailModal';
import { AlbumModal } from './components/AlbumModal';
import { SavedDecksModal } from './components/SavedDecksModal';
import { AuthModal } from './components/AuthModal';
import { PopularCardsModal } from './components/PopularCardsModal';
import { CollectorsRankingModal } from './components/CollectorsRankingModal';
import { ChampionshipHistoryModal } from './components/ChampionshipHistoryModal';
import { UserProfileModal, TargetUserProfile } from './components/UserProfileModal';
import { useAuth } from './authService';
import GameBoard from './components/GameBoard';
import { TournamentManager } from './components/TournamentManager';
import { AdminPanel } from './components/AdminPanel';
import { LoreView } from './components/LoreView';
import { LorePortalTransition } from './components/LorePortalTransition';
import { TournamentPortalTransition } from './components/TournamentPortalTransition';
import { compareCardCodes } from './deckUtils';
import { db, storage, readBrowserCache, writeBrowserCache } from './firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { ref, listAll, getDownloadURL } from 'firebase/storage';
import { useCards, cleanCardCode, getBaseCardCode, getCardDisplayPriority, resolveModernFrameOnly, isLegacyCard } from './CardContext';
import { CardData, CardType, ArchetypeData, ExclusiveProduct, FeaturedRareCardsConfig, RafflePublicConfig, CarouselNewsItem, LEGADO_RARITIES, MODERNO_RARITIES } from './types';
import { NovidadesSection } from './components/NovidadesSection';
import { ProductDetailModal } from './components/ProductDetailModal';
import { GameGuideSections } from './components/GameGuideSections';
import { StoreModal } from './components/StoreModal';
import { addToCart, getCartItems, optimizeBase64ImagesInProducts, toProductSlug } from './storeService';
import { hasCachedRafflePublicConfig, readCachedRafflePublicConfig, subscribeRafflePublicConfig } from './raffleService';
import { hasCachedCarouselNews, readCachedCarouselNews, subscribeCarouselNews, saveCarouselNews } from './carouselNewsService';
import { applyOneYearCacheToStorageFolders, PRIORITY_VIDEO_STORAGE_FOLDERS } from './storageCacheService';
import { DuelBotModal } from './duel-bot/DuelBotModal';
import { GuidedTutorialMatchModal } from './components/GuidedTutorialMatchModal';
import { NavbarSpotifyMicroPlayer } from './components/SpotifySoundtrackSection';
import { useSectionNewIndicators } from './hooks/useSectionNewIndicators';
import { usePlayerNotifications } from './hooks/usePlayerNotifications';
import { PlayerNotificationsBell } from './components/PlayerNotificationsBell';
import { downloadPresentationGuidePdf } from './utils/presentationPdfGenerator';
import {
  HomeAestheticSettings,
  resolveHomeAesthetics,
  buildVideoOverlayBackground,
  buildVideoBottomFadeBackground,
  buildVideoFilterCss,
  buildMainTitleInlineStyle,
  buildSideTextInlineStyle,
  getTitleEffectClass,
  getSideTextEffectClass,
  getSectionTitleEffectClass,
  getHeroHeightClasses,
  getSynopsisFontCss,
  hexToRgba
} from './utils/homeAesthetics';
import {
  useThemeTextures,
  useSiteEffects,
  SiteEffectsToggleButton,
  ArcaneCyberTextureLayer,
  CyberArcaneCornerFrame,
  ThemeTexturesManagerModal,
  ThemeTextureSlot,
  DEFAULT_THEME_TEXTURES
} from './components/ArcaneCyberTheme';
import {
  useBlairSiteTour,
  ConhecaOSiteNavbarButton,
  BlairFirstVisitPromptModal,
  BlairSiteTourModal,
  BLAIR_TOUR_SLIDES,
  BlairTourSlide
} from './components/BlairSiteTourModal';
import { SiteShowcaseVideoModal } from './components/SiteShowcaseVideoModal';

// --- SUB-COMPONENTS ---

const ArchetypeCard: React.FC<ArchetypeData> = ({ name, icon: Icon, imageUrl, color, description, patchDate, isNew }) => (
  <div className={`py-4 px-3 md:px-4 border-b border-[#c8a252]/18 hover:bg-[#1a1520]/55 transition-colors duration-200 flex items-start gap-4 md:gap-5 group relative`}>
    {/* Ícone em medalhão de pedra */}
    <div className="shrink-0 flex items-center justify-center pt-0.5">
      <div className="p-2 bg-[#0d0a11]/95 border border-[#c8a252]/30 shadow-[inset_0_2px_6px_rgba(0,0,0,0.75)] rounded-[3px]">
        {imageUrl ? (
          <img src={imageUrl} alt={name} className="w-10 h-10 md:w-12 md:h-12 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]" />
        ) : Icon ? (
          <Icon className={`${color || 'text-[#d4af37]'} w-10 h-10 md:w-12 md:h-12`} />
        ) : (
          <div className="w-10 h-10 md:w-12 md:h-12 bg-[#16111c] flex items-center justify-center text-[#e8c367] font-cinzel font-bold text-base md:text-lg">
            {name.charAt(0)}
          </div>
        )}
      </div>
    </div>

    {/* Nome, descrição e registro discreto */}
    <div className="flex-1 min-w-0">
      <div className="flex items-baseline justify-between gap-2 mb-1 flex-wrap">
        <h4 className="font-cinzel font-bold text-base md:text-xl text-[#f3ead8] group-hover:text-[#e8c367] transition-colors tracking-wide flex items-center gap-2.5 flex-wrap">
          <span>{name}</span>
          {isNew && (
            <span className="text-[10px] font-cinzel font-bold uppercase tracking-[0.16em] text-[#e8c367] border-b border-[#c8a252]/60 pb-0.5">
              Novo no Patch
            </span>
          )}
        </h4>
        <span className="text-[11px] font-mono text-[#9d907a] tabular-nums">
          Patch {patchDate || '10/09/2026'}
        </span>
      </div>

      <p className="text-[#d6cbb7] text-xs md:text-sm leading-relaxed break-words">
        {description}
      </p>
    </div>
  </div>
);

const FieldItem = ({ label, value, icon: Icon, color }: { label: string, value: string, icon: any, color: string }) => (
  <div className="flex items-center gap-3 bg-[#141019]/80 p-3 rounded-[3px] border border-[#c8a252]/22">
    <div className={`p-2 rounded-[2px] bg-[#0c0910] border border-[#c8a252]/20 ${color}`}>
      <Icon size={18} />
    </div>
    <div>
      <div className="text-[11px] text-[#a79a84] uppercase tracking-wider font-cinzel">{label}</div>
      <div className="font-semibold text-[#f3ead8] text-sm">{value}</div>
    </div>
  </div>
);

const GameLore: React.FC<{
  textureSlot?: ThemeTextureSlot;
  showPlaceholderBadge?: boolean;
  onConfigureTexture?: (slotId: string) => void;
  aesthetics?: HomeAestheticSettings;
  siteEffectsEnabled?: boolean;
}> = ({ textureSlot, showPlaceholderBadge, onConfigureTexture, aesthetics, siteEffectsEnabled = true }) => {
  const secTitleColor = aesthetics?.sectionTitleColor || '#f5ecda';
  const secAccentColor = aesthetics?.sectionAccentColor || '#c8a252';
  const secScale = (aesthetics?.sectionTitleScale ?? 100) / 100;
  const secEffectClass = getSectionTitleEffectClass(aesthetics?.sectionTitleEffect, siteEffectsEnabled);

  return (
    <section id="sobre-light-dark" className="py-24 ld-medieval-section border-b border-[#c8a252]/20 relative overflow-hidden">
       {textureSlot && (
         <ArcaneCyberTextureLayer
           slot={textureSlot}
           variant="dark-magic"
           showPlaceholderBadge={showPlaceholderBadge}
           onOpenConfig={onConfigureTexture}
         />
       )}
       <div className="arcane-divider top-0 left-0 right-0 absolute" />

       <div className="container mx-auto px-4 sm:px-6 max-w-3xl relative z-10">
          <div className="text-center mb-10">
            <span
              className="block text-[11px] font-cinzel uppercase tracking-[0.3em] mb-2.5"
              style={{ color: hexToRgba(secAccentColor, 0.9) }}
            >
              Crônicas do Macroverso
            </span>
            <h2
              className={`font-cinzel font-black mb-5 uppercase tracking-[0.1em] drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] ${secEffectClass}`}
              style={{
                color: secTitleColor,
                fontSize: `clamp(${Math.round(28 * secScale)}px, ${(3.6 * secScale).toFixed(2)}vw, ${Math.round(48 * secScale)}px)`,
                filter:
                  siteEffectsEnabled && aesthetics?.sectionTitleEffect === 'glow'
                    ? `drop-shadow(0 0 18px ${secAccentColor})`
                    : undefined,
                ['--ld-glow-color' as any]: secAccentColor
              }}
            >
              Sobre Light Dark
            </h2>
            <div className="flex items-center justify-center gap-3">
              <div
                className="h-[1px] w-20"
                style={{ background: `linear-gradient(to right, transparent, ${hexToRgba(secAccentColor, 0.72)})` }}
              />
              <div
                className="w-2 h-2 rotate-45 border bg-[#6b1419]"
                style={{ borderColor: secAccentColor }}
              />
              <div
                className="h-[1px] w-20"
                style={{ background: `linear-gradient(to left, transparent, ${hexToRgba(secAccentColor, 0.72)})` }}
              />
            </div>
          </div>

          {/* Prosa editorial limpa direto sobre a pedra entalhada — sem blocos aninhados */}
          <div className="font-lore text-[#dfd4be] text-base sm:text-lg leading-[1.85] text-justify space-y-6">
            <p className="first-letter:text-5xl first-letter:font-cinzel first-letter:font-black first-letter:text-[#d4af37] first-letter:mr-3 first-letter:float-left first-letter:leading-none">
              <strong className="text-[#f5ecda] font-cinzel font-bold">Light Dark TCG</strong> é um jogo de cartas estratégico e colecionável nascido de uma campanha de RPG de mesa com mais de uma década de história. Dois ou quatro duelistas se enfrentam em combates dinâmicos de <strong className="text-[#e8c367]">Ação e Reação</strong>, lutando para reduzir os <strong className="text-[#e8c367]">20 pontos de Vida</strong> do adversário a zero.
            </p>
            <div className="arcane-divider opacity-50 my-6" />
            <p className="text-sm sm:text-base text-[#cfc3ab] leading-[1.85]">
              Cada jogador forja um grimório único de 30 a 35 cartas sem repetições e assume o comando de <strong className="text-[#f3ead8]">Heróis lendários, Combatentes, Equipamentos e Efeitos</strong> — canalizando <strong className="text-[#e8c367]">Mana</strong> e <strong className="text-[#e8c367]">Runas</strong> para invocar criaturas, responder no turno adversário e dominar linhagens ancestrais entre a <span className="text-[#e6b3b6] font-semibold">Magia Negra</span>, a <span className="text-[#e8c367] font-semibold">Alta Magia</span> e as relíquias arcanas do Macroverso.
            </p>
          </div>
       </div>
    </section>
  );
};

const TYPE_DEFINITIONS: Record<string, { text: string, colorName: string, colorClass: string }> = {
  'Combatente': {
    text: "As cartas combatentes são os ‘‘monstros’’ comuns e auxiliares de cada deck, eles não são classificados como heróis a não ser por efeitos únicos.",
    colorName: "AZUL",
    colorClass: "text-blue-500 border-blue-500"
  },
  'Herói': {
    text: "As cartas de Heróis são o foco dos decks, eles inicialmente ficam fora do deck principal, em uma área própria e precisam de condições específicas para serem invocados (alguns heróis só podem ser invocados pelo seu próprio efeito seguindo suas regras enquanto outros dependem de cartas de invocação), não é permitido ter 2 heróis em campo ao mesmo tempo a não ser por efeitos específicos.",
    colorName: "VERMELHO",
    colorClass: "text-red-500 border-red-500"
  },
  'Efeito': {
    text: "As cartas de efeitos são cartas de uso único ou contínuo que fazem uma ou mais ações, cada uma possui seu custo e condições de ativação que devem ser seguidas, uma carta de efeito após o término de seu uso é enviada a Zona Morta.",
    colorName: "ROXO",
    colorClass: "text-purple-500 border-purple-500"
  },
  'Equipamento': {
    text: "As cartas de equipamentos alteram status, adicionam arquétipos ou geram algum efeito diferente ao combatente equipado. Elas se vinculam a um combatente/herói até que o mesmo deixe o campo, caso o equipado deixe o campo, equipamento vai para a Zona Morta, caso um herói seja substituído por outro, o equipamento passa para o novo herói, não há limites de equipamentos em um mesmo alvo, o que define a ordem de prioridade de efeito entre eles é a Categoria, quanto maior, mais prioridade.",
    colorName: "VERDE",
    colorClass: "text-green-500 border-green-500"
  },
  'Token': {
    text: "Tokens são cartas vinculadas a cartas que se utilizam delas, tokens só podem ser afetadas por cartas que as afetam diretamente, elas ocupam espaço em campo mas não declaram ataques e nem possuem efeitos, tokens também não podem ser equipados. Os Tokens ficam no deck de heróis e você pode colocar no máximo 15, quando deixam o campo, elas voltam para o deck de heróis.",
    colorName: "AMARELO",
    colorClass: "text-yellow-400 border-yellow-400"
  }
};

const TypeModal = ({ type, onClose }: { type: string | null, onClose: () => void }) => {
  if (!type || !TYPE_DEFINITIONS[type]) return null;
  const def = TYPE_DEFINITIONS[type];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/82 backdrop-blur-sm animate-in fade-in zoom-in duration-200" onClick={onClose}>
      <div className="cyber-arcane-box p-7 sm:p-8 max-w-lg w-full relative shadow-2xl" onClick={e => e.stopPropagation()}>
        <CyberArcaneCornerFrame accent="gold" />
        <button onClick={onClose} className="absolute top-4 right-4 text-[#b4a792] hover:text-[#f5ecda] transition cursor-pointer">
          <X size={22} />
        </button>
        <span className="block text-[10px] font-cinzel uppercase tracking-[0.25em] text-[#c8a252] mb-1">
          Classe de Carta
        </span>
        <h3 className={`text-2xl sm:text-3xl font-cinzel font-black mb-4 uppercase tracking-wider ${def.colorClass.split(' ')[0]}`}>{type}</h3>
        <div className="arcane-divider mb-5 opacity-60" />
        <p className="font-lore text-[#dfd4be] leading-relaxed mb-6 text-justify text-sm sm:text-base">
          {def.text}
        </p>
        <div className={`text-[11px] font-cinzel font-bold tracking-[0.16em] border py-1.5 px-3.5 rounded-[2px] inline-block bg-[#0b090e]/90 ${def.colorClass}`}>
          MOLDURA: {def.colorName}
        </div>
      </div>
    </div>
  );
};

const ManualModal = ({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) => {
  const [activeTab, setActiveTab] = useState<'intro' | 'cards' | 'turns' | 'advanced'>('intro');

  if (!isOpen) return null;

  const tabs = [
    { id: 'intro', label: 'Básico', icon: Info },
    { id: 'cards', label: 'Cartas', icon: Layers },
    { id: 'turns', label: 'Turnos', icon: Clock },
    { id: 'advanced', label: 'Regras', icon: Scale },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#0a0a0c] animate-in fade-in zoom-in duration-200">
      <div className="w-full flex-1 flex flex-col relative overflow-hidden">
        
        {/* Header */}
        <div className="bg-[#110d15]/95 border-b border-[#c8a252]/30 p-4 flex justify-between items-center shrink-0">
          <h2 className="text-xl sm:text-2xl font-cinzel font-black text-[#f5ecda] flex items-center gap-2.5 tracking-wider">
            <BookOpen className="text-[#d4af37]" /> MANUAL DE REGRAS
          </h2>
          <button onClick={onClose} className="text-[#b4a792] hover:text-[#f5ecda] hover:bg-[#1f1926] p-2 rounded-[3px] border border-[#c8a252]/25 transition cursor-pointer">
            <X size={22} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex bg-[#0d0a11]/95 border-b border-[#c8a252]/25 shrink-0 w-full">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-1 md:gap-2 px-1 md:px-6 py-3.5 font-cinzel font-bold text-[10px] md:text-xs uppercase tracking-[0.14em] transition whitespace-nowrap border-b-2 cursor-pointer ${
                activeTab === tab.id 
                  ? 'border-[#d4af37] text-[#f5ecda] bg-[#1a1420]/80'
                  : 'border-transparent text-[#9d907a] hover:text-[#e6decb] hover:bg-[#15111a]/60'
              }`}
            >
              <tab.icon size={15} className="shrink-0 text-[#c8a252]" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-transparent">
          <div className="max-w-4xl mx-auto space-y-8">
            
            {activeTab === 'intro' && (
              <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-300">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                    <h3 className="text-xl font-bold text-purple-400 mb-4 flex items-center gap-2"><CheckCircle size={20}/> O Que É Preciso</h3>
                    <ul className="space-y-3 text-slate-300 text-sm leading-relaxed">
                      <li><strong className="text-white">Deck:</strong> Composto por 30 a 35 cartas (contando com os heróis, se houver).</li>
                      <li><strong className="text-white">Restrições:</strong> Não é permitido cartas repetidas. O uso de Herói é opcional, mas se usar, apenas 1 Herói e suas variações no Deck (com exceções para heróis que interagem entre si).</li>
                      <li><strong className="text-white">Tokens:</strong> Os Tokens ficam no Deck de Heróis (máximo de 15). Quando deixam o campo, voltam para o Deck de Heróis.</li>
                      <li><strong className="text-white">Opcionais:</strong> Campo físico, marcadores de status/vida/mana e dados D6/D20 para efeitos.</li>
                    </ul>
                  </div>
                  <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                    <h3 className="text-xl font-bold text-blue-400 mb-4 flex items-center gap-2"><Info size={20}/> Status do Jogo</h3>
                    <ul className="space-y-3 text-slate-300 text-sm leading-relaxed">
                      <li><strong className="text-white">Vida:</strong> Padrão de 20 pontos. Se chegar a 0, você perde.</li>
                      <li><strong className="text-white">Mana:</strong> Padrão de 12 pontos. Se renova no começo de cada rodada.</li>
                      <li><strong className="text-white">Runas:</strong> Quantidade de recursos gerados usados para efeitos poderosos.</li>
                    </ul>
                  </div>
                </div>

                <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                  <h3 className="text-xl font-bold text-white mb-4">Estrutura do Jogo</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm text-slate-300">
                    <div>
                      <p className="mb-2"><strong className="text-purple-400">Objetivo:</strong> Reduzir a vida do oponente a 0.</p>
                      <p className="mb-2"><strong className="text-purple-400">Duelo:</strong> Melhor de 3 jogos (1x1 ou 2x2).</p>
                      <p className="mb-2"><strong className="text-purple-400">Rodadas:</strong> Cada rodada possui 2 turnos (Ataque e Defesa) para cada jogador.</p>
                    </div>
                    <div>
                      <p className="mb-2"><strong className="text-purple-400">Início:</strong> Pedra, Papel e Tesoura ou Dado para decidir quem começa.</p>
                      <p className="mb-2"><strong className="text-purple-400">Mulligan:</strong> Jogadores compram 5 cartas. Podem retornar todas e comprar 5 novas uma única vez.</p>
                      <p className="mb-2 text-yellow-500 italic">Nota: Na primeira rodada completa, nenhum combatente causa dano de combate.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'cards' && (
              <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-300">
                <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                  <h3 className="text-xl font-bold text-white mb-4">Estrutura das Cartas</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs text-slate-300">
                    <div className="p-3 bg-black/30 rounded border border-slate-700">
                      <strong className="block text-yellow-400 mb-1">Categoria (CT)</strong>
                      Custo de invocação ou uso da carta.
                    </div>
                    <div className="p-3 bg-black/30 rounded border border-slate-700">
                      <strong className="block text-white mb-1">Status</strong>
                      Ataque e Vida (apenas Combatentes e Heróis).
                    </div>
                    <div className="p-3 bg-black/30 rounded border border-slate-700">
                      <strong className="block text-purple-400 mb-1">Arquétipo</strong>
                      Classificações que dão habilidades extras.
                    </div>
                    <div className="p-3 bg-black/30 rounded border border-slate-700">
                      <strong className="block text-blue-400 mb-1">Tipo</strong>
                      Ícone identificador (Espada, Escudo, etc).
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div className="flex gap-4 items-start bg-slate-900/50 p-4 rounded border-l-4 border-blue-500">
                    <div className="bg-blue-900/20 p-3 rounded text-blue-500"><Sword size={24}/></div>
                    <div>
                      <h4 className="font-bold text-blue-400 text-lg">Combatente (Azul)</h4>
                      <p className="text-slate-300 text-sm">Os "monstros" comuns e auxiliares. Não são classificados como Heróis a não ser por efeitos únicos.</p>
                    </div>
                  </div>

                  <div className="flex gap-4 items-start bg-slate-900/50 p-4 rounded border-l-4 border-red-500">
                    <div className="bg-red-900/20 p-3 rounded text-red-500"><Crown size={24}/></div>
                    <div>
                      <h4 className="font-bold text-red-400 text-lg">Herói (Vermelho)</h4>
                      <p className="text-slate-300 text-sm">Foco do deck. Ficam no Deck de Heróis (fora do principal). Precisam de condições específicas para invocar. Limite de 1 Herói em campo (salvo exceções).</p>
                    </div>
                  </div>

                  <div className="flex gap-4 items-start bg-slate-900/50 p-4 rounded border-l-4 border-green-500">
                    <div className="bg-green-900/20 p-3 rounded text-green-500"><Scale size={24}/></div>
                    <div>
                      <h4 className="font-bold text-green-400 text-lg">Equipamento (Verde)</h4>
                      <p className="text-slate-300 text-sm">Alteram status ou dão efeitos. Vinculados a um alvo. Se o alvo sai, o equipamento vai para a Zona Morta. Se um Herói é substituído, passa para o novo. Prioridade definida pelo CT (maior = mais prioridade).</p>
                    </div>
                  </div>

                  <div className="flex gap-4 items-start bg-slate-900/50 p-4 rounded border-l-4 border-purple-500">
                    <div className="bg-purple-900/20 p-3 rounded text-purple-500"><Zap size={24}/></div>
                    <div>
                      <h4 className="font-bold text-purple-400 text-lg">Efeito (Roxo)</h4>
                      <p className="text-slate-300 text-sm">Cartas de uso único ou contínuo. Possuem custo e condições. Após o uso, vão para a Zona Morta.</p>
                    </div>
                  </div>

                  <div className="flex gap-4 items-start bg-slate-900/50 p-4 rounded border-l-4 border-yellow-500">
                    <div className="bg-yellow-900/20 p-3 rounded text-yellow-400"><Hexagon size={24}/></div>
                    <div>
                      <h4 className="font-bold text-yellow-400 text-lg">Token (Amarelo)</h4>
                      <p className="text-slate-300 text-sm">Tokens são cartas vinculadas a cartas que se utilizam delas, só podem ser afetadas por cartas que as afetam diretamente, ocupam espaço em campo mas não declaram ataques, não possuem efeitos e não podem ser equipados. Ficam no Deck de Heróis (máximo de 15) e, quando deixam o campo, voltam para o Deck de Heróis.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'turns' && (
              <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-300">
                <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                  <h3 className="text-xl font-bold text-white mb-4">Estrutura da Rodada</h3>
                  <p className="text-slate-300 text-sm mb-6">
                    Formato de Ação e Reação. Quando o atacante joga, o defensor tem direito à Reação (pode usar cartas). Declarar ataque não é considerado ação padrão. Cartas usadas consomem Mana baseado no CT.
                  </p>
                  
                  <div className="relative border-l-2 border-slate-700 ml-4 space-y-8 pb-4">
                    <div className="relative pl-8">
                      <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-purple-500"></div>
                      <h4 className="font-bold text-white">1. Início de Rodada</h4>
                      <p className="text-xs text-slate-400">Recuperar Mana para 12. Comprar 1 Carta. Efeitos de Início de Turno ativam.</p>
                    </div>
                    <div className="relative pl-8">
                      <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-500"></div>
                      <h4 className="font-bold text-white">2. Turno de Ataque (Jogador 1)</h4>
                      <p className="text-xs text-slate-400">J1 usa cartas &rarr; J1 Ataca &rarr; J2 Reage/Não Reage &rarr; J1 Encerra turno.</p>
                    </div>
                    <div className="relative pl-8">
                      <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-red-500"></div>
                      <h4 className="font-bold text-white">3. Turno de Ataque (Jogador 2)</h4>
                      <p className="text-xs text-slate-400">J2 usa cartas &rarr; J2 Ataca &rarr; J1 Reage/Não Reage &rarr; J2 Encerra turno.</p>
                    </div>
                    <div className="relative pl-8">
                      <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-green-500"></div>
                      <h4 className="font-bold text-white">4. Fim da Rodada</h4>
                      <p className="text-xs text-slate-400">Rodada encerra. Nova rodada inicia. Mana só recupera no começo da nova rodada.</p>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                  <h3 className="text-xl font-bold text-red-400 mb-4 flex items-center gap-2"><Sword size={20}/> Regras de Combate</h3>
                  <ul className="list-disc pl-5 space-y-2 text-slate-300 text-sm">
                    <li>Em seu turno, o jogador pode declarar ataque ao inimigo.</li>
                    <li>Cada combatente pode atacar uma vez normalmente (exceto efeitos).</li>
                    <li><strong>Alvos:</strong> Combatente Inimigo ou Jogador Inimigo (se não houver combatentes no campo).</li>
                    <li><strong>Cálculo:</strong> Atacante usa seu ATAQUE contra a VIDA atual do alvo. O alvo perde vida igual ao ataque.</li>
                    <li><strong>Morte:</strong> Vida reduzida a 0 = Enviado para Zona Morta.</li>
                    <li><strong>Múltiplos Ataques:</strong> Um mesmo inimigo pode ser alvo de vários combatentes.</li>
                    <li><strong>Invocação:</strong> Combatentes invocados após o primeiro ataque não podem realizar ataques no mesmo turno (exceto Heróis que se invocam).</li>
                  </ul>
                </div>
              </div>
            )}

            {activeTab === 'advanced' && (
              <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-300">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                    <h3 className="text-lg font-bold text-yellow-400 mb-3 flex items-center gap-2"><Layers size={18}/> Correntes (Chains)</h3>
                    <p className="text-slate-300 text-sm leading-relaxed text-justify">
                      Sequência de cartas jogadas em resposta umas às outras. A ordem de ativação é pela <strong>última carta usada</strong> (LIFO - Last In, First Out). A reação ativa antes da ação.
                      <br/><br/>
                      <strong>Prioridade de CT:</strong> Se duas cartas possuem o mesmo gatilho, a Categoria (CT) determina a prioridade. CTs mais altos têm precedência.
                    </p>
                  </div>
                  
                  <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                    <h3 className="text-lg font-bold text-purple-400 mb-3 flex items-center gap-2"><Ghost size={18}/> Sem Deck (Deck Out)</h3>
                    <p className="text-slate-300 text-sm leading-relaxed text-justify">
                      Caso o deck de um jogador acabe, ele <strong>não perde o jogo imediatamente</strong>. Em vez disso, ele perde <strong>3 de vida</strong> sempre que tiver que comprar uma carta e não puder.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-800">
                  <h3 className="text-lg font-bold text-white mb-3 flex items-center gap-2"><FileText size={18}/> Observações Importantes</h3>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-300">
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> O uso de Herói é opcional, mas se usar, só é possível ter 1 Herói no Deck (com exceções para heróis que interagem entre si).</li>
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> Vida 0 nem sempre significa fim de jogo (depende de efeitos).</li>
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> Se retirar/voltar carta ao Deck, embaralhe.</li>
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> Heróis retornam ao Deck de Heróis, não ao Principal.</li>
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> Vida (20) e Mana (12) podem ser ultrapassados por efeitos.</li>
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> Arquétipos Lúmen/Darkus podem evoluir com cartas específicas.</li>
                    <li className="flex items-start gap-2"><span className="text-purple-500">•</span> Não há limite para cartas na mão.</li>
                    <li className="flex items-start gap-2"><span className="text-yellow-400">•</span> Tokens ficam no Deck de Heróis (máximo 15), ocupam espaço em campo sem atacar ou receber equipamentos, e retornam ao Deck de Heróis ao deixar o campo.</li>
                  </ul>
                </div>

                <div className="bg-gradient-to-r from-yellow-900/20 to-amber-900/20 p-6 rounded-lg border border-yellow-700/50">
                  <h3 className="text-xl font-bold text-yellow-500 mb-4 flex items-center gap-2"><Scale size={20}/> PATCH NOTES</h3>
                  <ul className="space-y-4 text-slate-300 text-sm">
                    <li>
                      <strong className="text-yellow-500 block mb-1">1. Reações Limitadas</strong>
                      Apenas uma carta de reação a uma ação (desde que tenha mana).
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">2. Correntes Inquebráveis</strong>
                      Não pode quebrar a corrente de efeitos de cartas.
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">3. Ordem de Autoridade</strong>
                      Efeitos com "A Qualquer Momento" (exceto Macroversal) &gt; Dano Primordial &gt; Arquétipo &gt; Efeitos de começo de rodada &gt; Efeitos de começo de turno &gt; Efeitos normais (efeitos condicionais não se aplicam nessa ordem e devem seguir as condições).<br/>
                      <span className="text-slate-400 italic mt-1 block">Exemplo: se a carta dar 5 de dano no começo da rodada, e tiver um Conceito, ele recupera as 5 de vida antes.</span>
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">4. Remoção de Alvo</strong>
                      Remover um alvo de um ataque durante o combate nega o ataque do atacante, ele não poderá atacar nesse mesmo turno.
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">5. Invocação de Heróis</strong>
                      Heróis só podem ser invocados por outras cartas de invocação caso não possuam condições de invocação próprias na carta de herói. Nesses casos, deve-se cumprir a condição de invocação.
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">6. Dano Primordial</strong>
                      O Dano Primordial se aplica a todas as cartas do jogador inimigo (Deck, mão ou Zonas) e deve ser aplicado quando o Herói ou Combatente é invocado, removendo a vida dele. Caso ela seja zerada, ele é enviado a Zona Morta, ignorando arquétipos e efeitos. Se ele não morrer, é invocado com menos vida (ex: toma 5 de dano primordial e tem 7 de vida, é invocado com 2 de vida). Combatentes e Heróis mortos pelo Dano Primordial não podem usar seus efeitos de campo, de invocação ou de serem eliminados por combate, pois eles oficialmente não entram em campo.
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">7. Equipamentos no Inimigo</strong>
                      Equipamentos podem ser colocados no campo inimigo equipando um combatente dele (exceto se especificar na própria carta).
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">8. Sinergia de Heróis</strong>
                      Heróis cujo o efeito interaja com outro herói que não possui o mesmo nome podem ser colocados no mesmo deck (exemplo Otto e Asmonious).
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">9. Efeitos em Combate</strong>
                      Somente efeitos de combatentes condicionais ou com "A Qualquer Momento" podem ser usados durante o combate.<br/>
                      <span className="text-slate-400 italic mt-1 block">Ex: "Durante o combate esse combatente recebe 8 de ataque" ou "A qualquer momento, retire 3 de ataque desse combatente e remova uma carta".</span>
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">10. Invocação Negada</strong>
                      Quando um Herói (do tipo que se invoca pelo próprio efeito) tem sua invocação negada, ele fica impossibilitado de ser invocado novamente até a rodada seguinte.
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">11. Resoluções Automáticas</strong>
                      Não é possível responder cartas que não foram ativadas por escolha de jogador, exemplo: "Invocação do Herói Criven", nesse caso ele é tratado como resolução a ação feita, que foi invocar o herói inimigo.
                    </li>
                    <li>
                      <strong className="text-yellow-500 block mb-1">12. Efeitos Negados e Invocações</strong>
                      <div className="space-y-2">
                        <p>Cartas com "nega o efeito de carta" não podem ser usadas para negar invocação (nunca puderam), combatentes com efeitos negados perdem todos os efeitos enquanto estiverem em campo, eles se tornaram combatentes/Heróis sem efeitos.</p>
                        <p>Efeitos de combatentes podem ser negados mesmo que não estejam em uso. Ex: O efeito do Dragão da Floresta Jovem se ativa quando ele ataca e no começo da rodada, agora não precisa mais dos gatilhos para se negar o efeito dele. (a não ser que a carta diga "quando o jogador inimigo usar efeito...")</p>
                        <p>Cartas com "nega uma carta usada" podem ser usadas para negar invocações.</p>
                      </div>
                    </li>
                  </ul>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
};

const BuyModal = ({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 w-full max-w-lg rounded-xl border border-slate-700 shadow-2xl relative animate-in fade-in zoom-in duration-200">
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-white">
          <X size={24} />
        </button>
        <div className="p-8">
          <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
            <ShoppingCart className="text-green-500" /> Onde Comprar
          </h2>
          <div className="space-y-4">
            <a 
              href="https://mypcards.com/LightDarkCardGame" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-between bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-600 hover:to-indigo-600 p-5 rounded-xl transition group shadow-lg shadow-purple-900/30 border border-purple-500/30 hover:scale-[1.02]"
            >
              <div className="flex flex-col">
                 <span className="font-bold text-white text-lg tracking-wide">MYP Cards</span>
                 <span className="text-purple-200 text-xs">Loja Oficial Online</span>
              </div>
              <ExternalLink size={20} className="text-white/80 group-hover:text-white group-hover:translate-x-1 transition-transform" />
            </a>

            <a 
              href="https://lista.mercadolivre.com.br/_CustId_3408665465?item_id=MLB6798439252&category_id=MLB432989&seller_id=3408665465&client=recoview-selleritems&recos_listing=true#origin=vip&component=sellerData&typeSeller=classic" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-between bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 p-5 rounded-xl transition group shadow-lg shadow-yellow-900/30 border border-yellow-400/40 hover:scale-[1.02]"
            >
              <div className="flex flex-col">
                 <span className="font-bold text-slate-950 text-lg tracking-wide">Mercado Livre</span>
                 <span className="text-slate-900 font-semibold text-xs">Produtos Selecionados</span>
              </div>
              <ExternalLink size={20} className="text-slate-950 group-hover:scale-110 transition-transform" />
            </a>

            <a 
              href="https://shopee.com.br/lps_cards_store" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-between bg-gradient-to-r from-orange-600 to-red-500 hover:from-orange-500 hover:to-red-400 p-5 rounded-xl transition group shadow-lg shadow-orange-900/30 border border-orange-500/30 hover:scale-[1.02]"
            >
              <div className="flex flex-col">
                 <span className="font-bold text-white text-lg tracking-wide">Shopee</span>
                 <span className="text-orange-100 text-xs">LPS Cards Store</span>
              </div>
              <ExternalLink size={20} className="text-white/80 group-hover:text-white group-hover:translate-x-1 transition-transform" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

const EASTER_EGG_SEQUENCE = [
  "2025/0001/00116",
  "2025/0001/00333",
  "2025/0001/00183",
  "2025/0001/00235",
  "2025/0001/00232",
  "2025/0001/00092",
  "2025/0001/00001",
  "2025/0001/00214"
];

const playBeep = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 600;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch (e) {
    console.error("Audio context not supported", e);
  }
};

const CatalogModal = ({ 
  isOpen, 
  onClose, 
  onOpenAdmin, 
  onOpenAuth,
  isAdmin,
  tourAutoOpenCard = false
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  onOpenAdmin: () => void; 
  onOpenAuth?: () => void;
  isAdmin?: boolean;
  tourAutoOpenCard?: boolean;
}) => {
  const { cards: allCards, collections, archetypes } = useCards();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCard, setSelectedCard] = useState<CardData | null>(null);
  const [easterEggStep, setEasterEggStep] = useState(0);
  const [showEasterEgg, setShowEasterEgg] = useState(false);
  const [filters, setFilters] = useState({
    type: "Todos",
    archetype: "Todos",
    collection: "Todos",
    frame: "Todos",
    rarity: "Todos",
    minCt: "",
    minAtk: "",
    minDef: "",
    sortBy: "code-asc"
  });

  const [visibleCount, setVisibleCount] = useState(60);
  const [expandVariations, setExpandVariations] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Reset pagination when search or filters change or when modal opens
  useEffect(() => {
    setVisibleCount(60);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [searchTerm, filters, isOpen, expandVariations]);

  const handleCardClick = (card: CardData) => {
    setSelectedCard(card);
    
    if (card.code === EASTER_EGG_SEQUENCE[easterEggStep]) {
      playBeep();
      const nextStep = easterEggStep + 1;
      if (nextStep === EASTER_EGG_SEQUENCE.length) {
        setShowEasterEgg(true);
        setEasterEggStep(0);
      } else {
        setEasterEggStep(nextStep);
      }
    } else if (card.code === EASTER_EGG_SEQUENCE[0]) {
      playBeep();
      setEasterEggStep(1);
    } else {
      setEasterEggStep(0);
    }
  };

  const checkRarityMatch = (cRarityRaw?: string, cFrameRaw?: string, targetRarity?: string): boolean => {
    if (!targetRarity || targetRarity === "Todos") return true;
    const cRarity = (cRarityRaw || '').trim();
    const cFrame = cFrameRaw || 'Legado';
    if (cRarity === targetRarity) return true;
    if (targetRarity === 'Moderno Comum' && cFrame === 'Moderno' && (cRarity === 'Comum' || cRarity === 'Beta' || !cRarity)) return true;
    if (targetRarity === 'Legado Comum' && cFrame === 'Legado' && (cRarity === 'Comum' || cRarity === 'Beta' || !cRarity)) return true;
    if (targetRarity === 'Legado Incomum' && cFrame === 'Legado' && cRarity === 'Incomum') return true;
    if (targetRarity === 'Moderno Incomum' && cFrame === 'Moderno' && cRarity === 'Incomum') return true;
    if (targetRarity === 'Legado Rara' && cFrame === 'Legado' && cRarity === 'Rara') return true;
    if (targetRarity === 'Moderno Rara' && cFrame === 'Moderno' && cRarity === 'Rara') return true;
    if (targetRarity === 'Legado Muito Rara' && cFrame === 'Legado' && cRarity === 'Muito Rara') return true;
    if (targetRarity === 'Moderno Muito Rara' && cFrame === 'Moderno' && cRarity === 'Muito Rara') return true;
    if (targetRarity === 'Legado Lendária' && cFrame === 'Legado' && cRarity === 'Lendária') return true;
    if (targetRarity === 'Moderno Lendária' && cFrame === 'Moderno' && cRarity === 'Lendária') return true;
    if (targetRarity === 'Legado Limitada' && cFrame === 'Legado' && (cRarity === 'Limitada' || cRarity === 'Limitadas')) return true;
    if (targetRarity === 'Moderno Limitada' && cFrame === 'Moderno' && (cRarity === 'Limitada' || cRarity === 'Limitadas')) return true;
    if (targetRarity === 'Moderno Macroversal' && (cRarity === 'Macroversal' || cRarity === 'Moderno Macroversal')) return true;
    return false;
  };

  const filteredCards = useMemo(() => {
    // Agrupa allCards estritamente pelo código base para que variações (skins, artes alternativas,
    // mesmo de outras coleções como LOUCURAS CAÓTICAS) usem o MESMO ESPAÇO no catálogo como variação!
    const groupedByCard = new Map<string, CardData[]>();
    for (const card of allCards) {
      const baseCode = getBaseCardCode(card.code, card.parentCode);
      const key = baseCode;
      if (!groupedByCard.has(key)) {
        groupedByCard.set(key, []);
      }
      groupedByCard.get(key)!.push(card);
    }

    // Para cada grupo de carta única, escolhe a carta principal baseando-se no filtro e prioridade
    const catalogCards: CardData[] = [];
    groupedByCard.forEach((group) => {
      let chosenCard: CardData;

      const anyCoverUrl = group.find(c => c.catalogCoverImageUrl)?.catalogCoverImageUrl;
      const anyCoverFrame = group.find(c => c.catalogCoverFrame)?.catalogCoverFrame;

      // 1. PRIORIDADE MÁXIMA: Capa manual definida pelo Administrador
      let manualCover: CardData | undefined = group.find(c => 
        c.isCatalogCover || 
        (anyCoverUrl && c.imageUrl === anyCoverUrl)
      );
      if (!manualCover && anyCoverUrl) {
        for (const c of group) {
          const v = c.variants?.find(v => v.imageUrl === anyCoverUrl);
          if (v) {
            const vRare = Boolean(v.isRarePrint || v.requiresAdminVerification);
            manualCover = {
              ...c,
              id: v.id || c.id,
              imageUrl: v.imageUrl,
              frame: v.frame || anyCoverFrame || c.frame || 'Moderno',
              variationType: v.name || c.variationType,
              rarity: v.rarity || c.rarity,
              isCatalogCover: true,
              isRarePrint: vRare,
              requiresAdminVerification: vRare,
              maxPrintCopies: vRare ? (v.maxPrintCopies || 1) : 0
            };
            break;
          }
        }
      }

      if (filters.frame === 'Legado') {
        const legacyMatch = group.find(c => (c.frame || 'Legado') === 'Legado' && !c.code?.endsWith('-M'));
        if (legacyMatch) {
          chosenCard = { ...legacyMatch, frame: 'Legado' };
        } else {
          let foundVariant: any = null;
          for (const c of group) {
            const v = c.variants?.find(v => (v.frame || 'Legado') === 'Legado');
            if (v) {
              const vRare = Boolean(v.isRarePrint || v.requiresAdminVerification);
              foundVariant = {
                ...c,
                imageUrl: v.imageUrl,
                frame: 'Legado',
                variationType: v.name,
                rarity: v.rarity || c.rarity,
                isRarePrint: vRare,
                requiresAdminVerification: vRare,
                maxPrintCopies: vRare ? (v.maxPrintCopies || 1) : 0
              };
              break;
            }
          }
          chosenCard = foundVariant || group[0];
        }
      } else if (filters.frame === 'Moderno') {
        const modernMatch = group.find(c => c.frame === 'Moderno' || (c.code && c.code.endsWith('-M')));
        if (modernMatch) {
          chosenCard = { ...modernMatch, frame: 'Moderno' };
        } else {
          let foundVariant: any = null;
          for (const c of group) {
            const v = c.variants?.find(v => v.frame === 'Moderno');
            if (v) {
              const vRare = Boolean(v.isRarePrint || v.requiresAdminVerification);
              foundVariant = {
                ...c,
                imageUrl: v.imageUrl,
                frame: 'Moderno',
                variationType: v.name || 'Novo Frame',
                rarity: v.rarity || c.rarity,
                isRarePrint: vRare,
                requiresAdminVerification: vRare,
                maxPrintCopies: vRare ? (v.maxPrintCopies || 1) : 0
              };
              break;
            }
          }
          chosenCard = foundVariant || group[0];
        }
      } else if (manualCover) {
        chosenCard = manualCover;
      } else {
        let candidates = group;
        if (filters.collection !== 'Todos') {
          const colMatches = group.filter(c => c.collection === filters.collection);
          if (colMatches.length > 0) {
            candidates = colMatches;
          }
        }

        // Quando filters.frame === 'Todos' e não há capa manual:
        // No catálogo geral, se a carta possui versão moderna (ou variação moderna), exibe o Frame Moderno na capa por padrão!
        const modernBase = candidates.find(c => c.frame === 'Moderno' || (c.code && c.code.endsWith('-M')));
        let modernVariant: any = null;
        if (!modernBase) {
          for (const c of candidates) {
            const v = c.variants?.find(v => v.frame === 'Moderno' || v.name?.toLowerCase().includes('moderno') || v.name?.toLowerCase().includes('novo frame'));
            if (v) {
              const vRare = Boolean(v.isRarePrint || v.requiresAdminVerification);
              modernVariant = {
                ...c,
                imageUrl: v.imageUrl,
                frame: 'Moderno',
                variationType: v.name || 'Novo Frame',
                rarity: v.rarity || c.rarity,
                isRarePrint: vRare,
                requiresAdminVerification: vRare,
                maxPrintCopies: vRare ? (v.maxPrintCopies || 1) : 0
              };
              break;
            }
          }
        }
        const legacyBase = candidates.find(c => (c.frame || 'Legado') === 'Legado' && !c.code?.endsWith('-M'));

        chosenCard = modernBase || modernVariant || legacyBase || candidates[0];
      }

      // Se um filtro de raridade ou coleção específico está ativo e a capa escolhida não corresponde,
      // mas existe uma variação que corresponde ao filtro, destaca a variação correspondente na capa!
      if (filters.rarity !== 'Todos' && !checkRarityMatch(chosenCard.rarity, chosenCard.frame, filters.rarity)) {
        for (const c of group) {
          const v = c.variants?.find(v =>
            checkRarityMatch(v.rarity || c.rarity, v.frame || c.frame, filters.rarity) &&
            (filters.frame === 'Todos' || (v.frame || 'Legado') === filters.frame)
          );
          if (v) {
            const vRare = Boolean(v.isRarePrint || v.requiresAdminVerification);
            chosenCard = {
              ...c,
              imageUrl: v.imageUrl,
              frame: v.frame || c.frame || 'Moderno',
              variationType: v.name || c.variationType,
              rarity: v.rarity || c.rarity,
              collection: v.collection || c.collection,
              isRarePrint: vRare,
              requiresAdminVerification: vRare,
              maxPrintCopies: vRare ? (v.maxPrintCopies || 1) : 0
            };
            break;
          }
        }
      }

      // Consolida todas as variações deste grupo dentro de chosenCard.variants (sem perder nenhuma skin/variação)
      const allVariants: any[] = [];
      group.forEach(item => {
        if (item.variants && item.variants.length > 0) {
          item.variants.forEach(v => {
            if (v.imageUrl && v.imageUrl !== chosenCard.imageUrl && !allVariants.some(existing => existing.imageUrl === v.imageUrl)) {
              allVariants.push({
                ...v,
                code: cleanCardCode(v.code || item.code)
              });
            }
          });
        }
        if (item.imageUrl && item.imageUrl !== chosenCard.imageUrl) {
          if (!allVariants.some(existing => existing.imageUrl === item.imageUrl)) {
            const itemRare = Boolean(item.isRarePrint || item.requiresAdminVerification);
            allVariants.push({
              id: item.id || `var_${item.code}`,
              name: item.variationType || (item.frame === 'Moderno' ? 'Novo Frame' : 'Legado'),
              imageUrl: item.imageUrl,
              frame: item.frame || (isLegacyCard(item) ? 'Legado' : 'Moderno'),
              code: cleanCardCode(item.code),
              collection: item.collection,
              rarity: item.rarity,
              tier: item.tier,
              isCatalogCover: Boolean(anyCoverUrl && item.imageUrl === anyCoverUrl),
              isRarePrint: itemRare,
              requiresAdminVerification: itemRare,
              maxPrintCopies: itemRare ? (item.maxPrintCopies || 1) : 0
            });
          }
        }
      });

      const chosenRare = Boolean(chosenCard.isRarePrint || chosenCard.requiresAdminVerification);

      const cardWithVariants: CardData = {
        ...chosenCard,
        catalogCoverImageUrl: anyCoverUrl || chosenCard.catalogCoverImageUrl,
        catalogCoverFrame: anyCoverFrame || chosenCard.catalogCoverFrame,
        isCatalogCover: Boolean(anyCoverUrl && chosenCard.imageUrl === anyCoverUrl),
        isRarePrint: chosenRare,
        requiresAdminVerification: chosenRare,
        maxPrintCopies: chosenRare ? (chosenCard.maxPrintCopies || 1) : 0,
        code: cleanCardCode(chosenCard.code),
        variants: allVariants
      };

      catalogCards.push(cardWithVariants);
    });

    return catalogCards.filter(card => {
      const searchLower = (searchTerm || "").toLowerCase();
      const matchesSearch = !searchLower ||
        (card.name || "").toLowerCase().includes(searchLower) || 
        (card.code || "").toLowerCase().includes(searchLower) ||
        (card.description || "").toLowerCase().includes(searchLower) ||
        (card.collection || "").toLowerCase().includes(searchLower) ||
        Boolean(card.variants && card.variants.some((v: any) =>
          (v.name || "").toLowerCase().includes(searchLower) ||
          (v.code || "").toLowerCase().includes(searchLower) ||
          (v.collection || "").toLowerCase().includes(searchLower)
        ));

      const matchesType = filters.type === "Todos" || card.type === filters.type;
      const matchesArchetype = filters.archetype === "Todos" || (card.archetype || "").includes(filters.archetype);
      
      // Se filtrando por coleção, verifica se a carta ou alguma de suas variações pertence a essa coleção
      const matchesCollection = filters.collection === "Todos" || 
        card.collection === filters.collection ||
        Boolean(card.variants && card.variants.some((v: any) => v.collection === filters.collection));

      const matchesFrame = filters.frame === "Todos" ||
        (card.frame || "Legado") === filters.frame ||
        Boolean(card.variants && card.variants.some((v: any) => (v.frame || "Legado") === filters.frame));

      const matchesRarity = filters.rarity === "Todos" ||
        checkRarityMatch(card.rarity, card.frame, filters.rarity) ||
        Boolean(card.variants && card.variants.some((v: any) => checkRarityMatch(v.rarity || card.rarity, v.frame || card.frame, filters.rarity)));

      const matchesCt = filters.minCt === "" || card.ct === parseInt(filters.minCt);
      
      // Exact match for ATK and DEF
      const matchesAtk = filters.minAtk === "" || (card.attack !== undefined && card.attack === parseInt(filters.minAtk));
      const matchesDef = filters.minDef === "" || (card.defense !== undefined && card.defense === parseInt(filters.minDef));

      return matchesSearch && matchesType && matchesArchetype && matchesCollection && matchesFrame && matchesRarity && matchesCt && matchesAtk && matchesDef;
    }).sort((a, b) => {
      switch (filters.sortBy) {
        case 'code-desc':
          return compareCardCodes(b.code, a.code) || (b.name || '').localeCompare(a.name || '');
        case 'name-asc':
          return (a.name || '').localeCompare(b.name || '') || compareCardCodes(a.code, b.code);
        case 'name-desc':
          return (b.name || '').localeCompare(a.name || '') || compareCardCodes(a.code, b.code);
        case 'ct-asc':
          return (a.ct || 0) - (b.ct || 0) || compareCardCodes(a.code, b.code);
        case 'ct-desc':
          return (b.ct || 0) - (a.ct || 0) || compareCardCodes(a.code, b.code);
        case 'atk-desc':
          return (b.attack || 0) - (a.attack || 0) || compareCardCodes(a.code, b.code);
        case 'def-desc':
          return (b.defense || 0) - (a.defense || 0) || compareCardCodes(a.code, b.code);
        case 'code-asc':
        default:
          return compareCardCodes(a.code, b.code) || (a.name || '').localeCompare(b.name || '');
      }
    });
  }, [allCards, searchTerm, filters]);

  // Lista expandida com todas as variações correspondentes aos filtros ativos (para soma total exata e opção de visualização expandida)
  const expandedFilteredCards = useMemo(() => {
    const list: CardData[] = [];
    for (const card of filteredCards) {
      const seenUrls = new Set<string>();
      const candidateVersions: CardData[] = [];

      if (card.imageUrl) {
        seenUrls.add(card.imageUrl);
        candidateVersions.push(card);
      }

      if (card.variants && card.variants.length > 0) {
        for (const v of card.variants) {
          if (!v.imageUrl || seenUrls.has(v.imageUrl)) continue;
          seenUrls.add(v.imageUrl);
          const vFrame = v.frame || (isLegacyCard(card) ? 'Moderno' : 'Legado');
          const vRare = Boolean(v.isRarePrint || v.requiresAdminVerification);
          candidateVersions.push({
            ...card,
            id: v.id || `var_${v.code || card.code}_${candidateVersions.length}`,
            code: cleanCardCode(v.code || card.code),
            imageUrl: v.imageUrl,
            frame: vFrame,
            variationType: v.name,
            collection: v.collection || card.collection,
            rarity: v.rarity || card.rarity,
            isVariation: true,
            isCatalogCover: Boolean(v.isCatalogCover),
            isRarePrint: vRare,
            requiresAdminVerification: vRare,
            maxPrintCopies: vRare ? (v.maxPrintCopies || 1) : 0
          });
        }
      }

      const matchingVersions = candidateVersions.filter(ver => {
        const verFrameMatch = filters.frame === "Todos" || (ver.frame || "Legado") === filters.frame;
        const verColMatch = filters.collection === "Todos" || (ver.collection || card.collection) === filters.collection;
        const verRarityMatch = filters.rarity === "Todos" || checkRarityMatch(ver.rarity, ver.frame, filters.rarity);
        return verFrameMatch && verColMatch && verRarityMatch;
      });

      if (matchingVersions.length > 0) {
        list.push(...matchingVersions);
      } else {
        list.push(card);
      }
    }
    return list;
  }, [filteredCards, filters.frame, filters.collection, filters.rarity]);

  const totalVariationsCount = expandedFilteredCards.length;
  const activeGridCards = expandVariations ? expandedFilteredCards : filteredCards;

  // Infinite scroll intersection observer for ultra-fast progressive card loading
  useEffect(() => {
    if (!isOpen || visibleCount >= activeGridCards.length) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 40, activeGridCards.length));
        }
      },
      {
        root: scrollContainerRef.current,
        rootMargin: '500px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isOpen, visibleCount, activeGridCards.length]);

  const [isTopBarMinimized, setIsTopBarMinimized] = useState(false);

  const handleCatalogScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop > 35 && !isTopBarMinimized) {
      setIsTopBarMinimized(true);
    }
    if (visibleCount >= activeGridCards.length) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 600) {
      setVisibleCount((prev) => Math.min(prev + 40, activeGridCards.length));
    }
  };

  const displayedCards = activeGridCards.slice(0, visibleCount);

  useLayoutEffect(() => {
    if (!isOpen) return;
    setIsTopBarMinimized(false);
    if (tourAutoOpenCard) {
      const sample = displayedCards[0] || allCards[0] || null;
      if (sample) {
        setSelectedCard(sample);
      }
    } else {
      setSelectedCard(null);
    }
  }, [isOpen, tourAutoOpenCard]);

  if (!isOpen) return null;

  return (
    <div data-tour-id="tour-catalog-open-view" className="fixed inset-0 z-[70] flex flex-col bg-slate-950 animate-in fade-in duration-200">
      
      {/* Use the new extracted component */}
      {selectedCard && (
        <CardDetailModal 
          card={selectedCard} 
          onClose={() => setSelectedCard(null)} 
          onSelectRelated={(related) => handleCardClick(related)}
          onOpenAuth={() => onOpenAuth?.()}
        />
      )}

      {/* Easter Egg Modal */}
      {showEasterEgg && (
        <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in zoom-in duration-300">
          <div className="cyber-arcane-box p-8 max-w-md w-full text-center border-[#c8a252]/65">
            <h3 className="text-2xl font-cinzel font-black text-[#e8c367] mb-4">O Caminho foi Revelado</h3>
            <p className="text-[#dfd4be] font-lore mb-8 text-lg">
              Parabéns, você está no caminho certo, pegue seu prêmio!
            </p>
            <a 
              href="https://drive.google.com/file/d/1gB661Rzj3zvXfD9-5NeIDq2acyPniU1x/view?usp=sharing"
              target="_blank"
              rel="noopener noreferrer"
              className="arena-btn ld-forged-cta inline-block py-3 px-8 transition-all"
              onClick={() => setShowEasterEgg(false)}
            >
              Resgatar Prêmio
            </a>
            <button 
              onClick={() => setShowEasterEgg(false)}
              className="block w-full mt-4 text-[#a89b85] hover:text-[#f5ecda] text-sm cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {isTopBarMinimized ? (
        <div className="bg-[#0d0a12]/95 border-b border-[#c8a252]/30 px-3 py-1 flex items-center justify-center shrink-0 relative z-20 shadow-md">
          <button
            type="button"
            onClick={() => setIsTopBarMinimized(false)}
            className="arena-btn px-4 py-0.5 rounded-[2px] bg-[#16121c] hover:bg-[#221a26] border border-[#c8a252]/45 text-[#e8c367] hover:text-[#fdf4df] transition flex items-center gap-1.5 text-[10px] font-cinzel font-bold uppercase tracking-wider shadow cursor-pointer"
            title="Expandir barra superior do Catálogo"
          >
            <ChevronDown size={15} className="text-[#e8c367]" />
          </button>
        </div>
      ) : (
        <>
          <div className="bg-[#0d0a12]/96 border-b border-[#c8a252]/30 p-4 flex flex-wrap justify-between items-center gap-3 shadow-[0_12px_32px_rgba(0,0,0,0.8)] z-20 relative">
            <div className="flex flex-wrap items-center gap-3">
              <div className="p-2 bg-[#1a1410] border border-[#c8a252]/45 text-[#e8c367] rounded-[2px] shadow-[inset_0_1px_0_rgba(232,195,103,0.2)]">
                <BookOpen size={20} className="shrink-0" />
              </div>
              <div>
                <div className="text-[10px] font-cinzel uppercase tracking-[0.22em] text-[#c8a252]">
                  Acervo Oficial · Grimório de Cartas
                </div>
                <h2 className="text-xl sm:text-2xl font-cinzel font-black text-[#f5ecda] flex flex-wrap items-center gap-2.5">
                  <span>Catálogo de Cartas</span>
                  <span className="text-[#e8c367] text-xs font-mono font-bold tabular-nums">
                    · {totalVariationsCount} registros
                  </span>
                  {isAdmin && !expandVariations && totalVariationsCount !== filteredCards.length && (
                    <span className="text-[#9b8e78] text-xs font-mono font-normal">
                      ({filteredCards.length} cartas base agrupadas)
                    </span>
                  )}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                onClick={() => setExpandVariations(prev => !prev)}
                className={`arena-btn px-3.5 py-1.5 text-xs font-cinzel font-bold uppercase tracking-wider border rounded-[3px] transition flex items-center gap-1.5 cursor-pointer ${
                  expandVariations
                    ? 'ld-forged-cta'
                    : 'bg-[#16121c] border-[#c8a252]/35 text-[#e6decb] hover:text-[#fdf4df] hover:border-[#e8c367]/70'
                }`}
                title={expandVariations ? 'Agrupar variações na mesma carta' : 'Mostrar todas as variações individualmente na grade'}
              >
                <Layers size={14} className={expandVariations ? 'text-[#161006]' : 'text-[#c8a252]'} />
                {expandVariations ? 'Agrupar Variações' : 'Mostrar Variações'}
              </button>
              {isAdmin && (
                <button 
                  onClick={onOpenAdmin} 
                  className="arena-btn p-2 bg-[#16121c] border border-[#c8a252]/35 hover:border-[#e8c367]/70 text-[#cfc3ab] hover:text-[#e8c367] rounded-[3px] transition cursor-pointer"
                  title="Admin do Catálogo"
                >
                  <Settings size={18} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsTopBarMinimized(true)}
                className="arena-btn p-2 bg-[#16121c] border border-[#c8a252]/35 hover:border-[#e8c367]/70 text-[#cfc3ab] hover:text-[#e8c367] rounded-[3px] transition cursor-pointer"
                title="Minimizar barra superior"
              >
                <ChevronUp size={18} />
              </button>
              <button onClick={onClose} className="arena-btn p-2 bg-[#16121c] border border-[#c8a252]/35 hover:border-[#b33840] text-[#e6decb] hover:text-[#f5ecda] rounded-[3px] transition cursor-pointer">
                <X size={20} />
              </button>
            </div>
          </div>

      <div className="bg-[#0e0b13]/94 border-b border-[#c8a252]/20 p-3.5 sm:p-4 flex flex-col xl:flex-row gap-3 z-10">
        <div className="flex items-center bg-[#0a080d] border border-[#c8a252]/35 focus-within:border-[#e8c367] rounded-[3px] overflow-hidden w-full xl:w-80 shrink-0">
          <Search className="ml-3 text-[#c8a252]/80 shrink-0" size={16} />
          <input 
            type="text" 
            placeholder="Nome, Código ou Palavra Chave..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-transparent py-2 pl-2 pr-4 text-sm text-[#f5ecda] placeholder-[#7e7260] focus:outline-none transition !border-0 !shadow-none"
          />
        </div>

        <div className="flex flex-col md:flex-row flex-wrap gap-2 items-start md:items-center flex-1">
          {/* Row 1 Mobile: Collection / Type */}
          <div className="flex w-full md:w-auto gap-2 flex-wrap">
            <div className="flex items-center gap-2 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] px-2.5 py-1.5 flex-1 md:flex-none">
              <span className="text-[#c8a252]"><Box size={13}/></span>
              <select 
                className="bg-transparent text-xs font-semibold text-[#f5ecda] outline-none cursor-pointer w-full md:w-40 !border-0 !shadow-none"
                value={filters.collection}
                onChange={(e) => setFilters({...filters, collection: e.target.value})}
              >
                <option value="Todos">Todas as Coleções</option>
                {collections.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="flex items-center gap-2 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] px-2.5 py-1.5 flex-1 md:flex-none">
              <span className="text-[10px] font-cinzel text-[#c8a252] uppercase font-bold tracking-wider">Frame</span>
              <select 
                className="bg-transparent text-xs font-semibold text-[#f5ecda] outline-none cursor-pointer w-full md:w-28 !border-0 !shadow-none"
                value={filters.frame}
                onChange={(e) => setFilters({...filters, frame: e.target.value})}
              >
                <option value="Todos">Todos</option>
                <option value="Legado">Legado</option>
                <option value="Moderno">Moderno</option>
              </select>
            </div>

            <div className="flex items-center gap-2 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] px-2.5 py-1.5 flex-1 md:flex-none">
              <span className="text-[10px] font-cinzel text-[#c8a252] uppercase font-bold tracking-wider">Raridade</span>
              <select 
                className="bg-transparent text-xs font-semibold text-[#f5ecda] outline-none cursor-pointer w-full md:w-44 !border-0 !shadow-none"
                value={filters.rarity}
                onChange={(e) => setFilters({...filters, rarity: e.target.value})}
              >
                <option value="Todos">Todas as Raridades</option>
                <optgroup label="Frame Moderno">
                  {MODERNO_RARITIES.map(r => (
                    <option key={r} value={r}>
                      {r} {r === 'Moderno Macroversal' ? '★ (1/ano)' : ''}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Frame Legado">
                  {LEGADO_RARITIES.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="flex items-center gap-2 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] px-2.5 py-1.5 flex-1 md:flex-none">
              <Filter size={13} className="text-[#c8a252]" />
              <select 
                className="bg-transparent text-xs font-semibold text-[#f5ecda] outline-none cursor-pointer w-full !border-0 !shadow-none"
                value={filters.type}
                onChange={(e) => setFilters({...filters, type: e.target.value})}
              >
                <option value="Todos">Todos os Tipos</option>
                <option value="Herói">Herói</option>
                <option value="Combatente">Combatente</option>
                <option value="Equipamento">Equipamento</option>
                <option value="Efeito">Efeito</option>
                <option value="Token">Token</option>
              </select>
            </div>
          </div>

          {/* Row 2 Mobile: Archetype / Stats / Clear */}
          <div className="flex w-full md:w-auto gap-2 flex-wrap items-center">
            <div className="flex items-center gap-2 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] px-2.5 py-1.5 flex-1 md:flex-none min-w-[120px]">
              <span className="text-[10px] font-cinzel text-[#c8a252] uppercase font-bold tracking-wider">Arquétipo</span>
              <select 
                className="bg-transparent text-xs font-semibold text-[#f5ecda] outline-none cursor-pointer w-full md:w-32 !border-0 !shadow-none"
                value={filters.archetype}
                onChange={(e) => setFilters({...filters, archetype: e.target.value})}
              >
                <option value="Todos">Todos</option>
                {archetypes.map(a => <option key={a.name} value={a.name}>{a.name}</option>)}
              </select>
            </div>

            <div className="flex items-center gap-1.5 flex-1 md:flex-none">
              <input 
                type="number" 
                placeholder="CT" 
                className="w-full md:w-16 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] py-1.5 px-2.5 text-xs text-[#f5ecda] outline-none"
                value={filters.minCt}
                onChange={(e) => setFilters({...filters, minCt: e.target.value})}
              />
              <input 
                type="number" 
                placeholder="ATK" 
                className="w-full md:w-16 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] py-1.5 px-2.5 text-xs text-[#f5ecda] outline-none"
                value={filters.minAtk}
                onChange={(e) => setFilters({...filters, minAtk: e.target.value})}
              />
              <input 
                type="number" 
                placeholder="VIDA" 
                className="w-full md:w-16 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] py-1.5 px-2.5 text-xs text-[#f5ecda] outline-none"
                value={filters.minDef}
                onChange={(e) => setFilters({...filters, minDef: e.target.value})}
              />
            </div>
          
            <div className="flex items-center gap-2 bg-[#100d15] border border-[#c8a252]/28 rounded-[3px] px-2.5 py-1.5 flex-1 md:flex-none">
              <ArrowDownAZ size={13} className="text-[#c8a252] shrink-0" />
              <span className="text-[10px] font-cinzel text-[#c8a252] uppercase font-bold tracking-wider shrink-0">Ordem</span>
              <select 
                className="bg-transparent text-xs font-semibold text-[#f5ecda] outline-none cursor-pointer w-full md:w-44 !border-0 !shadow-none"
                value={filters.sortBy}
                onChange={(e) => setFilters({...filters, sortBy: e.target.value})}
              >
                <option value="code-asc">Código (Crescente)</option>
                <option value="code-desc">Código (Decrescente)</option>
                <option value="name-asc">Nome (A - Z)</option>
                <option value="name-desc">Nome (Z - A)</option>
                <option value="ct-asc">CT (Menor &gt; Maior)</option>
                <option value="ct-desc">CT (Maior &gt; Menor)</option>
                <option value="atk-desc">ATK (Maior)</option>
                <option value="def-desc">VIDA (Maior)</option>
              </select>
            </div>
          
            <button 
              onClick={() => {
                setFilters({ type: "Todos", archetype: "Todos", collection: "Todos", frame: "Todos", rarity: "Todos", minCt: "", minAtk: "", minDef: "", sortBy: "code-asc" });
                setSearchTerm("");
              }}
              className="text-xs font-cinzel font-bold uppercase tracking-wider text-[#c8a252] hover:text-[#f0d592] underline ml-auto md:ml-2 whitespace-nowrap cursor-pointer"
            >
              Limpar Filtros
            </button>
          </div>
        </div>
      </div>
      </>
      )}

      <div
        ref={scrollContainerRef}
        onScroll={handleCatalogScroll}
        className="flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar"
      >
        {activeGridCards.length > 0 ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2 md:gap-8 justify-items-center">
              {displayedCards.map((card, idx) => (
                <div
                  key={`${card.code || card.name}_${card.imageUrl || ''}_${card.frame || ''}_${idx}`}
                  data-tour-id={idx === 0 ? 'tour-catalog-first-card' : undefined}
                  className="scale-[0.65] md:scale-90 origin-top w-full flex justify-center -mb-24 md:mb-0"
                  onClick={() => handleCardClick(card)}
                >
                   <Card {...card} priority={idx < 28} />
                </div>
              ))}
            </div>

            {visibleCount < activeGridCards.length && (
              <div ref={sentinelRef} className="h-20 w-full flex items-center justify-center pt-8 pb-4">
                <button
                  type="button"
                  onClick={() => setVisibleCount(activeGridCards.length)}
                  className="arena-btn flex items-center gap-2 text-xs font-cinzel font-bold uppercase tracking-wider text-[#e8c367] hover:text-[#fdf4df] bg-[#16121d] hover:bg-[#221b2b] px-5 py-2.5 rounded-[3px] border border-[#c8a252]/45 transition cursor-pointer"
                >
                  Mostrar todas as cartas ({displayedCards.length} de {activeGridCards.length})
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-[#9b8e78]">
            <Ghost size={58} className="mb-4 opacity-50 text-[#c8a252]" />
            <p className="text-xl font-cinzel font-bold text-[#f5ecda]">Nenhuma carta encontrada</p>
            <p className="text-sm font-lore mt-1">Tente ajustar seus filtros de busca.</p>
          </div>
        )}
      </div>
    </div>
  );
};



const defaultModernShowcase: CardData[] = [
  {
    name: "Mahina - O Arauto do Véu",
    type: "Herói",
    archetype: "Véu / Caos",
    collection: "Invasão do Caos",
    ct: 11,
    attack: 12,
    defense: 12,
    description: "Arauto Supremo do Véu. Enquanto estiver em campo, manipula o fluxo do espaço e do tempo.",
    imageUrl: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/wb_images%2F1788736620932_Prancheta%2014.png?alt=media&token=efac4eed-1323-40d1-a15c-9687c910a9b2",
    code: "2026/0001/00301",
    frame: "Moderno"
  },
  {
    name: "Arthemiel do Véu",
    type: "Combatente",
    archetype: "Véu",
    collection: "Invasão do Caos",
    ct: 9,
    attack: 10,
    defense: 9,
    description: "Combatente das sombras do Véu que dissipa magias de combate dos adversários.",
    imageUrl: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/wb_images%2F1788736640296_Prancheta%2024.png?alt=media&token=aadd5a29-3fe7-4782-a975-03b4600fe18c",
    code: "2026/0001/00302",
    frame: "Moderno"
  },
  {
    name: "ESCUDO DA PALADINA",
    type: "Efeito",
    archetype: "Solador",
    collection: "Invasão do Caos",
    ct: 4,
    attack: 0,
    defense: 0,
    description: "Uma vez por rodada, anula o dano total direcionado a um combatente aliado.",
    imageUrl: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/wb_images%2F1781635147380_Prancheta%20322.webp?alt=media&token=19ad976b-5699-48b7-8146-7854d11f0975",
    code: "2026_0001_00395",
    frame: "Moderno"
  },
  {
    name: "Canhão Macroversal",
    type: "Equipamento",
    archetype: "Macroversal",
    collection: "Invasão do Caos",
    ct: 6,
    attack: 0,
    defense: 0,
    description: "O combatente equipado recebe +8 de ataque em ataques frontais e dispara contra a zona de reserva.",
    imageUrl: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/wb_images%2F1781635874862_Prancheta%20542.webp?alt=media&token=a10de265-f51e-4ad5-8e78-a028d38c0da4",
    code: "2026_0001_00417",
    frame: "Moderno"
  }
];

const defaultExclusiveProducts: ExclusiveProduct[] = [
  {
    title: "Deck Halloween - Invasão das Sombras",
    badge: "Edição Especial Halloween",
    description: "Adquira o Deck Temático de Halloween completo pronto para jogar com criaturas das trevas e magias sombrias. Escolha entre a versão Normal tradicional e a cobiçada versão Full Foil 100% holográfica!",
    mediaType: "video",
    mediaUrl: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/home_videos%2FSeamless_looping_video_from_image_202606031804%20(1).mp4?alt=media&token=efbb7217-ad2c-466f-bb35-55903af9b685",
    mediaList: [
      {
        type: "video",
        url: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/home_videos%2FSeamless_looping_video_from_image_202606031804%20(1).mp4?alt=media&token=efbb7217-ad2c-466f-bb35-55903af9b685"
      },
      {
        type: "image",
        url: "https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/wb_images%2F1788736620932_Prancheta%2014.png?alt=media&token=efac4eed-1323-40d1-a15c-9687c910a9b2"
      }
    ],
    cardCodes: "eyJtYWluIjpbIjIwMjUvMDAwMS8wMDAwMSIsIjIwMjUvMDAwMS8wMDAwMiIsIjIwMjUvMDAwMS8wMDAwMiIsIjIwMjUvMDAwMS8wMDAwMyIsIjIwMjUvMDAwMS8wMDAwNCIsIjIwMjUvMDAwMS8wMDAwNSJdLCJzaWRlIjpbIjIwMjUvMDAwMS8wMDAwNiJdfQ==",
    price: "R$ 89,90",
    priceVariations: [
      {
        name: "Versão Normal",
        price: "R$ 89,90",
        badge: "Padrão",
        description: "Acabamento tradicional não-foil com todas as cartas inclusas",
        buttonLink: "https://mpago.la/1FZ3Mip",
        isDefault: true
      },
      {
        name: "Versão Full Foil",
        price: "R$ 149,90",
        badge: "Full Foil",
        description: "Edição Especial Halloween: 100% das cartas do deck com acabamento holográfico Full Foil",
        buttonLink: "https://mpago.la/1FZ3Mip",
        isDefault: false
      }
    ],
    buttonText: "Comprar Agora",
    buttonLink: "https://mpago.la/1FZ3Mip",
    noLinkMessage: "PRÉ VENDA DE HALLOWEEN ABRE EM 15/10",
    isButtonActive: true,
    isActive: true
  }
];

export default function App() {
  const { cards: allCards, collections, archetypes } = useCards();
  const { user, isAdmin, logout, changeDisplayName } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isBuyModalOpen, setIsBuyModalOpen] = useState(false);
  const [storeInitialTab, setStoreInitialTab] = useState<'vitrine' | 'carrinho'>('vitrine');
  const [storeInitialOrderId, setStoreInitialOrderId] = useState<string | null>(null);
  const [storeInitialListingId, setStoreInitialListingId] = useState<string | null>(null);
  const [storeInitialVariationIdx, setStoreInitialVariationIdx] = useState<number | undefined>(undefined);
  const [pendingProductSlug, setPendingProductSlug] = useState<{ slug: string; varIdx?: number } | null>(null);
  const [cartCount, setCartCount] = useState<number>(() => {
    return getCartItems().reduce((sum, i) => sum + i.quantity, 0);
  });
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [isLoreOpen, setIsLoreOpen] = useState(false);
  const [isLorePortalActive, setIsLorePortalActive] = useState(false);

  const openLoreWithPortal = () => {
    if (isLoreOpen || isLorePortalActive) return;
    setIsLorePortalActive(true);
  };
  const [isDeckBuilderOpen, setIsDeckBuilderOpen] = useState(false);
  const [isAlbumOpen, setIsAlbumOpen] = useState(false);
  const [isSavedDecksOpen, setIsSavedDecksOpen] = useState(false);
  const [isPopularCardsOpen, setIsPopularCardsOpen] = useState(false);
  const [isCollectorsRankingOpen, setIsCollectorsRankingOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const [openRaffleSignal, setOpenRaffleSignal] = useState(0);
  const [isGameOpen, setIsGameOpen] = useState(false);

  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isUserMenuOpen]);
  const [isTournamentOpen, setIsTournamentOpen] = useState(false);
  const [isTournamentPortalActive, setIsTournamentPortalActive] = useState(false);
  const openTournamentWithPortal = () => {
    if (isTournamentOpen || isTournamentPortalActive) return;
    setIsTournamentPortalActive(true);
  };
  const [activeTournamentId, setActiveTournamentId] = useState<string | undefined>(undefined);
  const [isChampionshipHistoryOpen, setIsChampionshipHistoryOpen] = useState(false);
  const [isUserProfileOpen, setIsUserProfileOpen] = useState(false);
  const [targetUserProfile, setTargetUserProfile] = useState<TargetUserProfile | null>(null);
  const [userProfileInitialTab, setUserProfileInitialTab] = useState<'wishlist' | 'most_wanted' | 'stats' | 'verifications' | 'orders'>('wishlist');

  const openUserProfile = (profile?: TargetUserProfile | null, tab: 'wishlist' | 'most_wanted' | 'stats' | 'verifications' | 'orders' = 'wishlist') => {
    setTargetUserProfile(profile || null);
    setUserProfileInitialTab(tab);
    setIsUserProfileOpen(true);
  };

  const {
    notifications: playerNotifications,
    unreadCount: playerUnreadCount,
    isUnread: isPlayerNotificationUnread,
    markAsRead: markPlayerNotificationRead,
    markAllAsRead: markAllPlayerNotificationsRead,
    pendingRareVerificationsCount,
  } = usePlayerNotifications(user);

  const handleOpenNotificationRareVerifications = () => {
    setIsMenuOpen(false);
    setIsUserMenuOpen(false);
    openUserProfile(null, 'verifications');
  };

  const handleOpenNotificationTournament = (tournamentId: string) => {
    setIsMenuOpen(false);
    setIsUserMenuOpen(false);
    markSectionSeen('torneio');
    setActiveTournamentId(tournamentId);
    setIsTournamentOpen(true);
  };

  const handleOpenNotificationListing = (listingId: string) => {
    setIsMenuOpen(false);
    setIsUserMenuOpen(false);
    markSectionSeen('mercado');
    setStoreInitialOrderId(null);
    setStoreInitialTab('vitrine');
    setStoreInitialListingId(listingId);
    setIsBuyModalOpen(true);
  };
  const [adminMode, setAdminMode] = useState<'none' | 'home' | 'catalog' | 'master' | 'store' | 'raffle'>('none');
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const DEFAULT_SHOWCASE_CARDS: CardData[] = [
    {
      ...defaultModernShowcase[0],
      type: 'Herói' as CardType
    },
    {
      ...defaultModernShowcase[1],
      type: 'Combatente' as CardType
    },
    {
      ...defaultModernShowcase[2],
      type: 'Efeito' as CardType
    },
    {
      ...defaultModernShowcase[3],
      type: 'Equipamento' as CardType
    },
    {
      code: 'LD-TOKEN-01',
      name: 'Token',
      type: 'Token' as CardType,
      archetype: 'Vinculado',
      collection: 'Deck de Heróis (Máx. 15)',
      ct: 0,
      frame: 'Moderno',
      description: 'Tokens são cartas vinculadas a cartas que se utilizam delas, só podem ser afetadas por cartas que as afetam diretamente, ocupam espaço em campo mas não declaram ataques e nem possuem efeitos, tokens também não podem ser equipados.',
      imageUrl: ''
    }
  ];

  const [showcaseCards, setShowcaseCards] = useState<CardData[]>(() => {
    const cached = readBrowserCache<CardData[]>('ld_cache_showcaseCards_v4');
    const expectedTypes: CardType[] = ['Herói', 'Combatente', 'Efeito', 'Equipamento', 'Token'];
    if (
      cached &&
      cached.length === expectedTypes.length &&
      cached.every((c, i) => c && c.type === expectedTypes[i] && !c.isHidden && !/^2026\/NATAL\//i.test(c.code || ''))
    ) {
      return cached;
    }
    return DEFAULT_SHOWCASE_CARDS;
  });
  const [selectedProduct, setSelectedProduct] = useState<ExclusiveProduct | null>(null);
  const [selectedProductVariationIndex, setSelectedProductVariationIndex] = useState<number | undefined>(undefined);
  const [inspectedDeckCard, setInspectedDeckCard] = useState<CardData | null>(null);

  interface ModalSnapshot {
    isManualOpen: boolean;
    isBuyModalOpen: boolean;
    storeInitialTab: 'vitrine' | 'carrinho';
    storeInitialOrderId: string | null;
    isCatalogOpen: boolean;
    isLoreOpen: boolean;
    isDeckBuilderOpen: boolean;
    isAlbumOpen: boolean;
    isSavedDecksOpen: boolean;
    isPopularCardsOpen: boolean;
    isCollectorsRankingOpen: boolean;
    isGameOpen: boolean;
    isTournamentOpen: boolean;
    activeTournamentId: string | undefined;
    isChampionshipHistoryOpen: boolean;
    isUserProfileOpen: boolean;
    targetUserProfile: TargetUserProfile | null;
    userProfileInitialTab: 'wishlist' | 'most_wanted' | 'stats' | 'verifications' | 'orders';
    adminMode: 'none' | 'home' | 'catalog' | 'master' | 'store' | 'raffle';
    selectedType: string | null;
    selectedProduct: ExclusiveProduct | null;
    selectedProductVariationIndex: number | undefined;
  }

  const [modalHistory, setModalHistory] = useState<ModalSnapshot[]>([]);

  const getCurrentModalSnapshot = (): ModalSnapshot => ({
    isManualOpen,
    isBuyModalOpen,
    storeInitialTab,
    storeInitialOrderId,
    isCatalogOpen,
    isLoreOpen,
    isDeckBuilderOpen,
    isAlbumOpen,
    isSavedDecksOpen,
    isPopularCardsOpen,
    isCollectorsRankingOpen,
    isGameOpen,
    isTournamentOpen,
    activeTournamentId,
    isChampionshipHistoryOpen,
    isUserProfileOpen,
    targetUserProfile,
    userProfileInitialTab,
    adminMode,
    selectedType,
    selectedProduct,
    selectedProductVariationIndex
  });

  const hasAnyActiveModal = (s: ModalSnapshot): boolean =>
    s.isManualOpen ||
    s.isBuyModalOpen ||
    s.isCatalogOpen ||
    s.isLoreOpen ||
    s.isDeckBuilderOpen ||
    s.isAlbumOpen ||
    s.isSavedDecksOpen ||
    s.isPopularCardsOpen ||
    s.isCollectorsRankingOpen ||
    s.isGameOpen ||
    s.isTournamentOpen ||
    s.isChampionshipHistoryOpen ||
    s.isUserProfileOpen ||
    s.adminMode !== 'none' ||
    s.selectedType !== null ||
    s.selectedProduct !== null;

  const clearAllActiveModals = () => {
    setIsManualOpen(false);
    setIsBuyModalOpen(false);
    setStoreInitialOrderId(null);
    setStoreInitialListingId(null);
    setStoreInitialVariationIdx(undefined);
    setIsCatalogOpen(false);
    setIsLoreOpen(false);
    setIsDeckBuilderOpen(false);
    setIsAlbumOpen(false);
    setIsSavedDecksOpen(false);
    setIsPopularCardsOpen(false);
    setIsCollectorsRankingOpen(false);
    setIsGameOpen(false);
    setIsTournamentOpen(false);
    setActiveTournamentId(undefined);
    setIsChampionshipHistoryOpen(false);
    setIsUserProfileOpen(false);
    setTargetUserProfile(null);
    setAdminMode('none');
    setSelectedType(null);
    setSelectedProduct(null);
    setSelectedProductVariationIndex(undefined);
  };

  const restoreModalSnapshot = (s: ModalSnapshot) => {
    setIsManualOpen(s.isManualOpen);
    setIsBuyModalOpen(s.isBuyModalOpen);
    setStoreInitialTab(s.storeInitialTab);
    setStoreInitialOrderId(s.storeInitialOrderId);
    setIsCatalogOpen(s.isCatalogOpen);
    setIsLoreOpen(s.isLoreOpen);
    setIsDeckBuilderOpen(s.isDeckBuilderOpen);
    setIsAlbumOpen(s.isAlbumOpen);
    setIsSavedDecksOpen(s.isSavedDecksOpen);
    setIsPopularCardsOpen(s.isPopularCardsOpen);
    setIsCollectorsRankingOpen(s.isCollectorsRankingOpen);
    setIsGameOpen(s.isGameOpen);
    setIsTournamentOpen(s.isTournamentOpen);
    setActiveTournamentId(s.activeTournamentId);
    setIsChampionshipHistoryOpen(s.isChampionshipHistoryOpen);
    setIsUserProfileOpen(s.isUserProfileOpen);
    setTargetUserProfile(s.targetUserProfile);
    setUserProfileInitialTab(s.userProfileInitialTab);
    setAdminMode(s.adminMode);
    setSelectedType(s.selectedType);
    setSelectedProduct(s.selectedProduct);
    setSelectedProductVariationIndex(s.selectedProductVariationIndex);
  };

  const navigateToModal = (openFn: () => void) => {
    const snap = getCurrentModalSnapshot();
    if (hasAnyActiveModal(snap)) {
      setModalHistory((prev) => [...prev, snap]);
      clearAllActiveModals();
    }
    openFn();
  };

  const closeCurrentModal = () => {
    clearAllActiveModals();
    setModalHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      restoreModalSnapshot(last);
      return prev.slice(0, -1);
    });
  };

  // Alteração de nome de usuário
  const [isEditingDisplayName, setIsEditingDisplayName] = useState(false);
  const [tempDisplayName, setTempDisplayName] = useState('');
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);

  const handleSaveDisplayName = async () => {
    const clean = tempDisplayName.trim();
    if (!clean) return;
    setIsSavingDisplayName(true);
    try {
      await changeDisplayName(clean);
      setIsEditingDisplayName(false);
    } catch (err: any) {
      alert(err.message || 'Erro ao alterar o nome de usuário.');
    } finally {
      setIsSavingDisplayName(false);
    }
  };

  // Check for game mode in URL
  const [isGameMode, setIsGameMode] = useState(false);
  const [isDuelBotOpen, setIsDuelBotOpen] = useState(false);
  const [isTutorialMatchOpen, setIsTutorialMatchOpen] = useState(false);
  const { textures, saveTextureSlot, showPlaceholdersUI, setShowPlaceholdersUI, isChristmasTheme } = useThemeTextures();
  const [isTextureModalOpen, setIsTextureModalOpen] = useState(false);
  const [textureModalSlotId, setTextureModalSlotId] = useState<string | null>(null);

  const handleOpenTextureSlotConfig = (slotId: string) => {
    setTextureModalSlotId(slotId);
    setIsTextureModalOpen(true);
  };

  // Inicializa exclusivamente do cache do navegador (sincronizado com o Firebase) sem textos fixos antigos
  const [homeSettings, setHomeSettings] = useState<any>(() => {
    return readBrowserCache<any>('ld_cache_homeSettings_v2');
  });
  const [isHomeDataReady, setIsHomeDataReady] = useState<boolean>(() => {
    return Boolean(readBrowserCache<any>('ld_cache_homeSettings_v2'));
  });

  const homeAesthetics = useMemo(
    () => resolveHomeAesthetics(homeSettings),
    [homeSettings]
  );

  // Configuração dedicada das Cartas Raras do Carrossel (armazenada em homeSettings/featuredRareCards)
  const [featuredRareCardsConfig, setFeaturedRareCardsConfig] = useState<FeaturedRareCardsConfig | undefined>(() => {
    const cached = readBrowserCache<FeaturedRareCardsConfig>('ld_cache_featuredRareCards_v1');
    if (cached && Array.isArray(cached.cards)) return cached;
    const legacyHome = readBrowserCache<any>('ld_cache_homeSettings_v2');
    return legacyHome?.featuredRareCardsConfig;
  });

  // Configuração pública do Sorteio Oficial (armazenada em homeSettings/rafflePublic)
  const [raffleConfig, setRaffleConfig] = useState<RafflePublicConfig>(() => readCachedRafflePublicConfig());
  const [isRaffleDataReady, setIsRaffleDataReady] = useState<boolean>(() => hasCachedRafflePublicConfig());

  // Notícias do Carrossel (armazenadas em homeSettings/carouselNews)
  const [carouselNews, setCarouselNews] = useState<CarouselNewsItem[]>(() => readCachedCarouselNews());
  const [isNewsDataReady, setIsNewsDataReady] = useState<boolean>(() => hasCachedCarouselNews());

  // Indicadores sutis de novidades ("leve brilho") em Mercado, Sorteio, Torneio, Lore e Catálogo
  const { hasNew: sectionHasNew, markSectionSeen } = useSectionNewIndicators({
    products: homeSettings?.exclusiveProducts || [],
    raffleConfig,
    allCards
  });

  useEffect(() => {
    if (isBuyModalOpen) markSectionSeen('mercado');
  }, [isBuyModalOpen, markSectionSeen]);

  useEffect(() => {
    if (openRaffleSignal > 0) markSectionSeen('sorteio');
  }, [openRaffleSignal, markSectionSeen]);

  useEffect(() => {
    if (isTournamentOpen || isTournamentPortalActive) markSectionSeen('torneio');
  }, [isTournamentOpen, isTournamentPortalActive, markSectionSeen]);

  useEffect(() => {
    if (isLoreOpen || isLorePortalActive) markSectionSeen('lore');
  }, [isLoreOpen, isLorePortalActive, markSectionSeen]);

  useEffect(() => {
    if (isCatalogOpen) markSectionSeen('catalogo');
  }, [isCatalogOpen, markSectionSeen]);

  useEffect(() => {
    const syncCartCount = () => {
      setCartCount(getCartItems().reduce((sum, i) => sum + i.quantity, 0));
    };
    window.addEventListener('ld-cart-updated', syncCartCount);
    window.addEventListener('storage', syncCartCount);
    return () => {
      window.removeEventListener('ld-cart-updated', syncCartCount);
      window.removeEventListener('storage', syncCartCount);
    };
  }, []);

  useEffect(() => {
    // Limpa qualquer hash residual (#manual-regras, etc.) da URL para manter o link do site limpo
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    const applyUrlRoute = () => {
      const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
      const params = new URLSearchParams(window.location.search);

      if (params.get('mode') === 'game') {
        setIsGameMode(true);
        setIsGameOpen(true);
        return;
      }

      const mpOrderParam = params.get('mp_order');
      if (mpOrderParam) {
        setStoreInitialOrderId(mpOrderParam);
        setStoreInitialTab('carrinho');
        setIsBuyModalOpen(true);
        return;
      }

      const tournamentParam = params.get('torneio') || params.get('tournament');
      if (tournamentParam) {
        setActiveTournamentId(tournamentParam);
        setIsTournamentOpen(true);
        return;
      }

      const produtoParam = params.get('produto') || params.get('product');
      const anuncioParam = params.get('anuncio') || params.get('listing');
      const variacaoParam = params.get('variacao');
      const parsedVarIdx =
        variacaoParam !== null && !Number.isNaN(Number(variacaoParam))
          ? Number(variacaoParam)
          : undefined;

      if (anuncioParam) {
        clearAllActiveModals();
        setStoreInitialListingId(anuncioParam);
        setStoreInitialVariationIdx(parsedVarIdx);
        setStoreInitialTab('vitrine');
        setIsBuyModalOpen(true);
        return;
      }

      if (produtoParam) {
        clearAllActiveModals();
        setPendingProductSlug({ slug: toProductSlug(produtoParam), varIdx: parsedVarIdx });
        return;
      }

      if (path === '/catalog' || path === '/catalogo') {
        clearAllActiveModals();
        setIsCatalogOpen(true);
      } else if (path === '/mercado' || path === '/loja' || path === '/store') {
        clearAllActiveModals();
        setStoreInitialTab('vitrine');
        setIsBuyModalOpen(true);
      } else if (path === '/decks' || path === '/deckbuilder' || path === '/monte-seu-deck') {
        clearAllActiveModals();
        setIsDeckBuilderOpen(true);
      } else if (path === '/lore') {
        clearAllActiveModals();
        setIsLoreOpen(true);
      } else if (path === '/torneios' || path === '/torneio') {
        clearAllActiveModals();
        setIsTournamentOpen(true);
      } else if (path === '/populares') {
        clearAllActiveModals();
        setIsPopularCardsOpen(true);
      } else if (path === '/album') {
        clearAllActiveModals();
        setIsAlbumOpen(true);
      } else if (path === '/ranking' || path === '/hall-da-fama') {
        clearAllActiveModals();
        setIsCollectorsRankingOpen(true);
      } else if (path === '/duelo') {
        clearAllActiveModals();
        setIsGameOpen(true);
      } else if (path === '/duelo-ia' || path === '/bot') {
        clearAllActiveModals();
        setIsDuelBotOpen(true);
      } else if (path === '/tutorial') {
        clearAllActiveModals();
        setIsTutorialMatchOpen(true);
      } else if (path === '/manual') {
        clearAllActiveModals();
        setIsManualOpen(true);
      } else if (path === '/') {
        clearAllActiveModals();
        setIsDuelBotOpen(false);
        setIsTutorialMatchOpen(false);
      }
    };

    applyUrlRoute();
    window.addEventListener('popstate', applyUrlRoute);

    let didAutoOptimizeProducts = false;
    const unsubHomeSettings = onSnapshot(doc(db, 'homeSettings', 'global'), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const rawProducts: ExclusiveProduct[] = Array.isArray(data.exclusiveProducts)
          ? data.exclusiveProducts
          : [];
        const nextSettings = {
          ...data,
          exclusiveProducts: rawProducts
        };
        setHomeSettings(nextSettings);
        writeBrowserCache('ld_cache_homeSettings_v2', nextSettings);

        if (!didAutoOptimizeProducts && rawProducts.length > 0) {
          const hasHeavyBase64 = rawProducts.some(
            (p) =>
              p?.mediaUrl?.startsWith('data:image/') ||
              p?.mediaList?.some((m) => m?.url?.startsWith('data:image/')) ||
              p?.priceVariations?.some((v) => v?.imageUrl?.startsWith('data:image/'))
          );
          if (hasHeavyBase64) {
            didAutoOptimizeProducts = true;
            optimizeBase64ImagesInProducts(rawProducts).then(({ nextProducts, changed }) => {
              if (changed) {
                const optimizedSettings = { ...nextSettings, exclusiveProducts: nextProducts };
                setHomeSettings(optimizedSettings);
                writeBrowserCache('ld_cache_homeSettings_v2', optimizedSettings);
                setDoc(doc(db, 'homeSettings', 'global'), JSON.parse(JSON.stringify(optimizedSettings)), {
                  merge: true
                }).catch(() => {});
              }
            });
          }
        }
      }
      setIsHomeDataReady(true);
    }, (err) => {
      console.error('Erro ao escutar homeSettings:', err);
      setIsHomeDataReady(true);
    });

    const unsubRareCards = onSnapshot(doc(db, 'homeSettings', 'featuredRareCards'), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as FeaturedRareCardsConfig;
        if (data && Array.isArray(data.cards)) {
          setFeaturedRareCardsConfig(data);
          writeBrowserCache('ld_cache_featuredRareCards_v1', data);
        }
      }
    }, (err) => {
      console.error('Erro ao escutar featuredRareCards:', err);
    });

    const unsubRaffle = subscribeRafflePublicConfig(
      (cfg) => {
        setRaffleConfig(cfg);
        setIsRaffleDataReady(true);
      },
      () => {
        setIsRaffleDataReady(true);
      }
    );

    const unsubCarouselNews = subscribeCarouselNews(
      (items) => {
        setCarouselNews(items);
        setIsNewsDataReady(true);
      },
      () => {
        setIsNewsDataReady(true);
      }
    );

    return () => {
      window.removeEventListener('popstate', applyUrlRoute);
      unsubHomeSettings();
      unsubRareCards();
      unsubRaffle();
      unsubCarouselNews();
    };
  }, []);

  // Abre automaticamente o produto compartilhado via URL (?produto=slug) assim que os produtos carregam
  useEffect(() => {
    if (!pendingProductSlug) return;
    const list: ExclusiveProduct[] = homeSettings?.exclusiveProducts || [];
    if (list.length === 0) return;

    const matched = list.find(
      (p) => p && toProductSlug(p.title || '') === pendingProductSlug.slug
    );
    if (matched) {
      setSelectedProduct(matched);
      setSelectedProductVariationIndex(pendingProductSlug.varIdx);
      setPendingProductSlug(null);
    } else {
      // Caso o slug não seja encontrado nos produtos oficiais, abre o Mercado geral
      setStoreInitialTab('vitrine');
      setIsBuyModalOpen(true);
      setPendingProductSlug(null);
    }
  }, [pendingProductSlug, homeSettings]);

  // Sincroniza a URL do navegador com a página/modal ou produto aberto no momento
  useEffect(() => {
    if (typeof window === 'undefined' || pendingProductSlug) return;

    let targetUrl = '/';
    const currentParams = new URLSearchParams(window.location.search);

    if (selectedProduct) {
      const slug = toProductSlug(selectedProduct.title || 'produto');
      const p = new URLSearchParams();
      p.set('produto', slug);
      if (
        typeof selectedProductVariationIndex === 'number' &&
        selectedProductVariationIndex > 0
      ) {
        p.set('variacao', String(selectedProductVariationIndex));
      }
      targetUrl = `/mercado?${p.toString()}`;
    } else if (isBuyModalOpen) {
      const anuncio = currentParams.get('anuncio') || storeInitialListingId;
      const mpOrder = currentParams.get('mp_order') || storeInitialOrderId;
      if (anuncio) {
        const p = new URLSearchParams();
        p.set('anuncio', anuncio);
        if (currentParams.get('variacao')) {
          p.set('variacao', currentParams.get('variacao')!);
        }
        targetUrl = `/mercado?${p.toString()}`;
      } else if (mpOrder) {
        targetUrl = `/mercado?mp_order=${encodeURIComponent(mpOrder)}`;
      } else {
        targetUrl = '/mercado';
      }
    } else if (isCatalogOpen) {
      targetUrl = '/catalog';
    } else if (isDeckBuilderOpen) {
      targetUrl = '/decks';
    } else if (isLoreOpen) {
      targetUrl = '/lore';
    } else if (isTournamentOpen) {
      targetUrl = activeTournamentId
        ? `/torneios?torneio=${encodeURIComponent(activeTournamentId)}`
        : '/torneios';
    } else if (isPopularCardsOpen) {
      targetUrl = '/populares';
    } else if (isAlbumOpen) {
      targetUrl = '/album';
    } else if (isCollectorsRankingOpen) {
      targetUrl = '/ranking';
    } else if (isGameOpen) {
      targetUrl = '/duelo';
    } else if (isDuelBotOpen) {
      targetUrl = '/duelo-ia';
    } else if (isTutorialMatchOpen) {
      targetUrl = '/tutorial';
    } else if (isManualOpen) {
      targetUrl = '/manual';
    }

    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
  }, [
    selectedProduct,
    selectedProductVariationIndex,
    isBuyModalOpen,
    storeInitialListingId,
    storeInitialOrderId,
    isCatalogOpen,
    isDeckBuilderOpen,
    isLoreOpen,
    isTournamentOpen,
    activeTournamentId,
    isPopularCardsOpen,
    isAlbumOpen,
    isCollectorsRankingOpen,
    isGameOpen,
    isDuelBotOpen,
    isTutorialMatchOpen,
    isManualOpen,
    pendingProductSlug
  ]);

  useEffect(() => {
    const handleContext = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-allow-media-drag="true"]')) return;
      const tag = target.tagName;
      if (tag === 'IMG' || tag === 'VIDEO' || target.closest('img, video')) {
        e.preventDefault();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isAdmin) return;
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      if (!ctrlOrMeta) return;
      const key = e.key.toLowerCase();
      // Block browser "Save Page" (Ctrl+S) and "View Source" (Ctrl+U) shortcuts
      if (key === 's' || key === 'u') {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContext);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('contextmenu', handleContext);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAdmin]);

  const [fetchedVideos, setFetchedVideos] = useState<string[]>(() => {
    return readBrowserCache<string[]>('ld_cache_homeVideos_v2') || [];
  });
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  // Só lista home_videos no Storage se não houver vídeos configurados em homeSettings.videos
  // (elimina 57 chamadas desnecessárias ao Storage em cada visita à página inicial).
  useEffect(() => {
    if (!isHomeDataReady) return;
    const hasConfigured = Array.isArray(homeSettings?.videos) && homeSettings.videos.length > 0;
    if (hasConfigured) return;

    const fetchVideos = async () => {
      try {
        const listRef = ref(storage, 'home_videos');
        const res = await listAll(listRef);
        if (res.items.length > 0) {
          const urls = await Promise.all(res.items.map(item => getDownloadURL(item)));
          setFetchedVideos(urls);
          writeBrowserCache('ld_cache_homeVideos_v2', urls);
        }
      } catch (err: any) {
        if (err.code !== 'storage/quota-exceeded') {
          console.error("Failed to load videos from storage:", err);
        }
      }
    };
    fetchVideos();
  }, [isHomeDataReady, homeSettings?.videos]);

  // Pausa vídeos de fundo quando a aba fica em segundo plano (evita baixar dezenas de vídeos à toa)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      const visible = !document.hidden;
      setIsPageVisible(visible);
      const vidEl = videoRefs.current[0];
      if (!vidEl) return;
      if (visible) {
        vidEl.play().catch(() => {});
      } else {
        vidEl.pause();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Quando o Admin abre o site autenticado, aplica automaticamente Cache-Control de 1 ano
  // nos vídeos já existentes no Storage (roda 1 única vez por navegador e pula arquivos já em cache).
  useEffect(() => {
    if (!isAdmin || typeof window === 'undefined') return;
    const CACHE_DONE_KEY = 'ld_storage_cache_1y_videos_v1';
    try {
      if (window.localStorage.getItem(CACHE_DONE_KEY) === 'done') return;
    } catch {
      return;
    }
    let cancelled = false;
    const run = async () => {
      try {
        const res = await applyOneYearCacheToStorageFolders(PRIORITY_VIDEO_STORAGE_FOLDERS);
        if (!cancelled && res.total > 0 && res.failed === 0) {
          try {
            window.localStorage.setItem(CACHE_DONE_KEY, 'done');
          } catch {
            // ignore
          }
        }
      } catch {
        // Admin pode executar manualmente pela Central de Vídeos caso necessário
      }
    };
    const timer = window.setTimeout(run, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAdmin]);

  const backgroundVideos = useMemo(() => {
    const hasConfiguredVideos = Array.isArray(homeSettings?.videos) && homeSettings.videos.length > 0;
    const sourceList = hasConfiguredVideos
      ? homeSettings.videos
      : fetchedVideos.map((url) => ({ url, duration: 0, position: 'center', transition: 'fade', hidden: false }));
    return sourceList.filter(
      (vid: any) => vid && typeof vid.url === 'string' && vid.url.trim().length > 0 && !vid.hidden
    );
  }, [homeSettings?.videos, fetchedVideos]);

  useEffect(() => {
    if (!isPageVisible || !backgroundVideos || backgroundVideos.length <= 1) return;
    const currentVideo = backgroundVideos[currentVideoIndex] || backgroundVideos[0];
    if (currentVideo?.duration > 0) {
      const timer = setTimeout(() => {
        setCurrentVideoIndex((prev) => (prev + 1) % backgroundVideos.length);
      }, currentVideo.duration * 1000);
      return () => clearTimeout(timer);
    }
  }, [currentVideoIndex, backgroundVideos, isPageVisible]);
  
  const { siteEffectsEnabled } = useSiteEffects();
  const {
    isWelcomePromptOpen,
    isTourModalOpen,
    setIsTourModalOpen,
    currentSlideIndex: tourSlideIndex,
    setCurrentSlideIndex: setTourSlideIndex,
    openTourAtSlide,
    handleAcceptWelcomePrompt,
    handleDeclineWelcomePrompt,
    tourSettings,
    saveBlairStepPng,
    saveDefaultBlairPng,
    saveBlairStepContent,
    saveWelcomePromptContent
  } = useBlairSiteTour();
  const [isShowcaseVideoOpen, setIsShowcaseVideoOpen] = useState(false);
  const [isVideoDirectorActive, setIsVideoDirectorActive] = useState(false);
  const [videoDirectorSlide, setVideoDirectorSlide] = useState<BlairTourSlide | null>(null);

  const handleVideoDirectorStateChange = React.useCallback((active: boolean, slide: BlairTourSlide | null) => {
    setIsVideoDirectorActive(active);
    setVideoDirectorSlide(slide);
    if (!active) {
      setIsUserMenuOpen(false);
      setIsCatalogOpen(false);
      setIsLoreOpen(false);
      setIsGameOpen(false);
      setIsTournamentOpen(false);
      setIsDeckBuilderOpen(false);
      setIsPopularCardsOpen(false);
      setIsBuyModalOpen(false);
    }
  }, []);

  const isAnyTourDriverActive = isTourModalOpen || isVideoDirectorActive;
  const activeTourSlide = isTourModalOpen
    ? BLAIR_TOUR_SLIDES[tourSlideIndex]
    : isVideoDirectorActive && videoDirectorSlide
      ? videoDirectorSlide
      : undefined;
  const activeTourEnvView = activeTourSlide?.envView;

  // Abre e navega sincronamente pelas janelas REAIS do site conforme o passo atual da Blair ou do Modo Vídeo
  const [prevTourSyncKey, setPrevTourSyncKey] = useState<string>('');
  const currentTourSyncKey =
    isAnyTourDriverActive && activeTourSlide && activeTourEnvView
      ? `${isVideoDirectorActive ? 'vid' : 'tour'}:${activeTourSlide.id}:${activeTourEnvView}`
      : '';
  if (currentTourSyncKey !== prevTourSyncKey) {
    setPrevTourSyncKey(currentTourSyncKey);
    if (isAnyTourDriverActive && activeTourEnvView) {
      setIsManualOpen(false);
      setIsAlbumOpen(false);
      setIsSavedDecksOpen(false);
      setIsCollectorsRankingOpen(false);
      setIsChampionshipHistoryOpen(false);
      setIsUserProfileOpen(false);
      setIsDuelBotOpen(false);
      setAdminMode('none');
      setSelectedType(null);
      setSelectedProduct(null);

      setIsCatalogOpen(
        activeTourEnvView === 'catalog_grid' || activeTourEnvView === 'catalog_card_open'
      );
      setIsLoreOpen(
        activeTourEnvView === 'lore_home' ||
          activeTourEnvView === 'lore_map' ||
          activeTourEnvView === 'lore_relations' ||
          activeTourEnvView === 'lore_quiz' ||
          activeTourEnvView === 'lore_music' ||
          activeTourEnvView === 'lore_archives'
      );
      setIsGameOpen(activeTourEnvView === 'game_setup' || activeTourEnvView === 'game_board');
      setIsTournamentOpen(
        activeTourEnvView === 'tournament_config' || activeTourEnvView === 'tournament_bracket'
      );
      setIsDeckBuilderOpen(
        activeTourEnvView === 'deckbuilder_build' ||
          activeTourEnvView === 'deckbuilder_mulligan' ||
          activeTourEnvView === 'deckbuilder_neural' ||
          activeTourEnvView === 'deckbuilder_compare' ||
          activeTourEnvView === 'deckbuilder_stats'
      );
      setIsPopularCardsOpen(activeTourEnvView === 'popular_modal');
      setIsUserMenuOpen(activeTourEnvView === 'home_account');
      if (activeTourEnvView === 'store_modal') {
        setStoreInitialOrderId(null);
        setStoreInitialTab('vitrine');
        setIsBuyModalOpen(true);
      } else {
        setIsBuyModalOpen(false);
      }
    }
  }

  const handleCloseTour = () => {
    setIsTourModalOpen(false);
    setIsUserMenuOpen(false);
    clearAllActiveModals();
  };
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const activeVid = videoRefs.current[0];
    if (!activeVid) return;
    if (!siteEffectsEnabled) {
      activeVid.pause();
    } else {
      activeVid.currentTime = 0;
      activeVid.play().catch(() => {});
    }
  }, [currentVideoIndex, siteEffectsEnabled]);

  useEffect(() => {
    if (backgroundVideos.length > 0) {
      setCurrentVideoIndex(Math.floor(Math.random() * backgroundVideos.length));
    } else {
      setCurrentVideoIndex(0);
    }
    const handleScroll = () => { setScrolled(window.scrollY > 50); };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [backgroundVideos.length]);

  const allCardsRef = useRef(allCards);
  allCardsRef.current = allCards;

  useEffect(() => {
    // Dynamic Showcase Rotation - Strictly matches each designated card type and excludes hidden/unlinked placeholders
    const rotateShowcase = () => {
      const sourceCards = allCardsRef.current || [];
      if (sourceCards.length === 0) return;

      const pickCardByType = (cardType: CardType, fallbackCard: CardData): CardData => {
        const allOfType = sourceCards.filter((c) => {
          if (c.type !== cardType) return false;
          if (c.isHidden) return false;
          if (cardType !== 'Token') {
            if (/^2026\/NATAL\//i.test(c.code || '')) return false;
            if (
              c.archetype === 'Neutro' &&
              /^Carta da cole[çc][ãa]o /i.test((c.description || '').trim())
            ) {
              return false;
            }
          }
          return true;
        });
        if (allOfType.length === 0) return fallbackCard;

        // 1. Try cards resolved to Modern frame with an image
        const modernResolved = allOfType
          .map(c => resolveModernFrameOnly(c))
          .filter((c): c is CardData => c !== null && c.type === cardType);
        const modernWithImg = modernResolved.filter(c => !!c.imageUrl);
        if (modernWithImg.length > 0) {
          return modernWithImg[Math.floor(Math.random() * modernWithImg.length)];
        }
        if (modernResolved.length > 0) {
          return modernResolved[Math.floor(Math.random() * modernResolved.length)];
        }

        // 2. Fallback to any card of this type with an image
        const anyWithImg = allOfType.filter(c => !!c.imageUrl);
        if (anyWithImg.length > 0) {
          return anyWithImg[Math.floor(Math.random() * anyWithImg.length)];
        }

        // 3. Fallback to any card of this type
        return allOfType[Math.floor(Math.random() * allOfType.length)] || fallbackCard;
      };

      const hero = pickCardByType('Herói', DEFAULT_SHOWCASE_CARDS[0]);
      const combatant = pickCardByType('Combatente', DEFAULT_SHOWCASE_CARDS[1]);
      const effect = pickCardByType('Efeito', DEFAULT_SHOWCASE_CARDS[2]);
      const equipment = pickCardByType('Equipamento', DEFAULT_SHOWCASE_CARDS[3]);
      const tokenCard = pickCardByType('Token', DEFAULT_SHOWCASE_CARDS[4]);

      const nextShowcase = [hero, combatant, effect, equipment, tokenCard];
      setShowcaseCards(nextShowcase);
      writeBrowserCache('ld_cache_showcaseCards_v4', nextShowcase);
    };

    if (allCards.length > 0) {
      rotateShowcase();
    }
    const interval = setInterval(rotateShowcase, 12000);

    return () => clearInterval(interval);
  }, [allCards.length]);

  const isOnHomePage = !(
    isGameMode ||
    isManualOpen ||
    isBuyModalOpen ||
    isCatalogOpen ||
    isLoreOpen ||
    isDeckBuilderOpen ||
    isAlbumOpen ||
    isSavedDecksOpen ||
    isPopularCardsOpen ||
    isCollectorsRankingOpen ||
    isGameOpen ||
    isDuelBotOpen ||
    isTutorialMatchOpen ||
    isTournamentOpen ||
    isChampionshipHistoryOpen ||
    isUserProfileOpen ||
    adminMode !== 'none' ||
    selectedType !== null ||
    selectedProduct !== null
  );

  // Bloqueia o scroll da página inicial sempre que qualquer janela/aba própria ou o tutorial estiver aberto
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!isOnHomePage || isTourModalOpen || isWelcomePromptOpen) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [isOnHomePage, isTourModalOpen, isWelcomePromptOpen]);

  if (isGameMode) {
    return <GameBoard onClose={() => window.close()} />;
  }

  return (
    <div className={`${isOnHomePage ? 'min-h-screen' : 'h-screen overflow-hidden'} bg-[#05040a] text-slate-200 font-sans selection:bg-purple-500 selection:text-white overflow-x-hidden`}>
      
      <ManualModal isOpen={isManualOpen} onClose={closeCurrentModal} />
      <StoreModal
        isOpen={isBuyModalOpen}
        onClose={closeCurrentModal}
        products={homeSettings?.exclusiveProducts || []}
        allCards={allCards}
        onOpenProductDetail={(product, variationIdx) => {
          navigateToModal(() => {
            setSelectedProduct(product);
            setSelectedProductVariationIndex(variationIdx);
          });
        }}
        user={user}
        isAdmin={isAdmin}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenAdminStore={() => {
          if (isAdmin) {
            navigateToModal(() => {
              setAdminMode('store');
            });
          }
        }}
        onOpenAdminRaffle={() => {
          if (isAdmin) {
            navigateToModal(() => {
              setAdminMode('raffle');
            });
          }
        }}
        onOpenUserOrders={() => {
          navigateToModal(() => {
            openUserProfile(null, 'orders');
          });
        }}
        initialTab={storeInitialTab}
        initialOrderId={storeInitialOrderId}
        initialListingId={storeInitialListingId}
        initialVariationIdx={storeInitialVariationIdx}
        raffleConfig={raffleConfig}
      />
      <CatalogModal
        isOpen={isCatalogOpen}
        onClose={closeCurrentModal}
        isAdmin={isAdmin}
        tourAutoOpenCard={activeTourEnvView === 'catalog_card_open'}
        onOpenAdmin={() => { 
          if (isAdmin) {
            navigateToModal(() => {
              setAdminMode('catalog');
            });
          }
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />
      <LorePortalTransition
        active={isLorePortalActive}
        onPortalPeak={() => setIsLoreOpen(true)}
        onComplete={() => setIsLorePortalActive(false)}
      />
      <TournamentPortalTransition
        active={isTournamentPortalActive}
        onPortalPeak={() => setIsTournamentOpen(true)}
        onComplete={() => setIsTournamentPortalActive(false)}
      />
      {isLoreOpen && (
        <LoreView
          onClose={closeCurrentModal}
          tourForceView={
            activeTourEnvView === 'lore_map'
              ? 'cosmic_map'
              : activeTourEnvView === 'lore_relations'
              ? 'relations_tree'
              : activeTourEnvView === 'lore_quiz'
              ? 'daily_quiz'
              : activeTourEnvView === 'lore_music'
              ? 'music'
              : activeTourEnvView === 'lore_archives'
              ? 'archives'
              : activeTourEnvView === 'lore_home'
              ? 'home'
              : undefined
          }
        />
      )}
      <DeckBuilderModal
        isOpen={isDeckBuilderOpen}
        onClose={closeCurrentModal}
        tourForceReady={
          activeTourEnvView === 'deckbuilder_build' ||
          activeTourEnvView === 'deckbuilder_mulligan' ||
          activeTourEnvView === 'deckbuilder_neural' ||
          activeTourEnvView === 'deckbuilder_compare' ||
          activeTourEnvView === 'deckbuilder_stats'
        }
        tourForceTab={
          activeTourEnvView === 'deckbuilder_build'
            ? 'build'
            : activeTourEnvView === 'deckbuilder_mulligan'
            ? 'mulligan'
            : activeTourEnvView === 'deckbuilder_neural'
            ? 'neural'
            : activeTourEnvView === 'deckbuilder_compare'
            ? 'compare'
            : activeTourEnvView === 'deckbuilder_stats'
            ? 'stats'
            : undefined
        }
      />
      <AlbumModal 
        isOpen={isAlbumOpen} 
        onClose={closeCurrentModal} 
        onSelectCard={(c) => {
          setInspectedDeckCard(c);
        }} 
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenRanking={() => {
          navigateToModal(() => setIsCollectorsRankingOpen(true));
        }}
        onOpenWishlist={() => {
          navigateToModal(() => openUserProfile(null, 'wishlist'));
        }}
      />
      <SavedDecksModal
        isOpen={isSavedDecksOpen}
        onClose={closeCurrentModal}
        allCards={allCards}
        onLoadDeck={(main, side) => {
          navigateToModal(() => setIsDeckBuilderOpen(true));
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />
      <PopularCardsModal
        isOpen={isPopularCardsOpen}
        onClose={closeCurrentModal}
        allCards={allCards}
        onSelectCard={(c) => setInspectedDeckCard(c)}
        onOpenDeckBuilder={() => {
          navigateToModal(() => setIsDeckBuilderOpen(true));
        }}
      />
      <CollectorsRankingModal
        isOpen={isCollectorsRankingOpen}
        onClose={closeCurrentModal}
        onOpenAlbum={() => {
          navigateToModal(() => setIsAlbumOpen(true));
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenUserProfile={(target) => {
          navigateToModal(() => openUserProfile(target, 'wishlist'));
        }}
        onOpenMostWanted={() => {
          navigateToModal(() => openUserProfile(null, 'most_wanted'));
        }}
      />
      <UserProfileModal
        isOpen={isUserProfileOpen}
        onClose={closeCurrentModal}
        targetProfile={targetUserProfile}
        initialTab={userProfileInitialTab}
        onOpenCardDetail={(c) => setInspectedDeckCard(c)}
        onOpenAlbum={() => {
          navigateToModal(() => setIsAlbumOpen(true));
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenOrderPayment={(orderId) => {
          navigateToModal(() => {
            setStoreInitialOrderId(orderId);
            setStoreInitialTab('carrinho');
            setIsBuyModalOpen(true);
          });
        }}
      />
      <AuthModal 
        isOpen={isAuthModalOpen} 
        onClose={() => setIsAuthModalOpen(false)} 
      />
      {isTournamentOpen && (
        <TournamentManager 
          initialTournamentId={activeTournamentId}
          onClose={closeCurrentModal}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          allCards={allCards}
          tourForceTab={
            activeTourEnvView === 'tournament_config'
              ? 'config'
              : activeTourEnvView === 'tournament_bracket'
              ? 'bracket'
              : undefined
          }
        />
      )}
      <ChampionshipHistoryModal
        isOpen={isChampionshipHistoryOpen}
        onClose={closeCurrentModal}
        onOpenTournament={(tId) => {
          navigateToModal(() => {
            setActiveTournamentId(tId);
            setIsTournamentOpen(true);
          });
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />
      <TypeModal type={selectedType} onClose={closeCurrentModal} />
      {isGameOpen && (
        <GameBoard
          onClose={closeCurrentModal}
          tourForceShowSetup={
            activeTourEnvView === 'game_setup'
              ? true
              : activeTourEnvView === 'game_board'
              ? false
              : undefined
          }
        />
      )}
      <DuelBotModal isOpen={isDuelBotOpen} onClose={() => setIsDuelBotOpen(false)} />
      <GuidedTutorialMatchModal
        isOpen={isTutorialMatchOpen}
        onClose={() => setIsTutorialMatchOpen(false)}
        allCards={allCards}
        archetypes={archetypes}
        isAdmin={isAdmin}
        onOpenDuelBot={() => setIsDuelBotOpen(true)}
      />
      {adminMode !== 'none' && isAdmin && <AdminPanel adminType={adminMode} onClose={closeCurrentModal} />}

      {/* Camada Global de Textura / Placeholder para as Abas Secundárias (TEX-08 a TEX-11) — oculta no celular para máxima fluidez */}
      {(isCatalogOpen || isDeckBuilderOpen || isPopularCardsOpen || isSavedDecksOpen) && textures.catalog_deck_texture && (
        <div className="hidden md:block fixed inset-0 z-[125] pointer-events-none">
          <ArcaneCyberTextureLayer
            slot={textures.catalog_deck_texture}
            variant="cyber-grid"
            showPlaceholderBadge={showPlaceholdersUI}
            onOpenConfig={handleOpenTextureSlotConfig}
          />
        </div>
      )}
      {isLoreOpen && textures.lore_archivum_texture && (
        <div className="hidden md:block fixed inset-0 z-[125] pointer-events-none">
          <ArcaneCyberTextureLayer
            slot={textures.lore_archivum_texture}
            variant="high-magic"
            showPlaceholderBadge={showPlaceholdersUI}
            onOpenConfig={handleOpenTextureSlotConfig}
          />
        </div>
      )}
      {(isBuyModalOpen || isTournamentOpen || isChampionshipHistoryOpen || isAlbumOpen || isCollectorsRankingOpen || isUserProfileOpen) && textures.store_booster_texture && (
        <div className="hidden md:block fixed inset-0 z-[125] pointer-events-none">
          <ArcaneCyberTextureLayer
            slot={textures.store_booster_texture}
            variant="hybrid"
            showPlaceholderBadge={showPlaceholdersUI}
            onOpenConfig={handleOpenTextureSlotConfig}
          />
        </div>
      )}
      {(isGameOpen || isDuelBotOpen) && textures.duel_arena_texture && (
        <div className="hidden md:block fixed inset-0 z-[125] pointer-events-none">
          <ArcaneCyberTextureLayer
            slot={textures.duel_arena_texture}
            variant="dark-magic"
            showPlaceholderBadge={showPlaceholdersUI}
            onOpenConfig={handleOpenTextureSlotConfig}
          />
        </div>
      )}

      <ThemeTexturesManagerModal
        isOpen={isTextureModalOpen}
        onClose={() => setIsTextureModalOpen(false)}
        textures={textures}
        onSaveSlot={saveTextureSlot}
        initialSlotId={textureModalSlotId}
        showPlaceholdersUI={showPlaceholdersUI}
        onTogglePlaceholdersUI={setShowPlaceholdersUI}
      />

      {/* Mini player discreto e compacto visível nas outras abas (sem tocar automaticamente — apenas se o usuário clicar) */}
      {!isOnHomePage && !isTutorialMatchOpen && !isTourModalOpen && !isVideoDirectorActive && !isWelcomePromptOpen && (
        <div className="fixed bottom-3 right-3 z-[160]">
          <NavbarSpotifyMicroPlayer floatingMini isHomePage={false} />
        </div>
      )}

      {/* Navbar Medieval Pedra & Latão Forjado - Oculta quando outra janela está aberta */}
      <nav className={`${isOnHomePage ? 'fixed' : 'hidden'} w-full z-50 transition-all duration-300 border-b ${scrolled ? (isChristmasTheme ? 'bg-[#0b0305]/95 border-red-500/45 py-2 shadow-[0_10px_35px_rgba(220,38,38,0.22)] backdrop-blur-xl' : 'bg-[#0c0910]/95 border-[#c8a252]/35 py-2 shadow-[0_10px_35px_rgba(0,0,0,0.85)] backdrop-blur-xl') : (isChristmasTheme ? 'bg-gradient-to-b from-[#0b0305]/95 via-[#0b0305]/80 to-transparent border-red-500/25 py-3' : 'bg-gradient-to-b from-[#0b090e]/95 via-[#0b090e]/75 to-transparent border-[#c8a252]/20 py-3')}`}>
        <ArcaneCyberTextureLayer
          slot={textures.navbar_hud_texture}
          variant="navbar"
          showPlaceholderBadge={showPlaceholdersUI}
          onOpenConfig={handleOpenTextureSlotConfig}
        />
        <div data-tour-id="tour-mobile-nav-bar" className="container mx-auto px-3 sm:px-6 relative z-10 flex items-center justify-between gap-3">
          {/* Logo */}
          <div 
            className="flex items-center gap-2.5 cursor-pointer shrink-0 group"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <img 
              src="/logo-lightdark-tcg.png" 
              alt="Light Dark TCG" 
              className="h-11 sm:h-13 w-auto object-contain drop-shadow-[0_2px_14px_rgba(200,162,82,0.3)] group-hover:scale-105 transition-transform"
            />
          </div>

          {/* Desktop / Laptop Navigation — Duas linhas organizadas */}
          <div className="hidden md:flex items-center justify-end gap-3 flex-1 min-w-0">
            <div className="flex flex-col items-end gap-1 min-w-0">
              {/* LINHA DE CIMA: Mercado, App Duelo, Sorteio, Torneio, Deck Builder */}
              <div className="flex items-center justify-end gap-1.5 lg:gap-2 flex-wrap">
                <div data-tour-id="tour-btn-mercado" className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('mercado');
                      setStoreInitialOrderId(null);
                      setStoreInitialTab('vitrine');
                      setIsBuyModalOpen(true);
                    }}
                    title={sectionHasNew.mercado ? 'Novidades disponíveis no Mercado' : 'Abrir Mercado Oficial'}
                    className={`arena-btn ld-forged-cta relative px-3.5 py-1 text-[11px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      sectionHasNew.mercado ? 'ld-nav-new-glow-cta' : ''
                    }`}
                  >
                    <Package size={13} className="text-[#161006]" /> Mercado
                    {sectionHasNew.mercado && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#fff6d6] shadow-[0_0_6px_rgba(255,248,220,0.95)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('mercado');
                      setStoreInitialOrderId(null);
                      setStoreInitialTab('carrinho');
                      setIsBuyModalOpen(true);
                    }}
                    title="Abrir Carrinho & Calcular Frete"
                    aria-label="Abrir Carrinho"
                    className="arena-btn relative p-1.5 bg-[#15111a]/95 hover:bg-[#221a14] border border-[#c8a252]/40 text-[#e8c367] rounded-[3px] transition-all flex items-center justify-center cursor-pointer"
                  >
                    <ShoppingCart size={14} />
                    {cartCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-[2px] bg-[#d4af37] text-[#161006] text-[10px] font-black font-mono flex items-center justify-center shadow">
                        {cartCount}
                      </span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  data-tour-id="tour-btn-duelo"
                  onClick={() => setIsGameOpen(true)}
                  className="px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] text-[#e6decb] hover:text-[#f0d27a] border-b-2 border-transparent hover:border-[#c8a252]/75 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Sword size={13} className="text-[#c8a252]" /> App Duelo
                </button>

                <button
                  type="button"
                  data-tour-id="tour-btn-sorteio"
                  onClick={() => {
                    markSectionSeen('sorteio');
                    setOpenRaffleSignal((n) => n + 1);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] border-b-2 border-transparent hover:border-[#e8c367]/80 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    sectionHasNew.sorteio
                      ? 'ld-nav-new-glow text-[#fff0be] hover:text-[#fff7d9]'
                      : 'text-[#f5dc93] hover:text-[#fff1c2]'
                  }`}
                  title={
                    sectionHasNew.sorteio
                      ? 'Novidade no Sorteio Oficial — clique para ver detalhes'
                      : 'Ver detalhes, prêmio e produtos participantes do Sorteio Oficial'
                  }
                >
                  <Ticket size={13} className="text-[#e8c367]" /> Sorteio
                  {sectionHasNew.sorteio && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                    />
                  )}
                </button>

                <button
                  type="button"
                  data-tour-id="tour-btn-torneio"
                  onClick={() => {
                    markSectionSeen('torneio');
                    openTournamentWithPortal();
                  }}
                  title={sectionHasNew.torneio ? 'Novidades em Torneios' : 'Abrir Torneios'}
                  className={`px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] border-b-2 border-transparent hover:border-[#c8a252]/75 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    sectionHasNew.torneio
                      ? 'ld-nav-new-glow text-[#f7e1a0] hover:text-[#fff2c6]'
                      : 'text-[#e6decb] hover:text-[#f0d27a]'
                  }`}
                >
                  <Crown size={13} className={sectionHasNew.torneio ? 'text-[#f0d27a]' : 'text-[#c8a252]'} /> Torneio
                  {sectionHasNew.torneio && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                    />
                  )}
                </button>

                <button
                  type="button"
                  data-tour-id="tour-btn-deckbuilder"
                  onClick={() => setIsDeckBuilderOpen(true)}
                  className="px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] text-[#e6decb] hover:text-[#f0d27a] border-b-2 border-transparent hover:border-[#c8a252]/75 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Layers size={13} className="text-[#c8a252]" /> Deck Builder
                </button>
              </div>

              {/* LINHA DE BAIXO: Conheça o Site, Tutorial, Catálogo, Lore, Efeito (só raio), Música (Play/Pause + segurar) */}
              <div className="flex items-center justify-end gap-1.5 lg:gap-2">
                <button
                  type="button"
                  data-tour-id="tour-btn-conheca"
                  onClick={() => openTourAtSlide(0)}
                  className="px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] text-[#e6decb] hover:text-[#f0d27a] border-b-2 border-transparent hover:border-[#c8a252]/75 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title="Abrir apresentação guiada da Blair (Conheça o Site)"
                >
                  <Compass size={13} className="text-[#c8a252]" /> Conheça o Site
                </button>

                <button
                  type="button"
                  data-tour-id="tour-btn-tutorial"
                  onClick={() => setIsTutorialMatchOpen(true)}
                  className="px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] text-[#f5dc93] hover:text-[#fff1c2] border-b-2 border-[#c8a252]/70 hover:border-[#f0d27a] transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title="Partida Tutorial Guiada para Novatos (Tipos de Cartas, Campo e Combate)"
                >
                  <GraduationCap size={13} className="text-[#e8c367]" /> Tutorial
                </button>

                <button
                  type="button"
                  data-tour-id="tour-btn-catalog"
                  onClick={() => {
                    markSectionSeen('catalogo');
                    setIsCatalogOpen(true);
                  }}
                  title={sectionHasNew.catalogo ? 'Novas cartas ou atualizações no Catálogo' : 'Abrir Catálogo de Cartas'}
                  className={`px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] border-b-2 border-transparent hover:border-[#c8a252]/75 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    sectionHasNew.catalogo
                      ? 'ld-nav-new-glow text-[#f7e1a0] hover:text-[#fff2c6]'
                      : 'text-[#e6decb] hover:text-[#f0d27a]'
                  }`}
                >
                  <Search size={13} className={sectionHasNew.catalogo ? 'text-[#f0d27a]' : 'text-[#c8a252]'} /> Catálogo
                  {sectionHasNew.catalogo && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                    />
                  )}
                </button>

                <button
                  type="button"
                  data-tour-id="tour-btn-lore"
                  onClick={() => {
                    markSectionSeen('lore');
                    openLoreWithPortal();
                  }}
                  title={sectionHasNew.lore ? 'Novidades na Lore do Macroverso' : 'Explorar Lore & Mapa 3D'}
                  className={`px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-[0.09em] border-b-2 border-transparent hover:border-[#c8a252]/75 transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    sectionHasNew.lore
                      ? 'ld-nav-new-glow text-[#f7e1a0] hover:text-[#fff2c6]'
                      : 'text-[#e6decb] hover:text-[#f0d27a]'
                  }`}
                >
                  <BookOpen size={13} className={sectionHasNew.lore ? 'text-[#f0d27a]' : 'text-[#c8a252]'} /> Lore
                  {sectionHasNew.lore && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                    />
                  )}
                </button>

                <div className="h-4 w-px bg-[#c8a252]/25 mx-0.5" />

                <SiteEffectsToggleButton iconOnly />

                <NavbarSpotifyMicroPlayer isHomePage={isOnHomePage && !isWelcomePromptOpen && !isTourModalOpen && !isVideoDirectorActive} />
              </div>
            </div>

            {/* Notificações do Jogador + Menu de Usuário à extrema direita */}
            <div className="flex items-center gap-2 pl-3 border-l border-[#c8a252]/25 shrink-0">
              {user && (
                <PlayerNotificationsBell
                  notifications={playerNotifications}
                  unreadCount={playerUnreadCount}
                  isUnread={isPlayerNotificationUnread}
                  onMarkAsRead={markPlayerNotificationRead}
                  onMarkAllAsRead={markAllPlayerNotificationsRead}
                  onOpenTournament={handleOpenNotificationTournament}
                  onOpenMarketplaceListing={handleOpenNotificationListing}
                  onOpenRareVerifications={handleOpenNotificationRareVerifications}
                />
              )}
              <div ref={userMenuRef} data-tour-id="tour-btn-conta" className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="arena-btn bg-[#16121b] hover:bg-[#211b29] text-[#f0e5d1] border border-[#c8a252]/45 hover:border-[#e8c367]/80 rounded-[3px] px-2.5 py-1.5 text-xs font-cinzel font-bold transition flex items-center gap-2 shadow-sm cursor-pointer"
                aria-expanded={isUserMenuOpen}
                title="Menu do Usuário"
              >
                {user?.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'Jogador'} className="w-6 h-6 rounded-full border border-[#e8c367]" />
                ) : user ? (
                  <div className="w-6 h-6 rounded-full bg-[#2b171f] border border-[#c8a252]/60 flex items-center justify-center text-[10px] text-[#e8c367] font-bold">
                    {(user.displayName || 'J')[0]}
                  </div>
                ) : (
                  <div className="w-6 h-6 rounded-full bg-[#241219] border border-[#c8a252]/50 flex items-center justify-center text-[#e8c367]">
                    <UserIcon size={13} />
                  </div>
                )}
                <span className="max-w-[96px] truncate hidden lg:inline text-[11px] uppercase tracking-wider">
                  {user ? (user.displayName || 'Sua Conta') : 'Entrar'}
                </span>
                <ChevronDown size={13} className={`text-[#c8a252] transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {(isUserMenuOpen || activeTourEnvView === 'home_account') && (
                <div
                  data-tour-id="tour-account-menu-dropdown"
                  className="cyber-arcane-box-sm absolute right-0 mt-2 w-64 border-[#c8a252]/45 shadow-2xl py-2 z-50 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-150"
                >
                  {user ? (
                    <div className="px-3 py-2 border-b border-[#c8a252]/20 mb-1">
                      {isEditingDisplayName ? (
                        <div className="flex flex-col gap-1.5 py-1">
                          <span className="text-[10px] text-[#e8c367] font-cinzel font-semibold uppercase tracking-wider">Mudar Nome de Exibição</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={tempDisplayName}
                              onChange={(e) => setTempDisplayName(e.target.value)}
                              maxLength={25}
                              placeholder="Novo apelido..."
                              className="bg-[#0b090e] border border-[#c8a252]/45 rounded-[2px] px-2.5 py-1 text-xs text-[#f5ecda] outline-none w-full font-bold focus:border-[#e8c367]"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveDisplayName();
                                if (e.key === 'Escape') setIsEditingDisplayName(false);
                              }}
                            />
                            <button
                              type="button"
                              onClick={handleSaveDisplayName}
                              disabled={isSavingDisplayName || !tempDisplayName.trim()}
                              className="p-1.5 ld-forged-cta disabled:opacity-50 rounded-[2px] transition shrink-0"
                              title="Salvar Nome"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsEditingDisplayName(false)}
                              className="p-1.5 bg-[#1a1521] hover:bg-[#251f2f] text-[#b5a78e] rounded-[2px] transition shrink-0"
                              title="Cancelar"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-cinzel font-bold text-[#f5ecda] truncate" title={user.displayName || 'Duelista'}>
                              {user.displayName || 'Sua Conta de Duelista'}
                            </div>
                            <div className="text-[10px] text-[#9b8e78] truncate">{user.email || 'Perfil, Álbum & Coleção'}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setTempDisplayName(user.displayName || '');
                              setIsEditingDisplayName(true);
                            }}
                            className="p-1.5 text-[#a89b85] hover:text-[#e8c367] hover:bg-[#c8a252]/15 rounded-[2px] transition shrink-0 cursor-pointer"
                            title="Alterar nome de usuário"
                          >
                            <Edit2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="px-3 pb-2 mb-1 border-b border-[#c8a252]/20">
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsAuthModalOpen(true);
                        }}
                        className="w-full ld-forged-cta py-2 px-3 text-xs font-cinzel font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogIn size={14} />
                        <span>Entrar / Criar Conta</span>
                      </button>
                    </div>
                  )}

                  {/* Cartas Populares — agora dentro do menu de usuário */}
                  <button
                    type="button"
                    data-tour-id="tour-btn-populares"
                    onClick={() => {
                      setIsPopularCardsOpen(true);
                      setIsUserMenuOpen(false);
                    }}
                    className="px-3 py-2 text-left text-xs text-[#f5dc93] hover:text-[#fff1c2] hover:bg-[#c8a252]/15 flex items-center gap-2 transition font-bold cursor-pointer"
                  >
                    <Flame size={14} className="text-[#e8c367]" />
                    <span>Cartas Populares (Meta)</span>
                  </button>

                  {user && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setTempDisplayName(user.displayName || '');
                          setIsEditingDisplayName(true);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Edit2 size={14} className="text-[#c8a252]" />
                        <span>Mudar Nome de Usuário</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { openUserProfile(null, 'wishlist'); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Heart size={14} className="text-[#d47a84]" />
                        <span>Meu Perfil &amp; Cartas que Procuro</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { openUserProfile(null, 'most_wanted'); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Flame size={14} className="text-[#e8c367]" />
                        <span>Cartas Mais Procuradas</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setIsAlbumOpen(true); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <BookmarkCheck size={14} className="text-[#c8a252]" />
                        <span>Meu Álbum de Coleção</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setIsCollectorsRankingOpen(true); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Trophy size={14} className="text-[#e8c367]" />
                        <span>Hall da Fama</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setIsSavedDecksOpen(true); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Cloud size={14} className="text-[#c8a252]" />
                        <span>Meus Decks Salvos</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setIsChampionshipHistoryOpen(true); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Award size={14} className="text-[#e8c367]" />
                        <span>Histórico de Campeonatos</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          openUserProfile(null, 'orders');
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#9be0bc] hover:text-[#fdf4df] hover:bg-[#1a3c2d]/50 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <Truck size={14} className="text-[#69c293]" />
                        <span>Meus Pedidos &amp; Rastreio</span>
                      </button>
                    </>
                  )}

                  <div className="border-t border-[#c8a252]/20 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      setIsShowcaseVideoOpen(true);
                    }}
                    className="px-3 py-2 text-left text-xs text-[#f5dc93] hover:text-[#fdf4df] hover:bg-[#c8a252]/18 flex items-center gap-2 transition font-bold cursor-pointer"
                  >
                    <Film size={14} className="text-[#e8c367]" />
                    <span>Vídeo de Apresentação do Site</span>
                  </button>

                  <button
                    type="button"
                    data-tour-id="tour-btn-manual"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      document.getElementById('manual-regras')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition cursor-pointer"
                  >
                    <BookOpen size={14} className="text-[#c8a252]" />
                    <span>Manual de Regras</span>
                  </button>

                  {isAdmin && (
                    <>
                      <div className="border-t border-[#c8a252]/20 my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          openUserProfile(null, 'verifications');
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-amber-200 hover:text-[#fdf4df] hover:bg-amber-500/20 flex items-center justify-between gap-2 transition font-bold cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Shield size={14} className="text-amber-400" />
                          <span>Aprovar Tiragens Raras (Admin)</span>
                        </span>
                        {pendingRareVerificationsCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-amber-400 text-[#140e05] text-[10px] font-mono font-black">
                            {pendingRareVerificationsCount}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMode('home');
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#f5dc93] hover:text-[#fdf4df] hover:bg-[#c8a252]/20 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <Palette size={14} className="text-[#e8c367]" />
                        <span>Estúdio Estético &amp; Aparência (Admin)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTextureModalSlotId(null);
                          setIsTextureModalOpen(true);
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#e8c367] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <Sparkles size={14} className="text-[#c8a252]" />
                        <span>{isChristmasTheme ? '🎄 Tema Natalino' : 'Temas & Texturas'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMode('store');
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#e8c367] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <Package size={14} className="text-[#c8a252]" />
                        <span>Painel de Vendas &amp; Frete (Admin)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMode('raffle');
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#f0d592] hover:text-[#fdf4df] hover:bg-[#c8a252]/20 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <Ticket size={14} className="text-[#e8c367]" />
                        <span>Painel do Sorteio 09/01/2027 (Admin)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsShowcaseVideoOpen(true);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#f5dc93] hover:text-[#fdf4df] hover:bg-[#c8a252]/20 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <Film size={14} className="text-[#e8c367]" />
                        <span>Gerar Vídeo de Apresentação (MP4)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadPresentationGuidePdf();
                          setIsUserMenuOpen(false);
                        }}
                        className="px-3 py-2 text-left text-xs text-[#dfd4be] hover:text-[#fdf4df] hover:bg-[#c8a252]/15 flex items-center gap-2 transition font-bold cursor-pointer"
                      >
                        <FileText size={14} className="text-[#c8a252]" />
                        <span>Baixar PDF de Apresentação</span>
                      </button>
                    </>
                  )}

                  {user && (
                    <>
                      <div className="border-t border-[#c8a252]/20 my-1" />
                      <button
                        type="button"
                        onClick={() => { logout(); setIsUserMenuOpen(false); }}
                        className="px-3 py-2 text-left text-xs text-[#e88a8a] hover:text-[#fdf4df] hover:bg-[#4d141a]/50 flex items-center gap-2 transition cursor-pointer"
                      >
                        <LogOut size={14} />
                        <span>Sair da Conta</span>
                      </button>
                    </>
                  )}
                </div>
              )}
              </div>
            </div>
          </div>

          {/* Controles rápidos no topo do Celular: Efeito (raio), Música (Play/Pause + segurar), Carrinho e Menu */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <SiteEffectsToggleButton iconOnly className="w-[34px] h-[34px]" />
            <NavbarSpotifyMicroPlayer
              compact
              isHomePage={isOnHomePage && !isWelcomePromptOpen && !isTourModalOpen && !isVideoDirectorActive}
            />
            {user && (
              <PlayerNotificationsBell
                compact
                notifications={playerNotifications}
                unreadCount={playerUnreadCount}
                isUnread={isPlayerNotificationUnread}
                onMarkAsRead={markPlayerNotificationRead}
                onMarkAllAsRead={markAllPlayerNotificationsRead}
                onOpenTournament={handleOpenNotificationTournament}
                onOpenMarketplaceListing={handleOpenNotificationListing}
                onOpenRareVerifications={handleOpenNotificationRareVerifications}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                setStoreInitialOrderId(null);
                setStoreInitialTab('carrinho');
                setIsBuyModalOpen(true);
              }}
              title="Abrir Carrinho"
              aria-label="Abrir Carrinho"
              className="arena-btn relative p-2 bg-[#16121b] border border-[#c8a252]/40 text-[#e8c367] rounded-[3px] transition touch-manipulation"
            >
              <ShoppingCart size={18} />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-[2px] bg-[#d4af37] text-[#161006] text-[10px] font-black font-mono flex items-center justify-center shadow">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label={isMenuOpen ? 'Fechar Menu' : 'Abrir Menu'}
              className="arena-btn text-[#e8c367] p-2 border border-[#c8a252]/40 bg-[#16121b] rounded-[3px] transition touch-manipulation"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {/* Mobile Menu — Grimório Medieval em Pedra Esculpida */}
        {isMenuOpen && (
          <>
            <div
              className="md:hidden fixed inset-0 top-14 bg-black/75 z-40"
              onClick={() => setIsMenuOpen(false)}
            />
            <div className="md:hidden absolute top-full left-0 w-full max-h-[calc(100dvh-64px)] overflow-y-auto overscroll-contain bg-[#0e0b13] border-b border-[#c8a252]/35 p-4 pb-8 flex flex-col gap-2 shadow-2xl z-50">
                <div className="flex items-center gap-2 pb-2 border-b border-[#c8a252]/20">
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('mercado');
                      setStoreInitialOrderId(null);
                      setStoreInitialTab('vitrine');
                      setIsBuyModalOpen(true);
                      setIsMenuOpen(false);
                    }}
                    className={`arena-btn ld-forged-cta flex-1 px-3.5 py-2.5 text-xs flex items-center justify-center gap-2 ${
                      sectionHasNew.mercado ? 'ld-nav-new-glow-cta' : ''
                    }`}
                  >
                    <Package size={15} className="text-[#161006]" /> Mercado
                    {sectionHasNew.mercado && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#fff6d6] shadow-[0_0_6px_rgba(255,248,220,0.95)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('mercado');
                      setStoreInitialOrderId(null);
                      setStoreInitialTab('carrinho');
                      setIsBuyModalOpen(true);
                      setIsMenuOpen(false);
                    }}
                    className="arena-btn relative px-3.5 py-2.5 rounded-[3px] bg-[#16121b] border border-[#c8a252]/40 text-[#e8c367] text-xs font-black flex items-center gap-1.5"
                  >
                    <ShoppingCart size={15} />
                    {cartCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-[#d4af37] text-[#161006] text-[10px] font-black font-mono">
                        {cartCount}
                      </span>
                    )}
                  </button>
                </div>

                <div className="divide-y divide-[#c8a252]/15">
                  <button
                    type="button"
                    onClick={() => { setIsGameOpen(true); setIsMenuOpen(false); }}
                    className="w-full py-2.5 px-2 text-[#f5ecda] hover:text-[#e8c367] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2.5 text-left"
                  >
                    <Sword size={15} className="text-[#c8a252]" /> App Duelo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('sorteio');
                      setOpenRaffleSignal((n) => n + 1);
                      setIsMenuOpen(false);
                    }}
                    className={`w-full py-2.5 px-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-between gap-2 text-left ${
                      sectionHasNew.sorteio
                        ? 'ld-nav-new-glow text-[#fff0be]'
                        : 'text-[#f5dc93] hover:text-[#fff1c2]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Ticket size={15} className="text-[#e8c367]" /> Sorteio
                    </span>
                    {sectionHasNew.sorteio && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('torneio');
                      setIsMenuOpen(false);
                      openTournamentWithPortal();
                    }}
                    className={`w-full py-2.5 px-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-between gap-2 text-left ${
                      sectionHasNew.torneio
                        ? 'ld-nav-new-glow text-[#f7e1a0]'
                        : 'text-[#f5ecda] hover:text-[#e8c367]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Crown size={15} className={sectionHasNew.torneio ? 'text-[#f0d27a]' : 'text-[#c8a252]'} /> Torneio
                    </span>
                    {sectionHasNew.torneio && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsDeckBuilderOpen(true); setIsMenuOpen(false); }}
                    className="w-full py-2.5 px-2 text-[#f5ecda] hover:text-[#e8c367] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2.5 text-left"
                  >
                    <Layers size={15} className="text-[#c8a252]" /> Deck Builder
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsMenuOpen(false); openTourAtSlide(0); }}
                    className="w-full py-2.5 px-2 text-[#f5ecda] hover:text-[#e8c367] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2.5 text-left"
                  >
                    <Compass size={15} className="text-[#c8a252]" /> Conheça o Site
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsMenuOpen(false); setIsShowcaseVideoOpen(true); }}
                    className="w-full py-2.5 px-2 text-[#f5dc93] hover:text-[#fff1c2] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2.5 text-left"
                  >
                    <Film size={15} className="text-[#e8c367]" /> Vídeo de Apresentação
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsTutorialMatchOpen(true); setIsMenuOpen(false); }}
                    className="w-full py-2.5 px-2 text-[#f5dc93] hover:text-[#fff1c2] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2.5 text-left"
                  >
                    <GraduationCap size={15} className="text-[#e8c367]" /> Tutorial
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('catalogo');
                      setIsCatalogOpen(true);
                      setIsMenuOpen(false);
                    }}
                    className={`w-full py-2.5 px-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-between gap-2 text-left ${
                      sectionHasNew.catalogo
                        ? 'ld-nav-new-glow text-[#f7e1a0]'
                        : 'text-[#f5ecda] hover:text-[#e8c367]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Search size={15} className={sectionHasNew.catalogo ? 'text-[#f0d27a]' : 'text-[#c8a252]'} /> Catálogo
                    </span>
                    {sectionHasNew.catalogo && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSectionSeen('lore');
                      setIsMenuOpen(false);
                      openLoreWithPortal();
                    }}
                    className={`w-full py-2.5 px-2 text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-between gap-2 text-left ${
                      sectionHasNew.lore
                        ? 'ld-nav-new-glow text-[#f7e1a0]'
                        : 'text-[#f5ecda] hover:text-[#e8c367]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <BookOpen size={15} className={sectionHasNew.lore ? 'text-[#f0d27a]' : 'text-[#c8a252]'} /> Lore
                    </span>
                    {sectionHasNew.lore && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#f5dc93] shadow-[0_0_7px_rgba(232,195,103,0.95)]"
                      />
                    )}
                  </button>
                </div>

                {/* Seção do Usuário no Mobile (inclui Cartas Populares) */}
                <div className="pt-2 border-t border-[#c8a252]/20 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => { setIsPopularCardsOpen(true); setIsMenuOpen(false); }}
                    className="bg-[#16121b] hover:bg-[#221b2b] text-[#f5dc93] px-3.5 py-2.5 rounded-[3px] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-2 border border-[#c8a252]/35"
                  >
                    <Flame size={14} className="text-[#e8c367]" /> Cartas Populares (Meta)
                  </button>

                  <button
                    type="button"
                    className="bg-[#141019] hover:bg-[#1e1826] text-[#dfd4be] px-3 py-2 rounded-[3px] text-[11px] font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-center gap-1.5 border border-[#c8a252]/25"
                    onClick={() => {
                      setIsMenuOpen(false);
                      document.getElementById('manual-regras')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    <BookOpen size={13} className="text-[#c8a252]" /> Manual de Regras
                  </button>
                </div>

                {!user ? (
                  <button 
                    type="button"
                    onClick={() => { setIsAuthModalOpen(true); setIsMenuOpen(false); }}
                    className="arena-btn bg-[#2b141c] hover:bg-[#3d1c27] text-[#f5ecda] border border-[#c8a252]/45 px-3.5 py-2.5 rounded-[3px] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-center gap-2"
                  >
                    <LogIn size={15} className="text-[#e8c367]" /> Entrar na Conta
                  </button>
                ) : (
                  <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-2">
                    <div className="bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 rounded-lg text-xs">
                      {isEditingDisplayName ? (
                        <div className="flex flex-col gap-2">
                          <span className="text-[10px] text-purple-400 font-semibold uppercase tracking-wider">Mudar Nome de Exibição</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={tempDisplayName}
                              onChange={(e) => setTempDisplayName(e.target.value)}
                              maxLength={25}
                              placeholder="Novo apelido..."
                              className="bg-slate-950 border border-purple-500 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none w-full font-bold focus:ring-1 focus:ring-purple-400"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveDisplayName();
                                if (e.key === 'Escape') setIsEditingDisplayName(false);
                              }}
                            />
                            <button
                              type="button"
                              onClick={handleSaveDisplayName}
                              disabled={isSavingDisplayName || !tempDisplayName.trim()}
                              className="p-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg transition shrink-0"
                              title="Salvar Nome"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsEditingDisplayName(false)}
                              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition shrink-0"
                              title="Cancelar"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate max-w-[170px]">{user.displayName || 'Jogador'}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setTempDisplayName(user.displayName || '');
                              setIsEditingDisplayName(true);
                            }}
                            className="text-purple-400 hover:text-purple-300 font-bold text-xs flex items-center gap-1 py-1 px-2 rounded bg-purple-950/60 border border-purple-500/30"
                          >
                            <Edit2 size={12} /> Mudar Nome
                          </button>
                        </div>
                      )}
                    </div>

                    <button 
                      onClick={() => { openUserProfile(null, 'wishlist'); setIsMenuOpen(false); }}
                      className="bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-slate-800"
                    >
                      <Heart size={14} className="text-pink-400 fill-pink-400/20" /> Meu Perfil & Cartas que Procuro
                    </button>

                    <button 
                      onClick={() => { openUserProfile(null, 'most_wanted'); setIsMenuOpen(false); }}
                      className="bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-slate-800"
                    >
                      <Flame size={14} className="text-amber-400 fill-amber-400/20" /> Cartas Mais Procuradas
                    </button>

                    <button 
                      onClick={() => { setIsAlbumOpen(true); setIsMenuOpen(false); }}
                      className="bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-slate-800"
                    >
                      <BookmarkCheck size={14} className="text-purple-400" /> Meu Álbum de Coleção
                    </button>

                    <button 
                      onClick={() => { setIsCollectorsRankingOpen(true); setIsMenuOpen(false); }} 
                      className="bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-slate-800"
                    >
                      <Trophy size={14} className="text-amber-400" /> Hall da Fama
                    </button>

                    <button 
                      onClick={() => { setIsSavedDecksOpen(true); setIsMenuOpen(false); }}
                      className="bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-slate-800"
                    >
                      <Cloud size={14} className="text-purple-400" /> Meus Decks Salvos
                    </button>

                    <button 
                      onClick={() => { setIsChampionshipHistoryOpen(true); setIsMenuOpen(false); }}
                      className="bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-slate-800"
                    >
                      <Award size={14} className="text-amber-400" /> Histórico de Campeonatos
                    </button>

                    <button 
                      onClick={() => {
                        openUserProfile(null, 'orders');
                        setIsMenuOpen(false);
                      }}
                      className="bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-emerald-800/60"
                    >
                      <Truck size={14} className="text-emerald-400" /> Meus Pedidos & Rastreio
                    </button>

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAdminMode('home');
                            setIsMenuOpen(false);
                          }}
                          className="bg-amber-950/75 hover:bg-amber-900/75 text-amber-200 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-amber-500/60"
                        >
                          <Palette size={14} className="text-amber-300" /> Estúdio Estético &amp; Aparência (Admin)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTextureModalSlotId(null);
                            setIsTextureModalOpen(true);
                            setIsMenuOpen(false);
                          }}
                          className="bg-cyan-950/70 hover:bg-cyan-900/70 text-cyan-200 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-cyan-700/60"
                        >
                          <Sparkles size={14} className="text-cyan-400" /> Temas & Texturas (Admin)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdminMode('store');
                            setIsMenuOpen(false);
                          }}
                          className="bg-amber-950/70 hover:bg-amber-900/70 text-amber-200 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-amber-700/60"
                        >
                          <Package size={14} className="text-amber-400" /> Painel de Vendas & Frete (Admin)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdminMode('raffle');
                            setIsMenuOpen(false);
                          }}
                          className="bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-amber-400/60"
                        >
                          <Ticket size={14} className="text-amber-300" /> Painel do Sorteio 09/01/2027 (Admin)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            downloadPresentationGuidePdf();
                            setIsMenuOpen(false);
                          }}
                          className="bg-purple-950/70 hover:bg-purple-900/70 text-purple-200 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 border border-purple-700/60"
                        >
                          <FileText size={14} className="text-purple-400" /> Baixar PDF de Apresentação (Vídeo)
                        </button>
                      </>
                    )}

                    <button 
                      onClick={() => { logout(); setIsMenuOpen(false); }}
                      className="bg-red-950/80 border border-red-800 text-red-300 hover:text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 shadow-sm"
                    >
                      <LogOut size={15} /> Sair da Conta
                    </button>
                  </div>
                )}
            </div>
          </>
        )}
      </nav>

      {/* 1. Hero Section — Medieval Stone & Forged Brass (Esteticamente Customizável pelo Admin) */}
      <header className={`relative overflow-hidden flex items-center ${getHeroHeightClasses(homeAesthetics.heroHeight)}`}>
        <div className="absolute top-0 left-0 w-full h-full z-0 overflow-hidden bg-[#0b090e]">
          {siteEffectsEnabled && isOnHomePage && backgroundVideos.length > 0 && (() => {
            const activeVid = backgroundVideos[currentVideoIndex] || backgroundVideos[0];
            if (!activeVid?.url) return null;
            const resolvedPosition =
              !activeVid.position || activeVid.position === 'center' ? 'center top' : activeVid.position;
            return (
              <video
                key={activeVid.url}
                ref={(el) => { videoRefs.current[0] = el; }}
                src={activeVid.url}
                autoPlay
                loop={backgroundVideos.length === 1}
                muted
                playsInline
                preload="metadata"
                controlsList="nodownload noplaybackrate"
                disablePictureInPicture
                disableRemotePlayback
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onEnded={() => {
                  if (!isPageVisible) return;
                  if (!activeVid.duration && backgroundVideos.length > 1) {
                    setCurrentVideoIndex((prev) => (prev + 1) % backgroundVideos.length);
                  }
                }}
                className="absolute top-0 left-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300"
                style={{
                  objectPosition: resolvedPosition,
                  opacity: homeAesthetics.videoOpacity / 100,
                  filter: buildVideoFilterCss(homeAesthetics)
                }}
              />
            );
          })()}
          {/* Camada de Textura / Placeholder TEX-01 (Hero) */}
          <ArcaneCyberTextureLayer
            slot={textures.hero_bg_texture}
            variant="dark-magic"
            showPlaceholderBadge={showPlaceholdersUI}
            onOpenConfig={handleOpenTextureSlotConfig}
          />
          {/* Sobreposição escura customizável sobre os vídeos */}
          <div
            className="absolute inset-0 pointer-events-none transition-all duration-300"
            style={{ background: buildVideoOverlayBackground(homeAesthetics) }}
          />
          {/* Degradê inferior de fusão com o fundo da página */}
          <div
            className="absolute bottom-0 left-0 right-0 h-48 sm:h-64 md:h-72 pointer-events-none z-10 transition-all duration-300"
            style={{ background: buildVideoBottomFadeBackground(homeAesthetics) }}
          />
        </div>

        <div
          data-tour-id="tour-hero-main"
          className={`container mx-auto px-4 sm:px-6 relative z-20 ${
            homeAesthetics.heroAlign === 'left'
              ? 'text-left'
              : homeAesthetics.heroAlign === 'right'
              ? 'text-right'
              : 'text-center'
          }`}
        >
          {homeSettings ? (
            <div
              className={`max-w-4xl relative py-6 px-4 sm:px-8 flex flex-col ${
                homeAesthetics.heroAlign === 'left'
                  ? 'mr-auto items-start'
                  : homeAesthetics.heroAlign === 'right'
                  ? 'ml-auto items-end'
                  : 'mx-auto items-center'
              }`}
              style={{
                transform: homeAesthetics.heroVerticalOffset
                  ? `translateY(${homeAesthetics.heroVerticalOffset}px)`
                  : undefined
              }}
            >
              {homeSettings.topSubtitle && (() => {
                const subColor = isChristmasTheme
                  ? '#fca5a5'
                  : (homeAesthetics.topSubtitleColor || homeSettings.primaryColor || '#e8c367');
                const lineColor = isChristmasTheme
                  ? '#ef4444'
                  : (homeAesthetics.topSubtitleLineColor || '#c8a252');
                return (
                  <div className="inline-flex items-center justify-center gap-3.5 mb-5">
                    {homeAesthetics.topSubtitleShowLines && (
                      <span
                        className="h-[1px] w-10 sm:w-16"
                        style={{
                          background: `linear-gradient(to right, transparent, ${hexToRgba(lineColor, 0.8)})`
                        }}
                      />
                    )}
                    <h2
                      className={`font-cinzel font-bold uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${getTitleEffectClass(
                        homeAesthetics.topSubtitleEffect,
                        siteEffectsEnabled
                      )}`}
                      style={{
                        color: subColor,
                        fontSize: `${homeAesthetics.topSubtitleSize}px`,
                        letterSpacing: `${homeAesthetics.topSubtitleTracking}px`,
                        ['--ld-glow-color' as any]: subColor
                      }}
                    >
                      {homeSettings.topSubtitle}
                    </h2>
                    {homeAesthetics.topSubtitleShowLines && (
                      <span
                        className="h-[1px] w-10 sm:w-16"
                        style={{
                          background: `linear-gradient(to left, transparent, ${hexToRgba(lineColor, 0.8)})`
                        }}
                      />
                    )}
                  </div>
                );
              })()}

              {/* Título Principal + SideText */}
              <div
                className={`flex mb-6 ${
                  homeAesthetics.sideTextPosition === 'inline'
                    ? `flex-wrap items-baseline gap-x-4 gap-y-2 ${
                        homeAesthetics.heroAlign === 'left'
                          ? 'justify-start'
                          : homeAesthetics.heroAlign === 'right'
                          ? 'justify-end'
                          : 'justify-center'
                      }`
                    : homeAesthetics.sideTextPosition === 'above'
                    ? `flex-col-reverse gap-2 ${
                        homeAesthetics.heroAlign === 'left'
                          ? 'items-start'
                          : homeAesthetics.heroAlign === 'right'
                          ? 'items-end'
                          : 'items-center'
                      }`
                    : `flex-col gap-2 ${
                        homeAesthetics.heroAlign === 'left'
                          ? 'items-start'
                          : homeAesthetics.heroAlign === 'right'
                          ? 'items-end'
                          : 'items-center'
                      }`
                }`}
              >
                <h1
                  className={`font-cinzel ${getTitleEffectClass(homeSettings.titleEffect, siteEffectsEnabled)}`}
                  data-text={homeSettings.title ?? ''}
                  style={buildMainTitleInlineStyle(homeSettings, homeAesthetics, {
                    isChristmasTheme,
                    siteEffectsEnabled,
                    viewportMode: 'responsive'
                  })}
                >
                  {homeSettings.title ?? ''}
                </h1>
                {homeSettings.sideText && (
                  <span
                    className={`font-cinzel font-bold tracking-wider pointer-events-none ${getSideTextEffectClass(
                      homeSettings.sideTextEffect,
                      siteEffectsEnabled
                    )}`}
                    data-text={homeSettings.sideText}
                    style={buildSideTextInlineStyle(homeSettings, homeAesthetics, {
                      isChristmasTheme,
                      siteEffectsEnabled,
                      viewportMode: 'responsive'
                    })}
                  >
                    {homeSettings.sideText}
                  </span>
                )}
              </div>

              <p
                className="drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)] leading-relaxed"
                style={{
                  fontFamily: getSynopsisFontCss(homeAesthetics.synopsisFont),
                  color: homeAesthetics.synopsisColor,
                  fontSize: `clamp(${Math.max(13, homeAesthetics.synopsisSize - 3)}px, 1.5vw, ${homeAesthetics.synopsisSize}px)`,
                  maxWidth: `${homeAesthetics.synopsisMaxWidth}px`,
                  backgroundColor:
                    homeAesthetics.synopsisBackdropOpacity > 0
                      ? hexToRgba('#09070d', homeAesthetics.synopsisBackdropOpacity / 100)
                      : 'transparent',
                  padding: homeAesthetics.synopsisBackdropOpacity > 0 ? '14px 22px' : '0px',
                  borderRadius: homeAesthetics.synopsisBackdropOpacity > 0 ? '4px' : '0px',
                  border:
                    homeAesthetics.synopsisBackdropOpacity > 0
                      ? `1px solid ${hexToRgba('#c8a252', 0.25)}`
                      : 'none'
                }}
              >
                {homeSettings.synopsis ?? ''}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 py-8">
              <img
                src="/logo-lightdark-tcg.png"
                alt="Light Dark TCG"
                className="h-28 sm:h-36 w-auto object-contain drop-shadow-[0_6px_26px_rgba(200,162,82,0.32)]"
              />
              <div className="w-44 h-1 bg-[#1e1826] rounded-full overflow-hidden border border-[#c8a252]/30">
                <div className="h-full w-1/2 bg-gradient-to-r from-[#c8a252] via-[#f0d27a] to-[#c8a252] animate-pulse" />
              </div>
              <span className="text-[11px] font-cinzel uppercase tracking-[0.26em] text-[#cbbd9f]">
                Carregando Light Dark TCG...
              </span>
            </div>
          )}
        </div>
      </header>

      {/* 2. ABAIXO: NOVIDADES */}
      <div data-tour-id="tour-sec-novidades">
        <NovidadesSection 
          products={homeSettings?.exclusiveProducts || []} 
          onOpenProductModal={(product, variationIndex) => {
            setSelectedProduct(product);
            setSelectedProductVariationIndex(variationIndex);
          }}
          onOpenStoreCheckout={(product, variationIdx) => {
            if (product && typeof product === 'object') {
              addToCart(product, variationIdx, 1);
            }
            setStoreInitialOrderId(null);
            setStoreInitialTab('carrinho');
            setIsBuyModalOpen(true);
          }}
          allCards={allCards}
          textureSlot={textures.novidades_cyber_texture}
          showPlaceholderBadge={showPlaceholdersUI}
          onConfigureTexture={handleOpenTextureSlotConfig}
          rareCardsConfig={featuredRareCardsConfig || homeSettings?.featuredRareCardsConfig}
          raffleConfig={raffleConfig}
          newsItems={carouselNews}
          isLoadingData={!isHomeDataReady || !isRaffleDataReady || !isNewsDataReady}
          externalOpenRaffleSignal={openRaffleSignal}
          isAdmin={isAdmin}
          onSaveNewsItems={async (items) => {
            const saved = await saveCarouselNews(items);
            setCarouselNews(saved);
          }}
          onOpenCatalog={() => {
            navigateToModal(() => {
              setIsCatalogOpen(true);
            });
          }}
          onOpenStore={() => {
            navigateToModal(() => {
              setStoreInitialOrderId(null);
              setStoreInitialTab('vitrine');
              setIsBuyModalOpen(true);
            });
          }}
          onOpenRaffleAdmin={() => {
            if (isAdmin) {
              navigateToModal(() => {
                setAdminMode('raffle');
              });
            }
          }}
          onSaveRareCardsConfig={async (config) => {
            const cleanConfig: FeaturedRareCardsConfig = JSON.parse(JSON.stringify(config));
            setFeaturedRareCardsConfig(cleanConfig);
            writeBrowserCache('ld_cache_featuredRareCards_v1', cleanConfig);
            setHomeSettings((prev: any) => {
              const next = { ...(prev || {}), featuredRareCardsConfig: cleanConfig };
              writeBrowserCache('ld_cache_homeSettings_v2', next);
              return next;
            });
            await setDoc(
              doc(db, 'homeSettings', 'featuredRareCards'),
              cleanConfig,
              { merge: true }
            );
          }}
          onSaveProducts={async (nextProducts) => {
            const cleanProducts = JSON.parse(JSON.stringify(nextProducts));
            setHomeSettings((prev: any) => {
              const next = { ...(prev || {}), exclusiveProducts: cleanProducts };
              writeBrowserCache('ld_cache_homeSettings_v2', next);
              return next;
            });
            await setDoc(
              doc(db, 'homeSettings', 'global'),
              { exclusiveProducts: cleanProducts },
              { merge: true }
            );
          }}
        />
      </div>

      {/* 3. ABAIXO: SOBRE LIGHT DARK */}
      <div data-tour-id="tour-sec-sobre">
        <GameLore
          textureSlot={textures.lore_grimoire_texture}
          showPlaceholderBadge={showPlaceholdersUI}
          onConfigureTexture={handleOpenTextureSlotConfig}
          aesthetics={homeAesthetics}
          siteEffectsEnabled={siteEffectsEnabled}
        />
      </div>

      {/* 4. ABAIXO: MANUAL E REGRAS (PATCH ATUAL:) + Tipos de Cartas + RESTANTE DO MANUAL */}
      <div data-tour-id="tour-sec-manual">
      <GameGuideSections 
        archetypes={archetypes} 
        isAdmin={isAdmin} 
        ArchetypeCardComponent={ArchetypeCard}
        textureSlot={textures.manual_codex_texture}
        panelTextureSlot={textures.panel_card_texture}
        showPlaceholderBadge={showPlaceholdersUI}
        onConfigureTexture={handleOpenTextureSlotConfig}
        tourOpenManualSection={activeTourSlide?.manualSection || null}
        onOpenTutorialMatch={() => setIsTutorialMatchOpen(true)}
        cardTypesShowcase={
          <div id="cartas" data-tour-id="tour-sec-cartas" className="py-10 relative">
            <div className="text-center mb-10 relative z-10">
              <span
                className="block text-[11px] font-cinzel uppercase tracking-[0.28em] mb-2"
                style={{ color: hexToRgba(homeAesthetics.sectionAccentColor, 0.9) }}
              >
                Os Cinco Pilares do Grimório
              </span>
              <h3
                className={`font-cinzel font-black uppercase tracking-[0.09em] ${getSectionTitleEffectClass(
                  homeAesthetics.sectionTitleEffect,
                  siteEffectsEnabled
                )}`}
                style={{
                  color: homeAesthetics.sectionTitleColor,
                  fontSize: `clamp(${Math.round(24 * (homeAesthetics.sectionTitleScale / 100))}px, ${(3 * (homeAesthetics.sectionTitleScale / 100)).toFixed(2)}vw, ${Math.round(38 * (homeAesthetics.sectionTitleScale / 100))}px)`,
                  filter:
                    siteEffectsEnabled && homeAesthetics.sectionTitleEffect === 'glow'
                      ? `drop-shadow(0 0 16px ${homeAesthetics.sectionAccentColor})`
                      : undefined,
                  ['--ld-glow-color' as any]: homeAesthetics.sectionAccentColor
                }}
              >
                Tipos de Cartas
              </h3>
              <div className="flex items-center justify-center gap-3 mt-3">
                <div
                  className="w-16 h-[1px]"
                  style={{
                    background: `linear-gradient(to right, transparent, ${hexToRgba(homeAesthetics.sectionAccentColor, 0.72)})`
                  }}
                />
                <div
                  className="w-2 h-2 rotate-45 border bg-[#6b1419]"
                  style={{ borderColor: homeAesthetics.sectionAccentColor }}
                />
                <div
                  className="w-16 h-[1px]"
                  style={{
                    background: `linear-gradient(to left, transparent, ${hexToRgba(homeAesthetics.sectionAccentColor, 0.72)})`
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 md:gap-6 px-2 md:px-0 relative z-10">
              {(showcaseCards.length > 0 ? showcaseCards : DEFAULT_SHOWCASE_CARDS).map((card, idx) => (
                <motion.div 
                  key={`${card.type}-${card.code}-${idx}`} 
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: idx * 0.06 }}
                  className="group cursor-pointer w-full max-w-[175px] sm:max-w-[220px] md:max-w-none mx-auto hover:-translate-y-1.5 transition-transform duration-200 flex flex-col items-center gap-3"
                  onClick={() => setSelectedType(card.type)}
                  title={`Clique para inspecionar a classe ${card.type}`}
                >
                  <div className="w-full relative drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]">
                    <Card {...card} priority={true} />
                  </div>
                  <div className="w-full py-1.5 px-3 bg-[#110d15]/92 border-y border-[#c8a252]/35 group-hover:border-[#e8c367]/85 transition-colors text-center">
                    <span className="text-[11px] sm:text-xs font-cinzel font-bold uppercase tracking-[0.2em] text-[#e6decb] group-hover:text-[#f0d27a] transition-colors">
                      {card.type}
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
            <div className="arcane-divider mt-12 opacity-45" />
          </div>
        }
      />
      </div>

      {/* Footer Medieval Pedra & Latão */}
      <footer className="bg-[#09070c]/95 py-12 border-t border-[#c8a252]/25 relative">
        <div className="arcane-divider top-0 left-0 right-0 absolute opacity-60" />
        <div className="container mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-center md:text-left">
            <h4 className="font-cinzel font-bold text-[#e8c367] tracking-[0.14em] mb-2">LIGHT DARK TCG</h4>
            <p className="text-[#9d907a] text-sm mb-4">
              &copy; 2024. Todos os direitos reservados.<br/>
              Os personagens, nomes, e jogo são marcas registradas.
            </p>
            {isAdmin && (
              <button 
                onClick={() => setAdminMode('home')} 
                className="text-[#786b56] hover:text-[#e8c367] transition cursor-pointer"
                title="Admin da Tela Inicial"
              >
                <Settings size={14} />
              </button>
            )}
          </div>

          <div className="flex gap-6">
            <a href="https://www.instagram.com/lightdarktcg/" target="_blank" rel="noopener noreferrer" className="text-[#a79a84] hover:text-[#e8c367] transition">
              <Instagram size={22} />
              <span className="sr-only">Instagram</span>
            </a>
            <a href="https://www.youtube.com/@LightDarkCardGame" target="_blank" rel="noopener noreferrer" className="text-[#a79a84] hover:text-[#e8c367] transition">
              <Youtube size={22} />
              <span className="sr-only">YouTube</span>
            </a>
            <a href="https://chat.whatsapp.com/LbCUjK7svXzEnc5UGNE9ZC" target="_blank" rel="noopener noreferrer" className="text-[#a79a84] hover:text-[#e8c367] transition">
              <MessageCircle size={22} />
              <span className="sr-only">WhatsApp</span>
            </a>
            <a href="mailto:lightdarktcg@gmail.com" className="text-[#a79a84] hover:text-[#e8c367] transition">
              <Mail size={22} />
              <span className="sr-only">Email</span>
            </a>
            <a href="https://open.spotify.com/intl-pt/artist/07k0ysslV4dERl0GGaFaji?si=Lou5gJwLT96skytMqWVokw" target="_blank" rel="noopener noreferrer" className="text-[#a79a84] hover:text-[#e8c367] transition">
              <Music size={22} />
              <span className="sr-only">Spotify</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Product Detail Modal (Multiple Media Gallery & Decklist) */}
      {selectedProduct && (
        <ProductDetailModal 
          product={selectedProduct}
          initialVariationIndex={selectedProductVariationIndex}
          onClose={closeCurrentModal}
          allCards={allCards}
          onSelectCard={(c) => setInspectedDeckCard(c)}
          onAddToCart={(prod, varIdx, qty = 1) => {
            addToCart(prod, varIdx, qty);
          }}
          onBuyNow={(prod, varIdx, qty = 1) => {
            addToCart(prod, varIdx, qty);
            navigateToModal(() => {
              setStoreInitialTab('carrinho');
              setIsBuyModalOpen(true);
            });
          }}
          raffleConfig={raffleConfig}
          allProducts={homeSettings?.exclusiveProducts || []}
        />
      )}

      {/* Modal to inspect cards from the pre-built deck list */}
      {inspectedDeckCard && (
        <CardDetailModal 
          card={inspectedDeckCard}
          onClose={() => setInspectedDeckCard(null)}
          onOpenAuth={() => setIsAuthModalOpen(true)}
        />
      )}

      {/* Janela de Primeira Visita ou Longo Tempo sem Entrar ("Primeira vez no site? Deseja conhecer a plataforma?") */}
      <BlairFirstVisitPromptModal
        isOpen={isWelcomePromptOpen}
        onAccept={handleAcceptWelcomePrompt}
        onDecline={handleDeclineWelcomePrompt}
        onPlayTutorial={() => {
          handleDeclineWelcomePrompt();
          setIsTutorialMatchOpen(true);
        }}
        onOpenVideoShowcase={() => {
          handleDeclineWelcomePrompt();
          setIsShowcaseVideoOpen(true);
        }}
        blairPngUrl={
          tourSettings.welcomePromptPngUrl ||
          tourSettings.stepBlairPngUrls?.['step_01_welcome'] ||
          tourSettings.defaultBlairPngUrl ||
          ''
        }
        isAdmin={isAdmin}
        tourSettings={tourSettings}
        onSaveWelcomePrompt={saveWelcomePromptContent}
      />

      {/* Apresentação Dinâmica "Conheça o Site" Guiada pela Blair */}
      <BlairSiteTourModal
        isOpen={isTourModalOpen}
        onClose={handleCloseTour}
        currentSlideIndex={tourSlideIndex}
        onChangeSlideIndex={setTourSlideIndex}
        isAdmin={isAdmin}
        tourSettings={tourSettings}
        onSaveStepPng={saveBlairStepPng}
        onSaveDefaultPng={saveDefaultBlairPng}
        onSaveStepContent={saveBlairStepContent}
        onOpenVideoShowcase={() => {
          handleCloseTour();
          setIsShowcaseVideoOpen(true);
        }}
      />

      {/* Estúdio de Vídeo Real da Apresentação do Site (Dirige o Site Real Ao Vivo com Transições e Gravação MP4) */}
      <SiteShowcaseVideoModal
        isOpen={isShowcaseVideoOpen}
        onClose={() => setIsShowcaseVideoOpen(false)}
        tourSettings={tourSettings}
        logoUrl={homeSettings?.logoUrl || ''}
        onDirectorStateChange={handleVideoDirectorStateChange}
      />
    </div>
  );
}