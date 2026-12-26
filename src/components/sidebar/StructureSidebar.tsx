import { useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  Plus,
  Trash2,
  Users,
  Sparkles,
  X,
} from 'lucide-react';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';

export function StructureSidebar() {
  const { t } = useT();
  const plays = usePlayStore((s) => s.plays);
  const activePlayId = usePlayStore((s) => s.activePlayId);
  const activeSceneId = usePlayStore((s) => s.activeSceneId);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const setActiveModule = usePlayStore((s) => s.setActiveModule);
  const addAct = usePlayStore((s) => s.addAct);
  const deleteAct = usePlayStore((s) => s.deleteAct);
  const addScene = usePlayStore((s) => s.addScene);
  const deleteScene = usePlayStore((s) => s.deleteScene);
  const discardScene = usePlayStore((s) => s.discardScene);

  const [collapsed, setCollapsed] = useState(false);
  const [expandedActs, setExpandedActs] = useState<Record<string, boolean>>({});
  const [confirmDeleteSceneId, setConfirmDeleteSceneId] = useState<string | null>(null);

  const play = plays.find((p) => p.id === activePlayId);
  if (!play) return null;

  if (collapsed) {
    return (
      <aside className="no-print flex w-10 shrink-0 flex-col items-center border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] py-3">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Mostrar estructura"
          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  const isActOpen = (actId: string) => expandedActs[actId] ?? true;

  const activeActId =
    play.acts.find((a) => a.scenes.some((sc) => sc.id === activeSceneId))?.id ||
    play.acts[play.acts.length - 1]?.id ||
    null;

  const handleAddSceneToAct = (actId: string) => {
    setExpandedActs((prev) => ({ ...prev, [actId]: true }));
    addScene(actId);
  };

  return (
    <aside className="no-print flex w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none">
      {/* Project Header */}
      <div className="flex items-start justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
            {t.sidebarProject}
          </div>
          <div className="mt-0.5 truncate text-sm font-semibold text-[var(--text-primary)]">{play.title}</div>
          <div className="mt-0.5 truncate text-[11px] text-[var(--accent)]">{play.currentPhaseLabel}</div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title={t.sidebarHide}
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Structure Tree */}
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div className="mb-2 space-y-1.5 px-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
              ESTRUCTURA
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => addAct()}
              title="Afegir un nou acte"
              className="flex items-center justify-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3 text-[var(--accent)]" />
              Acte
            </button>
            <button
              type="button"
              disabled={!activeActId}
              onClick={() => activeActId && handleAddSceneToAct(activeActId)}
              title="Afegir una escena a l’acte actual"
              className="flex items-center justify-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <Plus className="h-3 w-3 text-[var(--accent)]" />
              Escena
            </button>
          </div>
        </div>

        {/* Fixed front-matter shortcuts */}
        <div className="mb-3 space-y-0.5">
          <button
            type="button"
            onClick={() => setActiveModule('fitxa')}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
          >
            <FileText className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>{t.sidebarDossier}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('personatges')}
            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
          >
            <span className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Personatges</span>
            </span>
            <span className="text-[10px] text-[var(--text-muted)]">{play.characters.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('fitxa')}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>{t.sidebarStage}</span>
          </button>
        </div>

        {/* Acts & Scenes */}
        <div className="space-y-1.5">
          {play.acts.map((act) => {
            const open = isActOpen(act.id);
            return (
              <div key={act.id}>
                <div className="group flex items-center justify-between rounded-lg px-1.5 py-1 hover:bg-[var(--bg-panel-hover)]">
                  <button
                    type="button"
                    onClick={() => setExpandedActs((prev) => ({ ...prev, [act.id]: !open }))}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {open ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{act.title}</span>
                    <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                      {act.scenes.length} {act.scenes.length === 1 ? 'esc.' : 'esc.'}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleAddSceneToAct(act.id)}
                      title={`Afegir escena a ${act.title}`}
                      className="rounded p-0.5 text-[var(--text-muted)] opacity-70 transition-opacity hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] hover:opacity-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    {play.acts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteAct(act.id)}
                        title={`Eliminar ${act.title}`}
                        className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {open && (
                  <div className="mt-0.5 ml-3 space-y-0.5 border-l border-[var(--border-subtle)] pl-2">
                    {act.scenes.map((scene, sIdx) => {
                      const isActive = scene.id === activeSceneId;
                      const isConfirming = confirmDeleteSceneId === scene.id;
                      return (
                        <div key={scene.id} className="space-y-1">
                          <div
                            className={`group/scene flex items-center justify-between gap-1 rounded-md px-1.5 py-1 text-xs transition-colors ${
                              isActive
                                ? 'bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveScene(scene.id);
                                setActiveModule('escriptura');
                              }}
                              className="min-w-0 flex-1 truncate px-0.5 py-0.5 text-left"
                            >
                              {sIdx + 1}. {scene.title}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteSceneId(isConfirming ? null : scene.id);
                              }}
                              title={`Eliminar o descartar «${scene.title}»`}
                              aria-label={`Eliminar escena ${scene.title}`}
                              className={`rounded p-1 text-[var(--text-muted)] transition-opacity hover:bg-rose-500/15 hover:text-rose-400 ${
                                isActive || isConfirming ? 'opacity-80' : 'opacity-0 group-hover/scene:opacity-100'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>

                          {isConfirming && (
                            <div className="flex items-center gap-1 rounded-md border border-rose-500/35 bg-[var(--bg-panel)] p-1.5 text-[10px]">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteScene(act.id, scene.id);
                                  setConfirmDeleteSceneId(null);
                                }}
                                className="flex-1 rounded bg-rose-600 px-1.5 py-1 font-semibold text-white hover:bg-rose-500"
                              >
                                Eliminar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  discardScene(act.id, scene.id);
                                  setConfirmDeleteSceneId(null);
                                }}
                                className="flex-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-1 font-semibold text-amber-300 hover:bg-amber-500/25"
                                title="Guardar a la calaixera de descarts"
                              >
                                Descarts
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSceneId(null)}
                                aria-label="Cancel·lar"
                                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleAddSceneToAct(act.id)}
                      title={`Afegir una nova escena a ${act.title}`}
                      className="mt-0.5 flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-left text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent)]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Afegir escena</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer shortcuts: Structure board & Discarded drawer */}
      <div className="border-t border-[var(--border-subtle)] p-2.5 space-y-1">
        <button
          type="button"
          onClick={() => setActiveModule('estructura')}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5" />
            <span>Tauler d’escenes</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveModule('estructura')}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <Archive className="h-3.5 w-3.5" />
            <span>Calaixera de descarts</span>
          </span>
          {play.discarded.length > 0 && (
            <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] font-medium text-amber-300">
              {play.discarded.length}
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
