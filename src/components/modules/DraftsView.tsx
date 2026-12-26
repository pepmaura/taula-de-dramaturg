import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  GitCompare,
  Lock,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { DraftPhase } from '../../types/play';
import { comparePlays } from '../../utils/diffEngine';
import { exportPlayBackupJSON } from '../../utils/exporters';

const PHASE_TAGS: Array<{ id: DraftPhase['phaseTag']; label: string; color: string }> = [
  { id: 'escaleta', label: 'Escaleta / V0', color: '#6b7280' },
  { id: 'esborrany', label: 'Esborrany', color: '#7c5cff' },
  { id: 'revisio', label: 'Revisió d’estructura', color: '#0f7a8a' },
  { id: 'lectura', label: 'Lectura de taula', color: '#c98a0b' },
  { id: 'assaig', label: 'Versió d’assajos', color: '#dd6b20' },
  { id: 'definitiva', label: 'Versió estrena / definitiva', color: '#2f855a' },
];

export function DraftsView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const drafts = usePlayStore((s) => s.drafts);
  const createDraftPhase = usePlayStore((s) => s.createDraftPhase);
  const togglePinDraft = usePlayStore((s) => s.togglePinDraft);
  const deleteDraft = usePlayStore((s) => s.deleteDraft);
  const restoreFromDraft = usePlayStore((s) => s.restoreFromDraft);
  const forkDraftAsNewPlay = usePlayStore((s) => s.forkDraftAsNewPlay);
  const duplicatePlayAsNewCopy = usePlayStore((s) => s.duplicatePlayAsNewCopy);

  const [phaseName, setPhaseName] = useState('');
  const [phaseTag, setPhaseTag] = useState<DraftPhase['phaseTag']>('esborrany');
  const [pinned, setPinned] = useState(true);
  const [notes, setNotes] = useState('');

  // Visual Diff state
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('CURRENT');

  const diffResult = useMemo(() => {
    if (!play || !compareLeftId) return null;
    const leftPlay =
      compareLeftId === 'CURRENT' ? play : drafts.find((d) => d.id === compareLeftId)?.snapshot;
    const rightPlay =
      compareRightId === 'CURRENT' ? play : drafts.find((d) => d.id === compareRightId)?.snapshot;
    if (!leftPlay || !rightPlay) return null;
    return comparePlays(leftPlay, rightPlay);
  }, [play, drafts, compareLeftId, compareRightId]);

  if (!play) return null;

  const handleSavePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    await createDraftPhase({
      phaseName: phaseName.trim() || `Esborrany ${drafts.length + 1}`,
      phaseTag,
      pinned,
      notes,
    });
    setPhaseName('');
    setNotes('');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              {t.draftsTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Fixa fites immutables de cada fase de reescriptura, compara canvis línia a línia o crea còpies independents de l’obra.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => duplicatePlayAsNewCopy(play.id)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <Copy className="h-3.5 w-3.5 text-[var(--accent)]" /> Duplicar obra sencera
            </button>
            <button
              type="button"
              onClick={() => exportPlayBackupJSON(play, drafts)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <Download className="h-3.5 w-3.5" /> Còpia completa (.taula.json)
            </button>
          </div>
        </div>

        {/* Create / Pin New Rewriting Phase Form */}
        <form
          onSubmit={handleSavePhase}
          className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-panel)] p-5 shadow-md"
        >
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Lock className="h-4 w-4 text-[var(--accent)]" />
            Desar i fixar una nova fase de reescriptura
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <input
              type="text"
              value={phaseName}
              onChange={(e) => setPhaseName(e.target.value)}
              placeholder="Nom de la fase (p. ex. 2n Esborrany — Nou final acte II)"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] md:col-span-5"
            />
            <select
              value={phaseTag}
              onChange={(e) => setPhaseTag(e.target.value as DraftPhase['phaseTag'])}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] md:col-span-3"
            >
              {PHASE_TAGS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] md:col-span-2">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              Fixar fase (protegida)
            </label>
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] md:col-span-2"
            >
              <Plus className="h-4 w-4" /> Guardar fase
            </button>
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes d’aquesta reescriptura: què ha canviat o què vols conservar fixat..."
            className="mt-3 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
        </form>

        {/* Timeline of Saved Drafts & Pinned Phases */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Historial d’esborranys i fases ({drafts.length})
            </h3>
            {drafts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                Encara no has fixat cap esborrany d’aquesta obra.
              </div>
            ) : (
              drafts.map((d) => {
                const tagMeta = PHASE_TAGS.find((t) => t.id === d.phaseTag) || {
                  label: d.phaseTag,
                  color: '#6b7280',
                };
                return (
                  <div
                    key={d.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      d.pinned
                        ? 'border-[var(--accent)]/50 bg-[var(--bg-panel)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-panel)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: tagMeta.color }}
                          >
                            {tagMeta.label}
                          </span>
                          {d.pinned && (
                            <span className="flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                              <Pin className="h-2.5 w-2.5" /> Fixada
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {new Date(d.createdAt).toLocaleString('ca-ES')}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">{d.phaseName}</h4>
                        {d.notes && <p className="mt-1 text-xs text-[var(--text-secondary)]">{d.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePinDraft(d.id)}
                        title={d.pinned ? 'Desfixar fase' : 'Fixar fase'}
                        className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent)]"
                      >
                        {d.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                      <span>
                        {d.wordCount} paraules · {d.sceneCount} escenes · {d.characterCount} personatges
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareLeftId(d.id);
                            setCompareRightId('CURRENT');
                          }}
                          className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)]"
                        >
                          <GitCompare className="h-3 w-3" /> Comparar
                        </button>
                        <button
                          type="button"
                          onClick={() => forkDraftAsNewPlay(d.id, `${play.title} (${d.phaseName})`)}
                          className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)]"
                        >
                          <Copy className="h-3 w-3" /> Bifurcar obra
                        </button>
                        <button
                          type="button"
                          onClick={() => restoreFromDraft(d.id)}
                          className="flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                        >
                          <RotateCcw className="h-3 w-3" /> Restaurar
                        </button>
                        {!d.pinned && (
                          <button
                            type="button"
                            onClick={() => deleteDraft(d.id)}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Visual Diff Comparator */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 lg:col-span-6">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <GitCompare className="h-4 w-4 text-[var(--accent)]" />
              Comparador visual entre fases (Diff)
            </div>

            <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={compareLeftId}
                onChange={(e) => setCompareLeftId(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="">Selecciona versió base...</option>
                {drafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.phaseName} ({new Date(d.createdAt).toLocaleDateString('ca-ES')})
                  </option>
                ))}
              </select>
              <select
                value={compareRightId}
                onChange={(e) => setCompareRightId(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="CURRENT">Manuscrit actual (en edició)</option>
                {drafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.phaseName} ({new Date(d.createdAt).toLocaleDateString('ca-ES')})
                  </option>
                ))}
              </select>
            </div>

            {diffResult ? (
              <div>
                <div className="mb-2 flex items-center gap-3 text-xs">
                  <span className="font-semibold text-emerald-400">+{diffResult.addedLines} línies afegides</span>
                  <span className="font-semibold text-rose-400">-{diffResult.removedLines} línies eliminades</span>
                </div>
                <div className="max-h-[460px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 font-mono text-[11px] leading-relaxed">
                  {diffResult.changes.map((chg, idx) => (
                    <pre
                      key={idx}
                      className={`m-0 whitespace-pre-wrap px-1.5 py-0.5 ${
                        chg.added
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : chg.removed
                            ? 'bg-rose-500/15 text-rose-300 line-through'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {chg.added ? '+ ' : chg.removed ? '- ' : '  '}
                      {chg.value}
                    </pre>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
                Tria una fase a l’esquerra (o prem «Comparar» en qualsevol esborrany) per veure totes les diferències línia per línia.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
