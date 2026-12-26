import { create } from 'zustand';
import { db, DEFAULT_SETTINGS, loadSettings, saveSettings } from '../data/db';
import { CHARACTER_COLORS, createDemoPlay, createPlayFromTemplate } from '../data/templates';
import { isLightTheme } from '../data/themes';
import {
  fetchGoogleUserProfile,
  getGoogleAccessToken,
  signOutGoogle,
} from '../services/authAdapter';
import {
  consumePendingWebClips,
  readLightweightPreferencesFromChrome,
  syncLightweightPreferencesToChrome,
} from '../services/chromeBridge';
import {
  pullPlaysFromGoogleDrive,
  syncDraftToGoogleDrive,
  syncPlayToGoogleDrive,
  trashDriveFile,
  uploadDocxAsGoogleDoc,
} from '../services/googleDriveSync';
import type {
  Act,
  ActiveModule,
  AppSettings,
  BlockType,
  Character,
  DraftPhase,
  GoogleUserProfile,
  LanguageCode,
  NoteCategory,
  NoteItem,
  Play,
  ResearchItem,
  ScriptBlock,
  SyncStatus,
} from '../types/play';
import { getPlayWordCount, makeMonogram } from '../utils/analytics';

interface PlayStoreState {
  initialized: boolean;
  plays: Play[];
  activePlayId: string | null;
  activeSceneId: string | null;
  activeModule: ActiveModule;
  highlightedBlockId: string | null;

  drafts: DraftPhase[];
  settings: AppSettings;

  // Undo / Redo stacks for active play
  undoStack: Play[];
  redoStack: Play[];

  // Google Auth & Sync state
  googleToken: string | null;
  googleUser: GoogleUserProfile | null;
  syncStatus: SyncStatus;
  syncMessage: string;
  toastMessage: string | null;

  // Actions
  initApp: () => Promise<void>;
  showToast: (msg: string) => void;
  setActiveModule: (mod: ActiveModule) => void;
  setActivePlay: (playId: string) => Promise<void>;
  setActiveScene: (sceneId: string, focusBlockId?: string) => void;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;

  // Play CRUD & Library
  createNewPlay: (title: string, author: string, templateId: string) => Promise<Play>;
  importPlayResult: (play: Play, importedDrafts?: DraftPhase[]) => Promise<void>;
  duplicatePlayAsNewCopy: (playId: string, newTitle?: string) => Promise<Play | null>;
  deletePlay: (playId: string, alsoTrashInDrive?: boolean) => Promise<void>;
  updateActivePlay: (updater: (play: Play) => Play, recordUndo?: boolean, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;

  // Structure & Blocks
  addAct: (title?: string) => void;
  renameAct: (actId: string, title: string) => void;
  deleteAct: (actId: string) => void;
  addScene: (actId: string, title?: string) => void;
  updateSceneMeta: (sceneId: string, updates: { title?: string; synopsis?: string; estimatedSeconds?: number }) => void;
  deleteScene: (actId: string, sceneId: string) => void;
  discardScene: (actId: string, sceneId: string, reason?: string) => void;
  restoreDiscardedSnippet: (snippetId: string, targetActId: string) => void;
  deleteDiscardedSnippet: (snippetId: string) => void;
  reorderActs: (fromIdx: number, toIdx: number) => void;
  reorderScenesInAct: (actId: string, fromIdx: number, toIdx: number) => void;
  moveSceneToAct: (sceneId: string, targetActId: string, targetIndex?: number) => void;

  // Script Blocks
  addBlockAfter: (sceneId: string, afterBlockId: string | null, type: BlockType, character?: { id?: string; name?: string }) => string;
  updateBlock: (sceneId: string, blockId: string, patch: Partial<ScriptBlock>) => void;
  deleteBlock: (sceneId: string, blockId: string) => void;
  discardBlock: (sceneId: string, blockId: string) => void;
  reorderBlocksInScene: (sceneId: string, fromIdx: number, toIdx: number) => void;
  setTranslationForBlock: (lang: LanguageCode, blockId: string, text: string) => void;
  setTranslationsBulk: (lang: LanguageCode, map: Record<string, string>) => void;

  // Characters
  addCharacter: (name: string, roleSubtitle?: string) => Character;
  updateCharacter: (charId: string, patch: Partial<Character>) => void;
  deleteCharacter: (charId: string) => void;
  globalRenameCharacter: (charId: string, newName: string, alsoInStageDirections?: boolean) => void;

  // Notes & Research
  addNote: (note: Omit<NoteItem, 'id' | 'createdAt'>) => void;
  updateNote: (noteId: string, patch: Partial<NoteItem>) => void;
  deleteNote: (noteId: string) => void;
  addResearchItem: (item: Omit<ResearchItem, 'id' | 'createdAt'>) => void;
  deleteResearchItem: (itemId: string) => void;

  // Rehearsal logs
  recordRehearsalTime: (sceneId: string, actualSeconds: number, note?: string) => void;

  // Drafts & Rewriting Phases (Esborranys i fases)
  createDraftPhase: (opts: {
    phaseName: string;
    phaseTag: DraftPhase['phaseTag'];
    pinned: boolean;
    notes: string;
  }) => Promise<DraftPhase | null>;
  togglePinDraft: (draftId: string) => Promise<void>;
  deleteDraft: (draftId: string) => Promise<void>;
  restoreFromDraft: (draftId: string) => Promise<void>;
  forkDraftAsNewPlay: (draftId: string, newTitle: string) => Promise<Play | null>;

  // Google Drive Sync
  connectGoogleAccount: () => Promise<void>;
  disconnectGoogleAccount: () => Promise<void>;
  syncNowToDrive: () => Promise<void>;
  pullFromDrive: () => Promise<void>;
  saveToGoogleDocs: (docName: string, docxBlob: Blob) => Promise<{ name: string; url: string } | null>;
}

let driveSyncTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let lastUndoCoalesceKey: string | null = null;
let lastUndoTimestamp = 0;

function applyThemeToDocument(theme: AppSettings['theme']): void {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', theme === 'system' ? 'light dark' : isLightTheme(theme) ? 'light' : 'dark');
  }
}

