import { useState } from 'react';
import { Check, MapPin, Plus, Trash2 } from 'lucide-react';
import { useT } from '../../i18n/translations';
import { NOTE_CATEGORY_META, usePlayStore } from '../../store/usePlayStore';
import type { NoteCategory } from '../../types/play';

export function NotesView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const addNote = usePlayStore((s) => s.addNote);
  const updateNote = usePlayStore((s) => s.updateNote);
  const deleteNote = usePlayStore((s) => s.deleteNote);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const setActiveModule = usePlayStore((s) => s.setActiveModule);

  const [filterCat, setFilterCat] = useState<NoteCategory | 'all'>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoteCategory>('direccio');
  const [sceneId, setSceneId] = useState('');

  if (!play) return null;

  const allScenes = play.acts.flatMap((a) => a.scenes.map((sc) => ({ actTitle: a.title, scene: sc })));
  const selectedSceneId = sceneId || allScenes[0]?.scene.id || '';

  const filteredNotes = play.notes.filter((n) => (filterCat === 'all' ? true : n.category === filterCat));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    addNote({
      sceneId: selectedSceneId,
      category,
      title: title.trim() || 'Nota',
      body: body.trim(),
    });
    setTitle('');
    setBody('');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{t.notesTitle}</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Filtra totes les notes de direcció, ritme, escenografia i repartiment abans d’un passi o una reescriptura.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filterCat === 'all'
                  ? 'bg-[var(--accent)] text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]'
              }`}
            >
              Totes ({play.notes.length})
            </button>
            {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  filterCat === cat
                    ? 'bg-[var(--accent)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: NOTE_CATEGORY_META[cat].color }} />
                {NOTE_CATEGORY_META[cat].label}
              </button>
            ))}
          </div>
        </div>

        {/* New Note Form */}
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 md:grid-cols-12"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Títol de la nota..."
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-4"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as NoteCategory)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-3"
          >
            {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {NOTE_CATEGORY_META[cat].label}
              </option>
            ))}
          </select>
          <select
            value={selectedSceneId}
            onChange={(e) => setSceneId(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-3"
          >
            {allScenes.map(({ actTitle, scene }) => (
              <option key={scene.id} value={scene.id}>
                {actTitle} · {scene.title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="flex items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] md:col-span-2"
          >
            <Plus className="h-4 w-4" /> Afegir
          </button>
          <textarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Detall de la nota..."
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-12"
          />
        </form>

        {/* Notes Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredNotes.map((note) => {
            const meta = NOTE_CATEGORY_META[note.category];
            const sceneInfo = allScenes.find((s) => s.scene.id === note.sceneId);
            return (
              <div
                key={note.id}
                className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 ${
                  note.resolved ? 'opacity-55' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                    <h3 className={`text-sm font-bold text-[var(--text-primary)] ${note.resolved ? 'line-through' : ''}`}>
                      {note.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateNote(note.id, { resolved: !note.resolved })}
                      title="Marcar com resolta"
                      className={`rounded p-1 ${
                        note.resolved ? 'bg-emerald-500/20 text-emerald-400' : 'text-[var(--text-muted)] hover:text-emerald-400'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNote(note.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {note.body && <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">{note.body}</p>}
                <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                  <span>
                    {meta.label} · {new Date(note.createdAt).toLocaleString('ca-ES')}
                  </span>
                  {sceneInfo && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveScene(note.sceneId, note.blockId);
                        setActiveModule('escriptura');
                      }}
                      className="flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                    >
                      <MapPin className="h-3 w-3" />
                      {sceneInfo.scene.title}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
