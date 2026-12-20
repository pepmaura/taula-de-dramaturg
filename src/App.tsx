import { useEffect, useState } from 'react';
import { TopBar } from './components/common/TopBar';
import { ScriptEditorView } from './components/editor/ScriptEditorView';
import { ExportModal } from './components/modals/ExportModal';
import { ProjectLibraryModal } from './components/modals/ProjectLibraryModal';
import { SettingsSyncModal } from './components/modals/SettingsSyncModal';
import { CharactersView } from './components/modules/CharactersView';
import { DossierView } from './components/modules/DossierView';
import { DraftsView } from './components/modules/DraftsView';
import { NotesView } from './components/modules/NotesView';
import { RehearsalModeView } from './components/modules/RehearsalModeView';
import { ResearchView } from './components/modules/ResearchView';
import { StructureView } from './components/modules/StructureView';
import { usePlayStore } from './store/usePlayStore';

export function App() {
  const initialized = usePlayStore((s) => s.initialized);
  const plays = usePlayStore((s) => s.plays);
  const initApp = usePlayStore((s) => s.initApp);
  const activeModule = usePlayStore((s) => s.activeModule);
  const toastMessage = usePlayStore((s) => s.toastMessage);
  const syncNowToDrive = usePlayStore((s) => s.syncNowToDrive);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    initApp();
  }, [initApp]);

  // Re-sync automatically when browser comes back online
  useEffect(() => {
    const onOnline = () => {
      syncNowToDrive();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncNowToDrive]);

  if (!initialized) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg-app)] text-sm text-[var(--text-secondary)]">
        Carregant Taula de dramaturg...
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <TopBar
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {plays.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">La biblioteca és buida</h2>
            <p className="max-w-md text-xs text-[var(--text-secondary)]">
              Crea una obra nova a partir d’una plantilla teatral o importa un manuscrit existent (.docx, .fountain o .taula.json).
            </p>
            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="rounded-lg bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Obrir Biblioteca / Nova obra
            </button>
          </div>
        ) : (
          <>
            {activeModule === 'escriptura' && <ScriptEditorView />}
            {activeModule === 'estructura' && <StructureView />}
            {activeModule === 'personatges' && <CharactersView />}
            {activeModule === 'notes' && <NotesView />}
            {activeModule === 'investigacio' && <ResearchView />}
            {activeModule === 'fitxa' && <DossierView />}
            {activeModule === 'esborranys' && <DraftsView />}
            {activeModule === 'assaig' && <RehearsalModeView />}
          </>
        )}
      </main>

      <ProjectLibraryModal open={libraryOpen} onClose={() => setLibraryOpen(false)} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <SettingsSyncModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Non-intrusive Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-5 bottom-12 z-50 rounded-xl border border-[var(--accent)]/60 bg-[var(--bg-panel)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] shadow-2xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
