import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  serverTimestamp,
  runTransaction
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, auth } from './firebase';

export const OFFICIAL_ADMIN_EMAIL = 'viniciuspdiasuzumaki@gmail.com';

export function isOfficialAdminUser(user: User | null | undefined): boolean {
  return Boolean(user?.email && user.email.trim().toLowerCase() === OFFICIAL_ADMIN_EMAIL.toLowerCase());
}

export interface Participant {
  id: string;
  seed: number;
  name: string;
  points: number;
  wins: number;
  losses: number;
  ties: number;
  matchesPlayed: number;
  userId?: string;
  userEmail?: string;
  userPhoto?: string;
  // Liga: Controle de Inatividade Semanal & Bônus de Vitória
  joinedAtMs?: number;
  lastMatchAtMs?: number;
  inactivityWeeks?: number;
  inactivityPenaltyTotal?: number;
  manualPenaltyWeeks?: number;
  // Liga Livre: Disponibilidade para receber solicitações de duelo
  isAvailableForDuel?: boolean;
  availableSinceMs?: number;
  availabilityNote?: string;
}

export interface LeagueDuelRequest {
  id: string;
  challengerId: string;
  challengerName: string;
  challengerUserId?: string;
  targetId: string;
  targetName: string;
  targetUserId?: string;
  message?: string;
  proposeNoJudge?: boolean;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAtMs: number;
  respondedAtMs?: number;
  matchId?: string;
}

export interface MatchRoundTimestamp {
  gameNumber: number;
  roundNumber: number;
  startedAtMs?: number;
  endedAtMs: number;
  p1Life: number;
  p2Life: number;
  p1Wins: number;
  p2Wins: number;
}

export interface MatchGameTimestamp {
  gameNumber: number;
  startedAtMs?: number;
  endedAtMs?: number;
  winnerSlot?: 1 | 2 | null;
  winnerName?: string;
  p1LifeAtEnd?: number;
  p2LifeAtEnd?: number;
  totalRounds?: number;
}

export interface MatchAuditScreenshot {
  id: string;
  triggerKey: string;
  triggerLabel: string;
  gameNumber: number;
  roundNumber: number;
  timestampMs: number;
  imageUrl: string;
  p1Name: string;
  p2Name: string;
  p1Life: number;
  p2Life: number;
  p1Wins: number;
  p2Wins: number;
  capturedBy?: string;
}

export interface MatchAuditRecord {
  matchStartedAtMs?: number;
  matchEndedAtMs?: number;
  gameTimestamps: MatchGameTimestamp[];
  roundTimestamps: MatchRoundTimestamp[];
  screenshots: MatchAuditScreenshot[];
  lastUpdatedAtMs?: number;
}

export interface Referee {
  id: string;
  name: string;
  role?: string; // Ex: 'Juiz Principal', 'Juiz de Mesa'
  contact?: string;
  email?: string;
  userId?: string;
}

export interface Match {
  id: string;
  round: number;
  player1: Participant | null;
  player2: Participant | null;
  score1: number | null;
  score2: number | null;
  winnerId: string | null;
  status: 'pending' | 'active' | 'completed';
  nextMatchId?: string;
  isBye?: boolean;
  // Copa por Pontos Corridos & Agenda de Duelos & Liga
  refereeId?: string;
  refereeName?: string;
  scheduledAt?: string; // Data/hora agendada
  bestOf?: number; // Padrão 3 (MD3)
  isWO?: boolean;
  woWinnerId?: string | null;
  liveRoomId?: string; // ID da sala de duelo online/transmissão vinculada
  isLive?: boolean; // Indica se a partida está sendo transmitida ao vivo no momento
  isManualEntry?: boolean; // Partida presencial/manual lançada diretamente com resultado e juiz
  notes?: string;
  // Modo Sem Juiz (Acordo mútuo entre os dois jogadores + fila de aprovação do Admin/Juiz)
  noJudgeMode?: boolean;
  p1NoJudgeAgreed?: boolean;
  p2NoJudgeAgreed?: boolean;
  p1NoJudgeAgreedAtMs?: number;
  p2NoJudgeAgreedAtMs?: number;
  approvalStatus?: 'none' | 'pending_approval' | 'approved' | 'rejected';
  submittedScore1?: number | null;
  submittedScore2?: number | null;
  p1SubmittedScore?: { score1: number; score2: number; atMs: number } | null;
  p2SubmittedScore?: { score1: number; score2: number; atMs: number } | null;
  submittedAtMs?: number;
  approvedBy?: string;
  approvedAtMs?: number;
  rejectionReason?: string;
  // Auditoria automática (Horários de início/rounds/fim + Prints automáticos da plataforma)
  auditRecord?: MatchAuditRecord;
  // Liga (Pontos de Liga / Rating Dinâmico)
  p1LeagueDelta?: number;
  p2LeagueDelta?: number;
  p1PointsBefore?: number;
  p2PointsBefore?: number;
  p1PointsAfter?: number;
  p2PointsAfter?: number;
  completedAtMs?: number;
}

export interface FinalStanding {
  rank: number;
  participantId: string;
  participantName: string;
  userId?: string;
  userEmail?: string;
  userPhoto?: string;
  label: string; // 'Campeão 🏆', 'Vice-Campeão 🥈', '3º Lugar 🥉', etc.
  wins: number;
  losses: number;
  ties: number;
  points: number;
  omw?: number; // Opponents' Match-Win %
  gw?: number;  // Game-Win %
  ogw?: number; // Opponents' Game-Win %
}

export interface SwissTiebreakerStats {
  participantId: string;
  matchPoints: number;
  matchesPlayed: number;
  matchWins: number;
  matchLosses: number;
  matchTies: number;
  gameWins: number;
  gameLosses: number;
  gameTies: number;
  totalGames: number;
  mw: number;        // Raw Match-Win percentage (0.0 to 1.0)
  gw: number;        // Raw Game-Win percentage (0.0 to 1.0)
  omw: number;       // Opponents' Match-Win percentage (with 33% floor)
  ogw: number;       // Opponents' Game-Win percentage (with 33% floor)
  opponentsIds: string[]; // Real opponents IDs (excluding Byes)
}

/**
 * Calcula a variação de Pontos de Liga (ELO Dinâmico + Bônus de Vitória) para uma partida entre dois jogadores.
 * Quando um jogador com poucos pontos vence um com muitos pontos (zebra / upset),
 * ele ganha muito mais pontos roubados do oponente, somados ao Bônus de Vitória configurado (+X PDL extras pela vitória).
 */
export function calculateDynamicLeagueDelta(
  p1Points: number,
  p2Points: number,
  outcome: 'p1_win' | 'p2_win' | 'tie',
  kFactor: number = 48,
  winBonus: number = 0
): { delta1: number; delta2: number; stolenPoints: number; appliedWinBonus: number } {
  const expected1 = 1 / (1 + Math.pow(10, (p2Points - p1Points) / 400));
  const actual1 = outcome === 'p1_win' ? 1 : outcome === 'p2_win' ? 0 : 0.5;
  let baseDelta1 = Math.round(kFactor * (actual1 - expected1));
  const cleanBonus = Math.max(0, Math.round(winBonus || 0));

  if (outcome === 'p1_win') {
    baseDelta1 = Math.max(5, baseDelta1);
    return {
      delta1: baseDelta1 + cleanBonus,
      delta2: -baseDelta1,
      stolenPoints: baseDelta1,
      appliedWinBonus: cleanBonus
    };
  } else if (outcome === 'p2_win') {
    baseDelta1 = Math.min(-5, baseDelta1);
    const stolenByP2 = Math.abs(baseDelta1);
    return {
      delta1: baseDelta1,
      delta2: stolenByP2 + cleanBonus,
      stolenPoints: stolenByP2,
      appliedWinBonus: cleanBonus
    };
  }

  return {
    delta1: baseDelta1,
    delta2: -baseDelta1,
    stolenPoints: Math.abs(baseDelta1),
    appliedWinBonus: 0
  };
}

