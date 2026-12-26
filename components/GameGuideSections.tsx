import React, { useState, useEffect } from 'react';
import { 
  BookOpen, Clock, Layers, Scale, Sparkles, ChevronDown, ChevronUp, 
  Info, Sword, Shield, Crown, Zap, CheckCircle, Ghost, FileText, 
  Edit2, Save, X, Plus, Trash2, AlertCircle, Eye, EyeOff, Check, Search, Grid,
  Trophy, Award, Upload, Loader2, Image as ImageIcon, Flame, Filter, Hexagon, Users,
  Play, Video, ExternalLink
} from 'lucide-react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, readBrowserCache, writeBrowserCache } from '../firebase';
import { buildCachedUploadMetadata } from '../storageCacheService';
import { sanitizeForFirestore, useCards } from '../CardContext';
import { GameField } from './GameField';
import { InteractionsFaqSection } from './InteractionsFaqSection';
import { ArchetypeData, TierGuideItem, RarityGuideItem } from '../types';
import { ArcaneCyberTextureLayer, CyberArcaneCornerFrame, ThemeTextureSlot } from './ArcaneCyberTheme';

export const defaultRarityItems: RarityGuideItem[] = [
  // --- FRAME MODERNO (11) ---
  {
    id: 'rarity-mod-comum',
    name: 'Moderno Comum',
    frame: 'Moderno',
    badge: 'Base do Formato',
    iconUrl: '',
    description: 'A raridade fundamental do formato Moderno. Representa a espinha dorsal dos decks e combatentes essenciais para qualquer estratégia.',
    color: 'slate'
  },
  {
    id: 'rarity-mod-incomum',
    name: 'Moderno Incomum',
    frame: 'Moderno',
    badge: 'Suporte Tático',
    iconUrl: '',
    description: 'Cartas com utilidade estratégica intermediária, oferecendo suporte consistente e ferramentas de controle para arquétipos modernos.',
    color: 'emerald'
  },
  {
    id: 'rarity-mod-rara',
    name: 'Moderno Rara',
    frame: 'Moderno',
    badge: 'Alto Impacto',
    iconUrl: '',
    description: 'Cartas com impacto elevado e habilidades singulares, fundamentais para a curva de poder dos decks competitivos.',
    color: 'blue'
  },
  {
    id: 'rarity-mod-muito-rara',
    name: 'Moderno Muito Rara',
    frame: 'Moderno',
    badge: 'Efeito Decisivo',
    iconUrl: '',
    description: 'Combatentes e cartas de efeito com grande capacidade de alterar o ritmo do jogo e criar viradas táticas impressionantes.',
    color: 'purple'
  },
  {
    id: 'rarity-mod-super-rara',
    name: 'Moderno Super Rara',
    frame: 'Moderno',
    badge: 'Potência Superior',
    iconUrl: '',
    description: 'Cartas de prestígio superior, combinando grande poder em campo com acabamento refinado e alta procura competitiva.',
    color: 'indigo'
  },
  {
    id: 'rarity-mod-lendaria',
    name: 'Moderno Lendária',
    frame: 'Moderno',
    badge: 'Lenda do Macroverso',
    iconUrl: '',
    description: 'Heróis e cartas lendárias de grande relevância na história do jogo, possuindo mecânicas de alto impacto nos duelos.',
    color: 'amber'
  },
  {
    id: 'rarity-mod-super-lendaria',
    name: 'Moderno Super Lendária',
    frame: 'Moderno',
    badge: 'Poder Máximo',
    iconUrl: '',
    description: 'As lendas mais imponentes e poderosas do Macroverso moderno, com habilidades extraordinárias e presença dominante.',
    color: 'yellow'
  },
  {
    id: 'rarity-mod-exclusiva',
    name: 'Moderno Exclusiva',
    frame: 'Moderno',
    badge: 'Edição Especial',
    iconUrl: '',
    description: 'Versões e artes exclusivas de tiragem selecionada, distribuídas em produtos especiais e expansões de destaque.',
    color: 'cyan'
  },
  {
    id: 'rarity-mod-super-exclusiva',
    name: 'Moderno Super Exclusiva',
    frame: 'Moderno',
    badge: 'Item de Colecionador',
    iconUrl: '',
    description: 'Cartas extremamente cobiçadas com tratamentos visuais nobres e disponibilidade restrita para colecionadores exigentes.',
    color: 'pink'
  },
  {
    id: 'rarity-mod-limitada',
    name: 'Moderno Limitada',
    frame: 'Moderno',
    badge: 'Tiragem Limitada',
    iconUrl: '',
    description: 'Cartas com tiragem rigorosamente limitada e numerada, criadas para eventos marcantes e comemorações especiais.',
    color: 'rose'
  },
  {
    id: 'rarity-mod-macroversal',
    name: 'Moderno Macroversal',
    frame: 'Moderno',
    badge: 'Tiragem Única • 1 por Ano',
    iconUrl: '',
    description: 'A raridade suprema do jogo. Possui tiragem única absoluta: sai apenas 1 carta por ano em todo o mundo. A joia máxima do Light Dark TCG.',
    color: 'amber',
    isUniquePerYear: true
  },

  // --- FRAME LEGADO (6) ---
  {
    id: 'rarity-leg-comum',
    name: 'Legado Comum',
    frame: 'Legado',
    badge: 'Fundação Clássica',
    iconUrl: '',
    description: 'A base clássica da era inicial (2025). As cartas que deram início à história e às primeiras batalhas do Macroverso.',
    color: 'slate'
  },
  {
    id: 'rarity-leg-incomum',
    name: 'Legado Incomum',
    frame: 'Legado',
    badge: 'Tática Histórica',
    iconUrl: '',
    description: 'Cartas táticas da era original de Light Dark, fornecendo recursos e mecânicas clássicas de grande nostalgia.',
    color: 'emerald'
  },
  {
    id: 'rarity-leg-rara',
    name: 'Legado Rara',
    frame: 'Legado',
    badge: 'Raridade Clássica',
    iconUrl: '',
    description: 'Cartas raras dos primeiros boosters e coleções clássicas, preservando a essência e o design icônico do Frame Legado.',
    color: 'blue'
  },
  {
    id: 'rarity-leg-muito-rara',
    name: 'Legado Muito Rara',
    frame: 'Legado',
    badge: 'Grande Prestígio',
    iconUrl: '',
    description: 'Poderosas cartas da primeira era de difícil obtenção, reverenciadas pelos veteranos e colecionadores do formato clássico.',
    color: 'purple'
  },
  {
    id: 'rarity-leg-lendaria',
    name: 'Legado Lendária',
    frame: 'Legado',
    badge: 'Lendas da Origem',
    iconUrl: '',
    description: 'Os Heróis e monstros lendários que moldaram a primeira era do Macroverso, com artes e molduras clássicas inconfundíveis.',
    color: 'amber'
  },
  {
    id: 'rarity-leg-limitada',
    name: 'Legado Limitada',
    frame: 'Legado',
    badge: 'Tiragem Histórica',
    iconUrl: '',
    description: 'Tiragens limitadas e especiais de eventos clássicos de 2025, altamente protegidas e valorizadas na comunidade.',
    color: 'rose'
  }
];

export const defaultTierItems = defaultRarityItems;

export interface PatchNoteItem {
  id?: string;
  title: string;
  description: string;
  example?: string;
}

export interface MesaoTopicItem {
  id: string;
  title: string;
  description: string;
  example?: string;
  imageUrl?: string;
}

export interface MesaoSectionItem {
  id: string;
  sectionNumber: string;
  title: string;
  badge?: string;
  subtitle?: string;
  content: string;
  items: MesaoTopicItem[];
}

export const defaultMesaoSections: MesaoSectionItem[] = [
  {
    id: 'sec01',
    sectionNumber: 'Seção 01',
    title: 'PATCH ATUAL',
    badge: 'Data: 24/10/2026',
    subtitle: 'Patch Atual - Balanceamento & Regras Oficiais — Diretrizes oficiais vigentes e esclarecimento de interações no formato competitivo e casual.',
    content: 'Novas diretrizes de Dano Primordial, Correntes e Limite de Reações atualizadas!',
    items: [
      {
        id: 'sec01_1',
        title: '1. Reações Limitadas',
        description: 'Apenas uma carta de reação a uma ação (desde que tenha mana suficiente).'
      },
      {
        id: 'sec01_2',
        title: '2. Correntes Inquebráveis',
        description: 'Não é permitido quebrar a corrente de efeitos de cartas após ser iniciada.'
      },
      {
        id: 'sec01_3',
        title: '3. Ordem de Autoridade',
        description: 'Efeitos com "A Qualquer Momento" (exceto Macroversal) > Dano Primordial > Arquétipo > Efeitos de começo de rodada > Efeitos de começo de turno > Efeitos normais (efeitos condicionais não se aplicam nessa ordem e devem seguir suas condições).',
        example: 'Exemplo: se a carta causar 5 de dano no começo da rodada, e tiver um Conceito, ele recupera as 5 de vida antes.'
      },
      {
        id: 'sec01_4',
        title: '4. Remoção de Alvo',
        description: 'Remover um alvo de um ataque durante o combate nega o ataque do atacante; ele não poderá atacar novamente nesse mesmo turno.'
      },
      {
        id: 'sec01_5',
        title: '5. Invocação de Heróis',
        description: 'Heróis só podem ser invocados por outras cartas de invocação caso não possuam condições de invocação próprias na carta de herói. Nesses casos, deve-se cumprir estritamente a condição de invocação.'
      },
      {
        id: 'sec01_6',
        title: '6. Dano Primordial',
        description: 'O Dano Primordial se aplica a todas as cartas do jogador inimigo (Deck, mão ou Zonas) e deve ser aplicado quando o Herói ou Combatente é invocado, reduzindo sua vida. Caso ela seja zerada, a carta é enviada diretamente à Zona Morta, ignorando arquétipos e efeitos de campo. Se não morrer, entra em campo com vida reduzida. Cartas mortas pelo Dano Primordial não disparam efeitos de campo nem de eliminação em combate.'
      },
      {
        id: 'sec01_7',
        title: '7. Equipamentos no Inimigo',
        description: 'Equipamentos podem ser colocados no campo inimigo equipando um combatente dele (exceto se a própria carta especificar o contrário).'
      },
      {
        id: 'sec01_8',
        title: '8. Sinergia de Heróis',
        description: 'Heróis cujo efeito interaja diretamente com outro herói que possua nome diferente podem ser colocados no mesmo deck (exemplo: Otto e Asmonious).'
      },
      {
        id: 'sec01_9',
        title: '9. Efeitos em Combate',
        description: 'Somente efeitos de combatentes condicionais ou com "A Qualquer Momento" podem ser usados durante o combate.',
        example: 'Ex: "Durante o combate esse combatente recebe 8 de ataque" ou "A qualquer momento, retire 3 de ataque deste combatente e remova uma carta".'
      },
      {
        id: 'sec01_10',
        title: '10. Invocação Negada',
        description: 'Quando um Herói (do tipo que se invoca pelo próprio efeito) tem sua invocação negada, ele fica impossibilitado de ser invocado novamente até a rodada seguinte.'
      },
      {
        id: 'sec01_11',
        title: '11. Resoluções Automáticas',
        description: 'Não é possível responder a cartas que não foram ativadas por escolha do jogador (exemplo: resolução automática disparada por ação inimiga).'
      },
      {
        id: 'sec01_12',
        title: '12. Efeitos Negados e Invocações',
        description: 'Cartas com "nega o efeito de carta" não podem negar invocação. Combatentes com efeitos negados perdem todos os efeitos em campo. Cartas com "nega uma carta usada" podem ser usadas para negar invocações.'
      }
    ]
  },
  {
    id: 'sec02',
    sectionNumber: 'Seção 02',
    title: 'BÁSICO',
    badge: 'Construção, Status & Estrutura',
    subtitle: 'Construção & Requisitos do Deck, Status Essenciais do Jogo e Estrutura & Dinâmica da Partida.',
    content: [
      'CONSTRUÇÃO & REQUISITOS DO DECK:',
      '• Deck Composto por 30 a 35 cartas (contando com os heróis, se houver).',
      '• Não é permitido cartas repetidas em todo o deck.',
      '• O uso de Herói é opcional, mas se usar, apenas 1 Herói e suas variações no Deck (com exceções para heróis que interagem entre si).',
      '• Tokens: Os Tokens ficam no Deck de Heróis e você pode colocar no máximo 15. Quando deixam o campo, voltam para o Deck de Heróis.',
      '• Opcionais: Campo físico, marcadores de status/vida/mana e dados D6/D20 para efeitos.'
    ].join('\n'),
    items: [
      {
        id: 'sec02_status_1',
        title: 'Vida Padrão',
        description: '20 pontos. Se chegar a 0, você perde o duelo.'
      },
      {
        id: 'sec02_status_2',
        title: 'Mana Padrão',
        description: '12 pontos por rodada. Se renova no começo de cada rodada.'
      },
      {
        id: 'sec02_status_3',
        title: 'Runas & Recursos',
        description: 'Recursos especiais gerados para ativação de efeitos poderosos.'
      },
      {
        id: 'sec02_struct_1',
        title: 'Objetivo da Vitória & Formato',
        description: 'Objetivo da Vitória: Reduzir a vida do oponente a 0.\nFormato: Melhor de 3 jogos (1x1 ou 2x2 cooperativo).'
      },
      {
        id: 'sec02_struct_2',
        title: 'Rodadas & Início de Jogo',
        description: 'Rodadas: Cada rodada possui 2 turnos (Ataque e Defesa) para cada jogador alternadamente.\nInício de Jogo: Pedra, Papel e Tesoura ou rolagem de Dado para decidir quem começa atacando.'
      },
      {
        id: 'sec02_struct_3',
        title: 'Regra de Mulligan & Nota de Equilíbrio',
        description: 'Ambos os jogadores compram 5 cartas. Cada um pode retornar todas e comprar 5 novas uma única vez.',
        example: 'Nota de Equilíbrio: Na primeira rodada completa de abertura, nenhum combatente causa dano de combate direto.'
      }
    ]
  },
  {
    id: 'sec03',
    sectionNumber: 'Seção 03',
    title: 'CARTAS',
    badge: 'Anatomia & 5 Categorias',
    subtitle: 'Anatomia & Estrutura das Cartas e as 5 Categorias Oficiais.',
    content: [
      'ANATOMIA & ESTRUTURA DAS CARTAS:',
      '• Categoria (CT): Custo em Cristais de Mana para invocação ou uso da carta.',
      '• Status: Ataque (Dano físico/mágico) e Vida (apenas Combatentes e Heróis).',
      '• Arquétipo: Afiliações e títulos que concedem habilidades sinérgicas extras.',
      '• Tipo: Ícone identificador e moldura cromática correspondente.'
    ].join('\n'),
    items: [
      {
        id: 'sec03_cat_1',
        title: 'Combatente (Moldura Azul)',
        description: 'Os "monstros" comuns e auxiliares de cada deck. Não são classificados como Heróis a não ser por efeitos únicos. Lutam na linha de frente e atacam os inimigos.'
      },
      {
        id: 'sec03_cat_2',
        title: 'Herói (Moldura Vermelha)',
        description: 'Foco principal do deck. Inicialmente ficam fora do deck principal, em sua Zona de Herói dedicada, necessitando de condições específicas para serem invocados. Limite de 1 Herói em campo por jogador (salvo exceções).'
      },
      {
        id: 'sec03_cat_3',
        title: 'Equipamento (Moldura Verde)',
        description: 'Alteram status, adicionam arquétipos ou concedem habilidades únicas ao combatente equipado. Ficam vinculados ao alvo até que ele saia de campo. Caso o herói seja substituído, o equipamento é herdado pelo novo herói.'
      },
      {
        id: 'sec03_cat_4',
        title: 'Efeito (Moldura Roxa)',
        description: 'Cartas de intervenção imediata, feitiços de uso único ou contínuos que alteram o rumo do jogo. Possuem custo em Mana e condições de ativação. Ao terminarem, são enviadas à Zona Morta.'
      },
      {
        id: 'sec03_cat_5',
        title: 'Token (Moldura Amarela • Deck de Heróis Máx. 15)',
        description: 'Tokens são cartas vinculadas a cartas que se utilizam delas, tokens só podem ser afetadas por cartas que as afetam diretamente, elas ocupam espaço em campo mas não declaram ataques e nem possuem efeitos, tokens também não podem ser equipados. Os Tokens ficam no deck de heróis e você pode colocar no máximo 15, quando deixam o campo, elas voltam para o deck de heróis.'
      }
    ]
  },
  {
    id: 'sec04',
    sectionNumber: 'Seção 04',
    title: 'TURNOS',
    badge: 'Fases da Rodada & Combate',
    subtitle: 'Estrutura da Rodada: Ação e Reação & Regras e Cálculos de Combate.',
    content: [
      'ESTRUTURA DA RODADA: AÇÃO E REAÇÃO:',
      'O jogo opera em formato dinâmico de Ação e Reação. Sempre que o jogador atacante realiza uma jogada, o defensor tem direito imediato à Reação com suas cartas disponíveis. Declarar ataque consome a ação de combate. Todas as cartas usadas consomem Mana de acordo com sua Categoria (CT).',
      '',
      'REGRAS & CÁLCULOS DE COMBATE:',
      '• Em seu turno de ataque, o jogador pode declarar ataques contra alvos válidos.',
      '• Cada combatente em campo pode atacar 1 vez por rodada por padrão (exceto por efeitos de ataque duplo).',
      '• Alvos Primários: Combatentes ou Heróis na linha de frente inimiga.',
      '• Ataque Direto ao Jogador: Permitido apenas se o campo inimigo estiver desprovido de combatentes e heróis ativos.',
      '• Cálculo de Combate: O Atacante aplica seu ATAQUE contra a VIDA atual do alvo. O alvo deduz sua vida no montante equivalente ao dano.',
      '• Morte por Combate: Quando a vida de um combatente atinge 0, ele é enviado imediatamente à Zona Morta.',
      '• Múltiplos Ataques: Um mesmo combatente inimigo pode ser alvo concentrado de vários ataques no mesmo turno.',
      '• Invocação Pós-Ataque: Combatentes invocados após o início da fase de ataque não podem atacar na mesma rodada (exceto Heróis com invocação rápida).'
    ].join('\n'),
    items: [
      {
        id: 'sec04_phase_1',
        title: '1. Início de Rodada',
        description: 'Ambos os jogadores recuperam Mana para 12. Cada jogador compra 1 carta. Efeitos contínuos de início de rodada ativam em prioridade.'
      },
      {
        id: 'sec04_phase_2',
        title: '2. Turno de Ataque (Jogador 1)',
        description: 'Jogador 1 gasta Mana em cartas -> Declara Ataques -> Jogador 2 Reage com cartas -> Resolução de combate -> J1 Encerra seu turno.'
      },
      {
        id: 'sec04_phase_3',
        title: '3. Turno de Ataque (Jogador 2)',
        description: 'Jogador 2 gasta Mana em cartas -> Declara Ataques -> Jogador 1 Reage com cartas -> Resolução de combate -> J2 Encerra seu turno.'
      },
      {
        id: 'sec04_phase_4',
        title: '4. Fim da Rodada',
        description: 'Efeitos de fim de rodada encerram. Se nenhum jogador foi derrotado, inicia-se uma nova rodada e os 12 Cristais de Mana são renovados.'
      }
    ]
  },
  {
    id: 'sec05',
    sectionNumber: 'Seção 05',
    title: 'REGRAS',
    badge: 'Correntes, Deck Out & Observações',
    subtitle: 'Resolução em Corrente (Chains), Esgotamento de Deck (Deck Out) e Observações Estratégicas Fundamentais.',
    content: [
      'OBSERVAÇÕES ESTRATÉGICAS FUNDAMENTAIS:',
      '• O uso de Herói é opcional, mas caso utilize, o limite máximo é de 1 Herói no deck (salvo cartas com texto que autorizem interação mútua).',
      '• Vida reduzida a 0 nem sempre decreta o fim de jogo imediato caso existam cartas ou efeitos de imortalidade/ressurreição em campo.',
      '• Sempre que uma carta for buscada, selecionada ou retornada ao Deck, este deve ser obrigatoriamente reembaralhado.',
      '• Heróis destruídos ou devolvidos retornam para a Zona do Deck de Heróis, e jamais para o Deck Principal.',
      '• Tanto a Vida (20) quanto a Mana (12) podem ultrapassar seus limites iniciais por meio de bônus e feitiços.',
      '• Arquétipos especiais como Lúmen e Darkus possuem linhagens de evolução ativadas por cartas específicas.',
      '• Não existe limite máximo para cartas acumuladas na mão do jogador.',
      '• Tokens ficam no Deck de Heróis (máximo de 15), ocupam espaço em campo sem declarar ataques, sem efeitos e sem poderem ser equipados; ao deixarem o campo, retornam para o Deck de Heróis.'
    ].join('\n'),
    items: [
      {
        id: 'sec05_chains',
        title: 'Resolução em Corrente (Chains)',
        description: 'Sequência de cartas jogadas em resposta umas às outras. A ordem de resolução obedece à regra LIFO (Last In, First Out — a última carta jogada resolve primeiro). A Reação resolve antes da Ação inicial.',
        example: 'Precedência por CT: Se duas cartas possuírem exatamente o mesmo gatilho temporal, a Categoria (CT) determina a precedência: cartas de CT maior têm prioridade de ativação sobre cartas de menor custo.'
      },
      {
        id: 'sec05_deckout',
        title: 'Esgotamento de Deck (Deck Out)',
        description: 'Caso o deck principal de um jogador chegue ao fim (0 cartas), ele NÃO é derrotado instantaneamente. Em vez disso, sempre que tiver a obrigação de comprar uma carta e seu deck estiver vazio, ele perde 3 pontos de Vida diretamente.'
      }
    ]
  },
  {
    id: 'sec06',
    sectionNumber: 'Seção 06',
    title: 'ARQUÉTIPOS',
    badge: 'Classificações & Linhagens',
    subtitle: 'Pesquise e consulte as habilidades intrínsecas de cada classe do Macroverso.',
    content: 'Todas as classificações e linhagens de arquétipos registradas no jogo. Você pode editar ou acrescentar observações exclusivas para os arquétipos no Modo Mesão.',
    items: []
  },
  {
    id: 'sec07',
    sectionNumber: 'Seção 07',
    title: 'CAMPOS',
    badge: 'Tabuleiro Tático Interativo',
    subtitle: 'Disposição Oficial do Tabuleiro (Playmat) — Clique em qualquer setor abaixo para explorar a função das zonas de combate, heróis, retaguarda, cemitério e mana.',
    content: 'Explore abaixo as zonas táticas do campo de batalha e o tabuleiro interativo oficial.',
    items: [
      {
        id: 'sec07_zone_1',
        title: '1. Zona de Combatentes (5 Espaços)',
        description: 'Linha de frente onde até 5 Combatentes ativos são posicionados para declarar ataques e proteger o jogador.'
      },
      {
        id: 'sec07_zone_2',
        title: '2. Zona de Herói (1 Espaço)',
        description: 'Espaço central dedicado ao Herói principal quando invocado em campo.'
      },
      {
        id: 'sec07_zone_3',
        title: '3. Zona de Equipamentos e Efeitos (5 Espaços)',
        description: 'Retaguarda de suporte para posicionar Equipamentos e Cartas de Efeito ativas.'
      },
      {
        id: 'sec07_zone_4',
        title: '4. Deck Principal & Deck de Herói / Tokens',
        description: 'Deck Principal (30 a 35 cartas sem cópias repetidas) e Deck de Heróis separado (Herói + até 15 Tokens).'
      },
      {
        id: 'sec07_zone_5',
        title: '5. Zona Morta & Zona Apagada',
        description: 'Zona Morta para cartas destruídas/usadas e Zona Apagada para cartas banidas permanentemente da partida.'
      },
      {
        id: 'sec07_zone_6',
        title: '6. Cristais de Mana (12 por Rodada) & Vida (20 PV)',
        description: 'Reserva de Mana renovada para 12 no início de cada rodada e marcador de Pontos de Vida do jogador.'
      }
    ]
  }
];

