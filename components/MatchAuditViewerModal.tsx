import React, { useMemo, useState } from 'react';
import {
  X,
  Camera,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Download,
  Maximize2,
  Calendar,
  Flag,
  Swords,
  AlertTriangle
} from 'lucide-react';
import { Match, MatchAuditRecord, MatchAuditScreenshot } from '../tournamentService';
import {
  formatAuditDateTime,
  formatAuditTimeOnly,
  formatDurationMs
} from '../utils/duelScreenshotCompositor';

export interface MatchAuditViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: Match | null;
  liveAuditRecord?: MatchAuditRecord | null;
  canApprove: boolean;
  onApproveMatch?: (matchId: string, score1: number, score2: number) => void;
  onRejectMatch?: (matchId: string, reason: string) => void;
}

export const MatchAuditViewerModal: React.FC<MatchAuditViewerModalProps> = ({
  isOpen,
  onClose,
  match,
  liveAuditRecord,
  canApprove,
  onApproveMatch,
  onRejectMatch
}) => {
  const [selectedShot, setSelectedShot] = useState<MatchAuditScreenshot | null>(null);
  const [overrideS1, setOverrideS1] = useState<string>('');
  const [overrideS2, setOverrideS2] = useState<string>('');
  const [rejectReason, setRejectReason] = useState<string>('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const audit: MatchAuditRecord = useMemo(() => {
    const base = match?.auditRecord || liveAuditRecord;
    return {
      matchStartedAtMs: liveAuditRecord?.matchStartedAtMs ?? match?.auditRecord?.matchStartedAtMs,
      matchEndedAtMs: liveAuditRecord?.matchEndedAtMs ?? match?.auditRecord?.matchEndedAtMs,
      gameTimestamps:
        (liveAuditRecord?.gameTimestamps?.length || 0) >= (match?.auditRecord?.gameTimestamps?.length || 0)
          ? liveAuditRecord?.gameTimestamps || []
          : match?.auditRecord?.gameTimestamps || [],
      roundTimestamps:
        (liveAuditRecord?.roundTimestamps?.length || 0) >= (match?.auditRecord?.roundTimestamps?.length || 0)
          ? liveAuditRecord?.roundTimestamps || []
          : match?.auditRecord?.roundTimestamps || [],
      screenshots:
        (liveAuditRecord?.screenshots?.length || 0) >= (match?.auditRecord?.screenshots?.length || 0)
          ? liveAuditRecord?.screenshots || []
          : match?.auditRecord?.screenshots || [],
      lastUpdatedAtMs: base?.lastUpdatedAtMs
    };
  }, [match, liveAuditRecord]);

  const shotsByGame = useMemo(() => {
    const groups = new Map<number, MatchAuditScreenshot[]>();
    for (const s of audit.screenshots || []) {
      const g = s.gameNumber || 1;
      const list = groups.get(g) || [];
      list.push(s);
      groups.set(g, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [audit.screenshots]);

  if (!isOpen || !match) return null;

  const p1Name = match.player1?.name || 'Jogador 1';
  const p2Name = match.player2?.name || 'Jogador 2';
  const isPendingApproval = match.approvalStatus === 'pending_approval';
  const submittedS1 = match.submittedScore1 ?? match.score1 ?? 0;
  const submittedS2 = match.submittedScore2 ?? match.score2 ?? 0;

  const effectiveApproveS1 = overrideS1.trim() !== '' ? Math.max(0, Math.min(2, Number(overrideS1) || 0)) : submittedS1;
  const effectiveApproveS2 = overrideS2.trim() !== '' ? Math.max(0, Math.min(2, Number(overrideS2) || 0)) : submittedS2;

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] bg-[#120e1c] border-2 border-amber-500/50 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#1d1430] via-[#171124] to-[#1f1624] border-b border-amber-500/30 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-cyan-950 border border-cyan-400/50 text-cyan-300 font-mono font-black text-[10px] uppercase flex items-center gap-1">
                <Camera size={11} /> Auditoria da Partida
              </span>
              {match.noJudgeMode && (
                <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-400/60 text-amber-300 font-mono font-black text-[10px] uppercase">
                  Sem Juiz (Acordo)
                </span>
              )}
              {isPendingApproval && (
                <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-mono font-black text-[10px] uppercase animate-pulse">
                  Aguardando Aprovação
                </span>
              )}
              {match.approvalStatus === 'approved' && (
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono font-black text-[10px] uppercase">
                  Aprovada {match.approvedBy ? `por ${match.approvedBy}` : ''}
                </span>
              )}
            </div>
            <h3 className="font-cinzel font-black text-base sm:text-lg text-white mt-1 truncate flex items-center gap-2">
              <Swords size={16} className="text-amber-400 shrink-0" />
              <span>
                {p1Name} vs {p2Name}
              </span>
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 hover:bg-red-900/80 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Bloco de Aprovação (somente quando pendente e usuário é Admin/Juiz) */}
          {isPendingApproval && canApprove && onApproveMatch && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/60 via-[#1f152a] to-emerald-950/50 border-2 border-amber-400/70 space-y-3 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck size={16} className="text-amber-400" />
                    <span>Placar Enviado Pelos Jogadores (Acordo Sem Juiz)</span>
                  </h4>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Ambos os jogadores confirmaram o placar abaixo. Confira os prints automáticos e horários e aprove ou reprove o resultado.
                  </p>
                </div>
                <div className="px-4 py-2 rounded-xl bg-black/70 border border-amber-400/60 font-mono font-black text-lg text-white shrink-0 text-center">
                  {p1Name.split(' ')[0]} <span className="text-amber-300">{submittedS1}</span> x{' '}
                  <span className="text-amber-300">{submittedS2}</span> {p2Name.split(' ')[0]}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
                <div className="flex items-center gap-2 text-xs bg-black/45 px-3 py-1.5 rounded-xl border border-slate-700">
                  <span className="text-slate-400 font-bold">Ajuste opcional:</span>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    placeholder={String(submittedS1)}
                    value={overrideS1}
                    onChange={(e) => setOverrideS1(e.target.value)}
                    className="w-12 bg-slate-950 border border-purple-500/50 rounded-lg py-1 text-center font-mono font-black text-white outline-none"
                  />
                  <span className="text-slate-500 font-black">x</span>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    placeholder={String(submittedS2)}
                    value={overrideS2}
                    onChange={(e) => setOverrideS2(e.target.value)}
                    className="w-12 bg-slate-950 border border-cyan-500/50 rounded-lg py-1 text-center font-mono font-black text-white outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onApproveMatch(match.id, effectiveApproveS1, effectiveApproveS2);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <CheckCircle2 size={15} />
                  <span>
                    Aprovar e Oficializar ({effectiveApproveS1} x {effectiveApproveS2})
                  </span>
                </button>

                {onRejectMatch && (
                  <button
                    type="button"
                    onClick={() => setShowRejectBox((v) => !v)}
                    className="px-3.5 py-2 rounded-xl bg-red-950/90 hover:bg-red-800 border border-red-500/50 text-red-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle size={15} />
                    <span>Reprovar / Reabrir</span>
                  </button>
                )}
              </div>

              {showRejectBox && onRejectMatch && (
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Motivo da reprovação (ex: divergência nos prints ou placar)..."
                    className="flex-1 bg-black/70 border border-red-500/40 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onRejectMatch(match.id, rejectReason.trim() || 'Reprovada pelo Juiz/Admin após conferência');
                      onClose();
                    }}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs cursor-pointer"
                  >
                    Confirmar Reprovação
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 1. HORÁRIOS DA PARTIDA, JOGOS E FIM DE CADA ROUND */}
          <div className="bg-[#181326] border border-purple-500/35 rounded-2xl p-4 space-y-4">
            <h4 className="text-xs sm:text-sm font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
              <Clock size={15} className="text-cyan-400" />
              <span>Horários Registrados da Partida (Início, Fim de Cada Round e Fim)</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/35">
                <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold flex items-center gap-1">
                  <Calendar size={11} /> Começo da Partida
                </span>
                <div className="text-sm font-mono font-black text-white mt-1">
                  {formatAuditDateTime(audit.matchStartedAtMs)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/50 border border-amber-500/35">
                <span className="text-[10px] font-mono uppercase text-amber-300 font-bold flex items-center gap-1">
                  <Flag size={11} /> Fim da Partida
                </span>
                <div className="text-sm font-mono font-black text-white mt-1">
                  {formatAuditDateTime(audit.matchEndedAtMs || match.submittedAtMs || match.completedAtMs)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/50 border border-cyan-500/35">
                <span className="text-[10px] font-mono uppercase text-cyan-300 font-bold flex items-center gap-1">
                  <Clock size={11} /> Duração Total
                </span>
                <div className="text-sm font-mono font-black text-white mt-1">
                  {formatDurationMs(
                    audit.matchStartedAtMs,
                    audit.matchEndedAtMs || match.submittedAtMs || match.completedAtMs
                  )}
                </div>
              </div>
            </div>

            {/* Jogos da MD3 */}
            {audit.gameTimestamps.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-300 uppercase">
                  Resumo por Jogo (MD3):
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {audit.gameTimestamps.map((g) => (
                    <div
                      key={g.gameNumber}
                      className="p-2.5 rounded-xl bg-black/45 border border-slate-700/80 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-amber-300">Jogo {g.gameNumber}</span>
                        {g.winnerName && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40 font-bold">
                            Venc: {g.winnerName}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-300">
                        Início: <b>{formatAuditTimeOnly(g.startedAtMs)}</b> • Fim:{' '}
                        <b>{formatAuditTimeOnly(g.endedAtMs)}</b>
                      </div>
                      {g.endedAtMs && (
                        <div className="text-[10px] font-mono text-slate-400">
                          Duração: {formatDurationMs(g.startedAtMs, g.endedAtMs)}
                          {g.totalRounds ? ` • ${g.totalRounds} round(s)` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Fim de cada Round */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-300 uppercase">
                Horário de Fim de Cada Round ({audit.roundTimestamps.length}):
              </span>
              {audit.roundTimestamps.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  Nenhum fim de round registrado ainda nesta partida.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {audit.roundTimestamps.map((r) => (
                    <div
                      key={`${r.gameNumber}_${r.roundNumber}`}
                      className="px-2.5 py-1.5 rounded-lg bg-black/55 border border-purple-500/30 text-[11px] font-mono flex items-center gap-2"
                    >
                      <span className="text-amber-300 font-black">
                        J{r.gameNumber} · Fim R{r.roundNumber}
                      </span>
                      <span className="text-cyan-300 font-bold">{formatAuditTimeOnly(r.endedAtMs)}</span>
                      <span className="text-slate-400">
                        (Vida {r.p1Life}x{r.p2Life})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 2. GALERIA DE PRINTS AUTOMÁTICOS DA PLATAFORMA */}
          <div className="bg-[#181326] border border-cyan-500/35 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs sm:text-sm font-black text-cyan-300 uppercase tracking-wider flex items-center gap-2">
                <Camera size={15} className="text-cyan-400" />
                <span>Prints Automáticos da Plataforma ({audit.screenshots.length})</span>
              </h4>
              <span className="text-[11px] text-slate-400">
                Captura automática: Início · Perda de 10 Vida · ≤ 5 Vida · 0 Vida (Jogo 1, 2 e 3)
              </span>
            </div>

            {shotsByGame.length === 0 ? (
              <div className="p-6 rounded-xl bg-black/45 border border-slate-800 text-center space-y-1">
                <AlertTriangle size={24} className="mx-auto text-slate-500" />
                <p className="text-xs font-bold text-slate-300">
                  Nenhum print automático registrado ainda nesta partida.
                </p>
                <p className="text-[11px] text-slate-500">
                  Os prints são capturados automaticamente durante o duelo na Sala Online nos marcos de início, -10 de vida, ≤ 5 de vida e 0 de vida.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {shotsByGame.map(([gameNum, shots]) => (
                  <div key={gameNum} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono font-black text-xs">
                        JOGO {gameNum} DA MD3 ({shots.length} print{shots.length > 1 ? 's' : ''})
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {shots.map((shot) => (
                        <div
                          key={shot.id}
                          className="group rounded-xl overflow-hidden bg-black/70 border border-slate-700 hover:border-cyan-400/70 transition flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedShot(shot)}
                            className="relative aspect-video w-full bg-black overflow-hidden cursor-pointer"
                            title="Clique para ampliar"
                          >
                            <img
                              src={shot.imageUrl}
                              alt={shot.triggerLabel}
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                            />
                            <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white opacity-80 group-hover:opacity-100">
                              <Maximize2 size={13} />
                            </span>
                            <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-black/80 border border-cyan-400/50 text-[10px] font-mono font-bold text-cyan-200">
                              {formatAuditTimeOnly(shot.timestampMs)} • R{shot.roundNumber}
                            </span>
                          </button>
                          <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="text-xs font-black text-white leading-snug">
                                {shot.triggerLabel}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                Vida: <b className="text-red-300">{shot.p1Life}</b> x{' '}
                                <b className="text-red-300">{shot.p2Life}</b> • Placar:{' '}
                                <b className="text-amber-300">
                                  {shot.p1Wins}x{shot.p2Wins}
                                </b>
                              </div>
                            </div>
                            <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[10px]">
                              <span className="text-slate-500 font-mono">
                                {formatAuditDateTime(shot.timestampMs)}
                              </span>
                              <a
                                href={shot.imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={`${shot.triggerKey}.jpg`}
                                className="text-cyan-300 hover:text-white font-bold flex items-center gap-1"
                              >
                                <Download size={11} /> Abrir
                              </a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lightbox tela cheia */}
      {selectedShot && (
        <div
          className="fixed inset-0 z-[240] bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setSelectedShot(null)}
        >
          <div
            className="max-w-6xl w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-[#141020] border border-cyan-500/40 rounded-xl px-4 py-2.5">
              <div className="text-xs sm:text-sm font-bold text-white">
                <span className="text-amber-300 font-mono mr-2">
                  JOGO {selectedShot.gameNumber} • R{selectedShot.roundNumber}
                </span>
                {selectedShot.triggerLabel}
                <span className="text-cyan-300 font-mono ml-2">
                  ({formatAuditDateTime(selectedShot.timestampMs)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={selectedShot.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={`${selectedShot.triggerKey}.jpg`}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1"
                >
                  <Download size={13} /> Baixar Print
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedShot(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-700 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <img
              src={selectedShot.imageUrl}
              alt={selectedShot.triggerLabel}
              className="w-full max-h-[82vh] object-contain rounded-xl border border-amber-500/40 bg-black shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