export interface TournamentPrizes {
  top1?: string;
  top2?: string;
  top3?: string;
  top4to8?: string;
}

export interface TournamentData {
  id: string;
  name: string;
  format: 'single_elimination' | 'round_robin' | 'copa_pontos_corridos' | 'liga_pontos' | 'swiss' | 'leaderboard';
  isOfficial: boolean;
  officialVerifiedAt?: string;
  creatorId: string;
  creatorName: string;
  creatorEmail?: string;
  status: 'draft' | 'in_progress' | 'completed';
  currentRound: number;
  totalRounds: number;
  // Datas & Premiações Oficiais
  startDate?: string;
  endDate?: string;
  prizes?: TournamentPrizes;
  // Swiss Config
  swissPtsWin?: string;
  swissPtsTie?: string;
  swissPtsBye?: string;
  swissRounds?: string;
  swissPhase?: 'swiss' | 'top4' | 'top2';
  // Copa por Pontos Corridos & Liga Config & Juízes
  referees?: Referee[];
  leagueInitialPoints?: number; // Ex: 1000 PDL iniciais
  leagueKFactor?: number; // Ex: 48 (Fator de impacto de zebra)
  leagueWinBonusPoints?: number; // Bônus extra de pontos por vitória (+X PDL além dos pontos roubados)
  leagueInactivityPenaltyEnabled?: boolean; // Ativa penalidade automática/manual por semanas sem jogar
  leagueInactivityPenaltyPointsPerWeek?: number; // Quantos PDL o jogador perde a cada semana inativo (sem partida)
  allowLateJoin?: boolean; // Permitir novos jogadores durante o campeonato
  allowNoJudgeMatches?: boolean; // Permitir partidas Sem Juiz por acordo mútuo (salvas p/ aprovação do Admin/Juiz)
  // State
  participants: Participant[];
  matches: Match[];
  leagueDuelRequests?: LeagueDuelRequest[];
  finalStandings?: FinalStanding[];
  createdAt: any;
  updatedAt: any;
  completedAt?: any;
}

export interface UserChampionshipHistoryEntry {
  id: string;
  tournamentId: string;
  tournamentName: string;
  isOfficial: boolean;
  format: string;
  rank: number;
  rankLabel: string;
  wins: number;
  losses: number;
  ties: number;
  points: number;
  totalParticipants: number;
  completedAt: string;
}

/**
 * Salva ou atualiza um torneio no Firestore.
 * Segurança: Apenas a conta oficial (viniciuspdiasuzumaki@gmail.com) pode criar torneios oficiais ou ativar o selo oficial.
 */
export async function saveTournamentToCloud(tournament: Partial<TournamentData> & { id: string }): Promise<void> {
  if (!tournament.id) throw new Error('ID do torneio é obrigatório.');

  const tournamentRef = doc(db, 'tournaments', tournament.id);
  const now = new Date().toISOString();

  const sanitized = JSON.parse(
    JSON.stringify({
      ...tournament,
      updatedAt: now
    })
  );

  await setDoc(tournamentRef, sanitized, { merge: true });
}

/**
 * Exclui um torneio do Firestore (restrito ao Administrador Oficial ou criador de torneio comunitário).
 */
export async function deleteTournamentFromCloud(tournamentId: string): Promise<void> {
  if (!tournamentId) return;
  await deleteDoc(doc(db, 'tournaments', tournamentId));
}

/**
 * Ouve todos os torneios e ligas em tempo real para o Hub de Campeonatos (ativos, abertos, oficiais, finalizados).
 */
