import React, { useState, useEffect, useMemo } from 'react';
import {
  Crown,
  X,
  Trophy,
  Plus,
  Users,
  Search,
  Radio,
  Eye,
  Gavel,
  ShieldCheck,
  Calendar,
  Flame,
  History,
  Trash2,
  UserPlus,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Mail,
  LogIn,
  ChevronRight,
  Tv,
  Sparkles,
  Lock,
  Clock,
  Award,
  Swords
} from 'lucide-react';
import {
  TournamentData,
  Match,
  LiveRoomSummary,
  Participant,
  cancelScheduledMatchInTournament,
  clearLiveDuelRoom,
  setTournamentMatchLiveStatus,
  OFFICIAL_ADMIN_EMAIL
} from '../tournamentService';
import {
  useAuth,
  createOrSaveJudgeUser,
  removeJudgeUser
} from '../authService';
import { fetchRegisteredUsers, RegisteredSiteUser } from '../rarePrintService';

export interface LiveMatchItem {
  key: string;
  tournament: TournamentData;
  match: Match;
  room?: LiveRoomSummary;
  isLiveNow: boolean;
}

interface TournamentHubViewProps {
  tournaments: TournamentData[];
  loadingTournaments: boolean;
  liveRooms: LiveRoomSummary[];
  onClose: () => void;
  onOpenTournament: (tournament: TournamentData, initialTab?: 'config' | 'participants' | 'bracket') => void;
  onCreateNewTournament: (asOfficial: boolean) => void;
  onDeleteTournament: (tournamentId: string) => Promise<void>;
  onWatchLiveMatch: (
    tournament: TournamentData,
    match: Match,
    role: 'spectator' | 'admin'
  ) => void;
  onOpenHistory: () => void;
  onOpenAuth?: () => void;
  onOpenBroadcastSandbox?: () => void;
}

const FORMAT_LABELS: Record<string, string> = {
  liga_pontos: 'Liga Dinâmica (PDL)',
  copa_pontos_corridos: 'Copa Pontos Corridos (MD3)',
  single_elimination: 'Eliminação Simples',
  round_robin: 'Todos contra Todos',
  swiss: 'Formato Suíço',
  leaderboard: 'Classificação Geral'
};

