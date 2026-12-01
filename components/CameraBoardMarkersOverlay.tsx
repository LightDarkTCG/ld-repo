import React, { useMemo, useRef, useState } from 'react';
import { Plus, Minus, Trash2, X, Copy, Sparkles } from 'lucide-react';
import { ArchetypeData } from '../types';

export type BoardMarkerKind = 'life' | 'attack' | 'ct' | 'archetype';

export interface CameraBoardMarker {
  id: string;
  kind: BoardMarkerKind;
  x: number; // 0..100 integer percentage relative to camera viewport
  y: number; // 0..100 integer percentage relative to camera viewport
  value?: number;
  archetypeName?: string;
  archetypeImageUrl?: string;
}

export interface CameraBoardMarkersOverlayProps {
  markers: CameraBoardMarker[];
  archetypes: ArchetypeData[];
  canEdit: boolean;
  onChangeMarkers: (nextMarkers: CameraBoardMarker[]) => void;
  paletteBottomClass?: string;
  paletteAlign?: 'left' | 'right';
}

// Static Tailwind percentage classes (0% to 100%) so markers position cleanly with zero inline styles
const LEFT_PCT_CLASSES: Record<number, string> = {
  0: 'left-[0%]', 1: 'left-[1%]', 2: 'left-[2%]', 3: 'left-[3%]', 4: 'left-[4%]',
  5: 'left-[5%]', 6: 'left-[6%]', 7: 'left-[7%]', 8: 'left-[8%]', 9: 'left-[9%]',
  10: 'left-[10%]', 11: 'left-[11%]', 12: 'left-[12%]', 13: 'left-[13%]', 14: 'left-[14%]',
  15: 'left-[15%]', 16: 'left-[16%]', 17: 'left-[17%]', 18: 'left-[18%]', 19: 'left-[19%]',
  20: 'left-[20%]', 21: 'left-[21%]', 22: 'left-[22%]', 23: 'left-[23%]', 24: 'left-[24%]',
  25: 'left-[25%]', 26: 'left-[26%]', 27: 'left-[27%]', 28: 'left-[28%]', 29: 'left-[29%]',
  30: 'left-[30%]', 31: 'left-[31%]', 32: 'left-[32%]', 33: 'left-[33%]', 34: 'left-[34%]',
  35: 'left-[35%]', 36: 'left-[36%]', 37: 'left-[37%]', 38: 'left-[38%]', 39: 'left-[39%]',
  40: 'left-[40%]', 41: 'left-[41%]', 42: 'left-[42%]', 43: 'left-[43%]', 44: 'left-[44%]',
  45: 'left-[45%]', 46: 'left-[46%]', 47: 'left-[47%]', 48: 'left-[48%]', 49: 'left-[49%]',
  50: 'left-[50%]', 51: 'left-[51%]', 52: 'left-[52%]', 53: 'left-[53%]', 54: 'left-[54%]',
  55: 'left-[55%]', 56: 'left-[56%]', 57: 'left-[57%]', 58: 'left-[58%]', 59: 'left-[59%]',
  60: 'left-[60%]', 61: 'left-[61%]', 62: 'left-[62%]', 63: 'left-[63%]', 64: 'left-[64%]',
  65: 'left-[65%]', 66: 'left-[66%]', 67: 'left-[67%]', 68: 'left-[68%]', 69: 'left-[69%]',
  70: 'left-[70%]', 71: 'left-[71%]', 72: 'left-[72%]', 73: 'left-[73%]', 74: 'left-[74%]',
  75: 'left-[75%]', 76: 'left-[76%]', 77: 'left-[77%]', 78: 'left-[78%]', 79: 'left-[79%]',
  80: 'left-[80%]', 81: 'left-[81%]', 82: 'left-[82%]', 83: 'left-[83%]', 84: 'left-[84%]',
  85: 'left-[85%]', 86: 'left-[86%]', 87: 'left-[87%]', 88: 'left-[88%]', 89: 'left-[89%]',
  90: 'left-[90%]', 91: 'left-[91%]', 92: 'left-[92%]', 93: 'left-[93%]', 94: 'left-[94%]',
  95: 'left-[95%]', 96: 'left-[96%]', 97: 'left-[97%]', 98: 'left-[98%]', 99: 'left-[99%]',
  100: 'left-[100%]'
};

