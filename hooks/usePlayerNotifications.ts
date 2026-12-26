import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Participant, TournamentData } from '../tournamentService';
import { subscribeMarketplaceListings } from '../storeService';
import { MarketplaceListing, AlbumVerificationRequest } from '../types';
import { normalizeWishlistCode, WantedCardItem } from '../wishlistService';
import { subscribePendingVerificationRequests } from '../rarePrintService';

const ADMIN_EMAIL = 'viniciuspdiasuzumaki@gmail.com';

export type PlayerNotificationType =
  | 'rare_print_verification'
  | 'league_challenge'
  | 'tournament_match'
  | 'wishlist_match';

export interface PlayerNotificationItem {
  id: string;
  type: PlayerNotificationType;
  title: string;
  subtitle: string;
  badgeLabel: string;
  timestampMs: number;
  priority: number; // 0 = admin approval, 1 = challenge/live, 2 = match, 3 = wishlist
  tournamentId?: string;
  listingId?: string;
  verificationRequestId?: string;
  isLive?: boolean;
}

const getReadStorageKey = (uid: string) => `ld_player_notifications_read_v1_${uid}`;

const normalizeText = (value?: string | null): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const matchesUserParticipant = (
  participant: Participant | null | undefined,
  uid: string,
  emailLower: string
): boolean => {
  if (!participant) return false;
  if (participant.userId && participant.userId === uid) return true;
  if (emailLower && participant.userEmail && participant.userEmail.trim().toLowerCase() === emailLower) {
    return true;
  }
  return false;
};

