import { useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, ExternalLink, Globe, Info, Languages, LogOut, Palette, ShieldCheck, Target } from 'lucide-react';
import { THEME_OPTIONS } from '../../data/themes';
import { getThemeLabel, UI_LANGUAGE_OPTIONS, useT } from '../../i18n/translations';
import { isChromeExtensionContext } from '../../services/authAdapter';
import { usePlayStore } from '../../store/usePlayStore';
import { hasChromeOnDeviceTranslator } from '../../utils/translation';
import { ModalDialog } from '../common/ModalDialog';

interface SettingsSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsSyncModal({ open, onClose }: SettingsSyncModalProps) {
  const { t } = useT();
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
      title={t.settingsTitle}
      subtitle={`${t.settingsEnvLabel} ${isExt ? t.settingsEnvExt : t.settingsEnvWeb}`}
    >
      <div className="space-y-6 text-xs">
        {/* Interface Language Picker */}
        <section className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Globe className="h-4 w-4 text-[var(--accent)]" />
            {t.settingsLanguageTitle}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">{t.settingsLanguageDesc}</p>
          <div className="grid grid-cols-3 gap-2">
            {UI_LANGUAGE_OPTIONS.map((opt) => {
              const selected = settings.uiLanguage === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => updateSettings({ uiLanguage: opt.code })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional Integrations Overview */}
        <section className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Info className="h-4 w-4 shrink-0 text-emerald-400" />
            {t.settingsNoKeyTitle}
          </div>
          <p>{t.settingsNoKeyBody}</p>
          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5">
              <div className="font-semibold text-[var(--text-primary)]">{t.settingsDriveAddsTitle}</div>
              <p className="mt-0.5">{t.settingsDriveAddsDesc}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5">
              <div className="font-semibold text-[var(--text-primary)]">{t.settingsGeminiAddsTitle}</div>
              <p className="mt-0.5">{t.settingsGeminiAddsDesc}</p>
            </div>
          </div>
        </section>

        {/* Google Drive Visible Folder Sync */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Cloud className="h-4 w-4 text-[var(--accent)]" />
              {t.settingsDriveTitle}
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                {t.settingsOptionalBadge}
              </span>
            </div>
            <span className="rounded-full bg-[var(--bg-panel)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {syncStatus === 'synced' ? t.settingsSynced : syncMessage}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{t.settingsDriveDesc}</p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">{t.settingsDriveFolder}</label>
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
                  {t.settingsClientId}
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
            {t.settingsAutoSync}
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
                  <CloudUpload className="h-3.5 w-3.5" /> {t.settingsPushNow}
                </button>
                <button
                  type="button"
                  onClick={pullFromDrive}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1.5 font-semibold text-[var(--text-primary)]"
                >
                  <CloudDownload className="h-3.5 w-3.5" /> {t.settingsPullDrive}
                </button>
                <button
                  type="button"
                  onClick={disconnectGoogleAccount}
                  className="flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" /> {t.settingsSignOut}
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
              <Cloud className="h-4 w-4" /> {t.settingsConnectGoogle}
            </button>
          )}
        </section>

        {/* Translation Engine Settings */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Languages className="h-4 w-4 text-[var(--accent)]" />
            {t.settingsTranslationTitle}
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              {t.settingsOptionalBadge}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {t.settingsTranslationDesc}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">{t.settingsPreferredEngine}</label>
              <select
                value={settings.translationProvider}
                onChange={(e) =>
                  updateSettings({
                    translationProvider: e.target.value as typeof settings.translationProvider,
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
              >
                <option value="auto">{t.settingsEngineAuto}</option>
                <option value="gemini">{t.settingsEngineGemini}</option>
                <option value="chrome-ai">
                  Chrome Translator ({hasChromeTranslator ? t.settingsEngineChromeAvail : t.settingsEngineChromeMissing})
                </option>
                <option value="mymemory">{t.settingsEngineMyMemory}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                {t.settingsGeminiKeyLabel}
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
                {t.settingsGeminiModelLabel}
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
              <span>{t.settingsGetKeyTitle}</span>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                {t.settingsOpenAIStudio} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="list-decimal space-y-0.5 pl-4">
              <li>{t.settingsGetKeyStep1}</li>
              <li>{t.settingsGetKeyStep2}</li>
              <li>{t.settingsGetKeyStep3}</li>
            </ol>
          </div>
        </section>

        {/* Theme Picker */}
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            {t.settingsThemeTitle}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEME_OPTIONS.map((th) => {
              const selected = settings.theme === th.id || (settings.theme === 'system' && th.id === 'dark');
              const lbl = getThemeLabel(th.id, t);
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => updateSettings({ theme: th.id })}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex overflow-hidden rounded-full border border-[var(--border-strong)]">
                      {th.swatches.map((hex) => (
                        <span key={hex} className="h-3.5 w-3.5" style={{ backgroundColor: hex }} />
                      ))}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {th.mode === 'dark' ? t.themeDarkMode : t.themeLightMode}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{lbl.name}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{lbl.description}</div>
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
            {t.settingsGoalsTitle}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {play && (
              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  {t.settingsDailyGoal}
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
                {t.settingsPomodoroMins}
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
        <section className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-4 py-3 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{t.settingsPrivacyNote}</span>
            </div>
            <a
              href="./privacitat.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
            >
              {t.settingsPrivacyLink} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-2.5">
            <div className="font-semibold text-[var(--text-primary)]">{t.settingsFossTitle}</div>
            <p className="mt-0.5">{t.settingsFossDesc}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href="./presentacio.html#tutorial"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
              >
                {t.landingTutorialLink} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://github.com/pepmaura/taula-de-dramaturg"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
              >
                {t.settingsFossRepo} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://github.com/pepmaura/taula-de-dramaturg/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
              >
                {t.settingsFossIssues} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://github.com/pepmaura/taula-de-dramaturg/blob/main/LICENSE"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
              >
                {t.settingsFossLicense} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
}
