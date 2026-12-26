import { useState } from 'react';
import { Plus, X, MapPin } from 'lucide-react';
import { useT } from '../../i18n/translations';
import { NOTE_CATEGORY_META, usePlayStore } from '../../store/usePlayStore';
import type { NoteCategory } from '../../types/play';

interface SceneNotesSidebarProps {
  sceneId: string;
  activeBlockId: string | null;
  draftNoteForBlockId: string | null;
  onClearDraftBlock: () => void;
}

export function SceneNotesSidebar({
  sceneId,
  activeBlockId,
  draftNoteForBlockId,
  onClearDraftBlock,
}: SceneNotesSidebarProps) {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const addNote = usePlayStore((s) => s.addNote);
  const deleteNote = usePlayStore((s) => s.deleteNote);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);

  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoteCategory>('ritme');

  const showForm = isAdding || Boolean(draftNoteForBlockId);

  if (!play) return null;

  const sceneNotes = play.notes.filter((n) => n.sceneId === sceneId);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    addNote({
      sceneId,
      blockId: draftNoteForBlockId || activeBlockId || undefined,
      category,
      title: title.trim() || 'Nota d’escena',
      body: body.trim(),
    });
    setTitle('');
    setBody('');
    setIsAdding(false);
    onClearDraftBlock();
  };

  return (
    <aside className="no-print flex w-72 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <span className="text-[11px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          {t.notesHeader}
        </span>
        <button
          type="button"
          onClick={() => setIsAdding((v) => !v)}
          title={t.notesAdd}
          className="rounded-md border border-[var(--border-strong)] p-1 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {showForm && (
          <form
            onSubmit={handleSave}
            className="space-y-2 rounded-xl border border-[var(--accent)]/60 bg-[var(--bg-panel)] p-3 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--accent)]">
                {draftNoteForBlockId ? t.notesAnchored : t.notesNew}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  onClearDraftBlock();
                }}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    category === cat
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]'
                      : 'bg-[var(--bg-app)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: NOTE_CATEGORY_META[cat].color }}
                  />
                  {NOTE_CATEGORY_META[cat].label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Títol breu..."
              autoFocus
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Observació de direcció, ritme o dramatúrgia..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--accent)] py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Desar nota
            </button>
          </form>
        )}

        {sceneNotes.length === 0 && !showForm ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            Encara no hi ha notes en aquesta escena. Fes clic a <strong>+</strong> o sobre qualsevol rèplica per ancorar-ne una.
          </div>
        ) : (
          sceneNotes.map((note) => {
            const meta = NOTE_CATEGORY_META[note.category];
            const timeStr = new Date(note.createdAt).toLocaleTimeString('ca-ES', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={note.id}
                onClick={() => note.blockId && setActiveScene(sceneId, note.blockId)}
                className={`group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 transition-colors hover:border-[var(--border-strong)] ${
                  note.blockId ? 'cursor-pointer' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                      title={meta.label}
                    />
                    <h4 className="text-xs font-semibold leading-snug text-[var(--text-primary)]">{note.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNote(note.id);
                    }}
                    aria-label="Eliminar nota"
                    className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {note.body && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{note.body}</p>
                )}
                <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span>{timeStr} · {meta.label}</span>
                  {note.blockId && (
                    <span className="flex items-center gap-0.5 text-[var(--accent)]">
                      <MapPin className="h-2.5 w-2.5" />
                      Ancorada
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
