import { useCallback, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Clock,
  FileText,
  GripVertical,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { Act, Character, Scene } from '../../types/play';
import { estimateScenePages, estimateSceneSeconds, formatDuration, getSceneWordCount } from '../../utils/analytics';

const ACT_DROP_PREFIX = 'act-drop:';

/**
 * Custom collision detection: prioritizes the exact card or Act container under the pointer
 * (so dragging into another Act—even empty or with fast drags—never snaps back to the source Act).
 */
const theatricalCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) {
    // Prefer a specific scene card if pointer is over one; otherwise use the Act container
    const sceneHit = pointerCollisions.find((c) => !String(c.id).startsWith(ACT_DROP_PREFIX));
    return sceneHit ? [sceneHit] : [pointerCollisions[0]];
  }
  const rectCollisions = rectIntersection(args);
  if (rectCollisions.length > 0) {
    const sceneHit = rectCollisions.find((c) => !String(c.id).startsWith(ACT_DROP_PREFIX));
    return sceneHit ? [sceneHit] : [rectCollisions[0]];
  }
  return closestCenter(args);
};

interface SortableSceneCardProps {
  act: Act;
  allActs: Act[];
  scene: Scene;
  sceneIndex: number;
  totalInAct: number;
  characters: Character[];
  onOpen: () => void;
  onUpdateMeta: (updates: { title?: string; synopsis?: string }) => void;
  onDiscard: () => void;
  onMoveToAct: (targetActId: string) => void;
  onStepMove: (direction: -1 | 1) => void;
}

function SortableSceneCard({
  act,
  allActs,
  scene,
  sceneIndex,
  totalInAct,
  characters,
  onOpen,
  onUpdateMeta,
  onDiscard,
  onMoveToAct,
  onStepMove,
}: SortableSceneCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: scene.id,
    data: { type: 'scene', actId: act.id, sceneIndex },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  const presentCharIds = new Set(
    scene.blocks
      .filter((b) => (b.type === 'dialogue' || b.type === 'aside') && b.characterId)
      .map((b) => b.characterId!)
  );
  const presentChars = characters.filter((c) => presentCharIds.has(c.id));
  const words = getSceneWordCount(scene);
  const pages = estimateScenePages(scene);
  const duration = estimateSceneSeconds(scene);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex flex-col rounded-xl border bg-[var(--bg-panel)] p-4 shadow-sm ${
        isOver
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--accent)]/60'
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="touch-none cursor-grab rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent)] active:cursor-grabbing"
            title="Arrossega aquí per moure l’escena a qualsevol posició o acte"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span
            {...attributes}
            {...listeners}
            className="touch-none cursor-grab rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)] active:cursor-grabbing"
            title="Arrossega per moure"
          >
            #{sceneIndex + 1}
          </span>
          <input
            type="text"
            value={scene.title}
            onChange={(e) => onUpdateMeta({ title: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[var(--text-primary)] outline-none focus:underline"
          />
        </div>
        <div className="flex items-center gap-0.5">
          {totalInAct > 1 && (
            <>
              <button
                type="button"
                disabled={sceneIndex === 0}
                onClick={() => onStepMove(-1)}
                title="Moure escena abans"
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)] disabled:opacity-25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={sceneIndex === totalInAct - 1}
                onClick={() => onStepMove(1)}
                title="Moure escena després"
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)] disabled:opacity-25"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onDiscard}
            title="Enviar a la calaixera de descarts"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-amber-400"
          >
            <Archive className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <textarea
        rows={2}
        value={scene.synopsis}
        onChange={(e) => onUpdateMeta({ synopsis: e.target.value })}
        placeholder="Sinopsi breu o objectiu dramàtic de l’escena..."
        className="mb-3 w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--accent)]"
      />

      {/* Character chips */}
      <div className="mb-3 flex flex-wrap gap-1">
        {presentChars.length === 0 ? (
          <span className="text-[11px] italic text-[var(--text-muted)]">Cap personatge amb rèplica</span>
        ) : (
          presentChars.map((ch) => (
            <span
              key={ch.id}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
              style={{ backgroundColor: ch.color }}
              title={ch.name}
            >
              {ch.monogram} · {ch.name}
            </span>
          ))
        )}
      </div>

      {/* Metrics & Actions */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <FileText className="h-3 w-3" /> {pages} pàg. ({words} par.)
          </span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" /> ~{formatDuration(duration)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {allActs.length > 1 && (
            <select
              value={act.id}
              onChange={(e) => onMoveToAct(e.target.value)}
              title="Moure escena a un altre acte"
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
            >
              {allActs.map((a) => (
                <option key={a.id} value={a.id}>
                  → {a.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onOpen}
            className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
          >
            Obrir
          </button>
        </div>
      </div>
    </div>
  );
}

interface DroppableActSectionProps {
  act: Act;
  allActs: Act[];
  characters: Character[];
  isHighlightedAct: boolean;
  onRenameAct: (title: string) => void;
  onAddScene: () => void;
  onDeleteAct: () => void;
  onOpenScene: (sceneId: string) => void;
  onUpdateSceneMeta: (sceneId: string, upd: { title?: string; synopsis?: string }) => void;
  onDiscardScene: (sceneId: string) => void;
  onMoveSceneToAct: (sceneId: string, targetActId: string) => void;
  onReorderSceneStep: (fromIdx: number, toIdx: number) => void;
}

function DroppableActSection({
  act,
  allActs,
  characters,
  isHighlightedAct,
  onRenameAct,
  onAddScene,
  onDeleteAct,
  onOpenScene,
  onUpdateSceneMeta,
  onDiscardScene,
  onMoveSceneToAct,
  onReorderSceneStep,
}: DroppableActSectionProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${ACT_DROP_PREFIX}${act.id}`,
    data: { type: 'act', actId: act.id },
  });

  const activeDrop = isOver || isHighlightedAct;

  return (
    <section
      ref={setNodeRef}
      className={`rounded-2xl border p-4 transition-colors ${
        activeDrop
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35 ring-1 ring-[var(--accent)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]'
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-[var(--accent)]" />
          <input
            type="text"
            value={act.title}
            onChange={(e) => onRenameAct(e.target.value)}
            className="bg-transparent text-base font-bold tracking-wide text-[var(--text-primary)] uppercase outline-none focus:underline"
          />
          <span className="rounded-full bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
            {act.scenes.length} {act.scenes.length === 1 ? 'escena' : 'escenes'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddScene();
            }}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <Plus className="h-3.5 w-3.5" /> Afegir escena
          </button>
          {allActs.length > 1 && (
            <button
              type="button"
              onClick={onDeleteAct}
              title="Eliminar acte"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-panel)] hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <SortableContext items={act.scenes.map((s) => s.id)} strategy={rectSortingStrategy}>
        {act.scenes.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] py-8 text-center text-xs text-[var(--text-muted)]">
            <span>Arrossega aquí una escena o afegeix-ne una de nova.</span>
            <button
              type="button"
              onClick={onAddScene}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Afegir escena a {act.title}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {act.scenes.map((scene, sIdx) => (
              <SortableSceneCard
                key={scene.id}
                act={act}
                allActs={allActs}
                scene={scene}
                sceneIndex={sIdx}
                totalInAct={act.scenes.length}
                characters={characters}
                onOpen={() => onOpenScene(scene.id)}
                onUpdateMeta={(upd) => onUpdateSceneMeta(scene.id, upd)}
                onDiscard={() => onDiscardScene(scene.id)}
                onMoveToAct={(targetActId) => onMoveSceneToAct(scene.id, targetActId)}
                onStepMove={(dir) => onReorderSceneStep(sIdx, sIdx + dir)}
              />
            ))}
          </div>
        )}
      </SortableContext>
    </section>
  );
}

