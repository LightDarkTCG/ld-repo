import React, { useState } from 'react';
import { 
  X, 
  Layers, 
  Cloud, 
  Save, 
  Trash2, 
  Play, 
  Copy, 
  Check, 
  LogIn, 
  Calendar, 
  Plus, 
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { CardData } from '../types';
import { useAuth } from '../authService';
import { useSavedDecks, UserSavedDeck } from '../savedDecksService';
import { cleanCardCode } from '../CardContext';
import { compareCardCodes } from '../deckUtils';

interface SavedDecksModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMainDeck?: CardData[];
  currentSideDeck?: CardData[];
  currentDeckMode?: 'normal' | 'mesao';
  onLoadDeck: (mainDeck: CardData[], sideDeck: CardData[], deckMode?: 'normal' | 'mesao') => void;
  allCards: CardData[];
  onOpenAuth?: () => void;
}

export const SavedDecksModal: React.FC<SavedDecksModalProps> = ({
  isOpen,
  onClose,
  currentMainDeck = [],
  currentSideDeck = [],
  currentDeckMode = 'normal',
  onLoadDeck,
  allCards,
  onOpenAuth
}) => {
  const { user } = useAuth();
  const { decks, loading, saveDeck, deleteDeck } = useSavedDecks(user?.uid);

  const [deckNameInput, setDeckNameInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!isOpen) return null;

  // Encontra hero para capa
  const detectedHero = currentMainDeck.find(c => c.type === 'Herói') || currentMainDeck[0];

  const handleSaveCurrentDeck = async () => {
    if (!user) {
      if (onOpenAuth) onOpenAuth();
      return;
    }

    if (currentMainDeck.length === 0) {
      alert('Seu deck atual está vazio. Adicione cartas antes de salvar.');
      return;
    }

    const name = (deckNameInput.trim() || `Deck de ${detectedHero?.name || 'Light Dark'}`);
    setIsSaving(true);
    try {
      await saveDeck({
        name,
        heroName: detectedHero?.name || '',
        deckMode: currentDeckMode === 'mesao' ? 'mesao' : 'normal',
        mainDeckCodes: currentMainDeck.map(c => cleanCardCode(c.code)),
        sideDeckCodes: currentSideDeck.map(c => cleanCardCode(c.code)),
        coverImageUrl: detectedHero?.imageUrl || ''
      });
      setDeckNameInput('');
      alert(`Deck "${name}" salvo na nuvem com sucesso!`);
    } catch (err: any) {
      console.error('Erro ao salvar deck:', err);
      alert('Não foi possível salvar o deck. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadSavedDeck = (savedDeck: UserSavedDeck) => {
    // Reconstruir o Main Deck a partir dos códigos garantindo que cartas base sejam priorizadas
    const mainList: CardData[] = [];
    (savedDeck.mainDeckCodes || []).forEach(code => {
      const cleanTarget = cleanCardCode(code).toLowerCase();
      const match = allCards.find(c => !c.isVariation && cleanCardCode(c.code).toLowerCase() === cleanTarget) ||
                    allCards.find(c => cleanCardCode(c.code).toLowerCase() === cleanTarget);
      if (match) {
        mainList.push(match);
      }
    });

    // Reconstruir o Side Deck a partir dos códigos
    const sideList: CardData[] = [];
    (savedDeck.sideDeckCodes || []).forEach(code => {
      const cleanTarget = cleanCardCode(code).toLowerCase();
      const match = allCards.find(c => !c.isVariation && cleanCardCode(c.code).toLowerCase() === cleanTarget) ||
                    allCards.find(c => cleanCardCode(c.code).toLowerCase() === cleanTarget);
      if (match) {
        sideList.push(match);
      }
    });

    // Manter o deck perfeitamente ordenado pelo código das cartas
    mainList.sort((a, b) => compareCardCodes(a.code, b.code));
    sideList.sort((a, b) => compareCardCodes(a.code, b.code));

    onLoadDeck(mainList, sideList, savedDeck.deckMode);
    onClose();
  };

  const handleCopyDeckCodes = (savedDeck: UserSavedDeck) => {
    const lines = [
      `// --- DECK: ${savedDeck.name} ---`,
      `// MAIN DECK (${savedDeck.mainDeckCodes.length} cartas):`,
      ...savedDeck.mainDeckCodes,
      ...(savedDeck.sideDeckCodes?.length ? [`// SIDE DECK (${savedDeck.sideDeckCodes.length} cartas):`, ...savedDeck.sideDeckCodes] : [])
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedId(savedDeck.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="fixed inset-0 z-[175] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#09070c] w-full max-w-4xl max-h-[90vh] rounded-[3px] border border-[#c8a252]/45 shadow-[0_24px_70px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden relative">
        
        {/* HEADER */}
        <div className="p-4 sm:p-5 border-b border-[#c8a252]/30 bg-[#120e17] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367] shrink-0">
              <Cloud size={20} />
            </div>
            <div>
              <span className="block text-[9px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252]">
                Arquivo Pessoal · Sincronizado
              </span>
              <h2 className="text-lg sm:text-xl font-cinzel font-black uppercase tracking-wider text-[#f5ecda]">
                Meus Decks na Nuvem
              </h2>
              <p className="text-xs font-lore text-[#b8aa93]">
                Salve, carregue e organize seus decks oficiais sincronizados com sua conta.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-[2px] bg-[#17121e] border border-[#c8a252]/30 text-[#dfd4be] hover:text-[#f5ecda] hover:bg-[#3b151e] transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* ÁREA DE SALVAR O DECK ATUAL */}
        <div className="p-4 bg-[#120e17]/90 border-b border-[#c8a252]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-cinzel font-bold uppercase tracking-wider text-[#dfd4be]">Deck em Edição:</span>
            <span className="text-xs font-mono font-bold bg-[#1e170f] text-[#e8c367] border border-[#c8a252]/40 px-2 py-0.5 rounded-[2px]">
              {currentMainDeck.length} cartas
            </span>
            {currentSideDeck.length > 0 && (
              <span className="text-xs font-mono font-bold bg-[#17121e] text-[#dfd4be] border border-[#c8a252]/25 px-2 py-0.5 rounded-[2px]">
                +{currentSideDeck.length} side
              </span>
            )}
            {detectedHero && (
              <span className="text-xs font-lore text-[#b8aa93] hidden sm:inline">
                ({detectedHero.name})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-initial min-w-[260px]">
            <input
              type="text"
              placeholder="Nome do deck (ex: Insanis Controle)"
              value={deckNameInput}
              onChange={(e) => setDeckNameInput(e.target.value)}
              className="bg-[#09070c] border border-[#c8a252]/32 rounded-[2px] px-3 py-1.5 text-xs font-lore text-[#f5ecda] placeholder:text-[#7c7060] flex-1 min-w-0 outline-none focus:border-[#e8c367] transition"
            />
            <button
              onClick={handleSaveCurrentDeck}
              disabled={isSaving || currentMainDeck.length === 0}
              className={`px-4 py-1.5 rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1.5 transition shrink-0 ${
                currentMainDeck.length > 0
                  ? 'ld-forged-cta cursor-pointer'
                  : 'bg-[#17121e] text-[#7c7060] border border-[#c8a252]/18 cursor-not-allowed'
              }`}
            >
              <Save size={13} />
              <span>{isSaving ? 'Salvando...' : 'Salvar Deck'}</span>
            </button>
          </div>
        </div>

        {/* AVISO SE NÃO ESTIVER LOGADO */}
        {!user && (
          <div className="mx-4 sm:mx-6 mt-4 p-4 rounded-[3px] bg-[#1b150e] border border-[#c8a252]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle size={20} className="text-[#e8c367] shrink-0" />
              <div className="text-xs font-lore text-[#dfd4be]">
                <span className="font-cinzel font-bold text-[#f5ecda] uppercase tracking-wider block">Acesse sua Conta</span>
                Conecte-se com seu Apelido ou E-mail para salvar e carregar seus decks na nuvem em qualquer dispositivo.
              </div>
            </div>
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-[2px] text-[11px] font-cinzel font-bold uppercase tracking-wider ld-forged-cta transition flex items-center gap-2 cursor-pointer"
            >
              <LogIn size={14} />
              <span>Entrar na Conta</span>
            </button>
          </div>
        )}

        {/* LISTA DE DECKS SALVOS */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center h-48 text-[#b8aa93] font-lore text-sm">
              Carregando seus decks salvos...
            </div>
          ) : decks.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-56 text-center text-[#b8aa93]">
              <Layers size={36} className="text-[#c8a252]/45 mb-2" />
              <p className="text-sm font-cinzel font-bold text-[#f5ecda]">Você ainda não tem decks salvos na nuvem.</p>
              <p className="text-xs font-lore text-[#8e8270] max-w-sm mt-1">
                Monte seu deck no construtor e use o campo acima para salvar com um nome personalizado.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {decks.map((deck) => (
                <div
                  key={deck.id}
                  className="bg-[#120e17] border border-[#c8a252]/28 hover:border-[#e8c367]/60 rounded-[3px] p-3 sm:p-4 flex flex-col justify-between transition group shadow-md"
                >
                  <div className="flex items-start gap-3">
                    {/* MINIATURA DA CAPA */}
                    <div className="w-14 h-20 rounded-[2px] overflow-hidden bg-[#09070c] border border-[#c8a252]/30 shrink-0 flex items-center justify-center">
                      {deck.coverImageUrl ? (
                        <img src={deck.coverImageUrl} alt={deck.name} className="w-full h-full object-cover" />
                      ) : (
                        <Layers size={20} className="text-[#c8a252]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm sm:text-base font-cinzel font-bold text-[#f5ecda] truncate group-hover:text-[#e8c367] transition">
                        {deck.name}
                      </h4>
                      {deck.heroName && (
                        <span className="text-xs font-lore text-[#b8aa93] block truncate">
                          Herói: {deck.heroName}
                        </span>
                      )}
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-[2px] bg-[#1e170f] text-[#e8c367] border border-[#c8a252]/35">
                          {deck.cardCount || deck.mainDeckCodes.length} cartas
                        </span>
                        {deck.sideDeckCodes?.length > 0 && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-[2px] bg-[#17121e] text-[#dfd4be] border border-[#c8a252]/22">
                            +{deck.sideDeckCodes.length} side
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* AÇÕES */}
                  <div className="mt-3 pt-3 border-t border-[#c8a252]/20 flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleLoadSavedDeck(deck)}
                      className="flex-1 px-3 py-1.5 rounded-[2px] ld-forged-cta font-cinzel font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                      title="Carregar este deck no Construtor"
                    >
                      <Play size={12} />
                      <span>Carregar</span>
                    </button>

                    <button
                      onClick={() => handleCopyDeckCodes(deck)}
                      className="p-1.5 rounded-[2px] bg-[#17121e] hover:bg-[#241b13] border border-[#c8a252]/30 text-[#dfd4be] hover:text-[#e8c367] transition cursor-pointer"
                      title="Copiar códigos do deck"
                    >
                      {copiedId === deck.id ? <Check size={14} className="text-[#6ee7b7]" /> : <Copy size={14} />}
                    </button>

                    <button
                      onClick={() => {
                        if (confirmDeleteId === deck.id) {
                          deleteDeck(deck.id);
                          setConfirmDeleteId(null);
                        } else {
                          setConfirmDeleteId(deck.id);
                          setTimeout(() => setConfirmDeleteId(null), 3000);
                        }
                      }}
                      className={`p-1.5 rounded-[2px] border transition cursor-pointer ${
                        confirmDeleteId === deck.id 
                          ? 'bg-[#7f2634] border-[#d97785] text-white animate-pulse' 
                          : 'bg-[#17121e] border-[#c8a252]/25 hover:bg-[#3b151e] hover:text-[#f2a3ae] text-[#b8aa93]'
                      }`}
                      title={confirmDeleteId === deck.id ? 'Confirmar exclusão?' : 'Excluir deck'}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="p-3 sm:p-4 bg-[#120e17] border-t border-[#c8a252]/25 flex items-center justify-between text-xs font-lore text-[#b8aa93]">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-[#c8a252]" />
            <span>Decks salvos incluem tanto o Main Deck quanto o Side Deck.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-[2px] bg-[#17121e] hover:bg-[#241b13] border border-[#c8a252]/35 text-[#f5ecda] font-cinzel font-bold uppercase tracking-wider text-[11px] transition cursor-pointer"
          >
            Fechar
          </button>
        </div>

      </div>
    </div>
  );
};