const readStoredIds = (uid: string): Set<string> => {
  try {
    const raw = window.localStorage.getItem(getReadStorageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
};

const writeStoredIds = (uid: string, ids: Set<string>) => {
  try {
    // Keep at most the 250 most recent read notification IDs
    const arr = Array.from(ids).slice(-250);
    window.localStorage.setItem(getReadStorageKey(uid), JSON.stringify(arr));
  } catch {
    // ignore storage quota errors
  }
};

export function usePlayerNotifications(user: User | null | undefined) {
  const uid = user?.uid || '';
  const emailLower = (user?.email || '').trim().toLowerCase();
  const isAdminUser = emailLower === ADMIN_EMAIL;

  const [tournaments, setTournaments] = useState<TournamentData[]>([]);
  const [wishlistCards, setWishlistCards] = useState<WantedCardItem[]>([]);
  const [marketplaceListings, setMarketplaceListings] = useState<MarketplaceListing[]>([]);
  const [pendingVerifications, setPendingVerifications] = useState<AlbumVerificationRequest[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => (uid ? readStoredIds(uid) : new Set()));

  useEffect(() => {
    setReadIds(uid ? readStoredIds(uid) : new Set());
  }, [uid]);

  // 0. Admin-only: Subscribe to pending rare print / unique card verification requests
  useEffect(() => {
    if (!uid || !isAdminUser) {
      setPendingVerifications([]);
      return;
    }

    const unsub = subscribePendingVerificationRequests((reqs) => {
      setPendingVerifications(reqs);
    });

    return () => unsub();
  }, [uid, isAdminUser]);

  // 1. Subscribe to tournaments (for league challenges + active/scheduled player matches)
  useEffect(() => {
    if (!uid) {
      setTournaments([]);
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'tournaments'),
      (snap) => {
        const list: TournamentData[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as TournamentData;
          if (data && data.status !== 'completed') {
            list.push({ ...data, id: data.id || docSnap.id });
          }
        });
        setTournaments(list);
      },
      () => {
        setTournaments([]);
      }
    );

    return () => unsub();
  }, [uid]);

  // 2. Subscribe to current user's wishlist
  useEffect(() => {
    if (!uid) {
      setWishlistCards([]);
      return;
    }

    const unsub = onSnapshot(
      doc(db, 'users', uid, 'wishlist', 'data'),
      (snap) => {
        if (!snap.exists()) {
          setWishlistCards([]);
          return;
        }
        const data = snap.data() as { cards?: WantedCardItem[] };
        setWishlistCards(Array.isArray(data?.cards) ? data.cards : []);
      },
      () => {
        setWishlistCards([]);
      }
    );

    return () => unsub();
  }, [uid]);

  // 3. Subscribe to active community marketplace listings ONLY when the user has wishlist cards
  useEffect(() => {
    if (!uid || wishlistCards.length === 0) {
      setMarketplaceListings([]);
      return;
    }

    const unsub = subscribeMarketplaceListings((listings) => {
      setMarketplaceListings(listings.filter((l) => l.status === 'active' && l.sellerId !== uid));
    });

    return () => unsub();
  }, [uid, wishlistCards.length]);

  const notifications = useMemo<PlayerNotificationItem[]>(() => {
    if (!uid) return [];

    const items: PlayerNotificationItem[] = [];

    // 0. Admin Pending Rare-Print / 1-of-1 Card Verification Requests
    if (isAdminUser && pendingVerifications.length > 0) {
      for (const req of pendingVerifications) {
        const copiesLabel = (req.maxPrintCopies || 1) === 1 ? 'Cópia Única' : `Tiragem Rara (${req.maxPrintCopies})`;
        items.push({
          id: `rare_verify:${req.id}`,
          type: 'rare_print_verification',
          title: `${req.userName} pediu aprovação: ${req.cardName}`,
          subtitle: `${copiesLabel} • ${req.cardCode}${req.proofNote ? ` • "${req.proofNote}"` : ' • Clique para aprovar ou recusar'}`,
          badgeLabel: 'Aprovar Carta Única',
          timestampMs: req.requestedAt ? new Date(req.requestedAt).getTime() || Date.now() : Date.now(),
          priority: 0,
          verificationRequestId: req.id,
        });
      }
    }

    // A. League Challenges & Active/Scheduled Tournament Matches
    for (const tournament of tournaments) {
      const participants = Array.isArray(tournament.participants) ? tournament.participants : [];
      const userParticipantIds = new Set(
        participants
          .filter((p) => matchesUserParticipant(p, uid, emailLower))
          .map((p) => p.id)
      );

      // Pending League Duel Requests targeting this user
      const requests = Array.isArray(tournament.leagueDuelRequests)
        ? tournament.leagueDuelRequests
        : [];
      for (const req of requests) {
        if (req.status !== 'pending') continue;
        const isTarget =
          (req.targetUserId && req.targetUserId === uid) ||
          userParticipantIds.has(req.targetId);
        if (!isTarget) continue;

        items.push({
          id: `challenge:${tournament.id}:${req.id}`,
          type: 'league_challenge',
          title: `${req.challengerName} desafiou você para um duelo`,
          subtitle: `${tournament.name}${req.message ? ` • "${req.message}"` : ''}`,
          badgeLabel: 'Desafio de Liga',
          timestampMs: req.createdAtMs || Date.now(),
          priority: 1,
          tournamentId: tournament.id,
        });
      }

      // Active / Pending Matches involving this user in an ongoing tournament
      if (tournament.status === 'in_progress') {
        const matches = Array.isArray(tournament.matches) ? tournament.matches : [];
        for (const match of matches) {
          if (match.status === 'completed' || match.isBye) continue;
          if (!match.player1 || !match.player2) continue;

          const isP1 =
            matchesUserParticipant(match.player1, uid, emailLower) ||
            userParticipantIds.has(match.player1.id);
          const isP2 =
            matchesUserParticipant(match.player2, uid, emailLower) ||
            userParticipantIds.has(match.player2.id);

          if (!isP1 && !isP2) continue;

          const opponent = isP1 ? match.player2 : match.player1;
          const statusDetail = match.isLive
            ? 'Partida ao vivo agora'
            : match.scheduledAt
            ? `Agendada: ${match.scheduledAt}`
            : `Rodada ${match.round} pendente`;

          items.push({
            id: `match:${tournament.id}:${match.id}:${match.status}:${match.scheduledAt || ''}:${match.isLive ? 'live' : 'std'}`,
            type: 'tournament_match',
            title: `Partida vs ${opponent.name}`,
            subtitle: `${tournament.name} • ${statusDetail}`,
            badgeLabel: match.isLive ? 'Ao Vivo' : 'Partida de Torneio',
            timestampMs: match.auditRecord?.matchStartedAtMs || Date.now(),
            priority: match.isLive ? 1 : 2,
            tournamentId: tournament.id,
            isLive: Boolean(match.isLive),
          });
        }
      }
    }

    // B. Wishlist Cards Found in Community Marketplace
    if (wishlistCards.length > 0 && marketplaceListings.length > 0) {
      const wantedByCode = new Map<string, WantedCardItem>();
      const wantedByName: Array<{ norm: string; item: WantedCardItem }> = [];

      for (const wc of wishlistCards) {
        const code = normalizeWishlistCode(wc.cardCode);
        if (code) wantedByCode.set(code, wc);
        const normName = normalizeText(wc.cardName);
        if (normName.length >= 3) {
          wantedByName.push({ norm: normName, item: wc });
        }
      }

      for (const listing of marketplaceListings) {
        let matchedCardName: string | null = null;

        // 1. Check primary cardId
        const primaryCode = normalizeWishlistCode(listing.cardId || '');
        if (primaryCode && wantedByCode.has(primaryCode)) {
          matchedCardName = wantedByCode.get(primaryCode)!.cardName;
        }

        // 2. Check includedCards array (for decks/kits/lotes)
        if (!matchedCardName && Array.isArray(listing.includedCards)) {
          for (const inc of listing.includedCards) {
            const incCode = normalizeWishlistCode(inc.cardCode || '');
            if (incCode && wantedByCode.has(incCode)) {
              matchedCardName = wantedByCode.get(incCode)!.cardName;
              break;
            }
          }
        }

        // 3. Fallback by card name / listing title
        if (!matchedCardName) {
          const listingHaystack = normalizeText(`${listing.cardName || ''} ${listing.title || ''}`);
          if (listingHaystack) {
            for (const entry of wantedByName) {
              if (listingHaystack.includes(entry.norm)) {
                matchedCardName = entry.item.cardName;
                break;
              }
            }
          }
        }

        if (matchedCardName) {
          const priceLabel =
            listing.formattedPrice ||
            (typeof listing.price === 'number'
              ? `R$ ${listing.price.toFixed(2).replace('.', ',')}`
              : '');

          items.push({
            id: `wishlist:${listing.id}`,
            type: 'wishlist_match',
            title: `${matchedCardName} no Mercado`,
            subtitle: `${listing.title}${priceLabel ? ` • ${priceLabel}` : ''} • por ${listing.sellerName || 'Vendedor'}`,
            badgeLabel: 'Wishlist',
            timestampMs: listing.createdAt ? new Date(listing.createdAt).getTime() || 0 : 0,
            priority: 3,
            listingId: listing.id,
          });
        }
      }
    }

    items.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.timestampMs - a.timestampMs;
    });

    return items;
  }, [uid, emailLower, isAdminUser, pendingVerifications, tournaments, wishlistCards, marketplaceListings]);

  const unreadCount = useMemo(
    () => notifications.reduce((acc, item) => (readIds.has(item.id) ? acc : acc + 1), 0),
    [notifications, readIds]
  );

  const isUnread = useCallback(
    (id: string) => !readIds.has(id),
    [readIds]
  );

  const markAsRead = useCallback(
    (id: string) => {
      if (!uid) return;
      setReadIds((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set<string>(prev);
        next.add(id);
        writeStoredIds(uid, next);
        return next;
      });
    },
    [uid]
  );

  const markAllAsRead = useCallback(() => {
    if (!uid || notifications.length === 0) return;
    setReadIds((prev) => {
      const next = new Set<string>(prev);
      for (const item of notifications) {
        next.add(item.id);
      }
      writeStoredIds(uid, next);
      return next;
    });
  }, [uid, notifications]);

  return {
    notifications,
    unreadCount,
    isUnread,
    markAsRead,
    markAllAsRead,
    pendingRareVerificationsCount: pendingVerifications.length,
  };
}