const TOP_PCT_CLASSES: Record<number, string> = {
  0: 'top-[0%]', 1: 'top-[1%]', 2: 'top-[2%]', 3: 'top-[3%]', 4: 'top-[4%]',
  5: 'top-[5%]', 6: 'top-[6%]', 7: 'top-[7%]', 8: 'top-[8%]', 9: 'top-[9%]',
  10: 'top-[10%]', 11: 'top-[11%]', 12: 'top-[12%]', 13: 'top-[13%]', 14: 'top-[14%]',
  15: 'top-[15%]', 16: 'top-[16%]', 17: 'top-[17%]', 18: 'top-[18%]', 19: 'top-[19%]',
  20: 'top-[20%]', 21: 'top-[21%]', 22: 'top-[22%]', 23: 'top-[23%]', 24: 'top-[24%]',
  25: 'top-[25%]', 26: 'top-[26%]', 27: 'top-[27%]', 28: 'top-[28%]', 29: 'top-[29%]',
  30: 'top-[30%]', 31: 'top-[31%]', 32: 'top-[32%]', 33: 'top-[33%]', 34: 'top-[34%]',
  35: 'top-[35%]', 36: 'top-[36%]', 37: 'top-[37%]', 38: 'top-[38%]', 39: 'top-[39%]',
  40: 'top-[40%]', 41: 'top-[41%]', 42: 'top-[42%]', 43: 'top-[43%]', 44: 'top-[44%]',
  45: 'top-[45%]', 46: 'top-[46%]', 47: 'top-[47%]', 48: 'top-[48%]', 49: 'top-[49%]',
  50: 'top-[50%]', 51: 'top-[51%]', 52: 'top-[52%]', 53: 'top-[53%]', 54: 'top-[54%]',
  55: 'top-[55%]', 56: 'top-[56%]', 57: 'top-[57%]', 58: 'top-[58%]', 59: 'top-[59%]',
  60: 'top-[60%]', 61: 'top-[61%]', 62: 'top-[62%]', 63: 'top-[63%]', 64: 'top-[64%]',
  65: 'top-[65%]', 66: 'top-[66%]', 67: 'top-[67%]', 68: 'top-[68%]', 69: 'top-[69%]',
  70: 'top-[70%]', 71: 'top-[71%]', 72: 'top-[72%]', 73: 'top-[73%]', 74: 'top-[74%]',
  75: 'top-[75%]', 76: 'top-[76%]', 77: 'top-[77%]', 78: 'top-[78%]', 79: 'top-[79%]',
  80: 'top-[80%]', 81: 'top-[81%]', 82: 'top-[82%]', 83: 'top-[83%]', 84: 'top-[84%]',
  85: 'top-[85%]', 86: 'top-[86%]', 87: 'top-[87%]', 88: 'top-[88%]', 89: 'top-[89%]',
  90: 'top-[90%]', 91: 'top-[91%]', 92: 'top-[92%]', 93: 'top-[93%]', 94: 'top-[94%]',
  95: 'top-[95%]', 96: 'top-[96%]', 97: 'top-[97%]', 98: 'top-[98%]', 99: 'top-[99%]',
  100: 'top-[100%]'
};

const clampPct = (val: number): number => Math.max(3, Math.min(97, Math.round(val)));

const MARKER_META: Record<
  Exclude<BoardMarkerKind, 'archetype'>,
  { label: string; shortLabel: string; ballClass: string; defaultValue: number }
> = {
  attack: {
    label: 'Ataque',
    shortLabel: 'ATK',
    ballClass: 'bg-blue-600 ring-1 ring-blue-200/85 text-white',
    defaultValue: 5
  },
  life: {
    label: 'Vida',
    shortLabel: 'HP',
    ballClass: 'bg-red-600 ring-1 ring-red-200/85 text-white',
    defaultValue: 5
  },
  ct: {
    label: 'CT',
    shortLabel: 'CT',
    ballClass: 'bg-purple-600 ring-1 ring-purple-200/85 text-white',
    defaultValue: 5
  }
};

