import { useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, ExternalLink, Info, Languages, LogOut, Palette, ShieldCheck, Target } from 'lucide-react';
import { THEME_OPTIONS } from '../../data/themes';
import { isChromeExtensionContext } from '../../services/authAdapter';
import { usePlayStore } from '../../store/usePlayStore';
import { hasChromeOnDeviceTranslator } from '../../utils/translation';
import { ModalDialog } from '../common/ModalDialog';

interface SettingsSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsSyncModal({ open, onClose }: SettingsSyncModalProps) {
  const settings = usePlayStore((s) => s.settings);
  const updateSettings = usePlayStore((s) => s.updateSettings);
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const updateActivePlay = usePlayStore((s) => s.updateActivePlay);
  const googleUser = usePlayStore((s) => s.googleUser);
  const syncStatus = usePlayStore((s) => s.syncStatus);
  const syncMessage = usePlayStore((s) => s.syncMessage);
  const connectGoogleAccount = usePlayStore((s) => s.connectGoogleAccount);
  const disconnectGoogleAccount = usePlayStore((s) => s.disconnectGoogleAccount);
  const syncNowToDrive = usePlayStore((s) => s.syncNowToDrive);
  const pullFromDrive = usePlayStore((s) => s.pullFromDrive);

  const [clientId, setClientId] = useState(settings.googleClientId);
  const [folderName, setFolderName] = useState(settings.googleFolderName);
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);

  const isExt = isChromeExtensionContext();
  const hasChromeTranslator = hasChromeOnDeviceTranslator();

  const handleSave = async () => {
    await updateSettings({
      googleClientId: clientId.trim(),
      googleFolderName: folderName.trim() || 'Taula de dramaturg',
      geminiApiKey: geminiKey.trim(),
    });
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Configuració, Google Drive i Traducció"
      subtitle={`Entorn detectat: ${isExt ? 'Extensió de Chrome (Manifest V3)' : 'Navegador Web / PWA'}`}
    >
      <div className="space-y-6 text-xs">
        {/* Optional Integrations Overview */}
        <section className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Info className="h-4 w-4 shrink-0 text-emerald-400" />
            Pots fer servir l’app sense cap clau ni compte de Google
          </div>
          <p>
            Les dues integracions inferiors són <strong>100 % opcionals</strong>. Sense configurar res, totes les teves
            obres es desen automàticament al teu navegador (<code>IndexedDB</code>) i pots treballar amb normalitat:
            escriptura teatral, estructura, personatges, notes, arxivador d’investigació, fitxa/ritme/regidoria,
            esborranys i comparador <em>Diff</em>, mode assaig (amb veus natives del navegador), traducció bàsica
            (Chrome local o MyMemory) i importació/exportació manual (PDF, Word, Fountain, HTML, SRT i{' '}
            <code>.taula.json</code>).
          </p>
          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5">
              <div className="font-semibold text-[var(--text-primary)]">Què afegeix Google Drive (opcional)</div>
              <p className="mt-0.5">
                Sincronització automàtica entre dispositius dins d’una carpeta visible i exportació directa a Google
                Docs.
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5">
              <div className="font-semibold text-[var(--text-primary)]">Què afegeix Gemini API (opcional)</div>
              <p className="mt-0.5">
                Quadern d’Investigació amb IA (anàlisi de PDFs i cites), traducció teatral literària i veus neuronals
                Gemini TTS al Mode Assaig.
              </p>
            </div>
          </div>
        </section>

        {/* Google Drive Visible Folder Sync */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Cloud className="h-4 w-4 text-[var(--accent)]" />
              Sincronització amb el perfil de Google (Google Drive)
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                Opcional
              </span>
            </div>
            <span className="rounded-full bg-[var(--bg-panel)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {syncStatus === 'synced' ? '✓ Sincronitzat' : syncMessage}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Les teves obres i fases de reescriptura es guarden en una <strong>carpeta visible dins del teu Google Drive</strong>{' '}
            (àmbit segur <code>drive.file</code>: l’app només accedeix als fitxers que crea). Si no el connectes, l’app
            segueix funcionant en local i pots desar còpies <code>.taula.json</code> o <code>.docx</code> manualment.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Carpeta visible a Google Drive</label>
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                onBlur={handleSave}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
              />
            </div>
            {!isExt && (
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  Google OAuth Client ID (mode Web/PWA)
                </label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  onBlur={handleSave}
                  placeholder="123456-xxxx.apps.googleusercontent.com"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={settings.autoSyncDrive}
              onChange={(e) => updateSettings({ autoSyncDrive: e.target.checked })}
            />
            Sincronitzar automàticament en segon pla en editar
          </label>

          {googleUser ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="flex items-center gap-2.5">
                {googleUser.picture && (
                  <img src={googleUser.picture} alt="" className="h-8 w-8 rounded-full" />
                )}
                <div>
                  <div className="font-bold text-[var(--text-primary)]">{googleUser.name}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{googleUser.email}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={syncNowToDrive}
                  className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  <CloudUpload className="h-3.5 w-3.5" /> Pujar ara
                </button>
                <button
                  type="button"
                  onClick={pullFromDrive}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1.5 font-semibold text-[var(--text-primary)]"
                >
                  <CloudDownload className="h-3.5 w-3.5" /> Baixar de Drive
                </button>
                <button
                  type="button"
                  onClick={disconnectGoogleAccount}
                  className="flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sortir
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await handleSave();
                await connectGoogleAccount();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-2.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <Cloud className="h-4 w-4" /> Connectar amb el meu compte de Google
            </button>
          )}
        </section>

        {/* Translation Engine Settings */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Languages className="h-4 w-4 text-[var(--accent)]" />
            Motor de traducció teatral i IA (Gemini API)
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              Opcional
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            La clau de Gemini és del tot opcional (model <em>cadascú usa la seva</em>). Sense clau, la traducció continua
            funcionant amb <strong>Chrome Translator local</strong> o <strong>MyMemory</strong>, la taula italiana usa les
            veus natives del navegador i la secció d’Investigació serveix com a arxivador local de PDFs, imatges i cites.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">Motor preferit</label>
              <select
                value={settings.translationProvider}
                onChange={(e) =>
                  updateSettings({
                    translationProvider: e.target.value as typeof settings.translationProvider,
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
              >
                <option value="auto">Automàtic (Gemini si hi ha clau → Chrome local → MyMemory)</option>
                <option value="gemini">Gemini API (traducció literària teatral)</option>
                <option value="chrome-ai">
                  Chrome Translator local ({hasChromeTranslator ? 'disponible' : 'no detectat'})
                </option>
                <option value="mymemory">MyMemory (sense clau, bàsic)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                Clau API Gemini (opcional, es desa només al teu navegador)
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                onBlur={handleSave}
                placeholder="AIza..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                Model Gemini (Quadern d’Investigació i Traducció)
              </label>
              <select
                value={settings.geminiModel}
                onChange={(e) => updateSettings({ geminiModel: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
              >
                <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Recomanat · multimodal 1M · alta fiabilitat)</option>
                <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite (Ultra ràpid · 1M context · gratuït)</option>
                <option value="gemini-4-argon">Gemini 4 Argon (Raonament profund per a investigació)</option>
                <option value="gemini-4-neon">Gemini 4 Neon (Màxima qualitat literària)</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)]/40 p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            <div className="mb-1 flex items-center justify-between gap-2 font-semibold text-[var(--text-primary)]">
              <span>Com aconseguir la teva clau gratuïta de Gemini en 1 minut</span>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Obrir Google AI Studio <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="list-decimal space-y-0.5 pl-4">
              <li>Obre Google AI Studio amb el teu compte de Google i prem <strong>Create API key</strong>.</li>
              <li>Copia la clau (comença per <code>AIza...</code>) i enganxa-la al camp superior.</li>
              <li>La clau es desa només al teu navegador i activa alhora el <strong>Quadern d’Investigació</strong>, la <strong>Traducció teatral</strong> i les <strong>Veus neuronals Gemini TTS</strong> del Mode Assaig.</li>
            </ol>
          </div>
        </section>

        {/* Theme Picker */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            Aparença i tema de la interfície
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEME_OPTIONS.map((t) => {
              const selected = settings.theme === t.id || (settings.theme === 'system' && t.id === 'dark');
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateSettings({ theme: t.id })}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex overflow-hidden rounded-full border border-[var(--border-strong)]">
                      {t.swatches.map((hex) => (
                        <span key={hex} className="h-3.5 w-3.5" style={{ backgroundColor: hex }} />
                      ))}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {t.mode === 'dark' ? 'Fosc' : 'Clar'}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{t.name}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{t.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Writing Goals & Pomodoro */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Target className="h-4 w-4 text-[var(--accent)]" />
            Objectius d’escriptura i Pomodoro
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {play && (
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  Objectiu diari de paraules (aquesta obra)
                </label>
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={play.writingGoalWordsPerDay}
                  onChange={(e) =>
                    updateActivePlay((p) => {
                      p.writingGoalWordsPerDay = Math.max(50, Number(e.target.value));
                      return p;
                    }, false)
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                Durada sessió Pomodoro (minuts)
              </label>
              <input
                type="number"
                min={5}
                max={90}
                value={settings.pomodoroMinutes}
                onChange={(e) => updateSettings({ pomodoroMinutes: Math.max(5, Number(e.target.value)) })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
              />
            </div>
          </div>
        </section>
        {/* Privacy & Local-First Guarantee */}
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-4 py-3 text-[11px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              <strong>100 % local-first i privat:</strong> les teves obres, claus i dades no passen mai per cap servidor propi.
            </span>
          </div>
          <a
            href="./privacitat.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
          >
            Política de privacitat <ExternalLink className="h-3 w-3" />
          </a>
        </section>
      </div>
    </ModalDialog>
  );
}
