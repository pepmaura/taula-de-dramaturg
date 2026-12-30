import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageSquarePlus,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { getActiveAILabel, isAIProviderConfigured } from '../../services/aiProvider';
import { isChromeExtensionContext } from '../../services/authAdapter';
import {
  getBrowserAiState,
  subscribeBrowserAiState,
  type BrowserAiRuntimeState,
} from '../../services/browserWebLlm';
import {
  askGeminiNotebook,
  NOTEBOOK_STUDIO_PRESETS,
  resolveNotebookState,
} from '../../services/geminiNotebook';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { ExternalNotebookLink, PlayNotebookState, ResearchItem } from '../../types/play';
import { buildPlainNoteDocxBlob, buildResearchBundleDocxBlob } from '../../utils/exporters';

export function ResearchView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const activeSceneId = usePlayStore((s) => s.activeSceneId);
  const settings = usePlayStore((s) => s.settings);
  const addResearchItem = usePlayStore((s) => s.addResearchItem);
  const deleteResearchItem = usePlayStore((s) => s.deleteResearchItem);
  const addNote = usePlayStore((s) => s.addNote);
  const updateActivePlay = usePlayStore((s) => s.updateActivePlay);
  const saveToGoogleDocs = usePlayStore((s) => s.saveToGoogleDocs);
  const showToast = usePlayStore((s) => s.showToast);

  // Add source form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [type, setType] = useState<ResearchItem['type']>('text');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI Notebook chat state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [syncingBundle, setSyncingBundle] = useState(false);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [lastGDoc, setLastGDoc] = useState<{ name: string; url: string } | null>(null);
  const [nbTitle, setNbTitle] = useState('');
  const [nbUrl, setNbUrl] = useState('');
  const [browserAiState, setBrowserAiState] = useState<BrowserAiRuntimeState>(getBrowserAiState);

  useEffect(() => subscribeBrowserAiState(setBrowserAiState), []);

  const aiReady = isAIProviderConfigured(settings);
  const activeAiLabel = getActiveAILabel(settings);

  if (!play) return null;

  const notebook = resolveNotebookState(play);

  const updateNotebook = (patch: Partial<PlayNotebookState>) => {
    updateActivePlay((p) => {
      p.notebook = { ...resolveNotebookState(p), ...patch };
      return p;
    }, false);
  };

  const selectedIdsSet = new Set(notebook.selectedResearchIds);
  const activeResearchItems = play.research.filter((r) => selectedIdsSet.has(r.id));
  const totalActiveSources =
    activeResearchItems.length +
    (notebook.includeManuscript ? 1 : 0) +
    (notebook.includeDossierAndChars ? 1 : 0);

  const toggleResearchSelection = (id: string) => {
    const next = selectedIdsSet.has(id)
      ? notebook.selectedResearchIds.filter((x) => x !== id)
      : [...notebook.selectedResearchIds, id];
    updateNotebook({ selectedResearchIds: next });
  };

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !content.trim()) return;
    const prevIds = new Set(play.research.map((r) => r.id));
    addResearchItem({
      type,
      title: title.trim() || 'Documentació',
      content: content.trim(),
      sourceUrl: type === 'link' ? content.trim() : undefined,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    // Auto-select the newly created item inside the notebook
    setTimeout(() => {
      const updatedPlay = usePlayStore.getState().plays.find((p) => p.id === play.id);
      const added = updatedPlay?.research.find((r) => !prevIds.has(r.id));
      if (added) {
        updateNotebook({ selectedResearchIds: [...notebook.selectedResearchIds, added.id] });
      }
    }, 30);
    setTitle('');
    setContent('');
    setTagsText('');
    setShowAddForm(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prevIds = new Set(play.research.map((r) => r.id));
    const reader = new FileReader();
    reader.onload = () => {
      addResearchItem({
        type: file.type.includes('pdf') ? 'pdf' : 'image',
        title: file.name,
        content: String(reader.result || ''),
        tags: ['referència'],
      });
      setTimeout(() => {
        const updatedPlay = usePlayStore.getState().plays.find((p) => p.id === play.id);
        const added = updatedPlay?.research.find((r) => !prevIds.has(r.id));
        if (added) {
          updateNotebook({ selectedResearchIds: [...notebook.selectedResearchIds, added.id] });
        }
      }, 30);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAsk = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || asking) return;

    const userMsg = {
      id: crypto.randomUUID(),
      role: 'user' as const,
      content: q,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...notebook.messages, userMsg];
    updateNotebook({ messages: nextHistory });
    setQuestion('');
    setAsking(true);

    try {
      const res = await askGeminiNotebook({
        play,
        selectedResearch: activeResearchItems,
        includeManuscript: notebook.includeManuscript,
        includeDossierAndChars: notebook.includeDossierAndChars,
        history: notebook.messages,
        question: q,
        settings,
      });
      const aiMsg = {
        id: crypto.randomUUID(),
        role: 'assistant' as const,
        content: res.answer,
        createdAt: new Date().toISOString(),
        usedSourcesCount: res.usedSourcesCount,
        engineUsed: res.engineUsed,
      };
      updateNotebook({ messages: [...nextHistory, aiMsg] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error consultant el Quadern d’investigació');
      // Keep user message visible with inline error message
      updateNotebook({
        messages: [
          ...nextHistory,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: `⚠️ ${err instanceof Error ? err.message : 'No s’ha pogut obtenir resposta.'}`,
            createdAt: new Date().toISOString(),
          },
        ],
      });
    } finally {
      setAsking(false);
    }
  };

  const handleExportBundleToGDocs = async () => {
    setSyncingBundle(true);
    try {
      const blob = await buildResearchBundleDocxBlob(play);
      const res = await saveToGoogleDocs(`Fonts Investigació — ${play.title}`, blob);
      if (res) setLastGDoc(res);
    } finally {
      setSyncingBundle(false);
    }
  };

  const handleSaveMessageToGDocs = async (msgId: string, contentText: string) => {
    setSavingMsgId(msgId);
    try {
      const blob = await buildPlainNoteDocxBlob(play, `Quadern d’investigació — ${play.title}`, contentText);
      const res = await saveToGoogleDocs(`Quadern IA — ${play.title}`, blob);
      if (res) setLastGDoc(res);
    } finally {
      setSavingMsgId(null);
    }
  };

  const defaultSceneId = activeSceneId || play.acts[0]?.scenes[0]?.id || '';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)] lg:flex-row">
      {/* LEFT COLUMN: Fonts (NotebookLM Sources Sidebar) */}
      <aside className="flex max-h-[45vh] w-full shrink-0 flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] lg:max-h-none lg:w-96 lg:border-r lg:border-b-0">
        <div className="border-b border-[var(--border-subtle)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">{t.researchSourcesTitle}</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Marca les fonts actives per al Quadern IA ({totalActiveSources} seleccionades).
              </p>
            </div>
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Pujar PDF o imatge (Gemini els llegeix multimodalment; la IA local n’extreu el text)"
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                title="Afegir nota de text o enllaç"
                className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" /> Font
              </button>
            </div>
          </div>

          {/* Add source collapsible form */}
          {showAddForm && (
            <form onSubmit={handleAddSource} className="mt-3 space-y-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-panel)] p-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as ResearchItem['type'])}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1.5 text-[var(--text-primary)]"
                >
                  <option value="text">Nota / Cita de text</option>
                  <option value="link">Enllaç web</option>
                  <option value="image">URL d’imatge</option>
                </select>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="Etiquetes..."
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Títol de la font..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[var(--text-primary)]"
              />
              <textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={type === 'link' ? 'https://...' : 'Enganxa el text, fragment històric o documentació...'}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[var(--text-primary)]"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg px-2.5 py-1 text-[var(--text-muted)]"
                >
                  Cancel·lar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-white"
                >
                  Afegir font
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Sources list */}
        <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
          {/* Built-in Live Play Sources */}
          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5">
            <div className="text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
              Fonts vives de l’obra
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--bg-panel-hover)]">
              <input
                type="checkbox"
                checked={notebook.includeManuscript}
                onChange={(e) => updateNotebook({ includeManuscript: e.target.checked })}
              />
              <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="font-medium text-[var(--text-primary)]">Manuscrit complet ({play.acts.length} actes)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--bg-panel-hover)]">
              <input
                type="checkbox"
                checked={notebook.includeDossierAndChars}
                onChange={(e) => updateNotebook({ includeDossierAndChars: e.target.checked })}
              />
              <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="font-medium text-[var(--text-primary)]">
                Fitxa i personatges ({play.characters.length})
              </span>
            </label>
          </div>

          {/* Select All / None for Research items */}
          {play.research.length > 0 && (
            <div className="flex items-center justify-between px-1 pt-1 text-[11px] text-[var(--text-muted)]">
              <span>Documentació ({play.research.length})</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => updateNotebook({ selectedResearchIds: play.research.map((r) => r.id) })}
                  className="text-[var(--accent)] hover:underline"
                >
                  Totes
                </button>
                <button
                  type="button"
                  onClick={() => updateNotebook({ selectedResearchIds: [] })}
                  className="hover:underline"
                >
                  Cap
                </button>
              </div>
            </div>
          )}

          {/* Individual Research Cards */}
          {play.research.map((item) => {
            const checked = selectedIdsSet.has(item.id);
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 transition-colors ${
                  checked
                    ? 'border-[var(--accent)]/55 bg-[var(--bg-panel)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-panel)]/55 opacity-75'
                }`}
              >
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleResearchSelection(item.id)}
                    className="mt-1"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {item.type === 'image' ? (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      ) : item.type === 'link' ? (
                        <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      )}
                      <span className="truncate font-bold text-[var(--text-primary)]">{item.title}</span>
                    </div>

                    {item.type === 'image' ? (
                      <img
                        src={item.content}
                        alt={item.title}
                        className="mt-2 max-h-28 w-full rounded-md border border-[var(--border-subtle)] object-cover"
                      />
                    ) : item.type === 'link' ? (
                      <a
                        href={item.content}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 truncate text-[11px] text-[var(--accent)] hover:underline"
                      >
                        {item.content.slice(0, 42)} <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      </a>
                    ) : item.type === 'pdf' ? (
                      <div className="mt-1 text-[11px] text-emerald-400">
                        PDF adjunt (llegit directament per Gemini o via text amb IA local)
                      </div>
                    ) : (
                      <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {item.content}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteResearchItem(item.id)}
                    title="Eliminar font"
                    className="rounded p-1 text-[var(--text-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {/* Web Clipper Hint */}
          <div className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5 text-[11px] text-[var(--text-muted)]">
            <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span>
              {isChromeExtensionContext()
                ? 'Web Clipper actiu: clic dret a qualsevol web → «Taula de dramaturg».'
                : 'Puja PDFs, imatges o cites: la IA (Gemini o local) els consulta junts com un quadern d’investigació.'}
            </span>
          </div>
        </div>

        {/* External Official Gemini Notebooks (notebooklm.google.com) Bridge */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
              {t.researchNotebooksLabel}
            </span>
            <a
              href="https://notebooklm.google.com/"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
            >
              {t.researchOpenNotebookLM} <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {(() => {
            const linkedNotebooks: ExternalNotebookLink[] =
              notebook.externalNotebooks && notebook.externalNotebooks.length > 0
                ? notebook.externalNotebooks
                : notebook.externalNotebookUrl.trim()
                  ? [
                      {
                        id: 'legacy-nb',
                        title: 'Quadern principal',
                        url: notebook.externalNotebookUrl.trim(),
                      },
                    ]
                  : [];

            const handleAddNotebook = (e: React.FormEvent) => {
              e.preventDefault();
              const cleanUrl = nbUrl.trim();
              if (!cleanUrl) return;
              const normalizedUrl = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
              const next: ExternalNotebookLink[] = [
                ...linkedNotebooks,
                {
                  id: crypto.randomUUID(),
                  title: nbTitle.trim() || `Quadern ${linkedNotebooks.length + 1}`,
                  url: normalizedUrl,
                },
              ];
              updateNotebook({ externalNotebooks: next, externalNotebookUrl: next[0]?.url || '' });
              setNbTitle('');
              setNbUrl('');
              showToast('Quadern de NotebookLM adjuntat!');
            };

            const handleRemoveNotebook = (id: string) => {
              const next = linkedNotebooks.filter((item) => item.id !== id);
              updateNotebook({ externalNotebooks: next, externalNotebookUrl: next[0]?.url || '' });
            };

            return (
              <>
                {linkedNotebooks.length > 0 && (
                  <ul className="space-y-1.5">
                    {linkedNotebooks.map((nb) => (
                      <li
                        key={nb.id}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5"
                      >
                        <a
                          href={nb.url}
                          target="_blank"
                          rel="noreferrer"
                          title={nb.url}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                        >
                          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                          <span className="truncate">{nb.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemoveNotebook(nb.id)}
                          title="Treure enllaç del quadern"
                          className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleAddNotebook} className="space-y-1.5">
                  <input
                    type="text"
                    value={nbTitle}
                    onChange={(e) => setNbTitle(e.target.value)}
                    placeholder="Nom (ex. Context històric)"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={nbUrl}
                      onChange={(e) => setNbUrl(e.target.value)}
                      placeholder="URL notebooklm.google.com/..."
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={!nbUrl.trim()}
                      title="Adjuntar quadern"
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
                    >
                      <Plus className="h-3 w-3" />
                      {t.researchAttachBtn}
                    </button>
                  </div>
                </form>
              </>
            );
          })()}

          <button
            type="button"
            disabled={syncingBundle}
            onClick={handleExportBundleToGDocs}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
          >
            {syncingBundle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
            {t.researchExportDocsBtn}
          </button>
        </div>
      </aside>

      {/* RIGHT COLUMN: Integrated Gemini Research Notebook Chat & Studio */}
      <section className="flex min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
        {/* Notebook Header */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-6 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {t.researchNotebookTitle}
                </h2>
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  {totalActiveSources} {totalActiveSources === 1 ? 'font activa' : 'fonts actives'}
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {activeAiLabel}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Consulta les teves fonts (PDF, imatges, cites, fitxa i manuscrit) amb respostes fonamentades i citades.
              </p>
            </div>
            {notebook.messages.length > 0 && (
              <button
                type="button"
                onClick={() => updateNotebook({ messages: [] })}
                className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-rose-400"
              >
                Netejar conversa
              </button>
            )}
          </div>

          {/* Studio 1-Click Preset Chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {NOTEBOOK_STUDIO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={asking}
                onClick={() => handleAsk(preset.prompt)}
                className="flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-45"
              >
                <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                {preset.label}
              </button>
            ))}
          </div>

          {!aiReady && (
            <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {settings.aiProvider === 'local-api' ? (
                <>
                  ⚠️ Per fer consultes amb <strong>IA local</strong>, indica l’adreça i el model (Ollama / LM Studio) a{' '}
                  <strong>Configuració (⚙)</strong>.
                </>
              ) : settings.aiProvider === 'browser-webgpu' ? (
                <>
                  ⚠️ Aquest navegador no té <strong>WebGPU</strong> actiu. Canvia a <strong>IA local (Ollama / LM Studio)</strong> o{' '}
                  <strong>Gemini API</strong> a <strong>Configuració (⚙)</strong>.
                </>
              ) : (
                <>
                  ⚠️ Per fer consultes al Quadern IA, afegeix la teva <strong>Clau API Gemini</strong> o activa una{' '}
                  <strong>IA local</strong> (Ollama / LM Studio o WebGPU) a <strong>Configuració (⚙)</strong>.
                </>
              )}
            </div>
          )}

          {lastGDoc && (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
              <span className="truncate">✓ Desat a Google Docs: <strong>{lastGDoc.name}</strong></span>
              <a
                href={lastGDoc.url}
                target="_blank"
                rel="noreferrer"
                className="flex shrink-0 items-center gap-1 font-bold underline"
              >
                Obrir ↗
              </a>
            </div>
          )}
        </div>

        {/* Conversation Thread */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {notebook.messages.length === 0 ? (
            <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/50 p-8 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-[var(--accent)]" />
              <h3 className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                El teu quadern d’investigació per a «{play.title}»
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                Selecciona les fonts a l’esquerra (inclòs el manuscrit, PDFs o imatges d’escenografia) i fes qualsevol pregunta o prem una de les accions ràpides de dalt.
              </p>
            </div>
          ) : (
            notebook.messages.map((msg) => (
              <div
                key={msg.id}
                className={`mx-auto max-w-3xl rounded-2xl p-4 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-auto max-w-xl bg-[var(--accent)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-primary)]'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {msg.role === 'assistant' && !msg.content.startsWith('⚠️') && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                    <span>
                      {msg.usedSourcesCount ? `Basat en ${msg.usedSourcesCount} fonts` : 'Quadern IA'}
                      {msg.engineUsed ? ` · ${msg.engineUsed}` : ''} ·{' '}
                      {new Date(msg.createdAt).toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          addNote({
                            sceneId: defaultSceneId,
                            category: 'dramaturgia',
                            title: 'Trobada del Quadern IA',
                            body: msg.content,
                          });
                          showToast('Resposta desada al quadern de notes!');
                        }}
                        className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1 text-[var(--text-primary)] hover:border-[var(--accent)]"
                      >
                        <MessageSquarePlus className="h-3 w-3 text-[var(--accent)]" /> A Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          addResearchItem({
                            type: 'text',
                            title: `Síntesi del Quadern (${new Date().toLocaleDateString('ca-ES')})`,
                            content: msg.content,
                            tags: ['quadern-ia'],
                          });
                          showToast('Resposta guardada com a nova font d’investigació!');
                        }}
                        className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1 text-[var(--text-primary)] hover:border-[var(--accent)]"
                      >
                        <Plus className="h-3 w-3 text-[var(--accent)]" /> Guardar font
                      </button>
                      <button
                        type="button"
                        disabled={savingMsgId === msg.id}
                        onClick={() => handleSaveMessageToGDocs(msg.id, msg.content)}
                        className="flex items-center gap-1 rounded-md bg-sky-600/20 px-2 py-1 font-medium text-sky-300 hover:bg-sky-600 hover:text-white"
                      >
                        {savingMsgId === msg.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Cloud className="h-3 w-3" />
                        )}
                        Google Docs
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {asking && (
            <div className="mx-auto max-w-3xl space-y-2 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-panel)] px-4 py-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                {settings.aiProvider === 'browser-webgpu' && browserAiState.status === 'loading'
                  ? `${browserAiState.progressText || 'Carregant model WebGPU...'} (${Math.round(browserAiState.progress * 100)}%)`
                  : `Analitzant les ${totalActiveSources} fonts seleccionades amb ${activeAiLabel}...`}
              </div>
              {settings.aiProvider === 'browser-webgpu' && browserAiState.status === 'loading' && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-app)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                    style={{ width: `${Math.max(3, Math.round(browserAiState.progress * 100))}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Prompt Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(question);
          }}
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={asking}
              placeholder="Pregunta sobre les teves fonts, rigor històric, continuïtat o personatges..."
              className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" /> Consultar
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
