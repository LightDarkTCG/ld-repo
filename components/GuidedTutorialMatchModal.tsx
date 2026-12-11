import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  BookOpen,
  Sword,
  Shield,
  Crown,
  Layers,
  Skull,
  Ban,
  Sparkles,
  CheckCircle2,
  Edit2,
  Save,
  Play,
  Trophy,
  Link2,
  Pause,
  Droplet,
  Heart,
  Brain,
  ArrowDown,
  ArrowUp,
  Flame,
  Gem,
  Dices,
  Music,
  Lock,
  Unlock,
} from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, readBrowserCache, writeBrowserCache } from '../firebase';
import { ArchetypeData, CardData } from '../types';
import { allCards as staticCards, archetypesList as staticArchetypes } from '../data';
import { defaultManualData, GameManualData } from './GameGuideSections';
import {
  DiabloLifeOrbVfx,
  ManaParticlesVfx,
  ResourceWingWebGLVfx,
} from './DuelWebGLVfx';
import { ARENA_TEXTURES } from './DuelCinematicOverlays';
import {
  DUEL_TRACK_SALAZAR_ID,
  DUEL_TRACK_MAHINA_ID,
  setDuelBackgroundMusic,
  stopDuelBackgroundMusic,
} from './SpotifySoundtrackSection';
import {
  DECK_DUEL_ORDER,
  DeckDuelId,
  DeckDuelOverride,
  DeckDuelScenario,
  DeckDuelsOverrides,
  isDeckDuelCompleted,
  resolveDeckDuel,
  resolveDeckDuelCard,
} from './tutorialDeckDuelsData';
import {
  DeckDuelAdminEditorModal,
  TutorialDeckDuelPlayer,
} from './TutorialDeckDuelPlayer';

interface GuidedTutorialMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  allCards?: CardData[];
  archetypes?: ArchetypeData[];
  isAdmin?: boolean;
  onOpenDuelBot?: () => void;
}

interface EditableSlideText {
  title: string;
  subtitle: string;
  body: string;
  highlight: string;
}

interface EditableDuelStepText {
  tag: string;
  title: string;
  body: string;
  goal: string;
}

type DuelStepKind = 'explain' | 'action';

interface DuelStepSpec extends EditableDuelStepText {
  kind: DuelStepKind;
  targetId: string;
}

interface TutorialTextOverrides {
  slides?: Record<string, Partial<EditableSlideText>>;
  duelSteps?: Record<string, Partial<EditableDuelStepText>>;
  deckDuels?: DeckDuelsOverrides;
  updatedAt?: string;
}

interface DuelCardInstance {
  uid: string;
  card: CardData;
  currentAtk: number;
  currentHp: number;
  maxHp: number;
  archetypesLost?: boolean;
  equippedCards?: CardData[];
  hasAttacked?: boolean;
  pendingNegate?: boolean;
}

interface DuelBoardState {
  round: number;
  turnOwner: 'player' | 'bot';
  playerLife: number;
  playerMana: number;
  playerCtMod: number;
  playerPrimordial: number;
  playerRunes: number;
  playerSanity: number;
  botLife: number;
  botMana: number;
  botCtMod: number;
  botPrimordial: number;
  botRunes: number;
  botSanity: number;
  playerHand: DuelCardInstance[];
  botHandCount: number;
  playerFront: (DuelCardInstance | null)[];
  playerBack: (DuelCardInstance | null)[];
  botFront: (DuelCardInstance | null)[];
  botBack: (DuelCardInstance | null)[];
  playerGraveyard: CardData[];
  playerBanished: CardData[];
  botGraveyard: CardData[];
  botBanished: CardData[];
  playerDeckCount: number;
  botDeckCount: number;
  playerHeroDeck: CardData[];
  mulliganDone: boolean;
  reactionBanner: string | null;
  diceResult: [number, number] | null;
}

const CARD_BACK_URL =
  'https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0120804533.firebasestorage.app/o/cards%2FVERSO%20ARQUIVO%20FINAL%202.jpg?alt=media&token=e765f1d3-ea86-49d3-bad0-166285337cee';

const TUTORIAL_TEXTS_CACHE_KEY = 'ld_cache_guidedTutorialTexts_v6';
const TUTORIAL_COMPLETED_KEY = 'ld_guided_tutorial_completed_v6';

type LessonKey =
  | 'welcome'
  | 'heroes'
  | 'equipments'
  | 'effects'
  | 'combatants'
  | 'tokens'
  | 'card_structure'
  | 'archetypes'
  | 'deck_structure'
  | 'field_structure'
  | 'chains'
  | 'resources';

const LESSON_ORDER: LessonKey[] = [
  'welcome',
  'heroes',
  'equipments',
  'effects',
  'combatants',
  'tokens',
  'card_structure',
  'archetypes',
  'deck_structure',
  'field_structure',
  'chains',
  'resources',
];

const LESSON_SHORT_LABELS: Record<LessonKey, string> = {
  welcome: 'Início',
  heroes: 'Heróis',
  equipments: 'Equipamentos',
  effects: 'Efeitos',
  combatants: 'Combatentes',
  tokens: 'Tokens',
  card_structure: 'Estrutura da Carta',
  archetypes: 'Arquétipos',
  deck_structure: 'Decks',
  field_structure: 'Campo',
  chains: 'Correntes',
  resources: 'Recursos',
};

const DEFAULT_DUEL_STEPS: DuelStepSpec[] = [
  // 0
  {
    kind: 'explain',
    targetId: 'mulligan-hand',
    tag: 'Preparação · Mão Inicial',
    title: 'Sua Mão Inicial Veio Pesada',
    body: 'Todas as 5 cartas iniciais têm CT alto (8 a 10). No início da partida, você pode usar o Mulligan uma vez para devolver as 5 cartas ao Deck, embaralhar e comprar 5 novas cartas.',
    goal: 'Clique em "Próximo" para usar o Mulligan.',
  },
  // 1
  {
    kind: 'action',
    targetId: 'mulligan-btn',
    tag: 'Preparação · Mulligan',
    title: 'Ative o Mulligan',
    body: 'Clique no botão destacado para devolver a mão ao Deck e comprar 5 cartas equilibradas.',
    goal: 'Clique em "Usar Mulligan".',
  },
  // 2
  {
    kind: 'action',
    targetId: 'hand-viorie',
    tag: 'Rodada 1 · Seu Turno',
    title: 'Invoque Viorie (CT 3 · Cósmico)',
    body: 'Viorie custa 3 de Mana e é Cósmica: ao entrar em campo, gera +1 Runa! Lembre-se: a cada carta que você usar, o oponente também pode reagir com uma carta.',
    goal: 'Clique em Viorie na sua mão.',
  },
  // 3
  {
    kind: 'explain',
    targetId: 'bot-front-0',
    tag: 'Rodada 1 · Reação do Oponente',
    title: 'Você Usou Viorie — Asmonious Reagiu!',
    body: 'Viorie entrou em campo (Mana 12 → 9) e gerou +1 Runa. Em resposta, Asmonious invocou Shub-Niggurath (CT 1 · Cósmico, +1 Runa)!',
    goal: 'Clique em "Próximo" para continuar seu turno.',
  },
  // 4
  {
    kind: 'action',
    targetId: 'hand-alteracao',
    tag: 'Rodada 1 · Seu Turno',
    title: 'Use Alteração de Realidade (CT 6)',
    body: 'Este Efeito custa 6 de Mana e reduz em 3 o CT de todas as suas cartas até o fim da partida!',
    goal: 'Clique em Alteração de Realidade na mão.',
  },
  // 5
  {
    kind: 'explain',
    targetId: 'player-hud-ct',
    tag: 'Rodada 1 · Redução de CT Ativa',
    title: 'Todas as Suas Cartas Custam -3 CT!',
    body: 'Veja o marcador CT em -3 no seu painel! Até o fim do duelo, suas cartas custam 3 de Mana a menos. Ainda restaram 3 de Mana (9 → 3).',
    goal: 'Clique em "Próximo" para passar o turno.',
  },
  // 6
  {
    kind: 'action',
    targetId: 'pass-turn-btn',
    tag: 'Rodada 1 · Passar Turno',
    title: 'Guarde Mana e Passe o Turno',
    body: 'É bom guardar Mana para reagir no turno do oponente. Lembre-se: sempre que o turno passa, ambos compram 1 carta antes de qualquer jogada!',
    goal: 'Clique em "Passar Turno".',
  },
  // 7
  {
    kind: 'explain',
    targetId: 'hand-tres',
    tag: 'Rodada 1 · Compra de Turno',
    title: 'Ambos Compraram 1 Carta Antes de Jogar!',
    body: 'Sempre que o turno passa, os dois jogadores compram 1 carta antes que o jogador ativo possa jogar! Você comprou Três e Asmonious também comprou 1 carta.',
    goal: 'Clique em "Próximo" para ver a jogada de Asmonious.',
  },
  // 8
  {
    kind: 'explain',
    targetId: 'bot-front-1',
    tag: 'Rodada 1 · Turno de Asmonious',
    title: 'Asmonious Invocou Vlad Lorde da Guerra!',
    body: 'Após comprar carta, Asmonious gastou 5 de Mana e invocou Vlad Lorde da Guerra (6/4 · Cósmico, +1 Runa). Agora é sua janela de reação!',
    goal: 'Clique em "Próximo" para reagir.',
  },
  // 9
  {
    kind: 'action',
    targetId: 'hand-cristal',
    tag: 'Rodada 1 · Sua Reação',
    title: 'Equipe Cristal do Equilíbrio em Vlad (CT 0)',
    body: 'Equipamentos podem ser colocados no campo inimigo! Com seu -3 CT, custa 0 de Mana, dá +3 Ataque/+3 Vida a Vlad (9/7), mas remove todos os Arquétipos dele!',
    goal: 'Clique em Cristal do Equilíbrio na mão.',
  },
  // 10
  {
    kind: 'explain',
    targetId: 'round-indicator',
    tag: 'Virada de Rodada · Ordem de Prioridade',
    title: 'Rodada 1 → Rodada 2 (Antes de Comprar!)',
    body: 'Quando vira a rodada, primeiro ativa-se efeitos de começo da rodada (não temos agora), depois efeitos de começo de turno, priorizando sempre o maior CT — e claro, nesse momento também podem ser usadas cartas com A Qualquer Momento!',
    goal: 'Clique em "Próximo" para renovar Mana e comprar carta.',
  },
  // 11
  {
    kind: 'explain',
    targetId: 'hand-sabio',
    tag: 'Rodada 2 · Compra e Mana Renovada',
    title: 'Mana em 12 e Compra de Carta!',
    body: 'Só agora a Mana voltou para 12 e ambos compraram 1 carta (você comprou Grande Sábio)! A partir da Rodada 2, o combate está liberado.',
    goal: 'Clique em "Próximo" para preparar o ataque.',
  },
  // 12
  {
    kind: 'action',
    targetId: 'field-viorie',
    tag: 'Rodada 2 · Ataque (1/2)',
    title: 'Selecione Viorie para Atacar',
    body: 'Ao ir para a Zona Morta, Viorie busca uma carta de invocação de Herói do Deck. Vamos sacrificá-la contra Vlad! Primeiro clique em Viorie.',
    goal: 'Clique em Viorie na Área de Combatentes.',
  },
  // 13
  {
    kind: 'action',
    targetId: 'bot-front-1',
    tag: 'Rodada 2 · Ataque (2/2)',
    title: 'Clique em Vlad para Lançar o Ataque!',
    body: 'No combate, ambos os combatentes se batem! Viorie (1/4) causará 1 de dano em Vlad (9/7 → 9/6), mas receberá 9 de dano de volta (4 → 0) e irá para a Zona Morta ativar sua busca!',
    goal: 'Clique em Vlad no campo de Asmonious.',
  },
  // 14
  {
    kind: 'action',
    targetId: 'deck-search-mestre',
    tag: 'Rodada 2 · Busca no Deck (Viorie)',
    title: '3 Invocações de Mahina — Escolha Mestre Manipulador',
    body: 'Viorie foi à Zona Morta e revelou as 3 invocações de Herói do seu Deck: Mestre Manipulador (Estrategista Mahina), Sacrificio Maior (Equilíbrio Imperfeito) e Coroa Lúmeni (Herdeiro de Lúmeni). Cada uma invoca uma versão diferente — usaremos Mestre Manipulador!',
    goal: 'Clique em Mestre Manipulador para pegar na mão.',
  },
  // 15
  {
    kind: 'action',
    targetId: 'hand-mestre',
    tag: 'Rodada 2 · Invocação de Herói',
    title: 'Use Mestre Manipulador (CT 7 → 4 Mana)',
    body: 'Com -3 CT, custa só 4 de Mana (12 → 8) e invoca Estrategista Mahina com +3 de Ataque por combatente com Vida alterada! Após atacar, ao usar efeito não poderá mais atacar neste turno.',
    goal: 'Clique em Mestre Manipulador na mão.',
  },
  // 16
  {
    kind: 'explain',
    targetId: 'field-mahina',
    tag: 'Rodada 2 · Herói em Campo',
    title: 'Estrategista Mahina Entrou (6/10)!',
    body: 'Ele entrou com 6 de Ataque (+3 por Vlad estar com Vida alterada em 9/6) e 10 de Vida! Como você usou um efeito após atacar, vamos passar o turno para Asmonious.',
    goal: 'Clique em "Próximo" para passar o turno.',
  },
  // 17
  {
    kind: 'explain',
    targetId: 'player-deck',
    tag: 'Rodada 2 · Compra de Turno',
    title: 'Turno Passou — Ambos Compraram 1 Carta!',
    body: 'Antes de Asmonious agir, os dois jogadores compraram 1 carta (você comprou Arthemiel). Agora vamos ver o que o oponente fará!',
    goal: 'Clique em "Próximo" para ver a jogada de Asmonious.',
  },
  // 18
  {
    kind: 'explain',
    targetId: 'bot-front-2',
    tag: 'Rodada 2 · Turno de Asmonious',
    title: 'Asmonious Tenta Invocar Noremim!',
    body: 'Asmonious sacrificou Shub-Niggurath e está invocando Noremim Lorde da Maldade (7/3 · CT 5)! Você pode responder ativando o efeito do seu Herói.',
    goal: 'Clique em "Próximo" para ativar Mahina.',
  },
  // 19
  {
    kind: 'action',
    targetId: 'field-mahina',
    tag: 'Rodada 2 · Efeito do Herói',
    title: 'Clique em Estrategista Mahina (-5 Vida)',
    body: 'Ative o efeito do Estrategista Mahina: pague 5 de Vida de jogador (20 → 15) para anular e descartar Noremim!',
    goal: 'Clique em Estrategista Mahina em campo.',
  },
  // 20
  {
    kind: 'explain',
    targetId: 'player-hud-life',
    tag: 'Rodada 2 · Efeito Resolvido',
    title: 'Noremim Anulado! Vida é Recurso',
    body: 'Você gastou 5 de Vida (20 → 15) e impediu Noremim de entrar! Não se apegue à sua Vida de jogador — ela é um ótimo recurso estratégico.',
    goal: 'Clique em "Próximo" para ver a próxima jogada.',
  },
  // 21
  {
    kind: 'explain',
    targetId: 'bot-front-2',
    tag: 'Rodada 2 · Turno de Asmonious',
    title: 'Asmonious Invoca Kron Lorde da Guerra!',
    body: 'Ele gastou mais 5 de Mana para invocar Kron (1/9)! Vamos reagir colocando Três em campo e depois ativando Estrategista Mahina novamente.',
    goal: 'Clique em "Próximo" para reagir com Três.',
  },
  // 22
  {
    kind: 'action',
    targetId: 'hand-tres',
    tag: 'Rodada 2 · Sua Reação',
    title: 'Invoque Três (CT 3 → 0 Mana)',
    body: 'Com -3 CT, Três (5/3) entra pagando 0 de Mana! Coloque-o na Área de Combatentes para preparar seu combo.',
    goal: 'Clique em Três na sua mão.',
  },
  // 23
  {
    kind: 'action',
    targetId: 'field-mahina',
    tag: 'Rodada 2 · A Qualquer Momento',
    title: 'Ative Estrategista Mahina contra Kron (-5 Vida)',
    body: 'Clique novamente em Estrategista Mahina para pagar 5 de Vida (15 → 10) e descartar Kron! Efeitos "A Qualquer Momento" podem ser usados a qualquer instante (a escrita dessa especificação será corrigida na carta).',
    goal: 'Clique em Estrategista Mahina em campo.',
  },
  // 24
  {
    kind: 'explain',
    targetId: 'round-indicator',
    tag: 'Virada de Rodada · Ordem de Prioridade',
    title: 'Rodada 2 → Rodada 3 (Antes de Comprar!)',
    body: 'Quando vira a rodada, primeiro ativa-se efeitos de começo da rodada (não temos agora), depois efeitos de começo de turno, priorizando sempre o maior CT — e claro, nesse momento também podem ser usadas cartas com A Qualquer Momento!',
    goal: 'Clique em "Próximo" para renovar Mana e comprar carta.',
  },
  // 25
  {
    kind: 'explain',
    targetId: 'player-hud-mana',
    tag: 'Rodada 3 · Compra e Mana Renovada',
    title: 'Rodada 3 Começou! Vamos Pressionar!',
    body: 'Ambos compraram 1 carta (você comprou Snow) e sua Mana voltou para 12! Hora de trazer Grande Sábio e abrir o caminho para a vitória.',
    goal: 'Clique em "Próximo" para invocar Grande Sábio.',
  },
  // 26
  {
    kind: 'action',
    targetId: 'hand-sabio',
    tag: 'Rodada 3 · Seu Turno',
    title: 'Invoque Grande Sábio (CT 8 → 5 Mana)',
    body: 'Com -3 CT, Grande Sábio (5/8) custa 5 de Mana (12 → 7). Clique nele na sua mão para invocá-lo!',
    goal: 'Clique em Grande Sábio na mão.',
  },
  // 27
  {
    kind: 'explain',
    targetId: 'bot-front-2',
    tag: 'Rodada 3 · Reação de Asmonious',
    title: 'Grande Sábio Entrou (5 Mana) — Bot Reagiu!',
    body: 'Você pagou 5 de Mana (12 → 7) e colocou Grande Sábio em campo! Em resposta, Asmonious tentou invocar Nalime Lorde da Luxúria (5/5).',
    goal: 'Clique em "Próximo" para anular com Mahina.',
  },
  // 28
  {
    kind: 'action',
    targetId: 'field-mahina',
    tag: 'Rodada 3 · Anule Nalime',
    title: 'Clique em Estrategista Mahina (-5 Vida → 5)',
    body: 'Pague mais 5 de Vida (ficando com 5!) com Estrategista Mahina para descartar Nalime e deixar apenas Vlad no campo inimigo!',
    goal: 'Clique em Estrategista Mahina em campo.',
  },
  // 29
  {
    kind: 'action',
    targetId: 'field-tres',
    tag: 'Rodada 3 · Ataque com Dados (1/2)',
    title: 'Selecione Três para Atacar Vlad',
    body: 'Com um Herói Mahina em campo, Três rola 2 dados D6 ao atacar: se sair 3, causa 10 de dano sem sofrer dano! Primeiro clique em Três.',
    goal: 'Clique em Três na Área de Combatentes.',
  },
  // 30
  {
    kind: 'action',
    targetId: 'bot-front-1',
    tag: 'Rodada 3 · Ataque com Dados (2/2)',
    title: 'Clique em Vlad para Rolar os Dados!',
    body: 'Clique em Vlad Lorde da Guerra no campo inimigo para lançar o ataque de Três e rolar os 2 dados D6!',
    goal: 'Clique em Vlad no campo de Asmonious.',
  },
  // 31
  {
    kind: 'explain',
    targetId: 'dice-modal',
    tag: 'Rodada 3 · Resultado dos Dados',
    title: 'Saiu 3 nos Dados! Vlad Eliminado!',
    body: 'Um dos dados caiu em 3! O efeito de Três causou 10 de dano direto em Vlad, removendo-o junto do Cristal do Equilíbrio sem que Três sofresse dano!',
    goal: 'Clique em "Próximo" para fechar os dados.',
  },
  // 32
  {
    kind: 'action',
    targetId: 'field-mahina',
    tag: 'Rodada 3 · Ataque Direto',
    title: 'Ataque Diretamente com Mahina (6)',
    body: 'Campo inimigo vazio! Clique em Estrategista Mahina (6 de Ataque) para golpear diretamente a Vida de Asmonious (20 → 14)!',
    goal: 'Clique em Estrategista Mahina em campo.',
  },
  // 33
  {
    kind: 'action',
    targetId: 'field-sabio',
    tag: 'Rodada 3 · Ataque Direto',
    title: 'Ataque Diretamente com Grande Sábio (5)',
    body: 'Agora clique em Grande Sábio (5 de Ataque) para desferir mais 5 de dano direto e derrubar Asmonious de 14 para 9!',
    goal: 'Clique em Grande Sábio em campo.',
  },
  // 34
  {
    kind: 'action',
    targetId: 'pass-turn-btn',
    tag: 'Rodada 3 · Passar Turno',
    title: 'Passe o Turno para a Rodada Final',
    body: 'Todos os seus combatentes já atacaram e Asmonious caiu para 9 de Vida! Passe o turno para a última rodada.',
    goal: 'Clique em "Passar Turno".',
  },
  // 35
  {
    kind: 'explain',
    targetId: 'player-deck',
    tag: 'Rodada 3 · Compra de Turno',
    title: 'Turno Passou — Ambos Compraram 1 Carta!',
    body: 'Como sempre ao passar o turno, os dois jogadores compraram 1 carta antes de qualquer ação (você comprou Karn). Agora é a vez de Asmonious.',
    goal: 'Clique em "Próximo" para ver a jogada do Bot.',
  },
  // 36
  {
    kind: 'explain',
    targetId: 'bot-front-0',
    tag: 'Rodada 3 · Última Defesa do Bot',
    title: 'Asmonious Invocou Rurin Lorde da Justiça!',
    body: 'Asmonious gastou 5 de Mana para invocar Rurin (5/5) tentando proteger seus 9 de Vida e encerrou o turno.',
    goal: 'Clique em "Próximo" para virar a rodada.',
  },
  // 37
  {
    kind: 'explain',
    targetId: 'round-indicator',
    tag: 'Virada de Rodada · Ordem de Prioridade',
    title: 'Rodada 3 → Rodada 4 (Antes de Comprar!)',
    body: 'Quando vira a rodada, primeiro ativa-se efeitos de começo da rodada (não temos agora), depois efeitos de começo de turno, priorizando sempre o maior CT — e claro, nesse momento também podem ser usadas cartas com A Qualquer Momento!',
    goal: 'Clique em "Próximo" para renovar Mana e comprar carta.',
  },
  // 38
  {
    kind: 'explain',
    targetId: 'player-hud-mana',
    tag: 'Rodada 4 · Turno Final',
    title: 'Mana em 12 e Combatentes Prontos!',
    body: 'Ambos compraram 1 carta, sua Mana voltou para 12 e seus combatentes podem atacar novamente! Vamos invocar Eizen para liquidar o duelo.',
    goal: 'Clique em "Próximo" para invocar Eizen.',
  },
  // 39
  {
    kind: 'action',
    targetId: 'hand-eizen',
    tag: 'Rodada 4 · Seu Turno',
    title: 'Invoque Eizen (CT 6 → 3 Mana)',
    body: 'Com -3 CT, Eizen (5/5) custa só 3 de Mana (12 → 9). Seu efeito ainda causa 3 de dano a um combatente inimigo!',
    goal: 'Clique em Eizen na sua mão.',
  },
  // 40
  {
    kind: 'action',
    targetId: 'field-eizen',
    tag: 'Rodada 4 · Ataque (1/2)',
    title: 'Selecione Eizen para Destruir Rurin',
    body: 'Eizen (5/5 · Lúmen) causa 3 de dano por efeito (Rurin 5/5 → 5/2) e depois trava combate! Como Eizen é Lúmen, ele reduz em 3 o dano que sofre em combate.',
    goal: 'Clique em Eizen na Área de Combatentes.',
  },
  // 41
  {
    kind: 'action',
    targetId: 'bot-front-0',
    tag: 'Rodada 4 · Ataque (2/2)',
    title: 'Clique em Rurin para Eliminá-lo!',
    body: 'Clique em Rurin (5/5): ambos se batem — Eizen elimina Rurin, e o contra-ataque de 5 de Rurin é reduzido em 3 pelo Arquétipo Lúmen (Eizen sofre só 2 de dano, ficando 5/3)!',
    goal: 'Clique em Rurin no campo de Asmonious.',
  },
  // 42
  {
    kind: 'action',
    targetId: 'field-mahina',
    tag: 'Rodada 4 · Golpe Final',
    title: 'Ataque Direto com Mahina (6)',
    body: 'Campo inimigo vazio! Clique em Estrategista Mahina (6 de Ataque) para derrubar Asmonious de 9 para 3 de Vida!',
    goal: 'Clique em Estrategista Mahina em campo.',
  },
  // 43
  {
    kind: 'action',
    targetId: 'field-sabio',
    tag: 'Rodada 4 · Vitória!',
    title: 'Zere a Vida de Asmonious com Grande Sábio!',
    body: 'Faltam apenas 3 de Vida! Clique em Grande Sábio (5 de Ataque) para zerar a Vida de Asmonious (3 → 0) e vencer o duelo!',
    goal: 'Clique em Grande Sábio para vencer!',
  },
];

function getDefaultSlides(manual: GameManualData): Record<LessonKey, EditableSlideText> {
  const equipBase =
    manual.cartas?.equipamentoText ||
    defaultManualData.cartas.equipamentoText ||
    'Equipamentos modificam status e habilidades de Combatentes e Heróis na Área de Efeitos.';
  const tokenBase =
    manual.cartas?.tokenText ||
    defaultManualData.cartas.tokenText ||
    'Tokens são cartas vinculadas às cartas que os utilizam. Só podem ser afetados por cartas que os afetam diretamente, ocupam qualquer área do campo, não declaram ataques, não possuem efeitos e não podem ser equipados. Ficam no Deck de Heróis (máximo de 15) e voltam para o Deck de Heróis ao deixarem o campo.';

  return {
    welcome: {
      title: 'Bem-vindo ao Light Dark TCG',
      subtitle: 'Aprenda jogando: tipos de carta, campo, correntes e duelo completo',
      body: 'Em Light Dark TCG, cada duelista começa com 20 de Vida e 12 de Mana renovados a cada rodada.\nVocê comanda Combatentes, Equipamentos, Efeitos e seu Herói para superar a estratégia do oponente.\nVamos percorrer cada elemento do jogo de forma interativa e, em seguida, jogar um duelo guiado de Mahina contra Asmonious.',
      highlight: 'Avance etapa por etapa ou selecione qualquer tópico na barra superior.',
    },
    heroes: {
      title: 'Heróis',
      subtitle: 'Moldura Vermelha · Líderes do seu baralho',
      body: 'Heróis ficam no Deck de Heróis e entram na Área de Combatentes.\nVocê pode colocar variações do mesmo Herói no deck (como diferentes versões de Mahina) ou Heróis de nomes diferentes quando o efeito de um citar o outro (como Otto + Asmonious e Von Linden + Selena - Macroverso Inverso).\nHeróis com condição própria só entram cumprindo sua condição; Heróis sem condição podem ser invocados por cartas de invocação de Herói.\nNormalmente apenas 1 Herói permanece em campo por vez, salvo se um efeito permitir mais.',
      highlight: 'Explore as 4 abas ao lado para ver cada regra de Heróis na prática.',
    },
    equipments: {
      title: 'Equipamentos',
      subtitle: 'Moldura Verde · Empilháveis na Área de Efeitos',
      body: `${equipBase}\nQuando você coloca mais de um equipamento no mesmo alvo, eles se empilham e ocupam apenas 1 único espaço na Área de Efeitos.\nEquipamentos também podem ser colocados no campo inimigo para equipar um combatente adversário, salvo se a carta especificar o contrário.\nSe um Herói substituir outro em campo, ele herda os equipamentos ativos.`,
      highlight: 'Vários equipamentos no mesmo alvo empilham em 1 única área; em conflito, vence o maior CT.',
    },
    effects: {
      title: 'Cartas de Efeito',
      subtitle: 'Moldura Roxa · Permanentes e A Qualquer Momento',
      body: 'Cartas de Efeito alteram o rumo do duelo com invocações, magias e anulações.\nEfeitos Contínuos (como Cenário Lúmen) permanecem ativos na Área de Efeitos até serem removidos.\nEfeitos com "A Qualquer Momento" (como Selamento Verdadeiro, do deck Insanis) podem ser usados fora do seu turno para interromper jogadas inimigas imediatamente.',
      highlight: 'Efeitos de uso único vão para a Zona Morta logo após resolverem.',
    },
    combatants: {
      title: 'Combatentes',
      subtitle: 'Moldura Azul · Força de batalha com efeito próprio',
      body: 'Combatentes entram na Área de Combatentes para atacar inimigos, defender sua Vida e pressionar o adversário.\nCada Combatente possui Ataque, Vida, Arquétipos e um efeito exclusivo descrito na própria carta.\nNo combate, o atacante causa dano igual ao seu Ataque na Vida do alvo; se o campo inimigo não tiver combatentes, o ataque vai direto na Vida do oponente.',
      highlight: 'Leia sempre o efeito do Combatente — ele costuma ser tão decisivo quanto o Ataque.',
    },
    tokens: {
      title: 'Tokens',
      subtitle: 'Moldura Amarela · Deck de Heróis (máximo de 15)',
      body: `${tokenBase}\nTokens podem ocupar qualquer área do campo — tanto a Área de Combatentes quanto a Área de Efeitos.\nQuando deixam o campo, retornam imediatamente para o Deck de Heróis.`,
      highlight: 'Tokens ocupam espaço em qualquer área do campo, mas não atacam, não têm efeitos e não recebem equipamentos.',
    },
    card_structure: {
      title: 'Estrutura da Carta',
      subtitle: 'Veja onde fica cada informação na carta',
      body: 'CT (canto superior esquerdo) indica o custo em Mana para invocar ou usar a carta.\nAtaque (ícone da espada) e Vida (ícone do coração) pertencem a Combatentes e Heróis.\nOs círculos ao lado exibem os Arquétipos, e o painel inferior mostra o Nome e o Efeito exclusivo da carta.',
      highlight: 'Apenas o custo usa a sigla CT; Ataque e Vida são sempre lidos por extenso.',
    },
    archetypes: {
      title: 'Arquétipos',
      subtitle: 'Afinidades que concedem habilidades próprias às cartas',
      body: 'Cada Arquétipo concede uma regra ou bônus especial para as cartas que o carregam.\nUm mesmo Combatente ou Herói pode ter mais de um Arquétipo, combinando sinergias poderosas durante o duelo.\nExemplo: cartas com Arquétipo Cósmico geram 1 Runa quando entram em campo.',
      highlight: 'Explore todos os Arquétipos ao lado para reconhecer cada ícone nas partidas.',
    },
    deck_structure: {
      title: 'Estrutura do Deck',
      subtitle: '30 a 35 cartas únicas · Heróis entram na soma total',
      body: 'Todo baralho tem entre 30 e 35 cartas sem cópias repetidas.\nOs Heróis ficam separados no Deck de Heróis durante o duelo, mas contam dentro dessa soma total de 30 a 35 cartas.\nNo deck Insanis, Jim tem 1 Herói e 29 cartas no Deck Principal (30 no total). No deck Príncipe do Macroverso, Jenos tem 5 Heróis e 25 cartas no Deck Principal (30 no total).',
      highlight: 'Tokens (até 15) ficam no Deck de Heróis e não ocupam o limite de 30 a 35 cartas.',
    },
    field_structure: {
      title: 'Estrutura do Campo',
      subtitle: 'Conheça cada espaço do tabuleiro oficial',
      body: 'Na primeira fileira ficam os 6 espaços da Área de Combatentes; logo abaixo, os 6 espaços da Área de Efeitos.\nNa fileira inferior ficam a Zona Morta, os marcadores de Mana, Vida e Sanidade, o Deck Principal, o Deck de Heróis, os marcadores de Custo, Primordial e Runas, e a Zona Apagada.',
      highlight: 'Clique em qualquer área do campo ao lado para destacar sua função.',
    },
    chains: {
      title: 'Correntes e Ordem de Ativação',
      subtitle: 'Quando uma reação responde a outra jogada, forma-se uma Corrente',
      body: 'Correntes sempre resolvem de trás para frente: a última carta usada acontece primeiro.\nCada ação permite apenas 1 reação, e uma corrente iniciada não pode ser quebrada.\nJá na ativação simultânea de efeitos (fora de correntes), segue-se a Ordem de Autoridade.',
      highlight: 'Ordem de Autoridade (ativação de efeitos): A Qualquer Momento > Dano Primordial > Arquétipo > Começo de Rodada > Começo de Turno > Efeitos Normais.',
    },
    resources: {
      title: 'Recursos do Duelo',
      subtitle: 'Acompanhe cada indicador diretamente no painel da partida',
      body: 'Vida começa em 20; se chegar a 0, você perde o duelo. Mana renova para 12 no início de cada rodada.\nModificador de CT reduz ou aumenta o custo das cartas; Dano Primordial fere combatentes antes mesmo de entrarem em campo.\nRunas são acumuladas para ativar habilidades especiais. Sanidade é uma mecânica prevista para 2027.',
      highlight: 'Tudo pronto! Clique em "Iniciar Duelo Guiado" para jogar Mahina contra Asmonious.',
    },
  };
}

