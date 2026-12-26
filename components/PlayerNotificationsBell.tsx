import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Heart, Radio, ShieldAlert, Sword, Trophy } from 'lucide-react';
import { PlayerNotificationItem } from '../hooks/usePlayerNotifications';

interface PlayerNotificationsBellProps {
  notifications: PlayerNotificationItem[];
  unreadCount: number;
  isUnread: (id: string) => boolean;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onOpenTournament: (tournamentId: string) => void;
  onOpenMarketplaceListing: (listingId: string) => void;
  onOpenRareVerifications?: () => void;
  compact?: boolean;
}

export const PlayerNotificationsBell: React.FC<PlayerNotificationsBellProps> = ({
  notifications,
  unreadCount,
  isUnread,
  onMarkAsRead,
  onMarkAllAsRead,
  onOpenTournament,
  onOpenMarketplaceListing,
  onOpenRareVerifications,
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectItem = (item: PlayerNotificationItem) => {
    onMarkAsRead(item.id);
    setIsOpen(false);

    if (item.type === 'rare_print_verification' && onOpenRareVerifications) {
      onOpenRareVerifications();
      return;
    }
    if (item.tournamentId) {
      onOpenTournament(item.tournamentId);
      return;
    }
    if (item.listingId) {
      onOpenMarketplaceListing(item.listingId);
    }
  };

  const renderIcon = (item: PlayerNotificationItem) => {
    if (item.type === 'rare_print_verification') {
      return (
        <div className="w-8 h-8 rounded-[3px] bg-amber-950/75 border border-amber-400/65 flex items-center justify-center text-amber-300 shrink-0 shadow-[0_0_10px_rgba(245,158,11,0.3)]">
          <ShieldAlert size={15} />
        </div>
      );
    }
    if (item.type === 'league_challenge') {
      return (
        <div className="w-8 h-8 rounded-[3px] bg-red-950/60 border border-red-500/45 flex items-center justify-center text-red-300 shrink-0">
          <Sword size={14} />
        </div>
      );
    }
    if (item.type === 'tournament_match') {
      return (
        <div
          className={`w-8 h-8 rounded-[3px] flex items-center justify-center shrink-0 border ${
            item.isLive
              ? 'bg-red-950/60 border-red-400/55 text-red-300'
              : 'bg-[#21190c] border-[#c8a252]/45 text-[#e8c367]'
          }`}
        >
          {item.isLive ? <Radio size={14} className="animate-pulse" /> : <Trophy size={14} />}
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-[3px] bg-emerald-950/50 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
        <Heart size={14} />
      </div>
    );
  };

  const getBadgeClasses = (item: PlayerNotificationItem) => {
    if (item.type === 'rare_print_verification') {
      return 'bg-amber-950/80 text-amber-200 border-amber-400/60';
    }
    if (item.type === 'league_challenge') {
      return 'bg-red-950/70 text-red-200 border-red-500/40';
    }
    if (item.type === 'tournament_match') {
      return item.isLive
        ? 'bg-red-950/70 text-red-200 border-red-500/50'
        : 'bg-[#241c0d] text-[#f4e5c2] border-[#c8a252]/45';
    }
    return 'bg-emerald-950/60 text-emerald-200 border-emerald-500/40';
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Notificações do Jogador"
        title={
          unreadCount > 0
            ? `${unreadCount} ${unreadCount === 1 ? 'notificação não lida' : 'notificações não lidas'}`
            : 'Notificações do Jogador'
        }
        className={`arena-btn relative flex items-center justify-center rounded-[3px] border transition cursor-pointer ${
          compact ? 'w-[34px] h-[34px]' : 'w-9 h-9'
        } ${
          unreadCount > 0
            ? 'bg-[#1a1421] border-[#e8c367]/70 text-[#f4e5c2] shadow-[0_0_12px_rgba(232,195,103,0.22)] hover:border-[#f4e5c2]'
            : 'bg-[#16121b] border-[#c8a252]/35 text-[#cfc2aa] hover:text-[#e8c367] hover:border-[#c8a252]/70 hover:bg-[#211b29]'
        }`}
      >
        <Bell size={compact ? 16 : 16} className={unreadCount > 0 ? 'text-[#e8c367]' : undefined} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-[2px] bg-[#d4af37] text-[#140e05] text-[10px] font-black font-mono flex items-center justify-center shadow-[0_0_8px_rgba(232,195,103,0.6)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="cyber-arcane-box-sm absolute right-0 mt-2 w-[310px] sm:w-[360px] max-w-[calc(100vw-24px)] bg-[#100c15] border border-[#c8a252]/45 shadow-[0_20px_50px_rgba(0,0,0,0.85)] z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-3.5 py-2.5 bg-[#16111e] border-b border-[#c8a252]/25 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell size={14} className="text-[#e8c367] shrink-0" />
              <span className="text-[11px] font-cinzel font-bold uppercase tracking-[0.12em] text-[#f4e5c2] truncate">
                Alertas do Jogador
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-[2px] bg-[#241c0d] border border-[#c8a252]/45 text-[10px] font-mono font-bold text-[#e8c367]">
                  {unreadCount}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                className="text-[10px] font-cinzel font-bold uppercase tracking-[0.08em] text-[#c8a252] hover:text-[#f4e5c2] flex items-center gap-1 transition cursor-pointer shrink-0"
              >
                <CheckCheck size={12} />
                <span>Ler tudo</span>
              </button>
            )}
          </div>

          {/* Lista de Notificações */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-[#c8a252]/15">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1.5">
                <Bell size={22} className="mx-auto text-[#c8a252]/35" />
                <p className="text-xs font-cinzel font-bold text-[#dfd4be]">
                  Nenhum alerta no momento
                </p>
                <p className="text-[11px] text-[#9e917a] leading-relaxed">
                  Você será avisado aqui quando receber desafios de liga, tiver partidas de torneio pendentes ou quando uma carta da sua Wishlist aparecer no Mercado.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const unread = isUnread(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className={`w-full px-3.5 py-3 text-left flex items-start gap-2.5 transition cursor-pointer ${
                      unread
                        ? 'bg-[#1a1423]/90 hover:bg-[#231b30]'
                        : 'bg-[#0e0a13] hover:bg-[#17121f] opacity-80 hover:opacity-100'
                    }`}
                  >
                    {renderIcon(item)}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] text-[9px] font-cinzel font-bold uppercase tracking-[0.1em] border ${getBadgeClasses(item)}`}
                        >
                          {item.badgeLabel}
                        </span>
                        {unread && (
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full bg-[#e8c367] shadow-[0_0_8px_rgba(232,195,103,0.9)] shrink-0"
                          />
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#f3ead8] leading-snug line-clamp-1">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#b8aa93] leading-snug line-clamp-2 mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
