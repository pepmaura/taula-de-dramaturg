import Dexie, { type Table } from 'dexie';
import type { AppSettings, DraftPhase, Play } from '../types/play';

export interface SyncQueueEntry {
  id?: number;
  entityType: 'play' | 'draft';
  entityId: string;
  playId: string;
  queuedAt: string;
}

class TaulaDramaturgDB extends Dexie {
  plays!: Table<Play, string>;
  drafts!: Table<DraftPhase, string>;
  settings!: Table<AppSettings, string>;
  syncQueue!: Table<SyncQueueEntry, number>;

  constructor() {
    super('TaulaDeDramaturgDB');
    this.version(1).stores({
      plays: 'id, title, updatedAt',
      drafts: 'id, playId, createdAt, pinned',
      settings: 'id',
      syncQueue: '++id, entityType, entityId, playId',
    });
  }
}

export const db = new TaulaDramaturgDB();

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_LOCAL_AI_URL = 'http://localhost:11434/v1';
export const DEFAULT_BROWSER_AI_MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';

export function normalizeGeminiModel(model?: string): string {
  const clean = (model || '').trim();
  if (!clean || /^gemini-(1\.5|2\.0|2\.5)-/i.test(clean)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return clean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'global',
  uiLanguage: 'ca',
  theme: 'dark',
  paperDark: false,
  googleClientId: '',
  googleFolderName: 'Taula de dramaturg',
  autoSyncDrive: true,
  aiProvider: 'gemini',
  translationProvider: 'auto',
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  localAiBaseUrl: DEFAULT_LOCAL_AI_URL,
  localAiModel: '',
  localAiApiKey: '',
  browserAiModel: DEFAULT_BROWSER_AI_MODEL,
  pomodoroMinutes: 25,
};

export async function loadSettings(): Promise<AppSettings> {
  const saved = await db.settings.get('global');
  if (!saved) return { ...DEFAULT_SETTINGS };
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...saved };
  const normalized = normalizeGeminiModel(merged.geminiModel);
  if (normalized !== merged.geminiModel) {
    merged.geminiModel = normalized;
    await db.settings.put(merged);
  }
  return merged;
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await loadSettings();
  const next: AppSettings = { ...current, ...partial, id: 'global' };
  await db.settings.put(next);
  return next;
}
