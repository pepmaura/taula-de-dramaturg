import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Cpu,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  Info,
  Languages,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { DEFAULT_LOCAL_AI_URL } from '../../data/db';
import { THEME_OPTIONS } from '../../data/themes';
import { getThemeLabel, UI_LANGUAGE_OPTIONS, useT } from '../../i18n/translations';
import { detectLocalModels } from '../../services/aiProvider';
import { isChromeExtensionContext } from '../../services/authAdapter';
import {
  BROWSER_AI_MODELS,
  deleteBrowserModelCache,
  ensureBrowserModelLoaded,
  getBrowserAiState,
  isBrowserModelCached,
  isWebGpuSupported,
  resolveBrowserModelId,
  subscribeBrowserAiState,
  unloadBrowserModel,
  type BrowserAiRuntimeState,
} from '../../services/browserWebLlm';
import { usePlayStore } from '../../store/usePlayStore';
import type { AIProviderId } from '../../types/play';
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
  const [localUrl, setLocalUrl] = useState(settings.localAiBaseUrl || DEFAULT_LOCAL_AI_URL);
  const [localModel, setLocalModel] = useState(settings.localAiModel || '');
  const [localApiKey, setLocalApiKey] = useState(settings.localAiApiKey || '');
  const [detectingLocal, setDetectingLocal] = useState(false);
  const [detectedLocalModels, setDetectedLocalModels] = useState<string[]>([]);
  const [localDetectStatus, setLocalDetectStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  const [browserState, setBrowserState] = useState<BrowserAiRuntimeState>(getBrowserAiState);
  const [selectedBrowserCached, setSelectedBrowserCached] = useState(false);
  const [deletingBrowserCache, setDeletingBrowserCache] = useState(false);

  const isExt = isChromeExtensionContext();
  const hasChromeTranslator = hasChromeOnDeviceTranslator();
  const webGpuSupported = isWebGpuSupported();
  const activeAiProvider: AIProviderId = settings.aiProvider || 'gemini';
  const selectedBrowserModelId = resolveBrowserModelId(settings.browserAiModel);
  const selectedBrowserOption =
    BROWSER_AI_MODELS.find((m) => m.id === selectedBrowserModelId) || BROWSER_AI_MODELS[0];

  useEffect(() => {
    setClientId(settings.googleClientId);
    setFolderName(settings.googleFolderName);
    setGeminiKey(settings.geminiApiKey);
    setLocalUrl(settings.localAiBaseUrl || DEFAULT_LOCAL_AI_URL);
    setLocalModel(settings.localAiModel || '');
    setLocalApiKey(settings.localAiApiKey || '');
  }, [
    open,
    settings.googleClientId,
    settings.googleFolderName,
    settings.geminiApiKey,
    settings.localAiBaseUrl,
    settings.localAiModel,
    settings.localAiApiKey,
  ]);

  useEffect(() => subscribeBrowserAiState(setBrowserState), []);

  useEffect(() => {
    if (!open || activeAiProvider !== 'browser-webgpu') return;
    let cancelled = false;
    isBrowserModelCached(selectedBrowserModelId).then((cached) => {
      if (!cancelled) setSelectedBrowserCached(cached);
    });
    return () => {
      cancelled = true;
    };
  }, [open, activeAiProvider, selectedBrowserModelId, browserState.status]);

  const handleSave = async () => {
    await updateSettings({
      googleClientId: clientId.trim(),
      googleFolderName: folderName.trim() || 'Taula de dramaturg',
      geminiApiKey: geminiKey.trim(),
      localAiBaseUrl: localUrl.trim() || DEFAULT_LOCAL_AI_URL,
      localAiModel: localModel.trim(),
      localAiApiKey: localApiKey.trim(),
    });
  };

  const handleDetectLocalModels = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? localUrl).trim() || DEFAULT_LOCAL_AI_URL;
    setDetectingLocal(true);
    setLocalDetectStatus(null);
    try {
      const res = await detectLocalModels(targetUrl, localApiKey.trim());
      setDetectedLocalModels(res.models);
      if (res.models.length === 0) {
        setLocalDetectStatus({ kind: 'error', message: t.settingsLocalApiNoModels });
      } else {
        setLocalDetectStatus({
          kind: 'ok',
          message: `✓ ${res.models.length} ${t.settingsLocalApiDetectedCount} (${res.serverKind})`,
        });
        if (!localModel.trim() || !res.models.includes(localModel.trim())) {
          const picked = res.models[0];
          setLocalModel(picked);
          await updateSettings({
            localAiBaseUrl: targetUrl,
            localAiModel: picked,
            localAiApiKey: localApiKey.trim(),
          });
        } else {
          await updateSettings({
            localAiBaseUrl: targetUrl,
            localAiApiKey: localApiKey.trim(),
          });
        }
      }
    } catch (err) {
      setDetectedLocalModels([]);
      setLocalDetectStatus({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Error detectant models locals.',
      });
    } finally {
      setDetectingLocal(false);
    }
  };

  const handleLoadBrowserModel = async () => {
    try {
      await ensureBrowserModelLoaded(selectedBrowserModelId);
      setSelectedBrowserCached(true);
    } catch {
      // error is reflected in browserState.error
    }
  };

  const handleDeleteBrowserCache = async () => {
    setDeletingBrowserCache(true);
    try {
      await deleteBrowserModelCache(selectedBrowserModelId);
      setSelectedBrowserCached(false);
    } finally {
      setDeletingBrowserCache(false);
    }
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

        {/* AI & Translation Engine Settings */}
        <section className="space-y-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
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

          {/* Active AI Provider Switcher */}
          <div className="space-y-1.5">
            <label className="block font-semibold text-[var(--text-secondary)]">{t.settingsAiProviderLabel}</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  { id: 'gemini' as const, label: t.settingsAiTabGemini, icon: Sparkles },
                  { id: 'local-api' as const, label: t.settingsAiTabLocalApi, icon: Server },
                  { id: 'browser-webgpu' as const, label: t.settingsAiTabBrowser, icon: Cpu },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const selected = activeAiProvider === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateSettings({ aiProvider: id })}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panel 1: Gemini API (Cloud) */}
          {activeAiProvider === 'gemini' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <div>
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
            </div>
          )}

          {/* Panel 2: Local AI Server (Ollama / LM Studio / OpenAI-compatible) */}
          {activeAiProvider === 'local-api' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3">
              {/* Quick server presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const url = 'http://localhost:11434/v1';
                    setLocalUrl(url);
                    updateSettings({ localAiBaseUrl: url });
                  }}
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-app)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  Ollama (localhost:11434)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = 'http://localhost:1234/v1';
                    setLocalUrl(url);
                    updateSettings({ localAiBaseUrl: url });
                  }}
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-app)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  LM Studio (localhost:1234)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = 'http://localhost:8080/v1';
                    setLocalUrl(url);
                    updateSettings({ localAiBaseUrl: url });
                  }}
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-app)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  llama.cpp (localhost:8080)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    {t.settingsLocalApiUrlLabel}
                  </label>
                  <input
                    type="text"
                    value={localUrl}
                    onChange={(e) => setLocalUrl(e.target.value)}
                    onBlur={handleSave}
                    placeholder="http://localhost:11434/v1"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    {t.settingsLocalApiKeyLabel}
                  </label>
                  <input
                    type="password"
                    value={localApiKey}
                    onChange={(e) => setLocalApiKey(e.target.value)}
                    onBlur={handleSave}
                    placeholder="ollama / sk-..."
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    {t.settingsLocalApiModelLabel}
                  </label>
                  {detectedLocalModels.length > 0 ? (
                    <div className="flex gap-2">
                      <select
                        value={detectedLocalModels.includes(localModel) ? localModel : ''}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          setLocalModel(e.target.value);
                          updateSettings({ localAiModel: e.target.value, localAiBaseUrl: localUrl.trim() || DEFAULT_LOCAL_AI_URL });
                        }}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                      >
                        {detectedLocalModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={localModel}
                      onChange={(e) => setLocalModel(e.target.value)}
                      onBlur={handleSave}
                      placeholder="Ex. gemma3:12b, qwen2.5:14b, salamandra..."
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                    />
                  )}
                </div>
                <button
                  type="button"
                  disabled={detectingLocal}
                  onClick={() => handleDetectLocalModels()}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {detectingLocal ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {detectingLocal ? t.settingsLocalApiDetecting : t.settingsLocalApiDetectBtn}
                </button>
              </div>

              {localDetectStatus && (
                <div
                  className={`rounded-lg border px-3 py-2 text-[11px] leading-relaxed ${
                    localDetectStatus.kind === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {localDetectStatus.message}
                </div>
              )}

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                <div className="font-semibold text-[var(--text-primary)]">{t.settingsLocalApiTipTitle}</div>
                <p className="mt-0.5">{t.settingsLocalApiTipBody}</p>
              </div>
            </div>
          )}

          {/* Panel 3: In-Browser AI (WebGPU / WebLLM) */}
          {activeAiProvider === 'browser-webgpu' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    webGpuSupported
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <Cpu className="h-3 w-3" />
                  {webGpuSupported ? t.settingsBrowserAiStatusSupported : t.settingsBrowserAiStatusUnsupported}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedBrowserCached && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      <HardDrive className="h-3 w-3" /> {t.settingsBrowserAiCachedBadge}
                    </span>
                  )}
                  {browserState.status === 'ready' && browserState.loadedModelId === selectedBrowserModelId && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> {t.settingsBrowserAiReadyBadge}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  {t.settingsBrowserAiModelLabel}
                </label>
                <select
                  value={selectedBrowserModelId}
                  onChange={(e) => updateSettings({ browserAiModel: e.target.value })}
                  disabled={browserState.status === 'loading'}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-[var(--text-primary)]"
                >
                  {BROWSER_AI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.sizeLabel} · {m.vramLabel})
                    </option>
                  ))}
                </select>
                {selectedBrowserOption && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">{selectedBrowserOption.note}</p>
                )}
              </div>

              {/* Download / Load Progress Bar */}
              {browserState.status === 'loading' && (
                <div className="space-y-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-app)] p-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 truncate font-medium text-[var(--text-primary)]">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                      <span className="truncate">{browserState.progressText || 'Carregant...'}</span>
                    </span>
                    <span className="shrink-0 font-bold text-[var(--accent)]">
                      {Math.round(browserState.progress * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                      style={{ width: `${Math.max(3, Math.round(browserState.progress * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {browserState.error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                  {browserState.error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!webGpuSupported || browserState.status === 'loading'}
                  onClick={handleLoadBrowserModel}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
                >
                  {browserState.status === 'loading' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {selectedBrowserCached ? t.settingsBrowserAiLoadBtn : t.settingsBrowserAiDownloadBtn}
                </button>

                {browserState.status === 'ready' && browserState.loadedModelId && (
                  <button
                    type="button"
                    onClick={() => unloadBrowserModel()}
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-2.5 py-1.5 font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                  >
                    {t.settingsBrowserAiUnloadBtn}
                  </button>
                )}

                {selectedBrowserCached && (
                  <button
                    type="button"
                    disabled={deletingBrowserCache || browserState.status === 'loading'}
                    onClick={handleDeleteBrowserCache}
                    className="flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/10 disabled:opacity-45"
                  >
                    <Trash2 className="h-3 w-3" /> {t.settingsBrowserAiDeleteCacheBtn}
                  </button>
                )}
              </div>

              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {t.settingsBrowserAiTip}
              </p>
            </div>
          )}

          {/* Preferred Translation Engine Selector */}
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
              <option value="local-api">{t.settingsEngineLocalApi}</option>
              <option value="browser-webgpu">{t.settingsEngineBrowserWebGpu}</option>
              <option value="chrome-ai">
                Chrome Translator ({hasChromeTranslator ? t.settingsEngineChromeAvail : t.settingsEngineChromeMissing})
              </option>
              <option value="mymemory">{t.settingsEngineMyMemory}</option>
            </select>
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
