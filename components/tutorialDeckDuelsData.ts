import { CardData, CardType } from '../types';

export type DeckDuelId =
  | 'o_escolhido'
  | 'mundo_em_chamas'
  | 'corruptor_profano'
  | 'deusa_da_lua'
  | 'mechs_e_mangas'
  | 'principe_do_macroverso'
  | 'mahina_veu'
  | 'insanis';

export const DECK_DUEL_ORDER: DeckDuelId[] = [
  'o_escolhido',
  'mundo_em_chamas',
  'corruptor_profano',
  'deusa_da_lua',
  'mechs_e_mangas',
  'principe_do_macroverso',
  'mahina_veu',
  'insanis',
];

export interface BoardUnitSpec {
  name: string;
  code?: string;
  atk: number;
  hp: number;
  maxHp?: number;
  isHero?: boolean;
  equippedNames?: string[];
  note?: string;
}

export interface HandCardSpec {
  name: string;
  code?: string;
  effectiveCt?: number;
}

export interface DuelSnapshot {
  round: number;
  playerLife: number;
  playerMana: number;
  playerRunes: number;
  enemyLife: number;
  enemyMana: number;
  enemyRunes: number;
  playerHand: HandCardSpec[];
  playerFront: BoardUnitSpec[];
  playerEffects: string[];
  enemyFront: BoardUnitSpec[];
  enemyEffects: string[];
  playerDead: string[];
  playerBanished: string[];
}

export type DeckDuelStepKind =
  | 'explain'
  | 'play_hand'
  | 'use_ally'
  | 'attack_enemy'
  | 'attack_direct';

export interface DeckDuelStep {
  id: string;
  kind: DeckDuelStepKind;
  tag: string;
  title: string;
  body: string;
  goal: string;
  /** Exact card name to click in hand (for play_hand) or on your board (for use_ally / attack_*) */
  targetCardName?: string;
  /** Exact enemy unit name to target (for attack_enemy) */
  targetEnemyName?: string;
  /** Cinematic banner displayed when completing this step */
  impactBanner?: string;
  /** Board state BEFORE the player completes this step */
  board: DuelSnapshot;
}

export interface DeckDuelScenario {
  id: DeckDuelId;
  duelNumber: number; // 2..9 (1 is Herdeiro do Caos)
  deckName: string;
  heroName: string;
  heroCode?: string;
  opponentName: string;
  duration: string;
  mechanicsTags: string[];
  summary: string;
  publishedForPublic: boolean;
  victoryMessage: string;
  steps: DeckDuelStep[];
}

export interface DeckDuelStepOverride {
  tag?: string;
  title?: string;
  body?: string;
  goal?: string;
  impactBanner?: string;
}

export interface DeckDuelOverride {
  title?: string;
  deckName?: string;
  duration?: string;
  summary?: string;
  victoryMessage?: string;
  publishedForPublic?: boolean;
  steps?: Record<string, DeckDuelStepOverride>;
}

export type DeckDuelsOverrides = Partial<Record<DeckDuelId, DeckDuelOverride>>;

const normalizeKey = (s?: string | null) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Fallback cards for expansions loaded primarily from Firestore (e.g. Invasão do Caos / Deck Véu) */
const FALLBACK_CARDS: Record<string, Partial<CardData>> = {
  '2026/0001/00301': {
    code: '2026/0001/00301',
    name: 'Mahina - O Arauto do Véu',
    type: 'Herói' as CardType,
    archetype: 'Véu / Caos / Macroversal',
    collection: 'Invasão do Caos',
    ct: 6,
    attack: 8,
    defense: 9,
    description:
      'Reduz em 4 o CT dos combatentes do Véu em sua mão e reduz o custo de «A SENHORA DO VÉU» para 1. Precisa de 4 cartas com Arquétipo Véu em campo para se manter estável sem ser enviado à Zona Apagada.',
  },
  '2026/0001/00302': {
    code: '2026/0001/00302',
    name: 'Arthemiel do Véu',
    type: 'Combatente' as CardType,
    archetype: 'Véu',
    collection: 'Invasão do Caos',
    ct: 5,
    attack: 5,
    defense: 6,
    description:
      'Caso «Mahina - O Arauto do Véu» esteja em campo, o CT desta carta é reduzido em 4. Pressiona a linha de frente inimiga em conjunto com outros combatentes Véu.',
  },
  '2026/0001/00304': {
    code: '2026/0001/00304',
    name: 'Eizen do Véu',
    type: 'Combatente' as CardType,
    archetype: 'Véu / Lúmen',
    collection: 'Invasão do Caos',
    ct: 6,
    attack: 6,
    defense: 6,
    description:
      'Caso «Mahina - O Arauto do Véu» esteja em campo, o CT desta carta é reduzido em 4.',
  },
  '2026/0001/00306': {
    code: '2026/0001/00306',
    name: 'Crystal Caótica do Véu',
    type: 'Combatente' as CardType,
    archetype: 'Véu / Caos / Cósmico / Sortudo',
    collection: 'Invasão do Caos',
    ct: 7,
    attack: 4,
    defense: 7,
    description:
      'Caso um Herói com «Véu» em seu nome esteja em campo, o CT desta carta é reduzido em 4. Recebe +5 de ataque para cada carta no campo inimigo.',
  },
  '2026/0001/00309': {
    code: '2026/0001/00309',
    name: 'RYURAN',
    type: 'Combatente' as CardType,
    archetype: 'Véu / Macroversal / Insano',
    collection: 'Invasão do Caos',
    ct: 6,
    attack: 5,
    defense: 8,
    description:
      'Para cada combatente com Arquétipo Véu do seu lado do campo ou suas Zonas, esta carta recebe +3 de ataque.',
  },
  '2026/0001/00312': {
    code: '2026/0001/00312',
    name: 'A SENHORA DO VÉU',
    type: 'Combatente' as CardType,
    archetype: 'Véu / Macroversal',
    collection: 'Invasão do Caos',
    ct: 9,
    attack: 9,
    defense: 9,
    description:
      'O custo desta carta se torna 1 caso «Mahina - O Arauto do Véu» esteja em campo.',
  },
  '2026/0001/00313': {
    code: '2026/0001/00313',
    name: 'O HORROR DO VÉU',
    type: 'Herói' as CardType,
    archetype: 'Véu / Caos',
    collection: 'Invasão do Caos',
    ct: 8,
    attack: 10,
    defense: 10,
    description:
      'Enquanto esta carta estiver em campo, os combatentes inimigos perdem seus Arquétipos.',
  },
};

export function resolveDeckDuelCard(
  name: string,
  liveCards: CardData[],
  code?: string
): CardData {
  if (code) {
    const byCode = liveCards.find((c) => c.code === code && !c.isVariation);
    if (byCode) return byCode;
    const byCodeAny = liveCards.find((c) => c.code === code);
    if (byCodeAny) return byCodeAny;
  }

  const target = normalizeKey(name);
  const exact = liveCards.find(
    (c) => normalizeKey(c.name) === target && !c.isVariation
  );
  if (exact) return exact;

  const exactAny = liveCards.find((c) => normalizeKey(c.name) === target);
  if (exactAny) return exactAny;

  const partial = liveCards.find(
    (c) =>
      !c.isVariation &&
      (normalizeKey(c.name).includes(target) || target.includes(normalizeKey(c.name)))
  );
  if (partial) return partial;

  const fallbackByCode = code ? FALLBACK_CARDS[code] : undefined;
  const fallbackByName = Object.values(FALLBACK_CARDS).find(
    (f) => normalizeKey(f.name) === target
  );
  const fb = fallbackByCode || fallbackByName;

  return {
    code: fb?.code || code || `TUT-${target.slice(0, 6).toUpperCase()}`,
    name: fb?.name || name,
    type: (fb?.type || 'Combatente') as CardType,
    archetype: fb?.archetype || 'Macroverso',
    collection: fb?.collection || 'Luz e Trevas',
    ct: fb?.ct ?? 3,
    attack: fb?.attack ?? 4,
    defense: fb?.defense ?? 4,
    frame: 'Moderno',
    description:
      fb?.description ||
      'Carta oficial do deck estrutural utilizada neste duelo guiado de combos e mecânicas.',
    imageUrl: fb?.imageUrl || '',
  };
}

