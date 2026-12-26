import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CircleHelp,
  Cloud,
  CloudOff,
  Download,
  Feather,
  FolderKanban,
  Github,
  History,
  Palette,
  Play as PlayIcon,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { THEME_OPTIONS } from '../../data/themes';
import { getThemeLabel, UI_LANGUAGE_OPTIONS, useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { ActiveModule } from '../../types/play';

interface TopBarProps {
  onOpenLibrary: () => void;
  onOpenExport: () => void;
  onOpenSettings: () => void;
}

export function TopBar({ onOpenLibrary, onOpenExport, onOpenSettings }: TopBarProps) {
  const { t, lang } = useT();
  const moduleTabs: Array<{ id: ActiveModule; label: string }> = [
    { id: 'escriptura', label: t.tabWrite },
    { id: 'estructura', label: t.tabStructure },
    { id: 'personatges', label: t.tabCharacters },
    { id: 'notes', label: t.tabNotes },
    { id: 'investigacio', label: t.tabResearch },
    { id: 'fitxa', label: t.tabDossier },
    { id: 'esborranys', label: t.tabDrafts },
  ];
  const plays = usePlayStore((s) => s.plays);
  const activePlayId = usePlayStore((s) => s.activePlayId);
  const activeModule = usePlayStore((s) => s.activeModule);
  const setActiveModule = usePlayStore((s) => s.setActiveModule);
  const settings = usePlayStore((s) => s.settings);
  const updateSettings = usePlayStore((s) => s.updateSettings);
  const syncStatus = usePlayStore((s) => s.syncStatus);
  const syncMessage = usePlayStore((s) => s.syncMessage);
  const googleUser = usePlayStore((s) => s.googleUser);
  const syncNowToDrive = usePlayStore((s) => s.syncNowToDrive);
  const draftsCount = usePlayStore((s) => s.drafts.length);

  const activePlay = plays.find((p) => p.id === activePlayId);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [themeMenuOpen]);

  return (
    <header className="no-print flex min-h-13 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 select-none lg:flex-nowrap lg:px-3 lg:py-0">
      {/* Left: Brand + Active Play selector + Save/Sync badge */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenLibrary}
          title={t.libraryTooltip}
          className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          <FolderKanban className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="hidden xl:inline">{t.library}</span>
        </button>

        <a
          href="./presentacio.html"
          title={t.landingTutorialLink}
          className="flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-[var(--bg-panel-hover)]"
        >
          <Feather className="h-4 w-4 text-[var(--accent)]" />
          <span className="hidden text-xs font-semibold tracking-wide text-[var(--text-secondary)] lg:inline">
            Taula de dramaturg
          </span>
        </a>

        {activePlay && (
          <button
            type="button"
            onClick={onOpenLibrary}
            className="flex max-w-[190px] items-center gap-1.5 truncate rounded-md px-2 py-1 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            title={`${activePlay.title} — ${activePlay.currentPhaseLabel}`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">{activePlay.title}</span>
          </button>
        )}

        <button
          type="button"
          onClick={googleUser ? syncNowToDrive : onOpenSettings}
          title={syncMessage}
          className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent)] md:flex"
        >
          {syncStatus === 'syncing' ? (
            <RefreshCw className="h-3 w-3 animate-spin text-[var(--accent)]" />
          ) : syncStatus === 'offline' ? (
            <CloudOff className="h-3 w-3 text-amber-400" />
          ) : googleUser ? (
            <Cloud className="h-3 w-3 text-emerald-400" />
          ) : (
            <Cloud className="h-3 w-3 text-[var(--text-muted)]" />
          )}
          <span className="max-w-[155px] truncate">{syncMessage}</span>
        </button>
      </div>

      {/* Center: Main Module Tabs */}
      <nav aria-label={t.modulesNavAria} className="order-3 flex w-full min-w-0 items-center gap-0.5 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1 lg:order-none lg:w-auto">
        {moduleTabs.map((tab) => {
          const isActive = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveModule(tab.id)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium transition-colors xl:px-2.5 ${
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--accent)]/40'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.id === 'esborranys' && <History className="h-3 w-3 shrink-0" />}
              <span>{tab.label}</span>
              {tab.id === 'esborranys' && draftsCount > 0 && (
                <span className="ml-0.5 rounded-full bg-[var(--accent)]/25 px-1.5 text-[10px] text-[var(--text-primary)]">
                  {draftsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Rehearsal mode, Export, Settings, Theme */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveModule(activeModule === 'assaig' ? 'escriptura' : 'assaig')}
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
            activeModule === 'assaig'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:border-[var(--accent)]'
          }`}
        >
          <PlayIcon className="h-3 w-3 shrink-0 fill-current" />
          <span className="hidden sm:inline">{t.rehearsalMode}</span>
          <span className="sm:hidden">{t.rehearsalShort}</span>
        </button>

        <select
          value={lang}
          onChange={(e) => updateSettings({ uiLanguage: e.target.value as typeof lang })}
          title={t.languageTooltip}
          aria-label={t.languageTooltip}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] outline-none hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
        >
          {UI_LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code}>
              {opt.short}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onOpenExport}
          title={t.exportTooltip}
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          <Download className="h-4 w-4" />
        </button>

        <a
          href="./presentacio.html#tutorial"
          title={t.landingTutorialLink}
          aria-label={t.landingTutorialLink}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)] sm:px-2.5"
        >
          <CircleHelp className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="hidden sm:inline">{t.tutorialBtn}</span>
        </a>

        <a
          href="https://github.com/pepmaura/taula-de-dramaturg"
          target="_blank"
          rel="noopener noreferrer"
          title={`${t.settingsFossTitle} — ${t.settingsFossRepo}`}
          aria-label={`${t.settingsFossTitle} — ${t.settingsFossRepo}`}
          className="hidden rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)] sm:inline-flex"
        >
          <Github className="h-4 w-4" />
        </a>

        <button
          type="button"
          onClick={onOpenSettings}
          title={t.settingsTooltip}
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>

        <div className="relative" ref={themeMenuRef}>
          <button
            type="button"
            onClick={() => setThemeMenuOpen((v) => !v)}
            title={t.themeTooltip}
            aria-expanded={themeMenuOpen}
            aria-haspopup="menu"
            className={`rounded-lg p-1.5 transition-colors ${
              themeMenuOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Palette className="h-4 w-4" />
          </button>

          {themeMenuOpen && (
            <div
              role="menu"
              aria-label={t.themeMenuTitle}
              className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-xl"
            >
              <div className="px-2 pb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                {t.themeMenuTitle}
              </div>
              <div className="space-y-1">
                {THEME_OPTIONS.map((th) => {
                  const selected = settings.theme === th.id || (settings.theme === 'system' && th.id === 'dark');
                  const lbl = getThemeLabel(th.id, t);
                  return (
                    <button
                      key={th.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        updateSettings({ theme: th.id });
                        setThemeMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]/40'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex overflow-hidden rounded-full border border-[var(--border-strong)]">
                          <span className="h-4 w-2.5" style={{ backgroundColor: th.swatches[0] }} />
                          <span className="h-4 w-2.5" style={{ backgroundColor: th.swatches[2] }} />
                        </span>
                        <div>
                          <div className="font-medium leading-tight">{lbl.name}</div>
                          <div className="text-[10px] leading-tight text-[var(--text-muted)]">{lbl.description}</div>
                        </div>
                      </div>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
