import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckSquare,
  ClipboardList,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getActiveAILabel } from '../../services/aiProvider';
import { generateDossierDraftWithGemini } from '../../services/geminiNotebook';
import { useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { CoverConfig } from '../../types/play';
import { computeRhythmInsights } from '../../utils/analytics';
import { COVER_ACCENT_COLORS, COVER_PRESETS, resolveCoverConfig } from '../../utils/coverRenderer';
import {
  buildCuesDocxBlob,
  buildDossierDocxBlob,
  buildPlayDocxBlob,
  exportDossierPDF,
  exportPlayToPrintPDF,
} from '../../utils/exporters';
import { CUE_META, exportCuesToCSV, extractProductionCues } from '../../utils/productionCues';

export function DossierView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const updateActivePlay = usePlayStore((s) => s.updateActivePlay);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const setActiveModule = usePlayStore((s) => s.setActiveModule);
  const saveToGoogleDocs = usePlayStore((s) => s.saveToGoogleDocs);
  const settings = usePlayStore((s) => s.settings);
  const showToast = usePlayStore((s) => s.showToast);

  const [tab, setTab] = useState<'cover' | 'dossier' | 'storycheck' | 'rhythm' | 'cues'>('cover');
  const [savingGDocKey, setSavingGDocKey] = useState<string | null>(null);
  const [lastGDoc, setLastGDoc] = useState<{ name: string; url: string } | null>(null);
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const coverImageRef = useRef<HTMLInputElement>(null);

  const rhythm = useMemo(() => (play ? computeRhythmInsights(play) : null), [play]);
  const cues = useMemo(() => (play ? extractProductionCues(play) : []), [play]);

  if (!play || !rhythm) return null;

  const cover = resolveCoverConfig(play);

  const updateDossier = (patch: Partial<typeof play.dossier>) => {
    updateActivePlay((p) => {
      p.dossier = { ...p.dossier, ...patch };
      return p;
    }, false);
  };

  const updateCover = (patch: Partial<CoverConfig>) => {
    updateActivePlay((p) => {
      p.dossier.cover = { ...resolveCoverConfig(p), ...patch };
      return p;
    }, false);
  };

  const handleUploadCoverImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateCover({ coverImageDataUrl: String(reader.result || '') });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const downloadCuesCsv = () => {
    const csv = exportCuesToCSV(play);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `regidoria_${play.title.toLowerCase().replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveGDoc = async (key: string, docName: string, builder: () => Promise<Blob>) => {
    setSavingGDocKey(key);
    try {
      const blob = await builder();
      const res = await saveToGoogleDocs(docName, blob);
      if (res) setLastGDoc(res);
    } finally {
      setSavingGDocKey(null);
    }
  };

  const previewAuthorLine = cover.anonymousMode
    ? cover.pseudonym.trim()
      ? `Lema / Pseudònim: ${cover.pseudonym.trim()}`
      : 'Obra presentada sota plica'
    : play.dossier.author || '';

  const previewFooterParts: string[] = [];
  if (cover.companyOrProduction.trim() && !cover.anonymousMode) {
    previewFooterParts.push(cover.companyOrProduction.trim());
  }
  if (cover.showPhase && play.currentPhaseLabel) previewFooterParts.push(play.currentPhaseLabel);
  if (cover.showYear && play.dossier.year) previewFooterParts.push(play.dossier.year);
  if (cover.showContact && play.dossier.contactEmail && !cover.anonymousMode) {
    previewFooterParts.push(play.dossier.contactEmail);
  }
  const previewFooterLine = previewFooterParts.join(' · ');

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] p-6">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{t.dossierTitle}</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Dissenya la portada de l’obra, completa el dossier dramatúrgic i revisa el ritme i el guió tècnic.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('cover')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  tab === 'cover' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" /> Portada
              </button>
              <button
                type="button"
                onClick={() => setTab('dossier')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  tab === 'dossier' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Fitxa
              </button>
              <button
                type="button"
                onClick={() => setTab('storycheck')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  tab === 'storycheck' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" /> Diagnòstic
              </button>
              <button
                type="button"
                onClick={() => setTab('rhythm')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  tab === 'rhythm' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Activity className="h-3.5 w-3.5" /> Ritme
              </button>
              <button
                type="button"
                onClick={() => setTab('cues')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  tab === 'cues' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" /> Regidoria ({cues.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => exportDossierPDF(play)}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <Download className="h-3.5 w-3.5" /> Dossier PDF
            </button>
            <button
              type="button"
              disabled={savingGDocKey !== null}
              onClick={() => handleSaveGDoc('dossier', `Fitxa — ${play.title}`, () => buildDossierDocxBlob(play))}
              className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
            >
              {savingGDocKey === 'dossier' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cloud className="h-3.5 w-3.5" />
              )}
              Dossier Google Docs
            </button>
          </div>
        </div>

        {lastGDoc && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-300">
            <span className="truncate">
              ✓ Document desat a Google Docs: <strong>{lastGDoc.name}</strong>
            </span>
            <a
              href={lastGDoc.url}
              target="_blank"
              rel="noreferrer"
              className="flex shrink-0 items-center gap-1 font-bold text-emerald-200 underline hover:text-white"
            >
              Obrir a Google Docs <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {/* Tab 0: Portada Designer with 5 presets + Live A4 Preview */}
        {tab === 'cover' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Controls */}
            <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 text-xs lg:col-span-6">
              <div>
                <h3 className="mb-2 text-sm font-bold text-[var(--text-primary)]">Estil de portada</h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateCover({ style: preset.id })}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        cover.style === preset.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="font-bold text-[var(--text-primary)]">{preset.name}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{preset.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color accent */}
              <div>
                <label className="mb-1.5 block font-semibold text-[var(--text-secondary)]">Color d’accent de la portada</label>
                <div className="flex flex-wrap items-center gap-2">
                  {COVER_ACCENT_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => updateCover({ accentColor: c.value })}
                      title={c.label}
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${
                        cover.accentColor === c.value
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.value }} />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Core cover fields */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Títol</label>
                  <input
                    type="text"
                    value={play.title}
                    onChange={(e) =>
                      updateActivePlay((p) => {
                        p.title = e.target.value;
                        return p;
                      }, false)
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Subtítol / Gènere</label>
                  <input
                    type="text"
                    value={play.dossier.subtitle}
                    onChange={(e) => updateDossier({ subtitle: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Autoria</label>
                  <input
                    type="text"
                    value={play.dossier.author}
                    onChange={(e) => updateDossier({ author: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Companyia / Teatre (opcional)</label>
                  <input
                    type="text"
                    value={cover.companyOrProduction}
                    onChange={(e) => updateCover({ companyOrProduction: e.target.value })}
                    placeholder="Ex. Companyia Teatre Viu"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Cita, epígraf o dedicatòria (opcional)</label>
                <textarea
                  rows={2}
                  value={cover.epigraph}
                  onChange={(e) => updateCover({ epigraph: e.target.value })}
                  placeholder="Ex. A tots els qui mantenen encès el llum de treball..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>

              {/* Competition Anonymous / Pseudonym mode */}
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={cover.anonymousMode}
                    onChange={(e) => updateCover({ anonymousMode: e.target.checked })}
                  />
                  Mode concurs anònim (oculta autoria i contacte, mostra lema/pseudònim)
                </label>
                {cover.anonymousMode && (
                  <input
                    type="text"
                    value={cover.pseudonym}
                    onChange={(e) => updateCover({ pseudonym: e.target.value })}
                    placeholder="Escriu el teu lema o pseudònim per al premi literari..."
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                )}
                <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-[var(--text-secondary)]">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cover.showPhase}
                      onChange={(e) => updateCover({ showPhase: e.target.checked })}
                    />
                    Mostrar fase/versió
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cover.showYear}
                      onChange={(e) => updateCover({ showYear: e.target.checked })}
                    />
                    Mostrar any
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cover.showContact}
                      onChange={(e) => updateCover({ showContact: e.target.checked })}
                    />
                    Mostrar contacte
                  </label>
                </div>
              </div>

              {/* Optional Cover Image */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <ImageIcon className="h-4 w-4 text-[var(--accent)]" />
                  <span>{cover.coverImageDataUrl ? 'Imatge de portada carregada' : 'Imatge o il·lustració de portada (opcional)'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={coverImageRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadCoverImage}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => coverImageRef.current?.click()}
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                  >
                    {cover.coverImageDataUrl ? 'Canviar imatge' : 'Pujar imatge'}
                  </button>
                  {cover.coverImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => updateCover({ coverImageDataUrl: undefined })}
                      className="rounded-lg border border-rose-500/35 p-1 text-rose-400 hover:bg-rose-500/15"
                      title="Treure imatge"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => exportPlayToPrintPDF(play, { mode: 'standard', includeTitlePage: true })}
                  className="flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-2.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  <Printer className="h-4 w-4" /> Exportar PDF
                </button>
                <button
                  type="button"
                  disabled={savingGDocKey !== null}
                  onClick={() =>
                    handleSaveGDoc('manuscript', `${play.title} (${play.currentPhaseLabel})`, () =>
                      buildPlayDocxBlob(play)
                    )
                  }
                  className="flex items-center justify-center gap-2 rounded-lg bg-sky-600 py-2.5 font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
                >
                  {savingGDocKey === 'manuscript' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Cloud className="h-4 w-4" />
                  )}
                  Desar a Google Docs
                </button>
              </div>
            </div>

            {/* Right: Live A4 Cover Preview */}
            <div className="flex flex-col items-center lg:col-span-6">
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Previsualització A4 en directe (mateixa font que Escriptura)
              </div>

              <div
                className="w-full max-w-[440px] overflow-hidden rounded-lg bg-white text-[#16141c] shadow-2xl"
                style={{
                  aspectRatio: '210 / 297',
                  fontFamily: play.typography.fontFamily,
                }}
              >
                {/* Style 1: Classic */}
                {cover.style === 'classic' && (
                  <div className="flex h-full flex-col items-center justify-center p-10 text-center">
                    <div className="my-4 h-0.5 w-14" style={{ backgroundColor: cover.accentColor }} />
                    <h1 className="text-2xl font-bold tracking-wider uppercase">{play.title}</h1>
                    {play.dossier.subtitle && (
                      <p className="mt-2 text-sm italic text-neutral-600">{play.dossier.subtitle}</p>
                    )}
                    <div className="my-4 h-0.5 w-14" style={{ backgroundColor: cover.accentColor }} />
                    {cover.coverImageDataUrl && (
                      <img src={cover.coverImageDataUrl} alt="" className="my-3 max-h-40 rounded object-cover" />
                    )}
                    {previewAuthorLine && <div className="mt-4 text-sm font-bold">{previewAuthorLine}</div>}
                    {cover.epigraph.trim() && (
                      <p className="mt-5 max-w-xs text-xs italic text-neutral-500">«{cover.epigraph.trim()}»</p>
                    )}
                    {previewFooterLine && (
                      <div className="mt-auto pt-6 text-[10px] text-neutral-500">{previewFooterLine}</div>
                    )}
                  </div>
                )}

                {/* Style 2: Modern Asymmetric */}
                {cover.style === 'modern' && (
                  <div
                    className="flex h-full flex-col justify-between p-10 text-left"
                    style={{ borderLeft: `8px solid ${cover.accentColor}` }}
                  >
                    <div>
                      {cover.companyOrProduction.trim() && !cover.anonymousMode && (
                        <div className="mb-4 text-[10px] tracking-[0.18em] text-neutral-500 uppercase">
                          {cover.companyOrProduction}
                        </div>
                      )}
                      <h1
                        className="text-3xl leading-tight font-bold uppercase"
                        style={{ color: cover.accentColor }}
                      >
                        {play.title}
                      </h1>
                      {play.dossier.subtitle && (
                        <p className="mt-2 text-sm italic text-neutral-600">{play.dossier.subtitle}</p>
                      )}
                      {cover.coverImageDataUrl && (
                        <img src={cover.coverImageDataUrl} alt="" className="mt-5 max-h-44 rounded object-cover" />
                      )}
                      {cover.epigraph.trim() && (
                        <p className="mt-5 text-xs italic text-neutral-500">«{cover.epigraph.trim()}»</p>
                      )}
                    </div>
                    <div>
                      {previewAuthorLine && <div className="text-sm font-bold">{previewAuthorLine}</div>}
                      {previewFooterLine && <div className="mt-1 text-[10px] text-neutral-500">{previewFooterLine}</div>}
                    </div>
                  </div>
                )}

                {/* Style 3: Framed */}
                {cover.style === 'framed' && (
                  <div className="h-full p-5">
                    <div
                      className="flex h-full flex-col items-center justify-center p-7 text-center"
                      style={{
                        border: `2px solid ${cover.accentColor}`,
                        outline: `1px solid ${cover.accentColor}`,
                        outlineOffset: '-6px',
                      }}
                    >
                      <h1 className="text-2xl font-bold tracking-widest uppercase">{play.title}</h1>
                      {play.dossier.subtitle && (
                        <p className="mt-2 text-sm italic text-neutral-600">{play.dossier.subtitle}</p>
                      )}
                      {cover.coverImageDataUrl && (
                        <img src={cover.coverImageDataUrl} alt="" className="my-4 max-h-36 rounded object-cover" />
                      )}
                      {previewAuthorLine && <div className="mt-5 text-sm font-bold">{previewAuthorLine}</div>}
                      {cover.epigraph.trim() && (
                        <p className="mt-4 max-w-xs text-xs italic text-neutral-500">«{cover.epigraph.trim()}»</p>
                      )}
                      {previewFooterLine && (
                        <div className="mt-auto pt-6 text-[10px] text-neutral-500">{previewFooterLine}</div>
                      )}
                    </div>
                  </div>
                )}

                {/* Style 4: Theatrical Poster Banner */}
                {cover.style === 'theatrical' && (
                  <div className="flex h-full flex-col">
                    <div
                      className="px-9 py-11 text-left text-[#faf6ec]"
                      style={{ backgroundColor: cover.accentColor }}
                    >
                      {cover.companyOrProduction.trim() && !cover.anonymousMode && (
                        <div className="mb-3 text-[10px] tracking-[0.2em] uppercase opacity-75">
                          {cover.companyOrProduction}
                        </div>
                      )}
                      <h1 className="text-2xl font-bold tracking-wide uppercase">{play.title}</h1>
                      {play.dossier.subtitle && (
                        <p className="mt-2 text-sm italic opacity-85">{play.dossier.subtitle}</p>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-9">
                      <div>
                        {cover.coverImageDataUrl && (
                          <img src={cover.coverImageDataUrl} alt="" className="mb-4 max-h-44 w-full rounded object-cover" />
                        )}
                        {cover.epigraph.trim() && (
                          <p className="text-xs italic text-neutral-600">«{cover.epigraph.trim()}»</p>
                        )}
                      </div>
                      <div>
                        {previewAuthorLine && <div className="text-sm font-bold">{previewAuthorLine}</div>}
                        {previewFooterLine && <div className="mt-1 text-[10px] text-neutral-500">{previewFooterLine}</div>}
                      </div>
                    </div>
                  </div>
                )}

                {/* Style 5: Minimal / Competition */}
                {cover.style === 'minimal' && (
                  <div className="flex h-full flex-col justify-between px-10 py-16 text-center">
                    <div className="mt-10">
                      <h1 className="text-xl font-bold tracking-wider uppercase">{play.title}</h1>
                      {play.dossier.subtitle && (
                        <p className="mt-2 text-xs italic text-neutral-600">{play.dossier.subtitle}</p>
                      )}
                      {previewAuthorLine && <div className="mt-8 text-sm font-semibold">{previewAuthorLine}</div>}
                      {cover.epigraph.trim() && (
                        <p className="mx-auto mt-6 max-w-xs text-xs italic text-neutral-500">«{cover.epigraph.trim()}»</p>
                      )}
                    </div>
                    {previewFooterLine && <div className="text-[10px] text-neutral-500">{previewFooterLine}</div>}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 1: Fitxa / Dossier */}
        {tab === 'dossier' && (
          <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <span>{t.dossierAutoDraftTitle}</span>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    {getActiveAILabel(settings)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {t.dossierAutoDraftDesc}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={overwriteExisting}
                    onChange={(e) => setOverwriteExisting(e.target.checked)}
                  />
                  {t.dossierOverwrite}
                </label>
                <button
                  type="button"
                  disabled={generatingDraft}
                  onClick={async () => {
                    setDraftError(null);
                    setGeneratingDraft(true);
                    try {
                      const draft = await generateDossierDraftWithGemini(play, settings);
                      const fields = [
                        'subtitle',
                        'shortSynopsis',
                        'plotSynopsis',
                        'themesAndTreatment',
                        'characterPresentations',
                        'settingNotes',
                        'stagingProposal',
                      ] as const;
                      let filledCount = 0;
                      updateActivePlay((p) => {
                        for (const k of fields) {
                          const val = draft[k];
                          if (!val || typeof val !== 'string') continue;
                          if (overwriteExisting || !p.dossier[k]?.trim()) {
                            p.dossier[k] = val.trim();
                            filledCount += 1;
                          }
                        }
                        return p;
                      }, true);
                      showToast(
                        filledCount > 0
                          ? `Esborrany generat en ${filledCount} camps${draft._engineUsed ? ` (${draft._engineUsed})` : ''}. Ja els pots editar lliurement!`
                          : 'Tots els camps ja tenen text. Marca «Sobreescriure camps ja escrits» si vols regenerar-los.'
                      );
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Error en generar l’esborrany amb IA.';
                      setDraftError(msg);
                    } finally {
                      setGeneratingDraft(false);
                    }
                  }}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {generatingDraft ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t.dossierGenerating}
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" /> {t.dossierGenerateDraft}
                    </>
                  )}
                </button>
              </div>
              {draftError && (
                <div className="w-full rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                  {draftError}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Títol de l’obra</label>
                <input
                  type="text"
                  value={play.title}
                  onChange={(e) =>
                    updateActivePlay((p) => {
                      p.title = e.target.value;
                      return p;
                    }, false)
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Subtítol / Gènere</label>
                <input
                  type="text"
                  value={play.dossier.subtitle}
                  onChange={(e) => updateDossier({ subtitle: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Autoria</label>
                <input
                  type="text"
                  value={play.dossier.author}
                  onChange={(e) => updateDossier({ author: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Any / Contacte</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={play.dossier.year}
                    onChange={(e) => updateDossier({ year: e.target.value })}
                    placeholder="2026"
                    className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
                  />
                  <input
                    type="email"
                    value={play.dossier.contactEmail}
                    onChange={(e) => updateDossier({ contactEmail: e.target.value })}
                    placeholder="correu@exemple.cat"
                    className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>

            {[
              { key: 'shortSynopsis', label: 'Sinopsi breu (Logline / Pitch)' },
              { key: 'plotSynopsis', label: 'Sinopsi argumental completa' },
              { key: 'themesAndTreatment', label: 'Temes i tractament dramatúrgic' },
              { key: 'characterPresentations', label: 'Presentació general del repartiment' },
              { key: 'settingNotes', label: 'Escenari i espai escènic' },
              { key: 'stagingProposal', label: 'Proposta de posada en escena' },
            ].map((field) => (
              <div key={field.key}>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">{field.label}</label>
                <textarea
                  rows={3}
                  value={(play.dossier as unknown as Record<string, string>)[field.key] || ''}
                  onChange={(e) => updateDossier({ [field.key]: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            ))}
          </div>
        )}

        {/* Tab 2: Story Check Diagnostic */}
        {tab === 'storycheck' && (
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              Qüestionari de diagnòstic dramatúrgic (Story Check)
            </div>
            {play.dossier.storyChecks.map((item) => (
              <div key={item.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) =>
                      updateDossier({
                        storyChecks: play.dossier.storyChecks.map((sc) =>
                          sc.id === item.id ? { ...sc, checked: e.target.checked } : sc
                        ),
                      })
                    }
                    className="mt-0.5"
                  />
                  <span className={item.checked ? 'line-through opacity-65' : ''}>{item.question}</span>
                </label>
                <textarea
                  rows={2}
                  value={item.answer}
                  onChange={(e) =>
                    updateDossier({
                      storyChecks: play.dossier.storyChecks.map((sc) =>
                        sc.id === item.id ? { ...sc, answer: e.target.value } : sc
                      ),
                    })
                  }
                  placeholder="Anota la resposta o revisió pendent..."
                  className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            ))}
          </div>
        )}

        {/* Tab 3: Dramaturgy Rhythm Insights */}
        {tab === 'rhythm' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4">
                <div className="text-xs text-[var(--text-muted)]">Longitud mitjana de rèplica</div>
                <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                  {rhythm.overallAvgWordsPerReplica} <span className="text-sm font-normal">paraules</span>
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4">
                <div className="text-xs text-[var(--text-muted)]">Ràtio diàleg / acotacions</div>
                <div className="mt-1 text-2xl font-bold text-[var(--accent)]">
                  {rhythm.overallDialogueRatio}% <span className="text-sm font-normal text-[var(--text-secondary)]">diàleg</span>
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4">
                <div className="text-xs text-[var(--text-muted)]">Diferenciació de veus</div>
                <div className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                  {rhythm.voiceSimilarityWarning || 'Bon contrast de longitud i ritme entre personatges.'}
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Ritme escena per escena</h3>
              {rhythm.scenes.map((sc) => (
                <div key={sc.sceneId} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveScene(sc.sceneId);
                        setActiveModule('escriptura');
                      }}
                      className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                    >
                      {sc.actTitle} · {sc.sceneTitle}
                    </button>
                    <span className="text-[var(--text-muted)]">
                      {sc.replicaCount} rèpliques · Mitjana <strong>{sc.avgWordsPerReplica} par./rèplica</strong> · {sc.dialogueRatio}% diàleg
                    </span>
                  </div>
                  <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                    <div
                      className="bg-[var(--accent)]"
                      style={{ width: `${sc.dialogueRatio}%` }}
                      title={`Diàleg: ${sc.dialogueWords} par.`}
                    />
                    <div
                      className="bg-amber-500/70"
                      style={{ width: `${100 - sc.dialogueRatio}%` }}
                      title={`Acotacions: ${sc.stageDirectionWords} par.`}
                    />
                  </div>
                  {sc.warning && <p className="mt-1.5 text-[11px] text-amber-400">⚠ {sc.warning}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Production Cues (Guió de regidoria) */}
        {tab === 'cues' && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Guió de regidoria i desglossament tècnic</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Escriu etiquetes <code>#attrezzo</code>, <code>#llum</code>, <code>#so</code>, <code>#vestuari</code> o{' '}
                  <code>#efectes</code> en qualsevol acotació o rèplica per generar aquesta taula automàticament.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadCuesCsv}
                  disabled={cues.length === 0}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" /> Exportar CSV
                </button>
                <button
                  type="button"
                  disabled={cues.length === 0 || savingGDocKey !== null}
                  onClick={() =>
                    handleSaveGDoc('cues', `Regidoria — ${play.title}`, () => buildCuesDocxBlob(play))
                  }
                  className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40"
                >
                  {savingGDocKey === 'cues' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Cloud className="h-3.5 w-3.5" />
                  )}
                  Regidoria a Google Docs
                </button>
              </div>
            </div>

            {cues.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                Encara no hi ha cap etiqueta tècnica al text. Prova d’afegir <code>#llum</code> o <code>#so</code> a una acotació!
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-2 pr-3">Departament</th>
                      <th className="py-2 pr-3">Escena</th>
                      <th className="py-2 pr-3">Personatge</th>
                      <th className="py-2">Indicació / Cue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cues.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => {
                          setActiveScene(c.sceneId, c.blockId);
                          setActiveModule('escriptura');
                        }}
                        className="cursor-pointer border-b border-[var(--border-subtle)]/50 hover:bg-[var(--bg-panel-hover)]"
                      >
                        <td className="py-2.5 pr-3">
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: CUE_META[c.tag].color }}
                          >
                            {CUE_META[c.tag].label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                          {c.actTitle} · {c.sceneTitle}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[var(--text-primary)]">
                          {c.characterName || '—'}
                        </td>
                        <td className="py-2.5 text-[var(--text-primary)]">{c.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
