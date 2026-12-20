import { useState } from 'react';
import {
  BookOpen,
  Cloud,
  ExternalLink,
  FileCode2,
  FileDown,
  FileText,
  Languages,
  Loader2,
  Subtitles,
  Users,
} from 'lucide-react';
import { usePlayStore } from '../../store/usePlayStore';
import {
  buildBilingualDocxBlob,
  buildDossierDocxBlob,
  buildPlayDocxBlob,
  exportActorPacketHTML,
  exportBilingualPDF,
  exportDossierPDF,
  exportPlayAsTemplate,
  exportPlayBackupJSON,
  exportPlayToDocx,
  exportPlayToFountain,
  exportPlayToPrintPDF,
  exportPlayToSubtitlesSRT,
} from '../../utils/exporters';
import { ModalDialog } from '../common/ModalDialog';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExportModal({ open, onClose }: ExportModalProps) {
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const drafts = usePlayStore((s) => s.drafts);
  const settings = usePlayStore((s) => s.settings);
  const saveToGoogleDocs = usePlayStore((s) => s.saveToGoogleDocs);
  const showToast = usePlayStore((s) => s.showToast);

  const [highlightCharId, setHighlightCharId] = useState('');
  const [srtLang, setSrtLang] = useState<'ca' | 'es' | 'en'>('ca');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [createdGDocLink, setCreatedGDocLink] = useState<{ name: string; url: string } | null>(null);

  if (!play) return null;

  const handleSaveGDoc = async (key: string, docName: string, builder: () => Promise<Blob>) => {
    setSavingKey(key);
    setCreatedGDocLink(null);
    try {
      const blob = await builder();
      const res = await saveToGoogleDocs(docName, blob);
      if (res) setCreatedGDocLink(res);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Exportar «${play.title}»`}
      subtitle={`Exportacions locals o directament com a document editable de Google Docs dins «${settings.googleFolderName}/».`}
    >
      {createdGDocLink && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
          <span className="truncate">
            ✓ Creat a Google Docs: <strong>{createdGDocLink.name}</strong>
          </span>
          <a
            href={createdGDocLink.url}
            target="_blank"
            rel="noreferrer"
            className="flex shrink-0 items-center gap-1 font-bold text-emerald-200 underline hover:text-white"
          >
            Obrir a Google Docs <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
        {/* Manuscrit Teatral Estàndard (PDF + Google Docs) */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
            <FileText className="h-4 w-4 text-[var(--accent)]" /> Manuscrit Teatral Estàndard
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Portada, Dramatis Personae i format teatral amb la mateixa font de l’editor.
          </p>
          <div className="mt-auto flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => exportPlayToPrintPDF(play, { mode: 'standard' })}
              className="flex-1 rounded-lg bg-[var(--accent)] py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              PDF
            </button>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() =>
                handleSaveGDoc('manuscript', `${play.title} (${play.currentPhaseLabel})`, () =>
                  buildPlayDocxBlob(play)
                )
              }
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-sky-600 py-1.5 font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
            >
              {savingKey === 'manuscript' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
              Google Docs
            </button>
          </div>
        </div>

        {/* Dossier / Fitxa (PDF + Google Docs) */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
            <BookOpen className="h-4 w-4 text-[var(--accent)]" /> Dossier / Fitxa de l’obra
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Sinopsis, temes, personatges, espai escènic i proposta de posada en escena.
          </p>
          <div className="mt-auto flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => exportDossierPDF(play)}
              className="flex-1 rounded-lg bg-[var(--accent)] py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              PDF
            </button>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() =>
                handleSaveGDoc('dossier', `Fitxa — ${play.title}`, () => buildDossierDocxBlob(play))
              }
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-sky-600 py-1.5 font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
            >
              {savingKey === 'dossier' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
              Google Docs
            </button>
          </div>
        </div>

        {/* Cast Reading Copy with Actor Highlight (PDF + Google Docs + HTML) */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 sm:col-span-2">
          <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
            <Users className="h-4 w-4 text-[var(--accent)]" /> Còpia de lectura per al repartiment (amb ressaltat per intèrpret)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={highlightCharId}
              onChange={(e) => setHighlightCharId(e.target.value)}
              className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="">Sense ressaltar cap personatge (còpia general)</option>
              {play.characters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ressaltar rèpliques de: {ch.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                exportPlayToPrintPDF(play, {
                  mode: 'cast-copy',
                  highlightCharacterId: highlightCharId || undefined,
                })
              }
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              PDF lectura
            </button>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() => {
                const ch = play.characters.find((c) => c.id === highlightCharId);
                const label = ch ? `${play.title} — Lectura ${ch.name}` : `${play.title} — Còpia de lectura`;
                handleSaveGDoc('cast', label, () =>
                  buildPlayDocxBlob(play, {
                    castCopy: true,
                    highlightCharacterId: highlightCharId || undefined,
                  })
                );
              }}
              className="flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
            >
              {savingKey === 'cast' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
              Google Docs
            </button>
            {highlightCharId && (
              <button
                type="button"
                onClick={() => exportActorPacketHTML(play, highlightCharId)}
                className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                HTML actor
              </button>
            )}
          </div>
        </div>

        {/* Bilingual Parallel (PDF + Google Docs) */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
            <Languages className="h-4 w-4 text-[var(--accent)]" /> Edició bilingüe en paral·lel
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">Dues columnes sincronitzades (PDF o Google Docs).</p>
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => exportBilingualPDF(play, 'es')}
              className="rounded-lg border border-[var(--border-strong)] py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              PDF CA+ES
            </button>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() =>
                handleSaveGDoc('bi-es', `${play.title} (Bilingüe CA-ES)`, () =>
                  buildBilingualDocxBlob(play, 'es')
                )
              }
              className="flex items-center justify-center gap-1 rounded-lg bg-sky-600 py-1.5 font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
            >
              {savingKey === 'bi-es' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Cloud className="h-3 w-3" />}
              Docs CA+ES
            </button>
            <button
              type="button"
              onClick={() => exportBilingualPDF(play, 'en')}
              className="rounded-lg border border-[var(--border-strong)] py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              PDF CA+EN
            </button>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() =>
                handleSaveGDoc('bi-en', `${play.title} (Bilingüe CA-EN)`, () =>
                  buildBilingualDocxBlob(play, 'en')
                )
              }
              className="flex items-center justify-center gap-1 rounded-lg bg-sky-600 py-1.5 font-semibold text-white hover:bg-sky-500 disabled:opacity-55"
            >
              {savingKey === 'bi-en' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Cloud className="h-3 w-3" />}
              Docs CA+EN
            </button>
          </div>
        </div>

        {/* Subtitles SRT */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
            <Subtitles className="h-4 w-4 text-[var(--accent)]" /> Sobretítols teatrals (.srt)
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">Segmentat en blocs curts de 2 línies per pantalla.</p>
          <div className="mt-auto flex gap-2 pt-1">
            <select
              value={srtLang}
              onChange={(e) => setSrtLang(e.target.value as 'ca' | 'es' | 'en')}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[var(--text-primary)]"
            >
              <option value="ca">Català</option>
              <option value="es">Castellà</option>
              <option value="en">Anglès</option>
            </select>
            <button
              type="button"
              onClick={() => {
                exportPlayToSubtitlesSRT(play, srtLang);
                showToast('Fitxer de sobretítols .srt descarregat!');
              }}
              className="flex-1 rounded-lg border border-[var(--border-strong)] py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              Descarregar .srt
            </button>
          </div>
        </div>

        {/* Word .docx */}
        <button
          type="button"
          onClick={async () => {
            await exportPlayToDocx(play);
            showToast('Arxiu Word (.docx) generat!');
          }}
          className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 text-left hover:border-[var(--accent)]"
        >
          <FileDown className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <div className="font-bold text-[var(--text-primary)]">Microsoft Word (.docx)</div>
            <div className="text-[11px] text-[var(--text-muted)]">Document editable amb sagnats teatrals.</div>
          </div>
        </button>

        {/* Fountain */}
        <button
          type="button"
          onClick={() => {
            exportPlayToFountain(play);
            showToast('Arxiu .fountain descarregat!');
          }}
          className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 text-left hover:border-[var(--accent)]"
        >
          <FileCode2 className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <div className="font-bold text-[var(--text-primary)]">Fountain (.fountain)</div>
            <div className="text-[11px] text-[var(--text-muted)]">Format obert de text pla per a guions.</div>
          </div>
        </button>

        {/* Template & Full Backup */}
        <button
          type="button"
          onClick={() => {
            exportPlayAsTemplate(play);
            showToast('Plantilla exportada!');
          }}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 text-center font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          Exportar com a plantilla (.plantilla.json)
        </button>
        <button
          type="button"
          onClick={() => {
            exportPlayBackupJSON(play, drafts);
            showToast('Còpia de seguretat completa descarregada!');
          }}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 text-center font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          Còpia completa amb esborranys (.taula.json)
        </button>
      </div>
    </ModalDialog>
  );
}