export function subscribeAllTournaments(
  onUpdate: (tournaments: TournamentData[]) => void,
  onError?: (err: any) => void
): () => void {
  const tournamentsCol = collection(db, 'tournaments');
  return onSnapshot(
    tournamentsCol,
    (snap) => {
      const list: TournamentData[] = [];
      snap.forEach((d) => {
        const data = d.data() as TournamentData;
        if (!data) return;
        list.push({
          ...data,
          id: data.id || d.id
        });
      });

      const statusPriority = (t: TournamentData) => {
        const hasLive = (t.matches || []).some((m) => m.isLive && m.status !== 'completed');
        if (hasLive) return 0;
        if (t.status === 'in_progress') return 1;
        if (t.status === 'draft') return 2;
        return 3;
      };

      const toTime = (val: any): number => {
        if (!val) return 0;
        if (typeof val === 'number') return val;
        if (typeof val === 'string') {
          const parsed = Date.parse(val);
          return Number.isNaN(parsed) ? 0 : parsed;
        }
        if (typeof val?.toMillis === 'function') return val.toMillis();
        return 0;
      };

      list.sort((a, b) => {
        const pDiff = statusPriority(a) - statusPriority(b);
        if (pDiff !== 0) return pDiff;
        if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) {
          return a.isOfficial ? -1 : 1;
        }
        return toTime(b.updatedAt || b.createdAt) - toTime(a.updatedAt || a.createdAt);
      });

      onUpdate(list);
    },
    (err) => {
      console.error('Erro ao listar torneios:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Ouve atualizações de um torneio em tempo real
 */
export function subscribeTournament(
  tournamentId: string, 
  onUpdate: (data: TournamentData | null) => void,
  onError?: (err: any) => void
): () => void {
  const tournamentRef = doc(db, 'tournaments', tournamentId);
  return onSnapshot(tournamentRef, (snap) => {
    if (snap.exists()) {
      onUpdate(snap.data() as TournamentData);
    } else {
      onUpdate(null);
    }
  }, (err) => {
    console.error('Erro ao ouvir torneio:', err);
    if (onError) onError(err);
  });
}

/**
 * Vincula a conta do jogador logado a um participante do torneio
 */
export async function linkPlayerAccountToParticipant(
  tournamentId: string,
  participantId: string,
  user: User
): Promise<void> {
  const tournamentRef = doc(db, 'tournaments', tournamentId);
  const snap = await getDoc(tournamentRef);
  if (!snap.exists()) throw new Error('Torneio não encontrado.');

  const data = snap.data() as TournamentData;
  const updatedParticipants = (data.participants || []).map(p => {
    if (p.id === participantId) {
      return {
        ...p,
        name: user.displayName || p.name,
        userId: user.uid,
        userEmail: user.email || '',
        userPhoto: user.photoURL || ''
      };
    }
    return p;
  });

  // Atualiza também nas partidas ativas
  const updatedMatches = (data.matches || []).map(m => {
    let p1 = m.player1;
    let p2 = m.player2;
    if (p1 && p1.id === participantId) {
      p1 = { ...p1, userId: user.uid, userEmail: user.email || '', userPhoto: user.photoURL || '' };
    }
    if (p2 && p2.id === participantId) {
      p2 = { ...p2, userId: user.uid, userEmail: user.email || '', userPhoto: user.photoURL || '' };
    }
    return { ...m, player1: p1, player2: p2 };
  });

  await updateDoc(tournamentRef, {
    participants: updatedParticipants,
    matches: updatedMatches,
    updatedAt: new Date().toISOString()
  });
}

/**
 * Calcula os critérios oficiais de desempate do Magic: The Gathering para a fase Suíça:
 * 1. OMW% (Opponents' Match-Win Percentage - Média de vitórias dos oponentes, piso de 33%)
 * 2. GW% (Game-Win Percentage - Porcentagem individual de jogos vencidos, Bye = 2 a 0 limpo)
 * 3. OGW% (Opponents' Game-Win Percentage - Média de GW% dos oponentes, piso de 33%)
 * 
 * Regras de Proteção:
 * - O "Piso" de 33%: oponentes com MW% ou GW% abaixo de 33% são computados como 33% (0.33) para não punir quem os enfrentou.
 * - Desistências (Drops): o histórico do oponente até a saída continua contando com piso de 33%.
 * - Bye: concede 3 pontos de partida, conta 2-0 em jogos (GW%) e é TOTALMENTE ignorado no cálculo de oponentes (OMW% e OGW%).
 */
export function calculateSwissTiebreakers(
  participants: Participant[],
  matches: Match[]
): Map<string, SwissTiebreakerStats> {
  const statsMap = new Map<string, SwissTiebreakerStats>();

  // Inicializa cada participante
  for (const p of participants) {
    statsMap.set(p.id, {
      participantId: p.id,
      matchPoints: 0,
      matchesPlayed: 0,
      matchWins: 0,
      matchLosses: 0,
      matchTies: 0,
      gameWins: 0,
      gameLosses: 0,
      gameTies: 0,
      totalGames: 0,
      mw: 0.33,
      gw: 0.33,
      omw: 0.33,
      ogw: 0.33,
      opponentsIds: []
    });
  }

  // Percorre todas as partidas concluídas
  for (const m of matches) {
    if (m.status !== 'completed') continue;

    const isBye = m.isBye || !m.player1 || !m.player2 || m.player1.id === 'bye' || m.player2?.id === 'bye';

    if (isBye) {
      // Bye: O jogador ganha 3 pontos de partida, 2-0 limpo em jogos, e NÃO é oponente de ninguém
      const byePlayer = (m.player1 && m.player1.id !== 'bye') 
        ? m.player1 
        : ((m.player2 && m.player2.id !== 'bye') ? m.player2 : null);

      if (byePlayer && statsMap.has(byePlayer.id)) {
        const s = statsMap.get(byePlayer.id)!;
        s.matchPoints += 3;
        s.matchesPlayed += 1;
        s.matchWins += 1;
        s.gameWins += 2;
        s.gameLosses += 0;
        s.totalGames += 2;
        // Bye NUNCA entra em opponentsIds
      }
      continue;
    }

    // Partida regular entre dois jogadores
    const p1Id = m.player1.id;
    const p2Id = m.player2.id;
    const s1 = statsMap.get(p1Id);
    const s2 = statsMap.get(p2Id);

    const score1 = m.score1 ?? 0;
    const score2 = m.score2 ?? 0;

    if (s1) {
      s1.matchesPlayed += 1;
      s1.gameWins += score1;
      s1.gameLosses += score2;
      s1.totalGames += (score1 + score2);
      s1.opponentsIds.push(p2Id);

      if (score1 > score2) {
        s1.matchPoints += 3;
        s1.matchWins += 1;
      } else if (score2 > score1) {
        s1.matchLosses += 1;
      } else {
        s1.matchPoints += 1;
        s1.matchTies += 1;
      }
    }

    if (s2) {
      s2.matchesPlayed += 1;
      s2.gameWins += score2;
      s2.gameLosses += score1;
      s2.totalGames += (score1 + score2);
      s2.opponentsIds.push(p1Id);

      if (score2 > score1) {
        s2.matchPoints += 3;
        s2.matchWins += 1;
      } else if (score1 > score2) {
        s2.matchLosses += 1;
      } else {
        s2.matchPoints += 1;
        s2.matchTies += 1;
      }
    }
  }

  // 1. Calcula MW% e GW% individuais
  for (const s of statsMap.values()) {
    if (s.matchesPlayed > 0) {
      s.mw = s.matchPoints / (3 * s.matchesPlayed);
    } else {
      s.mw = 0.33;
    }

    if (s.totalGames > 0) {
      s.gw = (s.gameWins * 3 + s.gameTies * 1) / (3 * s.totalGames);
    } else {
      s.gw = 0.33;
    }
  }

  // 2. Calcula OMW% e OGW% com o Piso de 33% (ignorando Byes)
  for (const s of statsMap.values()) {
    const validOpponents = s.opponentsIds.filter(id => statsMap.has(id));
    if (validOpponents.length === 0) {
      s.omw = 0.33;
      s.ogw = 0.33;
    } else {
      let sumFlooredMW = 0;
      let sumFlooredGW = 0;
      for (const oppId of validOpponents) {
        const opp = statsMap.get(oppId)!;
        // Piso de 33%: oponente que perder tudo (0-4) conta como 33%
        sumFlooredMW += Math.max(0.33, opp.mw);
        sumFlooredGW += Math.max(0.33, opp.gw);
      }
      s.omw = sumFlooredMW / validOpponents.length;
      s.ogw = sumFlooredGW / validOpponents.length;
    }
  }

  return statsMap;
}

export function compareSwissPlayers(
  p1: Participant,
  p2: Participant,
  statsMap: Map<string, SwissTiebreakerStats>
): number {
  const s1 = statsMap.get(p1.id);
  const s2 = statsMap.get(p2.id);

  const pts1 = s1 ? s1.matchPoints : p1.points;
  const pts2 = s2 ? s2.matchPoints : p2.points;

  // 1. Pontos de Partida (3 vit / 1 emp / 0 der)
  if (pts2 !== pts1) {
    return pts2 - pts1;
  }

  // 2. 1º Critério: OMW% (Opponents' Match-Win Percentage)
  const omw1 = s1 ? s1.omw : 0.33;
  const omw2 = s2 ? s2.omw : 0.33;
  if (Math.abs(omw2 - omw1) > 0.0001) {
    return omw2 - omw1;
  }

  // 3. 2º Critério: GW% (Game-Win Percentage)
  const gw1 = s1 ? s1.gw : 0.33;
  const gw2 = s2 ? s2.gw : 0.33;
  if (Math.abs(gw2 - gw1) > 0.0001) {
    return gw2 - gw1;
  }

  // 4. 3º Critério: OGW% (Opponents' Game-Win Percentage)
  const ogw1 = s1 ? s1.ogw : 0.33;
  const ogw2 = s2 ? s2.ogw : 0.33;
  if (Math.abs(ogw2 - ogw1) > 0.0001) {
    return ogw2 - ogw1;
  }

  // 5. Fallback por vitórias / seed
  if (p2.wins !== p1.wins) {
    return p2.wins - p1.wins;
  }
  return p1.seed - p2.seed;
}

export function sortSwissParticipants(
  participants: Participant[],
  matches: Match[]
): { sorted: Participant[]; statsMap: Map<string, SwissTiebreakerStats> } {
  const statsMap = calculateSwissTiebreakers(participants, matches);
  const sorted = [...participants].sort((a, b) => compareSwissPlayers(a, b, statsMap));
  return { sorted, statsMap };
}

/**
 * Calcula a classificação final e registra no histórico dos jogadores com conta vinculada
 */
export async function finalizeTournamentAndRecordHistory(
  tournament: TournamentData
): Promise<FinalStanding[]> {
  const { participants, matches, format, swissPhase } = tournament;
  const standings: FinalStanding[] = [];

  if (format === 'single_elimination' || (format === 'swiss' && swissPhase !== 'swiss')) {
    // Mata-mata: Identificar Campeão e Vice pela última partida
    const completedMatches = matches.filter(m => m.status === 'completed' && m.winnerId);
    const lastMatch = completedMatches[completedMatches.length - 1];

    const championId = lastMatch?.winnerId;
    const runnerUpId = lastMatch ? (lastMatch.winnerId === lastMatch.player1?.id ? lastMatch.player2?.id : lastMatch.player1?.id) : null;

    // Participantes ordenados: Campeão (1), Vice (2), demais por vitórias/pontos
    const sorted = [...participants].sort((a, b) => {
      if (a.id === championId) return -1;
      if (b.id === championId) return 1;
      if (a.id === runnerUpId) return -1;
      if (b.id === runnerUpId) return 1;
      return b.points !== a.points ? b.points - a.points : b.wins - a.wins;
    });

    sorted.forEach((p, idx) => {
      let label = `${idx + 1}º Lugar`;
      if (p.id === championId) label = 'Campeão 🏆';
      else if (p.id === runnerUpId) label = 'Vice-Campeão 🥈';
      else if (idx === 2 || idx === 3) label = 'Semifinalista 🥉';

      standings.push({
        rank: idx + 1,
        participantId: p.id,
        participantName: p.name,
        userId: p.userId,
        userEmail: p.userEmail,
        userPhoto: p.userPhoto,
        label,
        wins: p.wins,
        losses: p.losses,
        ties: p.ties,
        points: p.points
      });
    });
  } else if (format === 'swiss') {
    // Suíço Oficial Magic: Critérios OMW% -> GW% -> OGW%
    const { sorted, statsMap } = sortSwissParticipants(participants, matches);

    sorted.forEach((p, idx) => {
      let label = `${idx + 1}º Lugar`;
      if (idx === 0) label = 'Campeão 🏆';
      else if (idx === 1) label = 'Vice-Campeão 🥈';
      else if (idx === 2) label = '3º Lugar 🥉';

      const s = statsMap.get(p.id);

      standings.push({
        rank: idx + 1,
        participantId: p.id,
        participantName: p.name,
        userId: p.userId,
        userEmail: p.userEmail,
        userPhoto: p.userPhoto,
        label,
        wins: s ? s.matchWins : p.wins,
        losses: s ? s.matchLosses : p.losses,
        ties: s ? s.matchTies : p.ties,
        points: s ? s.matchPoints : p.points,
        omw: s?.omw,
        gw: s?.gw,
        ogw: s?.ogw
      });
    });
  } else {
    // Todos contra todos / Leaderboard: ordenação por pontos
    const sorted = [...participants].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return b.wins - a.wins;
    });

    sorted.forEach((p, idx) => {
      let label = `${idx + 1}º Lugar`;
      if (idx === 0) label = 'Campeão 🏆';
      else if (idx === 1) label = 'Vice-Campeão 🥈';
      else if (idx === 2) label = '3º Lugar 🥉';

      standings.push({
        rank: idx + 1,
        participantId: p.id,
        participantName: p.name,
        userId: p.userId,
        userEmail: p.userEmail,
        userPhoto: p.userPhoto,
        label,
        wins: p.wins,
        losses: p.losses,
        ties: p.ties,
        points: p.points
      });
    });
  }

  const completedAt = new Date().toISOString();

  // 1. Atualiza o próprio torneio como concluído e armazena a tabela final
  await updateDoc(doc(db, 'tournaments', tournament.id), {
    status: 'completed',
    completedAt,
    finalStandings: standings,
    updatedAt: completedAt
  });

  // 2. Grava no histórico pessoal de cada jogador logado que participou
  for (const st of standings) {
    if (st.userId) {
      try {
        const historyRef = doc(db, 'users', st.userId, 'championshipHistory', tournament.id);
        const historyEntry: UserChampionshipHistoryEntry = {
          id: tournament.id,
          tournamentId: tournament.id,
          tournamentName: tournament.name || 'Torneio Light Dark TCG',
          isOfficial: !!tournament.isOfficial,
          format: tournament.format,
          rank: st.rank,
          rankLabel: st.label,
          wins: st.wins,
          losses: st.losses,
          ties: st.ties,
          points: st.points,
          totalParticipants: participants.length,
          completedAt
        };
        await setDoc(historyRef, historyEntry, { merge: true });
      } catch (err) {
        console.warn(`Erro ao registrar histórico para participante ${st.participantName}:`, err);
      }
    }
  }

  return standings;
}

/**
 * Busca o histórico completo de campeonatos de um usuário
 */
export async function fetchUserChampionshipHistory(userId: string): Promise<UserChampionshipHistoryEntry[]> {
  if (!userId) return [];
  try {
    const historyCol = collection(db, 'users', userId, 'championshipHistory');
    const snap = await getDocs(historyCol);
    const list: UserChampionshipHistoryEntry[] = [];
    snap.forEach(d => {
      list.push(d.data() as UserChampionshipHistoryEntry);
    });
    return list.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());
  } catch (err) {
    console.error('Erro ao buscar histórico de campeonatos:', err);
    return [];
  }
}

