import type { AppSettings, ResearchItem } from '../types/play';
import { isChromeExtensionContext } from './authAdapter';

interface RawClip {
  id: string;
  type: 'text' | 'image' | 'link';
  title: string;
  content: string;
  sourceUrl?: string;
  createdAt: string;
}

/**
 * Syncs lightweight UI preferences (< 8 KB) to chrome.storage.sync when running as MV3 extension.
 */
export async function syncLightweightPreferencesToChrome(settings: AppSettings): Promise<void> {
  if (!isChromeExtensionContext() || !chrome.storage?.sync) return;
  try {
    await chrome.storage.sync.set({
      taulaPrefs: {
        uiLanguage: settings.uiLanguage,
        theme: settings.theme,
        paperDark: settings.paperDark,
        googleFolderName: settings.googleFolderName,
        autoSyncDrive: settings.autoSyncDrive,
        pomodoroMinutes: settings.pomodoroMinutes,
        activePlayId: settings.activePlayId,
      },
    });
  } catch (err) {
    console.warn('No s’ha pogut sincronitzar preferències a chrome.storage.sync:', err);
  }
}

export async function readLightweightPreferencesFromChrome(): Promise<Partial<AppSettings> | null> {
  if (!isChromeExtensionContext() || !chrome.storage?.sync) return null;
  try {
    const res = await chrome.storage.sync.get('taulaPrefs');
    return (res?.taulaPrefs as Partial<AppSettings>) || null;
  } catch {
    return null;
  }
}

/**
 * Drains research items clipped via the Chrome Extension right-click context menu.
 */
export async function consumePendingWebClips(): Promise<ResearchItem[]> {
  if (!isChromeExtensionContext() || !chrome.storage?.local) return [];
  try {
    const res = await chrome.storage.local.get('pendingResearchClips');
    const raw: RawClip[] = Array.isArray(res?.pendingResearchClips) ? res.pendingResearchClips : [];
    if (raw.length === 0) return [];
    await chrome.storage.local.set({ pendingResearchClips: [] });
    chrome.runtime.sendMessage({ type: 'CLEAR_CLIP_BADGE' }).catch(() => {});
    return raw.map((r) => ({
      id: r.id || crypto.randomUUID(),
      type: r.type,
      title: r.title,
      content: r.content,
      sourceUrl: r.sourceUrl,
      tags: ['web-clipper'],
      createdAt: r.createdAt || new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}