/* ============================================================================
   OS 8 NOVOS DUELOS GUIADOS (DUELOS 2 A 9)
   (Duelo 1 = Herdeiro do Caos já existente em GuidedTutorialMatchModal.tsx)
   Ordem definida pelo criador:
   #2 O Escolhido
   #3 Mundo em Chamas
   #4 Corruptor Profano
   #5 Deusa da Lua
   #6 Mechs e Mangas
   #7 Príncipe do Macroverso
   #8 Mahina Véu (Penúltimo)
   #9 Insanis (Último)
============================================================================ */
export const DEFAULT_DECK_DUELS: Record<DeckDuelId, DeckDuelScenario> = {
  /* ------------------------------------------------------------------------
     DUELO 2 — O ESCOLHIDO (SALAZAR)
  ------------------------------------------------------------------------ */
  o_escolhido: {
    id: 'o_escolhido',
    duelNumber: 2,
    deckName: 'O Escolhido',
    heroName: 'Salazar - Guia dos Escolhidos',
    heroCode: '2025/0001/00181',
    opponentName: 'Donnie (Prática)',
    duration: 'Duelo Guiado • ~4 min',
    mechanicsTags: ['Cadeia de Invocação', 'Arquétipo Conceito', 'Troca de Herói'],
    summary:
      'Execute a cascata de invocação dos Salazar (Coitada → Duelista → Fragmento Solus), invoque Salazar - Guia dos Escolhidos e finalize com o dano transbordado de Conceito Precisão.',
    publishedForPublic: false,
    victoryMessage:
      'Você dominou o Deck O Escolhido! Encadeou Coitada de Salazar → Duelista de Salazar → Fragmento Solus (+9 ATK!), chamou Salazar - Guia dos Escolhidos e usou Conceito Precisão para atravessar a defesa inimiga.',
    steps: [
      {
        id: 'esc_1',
        kind: 'explain',
        tag: 'Turno 3 · O Escolhido',
        title: 'Bem-vindo ao Duelo do Deck O Escolhido',
        body: 'O deck de Salazar vence inundando o campo rapidamente em cadeia com combatentes "Salazar" e convertendo essa presença em dano massivo com Fragmento Solus e o Arquétipo Conceito.',
        goal: 'Clique em Continuar para iniciar a cascata de invocação.',
        board: {
          round: 3,
          playerLife: 16,
          playerMana: 9,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Coitada de Salazar', effectiveCt: 1 },
            { name: 'Fragmento Solus', effectiveCt: 6 },
            { name: 'Invocação do Escolhido', effectiveCt: 3 },
            { name: 'Destruição Planetária', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 8, maxHp: 8, note: 'Dano transborda p/ jogador' },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Arauto das Chamas', atk: 6, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'esc_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Cascata Salazar',
        title: 'Invoque Coitada de Salazar (CT 1)',
        body: 'Coitada de Salazar custa apenas 1 de Mana e, ao entrar em campo, puxa automaticamente do seu Deck outro combatente com «Salazar» no nome: o Duelista de Salazar (5/5)!',
        goal: 'Clique em «Coitada de Salazar» na sua mão para iniciar a cadeia.',
        targetCardName: 'Coitada de Salazar',
        impactBanner:
          'CADEIA SALAZAR! Coitada de Salazar (3/3) entrou e puxou «Duelista de Salazar» (5/5) direto do Deck!',
        board: {
          round: 3,
          playerLife: 16,
          playerMana: 9,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Coitada de Salazar', effectiveCt: 1 },
            { name: 'Fragmento Solus', effectiveCt: 6 },
            { name: 'Invocação do Escolhido', effectiveCt: 3 },
            { name: 'Destruição Planetária', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 8, maxHp: 8, note: 'Dano transborda' },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Arauto das Chamas', atk: 6, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'esc_3',
        kind: 'play_hand',
        tag: 'Combo 2 · Chegada do Herói',
        title: 'Ative «Invocação do Escolhido» (CT 3)',
        body: 'Agora com 2 combatentes Salazar na mesa, ative «Invocação do Escolhido» para trazer «Salazar - Guia dos Escolhidos» ao campo! Isso eleva para 3 o número de cartas com "Salazar" no seu campo.',
        goal: 'Clique em «Invocação do Escolhido» na sua mão.',
        targetCardName: 'Invocação do Escolhido',
        impactBanner:
          'HERÓI INVOCADO! «Salazar - Guia dos Escolhidos» entrou em campo — agora você controla 3 cartas "Salazar"!',
        board: {
          round: 3,
          playerLife: 16,
          playerMana: 8,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Fragmento Solus', effectiveCt: 6 },
            { name: 'Invocação do Escolhido', effectiveCt: 3 },
            { name: 'Destruição Planetária', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 8, maxHp: 8 },
            { name: 'Coitada de Salazar', atk: 3, hp: 3, maxHp: 3 },
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Arauto das Chamas', atk: 6, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'esc_4',
        kind: 'play_hand',
        tag: 'Combo 3 · Explosão de Ataque',
        title: 'Invoque «Fragmento Solus» com bônus máximo',
        body: 'Fragmento Solus recebe +3 de Ataque para cada carta com «Salazar» no seu lado do campo! Com 3 Salazar em campo, ele salta de 2/7 direto para 11/7!',
        goal: 'Clique em «Fragmento Solus» na sua mão (Mana restaurada na virada do turno).',
        targetCardName: 'Fragmento Solus',
        impactBanner:
          'SINERGIA MÁXIMA! Fragmento Solus recebeu +9 ATK (3x Salazar em campo) e entrou como 11/7!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 8,
          playerRunes: 4,
          enemyLife: 14,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [
            { name: 'Fragmento Solus', effectiveCt: 6 },
            { name: 'Destruição Planetária', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 8, maxHp: 8 },
            { name: 'Coitada de Salazar', atk: 3, hp: 3, maxHp: 3 },
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
            { name: 'Salazar - Guia dos Escolhidos', atk: 6, hp: 6, maxHp: 6, isHero: true },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Arauto das Chamas', atk: 6, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'esc_5',
        kind: 'attack_enemy',
        tag: 'Combate 1 · Dano Duplo de Conceito',
        title: 'Ataque com «Conceito Precisão» em Arauto das Chamas',
        body: 'O efeito de «Conceito Precisão» faz com que TODO o dano causado em combatentes inimigos também seja causado diretamente na Vida do jogador inimigo! 5 de dano eliminam Arauto das Chamas E tiram 5 de Vida do oponente (14 → 9).',
        goal: 'Clique em «Conceito Precisão» e depois no alvo «Arauto das Chamas».',
        targetCardName: 'Conceito Precisão',
        targetEnemyName: 'Arauto das Chamas',
        impactBanner:
          'CONCEITO PRECISÃO! Eliminou Arauto das Chamas e causou 5 de dano direto à Vida inimiga (14 → 9)!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 2,
          playerRunes: 4,
          enemyLife: 14,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [{ name: 'Destruição Planetária', effectiveCt: 2 }],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 8, maxHp: 8, note: 'Pronto p/ atacar' },
            { name: 'Coitada de Salazar', atk: 3, hp: 3, maxHp: 3 },
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
            { name: 'Salazar - Guia dos Escolhidos', atk: 6, hp: 6, maxHp: 6, isHero: true },
            { name: 'Fragmento Solus', atk: 11, hp: 7, maxHp: 7, note: '+9 ATK de Salazar' },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Arauto das Chamas', atk: 6, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'esc_6',
        kind: 'attack_enemy',
        tag: 'Combate 2 · Limpando o Caminho',
        title: 'Elimine «Ria - Lutadora das Chamas» com Duelista de Salazar',
        body: 'Com apenas Ria protegendo o campo inimigo, use o Duelista de Salazar (5/5) para abrir a linha de frente completamente para o golpe letal de Fragmento Solus!',
        goal: 'Ataque «Ria - Lutadora das Chamas» com «Duelista de Salazar».',
        targetCardName: 'Duelista de Salazar',
        targetEnemyName: 'Ria - Lutadora das Chamas',
        impactBanner:
          'CAMPO ABERTO! Duelista de Salazar eliminou Ria e liberou o ataque direto!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 2,
          playerRunes: 4,
          enemyLife: 9,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [{ name: 'Destruição Planetária', effectiveCt: 2 }],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 2, maxHp: 8, note: 'Já atacou' },
            { name: 'Coitada de Salazar', atk: 3, hp: 3, maxHp: 3 },
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5, note: 'Pronto p/ atacar' },
            { name: 'Salazar - Guia dos Escolhidos', atk: 6, hp: 6, maxHp: 6, isHero: true },
            { name: 'Fragmento Solus', atk: 11, hp: 7, maxHp: 7 },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'esc_7',
        kind: 'attack_direct',
        tag: 'Finalização · Golpe de Salazar',
        title: 'Ataque Direto Letal com «Fragmento Solus» (11 ATK)',
        body: 'O oponente está com 9 de Vida e campo vazio. O ataque direto de Fragmento Solus (11 ATK fortalecido pelos 3 Salazar) encerra o duelo imediatamente!',
        goal: 'Clique em «Fragmento Solus» e ataque diretamente a Vida do oponente!',
        targetCardName: 'Fragmento Solus',
        impactBanner: 'VITÓRIA DO ESCOLHIDO! Fragmento Solus causou 11 de dano direto (9 → 0)!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 2,
          playerRunes: 4,
          enemyLife: 9,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [{ name: 'Destruição Planetária', effectiveCt: 2 }],
          playerFront: [
            { name: 'Conceito Precisão', atk: 5, hp: 2, maxHp: 8 },
            { name: 'Coitada de Salazar', atk: 3, hp: 3, maxHp: 3 },
            { name: 'Duelista de Salazar', atk: 5, hp: 1, maxHp: 5 },
            { name: 'Salazar - Guia dos Escolhidos', atk: 6, hp: 6, maxHp: 6, isHero: true },
            { name: 'Fragmento Solus', atk: 11, hp: 7, maxHp: 7, note: 'Golpe Letal (11 ATK)' },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 3 — MUNDO EM CHAMAS (DONNIE)
  ------------------------------------------------------------------------ */
  mundo_em_chamas: {
    id: 'mundo_em_chamas',
    duelNumber: 3,
    deckName: 'Mundo em Chamas',
    heroName: 'Donnie - Samurai das Chamas',
    heroCode: '2025/0001/00121',
    opponentName: 'Spear Vellret (Prática)',
    duration: 'Duelo Guiado • ~4 min',
    mechanicsTags: ['Dano em Área', 'Conceito Fogo', 'Troca de Herói Donnie'],
    summary:
      'Combine o escudo de Chamas Infernais com os efeitos de queimadura de Donnie - Grande General (+3 dano em efeitos), Espada de Fogo Primordial (dano dobrado) e a finalização de Donnie - Samurai das Chamas.',
    publishedForPublic: false,
    victoryMessage:
      'Você incendiou a arena com Mundo em Chamas! Protegeu seus aliados com Chamas Infernais, amplificou queimaduras com Donnie - Grande General e Espada de Fogo Primordial e finalizou com o combo dos Donnies.',
    steps: [
      {
        id: 'cha_1',
        kind: 'explain',
        tag: 'Turno 4 · Mundo em Chamas',
        title: 'Bem-vindo ao Duelo de Mundo em Chamas',
        body: 'O deck de Donnie gira em torno de dano contínuo por efeitos em área e multiplicadores absurdos. Quando um Herói Donnie cai, outro Herói Donnie ainda não usado entra automaticamente no lugar!',
        goal: 'Clique em Continuar para preparar o combo de fogo.',
        board: {
          round: 4,
          playerLife: 15,
          playerMana: 10,
          playerRunes: 3,
          enemyLife: 13,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Chamas Infernais', effectiveCt: 2 },
            { name: 'Espada de Fogo Primordial', effectiveCt: 7 },
            { name: 'Soldado Darkus', effectiveCt: 5 },
          ],
          playerFront: [
            { name: 'Donnie - Grande General', atk: 6, hp: 8, maxHp: 8, isHero: true, note: '+3 dano em efeitos' },
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4, note: 'Causa dano em área ao atacar' },
            { name: 'Geraldo - O Golem de Lava', atk: 1, hp: 8, maxHp: 8 },
          ],
          playerEffects: ['Conceito Fogo 1'],
          enemyFront: [
            { name: 'Errante Kevin', atk: 4, hp: 6, maxHp: 6 },
            { name: 'Errante Roxy', atk: 3, hp: 4, maxHp: 4 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cha_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Proteção contra o Próprio Fogo',
        title: 'Ative «Chamas Infernais» (CT 2)',
        body: 'Cartas como Ria e Geraldo causam dano a TODOS os combatentes em campo — incluindo os seus! Ativar «Chamas Infernais» primeiro torna seus aliados imunes a dano de efeitos nessa rodada.',
        goal: 'Clique em «Chamas Infernais» na sua mão.',
        targetCardName: 'Chamas Infernais',
        impactBanner:
          'CHAMAS INFERNAIS ATIVADO! Seus combatentes estão imunes a dano de efeitos nesta rodada!',
        board: {
          round: 4,
          playerLife: 15,
          playerMana: 10,
          playerRunes: 3,
          enemyLife: 13,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Chamas Infernais', effectiveCt: 2 },
            { name: 'Espada de Fogo Primordial', effectiveCt: 7 },
            { name: 'Soldado Darkus', effectiveCt: 5 },
          ],
          playerFront: [
            { name: 'Donnie - Grande General', atk: 6, hp: 8, maxHp: 8, isHero: true },
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Geraldo - O Golem de Lava', atk: 1, hp: 8, maxHp: 8 },
          ],
          playerEffects: ['Conceito Fogo 1'],
          enemyFront: [
            { name: 'Errante Kevin', atk: 4, hp: 6, maxHp: 6 },
            { name: 'Errante Roxy', atk: 3, hp: 4, maxHp: 4 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cha_3',
        kind: 'play_hand',
        tag: 'Combo 2 · Dobrando o Fogo',
        title: 'Equipe «Espada de Fogo Primordial» em Ria',
        body: 'Com «Donnie - Grande General» (+3 dano em efeitos) e «Espada de Fogo Primordial» (dobra o dano de efeitos do equipado), o disparo em área de Ria sobe para 8 de dano em todos os inimigos!',
        goal: 'Clique em «Espada de Fogo Primordial» na sua mão para equipar em Ria.',
        targetCardName: 'Espada de Fogo Primordial',
        impactBanner:
          'ESPADA EQUIPADA! Efeitos de Ria agora causam dano amplificado (+3 de Donnie × 2 da Espada)!',
        board: {
          round: 4,
          playerLife: 15,
          playerMana: 8,
          playerRunes: 3,
          enemyLife: 13,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Espada de Fogo Primordial', effectiveCt: 7 },
            { name: 'Soldado Darkus', effectiveCt: 5 },
          ],
          playerFront: [
            { name: 'Donnie - Grande General', atk: 6, hp: 8, maxHp: 8, isHero: true },
            { name: 'Ria - Lutadora das Chamas', atk: 4, hp: 4, maxHp: 4 },
            { name: 'Geraldo - O Golem de Lava', atk: 1, hp: 8, maxHp: 8 },
          ],
          playerEffects: ['Conceito Fogo 1', 'Chamas Infernais'],
          enemyFront: [
            { name: 'Errante Kevin', atk: 4, hp: 6, maxHp: 6 },
            { name: 'Errante Roxy', atk: 3, hp: 4, maxHp: 4 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cha_4',
        kind: 'attack_enemy',
        tag: 'Combo 3 · Onda de Lava',
        title: 'Ataque «Errante Kevin» com Ria para varrer a mesa!',
        body: 'Ao atacar, Ria dispara sua explosão em área! Graças a Chamas Infernais seus aliados saem ilesos, enquanto Errante Kevin e Errante Roxy são incinerados simultaneamente!',
        goal: 'Clique em «Ria - Lutadora das Chamas» e ataque «Errante Kevin».',
        targetCardName: 'Ria - Lutadora das Chamas',
        targetEnemyName: 'Errante Kevin',
        impactBanner:
          'MESA INCINERADA! Ria eliminou Kevin e Roxy juntos com o dano em área amplificado — sem ferir seus aliados!',
        board: {
          round: 4,
          playerLife: 15,
          playerMana: 1,
          playerRunes: 3,
          enemyLife: 13,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [{ name: 'Soldado Darkus', effectiveCt: 5 }],
          playerFront: [
            { name: 'Donnie - Grande General', atk: 6, hp: 8, maxHp: 8, isHero: true },
            {
              name: 'Ria - Lutadora das Chamas',
              atk: 4,
              hp: 4,
              maxHp: 4,
              equippedNames: ['Espada de Fogo Primordial'],
              note: 'Dano em área ×2',
            },
            { name: 'Geraldo - O Golem de Lava', atk: 1, hp: 8, maxHp: 8 },
          ],
          playerEffects: ['Conceito Fogo 1', 'Chamas Infernais'],
          enemyFront: [
            { name: 'Errante Kevin', atk: 4, hp: 6, maxHp: 6 },
            { name: 'Errante Roxy', atk: 3, hp: 4, maxHp: 4 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cha_5',
        kind: 'explain',
        tag: 'Mecânica Exclusiva · Sucessão de Donnie',
        title: 'O Oponente derruba Grande General… e entra o Samurai!',
        body: 'No contra-ataque, Donnie - Grande General é enviado à Zona Morta — mas TODOS os Heróis Donnie possuem a habilidade de sucessão: ao sair do campo, invocam automaticamente outro Herói Donnie ainda não usado! «Donnie - Samurai das Chamas» (7/5) assume o comando!',
        goal: 'Clique em Continuar para finalizar com Donnie - Samurai das Chamas.',
        impactBanner:
          'SUCESSÃO DOS DONNIES! «Donnie - Samurai das Chamas» (7/5) assumiu o campo automaticamente!',
        board: {
          round: 5,
          playerLife: 11,
          playerMana: 7,
          playerRunes: 4,
          enemyLife: 7,
          enemyMana: 2,
          enemyRunes: 2,
          playerHand: [{ name: 'Soldado Darkus', effectiveCt: 5 }],
          playerFront: [
            { name: 'Donnie - Samurai das Chamas', atk: 7, hp: 5, maxHp: 5, isHero: true, note: 'Entrou por sucessão!' },
            { name: 'Geraldo - O Golem de Lava', atk: 1, hp: 8, maxHp: 8 },
          ],
          playerEffects: ['Conceito Fogo 1'],
          enemyFront: [],
          enemyEffects: [],
          playerDead: ['Donnie - Grande General'],
          playerBanished: [],
        },
      },
      {
        id: 'cha_6',
        kind: 'attack_direct',
        tag: 'Finalização · Corte Ígneo',
        title: 'Ataque Direto Letal com «Donnie - Samurai das Chamas»',
        body: 'Com o oponente em 7 de Vida e mesa aberta, o golpe de 7 ATK de «Donnie - Samurai das Chamas» encerra o duelo com precisão letal!',
        goal: 'Clique em «Donnie - Samurai das Chamas» e ataque a Vida inimiga.',
        targetCardName: 'Donnie - Samurai das Chamas',
        impactBanner:
          'VITÓRIA EM CHAMAS! Donnie - Samurai das Chamas causou 7 de dano direto (7 → 0)!',
        board: {
          round: 5,
          playerLife: 11,
          playerMana: 7,
          playerRunes: 4,
          enemyLife: 7,
          enemyMana: 2,
          enemyRunes: 2,
          playerHand: [{ name: 'Soldado Darkus', effectiveCt: 5 }],
          playerFront: [
            { name: 'Donnie - Samurai das Chamas', atk: 7, hp: 5, maxHp: 5, isHero: true, note: 'Golpe Letal (7 ATK)' },
            { name: 'Geraldo - O Golem de Lava', atk: 1, hp: 8, maxHp: 8 },
          ],
          playerEffects: ['Conceito Fogo 1'],
          enemyFront: [],
          enemyEffects: [],
          playerDead: ['Donnie - Grande General'],
          playerBanished: [],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 4 — CORRUPTOR PROFANO (OTTO & ASMONIOUS)
  ------------------------------------------------------------------------ */
  corruptor_profano: {
    id: 'corruptor_profano',
    duelNumber: 4,
    deckName: 'Corruptor Profano',
    heroName: 'Otto - Arauto da Corrupção',
    heroCode: '2025/0001/00151',
    opponentName: 'Salazar (Prática)',
    duration: 'Duelo Guiado • ~5 min',
    mechanicsTags: ['Economia de Runas', 'Fitsa na Zona de Efeito', 'Valquírias CT 6'],
    summary:
      'Domine o motor de Runas dos Lordes, coloque Fitsa Lorde da Vingança na Zona de Efeito para cortar pela metade o CT das Valquírias (12 → 6) e finalize com Valquíria Elysium 12/12!',
    publishedForPublic: false,
    victoryMessage:
      'Você dominou a corrupção profana! Usou Fitsa Lorde da Vingança para cortar o CT das Valquírias pela metade, gastou 5 Runas com Rurin Lorde da Justiça e esmagou o inimigo com Valquíria Elysium 12/12.',
    steps: [
      {
        id: 'cor_1',
        kind: 'explain',
        tag: 'Turno 4 · Corruptor Profano',
        title: 'Bem-vindo ao Duelo de Corruptor Profano',
        body: 'Corruptor Profano transforma Runas em vantagem massiva com os Lordes e usa «Fitsa Lorde da Vingança» — que pode ocupar a Zona de Efeito! — para derrubar o CT das gigantescas Valquírias de 12 para 6.',
        goal: 'Clique em Continuar para ativar o combo de Fitsa e das Valquírias.',
        board: {
          round: 4,
          playerLife: 17,
          playerMana: 9,
          playerRunes: 5,
          enemyLife: 12,
          enemyMana: 6,
          enemyRunes: 1,
          playerHand: [
            { name: 'Fitsa Lorde da Vingança', effectiveCt: 9 },
            { name: 'Valquíria Elysium', effectiveCt: 12 },
            { name: 'Ritos da Corrupção', effectiveCt: 1 },
          ],
          playerFront: [
            { name: 'Rurin Lorde da Justiça', atk: 5, hp: 5, maxHp: 5, note: 'Gasta 5 Runas p/ invocar' },
            { name: 'Ash Aventureira', atk: 6, hp: 10, maxHp: 10, note: '+3 ATK ao aliado sofrer dano' },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cor_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Fitsa na Zona de Efeito',
        title: 'Coloque «Fitsa Lorde da Vingança» em campo!',
        body: 'Fitsa gera Runas todo turno e, enquanto estiver no seu campo (mesmo na Zona de Efeito!), reduz pela METADE o CT de «Valquíria Elysium» e «Valquíria Marin» (12 → 6)!',
        goal: 'Clique em «Fitsa Lorde da Vingança» na sua mão.',
        targetCardName: 'Fitsa Lorde da Vingança',
        impactBanner:
          'FITSA EM CAMPO! O CT de «Valquíria Elysium» na sua mão caiu pela metade: 12 → 6!',
        board: {
          round: 4,
          playerLife: 17,
          playerMana: 9,
          playerRunes: 5,
          enemyLife: 12,
          enemyMana: 6,
          enemyRunes: 1,
          playerHand: [
            { name: 'Fitsa Lorde da Vingança', effectiveCt: 9 },
            { name: 'Valquíria Elysium', effectiveCt: 12 },
            { name: 'Ritos da Corrupção', effectiveCt: 1 },
          ],
          playerFront: [
            { name: 'Rurin Lorde da Justiça', atk: 5, hp: 5, maxHp: 5 },
            { name: 'Ash Aventureira', atk: 6, hp: 10, maxHp: 10 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cor_3',
        kind: 'use_ally',
        tag: 'Combo 2 · Gastando 5 Runas',
        title: 'Ative o efeito de «Rurin Lorde da Justiça» (5 Runas)',
        body: 'Você tem 5 Runas acumuladas! Rurin pode gastar 5 Runas para puxar reforço e abrir o caminho com «Valquíria Marin» sem gastar sua Mana do turno seguinte.',
        goal: 'Clique em «Rurin Lorde da Justiça» no seu campo para gastar 5 Runas.',
        targetCardName: 'Rurin Lorde da Justiça',
        impactBanner:
          '5 RUNAS GASTAS! Rurin convocou reforço e preparou o turno das Valquírias!',
        board: {
          round: 5,
          playerLife: 17,
          playerMana: 8,
          playerRunes: 5,
          enemyLife: 12,
          enemyMana: 6,
          enemyRunes: 1,
          playerHand: [
            { name: 'Valquíria Elysium', effectiveCt: 6 },
            { name: 'Ritos da Corrupção', effectiveCt: 1 },
          ],
          playerFront: [
            { name: 'Rurin Lorde da Justiça', atk: 5, hp: 5, maxHp: 5, note: 'Clique p/ gastar 5 Runas' },
            { name: 'Ash Aventureira', atk: 6, hp: 10, maxHp: 10 },
          ],
          playerEffects: ['Fitsa Lorde da Vingança'],
          enemyFront: [
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cor_4',
        kind: 'play_hand',
        tag: 'Combo 3 · Invocação da Colossal',
        title: 'Invoque «Valquíria Elysium» (12/12) por apenas 6 de Mana!',
        body: 'Com Fitsa ativa na Zona de Efeito, «Valquíria Elysium» custa apenas 6 de Mana em vez de 12! Traga esse colosso 12/12 para o campo agora.',
        goal: 'Clique em «Valquíria Elysium» na sua mão.',
        targetCardName: 'Valquíria Elysium',
        impactBanner:
          'VALQUÍRIA ELYSIUM (12/12) INVOCADA POR APENAS 6 DE MANA!',
        board: {
          round: 5,
          playerLife: 17,
          playerMana: 8,
          playerRunes: 0,
          enemyLife: 12,
          enemyMana: 6,
          enemyRunes: 1,
          playerHand: [
            { name: 'Valquíria Elysium', effectiveCt: 6 },
            { name: 'Ritos da Corrupção', effectiveCt: 1 },
          ],
          playerFront: [
            { name: 'Rurin Lorde da Justiça', atk: 5, hp: 5, maxHp: 5 },
            { name: 'Ash Aventureira', atk: 6, hp: 10, maxHp: 10 },
            { name: 'Otto - Arauto da Corrupção', atk: 1, hp: 1, maxHp: 1, isHero: true },
          ],
          playerEffects: ['Fitsa Lorde da Vingança'],
          enemyFront: [
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cor_5',
        kind: 'attack_enemy',
        tag: 'Combate 1 · Abrindo Passagem',
        title: 'Elimine o Duelista inimigo com «Ash Aventureira»',
        body: 'Use Ash Aventureira (6/10) para limpar o único bloqueador inimigo e deixar a Vida adversária (12) totalmente exposta para a Valquíria Elysium (12/12)!',
        goal: 'Ataque «Duelista de Salazar» com «Ash Aventureira».',
        targetCardName: 'Ash Aventureira',
        targetEnemyName: 'Duelista de Salazar',
        impactBanner:
          'PASSAGEM LIVRE! Ash Aventureira eliminou Duelista de Salazar!',
        board: {
          round: 5,
          playerLife: 17,
          playerMana: 2,
          playerRunes: 0,
          enemyLife: 12,
          enemyMana: 6,
          enemyRunes: 1,
          playerHand: [{ name: 'Ritos da Corrupção', effectiveCt: 1 }],
          playerFront: [
            { name: 'Rurin Lorde da Justiça', atk: 5, hp: 5, maxHp: 5 },
            { name: 'Ash Aventureira', atk: 6, hp: 10, maxHp: 10, note: 'Pronta p/ atacar' },
            { name: 'Otto - Arauto da Corrupção', atk: 1, hp: 1, maxHp: 1, isHero: true },
            { name: 'Valquíria Elysium', atk: 12, hp: 12, maxHp: 12 },
          ],
          playerEffects: ['Fitsa Lorde da Vingança'],
          enemyFront: [
            { name: 'Duelista de Salazar', atk: 5, hp: 5, maxHp: 5 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'cor_6',
        kind: 'attack_direct',
        tag: 'Finalização · Juízo da Valquíria',
        title: 'Ataque Direto Letal com «Valquíria Elysium» (12 ATK)!',
        body: 'A Vida inimiga é exatamente 12 — o mesmo poder de ataque de Valquíria Elysium! Desfira o golpe final.',
        goal: 'Clique em «Valquíria Elysium» e ataque a Vida do oponente.',
        targetCardName: 'Valquíria Elysium',
        impactBanner:
          'VITÓRIA PROFANA! Valquíria Elysium causou 12 de dano direto (12 → 0)!',
        board: {
          round: 5,
          playerLife: 17,
          playerMana: 2,
          playerRunes: 0,
          enemyLife: 12,
          enemyMana: 6,
          enemyRunes: 1,
          playerHand: [{ name: 'Ritos da Corrupção', effectiveCt: 1 }],
          playerFront: [
            { name: 'Rurin Lorde da Justiça', atk: 5, hp: 5, maxHp: 5 },
            { name: 'Ash Aventureira', atk: 6, hp: 5, maxHp: 10 },
            { name: 'Otto - Arauto da Corrupção', atk: 1, hp: 1, maxHp: 1, isHero: true },
            { name: 'Valquíria Elysium', atk: 12, hp: 12, maxHp: 12, note: 'Golpe Letal (12 ATK)' },
          ],
          playerEffects: ['Fitsa Lorde da Vingança'],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 5 — DEUSA DA LUA (SELENA)
  ------------------------------------------------------------------------ */
  deusa_da_lua: {
    id: 'deusa_da_lua',
    duelNumber: 5,
    deckName: 'Deusa da Lua',
    heroName: 'Selena - Deusa da Lua',
    heroCode: '2025/0001/00211',
    opponentName: 'Asmonious (Prática)',
    duration: 'Duelo Guiado • ~5 min',
    mechanicsTags: ['CT 12 → 1', 'Hefesto Equipamento', 'Fusão de Heróis Selena'],
    summary:
      'Ative a chegada automática da 5ª rodada de Selena, reduza efeitos CT 12 para custo 1, equipe Hefesto como arma +3/+3 e funda dois Heróis com Selena - Mãe dos Guerreiros!',
    publishedForPublic: false,
    victoryMessage:
      'Você dominou a bênção da Deusa da Lua! Usou a fusão de Selena - Mãe dos Guerreiros, transformou cartas CT 12 em custo 1 com Exército Santo e equipou Hefesto para virar a partida.',
    steps: [
      {
        id: 'sel_1',
        kind: 'explain',
        tag: 'Rodada 5 · Deusa da Lua',
        title: 'A 5ª Rodada desperta «Selena - Deusa da Lua»!',
        body: 'O deck Deusa da Lua joga no controle até a 5ª rodada, quando «Selena - Deusa da Lua» entra automaticamente. A partir daí, «Selena - Conceito da Criação» reduz efeitos de CT 12 para apenas 1 de Mana, e «Selena - Mãe dos Guerreiros» FUNDE outro Herói em si!',
        goal: 'Clique em Continuar para executar a fusão divina de Selena.',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 8,
          playerRunes: 4,
          enemyLife: 13,
          enemyMana: 7,
          enemyRunes: 3,
          playerHand: [
            { name: 'Selena - Mãe dos Guerreiros', effectiveCt: 4 },
            { name: 'Hefesto', effectiveCt: 3 },
            { name: 'Exército Santo', effectiveCt: 1 },
          ],
          playerFront: [
            { name: 'Selena - Conceito da Criação', atk: 5, hp: 5, maxHp: 5, isHero: true, note: 'Cartas CT 12 custam 1!' },
            { name: 'Zeus', atk: 5, hp: 5, maxHp: 5 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Kron Lorde da Guerra', atk: 1, hp: 7, maxHp: 7 },
          ],
          enemyEffects: [],
          playerDead: ['Guerreira Coração de Leão', 'Hestia'],
          playerBanished: [],
        },
      },
      {
        id: 'sel_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Fusão de Heróis',
        title: 'Invoque «Selena - Mãe dos Guerreiros» (CT 4)',
        body: 'Ao entrar em campo enquanto você já possui outro Herói («Selena - Conceito da Criação» 5/5), «Selena - Mãe dos Guerreiros» (5/10) EQUIPA o outro Herói a ela — somando status (10/15) e mantendo ambos os efeitos!',
        goal: 'Clique em «Selena - Mãe dos Guerreiros» na sua mão.',
        targetCardName: 'Selena - Mãe dos Guerreiros',
        impactBanner:
          'FUSÃO DIVINA! Selena - Mãe dos Guerreiros absorveu Conceito da Criação e virou um colosso 10/15 (CT 12 → 1 ativo)!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 8,
          playerRunes: 4,
          enemyLife: 13,
          enemyMana: 7,
          enemyRunes: 3,
          playerHand: [
            { name: 'Selena - Mãe dos Guerreiros', effectiveCt: 4 },
            { name: 'Hefesto', effectiveCt: 3 },
            { name: 'Exército Santo', effectiveCt: 1 },
          ],
          playerFront: [
            { name: 'Selena - Conceito da Criação', atk: 5, hp: 5, maxHp: 5, isHero: true },
            { name: 'Zeus', atk: 5, hp: 5, maxHp: 5 },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Kron Lorde da Guerra', atk: 1, hp: 7, maxHp: 7 }],
          enemyEffects: [],
          playerDead: ['Guerreira Coração de Leão', 'Hestia'],
          playerBanished: [],
        },
      },
      {
        id: 'sel_3',
        kind: 'play_hand',
        tag: 'Combo 2 · Combatente como Equipamento',
        title: 'Invoque «Hefesto» como Equipamento (+3/+3) em Selena!',
        body: '«Hefesto» tem uma mecânica versátil: pode ser invocado como Equipamento em um aliado, concedendo +3 de Ataque e +3 de Vida! Selena sobe de 10/15 para 13/18!',
        goal: 'Clique em «Hefesto» na sua mão para equipá-lo em Selena.',
        targetCardName: 'Hefesto',
        impactBanner:
          'FORJA DE HEFESTO! Selena - Mãe dos Guerreiros subiu para 13/18!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 4,
          playerRunes: 4,
          enemyLife: 13,
          enemyMana: 7,
          enemyRunes: 3,
          playerHand: [
            { name: 'Hefesto', effectiveCt: 3 },
            { name: 'Exército Santo', effectiveCt: 1 },
          ],
          playerFront: [
            {
              name: 'Selena - Mãe dos Guerreiros',
              atk: 10,
              hp: 15,
              maxHp: 15,
              isHero: true,
              equippedNames: ['Selena - Conceito da Criação'],
              note: 'Heróis Fundidos!',
            },
            { name: 'Zeus', atk: 5, hp: 5, maxHp: 5 },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Kron Lorde da Guerra', atk: 1, hp: 7, maxHp: 7 }],
          enemyEffects: [],
          playerDead: ['Guerreira Coração de Leão', 'Hestia'],
          playerBanished: [],
        },
      },
      {
        id: 'sel_4',
        kind: 'play_hand',
        tag: 'Combo 3 · Efeito CT 12 por 1 de Mana!',
        title: 'Ative «Exército Santo» por apenas 1 de Mana!',
        body: 'Como Selena manteve o efeito de Conceito da Criação na fusão, a carta de CT 12 «Exército Santo» custa apenas 1 de Mana! Ela revive combatentes da sua Zona Morta para o campo.',
        goal: 'Clique em «Exército Santo» na sua mão.',
        targetCardName: 'Exército Santo',
        impactBanner:
          'EXÉRCITO SANTO (CT 12 → 1)! Guerreira Coração de Leão e Hestia retornaram da Zona Morta!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 1,
          playerRunes: 4,
          enemyLife: 13,
          enemyMana: 7,
          enemyRunes: 3,
          playerHand: [{ name: 'Exército Santo', effectiveCt: 1 }],
          playerFront: [
            {
              name: 'Selena - Mãe dos Guerreiros',
              atk: 13,
              hp: 18,
              maxHp: 18,
              isHero: true,
              equippedNames: ['Selena - Conceito da Criação', 'Hefesto'],
            },
            { name: 'Zeus', atk: 5, hp: 5, maxHp: 5 },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Kron Lorde da Guerra', atk: 1, hp: 7, maxHp: 7 }],
          enemyEffects: [],
          playerDead: ['Guerreira Coração de Leão', 'Hestia'],
          playerBanished: [],
        },
      },
      {
        id: 'sel_5',
        kind: 'attack_enemy',
        tag: 'Combate 1 · Quebrando a Muralha',
        title: 'Derrube «Kron Lorde da Guerra» com Zeus + Guerreira',
        body: 'Ataque Kron com «Zeus» (que ganha +2 ATK sempre que causa dano a um combatente!) para abrir o campo inimigo.',
        goal: 'Ataque «Kron Lorde da Guerra» com «Zeus».',
        targetCardName: 'Zeus',
        targetEnemyName: 'Kron Lorde da Guerra',
        impactBanner:
          'MURALHA DERRUBADA! Zeus recebeu +2 ATK e abriu caminho para o golpe final de Selena!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 0,
          playerRunes: 4,
          enemyLife: 13,
          enemyMana: 7,
          enemyRunes: 3,
          playerHand: [],
          playerFront: [
            {
              name: 'Selena - Mãe dos Guerreiros',
              atk: 13,
              hp: 18,
              maxHp: 18,
              isHero: true,
              equippedNames: ['Selena - Conceito da Criação', 'Hefesto'],
            },
            { name: 'Zeus', atk: 7, hp: 5, maxHp: 5, note: 'Pronto p/ derrubar Kron' },
            { name: 'Guerreira Coração de Leão', atk: 3, hp: 8, maxHp: 8 },
            { name: 'Hestia', atk: 1, hp: 6, maxHp: 6 },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Kron Lorde da Guerra', atk: 1, hp: 7, maxHp: 7 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'sel_6',
        kind: 'attack_direct',
        tag: 'Finalização · Lua Cheia',
        title: 'Ataque Direto Letal com «Selena - Mãe dos Guerreiros» (13 ATK)!',
        body: 'Com 13 de Ataque da fusão de Heróis + Hefesto, Selena encerra exatamente os 13 pontos de Vida restantes do oponente!',
        goal: 'Clique em «Selena - Mãe dos Guerreiros» e ataque a Vida inimiga.',
        targetCardName: 'Selena - Mãe dos Guerreiros',
        impactBanner:
          'VITÓRIA LUNAR! Selena - Mãe dos Guerreiros causou 13 de dano direto (13 → 0)!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 0,
          playerRunes: 4,
          enemyLife: 13,
          enemyMana: 7,
          enemyRunes: 3,
          playerHand: [],
          playerFront: [
            {
              name: 'Selena - Mãe dos Guerreiros',
              atk: 13,
              hp: 18,
              maxHp: 18,
              isHero: true,
              equippedNames: ['Selena - Conceito da Criação', 'Hefesto'],
              note: 'Golpe Letal (13 ATK)',
            },
            { name: 'Zeus', atk: 9, hp: 4, maxHp: 5 },
            { name: 'Guerreira Coração de Leão', atk: 3, hp: 8, maxHp: 8 },
            { name: 'Hestia', atk: 1, hp: 6, maxHp: 6 },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 6 — MECHS E MANGAS (SPEAR VELLRET)
  ------------------------------------------------------------------------ */
  mechs_e_mangas: {
    id: 'mechs_e_mangas',
    duelNumber: 6,
    deckName: 'Mechs e Mangas',
    heroName: 'Spear Vellret',
    heroCode: '2025/0001/00061',
    opponentName: 'Jenos (Prática)',
    duration: 'Duelo Guiado • ~4 min',
    mechanicsTags: ['Motor Errante', 'Spear + Longinus', 'Ataques Extras de Vellret'],
    summary:
      'Acelere Mana com Errante Kevin, invoque Spear Kai Ren para puxar Longinus Sam como Equipamento e libere ataques múltiplos devastadores com Vellret - Condenado do Jim!',
    publishedForPublic: false,
    victoryMessage:
      'Você dominou Mechs e Mangas! Combinou o motor de Mana dos Errantes com Spear + Longinus e encerrou com ataques múltiplos de Vellret - Condenado do Jim escalados pelas Zonas Apagadas.',
    steps: [
      {
        id: 'mec_1',
        kind: 'explain',
        tag: 'Turno 4 · Mechs e Mangas',
        title: 'Bem-vindo ao Duelo de Mechs e Mangas',
        body: 'Mechs e Mangas une tecnologia Spear/Longinus com explosão de combate. «Vellret - Condenado do Jim» ganha 1 ataque extra por rodada para cada 3 combatentes nas Zonas Apagadas!',
        goal: 'Clique em Continuar para montar o combo Spear + Vellret.',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 9,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Spear Kai Ren', effectiveCt: 5 },
            { name: 'Pela Família', effectiveCt: 4 },
            { name: 'Manga Divina', effectiveCt: 10 },
          ],
          playerFront: [
            { name: 'Errante Kevin', atk: 4, hp: 10, maxHp: 10, note: '+Mana extra p/ Errantes' },
            { name: 'Errante Roxy', atk: 3, hp: 5, maxHp: 5, note: 'Dano em área todo turno' },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Liza Destinada', atk: 3, hp: 5, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['CEO Selena', 'Spear Hiro', 'Spear Bekka'],
        },
      },
      {
        id: 'mec_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Sinergia Spear + Longinus',
        title: 'Invoque «Spear Kai Ren» (CT 5)',
        body: 'Ao entrar em campo, «Spear Kai Ren» busca uma carta «Longinus» do Deck! Como «Longinus Sam» é trazido por efeito de um Spear, ele se transforma em Equipamento fortalecendo seu campo.',
        goal: 'Clique em «Spear Kai Ren» na sua mão.',
        targetCardName: 'Spear Kai Ren',
        impactBanner:
          'CONEXÃO LONGINUS! Spear Kai Ren entrou e acoplou «Longinus Sam» como Equipamento (9/9)!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 9,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Spear Kai Ren', effectiveCt: 5 },
            { name: 'Pela Família', effectiveCt: 4 },
            { name: 'Manga Divina', effectiveCt: 10 },
          ],
          playerFront: [
            { name: 'Errante Kevin', atk: 4, hp: 10, maxHp: 10 },
            { name: 'Errante Roxy', atk: 3, hp: 5, maxHp: 5 },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Liza Destinada', atk: 3, hp: 5, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['CEO Selena', 'Spear Hiro', 'Spear Bekka'],
        },
      },
      {
        id: 'mec_3',
        kind: 'play_hand',
        tag: 'Combo 2 · Ataque Duplo de Vellret',
        title: 'Ative «Pela Família» (CT 4) para invocar Vellret!',
        body: 'Você já possui 3 combatentes na Zona Apagada! Ao invocar «Vellret - Condenado do Jim» (7/7), ele poderá atacar DUAS VEZES na mesma rodada (7 + 7 = 14 de dano)!',
        goal: 'Clique em «Pela Família» na sua mão.',
        targetCardName: 'Pela Família',
        impactBanner:
          'VELLRET - CONDENADO DO JIM (7/7) INVOCADO! 3 combatentes na Zona Apagada liberaram +1 Ataque Extra!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 4,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Pela Família', effectiveCt: 4 },
            { name: 'Manga Divina', effectiveCt: 10 },
          ],
          playerFront: [
            { name: 'Errante Kevin', atk: 4, hp: 10, maxHp: 10 },
            { name: 'Errante Roxy', atk: 3, hp: 5, maxHp: 5 },
            {
              name: 'Spear Kai Ren',
              atk: 9,
              hp: 9,
              maxHp: 9,
              equippedNames: ['Longinus Sam'],
              note: 'Acoplado com Longinus',
            },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Liza Destinada', atk: 3, hp: 5, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['CEO Selena', 'Spear Hiro', 'Spear Bekka'],
        },
      },
      {
        id: 'mec_4',
        kind: 'attack_enemy',
        tag: 'Combate 1 · Abrindo a Linha de Frente',
        title: 'Elimine «Liza Destinada» com Spear Kai Ren',
        body: 'Spear Kai Ren (9/9 com Longinus Sam) esmaga Liza Destinada facilmente e abre o campo inteiro para os dois ataques seguidos de Vellret!',
        goal: 'Ataque «Liza Destinada» com «Spear Kai Ren».',
        targetCardName: 'Spear Kai Ren',
        targetEnemyName: 'Liza Destinada',
        impactBanner: 'BLOQUEIO DESTRUÍDO! Spear Kai Ren + Longinus Sam limparam o campo!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 0,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [{ name: 'Manga Divina', effectiveCt: 10 }],
          playerFront: [
            { name: 'Errante Kevin', atk: 4, hp: 10, maxHp: 10 },
            { name: 'Errante Roxy', atk: 3, hp: 5, maxHp: 5 },
            {
              name: 'Spear Kai Ren',
              atk: 9,
              hp: 9,
              maxHp: 9,
              equippedNames: ['Longinus Sam'],
              note: 'Pronto p/ limpar mesa',
            },
            {
              name: 'Vellret - Condenado do Jim',
              atk: 7,
              hp: 7,
              maxHp: 7,
              isHero: true,
              note: '2 Ataques na rodada!',
            },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Liza Destinada', atk: 3, hp: 5, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['CEO Selena', 'Spear Hiro', 'Spear Bekka'],
        },
      },
      {
        id: 'mec_5',
        kind: 'attack_direct',
        tag: 'Combate 2 · 1º Ataque de Vellret',
        title: 'Desfira o 1º Ataque Direto de Vellret (7 ATK)!',
        body: 'O primeiro ataque direto derruba a Vida inimiga de 14 para 7 — e Vellret ainda tem seu ataque extra ativo!',
        goal: 'Clique em «Vellret - Condenado do Jim» e ataque a Vida inimiga.',
        targetCardName: 'Vellret - Condenado do Jim',
        impactBanner: '1º GOLPE DE VELLRET! 7 de dano direto (14 → 7) — Ataque Extra pronto!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 0,
          playerRunes: 3,
          enemyLife: 14,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [{ name: 'Manga Divina', effectiveCt: 10 }],
          playerFront: [
            { name: 'Errante Kevin', atk: 4, hp: 10, maxHp: 10 },
            { name: 'Errante Roxy', atk: 3, hp: 5, maxHp: 5 },
            {
              name: 'Spear Kai Ren',
              atk: 9,
              hp: 6,
              maxHp: 9,
              equippedNames: ['Longinus Sam'],
            },
            {
              name: 'Vellret - Condenado do Jim',
              atk: 7,
              hp: 7,
              maxHp: 7,
              isHero: true,
              note: 'Ataque 1 de 2',
            },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['CEO Selena', 'Spear Hiro', 'Spear Bekka'],
        },
      },
      {
        id: 'mec_6',
        kind: 'attack_direct',
        tag: 'Finalização · 2º Ataque Extra de Vellret!',
        title: 'Use o Ataque Extra de Vellret para vencer!',
        body: 'Graças aos 3 combatentes nas Zonas Apagadas, Vellret ataca pela segunda vez na mesma rodada e fecha o duelo!',
        goal: 'Clique novamente em «Vellret - Condenado do Jim» para o golpe final!',
        targetCardName: 'Vellret - Condenado do Jim',
        impactBanner:
          'VITÓRIA DOS MECHS! O ataque extra de Vellret - Condenado do Jim zerou o inimigo (7 → 0)!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 0,
          playerRunes: 3,
          enemyLife: 7,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [{ name: 'Manga Divina', effectiveCt: 10 }],
          playerFront: [
            { name: 'Errante Kevin', atk: 4, hp: 10, maxHp: 10 },
            { name: 'Errante Roxy', atk: 3, hp: 5, maxHp: 5 },
            {
              name: 'Spear Kai Ren',
              atk: 9,
              hp: 6,
              maxHp: 9,
              equippedNames: ['Longinus Sam'],
            },
            {
              name: 'Vellret - Condenado do Jim',
              atk: 7,
              hp: 7,
              maxHp: 7,
              isHero: true,
              note: 'Ataque Extra 2/2!',
            },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['CEO Selena', 'Spear Hiro', 'Spear Bekka'],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 7 — PRÍNCIPE DO MACROVERSO (JENOS)
  ------------------------------------------------------------------------ */
  principe_do_macroverso: {
    id: 'principe_do_macroverso',
    duelNumber: 7,
    deckName: 'Príncipe do Macroverso',
    heroName: 'Jenos Senhor do Macroverso',
    heroCode: '2025/0001/00031',
    opponentName: 'Selena (Prática)',
    duration: 'Duelo Guiado • ~5 min',
    mechanicsTags: ['Destinados', 'Condições de Herói', 'Jenos 20/20'],
    summary:
      'Cumpra as condições exclusivas dos Heróis Jenos usando a sinergia dos Destinados (Kurai, Liza e Fallen) para invocar o colossal Jenos Senhor do Macroverso (20/20)!',
    publishedForPublic: false,
    victoryMessage:
      'Você ascendeu como Príncipe do Macroverso! Cumpriu as condições dos Heróis Jenos com os Destinados e desceu o lendário Jenos Senhor do Macroverso (20/20) para esmagar a partida.',
    steps: [
      {
        id: 'jen_1',
        kind: 'explain',
        tag: 'Turno 5 · Príncipe do Macroverso',
        title: 'Bem-vindo ao Duelo de Príncipe do Macroverso',
        body: 'Os Heróis «Jenos» só podem ser invocados cumprindo suas próprias condições! «Jenos Senhor do Macroverso» (20/20) exige que você já tenha pelo menos 2 outros Heróis Jenos — e «Fallen Destinada» + «Liza Destinada» aceleram esse caminho!',
        goal: 'Clique em Continuar para completar as condições de Jenos.',
        board: {
          round: 5,
          playerLife: 15,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 18,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [
            { name: 'Primeiro Destinado', effectiveCt: 2 },
            { name: 'Jenos Senhor do Macroverso', effectiveCt: 11 },
          ],
          playerFront: [
            { name: 'Liza Destinada', atk: 3, hp: 6, maxHp: 6, note: 'Causa +3 dano ao jogador ao atacar' },
            { name: 'Kurai Destinada', atk: 8, hp: 8, maxHp: 8 },
            { name: 'Jenos Corrompido', atk: 10, hp: 10, maxHp: 10, isHero: true },
            { name: 'Jenos Destinado', atk: 10, hp: 10, maxHp: 10, isHero: true },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Zeus', atk: 5, hp: 5, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'jen_2',
        kind: 'attack_enemy',
        tag: 'Combo 1 · Pressão de Liza Destinada',
        title: 'Ataque «Zeus» com «Liza Destinada» (3/6)',
        body: 'Sempre que Liza Destinada ataca outro combatente, ela causa 3 de dano direto na Vida do jogador inimigo (18 → 15), além de enfraquecer Zeus!',
        goal: 'Ataque «Zeus» com «Liza Destinada».',
        targetCardName: 'Liza Destinada',
        targetEnemyName: 'Zeus',
        impactBanner:
          'LIZA DESTINADA! Causou 3 de dano direto à Vida inimiga (18 → 15) e feriu Zeus!',
        board: {
          round: 5,
          playerLife: 15,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 18,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [
            { name: 'Primeiro Destinado', effectiveCt: 2 },
            { name: 'Jenos Senhor do Macroverso', effectiveCt: 11 },
          ],
          playerFront: [
            { name: 'Liza Destinada', atk: 3, hp: 6, maxHp: 6, note: 'Pronta p/ atacar' },
            { name: 'Kurai Destinada', atk: 8, hp: 8, maxHp: 8 },
            { name: 'Jenos Corrompido', atk: 10, hp: 10, maxHp: 10, isHero: true },
            { name: 'Jenos Destinado', atk: 10, hp: 10, maxHp: 10, isHero: true },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Zeus', atk: 5, hp: 5, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'jen_3',
        kind: 'attack_enemy',
        tag: 'Combo 2 · Limpeza com Kurai',
        title: 'Elimine Zeus com «Kurai Destinada» (8/8)',
        body: 'Kurai Destinada (que busca Destinados todo início de turno) finaliza Zeus com facilidade e abre a linha de frente para a ascensão suprema de Jenos.',
        goal: 'Ataque «Zeus» com «Kurai Destinada».',
        targetCardName: 'Kurai Destinada',
        targetEnemyName: 'Zeus',
        impactBanner: 'CAMPO LIMPO! Kurai Destinada eliminou Zeus!',
        board: {
          round: 5,
          playerLife: 15,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 15,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [
            { name: 'Primeiro Destinado', effectiveCt: 2 },
            { name: 'Jenos Senhor do Macroverso', effectiveCt: 11 },
          ],
          playerFront: [
            { name: 'Liza Destinada', atk: 3, hp: 1, maxHp: 6 },
            { name: 'Kurai Destinada', atk: 8, hp: 8, maxHp: 8, note: 'Pronta p/ finalizar Zeus' },
            { name: 'Jenos Corrompido', atk: 10, hp: 10, maxHp: 10, isHero: true },
            { name: 'Jenos Destinado', atk: 10, hp: 10, maxHp: 10, isHero: true },
          ],
          playerEffects: [],
          enemyFront: [{ name: 'Zeus', atk: 5, hp: 2, maxHp: 5 }],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'jen_4',
        kind: 'play_hand',
        tag: 'Combo 3 · Ascensão do Príncipe',
        title: 'Invoque «Jenos Senhor do Macroverso» (20/20)!',
        body: 'Você já tem 2 outros Heróis Jenos em campo («Jenos Corrompido» e «Jenos Destinado») e 11 de Mana! A condição está cumprida — traga o titã 20/20 para a mesa!',
        goal: 'Clique em «Jenos Senhor do Macroverso» na sua mão.',
        targetCardName: 'Jenos Senhor do Macroverso',
        impactBanner:
          'JENOS SENHOR DO MACROVERSO (20/20) DESCENDEU AO CAMPO!',
        board: {
          round: 5,
          playerLife: 15,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 15,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [
            { name: 'Primeiro Destinado', effectiveCt: 2 },
            { name: 'Jenos Senhor do Macroverso', effectiveCt: 11 },
          ],
          playerFront: [
            { name: 'Liza Destinada', atk: 3, hp: 1, maxHp: 6 },
            { name: 'Kurai Destinada', atk: 8, hp: 3, maxHp: 8 },
            { name: 'Jenos Corrompido', atk: 10, hp: 10, maxHp: 10, isHero: true },
            { name: 'Jenos Destinado', atk: 10, hp: 10, maxHp: 10, isHero: true },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'jen_5',
        kind: 'attack_direct',
        tag: 'Finalização · Poder Absoluto 20/20',
        title: 'Ataque Direto com «Jenos Senhor do Macroverso» (20 ATK)!',
        body: 'Um único golpe direto de 20 de Ataque atravessa os 15 pontos de Vida restantes do adversário sem deixar chance de reação!',
        goal: 'Clique em «Jenos Senhor do Macroverso» e ataque a Vida inimiga.',
        targetCardName: 'Jenos Senhor do Macroverso',
        impactBanner:
          'VITÓRIA DO PRÍNCIPE! Jenos Senhor do Macroverso causou 20 de dano direto (15 → 0)!',
        board: {
          round: 5,
          playerLife: 15,
          playerMana: 0,
          playerRunes: 5,
          enemyLife: 15,
          enemyMana: 7,
          enemyRunes: 2,
          playerHand: [{ name: 'Primeiro Destinado', effectiveCt: 2 }],
          playerFront: [
            { name: 'Liza Destinada', atk: 3, hp: 1, maxHp: 6 },
            { name: 'Kurai Destinada', atk: 8, hp: 3, maxHp: 8 },
            { name: 'Jenos Corrompido', atk: 10, hp: 10, maxHp: 10, isHero: true },
            { name: 'Jenos Destinado', atk: 10, hp: 10, maxHp: 10, isHero: true },
            {
              name: 'Jenos Senhor do Macroverso',
              atk: 20,
              hp: 20,
              maxHp: 20,
              isHero: true,
              note: 'Golpe Letal (20 ATK)',
            },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 8 (PENÚLTIMO) — MAHINA VÉU · INVASÃO DO CAOS
  ------------------------------------------------------------------------ */
  mahina_veu: {
    id: 'mahina_veu',
    duelNumber: 8,
    deckName: 'Mahina Véu · Invasão do Caos',
    heroName: 'Mahina - O Arauto do Véu',
    heroCode: '2026/0001/00301',
    opponentName: 'Jim (Prática)',
    duration: 'Duelo Guiado • ~5 min',
    mechanicsTags: ['4 Véus em Campo', 'Desconto -4 CT / CT 1', 'Crystal Caótica & RYURAN'],
    summary:
      'Penúltimo desafio! Domine a sustentação dos 4 Véus em campo com Mahina - O Arauto do Véu, invoque A SENHORA DO VÉU por apenas 1 de Mana e escale Crystal Caótica (+5 ATK por carta inimiga) e RYURAN!',
    publishedForPublic: false,
    victoryMessage:
      'Você dominou o Deck Mahina Véu (Invasão do Caos)! Manteve 4+ cartas Véu para sustentar Mahina - O Arauto do Véu, explorou a redução massiva de CT (-4 CT e custo 1 de A SENHORA DO VÉU) e esmagou o rival com Crystal Caótica e RYURAN!',
    steps: [
      {
        id: 'veu_1',
        kind: 'explain',
        tag: 'Penúltimo Duelo · Deck Mahina Véu',
        title: 'Bem-vindo ao Duelo de Mahina Véu (Invasão do Caos)',
        body: '«Mahina - O Arauto do Véu» é um dos motores mais explosivos do jogo: com ele em campo, combatentes do Véu perdem 4 de CT e «A SENHORA DO VÉU» cai direto para CT 1! Mas atenção: mantenha 4 cartas Véu em campo para sustentar Mahina sem perdê-lo para a Zona Apagada.',
        goal: 'Clique em Continuar para acionar a cascata do Véu.',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 7,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', effectiveCt: 1 },
            { name: 'Crystal Caótica do Véu', code: '2026/0001/00306', effectiveCt: 3 },
            { name: 'RYURAN', code: '2026/0001/00309', effectiveCt: 2 },
          ],
          playerFront: [
            {
              name: 'Mahina - O Arauto do Véu',
              code: '2026/0001/00301',
              atk: 8,
              hp: 9,
              maxHp: 9,
              isHero: true,
              note: 'Reduz CT dos Véus!',
            },
            {
              name: 'Arthemiel do Véu',
              code: '2026/0001/00302',
              atk: 5,
              hp: 6,
              maxHp: 6,
              note: 'Véu 2/4',
            },
            {
              name: 'Eizen do Véu',
              code: '2026/0001/00304',
              atk: 6,
              hp: 6,
              maxHp: 6,
              note: 'Véu 3/4',
            },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Jim - Guerreiro', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Jim - Herói', atk: 4, hp: 9, maxHp: 9 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'veu_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Custo 1 de A Senhora do Véu',
        title: 'Invoque «A SENHORA DO VÉU» por apenas 1 de Mana!',
        body: 'Com «Mahina - O Arauto do Véu» em campo, o custo de «A SENHORA DO VÉU» (9/9) cai para apenas 1 de Mana — E ela completa as 4 cartas Véu necessárias para estabilizar Mahina em campo!',
        goal: 'Clique em «A SENHORA DO VÉU» na sua mão (CT reduzido para 1!).',
        targetCardName: 'A SENHORA DO VÉU',
        impactBanner:
          '4 VÉUS ESTABILIZADOS! «A SENHORA DO VÉU» (9/9) entrou por 1 de Mana — Mahina está seguro!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 7,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', effectiveCt: 1 },
            { name: 'Crystal Caótica do Véu', code: '2026/0001/00306', effectiveCt: 3 },
            { name: 'RYURAN', code: '2026/0001/00309', effectiveCt: 2 },
          ],
          playerFront: [
            {
              name: 'Mahina - O Arauto do Véu',
              code: '2026/0001/00301',
              atk: 8,
              hp: 9,
              maxHp: 9,
              isHero: true,
              note: 'Precisa 4 Véus (3/4)',
            },
            { name: 'Arthemiel do Véu', code: '2026/0001/00302', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Eizen do Véu', code: '2026/0001/00304', atk: 6, hp: 6, maxHp: 6 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Jim - Guerreiro', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Jim - Herói', atk: 4, hp: 9, maxHp: 9 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'veu_3',
        kind: 'play_hand',
        tag: 'Combo 2 · Punindo Mesa Cheia',
        title: 'Invoque «Crystal Caótica do Véu» com -4 CT!',
        body: 'Com um Herói Véu em campo, Crystal Caótica custa 4 a menos (CT 3) E ganha +5 de Ataque para CADA carta no campo inimigo! Contra 3 inimigos, ela entra com 4 + 15 = 19 de Ataque!',
        goal: 'Clique em «Crystal Caótica do Véu» na sua mão.',
        targetCardName: 'Crystal Caótica do Véu',
        impactBanner:
          'CRYSTAL CAÓTICA DO VÉU (19/7)! +15 ATK bônus pelas 3 cartas no campo adversário!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 6,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [
            { name: 'Crystal Caótica do Véu', code: '2026/0001/00306', effectiveCt: 3 },
            { name: 'RYURAN', code: '2026/0001/00309', effectiveCt: 2 },
          ],
          playerFront: [
            {
              name: 'Mahina - O Arauto do Véu',
              code: '2026/0001/00301',
              atk: 8,
              hp: 9,
              maxHp: 9,
              isHero: true,
              note: '4/4 Véus OK!',
            },
            { name: 'Arthemiel do Véu', code: '2026/0001/00302', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Eizen do Véu', code: '2026/0001/00304', atk: 6, hp: 6, maxHp: 6 },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Jim - Guerreiro', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Jim - Herói', atk: 4, hp: 9, maxHp: 9 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'veu_4',
        kind: 'play_hand',
        tag: 'Combo 3 · Escala Infinita de RYURAN',
        title: 'Complete a mesa com «RYURAN» (+3 ATK por Véu)!',
        body: 'RYURAN ganha +3 de Ataque para cada combatente Véu no seu campo ou Zonas! Com 5 Véus aliados já em mesa, RYURAN entra com impressionantes 20/8!',
        goal: 'Clique em «RYURAN» na sua mão.',
        targetCardName: 'RYURAN',
        impactBanner:
          'RYURAN (20/8) EM CAMPO! 6 cartas Véu dominam completamente a arena!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 3,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [{ name: 'RYURAN', code: '2026/0001/00309', effectiveCt: 2 }],
          playerFront: [
            {
              name: 'Mahina - O Arauto do Véu',
              code: '2026/0001/00301',
              atk: 8,
              hp: 9,
              maxHp: 9,
              isHero: true,
            },
            { name: 'Arthemiel do Véu', code: '2026/0001/00302', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Eizen do Véu', code: '2026/0001/00304', atk: 6, hp: 6, maxHp: 6 },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
            {
              name: 'Crystal Caótica do Véu',
              code: '2026/0001/00306',
              atk: 19,
              hp: 7,
              maxHp: 7,
              note: '+15 ATK (3 inimigos)',
            },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Jim - Guerreiro', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Jim - Herói', atk: 4, hp: 9, maxHp: 9 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'veu_5',
        kind: 'attack_enemy',
        tag: 'Combate 1 · Quebrando a Proteção do Ancião',
        title: 'Elimine «Jim - Ancião» primeiro com «A SENHORA DO VÉU»!',
        body: 'Atenção à regra tática! Enquanto «Jim - Ancião» estiver em campo, nenhum outro Jim aliado sofre dano de combate. Por isso, elimine «Jim - Ancião» PRIMEIRO usando A SENHORA DO VÉU (9/9)!',
        goal: 'Ataque «Jim - Ancião» com «A SENHORA DO VÉU».',
        targetCardName: 'A SENHORA DO VÉU',
        targetEnemyName: 'Jim - Ancião',
        impactBanner:
          'ALVO PRIORITÁRIO ELIMINADO! Jim - Ancião caiu e os demais Jims perderam a imunidade!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 1,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [],
          playerFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'Arthemiel do Véu', code: '2026/0001/00302', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Eizen do Véu', code: '2026/0001/00304', atk: 6, hp: 6, maxHp: 6 },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9, note: 'Elimina Ancião!' },
            { name: 'Crystal Caótica do Véu', code: '2026/0001/00306', atk: 19, hp: 7, maxHp: 7 },
            { name: 'RYURAN', code: '2026/0001/00309', atk: 20, hp: 8, maxHp: 8 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Jim - Guerreiro', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Jim - Herói', atk: 4, hp: 9, maxHp: 9 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9, note: 'Protege outros Jims!' },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'veu_6',
        kind: 'attack_enemy',
        tag: 'Combate 2 · Limpando os Defensores',
        title: 'Varra a linha inimiga com «Crystal Caótica» + «Eizen do Véu»',
        body: 'Sem o Ancião, Crystal Caótica derruba Jim - Herói e Eizen do Véu derruba Jim - Guerreiro, abrindo passagem livre para RYURAN (20 ATK)!',
        goal: 'Ataque «Jim - Herói» com «Crystal Caótica do Véu».',
        targetCardName: 'Crystal Caótica do Véu',
        targetEnemyName: 'Jim - Herói',
        impactBanner:
          'INVASÃO COMPLETA! Crystal Caótica e Eizen limparam a frente inimiga — caminho livre para RYURAN!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 1,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [],
          playerFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'Arthemiel do Véu', code: '2026/0001/00302', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Eizen do Véu', code: '2026/0001/00304', atk: 6, hp: 6, maxHp: 6 },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 8, maxHp: 9 },
            { name: 'Crystal Caótica do Véu', code: '2026/0001/00306', atk: 14, hp: 7, maxHp: 7, note: 'Pronta p/ atacar' },
            { name: 'RYURAN', code: '2026/0001/00309', atk: 20, hp: 8, maxHp: 8 },
          ],
          playerEffects: [],
          enemyFront: [
            { name: 'Jim - Guerreiro', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Jim - Herói', atk: 4, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
      {
        id: 'veu_7',
        kind: 'attack_direct',
        tag: 'Finalização · Supremacia do Véu',
        title: 'Ataque Direto Letal com «RYURAN» (20 ATK)!',
        body: 'Com 20 de Ataque alimentado pelos seus Véus em campo, RYURAN pulveriza os 19 de Vida do adversário em um único golpe!',
        goal: 'Clique em «RYURAN» e ataque diretamente a Vida inimiga!',
        targetCardName: 'RYURAN',
        impactBanner:
          'VITÓRIA DO VÉU! RYURAN causou 20 de dano direto (19 → 0)! Agora falta apenas o Desafio Final: INSANIS!',
        board: {
          round: 4,
          playerLife: 16,
          playerMana: 1,
          playerRunes: 4,
          enemyLife: 19,
          enemyMana: 6,
          enemyRunes: 2,
          playerHand: [],
          playerFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'Arthemiel do Véu', code: '2026/0001/00302', atk: 5, hp: 6, maxHp: 6 },
            { name: 'Eizen do Véu', code: '2026/0001/00304', atk: 6, hp: 1, maxHp: 6 },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 8, maxHp: 9 },
            { name: 'Crystal Caótica do Véu', code: '2026/0001/00306', atk: 4, hp: 3, maxHp: 7 },
            { name: 'RYURAN', code: '2026/0001/00309', atk: 20, hp: 8, maxHp: 8, note: 'Golpe Letal (20 ATK)' },
          ],
          playerEffects: [],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: [],
        },
      },
    ],
  },

  /* ------------------------------------------------------------------------
     DUELO 9 (ÚLTIMO) — INSANIS (JIM - O SENHOR DO MACROVERSO)
  ------------------------------------------------------------------------ */
  insanis: {
    id: 'insanis',
    duelNumber: 9,
    deckName: 'Insanis',
    heroName: 'Jim - O Senhor do Macroverso',
    heroCode: '2025/0001/00001',
    opponentName: 'Mahina - O Arauto do Véu (Desafio Final)',
    duration: 'Desafio Final • ~6 min',
    mechanicsTags: ['Zona Apagada', 'Jim Rei Elfo (-5 CT)', 'Jim 15/15 + Gema Macroversal 3'],
    summary:
      'O grande duelo final! Alimente a Zona Apagada dos Jims com Necromante e Rei Elfo (-5 CT), escale Jim - Assassino, proteja com Jim - Ancião e finalize com Jim - O Senhor do Macroverso (15/15) + Gema Macroversal 3 (dano dobrado = 30)!',
    publishedForPublic: false,
    victoryMessage:
      'VOCÊ CONQUISTOU TODOS OS 9 DECKS DE LUZ E TREVAS! Dominou a Zona Apagada do Insanis, o combo de Jim - Necromante + Jim - Rei Elfo (-5 CT), a escala de Jim - Assassino e o golpe supremo de 30 de dano de Jim - O Senhor do Macroverso com Gema Macroversal 3!',
    steps: [
      {
        id: 'ins_1',
        kind: 'explain',
        tag: 'Duelo Final (9/9) · Insanis',
        title: 'Desafio Final: O Poder Absoluto de Insanis',
        body: 'No Deck Insanis, TODOS os combatentes "Jim" vão para a Zona Apagada ao deixar o campo — e quanto mais Jims na Zona Apagada, mais fortes ficam cartas como «Jim - Assassino» (+2 ATK por Jim Apagado)! Prepare-se para o combo supremo de Jim - O Senhor do Macroverso!',
        goal: 'Clique em Continuar para iniciar a sequência do Insanis.',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 14,
          playerRunes: 5,
          enemyLife: 20,
          enemyMana: 8,
          enemyRunes: 4,
          playerHand: [
            { name: 'Jim - Necromante', effectiveCt: 3 },
            { name: 'Jim - O Senhor do Macroverso', effectiveCt: 12 },
            { name: 'Gema Macroversal 3', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Jim - Rei Elfo', atk: 1, hp: 1, maxHp: 1, note: 'Invoca Jim do Deck (-5 CT)' },
            { name: 'Jim - Assassino', atk: 9, hp: 5, maxHp: 5, note: '+2 ATK por Jim Apagado' },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9, note: 'Protege Jims em combate' },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: ['Jim - Arqueira', 'Jim - Feiticeira'],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago'],
        },
      },
      {
        id: 'ins_2',
        kind: 'play_hand',
        tag: 'Combo 1 · Alimentando a Zona Apagada',
        title: 'Invoque «Jim - Necromante» (CT 3)',
        body: 'Ao entrar em campo, «Jim - Necromante» envia todos os «Jim» da sua Zona Morta direto para a Zona Apagada! Sua Zona Apagada sobe de 2 para 4 Jims — e «Jim - Assassino» salta de 9/5 para 13/5!',
        goal: 'Clique em «Jim - Necromante» na sua mão.',
        targetCardName: 'Jim - Necromante',
        impactBanner:
          'ZONA APAGADA CARREGADA (4 JIMS)! Jim - Assassino recebeu +4 ATK extra e subiu para 13/5!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 14,
          playerRunes: 5,
          enemyLife: 20,
          enemyMana: 8,
          enemyRunes: 4,
          playerHand: [
            { name: 'Jim - Necromante', effectiveCt: 3 },
            { name: 'Jim - O Senhor do Macroverso', effectiveCt: 12 },
            { name: 'Gema Macroversal 3', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Jim - Rei Elfo', atk: 1, hp: 1, maxHp: 1 },
            { name: 'Jim - Assassino', atk: 9, hp: 5, maxHp: 5 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: ['Jim - Arqueira', 'Jim - Feiticeira'],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago'],
        },
      },
      {
        id: 'ins_3',
        kind: 'use_ally',
        tag: 'Combo 2 · Invocação Gratuita do Rei Elfo',
        title: 'Ative «Jim - Rei Elfo» para invocar «Jim - Paladina» (-5 CT)!',
        body: 'No turno seguinte à sua invocação, «Jim - Rei Elfo» puxa outro «Jim» direto do Deck com -5 de CT! «Jim - Paladina» (CT 3 → 0!) entra de graça e ganha +8 de Ataque durante o combate (1 → 9 ATK)!',
        goal: 'Clique em «Jim - Rei Elfo» no seu campo.',
        targetCardName: 'Jim - Rei Elfo',
        impactBanner:
          'JIM - REI ELFO! Invocou «Jim - Paladina» direto do Deck por 0 de Mana (9 ATK em combate)!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 20,
          enemyMana: 8,
          enemyRunes: 4,
          playerHand: [
            { name: 'Jim - O Senhor do Macroverso', effectiveCt: 12 },
            { name: 'Gema Macroversal 3', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Jim - Rei Elfo', atk: 1, hp: 1, maxHp: 1, note: 'Clique p/ puxar Jim (-5 CT)' },
            { name: 'Jim - Assassino', atk: 13, hp: 5, maxHp: 5, note: '4 Jims na Z. Apagada!' },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
            { name: 'Jim - Necromante', atk: 4, hp: 1, maxHp: 1 },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago', 'Jim - Arqueira', 'Jim - Feiticeira'],
        },
      },
      {
        id: 'ins_4',
        kind: 'attack_enemy',
        tag: 'Combate 1 · Blindagem do Ancião em Ação!',
        title: 'Derrube «Mahina - O Arauto do Véu» com «Jim - Assassino» (13/5)',
        body: 'Graças a «Jim - Ancião» em campo, nenhum outro Jim aliado sofre dano de combate! Assim «Jim - Assassino» (13 ATK) elimina o Herói inimigo 8/9 sem sofrer um único arranhão!',
        goal: 'Ataque «Mahina - O Arauto do Véu» com «Jim - Assassino».',
        targetCardName: 'Jim - Assassino',
        targetEnemyName: 'Mahina - O Arauto do Véu',
        impactBanner:
          'GOLPE IMUNE! Jim - Assassino eliminou Mahina - O Arauto do Véu sem receber dano graças a Jim - Ancião!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 20,
          enemyMana: 8,
          enemyRunes: 4,
          playerHand: [
            { name: 'Jim - O Senhor do Macroverso', effectiveCt: 12 },
            { name: 'Gema Macroversal 3', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Jim - Rei Elfo', atk: 1, hp: 1, maxHp: 1 },
            { name: 'Jim - Assassino', atk: 13, hp: 5, maxHp: 5, note: 'Imune a dano em combate!' },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
            { name: 'Jim - Necromante', atk: 4, hp: 1, maxHp: 1 },
            { name: 'Jim - Paladina', atk: 9, hp: 4, maxHp: 4, note: '+8 ATK em combate' },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [
            { name: 'Mahina - O Arauto do Véu', code: '2026/0001/00301', atk: 8, hp: 9, maxHp: 9, isHero: true },
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago', 'Jim - Arqueira', 'Jim - Feiticeira'],
        },
      },
      {
        id: 'ins_5',
        kind: 'attack_enemy',
        tag: 'Combate 2 · Investida da Paladina',
        title: 'Elimine «A SENHORA DO VÉU» com «Jim - Paladina» (9 ATK)',
        body: 'No combate, «Jim - Paladina» sobe para 9 de Ataque (e também está protegida por Jim - Ancião!), eliminando A SENHORA DO VÉU (9/9) e limpando o campo adversário!',
        goal: 'Ataque «A SENHORA DO VÉU» com «Jim - Paladina».',
        targetCardName: 'Jim - Paladina',
        targetEnemyName: 'A SENHORA DO VÉU',
        impactBanner:
          'CAMPO INIMIGO ZERADO! Jim - Paladina eliminou A SENHORA DO VÉU!',
        board: {
          round: 5,
          playerLife: 14,
          playerMana: 11,
          playerRunes: 5,
          enemyLife: 20,
          enemyMana: 8,
          enemyRunes: 4,
          playerHand: [
            { name: 'Jim - O Senhor do Macroverso', effectiveCt: 12 },
            { name: 'Gema Macroversal 3', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Jim - Rei Elfo', atk: 1, hp: 1, maxHp: 1 },
            { name: 'Jim - Assassino', atk: 13, hp: 5, maxHp: 5 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
            { name: 'Jim - Necromante', atk: 4, hp: 1, maxHp: 1 },
            { name: 'Jim - Paladina', atk: 9, hp: 4, maxHp: 4, note: 'Pronta p/ limpar mesa' },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [
            { name: 'A SENHORA DO VÉU', code: '2026/0001/00312', atk: 9, hp: 9, maxHp: 9 },
          ],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago', 'Jim - Arqueira', 'Jim - Feiticeira'],
        },
      },
      {
        id: 'ins_6',
        kind: 'play_hand',
        tag: 'Combo 3 · O Senhor do Macroverso',
        title: 'Invoque «Jim - O Senhor do Macroverso» (15/15)!',
        body: 'Na virada com 14 de Mana, chegou a hora do ápice do Insanis: invoque «Jim - O Senhor do Macroverso» (15/15) — cuja invocação só pode ser negada por cartas de CT 12 ou maior!',
        goal: 'Clique em «Jim - O Senhor do Macroverso» na sua mão.',
        targetCardName: 'Jim - O Senhor do Macroverso',
        impactBanner:
          'JIM - O SENHOR DO MACROVERSO (15/15) ENTROU NA ARENA!',
        board: {
          round: 6,
          playerLife: 14,
          playerMana: 14,
          playerRunes: 6,
          enemyLife: 20,
          enemyMana: 4,
          enemyRunes: 2,
          playerHand: [
            { name: 'Jim - O Senhor do Macroverso', effectiveCt: 12 },
            { name: 'Gema Macroversal 3', effectiveCt: 2 },
          ],
          playerFront: [
            { name: 'Jim - Assassino', atk: 13, hp: 5, maxHp: 5 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
            { name: 'Jim - Paladina', atk: 1, hp: 4, maxHp: 4 },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago', 'Jim - Arqueira', 'Jim - Feiticeira'],
        },
      },
      {
        id: 'ins_7',
        kind: 'play_hand',
        tag: 'Combo 4 · Dano Dobrado (30 ATK!)',
        title: 'Equipe «Gema Macroversal 3» em Jim (CT 2)!',
        body: '«Gema Macroversal 3» só pode ser equipada em Heróis e faz o equipado causar o DOBRO de dano na Vida dos jogadores! Os 15 de Ataque de Jim agora valem 30 de dano letal em um único golpe!',
        goal: 'Clique em «Gema Macroversal 3» na sua mão para equipar em Jim.',
        targetCardName: 'Gema Macroversal 3',
        impactBanner:
          'GEMA MACROVERSAL 3 EQUIPADA! Jim - O Senhor do Macroverso agora causa 30 de dano direto (15 × 2)!',
        board: {
          round: 6,
          playerLife: 14,
          playerMana: 2,
          playerRunes: 6,
          enemyLife: 20,
          enemyMana: 4,
          enemyRunes: 2,
          playerHand: [{ name: 'Gema Macroversal 3', effectiveCt: 2 }],
          playerFront: [
            { name: 'Jim - Assassino', atk: 13, hp: 5, maxHp: 5 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
            { name: 'Jim - Paladina', atk: 1, hp: 4, maxHp: 4 },
            { name: 'Jim - O Senhor do Macroverso', atk: 15, hp: 15, maxHp: 15, isHero: true },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago', 'Jim - Arqueira', 'Jim - Feiticeira'],
        },
      },
      {
        id: 'ins_8',
        kind: 'attack_direct',
        tag: 'Finalização Suprema · 30 de Dano Direto!',
        title: 'Desfira o Golpe Supremo de «Jim - O Senhor do Macroverso»!',
        body: 'Com Gema Macroversal 3 equipada, um único ataque direto de Jim causa 30 de dano e zera a Vida cheia (20 → 0) do oponente instantaneamente!',
        goal: 'Clique em «Jim - O Senhor do Macroverso» e ataque a Vida inimiga!',
        targetCardName: 'Jim - O Senhor do Macroverso',
        impactBanner:
          'SUPREMACIA INSANIS! Jim - O Senhor do Macroverso + Gema Macroversal 3 causou 30 de dano direto (20 → 0)!',
        board: {
          round: 6,
          playerLife: 14,
          playerMana: 0,
          playerRunes: 6,
          enemyLife: 20,
          enemyMana: 4,
          enemyRunes: 2,
          playerHand: [],
          playerFront: [
            { name: 'Jim - Assassino', atk: 13, hp: 5, maxHp: 5 },
            { name: 'Jim - Ancião', atk: 1, hp: 9, maxHp: 9 },
            { name: 'Jim - Paladina', atk: 1, hp: 4, maxHp: 4 },
            {
              name: 'Jim - O Senhor do Macroverso',
              atk: 15,
              hp: 15,
              maxHp: 15,
              isHero: true,
              equippedNames: ['Gema Macroversal 3'],
              note: 'Dano ×2 = 30 Direto!',
            },
          ],
          playerEffects: ['Ascensão do Rei'],
          enemyFront: [],
          enemyEffects: [],
          playerDead: [],
          playerBanished: ['Jim - Guerreiro', 'Jim - Mago', 'Jim - Arqueira', 'Jim - Feiticeira'],
        },
      },
    ],
  },
};

export function resolveDeckDuel(
  id: DeckDuelId,
  overrides?: DeckDuelsOverrides
): DeckDuelScenario {
  const base = DEFAULT_DECK_DUELS[id];
  const ov = overrides?.[id];
  if (!ov) return base;

  return {
    ...base,
    deckName: ov.deckName || base.deckName,
    duration: ov.duration || base.duration,
    summary: ov.summary || base.summary,
    victoryMessage: ov.victoryMessage || base.victoryMessage,
    publishedForPublic:
      typeof ov.publishedForPublic === 'boolean'
        ? ov.publishedForPublic
        : base.publishedForPublic,
    steps: base.steps.map((st) => {
      const stOv = ov.steps?.[st.id];
      if (!stOv) return st;
      return {
        ...st,
        tag: stOv.tag || st.tag,
        title: stOv.title || st.title,
        body: stOv.body || st.body,
        goal: stOv.goal || st.goal,
        impactBanner: stOv.impactBanner ?? st.impactBanner,
      };
    }),
  };
}

const getDuelCompletedKey = (id: DeckDuelId) => `ld_guided_deck_duel_${id}_done_v1`;

export function isDeckDuelCompleted(id: DeckDuelId): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(getDuelCompletedKey(id)) === '1';
  } catch {
    return false;
  }
}

export function markDeckDuelCompleted(id: DeckDuelId): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(getDuelCompletedKey(id), '1');
    }
  } catch {
    // ignore
  }
}