export interface GameManualData {
  patchTitle: string;
  patchDate: string;
  noveltyMessage: string;
  isNoveltyActive: boolean;
  patchNotes: PatchNoteItem[];
  
  basico: {
    deckRules: string[];
    statusItems: Array<{ label: string; text: string; iconType: string }>;
    structureObjective: string;
    structureDuel: string;
    structureRounds: string;
    structureStart: string;
    structureMulligan: string;
    firstRoundNote: string;
  };

  cartas: {
    structureTitle?: string;
    structureItems: Array<{ label: string; text: string; color?: string }>;
    combatenteText: string;
    heroiText: string;
    equipamentoText: string;
    efeitoText: string;
    tokenText?: string;
  };

  turnos: {
    roundOverview: string;
    phases: Array<{ step: string; title: string; description: string; color: string }>;
    combatRules: string[];
  };

  regras: {
    chainsText: string;
    chainsPriorityText: string;
    deckOutText: string;
    observations: string[];
  };

  campos?: {
    title: string;
    subtitle: string;
    badgeText: string;
    extraNotes?: string;
  };

  mesaoTitle?: string;
  mesaoSubtitle?: string;
  mesaoSections?: MesaoSectionItem[];
  mesaoManual?: {
    patchTitle: string;
    patchDate: string;
    noveltyMessage: string;
    isNoveltyActive: boolean;
    patchNotes: PatchNoteItem[];
    basico: GameManualData['basico'];
    cartas: GameManualData['cartas'];
    turnos: GameManualData['turnos'];
    regras: GameManualData['regras'];
    campos?: GameManualData['campos'];
    archetypes?: ArchetypeData[];
  };

  lastUpdated?: string;
}

export const defaultManualData: GameManualData = {
  patchTitle: 'Patch Atual - Balanceamento & Regras Oficiais',
  patchDate: '24/10/2026',
  noveltyMessage: 'Novas diretrizes de Dano Primordial, Correntes e Limite de Reações atualizadas!',
  isNoveltyActive: true,
  mesaoTitle: 'MANUAL E REGRAS — MODO MESÃO',
  mesaoSubtitle: 'Consulte todas as diretrizes oficiais do Modo Mesão, fases de turno, regras avançadas, arquétipos e layout do campo em seções retráteis.',
  mesaoSections: defaultMesaoSections,
  campos: {
    title: 'Topologia & Zonas do Tabuleiro',
    subtitle: 'Clique em qualquer setor abaixo para explorar a função das zonas de combate, heróis, retaguarda, cemitério e mana.',
    badgeText: 'Toque nas zonas para detalhes',
    extraNotes: ''
  },
  patchNotes: [
    {
      title: '1. Reações Limitadas',
      description: 'Apenas uma carta de reação a uma ação (desde que tenha mana suficiente).'
    },
    {
      title: '2. Correntes Inquebráveis',
      description: 'Não é permitido quebrar a corrente de efeitos de cartas após ser iniciada.'
    },
    {
      title: '3. Ordem de Autoridade',
      description: 'Efeitos com "A Qualquer Momento" (exceto Macroversal) > Dano Primordial > Arquétipo > Efeitos de começo de rodada > Efeitos de começo de turno > Efeitos normais (efeitos condicionais não se aplicam nessa ordem e devem seguir suas condições).',
      example: 'Exemplo: se a carta causar 5 de dano no começo da rodada, e tiver um Conceito, ele recupera as 5 de vida antes.'
    },
    {
      title: '4. Remoção de Alvo',
      description: 'Remover um alvo de um ataque durante o combate nega o ataque do atacante; ele não poderá atacar novamente nesse mesmo turno.'
    },
    {
      title: '5. Invocação de Heróis',
      description: 'Heróis só podem ser invocados por outras cartas de invocação caso não possuam condições de invocação próprias na carta de herói. Nesses casos, deve-se cumprir estritamente a condição de invocação.'
    },
    {
      title: '6. Dano Primordial',
      description: 'O Dano Primordial se aplica a todas as cartas do jogador inimigo (Deck, mão ou Zonas) e deve ser aplicado quando o Herói ou Combatente é invocado, reduzindo sua vida. Caso ela seja zerada, a carta é enviada diretamente à Zona Morta, ignorando arquétipos e efeitos de campo. Se não morrer, entra em campo com vida reduzida. Cartas mortas pelo Dano Primordial não disparam efeitos de campo nem de eliminação em combate.'
    },
    {
      title: '7. Equipamentos no Inimigo',
      description: 'Equipamentos podem ser colocados no campo inimigo equipando um combatente dele (exceto se a própria carta especificar o contrário).'
    },
    {
      title: '8. Sinergia de Heróis',
      description: 'Heróis cujo efeito interaja diretamente com outro herói que possua nome diferente podem ser colocados no mesmo deck (exemplo: Otto e Asmonious).'
    },
    {
      title: '9. Efeitos em Combate',
      description: 'Somente efeitos de combatentes condicionais ou com "A Qualquer Momento" podem ser usados durante o combate.',
      example: 'Ex: "Durante o combate esse combatente recebe 8 de ataque" ou "A qualquer momento, retire 3 de ataque deste combatente e remova uma carta".'
    },
    {
      title: '10. Invocação Negada',
      description: 'Quando um Herói (do tipo que se invoca pelo próprio efeito) tem sua invocação negada, ele fica impossibilitado de ser invocado novamente até a rodada seguinte.'
    },
    {
      title: '11. Resoluções Automáticas',
      description: 'Não é possível responder a cartas que não foram ativadas por escolha do jogador (exemplo: resolução automática disparada por ação inimiga).'
    },
    {
      title: '12. Efeitos Negados e Invocações',
      description: 'Cartas com "nega o efeito de carta" não podem negar invocação. Combatentes com efeitos negados perdem todos os efeitos em campo. Cartas com "nega uma carta usada" podem ser usadas para negar invocações.'
    }
  ],

  basico: {
    deckRules: [
      'Deck Composto por 30 a 35 cartas (contando com os heróis, se houver).',
      'Não é permitido cartas repetidas em todo o deck.',
      'O uso de Herói é opcional, mas se usar, apenas 1 Herói e suas variações no Deck (com exceções para heróis que interagem entre si).',
      'Tokens: Os Tokens ficam no Deck de Heróis e você pode colocar no máximo 15. Quando deixam o campo, voltam para o Deck de Heróis.',
      'Opcionais: Campo físico, marcadores de status/vida/mana e dados D6/D20 para efeitos.'
    ],
    statusItems: [
      { label: 'Vida Padrão', text: '20 pontos. Se chegar a 0, você perde o duelo.', iconType: 'heart' },
      { label: 'Mana Padrão', text: '12 pontos por rodada. Se renova no começo de cada rodada.', iconType: 'droplet' },
      { label: 'Runas & Recursos', text: 'Recursos especiais gerados para ativação de efeitos poderosos.', iconType: 'sparkles' }
    ],
    structureObjective: 'Reduzir a vida do oponente a 0.',
    structureDuel: 'Melhor de 3 jogos (1x1 ou 2x2 cooperativo).',
    structureRounds: 'Cada rodada possui 2 turnos (Ataque e Defesa) para cada jogador alternadamente.',
    structureStart: 'Pedra, Papel e Tesoura ou rolagem de Dado para decidir quem começa atacando.',
    structureMulligan: 'Ambos os jogadores compram 5 cartas. Cada um pode retornar todas e comprar 5 novas uma única vez.',
    firstRoundNote: 'Nota de Equilíbrio: Na primeira rodada completa de abertura, nenhum combatente causa dano de combate direto.'
  },

  cartas: {
    structureTitle: 'Anatomia & Estrutura das Cartas',
    structureItems: [
      { label: 'Categoria (CT)', text: 'Custo em Cristais de Mana para invocação ou uso da carta.', color: 'text-amber-400' },
      { label: 'Status', text: 'Ataque (Dano físico/mágico) e Vida (apenas Combatentes e Heróis).', color: 'text-white' },
      { label: 'Arquétipo', text: 'Afiliações e títulos que concedem habilidades sinérgicas extras.', color: 'text-purple-400' },
      { label: 'Tipo', text: 'Ícone identificador e moldura cromática correspondente.', color: 'text-blue-400' }
    ],
    combatenteText: 'Os "monstros" comuns e auxiliares de cada deck. Não são classificados como Heróis a não ser por efeitos únicos. Lutam na linha de frente e atacam os inimigos.',
    heroiText: 'Foco principal do deck. Inicialmente ficam fora do deck principal, em sua Zona de Herói dedicada, necessitando de condições específicas para serem invocados. Limite de 1 Herói em campo por jogador (salvo exceções).',
    equipamentoText: 'Alteram status, adicionam arquétipos ou concedem habilidades únicas ao combatente equipado. Ficam vinculados ao alvo até que ele saia de campo. Caso o herói seja substituído, o equipamento é herdado pelo novo herói.',
    efeitoText: 'Cartas de intervenção imediata, feitiços de uso único ou contínuos que alteram o rumo do jogo. Possuem custo em Mana e condições de ativação. Ao terminarem, são enviadas à Zona Morta.',
    tokenText: 'Tokens são cartas vinculadas a cartas que se utilizam delas, tokens só podem ser afetadas por cartas que as afetam diretamente, elas ocupam espaço em campo mas não declaram ataques e nem possuem efeitos, tokens também não podem ser equipados. Os Tokens ficam no deck de heróis e você pode colocar no máximo 15, quando deixam o campo, elas voltam para o deck de heróis.'
  },

  turnos: {
    roundOverview: 'O jogo opera em formato dinâmico de Ação e Reação. Sempre que o jogador atacante realiza uma jogada, o defensor tem direito imediato à Reação com suas cartas disponíveis. Declarar ataque consome a ação de combate. Todas as cartas usadas consomem Mana de acordo com sua Categoria (CT).',
    phases: [
      { step: '1', title: 'Início de Rodada', description: 'Ambos os jogadores recuperam Mana para 12. Cada jogador compra 1 carta. Efeitos contínuos de início de rodada ativam em prioridade.', color: 'border-purple-500 bg-purple-500/10' },
      { step: '2', title: 'Turno de Ataque (Jogador 1)', description: 'Jogador 1 gasta Mana em cartas -> Declara Ataques -> Jogador 2 Reage com cartas -> Resolução de combate -> J1 Encerra seu turno.', color: 'border-blue-500 bg-blue-500/10' },
      { step: '3', title: 'Turno de Ataque (Jogador 2)', description: 'Jogador 2 gasta Mana em cartas -> Declara Ataques -> Jogador 1 Reage com cartas -> Resolução de combate -> J2 Encerra seu turno.', color: 'border-red-500 bg-red-500/10' },
      { step: '4', title: 'Fim da Rodada', description: 'Efeitos de fim de rodada encerram. Se nenhum jogador foi derrotado, inicia-se uma nova rodada e os 12 Cristais de Mana são renovados.', color: 'border-emerald-500 bg-emerald-500/10' }
    ],
    combatRules: [
      'Em seu turno de ataque, o jogador pode declarar ataques contra alvos válidos.',
      'Cada combatente em campo pode atacar 1 vez por rodada por padrão (exceto por efeitos de ataque duplo).',
      'Alvos Primários: Combatentes ou Heróis na linha de frente inimiga.',
      'Ataque Direto ao Jogador: Permitido apenas se o campo inimigo estiver desprovido de combatentes e heróis ativos.',
      'Cálculo de Combate: O Atacante aplica seu ATAQUE contra a VIDA atual do alvo. O alvo deduz sua vida no montante equivalente ao dano.',
      'Morte por Combate: Quando a vida de um combatente atinge 0, ele é enviado imediatamente à Zona Morta.',
      'Múltiplos Ataques: Um mesmo combatente inimigo pode ser alvo concentrado de vários ataques no mesmo turno.',
      'Invocação Pós-Ataque: Combatentes invocados após o início da fase de ataque não podem atacar na mesma rodada (exceto Heróis com invocação rápida).'
    ]
  },

  regras: {
    chainsText: 'Sequência de cartas jogadas em resposta umas às outras. A ordem de resolução obedece à regra LIFO (Last In, First Out — a última carta jogada resolve primeiro). A Reação resolve antes da Ação inicial.',
    chainsPriorityText: 'Se duas cartas possuírem exatamente o mesmo gatilho temporal, a Categoria (CT) determina a precedência: cartas de CT maior têm prioridade de ativação sobre cartas de menor custo.',
    deckOutText: 'Caso o deck principal de um jogador chegue ao fim (0 cartas), ele NÃO é derrotado instantaneamente. Em vez disso, sempre que tiver a obrigação de comprar uma carta e seu deck estiver vazio, ele perde 3 pontos de Vida diretamente.',
    observations: [
      'O uso de Herói é opcional, mas caso utilize, o limite máximo é de 1 Herói no deck (salvo cartas com texto que autorizem interação mútua).',
      'Vida reduzida a 0 nem sempre decreta o fim de jogo imediato caso existam cartas ou efeitos de imortalidade/ressurreição em campo.',
      'Sempre que uma carta for buscada, selecionada ou retornada ao Deck, este deve ser obrigatoriamente reembaralhado.',
      'Heróis destruídos ou devolvidos retornam para a Zona do Deck de Heróis, e jamais para o Deck Principal.',
      'Tanto a Vida (20) quanto a Mana (12) podem ultrapassar seus limites iniciais por meio de bônus e feitiços.',
      'Arquétipos especiais como Lúmen e Darkus possuem linhagens de evolução ativadas por cartas específicas.',
      'Não existe limite máximo para cartas acumuladas na mão do jogador.',
      'Tokens ficam no Deck de Heróis (máximo de 15), ocupam espaço em campo sem declarar ataques, sem efeitos e sem poderem ser equipados; ao deixarem o campo, retornam para o Deck de Heróis.'
    ]
  }
};