function normalizeName(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isAlternateArtOrSkinLabel(label?: string, rarity?: string): boolean {
  const l = normalizeName(label || '');
  const r = normalizeName(rarity || '');
  return (
    l.includes('arte alternativa') ||
    l.includes('skin') ||
    l.includes('evento') ||
    l.includes('natal') ||
    l.includes('halloween') ||
    l.includes('verao') ||
    /\baa\b/.test(l) ||
    r.includes('evento') ||
    r.includes('limitada')
  );
}

function getBaseCardCode(code?: string, parentCode?: string): string {
  const raw = (parentCode || code || '').trim().toUpperCase();
  if (!raw) return '';
  return raw.replace(/-M$/i, '');
}

/**
 * Strictly picks the pure Base Moderno frame artwork (NO Skins, NO Alternate Art / AA)
 * for every single card across lessons and the guided duel.
 */
function resolvePureModernCard(baseCard: CardData, liveCards: CardData[]): CardData {
  const pool =
    liveCards && liveCards.length > 0
      ? liveCards
      : readBrowserCache<CardData[]>('ld_cache_cards_v2') || [];

  const targetBaseCode = getBaseCardCode(baseCard.code, baseCard.parentCode);
  const targetNormName = normalizeName(baseCard.name);

  const staticLegacyDef =
    staticCards.find(
      (c) =>
        getBaseCardCode(c.code, c.parentCode) === targetBaseCode &&
        !c.isVariation &&
        !isAlternateArtOrSkinLabel(c.variationType, c.rarity)
    ) ||
    staticCards.find(
      (c) =>
        normalizeName(c.name) === targetNormName &&
        !c.isVariation &&
        !isAlternateArtOrSkinLabel(c.variationType, c.rarity)
    );

  const legacyDefaultUrl = staticLegacyDef?.imageUrl;

  const liveMatch =
    pool.find(
      (c) =>
        getBaseCardCode(c.code, c.parentCode) === targetBaseCode &&
        !c.isVariation &&
        !isAlternateArtOrSkinLabel(c.variationType, c.rarity)
    ) ||
    pool.find(
      (c) =>
        normalizeName(c.name) === targetNormName &&
        !c.isVariation &&
        !isAlternateArtOrSkinLabel(c.variationType, c.rarity)
    ) ||
    pool.find((c) => getBaseCardCode(c.code, c.parentCode) === targetBaseCode);

  if (!liveMatch) {
    return { ...baseCard, frame: 'Moderno' };
  }

  let modernImageUrl: string | undefined;

  // 1. Strict Base Moderno variant (explicitly NOT skin / NOT alternate art / NOT AA)
  if (Array.isArray(liveMatch.variants)) {
    const strictModern = liveMatch.variants.find(
      (v) =>
        v.imageUrl &&
        v.imageUrl !== legacyDefaultUrl &&
        (v.frame === 'Moderno' ||
          normalizeName(v.name).includes('moderno') ||
          normalizeName(v.name).includes('novo frame')) &&
        !isAlternateArtOrSkinLabel(v.name, v.rarity)
    );
    if (strictModern?.imageUrl) {
      modernImageUrl = strictModern.imageUrl;
    }
  }

  // 2. If liveMatch itself is Base Moderno (not skin/AA) and not the legacy image
  if (
    !modernImageUrl &&
    liveMatch.frame === 'Moderno' &&
    liveMatch.imageUrl &&
    liveMatch.imageUrl !== legacyDefaultUrl &&
    !isAlternateArtOrSkinLabel(liveMatch.variationType, liveMatch.rarity)
  ) {
    modernImageUrl = liveMatch.imageUrl;
  }

  // 3. Any non-legacy, non-skin/AA variant
  if (!modernImageUrl && Array.isArray(liveMatch.variants)) {
    const cleanNonLegacy = liveMatch.variants.find(
      (v) =>
        v.imageUrl &&
        v.imageUrl !== legacyDefaultUrl &&
        v.frame !== 'Legado' &&
        !isAlternateArtOrSkinLabel(v.name, v.rarity)
    );
    if (cleanNonLegacy?.imageUrl) {
      modernImageUrl = cleanNonLegacy.imageUrl;
    }
  }

  // 4. Separate Firestore card entry with same base code/name marked Moderno & non-skin
  if (!modernImageUrl) {
    const siblingModern = pool.find(
      (c) =>
        (getBaseCardCode(c.code, c.parentCode) === targetBaseCode ||
          normalizeName(c.name) === targetNormName) &&
        c.imageUrl &&
        c.imageUrl !== legacyDefaultUrl &&
        (c.frame === 'Moderno' || (c.code || '').toUpperCase().endsWith('-M')) &&
        !isAlternateArtOrSkinLabel(c.variationType, c.rarity)
    );
    if (siblingModern?.imageUrl) {
      modernImageUrl = siblingModern.imageUrl;
    }
  }

  // 5. Fallback to liveMatch.imageUrl if non-skin
  if (
    !modernImageUrl &&
    liveMatch.imageUrl &&
    !isAlternateArtOrSkinLabel(liveMatch.variationType, liveMatch.rarity)
  ) {
    modernImageUrl = liveMatch.imageUrl;
  }

  return {
    ...baseCard,
    name: liveMatch.name || baseCard.name,
    archetype: liveMatch.archetype !== undefined ? liveMatch.archetype : baseCard.archetype,
    ct: liveMatch.ct !== undefined ? liveMatch.ct : baseCard.ct,
    attack: liveMatch.attack !== undefined ? liveMatch.attack : baseCard.attack,
    defense: liveMatch.defense !== undefined ? liveMatch.defense : baseCard.defense,
    description: liveMatch.description !== undefined ? liveMatch.description : baseCard.description,
    imageUrl: modernImageUrl || baseCard.imageUrl,
    frame: 'Moderno',
  };
}

function findPureModernCardByName(
  liveCards: CardData[],
  targetName: string,
  preferType?: CardData['type']
): CardData {
  const targetNorm = normalizeName(targetName);
  const allPool = [...liveCards, ...staticCards];

  const isCleanBase = (c: CardData) =>
    !c.isVariation && !isAlternateArtOrSkinLabel(c.variationType, c.rarity);

  const matchExact =
    (preferType &&
      allPool.find(
        (c) => normalizeName(c.name) === targetNorm && c.type === preferType && isCleanBase(c)
      )) ||
    allPool.find((c) => normalizeName(c.name) === targetNorm && isCleanBase(c)) ||
    (preferType &&
      allPool.find(
        (c) => normalizeName(c.name).includes(targetNorm) && c.type === preferType && isCleanBase(c)
      )) ||
    allPool.find((c) => normalizeName(c.name).includes(targetNorm) && isCleanBase(c)) ||
    allPool.find((c) => normalizeName(c.name).includes(targetNorm));

  if (matchExact) {
    return resolvePureModernCard(matchExact, liveCards);
  }

  return {
    name: targetName,
    rarity: 'Beta',
    type: preferType || 'Combatente',
    archetype: 'Lúmen',
    collection: 'Herdeiro do Caos',
    ct: 3,
    attack: 4,
    defense: 4,
    description: '',
    imageUrl: CARD_BACK_URL,
    code: 'TUTORIAL',
    frame: 'Moderno',
  };
}

function makeInstance(card: CardData, uid: string): DuelCardInstance {
  const a = typeof card.attack === 'number' ? card.attack : 0;
  const h = typeof card.defense === 'number' ? card.defense : 0;
  return {
    uid,
    card,
    currentAtk: a,
    currentHp: h,
    maxHp: h,
    equippedCards: [],
  };
}

function createInitialDuelState(liveCards: CardData[]): DuelBoardState {
  const preMulliganCards = [
    findPureModernCardByName(liveCards, 'Grande Sábio'),
    findPureModernCardByName(liveCards, 'Akacry'),
    findPureModernCardByName(liveCards, 'Seridan'),
    findPureModernCardByName(liveCards, 'Coroa Lúmeni'),
    findPureModernCardByName(liveCards, 'Cenário Lúmen'),
  ];

  const heroDeck = [
    findPureModernCardByName(liveCards, 'Estrategista Mahina', 'Herói'),
    findPureModernCardByName(liveCards, 'Equilíbrio Imperfeito Mahina', 'Herói'),
    findPureModernCardByName(liveCards, 'Mahina - O Herdeiro de Lúmeni', 'Herói'),
  ];

  return {
    round: 1,
    turnOwner: 'player',
    playerLife: 20,
    playerMana: 12,
    playerCtMod: 0,
    playerPrimordial: 0,
    playerRunes: 0,
    playerSanity: 100,
    botLife: 20,
    botMana: 12,
    botCtMod: 0,
    botPrimordial: 0,
    botRunes: 0,
    botSanity: 100,
    playerHand: preMulliganCards.map((c, i) => makeInstance(c, `pre_mulligan_${i}`)),
    botHandCount: 5,
    playerFront: [null, null, null, null, null, null],
    playerBack: [null, null, null, null, null, null],
    botFront: [null, null, null, null, null, null],
    botBack: [null, null, null, null, null, null],
    playerGraveyard: [],
    playerBanished: [],
    botGraveyard: [],
    botBanished: [],
    playerDeckCount: 25,
    botDeckCount: 25,
    playerHeroDeck: heroDeck,
    mulliganDone: false,
    reactionBanner: null,
    diceResult: null,
  };
}

/* ============================================================================
 * TORNEIO ONLINE SCULPTED HUD (Native 70px / 58px orb sizes scaled cleanly!)
 * ============================================================================ */
interface TorneioOnlineHudProps {
  name: string;
  deckLabel: string;
  life: number;
  mana: number;
  ctMod: number;
  primordial: number;
  runes: number;
  sanity: number;
  isActiveTurn: boolean;
  align?: 'left' | 'right';
  compact?: boolean;
  highlightKey?: 'life' | 'mana' | 'ct' | 'prim' | 'runes' | 'sanity' | null;
  dataTargetPrefix?: string;
}

const TorneioOnlineHud: React.FC<TorneioOnlineHudProps> = ({
  name,
  deckLabel,
  life,
  mana,
  ctMod,
  primordial,
  runes,
  sanity,
  isActiveTurn,
  align = 'left',
  compact = false,
  highlightKey = null,
  dataTargetPrefix,
}) => {
  const isLowLife = life > 0 && life <= 5;
  const isDefeated = life <= 0;
  const isLeft = align === 'left';

  const ctValCls =
    ctMod < 0
      ? 'text-[#f5d0fe]'
      : ctMod > 0
      ? 'text-[#e9d5ff]'
      : 'text-[#f8f1e4]';
  const primValCls = primordial > 0 ? 'text-[#fed7aa]' : 'text-[#f8f1e4]';
  const runesValCls = runes > 0 ? 'text-[#f1f5f9]' : 'text-[#d8ccb2]';
  const sanityValCls = sanity < 100 ? 'text-[#86efac]' : 'text-[#e4f0e8]';

  const wingStats = [
    {
      key: 'ct' as const,
      label: 'CT',
      value: ctMod > 0 ? `+${ctMod}` : `${ctMod}`,
      labelCls: ctMod < 0 ? 'text-[#f9a8d4]' : ctMod > 0 ? 'text-[#ec4899]' : 'text-[#d8a7c4]',
      valueCls: ctValCls,
    },
    {
      key: 'prim' as const,
      label: 'PRIM.',
      value: `${primordial}`,
      labelCls: primordial > 0 ? 'text-[#fdba74]' : 'text-[#d8a99a]',
      valueCls: primValCls,
    },
    {
      key: 'runes' as const,
      label: 'RUNAS',
      value: `${runes}`,
      labelCls: runes > 0 ? 'text-[#e2e8f0]' : 'text-[#b7bcc4]',
      valueCls: runesValCls,
    },
    {
      key: 'sanity' as const,
      label: 'SANID.',
      value: `${sanity}`,
      labelCls: sanity < 100 ? 'text-[#4ade80]' : 'text-[#9bd0b4]',
      valueCls: sanityValCls,
    },
  ];

  // Always render orbs at their native 70px / 58px sizes (matching .lor-diablo-orb-wrap 148px & .lor-mana-vfx-wrap 124px)
  // and scale the full lockup uniformly when compact so the liquid NEVER overflows the golden border!
  const innerHud = (
    <div className="flex flex-col gap-2 w-[435px] shrink-0">
      <div className={`flex items-center gap-2 px-1 ${isLeft ? 'flex-row' : 'flex-row-reverse text-right'}`}>
        <span className="font-cinzel font-black text-xs text-[#f7f0e2] truncate">{name}</span>
        <span className="text-[10px] font-cinzel tracking-wider text-[#c8a252] uppercase truncate">
          · {deckLabel}
        </span>
        {isActiveTurn && (
          <span className="px-1.5 py-0.5 bg-[#d4af37] text-[#140e06] font-cinzel font-black text-[9px] tracking-wider uppercase shrink-0">
            TURNO
          </span>
        )}
      </div>

      <div className={`flex items-end gap-3 pt-2 ${isLeft ? 'flex-row' : 'flex-row-reverse'}`}>
        {/* Diablo Liquid Blood Glass Orb (native 70px matching 148px WebGL wrapper) */}
        <motion.div
          data-tutorial-target={dataTargetPrefix ? `${dataTargetPrefix}-life` : undefined}
          animate={highlightKey === 'life' ? { scale: [1, 1.07, 1] } : { scale: 1 }}
          transition={{ duration: 0.45 }}
          className={`relative shrink-0 rounded-full ${
            highlightKey === 'life' ? 'ring-2 ring-[#e8c367] ring-offset-2 ring-offset-[#0b090e]' : ''
          }`}
        >
          <DiabloLifeOrbVfx life={life} isLowLife={isLowLife} isDefeated={isDefeated} />
          <div
            className={`relative z-[10] rounded-full w-[70px] h-[70px] flex flex-col items-center justify-center border-[2.5px] ${
              isLowLife ? 'border-[#ff9e8e]' : 'border-[#d4af37]'
            }`}
          >
            <span className="relative z-[12] text-[8px] font-cinzel font-bold tracking-[0.16em] text-[#ffe4dc] leading-none">
              VIDA
            </span>
            <motion.span
              key={life}
              initial={{ scale: 1.25, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="relative z-[12] text-2xl font-black font-mono tabular-nums text-[#fffaf5] leading-none mt-0.5"
            >
              {life}
            </motion.span>
          </div>
        </motion.div>

        {/* Arcane Mana Glass Orb (native 58px matching 124px WebGL wrapper) */}
        <motion.div
          data-tutorial-target={dataTargetPrefix ? `${dataTargetPrefix}-mana` : undefined}
          animate={highlightKey === 'mana' ? { scale: [1, 1.07, 1] } : { scale: 1 }}
          transition={{ duration: 0.45 }}
          className={`relative shrink-0 rounded-full ${
            highlightKey === 'mana' ? 'ring-2 ring-[#e8c367] ring-offset-2 ring-offset-[#0b090e]' : ''
          }`}
        >
          <ManaParticlesVfx mana={mana} isDefeated={isDefeated} />
          <div className="relative z-[10] rounded-full w-[58px] h-[58px] flex flex-col items-center justify-center border-[2px] border-[#d4af37]">
            <span className="relative z-[12] text-[7px] font-cinzel font-bold tracking-[0.14em] text-[#efe0ff] leading-none">
              MANA
            </span>
            <motion.span
              key={mana}
              initial={{ scale: 1.25, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="relative z-[12] text-xl font-black font-mono tabular-nums text-[#faf6ff] leading-none mt-0.5"
            >
              {mana}
            </motion.span>
          </div>
        </motion.div>

        {/* Textured Stone & Brass Wing (NEVER opaque background over WebGL fire!) */}
        <div className="relative flex-1 min-w-0 max-w-[285px] overflow-visible">
          <div
            className={`absolute inset-0 overflow-hidden pointer-events-none ${
              isLeft ? 'lor-hud-wing-left' : 'lor-hud-wing-right'
            } bg-[#100d15] border border-[#c8a252]/70`}
          >
            <img
              src={ARENA_TEXTURES.arenaTable}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
            />
          </div>

          <ResourceWingWebGLVfx ct={ctMod} prim={primordial} runes={runes} sanity={sanity} />

          <div className="relative z-[6] grid grid-cols-4 divide-x divide-[#c8a252]/30">
            {wingStats.map((st) => {
              const isHighlighted = highlightKey === st.key;
              return (
                <div
                  key={st.key}
                  data-tutorial-target={dataTargetPrefix ? `${dataTargetPrefix}-${st.key}` : undefined}
                  className={`relative flex flex-col items-center justify-center px-1.5 py-2 transition-all duration-200 ${
                    isHighlighted ? 'ring-1 ring-inset ring-[#e8c367]' : ''
                  }`}
                >
                  <span
                    className={`relative z-10 text-[8.5px] font-cinzel font-bold tracking-[0.08em] leading-none lor-stat-text-outline ${st.labelCls}`}
                  >
                    {st.label}
                  </span>
                  <motion.span
                    key={st.value}
                    initial={{ y: -3, opacity: 0.5 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.2 }}
                    className={`relative z-10 mt-1 text-base font-black font-mono tabular-nums leading-none lor-stat-text-outline ${st.valueCls}`}
                  >
                    {st.value}
                  </motion.span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div className="relative w-[332px] h-[86px] shrink-0 overflow-visible">
        <div className="origin-top-left scale-[0.75]">{innerHud}</div>
      </div>
    );
  }

  return innerHud;
};

/* ============================================================================
 * PROGRESSIVE TEXT BEATS
 * ============================================================================ */
const ProgressiveBeats: React.FC<{
  text: string;
  resetKey: string;
  highlight?: string;
}> = ({ text, resetKey, highlight }) => {
  const beats = useMemo(
    () =>
      text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    [text]
  );

  const [revealedCount, setRevealedCount] = useState(1);

  useEffect(() => {
    setRevealedCount(1);
    if (beats.length <= 1) return;
    const interval = window.setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= beats.length) {
          window.clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 1150);
    return () => window.clearInterval(interval);
  }, [resetKey, beats.length]);

  const allShown = revealedCount >= beats.length;

  return (
    <div
      className="space-y-2.5 cursor-pointer"
      onClick={() => {
        if (!allShown) setRevealedCount(beats.length);
      }}
      title={!allShown ? 'Clique para mostrar tudo imediatamente' : undefined}
    >
      <AnimatePresence mode="sync">
        {beats.slice(0, revealedCount).map((line, i) => (
          <motion.p
            key={`${resetKey}_beat_${i}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="text-sm sm:text-[15px] font-lore text-[#ede3d2] leading-relaxed"
          >
            {line}
          </motion.p>
        ))}
      </AnimatePresence>

      {!allShown && (
        <button
          type="button"
          onClick={() => setRevealedCount(beats.length)}
          className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#c8a252] hover:text-[#e8c367] cursor-pointer"
        >
          Mostrar restante ({revealedCount}/{beats.length})
        </button>
      )}

      {allShown && highlight && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-2 px-3.5 py-2.5 rounded bg-[#18131f] border border-[#c8a252]/40 text-xs sm:text-[13px] font-lore text-[#e8c367]"
        >
          {highlight}
        </motion.div>
      )}
    </div>
  );
};

/* ============================================================================
 * PURE MODERNO CARD TILE (No duplicated CT/Ataque/Vida overlays)
 * ============================================================================ */
const CleanCardTile: React.FC<{
  card: CardData;
  onClick?: () => void;
  className?: string;
  highlighted?: boolean;
  dimmed?: boolean;
  title?: string;
}> = ({ card, onClick, className = 'w-28', highlighted = false, dimmed = false, title }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title || card.name}
      className={`relative aspect-[704/987] rounded-md overflow-hidden bg-[#0e0b13] border transition-transform duration-200 cursor-pointer shrink-0 ${
        highlighted
          ? 'border-[#e8c367] ring-2 ring-[#e8c367]/85 shadow-[0_0_22px_rgba(232,195,103,0.55)]'
          : 'border-[#c8a252]/40 hover:border-[#e8c367]'
      } ${dimmed ? 'opacity-50' : ''} ${className}`}
    >
      <img
        src={card.imageUrl || CARD_BACK_URL}
        alt={card.name}
        referrerPolicy="no-referrer"
        className="w-full h-full object-fill block select-none pointer-events-none"
      />
    </button>
  );
};

/* ============================================================================
 * AAA STUDIO SPOTLIGHT COACH-MARK OVERLAY (Blurred Backdrop + Cutout + SVG Arrow)
 * ============================================================================ */
interface SpotlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cw: number;
  ch: number;
}

const TutorialCoachOverlay: React.FC<{
  containerRef: React.RefObject<HTMLDivElement | null>;
  stepIndex: number;
  totalSteps: number;
  stepSpec: DuelStepSpec;
  stepText: EditableDuelStepText;
  onNext: () => void;
  disabled?: boolean;
  measureVersion: string;
}> = ({
  containerRef,
  stepIndex,
  totalSteps,
  stepSpec,
  stepText,
  onNext,
  disabled = false,
  measureVersion,
}) => {
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [measuredBoxH, setMeasuredBoxH] = useState(146);

  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      if (!container) return;
      const cBox = container.getBoundingClientRect();
      const targetEl = container.querySelector(
        `[data-tutorial-target="${stepSpec.targetId}"]`
      ) as HTMLElement | null;

      if (boxRef.current) {
        const bH = boxRef.current.getBoundingClientRect().height;
        if (bH > 60) setMeasuredBoxH(Math.ceil(bH));
      }

      if (!targetEl) {
        setRect(null);
        return;
      }

      const tBox = targetEl.getBoundingClientRect();
      if (tBox.width < 4 && tBox.height < 4) {
        setRect(null);
        return;
      }
      const pad = 6;
      const x = Math.max(4, tBox.left - cBox.left - pad);
      const y = Math.max(4, tBox.top - cBox.top - pad);
      const maxW = Math.max(24, cBox.width - x - 4);
      const maxH = Math.max(24, cBox.height - y - 4);
      const w = Math.min(maxW, tBox.width + pad * 2);
      const h = Math.min(maxH, tBox.height + pad * 2);

      setRect({ x, y, w, h, cw: cBox.width, ch: cBox.height });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    const t1 = window.setTimeout(measure, 100);
    const t2 = window.setTimeout(measure, 320);
    const t3 = window.setTimeout(measure, 580);
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('resize', measure);
    };
  }, [containerRef, stepSpec.targetId, stepIndex, measureVersion]);

  if (disabled) return null;

  // Compact box dimensions + strict collision-free placement solver (ZERO overlap with target!)
  const boxW = rect ? Math.min(292, Math.max(246, rect.cw - 24)) : 292;
  const boxH = Math.max(118, Math.min(220, measuredBoxH));
  const margin = 12;
  const gap = 22;

  let boxX = 20;
  let boxY = 20;
  let startX = 0;
  let startY = 0;
  let endX = 0;
  let endY = 0;

  if (rect) {
    const tCenterX = rect.x + rect.w / 2;
    const tCenterY = rect.y + rect.h / 2;
    const clampX = (x: number) => Math.max(margin, Math.min(rect.cw - boxW - margin, x));
    const clampY = (y: number) => Math.max(margin, Math.min(rect.ch - boxH - margin, y));

    const overlapsTarget = (x: number, y: number, padSafety = 14) => {
      const aL = x;
      const aR = x + boxW;
      const aT = y;
      const aB = y + boxH;
      const bL = rect.x - padSafety;
      const bR = rect.x + rect.w + padSafety;
      const bT = rect.y - padSafety;
      const bB = rect.y + rect.h + padSafety;
      return !(aR <= bL || aL >= bR || aB <= bT || aT >= bB);
    };

    // Candidate placements ordered for clean sightlines (sides first for field/center elements, above for bottom hand)
    const isBottomBand = tCenterY > rect.ch * 0.72;
    const isTopBand = tCenterY < rect.ch * 0.25;

    interface Candidate {
      x: number;
      y: number;
      side: 'right' | 'left' | 'above' | 'below' | 'corner';
    }

    const candidates: Candidate[] = isBottomBand
      ? [
          { x: clampX(tCenterX - boxW / 2), y: clampY(rect.y - boxH - gap), side: 'above' },
          { x: clampX(rect.x + rect.w + gap), y: clampY(tCenterY - boxH / 2), side: 'right' },
          { x: clampX(rect.x - boxW - gap), y: clampY(tCenterY - boxH / 2), side: 'left' },
          { x: clampX(rect.cw - boxW - margin), y: margin + 8, side: 'corner' },
          { x: margin, y: margin + 8, side: 'corner' },
        ]
      : isTopBand
      ? [
          { x: clampX(rect.x + rect.w + gap), y: clampY(tCenterY - boxH / 2), side: 'right' },
          { x: clampX(rect.x - boxW - gap), y: clampY(tCenterY - boxH / 2), side: 'left' },
          { x: clampX(tCenterX - boxW / 2), y: clampY(rect.y + rect.h + gap), side: 'below' },
          { x: clampX(rect.cw - boxW - margin), y: clampY(rect.ch - boxH - margin), side: 'corner' },
          { x: margin, y: clampY(rect.ch - boxH - margin), side: 'corner' },
        ]
      : [
          // Middle/field cards (e.g., Estrategista Mahina, Viorie, Vlad, Rurin): prefer right/left side first so NEVER covers card!
          { x: clampX(rect.x + rect.w + gap), y: clampY(tCenterY - boxH / 2), side: 'right' },
          { x: clampX(rect.x - boxW - gap), y: clampY(tCenterY - boxH / 2), side: 'left' },
          { x: clampX(tCenterX - boxW / 2), y: clampY(rect.y - boxH - gap), side: 'above' },
          { x: clampX(tCenterX - boxW / 2), y: clampY(rect.y + rect.h + gap), side: 'below' },
          { x: clampX(rect.cw - boxW - margin), y: margin + 8, side: 'corner' },
          { x: margin, y: margin + 8, side: 'corner' },
        ];

    const picked =
      candidates.find((c) => !overlapsTarget(c.x, c.y, 14)) ||
      candidates.find((c) => !overlapsTarget(c.x, c.y, 4)) ||
      candidates[candidates.length - 1];

    boxX = picked.x;
    boxY = picked.y;

    // Connect arrow cleanly from the nearest edge of the Coach-Mark box to the nearest edge of the target
    const bCenterX = boxX + boxW / 2;
    const bCenterY = boxY + boxH / 2;
    const dx = tCenterX - bCenterX;
    const dy = tCenterY - bCenterY;

    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx > 0) {
        // Target is to the RIGHT of box
        startX = boxX + boxW;
        startY = Math.max(boxY + 18, Math.min(boxY + boxH - 18, tCenterY));
        endX = rect.x - 4;
        endY = tCenterY;
      } else {
        // Target is to the LEFT of box
        startX = boxX;
        startY = Math.max(boxY + 18, Math.min(boxY + boxH - 18, tCenterY));
        endX = rect.x + rect.w + 4;
        endY = tCenterY;
      }
    } else if (dy > 0) {
      // Target is BELOW box
      startX = Math.max(boxX + 24, Math.min(boxX + boxW - 24, tCenterX));
      startY = boxY + boxH;
      endX = tCenterX;
      endY = rect.y - 4;
    } else {
      // Target is ABOVE box
      startX = Math.max(boxX + 24, Math.min(boxX + boxW - 24, tCenterX));
      startY = boxY;
      endX = tCenterX;
      endY = rect.y + rect.h + 4;
    }
  }

  const ctrlX = (startX + endX) / 2 + (Math.abs(startX - endX) < 22 ? 18 : 0);
  const ctrlY = (startY + endY) / 2 - (Math.abs(startY - endY) < 22 ? 18 : 0);

  return (
    <div className="absolute inset-0 z-40 pointer-events-none overflow-hidden">
      {/* Crisp Golden Spotlight Frame + Curved Golden Arrow — ZERO background blur! */}
      {rect && (
        <>
          <div
            style={{
              left: `${rect.x}px`,
              top: `${rect.y}px`,
              width: `${rect.w}px`,
              height: `${rect.h}px`,
            }}
            className="absolute rounded-md border-2 border-[#e8c367] shadow-[0_0_24px_rgba(232,195,103,0.72),inset_0_0_12px_rgba(232,195,103,0.22)] pointer-events-none transition-all duration-200"
          />

          <svg className="absolute inset-0 w-full h-full pointer-events-none z-[45]">
            <defs>
              <marker
                id="ld-coach-arrowhead"
                viewBox="0 0 12 12"
                refX="9"
                refY="6"
                markerWidth="8"
                markerHeight="8"
                orient="auto-start-reverse"
              >
                <path d="M 1 1 L 11 6 L 1 11 z" fill="#e8c367" />
              </marker>
            </defs>
            <motion.path
              key={`coach_arrow_${stepIndex}_${stepSpec.targetId}`}
              d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
              stroke="#e8c367"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              markerEnd="url(#ld-coach-arrowhead)"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              style={{ filter: 'drop-shadow(0 0 6px rgba(232,195,103,0.85))' }}
            />
          </svg>
        </>
      )}

      {/* Compact Non-Overlapping Coach-Mark Dialog Window */}
      <AnimatePresence mode="wait">
        <motion.div
          ref={boxRef}
          key={`coach_box_${stepIndex}`}
          initial={{ opacity: 0, y: 6, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.2 }}
          style={
            rect
              ? { left: `${boxX}px`, top: `${boxY}px`, width: `${boxW}px` }
              : {
                  left: '50%',
                  top: '18%',
                  width: `${boxW}px`,
                  marginLeft: `-${boxW / 2}px`,
                }
          }
          className="absolute z-[48] pointer-events-auto bg-[#14101c] border-2 border-[#e8c367] p-3 shadow-[0_14px_38px_rgba(0,0,0,0.92)] space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-[9px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
            <span className="truncate">{stepText.tag}</span>
            <span className="font-mono tabular-nums text-[#b7aa92] shrink-0">
              {stepIndex + 1}/{totalSteps}
            </span>
          </div>

          <h4 className="font-cinzel font-black text-xs sm:text-[13px] text-[#f5ecda] leading-snug">
            {stepText.title}
          </h4>

          <p className="text-[11px] sm:text-xs font-lore text-[#efe5d2] leading-relaxed">
            {stepText.body}
          </p>

          <div className="pt-1.5 border-t border-[#c8a252]/25 flex items-center justify-between gap-2">
            {stepSpec.kind === 'explain' ? (
              <>
                <span className="text-[10px] font-lore text-[#cfc3ab] leading-tight">
                  {stepText.goal}
                </span>
                <button
                  type="button"
                  onClick={onNext}
                  className="ld-forged-cta px-3 py-1 text-[11px] font-cinzel font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Próximo <ChevronRight size={13} />
                </button>
              </>
            ) : (
              <div className="w-full flex items-center gap-1.5 text-[11px] font-cinzel font-bold text-[#e8c367] leading-tight">
                <ChevronRight size={13} className="shrink-0" />
                <span>{stepText.goal}</span>
              </div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
 * MAIN COMPONENT
 * ============================================================================ */
export const GuidedTutorialMatchModal: React.FC<GuidedTutorialMatchModalProps> = ({
  isOpen,
  onClose,
  allCards: propCards,
  archetypes: propArchetypes,
  isAdmin = false,
}) => {
  const liveCards = useMemo(
    () => (propCards && propCards.length > 0 ? propCards : staticCards),
    [propCards]
  );

  const archetypes = useMemo(
    () => (propArchetypes && propArchetypes.length > 0 ? propArchetypes : staticArchetypes),
    [propArchetypes]
  );

  const [manualData, setManualData] = useState<GameManualData>(defaultManualData);
  const [textOverrides, setTextOverrides] = useState<TutorialTextOverrides>(() => {
    return readBrowserCache<TutorialTextOverrides>(TUTORIAL_TEXTS_CACHE_KEY) || {};
  });

  const [mode, setMode] = useState<'chapters' | 'lessons' | 'duel' | 'deck_duel'>('chapters');
  const [activeDeckDuelId, setActiveDeckDuelId] = useState<DeckDuelId>('o_escolhido');
  const [editingDeckDuelId, setEditingDeckDuelId] = useState<DeckDuelId | null>(null);
  const [savingDeckDuel, setSavingDeckDuel] = useState(false);
  const [deckDuelEditorFeedback, setDeckDuelEditorFeedback] = useState<string | null>(null);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [chapter1Completed, setChapter1Completed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem(TUTORIAL_COMPLETED_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Interactive Lesson Local States
  const [heroDemoTab, setHeroDemoTab] = useState<'same' | 'synergy' | 'condition' | 'field'>('same');
  const [equipTargetSide, setEquipTargetSide] = useState<'ally' | 'enemy'>('ally');
  const [effectDemoMode, setEffectDemoMode] = useState<'continuous' | 'anytime'>('continuous');
  const [combatantActiveIdx, setCombatantActiveIdx] = useState<0 | 1>(0);
  const [tokenZoneTarget, setTokenZoneTarget] = useState<'combatant' | 'effect'>('combatant');
  const [anatomyPart, setAnatomyPart] = useState<'ct' | 'attack' | 'life' | 'archetype' | 'effect'>('ct');
  const [anatomyAutoPlay, setAnatomyAutoPlay] = useState(true);
  const [deckDemoTab, setDeckDemoTab] = useState<'insanis' | 'macroverso'>('insanis');
  const [fieldFocusZone, setFieldFocusZone] = useState<
    'combatant' | 'effect' | 'deadZone' | 'statsLeft' | 'mainDeck' | 'heroDeck' | 'statsRight' | 'erasedZone'
  >('combatant');
  const [fieldAutoPlay, setFieldAutoPlay] = useState(true);
  const [chainScenario, setChainScenario] = useState<1 | 2>(1);
  const [chainStep, setChainStep] = useState(0);
  const [resourceFocus, setResourceFocus] = useState<'life' | 'mana' | 'ct' | 'prim' | 'runes' | 'sanity'>('life');

  // Duel States
  const duelContainerRef = useRef<HTMLDivElement | null>(null);
  const [duelStepIndex, setDuelStepIndex] = useState(0);
  const [duelFinished, setDuelFinished] = useState(false);
  const [board, setBoard] = useState<DuelBoardState>(() => createInitialDuelState(liveCards));
  const [mulliganAnimating, setMulliganAnimating] = useState(false);
  const [diceRolling, setDiceRolling] = useState(false);
  const [impactBanner, setImpactBanner] = useState<string | null>(null);
  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [deckSearchOpen, setDeckSearchOpen] = useState(false);
  const [actionLocked, setActionLocked] = useState(false);
  const [duelMusicMuted, setDuelMusicMuted] = useState(false);
  const [flyingCards, setFlyingCards] = useState<
    Array<{
      id: string;
      card: CardData | null;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      purple?: boolean;
      faceDown?: boolean;
      durationMs: number;
    }>
  >([]);
  const [combatStrike, setCombatStrike] = useState<{
    id: string;
    card: CardData;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    dmgText: string;
    counterDmgText?: string;
    lumenReduced?: boolean;
    isDirect?: boolean;
  } | null>(null);
  const [heroCinematic, setHeroCinematic] = useState<{
    card: CardData;
    bonusText: string;
  } | null>(null);
  const [inspectedCard, setInspectedCard] = useState<CardData | null>(null);
  const [inspectedZoneModal, setInspectedZoneModal] = useState<{
    title: string;
    cards: CardData[];
  } | null>(null);

  // Admin Editor States
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<'slides' | 'duel'>('slides');
  const [editorTargetKey, setEditorTargetKey] = useState<string>('welcome');
  const [draftSlide, setDraftSlide] = useState<EditableSlideText>({
    title: '',
    subtitle: '',
    body: '',
    highlight: '',
  });
  const [draftDuelStep, setDraftDuelStep] = useState<EditableDuelStepText>({
    tag: '',
    title: '',
    body: '',
    goal: '',
  });
  const [savingEditor, setSavingEditor] = useState(false);
  const [editorFeedback, setEditorFeedback] = useState<string | null>(null);

  // Sync Manual from Firestore
  useEffect(() => {
    if (!isOpen) return;
    const unsub = onSnapshot(
      doc(db, 'homeSettings', 'gameManual'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<GameManualData>;
          setManualData((prev) => ({
            ...prev,
            ...data,
            cartas: { ...prev.cartas, ...(data.cartas || {}) },
          }));
        }
      },
      () => {}
    );
    return () => unsub();
  }, [isOpen]);

  // Sync Admin Tutorial Text Overrides
  useEffect(() => {
    if (!isOpen) return;
    const unsub = onSnapshot(
      doc(db, 'homeSettings', 'guidedTutorialTexts'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as TutorialTextOverrides;
          setTextOverrides(data);
          writeBrowserCache(TUTORIAL_TEXTS_CACHE_KEY, data);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [isOpen]);

  const currentLessonKey = LESSON_ORDER[lessonIndex];

  // Auto-cycle interactive demonstrations
  useEffect(() => {
    if (!isOpen || mode !== 'lessons') return;

    if (currentLessonKey === 'card_structure' && anatomyAutoPlay) {
      const order: ('ct' | 'attack' | 'life' | 'archetype' | 'effect')[] = [
        'ct',
        'attack',
        'life',
        'archetype',
        'effect',
      ];
      const timer = window.setInterval(() => {
        setAnatomyPart((prev) => order[(order.indexOf(prev) + 1) % order.length]);
      }, 3400);
      return () => window.clearInterval(timer);
    }

    if (currentLessonKey === 'field_structure' && fieldAutoPlay) {
      const order: (
        | 'combatant'
        | 'effect'
        | 'deadZone'
        | 'statsLeft'
        | 'mainDeck'
        | 'heroDeck'
        | 'statsRight'
        | 'erasedZone'
      )[] = [
        'combatant',
        'effect',
        'deadZone',
        'statsLeft',
        'mainDeck',
        'heroDeck',
        'statsRight',
        'erasedZone',
      ];
      const timer = window.setInterval(() => {
        setFieldFocusZone((prev) => order[(order.indexOf(prev) + 1) % order.length]);
      }, 3600);
      return () => window.clearInterval(timer);
    }

    if (currentLessonKey === 'tokens') {
      const timer = window.setInterval(() => {
        setTokenZoneTarget((prev) => (prev === 'combatant' ? 'effect' : 'combatant'));
      }, 3000);
      return () => window.clearInterval(timer);
    }

    if (currentLessonKey === 'equipments') {
      const timer = window.setInterval(() => {
        setEquipTargetSide((prev) => (prev === 'ally' ? 'enemy' : 'ally'));
      }, 4000);
      return () => window.clearInterval(timer);
    }

    return undefined;
  }, [isOpen, mode, currentLessonKey, anatomyAutoPlay, fieldAutoPlay]);

  // Auto-step Chain Simulator
  useEffect(() => {
    if (!isOpen || mode !== 'lessons' || currentLessonKey !== 'chains') return;
    setChainStep(1);
    const maxStep = chainScenario === 1 ? 3 : 4;
    const timer = window.setInterval(() => {
      setChainStep((prev) => {
        if (prev >= maxStep) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isOpen, mode, currentLessonKey, chainScenario]);

  // Guided Duel Background Music: "The Chosen" first -> switches to "Heir of Chaos" when Estrategista Mahina enters until duel ends
  const hasMahinaEntered =
    Boolean(heroCinematic) ||
    duelStepIndex >= 16 ||
    board.playerFront.some(
      (slot) => slot && normalizeName(slot.card.name).includes('estrategista mahina')
    );

  useEffect(() => {
    if (!isOpen || mode !== 'duel' || duelFinished) {
      stopDuelBackgroundMusic();
      return;
    }
    const trackId = hasMahinaEntered ? DUEL_TRACK_MAHINA_ID : DUEL_TRACK_SALAZAR_ID;
    setDuelBackgroundMusic(trackId, duelMusicMuted);
  }, [isOpen, mode, duelFinished, hasMahinaEntered, duelMusicMuted]);

  useEffect(() => {
    if (duelFinished) {
      setChapter1Completed(true);
    }
  }, [duelFinished]);

  useEffect(() => {
    return () => {
      stopDuelBackgroundMusic();
    };
  }, []);

  const defaultSlides = useMemo(() => getDefaultSlides(manualData), [manualData]);

  const getSlideText = useCallback(
    (key: LessonKey): EditableSlideText => {
      const base = defaultSlides[key];
      const ov = textOverrides.slides?.[key];
      return {
        title: ov?.title || base.title,
        subtitle: ov?.subtitle || base.subtitle,
        body: ov?.body || base.body,
        highlight: ov?.highlight || base.highlight,
      };
    },
    [defaultSlides, textOverrides]
  );

  const getDuelStepText = useCallback(
    (idx: number): EditableDuelStepText => {
      const base = DEFAULT_DUEL_STEPS[idx] || DEFAULT_DUEL_STEPS[0];
      const ov = textOverrides.duelSteps?.[String(idx)];
      return {
        tag: ov?.tag || base.tag,
        title: ov?.title || base.title,
        body: ov?.body || base.body,
        goal: ov?.goal || base.goal,
      };
    },
    [textOverrides]
  );

  const triggerBanner = useCallback((msg: string) => {
    setImpactBanner(msg);
    window.setTimeout(() => {
      setImpactBanner((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const getDuelPoint = useCallback((key: string): { x: number; y: number } => {
    const container = duelContainerRef.current;
    if (!container) return { x: 320, y: 240 };
    const cBox = container.getBoundingClientRect();
    const el =
      (container.querySelector(`[data-tutorial-slot="${key}"]`) as HTMLElement | null) ||
      (container.querySelector(`[data-tutorial-target="${key}"]`) as HTMLElement | null);
    if (!el) {
      return { x: cBox.width / 2, y: cBox.height / 2 };
    }
    const r = el.getBoundingClientRect();
    if (r.width < 4 && r.height < 4) {
      return key.startsWith('bot-')
        ? { x: cBox.width - 72, y: 74 }
        : { x: cBox.width - 72, y: cBox.height - 130 };
    }
    return {
      x: r.left - cBox.left + r.width / 2,
      y: r.top - cBox.top + r.height / 2,
    };
  }, []);

  const flyCard = useCallback(
    (
      card: CardData | null,
      fromKey: string,
      toKey: string,
      opts?: { purple?: boolean; faceDown?: boolean; durationMs?: number }
    ) => {
      const from = getDuelPoint(fromKey);
      const to = getDuelPoint(toKey);
      const durationMs = opts?.durationMs ?? 480;
      const id = `fly_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setFlyingCards((prev) => [
        ...prev,
        {
          id,
          card,
          fromX: from.x,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          purple: opts?.purple,
          faceDown: opts?.faceDown,
          durationMs,
        },
      ]);
      window.setTimeout(() => {
        setFlyingCards((prev) => prev.filter((item) => item.id !== id));
      }, durationMs + 110);
    },
    [getDuelPoint]
  );

  const triggerCombatStrike = useCallback(
    (
      card: CardData,
      fromKey: string,
      toKey: string,
      dmgText: string,
      onImpact: () => void,
      onDone: () => void,
      isDirect = false,
      counterDmgText?: string,
      lumenReduced = false
    ) => {
      const from = getDuelPoint(fromKey);
      const to = getDuelPoint(toKey);
      const id = `strike_${Date.now()}`;
      setActionLocked(true);
      setCombatStrike({
        id,
        card,
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        dmgText,
        counterDmgText,
        lumenReduced,
        isDirect,
      });
      window.setTimeout(() => {
        onImpact();
      }, 340);
      window.setTimeout(() => {
        setCombatStrike(null);
        setActionLocked(false);
        onDone();
      }, 860);
    },
    [getDuelPoint]
  );

  const resetDuel = useCallback(() => {
    setBoard(createInitialDuelState(liveCards));
    setDuelStepIndex(0);
    setDuelFinished(false);
    setImpactBanner(null);
    setMulliganAnimating(false);
    setDiceRolling(false);
    setSelectedAttackerUid(null);
    setDeckSearchOpen(false);
    setActionLocked(false);
    setFlyingCards([]);
    setCombatStrike(null);
    setHeroCinematic(null);
  }, [liveCards]);

  useEffect(() => {
    if (isOpen) {
      setBoard(createInitialDuelState(liveCards));
      setDuelStepIndex(0);
      setDuelFinished(false);
      setSelectedAttackerUid(null);
      setDeckSearchOpen(false);
      setActionLocked(false);
      setFlyingCards([]);
      setCombatStrike(null);
      setHeroCinematic(null);
    }
  }, [isOpen, liveCards]);

  // Showcase Cards (STRICT Pure Moderno frame, NO skins, NO AA)
  const showcaseCards = useMemo(() => {
    const pick = (name: string, type?: CardData['type']) =>
      findPureModernCardByName(liveCards, name, type);

    // Von Linden: prefer any Hero with "von linden" in liveCards, fallback to Till Von Linden
    const vonLindenHero =
      liveCards.find(
        (c) =>
          normalizeName(c.name).includes('von linden') &&
          c.type === 'Herói' &&
          !c.isVariation &&
          !isAlternateArtOrSkinLabel(c.variationType, c.rarity)
      ) || null;

    return {
      mahinaEquilibrio: pick('Equilíbrio Imperfeito Mahina', 'Herói'),
      mahinaHerdeiro: pick('Mahina - O Herdeiro de Lúmeni', 'Herói'),
      mahinaEstrategista: pick('Estrategista Mahina', 'Herói'),
      asmoniousHero: pick('Asmonious - O Corruptor', 'Herói'),
      ottoHero: pick('Otto - Arauto da Corrupção', 'Herói'),
      vonLinden: vonLindenHero
        ? resolvePureModernCard(vonLindenHero, liveCards)
        : pick('Till Von Linden'),
      selenaInverso: pick('Selena - Macroverso Inverso', 'Herói'),
      cristalEquilibrio: pick('Cristal do Equilíbrio', 'Equipamento'),
      zonaCaotica: pick('Zona Caótica', 'Equipamento'),
      cenarioLumen: pick('Cenário Lúmen', 'Efeito'),
      selamentoVerdadeiro: pick('Selamento Verdadeiro', 'Efeito'),
      ferias: pick('Férias', 'Efeito'),
      mestreManipulador: pick('Mestre Manipulador', 'Efeito'),
      sacrificioMaior: pick('Sacrificio Maior', 'Efeito'),
      coroaLumeni: pick('Coroa Lúmeni', 'Efeito'),
      eizen: pick('Eizen', 'Combatente'),
      viorie: pick('Viorie', 'Combatente'),
      tres: pick('Três', 'Combatente'),
      grandeSabio: pick('Grande Sábio', 'Combatente'),
      nalime: pick('Nalime Lorde da Luxúria', 'Combatente'),
      vlad: pick('Vlad Lorde da Guerra', 'Combatente'),
      jimHero: pick('Jim - O Senhor do Macroverso', 'Herói'),
      jimGuerreiro: pick('Jim - Guerreiro', 'Combatente'),
      jimMago: pick('Jim - Mago', 'Combatente'),
      crueldade: pick('Crueldade', 'Equipamento'),
      jenos1: pick('Jenos Senhor do Macroverso', 'Herói'),
      jenos2: pick('Jenos Corrompido', 'Herói'),
      jenos3: pick('Jenos Destinado', 'Herói'),
      jenos4: pick('Jenos Senhor da Guerra', 'Herói'),
      jenos5: pick('Jenos Caído', 'Herói'),
      toaDestinada: pick('Toa Destinada', 'Combatente'),
      corteMacroversal: pick('Corte Macroversal', 'Efeito'),
    };
  }, [liveCards]);

  // Live Animated Resource Demo Values
  const resourceDemoHud = useMemo(() => {
    switch (resourceFocus) {
      case 'life':
        return {
          life: 14,
          mana: 12,
          ctMod: 0,
          primordial: 0,
          runes: 0,
          sanity: 100,
          title: 'Vida (Inicia em 20)',
          desc: 'Ataques diretos ou efeitos reduzem sua Vida. Se chegar a 0, você perde o duelo (salvo efeitos que impeçam a derrota). Pode ultrapassar 20 com cura.',
        };
      case 'mana':
        return {
          life: 20,
          mana: 7,
          ctMod: 0,
          primordial: 0,
          runes: 0,
          sanity: 100,
          title: 'Mana (12 por Rodada)',
          desc: 'Renova automaticamente para 12 no início de cada rodada. Usada para pagar o CT de Combatentes, Equipamentos, Efeitos e reações. Pode passar de 12 com bônus.',
        };
      case 'ct':
        return {
          life: 20,
          mana: 12,
          ctMod: -3,
          primordial: 0,
          runes: 0,
          sanity: 100,
          title: 'Redução de CT',
          desc: 'Mostra efeitos que reduzem ou aumentam o custo das suas cartas: valores negativos barateiam suas jogadas e combos; valores positivos encarecem o CT.',
        };
      case 'prim':
        return {
          life: 20,
          mana: 12,
          ctMod: 0,
          primordial: 3,
          runes: 0,
          sanity: 100,
          title: 'Dano Primordial',
          desc: 'Aplica-se a todas as cartas do oponente (Deck, mão e Zonas). Ao ser invocado, o Combatente ou Herói já entra com a Vida reduzida; se zerar, vai direto à Zona Morta sem ativar efeitos.',
        };
      case 'runes':
        return {
          life: 20,
          mana: 12,
          ctMod: 0,
          primordial: 0,
          runes: 5,
          sanity: 100,
          title: 'Runas',
          desc: 'Marcadores gerados por cartas e pelo Arquétipo Cósmico. Você acumula e gasta Runas para negar efeitos, invocar aliados ou potencializar cartas.',
        };
      case 'sanity':
        return {
          life: 20,
          mana: 12,
          ctMod: 0,
          primordial: 0,
          runes: 0,
          sanity: 40,
          title: 'Sanidade (Prevista para 2027)',
          desc: 'Marcador reservado para a expansão prevista para 2027, trazendo novas mecânicas de colapso mental ao jogo. Nas partidas atuais, permanece em 100.',
        };
    }
  }, [resourceFocus]);

  // ============================================================================
  // EXACT 44-STEP ATOMIC GUIDED DUEL ENGINE (Mahina vs Asmonious · 4 Rounds to 0 HP)
  // ============================================================================
  const handleAdvanceExplainStep = () => {
    if (actionLocked || heroCinematic || combatStrike) return;
    const spec = DEFAULT_DUEL_STEPS[duelStepIndex];
    if (!spec || spec.kind !== 'explain') return;

    // Step 7 -> 8: After explicit Turn Draw (Três), Asmonious flies Vlad Lorde da Guerra onto bot-front-1!
    if (duelStepIndex === 7) {
      const vladCard = findPureModernCardByName(liveCards, 'Vlad Lorde da Guerra', 'Combatente');
      const vladInst = makeInstance(vladCard, 'bot_vlad');
      setActionLocked(true);
      flyCard(vladCard, 'bot-hand', 'bot-front-1', { durationMs: 480 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[1] = vladInst;
          return {
            ...prev,
            botMana: Math.max(0, prev.botMana - 5),
            botRunes: prev.botRunes + 1,
            botHandCount: Math.max(0, prev.botHandCount - 1),
            botFront: nextBotFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(8);
      }, 420);
      return;
    }

    // Step 10 -> 11: Round 1 -> 2! AFTER round-start priority explanation, refresh Mana (12) and BOTH draw 1 card!
    if (duelStepIndex === 10) {
      const sabioCard = findPureModernCardByName(liveCards, 'Grande Sábio', 'Combatente');
      const sabioInst = makeInstance(sabioCard, 'drawn_sabio');
      setActionLocked(true);
      flyCard(sabioCard, 'player-deck', 'mulligan-hand', { durationMs: 460 });
      flyCard(null, 'bot-deck', 'bot-hand', { faceDown: true, durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          round: 2,
          turnOwner: 'player',
          playerMana: 12,
          botMana: 12,
          playerHand: [...prev.playerHand, sabioInst],
          playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
          botDeckCount: Math.max(0, prev.botDeckCount - 1),
          botHandCount: prev.botHandCount + 1,
        }));
        setActionLocked(false);
        setDuelStepIndex(11);
      }, 420);
      return;
    }

    // Step 16 -> 17: Passing turn after summoning Mahina -> FIRST both players draw 1 card BEFORE Bot plays!
    if (duelStepIndex === 16) {
      const arthemielCard = findPureModernCardByName(liveCards, 'Arthemiel', 'Combatente');
      const arthemielInst = makeInstance(arthemielCard, 'drawn_arthemiel');
      setActionLocked(true);
      flyCard(arthemielCard, 'player-deck', 'mulligan-hand', { durationMs: 460 });
      flyCard(null, 'bot-deck', 'bot-hand', { faceDown: true, durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          turnOwner: 'bot',
          playerHand: [...prev.playerHand, arthemielInst],
          playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
          botDeckCount: Math.max(0, prev.botDeckCount - 1),
          botHandCount: prev.botHandCount + 1,
        }));
        setActionLocked(false);
        setDuelStepIndex(17);
      }, 420);
      return;
    }

    // Step 17 -> 18: After Turn Draw, Bot sacrifices Shub-Niggurath (flies to graveyard) & plays Noremim!
    if (duelStepIndex === 17) {
      const shubCard = board.botFront[0]?.card || null;
      const noremimCard = findPureModernCardByName(liveCards, 'Noremim Lorde da Maldade', 'Combatente');
      const noremimInst = makeInstance(noremimCard, 'bot_noremim_pending');
      noremimInst.pendingNegate = true;
      setActionLocked(true);
      if (shubCard) {
        flyCard(shubCard, 'bot-front-0', 'bot-graveyard', { durationMs: 420 });
      }
      window.setTimeout(() => {
        flyCard(noremimCard, 'bot-hand', 'bot-front-2', { durationMs: 480 });
      }, 150);
      window.setTimeout(() => {
        setBoard((prev) => {
          const removedShub = prev.botFront[0]?.card;
          const nextBotFront = [...prev.botFront];
          nextBotFront[0] = null;
          nextBotFront[2] = noremimInst;
          return {
            ...prev,
            botMana: Math.max(0, prev.botMana - 5),
            botHandCount: Math.max(0, prev.botHandCount - 1),
            botFront: nextBotFront,
            botGraveyard: removedShub ? [...prev.botGraveyard, removedShub] : prev.botGraveyard,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(18);
      }, 540);
      return;
    }

    // Step 20 -> 21: After negating Noremim, Bot flies Kron Lorde da Guerra onto bot-front-2!
    if (duelStepIndex === 20) {
      const kronCard = findPureModernCardByName(liveCards, 'Kron Lorde da Guerra', 'Combatente');
      const kronInst = makeInstance(kronCard, 'bot_kron_pending');
      kronInst.pendingNegate = true;
      setActionLocked(true);
      flyCard(kronCard, 'bot-hand', 'bot-front-2', { durationMs: 480 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[2] = kronInst;
          return {
            ...prev,
            botMana: Math.max(0, prev.botMana - 5),
            botHandCount: Math.max(0, prev.botHandCount - 1),
            botFront: nextBotFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(21);
      }, 420);
      return;
    }

    // Step 24 -> 25: Round 2 -> 3! AFTER round-start priority explanation, refresh Mana (12) and BOTH draw 1 card!
    if (duelStepIndex === 24) {
      const snowCard = findPureModernCardByName(liveCards, 'Snow', 'Combatente');
      const snowInst = makeInstance(snowCard, 'drawn_snow_r3');
      setActionLocked(true);
      flyCard(snowCard, 'player-deck', 'mulligan-hand', { durationMs: 460 });
      flyCard(null, 'bot-deck', 'bot-hand', { faceDown: true, durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          round: 3,
          turnOwner: 'player',
          playerMana: 12,
          botMana: 12,
          playerHand: [...prev.playerHand, snowInst],
          playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
          botDeckCount: Math.max(0, prev.botDeckCount - 1),
          botHandCount: prev.botHandCount + 1,
        }));
        setActionLocked(false);
        setDuelStepIndex(25);
      }, 420);
      return;
    }

    // Step 31 -> 32: Close the 2×D6 dice modal cleanly before direct attacks!
    if (duelStepIndex === 31) {
      setBoard((prev) => ({
        ...prev,
        diceResult: null,
      }));
      setDuelStepIndex(32);
      return;
    }

    // Step 35 -> 36: After Round 3 pass draw, Asmonious flies Rurin Lorde da Justiça onto bot-front-0!
    if (duelStepIndex === 35) {
      const rurinCard = findPureModernCardByName(liveCards, 'Rurin Lorde da Justiça', 'Combatente');
      const rurinInst = makeInstance(rurinCard, 'bot_rurin_r4');
      setActionLocked(true);
      flyCard(rurinCard, 'bot-hand', 'bot-front-0', { durationMs: 480 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[0] = rurinInst;
          return {
            ...prev,
            botMana: Math.max(0, prev.botMana - 5),
            botRunes: prev.botRunes + 1,
            botHandCount: Math.max(0, prev.botHandCount - 1),
            botFront: nextBotFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(36);
      }, 420);
      return;
    }

    // Step 37 -> 38: Round 3 -> 4! AFTER round-start priority explanation, refresh Mana (12), reset hasAttacked, BOTH draw 1!
    if (duelStepIndex === 37) {
      const drawnCard = findPureModernCardByName(liveCards, 'Aqua', 'Combatente');
      const drawnInst = makeInstance(drawnCard, 'drawn_aqua_r4');
      setActionLocked(true);
      flyCard(drawnCard, 'player-deck', 'mulligan-hand', { durationMs: 460 });
      flyCard(null, 'bot-deck', 'bot-hand', { faceDown: true, durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          round: 4,
          turnOwner: 'player',
          playerMana: 12,
          botMana: 12,
          playerHand: [...prev.playerHand, drawnInst],
          playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
          botDeckCount: Math.max(0, prev.botDeckCount - 1),
          botHandCount: prev.botHandCount + 1,
          playerFront: prev.playerFront.map((s) => (s ? { ...s, hasAttacked: false } : null)),
        }));
        setActionLocked(false);
        setDuelStepIndex(38);
      }, 420);
      return;
    }

    setDuelStepIndex((prev) => Math.min(DEFAULT_DUEL_STEPS.length - 1, prev + 1));
  };

  // Step 1: Mulligan (cards fly back to deck, then 5 fresh cards fly out to hand!)
  const handleMulligan = () => {
    if (duelStepIndex !== 1 || mulliganAnimating || actionLocked) return;
    setMulliganAnimating(true);
    flyCard(null, 'mulligan-hand', 'player-deck', { faceDown: true, durationMs: 360 });

    window.setTimeout(() => {
      const postMulliganCards = [
        findPureModernCardByName(liveCards, 'Viorie', 'Combatente'),
        findPureModernCardByName(liveCards, 'Alteração de Realidade', 'Efeito'),
        findPureModernCardByName(liveCards, 'Cristal do Equilíbrio', 'Equipamento'),
        findPureModernCardByName(liveCards, 'Férias', 'Efeito'),
        findPureModernCardByName(liveCards, 'Eizen', 'Combatente'),
      ];
      flyCard(postMulliganCards[0], 'player-deck', 'mulligan-hand', { durationMs: 360 });
      setBoard((prev) => ({
        ...prev,
        playerHand: postMulliganCards.map((c, i) => makeInstance(c, `mulligan_${i}`)),
        mulliganDone: true,
      }));
      setMulliganAnimating(false);
      setDuelStepIndex(2);
    }, 480);
  };

  // Pass Turn (Step 6: Round 1 Pass -> Draw 1st! Step 34: Round 3 Pass -> Draw 1st!)
  const handlePassTurn = () => {
    if (actionLocked) return;

    if (duelStepIndex === 6) {
      const tresCard = findPureModernCardByName(liveCards, 'Três', 'Combatente');
      const tresInst = makeInstance(tresCard, 'drawn_tres');
      setActionLocked(true);
      flyCard(tresCard, 'player-deck', 'mulligan-hand', { durationMs: 460 });
      flyCard(null, 'bot-deck', 'bot-hand', { faceDown: true, durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          turnOwner: 'bot',
          playerHand: [...prev.playerHand, tresInst],
          playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
          botDeckCount: Math.max(0, prev.botDeckCount - 1),
          botHandCount: prev.botHandCount + 1,
        }));
        setActionLocked(false);
        setDuelStepIndex(7);
      }, 420);
      return;
    }

    if (duelStepIndex === 34) {
      const karnCard = findPureModernCardByName(liveCards, 'Karn', 'Combatente');
      const karnInst = makeInstance(karnCard, 'drawn_karn_r3');
      setActionLocked(true);
      flyCard(karnCard, 'player-deck', 'mulligan-hand', { durationMs: 460 });
      flyCard(null, 'bot-deck', 'bot-hand', { faceDown: true, durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          turnOwner: 'bot',
          playerHand: [...prev.playerHand, karnInst],
          playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
          botDeckCount: Math.max(0, prev.botDeckCount - 1),
          botHandCount: prev.botHandCount + 1,
        }));
        setActionLocked(false);
        setDuelStepIndex(35);
      }, 420);
    }
  };

  // Step 14: Clicking Mestre Manipulador inside Viorie's 3-Card Deck Search Modal!
  const handlePickDeckSearchCard = (card: CardData) => {
    if (duelStepIndex !== 14 || actionLocked) return;
    if (!normalizeName(card.name).includes('mestre manipulador')) {
      setInspectedCard(card);
      return;
    }
    const mestreInst = makeInstance(card, 'searched_mestre');
    setActionLocked(true);
    flyCard(card, 'deck-search-mestre', 'mulligan-hand', { durationMs: 480, purple: true });
    setDeckSearchOpen(false);
    window.setTimeout(() => {
      setBoard((prev) => ({
        ...prev,
        playerHand: [...prev.playerHand, mestreInst],
        playerDeckCount: Math.max(0, prev.playerDeckCount - 1),
      }));
      triggerBanner('Mestre Manipulador adicionado à sua mão!');
      setActionLocked(false);
      setDuelStepIndex(15);
    }, 420);
  };

  const handlePlayHandCard = (inst: DuelCardInstance) => {
    if (actionLocked || heroCinematic || combatStrike) return;
    const name = normalizeName(inst.card.name);

    // Step 2: Viorie (CT 3, Cósmico -> +1 Runa) flies to player-front-0, then Bot flies Shub-Niggurath to bot-front-0!
    if (duelStepIndex === 2 && name === 'viorie') {
      const shubCard = findPureModernCardByName(liveCards, 'Shub-Niggurath', 'Combatente');
      const botReactCard = makeInstance(shubCard, 'bot_shub');
      setActionLocked(true);
      flyCard(inst.card, 'hand-viorie', 'player-front-0', { durationMs: 440 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextFront = [...prev.playerFront];
          nextFront[0] = inst;
          return {
            ...prev,
            playerMana: prev.playerMana - 3,
            playerRunes: prev.playerRunes + 1,
            playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
            playerFront: nextFront,
          };
        });
        flyCard(shubCard, 'bot-hand', 'bot-front-0', { durationMs: 460 });
      }, 390);
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[0] = botReactCard;
          return {
            ...prev,
            botMana: prev.botMana - 1,
            botRunes: prev.botRunes + 1,
            botHandCount: Math.max(0, prev.botHandCount - 1),
            botFront: nextBotFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(3);
      }, 840);
      return;
    }

    // Step 4: Alteração de Realidade (CT 6 -> permanent -3 CT) flies to Zona Morta!
    if (duelStepIndex === 4 && name.includes('alteracao de realidade')) {
      setActionLocked(true);
      flyCard(inst.card, 'hand-alteracao', 'player-graveyard', { durationMs: 480, purple: true });
      window.setTimeout(() => {
        setBoard((prev) => ({
          ...prev,
          playerMana: prev.playerMana - 6,
          playerCtMod: -3,
          playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
          playerGraveyard: [...prev.playerGraveyard, inst.card],
        }));
        setActionLocked(false);
        setDuelStepIndex(5);
      }, 420);
      return;
    }

    // Step 9: Cristal do Equilíbrio (CT 3 - 3 = 0) flies onto enemy bot-back-1, equipping Vlad! -> Step 10 (Round 1->2 Priority!)
    if (duelStepIndex === 9 && name.includes('cristal do equilibrio')) {
      setActionLocked(true);
      flyCard(inst.card, 'hand-cristal', 'bot-back-1', { durationMs: 520 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = prev.botFront.map((slot) => {
            if (slot && normalizeName(slot.card.name).includes('vlad')) {
              return {
                ...slot,
                currentAtk: slot.currentAtk + 3,
                currentHp: slot.currentHp + 3,
                maxHp: slot.maxHp + 3,
                archetypesLost: true,
                equippedCards: [...(slot.equippedCards || []), inst.card],
              };
            }
            return slot;
          });
          const nextBotBack = [...prev.botBack];
          nextBotBack[1] = inst;
          return {
            ...prev,
            playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
            botFront: nextBotFront,
            botBack: nextBotBack,
          };
        });
        triggerBanner('Cristal do Equilíbrio removeu os Arquétipos de Vlad (9/7)!');
        setActionLocked(false);
        setDuelStepIndex(10);
      }, 460);
      return;
    }

    // Step 15: Mestre Manipulador (CT 7 - 3 = 4 Mana) -> PURPLE ARCANE ENERGY HERO SUMMON CINEMATIC!
    if (duelStepIndex === 15 && name.includes('mestre manipulador')) {
      const estrategistaCard = findPureModernCardByName(liveCards, 'Estrategista Mahina', 'Herói');
      const estrategistaInst = makeInstance(estrategistaCard, 'hero_estrategista');
      estrategistaInst.currentAtk += 3;

      setActionLocked(true);
      flyCard(inst.card, 'hand-mestre', 'player-graveyard', { durationMs: 420, purple: true });
      setBoard((prev) => ({
        ...prev,
        playerMana: prev.playerMana - 4,
        playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
        playerGraveyard: [...prev.playerGraveyard, inst.card],
        playerHeroDeck: prev.playerHeroDeck.filter(
          (h) => normalizeName(h.name) !== normalizeName(estrategistaCard.name)
        ),
      }));

      // Trigger grand Purple Arcane Energy Hero Summon Cinematic!
      window.setTimeout(() => {
        setHeroCinematic({
          card: estrategistaCard,
          bonusText: '+3 de Ataque (6 / 10) · Invocação de Herói',
        });
      }, 240);

      // End cinematic and fly Mahina down into player-front-0!
      window.setTimeout(() => {
        setHeroCinematic(null);
        flyCard(estrategistaCard, 'round-indicator', 'player-front-0', {
          durationMs: 460,
          purple: true,
        });
      }, 2250);

      window.setTimeout(() => {
        setBoard((prev) => {
          const nextFront = [...prev.playerFront];
          nextFront[0] = estrategistaInst;
          return {
            ...prev,
            playerFront: nextFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(16);
      }, 2680);
      return;
    }

    // Step 22: Três (CT 3 - 3 = 0 Mana) flies to player-front-1!
    if (duelStepIndex === 22 && name === 'tres') {
      setActionLocked(true);
      flyCard(inst.card, 'hand-tres', 'player-front-1', { durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextFront = [...prev.playerFront];
          nextFront[1] = inst;
          return {
            ...prev,
            playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
            playerFront: nextFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(23);
      }, 410);
      return;
    }

    // Step 26: Grande Sábio (CT 8 - 3 = 5 Mana: 12 -> 7!) flies to player-front-2, then Bot flies Nalime to bot-front-2!
    if (duelStepIndex === 26 && name.includes('grande sabio')) {
      const nalimeCard = findPureModernCardByName(liveCards, 'Nalime Lorde da Luxúria', 'Combatente');
      const nalimeInst = makeInstance(nalimeCard, 'bot_nalime_pending');
      nalimeInst.pendingNegate = true;

      setActionLocked(true);
      flyCard(inst.card, 'hand-sabio', 'player-front-2', { durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextFront = [...prev.playerFront];
          nextFront[2] = inst;
          return {
            ...prev,
            playerMana: prev.playerMana - 5,
            playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
            playerFront: nextFront,
          };
        });
        flyCard(nalimeCard, 'bot-hand', 'bot-front-2', { durationMs: 460 });
      }, 410);
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[2] = nalimeInst;
          return {
            ...prev,
            botMana: Math.max(0, prev.botMana - 5),
            botHandCount: Math.max(0, prev.botHandCount - 1),
            botFront: nextBotFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(27);
      }, 860);
      return;
    }

    // Step 39: Eizen (CT 6 - 3 = 3 Mana: 12 -> 9!) flies to player-front-3!
    if (duelStepIndex === 39 && name === 'eizen') {
      setActionLocked(true);
      flyCard(inst.card, 'hand-eizen', 'player-front-3', { durationMs: 460 });
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextFront = [...prev.playerFront];
          nextFront[3] = inst;
          return {
            ...prev,
            playerMana: prev.playerMana - 3,
            playerHand: prev.playerHand.filter((h) => h.uid !== inst.uid),
            playerFront: nextFront,
          };
        });
        setActionLocked(false);
        setDuelStepIndex(40);
      }, 410);
      return;
    }

    setInspectedCard(inst.card);
  };

  // Player Field Card Click Handlers (Step-by-step attacker selection, Mahina reactions, & direct attacks!)
  const handleFieldCardClick = (inst: DuelCardInstance) => {
    if (actionLocked || heroCinematic || combatStrike) return;
    const name = normalizeName(inst.card.name);

    // Step 12: Select Viorie as attacker (Step 1/2 -> click Vlad next!)
    if (duelStepIndex === 12 && name === 'viorie') {
      setSelectedAttackerUid(inst.uid);
      setDuelStepIndex(13);
      return;
    }

    // Step 19: Click Estrategista Mahina (-5 Life: 20 -> 15) negating Noremim (flies to bot-banished!)
    if (duelStepIndex === 19 && name.includes('estrategista mahina')) {
      const negated = board.botFront[2]?.card || null;
      setActionLocked(true);
      if (negated) {
        flyCard(negated, 'bot-front-2', 'bot-banished', { durationMs: 480, purple: true });
      }
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[2] = null;
          return {
            ...prev,
            playerLife: Math.max(1, prev.playerLife - 5),
            botFront: nextBotFront,
            botBanished: negated ? [...prev.botBanished, negated] : prev.botBanished,
          };
        });
        triggerBanner('Estrategista Mahina anulou Noremim (-5 Vida)!');
        setActionLocked(false);
        setDuelStepIndex(20);
      }, 400);
      return;
    }

    // Step 23: Click Estrategista Mahina (-5 Life: 15 -> 10) discarding Kron -> Step 24 (Round 2->3 Priority BEFORE draw!)
    if (duelStepIndex === 23 && name.includes('estrategista mahina')) {
      const negated = board.botFront[2]?.card || null;
      setActionLocked(true);
      if (negated) {
        flyCard(negated, 'bot-front-2', 'bot-banished', { durationMs: 480, purple: true });
      }
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[2] = null;
          return {
            ...prev,
            playerLife: Math.max(1, prev.playerLife - 5),
            botFront: nextBotFront,
            botBanished: negated ? [...prev.botBanished, negated] : prev.botBanished,
          };
        });
        triggerBanner('Kron descartado! Asmonious encerrou o turno.');
        setActionLocked(false);
        setDuelStepIndex(24);
      }, 420);
      return;
    }

    // Step 28: Click Estrategista Mahina (-5 Life: 10 -> 5!) negating Nalime!
    if (duelStepIndex === 28 && name.includes('estrategista mahina')) {
      const negated = board.botFront[2]?.card || null;
      setActionLocked(true);
      if (negated) {
        flyCard(negated, 'bot-front-2', 'bot-banished', { durationMs: 480, purple: true });
      }
      window.setTimeout(() => {
        setBoard((prev) => {
          const nextBotFront = [...prev.botFront];
          nextBotFront[2] = null;
          return {
            ...prev,
            playerLife: Math.max(1, prev.playerLife - 5),
            botFront: nextBotFront,
            botBanished: negated ? [...prev.botBanished, negated] : prev.botBanished,
          };
        });
        triggerBanner('Nalime anulada! Restou apenas Vlad no campo inimigo!');
        setActionLocked(false);
        setDuelStepIndex(29);
      }, 420);
      return;
    }

    // Step 29: Select Três as attacker (Step 1/2 -> click Vlad next!)
    if (duelStepIndex === 29 && name === 'tres') {
      setSelectedAttackerUid(inst.uid);
      setDuelStepIndex(30);
      return;
    }

    // Step 32: Direct attack with Estrategista Mahina (6 damage: Bot 20 -> 14) with physical lunge to bot-hud-life!
    if (duelStepIndex === 32 && name.includes('estrategista mahina')) {
      triggerCombatStrike(
        inst.card,
        'player-front-0',
        'bot-hud-life',
        `-${inst.currentAtk}`,
        () => {
          setBoard((prev) => ({
            ...prev,
            botLife: Math.max(0, prev.botLife - inst.currentAtk),
            playerFront: prev.playerFront.map((s) =>
              s && s.uid === inst.uid ? { ...s, hasAttacked: true } : s
            ),
          }));
          triggerBanner(`Estrategista Mahina causou ${inst.currentAtk} de dano direto!`);
        },
        () => {
          setDuelStepIndex(33);
        },
        true
      );
      return;
    }

    // Step 33: Direct attack with Grande Sábio (5 damage: Bot 14 -> 9)
    if (duelStepIndex === 33 && name.includes('grande sabio')) {
      triggerCombatStrike(
        inst.card,
        'player-front-2',
        'bot-hud-life',
        `-${inst.currentAtk}`,
        () => {
          setBoard((prev) => ({
            ...prev,
            botLife: Math.max(0, prev.botLife - inst.currentAtk),
            playerFront: prev.playerFront.map((s) =>
              s && s.uid === inst.uid ? { ...s, hasAttacked: true } : s
            ),
          }));
          triggerBanner(`Grande Sábio causou ${inst.currentAtk} de dano direto!`);
        },
        () => {
          setDuelStepIndex(34);
        },
        true
      );
      return;
    }

    // Step 40: Select Eizen as attacker (Step 1/2 -> click Rurin next!)
    if (duelStepIndex === 40 && name === 'eizen') {
      setSelectedAttackerUid(inst.uid);
      setDuelStepIndex(41);
      return;
    }

    // Step 42: Round 4 Direct attack with Estrategista Mahina (6 damage: Bot 9 -> 3)
    if (duelStepIndex === 42 && name.includes('estrategista mahina')) {
      triggerCombatStrike(
        inst.card,
        'player-front-0',
        'bot-hud-life',
        `-${inst.currentAtk}`,
        () => {
          setBoard((prev) => ({
            ...prev,
            botLife: Math.max(0, prev.botLife - inst.currentAtk),
            playerFront: prev.playerFront.map((s) =>
              s && s.uid === inst.uid ? { ...s, hasAttacked: true } : s
            ),
          }));
          triggerBanner('Estrategista Mahina causou 6 de dano direto! Restam apenas 3 de Vida!');
        },
        () => {
          setDuelStepIndex(43);
        },
        true
      );
      return;
    }

    // Step 43: Round 4 Final direct attack with Grande Sábio (5 damage: Bot 3 -> 0!) -> Victory!
    if (duelStepIndex === 43 && name.includes('grande sabio')) {
      triggerCombatStrike(
        inst.card,
        'player-front-2',
        'bot-hud-life',
        `-${inst.currentAtk}`,
        () => {
          setBoard((prev) => ({
            ...prev,
            botLife: 0,
            playerFront: prev.playerFront.map((s) =>
              s && s.uid === inst.uid ? { ...s, hasAttacked: true } : s
            ),
          }));
          try {
            localStorage.setItem(TUTORIAL_COMPLETED_KEY, '1');
          } catch {
            // ignore storage errors
          }
          triggerBanner('Vitória! A Vida de Asmonious chegou a 0!');
        },
        () => {
          setDuelFinished(true);
        },
        true
      );
      return;
    }

    setInspectedCard(inst.card);
  };

  // Bot Field Card Click Handlers (Step 2/2 of Interactive Combat Targeting!)
  const handleBotFieldCardClick = (slot: DuelCardInstance) => {
    if (actionLocked || heroCinematic || combatStrike) return;
    const targetName = normalizeName(slot.card.name);

    // Step 13: Mutual combat! Viorie (1/4) vs Vlad (9/7) -> Vlad takes 1 (9/6), Viorie takes 9 (4->0, Zona Morta), opens 3-card Deck Search!
    if (duelStepIndex === 13 && targetName.includes('vlad')) {
      const viorieSlot = board.playerFront[0];
      if (!viorieSlot) return;
      const vladAtk = slot.currentAtk;
      setSelectedAttackerUid(null);
      triggerCombatStrike(
        viorieSlot.card,
        'player-front-0',
        'bot-front-1',
        `-${viorieSlot.currentAtk}`,
        () => {
          setBoard((prev) => ({
            ...prev,
            botFront: prev.botFront.map((s) =>
              s && normalizeName(s.card.name).includes('vlad')
                ? { ...s, currentHp: Math.max(1, s.currentHp - viorieSlot.currentAtk) }
                : s
            ),
            playerFront: prev.playerFront.map((s) =>
              s && s.uid === viorieSlot.uid
                ? { ...s, currentHp: Math.max(0, s.currentHp - vladAtk) }
                : s
            ),
          }));
          triggerBanner(
            `Combate mútuo! Viorie causou 1 em Vlad (9/6) e recebeu ${vladAtk} de dano (4 → 0)!`
          );
        },
        () => {
          flyCard(viorieSlot.card, 'player-front-0', 'player-graveyard', { durationMs: 460 });
          setBoard((prev) => {
            const nextFront = [...prev.playerFront];
            nextFront[0] = null;
            return {
              ...prev,
              playerFront: nextFront,
              playerGraveyard: [...prev.playerGraveyard, viorieSlot.card],
            };
          });
          window.setTimeout(() => {
            setDeckSearchOpen(true);
            setDuelStepIndex(14);
          }, 420);
        },
        false,
        `-${vladAtk}`,
        false
      );
      return;
    }

    // Step 30: Três targets Vlad -> rolls 2×D6 -> slams Vlad (-10), Vlad & Cristal fly to graveyards!
    if (duelStepIndex === 30 && targetName.includes('vlad') && !diceRolling) {
      const tresSlot = board.playerFront[1];
      if (!tresSlot) return;
      setSelectedAttackerUid(null);
      setDiceRolling(true);
      setActionLocked(true);

      window.setTimeout(() => {
        setDiceRolling(false);
        setBoard((prev) => ({ ...prev, diceResult: [3, 5] }));
        triggerCombatStrike(
          tresSlot.card,
          'player-front-1',
          'bot-front-1',
          '-10',
          () => {
            const deadVlad = board.botFront[1]?.card;
            const deadEquip = board.botBack[1]?.card;
            if (deadVlad) flyCard(deadVlad, 'bot-front-1', 'bot-graveyard', { durationMs: 460 });
            if (deadEquip)
              flyCard(deadEquip, 'bot-back-1', 'player-graveyard', { durationMs: 460 });
            setBoard((prev) => {
              const nextBotFront = [...prev.botFront];
              nextBotFront[1] = null;
              const nextBotBack = [...prev.botBack];
              nextBotBack[1] = null;
              return {
                ...prev,
                playerFront: prev.playerFront.map((s) =>
                  s && s.uid === tresSlot.uid ? { ...s, hasAttacked: true } : s
                ),
                botFront: nextBotFront,
                botBack: nextBotBack,
                botGraveyard: deadVlad ? [...prev.botGraveyard, deadVlad] : prev.botGraveyard,
                playerGraveyard: deadEquip
                  ? [...prev.playerGraveyard, deadEquip]
                  : prev.playerGraveyard,
              };
            });
          },
          () => {
            setDuelStepIndex(31);
          }
        );
      }, 760);
      return;
    }

    // Step 41: Eizen (5/5 · Lúmen) vs Rurin (5/5) -> Effect (-3) + mutual combat (-5 on Rurin -> 0; Rurin's 5 counter-attack reduced by 3 via Lúmen = 2 dmg -> Eizen 5/3!)
    if (duelStepIndex === 41 && targetName.includes('rurin')) {
      const eizenSlot = board.playerFront[3];
      if (!eizenSlot) return;
      const eizenIsLumen =
        !eizenSlot.archetypesLost && normalizeName(eizenSlot.card.archetype || '').includes('lumen');
      const counterDamage = Math.max(0, slot.currentAtk - (eizenIsLumen ? 3 : 0));
      setSelectedAttackerUid(null);
      triggerCombatStrike(
        eizenSlot.card,
        'player-front-3',
        'bot-front-0',
        '-8',
        () => {
          const deadRurin = board.botFront[0]?.card;
          if (deadRurin) flyCard(deadRurin, 'bot-front-0', 'bot-graveyard', { durationMs: 460 });
          setBoard((prev) => {
            const nextBotFront = [...prev.botFront];
            nextBotFront[0] = null;
            return {
              ...prev,
              botFront: nextBotFront,
              botGraveyard: deadRurin ? [...prev.botGraveyard, deadRurin] : prev.botGraveyard,
              playerFront: prev.playerFront.map((s) =>
                s && s.uid === eizenSlot.uid
                  ? {
                      ...s,
                      currentHp: Math.max(1, s.currentHp - counterDamage),
                      hasAttacked: true,
                    }
                  : s
              ),
            };
          });
          triggerBanner(
            `Eizen eliminou Rurin! No combate mútuo, Lúmen reduziu o dano de 5 para ${counterDamage} (Eizen 5/${Math.max(1, eizenSlot.currentHp - counterDamage)})!`
          );
        },
        () => {
          setDuelStepIndex(42);
        },
        false,
        `-${counterDamage} (Lúmen -3)`,
        eizenIsLumen
      );
      return;
    }

    setInspectedCard(slot.card);
  };

  // ============================================================================
  // ADMIN TEXT EDITOR HANDLERS
  // ============================================================================
  const openEditor = () => {
    if (mode === 'deck_duel') {
      setDeckDuelEditorFeedback(null);
      setEditingDeckDuelId(activeDeckDuelId);
      return;
    }
    if (mode === 'lessons' || mode === 'chapters') {
      setEditorTab('slides');
      setEditorTargetKey(currentLessonKey);
      setDraftSlide(getSlideText(currentLessonKey));
    } else {
      setEditorTab('duel');
      setEditorTargetKey(String(duelStepIndex));
      setDraftDuelStep(getDuelStepText(duelStepIndex));
    }
    setEditorFeedback(null);
    setIsEditorOpen(true);
  };

  const handleSelectEditorTarget = (tab: 'slides' | 'duel', key: string) => {
    setEditorTab(tab);
    setEditorTargetKey(key);
    setEditorFeedback(null);
    if (tab === 'slides') {
      setDraftSlide(getSlideText(key as LessonKey));
    } else {
      setDraftDuelStep(getDuelStepText(Number(key)));
    }
  };

  const handleSaveEditor = async () => {
    if (!isAdmin) return;
    setSavingEditor(true);
    setEditorFeedback(null);
    try {
      const nextOverrides: TutorialTextOverrides = {
        slides: { ...(textOverrides.slides || {}) },
        duelSteps: { ...(textOverrides.duelSteps || {}) },
        deckDuels: { ...(textOverrides.deckDuels || {}) },
        updatedAt: new Date().toISOString(),
      };

      if (editorTab === 'slides') {
        nextOverrides.slides![editorTargetKey] = { ...draftSlide };
      } else {
        nextOverrides.duelSteps![editorTargetKey] = { ...draftDuelStep };
      }

      await setDoc(doc(db, 'homeSettings', 'guidedTutorialTexts'), nextOverrides, { merge: true });
      setTextOverrides(nextOverrides);
      writeBrowserCache(TUTORIAL_TEXTS_CACHE_KEY, nextOverrides);
      setEditorFeedback('Textos salvos com sucesso!');
    } catch {
      setEditorFeedback('Não foi possível salvar agora.');
    } finally {
      setSavingEditor(false);
    }
  };

  const resolvedDeckDuels = useMemo<Record<DeckDuelId, DeckDuelScenario>>(
    () => ({
      o_escolhido: resolveDeckDuel('o_escolhido', textOverrides.deckDuels),
      mundo_em_chamas: resolveDeckDuel('mundo_em_chamas', textOverrides.deckDuels),
      corruptor_profano: resolveDeckDuel('corruptor_profano', textOverrides.deckDuels),
      deusa_da_lua: resolveDeckDuel('deusa_da_lua', textOverrides.deckDuels),
      mechs_e_mangas: resolveDeckDuel('mechs_e_mangas', textOverrides.deckDuels),
      principe_do_macroverso: resolveDeckDuel('principe_do_macroverso', textOverrides.deckDuels),
      mahina_veu: resolveDeckDuel('mahina_veu', textOverrides.deckDuels),
      insanis: resolveDeckDuel('insanis', textOverrides.deckDuels),
    }),
    [textOverrides.deckDuels]
  );

  const handleSaveDeckDuel = async (duelId: DeckDuelId, override: DeckDuelOverride) => {
    if (!isAdmin) return;
    setSavingDeckDuel(true);
    setDeckDuelEditorFeedback(null);
    try {
      const prevForDuel = textOverrides.deckDuels?.[duelId] || {};
      const mergedDuel: DeckDuelOverride = {
        ...prevForDuel,
        ...override,
        steps: {
          ...(prevForDuel.steps || {}),
          ...(override.steps || {}),
        },
      };
      const nextOverrides: TutorialTextOverrides = {
        slides: { ...(textOverrides.slides || {}) },
        duelSteps: { ...(textOverrides.duelSteps || {}) },
        deckDuels: {
          ...(textOverrides.deckDuels || {}),
          [duelId]: mergedDuel,
        },
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'homeSettings', 'guidedTutorialTexts'), nextOverrides, { merge: true });
      setTextOverrides(nextOverrides);
      writeBrowserCache(TUTORIAL_TEXTS_CACHE_KEY, nextOverrides);
      setDeckDuelEditorFeedback('Duelo salvo com sucesso!');
    } catch {
      setDeckDuelEditorFeedback('Não foi possível salvar este duelo agora.');
    } finally {
      setSavingDeckDuel(false);
    }
  };

  const handleToggleDeckDuelPublish = async (duelId: DeckDuelId) => {
    if (!isAdmin) return;
    const current = resolvedDeckDuels[duelId];
    await handleSaveDeckDuel(duelId, {
      publishedForPublic: !current.publishedForPublic,
    });
  };

  if (!isOpen) return null;

  const currentSlideText = getSlideText(currentLessonKey);
  const currentDuelStepText = getDuelStepText(duelStepIndex);

  const currentDuelStepSpec = DEFAULT_DUEL_STEPS[duelStepIndex] || DEFAULT_DUEL_STEPS[0];

  const getHandCardTargetId = (inst: DuelCardInstance): string | undefined => {
    const n = normalizeName(inst.card.name);
    if (n === 'viorie') return 'hand-viorie';
    if (n.includes('alteracao de realidade')) return 'hand-alteracao';
    if (n.includes('cristal do equilibrio')) return 'hand-cristal';
    if (n.includes('mestre manipulador')) return 'hand-mestre';
    if (n === 'tres') return 'hand-tres';
    if (n.includes('grande sabio')) return 'hand-sabio';
    if (n === 'eizen') return 'hand-eizen';
    return undefined;
  };

  const getFieldCardTargetId = (inst: DuelCardInstance): string | undefined => {
    const n = normalizeName(inst.card.name);
    if (n === 'viorie') return 'field-viorie';
    if (n.includes('estrategista mahina')) return 'field-mahina';
    if (n === 'tres') return 'field-tres';
    if (n.includes('grande sabio')) return 'field-sabio';
    if (n === 'eizen') return 'field-eizen';
    return undefined;
  };

  const isHandCardHighlighted = (inst: DuelCardInstance): boolean => {
    if (currentDuelStepSpec.kind !== 'action') return false;
    return getHandCardTargetId(inst) === currentDuelStepSpec.targetId;
  };

  const isFieldCardHighlighted = (inst: DuelCardInstance): boolean => {
    if (currentDuelStepSpec.kind !== 'action') return false;
    return getFieldCardTargetId(inst) === currentDuelStepSpec.targetId;
  };

  // ============================================================================
  // DYNAMIC ANIMATED VISUAL STAGE FOR EACH LESSON (12 Spacious Stages)
  // ============================================================================
  const renderLessonStage = () => {
    switch (currentLessonKey) {
      case 'welcome': {
        const fanCards = [
          showcaseCards.mahinaEstrategista,
          showcaseCards.asmoniousHero,
          showcaseCards.jimHero,
          showcaseCards.jenos1,
        ];
        return (
          <div className="relative h-full w-full flex flex-col items-center justify-center p-4">
            <div className="relative flex items-end justify-center h-[260px] sm:h-[330px] w-full">
              {fanCards.map((card, i) => {
                const offset = i - 1.5;
                return (
                  <motion.div
                    key={card.name}
                    initial={{ opacity: 0, y: 50, rotate: 0, scale: 0.85 }}
                    animate={{
                      opacity: 1,
                      y: Math.abs(offset) * 14,
                      rotate: offset * 9,
                      scale: 1,
                    }}
                    whileHover={{ y: -24, rotate: 0, scale: 1.12, zIndex: 40 }}
                    transition={{
                      type: 'spring',
                      stiffness: 220,
                      damping: 20,
                      delay: i * 0.14,
                    }}
                    style={{ marginLeft: i === 0 ? 0 : -34, zIndex: 10 + i }}
                  >
                    <CleanCardTile
                      card={card}
                      onClick={() => setInspectedCard(card)}
                      className="w-32 sm:w-44 shadow-2xl"
                    />
                  </motion.div>
                );
              })}
            </div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              className="mt-4 text-xs font-cinzel tracking-widest uppercase text-[#c8a252]"
            >
              Mahina · Asmonious · Jim · Jenos
            </motion.p>
          </div>
        );
      }

      case 'heroes': {
        return (
          <div className="h-full w-full flex flex-col justify-between p-4 gap-3">
            <div className="flex flex-wrap items-center justify-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'same', label: 'Mesmo Herói' },
                  { id: 'synergy', label: 'Sinergia Entre Nomes' },
                  { id: 'condition', label: 'Com vs Sem Condição' },
                  { id: 'field', label: 'Presença em Campo' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setHeroDemoTab(t.id)}
                  className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                    heroDemoTab === t.id
                      ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                      : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92] hover:text-[#f5ecda]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 flex items-center justify-center min-h-0 overflow-y-auto">
              <AnimatePresence mode="wait">
                {heroDemoTab === 'same' && (
                  <motion.div
                    key="hero_same"
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    className="flex flex-col items-center gap-3"
                  >
                    <div className="flex items-center justify-center gap-3 sm:gap-5">
                      {[
                        showcaseCards.mahinaHerdeiro,
                        showcaseCards.mahinaEquilibrio,
                        showcaseCards.mahinaEstrategista,
                      ].map((c, idx) => (
                        <motion.div
                          key={c.name}
                          initial={{ opacity: 0, scale: 0.85, y: 24 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={{ delay: idx * 0.14, type: 'spring', stiffness: 240, damping: 20 }}
                          whileHover={{ y: -8, scale: 1.05 }}
                        >
                          <CleanCardTile
                            card={c}
                            onClick={() => setInspectedCard(c)}
                            className="w-28 sm:w-36"
                            highlighted
                          />
                        </motion.div>
                      ))}
                    </div>
                    <div className="px-3.5 py-2 bg-[#16121d] border border-[#c8a252]/40 text-xs font-lore text-[#f0e5d1]">
                      Variações que compartilham o mesmo nome (<strong className="text-[#e8c367]">Mahina</strong>) podem jogar juntas no mesmo deck.
                    </div>
                  </motion.div>
                )}

                {heroDemoTab === 'synergy' && (
                  <motion.div
                    key="hero_synergy"
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    className="flex flex-col items-center gap-4 w-full max-w-2xl"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                      {/* Pair 1: Otto + Asmonious */}
                      <div className="bg-[#120e17] border border-[#c8a252]/40 p-3 flex flex-col items-center gap-2">
                        <div className="flex items-center justify-center gap-2.5">
                          <CleanCardTile
                            card={showcaseCards.ottoHero}
                            onClick={() => setInspectedCard(showcaseCards.ottoHero)}
                            className="w-24 sm:w-28"
                            highlighted
                          />
                          <Link2 size={18} className="text-[#e8c367] shrink-0" />
                          <CleanCardTile
                            card={showcaseCards.asmoniousHero}
                            onClick={() => setInspectedCard(showcaseCards.asmoniousHero)}
                            className="w-24 sm:w-28"
                            highlighted
                          />
                        </div>
                        <span className="text-[11px] font-cinzel font-bold text-[#e8c367] text-center">
                          Otto + Asmonious
                        </span>
                      </div>

                      {/* Pair 2: Von Linden + Selena Macroverso Inverso */}
                      <div className="bg-[#120e17] border border-[#c8a252]/40 p-3 flex flex-col items-center gap-2">
                        <div className="flex items-center justify-center gap-2.5">
                          <CleanCardTile
                            card={showcaseCards.vonLinden}
                            onClick={() => setInspectedCard(showcaseCards.vonLinden)}
                            className="w-24 sm:w-28"
                            highlighted
                          />
                          <Link2 size={18} className="text-[#e8c367] shrink-0" />
                          <CleanCardTile
                            card={showcaseCards.selenaInverso}
                            onClick={() => setInspectedCard(showcaseCards.selenaInverso)}
                            className="w-24 sm:w-28"
                            highlighted
                          />
                        </div>
                        <span className="text-[11px] font-cinzel font-bold text-[#e8c367] text-center">
                          Von Linden + Selena - Macroverso Inverso
                        </span>
                      </div>
                    </div>

                    <div className="px-3.5 py-2 bg-[#16121d] border border-[#c8a252]/40 text-xs font-lore text-[#f0e5d1] text-center">
                      Heróis com nomes diferentes só entram juntos no mesmo deck quando o efeito de um interage diretamente com o outro.
                    </div>
                  </motion.div>
                )}

                {heroDemoTab === 'condition' && (
                  <motion.div
                    key="hero_cond"
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl"
                  >
                    {/* Com Condição Própria */}
                    <div className="bg-[#120e17] border border-[#e8c367]/50 p-3.5 flex flex-col items-center gap-2.5 text-center">
                      <span className="text-[10px] font-cinzel font-black uppercase tracking-widest text-[#e8c367]">
                        Herói COM Condição Própria
                      </span>
                      <CleanCardTile
                        card={showcaseCards.jenos2}
                        onClick={() => setInspectedCard(showcaseCards.jenos2)}
                        className="w-28 sm:w-32"
                        highlighted
                      />
                      <p className="text-xs font-lore text-[#dfd4be] leading-snug">
                        <strong className="text-[#f5ecda]">Jenos Corrompido</strong> exige estar a partir da 3ª rodada e gastar 10 de Vida — não pode ser invocado por cartas genéricas de invocação.
                      </p>
                    </div>

                    {/* Sem Condição Própria */}
                    <div className="bg-[#120e17] border border-[#c8a252]/40 p-3.5 flex flex-col items-center gap-2.5 text-center">
                      <span className="text-[10px] font-cinzel font-black uppercase tracking-widest text-[#c8a252]">
                        Herói SEM Condição Própria
                      </span>
                      <div className="flex items-center gap-2">
                        <CleanCardTile
                          card={showcaseCards.mestreManipulador}
                          onClick={() => setInspectedCard(showcaseCards.mestreManipulador)}
                          className="w-24 sm:w-28"
                        />
                        <ChevronRight size={16} className="text-[#e8c367]" />
                        <CleanCardTile
                          card={showcaseCards.mahinaEstrategista}
                          onClick={() => setInspectedCard(showcaseCards.mahinaEstrategista)}
                          className="w-24 sm:w-28"
                          highlighted
                        />
                      </div>
                      <p className="text-xs font-lore text-[#dfd4be] leading-snug">
                        <strong className="text-[#f5ecda]">Estrategista Mahina</strong> não possui trava própria de invocação e entra por cartas como Mestre Manipulador.
                      </p>
                    </div>
                  </motion.div>
                )}

                {heroDemoTab === 'field' && (
                  <motion.div
                    key="hero_field"
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    className="flex flex-col items-center gap-3 w-full max-w-lg"
                  >
                    <div className="w-full p-5 bg-[#120e17] border border-[#c8a252]/45 flex items-center justify-around gap-4">
                      <div className="flex flex-col items-center gap-2">
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#b7aa92]">
                          Deck de Heróis
                        </span>
                        <div className="w-24 aspect-[704/987] rounded border border-[#c8a252]/50 bg-[#1a1423] flex flex-col items-center justify-center gap-1.5 text-[#e8c367]">
                          <Crown size={24} />
                          <span className="text-[10px] font-cinzel font-bold">Reserva</span>
                        </div>
                      </div>

                      <motion.div
                        animate={{ x: [0, 8, 0] }}
                        transition={{ repeat: Infinity, duration: 1.6 }}
                        className="text-[#e8c367]"
                      >
                        <ChevronRight size={26} />
                      </motion.div>

                      <div className="flex flex-col items-center gap-2">
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#e8c367]">
                          Área de Combatentes (1 Herói)
                        </span>
                        <CleanCardTile
                          card={showcaseCards.mahinaEstrategista}
                          onClick={() => setInspectedCard(showcaseCards.mahinaEstrategista)}
                          className="w-28 sm:w-32"
                          highlighted
                        />
                      </div>
                    </div>
                    <div className="px-3.5 py-2 bg-[#16121d] border border-[#c8a252]/40 text-xs font-lore text-[#f0e5d1] text-center">
                      Apenas 1 Herói permanece em campo por vez (salvo se um efeito permitir mais). Ao sair do campo, volta ao Deck de Heróis.
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      }

      case 'equipments': {
        return (
          <div className="h-full w-full flex flex-col justify-between p-4 gap-3">
            <div className="flex items-center justify-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEquipTargetSide('ally')}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  equipTargetSide === 'ally'
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Empilhar em Aliado (1 Área)
              </button>
              <button
                type="button"
                onClick={() => setEquipTargetSide('enemy')}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  equipTargetSide === 'enemy'
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Equipar no Campo Inimigo
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center gap-6 sm:gap-10 min-h-0">
              {/* Ally Side */}
              <div className="flex flex-col items-center gap-2">
                <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                  Seu Campo
                </span>
                <CleanCardTile
                  card={showcaseCards.eizen}
                  onClick={() => setInspectedCard(showcaseCards.eizen)}
                  className="w-28 sm:w-32"
                  highlighted={equipTargetSide === 'ally'}
                />
                {/* Stacked Equipments occupying ONLY 1 Area */}
                <div className="w-32 h-32 rounded border border-dashed border-[#c8a252]/45 bg-[#120e17] flex flex-col items-center justify-center p-1 relative">
                  <span className="text-[9px] font-cinzel uppercase text-[#9e927c] absolute top-1">
                    1 Área de Efeito
                  </span>
                  {equipTargetSide === 'ally' && (
                    <motion.div
                      layoutId="equip_stack_demo"
                      transition={{ type: 'spring', stiffness: 240, damping: 22 }}
                      className="relative w-20 h-[92px] mt-3"
                    >
                      <div className="absolute top-0 left-0">
                        <CleanCardTile
                          card={showcaseCards.zonaCaotica}
                          onClick={() => setInspectedCard(showcaseCards.zonaCaotica)}
                          className="w-16"
                        />
                      </div>
                      <motion.div
                        initial={{ y: -14, x: 14, opacity: 0 }}
                        animate={{ y: 8, x: 14, opacity: 1 }}
                        transition={{ delay: 0.25 }}
                        className="absolute top-0 left-0 z-10"
                      >
                        <CleanCardTile
                          card={showcaseCards.cristalEquilibrio}
                          onClick={() => setInspectedCard(showcaseCards.cristalEquilibrio)}
                          className="w-16"
                          highlighted
                        />
                      </motion.div>
                    </motion.div>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1.5 text-center max-w-[165px]">
                <Shield size={24} className="text-[#e8c367]" />
                <span className="text-xs font-cinzel font-bold text-[#f5ecda]">
                  {equipTargetSide === 'ally'
                    ? '2 Equipamentos no mesmo alvo = apenas 1 espaço!'
                    : 'Pode equipar um Combatente no campo inimigo'}
                </span>
              </div>

              {/* Enemy Side */}
              <div className="flex flex-col items-center gap-2">
                <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-red-400">
                  Campo Inimigo
                </span>
                <CleanCardTile
                  card={showcaseCards.vlad}
                  onClick={() => setInspectedCard(showcaseCards.vlad)}
                  className="w-28 sm:w-32"
                  highlighted={equipTargetSide === 'enemy'}
                />
                <div className="w-32 h-32 rounded border border-dashed border-[#c8a252]/45 bg-[#120e17] flex flex-col items-center justify-center p-1 relative">
                  <span className="text-[9px] font-cinzel uppercase text-[#9e927c] absolute top-1">
                    1 Área de Efeito
                  </span>
                  {equipTargetSide === 'enemy' && (
                    <motion.div
                      layoutId="equip_stack_demo"
                      transition={{ type: 'spring', stiffness: 240, damping: 22 }}
                      className="mt-3"
                    >
                      <CleanCardTile
                        card={showcaseCards.cristalEquilibrio}
                        onClick={() => setInspectedCard(showcaseCards.cristalEquilibrio)}
                        className="w-16"
                        highlighted
                      />
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      }

      case 'effects': {
        return (
          <div className="h-full w-full flex flex-col justify-between p-4 gap-3">
            <div className="flex items-center justify-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEffectDemoMode('continuous')}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  effectDemoMode === 'continuous'
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Permanente em Campo
              </button>
              <button
                type="button"
                onClick={() => setEffectDemoMode('anytime')}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  effectDemoMode === 'anytime'
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                A Qualquer Momento
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center min-h-0">
              <AnimatePresence mode="wait">
                {effectDemoMode === 'continuous' ? (
                  <motion.div
                    key="fx_cont"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    className="flex flex-col sm:flex-row items-center gap-5 bg-[#120e17] border border-[#c8a252]/40 p-5 max-w-xl"
                  >
                    <CleanCardTile
                      card={showcaseCards.cenarioLumen}
                      onClick={() => setInspectedCard(showcaseCards.cenarioLumen)}
                      className="w-36 sm:w-44"
                      highlighted
                    />
                    <div className="space-y-2 text-left">
                      <span className="text-[10px] font-cinzel font-bold uppercase tracking-widest text-[#e8c367]">
                        Área de Efeitos · Contínuo
                      </span>
                      <h4 className="font-cinzel font-bold text-base text-[#f5ecda]">
                        Cenário Lúmen
                      </h4>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed">
                        Permanece ativo na Área de Efeitos até ser removido por uma carta com CT 8 ou mais, concedendo o Arquétipo Lúmen a todos os seus combatentes.
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="fx_any"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    className="flex flex-col sm:flex-row items-center gap-5 bg-[#120e17] border border-[#c8a252]/40 p-5 max-w-xl"
                  >
                    <CleanCardTile
                      card={showcaseCards.selamentoVerdadeiro}
                      onClick={() => setInspectedCard(showcaseCards.selamentoVerdadeiro)}
                      className="w-36 sm:w-44"
                      highlighted
                    />
                    <div className="space-y-2 text-left">
                      <span className="text-[10px] font-cinzel font-bold uppercase tracking-widest text-[#e8c367]">
                        Insanis · A Qualquer Momento
                      </span>
                      <h4 className="font-cinzel font-bold text-base text-[#f5ecda]">
                        Selamento Verdadeiro
                      </h4>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed">
                        Pode ser ativada a qualquer momento — inclusive no turno do oponente — para negar qualquer carta usada pagando pontos de Vida iguais ao CT dela.
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      }

      case 'combatants': {
        const pair = [
          {
            card: showcaseCards.eizen,
            tag: 'Efeito de Dano em Combatente',
            note: 'Além de Ataque 5 e Vida 5, Eizen causa 3 de dano a um combatente inimigo uma vez por rodada.',
          },
          {
            card: showcaseCards.viorie,
            tag: 'Efeito ao Ir para a Zona Morta ou Apagada',
            note: 'Ao entrar em campo (Cósmico), gera 1 Runa; ao ir para a Zona Morta ou Zona Apagada, busca uma carta de invocação de Herói.',
          },
        ];
        const active = pair[combatantActiveIdx];

        return (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 gap-4">
            <div className="flex items-center justify-center gap-6">
              {pair.map((item, idx) => (
                <motion.div
                  key={item.card.name}
                  animate={{
                    scale: combatantActiveIdx === idx ? 1.07 : 0.92,
                    y: combatantActiveIdx === idx ? -8 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  onClick={() => setCombatantActiveIdx(idx as 0 | 1)}
                  className="cursor-pointer flex flex-col items-center gap-1.5"
                >
                  <CleanCardTile
                    card={item.card}
                    onClick={() => setCombatantActiveIdx(idx as 0 | 1)}
                    className="w-32 sm:w-44"
                    highlighted={combatantActiveIdx === idx}
                    dimmed={combatantActiveIdx !== idx}
                  />
                  <span className="text-xs font-cinzel font-bold text-[#e8c367]">
                    {item.card.name}
                  </span>
                </motion.div>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={active.card.name}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="max-w-lg w-full bg-[#120e17] border border-[#c8a252]/40 px-4 py-3 text-center"
              >
                <span className="block text-[10px] font-cinzel font-bold uppercase tracking-widest text-[#e8c367] mb-1">
                  {active.tag}
                </span>
                <p className="text-xs sm:text-sm font-lore text-[#efe5d2]">{active.note}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        );
      }

      case 'tokens': {
        return (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTokenZoneTarget('combatant')}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  tokenZoneTarget === 'combatant'
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Na Área de Combatentes
              </button>
              <button
                type="button"
                onClick={() => setTokenZoneTarget('effect')}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  tokenZoneTarget === 'effect'
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Na Área de Efeitos
              </button>
            </div>

            <div className="w-full max-w-lg bg-[#120e17] border border-[#c8a252]/40 p-4 space-y-3">
              <div
                className={`p-2.5 border transition-colors ${
                  tokenZoneTarget === 'combatant'
                    ? 'border-[#e8c367] bg-[#1e1810]'
                    : 'border-[#c8a252]/25 bg-[#0e0b13]'
                }`}
              >
                <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4c4a8] mb-2">
                  Área de Combatentes (6 espaços)
                </div>
                <div className="grid grid-cols-6 gap-1.5 h-20">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="rounded border border-[#c8a252]/25 bg-[#0b090e] flex items-center justify-center relative"
                    >
                      {tokenZoneTarget === 'combatant' && i === 2 && (
                        <motion.div
                          layoutId="moving_token_card"
                          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                          className="w-12 h-[68px] rounded border-2 border-[#eab308] bg-[#2a2109] flex flex-col items-center justify-center p-1 text-center shadow-lg"
                        >
                          <Sparkles size={14} className="text-[#facc15]" />
                          <span className="text-[8px] font-cinzel font-black text-[#fef08a] uppercase mt-0.5">
                            Token
                          </span>
                        </motion.div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div
                className={`p-2.5 border transition-colors ${
                  tokenZoneTarget === 'effect'
                    ? 'border-[#e8c367] bg-[#1e1810]'
                    : 'border-[#c8a252]/25 bg-[#0e0b13]'
                }`}
              >
                <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4c4a8] mb-2">
                  Área de Efeitos (6 espaços)
                </div>
                <div className="grid grid-cols-6 gap-1.5 h-20">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="rounded border border-[#c8a252]/25 bg-[#0b090e] flex items-center justify-center relative"
                    >
                      {tokenZoneTarget === 'effect' && i === 2 && (
                        <motion.div
                          layoutId="moving_token_card"
                          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                          className="w-12 h-[68px] rounded border-2 border-[#eab308] bg-[#2a2109] flex flex-col items-center justify-center p-1 text-center shadow-lg"
                        >
                          <Sparkles size={14} className="text-[#facc15]" />
                          <span className="text-[8px] font-cinzel font-black text-[#fef08a] uppercase mt-0.5">
                            Token
                          </span>
                        </motion.div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-lore text-[#d8ccb6] pt-1 border-t border-[#c8a252]/20">
                <span>Ocupa qualquer área do campo</span>
                <span className="text-[#e8c367] font-cinzel font-bold">
                  Saiu do campo → volta ao Deck de Heróis
                </span>
              </div>
            </div>
          </div>
        );
      }

      case 'card_structure': {
        // Unified fixed-aspect 16:10 coordinate space so SVG arrow + highlight align 1:1 with the card on EVERY screen!
        // Card occupies exact rect inside 16:10 box: left 6%, top 5%, width 39.2%, height 90%
        const CARD_LEFT = 6;
        const CARD_TOP = 5;
        const CARD_W = 39.2;
        const CARD_H = 90;

        const callouts: Record<
          'ct' | 'attack' | 'life' | 'archetype' | 'effect',
          {
            label: string;
            desc: string;
            cardPctX: number;
            cardPctY: number;
            ringW: number;
            ringH: number;
            rounded: string;
            arrowPctX: number;
            arrowPctY: number;
            boxTopPct: number;
          }
        > = {
          ct: {
            label: 'CT (Custo)',
            desc: 'Custo em Mana para invocar ou ativar a carta.',
            cardPctX: 15.2,
            cardPctY: 13.0,
            ringW: 18,
            ringH: 12.6,
            rounded: 'rounded-full',
            arrowPctX: 25.5,
            arrowPctY: 13.0,
            boxTopPct: 8,
          },
          attack: {
            label: 'Ataque',
            desc: 'Valor de dano causado em combate (Combatentes e Heróis).',
            cardPctX: 16.5,
            cardPctY: 53.6,
            ringW: 18.5,
            ringH: 12.8,
            rounded: 'rounded-full',
            arrowPctX: 24.5,
            arrowPctY: 47.8,
            boxTopPct: 26,
          },
          life: {
            label: 'Vida',
            desc: 'Resistência em campo. Ao chegar a 0, a carta vai para a Zona Morta.',
            cardPctX: 35.5,
            cardPctY: 53.6,
            ringW: 18.5,
            ringH: 12.8,
            rounded: 'rounded-full',
            arrowPctX: 46.0,
            arrowPctY: 53.6,
            boxTopPct: 43,
          },
          archetype: {
            label: 'Arquétipos',
            desc: 'Ícones que concedem habilidades especiais próprias de cada Arquétipo.',
            cardPctX: 62.0,
            cardPctY: 57.6,
            ringW: 23,
            ringH: 7.4,
            rounded: 'rounded-full',
            arrowPctX: 74.8,
            arrowPctY: 57.6,
            boxTopPct: 48,
          },
          effect: {
            label: 'Nome e Efeito',
            desc: 'Identidade da carta e texto completo da sua habilidade exclusiva.',
            cardPctX: 50.0,
            cardPctY: 75.5,
            ringW: 83,
            ringH: 29.0,
            rounded: 'rounded-sm',
            arrowPctX: 93.0,
            arrowPctY: 75.5,
            boxTopPct: 62,
          },
        };

        const active = callouts[anatomyPart];
        const absArrowX = CARD_LEFT + (active.arrowPctX / 100) * CARD_W;
        const absArrowY = CARD_TOP + (active.arrowPctY / 100) * CARD_H;
        const labelAnchorX = 56;
        const labelAnchorY = active.boxTopPct + 11;

        return (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 gap-3 overflow-hidden">
            {/* Selector Controls */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 shrink-0">
              {(Object.keys(callouts) as (keyof typeof callouts)[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setAnatomyAutoPlay(false);
                    setAnatomyPart(k);
                  }}
                  className={`px-3 py-1.5 text-[11px] font-cinzel font-bold border transition-colors cursor-pointer ${
                    anatomyPart === k
                      ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                      : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92] hover:text-[#f5ecda]'
                  }`}
                >
                  {callouts[k].label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAnatomyAutoPlay((v) => !v)}
                className="p-1.5 border border-[#c8a252]/30 bg-[#120e17] text-[#c8a252] hover:text-[#f5ecda] cursor-pointer"
                title={anatomyAutoPlay ? 'Pausar destaque automático' : 'Retomar destaque automático'}
              >
                {anatomyAutoPlay ? <Pause size={13} /> : <Play size={13} />}
              </button>
            </div>

            {/* Spacious Unified 16:10 Coordinate Stage — ZERO clipping, 100% pinpoint arrows */}
            <div className="relative w-full max-w-[660px] aspect-[16/10] bg-[#100d15] border border-[#c8a252]/35 overflow-hidden">
              {/* Exact Positioned Card Container + Pinpoint Highlight Marker INSIDE card coordinates */}
              <div
                style={{
                  left: `${CARD_LEFT}%`,
                  top: `${CARD_TOP}%`,
                  width: `${CARD_W}%`,
                  height: `${CARD_H}%`,
                }}
                className="absolute"
              >
                <img
                  src={showcaseCards.eizen.imageUrl || CARD_BACK_URL}
                  alt="Estrutura da Carta - Eizen"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-fill rounded-md shadow-2xl block"
                />

                {/* Static outer wrapper holds exact translate(-50%, -50%) so Framer Motion scale NEVER shifts position */}
                <div
                  style={{
                    left: `${active.cardPctX}%`,
                    top: `${active.cardPctY}%`,
                    width: `${active.ringW}%`,
                    height: `${active.ringH}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
                >
                  <motion.div
                    key={`ring_${anatomyPart}`}
                    initial={{ scale: 1.5, opacity: 0 }}
                    animate={{ scale: [1, 1.12, 1], opacity: 1 }}
                    transition={{ duration: 0.45 }}
                    className={`w-full h-full ${active.rounded} border-2 border-[#e8c367] bg-[#e8c367]/15 shadow-[0_0_16px_rgba(232,195,103,0.7)]`}
                  />
                </div>
              </div>

              {/* Pinpoint Animated Arrow SVG aiming right at the outer edge of the highlight */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-10"
              >
                <defs>
                  <marker
                    id="ld-anatomy-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="4.5"
                    markerHeight="4.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#e8c367" />
                  </marker>
                </defs>
                <motion.path
                  key={`arrow_path_${anatomyPart}`}
                  d={`M ${labelAnchorX} ${labelAnchorY} L ${(labelAnchorX + absArrowX) / 2} ${labelAnchorY} L ${absArrowX} ${absArrowY}`}
                  stroke="#e8c367"
                  strokeWidth="0.7"
                  fill="none"
                  markerEnd="url(#ld-anatomy-arrow)"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
              </svg>

              {/* Attached Legend Box */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={anatomyPart}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.25 }}
                  style={{
                    left: `${labelAnchorX}%`,
                    top: `${active.boxTopPct}%`,
                    width: '40%',
                  }}
                  className="absolute z-20 bg-[#15111c] border border-[#e8c367] p-3 sm:p-4 shadow-2xl"
                >
                  <div className="text-xs sm:text-sm font-cinzel font-black uppercase tracking-wider text-[#e8c367] mb-1">
                    {active.label}
                  </div>
                  <p className="text-xs sm:text-sm font-lore text-[#efe5d2] leading-snug">
                    {active.desc}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        );
      }

      case 'archetypes': {
        return (
          <div className="h-full w-full flex flex-col p-4 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#c8a252]/30 shrink-0">
              <span className="font-cinzel font-bold text-xs sm:text-sm uppercase tracking-widest text-[#e8c367]">
                Arquétipos ({archetypes.length})
              </span>
              <span className="text-[11px] font-lore text-[#b7aa92]">Role para explorar todos</span>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start min-h-0">
              {archetypes.map((arch, idx) => {
                const IconComp = arch.icon;
                return (
                  <motion.div
                    key={arch.name}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.03, 0.35) }}
                    className="flex items-start gap-3 p-3 bg-[#120e17] border border-[#c8a252]/30"
                  >
                    <div className="w-9 h-9 rounded bg-[#18131f] border border-[#c8a252]/40 flex items-center justify-center shrink-0 overflow-hidden">
                      {arch.imageUrl ? (
                        <img
                          src={arch.imageUrl}
                          alt={arch.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : IconComp ? (
                        <IconComp size={16} className="text-[#e8c367]" />
                      ) : (
                        <Sparkles size={15} className="text-[#e8c367]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-cinzel font-bold text-xs sm:text-sm text-[#f5ecda]">
                        {arch.name}
                      </div>
                      <p className="text-xs font-lore text-[#cfc3ab] leading-snug mt-0.5">
                        {arch.description}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        );
      }

      case 'deck_structure': {
        const isInsanis = deckDemoTab === 'insanis';
        const heroesList = isInsanis
          ? [showcaseCards.jimHero]
          : [
              showcaseCards.jenos1,
              showcaseCards.jenos2,
              showcaseCards.jenos3,
              showcaseCards.jenos4,
              showcaseCards.jenos5,
            ];
        const sampleMain = isInsanis
          ? [
              showcaseCards.jimGuerreiro,
              showcaseCards.jimMago,
              showcaseCards.crueldade,
              showcaseCards.selamentoVerdadeiro,
            ]
          : [showcaseCards.toaDestinada, showcaseCards.corteMacroversal];
        const heroCount = isInsanis ? 1 : 5;
        const mainCount = isInsanis ? 29 : 25;

        return (
          <div className="h-full w-full flex flex-col justify-between p-4 gap-3">
            <div className="flex items-center justify-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDeckDemoTab('insanis')}
                className={`px-3.5 py-1.5 text-xs font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  isInsanis
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Deck Insanis (1 Herói)
              </button>
              <button
                type="button"
                onClick={() => setDeckDemoTab('macroverso')}
                className={`px-3.5 py-1.5 text-xs font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  !isInsanis
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Príncipe do Macroverso (5 Heróis)
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={deckDemoTab}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="flex-1 flex flex-col items-center justify-center gap-4 min-h-0"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
                  <div className="bg-[#120e17] border border-[#e8c367]/55 p-3.5 flex flex-col items-center gap-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-cinzel font-bold text-[#e8c367] uppercase">
                      <Crown size={14} />
                      <span>Deck de Heróis ({heroCount})</span>
                    </div>
                    <div className="flex items-center justify-center h-[140px]">
                      {heroesList.map((hc, i) => (
                        <motion.div
                          key={hc.name}
                          initial={{ opacity: 0, y: 20, rotate: 0 }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            rotate: heroesList.length > 1 ? (i - 2) * 7 : 0,
                          }}
                          whileHover={{ y: -12, scale: 1.12, zIndex: 40, rotate: 0 }}
                          transition={{ delay: i * 0.09, type: 'spring', stiffness: 240, damping: 20 }}
                          style={{ marginLeft: i === 0 ? 0 : -34, zIndex: 10 + i }}
                        >
                          <CleanCardTile
                            card={hc}
                            onClick={() => setInspectedCard(hc)}
                            className="w-20 sm:w-24"
                            highlighted
                          />
                        </motion.div>
                      ))}
                    </div>
                    <span className="text-[11px] font-lore text-[#dfd4be]">
                      {isInsanis ? 'Jim - O Senhor do Macroverso' : '5 versões de Jenos'}
                    </span>
                  </div>

                  <div className="bg-[#120e17] border border-[#c8a252]/35 p-3.5 flex flex-col items-center gap-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-cinzel font-bold text-[#f5ecda] uppercase">
                      <Layers size={14} />
                      <span>Deck Principal ({mainCount} cartas)</span>
                    </div>
                    <div className="flex items-center justify-center h-[140px]">
                      {sampleMain.map((mc, i) => (
                        <motion.div
                          key={mc.name}
                          initial={{ opacity: 0, x: -16 }}
                          animate={{ opacity: 1, x: 0, rotate: (i - (sampleMain.length - 1) / 2) * 6 }}
                          whileHover={{ y: -10, scale: 1.1, zIndex: 40, rotate: 0 }}
                          transition={{ delay: i * 0.09 }}
                          style={{ marginLeft: i === 0 ? 0 : -26, zIndex: 10 + i }}
                        >
                          <CleanCardTile
                            card={mc}
                            onClick={() => setInspectedCard(mc)}
                            className="w-20 sm:w-24"
                          />
                        </motion.div>
                      ))}
                    </div>
                    <span className="text-[11px] font-lore text-[#cfc3ab]">
                      Combatentes, Equipamentos e Efeitos únicos
                    </span>
                  </div>
                </div>

                <div className="w-full max-w-2xl bg-[#16121d] border border-[#c8a252]/45 px-4 py-2.5 flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-cinzel font-bold">
                  <span className="text-[#e8c367] tabular-nums">
                    {heroCount} {heroCount === 1 ? 'Herói' : 'Heróis'}
                  </span>
                  <span className="text-[#b7aa92]">+</span>
                  <span className="text-[#f5ecda] tabular-nums">{mainCount} no Deck Principal</span>
                  <span className="text-[#b7aa92]">=</span>
                  <motion.span
                    key={`${heroCount}_${mainCount}`}
                    initial={{ scale: 1.2 }}
                    animate={{ scale: 1 }}
                    className="px-2.5 py-0.5 bg-[#2a2013] border border-[#e8c367] text-[#e8c367] tabular-nums"
                  >
                    30 Cartas no Total (Mín. 30 · Máx. 35)
                  </motion.span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        );
      }

      case 'field_structure': {
        // EXACT 3-ROW × 6-COLUMN OFFICIAL PLAYMAT LAYOUT FROM GameField.tsx!
        const zoneDetails: Record<
          'combatant' | 'effect' | 'deadZone' | 'statsLeft' | 'mainDeck' | 'heroDeck' | 'statsRight' | 'erasedZone',
          { title: string; subtitle: string; desc: string }
        > = {
          combatant: {
            title: 'Área de Combatentes',
            subtitle: 'Fileira Superior · 6 espaços',
            desc: 'Recebe seus Combatentes, seu Herói principal e Tokens. Daqui partem os ataques e defesas.',
          },
          effect: {
            title: 'Área de Efeitos',
            subtitle: 'Fileira Central · 6 espaços',
            desc: 'Recebe Efeitos contínuos, Equipamentos (que empilham no mesmo alvo ocupando 1 espaço) e Tokens.',
          },
          deadZone: {
            title: 'Zona Morta',
            subtitle: 'Coluna 1 · Descarte e destruição',
            desc: 'Para onde vão Combatentes derrotados, Efeitos já resolvidos e cartas descartadas.',
          },
          statsLeft: {
            title: 'Mana · Vida · Sanidade',
            subtitle: 'Coluna 2 · Status do Jogador',
            desc: 'Mana (12 por rodada), Vida do jogador (20 iniciais) e Sanidade (prevista para 2027).',
          },
          mainDeck: {
            title: 'Deck Principal',
            subtitle: 'Coluna 3 · Pilha de compra',
            desc: 'Baralho de compra do duelo. Se zerar, você perde 3 de Vida sempre que precisar comprar uma carta.',
          },
          heroDeck: {
            title: 'Deck de Heróis',
            subtitle: 'Coluna 4 · Heróis + até 15 Tokens',
            desc: 'Baralho à parte com seus Heróis e Tokens. Ao saírem do campo, Heróis e Tokens retornam para cá.',
          },
          statsRight: {
            title: 'Custo (CT) · Primordial · Runas',
            subtitle: 'Coluna 5 · Marcadores de Duelo',
            desc: 'Modificador de CT, Dano Primordial acumulado e Runas usadas em habilidades especiais.',
          },
          erasedZone: {
            title: 'Zona Apagada',
            subtitle: 'Coluna 6 · Removidas da partida',
            desc: 'Local das cartas apagadas por efeitos específicos. Poucas habilidades interagem com esta zona.',
          },
        };

        const activeInfo = zoneDetails[fieldFocusZone];
        const isZone = (id: keyof typeof zoneDetails) => fieldFocusZone === id;

        return (
          <div className="h-full w-full flex flex-col justify-between p-3 sm:p-4 gap-2.5 overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                Tabuleiro Oficial · Clique em qualquer zona
              </span>
              <button
                type="button"
                onClick={() => setFieldAutoPlay((v) => !v)}
                className="px-2.5 py-1 border border-[#c8a252]/35 bg-[#120e17] text-[#e8c367] text-[10px] font-cinzel font-bold flex items-center gap-1 cursor-pointer"
              >
                {fieldAutoPlay ? <Pause size={11} /> : <Play size={11} />}
                <span>{fieldAutoPlay ? 'Pausar Tour' : 'Continuar Tour'}</span>
              </button>
            </div>

            {/* EXACT 3-Row × 6-Column Playmat matching GameField.tsx */}
            <div className="flex-1 flex flex-col justify-center min-h-0">
              <div className="w-full max-w-3xl mx-auto bg-[#0b0810] border-2 border-[#c8a252]/45 p-2.5 sm:p-3.5 space-y-2.5 shadow-2xl">
                {/* ROW 1: ÁREA DE COMBATENTES (6 slots properly framed for vertical 704:987 cards) */}
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <Sword size={11} className="text-[#e8c367]" />
                    <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                      Área de Combatentes (Máx. 6)
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 h-24 sm:h-[112px]">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <button
                        key={`gf_c_${i}`}
                        type="button"
                        onClick={() => {
                          setFieldAutoPlay(false);
                          setFieldFocusZone('combatant');
                        }}
                        className={`relative rounded-[3px] border p-1 flex flex-col items-center justify-center overflow-hidden transition-all cursor-pointer ${
                          isZone('combatant')
                            ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                            : 'border-[#c8a252]/25 bg-[#15111a] opacity-75 hover:opacity-100'
                        }`}
                      >
                        {isZone('combatant') && i === 1 ? (
                          <motion.img
                            initial={{ y: 14, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            src={showcaseCards.eizen.imageUrl || CARD_BACK_URL}
                            alt="Eizen"
                            referrerPolicy="no-referrer"
                            className="h-full max-w-full aspect-[704/987] object-contain rounded-[2px] shadow-md"
                          />
                        ) : isZone('combatant') && i === 2 ? (
                          <motion.img
                            initial={{ y: 14, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: 0.1 }}
                            src={showcaseCards.mahinaEstrategista.imageUrl || CARD_BACK_URL}
                            alt="Estrategista Mahina"
                            referrerPolicy="no-referrer"
                            className="h-full max-w-full aspect-[704/987] object-contain rounded-[2px] shadow-md"
                          />
                        ) : (
                          <>
                            <Sword size={15} className="text-[#8c7f6b]" />
                            <span className="text-[8px] font-cinzel text-[#9c8e78] mt-0.5">#{i + 1}</span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ROW 2: ÁREA DE EFEITOS (6 slots properly framed for vertical 704:987 cards) */}
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <Shield size={11} className="text-[#c8a252]" />
                    <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#c8a252]">
                      Área de Efeitos (Máx. 6)
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 h-24 sm:h-[112px]">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <button
                        key={`gf_e_${i}`}
                        type="button"
                        onClick={() => {
                          setFieldAutoPlay(false);
                          setFieldFocusZone('effect');
                        }}
                        className={`relative rounded-[3px] border p-1 flex flex-col items-center justify-center overflow-hidden transition-all cursor-pointer ${
                          isZone('effect')
                            ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                            : 'border-[#c8a252]/25 bg-[#15111a] opacity-75 hover:opacity-100'
                        }`}
                      >
                        {isZone('effect') && i === 1 ? (
                          <motion.img
                            initial={{ y: 14, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            src={showcaseCards.cenarioLumen.imageUrl || CARD_BACK_URL}
                            alt="Cenário Lúmen"
                            referrerPolicy="no-referrer"
                            className="h-full max-w-full aspect-[704/987] object-contain rounded-[2px] shadow-md"
                          />
                        ) : isZone('effect') && i === 2 ? (
                          <motion.img
                            initial={{ y: 14, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: 0.1 }}
                            src={showcaseCards.cristalEquilibrio.imageUrl || CARD_BACK_URL}
                            alt="Cristal do Equilíbrio"
                            referrerPolicy="no-referrer"
                            className="h-full max-w-full aspect-[704/987] object-contain rounded-[2px] shadow-md"
                          />
                        ) : (
                          <>
                            <Shield size={15} className="text-[#8c7f6b]" />
                            <span className="text-[8px] font-cinzel text-[#9c8e78] mt-0.5">#{i + 1}</span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ROW 3: EXACT 6 UTILITY COLUMNS FROM GameField.tsx */}
                <div className="grid grid-cols-6 gap-1.5 h-20 sm:h-[90px]">
                  {/* Col 1: Zona Morta */}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldAutoPlay(false);
                      setFieldFocusZone('deadZone');
                    }}
                    className={`rounded-[3px] border flex flex-col items-center justify-center gap-1 p-1 cursor-pointer transition-all ${
                      isZone('deadZone')
                        ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                        : 'border-[#c8a252]/25 bg-[#15111a] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Skull size={18} className={isZone('deadZone') ? 'text-[#e8c367]' : 'text-[#9c8e78]'} />
                    <span className="text-[8px] sm:text-[9px] font-cinzel font-bold uppercase text-center leading-tight">
                      Zona Morta
                    </span>
                  </button>

                  {/* Col 2: Mana / Vida / Sanidade */}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldAutoPlay(false);
                      setFieldFocusZone('statsLeft');
                    }}
                    className={`rounded-[3px] border p-1 flex flex-col gap-1 cursor-pointer transition-all ${
                      isZone('statsLeft')
                        ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                        : 'border-[#c8a252]/25 bg-[#120e17] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex-1 bg-[#1e122c] border border-purple-400/40 flex items-center justify-center gap-1 text-[8px] font-mono font-bold text-purple-200">
                      <Droplet size={9} /> MANA
                    </div>
                    <div className="flex-1 bg-[#2c1114] border border-red-400/40 flex items-center justify-center gap-1 text-[8px] font-mono font-bold text-red-200">
                      <Heart size={9} /> VIDA
                    </div>
                    <div className="flex-1 bg-[#0e2218] border border-emerald-400/40 flex items-center justify-center gap-1 text-[8px] font-mono font-bold text-emerald-200">
                      <Brain size={9} /> SANID.
                    </div>
                  </button>

                  {/* Col 3: Deck Principal */}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldAutoPlay(false);
                      setFieldFocusZone('mainDeck');
                    }}
                    className={`rounded-[3px] border flex flex-col items-center justify-center gap-1 p-1 cursor-pointer transition-all ${
                      isZone('mainDeck')
                        ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                        : 'border-[#c8a252]/25 bg-[#15111a] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Layers size={18} className={isZone('mainDeck') ? 'text-[#e8c367]' : 'text-[#b7aa92]'} />
                    <span className="text-[8px] sm:text-[9px] font-cinzel font-bold uppercase text-center leading-tight">
                      Deck Principal
                    </span>
                  </button>

                  {/* Col 4: Deck de Heróis */}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldAutoPlay(false);
                      setFieldFocusZone('heroDeck');
                    }}
                    className={`rounded-[3px] border flex flex-col items-center justify-center gap-1 p-1 cursor-pointer transition-all ${
                      isZone('heroDeck')
                        ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                        : 'border-[#c8a252]/25 bg-[#15111a] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Crown size={18} className={isZone('heroDeck') ? 'text-[#e8c367]' : 'text-[#c8a252]'} />
                    <span className="text-[8px] sm:text-[9px] font-cinzel font-bold uppercase text-center leading-tight">
                      Deck de Heróis
                    </span>
                  </button>

                  {/* Col 5: CT / Primordial / Runas */}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldAutoPlay(false);
                      setFieldFocusZone('statsRight');
                    }}
                    className={`rounded-[3px] border p-1 flex flex-col gap-1 cursor-pointer transition-all ${
                      isZone('statsRight')
                        ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                        : 'border-[#c8a252]/25 bg-[#120e17] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex-1 bg-[#261828] border border-pink-400/40 flex items-center justify-center gap-0.5 text-[8px] font-mono font-bold text-pink-200">
                      <ArrowDown size={8} />
                      <ArrowUp size={8} /> CT
                    </div>
                    <div className="flex-1 bg-[#29150c] border border-orange-400/40 flex items-center justify-center gap-1 text-[8px] font-mono font-bold text-orange-200">
                      <Flame size={9} /> PRIM.
                    </div>
                    <div className="flex-1 bg-[#191624] border border-slate-400/40 flex items-center justify-center gap-1 text-[8px] font-mono font-bold text-slate-200">
                      <Gem size={9} /> RUNAS
                    </div>
                  </button>

                  {/* Col 6: Zona Apagada */}
                  <button
                    type="button"
                    onClick={() => {
                      setFieldAutoPlay(false);
                      setFieldFocusZone('erasedZone');
                    }}
                    className={`rounded-[3px] border flex flex-col items-center justify-center gap-1 p-1 cursor-pointer transition-all ${
                      isZone('erasedZone')
                        ? 'border-[#e8c367] bg-[#241b12] ring-1 ring-[#e8c367]/60'
                        : 'border-[#c8a252]/25 bg-[#15111a] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Ban size={18} className={isZone('erasedZone') ? 'text-[#e8c367]' : 'text-red-400/75'} />
                    <span className="text-[8px] sm:text-[9px] font-cinzel font-bold uppercase text-center leading-tight">
                      Zona Apagada
                    </span>
                  </button>
                </div>
              </div>

              {/* Active Legend Card */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={fieldFocusZone}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mt-2.5 w-full max-w-3xl mx-auto bg-[#15111c] border border-[#e8c367]/60 px-4 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-cinzel font-bold text-sm text-[#e8c367]">
                      {activeInfo.title}
                    </span>
                    <span className="text-xs font-mono text-[#b7aa92]">· {activeInfo.subtitle}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-lore text-[#efe5d2] mt-0.5">
                    {activeInfo.desc}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        );
      }

      case 'chains': {
        const isScen1 = chainScenario === 1;
        const resolved = isScen1 ? chainStep >= 3 : chainStep >= 4;

        return (
          <div className="h-full w-full flex flex-col justify-between p-4 gap-3">
            <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setChainScenario(1)}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  isScen1
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Exemplo 1 · Nalime + Férias
              </button>
              <button
                type="button"
                onClick={() => setChainScenario(2)}
                className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border cursor-pointer ${
                  !isScen1
                    ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                    : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92]'
                }`}
              >
                Exemplo 2 · Nalime + Férias + Vlad
              </button>
              <button
                type="button"
                onClick={() => {
                  setChainStep(0);
                  window.setTimeout(() => setChainStep(1), 60);
                }}
                className="px-2.5 py-1.5 text-[11px] font-cinzel font-bold border border-[#c8a252]/40 bg-[#120e17] text-[#e8c367] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={12} /> Reproduzir
              </button>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center gap-4 min-h-0">
              <div className="flex items-center justify-center gap-2 sm:gap-5 flex-wrap">
                {chainStep >= 1 && (
                  <motion.div
                    initial={{ opacity: 0, y: 24, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                      Elo 1 · Ataque
                    </span>
                    <div className="relative">
                      <CleanCardTile
                        card={showcaseCards.nalime}
                        onClick={() => setInspectedCard(showcaseCards.nalime)}
                        className="w-24 sm:w-32"
                        highlighted={resolved && !isScen1}
                        dimmed={resolved && isScen1}
                      />
                      {resolved && isScen1 && (
                        <motion.div
                          initial={{ scale: 1.4, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="absolute inset-0 bg-[#0b090e]/75 flex items-center justify-center p-1 text-center"
                        >
                          <span className="px-2 py-1 bg-red-900 border border-red-400 text-[10px] font-cinzel font-black text-white uppercase">
                            Ataque Negado
                          </span>
                        </motion.div>
                      )}
                      {resolved && !isScen1 && (
                        <motion.div
                          initial={{ scale: 1.3, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="absolute inset-x-1 bottom-1.5 bg-[#1b2e1c] border border-emerald-400 py-0.5 text-center"
                        >
                          <span className="text-[9px] font-cinzel font-black text-emerald-200 uppercase">
                            Ataque Acontece!
                          </span>
                        </motion.div>
                      )}
                    </div>
                    <span className="text-[11px] font-lore text-[#dfd4be]">Nalime declara ataque</span>
                  </motion.div>
                )}

                {chainStep >= 2 && (
                  <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex flex-col items-center text-[#e8c367]"
                  >
                    <Link2 size={22} />
                    <span className="text-[9px] font-cinzel font-bold uppercase">Reação</span>
                  </motion.div>
                )}

                {chainStep >= 2 && (
                  <motion.div
                    initial={{ opacity: 0, y: 24, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                      Elo 2 · Negação
                    </span>
                    <div className="relative">
                      <CleanCardTile
                        card={showcaseCards.ferias}
                        onClick={() => setInspectedCard(showcaseCards.ferias)}
                        className="w-24 sm:w-32"
                        highlighted={resolved && isScen1}
                        dimmed={resolved && !isScen1}
                      />
                      {resolved && !isScen1 && (
                        <motion.div
                          initial={{ scale: 1.4, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="absolute inset-0 bg-[#0b090e]/75 flex items-center justify-center p-1 text-center"
                        >
                          <span className="px-2 py-1 bg-red-900 border border-red-400 text-[10px] font-cinzel font-black text-white uppercase">
                            Negada por Vlad
                          </span>
                        </motion.div>
                      )}
                    </div>
                    <span className="text-[11px] font-lore text-[#dfd4be]">Férias nega o ataque</span>
                  </motion.div>
                )}

                {!isScen1 && chainStep >= 3 && (
                  <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex flex-col items-center text-[#e8c367]"
                  >
                    <Link2 size={22} />
                    <span className="text-[9px] font-cinzel font-bold uppercase">5 Runas</span>
                  </motion.div>
                )}

                {!isScen1 && chainStep >= 3 && (
                  <motion.div
                    initial={{ opacity: 0, y: 24, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                      Elo 3 · Contra-Reação
                    </span>
                    <CleanCardTile
                      card={showcaseCards.vlad}
                      onClick={() => setInspectedCard(showcaseCards.vlad)}
                      className="w-24 sm:w-32"
                      highlighted={resolved}
                    />
                    <span className="text-[11px] font-lore text-[#dfd4be] text-center max-w-[140px]">
                      Vlad gasta 5 Runas e nega Férias
                    </span>
                  </motion.div>
                )}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${chainScenario}_${chainStep}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`w-full max-w-xl px-4 py-2.5 border text-center ${
                    resolved
                      ? 'bg-[#21180e] border-[#e8c367] text-[#f5ecda]'
                      : 'bg-[#120e17] border-[#c8a252]/35 text-[#dfd4be]'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-cinzel font-bold">
                    {isScen1
                      ? chainStep === 1
                        ? 'Passo 1: Nalime declara ataque.'
                        : chainStep === 2
                        ? 'Passo 2: Férias entra na corrente para negar o ataque.'
                        : 'Resolução (Elo 2 → Elo 1): Férias resolve primeiro → Ataque negado!'
                      : chainStep === 1
                      ? 'Passo 1: Nalime declara ataque.'
                      : chainStep === 2
                      ? 'Passo 2: Férias entra na corrente para negar o ataque.'
                      : chainStep === 3
                      ? 'Passo 3: Vlad ativa seu efeito, gasta 5 Runas e nega Férias!'
                      : 'Resolução (Elo 3 → Elo 2 → Elo 1): Vlad anula Férias → O ataque de Nalime acontece normalmente!'}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        );
      }

      case 'resources': {
        const resItems: { id: 'life' | 'mana' | 'ct' | 'prim' | 'runes' | 'sanity'; label: string }[] = [
          { id: 'life', label: 'Vida' },
          { id: 'mana', label: 'Mana' },
          { id: 'ct', label: 'Redução de CT' },
          { id: 'prim', label: 'Dano Primordial' },
          { id: 'runes', label: 'Runas' },
          { id: 'sanity', label: 'Sanidade (2027)' },
        ];

        return (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 gap-5">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {resItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setResourceFocus(item.id)}
                  className={`px-3 py-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                    resourceFocus === item.id
                      ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                      : 'bg-[#120e17] border-[#c8a252]/30 text-[#b7aa92] hover:text-[#f5ecda]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Generous padding so WebGL flames (PRIM.) and 148px orb auras shine without clipping */}
            <div className="w-full max-w-xl bg-[#100d15] border border-[#c8a252]/50 pt-9 pb-7 px-6 flex justify-center overflow-visible">
              <TorneioOnlineHud
                name="Mahina"
                deckLabel="Herdeiro do Caos"
                life={resourceDemoHud.life}
                mana={resourceDemoHud.mana}
                ctMod={resourceDemoHud.ctMod}
                primordial={resourceDemoHud.primordial}
                runes={resourceDemoHud.runes}
                sanity={resourceDemoHud.sanity}
                isActiveTurn={true}
                highlightKey={resourceFocus}
              />
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={resourceFocus}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="w-full max-w-xl bg-[#15111c] border border-[#e8c367]/50 p-4 text-center"
              >
                <h4 className="font-cinzel font-bold text-base text-[#e8c367] mb-1">
                  {resourceDemoHud.title}
                </h4>
                <p className="text-xs sm:text-sm font-lore text-[#efe5d2] leading-relaxed">
                  {resourceDemoHud.desc}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        );
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[150] bg-[#0b090e] text-[#f5ecda] flex flex-col h-dvh w-screen overflow-hidden select-none">
      {/* ====================================================================
          TOP SLIM NAVIGATION BAR
      ==================================================================== */}
      <header className="h-11 bg-[#120e17] border-b border-[#c8a252]/40 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen size={16} className="text-[#e8c367] shrink-0" />
          <span className="font-cinzel font-black text-xs sm:text-sm tracking-wider uppercase text-[#f5ecda] whitespace-nowrap">
            Tutorial Guiado
          </span>
          <span className="hidden md:inline text-xs font-lore text-[#b7aa92] whitespace-nowrap">
            ·{' '}
            {mode === 'chapters'
              ? '9 Duelos Guiados (1 por Deck)'
              : mode === 'deck_duel'
              ? `Duelo ${resolvedDeckDuels[activeDeckDuelId].duelNumber}/9 · ${resolvedDeckDuels[activeDeckDuelId].deckName}`
              : mode === 'lessons'
              ? `Aula ${lessonIndex + 1}/${LESSON_ORDER.length} · ${LESSON_SHORT_LABELS[currentLessonKey]}`
              : `Duelo Guiado vs Asmonious (${duelStepIndex + 1}/${DEFAULT_DUEL_STEPS.length})`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center bg-[#0b090e] border border-[#c8a252]/35 p-0.5">
            <button
              type="button"
              onClick={() => setMode('chapters')}
              className={`px-2.5 py-1 text-[10px] font-cinzel font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'chapters'
                  ? 'bg-[#2a2013] text-[#e8c367]'
                  : 'text-[#b7aa92] hover:text-[#f5ecda]'
              }`}
            >
              Fases
            </button>
            <button
              type="button"
              onClick={() => setMode('lessons')}
              className={`px-2.5 py-1 text-[10px] font-cinzel font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'lessons'
                  ? 'bg-[#2a2013] text-[#e8c367]'
                  : 'text-[#b7aa92] hover:text-[#f5ecda]'
              }`}
            >
              Aulas
            </button>
            <button
              type="button"
              onClick={() => setMode('duel')}
              className={`px-2.5 py-1 text-[10px] font-cinzel font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'duel'
                  ? 'bg-[#2a2013] text-[#e8c367]'
                  : 'text-[#b7aa92] hover:text-[#f5ecda]'
              }`}
            >
              Duelo
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openEditor}
              className="px-2.5 py-1 bg-[#1b1522] hover:bg-[#271e30] border border-[#c8a252]/55 text-[#e8c367] text-[10px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Edit2 size={11} />
              <span className="hidden sm:inline">Editar Textos</span>
            </button>
          )}

          {mode === 'duel' && (
            <>
              <button
                type="button"
                data-duel-music-toggle="true"
                onClick={() => setDuelMusicMuted((prev) => !prev)}
                className={`relative p-1.5 border transition-colors cursor-pointer ${
                  duelMusicMuted
                    ? 'bg-[#120e17] border-[#c8a252]/25 text-[#7a7060] hover:text-[#dfd4be]'
                    : 'bg-[#1c1622] border-[#c8a252]/55 text-[#e8c367] hover:bg-[#261d2e]'
                }`}
                title={duelMusicMuted ? 'Ligar música' : 'Desligar música'}
                aria-label={duelMusicMuted ? 'Ligar música' : 'Desligar música'}
              >
                <Music size={13} />
                {duelMusicMuted && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="w-[15px] h-[1.5px] bg-[#c96b6b] rotate-45 block" />
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={resetDuel}
                className="p-1.5 bg-[#17131e] hover:bg-[#241d2e] border border-[#c8a252]/35 text-[#dfd4be] hover:text-[#e8c367] cursor-pointer"
                title="Reiniciar Duelo"
              >
                <RotateCcw size={13} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 bg-[#17131e] hover:bg-[#2a1519] border border-[#c8a252]/35 text-[#dfd4be] hover:text-white cursor-pointer"
            title="Fechar Tutorial"
          >
            <X size={14} />
          </button>
        </div>
      </header>

      {/* ====================================================================
          MODE 0: 9 GUIDED DUELS ROADMAP (1 POR DECK • MAHINA VÉU #8 • INSANIS #9)
      ==================================================================== */}
      {mode === 'chapters' && (
        <div className="flex-1 min-h-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgba(200,162,82,0.08),transparent_55%),#0b090e] px-4 py-6 sm:px-8 sm:py-8">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="border-b border-[#c8a252]/25 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252]">
                  Academia de Luz e Trevas · 9 Decks Estruturais
                </p>
                <h1 className="font-cinzel font-black text-2xl sm:text-3xl text-[#f5ecda] mt-1 tracking-wide">
                  Trilha dos 9 Duelos Guiados
                </h1>
                <p className="text-xs sm:text-sm font-lore text-[#b8aa93] mt-1.5 max-w-2xl leading-relaxed">
                  Um duelo guiado para cada um dos 9 Decks Estruturais, mostrando seus combos e mecânicas na prática — culminando em Mahina Véu (#8) e Insanis (#9).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1.5 rounded-[3px] bg-[#14101b] border border-[#c8a252]/35 text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                  {isAdmin
                    ? '9 de 9 Liberados (ADM)'
                    : `${
                        1 +
                        DECK_DUEL_ORDER.filter(
                          (id) => resolvedDeckDuels[id].publishedForPublic
                        ).length
                      } de 9 Liberados`}
                </span>
              </div>
            </div>

            {/* DUELO 1 — TUTORIAL ORIGINAL INTACTO (AULAS + DUELO GUIADO VS ASMONIOUS) */}
            <div className="bg-gradient-to-br from-[#191322] via-[#120e17] to-[#17121e] border border-[#c8a252]/55 rounded-[3px] p-5 sm:p-6 shadow-[0_18px_45px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(232,195,103,0.14)]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-2.5 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-[2px] bg-[#2a2013] border border-[#e8c367]/60 text-[10px] font-cinzel font-black uppercase tracking-[0.16em] text-[#f4e5c2]">
                      Duelo 1 / 9 · Tutorial Original (Mahina vs Asmonious)
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-[0.14em] border flex items-center gap-1 ${
                        chapter1Completed
                          ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-300'
                          : 'bg-[#1c1526] border-[#c8a252]/35 text-[#e8c367]'
                      }`}
                    >
                      {chapter1Completed ? (
                        <>
                          <CheckCircle2 size={11} />
                          <span>Concluído</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={11} />
                          <span>Disponível para Todos</span>
                        </>
                      )}
                    </span>
                    <span className="text-[11px] font-mono text-[#9e917a]">
                      {LESSON_ORDER.length} aulas + Duelo Guiado vs Asmonious ({DEFAULT_DUEL_STEPS.length} etapas · Deck Herdeiro do Caos)
                    </span>
                  </div>

                  <h2 className="font-cinzel font-black text-xl sm:text-2xl text-[#f5ecda] tracking-wide">
                    Fundamentos &amp; Duelo Guiado vs Asmonious
                  </h2>
                  <p className="text-xs sm:text-sm font-lore text-[#d5c8b0] leading-relaxed max-w-2xl">
                    O tutorial clássico original mantido intacto: percorra as {LESSON_ORDER.length} aulas interativas de regras e jogue o duelo guiado completo de Mahina (Herdeiro do Caos) contra Asmonious em 4 rodadas.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0 lg:w-60">
                  <button
                    type="button"
                    onClick={() => setMode('lessons')}
                    className="ld-forged-cta px-4 py-2.5 text-xs font-cinzel font-black uppercase tracking-[0.12em] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookOpen size={14} />
                    <span>Iniciar Aulas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetDuel();
                      setMode('duel');
                    }}
                    className="px-4 py-2.5 rounded-[3px] bg-[#1a1421] hover:bg-[#251d30] border border-[#c8a252]/45 hover:border-[#e8c367] text-[#f4e5c2] text-xs font-cinzel font-bold uppercase tracking-[0.12em] flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Sword size={14} className="text-[#e8c367]" />
                    <span>Jogar Duelo vs Asmonious</span>
                  </button>
                </div>
              </div>
            </div>

            {/* DUELOS 2 A 9 — 1 PARA CADA DECK ESTRUTURAL (PENÚLTIMO: MAHINA VÉU • ÚLTIMO: INSANIS) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-cinzel font-bold uppercase tracking-[0.18em] text-[#b8aa93] flex items-center gap-2">
                  {isAdmin ? (
                    <Unlock size={13} className="text-[#e8c367]" />
                  ) : (
                    <Lock size={13} className="text-[#9e917a]" />
                  )}
                  <span>Duelos 2 a 9 · Combos &amp; Mecânicas de Cada Deck</span>
                </h3>
                <span className="text-[11px] text-[#8f826d] font-mono">
                  {isAdmin
                    ? 'Modo ADM: todos liberados para você jogar, testar e editar (bloqueados para o público até você publicar)'
                    : 'Duelos em revisão — liberados conforme validação'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {DECK_DUEL_ORDER.map((duelId) => {
                  const duel = resolvedDeckDuels[duelId];
                  const heroCard = resolveDeckDuelCard(duel.heroName, liveCards, duel.heroCode);
                  const isLockedForViewer = !isAdmin && !duel.publishedForPublic;
                  const isDone = isDeckDuelCompleted(duelId);
                  const isPenultimate = duel.duelNumber === 8;
                  const isFinalBoss = duel.duelNumber === 9;

                  return (
                    <div
                      key={duel.id}
                      aria-disabled={isLockedForViewer}
                      className={`relative rounded-[3px] p-4 flex flex-col justify-between gap-3.5 border transition ${
                        isLockedForViewer
                          ? 'bg-[#100c15] border-[#c8a252]/18 opacity-75 select-none'
                          : isFinalBoss
                          ? 'bg-gradient-to-b from-[#1e121b] to-[#120d17] border-[#e8c367]/65 hover:border-[#f4e5c2] shadow-[0_12px_32px_rgba(0,0,0,0.55)]'
                          : isPenultimate
                          ? 'bg-gradient-to-b from-[#161224] to-[#110d17] border-[#c8a252]/50 hover:border-[#e8c367] shadow-[0_12px_30px_rgba(0,0,0,0.5)]'
                          : 'bg-[#120e17] border-[#c8a252]/35 hover:border-[#e8c367]/70 shadow-[0_10px_28px_rgba(0,0,0,0.45)]'
                      }`}
                    >
                      <div className="space-y-2.5">
                        {/* Topo: Número + Status */}
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-cinzel font-black uppercase tracking-[0.12em] ${
                              isLockedForViewer
                                ? 'bg-[#17121f] border-[#c8a252]/20 text-[#9e917a]'
                                : isFinalBoss
                                ? 'bg-[#361b12] border-[#e8c367]/75 text-[#f7e5b7]'
                                : 'bg-[#241c0d] border-[#c8a252]/45 text-[#e8c367]'
                            }`}
                          >
                            Duelo {duel.duelNumber}/9
                            {isFinalBoss ? ' · Final' : isPenultimate ? ' · Penúltimo' : ''}
                          </span>

                          {isAdmin ? (
                            <span
                              className={`px-1.5 py-0.5 rounded-[2px] border text-[9px] font-cinzel font-bold uppercase tracking-[0.08em] flex items-center gap-1 ${
                                duel.publishedForPublic
                                  ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-300'
                                  : 'bg-[#241a10] border-[#c8a252]/45 text-[#e8c367]'
                              }`}
                            >
                              {duel.publishedForPublic ? (
                                <>
                                  <Unlock size={9} />
                                  <span>Público</span>
                                </>
                              ) : (
                                <>
                                  <Lock size={9} />
                                  <span>ADM</span>
                                </>
                              )}
                            </span>
                          ) : duel.publishedForPublic ? (
                            <span
                              className={`px-1.5 py-0.5 rounded-[2px] border text-[9px] font-cinzel font-bold uppercase tracking-[0.1em] flex items-center gap-1 ${
                                isDone
                                  ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-300'
                                  : 'bg-[#1c1526] border-[#c8a252]/35 text-[#e8c367]'
                              }`}
                            >
                              {isDone ? (
                                <>
                                  <CheckCircle2 size={9} />
                                  <span>Vencido</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles size={9} />
                                  <span>Liberado</span>
                                </>
                              )}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#1a1520] border border-[#94a3b8]/25 text-[9px] font-cinzel font-bold uppercase tracking-[0.1em] text-[#94a3b8] flex items-center gap-1">
                              <Lock size={9} />
                              <span>Em Revisão</span>
                            </span>
                          )}
                        </div>

                        {/* Miniatura do Herói + Nome do Deck */}
                        <div className="flex items-start gap-2.5 pt-0.5">
                          <div
                            className={`w-11 h-15 rounded-[2px] overflow-hidden border shrink-0 bg-[#0b090e] ${
                              isLockedForViewer
                                ? 'border-[#c8a252]/20 grayscale opacity-60'
                                : 'border-[#c8a252]/50'
                            }`}
                          >
                            {heroCard.imageUrl ? (
                              <img
                                src={heroCard.imageUrl}
                                alt={duel.heroName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#c8a252]">
                                <Crown size={14} />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4
                              className={`font-cinzel font-bold text-sm leading-snug ${
                                isLockedForViewer ? 'text-[#d5c8b0]' : 'text-[#f5ecda]'
                              }`}
                            >
                              {duel.deckName}
                            </h4>
                            <p className="text-[10px] font-cinzel text-[#c8a252] truncate mt-0.5">
                              {duel.heroName}
                            </p>
                            <p className="text-[10px] font-mono text-[#8f826d]">
                              {duel.steps.length} etapas · {duel.duration}
                            </p>
                          </div>
                        </div>

                        {/* Tags de combos/mecânicas */}
                        <div className="flex flex-wrap gap-1">
                          {duel.mechanicsTags.map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded-[2px] bg-[#0d0a12] border border-[#c8a252]/20 text-[9px] font-mono text-[#b8aa93]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <p
                          className={`text-[11px] font-lore leading-relaxed ${
                            isLockedForViewer ? 'text-[#8f826d]' : 'text-[#cfc2aa]'
                          }`}
                        >
                          {duel.summary}
                        </p>
                      </div>

                      {isLockedForViewer ? (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 px-3 rounded-[3px] bg-[#15111b] border border-[#c8a252]/15 text-[#7f7463] text-[10px] font-cinzel font-bold uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 cursor-not-allowed"
                        >
                          <Lock size={11} />
                          <span>Bloqueado • Em Revisão</span>
                        </button>
                      ) : isAdmin ? (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveDeckDuelId(duel.id);
                                setMode('deck_duel');
                              }}
                              className="ld-forged-cta py-2 px-2 text-[10px] font-cinzel font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Sword size={11} />
                              <span>Jogar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeckDuelEditorFeedback(null);
                                setEditingDeckDuelId(duel.id);
                              }}
                              className="py-2 px-2 rounded-[3px] bg-[#1b1523] hover:bg-[#271e32] border border-[#c8a252]/45 text-[#e8c367] text-[10px] font-cinzel font-bold uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Edit2 size={11} />
                              <span>Editar</span>
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={savingDeckDuel}
                            onClick={() => handleToggleDeckDuelPublish(duel.id)}
                            className={`w-full py-1.5 px-2 rounded-[3px] border text-[9px] font-cinzel font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                              duel.publishedForPublic
                                ? 'bg-[#1a1421] hover:bg-[#2a1919] border-[#c8a252]/30 text-[#d5c8b0]'
                                : 'bg-emerald-950/40 hover:bg-emerald-900/50 border-emerald-500/40 text-emerald-200'
                            }`}
                          >
                            {duel.publishedForPublic ? (
                              <>
                                <Lock size={10} />
                                <span>Travar p/ Público</span>
                              </>
                            ) : (
                              <>
                                <Unlock size={10} />
                                <span>Liberar p/ Público</span>
                              </>
                            )}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDeckDuelId(duel.id);
                            setMode('deck_duel');
                          }}
                          className="ld-forged-cta w-full py-2 px-3 text-[11px] font-cinzel font-black uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Sword size={12} />
                          <span>{isDone ? 'Refazer Duelo' : 'Jogar Duelo'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODE 0B: INTERACTIVE DECK GUIDED DUELS (DUELOS 2 A 9)
      ==================================================================== */}
      {mode === 'deck_duel' && (() => {
        const currentIdx = DECK_DUEL_ORDER.indexOf(activeDeckDuelId);
        const nextId =
          currentIdx >= 0 && currentIdx < DECK_DUEL_ORDER.length - 1
            ? DECK_DUEL_ORDER[currentIdx + 1]
            : null;
        const nextScenario = nextId ? resolvedDeckDuels[nextId] : null;
        const canOpenNext = Boolean(
          nextScenario && (isAdmin || nextScenario.publishedForPublic)
        );

        return (
          <TutorialDeckDuelPlayer
            scenario={resolvedDeckDuels[activeDeckDuelId]}
            liveCards={liveCards}
            isAdmin={isAdmin}
            onBackToChapters={() => setMode('chapters')}
            onOpenAdminEditor={(duelId) => {
              setDeckDuelEditorFeedback(null);
              setEditingDeckDuelId(duelId);
            }}
            onTogglePublish={handleToggleDeckDuelPublish}
            onOpenNextDuel={
              canOpenNext && nextId
                ? () => setActiveDeckDuelId(nextId)
                : undefined
            }
            nextDuelLabel={
              nextScenario
                ? `Duelo ${nextScenario.duelNumber}: ${nextScenario.deckName}`
                : undefined
            }
            savingPublish={savingDeckDuel}
          />
        );
      })()}

      {/* ====================================================================
          MODE 1: DYNAMIC ANIMATED LESSONS
      ==================================================================== */}
      {mode === 'lessons' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="bg-[#0e0b13] border-b border-[#c8a252]/25 px-3 py-1.5 flex items-center gap-1 overflow-x-auto shrink-0">
            {LESSON_ORDER.map((k, idx) => {
              const active = idx === lessonIndex;
              const passed = idx < lessonIndex;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLessonIndex(idx)}
                  className={`px-2.5 py-1 text-[10px] font-cinzel font-bold uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                      : passed
                      ? 'bg-[#15111c] border-[#c8a252]/35 text-[#c8a252]'
                      : 'bg-[#110d17] border-[#c8a252]/15 text-[#8d8270] hover:text-[#dfd4be]'
                  }`}
                >
                  {idx + 1}. {LESSON_SHORT_LABELS[k]}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] overflow-hidden">
            <div className="relative bg-[#0c0910] border-b lg:border-b-0 lg:border-r border-[#c8a252]/25 min-h-0 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentLessonKey}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="h-full w-full"
                >
                  {renderLessonStage()}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="bg-[#120e17] p-5 sm:p-6 flex flex-col justify-between min-h-0 overflow-y-auto">
              <div className="space-y-4">
                <div>
                  <span className="text-[11px] font-cinzel font-bold uppercase tracking-widest text-[#c8a252]">
                    Etapa {lessonIndex + 1} de {LESSON_ORDER.length}
                  </span>
                  <motion.h2
                    key={`title_${currentLessonKey}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="font-cinzel font-black text-xl sm:text-2xl text-[#f5ecda] mt-1 leading-tight"
                  >
                    {currentSlideText.title}
                  </motion.h2>
                  <p className="text-xs sm:text-sm font-cinzel text-[#c8a252] mt-1">
                    {currentSlideText.subtitle}
                  </p>
                </div>

                <div className="h-px bg-[#c8a252]/25" />

                <ProgressiveBeats
                  text={currentSlideText.body}
                  resetKey={currentLessonKey}
                  highlight={currentSlideText.highlight}
                />
              </div>

              <div className="pt-4 mt-4 border-t border-[#c8a252]/25 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  disabled={lessonIndex === 0}
                  onClick={() => setLessonIndex((i) => Math.max(0, i - 1))}
                  className="px-4 py-2.5 bg-[#17131e] hover:bg-[#221c2c] disabled:opacity-35 border border-[#c8a252]/35 text-xs font-cinzel font-bold uppercase tracking-wider text-[#dfd4be] flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft size={14} /> Anterior
                </button>

                {lessonIndex < LESSON_ORDER.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setLessonIndex((i) => Math.min(LESSON_ORDER.length - 1, i + 1))}
                    className="ld-forged-cta px-5 py-2.5 text-xs font-cinzel font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    Próximo <ChevronRight size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      resetDuel();
                      setMode('duel');
                    }}
                    className="ld-forged-cta px-5 py-2.5 text-xs font-cinzel font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sword size={14} /> Iniciar Duelo Guiado
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODE 2: SINGLE-SCREEN GUIDED DUEL (MAHINA VS ASMONIOUS · 4 RODADAS)
      ==================================================================== */}
      {mode === 'duel' && (
        <div
          ref={duelContainerRef}
          className="flex-1 min-h-0 flex flex-col justify-between px-2 sm:px-4 py-1.5 gap-1.5 bg-[#0a080d] overflow-hidden relative"
        >
          {/* Impact Feedback Toast */}
          <div className="absolute top-2 inset-x-0 z-[60] flex justify-center pointer-events-none">
            <AnimatePresence>
              {impactBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12 }}
                  className="px-4 py-1.5 bg-[#1b150e] border border-[#e8c367] text-[#f5ecda] font-cinzel font-bold text-xs shadow-2xl whitespace-nowrap"
                >
                  {impactBanner}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Flying Cards Layer (Every draw, play, discard & negate travels physically across the table!) */}
          <div className="absolute inset-0 z-[52] pointer-events-none overflow-hidden">
            <AnimatePresence>
              {flyingCards.map((fc) => (
                <motion.div
                  key={fc.id}
                  initial={{
                    x: fc.fromX - 32,
                    y: fc.fromY - 45,
                    scale: 0.78,
                    opacity: 0.95,
                    rotate: -8,
                  }}
                  animate={{
                    x: fc.toX - 32,
                    y: fc.toY - 45,
                    scale: [0.78, 1.12, 0.88],
                    opacity: [0.95, 1, 0.85],
                    rotate: [fc.fromX < fc.toX ? 6 : -6, 0],
                  }}
                  exit={{ opacity: 0, scale: 0.65 }}
                  transition={{ duration: fc.durationMs / 1000, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute top-0 left-0 w-[64px] aspect-[704/987]"
                >
                  {fc.purple && (
                    <div className="absolute -inset-2 rounded-md bg-purple-600/45 blur-md animate-pulse" />
                  )}
                  <img
                    src={fc.faceDown || !fc.card?.imageUrl ? CARD_BACK_URL : fc.card.imageUrl}
                    alt={fc.card?.name || 'Carta em movimento'}
                    referrerPolicy="no-referrer"
                    className={`relative w-full h-full object-cover rounded border-2 shadow-2xl ${
                      fc.purple
                        ? 'border-purple-400 shadow-[0_0_24px_rgba(168,85,247,0.85)]'
                        : 'border-[#e8c367] shadow-[0_0_20px_rgba(232,195,103,0.65)]'
                    }`}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Physical Combat Lunge & Shockwave Impact Layer */}
          <div className="absolute inset-0 z-[54] pointer-events-none overflow-hidden">
            <AnimatePresence>
              {combatStrike && (
                <React.Fragment key={combatStrike.id}>
                  {/* Lunging Attacker Card */}
                  <motion.div
                    initial={{
                      x: combatStrike.fromX - 34,
                      y: combatStrike.fromY - 48,
                      scale: 1,
                      rotate: 0,
                    }}
                    animate={{
                      x: [
                        combatStrike.fromX - 34,
                        combatStrike.toX - 34,
                        combatStrike.toX - 34,
                        combatStrike.fromX - 34,
                      ],
                      y: [
                        combatStrike.fromY - 48,
                        combatStrike.toY - 48,
                        combatStrike.toY - 48,
                        combatStrike.fromY - 48,
                      ],
                      scale: [1, 1.24, 1.15, 0.92],
                      rotate: [0, combatStrike.fromX <= combatStrike.toX ? 10 : -10, 0, 0],
                    }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: 0.78,
                      times: [0, 0.42, 0.58, 1],
                      ease: 'easeInOut',
                    }}
                    className="absolute top-0 left-0 w-[68px] aspect-[704/987]"
                  >
                    <img
                      src={combatStrike.card.imageUrl || CARD_BACK_URL}
                      alt={combatStrike.card.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded border-2 border-[#e8c367] shadow-[0_0_30px_rgba(232,195,103,0.9)]"
                    />
                  </motion.div>

                  {/* Impact Shockwave Ring + Floating Damage Number at Target */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.3 }}
                    animate={{ opacity: [0, 1, 0], scale: [0.3, 1.85, 2.3] }}
                    transition={{ delay: 0.28, duration: 0.5, ease: 'easeOut' }}
                    style={{
                      left: `${combatStrike.toX - 44}px`,
                      top: `${combatStrike.toY - 44}px`,
                    }}
                    className={`absolute w-[88px] h-[88px] rounded-full border-4 ${
                      combatStrike.isDirect
                        ? 'border-red-400 bg-red-500/25 shadow-[0_0_36px_rgba(248,113,113,0.85)]'
                        : 'border-[#e8c367] bg-[#e8c367]/25 shadow-[0_0_36px_rgba(232,195,103,0.85)]'
                    }`}
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.6 }}
                    animate={{ opacity: [0, 1, 1, 0], y: [12, -16, -28, -42], scale: [0.6, 1.35, 1.15, 0.9] }}
                    transition={{ delay: 0.3, duration: 0.52 }}
                    style={{
                      left: `${combatStrike.toX - 36}px`,
                      top: `${combatStrike.toY - 26}px`,
                    }}
                    className="absolute w-[72px] text-center font-cinzel font-black text-2xl sm:text-3xl text-red-400 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
                  >
                    {combatStrike.dmgText}
                  </motion.div>

                  {/* Mutual Combat Counter-Damage Badge on Attacker (with Lúmen -3 Shield Glow when applicable!) */}
                  {combatStrike.counterDmgText && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.7 }}
                      animate={{ opacity: [0, 1, 1, 0], y: [8, -14, -24, -36], scale: [0.7, 1.15, 1.05, 0.9] }}
                      transition={{ delay: 0.36, duration: 0.52 }}
                      style={{
                        left: `${combatStrike.fromX - 68}px`,
                        top: `${combatStrike.fromY - 24}px`,
                      }}
                      className={`absolute w-[136px] text-center font-cinzel font-black text-xs sm:text-sm px-2 py-0.5 rounded border shadow-xl whitespace-nowrap ${
                        combatStrike.lumenReduced
                          ? 'bg-[#1b160d] border-[#e8c367] text-[#fde68a]'
                          : 'bg-[#210d12] border-red-400 text-red-300'
                      }`}
                    >
                      {combatStrike.counterDmgText}
                    </motion.div>
                  )}
                </React.Fragment>
              )}
            </AnimatePresence>
          </div>

          {/* Estrategista Mahina Purple Arcane Energy Hero Summon Cinematic */}
          <AnimatePresence>
            {heroCinematic && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28 }}
                className="absolute inset-0 z-[58] bg-[radial-gradient(circle_at_center,rgba(88,28,135,0.62)_0%,rgba(12,6,22,0.86)_60%,rgba(6,4,10,0.94)_100%)] flex flex-col items-center justify-center pointer-events-none overflow-hidden"
              >
                {/* Swirling Outer Arcane Purple Rings */}
                <motion.div
                  animate={{ rotate: 360, scale: [0.85, 1.12, 1] }}
                  transition={{ rotate: { duration: 6, repeat: Infinity, ease: 'linear' }, scale: { duration: 0.6 } }}
                  className="absolute w-[340px] h-[340px] sm:w-[420px] sm:h-[420px] rounded-full border-2 border-dashed border-purple-400/60 shadow-[0_0_70px_rgba(168,85,247,0.55),inset_0_0_50px_rgba(168,85,247,0.35)]"
                />
                <motion.div
                  animate={{ rotate: -360, scale: [1.1, 0.94, 1.05] }}
                  transition={{ rotate: { duration: 4.5, repeat: Infinity, ease: 'linear' }, scale: { duration: 1.6, repeat: Infinity } }}
                  className="absolute w-[250px] h-[250px] sm:w-[310px] sm:h-[310px] rounded-full border border-fuchsia-400/70 shadow-[0_0_48px_rgba(192,132,252,0.7)]"
                />
                {/* Purple Energy Burst Flash */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: [0, 0.85, 0.35], scale: [0.4, 1.4, 1.15] }}
                  transition={{ duration: 0.7 }}
                  className="absolute w-[290px] h-[290px] rounded-full bg-purple-600/45 blur-3xl"
                />

                {/* Sweeping Enlarged Hero Card */}
                <motion.div
                  initial={{ x: -340, y: 70, scale: 0.45, rotate: -18, opacity: 0 }}
                  animate={{ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
                  exit={{ y: 120, scale: 0.35, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 170, damping: 18 }}
                  className="relative z-10 flex flex-col items-center gap-3"
                >
                  <div className="relative">
                    <div className="absolute -inset-3 rounded-xl bg-gradient-to-tr from-purple-700/70 via-fuchsia-500/40 to-purple-400/70 blur-lg animate-pulse" />
                    <img
                      src={heroCinematic.card.imageUrl || CARD_BACK_URL}
                      alt={heroCinematic.card.name}
                      referrerPolicy="no-referrer"
                      className="relative w-[178px] sm:w-[218px] aspect-[704/987] object-cover rounded-lg border-2 border-purple-300 shadow-[0_0_45px_rgba(168,85,247,0.95)]"
                    />
                  </div>
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35 }}
                    className="px-5 py-2 bg-[#160c24] border border-purple-400/80 text-center shadow-[0_0_25px_rgba(168,85,247,0.55)]"
                  >
                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-[0.22em] text-purple-300">
                      Invocação de Herói
                    </div>
                    <div className="font-cinzel font-black text-base sm:text-lg text-[#f5ecda]">
                      {heroCinematic.card.name}
                    </div>
                    <div className="text-xs font-lore text-purple-200">{heroCinematic.bonusText}</div>
                  </motion.div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Viorie Zona Morta — 3 Mahina Hero Summon Deck Search Panel */}
          <AnimatePresence>
            {deckSearchOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -10 }}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-[34] bg-[#14101c] border-2 border-[#e8c367] p-3.5 sm:p-4 shadow-[0_18px_50px_rgba(0,0,0,0.95)] max-w-[660px] w-[94%]"
              >
                <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-[#c8a252]/30">
                  <div className="flex items-center gap-2">
                    <Crown size={15} className="text-[#e8c367]" />
                    <span className="font-cinzel font-black text-xs sm:text-sm uppercase tracking-wider text-[#f5ecda]">
                      Deck de Mahina · 3 Cartas de Invocação de Herói
                    </span>
                  </div>
                  <span className="text-[10px] font-cinzel uppercase text-[#c8a252]">
                    Efeito de Viorie
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-4 items-start">
                  {[
                    {
                      card: showcaseCards.mestreManipulador,
                      heroLabel: 'Invoca: Estrategista Mahina',
                      recommended: true,
                    },
                    {
                      card: showcaseCards.sacrificioMaior,
                      heroLabel: 'Invoca: Equilíbrio Imperfeito Mahina',
                      recommended: false,
                    },
                    {
                      card: showcaseCards.coroaLumeni,
                      heroLabel: 'Invoca: Mahina - Herdeiro de Lúmeni',
                      recommended: false,
                    },
                  ].map((item) => (
                    <div
                      key={item.card.name}
                      data-tutorial-target={item.recommended ? 'deck-search-mestre' : undefined}
                      data-tutorial-slot={item.recommended ? 'deck-search-mestre' : undefined}
                      onClick={() => handlePickDeckSearchCard(item.card)}
                      className={`p-2 rounded border flex flex-col items-center text-center gap-1.5 transition-all cursor-pointer ${
                        item.recommended
                          ? 'bg-[#221830] border-[#e8c367] shadow-[0_0_24px_rgba(232,195,103,0.45)] hover:scale-[1.03]'
                          : 'bg-[#100c16] border-[#c8a252]/25 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={item.card.imageUrl || CARD_BACK_URL}
                        alt={item.card.name}
                        referrerPolicy="no-referrer"
                        className="w-[74px] sm:w-[94px] aspect-[704/987] object-cover rounded border border-[#c8a252]/40 shadow-lg"
                      />
                      <span className="font-cinzel font-bold text-[10px] sm:text-[11px] text-[#f5ecda] leading-tight">
                        {item.card.name}
                      </span>
                      <span className="text-[9px] sm:text-[10px] font-lore text-[#cfc3ab] leading-tight">
                        {item.heroLabel}
                      </span>
                      {item.recommended && (
                        <span className="px-2 py-0.5 bg-[#e8c367] text-[#14101c] font-cinzel font-black text-[9px] uppercase tracking-wider">
                          Escolher Esta
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Animated 2×D6 Dice Overlay when Três attacks (closes cleanly on Próximo!) */}
          <div className="absolute inset-0 z-[35] flex items-center justify-center pointer-events-none">
            <AnimatePresence>
              {(diceRolling || board.diceResult) && (
                <motion.div
                  data-tutorial-target="dice-modal"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.82 }}
                  transition={{ duration: 0.2 }}
                  className="bg-[#14101c] border-2 border-[#e8c367] px-6 py-4 shadow-2xl flex flex-col items-center gap-2.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-cinzel font-black uppercase tracking-wider text-[#e8c367]">
                    <Dices size={16} /> Efeito de Três · 2 Dados D6
                  </div>
                  <div className="flex items-center gap-4">
                    {[0, 1].map((dIdx) => {
                      const val = board.diceResult ? board.diceResult[dIdx] : null;
                      return (
                        <motion.div
                          key={dIdx}
                          animate={
                            diceRolling
                              ? { rotate: [0, 180, 360], scale: [1, 1.15, 1] }
                              : { rotate: 0, scale: val === 3 ? 1.12 : 1 }
                          }
                          transition={{ repeat: diceRolling ? Infinity : 0, duration: 0.4 }}
                          className={`w-14 h-14 rounded-lg border-2 flex items-center justify-center font-mono font-black text-2xl ${
                            val === 3
                              ? 'bg-[#2a2013] border-[#e8c367] text-[#e8c367] shadow-[0_0_18px_rgba(232,195,103,0.55)]'
                              : 'bg-[#1c1626] border-[#c8a252]/40 text-[#f5ecda]'
                          }`}
                        >
                          {diceRolling ? '?' : val}
                        </motion.div>
                      );
                    })}
                  </div>
                  {board.diceResult && (
                    <span className="text-xs font-lore text-[#f5ecda]">
                      Saiu <strong className="text-[#e8c367]">3</strong>! 10 de dano em Vlad (eliminado)!
                    </span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ==================== OPPONENT HALF (ASMONIOUS) ==================== */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[340px_1fr_132px] gap-2 items-center bg-[#100c15] border border-[#c8a252]/30 px-2.5 py-1.5">
            {/* Opponent Torneio Online HUD */}
            <div className="flex flex-col justify-center gap-1 min-w-0">
              <TorneioOnlineHud
                name="Asmonious"
                deckLabel="Corruptor Profano"
                life={board.botLife}
                mana={board.botMana}
                ctMod={board.botCtMod}
                primordial={board.botPrimordial}
                runes={board.botRunes}
                sanity={board.botSanity}
                isActiveTurn={board.turnOwner === 'bot'}
                compact
                dataTargetPrefix="bot-hud"
              />
              <div
                data-tutorial-slot="bot-hand"
                className="flex items-center gap-1 pl-1"
              >
                <span className="text-[9px] font-cinzel uppercase text-[#9e927c] mr-1">
                  Mão ({board.botHandCount})
                </span>
                {Array.from({ length: Math.min(5, board.botHandCount) }).map((_, i) => (
                  <img
                    key={i}
                    src={CARD_BACK_URL}
                    alt="Carta na mão do oponente"
                    referrerPolicy="no-referrer"
                    className="w-4 aspect-[704/987] rounded-[2px] border border-[#c8a252]/40 object-fill"
                  />
                ))}
              </div>
            </div>

            {/* Opponent Board Rows (Área de Efeitos top + Área de Combatentes bottom) */}
            <div className="flex flex-col gap-1.5 min-h-0 justify-center">
              <div className="grid grid-cols-6 gap-1.5">
                {board.botBack.map((slot, idx) => (
                  <div
                    key={`bot_back_${idx}`}
                    data-tutorial-slot={`bot-back-${idx}`}
                    className="h-[58px] sm:h-[66px] rounded border border-[#c8a252]/20 bg-[#0c0910] flex items-center justify-center relative"
                  >
                    {idx === 0 && !slot && (
                      <span className="text-[8px] font-cinzel uppercase text-[#6e6456] text-center px-1">
                        Área de Efeitos
                      </span>
                    )}
                    {slot && (
                      <CleanCardTile
                        card={slot.card}
                        onClick={() => setInspectedCard(slot.card)}
                        className="w-[38px] sm:w-[44px]"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {board.botFront.map((slot, idx) => {
                  const isAttackTarget =
                    Boolean(slot) &&
                    currentDuelStepSpec.kind === 'action' &&
                    currentDuelStepSpec.targetId === `bot-front-${idx}`;
                  const statsChanged =
                    slot &&
                    (slot.currentAtk !== (slot.card.attack || 0) ||
                      slot.currentHp !== (slot.card.defense || 0));
                  return (
                    <div
                      key={`bot_front_${idx}`}
                      data-tutorial-target={`bot-front-${idx}`}
                      data-tutorial-slot={`bot-front-${idx}`}
                      className={`h-[78px] sm:h-[88px] rounded border flex items-center justify-center relative overflow-visible transition-colors ${
                        isAttackTarget
                          ? 'border-red-400 bg-[#2d1018] shadow-[0_0_20px_rgba(248,113,113,0.45)]'
                          : slot?.pendingNegate
                          ? 'border-red-400/80 bg-[#260f16]'
                          : 'border-[#c8a252]/30 bg-[#140e19]'
                      }`}
                    >
                      {idx === 0 && !slot && (
                        <span className="text-[8px] font-cinzel uppercase text-[#7a6d5c] text-center px-1">
                          Combatentes
                        </span>
                      )}
                      <AnimatePresence>
                        {slot && (
                          <motion.div
                            key={slot.uid}
                            initial={{ scale: 0.82, y: -14, opacity: 0 }}
                            animate={{ scale: 1, y: 0, opacity: 1 }}
                            exit={{ scale: 0.65, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                            className="relative flex items-center justify-center"
                          >
                            <CleanCardTile
                              card={slot.card}
                              onClick={() => handleBotFieldCardClick(slot)}
                              className="w-[48px] sm:w-[56px]"
                              highlighted={Boolean(slot.pendingNegate) || isAttackTarget}
                            />
                            {isAttackTarget && (
                              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 bg-red-900 border border-[#e8c367] text-[8px] font-cinzel font-black uppercase text-[#f5ecda] whitespace-nowrap shadow-md animate-pulse">
                                Atacar Alvo
                              </span>
                            )}
                            {!isAttackTarget && slot.pendingNegate && (
                              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 bg-red-950 border border-red-400 text-[8px] font-cinzel font-bold uppercase text-red-200 whitespace-nowrap shadow-md">
                                Invocando
                              </span>
                            )}
                            {statsChanged && (
                              <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 bg-[#16111e] border border-[#e8c367] text-[8px] font-mono font-bold text-[#f5ecda] whitespace-nowrap">
                                Ataque {slot.currentAtk} · Vida {slot.currentHp}
                              </span>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Opponent Side Stacks */}
            <div className="hidden lg:grid grid-cols-2 gap-1.5 h-full items-center">
              <div
                data-tutorial-slot="bot-deck"
                className="p-1.5 bg-[#0c0910] border border-[#c8a252]/25 flex flex-col items-center justify-center text-center"
              >
                <Layers size={13} className="text-[#c8a252]" />
                <span className="text-[8px] font-cinzel text-[#b7aa92] mt-0.5">Deck</span>
                <span className="text-xs font-mono font-bold text-[#f5ecda] tabular-nums">
                  {board.botDeckCount}
                </span>
              </div>
              <button
                type="button"
                data-tutorial-slot="bot-graveyard"
                onClick={() =>
                  setInspectedZoneModal({
                    title: 'Zona Morta de Asmonious',
                    cards: board.botGraveyard,
                  })
                }
                className="p-1.5 bg-[#0c0910] hover:bg-[#181220] border border-[#c8a252]/25 flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <Skull size={13} className="text-[#c8a252]" />
                <span className="text-[8px] font-cinzel text-[#b7aa92] mt-0.5">Z. Morta</span>
                <span className="text-xs font-mono font-bold text-[#f5ecda] tabular-nums">
                  {board.botGraveyard.length}
                </span>
              </button>
              <button
                type="button"
                data-tutorial-slot="bot-banished"
                onClick={() =>
                  setInspectedZoneModal({
                    title: 'Zona Apagada de Asmonious',
                    cards: board.botBanished,
                  })
                }
                className="col-span-2 p-1 bg-[#0c0910] hover:bg-[#181220] border border-[#c8a252]/20 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Ban size={11} className="text-[#9e927c]" />
                <span className="text-[8px] font-cinzel text-[#b7aa92]">
                  Z. Apagada: <strong className="text-[#f5ecda]">{board.botBanished.length}</strong>
                </span>
              </button>
            </div>
          </div>

          {/* ==================== CLEAN CENTER TURN & ACTION BAR ==================== */}
          <div className="h-[44px] bg-[#14101c] border border-[#c8a252]/45 px-3 flex items-center justify-between gap-3 shrink-0 z-20">
            <div
              data-tutorial-target="round-indicator"
              data-tutorial-slot="round-indicator"
              className="flex items-center gap-2.5 text-xs font-cinzel font-bold px-2 py-0.5 rounded"
            >
              <span className="text-[#e8c367] tabular-nums">Rodada {board.round}</span>
              <span className="text-[#6e6456]">·</span>
              <span className="text-[#f5ecda]">
                {board.turnOwner === 'player' ? 'Seu Turno (Mahina)' : 'Turno de Asmonious'}
              </span>
              <span className="hidden sm:inline text-[#6e6456]">·</span>
              <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[#b7aa92]">
                Etapa {duelStepIndex + 1}/{DEFAULT_DUEL_STEPS.length}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {duelStepIndex === 1 && (
                <button
                  type="button"
                  data-tutorial-target="mulligan-btn"
                  disabled={mulliganAnimating}
                  onClick={handleMulligan}
                  className="ld-forged-cta px-4 py-1.5 text-xs font-cinzel font-black uppercase tracking-wider cursor-pointer whitespace-nowrap"
                >
                  {mulliganAnimating ? 'Trocando...' : 'Usar Mulligan'}
                </button>
              )}
              {(duelStepIndex === 6 || duelStepIndex === 34) && (
                <button
                  type="button"
                  data-tutorial-target="pass-turn-btn"
                  onClick={handlePassTurn}
                  className="ld-forged-cta px-4 py-1.5 text-xs font-cinzel font-black uppercase tracking-wider cursor-pointer whitespace-nowrap"
                >
                  Passar Turno
                </button>
              )}
            </div>
          </div>

          {/* ==================== PLAYER HALF (MAHINA) ==================== */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[340px_1fr_132px] gap-2 items-center bg-[#100c15] border border-[#c8a252]/35 px-2.5 py-1.5">
            {/* Player Torneio Online HUD */}
            <div className="flex flex-col justify-center min-w-0">
              <TorneioOnlineHud
                name="Mahina"
                deckLabel="Herdeiro do Caos"
                life={board.playerLife}
                mana={board.playerMana}
                ctMod={board.playerCtMod}
                primordial={board.playerPrimordial}
                runes={board.playerRunes}
                sanity={board.playerSanity}
                isActiveTurn={board.turnOwner === 'player'}
                compact
                dataTargetPrefix="player-hud"
                highlightKey={
                  currentDuelStepSpec.targetId === 'player-hud-mana'
                    ? 'mana'
                    : currentDuelStepSpec.targetId === 'player-hud-life'
                    ? 'life'
                    : currentDuelStepSpec.targetId === 'player-hud-ct'
                    ? 'ct'
                    : null
                }
              />
            </div>

            {/* Player Board Rows (Área de Combatentes top + Área de Efeitos bottom) */}
            <div className="flex flex-col gap-1.5 min-h-0 justify-center">
              <div className="grid grid-cols-6 gap-1.5">
                {board.playerFront.map((slot, idx) => {
                  const isTarget = slot ? isFieldCardHighlighted(slot) : false;
                  const isSelectedAttacker = Boolean(slot && selectedAttackerUid === slot.uid);
                  const isEstrategista = Boolean(
                    slot && normalizeName(slot.card.name).includes('estrategista mahina')
                  );
                  const targetId = slot ? getFieldCardTargetId(slot) : undefined;
                  const statsChanged =
                    slot &&
                    (slot.currentAtk !== (slot.card.attack || 0) ||
                      slot.currentHp !== (slot.card.defense || 0));
                  return (
                    <div
                      key={`player_front_${idx}`}
                      data-tutorial-target={targetId}
                      data-tutorial-slot={`player-front-${idx}`}
                      className={`h-[78px] sm:h-[88px] rounded border flex items-center justify-center relative overflow-visible transition-colors ${
                        isSelectedAttacker
                          ? 'border-[#e8c367] bg-[#261c0f]'
                          : isEstrategista
                          ? 'border-purple-400/75 bg-[#1b1026]'
                          : 'border-[#c8a252]/35 bg-[#140e19]'
                      }`}
                    >
                      {idx === 0 && !slot && (
                        <span className="text-[8px] font-cinzel uppercase text-[#7a6d5c] text-center px-1">
                          Combatentes
                        </span>
                      )}
                      <AnimatePresence>
                        {slot && (
                          <motion.div
                            key={slot.uid}
                            initial={{ scale: 0.82, y: 16, opacity: 0 }}
                            animate={{
                              scale: isSelectedAttacker ? 1.08 : 1,
                              y: isSelectedAttacker ? -5 : 0,
                              opacity: 1,
                            }}
                            exit={{ scale: 0.65, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                            className="relative flex items-center justify-center"
                          >
                            {/* Persistent subtle purple arcane energy aura around Estrategista Mahina */}
                            {isEstrategista && (
                              <motion.div
                                animate={{
                                  opacity: [0.45, 0.82, 0.45],
                                  scale: [0.97, 1.07, 0.97],
                                }}
                                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                                className="absolute -inset-2 rounded-md bg-gradient-to-tr from-purple-700/60 via-fuchsia-500/35 to-purple-400/60 blur-md pointer-events-none"
                              />
                            )}
                            <CleanCardTile
                              card={slot.card}
                              onClick={() => handleFieldCardClick(slot)}
                              className="w-[48px] sm:w-[56px] relative z-10"
                              highlighted={isTarget || isSelectedAttacker}
                              dimmed={Boolean(slot.hasAttacked) && !isTarget}
                            />
                            {isSelectedAttacker && (
                              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 bg-[#2a2013] border border-[#e8c367] text-[8px] font-cinzel font-black uppercase text-[#e8c367] whitespace-nowrap shadow-md">
                                Atacante
                              </span>
                            )}
                            {statsChanged && (
                              <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 bg-[#16111e] border border-[#e8c367] text-[8px] font-mono font-bold text-[#f5ecda] whitespace-nowrap">
                                Ataque {slot.currentAtk} · Vida {slot.currentHp}
                              </span>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {board.playerBack.map((slot, idx) => (
                  <div
                    key={`player_back_${idx}`}
                    data-tutorial-slot={`player-back-${idx}`}
                    className="h-[58px] sm:h-[66px] rounded border border-[#c8a252]/22 bg-[#0c0910] flex items-center justify-center relative"
                  >
                    {idx === 0 && !slot && (
                      <span className="text-[8px] font-cinzel uppercase text-[#6e6456] text-center px-1">
                        Área de Efeitos
                      </span>
                    )}
                    {slot && (
                      <CleanCardTile
                        card={slot.card}
                        onClick={() => setInspectedCard(slot.card)}
                        className="w-[38px] sm:w-[44px]"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Player Decks & Zones */}
            <div className="hidden lg:grid grid-cols-2 gap-1.5 h-full items-center">
              <div
                data-tutorial-target="player-deck"
                data-tutorial-slot="player-deck"
                className="p-1.5 bg-[#0c0910] border border-[#c8a252]/30 flex flex-col items-center justify-center text-center"
              >
                <Layers size={13} className="text-[#e8c367]" />
                <span className="text-[8px] font-cinzel text-[#b7aa92] mt-0.5">Deck</span>
                <span className="text-xs font-mono font-bold text-[#f5ecda] tabular-nums">
                  {board.playerDeckCount}
                </span>
              </div>
              <button
                type="button"
                data-tutorial-slot="player-hero-deck"
                onClick={() =>
                  setInspectedZoneModal({
                    title: 'Seu Deck de Heróis',
                    cards: board.playerHeroDeck,
                  })
                }
                className="p-1.5 bg-[#0c0910] hover:bg-[#1a1524] border border-[#e8c367]/45 flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <Crown size={13} className="text-[#e8c367]" />
                <span className="text-[8px] font-cinzel text-[#e8c367] mt-0.5">Heróis</span>
                <span className="text-xs font-mono font-bold text-[#f5ecda] tabular-nums">
                  {board.playerHeroDeck.length}
                </span>
              </button>
              <button
                type="button"
                data-tutorial-slot="player-graveyard"
                onClick={() =>
                  setInspectedZoneModal({
                    title: 'Sua Zona Morta',
                    cards: board.playerGraveyard,
                  })
                }
                className="p-1.5 bg-[#0c0910] hover:bg-[#1a1524] border border-[#c8a252]/25 flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <Skull size={12} className="text-[#c8a252]" />
                <span className="text-[8px] font-cinzel text-[#b7aa92] mt-0.5">Z. Morta</span>
                <span className="text-xs font-mono font-bold text-[#f5ecda] tabular-nums">
                  {board.playerGraveyard.length}
                </span>
              </button>
              <button
                type="button"
                data-tutorial-slot="player-banished"
                onClick={() =>
                  setInspectedZoneModal({
                    title: 'Sua Zona Apagada',
                    cards: board.playerBanished,
                  })
                }
                className="p-1.5 bg-[#0c0910] hover:bg-[#1a1524] border border-[#c8a252]/25 flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <Ban size={12} className="text-[#9e927c]" />
                <span className="text-[8px] font-cinzel text-[#b7aa92] mt-0.5">Z. Apagada</span>
                <span className="text-xs font-mono font-bold text-[#f5ecda] tabular-nums">
                  {board.playerBanished.length}
                </span>
              </button>
            </div>
          </div>

          {/* ==================== DYNAMIC FANNED PLAYER HAND (ZERO SCROLL) ==================== */}
          <div className="relative h-[108px] sm:h-[120px] shrink-0 flex items-end justify-center overflow-visible pb-1 z-20">
            <AnimatePresence mode="popLayout">
              <div
                data-tutorial-target="mulligan-hand"
                data-tutorial-slot="mulligan-hand"
                className="flex items-end justify-center px-3 py-1"
              >
                {board.playerHand.map((inst, idx) => {
                  const total = board.playerHand.length;
                  const mid = (total - 1) / 2;
                  const offset = idx - mid;
                  const angle = Math.max(-14, Math.min(14, offset * (total > 6 ? 3 : 4.2)));
                  const archY = Math.min(14, Math.abs(offset) * 3);
                  const highlighted = isHandCardHighlighted(inst);
                  const handTargetId = getHandCardTargetId(inst);

                  return (
                    <motion.div
                      key={inst.uid}
                      data-tutorial-target={handTargetId}
                      data-tutorial-slot={handTargetId}
                      layout
                      initial={{ opacity: 0, y: 50, scale: 0.78, rotate: 0 }}
                      animate={{
                        opacity: mulliganAnimating ? 0 : 1,
                        y: highlighted ? archY - 10 : archY,
                        rotate: highlighted ? 0 : angle,
                        scale: 1,
                      }}
                      exit={{ opacity: 0, y: 40, scale: 0.78 }}
                      whileHover={
                        highlighted
                          ? {
                              y: archY - 14,
                              rotate: 0,
                              scale: 1.05,
                              zIndex: 60,
                              transition: { type: 'spring', stiffness: 360, damping: 24 },
                            }
                          : {
                              y: -22,
                              rotate: 0,
                              scale: 1.15,
                              zIndex: 60,
                              transition: { type: 'spring', stiffness: 360, damping: 22 },
                            }
                      }
                      transition={{
                        type: 'spring',
                        stiffness: 260,
                        damping: 22,
                        delay: idx * 0.03,
                      }}
                      style={{
                        marginLeft: idx === 0 ? 0 : total > 6 ? -18 : -10,
                        zIndex: highlighted ? 35 : 10 + idx,
                      }}
                      className="relative"
                    >
                      <CleanCardTile
                        card={inst.card}
                        onClick={() => handlePlayHandCard(inst)}
                        className="w-[70px] sm:w-[80px] shadow-2xl"
                        highlighted={highlighted}
                      />
                    </motion.div>
                  );
                })}
              </div>
            </AnimatePresence>
          </div>

          {/* ==================== COMPACT ZERO-BLUR COACH-MARK OVERLAY ==================== */}
          <TutorialCoachOverlay
            containerRef={duelContainerRef}
            stepIndex={duelStepIndex}
            totalSteps={DEFAULT_DUEL_STEPS.length}
            stepSpec={currentDuelStepSpec}
            stepText={currentDuelStepText}
            onNext={handleAdvanceExplainStep}
            disabled={
              duelFinished ||
              diceRolling ||
              mulliganAnimating ||
              Boolean(heroCinematic) ||
              Boolean(combatStrike) ||
              actionLocked
            }
            measureVersion={`${duelStepIndex}_${board.round}_${board.playerHand.length}_${board.playerFront.filter(Boolean).length}_${board.botFront.filter(Boolean).length}_${board.diceResult ? 'dice' : 'nodice'}_${deckSearchOpen ? 'search' : 'nosearch'}`}
          />

          {/* Victory Modal Overlay (No "Duelo Livre vs Bot" button) */}
          <AnimatePresence>
            {duelFinished && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-[70] bg-[#0b090e]/95 flex items-center justify-center p-4"
              >
                <motion.div
                  initial={{ scale: 0.9, y: 16 }}
                  animate={{ scale: 1, y: 0 }}
                  className="bg-[#14101b] border-2 border-[#e8c367] max-w-md w-full p-6 text-center space-y-4 shadow-2xl"
                >
                  <div className="w-12 h-12 mx-auto bg-[#2a2013] border border-[#e8c367] flex items-center justify-center text-[#e8c367]">
                    <Trophy size={24} />
                  </div>
                  <h3 className="font-cinzel font-black text-xl text-[#f5ecda]">
                    Vitória! Tutorial Concluído!
                  </h3>
                  <p className="text-sm font-lore text-[#dfd4be] leading-relaxed">
                    Você zerou a Vida de Asmonious (20 → 0) dominando Mulligan, compras de turno, ordem de virada de rodada, geração de Runas, redução permanente de CT, Equipamento no campo inimigo, busca de Herói de Viorie, Estrategista Mahina, dados de Três, Eizen e ataques diretos!
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={resetDuel}
                      className="ld-forged-cta px-5 py-2 text-xs font-cinzel font-black uppercase cursor-pointer"
                    >
                      Jogar Novamente
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('chapters')}
                      className="px-4 py-2 bg-[#1a1421] hover:bg-[#251d30] border border-[#c8a252]/45 text-xs font-cinzel font-bold uppercase text-[#e8c367] cursor-pointer"
                    >
                      Ver Fases
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 bg-[#120e17] border border-[#c8a252]/35 text-xs font-cinzel font-bold uppercase text-[#dfd4be] hover:text-[#f5ecda] cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* ====================================================================
          CARD INSPECTOR MODAL
      ==================================================================== */}
      <AnimatePresence>
        {inspectedCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedCard(null)}
            className="fixed inset-0 z-[170] bg-black/85 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#14101b] border border-[#c8a252]/65 max-w-xl w-full p-5 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-4 shadow-2xl"
            >
              <img
                src={inspectedCard.imageUrl || CARD_BACK_URL}
                alt={inspectedCard.name}
                referrerPolicy="no-referrer"
                className="w-48 sm:w-full mx-auto aspect-[704/987] object-cover rounded border border-[#c8a252]/40"
              />
              <div className="flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-cinzel font-black text-lg text-[#f5ecda]">
                      {inspectedCard.name}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setInspectedCard(null)}
                      className="text-[#b7aa92] hover:text-white cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="text-xs font-cinzel text-[#e8c367]">
                    {inspectedCard.type} · CT {inspectedCard.ct}
                    {(inspectedCard.type === 'Combatente' || inspectedCard.type === 'Herói') &&
                      ` · Ataque ${inspectedCard.attack ?? 0} · Vida ${inspectedCard.defense ?? 0}`}
                  </div>
                  {inspectedCard.archetype && (
                    <div className="text-xs font-lore text-[#cfc3ab]">
                      Arquétipo: {inspectedCard.archetype}
                    </div>
                  )}
                  <p className="text-sm font-lore text-[#efe5d2] leading-relaxed whitespace-pre-line">
                    {inspectedCard.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedCard(null)}
                  className="px-4 py-2 bg-[#1c1624] border border-[#c8a252]/40 text-xs font-cinzel font-bold uppercase text-[#f5ecda] cursor-pointer self-end"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ====================================================================
          ZONE INSPECTOR MODAL
      ==================================================================== */}
      <AnimatePresence>
        {inspectedZoneModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedZoneModal(null)}
            className="fixed inset-0 z-[165] bg-black/85 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#14101b] border border-[#c8a252]/65 max-w-2xl w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#c8a252]/25 pb-2.5">
                <h4 className="font-cinzel font-bold text-base text-[#e8c367]">
                  {inspectedZoneModal.title} ({inspectedZoneModal.cards.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setInspectedZoneModal(null)}
                  className="text-[#b7aa92] hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              {inspectedZoneModal.cards.length === 0 ? (
                <p className="text-sm font-lore text-[#b7aa92] py-8 text-center">
                  Nenhuma carta nesta zona no momento.
                </p>
              ) : (
                <div className="flex flex-wrap gap-3 justify-center max-h-[60vh] overflow-y-auto py-1">
                  {inspectedZoneModal.cards.map((c, idx) => (
                    <CleanCardTile
                      key={`${c.name}_${idx}`}
                      card={c}
                      onClick={() => setInspectedCard(c)}
                      className="w-28"
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ====================================================================
          ADMIN TEXT EDITOR MODAL
      ==================================================================== */}
      {isAdmin && isEditorOpen && (
        <div
          onClick={() => setIsEditorOpen(false)}
          className="fixed inset-0 z-[180] bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#14101b] border border-[#c8a252]/70 max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[#c8a252]/30 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit2 size={16} className="text-[#e8c367]" />
                <h3 className="font-cinzel font-bold text-sm uppercase tracking-wider text-[#f5ecda]">
                  Editar Textos do Tutorial
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="text-[#b7aa92] hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectEditorTarget('slides', LESSON_ORDER[0])}
                  className={`px-3 py-1.5 text-xs font-cinzel font-bold uppercase border cursor-pointer ${
                    editorTab === 'slides'
                      ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                      : 'bg-[#100d15] border-[#c8a252]/30 text-[#b7aa92]'
                  }`}
                >
                  Aulas ({LESSON_ORDER.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectEditorTarget('duel', '0')}
                  className={`px-3 py-1.5 text-xs font-cinzel font-bold uppercase border cursor-pointer ${
                    editorTab === 'duel'
                      ? 'bg-[#2a2013] border-[#e8c367] text-[#f5ecda]'
                      : 'bg-[#100d15] border-[#c8a252]/30 text-[#b7aa92]'
                  }`}
                >
                  Etapas do Duelo ({DEFAULT_DUEL_STEPS.length})
                </button>
              </div>

              <div>
                <label className="block text-xs font-cinzel font-bold text-[#c8a252] mb-1">
                  Selecionar Etapa
                </label>
                <select
                  value={editorTargetKey}
                  onChange={(e) => handleSelectEditorTarget(editorTab, e.target.value)}
                  className="w-full bg-[#0c0910] border border-[#c8a252]/40 px-3 py-2 text-sm text-[#f5ecda]"
                >
                  {editorTab === 'slides'
                    ? LESSON_ORDER.map((k, idx) => (
                        <option key={k} value={k}>
                          {idx + 1}. {LESSON_SHORT_LABELS[k]}
                        </option>
                      ))
                    : DEFAULT_DUEL_STEPS.map((st, idx) => (
                        <option key={idx} value={String(idx)}>
                          Etapa {idx + 1} · {st.title}
                        </option>
                      ))}
                </select>
              </div>

              {editorTab === 'slides' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Título</label>
                    <input
                      type="text"
                      value={draftSlide.title}
                      onChange={(e) => setDraftSlide((p) => ({ ...p, title: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Subtítulo</label>
                    <input
                      type="text"
                      value={draftSlide.subtitle}
                      onChange={(e) => setDraftSlide((p) => ({ ...p, subtitle: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">
                      Texto (cada linha aparece progressivamente)
                    </label>
                    <textarea
                      rows={5}
                      value={draftSlide.body}
                      onChange={(e) => setDraftSlide((p) => ({ ...p, body: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Destaque</label>
                    <input
                      type="text"
                      value={draftSlide.highlight}
                      onChange={(e) => setDraftSlide((p) => ({ ...p, highlight: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Rótulo</label>
                    <input
                      type="text"
                      value={draftDuelStep.tag}
                      onChange={(e) => setDraftDuelStep((p) => ({ ...p, tag: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Título</label>
                    <input
                      type="text"
                      value={draftDuelStep.title}
                      onChange={(e) => setDraftDuelStep((p) => ({ ...p, title: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Explicação</label>
                    <textarea
                      rows={3}
                      value={draftDuelStep.body}
                      onChange={(e) => setDraftDuelStep((p) => ({ ...p, body: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-cinzel text-[#c8a252] mb-1">Objetivo</label>
                    <input
                      type="text"
                      value={draftDuelStep.goal}
                      onChange={(e) => setDraftDuelStep((p) => ({ ...p, goal: e.target.value }))}
                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 px-3 py-2 text-sm text-[#f5ecda]"
                    />
                  </div>
                </div>
              )}

              {editorFeedback && (
                <div className="px-3 py-2 bg-[#1a2417] border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> {editorFeedback}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[#c8a252]/30 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 bg-[#100d15] border border-[#c8a252]/30 text-xs font-cinzel font-bold uppercase text-[#b7aa92] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingEditor}
                onClick={handleSaveEditor}
                className="ld-forged-cta px-4 py-2 text-xs font-cinzel font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={13} /> {savingEditor ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          ADMIN EDITOR MODAL — DUELOS GUIADOS DOS DECKS (DUELOS 2 A 9)
      ==================================================================== */}
      {isAdmin && editingDeckDuelId && (
        <DeckDuelAdminEditorModal
          scenario={resolvedDeckDuels[editingDeckDuelId]}
          saving={savingDeckDuel}
          feedback={deckDuelEditorFeedback}
          onClose={() => setEditingDeckDuelId(null)}
          onSave={handleSaveDeckDuel}
        />
      )}
    </div>
  );
};