function formatDateBr(dateStr?: string): string {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

function getSortedTopParticipants(t: TournamentData): Participant[] {
  const list = [...(t.participants || [])];
  list.sort((a, b) => {
    if ((b.points ?? 0) !== (a.points ?? 0)) return (b.points ?? 0) - (a.points ?? 0);
    if ((b.wins ?? 0) !== (a.wins ?? 0)) return (b.wins ?? 0) - (a.wins ?? 0);
    return (a.losses ?? 0) - (b.losses ?? 0);
  });
  return list;
}

function findUserParticipant(
  t: TournamentData,
  user: { uid?: string; email?: string | null } | null
): Participant | null {
  if (!user) return null;
  const emailLower = user.email?.trim().toLowerCase();
  return (
    (t.participants || []).find(
      (p) =>
        (user.uid && p.userId && p.userId === user.uid) ||
        (emailLower && p.userEmail && p.userEmail.trim().toLowerCase() === emailLower)
    ) || null
  );
}

function isTournamentOpenForEntry(t: TournamentData): boolean {
  if (t.status === 'draft') return true;
  if (t.status === 'in_progress' && (t.allowLateJoin || t.format === 'liga_pontos')) {
    return true;
  }
  return false;
}

function parseIsoDayStart(dateStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

function getTournamentDeadlineInfo(t: TournamentData): {
  primary: string;
  badge?: string;
  urgent?: boolean;
} {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 24 * 60 * 60 * 1000;

  const startMs = parseIsoDayStart(t.startDate);
  const endMs = parseIsoDayStart(t.endDate);

  let primary = 'Prazo em aberto';
  if (t.startDate && t.endDate) {
    primary = `${formatDateBr(t.startDate)} até ${formatDateBr(t.endDate)}`;
  } else if (t.endDate) {
    primary = `Até ${formatDateBr(t.endDate)}`;
  } else if (t.startDate) {
    primary = `Início em ${formatDateBr(t.startDate)}`;
  }

  let badge: string | undefined;
  let urgent = false;

  if (t.status === 'draft' && startMs !== null) {
    const diffDays = Math.round((startMs - todayStart) / msPerDay);
    if (diffDays === 0) {
      badge = 'Começa hoje';
      urgent = true;
    } else if (diffDays === 1) {
      badge = 'Começa amanhã';
      urgent = true;
    } else if (diffDays > 1 && diffDays <= 14) {
      badge = `Começa em ${diffDays} dias`;
      urgent = diffDays <= 3;
    }
  } else if (endMs !== null) {
    const diffDays = Math.round((endMs - todayStart) / msPerDay);
    if (diffDays < 0) {
      badge = 'Prazo encerrado';
    } else if (diffDays === 0) {
      badge = 'Encerra hoje';
      urgent = true;
    } else if (diffDays === 1) {
      badge = 'Último dia';
      urgent = true;
    } else if (diffDays <= 14) {
      badge = `Faltam ${diffDays} dias`;
      urgent = diffDays <= 3;
    }
  }

  return { primary, badge, urgent };
}

function getTournamentPrizeSummary(t: TournamentData): {
  primary: string;
  secondary?: string;
  hasPrize: boolean;
} {
  const p1 = t.prizes?.top1?.trim();
  const p2 = t.prizes?.top2?.trim();
  const p3 = t.prizes?.top3?.trim();
  const pTop8 = t.prizes?.top4to8?.trim();

  if (p1) {
    const extras: string[] = [];
    if (p2) extras.push(`2º: ${p2}`);
    if (p3) extras.push(`3º: ${p3}`);
    if (!p2 && !p3 && pTop8) extras.push(`Top 4-8: ${pTop8}`);
    return {
      primary: `1º: ${p1}`,
      secondary: extras.length > 0 ? extras.join(' • ') : undefined,
      hasPrize: true
    };
  }

  if (p2 || p3 || pTop8) {
    const parts = [
      p2 ? `2º: ${p2}` : '',
      p3 ? `3º: ${p3}` : '',
      pTop8 ? `Top 4-8: ${pTop8}` : ''
    ].filter(Boolean);
    return { primary: parts[0], secondary: parts.slice(1).join(' • ') || undefined, hasPrize: true };
  }

  return {
    primary: t.isOfficial ? 'Pontuação & Título Oficial' : 'Sem prêmio cadastrado',
    hasPrize: false
  };
}

export const TournamentHubView: React.FC<TournamentHubViewProps> = ({
  tournaments,
  loadingTournaments,
  liveRooms,
  onClose,
  onOpenTournament,
  onCreateNewTournament,
  onDeleteTournament,
  onWatchLiveMatch,
  onOpenHistory,
  onOpenAuth,
  onOpenBroadcastSandbox
}) => {
  const { user, isAdmin, isJudge, canManageTournaments, judges } = useAuth();

  const [hubTab, setHubTab] = useState<'tournaments' | 'live' | 'judges'>('tournaments');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'official' | 'in_progress' | 'draft' | 'completed'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmCancelHubKey, setConfirmCancelHubKey] = useState<string | null>(null);
  const [cancellingHubKey, setCancellingHubKey] = useState<string | null>(null);

  const canUnscheduleHubItem = (item: LiveMatchItem): boolean => {
    if (!user) return false;
    const isCreator = Boolean(item.tournament.creatorId && item.tournament.creatorId === user.uid);
    const isMatchPlayerInLeague =
      item.tournament.format === 'liga_pontos' &&
      Boolean(
        (item.match.player1?.userId && item.match.player1.userId === user.uid) ||
          (item.match.player2?.userId && item.match.player2.userId === user.uid)
      );
    return canManageTournaments || isCreator || isMatchPlayerInLeague;
  };

  const handleCancelHubMatch = async (item: LiveMatchItem) => {
    if (cancellingHubKey) return;
    setCancellingHubKey(item.key);
    try {
      if (item.tournament.format === 'single_elimination') {
        await setTournamentMatchLiveStatus(item.tournament.id, item.match.id, false);
        await clearLiveDuelRoom(
          item.tournament.id,
          item.match.id,
          item.room?.roomId || item.match.liveRoomId
        );
      } else {
        await cancelScheduledMatchInTournament(
          item.tournament.id,
          item.match.id,
          item.room?.roomId || item.match.liveRoomId
        );
      }
      setConfirmCancelHubKey(null);
    } catch {
      // Erros silenciosos; onSnapshot mantém o estado consistente
    } finally {
      setCancellingHubKey(null);
    }
  };

  // Judge Manager State (Admin only)
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredSiteUser[]>([]);
  const [judgeFormMode, setJudgeFormMode] = useState<'existing' | 'new'>('existing');
  const [judgeSearch, setJudgeSearch] = useState('');
  const [judgeEmail, setJudgeEmail] = useState('');
  const [judgeName, setJudgeName] = useState('');
  const [judgePassword, setJudgePassword] = useState('');
  const [judgeRoleTitle, setJudgeRoleTitle] = useState('Juiz Oficial');
  const [selectedExistingUid, setSelectedExistingUid] = useState('');
  const [savingJudge, setSavingJudge] = useState(false);
  const [judgeFeedback, setJudgeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmRemoveJudgeEmail, setConfirmRemoveJudgeEmail] = useState<string | null>(null);

  useEffect(() => {
    if (isAdmin && hubTab === 'judges' && registeredUsers.length === 0) {
      fetchRegisteredUsers().then(setRegisteredUsers).catch(() => {});
    }
  }, [isAdmin, hubTab, registeredUsers.length]);

  const roomsByKey = useMemo(() => {
    const map: Record<string, LiveRoomSummary> = {};
    liveRooms.forEach((r) => {
      map[`${r.tournamentId}__${r.matchId}`] = r;
    });
    return map;
  }, [liveRooms]);

  // Agrupa todos os jogos ao vivo e partidas em andamento de todos os campeonatos
  const { liveNowItems, ongoingMatchesItems } = useMemo(() => {
    const liveList: LiveMatchItem[] = [];
    const ongoingList: LiveMatchItem[] = [];
    const seenKeys = new Set<string>();

    tournaments.forEach((t) => {
      (t.matches || []).forEach((m) => {
        if (!m || m.isBye || m.status === 'completed' || !m.player1 || !m.player2) return;
        const key = `${t.id}__${m.id}`;
        if (seenKeys.has(key)) return;
        const room = roomsByKey[key];
        const isLiveNow = Boolean(m.isLive || room?.isLiveBroadcast || room?.hasActiveCamera);

        seenKeys.add(key);
        const item: LiveMatchItem = {
          key,
          tournament: t,
          match: m,
          room,
          isLiveNow
        };
        if (isLiveNow) {
          liveList.push(item);
        } else if (t.status === 'in_progress') {
          ongoingList.push(item);
        }
      });
    });

    // Inclui também salas ativas cuja partida ainda não esteja listada ou venha de sala avulsa vinculada
    liveRooms.forEach((room) => {
      const key = `${room.tournamentId}__${room.matchId}`;
      if (seenKeys.has(key)) return;
      const t = tournaments.find((item) => item.id === room.tournamentId);
      if (!t) return;
      const existingMatch = (t.matches || []).find((m) => m.id === room.matchId);
      if (existingMatch && existingMatch.status === 'completed') return;
      seenKeys.add(key);
      const syntheticMatch: Match = existingMatch || {
        id: room.matchId,
        round: room.rounds || 1,
        player1: {
          id: 'p1',
          seed: 1,
          name: room.p1Name,
          points: 0,
          wins: 0,
          losses: 0,
          ties: 0,
          matchesPlayed: 0
        },
        player2: {
          id: 'p2',
          seed: 2,
          name: room.p2Name,
          points: 0,
          wins: 0,
          losses: 0,
          ties: 0,
          matchesPlayed: 0
        },
        score1: room.p1Wins,
        score2: room.p2Wins,
        winnerId: null,
        status: 'active',
        isLive: true,
        refereeName: room.refereeName
      };

      liveList.push({
        key,
        tournament: t,
        match: syntheticMatch,
        room,
        isLiveNow: true
      });
    });

    return {
      liveNowItems: liveList,
      ongoingMatchesItems: ongoingList
    };
  }, [tournaments, liveRooms, roomsByKey]);

  const filteredTournaments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (statusFilter === 'active' && t.status === 'completed') return false;
      if (statusFilter === 'official' && !t.isOfficial) return false;
      if (statusFilter === 'in_progress' && t.status !== 'in_progress') return false;
      if (statusFilter === 'draft' && t.status !== 'draft') return false;
      if (statusFilter === 'completed' && t.status !== 'completed') return false;

      if (!q) return true;
      const nameMatch = (t.name || '').toLowerCase().includes(q);
      const formatMatch = (FORMAT_LABELS[t.format] || t.format || '').toLowerCase().includes(q);
      const playerMatch = (t.participants || []).some((p) => (p.name || '').toLowerCase().includes(q));
      return nameMatch || formatMatch || playerMatch;
    });
  }, [tournaments, statusFilter, searchQuery]);

  const counts = useMemo(() => {
    let active = 0;
    let official = 0;
    let inProgress = 0;
    let draft = 0;
    let completed = 0;
    tournaments.forEach((t) => {
      if (t.status !== 'completed') active++;
      if (t.isOfficial) official++;
      if (t.status === 'in_progress') inProgress++;
      if (t.status === 'draft') draft++;
      if (t.status === 'completed') completed++;
    });
    return { active, official, inProgress, draft, completed, all: tournaments.length };
  }, [tournaments]);

  // Destaques do Topo: (1) Torneios que o jogador está participando + (2) Torneios em aberto
  const { participatingTournaments, openTournaments } = useMemo(() => {
    const participating: Array<{
      tournament: TournamentData;
      participant: Participant;
      rank: number;
    }> = [];
    const participatingIds = new Set<string>();

    tournaments.forEach((t) => {
      if (t.status === 'completed') return;
      const myPart = findUserParticipant(t, user);
      if (myPart) {
        const sorted = getSortedTopParticipants(t);
        const rankIdx = sorted.findIndex((p) => p.id === myPart.id);
        participating.push({
          tournament: t,
          participant: myPart,
          rank: rankIdx >= 0 ? rankIdx + 1 : sorted.length
        });
        participatingIds.add(t.id);
      }
    });

    participating.sort((a, b) => {
      if (a.tournament.isOfficial !== b.tournament.isOfficial) {
        return a.tournament.isOfficial ? -1 : 1;
      }
      if (a.tournament.status !== b.tournament.status) {
        return a.tournament.status === 'in_progress' ? -1 : 1;
      }
      return 0;
    });

    const open = tournaments
      .filter((t) => !participatingIds.has(t.id) && isTournamentOpenForEntry(t))
      .sort((a, b) => {
        if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
        if (a.status !== b.status) return a.status === 'draft' ? -1 : 1;
        return 0;
      });

    return { participatingTournaments: participating, openTournaments: open };
  }, [tournaments, user]);

  const handleSaveJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    setJudgeFeedback(null);

    if (!judgeEmail.trim() || !judgeEmail.includes('@')) {
      setJudgeFeedback({ type: 'err', text: 'Informe um e-mail válido para o juiz.' });
      return;
    }

    if (judgeFormMode === 'new' && judgePassword.trim().length > 0 && judgePassword.trim().length < 6) {
      setJudgeFeedback({ type: 'err', text: 'A senha precisa ter pelo menos 6 caracteres.' });
      return;
    }

    setSavingJudge(true);
    try {
      const res = await createOrSaveJudgeUser({
        email: judgeEmail.trim(),
        password: judgeFormMode === 'new' && judgePassword.trim() ? judgePassword.trim() : undefined,
        displayName: judgeName.trim() || judgeEmail.split('@')[0],
        roleTitle: judgeRoleTitle.trim() || 'Juiz Oficial',
        existingUid: selectedExistingUid || undefined
      });

      setJudgeFeedback({
        type: 'ok',
        text: res.createdNewAuthAccount
          ? `Conta de Juiz Oficial "${judgeName || judgeEmail}" criada e autorizada para todos os campeonatos!`
          : `Juiz Oficial "${judgeName || judgeEmail}" autorizado com acesso total aos campeonatos!`
      });
      setJudgeEmail('');
      setJudgeName('');
      setJudgePassword('');
      setSelectedExistingUid('');
    } catch (err: any) {
      setJudgeFeedback({ type: 'err', text: err.message || 'Erro ao adicionar juiz.' });
    } finally {
      setSavingJudge(false);
    }
  };

  const handleRemoveJudge = async (email: string, uid?: string) => {
    setSavingJudge(true);
    setJudgeFeedback(null);
    try {
      await removeJudgeUser(email, uid);
      setConfirmRemoveJudgeEmail(null);
      setJudgeFeedback({ type: 'ok', text: `Juiz (${email}) removido da equipe oficial.` });
    } catch (err: any) {
      setJudgeFeedback({ type: 'err', text: err.message || 'Erro ao remover juiz.' });
    } finally {
      setSavingJudge(false);
    }
  };

  const filteredSiteUsers = useMemo(() => {
    const q = judgeSearch.trim().toLowerCase();
    return registeredUsers.filter((u) => {
      if (!u.email) return false;
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [registeredUsers, judgeSearch]);

  const handleCreateClick = (asOfficial: boolean) => {
    if (!user) {
      if (onOpenAuth) onOpenAuth();
      return;
    }
    if (asOfficial && !isAdmin) return;
    onCreateNewTournament(asOfficial);
  };

  const handleConfirmDelete = async (tournamentId: string) => {
    setDeletingId(tournamentId);
    try {
      await onDeleteTournament(tournamentId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      data-tour-id="tour-tournament-main"
      className="fixed inset-0 z-[100] flex flex-col bg-[#09070c] text-[#ece2ce] font-sans overflow-hidden"
      style={{ backgroundImage: 'var(--ld-tex-stone)', backgroundSize: '360px' }}
    >
      {/* HEADER */}
      <div
        className="p-4 sm:px-6 bg-gradient-to-r from-[#1a131f] via-[#130f18] to-[#0b080e] border-b border-[#c8a252]/40 shrink-0 shadow-[0_10px_28px_rgba(0,0,0,0.75)]"
        style={{ backgroundImage: 'var(--ld-tex-marble-dark)', backgroundSize: 'cover' }}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-[3px] bg-gradient-to-br from-[#e2be67] to-[#b88b32] text-[#140e07] flex items-center justify-center shrink-0 shadow-lg shadow-black/60 border border-[#f5dfa0]/70">
              <Trophy size={22} className="fill-[#140e07]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-cinzel font-bold text-[#f5ecda] tracking-wider truncate">
                  Central de Torneios & Ligas
                </h2>
                {isAdmin && (
                  <span className="px-2 py-0.5 rounded-[2px] bg-gradient-to-r from-[#e2be67] to-[#b88b32] text-[#140e07] text-[10px] font-cinzel font-black uppercase tracking-wider flex items-center gap-1">
                    <Crown size={11} className="fill-[#140e07]" /> Admin Oficial
                  </span>
                )}
                {!isAdmin && isJudge && (
                  <span className="px-2 py-0.5 rounded-[2px] bg-[#2a131a] border border-[#c8a252]/50 text-[#f3d997] text-[10px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1">
                    <Gavel size={11} className="text-[#e8c367]" /> Juiz Oficial
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-[#b8aa93] truncate font-lore">
                {canManageTournaments
                  ? 'Visualize, arbitre e gerencie todos os campeonatos, pontuações e transmissões ao vivo.'
                  : 'Acompanhe torneios e ligas abertas, tabelas, pontuações e assista jogos ao vivo.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => handleCreateClick(true)}
                  className="ld-forged-cta px-3.5 py-2 rounded-[2px] font-cinzel font-black text-xs uppercase tracking-wider shadow-lg transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Crown size={14} />
                  <span>Criar Oficial</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateClick(false)}
                  className="arena-btn px-3 py-2 rounded-[2px] bg-[#3b151e] hover:bg-[#4e1c28] border border-[#c8a252]/45 text-[#f5ecda] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} className="text-[#e8c367]" />
                  <span className="hidden sm:inline">Comunitário</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleCreateClick(false)}
                className="arena-btn px-3.5 py-2 rounded-[2px] bg-[#3b151e] hover:bg-[#4e1c28] border border-[#c8a252]/45 text-[#f5ecda] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Plus size={14} className="text-[#e8c367]" />
                <span>{user ? 'Criar Torneio Comunitário' : 'Entrar p/ Criar Torneio'}</span>
              </button>
            )}

            {onOpenBroadcastSandbox && (
              <button
                type="button"
                onClick={onOpenBroadcastSandbox}
                className="arena-btn px-3 py-2 rounded-[2px] bg-gradient-to-r from-[#241c13] via-[#1c1610] to-[#17121b] hover:from-[#332719] hover:to-[#241c29] border border-[#d4af37]/60 text-[#f5dfa0] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center gap-1.5 shadow-md cursor-pointer"
                title="Abrir o Estúdio de Transmissão em modo teste para experimentar a estética, animações e ferramentas do juiz sem precisar de partida"
              >
                <Tv size={14} className="text-[#e2be67]" />
                <span>Testar Estúdio</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenHistory}
              className="arena-btn px-3 py-2 rounded-[2px] bg-[#14101a] hover:bg-[#221a28] border border-[#c8a252]/40 text-[#e8dec9] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer"
              title="Meu Histórico de Campeonatos"
            >
              <History size={14} className="text-[#d4af37]" />
              <span className="hidden md:inline">Histórico</span>
            </button>

            {!user && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="arena-btn px-3 py-2 rounded-[2px] bg-[#14101a] hover:bg-[#221a28] border border-[#c8a252]/45 text-[#f3d997] font-cinzel font-bold text-xs uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn size={14} className="text-[#d4af37]" />
                <span>Entrar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="arena-btn p-2 rounded-[2px] bg-[#14101a] hover:bg-[#3b151e] border border-[#c8a252]/35 text-[#b8aa93] hover:text-[#f5ecda] transition cursor-pointer"
              aria-label="Fechar Central de Torneios"
            >
              <X size={20} />
            </button>
          </div>
        </div>
      </div>

      {/* HUB TABS */}
      <div className="bg-[#110d16] border-b border-[#c8a252]/30 shrink-0">
        <div className="max-w-7xl mx-auto flex overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setHubTab('tournaments')}
            className={`flex-1 sm:flex-none px-5 py-3.5 font-cinzel font-bold text-xs sm:text-sm uppercase tracking-wider border-b-2 transition flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
              hubTab === 'tournaments'
                ? 'border-[#d4af37] text-[#f3d997] bg-[#1b1522]'
                : 'border-transparent text-[#b8aa93] hover:text-[#f5ecda]'
            }`}
          >
            <Trophy size={15} />
            <span>Torneios & Ligas</span>
            <span className="px-2 py-0.5 rounded-[2px] bg-[#1f1826] border border-[#c8a252]/40 text-[#e8c367] font-mono text-[11px]">
              {counts.active}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setHubTab('live')}
            className={`flex-1 sm:flex-none px-5 py-3.5 font-cinzel font-bold text-xs sm:text-sm uppercase tracking-wider border-b-2 transition flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
              hubTab === 'live'
                ? 'border-[#c83e4d] text-[#f4b0b8] bg-[#1b1522]'
                : 'border-transparent text-[#b8aa93] hover:text-[#f5ecda]'
            }`}
          >
            <Radio size={15} className={liveNowItems.length > 0 ? 'text-[#e04856]' : ''} />
            <span>Jogos Ao Vivo</span>
            <span
              className={`px-2 py-0.5 rounded-[2px] font-mono text-[11px] font-black ${
                liveNowItems.length > 0
                  ? 'bg-[#6b1a24] border border-[#c83e4d]/60 text-[#fff0f2]'
                  : 'bg-[#1a1520] border border-[#c8a252]/20 text-[#9c8e78]'
              }`}
            >
              {liveNowItems.length}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setHubTab('judges')}
              className={`flex-1 sm:flex-none px-5 py-3.5 font-cinzel font-bold text-xs sm:text-sm uppercase tracking-wider border-b-2 transition flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
                hubTab === 'judges'
                  ? 'border-[#d4af37] text-[#f3d997] bg-[#1b1522]'
                  : 'border-transparent text-[#b8aa93] hover:text-[#f5ecda]'
              }`}
            >
              <Gavel size={15} />
              <span>Gerenciar Juízes</span>
              <span className="px-2 py-0.5 rounded-[2px] bg-[#1f1826] border border-[#c8a252]/40 text-[#e8c367] font-mono text-[11px]">
                {judges.length}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* MAIN SCROLLABLE CONTENT */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto space-y-6">

          {/* TAB 1: TORNEIOS & LIGAS */}
          {hubTab === 'tournaments' && (
            <>
              {/* Live Banner Shortcut if there are live matches */}
              {liveNowItems.length > 0 && (
                <div className="p-4 rounded-[3px] bg-gradient-to-r from-[#3a1219] via-[#1c1018] to-[#261a0e] border border-[#c83e4d]/60 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-[1px] rotate-45 bg-[#e04856] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-cinzel font-bold text-[#f5ecda] flex items-center gap-2 flex-wrap">
                        <span>{liveNowItems.length} {liveNowItems.length === 1 ? 'Jogo Ao Vivo Agora!' : 'Jogos Ao Vivo Agora!'}</span>
                        <span className="text-[11px] font-lore font-normal text-[#f2c4c9] truncate">
                          {liveNowItems[0].match.player1?.name} vs {liveNowItems[0].match.player2?.name} ({liveNowItems[0].tournament.name})
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHubTab('live')}
                    className="arena-btn px-4 py-2 rounded-[2px] bg-[#6b1a24] hover:bg-[#82212d] border border-[#d4af37]/50 text-[#f5ecda] font-cinzel font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <Tv size={14} className="text-[#e8c367]" />
                    <span>Assistir Ao Vivo</span>
                  </button>
                </div>
              )}

              {/* DESTAQUES: PARTICIPANDO & EM ABERTO (Prazo, Tipo e Prêmios) */}
              {!loadingTournaments && (participatingTournaments.length > 0 || openTournaments.length > 0) && (
                <div className="space-y-5">
                  {/* 1. Torneios em que você está participando */}
                  {participatingTournaments.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-[2px] bg-gradient-to-br from-[#e2e8f0] to-[#64748b] text-[#090b10] flex items-center justify-center shadow border border-white/50">
                            <Swords size={14} />
                          </span>
                          <div>
                            <h3 className="text-xs sm:text-sm font-cinzel font-black uppercase tracking-[0.12em] text-[#f1f5f9]">
                              Torneios que Você Participa
                            </h3>
                            <p className="text-[11px] text-[#94a3b8]">
                              Acesso rápido às suas competições ativas, posição atual e prazos
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-[2px] bg-[#161a23] border border-[#cbd5e1]/40 text-[#e2e8f0] font-mono text-[11px] font-bold">
                          {participatingTournaments.length} {participatingTournaments.length === 1 ? 'ativo' : 'ativos'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                        {participatingTournaments.map(({ tournament: t, participant, rank }) => {
                          const deadline = getTournamentDeadlineInfo(t);
                          const prize = getTournamentPrizeSummary(t);
                          const isLeague = t.format === 'liga_pontos';

                          return (
                            <div
                              key={`part-${t.id}`}
                              className="relative overflow-hidden rounded-[3px] bg-gradient-to-br from-[#171a24] via-[#101219] to-[#08090d] border border-[#cbd5e1]/45 hover:border-[#f8fafc]/75 p-4 flex flex-col justify-between gap-3.5 shadow-[0_12px_30px_rgba(0,0,0,0.65)] transition"
                            >
                              <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#0f172a] via-[#f8fafc] to-[#0f172a]" />

                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="px-2 py-0.5 rounded-[2px] bg-[#f1f5f9] text-[#090b10] font-cinzel font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                                        <UserCheck size={10} /> Participando
                                      </span>
                                      {t.isOfficial ? (
                                        <span className="px-2 py-0.5 rounded-[2px] bg-gradient-to-r from-[#e2be67] to-[#b88b32] text-[#140e07] font-cinzel font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                                          <Crown size={10} className="fill-[#140e07]" /> Oficial
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded-[2px] bg-[#1e2330] border border-[#94a3b8]/35 text-[#cbd5e1] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                                          Comunitário
                                        </span>
                                      )}
                                      <span className="px-2 py-0.5 rounded-[2px] bg-[#141822] border border-[#cbd5e1]/25 text-[#cbd5e1] text-[10px] font-bold uppercase">
                                        {t.status === 'draft' ? 'Inscrições Abertas' : 'Em Andamento'}
                                      </span>
                                    </div>
                                    <h4 className="text-sm sm:text-base font-cinzel font-bold text-[#f8fafc] leading-snug truncate">
                                      {t.name || 'Campeonato Light Dark TCG'}
                                    </h4>
                                  </div>

                                  <div className="shrink-0 text-right px-2.5 py-1.5 rounded-[2px] bg-[#090b10] border border-[#cbd5e1]/30">
                                    <div className="text-[10px] font-cinzel uppercase tracking-wider text-[#94a3b8]">
                                      Sua Posição
                                    </div>
                                    <div className="text-xs font-mono font-black text-[#f8fafc]">
                                      #{rank} • {participant.points} {isLeague ? 'PDL' : 'pts'}
                                    </div>
                                  </div>
                                </div>

                                {/* Essencial: Prazo, Tipo, Prêmios */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <div className="p-2.5 rounded-[2px] bg-[#0b0d13] border border-[#cbd5e1]/15 space-y-0.5">
                                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                                      <Clock size={11} className="text-[#e2e8f0]" /> Prazo
                                    </div>
                                    <div className="text-xs font-semibold text-[#f1f5f9] leading-tight">
                                      {deadline.primary}
                                    </div>
                                    {deadline.badge && (
                                      <div
                                        className={`text-[10px] font-mono font-bold ${
                                          deadline.urgent ? 'text-[#f5dc93]' : 'text-[#94a3b8]'
                                        }`}
                                      >
                                        {deadline.badge}
                                      </div>
                                    )}
                                  </div>

                                  <div className="p-2.5 rounded-[2px] bg-[#0b0d13] border border-[#cbd5e1]/15 space-y-0.5">
                                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                                      <ShieldCheck size={11} className="text-[#e2e8f0]" /> Tipo
                                    </div>
                                    <div className="text-xs font-semibold text-[#f1f5f9] leading-tight">
                                      {FORMAT_LABELS[t.format] || t.format}
                                    </div>
                                    <div className="text-[10px] text-[#94a3b8]">
                                      {(t.participants || []).length} jogadores
                                    </div>
                                  </div>

                                  <div className="p-2.5 rounded-[2px] bg-[#0b0d13] border border-[#cbd5e1]/15 space-y-0.5">
                                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                                      <Award size={11} className="text-[#e2be67]" /> Prêmios
                                    </div>
                                    <div
                                      className={`text-xs font-semibold leading-tight truncate ${
                                        prize.hasPrize ? 'text-[#f5dc93]' : 'text-[#cbd5e1]'
                                      }`}
                                      title={prize.primary}
                                    >
                                      {prize.primary}
                                    </div>
                                    {prize.secondary && (
                                      <div className="text-[10px] text-[#94a3b8] truncate" title={prize.secondary}>
                                        {prize.secondary}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#cbd5e1]/15">
                                <span className="text-[11px] font-mono text-[#cbd5e1]">
                                  Seu saldo: <b className="text-white">{participant.wins}V</b>-{participant.losses}D
                                  {participant.ties ? `-${participant.ties}E` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenTournament(t, t.status === 'draft' ? 'participants' : 'bracket')
                                  }
                                  className="px-3.5 py-1.5 rounded-[2px] bg-gradient-to-r from-[#f8fafc] to-[#cbd5e1] hover:from-white hover:to-[#e2e8f0] text-[#090b10] font-cinzel font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow transition cursor-pointer"
                                >
                                  <span>Acessar Torneio</span>
                                  <ChevronRight size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* 2. Torneios em Aberto (Inscrições / Entrada Liberada) */}
                  {openTournaments.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-[2px] bg-gradient-to-br from-[#e2be67] to-[#9a6f20] text-[#140e07] flex items-center justify-center shadow border border-[#f5dfa0]/70">
                            <Sparkles size={14} />
                          </span>
                          <div>
                            <h3 className="text-xs sm:text-sm font-cinzel font-black uppercase tracking-[0.12em] text-[#f5ecda]">
                              Torneios em Aberto
                            </h3>
                            <p className="text-[11px] text-[#b8aa93]">
                              Campeonatos e ligas disponíveis para você se inscrever agora
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-[2px] bg-[#1a141f] border border-[#c8a252]/40 text-[#f3d997] font-mono text-[11px] font-bold">
                          {openTournaments.length} {openTournaments.length === 1 ? 'aberto' : 'abertos'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                        {openTournaments.map((t) => {
                          const deadline = getTournamentDeadlineInfo(t);
                          const prize = getTournamentPrizeSummary(t);
                          const isDraft = t.status === 'draft';

                          return (
                            <div
                              key={`open-${t.id}`}
                              className={`relative overflow-hidden rounded-[3px] p-4 flex flex-col justify-between gap-3.5 shadow-[0_12px_28px_rgba(0,0,0,0.6)] transition ${
                                t.isOfficial
                                  ? 'bg-gradient-to-br from-[#211912] via-[#130f18] to-[#09070c] border border-[#e2be67]/55 hover:border-[#f5dfa0]'
                                  : 'bg-gradient-to-br from-[#17131e] via-[#100d16] to-[#08070c] border border-[#cbd5e1]/30 hover:border-[#e2e8f0]/60'
                              }`}
                            >
                              <div
                                className={`absolute inset-x-0 top-0 h-[2px] ${
                                  t.isOfficial
                                    ? 'bg-gradient-to-r from-[#1a130b] via-[#e8c367] to-[#1a130b]'
                                    : 'bg-gradient-to-r from-[#120e18] via-[#94a3b8] to-[#120e18]'
                                }`}
                              />

                              <div className="space-y-3">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="px-2 py-0.5 rounded-[2px] bg-[#132920] border border-[#4ade80]/45 text-[#86efac] font-cinzel font-black text-[10px] uppercase tracking-wider">
                                      {isDraft ? 'Inscrições Abertas' : 'Entrada Aberta'}
                                    </span>
                                    {t.isOfficial ? (
                                      <span className="px-2 py-0.5 rounded-[2px] bg-gradient-to-r from-[#e2be67] to-[#b88b32] text-[#140e07] font-cinzel font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                                        <Crown size={10} className="fill-[#140e07]" /> Oficial
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-[2px] bg-[#1e1928] border border-[#c8a252]/25 text-[#d7cab3] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                                        Comunitário
                                      </span>
                                    )}
                                  </div>

                                  <h4 className="text-sm sm:text-base font-cinzel font-bold text-[#f5ecda] leading-snug">
                                    {t.name || 'Campeonato Light Dark TCG'}
                                  </h4>
                                </div>

                                {/* Essencial: Prazo, Tipo, Prêmios */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <div className="p-2.5 rounded-[2px] bg-[#0b0910] border border-[#c8a252]/20 space-y-0.5">
                                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#b8aa93] flex items-center gap-1">
                                      <Clock size={11} className="text-[#e8c367]" /> Prazo
                                    </div>
                                    <div className="text-xs font-semibold text-[#f5ecda] leading-tight">
                                      {deadline.primary}
                                    </div>
                                    {deadline.badge && (
                                      <div
                                        className={`text-[10px] font-mono font-bold ${
                                          deadline.urgent ? 'text-[#f5dc93]' : 'text-[#a89b85]'
                                        }`}
                                      >
                                        {deadline.badge}
                                      </div>
                                    )}
                                  </div>

                                  <div className="p-2.5 rounded-[2px] bg-[#0b0910] border border-[#c8a252]/20 space-y-0.5">
                                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#b8aa93] flex items-center gap-1">
                                      <ShieldCheck size={11} className="text-[#cbd5e1]" /> Tipo
                                    </div>
                                    <div className="text-xs font-semibold text-[#f5ecda] leading-tight">
                                      {FORMAT_LABELS[t.format] || t.format}
                                    </div>
                                    <div className="text-[10px] text-[#a89b85]">
                                      {(t.participants || []).length} inscritos
                                    </div>
                                  </div>

                                  <div className="p-2.5 rounded-[2px] bg-[#0b0910] border border-[#c8a252]/20 space-y-0.5">
                                    <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#b8aa93] flex items-center gap-1">
                                      <Award size={11} className="text-[#e8c367]" /> Prêmios
                                    </div>
                                    <div
                                      className={`text-xs font-semibold leading-tight truncate ${
                                        prize.hasPrize ? 'text-[#f5dc93]' : 'text-[#c9bda6]'
                                      }`}
                                      title={prize.primary}
                                    >
                                      {prize.primary}
                                    </div>
                                    {prize.secondary && (
                                      <div className="text-[10px] text-[#a89b85] truncate" title={prize.secondary}>
                                        {prize.secondary}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#c8a252]/15">
                                <span className="text-[10px] text-[#9e917d] truncate">
                                  Org: <b className="text-[#dfd4be]">{t.creatorName || 'Organizador'}</b>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenTournament(t, 'participants')}
                                  className="ld-forged-cta px-3.5 py-1.5 rounded-[2px] font-cinzel font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow transition cursor-pointer"
                                >
                                  <UserPlus size={12} />
                                  <span>Inscrever-se</span>
                                  <ChevronRight size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* Filters & Search */}
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-3.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'active', label: `Abertos & Ativos (${counts.active})` },
                    { id: 'official', label: `Oficiais (${counts.official})` },
                    { id: 'in_progress', label: `Em Andamento (${counts.inProgress})` },
                    { id: 'draft', label: `Inscrições Abertas (${counts.draft})` },
                    { id: 'completed', label: `Finalizados (${counts.completed})` },
                    { id: 'all', label: `Todos (${counts.all})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id as any)}
                      className={`px-3 py-1.5 rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer border ${
                        statusFilter === f.id
                          ? f.id === 'official'
                            ? 'bg-gradient-to-r from-[#e2be67] to-[#b88b32] text-[#140e07] border-[#f4dc9b] font-black'
                            : 'bg-[#3b151e] text-[#f5ecda] border-[#d4af37]/65'
                          : 'bg-[#17121e] text-[#b8aa93] hover:text-[#f5ecda] border-[#c8a252]/20 hover:border-[#c8a252]/40'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a89b85]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar torneio, liga ou jogador..."
                    className="w-full bg-[#0b090e] border border-[#c8a252]/30 focus:border-[#e8c367] rounded-[3px] pl-9 pr-3 py-2 text-xs text-[#f5ecda] placeholder-[#7e7262] outline-none transition"
                  />
                </div>
              </div>

              {/* Security Notice for Non-Admins */}
              {!isAdmin && (
                <div className="px-4 py-2.5 rounded-[3px] bg-[#110d16] border border-[#c8a252]/25 text-[11px] text-[#b8aa93] flex items-center gap-2 font-lore">
                  <Lock size={13} className="text-[#e8c367] shrink-0" />
                  <span>
                    {isJudge
                      ? 'Como Juiz Oficial, você pode abrir e administrar todos os campeonatos abaixo (oficiais e comunitários). Apenas a conta do Administrador Oficial pode criar novos torneios com o Selo Oficial.'
                      : 'Torneios Oficiais Light Dark TCG são criados exclusivamente pela administração oficial. Qualquer jogador logado pode acompanhar pontuações, participar de ligas abertas ou criar torneios comunitários.'}
                  </span>
                </div>
              )}

              {/* Tournament Cards Grid */}
              {loadingTournaments ? (
                <div className="py-16 text-center text-[#b8aa93] text-sm font-lore">
                  Carregando torneios e ligas em tempo real...
                </div>
              ) : filteredTournaments.length === 0 ? (
                <div className="py-16 px-4 text-center bg-[#100c15] border border-[#c8a252]/30 rounded-[3px] space-y-3">
                  <Trophy size={36} className="mx-auto text-[#8a7d68]" />
                  <h3 className="text-base font-cinzel font-bold text-[#f5ecda]">
                    Nenhum torneio encontrado neste filtro
                  </h3>
                  <p className="text-xs text-[#b8aa93] max-w-md mx-auto font-lore">
                    Experimente mudar o filtro acima para ver campeonatos finalizados ou crie um novo campeonato agora mesmo.
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    {statusFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className="px-4 py-2 rounded-[2px] bg-[#1a1522] hover:bg-[#251e30] border border-[#c8a252]/35 text-xs font-cinzel font-bold uppercase tracking-wider text-[#f5ecda] cursor-pointer"
                      >
                        Ver Todos ({counts.all})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCreateClick(isAdmin)}
                      className="ld-forged-cta px-4 py-2 rounded-[2px] text-xs font-cinzel font-black uppercase tracking-wider cursor-pointer"
                    >
                      + Criar Campeonato
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredTournaments.map((t, tIdx) => {
                    const topPlayers = getSortedTopParticipants(t).slice(0, 3);
                    const totalMatches = (t.matches || []).filter((m) => !m.isBye).length;
                    const completedMatches = (t.matches || []).filter((m) => !m.isBye && m.status === 'completed').length;
                    const liveMatchesCount = (t.matches || []).filter((m) => {
                      if (m.isBye || m.status === 'completed') return false;
                      const r = roomsByKey[`${t.id}__${m.id}`];
                      return Boolean(m.isLive || r?.isLiveBroadcast || r?.hasActiveCamera);
                    }).length;
                    const isMyTournament = Boolean(user?.uid && t.creatorId === user.uid);
                    const canManageThis =
                      canManageTournaments ||
                      isMyTournament ||
                      Boolean(
                        user?.email &&
                          (t.referees || []).some(
                            (r) =>
                              (r.email && r.email.toLowerCase() === user.email!.toLowerCase()) ||
                              (r.userId && r.userId === user.uid)
                          )
                      );
                    const canDeleteThis = isAdmin || (isMyTournament && !t.isOfficial);
                    const isLeague = t.format === 'liga_pontos';

                    return (
                      <div
                        key={t.id || `tournament-${tIdx}`}
                        className={`rounded-[3px] border p-4 sm:p-5 flex flex-col justify-between gap-4 transition ${
                          t.isOfficial
                            ? 'bg-gradient-to-br from-[#201811] via-[#120e17] to-[#09070c] border-[#d4af37]/50 hover:border-[#f0d27a] shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
                            : 'bg-gradient-to-br from-[#14101a] via-[#100d15] to-[#09070c] border-[#c8a252]/25 hover:border-[#cbd5e1]/50 shadow-[0_8px_22px_rgba(0,0,0,0.5)]'
                        }`}
                      >
                        {/* Card Top */}
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {t.isOfficial ? (
                                <span className="px-2 py-0.5 rounded-[2px] bg-gradient-to-r from-[#e2be67] to-[#b88b32] text-[#140e07] font-cinzel font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                                  <Crown size={11} className="fill-[#140e07]" /> Oficial
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-[2px] bg-[#1a1522] border border-[#c8a252]/30 text-[#d5c8b0] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                                  Comunitário
                                </span>
                              )}

                              {t.status === 'in_progress' && (
                                <span className="px-2 py-0.5 rounded-[2px] bg-[#12261e] border border-[#4ade80]/40 text-[#86efac] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                                  Em Andamento
                                </span>
                              )}
                              {t.status === 'draft' && (
                                <span className="px-2 py-0.5 rounded-[2px] bg-[#171c26] border border-[#cbd5e1]/40 text-[#e2e8f0] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                                  Inscrições Abertas
                                </span>
                              )}
                              {t.status === 'completed' && (
                                <span className="px-2 py-0.5 rounded-[2px] bg-[#17141d] border border-[#c8a252]/15 text-[#9b8e78] font-cinzel font-bold text-[10px] uppercase tracking-wider">
                                  Finalizado
                                </span>
                              )}

                              {liveMatchesCount > 0 && (
                                <span className="px-2 py-0.5 rounded-[2px] bg-[#7c1d28] border border-[#e04856]/60 text-[#fff0f2] font-cinzel font-black text-[10px] uppercase flex items-center gap-1">
                                  <Radio size={10} /> {liveMatchesCount} Ao Vivo
                                </span>
                              )}
                            </div>

                            {canDeleteThis && (
                              <div className="shrink-0">
                                {confirmDeleteId === t.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={deletingId === t.id}
                                      onClick={() => handleConfirmDelete(t.id)}
                                      className="px-2 py-1 rounded-[2px] bg-[#7c1d28] hover:bg-[#992432] text-white text-[10px] font-cinzel font-bold uppercase cursor-pointer"
                                    >
                                      {deletingId === t.id ? '...' : 'Confirmar'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 rounded-[2px] bg-[#1c1724] border border-[#c8a252]/25 text-[#d5c8b0] text-[10px] font-bold cursor-pointer"
                                    >
                                      Não
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(t.id)}
                                    className="p-1.5 rounded-[2px] bg-[#120e17] hover:bg-[#3b151e] border border-[#c8a252]/20 text-[#9b8e78] hover:text-[#f29aa2] transition cursor-pointer"
                                    title="Excluir campeonato"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div>
                            <h3 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] leading-snug">
                              {t.name || 'Campeonato Light Dark TCG'}
                            </h3>
                            <div className="flex items-center gap-2.5 text-[11px] text-[#b8aa93] mt-1 flex-wrap">
                              <span className="text-[#e8c367] font-semibold">
                                {FORMAT_LABELS[t.format] || t.format}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Users size={12} className="text-[#cbd5e1]" />
                                <b className="text-[#f5ecda]">{(t.participants || []).length}</b> jogadores
                              </span>
                              {totalMatches > 0 && (
                                <>
                                  <span>•</span>
                                  <span>
                                    <b className="text-[#f5ecda]">{completedMatches}/{totalMatches}</b> partidas
                                  </span>
                                </>
                              )}
                              {(t.startDate || t.endDate) && (
                                <>
                                  <span>•</span>
                                  <span className="flex items-center gap-1 font-mono text-[10px] text-[#d5c8b0]">
                                    <Calendar size={11} className="text-[#d4af37]" />
                                    {formatDateBr(t.startDate)}
                                    {t.endDate ? ` → ${formatDateBr(t.endDate)}` : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {t.prizes?.top1 && (
                            <div className="px-3 py-1.5 rounded-[2px] bg-[#1d160e] border border-[#c8a252]/35 text-[11px] text-[#f3d997] flex items-center gap-1.5">
                              <Trophy size={12} className="text-[#e8c367] shrink-0" />
                              <span className="truncate">
                                <b>Prêmio 1º Lugar:</b> {t.prizes.top1}
                              </span>
                            </div>
                          )}

                          {/* Live Standings / Pontuações Preview */}
                          <div className="rounded-[2px] bg-[#0b090f] border border-[#c8a252]/20 p-3 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#a89b85]">
                              <span className="flex items-center gap-1">
                                <Flame size={11} className="text-[#e8c367]" />
                                {t.status === 'completed' ? 'Pódio Final' : 'Líderes & Pontuações'}
                              </span>
                              <span>{isLeague ? 'PDL' : 'Pontos'}</span>
                            </div>

                            {topPlayers.length === 0 ? (
                              <p className="text-[11px] text-[#8d806c] italic py-1 font-lore">
                                Nenhum jogador inscrito ainda. Seja o primeiro a entrar!
                              </p>
                            ) : (
                              <div className="space-y-1">
                                {topPlayers.map((p, idx) => (
                                  <div
                                    key={`${t.id || tIdx}-top-${p.id || p.name || 'player'}-${idx}`}
                                    className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-[2px] bg-[#14101a] border border-[#c8a252]/12"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`w-5 h-5 rounded-[2px] flex items-center justify-center text-[10px] font-mono font-black shrink-0 ${
                                          idx === 0
                                            ? 'bg-gradient-to-br from-[#e8c367] to-[#b88b32] text-[#140e07]'
                                            : idx === 1
                                            ? 'bg-[#cbd5e1] text-[#0b0d12]'
                                            : 'bg-[#7c4d25] text-[#fdebd0]'
                                        }`}
                                      >
                                        {idx + 1}
                                      </span>
                                      <span className="font-semibold text-[#f5ecda] truncate">{p.name}</span>
                                      <span className="text-[10px] font-mono text-[#9b8e78] shrink-0">
                                        ({p.wins}V-{p.losses}D{p.ties ? `-${p.ties}E` : ''})
                                      </span>
                                    </div>
                                    <span className="font-mono font-bold text-[#e8c367] shrink-0">
                                      {p.points} {isLeague ? 'PDL' : 'pts'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#c8a252]/20">
                          <span className="text-[10px] text-[#8d806c] truncate">
                            Org: <b className="text-[#d5c8b0]">{t.creatorName || 'Organizador'}</b>
                          </span>

                          <div className="flex items-center gap-2">
                            {canManageThis ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenTournament(
                                    t,
                                    t.status === 'draft' ? 'config' : 'bracket'
                                  )
                                }
                                className="arena-btn px-3.5 py-2 rounded-[2px] bg-gradient-to-r from-[#241c2e] to-[#18131f] hover:from-[#30253d] hover:to-[#221b2c] border border-[#cbd5e1]/45 text-[#f1f5f9] font-cinzel font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow transition cursor-pointer"
                              >
                                <ShieldCheck size={14} className="text-[#e2e8f0]" />
                                <span>Gerenciar</span>
                                <ChevronRight size={14} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenTournament(
                                    t,
                                    t.status === 'draft' ? 'participants' : 'bracket'
                                  )
                                }
                                className="arena-btn px-3.5 py-2 rounded-[2px] bg-[#2a131a] hover:bg-[#3d1924] border border-[#c8a252]/50 text-[#f5ecda] font-cinzel font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow transition cursor-pointer"
                              >
                                <span>
                                  {t.status === 'draft'
                                    ? 'Ver & Inscrever-se'
                                    : 'Ver Tabela & Pontuações'}
                                </span>
                                <ChevronRight size={14} className="text-[#e8c367]" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: JOGOS AO VIVO AGORA */}
          {hubTab === 'live' && (
            <div className="space-y-6">
              {/* Transmissões Ao Vivo */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-[1px] rotate-45 bg-[#e04856]" />
                    <h3 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda] tracking-wide">
                      Transmissões Ao Vivo Agora ({liveNowItems.length})
                    </h3>
                  </div>
                  <span className="text-xs text-[#a89b85] font-lore">
                    Atualização em tempo real de todos os torneios e ligas
                  </span>
                </div>

                {liveNowItems.length === 0 ? (
                  <div className="p-8 rounded-[3px] bg-[#100c15] border border-[#c8a252]/30 text-center space-y-3">
                    <Tv size={34} className="mx-auto text-[#8a7d68]" />
                    <h4 className="text-sm font-cinzel font-bold text-[#f5ecda]">
                      Nenhuma câmera ou transmissão marcada como Ao Vivo no momento
                    </h4>
                    <p className="text-xs text-[#b8aa93] max-w-md mx-auto font-lore">
                      Assim que um juiz ou jogador iniciar uma sala de duelo ao vivo em qualquer torneio, ela aparecerá automaticamente aqui!
                    </p>
                    {onOpenBroadcastSandbox && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={onOpenBroadcastSandbox}
                          className="ld-forged-cta inline-flex items-center gap-2 px-4 py-2 rounded-[2px] font-cinzel font-black text-xs uppercase tracking-wider shadow-lg transition cursor-pointer"
                        >
                          <Sparkles size={14} />
                          <span>Abrir Estúdio de Teste (Sem Partida)</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {liveNowItems.map((item, idx) => {
                      const p1Name = item.room?.p1Name || item.match.player1?.name || 'Jogador 1';
                      const p2Name = item.room?.p2Name || item.match.player2?.name || 'Jogador 2';
                      const s1 = item.room?.p1Wins ?? item.match.score1 ?? 0;
                      const s2 = item.room?.p2Wins ?? item.match.score2 ?? 0;
                      const refereeName = item.room?.refereeName || item.match.refereeName;

                      return (
                        <div
                          key={`${item.key}-${idx}`}
                          className="rounded-[3px] bg-gradient-to-br from-[#2b1016] via-[#130e18] to-[#09070c] border border-[#c83e4d]/65 p-4 space-y-3 shadow-[0_12px_28px_rgba(0,0,0,0.7)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="px-2 py-0.5 rounded-[2px] bg-[#7c1d28] border border-[#e04856]/60 text-[#fff0f2] text-[10px] font-cinzel font-black uppercase flex items-center gap-1 shrink-0">
                                <Radio size={10} /> AO VIVO
                              </span>
                              {item.tournament.isOfficial && (
                                <Crown size={13} className="text-[#e8c367] fill-[#e8c367] shrink-0" />
                              )}
                              <span className="text-xs font-cinzel font-bold text-[#f3d997] truncate">
                                {item.tournament.name}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-[#b8aa93] shrink-0">
                              Rodada {item.match.round}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3 bg-[#0b090f] border border-[#c8a252]/30 rounded-[2px] px-3.5 py-3">
                            <div className="min-w-0 flex-1">
                              <div className="font-cinzel font-bold text-sm text-[#f5ecda] truncate">{p1Name}</div>
                              {item.room && (
                                <div className="text-[11px] font-mono text-[#e8a4ad]">
                                  {item.room.p1Life} Vida
                                </div>
                              )}
                            </div>

                            <div className="px-3 py-1 rounded-[2px] bg-[#14101a] border border-[#c8a252]/45 font-mono font-black text-lg text-[#e8c367] shrink-0">
                              {s1} <span className="text-xs text-[#8a7d68]">x</span> {s2}
                            </div>

                            <div className="min-w-0 flex-1 text-right">
                              <div className="font-cinzel font-bold text-sm text-[#f5ecda] truncate">{p2Name}</div>
                              {item.room && (
                                <div className="text-[11px] font-mono text-[#e8a4ad]">
                                  {item.room.p2Life} Vida
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#d5c8b0] flex-wrap">
                            <div className="truncate">
                              {item.room?.spotlightCardName ? (
                                <span>
                                  Em destaque: <b className="text-[#f3d997]">{item.room.spotlightCardName}</b>
                                </span>
                              ) : refereeName ? (
                                <span>Juiz: <b className="text-[#cbd5e1]">{refereeName}</b></span>
                              ) : (
                                <span>Transmissão & Marcadores em Tempo Real</span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                              <button
                                type="button"
                                onClick={() => onWatchLiveMatch(item.tournament, item.match, 'spectator')}
                                className="px-3.5 py-2 rounded-[2px] bg-[#7c1d28] hover:bg-[#962230] border border-[#e8c367]/50 text-[#f5ecda] font-cinzel font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer"
                              >
                                <Eye size={14} className="text-[#e8c367]" />
                                <span>Assistir Ao Vivo</span>
                              </button>

                              {canManageTournaments && (
                                <button
                                  type="button"
                                  onClick={() => onWatchLiveMatch(item.tournament, item.match, 'admin')}
                                  className="px-3 py-2 rounded-[2px] bg-[#181c26] hover:bg-[#222836] border border-[#cbd5e1]/40 text-[#e2e8f0] font-cinzel font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                  title="Entrar como Juiz / Controle de Estúdio"
                                >
                                  <Gavel size={13} />
                                  <span>Juiz</span>
                                </button>
                              )}

                              {canUnscheduleHubItem(item) && (
                                confirmCancelHubKey === item.key ? (
                                  <div className="flex items-center gap-1 bg-[#2b1016] border border-[#e04856]/60 rounded-[2px] p-1">
                                    <button
                                      type="button"
                                      disabled={cancellingHubKey === item.key}
                                      onClick={() => handleCancelHubMatch(item)}
                                      className="px-2 py-1 rounded-[2px] bg-[#7c1d28] hover:bg-[#962230] disabled:opacity-60 text-white font-cinzel font-bold text-[10px] uppercase cursor-pointer"
                                    >
                                      {cancellingHubKey === item.key ? '...' : 'Confirmar?'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={cancellingHubKey === item.key}
                                      onClick={() => setConfirmCancelHubKey(null)}
                                      className="p-1 rounded-[2px] bg-[#1a1522] hover:bg-[#261f31] text-[#d5c8b0] cursor-pointer"
                                      title="Cancelar"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelHubKey(item.key)}
                                    className="px-2.5 py-2 rounded-[2px] bg-[#241016] hover:bg-[#3b1620] border border-[#c83e4d]/40 text-[#f2a7b0] hover:text-white font-cinzel font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                    title={
                                      item.tournament.format === 'single_elimination'
                                        ? 'Encerrar transmissão Ao Vivo desta partida'
                                        : 'Desmarcar e remover esta partida agendada'
                                    }
                                  >
                                    <Trash2 size={13} />
                                    <span>
                                      {item.tournament.format === 'single_elimination' ? 'Encerrar' : 'Desmarcar'}
                                    </span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Partidas Em Andamento nos Torneios Ativos */}
              {ongoingMatchesItems.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-[#c8a252]/25">
                  <h3 className="text-sm sm:text-base font-cinzel font-bold text-[#e2e8f0] flex items-center gap-2 tracking-wide">
                    <Sparkles size={15} className="text-[#e8c367]" />
                    <span>Partidas Em Andamento nos Torneios Ativos ({ongoingMatchesItems.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {ongoingMatchesItems.slice(0, 18).map((item, idx) => (
                      <div
                        key={`${item.key}-${idx}`}
                        className="p-3.5 rounded-[3px] bg-[#120e17] border border-[#c8a252]/25 hover:border-[#c8a252]/50 flex flex-col justify-between gap-2.5 transition"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-cinzel font-bold text-[#e8c367] truncate flex items-center gap-1">
                            {item.tournament.isOfficial && <Crown size={10} />}
                            {item.tournament.name}
                          </span>
                          <span className="font-mono text-[#a89b85] shrink-0">R{item.match.round}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-semibold text-[#f5ecda] flex items-center justify-between gap-2">
                          <span className="truncate">{item.match.player1?.name}</span>
                          <span className="text-[#e8c367] font-mono text-xs shrink-0">
                            {item.match.score1 ?? 0} x {item.match.score2 ?? 0}
                          </span>
                          <span className="truncate text-right">{item.match.player2?.name}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#c8a252]/15">
                          <button
                            type="button"
                            onClick={() => onOpenTournament(item.tournament, 'bracket')}
                            className="text-[11px] text-[#e8c367] hover:text-[#fff1c2] font-cinzel font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Ver Tabela
                          </button>
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            <button
                              type="button"
                              onClick={() => onWatchLiveMatch(item.tournament, item.match, 'spectator')}
                              className="px-2.5 py-1 rounded-[2px] bg-[#1c1624] hover:bg-[#2a1f36] border border-[#c8a252]/30 text-[#f5ecda] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye size={12} className="text-[#e8c367]" /> Sala
                            </button>
                            {canManageTournaments && (
                              <button
                                type="button"
                                onClick={() => onWatchLiveMatch(item.tournament, item.match, 'admin')}
                                className="px-2.5 py-1 rounded-[2px] bg-[#171c26] hover:bg-[#222938] border border-[#cbd5e1]/35 text-[#e2e8f0] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Gavel size={12} /> Arbitrar
                              </button>
                            )}
                            {item.tournament.format !== 'single_elimination' && canUnscheduleHubItem(item) && (
                              confirmCancelHubKey === item.key ? (
                                <div className="flex items-center gap-1 bg-[#2b1016] border border-[#e04856]/60 rounded-[2px] px-1 py-0.5">
                                  <button
                                    type="button"
                                    disabled={cancellingHubKey === item.key}
                                    onClick={() => handleCancelHubMatch(item)}
                                    className="px-1.5 py-0.5 rounded-[2px] bg-[#7c1d28] hover:bg-[#962230] disabled:opacity-60 text-white font-bold text-[10px] cursor-pointer"
                                  >
                                    {cancellingHubKey === item.key ? '...' : 'Confirmar?'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cancellingHubKey === item.key}
                                    onClick={() => setConfirmCancelHubKey(null)}
                                    className="p-0.5 rounded-[2px] bg-[#1a1522] hover:bg-[#261f31] text-[#d5c8b0] cursor-pointer"
                                    title="Cancelar"
                                  >
                                    <X size={11} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelHubKey(item.key)}
                                  className="px-2 py-1 rounded-[2px] bg-[#241016] hover:bg-[#3b1620] border border-[#c83e4d]/35 text-[#f2a7b0] hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                  title="Desmarcar e remover esta partida agendada"
                                >
                                  <Trash2 size={11} /> Desmarcar
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: GERENCIAR JUÍZES OFICIAIS (ADMIN ONLY) */}
          {hubTab === 'judges' && isAdmin && (
            <div className="space-y-6">
              <div className="bg-gradient-to-r from-[#1a1622] via-[#120e17] to-[#1e1710] border border-[#c8a252]/40 rounded-[3px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-[3px] bg-[#241c13] border border-[#c8a252]/50 text-[#e8c367] flex items-center justify-center shrink-0">
                    <Gavel size={22} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-cinzel font-bold text-[#f5ecda]">
                      Equipe de Juízes Oficiais de Campeonatos
                    </h3>
                    <p className="text-xs text-[#c8bba4] mt-0.5 leading-relaxed max-w-2xl font-lore">
                      Todos os Juízes cadastrados aqui conseguem <b>ver, abrir e administrar TODOS os torneios e ligas</b> (oficiais e comunitários), lançar resultados, aplicar W.O., gerenciar rodadas e controlar transmissões ao vivo. Somente sua conta (<span className="font-mono text-[#f3d997]">{OFFICIAL_ADMIN_EMAIL}</span>) pode criar ou marcar campeonatos como Oficiais.
                    </p>
                  </div>
                </div>
              </div>

              {judgeFeedback && (
                <div
                  className={`p-3.5 rounded-[3px] border text-xs font-bold flex items-center gap-2 ${
                    judgeFeedback.type === 'ok'
                      ? 'bg-[#12261e] border-[#4ade80]/45 text-[#86efac]'
                      : 'bg-[#2b1016] border-[#e04856]/50 text-[#f5b4bc]'
                  }`}
                >
                  {judgeFeedback.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{judgeFeedback.text}</span>
                </div>
              )}

              {/* Form Adicionar Juiz */}
              <form
                onSubmit={handleSaveJudge}
                className="bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c8a252]/20 pb-3">
                  <h4 className="text-sm font-cinzel font-bold text-[#f5ecda] flex items-center gap-2">
                    <UserPlus size={16} className="text-[#e8c367]" />
                    <span>Autorizar Novo Juiz</span>
                  </h4>
                  <div className="flex bg-[#0b090e] p-1 rounded-[2px] border border-[#c8a252]/25">
                    <button
                      type="button"
                      onClick={() => setJudgeFormMode('existing')}
                      className={`px-3 py-1.5 rounded-[2px] text-xs font-cinzel font-bold uppercase tracking-wider transition cursor-pointer ${
                        judgeFormMode === 'existing'
                          ? 'bg-[#2a2013] text-[#f3d997] border border-[#c8a252]/50'
                          : 'text-[#a89b85] hover:text-[#f5ecda]'
                      }`}
                    >
                      Escolher Usuário do Site
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setJudgeFormMode('new');
                        setSelectedExistingUid('');
                      }}
                      className={`px-3 py-1.5 rounded-[2px] text-xs font-cinzel font-bold uppercase tracking-wider transition cursor-pointer ${
                        judgeFormMode === 'new'
                          ? 'bg-[#2a2013] text-[#f3d997] border border-[#c8a252]/50'
                          : 'text-[#a89b85] hover:text-[#f5ecda]'
                      }`}
                    >
                      Criar Nova Conta de Juiz
                    </button>
                  </div>
                </div>

                {judgeFormMode === 'existing' && (
                  <div className="space-y-2 bg-[#0b090e] border border-[#c8a252]/20 rounded-[2px] p-3">
                    <div className="relative">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a89b85]" />
                      <input
                        type="text"
                        value={judgeSearch}
                        onChange={(e) => setJudgeSearch(e.target.value)}
                        placeholder="Pesquisar conta cadastrada por nome ou e-mail..."
                        className="w-full bg-[#120e17] border border-[#c8a252]/30 rounded-[2px] pl-9 pr-3 py-2 text-xs text-[#f5ecda] placeholder-[#7e7262] outline-none focus:border-[#e8c367]"
                      />
                    </div>
                    <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {filteredSiteUsers.slice(0, 20).map((u, idx) => {
                        const isSelected = selectedExistingUid === u.uid;
                        return (
                          <button
                            key={u.uid || u.email || `site-user-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedExistingUid(u.uid);
                              setJudgeEmail(u.email || '');
                              setJudgeName(u.displayName || '');
                            }}
                            className={`p-2 rounded-[2px] border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                              isSelected
                                ? 'bg-[#241c13] border-[#e8c367] text-[#f5ecda]'
                                : 'bg-[#120e17] border-[#c8a252]/20 text-[#d5c8b0] hover:border-[#c8a252]/45'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{u.displayName}</div>
                              <div className="text-[10px] font-mono text-[#a89b85] truncate">{u.email}</div>
                            </div>
                            {isSelected && <UserCheck size={14} className="text-[#e8c367] shrink-0" />}
                          </button>
                        );
                      })}
                      {filteredSiteUsers.length === 0 && (
                        <div className="col-span-full text-center text-[11px] text-[#8d806c] py-3">
                          Nenhum usuário encontrado. Você também pode digitar o e-mail diretamente abaixo.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[11px] font-cinzel font-bold text-[#d5c8b0] block mb-1">Nome do Juiz</label>
                    <input
                      type="text"
                      value={judgeName}
                      onChange={(e) => setJudgeName(e.target.value)}
                      placeholder="Ex: Lucas Juiz"
                      className="w-full bg-[#0b090e] border border-[#c8a252]/30 rounded-[2px] px-3 py-2 text-xs text-[#f5ecda] outline-none focus:border-[#e8c367]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-cinzel font-bold text-[#d5c8b0] flex items-center gap-1 mb-1">
                      <Mail size={12} className="text-[#e8c367]" /> E-mail da Conta *
                    </label>
                    <input
                      type="email"
                      required
                      value={judgeEmail}
                      onChange={(e) => setJudgeEmail(e.target.value)}
                      placeholder="juiz@email.com"
                      className="w-full bg-[#0b090e] border border-[#c8a252]/30 rounded-[2px] px-3 py-2 text-xs text-[#f5ecda] font-mono outline-none focus:border-[#e8c367]"
                    />
                  </div>
                  {judgeFormMode === 'new' && (
                    <div>
                      <label className="text-[11px] font-cinzel font-bold text-[#86efac] flex items-center gap-1 mb-1">
                        <KeyRound size={12} /> Senha (mín. 6)
                      </label>
                      <input
                        type="password"
                        value={judgePassword}
                        onChange={(e) => setJudgePassword(e.target.value)}
                        placeholder="Crie uma senha..."
                        className="w-full bg-[#0b090e] border border-[#4ade80]/40 rounded-[2px] px-3 py-2 text-xs text-[#f5ecda] font-mono outline-none focus:border-[#86efac]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-[11px] font-cinzel font-bold text-[#d5c8b0] block mb-1">Cargo / Título</label>
                    <input
                      type="text"
                      value={judgeRoleTitle}
                      onChange={(e) => setJudgeRoleTitle(e.target.value)}
                      placeholder="Ex: Juiz Oficial / Juiz Chefe"
                      className="w-full bg-[#0b090e] border border-[#c8a252]/30 rounded-[2px] px-3 py-2 text-xs text-[#f5ecda] outline-none focus:border-[#e8c367]"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingJudge}
                    className="ld-forged-cta px-5 py-2.5 rounded-[2px] font-cinzel font-black text-xs uppercase tracking-wider shadow-lg transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Gavel size={14} />
                    <span>{savingJudge ? 'Salvando...' : 'Autorizar Juiz Oficial'}</span>
                  </button>
                </div>
              </form>

              {/* Lista de Juízes Ativos */}
              <div className="bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-5 space-y-3">
                <h4 className="text-sm font-cinzel font-bold text-[#f5ecda] flex items-center gap-2 border-b border-[#c8a252]/20 pb-3">
                  <ShieldCheck size={16} className="text-[#e8c367]" />
                  <span>Juízes Oficiais Autorizados ({judges.length})</span>
                </h4>

                {judges.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#a89b85] font-lore">
                    Nenhum juiz adicionado ainda. Use o formulário acima para liberar acesso de juiz a qualquer conta!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {judges.map((j, idx) => (
                      <div
                        key={j.email || j.uid || `judge-${idx}`}
                        className="p-4 rounded-[2px] bg-[#0b090e] border border-[#c8a252]/25 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-cinzel font-bold text-[#f5ecda] truncate">{j.displayName}</span>
                            <span className="px-2 py-0.5 rounded-[2px] bg-[#241c13] border border-[#c8a252]/40 text-[#f3d997] text-[10px] font-cinzel font-bold uppercase">
                              {j.roleTitle || 'Juiz Oficial'}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-[#a89b85] truncate mt-0.5">{j.email}</div>
                        </div>

                        {confirmRemoveJudgeEmail === j.email ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={savingJudge}
                              onClick={() => handleRemoveJudge(j.email, j.uid)}
                              className="px-2.5 py-1 rounded-[2px] bg-[#7c1d28] text-white text-[10px] font-cinzel font-bold uppercase cursor-pointer"
                            >
                              Remover
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveJudgeEmail(null)}
                              className="px-2 py-1 rounded-[2px] bg-[#1a1522] border border-[#c8a252]/25 text-[#d5c8b0] text-[10px] font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveJudgeEmail(j.email)}
                            className="p-2 rounded-[2px] bg-[#241016] hover:bg-[#3b1620] border border-[#c83e4d]/35 text-[#f2a7b0] hover:text-white transition shrink-0 cursor-pointer"
                            title="Remover acesso de juiz"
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
          )}
        </div>
      </div>
    </div>
  );
};