function ensureActHeadingInAct(act: Act, normalizeOrder = false): boolean {
  if (act.scenes.length === 0) return false;
  let changed = false;

  if (normalizeOrder) {
    // Strip orphaned act-heading blocks from scenes that are no longer first in this act
    for (let i = 1; i < act.scenes.length; i += 1) {
      const sc = act.scenes[i];
      if (sc.blocks.length > 1 && sc.blocks.some((b) => b.type === 'act-heading')) {
        const filtered = sc.blocks.filter((b) => b.type !== 'act-heading');
        if (filtered.length > 0) {
          sc.blocks = filtered;
          changed = true;
        }
      }
    }

    const first = act.scenes[0];
    const existingIdx = first.blocks.findIndex((b) => b.type === 'act-heading');
    const desiredTitle = act.title.toUpperCase();
    if (existingIdx === -1) {
      first.blocks.unshift({
        id: crypto.randomUUID(),
        type: 'act-heading',
        text: desiredTitle,
      });
      changed = true;
    } else {
      const heading = first.blocks[existingIdx];
      if (heading.text.trim().toUpperCase() !== desiredTitle) {
        heading.text = desiredTitle;
        changed = true;
      }
      if (existingIdx !== 0) {
        first.blocks.splice(existingIdx, 1);
        first.blocks.unshift(heading);
        changed = true;
      }
    }
    return changed;
  }

  const hasAnyActHeading = act.scenes.some((sc) => sc.blocks.some((b) => b.type === 'act-heading'));
  if (!hasAnyActHeading) {
    act.scenes[0].blocks.unshift({
      id: crypto.randomUUID(),
      type: 'act-heading',
      text: act.title.toUpperCase(),
    });
    changed = true;
  }
  return changed;
}

function ensureActHeadingsInPlay(play: Play): boolean {
  let changed = false;
  for (const act of play.acts) {
    if (ensureActHeadingInAct(act, false)) {
      changed = true;
    }
  }
  return changed;
}