/**
 * Inscreve um jogador convidado diretamente no torneio via link de convite (sem alterar configurações)
 */
export async function registerGuestPlayerInTournament(
  tournamentId: string,
  playerName: string,
  user?: User | null
): Promise<Participant> {
  const ref = doc(db, 'tournaments', tournamentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Campeonato não encontrado na nuvem. Peça ao organizador para salvar o campeonato primeiro.');
  }

  const data = snap.data() as TournamentData;
  const currentParticipants: Participant[] = data.participants || [];

  // Se o usuário logado já estiver vinculado, retorna o participante existente
  if (user?.uid) {
    const existingByUid = currentParticipants.find((p) => p.userId === user.uid);
    if (existingByUid) return existingByUid;
  }

  const cleanName = playerName.trim() || user?.displayName || 'Jogador';
  const startPoints = data.format === 'liga_pontos' ? (data.leagueInitialPoints || 1000) : 0;

  const newParticipant: Participant = {
    id: Math.random().toString(36).substr(2, 9),
    seed: currentParticipants.length + 1,
    name: cleanName,
    points: startPoints,
    wins: 0,
    losses: 0,
    ties: 0,
    matchesPlayed: 0,
    joinedAtMs: Date.now(),
    ...(user?.uid
      ? {
          userId: user.uid,
          userEmail: user.email || '',
          userPhoto: user.photoURL || ''
        }
      : {})
  };

  const updatedParticipants = [...currentParticipants, newParticipant];

  await updateDoc(ref, {
    participants: updatedParticipants,
    updatedAt: new Date().toISOString()
  });

  return newParticipant;
}

/**
 * Gera URL de convite de jogadores para entrar no campeonato (Modo Convidado)
 */
export function getTournamentShareUrl(tournamentId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  return `${origin}${pathname}?torneio=${encodeURIComponent(tournamentId)}&convite=1`;
}

/**
 * Atualiza o status "Ao Vivo" (isLive) de uma partida específica dentro do documento do campeonato
 */
export async function setTournamentMatchLiveStatus(
  tournamentId: string,
  matchId: string,
  isLive: boolean
): Promise<void> {
  if (!tournamentId || !matchId) return;
  try {
    const ref = doc(db, 'tournaments', tournamentId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as TournamentData;
    const currentMatches = data.matches || [];
    const updatedMatches = currentMatches.map((m) =>
      m.id === matchId ? { ...m, isLive } : m
    );
    await updateDoc(ref, {
      matches: updatedMatches,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('Erro ao atualizar status ao vivo da partida:', err);
  }
}

export interface LiveRoomSummary {
  roomId: string;
  tournamentId: string;
  matchId: string;
  isLiveBroadcast: boolean;
  p1Name: string;
  p2Name: string;
  p1Wins: number;
  p2Wins: number;
  p1Life: number;
  p2Life: number;
  rounds: number;
  refereeName?: string;
  hasActiveCamera: boolean;
  spotlightCardName?: string;
  updatedAt: number;
}

/**
 * Escuta em tempo real todas as salas de duelo online (duelRooms) vinculadas a este campeonato
 * para exibir aos convidados quais partidas estão ao vivo no momento.
 */
export function subscribeTournamentLiveRooms(
  tournamentId: string,
  onUpdate: (liveRoomsByMatchId: Record<string, LiveRoomSummary>) => void
): () => void {
  if (!tournamentId) return () => {};
  const q = query(collection(db, 'duelRooms'), where('tournamentId', '==', tournamentId));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, LiveRoomSummary> = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data() as any;
        if (!d || !d.matchId) return;
        const hasCam = Boolean(
          d.p1StreamSessionId ||
            d.p2StreamSessionId ||
            d.p1DeckFrame ||
            d.p2DeckFrame ||
            d.p1FaceFrame ||
            d.p2FaceFrame
        );
        map[d.matchId] = {
          roomId: d.roomId || docSnap.id,
          tournamentId: d.tournamentId,
          matchId: d.matchId,
          isLiveBroadcast: Boolean(d.isLiveBroadcast),
          p1Name: d.p1Name || 'Jogador 1',
          p2Name: d.p2Name || 'Jogador 2',
          p1Wins: d.p1Wins ?? 0,
          p2Wins: d.p2Wins ?? 0,
          p1Life: d.p1Life ?? 20,
          p2Life: d.p2Life ?? 20,
          rounds: d.rounds ?? 1,
          refereeName: d.refereeName,
          hasActiveCamera: hasCam,
          spotlightCardName: d.spotlightCard?.name,
          updatedAt: d.updatedAt || 0
        };
      });
      onUpdate(map);
    },
    (err) => {
      console.warn('Erro ao ouvir salas de duelo ao vivo:', err);
    }
  );
}

