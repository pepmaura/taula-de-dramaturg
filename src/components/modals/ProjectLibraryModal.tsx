import { useRef, useState } from 'react';
import { AlertCircle, BookOpen, Copy, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { PLAY_TEMPLATES } from '../../data/templates';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import { getPlayWordCount } from '../../utils/analytics';
import { importFileToPlay } from '../../utils/importers';
import { ModalDialog } from '../common/ModalDialog';

interface ProjectLibraryModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProjectLibraryModal({ open, onClose }: ProjectLibraryModalProps) {
  const { t } = useT();
  const plays = usePlayStore((s) => s.plays);
  const activePlayId = usePlayStore((s) => s.activePlayId);
  const googleToken = usePlayStore((s) => s.googleToken);
  const setActivePlay = usePlayStore((s) => s.setActivePlay);
  const createNewPlay = usePlayStore((s) => s.createNewPlay);
  const duplicatePlayAsNewCopy = usePlayStore((s) => s.duplicatePlayAsNewCopy);
  const deletePlay = usePlayStore((s) => s.deletePlay);
  const importPlayResult = usePlayStore((s) => s.importPlayResult);
  const showToast = usePlayStore((s) => s.showToast);

  const [tab, setTab] = useState<'list' | 'new'>('list');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [templateId, setTemplateId] = useState(PLAY_TEMPLATES[0].id);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [alsoTrashDrive, setAlsoTrashDrive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await createNewPlay(title || 'Nova obra', author, templateId);
    setTitle('');
    setAuthor('');
    setTab('list');
    onClose();
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImporting(true);
    try {
      const res = await importFileToPlay(file);
      await importPlayResult(res.play, res.drafts);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error en importar el fitxer';
      setImportError(msg);
      showToast(msg);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={t.libraryModalTitle}
      subtitle={t.libraryModalSubtitle}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`rounded-md px-3 py-1 font-medium ${
              tab === 'list' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            {t.libraryMyPlays} ({plays.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`flex items-center gap-1 rounded-md px-3 py-1 font-medium ${
              tab === 'new' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" /> {t.libraryNewPlay}
          </button>
        </div>

        <div>
          <label className={`flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] ${importing ? 'pointer-events-none opacity-60' : ''}`}>
            <input
              ref={fileRef}
              type="file"
              accept=".docx,.doc,.fountain,.txt,.json"
              onChange={handleImport}
              className="sr-only"
            />
            {importing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" /> {t.libraryImporting}
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5 text-[var(--accent)]" /> {t.libraryImportBtn}
              </>
            )}
          </label>
        </div>
      </div>

      {importError && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{importError}</span>
        </div>
      )}

      {tab === 'list' ? (
        <div className="space-y-2.5">
          {plays.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center">
              <p className="text-xs text-[var(--text-secondary)]">{t.libraryEmpty}</p>
              <button
                type="button"
                onClick={() => setTab('new')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" /> {t.libraryCreateFirst}
              </button>
            </div>
          ) : (
            plays.map((p) => {
              const isActive = p.id === activePlayId;
              const isConfirming = confirmDeleteId === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isConfirming
                      ? 'border-rose-500/50 bg-rose-500/5'
                      : isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await setActivePlay(p.id);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                        <span className="truncate text-sm font-bold text-[var(--text-primary)]">{p.title}</span>
                        {isActive && (
                          <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-white">
                            Activa
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                        {p.currentPhaseLabel} · {getPlayWordCount(p)} paraules · {p.characters.length} personatges · Actualitzat{' '}
                        {new Date(p.updatedAt).toLocaleDateString('ca-ES')}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => duplicatePlayAsNewCopy(p.id)}
                        title="Fer una còpia independent d’aquesta obra"
                        className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Duplicar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(isConfirming ? null : p.id);
                          setAlsoTrashDrive(false);
                        }}
                        title="Eliminar obra de la biblioteca"
                        className="flex items-center gap-1 rounded-lg border border-rose-500/30 px-2 py-1.5 text-[11px] text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Eliminar</span>
                      </button>
                    </div>
                  </div>

                  {isConfirming && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/25 pt-2.5 text-xs">
                      <div className="space-y-1">
                        <div className="font-semibold text-rose-300">
                          Eliminar «{p.title}» i tots els seus esborranys locals?
                        </div>
                        {googleToken && p.driveFileId && (
                          <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={alsoTrashDrive}
                              onChange={(e) => setAlsoTrashDrive(e.target.checked)}
                            />
                            Enviar també el fitxer a la paperera de Google Drive
                          </label>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          Cancel·lar
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deletePlay(p.id, alsoTrashDrive);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                        >
                          Sí, eliminar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Títol de l’obra</label>
              <input
                type="text"
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. El jardí dels silencis"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Autoria</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="El teu nom"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block font-semibold text-[var(--text-secondary)]">Tria una plantilla dramatúrgica</label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PLAY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    templateId === tpl.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="font-bold text-[var(--text-primary)]">{tpl.name}</div>
                  <div className="mt-0.5 text-[11px] font-medium text-[var(--accent)]">{tpl.subtitle}</div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTab('list')}
              className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-[var(--text-secondary)]"
            >
              Cancel·lar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-5 py-2 font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Crear obra
            </button>
          </div>
        </form>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
        <span>{t.settingsFossTitle} · © 2026 Josep R. Cerdà (pepmaura)</span>
        <div className="flex flex-wrap gap-3">
          <a
            href="./presentacio.html"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {t.landingTutorialLink}
          </a>
          <a
            href="https://github.com/pepmaura/taula-de-dramaturg"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {t.settingsFossRepo}
          </a>
          <a
            href="https://github.com/pepmaura/taula-de-dramaturg/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {t.settingsFossIssues}
          </a>
          <a
            href="https://github.com/pepmaura/taula-de-dramaturg/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {t.settingsFossLicense}
          </a>
        </div>
      </div>
    </ModalDialog>
  );
}