export const usePlayStore = create<PlayStoreState>((set, get) => ({
  initialized: false,
  plays: [],
  activePlayId: null,
  activeSceneId: null,
  activeModule: 'escriptura',
  highlightedBlockId: null,
  drafts: [],
  settings: { ...DEFAULT_SETTINGS },
  undoStack: [],
  redoStack: [],
  googleToken: null,
  googleUser: null,
  syncStatus: 'idle',
  syncMessage: 'Desat localment',
  toastMessage: null,

  showToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toastMessage: msg });
    toastTimer = setTimeout(() => set({ toastMessage: null }), 3500);
  },

  initApp: async () => {
    const localSettings = await loadSettings();
    const chromePrefs = await readLightweightPreferencesFromChrome();
    const mergedSettings: AppSettings = { ...localSettings, ...(chromePrefs || {}), id: 'global' };
    applyThemeToDocument(mergedSettings.theme);

    let plays = await db.plays.toArray();
    // Migrate legacy '.-' separator to ':' and ensure each act begins with its act-heading
    const needsActHeadingMigration = localStorage.getItem('taula_act_headings_migrated_v1') !== '1';
    for (const p of plays) {
      let dirty = false;
      if (p.typography?.characterSeparator === '.-') {
        p.typography.characterSeparator = ':';
        dirty = true;
      }
      if (needsActHeadingMigration && ensureActHeadingsInPlay(p)) {
        dirty = true;
      }
      if (dirty) {
        await db.plays.put(p);
      }
    }
    if (needsActHeadingMigration) {
      localStorage.setItem('taula_act_headings_migrated_v1', '1');
    }
    const alreadySeeded = localStorage.getItem('taula_demo_seeded') === '1';
    if (plays.length === 0 && !alreadySeeded) {
      localStorage.setItem('taula_demo_seeded', '1');
      const demo = createDemoPlay();
      await db.plays.put(demo);
      // Create an initial pinned draft phase for the demo play
      const initialDraft: DraftPhase = {
        id: crypto.randomUUID(),
        playId: demo.id,
        phaseName: 'Versió 0 — Escaleta inicial',
        phaseTag: 'escaleta',
        pinned: true,
        notes: 'Primera estructura de dos actes abans de la revisió de diàlegs.',
        createdAt: demo.createdAt,
        wordCount: getPlayWordCount(demo),
        sceneCount: demo.acts.reduce((s, a) => s + a.scenes.length, 0),
        characterCount: demo.characters.length,
        snapshot: structuredClone(demo),
      };
      await db.drafts.put(initialDraft);
      plays = [demo];
    }

    const activePlay =
      plays.find((p) => p.id === mergedSettings.activePlayId) || plays[0];
    const firstSceneId = activePlay?.acts[0]?.scenes[0]?.id || null;
    const drafts = activePlay ? await db.drafts.where('playId').equals(activePlay.id).reverse().sortBy('createdAt') : [];

    // Ingest any Chrome Extension Web Clipper items into the active play
    const pendingClips = await consumePendingWebClips();
    if (pendingClips.length > 0 && activePlay) {
      activePlay.research = [...pendingClips, ...activePlay.research];
      activePlay.updatedAt = new Date().toISOString();
      await db.plays.put(activePlay);
    }

    set({
      initialized: true,
      plays,
      activePlayId: activePlay?.id || null,
      activeSceneId: firstSceneId,
      drafts,
      settings: mergedSettings,
      syncStatus: navigator.onLine ? 'idle' : 'offline',
      syncMessage: navigator.onLine ? 'Desat ara (local)' : 'Mode fora de línia',
    });

    if (pendingClips.length > 0) {
      get().showToast(`S’han importat ${pendingClips.length} elements del Web Clipper a Investigació!`);
    }
  },

  setActiveModule: (mod) => set({ activeModule: mod }),

  setActivePlay: async (playId) => {
    const play = get().plays.find((p) => p.id === playId);
    if (!play) return;
    const drafts = await db.drafts.where('playId').equals(playId).reverse().sortBy('createdAt');
    const nextSettings = await saveSettings({ activePlayId: playId });
    await syncLightweightPreferencesToChrome(nextSettings);
    set({
      activePlayId: playId,
      activeSceneId: play.acts[0]?.scenes[0]?.id || null,
      drafts,
      settings: nextSettings,
      undoStack: [],
      redoStack: [],
    });
  },

  setActiveScene: (sceneId, focusBlockId) => {
    set({ activeSceneId: sceneId, highlightedBlockId: focusBlockId || null });
    if (focusBlockId) {
      setTimeout(() => {
        const el = document.querySelector(`[data-block-id="${focusBlockId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      setTimeout(() => set({ highlightedBlockId: null }), 2600);
    }
  },

  updateSettings: async (partial) => {
    const next = await saveSettings(partial);
    applyThemeToDocument(next.theme);
    await syncLightweightPreferencesToChrome(next);
    set({ settings: next });
  },

  createNewPlay: async (title, author, templateId) => {
    const play = createPlayFromTemplate(title, author, templateId, get().settings.uiLanguage);
    await db.plays.put(play);
    const nextPlays = [play, ...get().plays];
    const nextSettings = await saveSettings({ activePlayId: play.id });
    set({
      plays: nextPlays,
      activePlayId: play.id,
      activeSceneId: play.acts[0]?.scenes[0]?.id || null,
      drafts: [],
      settings: nextSettings,
      undoStack: [],
      redoStack: [],
      activeModule: 'escriptura',
    });
    get().showToast(`Obra «${play.title}» creada!`);
    return play;
  },

  importPlayResult: async (play, importedDrafts) => {
    ensureActHeadingsInPlay(play);
    await db.plays.put(play);
    if (importedDrafts && importedDrafts.length > 0) {
      await db.drafts.bulkPut(importedDrafts);
    }
    const nextPlays = [play, ...get().plays];
    set({
      plays: nextPlays,
      activePlayId: play.id,
      activeSceneId: play.acts[0]?.scenes[0]?.id || null,
      drafts: importedDrafts || [],
      activeModule: 'escriptura',
    });
    get().showToast(`Obra «${play.title}» importada correctament!`);
  },

  duplicatePlayAsNewCopy: async (playId, newTitle) => {
    const source = get().plays.find((p) => p.id === playId);
    if (!source) return null;
    const now = new Date().toISOString();
    const copy: Play = {
      ...structuredClone(source),
      id: crypto.randomUUID(),
      title: newTitle?.trim() || `${source.title} (Còpia)`,
      currentPhaseLabel: `Còpia de: ${source.currentPhaseLabel}`,
      driveFileId: undefined,
      driveModifiedTime: undefined,
      createdAt: now,
      updatedAt: now,
    };
    await db.plays.put(copy);
    set({
      plays: [copy, ...get().plays],
      activePlayId: copy.id,
      activeSceneId: copy.acts[0]?.scenes[0]?.id || null,
      drafts: [],
    });
    get().showToast(`Còpia independent «${copy.title}» creada!`);
    return copy;
  },

  deletePlay: async (playId, alsoTrashInDrive = false) => {
    const target = get().plays.find((p) => p.id === playId);
    const { googleToken } = get();

    if (alsoTrashInDrive && googleToken && target?.driveFileId) {
      try {
        await trashDriveFile(googleToken, target.driveFileId);
      } catch (err) {
        console.warn('No s’ha pogut enviar a la paperera de Drive:', err);
      }
    }

    await db.plays.delete(playId);
    await db.drafts.where('playId').equals(playId).delete();
    const remaining = get().plays.filter((p) => p.id !== playId);
    const nextActive = remaining[0] || null;
    const drafts = nextActive ? await db.drafts.where('playId').equals(nextActive.id).reverse().sortBy('createdAt') : [];
    const nextSettings = await saveSettings({ activePlayId: nextActive?.id });
    set({
      plays: remaining,
      activePlayId: nextActive?.id || null,
      activeSceneId: nextActive?.acts[0]?.scenes[0]?.id || null,
      drafts,
      settings: nextSettings,
      undoStack: [],
      redoStack: [],
    });
    if (target) {
      get().showToast(`Obra «${target.title}» eliminada de la biblioteca.`);
    }
  },

  updateActivePlay: (updater, recordUndo = true, coalesceKey) => {
    const { plays, activePlayId, undoStack, settings, googleToken } = get();
    const idx = plays.findIndex((p) => p.id === activePlayId);
    if (idx === -1) return;

    const current = plays[idx];
    const updatedRaw = updater(structuredClone(current));
    const todayKey = new Date().toISOString().slice(0, 10);
    const prevWords = getPlayWordCount(current);
    const nextWords = getPlayWordCount(updatedRaw);
    const delta = Math.max(0, nextWords - prevWords);

    const updated: Play = {
      ...updatedRaw,
      dailyWordLog: {
        ...(updatedRaw.dailyWordLog || {}),
        [todayKey]: (updatedRaw.dailyWordLog?.[todayKey] || 0) + delta,
      },
      updatedAt: new Date().toISOString(),
    };

    const nextPlays = [...plays];
    nextPlays[idx] = updated;

    const nowMs = Date.now();
    const shouldCoalesce =
      Boolean(coalesceKey) &&
      coalesceKey === lastUndoCoalesceKey &&
      nowMs - lastUndoTimestamp < 900 &&
      undoStack.length > 0;

    let nextUndoStack = undoStack;
    if (recordUndo) {
      if (!shouldCoalesce) {
        nextUndoStack = [...undoStack.slice(-49), current];
      }
      lastUndoCoalesceKey = coalesceKey || null;
      lastUndoTimestamp = nowMs;
    }

    set({
      plays: nextPlays,
      undoStack: nextUndoStack,
      redoStack: recordUndo ? [] : get().redoStack,
      syncStatus: navigator.onLine ? 'saving-local' : 'offline',
      syncMessage: 'Desant...',
    });

    // Immediate IndexedDB persistence
    db.plays.put(updated).then(() => {
      set({
        syncStatus: navigator.onLine ? (googleToken ? 'synced' : 'idle') : 'offline',
        syncMessage: navigator.onLine
          ? googleToken
            ? 'Desat ara · pendent Drive'
            : 'Guardat ara'
          : 'Desat localment (offline)',
      });
    });

    // Debounced Google Drive sync when connected
    if (googleToken && settings.autoSyncDrive && navigator.onLine) {
      if (driveSyncTimer) clearTimeout(driveSyncTimer);
      driveSyncTimer = setTimeout(() => {
        get().syncNowToDrive();
      }, 3000);
    }
  },

  undo: () => {
    const { undoStack, redoStack, plays, activePlayId, activeSceneId } = get();
    if (undoStack.length === 0) return;
    const current = plays.find((p) => p.id === activePlayId);
    if (!current) return;
    const prev = undoStack[undoStack.length - 1];
    const nextPlays = plays.map((p) => (p.id === activePlayId ? prev : p));
    const allPrevScenes = prev.acts.flatMap((a) => a.scenes);
    const nextActiveSceneId = allPrevScenes.some((s) => s.id === activeSceneId)
      ? activeSceneId
      : allPrevScenes[0]?.id || null;
    lastUndoCoalesceKey = null;
    db.plays.put(prev);
    set({
      plays: nextPlays,
      activeSceneId: nextActiveSceneId,
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack.slice(-49), current],
    });
    get().showToast('Última acció desfeta.');
  },

  redo: () => {
    const { undoStack, redoStack, plays, activePlayId, activeSceneId } = get();
    if (redoStack.length === 0) return;
    const current = plays.find((p) => p.id === activePlayId);
    if (!current) return;
    const next = redoStack[redoStack.length - 1];
    const nextPlays = plays.map((p) => (p.id === activePlayId ? next : p));
    const allNextScenes = next.acts.flatMap((a) => a.scenes);
    const nextActiveSceneId = allNextScenes.some((s) => s.id === activeSceneId)
      ? activeSceneId
      : allNextScenes[0]?.id || null;
    lastUndoCoalesceKey = null;
    db.plays.put(next);
    set({
      plays: nextPlays,
      activeSceneId: nextActiveSceneId,
      undoStack: [...undoStack.slice(-49), current],
      redoStack: redoStack.slice(0, -1),
    });
    get().showToast('Acció refeta.');
  },

  addAct: (title) => {
    let createdSceneId = '';
    get().updateActivePlay((play) => {
      const actNum = play.acts.length + 1;
      const actTitle = title?.trim() || `ACTE ${actNum}`;
      const newSceneId = crypto.randomUUID();
      createdSceneId = newSceneId;
      play.acts.push({
        id: crypto.randomUUID(),
        title: actTitle,
        order: play.acts.length,
        scenes: [
          {
            id: newSceneId,
            title: 'Escena 1',
            synopsis: '',
            order: 0,
            blocks: [
              { id: crypto.randomUUID(), type: 'act-heading', text: actTitle.toUpperCase() },
              { id: crypto.randomUUID(), type: 'scene-heading', text: 'ESCENA 1' },
            ],
            rehearsalHistory: [],
          },
        ],
      });
      return play;
    });
    if (createdSceneId) set({ activeSceneId: createdSceneId });
  },

  renameAct: (actId, title) => {
    get().updateActivePlay(
      (play) => {
        const act = play.acts.find((a) => a.id === actId);
        if (act) {
          act.title = title;
          // Sync act-heading block(s) inside this act
          for (const sc of act.scenes) {
            const actHeading = sc.blocks.find((b) => b.type === 'act-heading');
            if (actHeading) {
              actHeading.text = title;
              break;
            }
          }
        }
        return play;
      },
      true,
      `rename-act:${actId}`
    );
  },

  deleteAct: (actId) => {
    get().updateActivePlay((play) => {
      if (play.acts.length <= 1) return play;
      play.acts = play.acts.filter((a) => a.id !== actId).map((a, i) => ({ ...a, order: i }));
      return play;
    });
  },

  addScene: (actId, title) => {
    let newId = '';
    get().updateActivePlay((play) => {
      const act = play.acts.find((a) => a.id === actId);
      if (!act) return play;
      newId = crypto.randomUUID();
      const sTitle = title?.trim() || `Escena ${act.scenes.length + 1}`;
      const isFirstInAct = act.scenes.length === 0;
      act.scenes.push({
        id: newId,
        title: sTitle,
        synopsis: '',
        order: act.scenes.length,
        blocks: [
          ...(isFirstInAct
            ? [{ id: crypto.randomUUID(), type: 'act-heading' as const, text: act.title.toUpperCase() }]
            : []),
          { id: crypto.randomUUID(), type: 'scene-heading' as const, text: sTitle.toUpperCase() },
          { id: crypto.randomUUID(), type: 'stage-direction' as const, text: '' },
        ],
        rehearsalHistory: [],
      });
      return play;
    });
    if (newId) set({ activeSceneId: newId });
  },

  updateSceneMeta: (sceneId, updates) => {
    get().updateActivePlay(
      (play) => {
        for (const act of play.acts) {
          const sc = act.scenes.find((s) => s.id === sceneId);
          if (sc) {
            Object.assign(sc, updates);
            if (typeof updates.title === 'string') {
              const sceneHeading = sc.blocks.find((b) => b.type === 'scene-heading');
              if (sceneHeading) {
                sceneHeading.text = updates.title;
              }
            }
          }
        }
        return play;
      },
      true,
      `scene-meta:${sceneId}`
    );
  },

  deleteScene: (actId, sceneId) => {
    const play = get().plays.find((p) => p.id === get().activePlayId);
    if (!play) return;
    const totalScenes = play.acts.reduce((sum, a) => sum + a.scenes.length, 0);
    if (totalScenes <= 1) {
      get().showToast('L’obra ha de tenir almenys una escena.');
      return;
    }

    let deletedTitle = '';
    let fallbackSceneId: string | null = null;
    get().updateActivePlay((p) => {
      const act = p.acts.find((a) => a.id === actId);
      if (!act) return p;
      const sc = act.scenes.find((s) => s.id === sceneId);
      if (!sc) return p;
      deletedTitle = sc.title;
      act.scenes = act.scenes.filter((s) => s.id !== sceneId).map((s, i) => ({ ...s, order: i }));
      ensureActHeadingInAct(act, false);
      p.notes = p.notes.filter((n) => n.sceneId !== sceneId);
      const remaining = p.acts.flatMap((a) => a.scenes);
      fallbackSceneId = act.scenes[0]?.id || remaining[0]?.id || null;
      return p;
    });

    if (get().activeSceneId === sceneId && fallbackSceneId) {
      set({ activeSceneId: fallbackSceneId });
    }
    get().showToast(`Escena «${deletedTitle}» eliminada. Pots prémer «Desfer» per recuperar-la.`);
  },

  discardScene: (actId, sceneId, reason) => {
    const play = get().plays.find((p) => p.id === get().activePlayId);
    if (!play) return;
    const totalScenes = play.acts.reduce((sum, a) => sum + a.scenes.length, 0);
    if (totalScenes <= 1) {
      get().showToast('L’obra ha de tenir almenys una escena activa.');
      return;
    }

    let fallbackSceneId: string | null = null;
    get().updateActivePlay((p) => {
      const act = p.acts.find((a) => a.id === actId);
      if (!act) return p;
      const sc = act.scenes.find((s) => s.id === sceneId);
      if (!sc) return p;
      p.discarded.unshift({
        id: crypto.randomUUID(),
        kind: 'scene',
        title: sc.title,
        sourceActTitle: act.title,
        sourceSceneTitle: sc.title,
        blocks: structuredClone(sc.blocks),
        discardedAt: new Date().toISOString(),
        reason: reason || 'Enviada a la calaixera de descarts',
      });
      act.scenes = act.scenes.filter((s) => s.id !== sceneId).map((s, i) => ({ ...s, order: i }));
      ensureActHeadingInAct(act, false);
      const remaining = p.acts.flatMap((a) => a.scenes);
      fallbackSceneId = act.scenes[0]?.id || remaining[0]?.id || null;
      return p;
    });
    if (get().activeSceneId === sceneId && fallbackSceneId) {
      set({ activeSceneId: fallbackSceneId });
    }
    get().showToast('Escena guardada a la calaixera de descarts.');
  },

  restoreDiscardedSnippet: (snippetId, targetActId) => {
    get().updateActivePlay((play) => {
      const item = play.discarded.find((d) => d.id === snippetId);
      const act = play.acts.find((a) => a.id === targetActId) || play.acts[0];
      if (!item || !act) return play;
      act.scenes.push({
        id: crypto.randomUUID(),
        title: `${item.title} (Recuperada)`,
        synopsis: item.reason || '',
        order: act.scenes.length,
        blocks: structuredClone(item.blocks),
        rehearsalHistory: [],
      });
      ensureActHeadingInAct(act, false);
      play.discarded = play.discarded.filter((d) => d.id !== snippetId);
      return play;
    });
    get().showToast('Fragment recuperat dins l’estructura!');
  },

  deleteDiscardedSnippet: (snippetId) => {
    get().updateActivePlay((play) => {
      play.discarded = play.discarded.filter((d) => d.id !== snippetId);
      return play;
    });
  },

  reorderActs: (fromIdx, toIdx) => {
    get().updateActivePlay((play) => {
      const [moved] = play.acts.splice(fromIdx, 1);
      play.acts.splice(toIdx, 0, moved);
      play.acts.forEach((a, i) => (a.order = i));
      return play;
    });
  },

  reorderScenesInAct: (actId, fromIdx, toIdx) => {
    get().updateActivePlay((play) => {
      const act = play.acts.find((a) => a.id === actId);
      if (!act) return play;
      const [moved] = act.scenes.splice(fromIdx, 1);
      act.scenes.splice(toIdx, 0, moved);
      act.scenes.forEach((s, i) => (s.order = i));
      ensureActHeadingInAct(act, true);
      return play;
    });
  },

  moveSceneToAct: (sceneId, targetActId, targetIndex) => {
    get().updateActivePlay((play) => {
      let foundScene: Play['acts'][0]['scenes'][0] | null = null;
      let sourceActId: string | null = null;
      let sourceIdx = -1;

      for (const act of play.acts) {
        const idx = act.scenes.findIndex((s) => s.id === sceneId);
        if (idx !== -1) {
          sourceActId = act.id;
          sourceIdx = idx;
          [foundScene] = act.scenes.splice(idx, 1);
          act.scenes.forEach((s, i) => (s.order = i));
          break;
        }
      }

      const target = play.acts.find((a) => a.id === targetActId);
      if (foundScene && target) {
        if (typeof targetIndex === 'number' && targetIndex >= 0) {
          let insertAt = targetIndex;
          if (sourceActId === targetActId && sourceIdx < targetIndex) {
            insertAt = Math.min(target.scenes.length, targetIndex);
          }
          target.scenes.splice(Math.min(insertAt, target.scenes.length), 0, foundScene);
        } else {
          target.scenes.push(foundScene);
        }
        target.scenes.forEach((s, i) => (s.order = i));
        const sourceAct = sourceActId ? play.acts.find((a) => a.id === sourceActId) : undefined;
        if (sourceAct && sourceAct.id !== target.id) {
          ensureActHeadingInAct(sourceAct, true);
        }
        ensureActHeadingInAct(target, true);
      }
      return play;
    });
  },

  addBlockAfter: (sceneId, afterBlockId, type, character) => {
    const newId = crypto.randomUUID();
    get().updateActivePlay((play) => {
      for (const act of play.acts) {
        const sc = act.scenes.find((s) => s.id === sceneId);
        if (!sc) continue;
        const block: ScriptBlock = {
          id: newId,
          type,
          text: '',
          ...(type === 'dialogue' || type === 'aside'
            ? { characterId: character?.id, characterName: character?.name || '' }
            : {}),
        };
        if (!afterBlockId) {
          sc.blocks.push(block);
        } else {
          const idx = sc.blocks.findIndex((b) => b.id === afterBlockId);
          sc.blocks.splice(idx === -1 ? sc.blocks.length : idx + 1, 0, block);
        }
      }
      return play;
    });
    return newId;
  },

  updateBlock: (sceneId, blockId, patch) => {
    const isTextOnly = Object.keys(patch).length === 1 && 'text' in patch;
    get().updateActivePlay(
      (play) => {
        for (const act of play.acts) {
          const sc = act.scenes.find((s) => s.id === sceneId);
          if (!sc) continue;
          const b = sc.blocks.find((blk) => blk.id === blockId);
          if (!b) continue;
          Object.assign(b, patch);

          // Two-way sync: editing an Act or Scene heading block updates the Act/Scene title everywhere
          const trimmed = b.text.trim();
          if (b.type === 'act-heading' && trimmed) {
            act.title = trimmed;
          } else if (b.type === 'scene-heading' && trimmed) {
            sc.title = trimmed;
          }
        }
        return play;
      },
      true,
      isTextOnly ? `block-text:${blockId}` : undefined
    );
  },

  deleteBlock: (sceneId, blockId) => {
    get().updateActivePlay((play) => {
      for (const act of play.acts) {
        const sc = act.scenes.find((s) => s.id === sceneId);
        if (!sc) continue;
        if (sc.blocks.length <= 1) return play;
        sc.blocks = sc.blocks.filter((b) => b.id !== blockId);
      }
      return play;
    });
  },

  discardBlock: (sceneId, blockId) => {
    get().updateActivePlay((play) => {
      for (const act of play.acts) {
        const sc = act.scenes.find((s) => s.id === sceneId);
        if (!sc) continue;
        const b = sc.blocks.find((blk) => blk.id === blockId);
        if (!b) continue;
        play.discarded.unshift({
          id: crypto.randomUUID(),
          kind: 'blocks',
          title: b.characterName ? `Rèplica de ${b.characterName}` : 'Fragment descartat',
          sourceActTitle: act.title,
          sourceSceneTitle: sc.title,
          blocks: [structuredClone(b)],
          discardedAt: new Date().toISOString(),
        });
        if (sc.blocks.length > 1) {
          sc.blocks = sc.blocks.filter((blk) => blk.id !== blockId);
        }
      }
      return play;
    });
    get().showToast('Bloc enviat a la calaixera de descarts.');
  },

  reorderBlocksInScene: (sceneId, fromIdx, toIdx) => {
    if (fromIdx === toIdx) return;
    get().updateActivePlay((play) => {
      for (const act of play.acts) {
        const sc = act.scenes.find((s) => s.id === sceneId);
        if (!sc) continue;
        if (fromIdx < 0 || fromIdx >= sc.blocks.length || toIdx < 0 || toIdx >= sc.blocks.length) {
          return play;
        }
        const [moved] = sc.blocks.splice(fromIdx, 1);
        sc.blocks.splice(toIdx, 0, moved);
      }
      return play;
    });
  },

  setTranslationForBlock: (lang, blockId, text) => {
    get().updateActivePlay((play) => {
      if (!play.translations) play.translations = { es: {}, en: {} };
      if (!play.translations[lang]) play.translations[lang] = {};
      play.translations[lang]![blockId] = text;
      return play;
    });
  },

  setTranslationsBulk: (lang, map) => {
    get().updateActivePlay((play) => {
      if (!play.translations) play.translations = { es: {}, en: {} };
      play.translations[lang] = { ...(play.translations[lang] || {}), ...map };
      return play;
    });
  },

  addCharacter: (name, roleSubtitle = '') => {
    const clean = name.trim().toUpperCase();
    const existing = get()
      .plays.find((p) => p.id === get().activePlayId)
      ?.characters.find((c) => c.name.toUpperCase() === clean);
    if (existing) return existing;

    const currentCount = get().plays.find((p) => p.id === get().activePlayId)?.characters.length || 0;
    const ch: Character = {
      id: crypto.randomUUID(),
      name: clean,
      monogram: makeMonogram(clean),
      color: CHARACTER_COLORS[currentCount % CHARACTER_COLORS.length],
      order: currentCount + 1,
      roleSubtitle,
      description: '',
      arc: '',
      conflicts: '',
      relationships: [],
    };
    get().updateActivePlay((play) => {
      play.characters.push(ch);
      return play;
    });
    return ch;
  },

  updateCharacter: (charId, patch) => {
    get().updateActivePlay((play) => {
      const ch = play.characters.find((c) => c.id === charId);
      if (ch) Object.assign(ch, patch);
      return play;
    });
  },

  deleteCharacter: (charId) => {
    get().updateActivePlay((play) => {
      play.characters = play.characters.filter((c) => c.id !== charId).map((c, i) => ({ ...c, order: i + 1 }));
      return play;
    });
  },

  globalRenameCharacter: (charId, newName, alsoInStageDirections = false) => {
    const clean = newName.trim().toUpperCase();
    if (!clean) return;
    get().updateActivePlay((play) => {
      const ch = play.characters.find((c) => c.id === charId);
      if (!ch) return play;
      const oldName = ch.name;
      ch.name = clean;
      ch.monogram = makeMonogram(clean);

      const escapedOld = oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escapedOld}\\b`, 'gi');

      for (const act of play.acts) {
        for (const sc of act.scenes) {
          for (const b of sc.blocks) {
            if (b.characterId === charId || b.characterName?.toUpperCase() === oldName.toUpperCase()) {
              b.characterId = charId;
              b.characterName = clean;
            }
            if (alsoInStageDirections && (b.type === 'stage-direction' || b.type === 'didascalia')) {
              b.text = b.text.replace(regex, clean.charAt(0) + clean.slice(1).toLowerCase());
            }
          }
        }
      }
      return play;
    });
    get().showToast(`Personatge reanomenat globalment a «${clean}»!`);
  },

  addNote: (note) => {
    get().updateActivePlay((play) => {
      play.notes.unshift({
        ...note,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      });
      return play;
    });
  },

  updateNote: (noteId, patch) => {
    get().updateActivePlay((play) => {
      const n = play.notes.find((x) => x.id === noteId);
      if (n) Object.assign(n, patch);
      return play;
    });
  },

  deleteNote: (noteId) => {
    get().updateActivePlay((play) => {
      play.notes = play.notes.filter((x) => x.id !== noteId);
      return play;
    });
  },

  addResearchItem: (item) => {
    get().updateActivePlay((play) => {
      play.research.unshift({
        ...item,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      });
      return play;
    });
  },

  deleteResearchItem: (itemId) => {
    get().updateActivePlay((play) => {
      play.research = play.research.filter((x) => x.id !== itemId);
      return play;
    });
  },

  recordRehearsalTime: (sceneId, actualSeconds, note) => {
    get().updateActivePlay((play) => {
      for (const act of play.acts) {
        const sc = act.scenes.find((s) => s.id === sceneId);
        if (sc) {
          sc.rehearsalHistory.unshift({
            id: crypto.randomUUID(),
            actualSeconds,
            recordedAt: new Date().toISOString(),
            note,
          });
        }
      }
      return play;
    });
  },

  createDraftPhase: async ({ phaseName, phaseTag, pinned, notes }) => {
    const play = get().plays.find((p) => p.id === get().activePlayId);
    if (!play) return null;

    const draft: DraftPhase = {
      id: crypto.randomUUID(),
      playId: play.id,
      phaseName: phaseName.trim() || `Esborrany ${new Date().toLocaleDateString('ca-ES')}`,
      phaseTag,
      pinned,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
      wordCount: getPlayWordCount(play),
      sceneCount: play.acts.reduce((s, a) => s + a.scenes.length, 0),
      characterCount: play.characters.length,
      snapshot: structuredClone(play),
    };

    await db.drafts.put(draft);
    // Also update currentPhaseLabel on active play
    get().updateActivePlay((p) => {
      p.currentPhaseLabel = draft.phaseName;
      return p;
    }, false);

    set({ drafts: [draft, ...get().drafts] });

    // Sync draft to visible Google Drive /Esborranys folder if connected
    const { googleToken, settings } = get();
    if (googleToken && settings.autoSyncDrive && navigator.onLine) {
      try {
        const res = await syncDraftToGoogleDrive(googleToken, settings.googleFolderName, play.title, draft);
        draft.driveFileId = res.driveFileId;
        await db.drafts.put(draft);
      } catch (err) {
        console.warn('No s’ha pogut pujar l’esborrany a Drive:', err);
      }
    }

    get().showToast(`Fase «${draft.phaseName}» guardada i ${pinned ? 'fixada' : 'registrada'}!`);
    return draft;
  },

  togglePinDraft: async (draftId) => {
    const target = get().drafts.find((d) => d.id === draftId);
    if (!target) return;
    const updated = { ...target, pinned: !target.pinned };
    await db.drafts.put(updated);
    set({ drafts: get().drafts.map((d) => (d.id === draftId ? updated : d)) });
  },

  deleteDraft: async (draftId) => {
    const target = get().drafts.find((d) => d.id === draftId);
    if (!target) return;
    if (target.pinned) {
      get().showToast('Desfixa primer aquesta fase abans d’eliminar-la.');
      return;
    }
    await db.drafts.delete(draftId);
    set({ drafts: get().drafts.filter((d) => d.id !== draftId) });
  },

  restoreFromDraft: async (draftId) => {
    const draft = get().drafts.find((d) => d.id === draftId);
    const current = get().plays.find((p) => p.id === get().activePlayId);
    if (!draft || !current) return;

    // Safety automatic backup of current state before restoring!
    await get().createDraftPhase({
      phaseName: `Còpia de seguretat abans de restaurar «${draft.phaseName}»`,
      phaseTag: 'auto',
      pinned: false,
      notes: 'Creada automàticament abans de restaurar una versió anterior.',
    });

    const restored: Play = {
      ...structuredClone(draft.snapshot),
      id: current.id,
      driveFileId: current.driveFileId,
      driveModifiedTime: current.driveModifiedTime,
      currentPhaseLabel: `Restaurat: ${draft.phaseName}`,
      updatedAt: new Date().toISOString(),
    };

    await db.plays.put(restored);
    set({
      plays: get().plays.map((p) => (p.id === current.id ? restored : p)),
      activeSceneId: restored.acts[0]?.scenes[0]?.id || null,
    });
    get().showToast(`Obra restaurada a «${draft.phaseName}»!`);
  },

  forkDraftAsNewPlay: async (draftId, newTitle) => {
    const draft = get().drafts.find((d) => d.id === draftId);
    if (!draft) return null;
    const now = new Date().toISOString();
    const forked: Play = {
      ...structuredClone(draft.snapshot),
      id: crypto.randomUUID(),
      title: newTitle.trim() || `${draft.snapshot.title} — ${draft.phaseName}`,
      currentPhaseLabel: `Bifurcat de: ${draft.phaseName}`,
      driveFileId: undefined,
      driveModifiedTime: undefined,
      createdAt: now,
      updatedAt: now,
    };
    await db.plays.put(forked);
    set({
      plays: [forked, ...get().plays],
      activePlayId: forked.id,
      activeSceneId: forked.acts[0]?.scenes[0]?.id || null,
      drafts: [],
      activeModule: 'escriptura',
    });
    get().showToast(`Nova obra derivada «${forked.title}» creada a partir de l’esborrany!`);
    return forked;
  },

  connectGoogleAccount: async () => {
    try {
      set({ syncStatus: 'syncing', syncMessage: 'Connectant amb Google...' });
      const token = await getGoogleAccessToken({
        interactive: true,
        googleClientId: get().settings.googleClientId,
      });
      const user = await fetchGoogleUserProfile(token);
      set({
        googleToken: token,
        googleUser: user,
        syncStatus: 'synced',
        syncMessage: `Connectat: ${user.email}`,
      });
      get().showToast(`Connectat al perfil de Google (${user.email})!`);
      await get().syncNowToDrive();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ syncStatus: 'error', syncMessage: msg });
      get().showToast(msg);
    }
  },

  disconnectGoogleAccount: async () => {
    await signOutGoogle(get().googleToken);
    set({
      googleToken: null,
      googleUser: null,
      syncStatus: 'idle',
      syncMessage: 'Desconnectat (només local)',
    });
    get().showToast('Sessió de Google desconnectada.');
  },

  syncNowToDrive: async () => {
    const { googleToken, settings, plays, activePlayId, drafts } = get();
    const play = plays.find((p) => p.id === activePlayId);
    if (!googleToken || !play) return;
    try {
      set({ syncStatus: 'syncing', syncMessage: 'Sincronitzant amb Google Drive...' });
      const res = await syncPlayToGoogleDrive(googleToken, settings.googleFolderName, play);
      const updatedPlay: Play = {
        ...play,
        driveFileId: res.driveFileId,
        driveModifiedTime: res.driveModifiedTime,
      };
      await db.plays.put(updatedPlay);

      // Sync pinned drafts that haven't been uploaded yet
      for (const d of drafts) {
        if (!d.driveFileId) {
          const dr = await syncDraftToGoogleDrive(googleToken, settings.googleFolderName, play.title, d);
          d.driveFileId = dr.driveFileId;
          await db.drafts.put(d);
        }
      }

      set({
        plays: get().plays.map((p) => (p.id === updatedPlay.id ? updatedPlay : p)),
        syncStatus: 'synced',
        syncMessage: `Sincronitzat a Drive (${settings.googleFolderName}/)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'CONFLICT_DETECTED') {
        set({
          syncStatus: 'conflict',
          syncMessage: 'Conflicte detectat a Google Drive (editat en un altre dispositiu)',
        });
        get().showToast('Conflicte a Google Drive: desa un esborrany i revisa els canvis.');
      } else {
        set({ syncStatus: 'error', syncMessage: `Error de sincronització: ${msg}` });
      }
    }
  },

  pullFromDrive: async () => {
    const { googleToken, settings } = get();
    if (!googleToken) return;
    try {
      set({ syncStatus: 'syncing', syncMessage: 'Descarregant obres de Google Drive...' });
      const { plays: remotePlays, drafts: remoteDrafts } = await pullPlaysFromGoogleDrive(
        googleToken,
        settings.googleFolderName
      );
      let importedCount = 0;
      for (const rp of remotePlays) {
        const local = await db.plays.get(rp.id);
        if (!local || new Date(rp.updatedAt).getTime() > new Date(local.updatedAt).getTime()) {
          ensureActHeadingsInPlay(rp);
          await db.plays.put(rp);
          importedCount += 1;
        }
      }
      for (const rd of remoteDrafts) {
        const existing = await db.drafts.get(rd.id);
        if (!existing) await db.drafts.put(rd);
      }
      const allPlays = await db.plays.toArray();
      const activeId = get().activePlayId || allPlays[0]?.id || null;
      const activeDrafts = activeId ? await db.drafts.where('playId').equals(activeId).reverse().sortBy('createdAt') : [];
      set({
        plays: allPlays,
        activePlayId: activeId,
        drafts: activeDrafts,
        syncStatus: 'synced',
        syncMessage: `Sincronitzat (${importedCount} actualitzacions de Drive)`,
      });
      get().showToast(`Google Drive comprovat: ${importedCount} obres actualitzades.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ syncStatus: 'error', syncMessage: msg });
      get().showToast(msg);
    }
  },

  saveToGoogleDocs: async (docName, docxBlob) => {
    try {
      let token = get().googleToken;
      if (!token) {
        await get().connectGoogleAccount();
        token = get().googleToken;
      }
      if (!token) {
        get().showToast('Connecta primer el teu compte de Google a Configuració → Google Drive.');
        return null;
      }
      const folder = get().settings.googleFolderName || 'Taula de dramaturg';
      const created = await uploadDocxAsGoogleDoc(token, folder, docName, docxBlob);
      get().showToast(`Document «${created.name}» desat a Google Docs (${folder}/)!`);
      return { name: created.name, url: created.webViewLink };
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Error en desar a Google Docs');
      return null;
    }
  },
}));

export const NOTE_CATEGORY_META: Record<NoteCategory, { label: string; color: string }> = {
  ritme: { label: 'Ritme', color: '#7c5cff' },
  direccio: { label: 'Direcció', color: '#dd6b20' },
  escenografia: { label: 'Escenografia', color: '#0f7a8a' },
  casting: { label: 'Repartiment', color: '#b83280' },
  dramaturgia: { label: 'Dramatúrgia', color: '#2f855a' },
};