/**
 * Escuta em tempo real TODAS as salas de transmissão ao vivo (duelRooms) de todos os campeonatos
 * para a aba "Jogos Ao Vivo" da Central de Torneios.
 */
export function subscribeAllLiveDuelRooms(
  onUpdate: (rooms: LiveRoomSummary[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'duelRooms'),
    (snap) => {
      const now = Date.now();
      const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
      const rooms: LiveRoomSummary[] = [];

      snap.forEach((docSnap) => {
        const d = docSnap.data() as any;
        if (!d || !d.tournamentId || !d.matchId) return;
        const hasCam = Boolean(
          d.p1StreamSessionId ||
            d.p2StreamSessionId ||
            d.p1DeckFrame ||
            d.p2DeckFrame ||
            d.p1FaceFrame ||
            d.p2FaceFrame
        );
        const isLive = Boolean(d.isLiveBroadcast);
        const updatedAt = typeof d.updatedAt === 'number' ? d.updatedAt : 0;
        const isRecent = updatedAt > 0 && now - updatedAt < FOUR_HOURS_MS;

        if (!isLive && !hasCam && !isRecent) return;

        rooms.push({
          roomId: d.roomId || docSnap.id,
          tournamentId: d.tournamentId,
          matchId: d.matchId,
          isLiveBroadcast: isLive,
          p1Name: d.p1Name || 'Jogador 1',
          p2Name: d.p2Name || 'Jogador 2',
          p1Wins: d.p1Wins ?? 0,
          p2Wins: d.p2Wins ?? 0,
          p1Life: d.p1Life ?? 20,
          p2Life: d.p2Life ?? 20,
          rounds: d.rounds ?? 1,
          refereeName: d.refereeName,
          hasActiveCamera: hasCam,
          spotlightCardName: d.spotlightCard?.name,
          updatedAt
        });
      });

      rooms.sort((a, b) => {
        if (a.isLiveBroadcast !== b.isLiveBroadcast) return a.isLiveBroadcast ? -1 : 1;
        if (a.hasActiveCamera !== b.hasActiveCamera) return a.hasActiveCamera ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });

      onUpdate(rooms);
    },
    (err) => {
      console.warn('Erro ao listar jogos ao vivo:', err);
    }
  );
}

/**
 * Alterna o status "Livre para Duelar" de um participante na Liga (sem agenda fixa).
 */
export async function toggleParticipantAvailabilityInLeague(
  tournamentId: string,
  participantId: string,
  isAvailable: boolean,
  availabilityNote?: string
): Promise<Participant[]> {
  const ref = doc(db, 'tournaments', tournamentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Liga não encontrada na nuvem.');
  }
  const data = snap.data() as TournamentData;
  const nowMs = Date.now();
  const cleanNote = (availabilityNote || '').trim().slice(0, 80);

  const updatedParticipants = (data.participants || []).map((p) => {
    if (p.id !== participantId) return p;
    return {
      ...p,
      isAvailableForDuel: isAvailable,
      availableSinceMs: isAvailable ? nowMs : undefined,
      availabilityNote: isAvailable ? cleanNote : ''
    };
  });

  await updateDoc(ref, JSON.parse(JSON.stringify({
    participants: updatedParticipants,
    updatedAt: new Date().toISOString()
  })));

  return updatedParticipants;
}

/**
 * Envia uma solicitação de duelo de um jogador da Liga para outro jogador.
 */
