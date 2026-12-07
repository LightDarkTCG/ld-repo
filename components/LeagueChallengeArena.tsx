import React, { useState, useMemo } from 'react';
import {
  Swords,
  Radio,
  Check,
  X,
  UserCheck,
  Users,
  Clock,
  Send,
  Gavel,
  Sparkles,
  Flame,
  LogIn,
  AlertCircle,
  CheckCircle2,
  ShieldCheck
} from 'lucide-react';
import {
  Participant,
  LeagueDuelRequest,
  Match,
  calculateDynamicLeagueDelta,
  toggleParticipantAvailabilityInLeague,
  sendLeagueDuelRequest,
  respondLeagueDuelRequest
} from '../tournamentService';

interface LeagueChallengeArenaProps {
  tournamentId: string;
  tournamentStatus: 'draft' | 'in_progress' | 'completed';
  participants: Participant[];
  leagueDuelRequests: LeagueDuelRequest[];
  matches: Match[];
  myLinkedParticipant: Participant | null | undefined;
  currentUser: { uid: string; displayName?: string | null; email?: string | null } | null;
  canConfigure: boolean;
  leagueInitialPoints: number;
  leagueKFactor: number;
  leagueWinBonusPoints: number;
  allowNoJudgeMatches?: boolean;
  onJoinAsCurrentUser: () => void;
  onOpenAuth?: () => void;
  onOpenMatchBroadcast?: (match: Match) => void;
  onSyncLocalState: (updates: {
    participants?: Participant[];
    matches?: Match[];
    leagueDuelRequests?: LeagueDuelRequest[];
  }) => void;
}

