// Service Worker MV3 per a Taula de dramaturg
// Regles MV3: sense estat en memòria global, tot persisteix a chrome.storage, sempre async/await.

const MENU_PARENT_ID = 'taula-dramaturg-parent';
const MENU_CLIP_TEXT = 'taula-dramaturg-clip-text';
const MENU_CLIP_IMAGE = 'taula-dramaturg-clip-image';
const MENU_CLIP_LINK = 'taula-dramaturg-clip-link';

interface ClippedResearchItem {
  id: string;
  type: 'text' | 'image' | 'link';
  title: string;
  content: string;
  sourceUrl: string;
  createdAt: string;
}

async function openOrFocusAppTab(): Promise<void> {
  const appUrl = chrome.runtime.getURL('index.html');
  const existingTabs = await chrome.tabs.query({ url: `${appUrl}*` });
  if (existingTabs.length > 0 && existingTabs[0].id !== undefined) {
    await chrome.tabs.update(existingTabs[0].id, { active: true });
    if (existingTabs[0].windowId !== undefined) {
      await chrome.windows.update(existingTabs[0].windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: appUrl });
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: MENU_PARENT_ID,
    title: 'Taula de dramaturg',
    contexts: ['selection', 'image', 'link', 'page'],
  });
  chrome.contextMenus.create({
    id: MENU_CLIP_TEXT,
    parentId: MENU_PARENT_ID,
    title: 'Enviar text seleccionat a Investigació',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: MENU_CLIP_IMAGE,
    parentId: MENU_PARENT_ID,
    title: 'Enviar imatge a Investigació',
    contexts: ['image'],
  });
  chrome.contextMenus.create({
    id: MENU_CLIP_LINK,
    parentId: MENU_PARENT_ID,
    title: 'Enviar enllaç / pàgina a Investigació',
    contexts: ['link', 'page'],
  });
});

chrome.action.onClicked.addListener(async () => {
  await openOrFocusAppTab();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    const item: ClippedResearchItem | null =
      info.menuItemId === MENU_CLIP_TEXT && info.selectionText
        ? {
            id: crypto.randomUUID(),
            type: 'text',
            title: tab?.title ? `Cita de: ${tab.title}` : 'Cita web',
            content: info.selectionText.trim(),
            sourceUrl: info.pageUrl || tab?.url || '',
            createdAt: new Date().toISOString(),
          }
        : info.menuItemId === MENU_CLIP_IMAGE && info.srcUrl
          ? {
              id: crypto.randomUUID(),
              type: 'image',
              title: tab?.title ? `Imatge de: ${tab.title}` : 'Imatge de referència',
              content: info.srcUrl,
              sourceUrl: info.pageUrl || tab?.url || '',
              createdAt: new Date().toISOString(),
            }
          : info.menuItemId === MENU_CLIP_LINK
            ? {
                id: crypto.randomUUID(),
                type: 'link',
                title: tab?.title || info.linkUrl || info.pageUrl || 'Enllaç web',
                content: info.linkUrl || info.pageUrl || tab?.url || '',
                sourceUrl: info.pageUrl || tab?.url || '',
                createdAt: new Date().toISOString(),
              }
            : null;

    if (!item) return;

    const stored = await chrome.storage.local.get('pendingResearchClips');
    const current: ClippedResearchItem[] = Array.isArray(stored.pendingResearchClips)
      ? stored.pendingResearchClips
      : [];
    current.push(item);
    await chrome.storage.local.set({ pendingResearchClips: current });

    await chrome.notifications.create(`clip-${item.id}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: 'Taula de dramaturg — Investigació',
      message: `Desat "${item.title.slice(0, 60)}" a la safata d'investigació.`,
    });

    await chrome.action.setBadgeText({ text: String(current.length) });
    await chrome.action.setBadgeBackgroundColor({ color: '#7c5cff' });
  } catch (err) {
    console.error('Error al Web Clipper de Taula de dramaturg:', err);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'CLEAR_CLIP_BADGE') {
    (async () => {
      await chrome.action.setBadgeText({ text: '' });
      sendResponse({ ok: true });
    })();
    return true;
  }
  return false;
});