export async function sendLeagueDuelRequest(
  tournamentId: string,
  challenger: Participant,
  target: Participant,
  message?: string,
  options?: { proposeNoJudge?: boolean }
): Promise<LeagueDuelRequest[]> {
  if (challenger.id === target.id) {
    throw new Error('Você não pode solicitar um duelo contra si mesmo.');
  }

  const ref = doc(db, 'tournaments', tournamentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Liga não encontrada na nuvem.');
  }

  const data = snap.data() as TournamentData;
  const currentRequests = data.leagueDuelRequests || [];

  const alreadyPending = currentRequests.find(
    (r) =>
      r.status === 'pending' &&
      ((r.challengerId === challenger.id && r.targetId === target.id) ||
        (r.challengerId === target.id && r.targetId === challenger.id))
  );
  if (alreadyPending) {
    throw new Error('Já existe uma solicitação de duelo pendente entre vocês dois.');
  }

  const newReq: LeagueDuelRequest = {
    id: `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
    challengerId: challenger.id,
    challengerName: challenger.name,
    ...(challenger.userId ? { challengerUserId: challenger.userId } : {}),
    targetId: target.id,
    targetName: target.name,
    ...(target.userId ? { targetUserId: target.userId } : {}),
    ...(message && message.trim() ? { message: message.trim().slice(0, 120) } : {}),
    ...(options?.proposeNoJudge ? { proposeNoJudge: true } : {}),
    status: 'pending',
    createdAtMs: Date.now()
  };

  const nextRequests = [newReq, ...currentRequests].slice(0, 100);

  await updateDoc(ref, JSON.parse(JSON.stringify({
    leagueDuelRequests: nextRequests,
    updatedAt: new Date().toISOString()
  })));

  return nextRequests;
}

/**
 * Responde a uma solicitação de duelo da Liga:
 * - 'accept': Cria a partida ativa na Liga imediatamente (sem agenda premeditada) e vincula a sala de duelo.
 * - 'decline' / 'cancel': Atualiza o status da solicitação.
 */
export async function respondLeagueDuelRequest(
  tournamentId: string,
  requestId: string,
  action: 'accept' | 'decline' | 'cancel',
  options?: { refereeName?: string; acceptNoJudge?: boolean }
): Promise<{
  requests: LeagueDuelRequest[];
  matches: Match[];
  participants: Participant[];
  createdMatch?: Match;
}> {
  const ref = doc(db, 'tournaments', tournamentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Liga não encontrada na nuvem.');
  }

  const data = snap.data() as TournamentData;
  const currentRequests = data.leagueDuelRequests || [];
  const currentMatches = data.matches || [];
  const currentParticipants = data.participants || [];

  const targetReq = currentRequests.find((r) => r.id === requestId);
  if (!targetReq) {
    throw new Error('Solicitação de duelo não encontrada.');
  }

  const nowMs = Date.now();

  if (action !== 'accept') {
    const nextStatus: 'declined' | 'cancelled' = action === 'decline' ? 'declined' : 'cancelled';
    const nextRequests = currentRequests.map((r) =>
      r.id === requestId ? { ...r, status: nextStatus, respondedAtMs: nowMs } : r
    );
    await updateDoc(ref, JSON.parse(JSON.stringify({
      leagueDuelRequests: nextRequests,
      updatedAt: new Date().toISOString()
    })));
    return {
      requests: nextRequests,
      matches: currentMatches,
      participants: currentParticipants
    };
  }

  const p1 = currentParticipants.find((p) => p.id === targetReq.challengerId);
  const p2 = currentParticipants.find((p) => p.id === targetReq.targetId);
  if (!p1 || !p2) {
    throw new Error('Um dos jogadores não está mais inscrito nesta Liga.');
  }

  const allowNoJudge = data.allowNoJudgeMatches !== false;
  const p1Agreed = Boolean(allowNoJudge && targetReq.proposeNoJudge);
  const p2Agreed = Boolean(allowNoJudge && options?.acceptNoJudge);
  const startInNoJudgeMode = Boolean(allowNoJudge && p1Agreed && p2Agreed);

  const matchId = `m_league_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 5)}`;
  const createdMatch: Match = {
    id: matchId,
    round: 1,
    player1: p1,
    player2: p2,
    score1: null,
    score2: null,
    winnerId: null,
    status: 'active',
    bestOf: 3,
    refereeName:
      (options?.refereeName || '').trim() ||
      (startInNoJudgeMode ? 'Sem Juiz (Acordo)' : ''),
    scheduledAt: 'Duelo Livre (Solicitado Agora)',
    liveRoomId: `live_${tournamentId}_${matchId}`,
    notes: targetReq.message ? `Desafio: ${targetReq.message}` : 'Duelo aceito na Liga Livre',
    noJudgeMode: startInNoJudgeMode,
    p1NoJudgeAgreed: p1Agreed,
    p2NoJudgeAgreed: p2Agreed,
    ...(p1Agreed ? { p1NoJudgeAgreedAtMs: targetReq.createdAtMs || nowMs } : {}),
    ...(p2Agreed ? { p2NoJudgeAgreedAtMs: nowMs } : {}),
    approvalStatus: 'none'
  };

  const nextMatches = [createdMatch, ...currentMatches];
  const nextRequests = currentRequests.map((r) =>
    r.id === requestId
      ? { ...r, status: 'accepted' as const, respondedAtMs: nowMs, matchId }
      : r
  );
  // Ao aceitar o duelo, desmarca automaticamente ambos como ocupados durante a partida
  const nextParticipants = currentParticipants.map((p) =>
    p.id === p1.id || p.id === p2.id
      ? { ...p, isAvailableForDuel: false, availabilityNote: '' }
      : p
  );

  await updateDoc(ref, JSON.parse(JSON.stringify({
    participants: nextParticipants,
    matches: nextMatches,
    leagueDuelRequests: nextRequests,
    updatedAt: new Date().toISOString()
  })));

  return {
    requests: nextRequests,
    matches: nextMatches,
    participants: nextParticipants,
    createdMatch
  };
}

// ============================================================================
// INSCRIÇÃO AUTOMÁTICA SILENCIOSA DE USUÁRIOS CADASTRADOS NAS LIGAS ABERTAS
// Preserva 100% dos participantes e configurações atuais sem duplicar contas.
// ============================================================================

export interface RegisteredUserCandidate {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  isAnonymous?: boolean;
}

function normalizeParticipantKey(value?: string | null): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isGenericFallbackName(normalizedName: string): boolean {
  return (
    !normalizedName ||
    normalizedName === 'jogador' ||
    normalizedName === 'player' ||
    normalizedName === 'usuario' ||
    normalizedName.length < 2
  );
}

function isParticipantMatchingUser(
  participant: Participant,
  candidate: RegisteredUserCandidate
): boolean {
  const pUid = (participant.userId || '').trim();
  const cUid = (candidate.uid || '').trim();
  if (pUid && cUid && pUid === cUid) return true;

  const pEmail = (participant.userEmail || '').trim().toLowerCase();
  const cEmail = (candidate.email || '').trim().toLowerCase();
  if (pEmail && cEmail && pEmail === cEmail) return true;

  const pName = normalizeParticipantKey(participant.name);
  const cName = normalizeParticipantKey(candidate.displayName);
  if (!isGenericFallbackName(pName) && !isGenericFallbackName(cName) && pName === cName) {
    return true;
  }

  return false;
}

function buildLeagueParticipantForUser(
  candidate: RegisteredUserCandidate,
  seed: number,
  initialPoints: number
): Participant {
  const cleanEmail = (candidate.email || '').trim().toLowerCase();
  const rawName = (candidate.displayName || '').trim();
  const fallbackFromEmail = cleanEmail.includes('@') ? cleanEmail.split('@')[0] : '';
  const finalName =
    rawName && !isGenericFallbackName(normalizeParticipantKey(rawName))
      ? rawName
      : fallbackFromEmail || rawName || 'Jogador';

  return {
    id: `p_auto_${candidate.uid}`,
    seed,
    name: finalName,
    points: initialPoints,
    wins: 0,
    losses: 0,
    ties: 0,
    matchesPlayed: 0,
    userId: candidate.uid,
    userEmail: cleanEmail,
    userPhoto: candidate.photoURL || '',
    joinedAtMs: Date.now(),
    isAvailableForDuel: false
  };
}

/**
 * Inscreve silenciosamente um único usuário cadastrado em todas as Ligas abertas (liga_pontos não finalizadas).
 * Nunca altera participantes existentes, pontuações, partidas ou qualquer configuração da liga.
 */
export async function autoEnrollRegisteredUserInOpenLeagues(
  userInfo: RegisteredUserCandidate,
  specificTournamentId?: string
): Promise<void> {
  const cleanUid = (userInfo.uid || '').trim();
  const cleanEmail = (userInfo.email || '').trim().toLowerCase();
  if (!cleanUid || userInfo.isAnonymous || !cleanEmail) return;

  const candidate: RegisteredUserCandidate = {
    uid: cleanUid,
    displayName: userInfo.displayName || '',
    email: cleanEmail,
    photoURL: userInfo.photoURL || '',
    isAnonymous: false
  };

  try {
    const targetIds: string[] = [];

    if (specificTournamentId) {
      targetIds.push(specificTournamentId);
    } else {
      const leaguesQuery = query(
        collection(db, 'tournaments'),
        where('format', '==', 'liga_pontos')
      );
      const leaguesSnap = await getDocs(leaguesQuery);
      leaguesSnap.forEach((docSnap) => {
        const data = docSnap.data() as TournamentData;
        if (data && data.format === 'liga_pontos' && data.status !== 'completed') {
          targetIds.push(docSnap.id);
        }
      });
    }

    for (const leagueId of targetIds) {
      try {
        const leagueRef = doc(db, 'tournaments', leagueId);
        await runTransaction(db, async (tx) => {
          const freshSnap = await tx.get(leagueRef);
          if (!freshSnap.exists()) return;
          const fresh = freshSnap.data() as TournamentData;
          if (!fresh || fresh.format !== 'liga_pontos' || fresh.status === 'completed') return;

          const existingParticipants: Participant[] = Array.isArray(fresh.participants)
            ? fresh.participants
            : [];

          // Já está na liga (por UID, e-mail ou nome normalizado) -> não duplica e não altera nada
          if (existingParticipants.some((p) => isParticipantMatchingUser(p, candidate))) {
            return;
          }

          const startPoints = Number(fresh.leagueInitialPoints) || 1000;
          const maxSeed = existingParticipants.reduce(
            (max, p) => Math.max(max, Number(p.seed) || 0),
            existingParticipants.length
          );
          const newParticipant = buildLeagueParticipantForUser(candidate, maxSeed + 1, startPoints);

          tx.update(leagueRef, {
            participants: [...existingParticipants, newParticipant],
            updatedAt: new Date().toISOString()
          });
        });
      } catch {
        // Silencioso por liga para não interromper outras ligas nem exibir avisos
      }
    }
  } catch {
    // Silencioso conforme solicitado
  }
}

/**
 * Sincroniza silenciosamente TODOS os usuários cadastrados no site (coleção /users com e-mail)
 * para dentro das Ligas abertas (liga_pontos não finalizadas).
 * Executado apenas quando o Administrador Oficial está autenticado (regras do Firestore permitem leitura de /users).
 * Nunca modifica nem duplica participantes ou configurações existentes.
 */
export async function syncAllRegisteredUsersIntoOpenLeagues(
  specificTournamentId?: string
): Promise<void> {
  if (!isOfficialAdminUser(auth.currentUser)) return;

  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    const candidates: RegisteredUserCandidate[] = [];
    const seenUids = new Set<string>();
    const seenEmails = new Set<string>();

    usersSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, any> | undefined;
      if (!data) return;
      const uid = String(data.uid || docSnap.id || '').trim();
      const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
      // Apenas contas cadastradas (com e-mail válido), ignorando convidados anônimos
      if (!uid || !email || !email.includes('@')) return;
      if (seenUids.has(uid) || seenEmails.has(email)) return;

      seenUids.add(uid);
      seenEmails.add(email);
      candidates.push({
        uid,
        email,
        displayName: typeof data.displayName === 'string' ? data.displayName : '',
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
        isAnonymous: false
      });
    });

    if (candidates.length === 0) return;

    const targetIds: string[] = [];
    if (specificTournamentId) {
      targetIds.push(specificTournamentId);
    } else {
      const leaguesQuery = query(
        collection(db, 'tournaments'),
        where('format', '==', 'liga_pontos')
      );
      const leaguesSnap = await getDocs(leaguesQuery);
      leaguesSnap.forEach((docSnap) => {
        const data = docSnap.data() as TournamentData;
        if (data && data.format === 'liga_pontos' && data.status !== 'completed') {
          targetIds.push(docSnap.id);
        }
      });
    }

    for (const leagueId of targetIds) {
      try {
        const leagueRef = doc(db, 'tournaments', leagueId);
        await runTransaction(db, async (tx) => {
          const freshSnap = await tx.get(leagueRef);
          if (!freshSnap.exists()) return;
          const fresh = freshSnap.data() as TournamentData;
          if (!fresh || fresh.format !== 'liga_pontos' || fresh.status === 'completed') return;

          const existingParticipants: Participant[] = Array.isArray(fresh.participants)
            ? fresh.participants
            : [];
          const startPoints = Number(fresh.leagueInitialPoints) || 1000;
          let nextSeed = existingParticipants.reduce(
            (max, p) => Math.max(max, Number(p.seed) || 0),
            existingParticipants.length
          );

          const toAdd: Participant[] = [];
          const combinedForDedup: Participant[] = [...existingParticipants];

          for (const candidate of candidates) {
            if (combinedForDedup.some((p) => isParticipantMatchingUser(p, candidate))) {
              continue;
            }
            nextSeed += 1;
            const newParticipant = buildLeagueParticipantForUser(candidate, nextSeed, startPoints);
            toAdd.push(newParticipant);
            combinedForDedup.push(newParticipant);
          }

          // Se todos já estão na liga, não faz nenhuma escrita no documento
          if (toAdd.length === 0) return;

          tx.update(leagueRef, {
            participants: [...existingParticipants, ...toAdd],
            updatedAt: new Date().toISOString()
          });
        });
      } catch {
        // Silencioso por liga
      }
    }
  } catch {
    // Silencioso conforme solicitado
  }
}

/**
 * Desmarca / cancela uma partida agendada ou em andamento (não finalizada).
 * Remove a partida de `tournaments/{tournamentId}.matches`, marca qualquer solicitação
 * de duelo vinculada em `leagueDuelRequests` como `cancelled` e remove a sala em
 * `duelRooms/{roomId}` para que ela suma imediatamente das telas Ao Vivo e da Liga.
 */
export async function cancelScheduledMatchInTournament(
  tournamentId: string,
  matchId: string,
  liveRoomId?: string
): Promise<{ matches: Match[]; requests: LeagueDuelRequest[] }> {
  const tRef = doc(db, 'tournaments', tournamentId);
  let removedMatchLiveRoomId: string | undefined;
  let resultMatches: Match[] = [];
  let resultRequests: LeagueDuelRequest[] = [];

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tRef);
    if (!snap.exists()) {
      return;
    }
    const fresh = snap.data() as TournamentData;
    const currentMatches: Match[] = Array.isArray(fresh.matches) ? fresh.matches : [];
    const currentRequests: LeagueDuelRequest[] = Array.isArray(fresh.leagueDuelRequests)
      ? fresh.leagueDuelRequests
      : [];

    const targetMatch = currentMatches.find((m) => m.id === matchId);
    if (targetMatch && targetMatch.status === 'completed') {
      throw new Error(
        'Não é possível desmarcar uma partida já finalizada. Reabra a partida primeiro se precisar cancelar.'
      );
    }

    removedMatchLiveRoomId = targetMatch?.liveRoomId;
    resultMatches = currentMatches.filter((m) => m.id !== matchId);
    resultRequests = currentRequests.map((req) =>
      req.matchId === matchId
        ? {
            ...req,
            status: 'cancelled' as const,
            respondedAtMs: Date.now()
          }
        : req
    );

    const payload = JSON.parse(
      JSON.stringify({
        matches: resultMatches,
        leagueDuelRequests: resultRequests,
        updatedAt: new Date().toISOString()
      })
    );
    tx.update(tRef, payload);
  });

  // Limpa qualquer sala de transmissão associada para sair de "Jogos Ao Vivo Agora"
  await clearLiveDuelRoom(tournamentId, matchId, liveRoomId || removedMatchLiveRoomId);

  return {
    matches: resultMatches,
    requests: resultRequests
  };
}

/**
 * Remove documentos residuais de `duelRooms` ligados a uma partida para que
 * transmissões encerradas ou desmarcadas saiam imediatamente da aba Ao Vivo.
 */
export async function clearLiveDuelRoom(
  tournamentId: string,
  matchId: string,
  liveRoomId?: string
): Promise<void> {
  const roomIdsToDelete = Array.from(
    new Set(
      [liveRoomId, `live_${tournamentId}_${matchId}`].filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      )
    )
  );

  await Promise.all(
    roomIdsToDelete.map((rid) =>
      deleteDoc(doc(db, 'duelRooms', rid)).catch(() => {
        // Ignora caso a sala nunca tenha sido aberta ou já tenha sido removida
      })
    )
  );
}

/**
 * Mescla com segurança dois registros de auditoria de partida (horários + prints automáticos),
 * evitando duplicação entre clientes conectados simultaneamente.
 */
export function mergeMatchAuditRecords(
  existing?: MatchAuditRecord | null,
  incoming?: Partial<MatchAuditRecord> | null
): MatchAuditRecord {
  const base: MatchAuditRecord = existing || {
    gameTimestamps: [],
    roundTimestamps: [],
    screenshots: []
  };
  if (!incoming) {
    return {
      ...base,
      gameTimestamps: Array.isArray(base.gameTimestamps) ? base.gameTimestamps : [],
      roundTimestamps: Array.isArray(base.roundTimestamps) ? base.roundTimestamps : [],
      screenshots: Array.isArray(base.screenshots) ? base.screenshots : []
    };
  }

  const gameMap = new Map<number, MatchGameTimestamp>();
  for (const g of base.gameTimestamps || []) {
    gameMap.set(g.gameNumber, { ...g });
  }
  for (const g of incoming.gameTimestamps || []) {
    const prev = gameMap.get(g.gameNumber);
    if (!prev) {
      gameMap.set(g.gameNumber, { ...g });
    } else {
      const mergedStart =
        prev.startedAtMs && g.startedAtMs
          ? Math.min(prev.startedAtMs, g.startedAtMs)
          : prev.startedAtMs ?? g.startedAtMs;
      gameMap.set(g.gameNumber, {
        ...prev,
        ...g,
        ...(mergedStart !== undefined ? { startedAtMs: mergedStart } : {}),
        endedAtMs: g.endedAtMs ?? prev.endedAtMs
      });
    }
  }

  const roundMap = new Map<string, MatchRoundTimestamp>();
  for (const r of base.roundTimestamps || []) {
    roundMap.set(`${r.gameNumber}_${r.roundNumber}`, { ...r });
  }
  for (const r of incoming.roundTimestamps || []) {
    const key = `${r.gameNumber}_${r.roundNumber}`;
    const prev = roundMap.get(key);
    roundMap.set(key, prev ? { ...prev, ...r } : { ...r });
  }

  const shotMap = new Map<string, MatchAuditScreenshot>();
  for (const s of base.screenshots || []) {
    shotMap.set(s.triggerKey || s.id, s);
  }
  for (const s of incoming.screenshots || []) {
    const key = s.triggerKey || s.id;
    const prev = shotMap.get(key);
    // Preserva o primeiro print capturado com URL válida para aquele gatilho
    if (!prev || (!prev.imageUrl && s.imageUrl)) {
      shotMap.set(key, s);
    }
  }

  const matchStartedAtMs =
    base.matchStartedAtMs && incoming.matchStartedAtMs
      ? Math.min(base.matchStartedAtMs, incoming.matchStartedAtMs)
      : base.matchStartedAtMs ?? incoming.matchStartedAtMs;

  const matchEndedAtMs = incoming.matchEndedAtMs ?? base.matchEndedAtMs;

  return {
    ...(matchStartedAtMs ? { matchStartedAtMs } : {}),
    ...(matchEndedAtMs ? { matchEndedAtMs } : {}),
    gameTimestamps: Array.from(gameMap.values()).sort((a, b) => a.gameNumber - b.gameNumber),
    roundTimestamps: Array.from(roundMap.values()).sort(
      (a, b) => a.gameNumber - b.gameNumber || a.roundNumber - b.roundNumber
    ),
    screenshots: Array.from(shotMap.values())
      .sort((a, b) => a.timestampMs - b.timestampMs)
      .slice(0, 48),
    lastUpdatedAtMs: Date.now()
  };
}

/**
 * Registra o acordo de um jogador (P1 ou P2) para jogar a partida no modo Sem Juiz.
 * Quando ambos concordam, ativa `noJudgeMode = true` automaticamente.
 */
export async function agreeNoJudgeModeForMatch(
  tournamentId: string,
  matchId: string,
  playerSlot: 1 | 2,
  agreed: boolean
): Promise<Match | null> {
  if (!tournamentId || !matchId) return null;
  const tRef = doc(db, 'tournaments', tournamentId);
  let updatedMatch: Match | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tRef);
    if (!snap.exists()) return;
    const data = snap.data() as TournamentData;
    if (data.allowNoJudgeMatches === false) {
      throw new Error('Este campeonato não permite partidas sem juiz.');
    }

    const nowMs = Date.now();
    const nextMatches = (data.matches || []).map((m) => {
      if (m.id !== matchId) return m;
      const p1Agreed = playerSlot === 1 ? agreed : Boolean(m.p1NoJudgeAgreed);
      const p2Agreed = playerSlot === 2 ? agreed : Boolean(m.p2NoJudgeAgreed);
      const bothAgreed = p1Agreed && p2Agreed;
      const next: Match = {
        ...m,
        p1NoJudgeAgreed: p1Agreed,
        p2NoJudgeAgreed: p2Agreed,
        p1NoJudgeAgreedAtMs: playerSlot === 1 ? (agreed ? nowMs : undefined) : m.p1NoJudgeAgreedAtMs,
        p2NoJudgeAgreedAtMs: playerSlot === 2 ? (agreed ? nowMs : undefined) : m.p2NoJudgeAgreedAtMs,
        noJudgeMode: bothAgreed,
        refereeName: bothAgreed
          ? m.refereeName && m.refereeName.trim() && m.refereeName !== 'A definir'
            ? m.refereeName
            : 'Sem Juiz (Acordo)'
          : m.refereeName === 'Sem Juiz (Acordo)'
            ? ''
            : m.refereeName,
        status: bothAgreed && m.status === 'pending' ? 'active' : m.status
      };
      updatedMatch = next;
      return next;
    });

    if (updatedMatch) {
      tx.update(
        tRef,
        JSON.parse(
          JSON.stringify({
            matches: nextMatches,
            updatedAt: new Date().toISOString()
          })
        )
      );
    }
  });

  return updatedMatch;
}

/**
 * Sincroniza horários e prints automáticos de auditoria para a partida no documento do torneio.
 */
export async function syncMatchAuditRecordToTournament(
  tournamentId: string,
  matchId: string,
  auditRecord: MatchAuditRecord
): Promise<void> {
  if (!tournamentId || !matchId) return;
  const tRef = doc(db, 'tournaments', tournamentId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tRef);
      if (!snap.exists()) return;
      const data = snap.data() as TournamentData;
      let found = false;
      const nextMatches = (data.matches || []).map((m) => {
        if (m.id !== matchId) return m;
        found = true;
        return {
          ...m,
          auditRecord: mergeMatchAuditRecords(m.auditRecord, auditRecord)
        };
      });
      if (!found) return;
      tx.update(
        tRef,
        JSON.parse(
          JSON.stringify({
            matches: nextMatches,
            updatedAt: new Date().toISOString()
          })
        )
      );
    });
  } catch (err) {
    console.warn('Falha silenciosa ao sincronizar auditoria da partida:', err);
  }
}

/**
 * Submete o placar final de uma partida jogada Sem Juiz por um dos jogadores (P1 ou P2).
 * Quando AMBOS confirmam o mesmo placar, a partida entra automaticamente na fila `pending_approval`
 * (salva com todos os prints e horários para aprovação final do Admin/Juiz, sem alterar pontos ainda).
 */
export async function submitNoJudgeMatchResult(
  tournamentId: string,
  matchId: string,
  playerSlot: 1 | 2,
  score1: number,
  score2: number,
  auditRecord?: MatchAuditRecord
): Promise<{ match: Match | null; bothConfirmed: boolean }> {
  const tRef = doc(db, 'tournaments', tournamentId);
  let resultMatch: Match | null = null;
  let bothConfirmed = false;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tRef);
    if (!snap.exists()) throw new Error('Campeonato não encontrado.');
    const data = snap.data() as TournamentData;
    const nowMs = Date.now();
    const s1 = Math.max(0, Math.min(2, Math.round(score1)));
    const s2 = Math.max(0, Math.min(2, Math.round(score2)));

    const nextMatches = (data.matches || []).map((m) => {
      if (m.id !== matchId) return m;
      const nextP1Sub =
        playerSlot === 1 ? { score1: s1, score2: s2, atMs: nowMs } : m.p1SubmittedScore || null;
      const nextP2Sub =
        playerSlot === 2 ? { score1: s1, score2: s2, atMs: nowMs } : m.p2SubmittedScore || null;

      const agreedOnScore = Boolean(
        nextP1Sub &&
          nextP2Sub &&
          nextP1Sub.score1 === nextP2Sub.score1 &&
          nextP1Sub.score2 === nextP2Sub.score2
      );
      bothConfirmed = agreedOnScore;

      const mergedAudit = mergeMatchAuditRecords(
        m.auditRecord,
        auditRecord
          ? {
              ...auditRecord,
              ...(agreedOnScore ? { matchEndedAtMs: auditRecord.matchEndedAtMs || nowMs } : {})
            }
          : agreedOnScore
            ? {
                matchEndedAtMs: nowMs,
                gameTimestamps: [],
                roundTimestamps: [],
                screenshots: []
              }
            : undefined
      );

      const next: Match = {
        ...m,
        noJudgeMode: true,
        p1SubmittedScore: nextP1Sub,
        p2SubmittedScore: nextP2Sub,
        submittedScore1: agreedOnScore ? s1 : m.submittedScore1 ?? null,
        submittedScore2: agreedOnScore ? s2 : m.submittedScore2 ?? null,
        submittedAtMs: agreedOnScore ? nowMs : m.submittedAtMs,
        approvalStatus: agreedOnScore ? 'pending_approval' : m.approvalStatus || 'none',
        rejectionReason: agreedOnScore ? undefined : m.rejectionReason,
        isLive: agreedOnScore ? false : m.isLive,
        auditRecord: mergedAudit
      };
      resultMatch = next;
      return next;
    });

    if (resultMatch) {
      tx.update(
        tRef,
        JSON.parse(
          JSON.stringify({
            matches: nextMatches,
            updatedAt: new Date().toISOString()
          })
        )
      );
    }
  });

  return { match: resultMatch, bothConfirmed };
}




