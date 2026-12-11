import React, { useState, useEffect } from 'react';
import { 
  Trophy, 
  Crown, 
  Medal, 
  X, 
  Sparkles, 
  Calendar, 
  Users, 
  ExternalLink, 
  ShieldCheck, 
  Swords, 
  LogIn, 
  RefreshCw 
} from 'lucide-react';
import { useAuth } from '../authService';
import { UserChampionshipHistoryEntry, fetchUserChampionshipHistory } from '../tournamentService';

interface ChampionshipHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTournament?: (tournamentId: string) => void;
  onOpenAuth?: () => void;
}

export const ChampionshipHistoryModal: React.FC<ChampionshipHistoryModalProps> = ({
  isOpen,
  onClose,
  onOpenTournament,
  onOpenAuth
}) => {
  const { user } = useAuth();
  const [history, setHistory] = useState<UserChampionshipHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = async () => {
    if (!user) {
      setHistory([]);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchUserChampionshipHistory(user.uid);
      setHistory(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadHistory();
    }
  }, [isOpen, user?.uid]);

  if (!isOpen) return null;

  // Estatísticas do jogador
  const championshipsCount = history.length;
  const titlesCount = history.filter(h => h.rank === 1).length;
  const runnerUpCount = history.filter(h => h.rank === 2).length;
  const podiumCount = history.filter(h => h.rank <= 3).length;
  const officialCount = history.filter(h => h.isOfficial).length;

  return (
    <div className="fixed inset-0 z-[150] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div
        className="bg-[#0e0b13] border border-[#c8a252]/45 w-full max-w-4xl max-h-[92vh] rounded-[4px] shadow-[0_0_60px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden text-[#f5ecda]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="p-4 sm:p-6 border-b border-[#c8a252]/30 bg-gradient-to-r from-[#1a131f] via-[#130f18] to-[#0b080e] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-[3px] bg-gradient-to-br from-[#e2be67] to-[#b88b32] flex items-center justify-center text-[#140e07] shadow-lg border border-[#f5dfa0]/70 shrink-0">
              <Trophy size={24} className="fill-current text-[#140e07]" />
            </div>
            <div>
              <span className="block text-[10px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252] mb-0.5">
                Crônicas Competitivas
              </span>
              <h3 className="text-lg sm:text-2xl font-cinzel font-black text-[#f5ecda] tracking-wider flex items-center gap-2">
                Histórico de Campeonatos
              </h3>
              <p className="text-xs sm:text-sm font-lore text-[#b8aa93] mt-0.5">
                Seus títulos, pódios e participações em torneios de Light Dark TCG
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={loadHistory}
                disabled={loading}
                className="arena-btn p-2 rounded-[3px] bg-[#16111c] hover:bg-[#231b2c] text-[#d5c8b0] hover:text-[#f5ecda] border border-[#c8a252]/35 transition cursor-pointer"
                title="Recarregar histórico"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin text-[#e8c367]' : 'text-[#c8a252]'} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="arena-btn p-2 rounded-[3px] bg-[#16111c] text-[#d5c8b0] hover:text-white hover:bg-[#3b151e] border border-[#c8a252]/35 transition cursor-pointer"
              title="Fechar"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* RESUMO DE CONQUISTAS */}
        {user && (
          <div className="p-4 bg-[#120e17] border-b border-[#c8a252]/25 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 shrink-0">
            <div className="bg-[#0b090f] border border-[#c8a252]/35 rounded-[3px] p-3 text-center">
              <span className="text-[10px] font-cinzel text-[#e8c367] uppercase font-bold tracking-wider block">
                Títulos (1º Lugar)
              </span>
              <div className="text-xl sm:text-2xl font-black text-[#f5dc93] font-mono mt-0.5 flex items-center justify-center gap-1.5">
                <Crown size={17} className="fill-[#e8c367] text-[#e8c367]" />
                <span>{titlesCount}</span>
              </div>
            </div>

            <div className="bg-[#0b090f] border border-[#cbd5e1]/30 rounded-[3px] p-3 text-center">
              <span className="text-[10px] font-cinzel text-[#cbd5e1] uppercase font-bold tracking-wider block">
                Vice-Campeão
              </span>
              <div className="text-xl sm:text-2xl font-black text-[#e2e8f0] font-mono mt-0.5 flex items-center justify-center gap-1.5">
                <Medal size={17} className="fill-[#cbd5e1] text-[#cbd5e1]" />
                <span>{runnerUpCount}</span>
              </div>
            </div>

            <div className="bg-[#0b090f] border border-[#c8a252]/25 rounded-[3px] p-3 text-center">
              <span className="text-[10px] font-cinzel text-[#d5c8b0] uppercase font-bold tracking-wider block">
                Pódios (Top 3)
              </span>
              <div className="text-xl sm:text-2xl font-black text-[#f5ecda] font-mono mt-0.5">
                {podiumCount}
              </div>
            </div>

            <div className="bg-[#0b090f] border border-[#c8a252]/25 rounded-[3px] p-3 text-center">
              <span className="text-[10px] font-cinzel text-[#b8aa93] uppercase font-bold tracking-wider block">
                Torneios Oficiais
              </span>
              <div className="text-xl sm:text-2xl font-black text-[#e8c367] font-mono mt-0.5 flex items-center justify-center gap-1.5">
                <ShieldCheck size={17} />
                <span>{officialCount}</span>
              </div>
            </div>
          </div>
        )}

        {/* LISTA DE CAMPEONATOS */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#09070c] space-y-3.5 custom-scrollbar">
          {!user ? (
            <div className="py-20 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-[3px] bg-[#1a131f] border border-[#c8a252]/40 flex items-center justify-center text-[#e8c367] mx-auto mb-4">
                <LogIn size={30} />
              </div>
              <h4 className="text-lg font-cinzel font-bold text-[#f5ecda] mb-2">Conecte sua Conta</h4>
              <p className="text-xs font-lore text-[#b8aa93] mb-6 leading-relaxed">
                Entre com sua conta para salvar e visualizar todo o seu histórico oficial de torneios e títulos de Light Dark TCG!
              </p>
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth();
                  }}
                  className="ld-forged-cta px-6 py-2.5 rounded-[2px] font-cinzel font-black text-xs uppercase tracking-wider transition shadow-lg cursor-pointer"
                >
                  Entrar na Minha Conta
                </button>
              )}
            </div>
          ) : loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <RefreshCw size={34} className="animate-spin text-[#e8c367] mb-3" />
              <p className="text-[#d5c8b0] font-cinzel font-bold text-sm">Carregando histórico de torneios...</p>
            </div>
          ) : history.length === 0 ? (
            <div className="py-20 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-[3px] bg-[#14101a] border border-[#c8a252]/30 flex items-center justify-center text-[#a89b85] mx-auto mb-4">
                <Swords size={30} />
              </div>
              <h4 className="text-lg font-cinzel font-bold text-[#f5ecda] mb-2">Nenhum Torneio Registrado Ainda</h4>
              <p className="text-xs font-lore text-[#b8aa93] leading-relaxed mb-4">
                Participe de torneios, vincule sua conta ao seu participante e quando o campeonato for finalizado, seu resultado será gravado aqui automaticamente!
              </p>
            </div>
          ) : (
            history.map((entry) => {
              const isChamp = entry.rank === 1;
              const isVice = entry.rank === 2;
              const isThird = entry.rank === 3;

              return (
                <div
                  key={entry.id}
                  className={`p-4 sm:p-5 rounded-[3px] transition border relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    entry.isOfficial
                      ? 'bg-gradient-to-r from-[#211910] via-[#130f18] to-[#0b080f] border-[#e2be67]/65 shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
                      : isChamp
                      ? 'bg-gradient-to-r from-[#1d1710] via-[#130f18] to-[#0b080f] border-[#c8a252]/45 shadow-lg'
                      : 'bg-[#120e17] border-[#c8a252]/25 hover:border-[#c8a252]/45'
                  }`}
                >
                  {/* BADGE DESTAQUE OFICIAL */}
                  {entry.isOfficial && (
                    <div className="absolute top-0 right-0 bg-gradient-to-l from-[#e2be67] to-[#b88b32] text-[#140e07] text-[10px] font-cinzel font-black uppercase tracking-wider px-3 py-0.5 rounded-bl-[3px] flex items-center gap-1 shadow-md">
                      <Crown size={11} className="fill-[#140e07]" /> TORNEIO OFICIAL
                    </div>
                  )}

                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    {/* Medalha / Posição */}
                    <div
                      className={`w-12 h-12 rounded-[3px] flex items-center justify-center shrink-0 border ${
                        isChamp
                          ? 'bg-gradient-to-br from-[#e8c367] to-[#b88b32] text-[#140e07] border-[#f5dfa0] shadow-md'
                          : isVice
                          ? 'bg-[#cbd5e1] text-[#090b10] border-white/70 shadow-md'
                          : isThird
                          ? 'bg-[#7c4d25] text-[#fdebd0] border-[#b7793d]'
                          : 'bg-[#181320] text-[#b8aa93] border-[#c8a252]/25 font-mono font-bold'
                      }`}
                    >
                      {isChamp ? (
                        <Crown size={22} className="fill-current" />
                      ) : isVice || isThird ? (
                        <Medal size={22} className="fill-current" />
                      ) : (
                        <span className="text-sm">#{entry.rank}</span>
                      )}
                    </div>

                    {/* Detalhes do Torneio */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm sm:text-base font-cinzel font-bold text-[#f5ecda] truncate max-w-sm">
                          {entry.tournamentName}
                        </h4>
                        <span
                          className={`text-[10px] font-cinzel font-bold uppercase tracking-wider px-2 py-0.5 rounded-[2px] ${
                            isChamp
                              ? 'bg-[#2a2013] text-[#f3d997] border border-[#c8a252]/50'
                              : 'bg-[#1a1522] text-[#d5c8b0] border border-[#c8a252]/20'
                          }`}
                        >
                          {entry.rankLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-[#a89b85] mt-1 flex-wrap font-medium">
                        <span className="flex items-center gap-1">
                          <Users size={12} className="text-[#c8a252]" />
                          <span>{entry.totalParticipants} participantes</span>
                        </span>
                        <span>•</span>
                        <span className="font-mono text-[#dfd4be]">
                          {entry.wins}V - {entry.losses}D - {entry.ties}E
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar size={12} className="text-[#c8a252]" />
                          <span>
                            {entry.completedAt ? new Date(entry.completedAt).toLocaleDateString('pt-BR') : 'Recente'}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ação */}
                  {onOpenTournament && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenTournament(entry.tournamentId);
                      }}
                      className="arena-btn self-end sm:self-center px-3.5 py-1.5 rounded-[2px] bg-[#1a1522] hover:bg-[#2a1f36] text-[#f5ecda] text-xs font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 border border-[#c8a252]/35 shrink-0 cursor-pointer"
                    >
                      <ExternalLink size={13} className="text-[#e8c367]" />
                      <span>Ver Chave</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER */}
        <div className="p-4 bg-[#120e17] border-t border-[#c8a252]/25 flex items-center justify-between gap-3 text-xs text-[#b8aa93] shrink-0">
          <span>
            Total de participações: <b className="text-[#f5ecda] font-mono">{championshipsCount}</b>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="arena-btn px-4 py-2 rounded-[2px] bg-[#1c1624] hover:bg-[#2a1f36] border border-[#c8a252]/35 text-[#f5ecda] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