export function resolveMesaoManualData(
  source: GameManualData,
  normalArchetypes: ArchetypeData[] = []
): NonNullable<GameManualData['mesaoManual']> & { archetypes: ArchetypeData[] } {
  const m = source.mesaoManual;
  const baseCampos = source.campos || defaultManualData.campos!;

  const mergedArchetypes: ArchetypeData[] = (() => {
    if (!m?.archetypes || m.archetypes.length === 0) {
      return JSON.parse(JSON.stringify(normalArchetypes));
    }
    const copy: ArchetypeData[] = JSON.parse(JSON.stringify(m.archetypes));
    // Ensure any new archetype from normal mode is also present in Modo Mesão
    normalArchetypes.forEach(na => {
      if (!copy.some(ca => ca.name.toLowerCase() === na.name.toLowerCase())) {
        copy.push(JSON.parse(JSON.stringify(na)));
      }
    });
    return copy;
  })();

  return {
    patchTitle: m?.patchTitle || source.patchTitle || defaultManualData.patchTitle,
    patchDate: m?.patchDate || source.patchDate || defaultManualData.patchDate,
    noveltyMessage: m?.noveltyMessage ?? source.noveltyMessage ?? defaultManualData.noveltyMessage,
    isNoveltyActive: m?.isNoveltyActive ?? source.isNoveltyActive ?? true,
    patchNotes:
      m?.patchNotes && m.patchNotes.length > 0
        ? m.patchNotes
        : JSON.parse(JSON.stringify(source.patchNotes || defaultManualData.patchNotes)),
    basico: m?.basico
      ? { ... JSON.parse(JSON.stringify(source.basico || defaultManualData.basico)), ...m.basico }
      : JSON.parse(JSON.stringify(source.basico || defaultManualData.basico)),
    cartas: m?.cartas
      ? {
          ...JSON.parse(JSON.stringify(source.cartas || defaultManualData.cartas)),
          ...m.cartas,
          structureItems:
            m.cartas.structureItems && m.cartas.structureItems.length > 0
              ? m.cartas.structureItems
              : JSON.parse(JSON.stringify(source.cartas?.structureItems || defaultManualData.cartas.structureItems))
        }
      : JSON.parse(JSON.stringify(source.cartas || defaultManualData.cartas)),
    turnos: m?.turnos
      ? { ...JSON.parse(JSON.stringify(source.turnos || defaultManualData.turnos)), ...m.turnos }
      : JSON.parse(JSON.stringify(source.turnos || defaultManualData.turnos)),
    regras: m?.regras
      ? { ...JSON.parse(JSON.stringify(source.regras || defaultManualData.regras)), ...m.regras }
      : JSON.parse(JSON.stringify(source.regras || defaultManualData.regras)),
    campos: m?.campos
      ? { ...baseCampos, ...m.campos }
      : { ...baseCampos },
    archetypes: mergedArchetypes
  };
}

interface GameGuideSectionsProps {
  archetypes: ArchetypeData[];
  onSelectArchetype?: (name: string) => void;
  isAdmin: boolean;
  onOpenArchetypeModal?: (archetype: ArchetypeData) => void;
  ArchetypeCardComponent: React.ComponentType<any>;
  cardTypesShowcase?: React.ReactNode;
  textureSlot?: ThemeTextureSlot;
  panelTextureSlot?: ThemeTextureSlot;
  showPlaceholderBadge?: boolean;
  onConfigureTexture?: (slotId: string) => void;
  tourOpenManualSection?: string | null;
  onOpenTutorialMatch?: () => void;
}