export function StructureView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const addAct = usePlayStore((s) => s.addAct);
  const renameAct = usePlayStore((s) => s.renameAct);
  const deleteAct = usePlayStore((s) => s.deleteAct);
  const addScene = usePlayStore((s) => s.addScene);
  const updateSceneMeta = usePlayStore((s) => s.updateSceneMeta);
  const discardScene = usePlayStore((s) => s.discardScene);
  const restoreDiscardedSnippet = usePlayStore((s) => s.restoreDiscardedSnippet);
  const deleteDiscardedSnippet = usePlayStore((s) => s.deleteDiscardedSnippet);
  const reorderScenesInAct = usePlayStore((s) => s.reorderScenesInAct);
  const moveSceneToAct = usePlayStore((s) => s.moveSceneToAct);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const setActiveModule = usePlayStore((s) => s.setActiveModule);
  const showToast = usePlayStore((s) => s.showToast);

  const [tab, setTab] = useState<'board' | 'discarded'>('board');
  const [draggingSceneId, setDraggingSceneId] = useState<string | null>(null);
  const [hoveredActId, setHoveredActId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const findSceneLocation = useCallback(
    (sceneId: string): { actId: string; index: number; scene: Scene } | null => {
      if (!play) return null;
      for (const act of play.acts) {
        const idx = act.scenes.findIndex((s) => s.id === sceneId);
        if (idx !== -1) return { actId: act.id, index: idx, scene: act.scenes[idx] };
      }
      return null;
    },
    [play]
  );

  if (!play) return null;

  const totalScenes = play.acts.reduce((sum, a) => sum + a.scenes.length, 0);
  const totalEstimatedSec = play.acts.reduce(
    (s, a) => s + a.scenes.reduce((ss, sc) => ss + estimateSceneSeconds(sc), 0),
    0
  );

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingSceneId(String(event.active.id));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { over } = event;
    if (!over) {
      setHoveredActId(null);
      return;
    }
    const overId = String(over.id);
    if (overId.startsWith(ACT_DROP_PREFIX)) {
      setHoveredActId(overId.slice(ACT_DROP_PREFIX.length));
    } else {
      const loc = findSceneLocation(overId);
      setHoveredActId(loc?.actId || null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingSceneId(null);
    setHoveredActId(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const sourceLoc = findSceneLocation(activeId);
    if (!sourceLoc) return;

    if (overId.startsWith(ACT_DROP_PREFIX)) {
      const targetActId = overId.slice(ACT_DROP_PREFIX.length);
      if (targetActId !== sourceLoc.actId) {
        moveSceneToAct(activeId, targetActId);
      }
      return;
    }

    const targetLoc = findSceneLocation(overId);
    if (!targetLoc) return;

    if (sourceLoc.actId === targetLoc.actId) {
      reorderScenesInAct(sourceLoc.actId, sourceLoc.index, targetLoc.index);
    } else {
      moveSceneToAct(activeId, targetLoc.actId, targetLoc.index);
    }
  };

  const draggedScene = draggingSceneId ? findSceneLocation(draggingSceneId)?.scene || null : null;

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] p-6">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{t.structureTitle}</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {play.acts.length} {play.acts.length === 1 ? 'acte' : 'actes'} · {totalScenes}{' '}
              {totalScenes === 1 ? 'escena' : 'escenes'} · Durada estimada total:{' '}
              <strong>~{formatDuration(totalEstimatedSec)}</strong> · Arrossega per <strong>⋮⋮</strong> o pel número d’escena per reordenar o canviar d’acte.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('board')}
                className={`rounded-md px-3 py-1 font-medium ${
                  tab === 'board' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                Tauler d’estructura
              </button>
              <button
                type="button"
                onClick={() => setTab('discarded')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium ${
                  tab === 'discarded' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Archive className="h-3.5 w-3.5" />
                Calaixera de descarts ({play.discarded.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => addAct()}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-4 w-4" /> Nou acte
            </button>
          </div>
        </div>

        {tab === 'board' ? (
          <DndContext
            sensors={sensors}
            collisionDetection={theatricalCollisionDetection}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={() => {
              setDraggingSceneId(null);
              setHoveredActId(null);
            }}
          >
            <div className="space-y-6">
              {play.acts.map((act) => (
                <DroppableActSection
                  key={act.id}
                  act={act}
                  allActs={play.acts}
                  characters={play.characters}
                  isHighlightedAct={Boolean(draggingSceneId) && hoveredActId === act.id}
                  onRenameAct={(t) => renameAct(act.id, t)}
                  onAddScene={() => {
                    addScene(act.id);
                    showToast(`Nova escena afegida a «${act.title}»!`);
                  }}
                  onDeleteAct={() => deleteAct(act.id)}
                  onOpenScene={(sceneId) => {
                    setActiveScene(sceneId);
                    setActiveModule('escriptura');
                  }}
                  onUpdateSceneMeta={(sceneId, upd) => updateSceneMeta(sceneId, upd)}
                  onDiscardScene={(sceneId) => discardScene(act.id, sceneId)}
                  onMoveSceneToAct={(sceneId, targetActId) => moveSceneToAct(sceneId, targetActId)}
                  onReorderSceneStep={(fromIdx, toIdx) => reorderScenesInAct(act.id, fromIdx, toIdx)}
                />
              ))}
            </div>

            <DragOverlay>
              {draggedScene ? (
                <div className="w-80 rounded-xl border-2 border-[var(--accent)] bg-[var(--bg-panel)] p-4 shadow-2xl">
                  <div className="flex items-center gap-2">
                    <GripVertical className="h-4 w-4 text-[var(--accent)]" />
                    <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {draggedScene.title}
                    </span>
                  </div>
                  {draggedScene.synopsis && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {draggedScene.synopsis}
                    </p>
                  )}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          /* Calaixera de descarts */
          <div className="space-y-3">
            {play.discarded.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-12 text-center text-sm text-[var(--text-muted)]">
                La calaixera de descarts és buida. Qualsevol escena o rèplica que enviïs aquí quedarà salvada per recuperar-la quan vulguis.
              </div>
            ) : (
              play.discarded.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
                        {item.kind === 'scene' ? 'Escena descartada' : 'Fragment'}
                      </span>
                      <h3 className="font-semibold text-[var(--text-primary)]">{item.title}</h3>
                      <span className="text-xs text-[var(--text-muted)]">
                        {new Date(item.discardedAt).toLocaleString('ca-ES')}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-3 text-xs text-[var(--text-secondary)]">
                      {item.blocks.map((b) => (b.characterName ? `${b.characterName}: ${b.text}` : b.text)).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => restoreDiscardedSnippet(item.id, play.acts[0]?.id || '')}
                      className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Recuperar
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDiscardedSnippet(item.id)}
                      className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