export const CameraBoardMarkersOverlay: React.FC<CameraBoardMarkersOverlayProps> = ({
  markers,
  archetypes,
  canEdit,
  onChangeMarkers,
  paletteBottomClass = 'bottom-2.5',
  paletteAlign = 'right'
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [showArchetypePicker, setShowArchetypePicker] = useState(false);
  const [archetypeFilter, setArchetypeFilter] = useState('');
  const [isPaletteDragging, setIsPaletteDragging] = useState(false);
  const [isDragOverBoard, setIsDragOverBoard] = useState(false);

  // Local smooth drag state (commits to Firestore only on pointerup)
  const [draggingMarker, setDraggingMarker] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  const dragMetaRef = useRef<{
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    lastX: number;
    lastY: number;
  } | null>(null);

  const sortedArchetypes = useMemo(() => {
    const q = archetypeFilter.trim().toLowerCase();
    return [...archetypes]
      .filter((a) => Boolean(a.name))
      .filter((a) => (!q ? true : a.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        const aHasImg = a.imageUrl ? 0 : 1;
        const bHasImg = b.imageUrl ? 0 : 1;
        if (aHasImg !== bHasImg) return aHasImg - bHasImg;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
  }, [archetypes, archetypeFilter]);

  const selectedMarker = useMemo(
    () => markers.find((m) => m.id === selectedMarkerId) || null,
    [markers, selectedMarkerId]
  );

  const clientToPercent = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 50, y: 50 };
    }
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return { x: clampPct(x), y: clampPct(y) };
  };

  const spawnMarker = (
    kind: BoardMarkerKind,
    coords?: { x: number; y: number },
    archetype?: ArchetypeData
  ) => {
    if (!canEdit) return;
    const stagger = (markers.length % 7) * 4;
    const x = coords ? clampPct(coords.x) : clampPct(24 + stagger);
    const y = coords ? clampPct(coords.y) : clampPct(30 + (markers.length % 5) * 5);

    const newMarker: CameraBoardMarker = {
      id: `mk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x,
      y,
      ...(kind === 'archetype'
        ? {
            archetypeName: archetype?.name || 'Arquétipo',
            archetypeImageUrl: archetype?.imageUrl || ''
          }
        : {
            value: MARKER_META[kind].defaultValue
          })
    };

    onChangeMarkers([...markers, newMarker]);
    setSelectedMarkerId(newMarker.id);
    if (kind === 'archetype') {
      setShowArchetypePicker(false);
    }
  };

  const updateMarkerValue = (id: string, nextVal: number) => {
    if (!canEdit) return;
    const clamped = Math.max(-99, Math.min(999, Math.round(nextVal)));
    onChangeMarkers(
      markers.map((m) => (m.id === id ? { ...m, value: clamped } : m))
    );
  };

  const duplicateMarker = (marker: CameraBoardMarker) => {
    if (!canEdit) return;
    const copy: CameraBoardMarker = {
      ...marker,
      id: `mk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      x: clampPct(marker.x + 4),
      y: clampPct(marker.y + 4)
    };
    onChangeMarkers([...markers, copy]);
    setSelectedMarkerId(copy.id);
  };

  const removeMarker = (id: string) => {
    if (!canEdit) return;
    onChangeMarkers(markers.filter((m) => m.id !== id));
    if (selectedMarkerId === id) setSelectedMarkerId(null);
  };

  const clearAllMarkers = () => {
    if (!canEdit || markers.length === 0) return;
    onChangeMarkers([]);
    setSelectedMarkerId(null);
  };

  // --- HTML5 DRAG-AND-DROP FROM PALETTE DIRECTLY ONTO CAMERA ---
  const handlePaletteDragStart = (
    e: React.DragEvent,
    payload: { kind: BoardMarkerKind; archetypeName?: string; archetypeImageUrl?: string }
  ) => {
    if (!canEdit) return;
    setIsPaletteDragging(true);
    try {
      e.dataTransfer.setData('application/x-ld-board-marker', JSON.stringify(payload));
      e.dataTransfer.effectAllowed = 'copy';
    } catch {
      // fallback if dataTransfer restricted
    }
  };

  const handlePaletteDragEnd = () => {
    setIsPaletteDragging(false);
    setIsDragOverBoard(false);
  };

  const handleBoardDragOver = (e: React.DragEvent) => {
    if (!canEdit) return;
    if (isPaletteDragging || e.dataTransfer.types.includes('application/x-ld-board-marker')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOverBoard) setIsDragOverBoard(true);
    }
  };

  const handleBoardDragLeave = () => {
    if (isDragOverBoard) setIsDragOverBoard(false);
  };

  const handleBoardDrop = (e: React.DragEvent) => {
    if (!canEdit) return;
    setIsPaletteDragging(false);
    setIsDragOverBoard(false);
    const raw = e.dataTransfer.getData('application/x-ld-board-marker');
    if (!raw) return;
    e.preventDefault();
    try {
      const parsed = JSON.parse(raw) as {
        kind: BoardMarkerKind;
        archetypeName?: string;
        archetypeImageUrl?: string;
      };
      const coords = clientToPercent(e.clientX, e.clientY);
      spawnMarker(
        parsed.kind,
        coords,
        parsed.kind === 'archetype'
          ? {
              name: parsed.archetypeName || 'Arquétipo',
              imageUrl: parsed.archetypeImageUrl || '',
              description: ''
            }
          : undefined
      );
    } catch {
      // ignore malformed drop payload
    }
  };

  // --- POINTER DRAG FOR REPOSITIONING PLACED MARKERS (MOUSE + MOBILE TOUCH) ---
  const handleMarkerPointerDown = (e: React.PointerEvent<HTMLButtonElement>, marker: CameraBoardMarker) => {
    if (!canEdit) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragMetaRef.current = {
      id: marker.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      lastX: marker.x,
      lastY: marker.y
    };
  };

  const handleMarkerPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || !canEdit) return;
    const dx = Math.abs(e.clientX - meta.startClientX);
    const dy = Math.abs(e.clientY - meta.startClientY);
    if (!meta.moved && dx + dy > 4) {
      meta.moved = true;
    }
    if (meta.moved) {
      const coords = clientToPercent(e.clientX, e.clientY);
      meta.lastX = coords.x;
      meta.lastY = coords.y;
      setDraggingMarker({ id: meta.id, x: coords.x, y: coords.y });
    }
  };

  const handleMarkerPointerUp = (e: React.PointerEvent<HTMLButtonElement>, marker: CameraBoardMarker) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.id !== marker.id) return;
    try {
      e.currentTarget.releasePointerCapture(meta.pointerId);
    } catch {
      // ignore
    }
    dragMetaRef.current = null;

    if (meta.moved) {
      const nextX = meta.lastX;
      const nextY = meta.lastY;
      setDraggingMarker(null);
      if (nextX !== marker.x || nextY !== marker.y) {
        onChangeMarkers(
          markers.map((m) => (m.id === marker.id ? { ...m, x: nextX, y: nextY } : m))
        );
      }
    } else {
      setDraggingMarker(null);
      setSelectedMarkerId((prev) => (prev === marker.id ? null : marker.id));
    }
  };

  return (
    <div
      ref={overlayRef}
      onDragOver={handleBoardDragOver}
      onDragLeave={handleBoardDragLeave}
      onDrop={handleBoardDrop}
      onClick={() => {
        if (selectedMarkerId) setSelectedMarkerId(null);
        if (showArchetypePicker) setShowArchetypePicker(false);
      }}
      className={`absolute inset-0 z-20 ${
        canEdit && isPaletteDragging ? 'pointer-events-auto' : 'pointer-events-none'
      } ${
        isDragOverBoard
          ? 'ring-2 ring-inset ring-amber-400/80 bg-amber-400/5'
          : isPaletteDragging
            ? 'ring-1 ring-inset ring-amber-300/40'
            : ''
      }`}
    >

      {/* PLACED MINIMALIST MARKERS OVERLAY (VISIBLE TO PLAYERS, JUDGES & SPECTATORS) */}
      {markers.map((marker) => {
        const isDraggingThis = draggingMarker?.id === marker.id;
        const posX = clampPct(isDraggingThis ? draggingMarker.x : marker.x);
        const posY = clampPct(isDraggingThis ? draggingMarker.y : marker.y);
        const leftCls = LEFT_PCT_CLASSES[posX] || 'left-[50%]';
        const topCls = TOP_PCT_CLASSES[posY] || 'top-[50%]';
        const isSelected = canEdit && selectedMarkerId === marker.id;

        if (marker.kind === 'archetype') {
          return (
            <button
              key={marker.id}
              type="button"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => handleMarkerPointerDown(e, marker)}
              onPointerMove={handleMarkerPointerMove}
              onPointerUp={(e) => handleMarkerPointerUp(e, marker)}
              title={marker.archetypeName || 'Arquétipo'}
              className={`absolute ${leftCls} ${topCls} -translate-x-1/2 -translate-y-1/2 select-none touch-none transition-transform ${
                canEdit
                  ? 'pointer-events-auto cursor-grab active:cursor-grabbing hover:scale-125'
                  : 'pointer-events-none'
              } ${isDraggingThis ? 'scale-125 z-40' : 'z-25'} ${
                isSelected ? 'ring-2 ring-amber-400 rounded-full bg-black/50 p-0.5' : ''
              }`}
            >
              {marker.archetypeImageUrl ? (
                <img
                  src={marker.archetypeImageUrl}
                  alt={marker.archetypeName || 'Arquétipo'}
                  draggable={false}
                  className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] object-contain drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] pointer-events-none"
                />
              ) : (
                <span className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px] rounded-full bg-amber-600 ring-1 ring-amber-200 text-white text-[9px] font-black flex items-center justify-center shadow-[0_1px_5px_rgba(0,0,0,0.9)]">
                  {(marker.archetypeName || 'A').charAt(0).toUpperCase()}
                </span>
              )}
            </button>
          );
        }

        const meta = MARKER_META[marker.kind];
        const displayVal = typeof marker.value === 'number' ? marker.value : meta.defaultValue;
        const isWideNum = String(displayVal).length >= 3;

        return (
          <button
            key={marker.id}
            type="button"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => handleMarkerPointerDown(e, marker)}
            onPointerMove={handleMarkerPointerMove}
            onPointerUp={(e) => handleMarkerPointerUp(e, marker)}
            title={`${meta.label}: ${displayVal}${canEdit ? ' (arraste para mover ou clique para editar)' : ''}`}
            className={`absolute ${leftCls} ${topCls} -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center font-sans font-black leading-none select-none touch-none shadow-[0_1px_5px_rgba(0,0,0,0.92)] transition-transform ${
              meta.ballClass
            } ${
              isWideNum
                ? 'min-w-[22px] h-[19px] sm:min-w-[25px] sm:h-[21px] px-1 text-[9px] sm:text-[10px]'
                : 'w-[19px] h-[19px] sm:w-[21px] sm:h-[21px] text-[10px] sm:text-[11px]'
            } ${
              canEdit
                ? 'pointer-events-auto cursor-grab active:cursor-grabbing hover:scale-125'
                : 'pointer-events-none'
            } ${isDraggingThis ? 'scale-125 z-40' : 'z-25'} ${
              isSelected ? 'ring-2 ring-amber-300 scale-125' : ''
            }`}
          >
            {displayVal}
          </button>
        );
      })}

      {/* COMPACT FLOATING QUICK-EDIT BAR FOR SELECTED MARKER (EDITORS ONLY) */}
      {canEdit && selectedMarker && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-1 px-2 py-1 rounded-xl bg-[#090514]/95 backdrop-blur-md border border-amber-400/60 shadow-2xl animate-in fade-in zoom-in-95 duration-100"
        >
          {selectedMarker.kind === 'archetype' ? (
            <div className="flex items-center gap-1.5 pr-1">
              {selectedMarker.archetypeImageUrl && (
                <img
                  src={selectedMarker.archetypeImageUrl}
                  alt=""
                  className="w-4 h-4 object-contain"
                />
              )}
              <span className="text-[10px] font-bold text-amber-200 max-w-[110px] truncate">
                {selectedMarker.archetypeName}
              </span>
            </div>
          ) : (
            <>
              <span
                className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                  MARKER_META[selectedMarker.kind].ballClass
                }`}
              />
              <span className="text-[9px] font-mono font-bold text-slate-300 uppercase hidden sm:inline">
                {MARKER_META[selectedMarker.kind].shortLabel}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateMarkerValue(selectedMarker.id, (selectedMarker.value ?? 0) - 5)
                }
                className="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-mono font-black text-slate-200"
                title="-5"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() =>
                  updateMarkerValue(selectedMarker.id, (selectedMarker.value ?? 0) - 1)
                }
                className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                title="-1"
              >
                <Minus size={10} />
              </button>
              <input
                type="number"
                value={selectedMarker.value ?? 0}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    updateMarkerValue(selectedMarker.id, parsed);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setSelectedMarkerId(null);
                }}
                className="w-9 bg-black border border-white/25 rounded text-center text-[11px] font-mono font-black text-white py-0.5 outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() =>
                  updateMarkerValue(selectedMarker.id, (selectedMarker.value ?? 0) + 1)
                }
                className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                title="+1"
              >
                <Plus size={10} />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateMarkerValue(selectedMarker.id, (selectedMarker.value ?? 0) + 5)
                }
                className="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-mono font-black text-slate-200"
                title="+5"
              >
                +5
              </button>
            </>
          )}

          <div className="w-px h-4 bg-white/15 mx-0.5" />

          <button
            type="button"
            onClick={() => duplicateMarker(selectedMarker)}
            className="p-1 rounded hover:bg-white/10 text-cyan-300"
            title="Duplicar marcador"
          >
            <Copy size={11} />
          </button>
          <button
            type="button"
            onClick={() => removeMarker(selectedMarker.id)}
            className="p-1 rounded hover:bg-red-900/60 text-red-400"
            title="Remover marcador"
          >
            <Trash2 size={11} />
          </button>
          <button
            type="button"
            onClick={() => setSelectedMarkerId(null)}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
            title="Fechar"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {/* MINIMALIST DRAG-AND-DROP MARKER PALETTE (PLAYERS & JUDGES ONLY) */}
      {canEdit && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${paletteBottomClass} ${paletteAlign === 'left' ? 'left-2.5' : 'right-2.5'} z-[40] pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-xl bg-black/82 backdrop-blur-md border border-white/15 shadow-lg`}
        >
          {/* Ataque (Bola Azul) */}
          <button
            type="button"
            draggable
            onDragStart={(e) => handlePaletteDragStart(e, { kind: 'attack' })}
            onDragEnd={handlePaletteDragEnd}
            onClick={() => spawnMarker('attack')}
            title="Ataque (bola azul) — arraste para a carta ou clique para adicionar"
            className="w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-full bg-blue-600 hover:bg-blue-500 ring-1 ring-blue-200/80 text-white text-[8px] font-black flex items-center justify-center cursor-grab active:cursor-grabbing shadow transition hover:scale-110"
          >
            AT
          </button>

          {/* Vida (Bola Vermelha) */}
          <button
            type="button"
            draggable
            onDragStart={(e) => handlePaletteDragStart(e, { kind: 'life' })}
            onDragEnd={handlePaletteDragEnd}
            onClick={() => spawnMarker('life')}
            title="Vida (bola vermelha) — arraste para a carta ou clique para adicionar"
            className="w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-full bg-red-600 hover:bg-red-500 ring-1 ring-red-200/80 text-white text-[8px] font-black flex items-center justify-center cursor-grab active:cursor-grabbing shadow transition hover:scale-110"
          >
            HP
          </button>

          {/* CT (Bola Roxa) */}
          <button
            type="button"
            draggable
            onDragStart={(e) => handlePaletteDragStart(e, { kind: 'ct' })}
            onDragEnd={handlePaletteDragEnd}
            onClick={() => spawnMarker('ct')}
            title="CT (bola roxa) — arraste para a carta ou clique para adicionar"
            className="w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-full bg-purple-600 hover:bg-purple-500 ring-1 ring-purple-200/80 text-white text-[8px] font-black flex items-center justify-center cursor-grab active:cursor-grabbing shadow transition hover:scale-110"
          >
            CT
          </button>

          {/* Arquétipo Picker Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowArchetypePicker((v) => !v)}
              title="Adicionar marcador de Arquétipo (ícones PNG oficiais)"
              className={`h-5 sm:h-[22px] px-1.5 rounded-lg border text-[9px] font-bold flex items-center gap-1 transition ${
                showArchetypePicker
                  ? 'bg-amber-500 border-amber-200 text-slate-950 font-black'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-amber-400/40 text-amber-200'
              }`}
            >
              <Sparkles size={10} />
              <span className="hidden sm:inline">Arq</span>
            </button>

            {showArchetypePicker && (
              <div
                className={`absolute bottom-full ${paletteAlign === 'left' ? 'left-0' : 'right-0'} mb-2 z-[70] w-60 sm:w-64 bg-[#0b0718] border border-[#d4af37]/70 rounded-xl shadow-[0_18px_48px_rgba(0,0,0,0.96)] p-2 space-y-1.5 animate-in fade-in zoom-in-95 duration-100`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono font-bold text-amber-300 uppercase">
                    Arquétipos (clique ou arraste)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowArchetypePicker(false)}
                    className="text-slate-400 hover:text-white p-0.5"
                  >
                    <X size={11} />
                  </button>
                </div>

                <input
                  type="text"
                  value={archetypeFilter}
                  onChange={(e) => setArchetypeFilter(e.target.value)}
                  placeholder="Filtrar arquétipo..."
                  className="w-full bg-black/80 border border-purple-500/40 rounded-lg px-2 py-1 text-[10px] text-white outline-none focus:border-amber-400"
                />

                <div className="max-h-40 overflow-y-auto grid grid-cols-4 gap-1 pr-0.5">
                  {sortedArchetypes.length === 0 ? (
                    <div className="col-span-4 text-center py-2 text-[10px] text-slate-500">
                      Nenhum arquétipo encontrado
                    </div>
                  ) : (
                    sortedArchetypes.map((arch) => (
                      <button
                        key={arch.name}
                        type="button"
                        draggable
                        onDragStart={(e) =>
                          handlePaletteDragStart(e, {
                            kind: 'archetype',
                            archetypeName: arch.name,
                            archetypeImageUrl: arch.imageUrl || ''
                          })
                        }
                        onDragEnd={handlePaletteDragEnd}
                        onClick={() => spawnMarker('archetype', undefined, arch)}
                        title={arch.name}
                        className="flex flex-col items-center justify-center p-1 rounded-lg bg-slate-900/90 hover:bg-purple-900/70 border border-white/10 hover:border-amber-400/60 transition cursor-grab active:cursor-grabbing"
                      >
                        {arch.imageUrl ? (
                          <img
                            src={arch.imageUrl}
                            alt={arch.name}
                            draggable={false}
                            className="w-6 h-6 object-contain pointer-events-none"
                          />
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-amber-600/80 text-white text-[10px] font-black flex items-center justify-center">
                            {arch.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="text-[8px] text-slate-300 truncate max-w-full mt-0.5 leading-tight">
                          {arch.name}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Clear Board Markers Button (shown only when markers exist) */}
          {markers.length > 0 && (
            <button
              type="button"
              onClick={clearAllMarkers}
              title={`Limpar ${markers.length} marcador(es) deste campo`}
              className="p-1 rounded-lg bg-red-950/80 hover:bg-red-800 border border-red-500/40 text-red-300 transition"
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
