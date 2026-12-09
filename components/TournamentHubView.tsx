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
  Lock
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
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar torneio, liga ou jogador..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* Security Notice for Non-Admins */}
              {!isAdmin && (
                <div className="px-4 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
                  <Lock size={13} className="text-amber-400 shrink-0" />
                  <span>
                    {isJudge
                      ? 'Como Juiz Oficial, você pode abrir e administrar todos os campeonatos abaixo (oficiais e comunitários). Apenas a conta do Administrador Oficial pode criar novos torneios com o Selo Oficial.'
                      : 'Torneios Oficiais Light Dark TCG são criados exclusivamente pela administração oficial. Qualquer jogador logado pode acompanhar pontuações, participar de ligas abertas ou criar torneios comunitários.'}
                  </span>
                </div>
              )}

              {/* Tournament Cards Grid */}
              {loadingTournaments ? (
                <div className="py-16 text-center text-slate-400 text-sm">
                  Carregando torneios e ligas em tempo real...
                </div>
              ) : filteredTournaments.length === 0 ? (
                <div className="py-16 px-4 text-center bg-[#0c0918] border border-slate-800 rounded-2xl space-y-3">
                  <Trophy size={36} className="mx-auto text-slate-600" />
                  <h3 className="text-base font-bold text-white">
                    Nenhum torneio encontrado neste filtro
                  </h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Experimente mudar o filtro acima para ver campeonatos finalizados ou crie um novo campeonato agora mesmo.
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    {statusFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                      >
                        Ver Todos ({counts.all})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCreateClick(isAdmin)}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-black text-white cursor-pointer"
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
                        className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition ${
                          t.isOfficial
                            ? 'bg-gradient-to-br from-amber-950/30 via-[#100b1e] to-[#080612] border-amber-500/50 hover:border-amber-400 shadow-lg shadow-amber-950/20'
                            : 'bg-[#0e0a1a] border-purple-500/25 hover:border-purple-400/60'
                        }`}
                      >
                        {/* Card Top */}
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {t.isOfficial ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                                  <Crown size={11} className="fill-slate-950" /> Oficial
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-bold text-[10px] uppercase">
                                  Comunitário
                                </span>
                              )}

                              {t.status === 'in_progress' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-black text-[10px] uppercase">
                                  Em Andamento
                                </span>
                              )}
                              {t.status === 'draft' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 font-black text-[10px] uppercase">
                                  Inscrições Abertas
                                </span>
                              )}
                              {t.status === 'completed' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-400 font-bold text-[10px] uppercase">
                                  Finalizado
                                </span>
                              )}

                              {liveMatchesCount > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px] uppercase flex items-center gap-1 animate-pulse">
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
                                      className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-black cursor-pointer"
                                    >
                                      {deletingId === t.id ? '...' : 'Confirmar'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold cursor-pointer"
                                    >
                                      Não
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(t.id)}
                                    className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-red-950 text-slate-500 hover:text-red-400 transition cursor-pointer"
                                    title="Excluir campeonato"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div>
                            <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                              {t.name || 'Campeonato Light Dark TCG'}
                            </h3>
                            <div className="flex items-center gap-2.5 text-[11px] text-slate-400 mt-1 flex-wrap">
                              <span className="text-purple-300 font-bold">
                                {FORMAT_LABELS[t.format] || t.format}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Users size={12} className="text-cyan-400" />
                                <b className="text-white">{(t.participants || []).length}</b> jogadores
                              </span>
                              {totalMatches > 0 && (
                                <>
                                  <span>•</span>
                                  <span>
                                    <b className="text-white">{completedMatches}/{totalMatches}</b> partidas
                                  </span>
                                </>
                              )}
                              {(t.startDate || t.endDate) && (
                                <>
                                  <span>•</span>
                                  <span className="flex items-center gap-1 font-mono text-[10px]">
                                    <Calendar size={11} className="text-amber-400" />
                                    {formatDateBr(t.startDate)}
                                    {t.endDate ? ` → ${formatDateBr(t.endDate)}` : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {t.prizes?.top1 && (
                            <div className="px-3 py-1.5 rounded-xl bg-amber-950/35 border border-amber-500/30 text-[11px] text-amber-200 flex items-center gap-1.5">
                              <Trophy size={12} className="text-amber-400 shrink-0" />
                              <span className="truncate">
                                <b>Prêmio 1º Lugar:</b> {t.prizes.top1}
                              </span>
                            </div>
                          )}

                          {/* Live Standings / Pontuações Preview */}
                          <div className="rounded-xl bg-black/45 border border-slate-800/90 p-3 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-400">
                              <span className="flex items-center gap-1">
                                <Flame size={11} className="text-amber-400" />
                                {t.status === 'completed' ? 'Pódio Final' : 'Líderes & Pontuações'}
                              </span>
                              <span>{isLeague ? 'PDL' : 'Pontos'}</span>
                            </div>

                            {topPlayers.length === 0 ? (
                              <p className="text-[11px] text-slate-500 italic py-1">
                                Nenhum jogador inscrito ainda. Seja o primeiro a entrar!
                              </p>
                            ) : (
                              <div className="space-y-1">
                                {topPlayers.map((p, idx) => (
                                  <div
                                    key={`${t.id || tIdx}-top-${p.id || p.name || 'player'}-${idx}`}
                                    className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-slate-900/60"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                          idx === 0
                                            ? 'bg-amber-500 text-slate-950'
                                            : idx === 1
                                            ? 'bg-slate-300 text-slate-950'
                                            : 'bg-amber-800 text-amber-100'
                                        }`}
                                      >
                                        {idx + 1}
                                      </span>
                                      <span className="font-bold text-white truncate">{p.name}</span>
                                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                        ({p.wins}V-{p.losses}D{p.ties ? `-${p.ties}E` : ''})
                                      </span>
                                    </div>
                                    <span className="font-mono font-black text-amber-300 shrink-0">
                                      {p.points} {isLeague ? 'PDL' : 'pts'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <span className="text-[10px] text-slate-500 truncate">
                            Org: <b className="text-slate-300">{t.creatorName || 'Organizador'}</b>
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
                                className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition cursor-pointer"
                              >
                                <ShieldCheck size={14} />
                                <span>Gerenciar Campeonato</span>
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
                                className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-black text-xs flex items-center gap-1.5 shadow transition cursor-pointer"
                              >
                                <span>
                                  {t.status === 'draft'
                                    ? 'Ver & Inscrever-se'
                                    : 'Ver Tabela & Pontuações'}
                                </span>
                                <ChevronRight size={14} />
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
                    <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                    <h3 className="text-base sm:text-lg font-black text-white">
                      Transmissões Ao Vivo Agora ({liveNowItems.length})
                    </h3>
                  </div>
                  <span className="text-xs text-slate-400">
                    Atualização em tempo real de todos os torneios e ligas
                  </span>
                </div>

                {liveNowItems.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#0c0918] border border-slate-800 text-center space-y-3">
                    <Tv size={34} className="mx-auto text-slate-600" />
                    <h4 className="text-sm font-bold text-white">
                      Nenhuma câmera ou transmissão marcada como Ao Vivo no momento
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Assim que um juiz ou jogador iniciar uma sala de duelo ao vivo em qualquer torneio, ela aparecerá automaticamente aqui!
                    </p>
                    {onOpenBroadcastSandbox && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={onOpenBroadcastSandbox}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#8f6a24] to-[#c89a3a] hover:from-[#a67b2a] hover:to-[#ddb04b] text-[#140e06] font-black text-xs uppercase tracking-wider shadow-lg transition cursor-pointer"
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
                          className="rounded-2xl bg-gradient-to-br from-red-950/45 via-[#130a1e] to-[#080612] border-2 border-red-500/60 p-4 space-y-3 shadow-xl"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase flex items-center gap-1 shrink-0">
                                <Radio size={10} /> AO VIVO
                              </span>
                              {item.tournament.isOfficial && (
                                <Crown size={13} className="text-amber-400 fill-amber-400 shrink-0" />
                              )}
                              <span className="text-xs font-bold text-amber-200 truncate">
                                {item.tournament.name}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              Rodada {item.match.round}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3 bg-black/55 border border-purple-500/30 rounded-xl px-3.5 py-3">
                            <div className="min-w-0 flex-1">
                              <div className="font-black text-sm text-white truncate">{p1Name}</div>
                              {item.room && (
                                <div className="text-[11px] font-mono text-rose-300">
                                  ❤️ {item.room.p1Life} Vida
                                </div>
                              )}
                            </div>

                            <div className="px-3 py-1 rounded-xl bg-slate-950 border border-amber-500/45 font-mono font-black text-lg text-amber-400 shrink-0">
                              {s1} <span className="text-xs text-slate-500">x</span> {s2}
                            </div>

                            <div className="min-w-0 flex-1 text-right">
                              <div className="font-black text-sm text-white truncate">{p2Name}</div>
                              {item.room && (
                                <div className="text-[11px] font-mono text-rose-300">
                                  ❤️ {item.room.p2Life} Vida
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 flex-wrap">
                            <div className="truncate">
                              {item.room?.spotlightCardName ? (
                                <span>
                                  ✨ Em destaque: <b className="text-amber-300">{item.room.spotlightCardName}</b>
                                </span>
                              ) : refereeName ? (
                                <span>⚖️ Juiz: <b className="text-cyan-300">{refereeName}</b></span>
                              ) : (
                                <span>📷 Transmissão & Marcadores em Tempo Real</span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                              <button
                                type="button"
                                onClick={() => onWatchLiveMatch(item.tournament, item.match, 'spectator')}
                                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
                              >
                                <Eye size={14} />
                                <span>Assistir Ao Vivo</span>
                              </button>

                              {canManageTournaments && (
                                <button
                                  type="button"
                                  onClick={() => onWatchLiveMatch(item.tournament, item.match, 'admin')}
                                  className="px-3 py-2 rounded-xl bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
                                  title="Entrar como Juiz / Controle de Estúdio"
                                >
                                  <Gavel size={13} />
                                  <span>Juiz</span>
                                </button>
                              )}

                              {canUnscheduleHubItem(item) && (
                                confirmCancelHubKey === item.key ? (
                                  <div className="flex items-center gap-1 bg-red-950/90 border border-red-400/70 rounded-xl p-1">
                                    <button
                                      type="button"
                                      disabled={cancellingHubKey === item.key}
                                      onClick={() => handleCancelHubMatch(item)}
                                      className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-black text-[11px] cursor-pointer"
                                    >
                                      {cancellingHubKey === item.key ? '...' : 'Confirmar?'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={cancellingHubKey === item.key}
                                      onClick={() => setConfirmCancelHubKey(null)}
                                      className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                      title="Cancelar"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelHubKey(item.key)}
                                    className="px-2.5 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/80 border border-red-500/40 text-red-300 hover:text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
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
                <div className="space-y-3 pt-2 border-t border-slate-800/80">
                  <h3 className="text-sm sm:text-base font-black text-cyan-300 flex items-center gap-2">
                    <Sparkles size={16} />
                    <span>Partidas Em Andamento nos Torneios Ativos ({ongoingMatchesItems.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {ongoingMatchesItems.slice(0, 18).map((item, idx) => (
                      <div
                        key={`${item.key}-${idx}`}
                        className="p-3.5 rounded-xl bg-[#0e0a1a] border border-purple-500/25 flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-bold text-amber-300 truncate flex items-center gap-1">
                            {item.tournament.isOfficial && <Crown size={10} />}
                            {item.tournament.name}
                          </span>
                          <span className="font-mono text-slate-400 shrink-0">R{item.match.round}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-white flex items-center justify-between gap-2">
                          <span className="truncate">{item.match.player1?.name}</span>
                          <span className="text-amber-400 font-mono text-xs shrink-0">
                            {item.match.score1 ?? 0} x {item.match.score2 ?? 0}
                          </span>
                          <span className="truncate text-right">{item.match.player2?.name}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                          <button
                            type="button"
                            onClick={() => onOpenTournament(item.tournament, 'bracket')}
                            className="text-[11px] text-purple-300 hover:text-white font-bold cursor-pointer"
                          >
                            Ver Tabela
                          </button>
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            <button
                              type="button"
                              onClick={() => onWatchLiveMatch(item.tournament, item.match, 'spectator')}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye size={12} /> Sala
                            </button>
                            {canManageTournaments && (
                              <button
                                type="button"
                                onClick={() => onWatchLiveMatch(item.tournament, item.match, 'admin')}
                                className="px-2.5 py-1 rounded-lg bg-cyan-900/70 hover:bg-cyan-700 text-cyan-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Gavel size={12} /> Arbitrar
                              </button>
                            )}
                            {item.tournament.format !== 'single_elimination' && canUnscheduleHubItem(item) && (
                              confirmCancelHubKey === item.key ? (
                                <div className="flex items-center gap-1 bg-red-950/90 border border-red-400/70 rounded-lg px-1 py-0.5">
                                  <button
                                    type="button"
                                    disabled={cancellingHubKey === item.key}
                                    onClick={() => handleCancelHubMatch(item)}
                                    className="px-1.5 py-0.5 rounded bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-black text-[10px] cursor-pointer"
                                  >
                                    {cancellingHubKey === item.key ? '...' : 'Confirmar?'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cancellingHubKey === item.key}
                                    onClick={() => setConfirmCancelHubKey(null)}
                                    className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    title="Cancelar"
                                  >
                                    <X size={11} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelHubKey(item.key)}
                                  className="px-2 py-1 rounded-lg bg-red-950/60 hover:bg-red-900/80 border border-red-500/35 text-red-300 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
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
              <div className="bg-gradient-to-r from-cyan-950/60 via-[#0f0a1f] to-amber-950/40 border border-cyan-500/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 flex items-center justify-center shrink-0">
                    <Gavel size={22} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      Equipe de Juízes Oficiais de Campeonatos
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed max-w-2xl">
                      Todos os Juízes cadastrados aqui conseguem <b>ver, abrir e administrar TODOS os torneios e ligas</b> (oficiais e comunitários), lançar resultados, aplicar W.O., gerenciar rodadas e controlar transmissões ao vivo. Somente sua conta (<span className="font-mono text-amber-300">{OFFICIAL_ADMIN_EMAIL}</span>) pode criar ou marcar campeonatos como Oficiais.
                    </p>
                  </div>
                </div>
              </div>

              {judgeFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                    judgeFeedback.type === 'ok'
                      ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                      : 'bg-red-950/60 border-red-500/50 text-red-300'
                  }`}
                >
                  {judgeFeedback.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{judgeFeedback.text}</span>
                </div>
              )}

              {/* Form Adicionar Juiz */}
              <form
                onSubmit={handleSaveJudge}
                className="bg-[#0e0a1a] border border-slate-800 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <h4 className="text-sm font-black text-white flex items-center gap-2">
                    <UserPlus size={16} className="text-cyan-400" />
                    <span>Autorizar Novo Juiz</span>
                  </h4>
                  <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setJudgeFormMode('existing')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        judgeFormMode === 'existing'
                          ? 'bg-cyan-600 text-white'
                          : 'text-slate-400 hover:text-white'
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        judgeFormMode === 'new'
                          ? 'bg-purple-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Criar Nova Conta de Juiz
                    </button>
                  </div>
                </div>

                {judgeFormMode === 'existing' && (
                  <div className="space-y-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                    <div className="relative">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={judgeSearch}
                        onChange={(e) => setJudgeSearch(e.target.value)}
                        placeholder="Pesquisar conta cadastrada por nome ou e-mail..."
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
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
                            className={`p-2 rounded-lg border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                              isSelected
                                ? 'bg-cyan-950/70 border-cyan-400 text-white'
                                : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{u.displayName}</div>
                              <div className="text-[10px] font-mono text-slate-400 truncate">{u.email}</div>
                            </div>
                            {isSelected && <UserCheck size={14} className="text-cyan-400 shrink-0" />}
                          </button>
                        );
                      })}
                      {filteredSiteUsers.length === 0 && (
                        <div className="col-span-full text-center text-[11px] text-slate-500 py-3">
                          Nenhum usuário encontrado. Você também pode digitar o e-mail diretamente abaixo.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">Nome do Juiz</label>
                    <input
                      type="text"
                      value={judgeName}
                      onChange={(e) => setJudgeName(e.target.value)}
                      placeholder="Ex: Lucas Juiz"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1 mb-1">
                      <Mail size={12} className="text-cyan-400" /> E-mail da Conta *
                    </label>
                    <input
                      type="email"
                      required
                      value={judgeEmail}
                      onChange={(e) => setJudgeEmail(e.target.value)}
                      placeholder="juiz@email.com"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-cyan-500"
                    />
                  </div>
                  {judgeFormMode === 'new' && (
                    <div>
                      <label className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 mb-1">
                        <KeyRound size={12} /> Senha (mín. 6)
                      </label>
                      <input
                        type="password"
                        value={judgePassword}
                        onChange={(e) => setJudgePassword(e.target.value)}
                        placeholder="Crie uma senha..."
                        className="w-full bg-slate-950 border border-emerald-600/50 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-400"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">Cargo / Título</label>
                    <input
                      type="text"
                      value={judgeRoleTitle}
                      onChange={(e) => setJudgeRoleTitle(e.target.value)}
                      placeholder="Ex: Juiz Oficial / Juiz Chefe"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingJudge}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-black text-xs uppercase tracking-wider shadow-lg transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Gavel size={14} />
                    <span>{savingJudge ? 'Salvando...' : 'Autorizar Juiz Oficial'}</span>
                  </button>
                </div>
              </form>

              {/* Lista de Juízes Ativos */}
              <div className="bg-[#0e0a1a] border border-slate-800 rounded-2xl p-5 space-y-3">
                <h4 className="text-sm font-black text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                  <ShieldCheck size={16} className="text-emerald-400" />
                  <span>Juízes Oficiais Autorizados ({judges.length})</span>
                </h4>

                {judges.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Nenhum juiz adicionado ainda. Use o formulário acima para liberar acesso de juiz a qualquer conta!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {judges.map((j, idx) => (
                      <div
                        key={j.email || j.uid || `judge-${idx}`}
                        className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-black text-white truncate">{j.displayName}</span>
                            <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-black uppercase">
                              {j.roleTitle || 'Juiz Oficial'}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-400 truncate mt-0.5">{j.email}</div>
                        </div>

                        {confirmRemoveJudgeEmail === j.email ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={savingJudge}
                              onClick={() => handleRemoveJudge(j.email, j.uid)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black cursor-pointer"
                            >
                              Remover
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveJudgeEmail(null)}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveJudgeEmail(j.email)}
                            className="p-2 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300 hover:text-white transition shrink-0 cursor-pointer"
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