export const GameGuideSections: React.FC<GameGuideSectionsProps> = ({
  archetypes,
  onSelectArchetype,
  isAdmin,
  ArchetypeCardComponent,
  cardTypesShowcase,
  textureSlot,
  panelTextureSlot,
  showPlaceholderBadge,
  onConfigureTexture,
  tourOpenManualSection,
  onOpenTutorialMatch
}) => {
  const [data, setData] = useState<GameManualData>(() => readBrowserCache<GameManualData>('ld_cache_gameManual_v3') || defaultManualData);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorInitialTab, setEditorInitialTab] = useState<'patch' | 'basico' | 'cartas' | 'turnos' | 'regras' | 'arquetipos' | 'campos'>('patch');
  const [archetypeSearch, setArchetypeSearch] = useState('');
  const [isMesaoMode, setIsMesaoMode] = useState(false);
  const [mesaoFeedback, setMesaoFeedback] = useState<string | null>(null);

  // Collapsible state for each of the sections
  // 1: PATCH ATUAL, 2: BASICO, 3: CARTAS, 4: TURNOS, 5: REGRAS, 6: ARQUÉTIPOS, 7: CAMPOS, 8: RARIDADES
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    patch: true,
    basico: false,
    cartas: false,
    turnos: false,
    regras: false,
    arquetipos: true,
    campos: false,
    raridades: true,
    faq: false,
    videos: true
  });

  // Garante sincronamente na renderização que qualquer menu retrátil do Manual mostrado durante o tutorial já esteja ABERTO no frame 1
  const [prevTourManualSection, setPrevTourManualSection] = useState<string | null | undefined>(
    tourOpenManualSection
  );
  if (tourOpenManualSection !== prevTourManualSection) {
    setPrevTourManualSection(tourOpenManualSection);
    if (tourOpenManualSection) {
      if (tourOpenManualSection === 'turnos_regras') {
        setOpenSections({
          patch: false,
          basico: false,
          cartas: false,
          turnos: true,
          regras: true,
          arquetipos: false,
          campos: false,
          raridades: false,
          faq: false,
          videos: false
        });
      } else {
        setOpenSections({
          patch: tourOpenManualSection === 'patch',
          basico: tourOpenManualSection === 'basico',
          cartas: tourOpenManualSection === 'cartas',
          turnos: tourOpenManualSection === 'turnos',
          regras: tourOpenManualSection === 'regras',
          arquetipos: tourOpenManualSection === 'arquetipos',
          campos: tourOpenManualSection === 'campos',
          raridades: tourOpenManualSection === 'raridades',
          faq: tourOpenManualSection === 'faq',
          videos: tourOpenManualSection === 'videos'
        });
      }
    }
  }

  // Raridades data & state (Frame Moderno & Frame Legado)
  const [rarityItems, setRarityItems] = useState<RarityGuideItem[]>(() => readBrowserCache<RarityGuideItem[]>('ld_cache_rarities_v2') || defaultRarityItems);
  const [selectedRarityFrame, setSelectedRarityFrame] = useState<'all' | 'Moderno' | 'Legado'>('all');
  const [isEditingRarities, setIsEditingRarities] = useState(false);
  const [uploadingRarityId, setUploadingRarityId] = useState<string | null>(null);
  const [isSavingRarities, setIsSavingRarities] = useState(false);
  const [rarityFeedback, setRarityFeedback] = useState<string | null>(null);

  // Arquétipos editor state inside Manual
  const { saveArchetype } = useCards();
  const [editingArchetype, setEditingArchetype] = useState<{
    isCreating: boolean;
    name: string;
    imageUrl: string;
    description: string;
    patchDate: string;
    isNew: boolean;
  } | null>(null);
  const [isUploadingArchetypeIcon, setIsUploadingArchetypeIcon] = useState(false);
  const [isSavingArchetype, setIsSavingArchetype] = useState(false);
  const [archetypeFeedback, setArchetypeFeedback] = useState<string | null>(null);

  const mesaoResolved = resolveMesaoManualData(data, archetypes);
  const activeManual = isMesaoMode ? mesaoResolved : data;
  const activeArchetypes = isMesaoMode ? mesaoResolved.archetypes : archetypes;

  const handleUploadArchetypeIcon = async (file: File) => {
    if (!file || !editingArchetype) return;
    try {
      setIsUploadingArchetypeIcon(true);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileRef = ref(storage, `archetype_icons/${Date.now()}_${safeName}`);
      await uploadBytes(fileRef, file, buildCachedUploadMetadata(file));
      const url = await getDownloadURL(fileRef);
      setEditingArchetype(prev => prev ? { ...prev, imageUrl: url } : null);
      setArchetypeFeedback('Ícone do arquétipo enviado com sucesso!');
      setTimeout(() => setArchetypeFeedback(null), 3500);
    } catch (err) {
      console.error('Erro ao enviar ícone do arquétipo:', err);
      alert('Erro ao enviar o ícone. Tente novamente.');
    } finally {
      setIsUploadingArchetypeIcon(false);
    }
  };

  const handleSaveArchetypeForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArchetype || !editingArchetype.name.trim()) return;
    try {
      setIsSavingArchetype(true);
      const updatedArch: ArchetypeData = {
        name: editingArchetype.name.trim(),
        imageUrl: editingArchetype.imageUrl.trim(),
        description: editingArchetype.description,
        patchDate: editingArchetype.patchDate.trim() || new Date().toLocaleDateString('pt-BR'),
        isNew: editingArchetype.isNew
      };

      if (isMesaoMode) {
        const currentList = [...mesaoResolved.archetypes];
        const existingIdx = currentList.findIndex(a => a.name.toLowerCase() === updatedArch.name.toLowerCase());
        if (existingIdx >= 0) {
          currentList[existingIdx] = updatedArch;
        } else {
          currentList.unshift(updatedArch);
        }
        const updatedManual: GameManualData = {
          ...data,
          mesaoManual: {
            ...mesaoResolved,
            archetypes: currentList
          },
          lastUpdated: new Date().toISOString()
        };
        await setDoc(doc(db, 'homeSettings', 'gameManual'), sanitizeForFirestore(updatedManual), { merge: true });
        setData(updatedManual);
        writeBrowserCache('ld_cache_gameManual_v3', updatedManual);
        setArchetypeFeedback(`Arquétipo "${updatedArch.name}" salvo no Modo Mesão!`);
      } else {
        await saveArchetype(updatedArch);
        setArchetypeFeedback(`Arquétipo "${updatedArch.name}" salvo com sucesso!`);
      }
      setEditingArchetype(null);
      setTimeout(() => setArchetypeFeedback(null), 3500);
    } catch (err) {
      console.error('Erro ao salvar arquétipo:', err);
      alert('Erro ao salvar arquétipo.');
    } finally {
      setIsSavingArchetype(false);
    }
  };

  const handleToggleArchetypeNew = async (arch: ArchetypeData) => {
    try {
      const updatedArch: ArchetypeData = {
        name: arch.name,
        imageUrl: arch.imageUrl || '',
        description: arch.description || '',
        patchDate: arch.patchDate || new Date().toLocaleDateString('pt-BR'),
        isNew: !arch.isNew
      };

      if (isMesaoMode) {
        const currentList = mesaoResolved.archetypes.map(a =>
          a.name === arch.name ? updatedArch : a
        );
        const updatedManual: GameManualData = {
          ...data,
          mesaoManual: {
            ...mesaoResolved,
            archetypes: currentList
          },
          lastUpdated: new Date().toISOString()
        };
        await setDoc(doc(db, 'homeSettings', 'gameManual'), sanitizeForFirestore(updatedManual), { merge: true });
        setData(updatedManual);
        writeBrowserCache('ld_cache_gameManual_v3', updatedManual);
      } else {
        await saveArchetype(updatedArch);
      }
      setArchetypeFeedback(
        !arch.isNew
          ? `"${arch.name}" marcado como NOVO!`
          : `Selo Novo removido de "${arch.name}".`
      );
      setTimeout(() => setArchetypeFeedback(null), 3000);
    } catch (err) {
      console.error('Erro ao alternar status Novo do arquétipo:', err);
    }
  };

  // Listen to Firestore real-time doc for game manual
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'homeSettings', 'gameManual'), (snap) => {
      if (snap.exists()) {
        const remoteData = snap.data() as Partial<GameManualData>;
        const nextManual: GameManualData = {
          ...defaultManualData,
          ...remoteData,
          mesaoTitle: remoteData.mesaoTitle || defaultManualData.mesaoTitle,
          mesaoSubtitle: remoteData.mesaoSubtitle || defaultManualData.mesaoSubtitle,
          patchNotes: remoteData.patchNotes && remoteData.patchNotes.length > 0 
            ? remoteData.patchNotes 
            : defaultManualData.patchNotes,
          basico: { ...defaultManualData.basico, ...(remoteData.basico || {}) },
          cartas: { 
            ...defaultManualData.cartas, 
            ...(remoteData.cartas || {}),
            tokenText: remoteData.cartas?.tokenText || defaultManualData.cartas.tokenText,
            structureTitle: remoteData.cartas?.structureTitle || defaultManualData.cartas.structureTitle || 'Anatomia & Estrutura das Cartas',
            structureItems: (remoteData.cartas?.structureItems && remoteData.cartas.structureItems.length > 0)
              ? remoteData.cartas.structureItems
              : defaultManualData.cartas.structureItems
          },
          turnos: { ...defaultManualData.turnos, ...(remoteData.turnos || {}) },
          regras: { ...defaultManualData.regras, ...(remoteData.regras || {}) },
          campos: { ...defaultManualData.campos!, ...(remoteData.campos || {}) },
          mesaoManual: remoteData.mesaoManual
        };
        setData(nextManual);
        writeBrowserCache('ld_cache_gameManual_v3', nextManual);
      }
      setIsLoading(false);
    }, (err) => {
      console.warn('Erro ao carregar manual do Firestore, usando padrões:', err);
      setIsLoading(false);
    });

    // Real-time listener for Raridades
    const unsubRarities = onSnapshot(doc(db, 'homeSettings', 'raritySettings'), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        if (Array.isArray(d.items) && d.items.length > 0) {
          setRarityItems(d.items);
          writeBrowserCache('ld_cache_rarities_v2', d.items);
          return;
        }
      }
      getDoc(doc(db, 'homeSettings', 'tierSettings')).then(tierSnap => {
        if (tierSnap.exists()) {
          const td = tierSnap.data();
          if (Array.isArray(td.items) && td.items.length > 0) {
            setRarityItems(td.items);
            writeBrowserCache('ld_cache_rarities_v2', td.items);
          }
        }
      }).catch(() => {});
    }, (err) => {
      console.warn('Erro ao carregar raridades do Firestore:', err);
    });

    return () => {
      unsub();
      unsubRarities();
    };
  }, []);

  const handleCopyNormalToMesao = async () => {
    const freshCopy = resolveMesaoManualData(
      { ...data, mesaoManual: undefined },
      archetypes
    );
    const updatedManual: GameManualData = {
      ...data,
      mesaoManual: freshCopy,
      lastUpdated: new Date().toISOString()
    };
    setData(updatedManual);
    writeBrowserCache('ld_cache_gameManual_v3', updatedManual);
    if (isAdmin) {
      try {
        await setDoc(
          doc(db, 'homeSettings', 'gameManual'),
          sanitizeForFirestore(updatedManual),
          { merge: true }
        );
      } catch (err) {
        console.error('Erro ao copiar dados do normal para o mesão:', err);
      }
    }
    setMesaoFeedback('Todos os dados e a disposição da Seção 01 até a Seção 07 do Modo Normal foram copiados para o Modo Mesão!');
    setTimeout(() => setMesaoFeedback(null), 3500);
  };

  const handleUploadRarityIcon = async (rarityId: string, file: File) => {
    if (!file) return;
    try {
      setUploadingRarityId(rarityId);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileRef = ref(storage, `rarity_icons/${rarityId}_${Date.now()}_${safeName}`);
      await uploadBytes(fileRef, file, buildCachedUploadMetadata(file));
      const url = await getDownloadURL(fileRef);
      
      const updated = rarityItems.map(r => r.id === rarityId ? { ...r, iconUrl: url } : r);
      setRarityItems(updated);
      
      const payload = sanitizeForFirestore({
        items: updated,
        updatedAt: new Date().toISOString()
      });
      await setDoc(doc(db, 'homeSettings', 'raritySettings'), payload, { merge: true });
      await setDoc(doc(db, 'homeSettings', 'tierSettings'), payload, { merge: true });
      
      setRarityFeedback('Ícone PNG da raridade anexado e salvo com sucesso!');
      setTimeout(() => setRarityFeedback(null), 3500);
    } catch (err) {
      console.error('Erro ao anexar ícone da raridade:', err);
      alert('Erro ao anexar o ícone PNG. Tente novamente.');
    } finally {
      setUploadingRarityId(null);
    }
  };

  const handleSaveRarities = async (itemsToSave: RarityGuideItem[]) => {
    try {
      setIsSavingRarities(true);
      const payload = sanitizeForFirestore({
        items: itemsToSave,
        updatedAt: new Date().toISOString()
      });
      await setDoc(doc(db, 'homeSettings', 'raritySettings'), payload, { merge: true });
      await setDoc(doc(db, 'homeSettings', 'tierSettings'), payload, { merge: true });
      
      setRarityFeedback('Raridades das Cartas salvas com sucesso!');
      setIsEditingRarities(false);
      setTimeout(() => setRarityFeedback(null), 3500);
    } catch (err) {
      console.error('Erro ao salvar raridades:', err);
      alert('Erro ao salvar as configurações de raridades.');
    } finally {
      setIsSavingRarities(false);
    }
  };

  const handleResetDefaultRarities = async () => {
    if (!window.confirm('Deseja restaurar todas as 17 raridades oficiais padrão (11 Moderno + 6 Legado)?')) return;
    try {
      setIsSavingRarities(true);
      setRarityItems(defaultRarityItems);
      const payload = sanitizeForFirestore({
        items: defaultRarityItems,
        updatedAt: new Date().toISOString()
      });
      await setDoc(doc(db, 'homeSettings', 'raritySettings'), payload, { merge: true });
      await setDoc(doc(db, 'homeSettings', 'tierSettings'), payload, { merge: true });
      setRarityFeedback('17 Raridades Oficiais restauradas com sucesso!');
      setIsEditingRarities(false);
      setTimeout(() => setRarityFeedback(null), 3500);
    } catch (err) {
      console.error('Erro ao restaurar raridades padrão:', err);
    } finally {
      setIsSavingRarities(false);
    }
  };

  const handleAddRarity = () => {
    const nextNum = rarityItems.length + 1;
    const newRarity: RarityGuideItem = {
      id: `rarity-${Date.now()}`,
      name: `Nova Raridade ${nextNum}`,
      frame: 'Moderno',
      badge: 'Nova Classificação',
      iconUrl: '',
      description: 'Breve explicação sobre as características visuais, prestígio e tiragem desta raridade no jogo.',
      color: 'slate'
    };
    setRarityItems(prev => [...prev, newRarity]);
  };

  const handleDeleteRarity = (id: string) => {
    if (rarityItems.length <= 1) {
      alert('É necessário manter pelo menos uma raridade cadastrada.');
      return;
    }
    setRarityItems(prev => prev.filter(r => r.id !== id));
  };

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const openEditorAtTab = (tab: 'patch' | 'basico' | 'cartas' | 'turnos' | 'regras' | 'arquetipos' | 'campos') => {
    setEditorInitialTab(tab);
    setIsEditorOpen(true);
  };

  const expandAll = () => {
    setOpenSections({
      patch: true,
      basico: true,
      cartas: true,
      turnos: true,
      regras: true,
      arquetipos: true,
      campos: true,
      raridades: true,
      faq: true,
      videos: true
    });
  };

  const collapseAll = () => {
    setOpenSections({
      patch: false,
      basico: false,
      cartas: false,
      turnos: false,
      regras: false,
      arquetipos: false,
      campos: false,
      raridades: false,
      faq: false,
      videos: false
    });
  };

  const filteredArchetypes = activeArchetypes.filter(arch => 
    arch.name.toLowerCase().includes(archetypeSearch.toLowerCase()) ||
    (arch.description && arch.description.toLowerCase().includes(archetypeSearch.toLowerCase()))
  );

  return (
    <section id="manual-regras" className="py-16 md:py-24 ld-medieval-section relative border-b border-[#c8a252]/20 text-[#e6decb] overflow-hidden">
      {textureSlot && (
        <ArcaneCyberTextureLayer
          slot={textureSlot}
          variant="hybrid"
          showPlaceholderBadge={showPlaceholderBadge}
          onOpenConfig={onConfigureTexture}
        />
      )}
      <div className="container mx-auto px-4 sm:px-6 max-w-5xl relative z-10">

        {/* TIPOS DE CARTAS (ACIMA DE PATCH ATUAL) */}
        {cardTypesShowcase && (
          <div className="mb-12">
            {cardTypesShowcase}
          </div>
        )}

        {/* Novelty Alert Strip (discreto e integrado à pedra — sem blocos aninhados nem pulsing) */}
        {activeManual.isNoveltyActive && (
          <div className="mb-10 py-4 px-5 bg-[#141019]/85 border-y border-[#c8a252]/40 relative">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
              <div className="flex items-start gap-3.5">
                <div className="p-2 bg-[#1c1610] border border-[#c8a252]/45 text-[#e8c367] shrink-0 mt-0.5 md:mt-0 rounded-[2px]">
                  <Sparkles size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap mb-1">
                    <span className="text-[10px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252]">
                      Atualização do Códex {isMesaoMode ? '· Modo Mesão' : ''}
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84] tabular-nums">
                      {activeManual.patchDate || 'Patch Recente'}
                    </span>
                  </div>
                  <h4 className="text-sm sm:text-base font-cinzel font-bold text-[#f5ecda] leading-snug tracking-wide">
                    {activeManual.noveltyMessage || 'O jogo foi atualizado com novos esclarecimentos e regras de combate!'}
                  </h4>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                <button
                  onClick={() => {
                    setOpenSections(prev => ({ ...prev, patch: true }));
                    const el = document.getElementById('section-patch');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="arena-btn px-4 py-2 bg-[#1f1926] hover:bg-[#2a2117] text-[#f0d27a] border border-[#c8a252]/50 rounded-[3px] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye size={14} className="text-[#c8a252]" /> Ler Patch Notes
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Section Header */}
        <div data-tour-id="tour-manual-header" className={`flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8 pb-6 border-b ${isMesaoMode ? 'border-[#2f855a]/50' : 'border-[#c8a252]/28'}`}>
          <div className="flex-1 min-w-0">
            <div className={`flex items-center gap-2 text-[11px] font-cinzel font-bold uppercase tracking-[0.26em] mb-2 ${isMesaoMode ? 'text-[#6ee7b7]' : 'text-[#c8a252]'}`}>
              {isMesaoMode ? <Users size={14} className="shrink-0" /> : <BookOpen size={14} className="shrink-0" />}
              <span>{isMesaoMode ? 'Regras Multijogador · Modo Mesão' : 'Tomo de Regras Oficiais'}</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-cinzel font-black text-[#f5ecda] uppercase tracking-[0.07em] flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {isMesaoMode ? (
                <>
                  <span className="text-[#86efac]">{data.mesaoTitle || 'MANUAL E REGRAS — MODO MESÃO'}</span>
                  <span className="text-[#c8a252] text-sm sm:text-base font-mono whitespace-nowrap">
                    Patch {activeManual.patchDate || 'Atual'}
                  </span>
                </>
              ) : (
                <>
                  <span>MANUAL E REGRAS</span>
                  <span className="text-[#c8a252] text-sm sm:text-base font-mono whitespace-nowrap">
                    Patch {activeManual.patchDate || 'Atual'}
                  </span>
                </>
              )}
            </h2>
            <p className="text-[#b4a792] text-sm mt-1.5 max-w-2xl leading-relaxed">
              {isMesaoMode
                ? (data.mesaoSubtitle || 'Consulte todas as diretrizes oficiais do Modo Mesão, fases de turno, regras avançadas, arquétipos e layout do campo em capítulos retráteis.')
                : 'Consulte todas as diretrizes oficiais de jogo, fases de turno, regras avançadas, arquétipos e layout do campo em capítulos retráteis.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-2.5 shrink-0">
            {/* Botões Normal e Modo Mesão lado a lado */}
            <div className="inline-flex items-center p-1 bg-[#110d15] border border-[#c8a252]/35 rounded-[3px] gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsMesaoMode(false);
                  setEditingArchetype(null);
                }}
                className={`arena-btn text-xs font-cinzel font-bold uppercase tracking-wider px-3.5 py-2 rounded-[2px] transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  !isMesaoMode
                    ? 'ld-forged-cta'
                    : 'text-[#a79a84] hover:text-[#f5ecda] border border-transparent'
                }`}
                title="Exibir o Manual no Modo Normal"
              >
                <BookOpen size={14} />
                <span>Modo Normal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMesaoMode(true);
                  setEditingArchetype(null);
                }}
                className={`arena-btn text-xs font-cinzel font-bold uppercase tracking-wider px-3.5 py-2 rounded-[2px] transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isMesaoMode
                    ? 'bg-[#1e5c42] text-[#ecfdf5] border border-[#6ee7b7]/50'
                    : 'text-[#a79a84] hover:text-[#86efac] border border-transparent'
                }`}
                title="Exibir o Manual no Modo Mesão (Seção 01 até Seção 07 com mesma disposição)"
              >
                <Users size={14} />
                <span>Modo Mesão</span>
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onOpenTutorialMatch && (
                <button
                  type="button"
                  onClick={onOpenTutorialMatch}
                  className="arena-btn ld-forged-cta text-[11px] px-3.5 py-1.5 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title="Jogue uma partida guiada passo a passo aprendendo todos os tipos de cartas e zonas do campo"
                >
                  <Play size={12} fill="currentColor" /> Partida Tutorial (Novatos)
                </button>
              )}
              <button
                onClick={expandAll}
                className="arena-btn text-[11px] font-cinzel font-bold uppercase tracking-wider px-3 py-1.5 bg-[#141019] hover:bg-[#1e1826] border border-[#c8a252]/30 text-[#dfd4be] rounded-[3px] transition whitespace-nowrap cursor-pointer"
              >
                Expandir Tudo
              </button>
              <button
                onClick={collapseAll}
                className="arena-btn text-[11px] font-cinzel font-bold uppercase tracking-wider px-3 py-1.5 bg-[#141019] hover:bg-[#1e1826] border border-[#c8a252]/30 text-[#dfd4be] rounded-[3px] transition whitespace-nowrap cursor-pointer"
              >
                Recolher Tudo
              </button>
              
              {isAdmin && (
                <button
                  onClick={() => openEditorAtTab('patch')}
                  className="arena-btn ld-forged-cta text-[11px] px-3.5 py-1.5 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title={isMesaoMode ? 'Editar as seções 01 a 07 do Modo Mesão' : 'Editar todas as seções e patch do manual'}
                >
                  <Edit2 size={12} /> {isMesaoMode ? 'Editar Modo Mesão' : 'Editar Manual'}
                </button>
              )}
            </div>
          </div>
        </div>

        {mesaoFeedback && (
          <div className="mb-6 p-3.5 rounded-[3px] bg-[#143325]/85 border border-[#34d399]/45 text-[#d1fae5] text-xs font-bold flex items-center gap-2 animate-in fade-in">
            <CheckCircle size={16} className="text-[#6ee7b7] shrink-0" />
            <span>{mesaoFeedback}</span>
          </div>
        )}

        {/* Capítulos do Grimório — Lista contínua entalhada em pedra sem blocos empilhados */}
        <div className="border-t border-[#c8a252]/28 divide-y divide-[#c8a252]/20">

          {/* 1. PATCH ATUAL */}
          <div id="section-patch" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('patch')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Scale size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo I · Protocolo
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84] tabular-nums">
                      {activeManual.patchDate || 'Atual'}
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    PATCH ATUAL
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('patch')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('patch')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.patch ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.patch && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-6 animate-in slide-in-from-top-2 duration-200">
                <div className="bg-[#16111c]/88 p-4 rounded-[3px] border border-[#c8a252]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-cinzel font-bold text-[#f5ecda] text-base sm:text-lg flex items-center gap-2 tracking-wide">
                      <Sparkles size={16} className="text-[#e8c367]" />
                      {activeManual.patchTitle}
                    </h4>
                    <p className="text-xs sm:text-sm font-lore text-[#cfc3ab] mt-0.5">
                      Diretrizes oficiais vigentes e esclarecimento de interações no formato {isMesaoMode ? 'Modo Mesão' : 'competitivo e casual'}.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-cinzel uppercase tracking-[0.2em] text-[#a79a84] block">Última Revisão</span>
                    <span className="text-sm font-bold font-mono text-[#e8c367]">{activeManual.patchDate}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeManual.patchNotes.map((note, idx) => (
                    <div 
                      key={idx} 
                      className="bg-[#141019]/85 p-4 rounded-[3px] border border-[#c8a252]/22 hover:border-[#c8a252]/55 transition"
                    >
                      <h5 className="font-cinzel font-bold text-[#e8c367] text-sm mb-1.5 flex items-start gap-2 tracking-wide">
                        <span>{note.title}</span>
                      </h5>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                        {note.description}
                      </p>
                      {note.example && (
                        <div className="mt-2.5 text-xs italic font-lore text-[#b8aa93] bg-[#0b0810]/80 p-2.5 rounded-[2px] border-l-2 border-[#c8a252]/50">
                          {note.example}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. BASICO */}
          <div id="section-basico" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('basico')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Info size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo II · Fundamentos
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    BÁSICO
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('basico')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('basico')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.basico ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.basico && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-5 animate-in slide-in-from-top-2 duration-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* O que é preciso */}
                  <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                    <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#e8c367] mb-3 flex items-center gap-2 tracking-wide">
                      <CheckCircle size={17} className="text-[#c8a252]" /> Construção & Requisitos do Deck
                    </h4>
                    <ul className="space-y-2.5 text-xs sm:text-sm font-lore text-[#dfd4be]">
                      {activeManual.basico.deckRules.map((rule, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-[#c8a252] font-bold shrink-0 mt-0.5">◆</span>
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Status do Jogo */}
                  <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                    <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#e8c367] mb-3 flex items-center gap-2 tracking-wide">
                      <Info size={17} className="text-[#c8a252]" /> Status Essenciais do Jogo
                    </h4>
                    <div className="space-y-2.5">
                      {activeManual.basico.statusItems.map((item, idx) => (
                        <div key={idx} className="bg-[#0c0910]/85 p-3 rounded-[2px] border border-[#c8a252]/18">
                          <strong className="block font-cinzel text-[#f5ecda] text-xs sm:text-sm mb-0.5 tracking-wide">{item.label}</strong>
                          <span className="text-xs font-lore text-[#bfb39d] leading-relaxed">{item.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Estrutura do Duelo */}
                <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                  <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] mb-4 tracking-wide border-b border-[#c8a252]/18 pb-2">
                    Estrutura & Dinâmica da Partida
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm font-lore text-[#dfd4be]">
                    <div className="space-y-2">
                      <p><strong className="font-cinzel text-[#e8c367]">Objetivo da Vitória:</strong> {activeManual.basico.structureObjective}</p>
                      <p><strong className="font-cinzel text-[#e8c367]">Formato:</strong> {activeManual.basico.structureDuel}</p>
                      <p><strong className="font-cinzel text-[#e8c367]">Rodadas:</strong> {activeManual.basico.structureRounds}</p>
                    </div>
                    <div className="space-y-2">
                      <p><strong className="font-cinzel text-[#e8c367]">Início de Jogo:</strong> {activeManual.basico.structureStart}</p>
                      <p><strong className="font-cinzel text-[#e8c367]">Regra de Mulligan:</strong> {activeManual.basico.structureMulligan}</p>
                      <p className="text-[#e8c367] italic font-medium pt-2 border-t border-[#c8a252]/20">
                        {activeManual.basico.firstRoundNote}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. CARTAS */}
          <div id="section-cartas" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('cartas')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Layers size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo III · Tipologia
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    CARTAS
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('cartas')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('cartas')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.cartas ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.cartas && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-5 animate-in slide-in-from-top-2 duration-200">
                {/* Anatomia da Carta */}
                <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                  <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] mb-3 tracking-wide">
                    {activeManual.cartas.structureTitle || 'Anatomia & Estrutura das Cartas'}
                  </h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    {(activeManual.cartas.structureItems || defaultManualData.cartas.structureItems).map((item, idx) => (
                      <div key={idx} className="p-3 bg-[#0c0910]/85 rounded-[2px] border border-[#c8a252]/18">
                        <strong className="block font-cinzel text-[#e8c367] mb-1 font-bold tracking-wide">{item.label}</strong>
                        <span className="font-lore text-[#cfc3ab] leading-snug">{item.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5 Categorias */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Combatente */}
                  <div className="bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/22 border-l-4 border-l-blue-500/80 flex gap-3.5">
                    <div className="p-2.5 rounded-[2px] bg-[#131926] text-blue-300 border border-blue-500/35 shrink-0 h-fit">
                      <Sword size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h5 className="font-cinzel font-bold text-[#f5ecda] text-base tracking-wide">Combatente</h5>
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-blue-300/90">· Moldura Azul</span>
                      </div>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                        {activeManual.cartas.combatenteText}
                      </p>
                    </div>
                  </div>

                  {/* Herói */}
                  <div className="bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/22 border-l-4 border-l-red-600/85 flex gap-3.5">
                    <div className="p-2.5 rounded-[2px] bg-[#261216] text-red-300 border border-red-500/35 shrink-0 h-fit">
                      <Crown size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h5 className="font-cinzel font-bold text-[#f5ecda] text-base tracking-wide">Herói</h5>
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-red-300/90">· Moldura Vermelha</span>
                      </div>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                        {activeManual.cartas.heroiText}
                      </p>
                    </div>
                  </div>

                  {/* Equipamento */}
                  <div className="bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/22 border-l-4 border-l-emerald-500/80 flex gap-3.5">
                    <div className="p-2.5 rounded-[2px] bg-[#112119] text-emerald-300 border border-emerald-500/35 shrink-0 h-fit">
                      <Scale size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h5 className="font-cinzel font-bold text-[#f5ecda] text-base tracking-wide">Equipamento</h5>
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-emerald-300/90">· Moldura Verde</span>
                      </div>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                        {activeManual.cartas.equipamentoText}
                      </p>
                    </div>
                  </div>

                  {/* Efeito */}
                  <div className="bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/22 border-l-4 border-l-purple-500/80 flex gap-3.5">
                    <div className="p-2.5 rounded-[2px] bg-[#1e1328] text-purple-300 border border-purple-500/35 shrink-0 h-fit">
                      <Zap size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h5 className="font-cinzel font-bold text-[#f5ecda] text-base tracking-wide">Efeito</h5>
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-purple-300/90">· Moldura Roxa</span>
                      </div>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                        {activeManual.cartas.efeitoText}
                      </p>
                    </div>
                  </div>

                  {/* Token */}
                  <div className="bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/28 border-l-4 border-l-[#d4af37] flex gap-3.5 md:col-span-2">
                    <div className="p-2.5 rounded-[2px] bg-[#241c0e] text-[#e8c367] border border-[#c8a252]/40 shrink-0 h-fit">
                      <Hexagon size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h5 className="font-cinzel font-bold text-[#f5ecda] text-base tracking-wide">Token</h5>
                        <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#e8c367]">· Moldura Amarela</span>
                        <span className="text-[10px] font-mono uppercase text-[#b8aa93]">· Deck de Heróis (Máx. 15)</span>
                      </div>
                      <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                        {activeManual.cartas.tokenText || defaultManualData.cartas.tokenText}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. TURNOS */}
          <div id="section-turnos" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('turnos')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Clock size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo IV · Cronologia de Combate
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    TURNOS
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('turnos')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('turnos')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.turnos ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.turnos && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-5 animate-in slide-in-from-top-2 duration-200">
                <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                  <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] mb-2 tracking-wide">Estrutura da Rodada: Ação e Reação</h4>
                  <p className="text-xs sm:text-sm font-lore text-[#cfc3ab] leading-relaxed mb-5">
                    {activeManual.turnos.roundOverview}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {activeManual.turnos.phases.map((phase, idx) => (
                      <div key={idx} className="p-4 rounded-[3px] border border-[#c8a252]/28 bg-[#0c0910]/90 flex flex-col justify-between">
                        <div>
                          <div className="w-7 h-7 rounded-[2px] bg-[#1e170f] flex items-center justify-center text-xs font-cinzel font-black text-[#e8c367] mb-2.5 border border-[#c8a252]/50">
                            {phase.step}
                          </div>
                          <h5 className="font-cinzel font-bold text-[#f5ecda] text-sm mb-1.5 tracking-wide">{phase.title}</h5>
                          <p className="text-xs font-lore text-[#cfc3ab] leading-relaxed">{phase.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25 border-l-4 border-l-[#991b1b]">
                  <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#f0a29e] mb-3 flex items-center gap-2 tracking-wide">
                    <Sword size={17} className="text-[#dc2626]" /> Regras & Cálculos de Combate
                  </h4>
                  <ul className="space-y-2 text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed">
                    {activeManual.turnos.combatRules.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#c8a252] font-bold shrink-0 mt-0.5">◆</span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* 5. REGRAS */}
          <div id="section-regras" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('regras')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Scale size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo V · Código Arcano
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    REGRAS
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('regras')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('regras')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.regras ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.regras && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-5 animate-in slide-in-from-top-2 duration-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Correntes */}
                  <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                    <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#e8c367] mb-2 flex items-center gap-2 tracking-wide">
                      <Layers size={17} className="text-[#c8a252]" /> Resolução em Corrente (Chains)
                    </h4>
                    <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify mb-3">
                      {activeManual.regras.chainsText}
                    </p>
                    <div className="p-3 bg-[#0c0910]/85 rounded-[2px] border-l-2 border-[#c8a252]/55 text-xs font-lore text-[#bfb39d] leading-relaxed">
                      <strong className="font-cinzel text-[#f5ecda] block mb-0.5 tracking-wide">Precedência por CT:</strong>
                      {activeManual.regras.chainsPriorityText}
                    </div>
                  </div>

                  {/* Sem Deck */}
                  <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                    <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#e8c367] mb-2 flex items-center gap-2 tracking-wide">
                      <Ghost size={17} className="text-[#c8a252]" /> Esgotamento de Deck (Deck Out)
                    </h4>
                    <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed text-justify">
                      {activeManual.regras.deckOutText}
                    </p>
                  </div>
                </div>

                {/* Observações importantes */}
                <div className="bg-[#141019]/88 p-5 rounded-[3px] border border-[#c8a252]/25">
                  <h4 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] mb-3 flex items-center gap-2 tracking-wide">
                    <FileText size={17} className="text-[#c8a252]" /> Observações Estratégicas Fundamentais
                  </h4>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm font-lore text-[#dfd4be]">
                    {activeManual.regras.observations.map((obs, idx) => (
                      <li key={idx} className="flex items-start gap-2 bg-[#0c0910]/80 p-3 rounded-[2px] border border-[#c8a252]/16">
                        <span className="text-[#c8a252] font-bold shrink-0 mt-0.5">◆</span>
                        <span className="leading-relaxed">{obs}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* 6. ARQUÉTIPOS (EXATAMENTE A MESMA DISPOSIÇÃO EM AMBOS OS MODOS) */}
          <div id="section-arquetipos" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('arquetipos')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Crown size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo VI · Linhagens
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84] tabular-nums">
                      {activeArchetypes.length} registrados
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    ARQUÉTIPOS
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('arquetipos')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('arquetipos')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.arquetipos ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.arquetipos && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-5 animate-in slide-in-from-top-2 duration-200">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/25">
                  <div>
                    <h4 className="font-cinzel font-bold text-[#f5ecda] text-base tracking-wide">Classificações & Linhagens</h4>
                    <p className="text-xs font-lore text-[#b8aa93]">
                      Pesquise e consulte as habilidades intrínsecas de cada classe do Macroverso {isMesaoMode ? 'no Modo Mesão' : ''}.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                    <div className="relative w-full sm:w-64">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#c8a252]/70" />
                      <input
                        type="text"
                        value={archetypeSearch}
                        onChange={(e) => setArchetypeSearch(e.target.value)}
                        placeholder="Filtrar arquétipo..."
                        className="w-full bg-[#0c0910] border border-[#c8a252]/32 rounded-[3px] pl-9 pr-3 py-1.5 text-xs text-[#f5ecda] placeholder-[#8c7f6b] focus:outline-none focus:border-[#e8c367]"
                      />
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingArchetype({
                            isCreating: true,
                            name: '',
                            imageUrl: '',
                            description: '',
                            patchDate: new Date().toLocaleDateString('pt-BR'),
                            isNew: true
                          });
                        }}
                        className="arena-btn ld-forged-cta px-3.5 py-1.5 text-[11px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Plus size={14} /> Novo Arquétipo
                      </button>
                    )}
                  </div>
                </div>

                {archetypeFeedback && (
                  <div className="bg-[#143325]/85 border border-[#34d399]/45 text-[#d1fae5] px-4 py-2.5 rounded-[3px] text-xs font-bold flex items-center gap-2 animate-in fade-in">
                    <CheckCircle size={15} className="text-[#6ee7b7] shrink-0" />
                    <span>{archetypeFeedback}</span>
                  </div>
                )}

                {isAdmin && editingArchetype && (
                  <form
                    onSubmit={handleSaveArchetypeForm}
                    className="bg-[#15111a]/95 border border-[#c8a252]/50 rounded-[4px] p-4 sm:p-6 space-y-4 shadow-xl animate-in fade-in"
                  >
                    <div className="flex items-center justify-between border-b border-[#c8a252]/22 pb-3">
                      <h5 className="font-cinzel font-black text-[#f5ecda] text-sm sm:text-base flex items-center gap-2 tracking-wide">
                        <Crown size={17} className="text-[#e8c367]" />
                        {editingArchetype.isCreating ? 'Criar Novo Arquétipo' : `Editar Arquétipo: ${editingArchetype.name}`}
                        {isMesaoMode && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-[2px] bg-[#143325] text-[#86efac] border border-[#34d399]/40">
                            Modo Mesão
                          </span>
                        )}
                      </h5>
                      <button
                        type="button"
                        onClick={() => setEditingArchetype(null)}
                        className="text-[#b4a792] hover:text-[#f5ecda] p-1 rounded-[2px] hover:bg-[#231b2c] transition cursor-pointer"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#d5c8b0] mb-1">Nome do Arquétipo</label>
                        <input
                          type="text"
                          required
                          disabled={!editingArchetype.isCreating}
                          value={editingArchetype.name}
                          onChange={(e) => setEditingArchetype(prev => prev ? { ...prev, name: e.target.value } : null)}
                          placeholder="Ex: Escolhido"
                          className={`w-full bg-[#0c0910] border border-[#c8a252]/32 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] focus:outline-none focus:border-[#e8c367] ${!editingArchetype.isCreating ? 'opacity-60 cursor-not-allowed' : ''}`}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#d5c8b0] mb-1">Data do Patch</label>
                        <input
                          type="text"
                          value={editingArchetype.patchDate}
                          onChange={(e) => setEditingArchetype(prev => prev ? { ...prev, patchDate: e.target.value } : null)}
                          placeholder="Ex: 10/09/2026"
                          className="w-full bg-[#0c0910] border border-[#c8a252]/32 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] focus:outline-none focus:border-[#e8c367]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#d5c8b0] mb-1">Ícone do Arquétipo (URL ou Upload do PC)</label>
                      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                        <input
                          type="text"
                          value={editingArchetype.imageUrl}
                          onChange={(e) => setEditingArchetype(prev => prev ? { ...prev, imageUrl: e.target.value } : null)}
                          placeholder="https://..."
                          className="flex-1 bg-[#0c0910] border border-[#c8a252]/32 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] focus:outline-none focus:border-[#e8c367]"
                        />
                        <label className="arena-btn cursor-pointer bg-[#1b1510] hover:bg-[#2a2114] text-[#e8c367] border border-[#c8a252]/40 px-3.5 py-2 rounded-[3px] text-xs font-cinzel font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition shrink-0">
                          {isUploadingArchetypeIcon ? <Loader2 size={14} className="animate-spin text-[#e8c367]" /> : <Upload size={14} className="text-[#c8a252]" />}
                          <span>{isUploadingArchetypeIcon ? 'Enviando...' : 'Enviar do PC'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isUploadingArchetypeIcon}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadArchetypeIcon(file);
                            }}
                          />
                        </label>
                        {editingArchetype.imageUrl && (
                          <div className="w-10 h-10 rounded-[2px] bg-[#0c0910] border border-[#c8a252]/35 flex items-center justify-center p-1 shrink-0">
                            <img src={editingArchetype.imageUrl} alt="Preview" className="w-full h-full object-contain" />
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#d5c8b0] mb-1">Descrição / Habilidade do Arquétipo</label>
                      <textarea
                        rows={4}
                        required
                        value={editingArchetype.description}
                        onChange={(e) => setEditingArchetype(prev => prev ? { ...prev, description: e.target.value } : null)}
                        placeholder="Descreva a regra e efeito oficial deste arquétipo..."
                        className="w-full bg-[#0c0910] border border-[#c8a252]/32 rounded-[3px] p-3 text-xs text-[#f5ecda] leading-relaxed focus:outline-none focus:border-[#e8c367]"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-[#c8a252]/20">
                      <label className="flex items-center gap-2.5 cursor-pointer select-none bg-[#14291e]/60 border border-[#34d399]/35 px-3 py-2 rounded-[3px]">
                        <input
                          type="checkbox"
                          checked={editingArchetype.isNew}
                          onChange={(e) => setEditingArchetype(prev => prev ? { ...prev, isNew: e.target.checked } : null)}
                          className="w-4 h-4 rounded bg-[#0c0910] border-[#c8a252]/40 text-emerald-500 focus:ring-0"
                        />
                        <span className="text-xs font-bold text-[#86efac]">
                          Destacar com selo &quot;NOVO&quot; no Manual
                        </span>
                      </label>

                      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingArchetype(null)}
                          className="arena-btn px-4 py-2 rounded-[3px] bg-[#17121e] hover:bg-[#231b2c] border border-[#c8a252]/30 text-[#d5c8b0] text-xs font-cinzel font-bold uppercase tracking-wider transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingArchetype}
                          className="arena-btn ld-forged-cta px-5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Save size={14} />
                          <span>{isSavingArchetype ? 'Salvando...' : 'Salvar Arquétipo'}</span>
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="flex flex-col gap-3">
                  {filteredArchetypes.length > 0 ? (
                    filteredArchetypes.map((arch, idx) => (
                      <div key={arch.name || idx} className="relative group/arch flex flex-col gap-1.5">
                        <ArchetypeCardComponent {...arch} />
                        {isAdmin && (
                          <div className="flex items-center justify-end gap-2 px-2.5 py-1.5 bg-[#120e17]/90 border border-[#c8a252]/24 rounded-[2px]">
                            <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#9c8e78] mr-auto">Gestão do Mestre · {arch.name}</span>
                            <button
                              type="button"
                              onClick={() => handleToggleArchetypeNew(arch)}
                              className={`arena-btn px-2.5 py-1 text-[11px] font-cinzel font-bold uppercase tracking-wider border rounded-[2px] transition flex items-center gap-1 cursor-pointer ${
                                arch.isNew
                                  ? 'bg-[#143325] text-[#86efac] border-[#34d399]/45 hover:bg-[#1a4331]'
                                  : 'bg-[#16111c] text-[#b8aa93] border-[#c8a252]/25 hover:text-[#f5ecda] hover:border-[#c8a252]/55'
                              }`}
                              title="Alternar destaque Novo no Manual"
                            >
                              <Sparkles size={11} />
                              {arch.isNew ? 'Novo Ativo' : 'Marcar Novo'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingArchetype({
                                  isCreating: false,
                                  name: arch.name,
                                  imageUrl: arch.imageUrl || '',
                                  description: arch.description || '',
                                  patchDate: arch.patchDate || '10/09/2026',
                                  isNew: !!arch.isNew
                                });
                                const el = document.getElementById('section-arquetipos');
                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="arena-btn px-3 py-1 bg-[#1e1710] hover:bg-[#2c2114] text-[#e8c367] border border-[#c8a252]/45 rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                            >
                              <Edit2 size={11} /> Editar
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="p-8 text-center text-[#9c8e78] font-lore text-sm bg-[#130f18]/75 rounded-[3px] border border-[#c8a252]/20">
                      Nenhum arquétipo encontrado para &quot;{archetypeSearch}&quot;.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 7. CAMPOS */}
          <div id="section-campos" className="bg-[#110d15]/55 transition-colors">
            <div className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group">
              <button
                type="button"
                onClick={() => toggleSection('campos')}
                className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Grid size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo VII · Topologia de Arena
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84]">
                      Tabuleiro Interativo
                    </span>
                    {isMesaoMode && (
                      <span className="text-[10px] font-cinzel uppercase tracking-wider text-[#86efac]">
                        · Modo Mesão
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    CAMPOS
                  </h3>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditorAtTab('campos')}
                    className="arena-btn px-2.5 py-1.5 bg-[#1b1510] hover:bg-[#2a2114] border border-[#c8a252]/40 text-[#e8c367] rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                  >
                    <Edit2 size={12} /> <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleSection('campos')}
                  className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] transition cursor-pointer"
                >
                  {openSections.campos ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {openSections.campos && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/80 space-y-6 animate-in slide-in-from-top-2 duration-200">
                <div className="p-4 rounded-[3px] border border-[#c8a252]/25 bg-[#15111a]/80 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div>
                    <h4 className="font-cinzel font-bold text-[#f5ecda] text-base">
                      {activeManual.campos?.title || 'Topologia & Zonas do Tabuleiro'}
                    </h4>
                    <p className="text-xs text-[#b4a792]">
                      {activeManual.campos?.subtitle || 'Clique em qualquer setor abaixo para explorar a função das zonas de combate, heróis, retaguarda, cemitério e mana.'}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#c8a252]">
                    {activeManual.campos?.badgeText || 'Toque nas zonas para detalhes'}
                  </span>
                </div>

                {activeManual.campos?.extraNotes && activeManual.campos.extraNotes.trim() && (
                  <div className="p-4 rounded-[3px] border border-[#c8a252]/25 bg-[#15111a]/80 text-xs sm:text-sm text-[#dfd4be] whitespace-pre-line leading-relaxed">
                    {activeManual.campos.extraNotes}
                  </div>
                )}

                <div className="w-full overflow-x-auto pb-4 -mx-2 px-2 sm:mx-0 sm:px-0">
                  <div className="min-w-[650px] md:min-w-0 w-full">
                    <GameField />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 8. RARIDADE DAS CARTAS */}
          <div id="section-raridades" className="bg-[#110d15]/55 transition-colors">
            <button
              onClick={() => toggleSection('raridades')}
              className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group cursor-pointer"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Award size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo VIII · Hierarquia de Tiragem
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84]">
                      17 Raridades Oficiais
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    RARIDADE DAS CARTAS
                  </h3>
                </div>
              </div>
              <div className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] shrink-0 ml-2">
                {openSections.raridades ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </button>

            {openSections.raridades && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 space-y-5 animate-in slide-in-from-top-2 duration-200">
                {/* Header informativo */}
                <div className="bg-[#141019]/88 p-4 rounded-[3px] border border-[#c8a252]/25 flex flex-col md:flex-row items-center justify-between gap-4">
                  <div>
                    <h4 className="font-cinzel font-bold text-[#f5ecda] text-base flex items-center gap-2 tracking-wide">
                      <Sparkles size={16} className="text-[#e8c367]" />
                      Raridades Oficiais: Frame Moderno &amp; Frame Legado
                    </h4>
                    <p className="text-xs font-lore text-[#b8aa93] mt-0.5 max-w-2xl">
                      Consulte todas as 17 raridades de Light Dark TCG com seus ícones característicos, regras de tiragem e prestígio de colecionador. As cartas de raridade <strong className="text-[#e8c367]">Moderno Macroversal</strong> possuem tiragem única absoluta de apenas 1 por ano.
                    </p>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        onClick={handleResetDefaultRarities}
                        disabled={isSavingRarities}
                        className="arena-btn text-xs font-cinzel font-bold uppercase tracking-wider px-3 py-1.5 rounded-[3px] bg-[#17121e] hover:bg-[#231b2c] border border-[#c8a252]/30 text-[#d5c8b0] transition cursor-pointer"
                        title="Restaurar a lista padrão com as 17 raridades oficiais"
                      >
                        Restaurar 17 Padrões
                      </button>
                      <button
                        onClick={() => setIsEditingRarities(!isEditingRarities)}
                        className="arena-btn ld-forged-cta text-xs px-3.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 size={13} /> {isEditingRarities ? 'Fechar Edição' : 'Editar Raridades'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Filtros por Frame (Todas, Moderno, Legado) */}
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#c8a252]/20 pb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-cinzel font-bold text-[#b8aa93] uppercase tracking-[0.18em] flex items-center gap-1.5 mr-1">
                      <Filter size={13} className="text-[#c8a252]" /> Filtrar:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedRarityFrame('all')}
                      className={`arena-btn px-3 py-1.5 rounded-[3px] text-[11px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
                        selectedRarityFrame === 'all'
                          ? 'ld-forged-cta'
                          : 'bg-[#141019] hover:bg-[#1e1826] text-[#d5c8b0] border border-[#c8a252]/25'
                      }`}
                    >
                      Todas as Raridades
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-[2px] font-mono ${
                        selectedRarityFrame === 'all' ? 'bg-black/25 text-[#1a1207] font-black' : 'bg-[#0c0910] text-[#b8aa93]'
                      }`}>
                        {rarityItems.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedRarityFrame('Moderno')}
                      className={`arena-btn px-3 py-1.5 rounded-[3px] text-[11px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
                        selectedRarityFrame === 'Moderno'
                          ? 'bg-[#3b1a23] text-[#f5ecda] border border-[#e8c367]/65'
                          : 'bg-[#141019] hover:bg-[#1e1826] text-[#d5c8b0] border border-[#c8a252]/25'
                      }`}
                    >
                      Frame Moderno
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-[2px] font-mono ${
                        selectedRarityFrame === 'Moderno' ? 'bg-black/35 text-[#e8c367] font-black' : 'bg-[#0c0910] text-[#c8a252]'
                      }`}>
                        {rarityItems.filter(r => r.frame === 'Moderno').length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedRarityFrame('Legado')}
                      className={`arena-btn px-3 py-1.5 rounded-[3px] text-[11px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
                        selectedRarityFrame === 'Legado'
                          ? 'bg-[#2a1f10] text-[#f5ecda] border border-[#e8c367]/70'
                          : 'bg-[#141019] hover:bg-[#1e1826] text-[#d5c8b0] border border-[#c8a252]/25'
                      }`}
                    >
                      Frame Legado
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-[2px] font-mono ${
                        selectedRarityFrame === 'Legado' ? 'bg-black/35 text-[#e8c367] font-black' : 'bg-[#0c0910] text-[#c8a252]'
                      }`}>
                        {rarityItems.filter(r => r.frame === 'Legado').length}
                      </span>
                    </button>
                  </div>

                  <span className="text-[11px] text-[#9c8e78] font-mono">
                    Exibindo {rarityItems.filter(r => selectedRarityFrame === 'all' ? true : r.frame === selectedRarityFrame).length} de {rarityItems.length} raridades
                  </span>
                </div>

                {rarityFeedback && (
                  <div className="p-3 bg-[#143325]/85 border border-[#34d399]/45 text-[#d1fae5] rounded-[3px] text-xs font-bold flex items-center gap-2 animate-in fade-in">
                    <Check size={16} />
                    {rarityFeedback}
                  </div>
                )}

                {/* Grid das Raridades */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rarityItems
                    .filter(item => selectedRarityFrame === 'all' || item.frame === selectedRarityFrame)
                    .map((rarity, idx) => {
                      const realIndex = rarityItems.findIndex(r => r.id === rarity.id);
                      const isMacroversal = rarity.isUniquePerYear || rarity.name.toLowerCase().includes('macroversal');
                      
                      return (
                        <div 
                          key={rarity.id || idx}
                          className={`p-4 rounded-[3px] transition-all flex flex-col justify-between gap-3 relative group overflow-hidden ${
                            isMacroversal
                              ? 'bg-gradient-to-br from-[#2b1f0e]/90 via-[#16111c]/95 to-[#261218]/90 border-2 border-[#e8c367]/80 shadow-[0_8px_24px_rgba(0,0,0,0.65)]'
                              : rarity.frame === 'Legado'
                              ? 'bg-[#141019]/88 border border-[#c8a252]/32 hover:border-[#e8c367]/65'
                              : 'bg-[#141019]/88 border border-[#c8a252]/20 hover:border-[#c8a252]/55'
                          }`}
                        >
                          {/* Destaque para Moderno Macroversal */}
                          {isMacroversal && (
                            <div className="absolute top-0 right-0 bg-gradient-to-l from-[#e8c367] to-[#b58a35] text-[#1a1207] text-[9px] font-cinzel font-black uppercase tracking-wider px-2.5 py-0.5 rounded-bl-[3px] shadow-sm">
                              Tiragem Única · 1/Ano
                            </div>
                          )}

                          <div>
                            <div className="flex items-start gap-3 mb-2">
                              {/* Ícone PNG da Raridade */}
                              <div className={`w-14 h-14 rounded-[3px] bg-[#0c0910] flex items-center justify-center shrink-0 p-1 relative overflow-hidden transition-colors shadow-inner ${
                                isMacroversal 
                                  ? 'border-2 border-[#e8c367]'
                                  : rarity.frame === 'Legado'
                                  ? 'border border-[#c8a252]/45 group-hover:border-[#e8c367]'
                                  : 'border border-[#c8a252]/28 group-hover:border-[#c8a252]/65'
                              }`}>
                                {rarity.iconUrl ? (
                                  <img 
                                    src={rarity.iconUrl} 
                                    alt={rarity.name} 
                                    className="w-full h-full object-contain drop-shadow-[0_0_8px_rgba(200,162,82,0.35)] select-none"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center justify-center text-center p-1">
                                    {isMacroversal ? (
                                      <Sparkles size={20} className="text-[#e8c367]" />
                                    ) : (
                                      <Award size={18} className={rarity.frame === 'Legado' ? 'text-[#e8c367]' : 'text-[#c8a252]'} />
                                    )}
                                    <span className="text-[9px] font-cinzel font-black uppercase tracking-tighter text-[#a79a84] mt-0.5 truncate max-w-[48px]">
                                      {rarity.frame === 'Legado' ? 'LEG' : 'MOD'}
                                    </span>
                                  </div>
                                )}

                                {uploadingRarityId === rarity.id && (
                                  <div className="absolute inset-0 bg-[#0c0910]/85 flex items-center justify-center">
                                    <Loader2 size={18} className="animate-spin text-[#e8c367]" />
                                  </div>
                                )}
                              </div>

                              {/* Título, Frame & Badge */}
                              <div className="flex-1 min-w-0 pr-1">
                                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                  <span className={`text-[9px] font-cinzel font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] ${
                                    rarity.frame === 'Legado'
                                      ? 'bg-[#261d0f] text-[#e8c367] border border-[#c8a252]/45'
                                      : 'bg-[#1c1524] text-[#d5c8b0] border border-[#c8a252]/30'
                                  }`}>
                                    Frame {rarity.frame}
                                  </span>

                                  {rarity.badge && (
                                    <span className="text-[9px] font-mono font-bold text-[#c8a252] bg-[#0c0910] px-1.5 py-0.5 rounded-[2px] border border-[#c8a252]/25 truncate max-w-[130px]">
                                      {rarity.badge}
                                    </span>
                                  )}
                                </div>

                                {isEditingRarities && isAdmin ? (
                                  <div className="space-y-1.5 mt-1">
                                    <input 
                                      type="text"
                                      value={rarity.name}
                                      onChange={(e) => {
                                        const updated = [...rarityItems];
                                        updated[realIndex].name = e.target.value;
                                        setRarityItems(updated);
                                      }}
                                      placeholder="Nome da Raridade"
                                      className="w-full bg-[#0c0910] border border-[#c8a252]/35 rounded-[2px] px-2 py-1 text-xs text-[#f5ecda] font-bold"
                                    />
                                    <div className="flex gap-1.5">
                                      <select
                                        value={rarity.frame}
                                        onChange={(e) => {
                                          const updated = [...rarityItems];
                                          updated[realIndex].frame = e.target.value as 'Moderno' | 'Legado';
                                          setRarityItems(updated);
                                        }}
                                        className="bg-[#0c0910] border border-[#c8a252]/35 rounded-[2px] px-1.5 py-1 text-[11px] text-[#dfd4be] font-bold"
                                      >
                                        <option value="Moderno">Moderno</option>
                                        <option value="Legado">Legado</option>
                                      </select>
                                      <input 
                                        type="text"
                                        value={rarity.badge || ''}
                                        onChange={(e) => {
                                          const updated = [...rarityItems];
                                          updated[realIndex].badge = e.target.value;
                                          setRarityItems(updated);
                                        }}
                                        placeholder="Badge (ex: Alto Impacto)"
                                        className="flex-1 bg-[#0c0910] border border-[#c8a252]/35 rounded-[2px] px-2 py-1 text-[11px] text-[#e8c367] font-bold"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <h5 className="font-cinzel font-black text-[#f5ecda] text-sm sm:text-base tracking-wide flex items-center gap-1.5 truncate">
                                      {rarity.name}
                                    </h5>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Explicação breve */}
                            {isEditingRarities && isAdmin ? (
                              <div className="mt-2">
                                <label className="text-[10px] font-cinzel font-bold text-[#b8aa93] block mb-1 uppercase tracking-wider">
                                  Breve Explicação:
                                </label>
                                <textarea
                                  rows={3}
                                  value={rarity.description}
                                  onChange={(e) => {
                                    const updated = [...rarityItems];
                                    updated[realIndex].description = e.target.value;
                                    setRarityItems(updated);
                                  }}
                                  placeholder="Breve explicação sobre as características e tiragem desta raridade..."
                                  className="w-full bg-[#0c0910] border border-[#c8a252]/35 rounded-[2px] p-2 text-xs text-[#dfd4be] outline-none focus:border-[#e8c367]"
                                />
                              </div>
                            ) : (
                              <p className="text-xs font-lore text-[#cfc3ab] leading-relaxed mt-2 text-justify">
                                {rarity.description}
                              </p>
                            )}
                          </div>

                          {/* Ações de Admin para anexar PNG e editar */}
                          {isAdmin && (
                            <div className="pt-2 border-t border-[#c8a252]/18 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <label className="arena-btn cursor-pointer bg-[#100d15] hover:bg-[#1e1710] border border-[#c8a252]/32 hover:border-[#e8c367]/60 px-2.5 py-1.5 rounded-[3px] text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#d5c8b0] hover:text-[#f5ecda] flex items-center gap-1.5 transition flex-1 justify-center">
                                  <Upload size={13} className="text-[#c8a252] shrink-0" />
                                  <span className="truncate">
                                    {rarity.iconUrl ? 'Trocar Ícone PNG' : 'Anexar Ícone PNG'}
                                  </span>
                                  <input 
                                    type="file" 
                                    accept="image/png,image/webp,image/svg+xml,image/jpeg"
                                    className="hidden"
                                    onChange={(e) => {
                                      if (e.target.files?.[0]) {
                                        handleUploadRarityIcon(rarity.id, e.target.files[0]);
                                      }
                                    }}
                                  />
                                </label>

                                {isEditingRarities && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRarity(rarity.id)}
                                    className="p-1.5 rounded-[3px] bg-[#2a1216] hover:bg-[#3f1920] border border-red-800/60 text-red-300 hover:text-white transition cursor-pointer"
                                    title="Excluir esta Raridade"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>

                              {isEditingRarities && (
                                <div className="flex items-center gap-1.5">
                                  <input 
                                    type="text"
                                    value={rarity.iconUrl || ''}
                                    onChange={(e) => {
                                      const updated = [...rarityItems];
                                      updated[realIndex].iconUrl = e.target.value;
                                      setRarityItems(updated);
                                    }}
                                    placeholder="Ou cole a URL direta do PNG..."
                                    className="flex-1 bg-[#0c0910] border border-[#c8a252]/25 rounded-[2px] px-2 py-1 text-[11px] text-[#dfd4be] font-mono"
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>

                {/* Controles de Admin gerais para Raridades */}
                {isAdmin && isEditingRarities && (
                  <div className="pt-4 border-t border-[#c8a252]/22 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleAddRarity}
                        className="arena-btn w-full sm:w-auto px-4 py-2 rounded-[3px] bg-[#16111c] hover:bg-[#221a2a] border border-[#c8a252]/35 text-[#dfd4be] font-cinzel font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Plus size={14} className="text-[#c8a252]" />
                        Adicionar Nova Raridade
                      </button>

                      <button
                        type="button"
                        onClick={handleResetDefaultRarities}
                        className="arena-btn w-full sm:w-auto px-4 py-2 rounded-[3px] bg-[#16111c] hover:bg-[#221a2a] border border-[#c8a252]/35 text-[#d5c8b0] font-cinzel font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        Restaurar Padrões
                      </button>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => handleSaveRarities(rarityItems)}
                        disabled={isSavingRarities}
                        className="arena-btn ld-forged-cta w-full sm:w-auto px-6 py-2 text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        {isSavingRarities ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        Salvar Raridades &amp; Explicações
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 9. FAQ RÁPIDO DE INTERAÇÕES (JUIZ DIGITAL & EMBAIXADORES) - RETRÁTIL */}
          <div id="section-faq" className="bg-[#110d15]/55 transition-colors">
            <button
              onClick={() => toggleSection('faq')}
              className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group cursor-pointer"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Scale size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo IX · Jurisprudência & FAQ
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84]">
                      Juiz Digital & Embaixadores
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    FAQ RÁPIDO DE INTERAÇÕES
                  </h3>
                </div>
              </div>
              <div className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] shrink-0 ml-2">
                {openSections.faq ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </button>

            {openSections.faq && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/80 animate-in slide-in-from-top-2 duration-200">
                <InteractionsFaqSection />
              </div>
            )}
          </div>

          {/* 10. VÍDEOS DE TUTORIAIS & GAMEPLAYS - ABAIXO DA SEÇÃO 09 */}
          <div
            id="section-videos"
            data-tour-id="tour-section-videos"
            className="bg-[#110d15]/55 transition-colors border-b border-[#c8a252]/28"
          >
            <button
              onClick={() => toggleSection('videos')}
              className="w-full flex items-center justify-between py-4 px-3 sm:px-5 text-left hover:bg-[#1b1521]/65 transition group cursor-pointer"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-9 h-9 bg-[#191410] border border-[#c8a252]/40 rounded-[2px] flex items-center justify-center text-[#d4af37] shrink-0">
                  <Video size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.22em]">
                      Capítulo X · Central de Vídeos
                    </span>
                    <span className="text-[11px] font-mono text-[#a79a84]">
                      Tutoriais & Gameplays
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition-colors tracking-wider">
                    VÍDEOS DE TUTORIAIS & GAMEPLAYS
                  </h3>
                </div>
              </div>
              <div className="p-2 text-[#c8a252] group-hover:text-[#f0d27a] shrink-0 ml-2">
                {openSections.videos ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </button>

            {openSections.videos && (
              <div className="p-4 sm:p-6 border-t border-[#c8a252]/20 bg-[#0d0a11]/85 animate-in slide-in-from-top-2 duration-200">
                <TutorialGameplayVideosSection isAdmin={isAdmin} />
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Admin Manual Editor Modal */}
      {isEditorOpen && isAdmin && (
        <ManualEditModal
          data={data}
          isMesaoMode={isMesaoMode}
          initialTab={editorInitialTab}
          onClose={() => setIsEditorOpen(false)}
          onSave={async (updatedData) => {
            await setDoc(doc(db, 'homeSettings', 'gameManual'), sanitizeForFirestore({
              ...updatedData,
              lastUpdated: new Date().toISOString()
            }), { merge: true });
            setData(updatedData);
            setIsEditorOpen(false);
          }}
        />
      )}
    </section>
  );
};

// Admin Editor Component
const ManualEditModal: React.FC<{
  data: GameManualData;
  isMesaoMode: boolean;
  initialTab?: 'patch' | 'basico' | 'cartas' | 'turnos' | 'regras' | 'arquetipos' | 'campos';
  onClose: () => void;
  onSave: (data: GameManualData) => Promise<void>;
}> = ({ data, isMesaoMode, initialTab = 'patch', onClose, onSave }) => {
  const { archetypes, saveArchetype } = useCards();
  const [editingMesao, setEditingMesao] = useState<boolean>(isMesaoMode);

  const [rootForm, setRootForm] = useState<GameManualData>(() => {
    const cloned: GameManualData = JSON.parse(JSON.stringify(data));
    if (!cloned.cartas) {
      cloned.cartas = JSON.parse(JSON.stringify(defaultManualData.cartas));
    }
    if (!cloned.cartas.structureTitle) {
      cloned.cartas.structureTitle = defaultManualData.cartas.structureTitle || 'Anatomia & Estrutura das Cartas';
    }
    if (!cloned.cartas.structureItems || cloned.cartas.structureItems.length === 0) {
      cloned.cartas.structureItems = JSON.parse(JSON.stringify(defaultManualData.cartas.structureItems));
    }
    if (!cloned.campos) {
      cloned.campos = JSON.parse(JSON.stringify(defaultManualData.campos));
    }
    if (!cloned.mesaoTitle) cloned.mesaoTitle = defaultManualData.mesaoTitle;
    if (!cloned.mesaoSubtitle) cloned.mesaoSubtitle = defaultManualData.mesaoSubtitle;
    cloned.mesaoManual = resolveMesaoManualData(cloned, archetypes);
    return cloned;
  });

  // Ensure mesaoManual is always populated
  const mesaoData = rootForm.mesaoManual || resolveMesaoManualData(rootForm, archetypes);
  const form = editingMesao ? mesaoData : rootForm;

  const setForm = (updater: (prev: typeof form) => typeof form) => {
    setRootForm(prevRoot => {
      if (editingMesao) {
        const currentMesao = prevRoot.mesaoManual || resolveMesaoManualData(prevRoot, archetypes);
        const updatedMesao = updater(currentMesao);
        return {
          ...prevRoot,
          mesaoManual: {
            ...currentMesao,
            ...updatedMesao,
            archetypes: (updatedMesao as any).archetypes || currentMesao.archetypes
          }
        };
      } else {
        const updatedNormal = updater(prevRoot);
        return {
          ...prevRoot,
          ...updatedNormal
        };
      }
    });
  };

  const [activeTab, setActiveTab] = useState<'patch' | 'basico' | 'cartas' | 'turnos' | 'regras' | 'arquetipos' | 'campos'>(initialTab);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [modalArchSearch, setModalArchSearch] = useState('');
  const [modalEditingArch, setModalEditingArch] = useState<{
    isCreating: boolean;
    name: string;
    imageUrl: string;
    description: string;
    patchDate: string;
    isNew: boolean;
  } | null>(null);
  const [modalUploadingIcon, setModalUploadingIcon] = useState(false);
  const [modalSavingArch, setModalSavingArch] = useState(false);

  const updateStructureItem = (index: number, field: 'label' | 'text' | 'color', val: string) => {
    setForm(prev => {
      const items = [...(prev.cartas.structureItems || defaultManualData.cartas.structureItems)];
      items[index] = { ...items[index], [field]: val };
      return {
        ...prev,
        cartas: {
          ...prev.cartas,
          structureItems: items
        }
      };
    });
  };

  const handleCopyAllFromNormalToMesao = () => {
    setRootForm(prev => ({
      ...prev,
      mesaoManual: resolveMesaoManualData({ ...prev, mesaoManual: undefined }, archetypes)
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(rootForm);
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 1000);
    } catch (err) {
      console.error('Erro ao salvar manual:', err);
      alert('Erro ao salvar no Firestore. Verifique as permissões de administrador.');
    } finally {
      setIsSaving(false);
    }
  };

  const addPatchNote = () => {
    setForm(prev => ({
      ...prev,
      patchNotes: [
        ...prev.patchNotes,
        {
          title: `${prev.patchNotes.length + 1}. Nova Regra ou Mudança`,
          description: 'Descreva a alteração ou esclarecimento aqui...'
        }
      ]
    }));
  };

  const removePatchNote = (index: number) => {
    setForm(prev => ({
      ...prev,
      patchNotes: prev.patchNotes.filter((_, i) => i !== index)
    }));
  };

  const updatePatchNote = (index: number, field: keyof PatchNoteItem, val: string) => {
    setForm(prev => {
      const copy = [...prev.patchNotes];
      copy[index] = { ...copy[index], [field]: val };
      return { ...prev, patchNotes: copy };
    });
  };

  const activeModalArchetypes: ArchetypeData[] = editingMesao
    ? (rootForm.mesaoManual?.archetypes || archetypes)
    : archetypes;

  const handleSaveModalArchetype = async (archData: ArchetypeData) => {
    if (editingMesao) {
      setRootForm(prev => {
        const currentMesao = prev.mesaoManual || resolveMesaoManualData(prev, archetypes);
        const list = [...(currentMesao.archetypes || [])];
        const idx = list.findIndex(a => a.name.toLowerCase() === archData.name.toLowerCase());
        if (idx >= 0) {
          list[idx] = { ...list[idx], ...archData };
        } else {
          list.push(archData);
        }
        return {
          ...prev,
          mesaoManual: {
            ...currentMesao,
            archetypes: list
          }
        };
      });
    } else {
      await saveArchetype(archData);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#0e0e12] border border-purple-500/40 rounded-2xl max-w-4xl w-full h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-slate-900 border-b border-slate-800 flex items-center justify-between flex-wrap gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg border ${editingMesao ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-purple-600/20 text-purple-400 border-purple-500/40'}`}>
              <Edit2 size={18} />
            </div>
            <div>
              <h3 className="font-black text-white text-base sm:text-lg flex items-center gap-2">
                <span>Editar Manual ({editingMesao ? 'Modo Mesão' : 'Modo Normal'})</span>
              </h3>
              <p className="text-xs text-slate-400">
                Mesma disposição da Seção 01 até Seção 07. Alterne abaixo qual modo deseja editar.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher inside Modal */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 gap-1">
              <button
                type="button"
                onClick={() => setEditingMesao(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition ${
                  !editingMesao
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BookOpen size={13} /> Normal
              </button>
              <button
                type="button"
                onClick={() => setEditingMesao(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition ${
                  editingMesao
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-amber-300/80 hover:text-amber-200'
                }`}
              >
                <Users size={13} /> Modo Mesão
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Mesão Header Bar when editing Modo Mesão */}
        {editingMesao && (
          <div className="px-4 py-2.5 bg-amber-950/30 border-b border-amber-500/30 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
              <input
                type="text"
                value={rootForm.mesaoTitle || ''}
                onChange={e => setRootForm(prev => ({ ...prev, mesaoTitle: e.target.value }))}
                placeholder="Título do Modo Mesão (Ex: Manual Oficial: Modo Mesão)"
                className="bg-slate-950 border border-amber-500/40 rounded-lg px-3 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                value={rootForm.mesaoSubtitle || ''}
                onChange={e => setRootForm(prev => ({ ...prev, mesaoSubtitle: e.target.value }))}
                placeholder="Subtítulo do Modo Mesão..."
                className="bg-slate-950 border border-amber-500/40 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>
        )}

        {/* Modal Tabs (Seção 01 até Seção 07) */}
        <div className="flex border-b border-slate-800 bg-slate-950 px-4 shrink-0 overflow-x-auto gap-2 py-2">
          {[
            { id: 'patch', label: '1. Patch Atual', icon: Scale },
            { id: 'basico', label: '2. Básico', icon: Info },
            { id: 'cartas', label: '3. Cartas', icon: Layers },
            { id: 'turnos', label: '4. Turnos & Combate', icon: Clock },
            { id: 'regras', label: '5. Regras', icon: Sparkles },
            { id: 'arquetipos', label: '6. Arquétipos', icon: Crown },
            { id: 'campos', label: '7. Campos', icon: Shield }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === tab.id
                  ? editingMesao
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-900/50 font-black'
                    : 'bg-purple-600 text-white shadow-md shadow-purple-900/50'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <tab.icon size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          
          {/* TAB 1: PATCH */}
          {activeTab === 'patch' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-4">
                <h4 className="font-bold text-amber-400 text-sm flex items-center gap-2">
                  <Sparkles size={16} /> Seção 01 — Configurações do Patch & Novidade ({editingMesao ? 'Modo Mesão' : 'Modo Normal'})
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Título do Patch
                    </label>
                    <input
                      type="text"
                      value={form.patchTitle}
                      onChange={e => setForm(prev => ({ ...prev, patchTitle: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Data do Patch (ex: 24/10/2026)
                    </label>
                    <input
                      type="text"
                      value={form.patchDate}
                      onChange={e => setForm(prev => ({ ...prev, patchDate: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Mensagem de Destaque / Novidade (Aparece no banner com a data do patch)
                  </label>
                  <textarea
                    rows={2}
                    value={form.noveltyMessage}
                    onChange={e => setForm(prev => ({ ...prev, noveltyMessage: e.target.value }))}
                    placeholder="Ex: Novo Patch Disponível: Ajustes de combate e regras oficiais atualizadas!"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.isNoveltyActive}
                      onChange={e => setForm(prev => ({ ...prev, isNoveltyActive: e.target.checked }))}
                      className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-purple-600 focus:ring-0"
                    />
                    <span className="text-xs font-bold text-white">
                      Exibir Banner de Novidade do Patch no topo do Manual
                    </span>
                  </label>
                </div>
              </div>

              {/* Patch Notes Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white text-sm">Itens e Notas de Atualização ({form.patchNotes.length})</h4>
                  <button
                    onClick={addPatchNote}
                    className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition"
                  >
                    <Plus size={14} /> Adicionar Item
                  </button>
                </div>

                {form.patchNotes.map((note, idx) => (
                  <div key={idx} className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={note.title}
                        onChange={e => updatePatchNote(idx, 'title', e.target.value)}
                        placeholder="Título do item..."
                        className="w-full font-bold text-amber-400 bg-transparent border-b border-slate-800 px-1 py-1 text-xs focus:outline-none focus:border-amber-500"
                      />
                      <button
                        onClick={() => removePatchNote(idx)}
                        className="text-red-400 hover:text-red-300 p-1 rounded hover:bg-red-950/40 transition shrink-0"
                        title="Remover item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div>
                      <textarea
                        rows={2}
                        value={note.description}
                        onChange={e => updatePatchNote(idx, 'description', e.target.value)}
                        placeholder="Descrição da regra / alteração..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <input
                        type="text"
                        value={note.example || ''}
                        onChange={e => updatePatchNote(idx, 'example', e.target.value)}
                        placeholder="Exemplo prático (opcional)..."
                        className="w-full bg-slate-950/50 border border-slate-800/80 rounded-lg px-2.5 py-1 text-[11px] text-slate-400 focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: BASICO */}
          {activeTab === 'basico' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-4">
                <h4 className="font-bold text-purple-400 text-sm">Seção 02 — Regras de Deck (Uma por linha)</h4>
                <textarea
                  rows={4}
                  value={form.basico.deckRules.join('\n')}
                  onChange={e => {
                    const lines = e.target.value.split('\n');
                    setForm(prev => ({
                      ...prev,
                      basico: { ...prev.basico, deckRules: lines }
                    }));
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-purple-500 leading-relaxed font-mono"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-4">
                <h4 className="font-bold text-white text-sm">Estrutura da Partida</h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Objetivo da Vitória</label>
                    <input
                      type="text"
                      value={form.basico.structureObjective}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        basico: { ...prev.basico, structureObjective: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Formato do Duelo</label>
                    <input
                      type="text"
                      value={form.basico.structureDuel}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        basico: { ...prev.basico, structureDuel: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Regra de Início</label>
                    <input
                      type="text"
                      value={form.basico.structureStart}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        basico: { ...prev.basico, structureStart: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Regra de Mulligan</label>
                    <input
                      type="text"
                      value={form.basico.structureMulligan}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        basico: { ...prev.basico, structureMulligan: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Nota da Primeira Rodada</label>
                  <input
                    type="text"
                    value={form.basico.firstRoundNote}
                    onChange={e => setForm(prev => ({
                      ...prev,
                      basico: { ...prev.basico, firstRoundNote: e.target.value }
                    }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CARTAS */}
          {activeTab === 'cartas' && (
            <div className="space-y-5 animate-in fade-in">
              {/* Anatomia & Estrutura das Cartas */}
              <div className="bg-slate-900/60 p-4 sm:p-5 rounded-xl border border-purple-500/30 space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h4 className="font-bold text-amber-400 text-sm flex items-center gap-2">
                    <Layers size={16} /> Seção 03 — Anatomia & Estrutura das Cartas
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Edite o título da seção e os 4 campos explicativos da anatomia das cartas (Categoria, Status, Arquétipo, Tipo).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Título da Seção de Estrutura
                  </label>
                  <input
                    type="text"
                    value={form.cartas.structureTitle || 'Anatomia & Estrutura das Cartas'}
                    onChange={e => setForm(prev => ({
                      ...prev,
                      cartas: { ...prev.cartas, structureTitle: e.target.value }
                    }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                  {(form.cartas.structureItems || defaultManualData.cartas.structureItems).map((item, idx) => (
                    <div key={idx} className="bg-slate-950/90 p-3.5 rounded-lg border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-400">
                          Estrutura #{idx + 1}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-900 border border-slate-800 ${item.color || 'text-slate-300'}`}>
                          {item.label}
                        </span>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          Nome / Rótulo
                        </label>
                        <input
                          type="text"
                          value={item.label}
                          onChange={e => updateStructureItem(idx, 'label', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          Texto Descritivo
                        </label>
                        <textarea
                          rows={2}
                          value={item.text}
                          onChange={e => updateStructureItem(idx, 'text', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700/80 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Categorias de Cartas */}
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-blue-400 text-sm">Descrição: Combatente (Azul)</h4>
                <textarea
                  rows={3}
                  value={form.cartas.combatenteText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    cartas: { ...prev.cartas, combatenteText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-red-400 text-sm">Descrição: Herói (Vermelho)</h4>
                <textarea
                  rows={3}
                  value={form.cartas.heroiText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    cartas: { ...prev.cartas, heroiText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-green-400 text-sm">Descrição: Equipamento (Verde)</h4>
                <textarea
                  rows={3}
                  value={form.cartas.equipamentoText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    cartas: { ...prev.cartas, equipamentoText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-purple-400 text-sm">Descrição: Efeito (Roxo)</h4>
                <textarea
                  rows={3}
                  value={form.cartas.efeitoText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    cartas: { ...prev.cartas, efeitoText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-yellow-400 text-sm">Descrição: Token (Amarelo)</h4>
                <textarea
                  rows={3}
                  value={form.cartas.tokenText || ''}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    cartas: { ...prev.cartas, tokenText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-yellow-500"
                />
              </div>
            </div>
          )}

          {/* TAB 4: TURNOS */}
          {activeTab === 'turnos' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-white text-sm">Seção 04 — Visão Geral da Rodada (Ação e Reação)</h4>
                <textarea
                  rows={3}
                  value={form.turnos.roundOverview}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    turnos: { ...prev.turnos, roundOverview: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-red-400 text-sm">Regras de Combate (Uma por linha)</h4>
                <textarea
                  rows={8}
                  value={form.turnos.combatRules.join('\n')}
                  onChange={e => {
                    const lines = e.target.value.split('\n');
                    setForm(prev => ({
                      ...prev,
                      turnos: { ...prev.turnos, combatRules: lines }
                    }));
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white font-mono leading-relaxed focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>
          )}

          {/* TAB 5: REGRAS */}
          {activeTab === 'regras' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-yellow-400 text-sm">Seção 05 — Correntes (Chains - LIFO)</h4>
                <textarea
                  rows={3}
                  value={form.regras.chainsText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    regras: { ...prev.regras, chainsText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
                <label className="block text-xs font-semibold text-slate-300">Prioridade por CT</label>
                <textarea
                  rows={2}
                  value={form.regras.chainsPriorityText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    regras: { ...prev.regras, chainsPriorityText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-purple-400 text-sm">Sem Deck (Deck Out)</h4>
                <textarea
                  rows={3}
                  value={form.regras.deckOutText}
                  onChange={e => setForm(prev => ({
                    ...prev,
                    regras: { ...prev.regras, deckOutText: e.target.value }
                  }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
                <h4 className="font-bold text-white text-sm">Observações Importantes (Uma por linha)</h4>
                <textarea
                  rows={6}
                  value={form.regras.observations.join('\n')}
                  onChange={e => {
                    const lines = e.target.value.split('\n');
                    setForm(prev => ({
                      ...prev,
                      regras: { ...prev.regras, observations: lines }
                    }));
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white font-mono leading-relaxed focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>
          )}

          {/* TAB 6: ARQUÉTIPOS */}
          {activeTab === 'arquetipos' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
                <div>
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <Crown size={16} className="text-purple-400" /> Seção 06 — Gerenciar Arquétipos ({editingMesao ? 'Modo Mesão' : 'Modo Normal'})
                  </h4>
                  <p className="text-xs text-slate-400">
                    Crie ou edite ícones, descrições, datas de patch e destaque "Novo" dos arquétipos com a mesma disposição visual.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={modalArchSearch}
                    onChange={e => setModalArchSearch(e.target.value)}
                    placeholder="Buscar arquétipo..."
                    className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => setModalEditingArch({
                      isCreating: true,
                      name: '',
                      imageUrl: '',
                      description: '',
                      patchDate: new Date().toLocaleDateString('pt-BR'),
                      isNew: true
                    })}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus size={14} /> Novo Arquétipo
                  </button>
                </div>
              </div>

              {modalEditingArch && (
                <div className="bg-slate-900 border-2 border-purple-500/50 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold text-white text-xs sm:text-sm">
                      {modalEditingArch.isCreating ? 'Criar Novo Arquétipo' : `Editando: ${modalEditingArch.name}`}
                    </h5>
                    <button type="button" onClick={() => setModalEditingArch(null)} className="text-slate-400 hover:text-white">
                      <X size={16} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Nome</label>
                      <input
                        type="text"
                        disabled={!modalEditingArch.isCreating}
                        value={modalEditingArch.name}
                        onChange={e => setModalEditingArch(prev => prev ? { ...prev, name: e.target.value } : null)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Data do Patch</label>
                      <input
                        type="text"
                        value={modalEditingArch.patchDate}
                        onChange={e => setModalEditingArch(prev => prev ? { ...prev, patchDate: e.target.value } : null)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">Ícone (URL ou Upload)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={modalEditingArch.imageUrl}
                        onChange={e => setModalEditingArch(prev => prev ? { ...prev, imageUrl: e.target.value } : null)}
                        placeholder="https://..."
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
                      />
                      <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0">
                        {modalUploadingIcon ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                        <span>{modalUploadingIcon ? 'Enviando...' : 'Enviar do PC'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={modalUploadingIcon}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setModalUploadingIcon(true);
                              const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                              const fileRef = ref(storage, `archetype_icons/${Date.now()}_${safeName}`);
                              await uploadBytes(fileRef, file, buildCachedUploadMetadata(file));
                              const url = await getDownloadURL(fileRef);
                              setModalEditingArch(prev => prev ? { ...prev, imageUrl: url } : null);
                            } catch (err) {
                              alert('Erro ao enviar imagem.');
                            } finally {
                              setModalUploadingIcon(false);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">Descrição</label>
                    <textarea
                      rows={3}
                      value={modalEditingArch.description}
                      onChange={e => setModalEditingArch(prev => prev ? { ...prev, description: e.target.value } : null)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-emerald-300 font-bold">
                      <input
                        type="checkbox"
                        checked={modalEditingArch.isNew}
                        onChange={e => setModalEditingArch(prev => prev ? { ...prev, isNew: e.target.checked } : null)}
                      />
                      Destacar como "Novo" (Piscando)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModalEditingArch(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={modalSavingArch || !modalEditingArch.name.trim()}
                        onClick={async () => {
                          if (!modalEditingArch) return;
                          try {
                            setModalSavingArch(true);
                            await handleSaveModalArchetype({
                              name: modalEditingArch.name.trim(),
                              imageUrl: modalEditingArch.imageUrl.trim(),
                              description: modalEditingArch.description,
                              patchDate: modalEditingArch.patchDate.trim() || new Date().toLocaleDateString('pt-BR'),
                              isNew: modalEditingArch.isNew
                            });
                            setModalEditingArch(null);
                          } finally {
                            setModalSavingArch(false);
                          }
                        }}
                        className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <Save size={13} /> {modalSavingArch ? 'Salvando...' : 'Salvar Arquétipo'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeModalArchetypes
                  .filter(a => a.name.toLowerCase().includes(modalArchSearch.toLowerCase()) || (a.description || '').toLowerCase().includes(modalArchSearch.toLowerCase()))
                  .map(arch => (
                    <div key={arch.name} className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-2">
                      <div className="flex items-start gap-3">
                        {arch.imageUrl ? (
                          <img src={arch.imageUrl} alt={arch.name} className="w-9 h-9 object-contain shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-purple-950/60 flex items-center justify-center text-purple-400 font-bold text-xs shrink-0">
                            {arch.name.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-white text-xs">{arch.name}</span>
                            {arch.isNew && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                Novo
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-2 mt-1">{arch.description}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                        <span className="text-slate-500 font-mono">Patch: {arch.patchDate || '10/09/2026'}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveModalArchetype({ ...arch, isNew: !arch.isNew })}
                            className={`px-2 py-1 rounded text-[10px] font-bold border ${
                              arch.isNew
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                            }`}
                          >
                            {arch.isNew ? 'Novo Ativo' : 'Marcar Novo'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalEditingArch({
                              isCreating: false,
                              name: arch.name,
                              imageUrl: arch.imageUrl || '',
                              description: arch.description || '',
                              patchDate: arch.patchDate || '10/09/2026',
                              isNew: !!arch.isNew
                            })}
                            className="px-2.5 py-1 rounded bg-purple-600/80 hover:bg-purple-600 text-white text-[10px] font-bold flex items-center gap-1"
                          >
                            <Edit2 size={10} /> Editar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* TAB 7: CAMPOS */}
          {activeTab === 'campos' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-4">
                <h4 className="font-bold text-indigo-400 text-sm flex items-center gap-2">
                  <Shield size={16} /> Seção 07 — Campos, Zonas & Tabuleiro ({editingMesao ? 'Modo Mesão' : 'Modo Normal'})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Título da Seção 07</label>
                    <input
                      type="text"
                      value={form.campos?.title || '7. CAMPOS'}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        campos: { ...(prev.campos || defaultManualData.campos!), title: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Badge Lateral</label>
                    <input
                      type="text"
                      value={form.campos?.badgeText || 'Tabuleiro Interativo'}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        campos: { ...(prev.campos || defaultManualData.campos!), badgeText: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Subtítulo Descritivo</label>
                    <input
                      type="text"
                      value={form.campos?.subtitle || 'Zonas de jogo, posicionamento de cartas e estrutura do campo'}
                      onChange={e => setForm(prev => ({
                        ...prev,
                        campos: { ...(prev.campos || defaultManualData.campos!), subtitle: e.target.value }
                      }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Regras / Notas de Campo e Posicionamento (Uma por linha)
                  </label>
                  <textarea
                    rows={6}
                    value={form.campos?.extraNotes || ''}
                    onChange={e => {
                      const val = e.target.value;
                      setForm(prev => ({
                        ...prev,
                        campos: { ...(prev.campos || defaultManualData.campos!), extraNotes: val }
                      }));
                    }}
                    placeholder="Digite notas ou regras adicionais do campo..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white font-mono leading-relaxed focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-400">
            {saveSuccess ? (
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <Check size={14} /> Alterações salvas com sucesso no Firestore!
              </span>
            ) : (
              <span>Salvando no documento oficial <code className="text-purple-400">homeSettings/gameManual</code></span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-purple-900/40 disabled:opacity-50"
            >
              <Save size={14} /> {isSaving ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export interface TutorialGameplayVideoItem {
  id: string;
  title: string;
  category: 'Tutorial' | 'Gameplay' | 'Tutorial & Gameplay';
  youtubeUrl: string;
  description: string;
  badgeText?: string;
}

export const defaultTutorialVideos: TutorialGameplayVideoItem[] = [
  {
    id: 'vid-official-01',
    title: 'Lightdark GAMEPLAY! — Cabrito Montês',
    category: 'Tutorial & Gameplay',
    youtubeUrl: 'https://www.youtube.com/watch?v=k067clPr-xc&t=2955s',
    description:
      'Apresentação prática de gameplay e mecânicas de Light Dark TCG na mesa, demonstrando a dinâmica de turnos, combate, posicionamento no campo e estratégias de partida.',
    badgeText: 'Vídeo 01 • Destaque Oficial'
  }
];

const parseYouTubeTimeParam = (tParam: string | null): number => {
  if (!tParam) return 0;
  const clean = tParam.trim().toLowerCase();
  if (/^\d+$/.test(clean)) return parseInt(clean, 10);
  if (/^\d+s$/.test(clean)) return parseInt(clean.replace('s', ''), 10);
  let total = 0;
  const hMatch = clean.match(/(\d+)h/);
  const mMatch = clean.match(/(\d+)m/);
  const sMatch = clean.match(/(\d+)s/);
  if (hMatch) total += parseInt(hMatch[1], 10) * 3600;
  if (mMatch) total += parseInt(mMatch[1], 10) * 60;
  if (sMatch) total += parseInt(sMatch[1], 10);
  return total;
};

const formatSecondsLabel = (sec: number): string => {
  if (!sec || sec <= 0) return '';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

const parseYouTubeEmbedInfo = (
  rawUrl: string
): {
  videoId: string;
  startSeconds: number;
  embedUrl: string;
  watchUrl: string;
  thumbnailUrl: string;
} | null => {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  let videoId = '';
  let startSeconds = 0;

  try {
    const urlObj = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = urlObj.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      videoId = urlObj.pathname.replace(/^\//, '').split('/')[0];
    } else if (host.includes('youtube.com')) {
      if (urlObj.pathname.startsWith('/watch')) {
        videoId = urlObj.searchParams.get('v') || '';
      } else if (urlObj.pathname.startsWith('/embed/')) {
        videoId = urlObj.pathname.replace('/embed/', '').split('/')[0];
      } else if (urlObj.pathname.startsWith('/live/')) {
        videoId = urlObj.pathname.replace('/live/', '').split('/')[0];
      } else if (urlObj.pathname.startsWith('/shorts/')) {
        videoId = urlObj.pathname.replace('/shorts/', '').split('/')[0];
      }
    }
    const tVal = urlObj.searchParams.get('t') || urlObj.searchParams.get('start');
    startSeconds = parseYouTubeTimeParam(tVal);
  } catch {
    const idMatch = trimmed.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
    if (idMatch) videoId = idMatch[1];
    const tMatch = trimmed.match(/[?&](?:t|start)=([0-9hms]+)/i);
    if (tMatch) startSeconds = parseYouTubeTimeParam(tMatch[1]);
  }

  if (!videoId) return null;

  const params = new URLSearchParams();
  if (startSeconds > 0) params.set('start', String(startSeconds));
  params.set('feature', 'oembed');
  params.set('rel', '0');

  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
  const watchUrl =
    startSeconds > 0
      ? `https://www.youtube.com/watch?v=${videoId}&t=${startSeconds}s`
      : `https://www.youtube.com/watch?v=${videoId}`;
  const thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  return { videoId, startSeconds, embedUrl, watchUrl, thumbnailUrl };
};

const TutorialGameplayVideosSection: React.FC<{ isAdmin?: boolean }> = ({ isAdmin = false }) => {
  const [videos, setVideos] = useState<TutorialGameplayVideoItem[]>(
    () =>
      readBrowserCache<TutorialGameplayVideoItem[]>('ld_cache_tutorial_videos_v1') ||
      defaultTutorialVideos
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string>(
    defaultTutorialVideos[0]?.id || ''
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'Tutorial' | 'Gameplay'>('all');
  const [isEditingVideos, setIsEditingVideos] = useState(false);
  const [isSavingVideos, setIsSavingVideos] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'homeSettings', 'tutorialVideos'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (Array.isArray(d.items) && d.items.length > 0) {
            setVideos(d.items);
            writeBrowserCache('ld_cache_tutorial_videos_v1', d.items);
          }
        }
      },
      (err) => {
        console.warn('Erro ao carregar vídeos de tutoriais e gameplays:', err);
      }
    );
    return () => unsub();
  }, []);

  const filteredVideos = videos.filter((v) => {
    if (categoryFilter === 'all') return true;
    if (categoryFilter === 'Tutorial') return v.category.includes('Tutorial');
    if (categoryFilter === 'Gameplay') return v.category.includes('Gameplay');
    return true;
  });

  const activeVideo =
    filteredVideos.find((v) => v.id === selectedVideoId) ||
    filteredVideos[0] ||
    videos[0] ||
    defaultTutorialVideos[0];

  const activeEmbed = activeVideo ? parseYouTubeEmbedInfo(activeVideo.youtubeUrl) : null;

  const handleSaveVideos = async (itemsToSave: TutorialGameplayVideoItem[]) => {
    try {
      setIsSavingVideos(true);
      await setDoc(
        doc(db, 'homeSettings', 'tutorialVideos'),
        sanitizeForFirestore({
          items: itemsToSave,
          updatedAt: new Date().toISOString()
        }),
        { merge: true }
      );
      setVideos(itemsToSave);
      writeBrowserCache('ld_cache_tutorial_videos_v1', itemsToSave);
      setFeedbackMsg('Vídeos de Tutoriais & Gameplays salvos com sucesso!');
      setIsEditingVideos(false);
      setTimeout(() => setFeedbackMsg(null), 3500);
    } catch (err) {
      console.error('Erro ao salvar vídeos:', err);
    } finally {
      setIsSavingVideos(false);
    }
  };

  const handleAddNewVideo = () => {
    const nextIdx = videos.length + 1;
    const newVid: TutorialGameplayVideoItem = {
      id: `vid-${Date.now()}`,
      title: `Novo Vídeo #${nextIdx} — Tutorial / Gameplay`,
      category: 'Tutorial & Gameplay',
      youtubeUrl: 'https://www.youtube.com/watch?v=k067clPr-xc&t=2955s',
      description: 'Descrição do tutorial ou partida comentada de Light Dark TCG.',
      badgeText: `Vídeo ${String(nextIdx).padStart(2, '0')}`
    };
    const nextList = [...videos, newVid];
    setVideos(nextList);
    setSelectedVideoId(newVid.id);
    setIsEditingVideos(true);
  };

  const handleDeleteVideo = (id: string) => {
    if (videos.length <= 1) return;
    const nextList = videos.filter((v) => v.id !== id);
    setVideos(nextList);
    if (selectedVideoId === id && nextList[0]) {
      setSelectedVideoId(nextList[0].id);
    }
  };

  return (
    <div className="space-y-5">
      {/* Barra Superior de Filtros + Botão Admin */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#c8a252]/22">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: `Todos os Vídeos (${videos.length})` },
              { id: 'Tutorial', label: 'Tutoriais' },
              { id: 'Gameplay', label: 'Gameplays' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`arena-btn px-3.5 py-1.5 rounded-[3px] text-[11px] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer ${
                categoryFilter === tab.id
                  ? 'ld-forged-cta'
                  : 'bg-[#141019] text-[#d5c8b0] hover:text-[#f5ecda] border border-[#c8a252]/28'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddNewVideo}
              className="arena-btn px-3 py-1.5 rounded-[3px] bg-[#143325] hover:bg-[#1a4331] border border-[#34d399]/45 text-[#86efac] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus size={14} /> Adicionar Vídeo
            </button>
            <button
              type="button"
              onClick={() => setIsEditingVideos((v) => !v)}
              className="arena-btn px-3 py-1.5 rounded-[3px] bg-[#1e1710] hover:bg-[#2c2114] border border-[#c8a252]/45 text-[#e8c367] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1.5 transition cursor-pointer"
            >
              <Edit2 size={13} />
              <span>{isEditingVideos ? 'Fechar Editor' : 'Gerenciar Vídeos'}</span>
            </button>
          </div>
        )}
      </div>

      {feedbackMsg && (
        <div className="p-3 rounded-[3px] bg-[#143325]/85 border border-[#34d399]/45 text-[#d1fae5] text-xs font-bold flex items-center gap-2">
          <CheckCircle size={15} className="text-[#6ee7b7] shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Player Principal em Destaque + Lista Lateral / Galeria */}
      {activeVideo && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Player de Vídeo (YouTube Embed) */}
          <div className="lg:col-span-8 bg-[#0c0910] border border-[#c8a252]/35 rounded-[4px] overflow-hidden shadow-2xl">
            <div className="relative w-full aspect-video bg-black">
              {activeEmbed ? (
                <iframe
                  key={activeEmbed.embedUrl}
                  src={activeEmbed.embedUrl}
                  title={activeVideo.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-[#b4a792] p-6 text-center">
                  <Video size={36} className="text-[#c8a252] mb-2" />
                  <p className="text-xs font-lore">URL do YouTube inválida. Edite o link abaixo.</p>
                </div>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-2.5 bg-[#141019] border-t border-[#c8a252]/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-[2px] bg-[#2a1319] border border-[#c8a252]/38 text-[#e8c367] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                    {activeVideo.category}
                  </span>
                  {activeVideo.badgeText && (
                    <span className="px-2.5 py-0.5 rounded-[2px] bg-[#1e170f] border border-[#c8a252]/35 text-[#dfd4be] font-mono text-[10px]">
                      {activeVideo.badgeText}
                    </span>
                  )}
                  {activeEmbed && activeEmbed.startSeconds > 0 && (
                    <span className="px-2 py-0.5 rounded-[2px] bg-[#0c0910] border border-[#c8a252]/30 text-[#c8a252] font-mono text-[10px] flex items-center gap-1">
                      <Clock size={11} /> Inicia em {formatSecondsLabel(activeEmbed.startSeconds)}
                    </span>
                  )}
                </div>

                {activeEmbed && (
                  <a
                    href={activeEmbed.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arena-btn px-3 py-1.5 rounded-[3px] bg-[#3b151e] hover:bg-[#521d2a] border border-[#c8a252]/45 text-[#f5ecda] font-cinzel font-bold uppercase tracking-wider text-[11px] inline-flex items-center gap-1.5 transition"
                  >
                    <ExternalLink size={13} className="text-[#e8c367]" />
                    <span>Assistir no YouTube</span>
                  </a>
                )}
              </div>

              <h4 className="text-base sm:text-lg font-cinzel font-black text-[#f5ecda] tracking-wide">
                {activeVideo.title}
              </h4>
              <p className="text-xs sm:text-sm font-lore text-[#cfc3ab] leading-relaxed">
                {activeVideo.description}
              </p>
            </div>
          </div>

          {/* Lista de Vídeos / Playlist */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-cinzel font-bold uppercase tracking-[0.16em] text-[#e8c367] flex items-center gap-1.5">
                <Play size={13} className="text-[#c8a252]" /> Playlist de Vídeos
              </span>
              <span className="text-[11px] font-mono text-[#a79a84]">
                {filteredVideos.length} {filteredVideos.length === 1 ? 'vídeo' : 'vídeos'}
              </span>
            </div>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
              {filteredVideos.map((vid, idx) => {
                const info = parseYouTubeEmbedInfo(vid.youtubeUrl);
                const isSelected = vid.id === activeVideo.id;
                return (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => setSelectedVideoId(vid.id)}
                    className={`w-full text-left p-2.5 rounded-[3px] border transition flex items-start gap-3 group cursor-pointer ${
                      isSelected
                        ? 'bg-[#1f1614] border-[#e8c367]/75 shadow-[0_6px_18px_rgba(0,0,0,0.6)]'
                        : 'bg-[#141019] hover:bg-[#1c1623] border-[#c8a252]/20 hover:border-[#c8a252]/50'
                    }`}
                  >
                    <div className="w-24 sm:w-28 aspect-video rounded-[2px] overflow-hidden bg-black shrink-0 relative border border-[#c8a252]/25">
                      {info?.thumbnailUrl ? (
                        <img
                          src={info.thumbnailUrl}
                          alt={vid.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#c8a252]">
                          <Video size={18} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center ${
                            isSelected
                              ? 'bg-[#d4af37] text-[#1a1207] shadow-lg'
                              : 'bg-black/75 text-[#e8c367] group-hover:bg-[#d4af37] group-hover:text-[#1a1207]'
                          } transition`}
                        >
                          <Play size={13} className="fill-current ml-0.5" />
                        </div>
                      </div>
                      {info && info.startSeconds > 0 && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.2 rounded-[2px] bg-black/85 text-[9px] font-mono text-[#e8c367]">
                          {formatSecondsLabel(info.startSeconds)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono font-bold text-[#e8c367]">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="text-[9px] font-cinzel uppercase px-1.5 py-0.2 rounded-[2px] bg-[#0c0910] text-[#c8a252] border border-[#c8a252]/30">
                          {vid.category}
                        </span>
                      </div>
                      <h5 className="text-xs font-cinzel font-bold text-[#f5ecda] line-clamp-2 group-hover:text-[#e8c367] transition">
                        {vid.title}
                      </h5>
                      <p className="text-[11px] font-lore text-[#a79a84] line-clamp-1">{vid.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Painel Admin para Editar / Adicionar Vídeos */}
      {isAdmin && isEditingVideos && (
        <div className="p-4 rounded-2xl bg-[#110c1d] border border-rose-500/40 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-rose-300">
              Editor de Vídeos de Tutoriais & Gameplays
            </span>
            <button
              type="button"
              onClick={handleAddNewVideo}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
            >
              <Plus size={13} /> Novo Vídeo
            </button>
          </div>

          <div className="space-y-3">
            {videos.map((vid, index) => (
              <div
                key={vid.id}
                className="p-3.5 rounded-xl bg-black/50 border border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-amber-300">
                    Vídeo #{index + 1}
                  </span>
                  {videos.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(vid.id)}
                      className="px-2 py-1 rounded bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-500/40 text-[11px] flex items-center gap-1"
                    >
                      <Trash2 size={12} /> Remover
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Título do Vídeo
                    </label>
                    <input
                      type="text"
                      value={vid.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVideos((prev) =>
                          prev.map((item) => (item.id === vid.id ? { ...item, title: val } : item))
                        );
                      }}
                      className="w-full bg-[#090612] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-rose-400"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Categoria
                    </label>
                    <select
                      value={vid.category}
                      onChange={(e) => {
                        const val = e.target.value as TutorialGameplayVideoItem['category'];
                        setVideos((prev) =>
                          prev.map((item) =>
                            item.id === vid.id ? { ...item, category: val } : item
                          )
                        );
                      }}
                      className="w-full bg-[#090612] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-rose-400"
                    >
                      <option value="Tutorial & Gameplay">Tutorial & Gameplay</option>
                      <option value="Tutorial">Tutorial</option>
                      <option value="Gameplay">Gameplay</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Selo / Destaque (Opcional)
                    </label>
                    <input
                      type="text"
                      value={vid.badgeText || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVideos((prev) =>
                          prev.map((item) =>
                            item.id === vid.id ? { ...item, badgeText: val } : item
                          )
                        );
                      }}
                      placeholder="Ex: Vídeo 01 • Destaque Oficial"
                      className="w-full bg-[#090612] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-rose-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-amber-300 mb-1">
                    Link do YouTube (Suporta ?t=2955s para iniciar no minuto exato)
                  </label>
                  <input
                    type="text"
                    value={vid.youtubeUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setVideos((prev) =>
                        prev.map((item) =>
                          item.id === vid.id ? { ...item, youtubeUrl: val } : item
                        )
                      );
                    }}
                    placeholder="https://www.youtube.com/watch?v=k067clPr-xc&t=2955s"
                    className="w-full bg-[#090612] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyan-300 outline-none focus:border-rose-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Descrição
                  </label>
                  <textarea
                    rows={2}
                    value={vid.description}
                    onChange={(e) => {
                      const val = e.target.value;
                      setVideos((prev) =>
                        prev.map((item) =>
                          item.id === vid.id ? { ...item, description: val } : item
                        )
                      );
                    }}
                    className="w-full bg-[#090612] border border-slate-700 rounded-lg p-2 text-xs text-white outline-none focus:border-rose-400"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsEditingVideos(false)}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSavingVideos}
              onClick={() => handleSaveVideos(videos)}
              className="px-5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg disabled:opacity-50"
            >
              {isSavingVideos ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Salvar Vídeos</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};