export const LeagueChallengeArena: React.FC<LeagueChallengeArenaProps> = ({
  tournamentId,
  tournamentStatus,
  participants,
  leagueDuelRequests,
  matches,
  myLinkedParticipant,
  currentUser,
  canConfigure,
  leagueInitialPoints,
  leagueKFactor,
  leagueWinBonusPoints,
  allowNoJudgeMatches = true,
  onJoinAsCurrentUser,
  onOpenAuth,
  onOpenMatchBroadcast,
  onSyncLocalState
}) => {
  const [availabilityNote, setAvailabilityNote] = useState(
    myLinkedParticipant?.availabilityNote || ''
  );
  const [challengeMessage, setChallengeMessage] = useState('');
  const [proposeNoJudge, setProposeNoJudge] = useState(false);
  const [challengingTargetId, setChallengingTargetId] = useState<string | null>(null);
  const [showAllPlayers, setShowAllPlayers] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isCompleted = tournamentStatus === 'completed';

  const pendingRequests = useMemo(
    () => (leagueDuelRequests || []).filter((r) => r.status === 'pending'),
    [leagueDuelRequests]
  );

  // Solicitações recebidas pelo jogador logado
  const incomingRequests = useMemo(() => {
    if (!myLinkedParticipant) return [];
    return pendingRequests.filter((r) => r.targetId === myLinkedParticipant.id);
  }, [pendingRequests, myLinkedParticipant]);

  // Solicitações enviadas pelo jogador logado
  const outgoingRequests = useMemo(() => {
    if (!myLinkedParticipant) return [];
    return pendingRequests.filter((r) => r.challengerId === myLinkedParticipant.id);
  }, [pendingRequests, myLinkedParticipant]);

  // Outras solicitações pendentes visíveis para Juízes / Admin
  const otherPendingRequests = useMemo(() => {
    if (!canConfigure) return [];
    return pendingRequests.filter(
      (r) =>
        !myLinkedParticipant ||
        (r.targetId !== myLinkedParticipant.id && r.challengerId !== myLinkedParticipant.id)
    );
  }, [pendingRequests, myLinkedParticipant, canConfigure]);

  // IDs de jogadores que já estão em uma partida ativa no momento
  const busyParticipantIds = useMemo(() => {
    const set = new Set<string>();
    (matches || []).forEach((m) => {
      if (m.status !== 'completed' && !m.isBye) {
        if (m.player1?.id) set.add(m.player1.id);
        if (m.player2?.id) set.add(m.player2.id);
      }
    });
    return set;
  }, [matches]);

  // Jogadores livres agora (excluindo o próprio usuário na lista de oponentes)
  const availableOpponents = useMemo(() => {
    return participants
      .filter(
        (p) =>
          p.isAvailableForDuel &&
          (!myLinkedParticipant || p.id !== myLinkedParticipant.id)
      )
      .sort((a, b) => (b.availableSinceMs || 0) - (a.availableSinceMs || 0));
  }, [participants, myLinkedParticipant]);

  const otherOpponents = useMemo(() => {
    return participants
      .filter(
        (p) =>
          !p.isAvailableForDuel &&
          (!myLinkedParticipant || p.id !== myLinkedParticipant.id)
      )
      .sort((a, b) => b.points - a.points);
  }, [participants, myLinkedParticipant]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleToggleAvailability = async () => {
    if (!myLinkedParticipant || isCompleted) return;
    const nextState = !myLinkedParticipant.isAvailableForDuel;
    setBusyAction('toggle_availability');
    try {
      const updated = await toggleParticipantAvailabilityInLeague(
        tournamentId,
        myLinkedParticipant.id,
        nextState,
        nextState ? availabilityNote : ''
      );
      onSyncLocalState({ participants: updated });
      showToast(
        'ok',
        nextState
          ? 'Você agora está LIVRE para duelar! Outros jogadores podem te desafiar.'
          : 'Seu status foi alterado para ocupado.'
      );
    } catch (err: any) {
      showToast('err', err.message || 'Erro ao atualizar disponibilidade.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendChallenge = async (target: Participant) => {
    if (!myLinkedParticipant || isCompleted) return;
    setBusyAction(`send_${target.id}`);
    try {
      const updatedRequests = await sendLeagueDuelRequest(
        tournamentId,
        myLinkedParticipant,
        target,
        challengeMessage,
        { proposeNoJudge: Boolean(allowNoJudgeMatches && proposeNoJudge) }
      );
      onSyncLocalState({ leagueDuelRequests: updatedRequests });
      setChallengeMessage('');
      setProposeNoJudge(false);
      setChallengingTargetId(null);
      showToast(
        'ok',
        allowNoJudgeMatches && proposeNoJudge
          ? `Desafio Sem Juiz enviado para ${target.name}! Se ambos aceitarem, a partida fica salva para aprovação.`
          : `Solicitação de duelo enviada para ${target.name}! Aguarde ele aceitar.`
      );
    } catch (err: any) {
      showToast('err', err.message || 'Não foi possível enviar a solicitação de duelo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRespondRequest = async (
    req: LeagueDuelRequest,
    action: 'accept' | 'decline' | 'cancel',
    acceptNoJudge?: boolean
  ) => {
    setBusyAction(`${action}_${req.id}`);
    try {
      const res = await respondLeagueDuelRequest(tournamentId, req.id, action, {
        refereeName: canConfigure && currentUser?.displayName ? currentUser.displayName : undefined,
        acceptNoJudge: Boolean(allowNoJudgeMatches && acceptNoJudge)
      });
      onSyncLocalState({
        participants: res.participants,
        matches: res.matches,
        leagueDuelRequests: res.requests
      });
      if (action === 'accept' && res.createdMatch) {
        showToast(
          'ok',
          res.createdMatch.noJudgeMode
            ? `Duelo Sem Juiz aceito! ${req.challengerName} vs ${req.targetName} iniciado (prints e horários serão salvos p/ aprovação).`
            : `Duelo aceito! ${req.challengerName} vs ${req.targetName} iniciado na Liga!`
        );
      } else if (action === 'decline') {
        showToast('ok', `Solicitação de ${req.challengerName} recusada.`);
      } else {
        showToast('ok', `Solicitação para ${req.targetName} cancelada.`);
      }
    } catch (err: any) {
      showToast('err', err.message || 'Erro ao responder solicitação.');
    } finally {
      setBusyAction(null);
    }
  };

  const hasPendingWith = (otherId: string) =>
    Boolean(
      myLinkedParticipant &&
        pendingRequests.some(
          (r) =>
            (r.challengerId === myLinkedParticipant.id && r.targetId === otherId) ||
            (r.targetId === myLinkedParticipant.id && r.challengerId === otherId)
        )
    );

  return (
    <div className="bg-gradient-to-br from-[#130d24] via-[#0e1424] to-[#120b1f] border-2 border-cyan-500/45 rounded-2xl p-4 sm:p-5 space-y-5 shadow-2xl">
      {/* Header da Arena Livre */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
              <Radio size={11} className="animate-pulse" /> Sem Agenda Fixa
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[10px] font-bold uppercase">
              {participants.filter((p) => p.isAvailableForDuel).length} Livre(s) Agora
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-cinzel font-black text-white flex items-center gap-2 mt-1.5">
            <Swords size={19} className="text-amber-400" />
            <span>Arena Livre da Liga • Solicitar & Aceitar Duelos</span>
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            A Liga não possui partidas premeditadas nem agenda fixa. Marque-se como <b className="text-emerald-300">Livre para Duelar</b> ou envie uma <b className="text-amber-300">Solicitação de Duelo</b> para qualquer jogador disponível!
          </p>
        </div>

        {/* Meu Controle de Disponibilidade */}
        {!isCompleted && (
          <div className="shrink-0">
            {myLinkedParticipant ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {!myLinkedParticipant.isAvailableForDuel && (
                  <input
                    type="text"
                    value={availabilityNote}
                    onChange={(e) => setAvailabilityNote(e.target.value)}
                    placeholder="Recado opcional (ex: Online agora MD3)"
                    maxLength={80}
                    className="bg-black/60 border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-white outline-none w-full sm:w-56"
                  />
                )}
                <button
                  type="button"
                  disabled={busyAction === 'toggle_availability'}
                  onClick={handleToggleAvailability}
                  className={`px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
                    myLinkedParticipant.isAvailableForDuel
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/60'
                      : 'bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 text-white'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      myLinkedParticipant.isAvailableForDuel
                        ? 'bg-white animate-ping'
                        : 'bg-emerald-200'
                    }`}
                  />
                  <span>
                    {myLinkedParticipant.isAvailableForDuel
                      ? 'Estou Livre (Clique p/ Sair)'
                      : 'Ficar Livre para Duelar'}
                  </span>
                </button>
              </div>
            ) : currentUser ? (
              <button
                type="button"
                onClick={onJoinAsCurrentUser}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <UserCheck size={15} />
                <span>Entrar na Liga ({leagueInitialPoints} PDL)</span>
              </button>
            ) : (
              onOpenAuth && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <LogIn size={15} />
                  <span>Entrar p/ Solicitar Duelos</span>
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
              : 'bg-red-950/70 border-red-500/50 text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. SOLICITAÇÕES RECEBIDAS (PRIORIDADE MÁXIMA) */}
      {incomingRequests.length > 0 && (
        <div className="bg-gradient-to-r from-amber-950/60 via-[#22122b] to-rose-950/50 border-2 border-amber-400/70 rounded-2xl p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
              <Flame size={16} className="text-amber-400 animate-bounce" />
              <span>Desafios Recebidos ({incomingRequests.length})</span>
            </h4>
            <span className="text-[11px] text-amber-200">
              Aceite para iniciar a partida na hora!
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {incomingRequests.map((req) => {
              const challengerObj = participants.find((p) => p.id === req.challengerId);
              const myObj = myLinkedParticipant;
              const simWin =
                challengerObj && myObj
                  ? calculateDynamicLeagueDelta(
                      challengerObj.points,
                      myObj.points,
                      'p2_win',
                      leagueKFactor,
                      leagueWinBonusPoints
                    )
                  : null;
              const simLose =
                challengerObj && myObj
                  ? calculateDynamicLeagueDelta(
                      challengerObj.points,
                      myObj.points,
                      'p1_win',
                      leagueKFactor,
                      leagueWinBonusPoints
                    )
                  : null;

              return (
                <div
                  key={req.id}
                  className="bg-black/65 border border-amber-500/45 rounded-xl p-3.5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-sm text-white">
                        ⚔️ {req.challengerName} te desafiou!
                      </span>
                      {challengerObj && (
                        <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 font-mono text-[11px] font-black text-amber-300">
                          {challengerObj.points} PDL
                        </span>
                      )}
                    </div>
                    {req.proposeNoJudge && allowNoJudgeMatches && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/45 text-[10px] font-bold text-emerald-300">
                        <ShieldCheck size={11} />
                        <span>Propôs jogar Sem Juiz (salva p/ aprovação)</span>
                      </div>
                    )}
                    {req.message && (
                      <p className="text-xs text-slate-200 italic mt-1 bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-800">
                        “{req.message}”
                      </p>
                    )}
                    {simWin && simLose && (
                      <div className="flex items-center gap-2 text-[10px] font-mono mt-2 flex-wrap">
                        <span className="text-emerald-400 font-bold">
                          Se você vencer: +{simWin.delta2} PDL
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="text-rose-400 font-bold">
                          Se perder: {simLose.delta2} PDL
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {req.proposeNoJudge && allowNoJudgeMatches ? (
                      <>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleRespondRequest(req, 'accept', true)}
                          className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                        >
                          <ShieldCheck size={14} />
                          <span>Aceitar Sem Juiz</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleRespondRequest(req, 'accept', false)}
                          className="py-2 px-2.5 rounded-xl bg-amber-600/80 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                          title="Aceitar normalmente com juiz"
                        >
                          <Check size={13} /> Com Juiz
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleRespondRequest(req, 'accept', false)}
                        className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                      >
                        <Check size={14} />
                        <span>Aceitar Duelo Agora</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleRespondRequest(req, 'decline')}
                      className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-red-900/80 text-slate-300 hover:text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <X size={14} /> Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. SOLICITAÇÕES ENVIADAS (AGUARDANDO RESPOSTA) */}
      {outgoingRequests.length > 0 && (
        <div className="bg-purple-950/35 border border-purple-500/40 rounded-xl p-3.5 space-y-2">
          <span className="text-xs font-black text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={13} /> Suas Solicitações Enviadas (Aguardando Resposta)
          </span>
          <div className="flex flex-wrap gap-2">
            {outgoingRequests.map((req) => (
              <div
                key={req.id}
                className="flex items-center gap-2.5 bg-black/55 border border-purple-500/35 rounded-xl px-3 py-2 text-xs"
              >
                <span className="text-slate-200">
                  Aguardando <b className="text-white">{req.targetName}</b>
                  {req.proposeNoJudge && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-[10px] text-emerald-300 font-bold">
                      Sem Juiz
                    </span>
                  )}
                  {req.message ? <span className="text-slate-400"> — “{req.message}”</span> : null}
                </span>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleRespondRequest(req, 'cancel')}
                  className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-red-900 text-slate-300 hover:text-white text-[10px] font-bold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. JOGADORES LIVRES AGORA PARA DUELAR */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h4 className="text-xs sm:text-sm font-black text-emerald-300 uppercase tracking-wider flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Jogadores Livres para Duelar Agora ({availableOpponents.length})</span>
          </h4>

          {otherOpponents.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllPlayers((prev) => !prev)}
              className="text-xs font-bold text-cyan-300 hover:text-white underline flex items-center gap-1 cursor-pointer"
            >
              <Users size={13} />
              <span>
                {showAllPlayers
                  ? 'Ocultar jogadores fora da fila livre'
                  : `Ver todos os outros jogadores da Liga (${otherOpponents.length})`}
              </span>
            </button>
          )}
        </div>

        {availableOpponents.length === 0 ? (
          <div className="p-5 rounded-xl bg-black/40 border border-slate-800 text-center space-y-2">
            <p className="text-xs text-slate-300">
              Nenhum outro jogador está marcado como <b>Livre para Duelar</b> neste instante.
            </p>
            <p className="text-[11px] text-slate-400">
              Marque-se como <b>Livre para Duelar</b> acima para aparecer na fila, ou clique em{' '}
              <button
                type="button"
                onClick={() => setShowAllPlayers(true)}
                className="text-cyan-300 underline font-bold cursor-pointer"
              >
                ver todos os jogadores da Liga
              </button>{' '}
              para enviar uma solicitação direta!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {availableOpponents.map((opp) => {
              const alreadyPending = hasPendingWith(opp.id);
              const isBusyInMatch = busyParticipantIds.has(opp.id);
              const isExpanded = challengingTargetId === opp.id;
              const simIfIWin =
                myLinkedParticipant &&
                calculateDynamicLeagueDelta(
                  myLinkedParticipant.points,
                  opp.points,
                  'p1_win',
                  leagueKFactor,
                  leagueWinBonusPoints
                );

              return (
                <div
                  key={opp.id}
                  className="rounded-xl bg-gradient-to-br from-emerald-950/35 via-[#101625] to-[#0b0e18] border border-emerald-500/45 p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                          <span className="font-black text-sm text-white truncate">{opp.name}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {opp.wins}V - {opp.losses}D{opp.ties ? ` - ${opp.ties}E` : ''}
                          {isBusyInMatch && (
                            <span className="ml-2 text-amber-300 font-bold">• Em duelo</span>
                          )}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-black/60 border border-amber-500/40 font-mono font-black text-xs text-amber-300 shrink-0">
                        {opp.points} PDL
                      </span>
                    </div>

                    {opp.availabilityNote && (
                      <p className="text-[11px] text-emerald-200/90 bg-emerald-950/40 border border-emerald-500/25 rounded-lg px-2.5 py-1">
                        💬 {opp.availabilityNote}
                      </p>
                    )}

                    {simIfIWin && (
                      <div className="text-[10px] font-mono text-cyan-300">
                        Vitória sua vale <b className="text-emerald-400">+{simIfIWin.delta1} PDL</b>
                      </div>
                    )}
                  </div>

                  {!isCompleted && myLinkedParticipant ? (
                    alreadyPending ? (
                      <div className="py-1.5 px-3 rounded-lg bg-purple-950/70 border border-purple-500/40 text-purple-200 text-[11px] font-bold text-center">
                        ⏳ Solicitação pendente
                      </div>
                    ) : isExpanded ? (
                      <div className="space-y-2 pt-1 border-t border-white/10">
                        <input
                          type="text"
                          value={challengeMessage}
                          onChange={(e) => setChallengeMessage(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleSendChallenge(opp)}
                          placeholder="Mensagem opcional (ex: Bora agora?)"
                          maxLength={120}
                          className="w-full bg-black/70 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                          autoFocus
                        />
                        {allowNoJudgeMatches && (
                          <label className="flex items-center gap-2 text-[11px] text-emerald-200 cursor-pointer select-none bg-emerald-950/35 border border-emerald-500/30 rounded-lg px-2 py-1.5">
                            <input
                              type="checkbox"
                              checked={proposeNoJudge}
                              onChange={(e) => setProposeNoJudge(e.target.checked)}
                              className="accent-emerald-500"
                            />
                            <span>Propor jogar <b>Sem Juiz</b> (salva p/ aprovação)</span>
                          </label>
                        )}
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleSendChallenge(opp)}
                            className="flex-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Send size={12} /> Enviar Desafio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setChallengingTargetId(null);
                              setChallengeMessage('');
                              setProposeNoJudge(false);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                          >
                            Voltar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setChallengingTargetId(opp.id);
                          setChallengeMessage('');
                        }}
                        className="w-full py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                      >
                        <Swords size={14} />
                        <span>Solicitar Duelo</span>
                      </button>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {/* Lista opcional de todos os outros jogadores da Liga (mesmo sem flag "livre") */}
        {showAllPlayers && otherOpponents.length > 0 && (
          <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
            <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Users size={13} /> Outros Jogadores Inscritos na Liga ({otherOpponents.length})
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {otherOpponents.map((opp) => {
                const alreadyPending = hasPendingWith(opp.id);
                const isExpanded = challengingTargetId === opp.id;
                return (
                  <div
                    key={opp.id}
                    className="p-3 rounded-xl bg-black/45 border border-slate-800 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-white truncate">{opp.name}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {opp.wins}V-{opp.losses}D
                        </div>
                      </div>
                      <span className="font-mono font-bold text-xs text-amber-300 shrink-0">
                        {opp.points} PDL
                      </span>
                    </div>

                    {!isCompleted && myLinkedParticipant && (
                      alreadyPending ? (
                        <span className="text-[10px] text-purple-300 font-bold text-center py-1 bg-purple-950/50 rounded-lg">
                          ⏳ Solicitação pendente
                        </span>
                      ) : isExpanded ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={challengeMessage}
                            onChange={(e) => setChallengeMessage(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSendChallenge(opp)}
                            placeholder="Recado opcional..."
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white outline-none"
                            autoFocus
                          />
                          {allowNoJudgeMatches && (
                            <label className="flex items-center gap-1.5 text-[10px] text-emerald-200 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={proposeNoJudge}
                                onChange={(e) => setProposeNoJudge(e.target.checked)}
                                className="accent-emerald-500"
                              />
                              <span>Propor Sem Juiz</span>
                            </label>
                          )}
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleSendChallenge(opp)}
                              className="flex-1 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Enviar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setChallengingTargetId(null);
                                setProposeNoJudge(false);
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setChallengingTargetId(opp.id);
                            setChallengeMessage('');
                          }}
                          className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-purple-700 text-slate-200 hover:text-white font-bold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <Swords size={12} /> Solicitar Duelo
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4. PAINEL DE JUÍZES / ADMIN: TODAS AS SOLICITAÇÕES PENDENTES NA LIGA */}
      {canConfigure && otherPendingRequests.length > 0 && (
        <div className="pt-3 border-t border-cyan-500/25 space-y-2.5">
          <h4 className="text-xs font-black text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck size={14} /> Solicitações Pendentes Entre Jogadores ({otherPendingRequests.length}) • Controle de Juiz / Admin
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {otherPendingRequests.map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/35 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-white truncate">
                    {req.challengerName} <span className="text-amber-400">desafiou</span> {req.targetName}
                  </div>
                  {req.message && (
                    <div className="text-[11px] text-slate-400 truncate">“{req.message}”</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleRespondRequest(req, 'accept')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer"
                    title="Aprovar e iniciar partida imediatamente"
                  >
                    <Gavel size={12} /> Iniciar
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleRespondRequest(req, 'cancel')}
                    className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900 text-slate-300 text-[11px] font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
